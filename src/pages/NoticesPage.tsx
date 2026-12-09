import { useEffect, useState } from 'react';
import { Search, MapPin, Calendar } from 'lucide-react';
import KenteBanner from '../components/KenteBanner';
import { supabase, optimizedImageUrl } from '../lib/supabase';
import { NOTICE_TYPES, NOTICE_TYPE_LABELS, type NoticeType } from '../config/notices';
import { NOTICE_LIST_COLUMNS, type NoticePublic } from '../lib/notices';

const PAGE_SIZE = 24;

export function formatNoticeDate(d: string | null): string {
  if (!d) return '';
  return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

interface Props { onOpenNotice: (slug: string) => void; onPlaceNotice: () => void }

export default function NoticesPage({ onOpenNotice, onPlaceNotice }: Props) {
  const [type, setType] = useState<NoticeType | ''>('');
  const [town, setTown] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState({ town: '', search: '' });
  const [items, setItems] = useState<NoticePublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced({ town: town.trim(), search: search.trim() }), 350);
    return () => clearTimeout(t);
  }, [town, search]);

  // PostgREST filter values: strip characters that would change the query's meaning.
  const clean = (s: string) => s.replace(/[%,()*\\]/g, ' ').trim();

  const load = async (offset: number) => {
    setLoading(true); setError('');
    let q = supabase.from('notices').select(NOTICE_LIST_COLUMNS)
      .eq('status', 'approved') // staff are signed in to the same client; never show their pending rows here
      .order('created_at', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);
    if (type) q = q.eq('type', type);
    if (debounced.town) q = q.ilike('town', `%${clean(debounced.town)}%`);
    if (debounced.search) q = q.or(`title.ilike.%${clean(debounced.search)}%,venue.ilike.%${clean(debounced.search)}%`);
    const { data, error } = await q;
    if (error) { setError('Could not load notices. Please try again.'); setLoading(false); return; }
    const rows = (data || []) as unknown as NoticePublic[];
    setItems(prev => (offset === 0 ? rows : [...prev, ...rows]));
    setHasMore(rows.length === PAGE_SIZE);
    setLoading(false);
  };

  useEffect(() => { load(0); }, [type, debounced.town, debounced.search]); // eslint-disable-line react-hooks/exhaustive-deps

  const input = 'min-h-[44px] w-full rounded-xl border border-news-border bg-news-card px-4 text-sm focus:border-ashanti-gold focus:outline-none';

  return (
    <div className="min-h-screen bg-news-bg text-news-text">
      <KenteBanner title="Notices" badge="Funerals · Obituaries · Announcements"
        description="Funeral announcements, obituaries, memorials, thanksgiving services and public notices for the Bosomtwe District and the Ashanti Region." />
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="notice-search" className="sr-only">Search notices</label>
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-news-muted" />
            <input id="notice-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or venue"
              className={input + ' pl-11'} />
          </div>
          <div className="sm:w-56">
            <label htmlFor="notice-town" className="sr-only">Town</label>
            <input id="notice-town" value={town} onChange={e => setTown(e.target.value)} placeholder="Town, e.g. Kuntanase" className={input} />
          </div>
          <button type="button" onClick={onPlaceNotice}
            className="min-h-[44px] rounded-xl bg-ashanti-gold px-5 text-xs font-black uppercase tracking-widest text-black hover:scale-105 transition-all">
            Place a notice
          </button>
        </div>

        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by type">
          {(['', ...NOTICE_TYPES] as const).map(t => (
            <button key={t || 'all'} type="button" aria-pressed={type === t} onClick={() => setType(t)}
              className={`min-h-[44px] rounded-full px-4 text-[11px] font-black uppercase tracking-widest transition-all ${
                type === t ? 'bg-[#1a0a35] text-white' : 'border border-news-border bg-brand-surface text-news-muted hover:border-ashanti-gold hover:text-ashanti-gold'}`}>
              {t ? NOTICE_TYPE_LABELS[t] : 'All'}
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mb-4 text-sm text-red-600">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="py-16 text-center text-news-muted">No notices match your search.</p>
        )}

        <ul className="grid gap-4 sm:grid-cols-2">
          {items.map(n => (
            <li key={n.id}>
              <a href={`/notices/${n.slug}`}
                onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onOpenNotice(n.slug); }}
                className="flex min-h-[44px] gap-4 rounded-2xl border border-news-border bg-news-card p-4 transition-all hover:border-ashanti-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
                {n.photo_url ? (
                  <img src={optimizedImageUrl(n.photo_url, 160)} alt="" loading="lazy" width={80} height={80}
                    className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                ) : <div className="h-20 w-20 shrink-0 rounded-xl bg-brand-surface" aria-hidden="true" />}
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-widest text-ashanti-gold">{NOTICE_TYPE_LABELS[n.type]}</span>
                  <h2 className="mt-0.5 font-heading text-base font-bold leading-snug">{n.title}</h2>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-news-muted">
                    {n.town && <span className="inline-flex items-center gap-1"><MapPin size={11} />{n.town}</span>}
                    {n.event_date && <span className="inline-flex items-center gap-1"><Calendar size={11} />{formatNoticeDate(n.event_date)}</span>}
                  </p>
                </div>
              </a>
            </li>
          ))}
        </ul>

        {hasMore && (
          <div className="mt-8 text-center">
            <button type="button" disabled={loading} onClick={() => load(items.length)}
              className="min-h-[44px] rounded-xl border border-news-border px-6 text-xs font-black uppercase tracking-widest hover:border-ashanti-gold hover:text-ashanti-gold disabled:opacity-50">
              {loading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
        {loading && items.length === 0 && <p className="py-16 text-center text-news-muted">Loading…</p>}
      </div>
    </div>
  );
}
