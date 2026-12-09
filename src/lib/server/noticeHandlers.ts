// Request handlers for the notice payment flow, written against the Web
// Request/Response API so they run unchanged as Vercel Edge functions (api/*.ts)
// and under the local Express server (server.ts).
//
// Secrets are read from environment variables ON THE SERVER ONLY:
//   PAYSTACK_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY (+ SUPABASE_URL / VITE_SUPABASE_URL)
import { noticeAmountPesewas, NOTICE_CURRENCY, type NoticeType } from '../../config/notices';
import { noticeSlug, normalizeGhanaPhone, validateSubmission, type NoticeSubmission } from '../notices';
import { getSupabaseConfig, SITE_URL } from '../seo';
import { initializeTransaction, isValidWebhookSignature, paystackSecret, verifyTransaction } from './paystack';

function env(name: string): string {
  return (typeof process !== 'undefined' && process.env && process.env[name]) || '';
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// Minimal PostgREST client using the service-role key (bypasses RLS). Server only.
async function db(path: string, init: RequestInit = {}): Promise<Response> {
  const { url } = getSupabaseConfig();
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Server is missing SUPABASE_SERVICE_ROLE_KEY or the Supabase URL.');
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  });
}

function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes))).map(b => b.toString(16).padStart(2, '0')).join('');
}

// POST /api/notices/checkout: validate, store as pending, start payment.
export async function handleCheckout(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!paystackSecret()) return json({ error: 'Payments are not set up yet. Please email admin@bosomtwiweb.com.' }, 503);

  const raw = await request.text();
  if (raw.length > 20_000) return json({ error: 'Request too large.' }, 413);
  let s: NoticeSubmission;
  try { s = JSON.parse(raw); } catch { return json({ error: 'Invalid request.' }, 400); }

  const problem = validateSubmission(s);
  if (problem) return json({ error: problem }, 400);

  const type = s.type as NoticeType;
  const amount = noticeAmountPesewas(type); // price comes from the server's config, never the browser
  const phone = normalizeGhanaPhone(s.contactPhone)!;
  const reference = `bwn_${randomHex(12)}`;
  const slug = noticeSlug(s.title.trim(), randomHex(4));
  const { url: sbUrl } = getSupabaseConfig();
  const photoUrl = s.photoFile ? `${sbUrl}/storage/v1/object/public/notice-photos/${s.photoFile}` : null;

  try {
    const ins = await db('notices?select=id', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        type, title: s.title.trim(), slug, body: s.body.trim(), photo_url: photoUrl,
        event_date: s.eventDate || null, venue: s.venue.trim() || null, town: s.town.trim() || null,
      }),
    });
    const rows: any = await ins.json().catch(() => null);
    const noticeId = rows?.[0]?.id as string | undefined;
    if (!ins.ok || !noticeId) return json({ error: 'Could not save your notice. Please try again.' }, 500);

    const priv = await db('notice_private', {
      method: 'POST',
      body: JSON.stringify({
        notice_id: noticeId, contact_name: s.contactName.trim(), contact_phone: phone,
        payment_reference: reference, amount_pesewas: amount, payment_status: amount === 0 ? 'waived' : 'unpaid',
      }),
    });
    if (!priv.ok) {
      await db(`notices?id=eq.${noticeId}`, { method: 'DELETE' });
      return json({ error: 'Could not save your notice. Please try again.' }, 500);
    }

    if (amount === 0) return json({ ok: true, free: true, reference });

    try {
      const email = s.email.trim() || `${phone}@payers.bosomtwiweb.com`; // Paystack requires an email
      const init = await initializeTransaction({
        email, amountPesewas: amount, reference,
        callbackUrl: `${SITE_URL}/notices/submit`,
        metadata: { notice_id: noticeId, type },
      });
      return json({ ok: true, authorizationUrl: init.authorizationUrl, reference });
    } catch (err: any) {
      await db(`notices?id=eq.${noticeId}`, { method: 'DELETE' }); // don't leave an unpayable row behind
      return json({ error: err?.message || 'Could not start the payment.' }, 502);
    }
  } catch (err: any) {
    return json({ error: 'The service is temporarily unavailable.' }, 503);
  }
}

// Confirms a payment with Paystack and records it. Used by both the webhook and
// the return-page check. Idempotent: only an unpaid row is updated, and the paid
// amount and currency must match what we charged.
async function settle(reference: string): Promise<'paid' | 'pending' | 'failed' | 'unknown'> {
  const sel = await db(`notice_private?payment_reference=eq.${encodeURIComponent(reference)}&select=notice_id,amount_pesewas,payment_status&limit=1`);
  const rows: any = await sel.json().catch(() => null);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return 'unknown';
  if (row.payment_status === 'paid' || row.payment_status === 'waived') return 'paid';

  const v = await verifyTransaction(reference);
  if (!v) return 'pending';
  if (v.status === 'success') {
    if (v.amount !== row.amount_pesewas || v.currency !== NOTICE_CURRENCY) return 'failed'; // wrong amount: never mark paid
    await db(`notice_private?payment_reference=eq.${encodeURIComponent(reference)}&payment_status=neq.paid`, {
      method: 'PATCH',
      body: JSON.stringify({ payment_status: 'paid', paid_at: new Date().toISOString() }),
    });
    return 'paid';
  }
  if (v.status === 'failed') {
    await db(`notice_private?payment_reference=eq.${encodeURIComponent(reference)}&payment_status=eq.unpaid`, {
      method: 'PATCH', body: JSON.stringify({ payment_status: 'failed' }),
    });
    return 'failed';
  }
  return 'pending'; // abandoned / ongoing: the payer may still approve on their phone
}

// GET /api/notices/verify?reference=...: the page the payer returns to calls this.
// Returns only a status; the browser's claim of success is never trusted.
export async function handleVerify(request: Request): Promise<Response> {
  const reference = new URL(request.url).searchParams.get('reference') || '';
  if (!/^bwn_[a-f0-9]{24}$/.test(reference)) return json({ error: 'Invalid reference.' }, 400);
  try {
    return json({ status: await settle(reference) });
  } catch {
    return json({ status: 'pending' });
  }
}

// POST /api/paystack-webhook: Paystack tells us a payment succeeded.
export async function handleWebhook(request: Request): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const raw = await request.text(); // the signature covers the raw bytes, so don't re-serialise
  if (!(await isValidWebhookSignature(raw, request.headers.get('x-paystack-signature')))) {
    return json({ error: 'Bad signature' }, 401);
  }
  try {
    const event = JSON.parse(raw);
    const reference = event?.data?.reference;
    if (event?.event === 'charge.success' && typeof reference === 'string' && reference.startsWith('bwn_')) {
      await settle(reference); // re-verifies with Paystack, so the payload alone is not trusted
    }
  } catch { /* acknowledge anyway so Paystack doesn't retry a malformed event forever */ }
  return json({ received: true });
}

