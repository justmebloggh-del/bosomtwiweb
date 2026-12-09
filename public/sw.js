/* Bosomtwi Web service worker: makes the site installable and readable offline.
 *
 * What it caches (and nothing else):
 *   - App shell: index.html plus the JS/CSS the home page and article pages need.
 *     The list is injected at build time by scripts/generate-sw.mjs; other
 *     /assets/ files are cached the first time they are used (they are hashed,
 *     so a cached copy never goes stale).
 *   - Article headlines list (Supabase REST): NETWORK-FIRST. A fresh copy is used
 *     whenever the network answers; the saved copy is used only if the network
 *     fails or is slow, and only for 24 hours.
 *   - Article and notice photos from Supabase storage: stale-while-revalidate,
 *     capped at 60 files.
 *   - Page navigations: network-first; offline falls back to the app shell, and
 *     the app then reads saved articles from IndexedDB (see src/lib/offlineStore.ts).
 *
 * Never cached: /api/ (payments), admin/logged-in requests, anything non-GET.
 * Placeholders below are replaced at build time; in dev this file is not registered.
 */
const VERSION = /*VERSION*/'dev';
const PRECACHE = /*PRECACHE*/[];

const SHELL = 'bw-shell-' + VERSION;
const IMG = 'bw-img-v1';
const DATA = 'bw-data-v1';
const KEEP = [SHELL, IMG, DATA];
const MAX_IMAGES = 60;
const DATA_TTL_MS = 24 * 60 * 60 * 1000;
const SLOW_NETWORK_MS = 4000;
const STAMP = 'x-bw-cached-at';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // One failed file must not block the install, so add them individually.
    await Promise.all(['/index.html', ...PRECACHE].map(u => cache.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return; // payments etc: always straight to the network
    if (url.pathname.startsWith('/assets/')) return event.respondWith(cacheFirst(req));
    if (req.mode === 'navigate') return event.respondWith(navigate(req));
    return;
  }
  if (url.hostname.endsWith('.supabase.co')) {
    if (isArticleList(url, req)) return event.respondWith(networkFirstData(req));
    if (url.pathname.includes('/storage/v1/') && url.pathname.includes('/public/')) return event.respondWith(swrImage(req));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function navigate(req) {
  try {
    return await fetch(req);
  } catch {
    const cache = await caches.open(SHELL);
    return (await cache.match('/index.html')) || new Response('You are offline.', { status: 503, headers: { 'content-type': 'text/plain' } });
  }
}

// Only the public headlines query, and only when the request is anonymous
// (Authorization equals the public anon key). Staff/logged-in responses may
// include drafts, so they are never stored.
function isArticleList(url, req) {
  if (!url.pathname.endsWith('/rest/v1/articles')) return false;
  const q = decodeURIComponent(url.search);
  if (!q.includes('select=id,title,slug,category,author,published_at,excerpt') || q.includes('content')) return false;
  const apikey = req.headers.get('apikey');
  return !!apikey && req.headers.get('authorization') === 'Bearer ' + apikey;
}

async function stamped(res) {
  const headers = new Headers(res.headers);
  headers.set(STAMP, String(Date.now()));
  return new Response(await res.clone().blob(), { status: res.status, statusText: res.statusText, headers });
}

async function networkFirstData(req) {
  const cache = await caches.open(DATA);
  const hit = await cache.match(req.url, { ignoreVary: true });
  const fresh = hit && Date.now() - Number(hit.headers.get(STAMP) || 0) < DATA_TTL_MS;
  const go = async () => {
    const res = await fetch(req);
    if (res.ok) cache.put(req.url, await stamped(res));
    return res;
  };
  if (!fresh) return go(); // nothing usable saved: just wait for the network
  try {
    return await Promise.race([go(), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), SLOW_NETWORK_MS))]);
  } catch {
    return hit; // offline or very slow: show the saved headlines
  }
}

async function swrImage(req) {
  const cache = await caches.open(IMG);
  const hit = await cache.match(req.url);
  const refresh = (async () => {
    try {
      // <img> requests are opaque (no-cors); re-ask with CORS so the copy has a normal size in the cache.
      const res = await fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' }));
      if (res.ok) {
        await cache.put(req.url, res.clone());
        const keys = await cache.keys();
        for (let i = 0; i < keys.length - MAX_IMAGES; i++) await cache.delete(keys[i]); // oldest first
      }
      return res;
    } catch { return null; }
  })();
  if (hit) { refresh.catch(() => {}); return hit; }
  return (await refresh) || fetch(req);
}

// ── Push alerts (opt-in; see src/lib/push.ts) ──
// The push itself carries no text. We ask our own server what to show, so the
// alert never passes through the browser vendor's push service. Browsers require
// a visible notification for every push, so if the lookup fails we show a generic one.
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let alert = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const res = await fetch('/api/push/latest', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        if (res.ok) alert = (await res.json()).alert;
      }
    } catch { /* fall through to the generic notification */ }
    await self.registration.showNotification(alert ? alert.title : 'Bosomtwi Web', {
      body: alert ? alert.body : 'New update. Tap to read the latest news.',
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: 'bw-alert',
      data: { url: alert && alert.url ? alert.url : '/' },
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || '/';
  const target = new URL(raw, self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin + '/'; // same-site only
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && 'navigate' in w) { await w.focus(); return w.navigate(url); }
    }
    return self.clients.openWindow(url);
  })());
});
