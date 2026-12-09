import { useEffect, useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import KenteBanner from '../components/KenteBanner';
import { supabase } from '../lib/supabase';
import { PROJECT_LIST_COLUMNS, formatGhs, formatDate, isStale, type ProjectRow } from '../lib/projects';
import { PROJECT_SECTORS, PROJECT_STATUSES, SECTOR_LABELS, STATUS_LABELS, STATUS_STYLES, type ProjectSector, type ProjectStatus } from '../config/projects';

type Item = Pick<ProjectRow, 'id' | 'slug' | 'title' | 'community' | 'sector' | 'status' | 'percent_complete' | 'budget_ghs' | 'last_verified_at'>;

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-news-border">
      <div className="h-full rounded-full bg-ashanti-gold" style={{ width: `${value}%` }} />
    </div>
  );
}

export default function ProjectsPage({ onOpenProject }: { onOpenProject: (slug: string) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sector, setSector] = useState<ProjectSector | ''>('');
  const [status, setStatus] = useState<ProjectStatus | ''>('');

  useEffect(() => {
    supabase.from('projects').select(PROJECT_LIST_COLUMNS)
      .eq('published', true) // staff share this client; never show their drafts here
      .order('updated_at', { ascending: false }).limit(500)
      .then(({ data, error: e }) => {
        if (e) setError('Could not load projects. Please try again.');
        setItems((data || []) as unknown as Item[]); setLoading(false);
      }, () => { setError('Could not load projects. Please try again.'); setLoading(false); });
  }, []);

  const shown = useMemo(() => items.filter(i => (!sector || i.sector === sector) && (!status || i.status === status)), [items, sector, status]);
  const field = 'min-h-[44px] rounded-xl border border-news-border bg-brand-surface px-3 text-sm text-news-text focus:border-ashanti-gold focus:outline-none';

  return (
    <div className="bg-news-bg text-news-text">
      <KenteBanner title="District Projects" badge="Bosomtwe District" description="What was promised, what it costs and how far along it is. Every entry names its source and the date we last checked it." />
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap gap-3">
          <label className="text-xs font-bold uppercase tracking-widest text-news-muted">Sector
            <select value={sector} onChange={e => setSector(e.target.value as ProjectSector | '')} className={`${field} mt-1 block`}>
              <option value="">All sectors</option>
              {PROJECT_SECTORS.map(s => <option key={s} value={s}>{SECTOR_LABELS[s]}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold uppercase tracking-widest text-news-muted">Status
            <select value={status} onChange={e => setStatus(e.target.value as ProjectStatus | '')} className={`${field} mt-1 block`}>
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
            </select>
          </label>
        </div>

        {error && <p role="alert" className="mt-6 text-sm text-red-400">{error}</p>}
        {loading && <p className="mt-10 text-center text-news-muted">Loading…</p>}
        {!loading && !error && shown.length === 0 && (
          <p className="mt-10 text-center text-news-muted">{items.length ? 'No projects match these filters.' : 'No projects have been published yet.'}</p>
        )}

        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {shown.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => onOpenProject(p.slug)}
                className="block h-full w-full rounded-2xl border border-news-border bg-news-card p-5 text-left transition-colors hover:border-ashanti-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-widest text-ashanti-gold">{SECTOR_LABELS[p.sector]}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLES[p.status]}`}>{STATUS_LABELS[p.status]}</span>
                </div>
                <h2 className="mt-2 font-heading text-lg font-bold leading-snug">{p.title}</h2>
                {p.community && <p className="mt-1 flex items-center gap-1.5 text-xs text-news-muted"><MapPin size={12} aria-hidden="true" />{p.community}</p>}
                <div className="mt-4"><ProgressBar value={p.percent_complete} label={`${p.title}: ${p.percent_complete}% complete`} /></div>
                <p className="mt-1 text-xs text-news-muted">{p.percent_complete}% complete · {formatGhs(p.budget_ghs)}</p>
                <p className={`mt-2 text-[11px] ${isStale(p.last_verified_at) ? 'text-amber-400' : 'text-news-muted'}`}>
                  Checked {formatDate(p.last_verified_at)}{isStale(p.last_verified_at) ? ' (may be out of date)' : ''}
                </p>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
