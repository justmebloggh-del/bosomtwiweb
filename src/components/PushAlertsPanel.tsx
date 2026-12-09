import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { PUSH_TOPICS, MAX_ALERTS_PER_DAY } from '../config/push';
import { pushSupport, currentSubscription, enableAlerts, disableAlerts, savedTopics } from '../lib/push';

// Opt-in news alerts. Collapsed by default; nothing is requested until the reader taps the switch.
export default function PushAlertsPanel({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const support = pushSupport();
  const [on, setOn] = useState(false);
  const [topics, setTopics] = useState<string[]>(savedTopics());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { if (support === 'ok') currentSubscription().then(s => setOn(!!s)); }, [support]);

  if (support === 'not-configured') return null; // feature not switched on for this deployment

  const muted = tone === 'dark' ? 'text-white/50' : 'text-news-muted';
  const text = tone === 'dark' ? 'text-white/70' : 'text-news-text/80';

  const run = async (fn: () => Promise<void>, done = '') => {
    setBusy(true); setMsg('');
    try { await fn(); setMsg(done); } catch (e: any) { setMsg(e.message || 'Something went wrong.'); }
    setBusy(false);
  };

  const toggleSwitch = () => run(async () => {
    if (on) { await disableAlerts(); setOn(false); }
    else { await enableAlerts(topics); setOn(true); }
  }, on ? 'Alerts turned off.' : 'Alerts are on.');

  const toggleTopic = (t: string) => {
    const next = topics.includes(t) ? topics.filter(x => x !== t) : [...topics, t];
    if (!next.length) return; // keep at least one topic
    setTopics(next);
    if (on) run(() => enableAlerts(next), 'Saved.');
  };

  return (
    <details className="group">
      <summary className={`flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-sm font-medium ${text} focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold`}>
        <Bell size={15} aria-hidden="true" className={on ? 'text-ashanti-gold' : ''} />
        News alerts: {on ? 'On' : 'Off'}
      </summary>
      <div className="pb-3 pl-6">
        {support === 'ios-install' && <p className={`text-xs ${muted}`}>On iPhone, add this site to your Home Screen first (Share → Add to Home Screen), then open it from there to turn on alerts.</p>}
        {support === 'unsupported' && <p className={`text-xs ${muted}`}>This browser does not support news alerts.</p>}
        {support === 'ok' && (
          <>
            <p className={`text-xs ${muted} mb-2`}>Breaking news only. We send at most {MAX_ALERTS_PER_DAY} alerts a day. Turn off any time.</p>
            <fieldset className="mb-2 grid grid-cols-2 gap-x-3">
              <legend className="sr-only">Alert topics</legend>
              {PUSH_TOPICS.map(t => (
                <label key={t} className={`flex min-h-[44px] items-center gap-2 text-xs ${text}`}>
                  <input type="checkbox" checked={topics.includes(t)} onChange={() => toggleTopic(t)} className="h-4 w-4 accent-[#E09E2B]" />
                  {t}
                </label>
              ))}
            </fieldset>
            <button type="button" onClick={toggleSwitch} disabled={busy}
              className="min-h-[44px] rounded-lg bg-ashanti-gold px-4 text-xs font-black uppercase tracking-widest text-black disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              {busy ? 'Please wait…' : on ? 'Turn off alerts' : 'Turn on alerts'}
            </button>
          </>
        )}
        <p role="status" className={`mt-2 text-xs ${muted}`}>{msg}</p>
      </div>
    </details>
  );
}
