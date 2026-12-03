import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { supabase } from '../lib/supabase';

type AdSize = 'leaderboard' | 'rectangle' | 'square' | 'wide';

interface AdBannerProps {
  size?: AdSize;
  className?: string;
  customAd?: {
    brand: string;
    tagline: string;
    cta: string;
    bg: string;
    accent: string;
    label: string;
    logo: string;
  };
}

// No placeholder/demo ads: only real advertisers from `live_ads` are shown.
// When there are none, AdBanner renders nothing (no empty "Sponsored" boxes).
type AdItem = ReturnType<typeof mapLiveAd>;

function getAdIndex(seed: number, pool: number) {
  return seed % pool;
}

// Module-level cache so all AdBanner instances share one fetch. Several
// AdBanner instances typically mount at the same time (leaderboard +
// sidebar + in-feed ads on one page); without the in-flight promise below,
// each one fired its own identical `live_ads` request before any of them
// had populated the cache — 4 duplicate ~95KB fetches on a single article
// page load.
let _liveAds: any[] | null = null;
let _fetchedAt = 0;
let _fetchPromise: Promise<any[]> | null = null;

function fetchLiveAds(): Promise<any[]> {
  if (_liveAds && Date.now() - _fetchedAt < 300_000) return Promise.resolve(_liveAds);
  if (_fetchPromise) return _fetchPromise;
  _fetchPromise = Promise.resolve(supabase.from('live_ads').select('*').eq('active', true)).then(({ data }) => {
    _liveAds = data || [];
    _fetchedAt = Date.now();
    _fetchPromise = null;
    return _liveAds;
  });
  return _fetchPromise;
}

function mapLiveAd(a: any) {
  return {
    brand:   a.brand,
    tagline: a.tagline || '',
    cta:     a.cta_text || 'Learn More',
    ctaUrl:  a.cta_url || '#',
    bg:      'from-amber-50 to-yellow-50',
    accent:  a.accent_color || '#E09E2B',
    label:   a.package_tier || 'Sponsored',
    logo:    a.logo || '📢',
  };
}

function AdLogo({ logo, size = 'md' }: { logo: string; size?: 'sm' | 'md' | 'lg' }) {
  const sizeMap = { sm: 'w-8 h-8 text-2xl', md: 'w-10 h-10 text-3xl', lg: 'w-12 h-12 text-4xl' };
  if (logo.startsWith('http') || logo.startsWith('data:')) {
    return <img src={logo} alt="Ad logo" className={`${sizeMap[size]} rounded-lg object-contain border border-gray-100 bg-white`} />;
  }
  return <span className={sizeMap[size].split(' ').slice(2).join(' ')}>{logo}</span>;
}

