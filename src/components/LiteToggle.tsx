import { Zap } from 'lucide-react';
import { setLiteMode, useLiteMode } from '../lib/liteMode';

// variant "row": full-width switch row (mobile menu); "link": text button (footer).
export default function LiteToggle({ variant = 'row' }: { variant?: 'row' | 'link' }) {
  const lite = useLiteMode();
  if (variant === 'link') {
    return (
      <button type="button" onClick={() => setLiteMode(!lite)} aria-pressed={lite}
        className="text-sm text-white/40 hover:text-ashanti-gold transition-colors font-medium">
        Lite mode: {lite ? 'On' : 'Off'}
      </button>
    );
  }
  return (
    <button type="button" role="switch" aria-checked={lite} onClick={() => setLiteMode(!lite)}
      className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl bg-brand-surface px-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
      <span className="flex items-center gap-2 text-sm font-bold text-news-text/70">
        <Zap size={15} className={lite ? 'text-ashanti-gold' : ''} aria-hidden="true" />
        Lite mode
        <span className="text-[11px] font-normal text-news-muted">uses less data</span>
      </span>
      <span aria-hidden="true" className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${lite ? 'bg-ashanti-gold' : 'bg-news-border'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${lite ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}
