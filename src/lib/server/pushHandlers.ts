// Web Push endpoints (Vercel Edge functions in api/push/*, Express in dev).
//   POST /api/push/subscribe    {endpoint, topics}   public: reader opts in / changes topics
//   POST /api/push/unsubscribe  {endpoint}           public: reader opts out
//   POST /api/push/send         {topic,title,body,url}  STAFF only: sends an alert
//   POST /api/push/latest       {endpoint}           called by the service worker after a push
//
// Rules enforced HERE:
//   * A reader receives at most MAX_ALERTS_PER_DAY alerts per 24h (database count).
//   * Only staff can send. Alert links must be on this site (path starting with "/").
//   * Subscription endpoints must be on known push-service hosts, because the
//     server POSTs to them (stops the server being used to call arbitrary URLs).
//   * Pushes carry NO payload (no encryption keys stored). The service worker asks
//     /api/push/latest what to show, so the alert text never sits in the push service.
//   * Needs VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT and SUPABASE_SERVICE_ROLE_KEY.
import { getSupabaseConfig } from '../seo';
import { isStaff } from './summaryHandlers';
import { PUSH_TOPICS, MAX_ALERTS_PER_DAY } from '../../config/push';

function env(name: string): string {
  return (typeof process !== 'undefined' && process.env && process.env[name]) || '';
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function db(path: string, init: RequestInit = {}): Promise<Response> {
  const { url } = getSupabaseConfig();
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Server is missing SUPABASE_SERVICE_ROLE_KEY or the Supabase URL.');
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  });
}

