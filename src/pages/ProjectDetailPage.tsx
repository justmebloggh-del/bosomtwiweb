import { useEffect, useState } from 'react';
import { ArrowLeft, MapPin, ExternalLink, Flag } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PROJECT_COLUMNS, formatGhs, formatDate, isStale, type ProjectRow, type ProjectUpdate } from '../lib/projects';
import { SECTOR_LABELS, STATUS_LABELS, STATUS_STYLES } from '../config/projects';
import { ProgressBar } from './ProjectsPage';

export default function ProjectDetailPage({ slug, onBack }: { slug: string; onBack: () => void }) {
  const [p, setP] = useState<ProjectRow | null>(null);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    setState('loading');
    (async () => {
      try {
        const { data } = await supabase.from('projects').select(PROJECT_COLUMNS).eq('slug', slug).eq('published', true).maybeSingle();
        if (!data) { setState('missing'); return; }
        const row = data as unknown as ProjectRow;
        const { data: ups } = await supabase.from('project_updates').select('id,note,status,percent_complete,source,created_at')
          .eq('project_id', row.id).order('created_at', { ascending: false }).limit(50);
        setP(row); setUpdates((ups || []) as unknown as ProjectUpdate[]); setState('ready');
      } catch { setState('missing'); }
    })();
  }, [slug]);

  useEffect(() => {
    if (!p) return;
    const prev = document.title;
    document.title = `${p.title} | Bosomtwi Web`;
    const canon = document.querySelector('link[rel="canonical"]');
    const prevCanon = canon?.getAttribute('href') ?? null;
    canon?.setAttribute('href', `https://bosomtwiweb.com/projects/${p.slug}`);
    return () => { document.title = prev; if (prevCanon) canon?.setAttribute('href', prevCanon); };
  }, [p]);

  if (state === 'loading') return <p className="py-24 text-center text-news-muted">Loading…</p>;
  if (state === 'missing' || !p) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-heading text-2xl font-bold">Project not found</h1>
        <p className="mt-2 text-news-muted">It may have been removed or is not published yet.</p>
        <button type="button" onClick={onBack} className="mt-6 min-h-[44px] rounded-xl bg-ashanti-gold px-6 text-xs font-black uppercase tracking-widest text-black">All projects</button>
      </div>
    );
  }

  const stale = isStale(p.last_verified_at);
  const correction = `mailto:admin@bosomtwiweb.com?subject=${encodeURIComponent('Correction: ' + p.title)}`;
  const facts: [string, string | null][] = [
    ['Budget', formatGhs(p.budget_ghs)], ['Funder', p.funder], ['Contractor', p.contractor],
    ['Start date', p.start_date ? formatDate(p.start_date) : null], ['Expected finish', p.expected_end_date ? formatDate(p.expected_end_date) : null],
  ];

  return (
    <article className="mx-auto max-w-3xl bg-news-bg px-4 py-8 text-news-text sm:px-6">
      <button type="button" onClick={onBack} className="mb-6 inline-flex min-h-[44px] items-center gap-2 text-xs font-black uppercase tracking-widest text-news-muted hover:text-ashanti-gold">
        <ArrowLeft size={14} /> All projects
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[11px] font-black uppercase tracking-widest text-ashanti-gold">{SECTOR_LABELS[p.sector]}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLES[p.status]}`}>{STATUS_LABELS[p.status]}</span>
      </div>
      <h1 className="mt-1 font-heading text-3xl font-bold leading-tight">{p.title}</h1>
      {p.community && <p className="mt-2 flex items-center gap-1.5 text-sm text-news-muted"><MapPin size={14} aria-hidden="true" />{p.community}</p>}

      <div className="mt-6"><ProgressBar value={p.percent_complete} label={`${p.percent_complete}% complete`} /></div>
      <p className="mt-1 text-sm text-news-muted">{p.percent_complete}% complete</p>

      {p.summary && <p className="mt-6 whitespace-pre-line text-base leading-relaxed">{p.summary}</p>}

      <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}><dt className="text-[11px] font-bold uppercase tracking-widest text-news-muted">{k}</dt><dd className="text-sm">{v}</dd></div>
        ))}
      </dl>

      <section aria-labelledby="proj-source" className={`mt-8 rounded-2xl border p-4 text-sm ${stale ? 'border-amber-500/40 bg-amber-500/10' : 'border-news-border bg-news-card'}`}>
        <h2 id="proj-source" className="text-[11px] font-black uppercase tracking-widest text-news-muted">Where this comes from</h2>
        <p className="mt-1">{p.source}{p.source_url && <> · <a href={p.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-ashanti-gold underline">Source <ExternalLink size={12} aria-hidden="true" /></a></>}</p>
        <p className="mt-1 text-xs text-news-muted">Last checked {formatDate(p.last_verified_at)}.{stale && ' This has not been re-checked for over 90 days, so the figures may be out of date.'}</p>
        <a href={correction} className="mt-3 inline-flex min-h-[44px] items-center gap-2 text-xs font-bold uppercase tracking-widest text-news-muted hover:text-ashanti-gold"><Flag size={13} aria-hidden="true" /> Report an error</a>
      </section>

      <section aria-labelledby="proj-updates" className="mt-8">
        <h2 id="proj-updates" className="font-heading text-xl font-bold">Progress updates</h2>
        {updates.length === 0 ? <p className="mt-2 text-sm text-news-muted">No updates yet.</p> : (
          <ol className="mt-4 space-y-4 border-l border-news-border pl-5">
            {updates.map(u => (
              <li key={u.id} className="relative">
                <span aria-hidden="true" className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-ashanti-gold" />
                <p className="text-xs text-news-muted">{formatDate(u.created_at)}{u.status ? ` · ${STATUS_LABELS[u.status]}` : ''}{u.percent_complete != null ? ` · ${u.percent_complete}%` : ''}</p>
                <p className="mt-0.5 text-sm">{u.note}</p>
                {u.source && <p className="text-xs text-news-muted">Source: {u.source}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
