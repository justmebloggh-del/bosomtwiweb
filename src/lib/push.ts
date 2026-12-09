// Browser side of opt-in push alerts. Nothing here runs until the reader taps the
// switch: we never ask for notification permission on page load.
// Works only where the service worker is registered (production builds).
import { PUSH_TOPICS } from '../config/push';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
const TOPIC_KEY = 'bw_push_topics';

export type PushSupport = 'ok' | 'unsupported' | 'ios-install' | 'not-configured';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  if (!VAPID) return 'not-configured';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (ios && !standalone) return 'ios-install'; // iOS only allows web push for installed web apps
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

export function savedTopics(): string[] {
  try {
    const t = JSON.parse(localStorage.getItem(TOPIC_KEY) || 'null');
    if (Array.isArray(t)) return t.filter(x => (PUSH_TOPICS as readonly string[]).includes(x));
  } catch { /* ignore */ }
  return ['Breaking'];
}

const toKey = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
};

async function registration() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Alerts need the installed site. Try again after the page has fully loaded.')), 5000)),
  ]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  try { return await (await registration()).pushManager.getSubscription(); } catch { return null; }
}

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Something went wrong. Try again.');
}

// Turns alerts on (asks the browser for permission) or updates the topics.
export async function enableAlerts(topics: string[]): Promise<void> {
  if (pushSupport() !== 'ok') throw new Error('Alerts are not available on this device.');
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in your browser settings to get alerts.');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(VAPID!) });
  }
  await post('/api/push/subscribe', { endpoint: sub.endpoint, topics });
  try { localStorage.setItem(TOPIC_KEY, JSON.stringify(topics)); } catch { /* ignore */ }
}

export async function disableAlerts(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  try { await post('/api/push/unsubscribe', { endpoint }); } catch { /* the server also drops dead endpoints on its next send */ }
}
