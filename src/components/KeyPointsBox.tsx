import { useEffect, useState } from 'react';
import { ListChecks } from 'lucide-react';
import { getPublicSummary } from '../lib/summaries';

// "Key points" shown above the article body. Only languages an editor (English)
// or a Twi speaker (Twi) has approved are ever returned by the database, so this
// component simply shows what it is given. Renders nothing if there is nothing
// approved or the request fails.
export default function KeyPointsBox({ articleId }: { articleId: string }) {
  const [points, setPoints] = useState<{ en: string[]; tw: string[] } | null>(null);
  const [tab, setTab] = useState<'en' | 'tw'>('en');

  useEffect(() => {
    let live = true;
    setPoints(null); setTab('en');
    getPublicSummary(articleId).then(p => { if (live) { setPoints(p); setTab(p.en.length ? 'en' : 'tw'); } }, () => {});
    return () => { live = false; };
  }, [articleId]);

  if (!points || (!points.en.length && !points.tw.length)) return null;
  const hasBoth = points.en.length > 0 && points.tw.length > 0;
  const shown = tab === 'tw' ? points.tw : points.en;

  return (
    <section aria-labelledby="key-points-heading" className="mb-8 rounded-2xl border border-ashanti-gold/30 bg-ashanti-gold/5 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="key-points-heading" className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-ashanti-gold">
          <ListChecks size={15} aria-hidden="true" /> Key points
        </h2>
        {hasBoth && (
          <div role="tablist" aria-label="Language" className="flex overflow-hidden rounded-xl border border-news-border bg-news-card">
            {(['en', 'tw'] as const).map(l => (
              <button key={l} role="tab" type="button" aria-selected={tab === l} onClick={() => setTab(l)}
                className={`min-h-[44px] px-4 text-[11px] font-black uppercase tracking-widest focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold ${tab === l ? 'bg-ashanti-gold text-black' : 'text-news-muted hover:text-ashanti-gold'}`}>
                {l === 'en' ? 'English' : 'Twi'}
              </button>
            ))}
          </div>
        )}
      </div>
      <ul className="list-disc space-y-2 pl-5 text-base leading-relaxed text-news-text" lang={tab === 'tw' ? 'tw' : 'en'}>
        {shown.map(p => <li key={p}>{p}</li>)}
      </ul>
      <p className="mt-3 text-[11px] text-news-muted">
        {tab === 'tw' ? 'Twi version checked by a Twi speaker.' : 'Summary checked by our editors.'}
      </p>
    </section>
  );
}
