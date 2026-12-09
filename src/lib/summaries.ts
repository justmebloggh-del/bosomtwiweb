// Client helpers for article "key points" (English + Twi).
// Drafting calls the server (/api/summarize, Gemini key stays there); saving writes
// to the staff-only article_summaries table; readers get approved text via the
// get_article_summary() database function. See supabase/article_summaries.sql.
import { supabase } from './supabase';

export const MAX_POINTS = 5;
export const MAX_WORDS = { en: 25, tw: 40 } as const;

export interface KeyPointsState {
  en: string;            // one point per line
  tw: string;
  enApproved: boolean;   // an editor has checked the English text
  twApproved: boolean;   // a Twi speaker has checked the Twi text
  aiEn: boolean;         // the current text started as an AI draft
  aiTw: boolean;
  touched: boolean;      // edited in this session (so it needs saving)
  existed: boolean;      // a saved row already exists
}

export const EMPTY_KEY_POINTS: KeyPointsState = {
  en: '', tw: '', enApproved: false, twApproved: false, aiEn: false, aiTw: false, touched: false, existed: false,
};

export const toLines = (text: string): string[] =>
  text.split('\n').map(l => l.replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, '').trim()).filter(Boolean);

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

// Why this text cannot be approved yet, or null when it can.
export function approvalProblem(text: string, lang: 'en' | 'tw'): string | null {
  const lines = toLines(text);
  if (lines.length === 0) return 'Add at least one key point first.';
  if (lines.length > MAX_POINTS) return `Use at most ${MAX_POINTS} points.`;
  const long = lines.findIndex(l => wordCount(l) > MAX_WORDS[lang]);
  if (long >= 0) return `Point ${long + 1} is over ${MAX_WORDS[lang]} words.`;
  return null;
}

export async function loadSummary(articleId: string): Promise<KeyPointsState | null> {
  const { data, error } = await supabase.from('article_summaries')
    .select('summary_en,summary_tw,summary_status,summary_tw_status,ai_drafted_en,ai_drafted_tw')
    .eq('article_id', articleId).maybeSingle();
  if (error || !data) return null;
  return {
    en: data.summary_en || '', tw: data.summary_tw || '',
    enApproved: data.summary_status === 'approved', twApproved: data.summary_tw_status === 'approved',
    aiEn: !!data.ai_drafted_en, aiTw: !!data.ai_drafted_tw, touched: false, existed: true,
  };
}

// The database stamps WHO approved and WHEN (a trigger), so the browser only says "approved".
export async function saveSummary(articleId: string, kp: KeyPointsState): Promise<void> {
  const en = toLines(kp.en).join('\n'), tw = toLines(kp.tw).join('\n');
  const { error } = await supabase.from('article_summaries').upsert({
    article_id: articleId,
    summary_en: en || null, summary_tw: tw || null,
    summary_status: kp.enApproved && en && !approvalProblem(en, 'en') ? 'approved' : 'draft',
    summary_tw_status: kp.twApproved && tw && !approvalProblem(tw, 'tw') ? 'approved' : 'draft',
    ai_drafted_en: kp.aiEn, ai_drafted_tw: kp.aiTw,
  }, { onConflict: 'article_id' });
  if (error) throw new Error(error.message);
}

export interface Draft { points: string[]; warnings: string[] }

// Asks the server for an AI draft. Throws an Error whose message is safe to show the editor.
export async function draftPoints(body: { mode: 'en'; title: string; content: string } | { mode: 'tw'; points: string[] }): Promise<Draft> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in again to use the AI helper.');
  let res: Response;
  try {
    res = await fetch('/api/summarize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the AI helper. You can write the points yourself and publish as normal.');
  }
  const out = await res.json().catch(() => ({} as any));
  if (!res.ok) throw new Error(out.error || 'The AI helper failed. You can write the points yourself.');
  return { points: out.points as string[], warnings: (out.warnings as string[]) || [] };
}

// What readers see: approved languages only (the function enforces it).
export async function getPublicSummary(articleId: string): Promise<{ en: string[]; tw: string[] }> {
  const { data, error } = await supabase.rpc('get_article_summary', { p_article_id: articleId });
  const row = !error && Array.isArray(data) ? data[0] : null;
  return { en: toLines(row?.summary_en || ''), tw: toLines(row?.summary_tw || '') };
}
