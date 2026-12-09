import { useEffect, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SITE_NAME, SITE_URL } from '../lib/seo';
import { DIGEST_UTM, WHATSAPP_CHANNEL_URL, withUtm } from '../lib/links';

interface DigestArticle {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  published_at: string;
  status?: string | null;
}

const DEFAULT_COUNT = 5;
const LIST_SIZE = 20;

function oneLine(text: string, max = 130): string {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(' ') > 60 ? cut.lastIndexOf(' ') : cut.length).trimEnd() + '…';
}

// WhatsApp formatting: *bold*, _italic_. Headlines are plain text on purpose —
// asterisks or underscores inside a headline would break the formatting.
export function buildDigestText(items: DigestArticle[], date = new Date()): string {
  const dateLine = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const lines: string[] = [`*${SITE_NAME}: Today's Digest*`, `_${dateLine}_`, ''];
  items.forEach((a, i) => {
    const link = withUtm(`${SITE_URL}/article/${a.slug}`, DIGEST_UTM);
    lines.push(`${i + 1}. *${a.title.replace(/[*_~]/g, '')}*`);
    const summary = oneLine(a.excerpt || '');
    if (summary) lines.push(summary);
    lines.push(link, '');
  });
  lines.push(`${SITE_NAME} | ${SITE_URL.replace('https://', '')}`, `Follow our WhatsApp Channel: ${WHATSAPP_CHANNEL_URL}`);
  return lines.join('\n');
}

export default function WhatsAppDigestPanel({ articles }: { articles: DigestArticle[] }) {
  // Only live stories: published, and not scheduled for the future.
  const live = useMemo(
    () =>
      articles
        .filter(a => (a.status || 'published') === 'published' && new Date(a.published_at).getTime() <= Date.now())
        .sort((a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime())
        .slice(0, LIST_SIZE),
    [articles],
  );

  const [picked, setPicked] = useState<string[] | null>(null); // null = use the newest five
  const selectedIds = picked ?? live.slice(0, DEFAULT_COUNT).map(a => a.id);
  const generated = useMemo(
    () => buildDigestText(live.filter(a => selectedIds.includes(a.id))),
    [live, selectedIds.join('|')], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const [text, setText] = useState(generated);
  useEffect(() => setText(generated), [generated]);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);

  const toggle = (id: string) =>
    setPicked(selectedIds.includes(id) ? selectedIds.filter(x => x !== id) : [...selectedIds, id]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      // Older browsers / blocked clipboard: fall back to selecting the text.
      const ta = document.getElementById('digest-text') as HTMLTextAreaElement | null;
      ta?.select();
      setCopied(document.execCommand?.('copy') ? 'ok' : 'fail');
    }
    setTimeout(() => setCopied(null), 2500);
  };

  return (
    <details className="mb-5 rounded-xl border border-news-border bg-news-card">
      <summary className="cursor-pointer select-none px-4 py-3 min-h-[44px] flex items-center text-sm font-bold">
        Today's WhatsApp digest
        <span className="ml-2 text-xs font-normal text-news-muted">post to the Channel</span>
      </summary>
      <div className="grid gap-4 border-t border-news-border p-4 lg:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-[10px] font-black uppercase tracking-widest text-news-muted">
            Stories ({selectedIds.length} selected, newest {LIST_SIZE})
          </legend>
          <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
            {live.length === 0 && <p className="text-sm text-news-muted">No published stories yet.</p>}
            {live.map(a => (
              <label key={a.id} className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-brand-surface">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(a.id)}
                  onChange={() => toggle(a.id)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#D4A017]"
                />
                <span className="text-sm leading-snug">
                  {a.title}
                  <span className="block text-[11px] text-news-muted">{new Date(a.published_at).toLocaleDateString('en-GB')}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col">
          <label htmlFor="digest-text" className="mb-2 text-[10px] font-black uppercase tracking-widest text-news-muted">
            Message (you can edit before copying)
          </label>
          <textarea
            id="digest-text"
            value={text}
            onChange={e => setText(e.target.value)}
            rows={14}
            className="w-full flex-1 rounded-lg border border-news-border bg-brand-surface p-3 font-mono text-xs leading-relaxed focus:border-ashanti-gold focus:outline-none"
          />
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={copy}
              disabled={!selectedIds.length}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-ashanti-gold px-5 text-xs font-black uppercase tracking-widest text-black transition-all hover:scale-105 disabled:opacity-40 disabled:hover:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ashanti-gold"
            >
              {copied === 'ok' ? <Check size={14} /> : <Copy size={14} />}
              {copied === 'ok' ? 'Copied' : 'Copy'}
            </button>
            <span role="status" aria-live="polite" className="text-xs text-news-muted">
              {copied === 'ok' && 'Copied. Paste it into the WhatsApp Channel.'}
              {copied === 'fail' && 'Copy failed. Select the text and copy it manually.'}
            </span>
          </div>
        </div>
      </div>
    </details>
  );
}
