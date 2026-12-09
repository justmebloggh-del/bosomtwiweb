// Video helpers shared by the article page (browser) and the SEO head built by
// middleware (Edge). No browser APIs here, so it runs in both.

export type VideoProvider = 'youtube' | 'vimeo' | 'dailymotion' | 'file' | 'other';
export interface VideoInfo {
  provider: VideoProvider;
  id: string;
  /** Page that plays it in an iframe (null for plain files and unknown hosts). */
  embedUrl: string | null;
  /** Direct file URL (mp4, webm, ...) when the video is a file. */
  contentUrl: string | null;
  /** A thumbnail we can compute without calling an API (YouTube, Dailymotion). */
  thumbnailUrl: string | null;
  /** Portrait clips (YouTube Shorts, TikTok): shown in a tall player, not 16:9. */
  vertical: boolean;
}

const FILE_RE = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

export function youTubeId(url: string): string {
  try {
    const u = new URL(url);
    if (!/(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname)) return '';
    const v = u.searchParams.get('v');
    if (v) return /^[\w-]{6,20}$/.test(v) ? v : '';
    const m = u.pathname.match(/\/(?:live|shorts|embed|v)\/([\w-]{6,20})/);
    if (m) return m[1];
    if (/youtu\.be$/i.test(u.hostname)) { const id = u.pathname.slice(1).split('/')[0]; return /^[\w-]{6,20}$/.test(id) ? id : ''; }
  } catch { /* not a URL */ }
  return '';
}

export function parseVideo(url: string): VideoInfo | null {
  const u = (url || '').trim();
  if (!/^https?:\/\//i.test(u)) return null;
  if (FILE_RE.test(u)) return { provider: 'file', id: '', embedUrl: null, contentUrl: u, thumbnailUrl: null, vertical: false };

  const yt = youTubeId(u);
  if (yt) return {
    provider: 'youtube', id: yt, contentUrl: null, vertical: /\/shorts\//i.test(u),
    embedUrl: `https://www.youtube.com/embed/${yt}`, thumbnailUrl: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`,
  };
  const vm = u.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vm) return { provider: 'vimeo', id: vm[1], contentUrl: null, thumbnailUrl: null, vertical: false, embedUrl: `https://player.vimeo.com/video/${vm[1]}` };
  const dm = u.match(/dailymotion\.com\/video\/([a-z0-9]+)/i);
  if (dm) return { provider: 'dailymotion', id: dm[1], contentUrl: null, vertical: false, embedUrl: `https://www.dailymotion.com/embed/video/${dm[1]}`, thumbnailUrl: `https://www.dailymotion.com/thumbnail/video/${dm[1]}` };
  return { provider: 'other', id: '', embedUrl: null, contentUrl: null, thumbnailUrl: null, vertical: /tiktok\.com/i.test(u) };
}

/** Video URLs in an article: the dedicated video field first, then [video]...[/video] tags in the body. */
export function videoUrlsOf(videoField: string | null | undefined, content: string | null | undefined, max = 3): string[] {
  const out: string[] = [];
  const add = (u: string) => { if (u && /^https?:\/\//i.test(u) && !out.includes(u) && out.length < max) out.push(u); };
  if (videoField && videoField !== 'LIVE_FEED') add(videoField.trim());
  for (const m of (content || '').matchAll(/\[video\](https?:\/\/[^\]\s]+)\[\/video\]/g)) add(m[1]);
  return out;
}

export interface VideoLdInput { name: string; description: string; uploadDate: string; fallbackThumbnail?: string | null }

/**
 * schema.org VideoObject, or null when Google would reject it. Google needs a name,
 * a thumbnail, an upload date, and a playable URL (embedUrl or contentUrl). We never
 * make those up: no thumbnail or playable URL means no markup for that video.
 */
export function videoObjectLd(url: string, o: VideoLdInput): Record<string, unknown> | null {
  const v = parseVideo(url);
  if (!v) return null;
  const thumbnailUrl = v.thumbnailUrl || o.fallbackThumbnail || null;
  if (!thumbnailUrl || !o.uploadDate || !(v.embedUrl || v.contentUrl)) return null;
  const description = (o.description || '').trim() || o.name;
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: o.name,
    description,
    thumbnailUrl: [thumbnailUrl],
    uploadDate: o.uploadDate,
    ...(v.embedUrl ? { embedUrl: v.embedUrl } : {}),
    ...(v.contentUrl ? { contentUrl: v.contentUrl } : {}),
  };
}

export function videoObjectsFor(article: { title: string; description: string; publishedAt: string; image?: string | null; videoUrl?: string | null; content?: string | null }): Record<string, unknown>[] {
  return videoUrlsOf(article.videoUrl, article.content)
    .map(u => videoObjectLd(u, { name: article.title, description: article.description, uploadDate: article.publishedAt, fallbackThumbnail: article.image }))
    .filter((x): x is Record<string, unknown> => !!x);
}
