import { useEffect, useState, type ReactNode } from 'react';
import { ImageIcon, Play } from 'lucide-react';
import { useLiteMode } from '../lib/liteMode';

// In Lite mode a heavy image or video does not load until the reader taps it.
// Outside Lite mode these render exactly like a plain <img> / the embed itself.

export function LiteImage({ src, alt = '', className = '', loading = 'lazy' }: {
  src: string; alt?: string; className?: string; loading?: 'lazy' | 'eager';
}) {
  const lite = useLiteMode();
  const [shown, setShown] = useState(false);
  useEffect(() => { if (!lite) setShown(false); }, [lite]);

  if (lite && !shown) {
    return (
      <button type="button" onClick={() => setShown(true)}
        className="flex min-h-[44px] w-full flex-col items-center justify-center gap-2 bg-brand-surface px-4 py-10 text-xs font-bold uppercase tracking-widest text-news-muted hover:text-ashanti-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
        <ImageIcon size={22} aria-hidden="true" />
        Tap to load image
        {alt && <span className="max-w-xs text-[11px] font-normal normal-case tracking-normal">{alt}</span>}
      </button>
    );
  }
  return <img src={src} alt={alt} loading={loading} className={className} />;
}

export function LiteEmbed({ children, label = 'Tap to load video' }: { children: ReactNode; label?: string }) {
  const lite = useLiteMode();
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!lite) setArmed(false); }, [lite]);

  if (lite && !armed) {
    return (
      <button type="button" onClick={() => setArmed(true)}
        className="flex min-h-[44px] h-full w-full flex-col items-center justify-center gap-2 bg-gray-900 px-4 text-xs font-bold uppercase tracking-widest text-white/80 hover:text-ashanti-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
        <Play size={26} aria-hidden="true" />
        {label}
        <span className="text-[11px] font-normal normal-case tracking-normal text-white/50">Lite mode is on to save data</span>
      </button>
    );
  }
  return <>{children}</>;
}