export default function AdBanner({ size = 'rectangle', className = '', customAd }: AdBannerProps) {
  const [liveAds, setLiveAds] = useState<AdItem[]>(_liveAds ? _liveAds.map(mapLiveAd) : []);

  useEffect(() => {
    let cancelled = false;
    fetchLiveAds().then(ads => {
      if (!cancelled) setLiveAds(ads.map(mapLiveAd));
    });
    return () => { cancelled = true; };
  }, []);

  const slot = Math.floor(Date.now() / 60000) + (size === 'leaderboard' ? 0 : size === 'wide' ? 2 : size === 'square' ? 4 : 1);
  const pool = liveAds;
  if (!customAd && pool.length === 0) return null;
  const ad = (customAd as AdItem | undefined) || pool[getAdIndex(slot, pool.length)];

  if (size === 'leaderboard') {
    return (
      <div className={`w-full bg-gradient-to-r ${ad.bg} dark:bg-none dark:bg-news-card border border-gray-200 dark:border-news-border rounded-xl overflow-hidden relative group hover:shadow-lg transition-all ${className}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-4 sm:px-8 py-4 sm:py-5">
          <div className="flex items-center space-x-4 sm:space-x-6 min-w-0">
            <AdLogo logo={ad.logo} size="lg" />
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-gray-400 dark:text-news-muted mb-0.5">
                Sponsored • {ad.label}
              </p>
              <h4 className="font-heading text-lg sm:text-xl font-black text-gray-800 dark:text-news-text leading-tight break-words">{ad.brand}</h4>
              <p className="text-sm text-gray-500 dark:text-news-muted font-medium italic">{ad.tagline}</p>
            </div>
          </div>
          <a
            href={(ad as any).ctaUrl || '#'}
            target="_blank" rel="sponsored noopener noreferrer"
            className="flex items-center justify-center space-x-2 px-6 py-3 rounded-lg font-black text-[11px] w-full sm:w-auto uppercase tracking-widest text-white transition-all hover:opacity-80 whitespace-nowrap"
            style={{ backgroundColor: ad.accent }}
          >
            <span>{ad.cta}</span>
            <ExternalLink size={12} />
          </a>
        </div>
        <div className="absolute top-2 right-4 sm:right-20 text-[8px] font-bold uppercase tracking-widest text-gray-300">Ad</div>
      </div>
    );
  }

  if (size === 'wide') {
    return (
      <div className={`w-full bg-gradient-to-r ${ad.bg} dark:bg-none dark:bg-news-card border border-gray-200 dark:border-news-border rounded-xl overflow-hidden relative group hover:shadow-md transition-all ${className}`}>
        <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center space-x-4 min-w-0">
            <AdLogo logo={ad.logo} size="sm" />
            <div>
              <p className="text-[8px] font-black uppercase tracking-widest text-gray-400 dark:text-news-muted">Sponsored</p>
              <h4 className="font-bold text-gray-800 dark:text-news-text text-sm leading-tight">{ad.brand} — <span className="font-normal text-gray-500 dark:text-news-muted italic">{ad.tagline}</span></h4>
            </div>
          </div>
          <a
            href={(ad as any).ctaUrl || '#'}
            target="_blank" rel="sponsored noopener noreferrer"
            className="px-4 py-2 rounded-lg font-black text-[10px] uppercase tracking-widest text-white hover:opacity-80 transition-all whitespace-nowrap text-center w-full sm:w-auto"
            style={{ backgroundColor: ad.accent }}
          >
            {ad.cta}
          </a>
        </div>
      </div>
    );
  }

  if (size === 'square') {
    const ad2 = pool[getAdIndex(slot + 1, pool.length)];
    return (
      <div className={`bg-gradient-to-br ${ad2.bg} dark:bg-none dark:bg-news-card border border-gray-200 dark:border-news-border rounded-xl overflow-hidden relative group hover:shadow-md transition-all aspect-square flex flex-col items-center justify-center p-6 text-center ${className}`}>
        <p className="text-[8px] font-black uppercase tracking-widest text-gray-400 dark:text-news-muted mb-3">Sponsored</p>
        <div className="mb-3"><AdLogo logo={ad2.logo} size="lg" /></div>
        <h4 className="font-heading font-black text-gray-800 dark:text-news-text text-lg leading-tight mb-1">{ad2.brand}</h4>
        <p className="text-gray-500 dark:text-news-muted text-xs italic mb-4">{ad2.tagline}</p>
        <a
          href={(ad2 as any).ctaUrl || '#'}
          target="_blank" rel="sponsored noopener noreferrer"
          className="px-5 py-2 rounded-lg font-black text-[10px] uppercase tracking-widest text-white hover:opacity-80 transition-all"
          style={{ backgroundColor: ad2.accent }}
        >
          {ad2.cta}
        </a>
      </div>
    );
  }

  // Default: rectangle
  return (
    <div className={`w-full bg-gradient-to-br ${ad.bg} dark:bg-none dark:bg-news-card border border-gray-200 dark:border-news-border rounded-xl overflow-hidden relative group hover:shadow-md transition-all ${className}`}>
      <div className="p-6">
        <p className="text-[8px] font-black uppercase tracking-widest text-gray-400 dark:text-news-muted mb-3">Advertisement</p>
        <div className="flex items-start space-x-4 mb-4">
          <AdLogo logo={ad.logo} size="md" />
          <div>
            <h4 className="font-heading font-black text-gray-800 dark:text-news-text text-lg leading-tight">{ad.brand}</h4>
            <p className="text-gray-500 dark:text-news-muted text-sm italic">{ad.tagline}</p>
          </div>
        </div>
        <a
          href={(ad as any).ctaUrl || '#'}
          target="_blank" rel="sponsored noopener noreferrer"
          className="w-full flex items-center justify-center space-x-2 py-3 rounded-lg font-black text-[11px] uppercase tracking-widest text-white hover:opacity-80 transition-all"
          style={{ backgroundColor: ad.accent }}
        >
          <span>{ad.cta}</span>
          <ExternalLink size={12} />
        </a>
      </div>
    </div>
  );
}