// ── Endpoint safety ──
const PUSH_HOSTS = [/(^|\.)fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
export function validEndpoint(e: unknown): e is string {
  if (typeof e !== 'string' || e.length > 600) return false;
  try {
    const u = new URL(e);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some(r => r.test(u.hostname));
  } catch { return false; }
}
export function cleanTopics(t: unknown): string[] {
  const list = Array.isArray(t) ? t.filter((x): x is string => typeof x === 'string') : [];
  const ok = (PUSH_TOPICS as readonly string[]).filter(x => list.includes(x));
  return ok.length ? ok : ['Breaking'];
}

// ── VAPID (RFC 8292) with Web Crypto, so it runs on the Edge runtime ──
const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

let keyCache: { pub: string; priv: string; key: CryptoKey } | null = null;
async function signingKey(pub: string, priv: string): Promise<CryptoKey> {
  if (keyCache && keyCache.pub === pub && keyCache.priv === priv) return keyCache.key;
  const raw = fromB64u(pub); // 65 bytes: 0x04 | X | Y
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('VAPID_PUBLIC_KEY is not a valid P-256 public key.');
  const key = await crypto.subtle.importKey('jwk',
    { kty: 'EC', crv: 'P-256', x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33)), d: priv, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  keyCache = { pub, priv, key };
  return key;
}

export async function vapidHeader(endpoint: string, pub: string, priv: string, subject: string, now = Date.now()): Promise<string> {
  const aud = new URL(endpoint).origin;
  const enc = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: 'JWT', alg: 'ES256' })}.${enc({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signingKey(pub, priv), new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64u(sig)}, k=${pub}`;
}

type Sent = 'ok' | 'gone' | 'fail';
async function sendOne(endpoint: string, auth: string): Promise<Sent> {
  try {
    const res = await fetch(endpoint, { method: 'POST', headers: { Authorization: auth, TTL: '3600', Urgency: 'high', 'Content-Length': '0' } });
    if (res.status === 404 || res.status === 410) return 'gone'; // browser unsubscribed
    return res.ok ? 'ok' : 'fail';
  } catch { return 'fail'; }
}

// Best-effort per-IP limiter for the public endpoints (per server instance).
const hits = new Map<string, number[]>();
function limited(key: string, max: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter(t => now - t < 60_000);
  if (recent.length >= max) return true;
  recent.push(now); hits.set(key, recent);
  if (hits.size > 1000) for (const [k, v] of hits) if (!v.some(t => now - t < 60_000)) hits.delete(k);
  return false;
}
const ipOf = (r: Request) => (r.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();

async function readJson(request: Request): Promise<any | null> {
  if (request.method !== 'POST') return null;
  const raw = await request.text();
  if (raw.length > 5000) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function handleSubscribe(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (limited('sub:' + ipOf(request), 10)) return json({ error: 'Too many requests. Try again in a minute.' }, 429);
  const b = await readJson(request);
  if (!b || !validEndpoint(b.endpoint)) return json({ error: 'Invalid subscription.' }, 400);
  try {
    const res = await db('push_subscriptions?on_conflict=endpoint', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ endpoint: b.endpoint, topics: cleanTopics(b.topics), updated_at: new Date().toISOString() }),
    });
    return res.ok ? json({ ok: true }) : json({ error: 'Could not save your choice. Try again.' }, 502);
  } catch { return json({ error: 'Alerts are not set up yet.' }, 503); }
}

export async function handleUnsubscribe(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (limited('unsub:' + ipOf(request), 10)) return json({ error: 'Too many requests.' }, 429);
  const b = await readJson(request);
  if (!b || !validEndpoint(b.endpoint)) return json({ error: 'Invalid subscription.' }, 400);
  try {
    await db(`push_subscriptions?endpoint=eq.${encodeURIComponent(b.endpoint)}`, { method: 'DELETE' });
    return json({ ok: true });
  } catch { return json({ error: 'Alerts are not set up yet.' }, 503); }
}

export function validateAlert(b: any): string | null {
  if (!b || typeof b !== 'object') return 'Invalid request.';
  if (!(PUSH_TOPICS as readonly string[]).includes(b.topic)) return 'Pick a topic.';
  if (typeof b.title !== 'string' || !b.title.trim() || b.title.trim().length > 80) return 'Headline is required (max 80 characters).';
  if (typeof b.body !== 'string' || b.body.trim().length > 140) return 'Message must be 140 characters or fewer.';
  if (typeof b.url !== 'string' || !/^\/(?!\/)[^\s]*$/.test(b.url) || b.url.length > 300) return 'Link must be a page on this site, starting with "/".';
  return null;
}

export async function handleSend(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!(await isStaff(token))) return json({ error: 'Staff only.' }, 401);
  if (limited('send:' + token.slice(-16), 6)) return json({ error: 'Slow down. Try again in a minute.' }, 429);

  const pub = env('VAPID_PUBLIC_KEY'), priv = env('VAPID_PRIVATE_KEY'), subject = env('VAPID_SUBJECT');
  if (!pub || !priv || !subject) return json({ error: 'Push alerts are not set up yet (VAPID keys missing).' }, 503);

  const b = await readJson(request);
  const problem = validateAlert(b);
  if (problem) return json({ error: problem }, 400);

  try {
    const eligibleRes = await db('rpc/push_eligible', { method: 'POST', body: JSON.stringify({ p_topic: b.topic, p_cap: MAX_ALERTS_PER_DAY }) });
    if (!eligibleRes.ok) return json({ error: 'Could not look up subscribers.' }, 502);
    const eligible: { id: string; endpoint: string }[] = await eligibleRes.json();

    const alertRes = await db('push_alerts?select=id', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ topic: b.topic, title: b.title.trim(), body: b.body.trim(), url: b.url }),
    });
    const alertRow = alertRes.ok ? (await alertRes.json())[0] : null;
    if (!alertRow) return json({ error: 'Could not save the alert.' }, 502);

    // Record deliveries BEFORE sending so the daily cap holds even if this run is cut short.
    if (eligible.length) {
      await db('push_deliveries', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(eligible.map(s => ({ subscription_id: s.id, alert_id: alertRow.id }))) });
    }

    let sent = 0, gone: string[] = [], failed = 0;
    for (let i = 0; i < eligible.length; i += 50) {
      const batch = eligible.slice(i, i + 50);
      const results = await Promise.all(batch.map(async s => ({ s, r: await sendOne(s.endpoint, await vapidHeader(s.endpoint, pub, priv, subject)) })));
      for (const { s, r } of results) { if (r === 'ok') sent++; else if (r === 'gone') gone.push(s.id); else failed++; }
    }
    if (gone.length) await db(`push_subscriptions?id=in.(${gone.join(',')})`, { method: 'DELETE' });
    await db(`push_alerts?id=eq.${alertRow.id}`, { method: 'PATCH', body: JSON.stringify({ recipients: sent }) });
    return json({ ok: true, eligible: eligible.length, sent, failed, removed: gone.length });
  } catch { return json({ error: 'Push alerts are not set up yet.' }, 503); }
}

// The service worker calls this after a payload-less push: "what was I sent?"
// Returns the newest alert not yet shown to THIS subscription, and marks it shown.
export async function handleLatest(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (limited('latest:' + ipOf(request), 30)) return json({ error: 'Too many requests.' }, 429);
  const b = await readJson(request);
  if (!b || !validEndpoint(b.endpoint)) return json({ error: 'Invalid subscription.' }, 400);
  try {
    const subRes = await db(`push_subscriptions?endpoint=eq.${encodeURIComponent(b.endpoint)}&select=id&limit=1`);
    const sub = subRes.ok ? (await subRes.json())[0] : null;
    if (!sub) return json({ alert: null });
    const dRes = await db(`push_deliveries?subscription_id=eq.${sub.id}&shown_at=is.null&order=sent_at.desc&limit=1&select=id,push_alerts(title,body,url,topic)`);
    const d = dRes.ok ? (await dRes.json())[0] : null;
    if (!d || !d.push_alerts) return json({ alert: null });
    await db(`push_deliveries?subscription_id=eq.${sub.id}&shown_at=is.null`, { method: 'PATCH', body: JSON.stringify({ shown_at: new Date().toISOString() }) });
    return json({ alert: d.push_alerts });
  } catch { return json({ alert: null }); }
}
