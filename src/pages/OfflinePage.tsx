import { useEffect, useState } from 'react';
import { WifiOff, Trash2 } from 'lucide-react';
import { clearSaved, listSaved, MAX_SAVED, type SavedArticle } from '../lib/offlineStore';

interface Props { onOpen: (a: SavedArticle) => void; onHome: () => void }

export default function OfflinePage({ onOpen, onHome }: Props) {
  const [items, setItems] = useState<SavedArticle[] | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => { listSaved().then(setItems); }, []);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  return (
    <div className="min-h-screen bg-news-bg text-news-text">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex items-center gap-3">
          <WifiOff size={22} className="text-ashanti-gold" aria-hidden="true" />
          <h1 className="font-heading text-2xl font-bold">Saved articles</h1>
        </div>
        <p className="mb-6 text-sm text-news-muted">
          {online ? 'You are online. ' : 'You are offline. '}
          The last {MAX_SAVED} stories you opened are kept on this device for two weeks, so you can read them without data.
        </p>

        {items === null && <p className="text-news-muted">Loading…</p>}
        {items?.length === 0 && (
          <div className="rounded-2xl border border-news-border bg-news-card p-8 text-center">
            <p className="font-bold">Nothing saved yet</p>
            <p className="mt-1 text-sm text-news-muted">Stories you open while online appear here automatically.</p>
            <button type="button" onClick={onHome} className="mt-5 min-h-[44px] rounded-xl bg-ashanti-gold px-6 text-xs font-black uppercase tracking-widest text-black">Go to the homepage</button>
          </div>
        )}

        <ul className="space-y-3">
          {items?.map(a => (
            <li key={a.slug}>
              <a href={`/article/${a.slug}`}
                onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onOpen(a); }}
                className="block min-h-[44px] rounded-2xl border border-news-border bg-news-card p-4 transition-all hover:border-ashanti-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
                <span className="text-[10px] font-black uppercase tracking-widest text-ashanti-gold">{a.category}</span>
                <h2 className="mt-0.5 font-heading text-base font-bold leading-snug">{a.title}</h2>
                <p className="mt-1 text-xs text-news-muted">
                  {new Date(a.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · saved {new Date(a.savedAt).toLocaleDateString('en-GB')}
                </p>
              </a>
            </li>
          ))}
        </ul>

        {!!items?.length && (
          <button type="button" onClick={async () => { await clearSaved(); setItems([]); }}
            className="mt-8 inline-flex min-h-[44px] items-center gap-2 text-xs font-bold uppercase tracking-widest text-news-muted hover:text-red-600">
            <Trash2 size={14} aria-hidden="true" /> Remove all saved articles
          </button>
        )}
      </div>
    </div>
  );
}
