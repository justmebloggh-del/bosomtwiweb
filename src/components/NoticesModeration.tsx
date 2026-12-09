import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { NOTICE_TYPES, NOTICE_TYPE_LABELS, type NoticeType } from '../config/notices';
import type { User } from '../types';

interface PrivateRow {
  contact_name: string; contact_phone: string; payment_status: 'unpaid' | 'paid' | 'failed' | 'waived';
  amount_pesewas: number; payment_reference: string | null; paid_at: string | null;
}
interface Row {
  id: string; type: NoticeType; title: string; slug: string; body: string; photo_url: string | null;
  event_date: string | null; venue: string | null; town: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'expired'; rejection_reason: string | null; created_at: string;
  notice_private: PrivateRow | PrivateRow[] | null;
}

const priv = (r: Row): PrivateRow | null => (Array.isArray(r.notice_private) ? r.notice_private[0] ?? null : r.notice_private);
const FILTERS = ['pending', 'approved', 'rejected', 'expired', 'all'] as const;

export default function NoticesModeration({ user }: { user: User }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('pending');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Row>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const load = async () => {
    setLoading(true);
    let q = supabase.from('notices')
      .select('id,type,title,slug,body,photo_url,event_date,venue,town,status,rejection_reason,created_at,notice_private(contact_name,contact_phone,payment_status,amount_pesewas,payment_reference,paid_at)')
      .order('created_at', { ascending: false }).limit(100);
    if (filter !== 'all') q = q.eq('status', filter);
    const { data, error } = await q;
    if (error) setMsg('Could not load notices: ' + error.message);
    setRows((data || []) as unknown as Row[]);
    setLoading(false);
  };
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (label: string, op: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await op;
    setMsg(error ? `${label} failed: ${error.message}` : `${label} done.`);
    if (!error) { setOpen(null); setRejecting(null); setReason(''); await load(); }
  };

  const approve = (r: Row) => run('Approve', supabase.from('notices').update({ status: 'approved', approved_by: user.id }).eq('id', r.id));
  const reject = (r: Row) => {
    if (!reason.trim()) { setMsg('Give a reason for rejecting, so the family knows what to fix.'); return; }
    return run('Reject', supabase.from('notices').update({ status: 'rejected', rejection_reason: reason.trim() }).eq('id', r.id));
  };
  const expire = (r: Row) => run('Expire', supabase.from('notices').update({ status: 'expired' }).eq('id', r.id));
  const saveEdit = (r: Row) => run('Save', supabase.from('notices').update({
    type: edit.type ?? r.type, title: edit.title ?? r.title, body: edit.body ?? r.body,
    venue: edit.venue ?? r.venue, town: edit.town ?? r.town, event_date: (edit.event_date ?? r.event_date) || null,
  }).eq('id', r.id));
  const waive = (r: Row) => run('Waive fee', supabase.from('notice_private').update({ payment_status: 'waived' }).eq('notice_id', r.id));

  const inp = 'min-h-[44px] w-full rounded-lg border border-news-border bg-brand-surface px-3 text-sm';
  const badge = (s: string) => ({ paid: 'bg-green-100 text-green-700', waived: 'bg-blue-100 text-blue-700', unpaid: 'bg-amber-100 text-amber-700', failed: 'bg-red-100 text-red-700' } as Record<string, string>)[s] || 'bg-gray-100 text-gray-700';

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-lg font-bold">Notices</h2>
        {FILTERS.map(f => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={`min-h-[44px] rounded-full px-4 text-[10px] font-black uppercase tracking-widest ${filter === f ? 'bg-[#1a0a35] text-white' : 'border border-news-border bg-brand-surface text-news-muted hover:border-ashanti-gold'}`}>
            {f}
          </button>
        ))}
      </div>
      {msg && <p role="status" className="mb-3 text-sm text-news-muted">{msg}</p>}
      {loading && <p className="text-news-muted">Loading…</p>}
      {!loading && rows.length === 0 && <p className="py-10 text-center text-news-muted">Nothing here.</p>}

      <ul className="space-y-3">
        {rows.map(r => {
          const p = priv(r);
          const payable = p && (p.payment_status === 'paid' || p.payment_status === 'waived');
          const isOpen = open === r.id;
          return (
            <li key={r.id} className="rounded-xl border border-news-border bg-news-card">
              <button type="button" onClick={() => { setOpen(isOpen ? null : r.id); setEdit({}); setRejecting(null); }}
                className="flex min-h-[44px] w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left" aria-expanded={isOpen}>
                <span className="font-semibold">{r.title}</span>
                <span className="text-[10px] font-black uppercase tracking-widest text-ashanti-gold">{NOTICE_TYPE_LABELS[r.type]}</span>
                {p && <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${badge(p.payment_status)}`}>{p.payment_status}</span>}
                <span className="ml-auto text-[10px] font-black uppercase tracking-widest text-news-muted">{r.status}</span>
              </button>

              {isOpen && (
                <div className="space-y-4 border-t border-news-border p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-bold">Type
                      <select className={inp} value={edit.type ?? r.type} onChange={e => setEdit({ ...edit, type: e.target.value as NoticeType })}>
                        {NOTICE_TYPES.map(t => <option key={t} value={t}>{NOTICE_TYPE_LABELS[t]}</option>)}
                      </select></label>
                    <label className="text-xs font-bold">Date
                      <input type="date" className={inp} value={(edit.event_date ?? r.event_date) || ''} onChange={e => setEdit({ ...edit, event_date: e.target.value })} /></label>
                    <label className="text-xs font-bold sm:col-span-2">Title
                      <input className={inp} value={edit.title ?? r.title} onChange={e => setEdit({ ...edit, title: e.target.value })} /></label>
                    <label className="text-xs font-bold">Venue
                      <input className={inp} value={(edit.venue ?? r.venue) || ''} onChange={e => setEdit({ ...edit, venue: e.target.value })} /></label>
                    <label className="text-xs font-bold">Town
                      <input className={inp} value={(edit.town ?? r.town) || ''} onChange={e => setEdit({ ...edit, town: e.target.value })} /></label>
                    <label className="text-xs font-bold sm:col-span-2">Details
                      <textarea rows={8} className={inp + ' py-2'} value={edit.body ?? r.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></label>
                  </div>
                  {r.photo_url && <img src={r.photo_url} alt="" className="h-32 rounded-lg object-cover" />}

                  {p && (
                    <div className="rounded-lg bg-brand-surface p-3 text-xs leading-relaxed">
                      <strong>Private contact:</strong> {p.contact_name}, {p.contact_phone}<br />
                      <strong>Payment:</strong> GH₵ {(p.amount_pesewas / 100).toFixed(2)}, {p.payment_status}
                      {p.paid_at && ` on ${new Date(p.paid_at).toLocaleString('en-GB')}`}
                      {p.payment_reference && <> · ref <code>{p.payment_reference}</code></>}
                    </div>
                  )}
                  {r.rejection_reason && <p className="text-xs text-red-600">Rejected: {r.rejection_reason}</p>}

                  {rejecting === r.id && (
                    <div>
                      <label className="text-xs font-bold">Reason for rejecting (shown to staff only; contact the family)
                        <textarea rows={2} className={inp + ' py-2'} value={reason} onChange={e => setReason(e.target.value)} /></label>
                      <button type="button" onClick={() => reject(r)} className="mt-2 min-h-[44px] rounded-xl bg-red-600 px-5 text-xs font-black uppercase tracking-widest text-white">Confirm reject</button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => saveEdit(r)} className="min-h-[44px] rounded-xl border border-news-border px-4 text-xs font-black uppercase tracking-widest hover:border-ashanti-gold">Save edits</button>
                    {r.status !== 'approved' && (
                      <button type="button" disabled={!payable} onClick={() => approve(r)} title={payable ? '' : 'Not paid yet'}
                        className="min-h-[44px] rounded-xl bg-green-600 px-4 text-xs font-black uppercase tracking-widest text-white disabled:opacity-40">Approve</button>
                    )}
                    {r.status !== 'rejected' && <button type="button" onClick={() => setRejecting(r.id)} className="min-h-[44px] rounded-xl border border-red-300 px-4 text-xs font-black uppercase tracking-widest text-red-600">Reject</button>}
                    {r.status === 'approved' && <button type="button" onClick={() => expire(r)} className="min-h-[44px] rounded-xl border border-news-border px-4 text-xs font-black uppercase tracking-widest">Mark expired</button>}
                    {user.role === 'admin' && p && !payable && (
                      <button type="button" onClick={() => waive(r)} className="min-h-[44px] rounded-xl border border-blue-300 px-4 text-xs font-black uppercase tracking-widest text-blue-700">Waive fee</button>
                    )}
                  </div>
                  {!payable && r.status !== 'approved' && <p className="text-xs text-amber-700">This notice cannot be approved until it is paid (or an admin waives the fee).</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
