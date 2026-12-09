// "Lite mode": less data, less motion. Saved in localStorage; when the reader
// has never chosen, it follows the browser's Data Saver setting
// (navigator.connection.saveData). Works outside React too (see supabase.ts).
import { useSyncExternalStore } from 'react';

const KEY = 'bw_lite_mode';
const EVENT = 'bw:lite-mode';

type Pref = 'on' | 'off' | null;

function readPref(): Pref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'on' || v === 'off' ? v : null;
  } catch {
    return null; // storage blocked (private mode): fall back to the Data Saver default
  }
}

function dataSaverOn(): boolean {
  return typeof navigator !== 'undefined' && (navigator as any).connection?.saveData === true;
}

export function isLiteMode(): boolean {
  if (typeof window === 'undefined') return false;
  const pref = readPref();
  return pref ? pref === 'on' : dataSaverOn();
}

function apply() {
  if (typeof document === 'undefined') return;
  if (isLiteMode()) document.documentElement.setAttribute('data-lite', '1');
  else document.documentElement.removeAttribute('data-lite');
}

export function setLiteMode(on: boolean): void {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
  apply();
  window.dispatchEvent(new Event(EVENT));
}

// Call once before the first render so the CSS rules apply immediately.
export function initLiteMode(): void {
  apply();
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb); // another tab changed it
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}

export function useLiteMode(): boolean {
  return useSyncExternalStore(subscribe, isLiteMode, () => false);
}

// Embed URLs without autoplay (Live page builds URLs with autoplay=1).
export function withoutAutoplay(url: string): string {
  return url.replace(/([?&])autoplay=1&?/i, '$1').replace(/[?&]$/, '');
}
