import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

// Small bar shown only while the device is offline, linking to saved articles.
export default function OfflineBanner({ onOpenSaved }: { onOpenSaved: () => void }) {
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && !navigator.onLine);
  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 bg-amber-100 px-4 py-2 text-xs font-bold text-amber-900">
      <span className="inline-flex items-center gap-1.5"><WifiOff size={13} aria-hidden="true" /> You are offline.</span>
      <button type="button" onClick={onOpenSaved} className="min-h-[44px] underline underline-offset-2">Read saved articles</button>
    </div>
  );
}
