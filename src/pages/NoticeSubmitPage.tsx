import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle, Loader2, AlertCircle, Upload, X } from 'lucide-react';
import KenteBanner from '../components/KenteBanner';
import { supabase } from '../lib/supabase';
import { compressImage } from '../lib/imageCompress';
import { NOTICE_PRICES_GHS, NOTICE_TYPES, NOTICE_TYPE_LABELS, type NoticeType } from '../config/notices';
import { validateSubmission, type NoticeSubmission } from '../lib/notices';

const EMPTY: NoticeSubmission = {
  type: 'funeral', title: '', body: '', eventDate: '', venue: '', town: '',
  contactName: '', contactPhone: '', email: '', photoFile: '', website: '',
};

type PayState = 'idle' | 'checking' | 'paid' | 'pending' | 'failed' | 'unknown';

function randomName(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, '0')).join('') + '.jpg';
}

export default function NoticeSubmitPage({ onViewNotices }: { onViewNotices: () => void }) {
  const [form, setForm] = useState<NoticeSubmission>(EMPTY);
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [freeDone, setFreeDone] = useState(false);
  const [pay, setPay] = useState<PayState>('idle');
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof NoticeSubmission>(k: K, v: NoticeSubmission[K]) => setForm(f => ({ ...f, [k]: v }));

  // Returning from Paystack: ?reference=... (Paystack also adds ?trxref=...).
  // We ask OUR server to confirm the payment with Paystack; the URL alone proves nothing.
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const reference = params.get('reference') || params.get('trxref') || '';
  useEffect(() => {
    if (!reference) return;
    let cancelled = false;
    let tries = 0;
    setPay('checking');
    const check = async () => {
      try {
        const res = await fetch(`/api/notices/verify?reference=${encodeURIComponent(reference)}`);
        const { status } = await res.json();
        if (cancelled) return;
        if (status === 'paid') return setPay('paid');
        if (status === 'failed') return setPay('failed');
        if (status === 'unknown') return setPay('unknown');
      } catch { /* network blip: keep trying */ }
      if (++tries < 8) setTimeout(check, 4000); // mobile money approval can take a minute
      else if (!cancelled) setPay('pending');
    };
    check();
    return () => { cancelled = true; };
  }, [reference]);

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) { setError('Please choose an image file.'); return; }
    try {
      const blob = await compressImage(file);
      if (photo) URL.revokeObjectURL(photo.preview);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch (e: any) { setError(e.message || 'Could not read that photo.'); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const problem = validateSubmission(form);
    if (problem) { setError(problem); return; }
    setBusy(true);
    try {
      let photoFile = '';
      if (photo) {
        photoFile = randomName();
        const { error: upErr } = await supabase.storage.from('notice-photos').upload(photoFile, photo.blob, { contentType: 'image/jpeg' });
        if (upErr) throw new Error('The photo could not be uploaded. Try again or remove it.');
      }
      const res = await fetch('/api/notices/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, photoFile }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
      if (out.free) { setFreeDone(true); return; }
      window.location.href = out.authorizationUrl; // Paystack's hosted mobile money checkout
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'min-h-[44px] w-full rounded-xl border border-news-border bg-news-card px-4 text-sm focus:border-ashanti-gold focus:outline-none';
  const label = 'mb-1.5 block text-[11px] font-black uppercase tracking-widest text-news-muted';
  const price = NOTICE_PRICES_GHS[form.type as NoticeType];

  // ── Result screens ──
  if (reference || freeDone) {
    const msg = freeDone || pay === 'paid'
      ? { icon: <CheckCircle size={40} className="text-green-600" />, title: 'Payment received', text: 'Thank you. Our editors will review your notice and publish it once approved, usually within 24 hours.' }
      : pay === 'failed'
        ? { icon: <AlertCircle size={40} className="text-red-600" />, title: 'Payment was not completed', text: 'No money was taken for this attempt. You can place the notice again.' }
        : pay === 'unknown'
          ? { icon: <AlertCircle size={40} className="text-red-600" />, title: 'We could not find that payment', text: 'If money left your account, email admin@bosomtwiweb.com with your mobile money reference.' }
          : pay === 'pending'
            ? { icon: <AlertCircle size={40} className="text-amber-600" />, title: 'Still waiting for payment', text: 'If you approved the mobile money prompt, this page can take a few minutes to update. Check again shortly.' }
            : { icon: <Loader2 size={40} className="animate-spin text-ashanti-gold" />, title: 'Confirming your payment…', text: 'Please keep this page open.' };
    return (
      <div className="min-h-screen bg-news-bg text-news-text">
        <KenteBanner title="Place a Notice" badge="Notices" description="" />
        <div role="status" className="mx-auto max-w-lg px-4 py-16 text-center">
          <div className="mb-4 flex justify-center">{msg.icon}</div>
          <h2 className="font-heading text-2xl font-bold">{msg.title}</h2>
          <p className="mt-2 text-news-muted">{msg.text}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {pay === 'pending' && <button type="button" onClick={() => window.location.reload()} className="min-h-[44px] rounded-xl bg-ashanti-gold px-6 text-xs font-black uppercase tracking-widest text-black">Check again</button>}
            <button type="button" onClick={onViewNotices} className="min-h-[44px] rounded-xl border border-news-border px-6 text-xs font-black uppercase tracking-widest hover:border-ashanti-gold hover:text-ashanti-gold">View notices</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-news-bg text-news-text">
      <KenteBanner title="Place a Notice" badge="Notices"
        description="Announce a funeral, obituary, memorial, thanksgiving or public notice. Pay by mobile money; our editors review every notice before it goes live." />
      <form onSubmit={submit} noValidate className="mx-auto max-w-2xl space-y-5 px-4 py-10 sm:px-6">
        <div>
          <label htmlFor="n-type" className={label}>Notice type</label>
          <select id="n-type" value={form.type} onChange={e => set('type', e.target.value as NoticeType)} className={field}>
            {NOTICE_TYPES.map(t => <option key={t} value={t}>{NOTICE_TYPE_LABELS[t]}</option>)}
          </select>
          <p className="mt-1.5 text-xs text-news-muted">{price > 0 ? <>Price: <strong>GH₵ {price.toFixed(2)}</strong>, paid by mobile money after you submit.</> : 'This notice type is free.'}</p>
        </div>
        <div>
          <label htmlFor="n-title" className={label}>Title</label>
          <input id="n-title" required maxLength={160} value={form.title} onChange={e => set('title', e.target.value)} className={field}
            placeholder="e.g. Final funeral rites of Opanin Kwame Mensah" />
        </div>
        <div>
          <label htmlFor="n-body" className={label}>Details</label>
          <textarea id="n-body" required rows={8} maxLength={5000} value={form.body} onChange={e => set('body', e.target.value)}
            className={field + ' py-3'} placeholder="Full announcement: family, programme, order of service, contact for the family…" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="n-date" className={label}>Date (optional)</label>
            <input id="n-date" type="date" value={form.eventDate} onChange={e => set('eventDate', e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="n-town" className={label}>Town</label>
            <input id="n-town" maxLength={80} value={form.town} onChange={e => set('town', e.target.value)} className={field} placeholder="e.g. Kuntanase" />
          </div>
        </div>
        <div>
          <label htmlFor="n-venue" className={label}>Venue (optional)</label>
          <input id="n-venue" maxLength={200} value={form.venue} onChange={e => set('venue', e.target.value)} className={field} />
        </div>

        <div>
          <span className={label}>Photo (optional)</span>
          <input ref={fileRef} id="n-photo" type="file" accept="image/*" className="sr-only" onChange={e => choosePhoto(e.target.files?.[0])} />
          {photo ? (
            <div className="relative inline-block">
              <img src={photo.preview} alt="Chosen photo preview" className="h-40 w-40 rounded-xl object-cover" />
              <button type="button" aria-label="Remove photo" onClick={() => { URL.revokeObjectURL(photo.preview); setPhoto(null); if (fileRef.current) fileRef.current.value = ''; }}
                className="absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/80 text-white"><X size={16} /></button>
              <p className="mt-1 text-[11px] text-news-muted">Reduced to {(photo.blob.size / 1024).toFixed(0)} KB</p>
            </div>
          ) : (
            <label htmlFor="n-photo" className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-news-border text-xs font-bold uppercase tracking-widest text-news-muted hover:border-ashanti-gold hover:text-ashanti-gold">
              <Upload size={14} /> Choose a photo
            </label>
          )}
        </div>

        <fieldset className="space-y-5 rounded-2xl border border-news-border p-5">
          <legend className="px-2 text-[11px] font-black uppercase tracking-widest text-news-muted">Your contact (kept private)</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="n-cname" className={label}>Your name</label>
              <input id="n-cname" required autoComplete="name" value={form.contactName} onChange={e => set('contactName', e.target.value)} className={field} />
            </div>
            <div>
              <label htmlFor="n-phone" className={label}>Phone (Ghana)</label>
              <input id="n-phone" required type="tel" inputMode="tel" autoComplete="tel" value={form.contactPhone} onChange={e => set('contactPhone', e.target.value)} className={field} placeholder="024 123 4567" />
            </div>
          </div>
          <div>
            <label htmlFor="n-email" className={label}>Email for your receipt (optional)</label>
            <input id="n-email" type="email" autoComplete="email" value={form.email} onChange={e => set('email', e.target.value)} className={field} />
          </div>
          <p className="text-xs text-news-muted">We use your contact only to confirm the notice. It is never shown on the website.</p>
        </fieldset>

        {/* Honeypot: real people never see or fill this. */}
        <div className="absolute -left-[9999px]" aria-hidden="true">
          <label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={e => set('website', e.target.value)} /></label>
        </div>

        {error && <p role="alert" className="flex items-start gap-2 text-sm text-red-600"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</p>}
        <button type="submit" disabled={busy}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-ashanti-gold px-6 text-xs font-black uppercase tracking-widest text-black transition-all hover:scale-[1.01] disabled:opacity-60">
          {busy && <Loader2 size={16} className="animate-spin" />}
          {busy ? 'Please wait…' : price > 0 ? `Continue to payment (GH₵ ${price.toFixed(2)})` : 'Submit notice'}
        </button>
      </form>
    </div>
  );
}
