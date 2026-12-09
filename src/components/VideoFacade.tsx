import { useState } from 'react';
import { Play } from 'lucide-react';
import { useLiteMode } from '../lib/liteMode';
import { parseVideo } from '../lib/video';

// A still picture with a play button. The real player (an iframe that pulls in
// hundreds of KB of third-party script) loads only when the reader taps it.
// Short portrait clips get a tall frame instead of a wide letterboxed one.
export default function VideoFacade({ url, embedSrc, title = 'Video', poster }: {
  url: string; embedSrc: string; title?: string; poster?: string | null;
}) {
  const lite = useLiteMode();
  const [playing, setPlaying] = useState(false);
  const info = parseVideo(url);
  const vertical = !!info?.vertical;
  const image = lite ? null : (info?.thumbnailUrl || poster || null); // Lite mode: no picture, saves data
  const src = embedSrc + (embedSrc.includes('?') ? '&' : '?') + 'autoplay=1';

  return (
    <div className={`relative overflow-hidden bg-gray-900 ${vertical ? 'mx-auto aspect-[9/16] max-h-[80vh] w-full max-w-sm' : 'aspect-video w-full'}`}>
      {playing ? (
        <iframe className="absolute inset-0 h-full w-full" src={src} title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen style={{ border: 'none' }} />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label={`Play video: ${title}`}
          className="group absolute inset-0 flex h-full w-full items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold">
          {image && <img src={image} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
          <span className="absolute inset-0 bg-black/30 transition-colors group-hover:bg-black/20" aria-hidden="true" />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-ashanti-gold text-black shadow-lg" aria-hidden="true">
            <Play size={28} fill="currentColor" />
          </span>
          {lite && <span className="absolute bottom-3 left-0 right-0 text-center text-[11px] text-white/60">Lite mode is on to save data</span>}
        </button>
      )}
    </div>
  );
}
