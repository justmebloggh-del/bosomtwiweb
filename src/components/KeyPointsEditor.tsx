import { useState } from 'react';
import { Sparkles, Loader2, AlertTriangle } from 'lucide-react';
import { approvalProblem, draftPoints, MAX_WORDS, toLines, wordCount, type KeyPointsState } from '../lib/summaries';

interface Props {
  value: KeyPointsState;
  onChange: (next: KeyPointsState) => void;
  title: string;
  content: string;
}

// Optional "Key points" panel inside the publish modal. AI only DRAFTS; nothing
// reaches readers until the matching approval box is ticked and the story saved.
// Failures here never block publishing.
export default function KeyPointsEditor({ value, onChange, title, content }: Props) {
  const [busy, setBusy] = useState<'en' | 'tw' | null>(null);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);

  const edit = (patch: Partial<KeyPointsState>) => onChange({ ...value, ...patch, touched: true });

  const draft = async (lang: 'en' | 'tw') => {
    setError(''); setWarnings([]); setBusy(lang);
    try {
      const out = lang === 'en'
        ? await draftPoints({ mode: 'en', title, content })
        : await draftPoints({ mode: 'tw', points: toLines(value.en).slice(0, 3) });
      setWarnings(out.warnings);
      // New AI text always needs a fresh human check.
      if (lang === 'en') edit({ en: out.points.join('\n'), enApproved: false, aiEn: true });
      else edit({ tw: out.points.join('\n'), twApproved: false, aiTw: true });
    } catch (e: any) {
      setError(e.message || 'The AI helper failed. You can write the points yourself.');
    } finally {
      setBusy(null);
    }
  };

  const enProblem = approvalProblem(value.en, 'en');
  const twProblem = approvalProblem(value.tw, 'tw');
  const box = 'w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm leading-relaxed focus:outline-none focus:border-ashanti-gold transition-all resize-none';
  const btn = 'min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 text-[11px] font-black uppercase tracking-widest text-slate-600 hover:border-ashanti-gold hover:text-ashanti-gold disabled:opacity-40';

  const overLimit = (text: string, lang: 'en' | 'tw') =>
    toLines(text).map((l, i) => (wordCount(l) > MAX_WORDS[lang] ? i + 1 : 0)).filter(Boolean);

  return (
    <details className="rounded-xl border border-slate-200 bg-white" open={!!(value.en || value.tw)}>
      <summary className="flex min-h-[44px] cursor-pointer select-none items-center gap-2 px-4 text-sm font-bold text-slate-700">
        <Sparkles size={15} className="text-ashanti-gold" aria-hidden="true" />
        Key points <span className="text-[11px] font-normal text-slate-400">optional · shown at the top of the story once approved</span>
      </summary>

      <div className="space-y-5 border-t border-slate-200 p-4">
        {/* English */}
        <section>
          <label htmlFor="kp-en" className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">English (one point per line, up to 3 to 5)</label>
          <textarea id="kp-en" rows={4} value={value.en} className={box}
            onChange={e => edit({ en: e.target.value, enApproved: false, aiEn: value.aiEn })}
            placeholder="Three short points, each under 25 words, using only facts from the story." />
          {overLimit(value.en, 'en').length > 0 && (
            <p className="mt-1 text-xs text-amber-700">Point {overLimit(value.en, 'en').join(', ')} is over {MAX_WORDS.en} words.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy !== null} onClick={() => draft('en')}>
              {busy === 'en' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {busy === 'en' ? 'Drafting…' : 'Draft key points'}
            </button>
          </div>
          <label className={`mt-3 flex min-h-[44px] items-start gap-3 text-sm ${enProblem ? 'text-slate-400' : 'text-slate-700'}`}>
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#D4A017]" checked={value.enApproved} disabled={!!enProblem}
              onChange={e => edit({ enApproved: e.target.checked })} />
            <span>I have checked these points against the story and approve them for readers.
              {enProblem && <span className="block text-xs">{enProblem}</span>}</span>
          </label>
        </section>

        {/* Twi */}
        <section className="border-t border-slate-100 pt-4">
          <label htmlFor="kp-tw" className="mb-1 block text-[11px] font-black uppercase tracking-widest text-slate-500">Twi (optional)</label>
          <textarea id="kp-tw" rows={4} value={value.tw} className={box} lang="tw"
            onChange={e => edit({ tw: e.target.value, twApproved: false, aiTw: value.aiTw })}
            placeholder="Write the Twi points by hand, or draft them from the English points." />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={btn} disabled={busy !== null || toLines(value.en).length < 3} onClick={() => draft('tw')}
              title={toLines(value.en).length < 3 ? 'Write the three English points first' : ''}>
              {busy === 'tw' ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {busy === 'tw' ? 'Drafting…' : 'Draft Twi from English'}
            </button>
          </div>
          <p className="mt-2 text-xs text-amber-700">
            Machine Twi is often wrong. It will NOT show on the website until a Twi speaker has read it and ticks the box below.
          </p>
          <label className={`mt-2 flex min-h-[44px] items-start gap-3 text-sm ${twProblem ? 'text-slate-400' : 'text-slate-700'}`}>
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#D4A017]" checked={value.twApproved} disabled={!!twProblem}
              onChange={e => edit({ twApproved: e.target.checked })} />
            <span>I speak Twi, I have read this Twi text, and it says the same as the English. Approve it for readers.
              {twProblem && <span className="block text-xs">{twProblem}</span>}</span>
          </label>
        </section>

        {error && <p role="alert" className="flex items-start gap-2 text-sm text-red-600"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{error}</p>}
        {warnings.length > 0 && (
          <ul role="status" className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            {warnings.map(w => <li key={w}>⚠ {w}</li>)}
          </ul>
        )}
        <p className="text-[11px] text-slate-400">AI drafts are suggestions only. You can publish the story without key points at any time.</p>
      </div>
    </details>
  );
}
