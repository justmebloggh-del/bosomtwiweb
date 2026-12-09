import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { PROJECT_COLUMNS, projectSlug, validateProject, formatDate, type ProjectRow, type ProjectUpdate } from '../lib/projects';
import { PROJECT_SECTORS, PROJECT_STATUSES, SECTOR_LABELS, STATUS_LABELS } from '../config/projects';

type Form = Partial<ProjectRow>;
const today = () => new Date().toISOString().slice(0, 10);
const blank = (): Form => ({ title: '', summary: '', community: '', sector: 'roads', status: 'planned', percent_complete: 0, budget_ghs: null, funder: '', contractor: '', start_date: null, expected_end_date: null, source: '', source_url: '', last_verified_at: today(), published: false });

// Staff: create/edit projects, publish them, and add dated progress updates.
export default function ProjectsAdmin() {
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data, error } = await supabase.from('projects').select(PROJECT_COLUMNS).order('updated_at', { ascending: false }).limit(300);
    if (error) setMsg({ ok: false, text: 'Could not load projects: ' + error.message });
    setRows((data || []) as unknown as ProjectRow[]);
  };
  useEffect(() => { load(); }, []);

  const open = async (r: ProjectRow | null) => {
    setMsg(null); setNote('');
    setForm(r ? { ...r } : blank());
    setUpdates([]);
    if (r) {
      const { data } = await supabase.from('project_updates').select('id,note,status,percent_complete,source,created_at').eq('project_id', r.id).order('created_at', { ascending: false }).limit(50);
      setUpdates((data || []) as unknown as ProjectUpdate[]);
    }
  };

  const set = (k: keyof ProjectRow, v: unknown) => setForm(f => ({ ...f, [k]: v }));
  const str = (v: string) => (v.trim() === '' ? null : v.trim());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const problem = validateProject(form);
    if (problem) { setMsg({ ok: false, text: problem }); return; }
    setBusy(true);
    const payload = {
      title: form.title!.trim(), summary: (form.summary || '').trim(), community: str(form.community || ''),
      sector: form.sector, status: form.status, percent_complete: Number(form.percent_complete),
      budget_ghs: form.budget_ghs === null || form.budget_ghs === undefined || String(form.budget_ghs) === '' ? null : Number(form.budget_ghs),
      funder: str(form.funder || ''), contractor: str(form.contractor || ''),
      start_date: form.start_date || null, expected_end_date: form.expected_end_date || null,
      source: form.source!.trim(), source_url: str(form.source_url || ''), last_verified_at: form.last_verified_at, published: !!form.published,
    };
    const res = form.id
      ? await supabase.from('projects').update(payload).eq('id', form.id)
      : await supabase.from('projects').insert({ ...payload, slug: projectSlug(payload.title) });
    setBusy(false);
    if (res.error) { setMsg({ ok: false, text: 'Save failed: ' + res.error.message }); return; }
    setMsg({ ok: true, text: form.published ? 'Saved and published.' : 'Saved as a draft (not public).' });
    setForm(null); load();
  };

  const addUpdate = async () => {
    if (!form?.id) return;
    if (note.trim().length < 3) { setMsg({ ok: false, text: 'Write the update first.' }); return; }
    const { error } = await supabase.from('project_updates').insert({
      project_id: form.id, note: note.trim(), status: form.status, percent_complete: Number(form.percent_complete), source: str(form.source || ''),
    });
    if (error) { setMsg({ ok: false, text: 'Could not add update: ' + error.message }); return; }
    // Recording an update also means we just checked the figures.
    await supabase.from('projects').update({ last_verified_at: today(), status: form.status, percent_complete: Number(form.percent_complete) }).eq('id', form.id);
    setNote(''); setMsg({ ok: true, text: 'Update added.' }); open({ ...(form as ProjectRow), last_verified_at: today() }); load();
  };

  const field = 'w-full border border-news-border rounded-xl px-3 py-2.5 text-sm bg-brand-surface text-news-text focus:outline-none focus:border-ashanti-gold';
  const lab = 'text-[10px] uppercase tracking-widest text-news-muted font-bold block mb-1';

  if (!form) {
    return (
      <div className="max-w-3xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">District projects</h2>
          <button type="button" onClick={() => open(null)} className="min-h-[44px] rounded-xl bg-ashanti-gold px-5 text-xs font-black uppercase tracking-widest text-black">New project</button>
        </div>
        {msg && <p role="status" className={`mb-3 text-xs font-bold ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>{msg.text}</p>}
        {rows.length === 0 && <p className="text-sm text-news-muted">No projects yet.</p>}
        <ul className="space-y-2">
          {rows.map(r => (
            <li key={r.id}>
              <button type="button" onClick={() => open(r)} className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-news-border bg-news-card px-4 py-3 text-left hover:border-ashanti-gold">
                <span className="min-w-0"><span className="block truncate text-sm font-bold">{r.title}</span>
                  <span className="text-xs text-news-muted">{SECTOR_LABELS[r.sector]} · {STATUS_LABELS[r.status]} · {r.percent_complete}% · checked {formatDate(r.last_verified_at)}</span></span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${r.published ? 'bg-green-500/15 text-green-300' : 'bg-news-border text-news-muted'}`}>{r.published ? 'Published' : 'Draft'}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-4 rounded-2xl border border-news-border bg-news-card p-6">
      <h2 className="text-lg font-bold">{form.id ? 'Edit project' : 'New project'}</h2>
      <p className="text-xs text-news-muted">Only publish figures you can source. Every project must say where its numbers come from and when you last checked them.</p>
      <div><label htmlFor="pj-title" className={lab}>Title</label><input id="pj-title" className={field} value={form.title || ''} onChange={e => set('title', e.target.value)} maxLength={140} required /></div>
      <div><label htmlFor="pj-sum" className={lab}>Summary</label><textarea id="pj-sum" className={field} rows={4} value={form.summary || ''} onChange={e => set('summary', e.target.value)} maxLength={2000} /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label htmlFor="pj-com" className={lab}>Community / town</label><input id="pj-com" className={field} value={form.community || ''} onChange={e => set('community', e.target.value)} /></div>
        <div><label htmlFor="pj-sec" className={lab}>Sector</label>
          <select id="pj-sec" className={field} value={form.sector} onChange={e => set('sector', e.target.value)}>{PROJECT_SECTORS.map(s => <option key={s} value={s}>{SECTOR_LABELS[s]}</option>)}</select></div>
        <div><label htmlFor="pj-st" className={lab}>Status</label>
          <select id="pj-st" className={field} value={form.status} onChange={e => set('status', e.target.value)}>{PROJECT_STATUSES.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select></div>
        <div><label htmlFor="pj-pc" className={lab}>Percent complete</label><input id="pj-pc" type="number" min={0} max={100} className={field} value={form.percent_complete ?? 0} onChange={e => set('percent_complete', e.target.value)} /></div>
        <div><label htmlFor="pj-bud" className={lab}>Budget (GH₵)</label><input id="pj-bud" type="number" min={0} step="0.01" className={field} value={form.budget_ghs ?? ''} onChange={e => set('budget_ghs', e.target.value)} /></div>
        <div><label htmlFor="pj-fun" className={lab}>Funder</label><input id="pj-fun" className={field} value={form.funder || ''} onChange={e => set('funder', e.target.value)} /></div>
        <div><label htmlFor="pj-con" className={lab}>Contractor</label><input id="pj-con" className={field} value={form.contractor || ''} onChange={e => set('contractor', e.target.value)} /></div>
        <div><label htmlFor="pj-sd" className={lab}>Start date</label><input id="pj-sd" type="date" className={field} value={form.start_date || ''} onChange={e => set('start_date', e.target.value)} /></div>
        <div><label htmlFor="pj-ed" className={lab}>Expected finish</label><input id="pj-ed" type="date" className={field} value={form.expected_end_date || ''} onChange={e => set('expected_end_date', e.target.value)} /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="pj-src" className={lab}>Source (required)</label><input id="pj-src" className={field} value={form.source || ''} onChange={e => set('source', e.target.value)} placeholder="e.g. District Assembly 2026 budget, site visit 3 Dec" required /></div>
        <div><label htmlFor="pj-url" className={lab}>Source link (optional)</label><input id="pj-url" className={field} value={form.source_url || ''} onChange={e => set('source_url', e.target.value)} placeholder="https://" /></div>
        <div><label htmlFor="pj-ver" className={lab}>Last checked</label><input id="pj-ver" type="date" className={field} value={form.last_verified_at || ''} onChange={e => set('last_verified_at', e.target.value)} required /></div>
      </div>
      <label className="flex min-h-[44px] items-center gap-2 text-sm font-bold">
        <input type="checkbox" className="h-4 w-4 accent-[#E09E2B]" checked={!!form.published} onChange={e => set('published', e.target.checked)} />
        Published (visible to the public)
      </label>

      {form.id && (
        <fieldset className="rounded-xl border border-news-border p-4">
          <legend className="px-1 text-xs font-bold uppercase tracking-widest text-news-muted">Progress updates</legend>
          <p className="text-xs text-news-muted mb-2">Uses the status and percent above, and marks the project as checked today.</p>
          <label htmlFor="pj-note" className="sr-only">Update note</label>
          <textarea id="pj-note" className={field} rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="What changed? e.g. Culverts finished; gravelling started." maxLength={1000} />
          <button type="button" onClick={addUpdate} className="mt-2 min-h-[44px] rounded-xl border border-ashanti-gold px-4 text-xs font-black uppercase tracking-widest text-ashanti-gold">Add update</button>
          <ul className="mt-3 space-y-2">{updates.map(u => <li key={u.id} className="text-xs"><span className="text-news-muted">{formatDate(u.created_at)}{u.percent_complete != null ? ` · ${u.percent_complete}%` : ''}:</span> {u.note}</li>)}</ul>
        </fieldset>
      )}

      {msg && <p role="status" className={`text-xs font-bold ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>{msg.text}</p>}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className="min-h-[44px] rounded-xl bg-ashanti-gold px-6 text-xs font-black uppercase tracking-widest text-black disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={() => { setForm(null); setMsg(null); }} className="min-h-[44px] rounded-xl border border-news-border px-6 text-xs font-black uppercase tracking-widest text-news-muted">Cancel</button>
      </div>
    </form>
  );
}
