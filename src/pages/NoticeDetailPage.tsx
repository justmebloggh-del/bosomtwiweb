import { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, MapPin, Link as LinkIcon, Check } from 'lucide-react';
import { supabase, optimizedImageUrl } from '../lib/supabase';
import { NOTICE_TYPE_LABELS } from '../config/notices';
import { NOTICE_DETAIL_COLUMNS, type NoticePublic } from '../lib/notices';
import { currentPageUrl, withUtm } from '../lib/links';
import { formatNoticeDate } from './NoticesPage';

interface Props { slug: string; onBack: () => void }

export default function NoticeDetailPage({ slug, onBack }: Props) {
  const [notice, setNotice] = useState<NoticePublic | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setState('loading');
    supabase.from('notices').select(NOTICE_DETAIL_COLUMNS).eq('slug', slug).eq('status', 'approved').maybeSingle()
      .then(({ data }) => {
        if (!data) { setState('missing'); return; }
        setNotice(data as unknown as NoticePublic); setState('ready');
      }, () => setState('missing'));
  }, [slug]);

  // Keep the tab title and link-preview tags right on client-side navigation.
  // (Crawlers and WhatsApp previews read the tags middleware.ts injects.)
  useEffect(() => {
    if (!notice) return;
    const prev = document.title;
    document.title = `${notice.title} | Bosomtwi Web`;
    const canon = document.querySelector('link[rel="canonical"]');
    const prevCanon = canon?.getAttribute('href') ?? null;
    canon?.setAttribute('href', `https://bosomtwiweb.com/notices/${notice.slug}`);
    return () => { document.title = prev; if (prevCanon) canon?.setAttribute('href', prevCanon); };
  }, [notice]);

  if (state === 'loading') return <p className="py-24 text-center text-news-muted">Loading…</p>;
  if (state === 'missing' || !notice) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-heading text-2xl font-bold">Notice not found</h1>
        <p className="mt-2 text-news-muted">It may have been removed or has not been approved yet.</p>
        <button type="button" onClick={onBack} className="mt-6 min-h-[44px] rounded-xl bg-ashanti-gold px-6 text-xs font-black uppercase tracking-widest text-black">All notices</button>
      </div>
    );
  }

  const shareUrl = withUtm(currentPageUrl(), { source: 'whatsapp', medium: 'social', campaign: 'notice_share' });
  const waHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${notice.title} ${shareUrl}`)}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(currentPageUrl()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  return (
    <article className="mx-auto max-w-3xl bg-news-bg px-4 py-8 text-news-text sm:px-6">
      <button type="button" onClick={onBack} className="mb-6 inline-flex min-h-[44px] items-center gap-2 text-xs font-black uppercase tracking-widest text-news-muted hover:text-ashanti-gold">
        <ArrowLeft size={14} /> All notices
      </button>
      <span className="text-[11px] font-black uppercase tracking-widest text-ashanti-gold">{NOTICE_TYPE_LABELS[notice.type]}</span>
      <h1 className="mt-1 font-heading text-3xl font-bold leading-tight">{notice.title}</h1>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-news-muted">
        {notice.event_date && <span className="inline-flex items-center gap-1.5"><Calendar size={14} />{formatNoticeDate(notice.event_date)}</span>}
        {(notice.venue || notice.town) && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{[notice.venue, notice.town].filter(Boolean).join(', ')}</span>}
      </p>
      {notice.photo_url && (
        <img src={optimizedImageUrl(notice.photo_url, 800)} alt={`Photo for ${notice.title}`} width={800} height={800}
          className="mt-6 max-h-[28rem] w-full rounded-2xl object-contain bg-brand-surface" />
      )}
      <div className="mt-6 whitespace-pre-line text-base leading-relaxed">{notice.body}</div>
      <div className="mt-8 flex flex-wrap gap-3 border-t border-news-border pt-6">
        <a href={waHref} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#25D366] px-5 text-xs font-black uppercase tracking-widest text-white hover:bg-[#1ebe59]">
          Share on WhatsApp
        </a>
        <button type="button" onClick={copy}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-news-border px-5 text-xs font-black uppercase tracking-widest hover:border-ashanti-gold hover:text-ashanti-gold">
          {copied ? <Check size={14} /> : <LinkIcon size={14} />} {copied ? 'Link copied' : 'Copy link'}
        </button>
      </div>
    </article>
  );
}
