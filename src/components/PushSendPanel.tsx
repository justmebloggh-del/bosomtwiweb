import { useEffect, useState } from 'react';
import { Send, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PUSH_TOPICS, MAX_ALERTS_PER_DAY } from '../config/push';

// Staff: send a push alert to opted-in readers. Each reader gets at most
// MAX_ALERTS_PER_DAY a day (enforced on the server), so a send may reach fewer people than are subscribed.
export default function PushSendPanel() {
  const [topic, setTopic] = useState<string>('Breaking');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});

  const loadCounts = async () => {
    const { data } = await supabase.rpc('push_topic_counts');
    if (Array.isArray(data)) setCounts(Object.fromEntries(data.map((r: any) => [r.topic, Number(r.subscribers)])));
  };
  useEffect(() => { loadCounts(); }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Send this alert to everyone following "${topic}"? It cannot be recalled.`)) return;
    setBusy(true); setStatus(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Sign in again.');
      const res = await fetch('/api/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ topic, title, body, url }),
      });
      const out = await res.json().catch(() => ({} as any));
      if (!res.ok) throw new Error(out.error || 'Could not send.');
      setStatus({ ok: true, text: `Sent to ${out.sent} of ${out.eligible} eligible readers${out.failed ? ` (${out.failed} failed)` : ''}.` });
      setTitle(''); setBody(''); loadCounts();
    } catch (err: any) {
      setStatus({ ok: false, text: err.message || 'Could not send.' });
    }
    setBusy(false);
  };

  const field = 'w-full border border-news-border rounded-xl px-4 py-3 text-sm bg-brand-surface text-news-text placeholder:text-news-muted focus:outline-none focus:border-ashanti-gold';
  const label = 'text-[10px] uppercase tracking-widest text-news-muted font-bold block mb-1.5';
  return (
    <form onSubmit={send} className="bg-news-card rounded-2xl border border-news-border shadow-sm p-6 space-y-4 mt-6">
      <h3 className="text-lg font-bold">Send a push alert</h3>
      <p className="text-xs text-news-muted">Only for genuine breaking news. Readers opted in, and each gets at most {MAX_ALERTS_PER_DAY} a day.</p>
      <div>
        <label htmlFor="pa-topic" className={label}>Topic</label>
        <select id="pa-topic" value={topic} onChange={e => setTopic(e.target.value)} className={field}>
          {PUSH_TOPICS.map(t => <option key={t} value={t}>{t}{counts[t] != null ? ` (${counts[t]} subscribers)` : ''}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="pa-title" className={label}>Headline ({title.length}/80)</label>
        <input id="pa-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={80} required className={field} />
      </div>
      <div>
        <label htmlFor="pa-body" className={label}>Message, optional ({body.length}/140)</label>
        <input id="pa-body" value={body} onChange={e => setBody(e.target.value)} maxLength={140} className={field} />
      </div>
      <div>
        <label htmlFor="pa-url" className={label}>Opens page (must start with /)</label>
        <input id="pa-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="/article/your-slug" required className={field} />
      </div>
      {status && <p role="status" className={`text-xs font-bold ${status.ok ? 'text-green-400' : 'text-red-400'}`}>{status.text}</p>}
      <button type="submit" disabled={busy || !title.trim()}
        className="flex min-h-[44px] items-center gap-2 px-5 bg-ashanti-gold text-black font-black text-xs uppercase tracking-widest rounded-xl hover:opacity-90 disabled:opacity-50">
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
        {busy ? 'Sending…' : 'Send alert'}
      </button>
    </form>
  );
}
