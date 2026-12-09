import { slugify } from './notices';
import { PROJECT_SECTORS, PROJECT_STATUSES, STALE_AFTER_DAYS, type ProjectSector, type ProjectStatus } from '../config/projects';

export interface ProjectRow {
  id: string; slug: string; title: string; summary: string; community: string | null;
  sector: ProjectSector; status: ProjectStatus; percent_complete: number; budget_ghs: number | null;
  funder: string | null; contractor: string | null; start_date: string | null; expected_end_date: string | null;
  source: string; source_url: string | null; last_verified_at: string; published: boolean; updated_at: string;
}
export interface ProjectUpdate {
  id: string; note: string; status: ProjectStatus | null; percent_complete: number | null; source: string | null; created_at: string;
}

export const PROJECT_COLUMNS = 'id,slug,title,summary,community,sector,status,percent_complete,budget_ghs,funder,contractor,start_date,expected_end_date,source,source_url,last_verified_at,published,updated_at';
export const PROJECT_LIST_COLUMNS = 'id,slug,title,community,sector,status,percent_complete,budget_ghs,last_verified_at';

export function projectSlug(title: string): string {
  return `${slugify(title) || 'project'}-${Math.random().toString(36).slice(2, 8)}`;
}

export const formatGhs = (n: number | null) =>
  n == null ? 'Not stated' : 'GH₵ ' + Number(n).toLocaleString('en-GH', { maximumFractionDigits: 0 });

export function formatDate(d: string | null): string {
  if (!d) return '';
  return new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function isStale(lastVerified: string, now = Date.now()): boolean {
  return now - new Date(lastVerified + 'T00:00:00').getTime() > STALE_AFTER_DAYS * 86_400_000;
}

// Returns a message for the editor, or null if the form is fine to save.
export function validateProject(p: Partial<ProjectRow>): string | null {
  if (!p.title || p.title.trim().length < 3) return 'Give the project a title.';
  if (!p.sector || !(PROJECT_SECTORS as readonly string[]).includes(p.sector)) return 'Choose a sector.';
  if (!p.status || !(PROJECT_STATUSES as readonly string[]).includes(p.status)) return 'Choose a status.';
  const pct = Number(p.percent_complete);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) return 'Progress must be between 0 and 100.';
  if (p.status === 'completed' && pct !== 100) return 'A completed project must be 100% complete.';
  if (p.status === 'planned' && pct !== 0) return 'A planned project that has not started should be 0%.';
  if (p.budget_ghs != null && Number(p.budget_ghs) < 0) return 'Budget cannot be negative.';
  if (!p.source || p.source.trim().length < 3) return 'Say where these figures come from (the source).';
  if (p.source_url && !/^https?:\/\//.test(p.source_url)) return 'The source link must start with http:// or https://.';
  if (!p.last_verified_at) return 'Enter the date you last checked these figures.';
  if (p.start_date && p.expected_end_date && p.expected_end_date < p.start_date) return 'The expected end date is before the start date.';
  return null;
}
