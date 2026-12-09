// Offline reading: keeps the last 20 articles a reader opened in IndexedDB so
// they can be read with no connection. Copies expire after 14 days. Everything
// is best-effort: if IndexedDB is unavailable (private mode) the site simply
// behaves as before.
import type { Article } from '../types';

const DB_NAME = 'bw-offline';
const STORE = 'articles';
export const MAX_SAVED = 20;
export const SAVED_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface SavedArticle {
  id: string; title: string; slug: string; category: string; author: string;
  publishedAt: string; excerpt: string; image: string; content: string; savedAt: number;
}

function open(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'slug' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise(resolve => { tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); tx.onabort = () => resolve(); });
}

function all(db: IDBDatabase): Promise<SavedArticle[]> {
  return new Promise(resolve => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as SavedArticle[]) || []);
    req.onerror = () => resolve([]);
  });
}

// Newest first, expired copies dropped.
export async function listSaved(): Promise<SavedArticle[]> {
  const db = await open();
  if (!db) return [];
  const rows = (await all(db)).filter(r => Date.now() - r.savedAt < SAVED_TTL_MS);
  db.close();
  return rows.sort((a, b) => b.savedAt - a.savedAt);
}

export async function getSaved(slug: string): Promise<SavedArticle | null> {
  return (await listSaved()).find(r => r.slug === slug) ?? null;
}

// Call with a fully loaded article (content present). Re-opening an article
// refreshes its saved copy and moves it to the front.
export async function saveArticle(a: Article): Promise<void> {
  if (!a.content || !a.slug) return;
  const db = await open();
  if (!db) return;
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put({
    id: a.id, title: a.title, slug: a.slug, category: a.category, author: a.author,
    publishedAt: a.publishedAt, excerpt: a.excerpt, image: a.image, content: a.content, savedAt: Date.now(),
  } satisfies SavedArticle);
  await done(tx);

  // Trim: drop expired copies, then everything beyond the newest MAX_SAVED.
  const rows = (await all(db)).sort((x, y) => y.savedAt - x.savedAt);
  const drop = rows.filter((r, i) => i >= MAX_SAVED || Date.now() - r.savedAt >= SAVED_TTL_MS);
  if (drop.length) {
    const t2 = db.transaction(STORE, 'readwrite');
    drop.forEach(r => t2.objectStore(STORE).delete(r.slug));
    await done(t2);
  }
  db.close();
}

export async function clearSaved(): Promise<void> {
  const db = await open();
  if (!db) return;
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).clear();
  await done(tx);
  db.close();
}

// Saved copy → the Article shape the app already uses.
export function savedToArticle(s: SavedArticle): Article {
  return { id: s.id, title: s.title, slug: s.slug, category: s.category, author: s.author, publishedAt: s.publishedAt, excerpt: s.excerpt, image: s.image, content: s.content };
}
