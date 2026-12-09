// Shared by the notice pages and the edge functions: types, validation, slugs.
import { NOTICE_TYPES, type NoticeType } from '../config/notices';

export interface NoticePublic {
  id: string;
  type: NoticeType;
  title: string;
  slug: string;
  body?: string;
  photo_url: string | null;
  event_date: string | null;
  venue: string | null;
  town: string | null;
  created_at: string;
}

// Columns anonymous readers may select (contact and payment live in notice_private).
export const NOTICE_LIST_COLUMNS = 'id,type,title,slug,photo_url,event_date,venue,town,created_at';
export const NOTICE_DETAIL_COLUMNS = NOTICE_LIST_COLUMNS + ',body';

export interface NoticeSubmission {
  type: NoticeType;
  title: string;
  body: string;
  eventDate: string; // YYYY-MM-DD or ''
  venue: string;
  town: string;
  contactName: string;
  contactPhone: string;
  email: string; // optional, for the Paystack receipt
  photoFile: string; // file name returned by the upload, or ''
  website: string; // honeypot: must stay empty
}

// Ghana numbers: 024 123 4567, +233 24 123 4567 or 233241234567.
export function normalizeGhanaPhone(input: string): string | null {
  const digits = input.replace(/[\s\-()]/g, '').replace(/^\+/, '');
  if (/^0\d{9}$/.test(digits)) return '233' + digits.slice(1);
  if (/^233\d{9}$/.test(digits)) return digits;
  return null;
}

export const PHOTO_FILE_RE = /^[a-z0-9]{8,40}\.jpg$/;

// Returns an error message, or null when the submission is valid.
export function validateSubmission(s: NoticeSubmission): string | null {
  if (!(NOTICE_TYPES as readonly string[]).includes(s.type)) return 'Choose a notice type.';
  if (s.website) return 'Could not submit.'; // honeypot tripped
  if (s.title.trim().length < 5 || s.title.trim().length > 160) return 'The title must be 5 to 160 characters.';
  if (s.body.trim().length < 20 || s.body.trim().length > 5000) return 'The details must be 20 to 5,000 characters.';
  if (s.venue.length > 200 || s.town.length > 80) return 'The venue or town is too long.';
  if (s.eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(s.eventDate)) return 'The date is not valid.';
  if (s.contactName.trim().length < 2 || s.contactName.length > 100) return 'Enter the contact person’s name.';
  if (!normalizeGhanaPhone(s.contactPhone)) return 'Enter a valid Ghana phone number, like 024 123 4567.';
  if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) return 'That email address does not look right.';
  if (s.photoFile && !PHOTO_FILE_RE.test(s.photoFile)) return 'The photo upload was not recognised. Please upload it again.';
  return null;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/g, '');
}

export function noticeSlug(title: string, randomHex: string): string {
  return `${slugify(title) || 'notice'}-${randomHex.slice(0, 6)}`;
}
