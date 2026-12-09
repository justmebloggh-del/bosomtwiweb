// Shared outbound-link constants and helpers (WhatsApp, Google, UTM tagging).
import { SITE_URL } from './seo';

export const WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/0029VaDxjSPKgsNn2w0XDI1k';

// TODO(owner): set the newsroom's WhatsApp tip-line number here, digits only
// in international format (Ghana: 233 + number without the leading 0, e.g.
// '233XXXXXXXXX'). No number was found in the codebase, so none is invented:
// while this is empty, the "Send us a tip on WhatsApp" buttons are hidden.
export const WHATSAPP_TIP_NUMBER = '';

export const WHATSAPP_TIP_GREETING =
  'Hello Bosomtwi Web, I have a news tip: ';

// Plain link for readers when Google's button script is blocked or slow.
export const GOOGLE_FAVORITES_URL = 'https://www.google.com/preferences/favorites?q=bosomtwiweb.com';

export function whatsappTipUrl(): string | null {
  const digits = WHATSAPP_TIP_NUMBER.replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(WHATSAPP_TIP_GREETING)}`;
}

export interface Utm {
  source: string;
  medium: string;
  campaign: string;
}

// Adds utm_* params to a URL without overwriting any already present.
export function withUtm(url: string, utm: Utm): string {
  try {
    const u = new URL(url, SITE_URL);
    if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', utm.source);
    if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', utm.medium);
    if (!u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign', utm.campaign);
    return u.toString();
  } catch {
    return url;
  }
}

// Digest links, matching the tags the newsroom uses on the WhatsApp Channel.
export const DIGEST_UTM: Utm = { source: 'whatsapp', medium: 'channel', campaign: 'daily_digest' };

// Reader-initiated shares from article pages (kept distinct from the Channel digest).
export const SHARE_CAMPAIGN = 'article_share';
export function shareUtm(source: 'whatsapp' | 'facebook' | 'twitter'): Utm {
  return { source, medium: 'social', campaign: SHARE_CAMPAIGN };
}

// Clean URL (no query/hash) of the current page, for building share links.
export function currentPageUrl(): string {
  if (typeof window === 'undefined') return SITE_URL;
  return window.location.origin + window.location.pathname;
}
