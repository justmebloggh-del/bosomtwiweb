// Edge-safe builders for sitemap.xml, news-sitemap.xml and feed.xml, used by
// middleware.ts so these files reflect newly published articles within a few
// minutes instead of only at deploy time. Output matches scripts/generate-*.mjs
// (kept as the build-time fallback). No Node-only APIs; reads Supabase over
// REST with the anon key, subject to the same RLS as the client.
import { getSupabaseConfig, SITE_URL, SITE_NAME } from './seo';

const STATIC_PATHS = ['', '/trending', '/videos', '/live', '/archives', '/advertise', '/community', '/contact', '/submit', '/privacy', '/terms', '/about', '/factcheck', '/editorials', '/podcasts', '/careers', '/directory', '/notices', '/projects'];
const NEWS_WINDOW_MS = 48 * 60 * 60 * 1000;
const PAGE = 1000; // PostgREST returns at most 1000 rows per request

function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

interface Row { [k: string]: any }

async function query(select: string, opts: { limit?: number; since?: string } = {}): Promise<Row[] | null> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
  const out: Row[] = [];
  try {
    for (let from = 0; ; from += PAGE) {
      const size = opts.limit ? Math.min(PAGE, opts.limit - out.length) : PAGE;
      if (size <= 0) break;
      let ep = `${url}/rest/v1/articles?select=${select}&status=eq.published&order=published_at.desc`;
      if (opts.since) ep += `&published_at=gte.${encodeURIComponent(opts.since)}`;
      const res = await fetch(ep, { headers: { ...headers, Range: `${from}-${from + size - 1}`, 'Range-Unit': 'items' } });
      if (!res.ok) return null;
      const rows = await res.json();
      if (!Array.isArray(rows)) return null;
      out.push(...rows);
      if (rows.length < size) break;
      if (from > 50000) break;
    }
    return out;
  } catch {
    return null;
  }
}

// Approved notices for the sitemap. If the notices table is missing or the
// request fails, the sitemap simply omits them rather than failing.
async function approvedNotices(): Promise<Row[]> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return [];
  try {
    const res = await fetch(`${url}/rest/v1/notices?select=slug,approved_at,created_at&status=eq.approved&order=created_at.desc&limit=1000`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function publishedProjects(): Promise<Row[]> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return [];
  try {
    const res = await fetch(`${url}/rest/v1/projects?select=slug,updated_at&published=eq.true&order=updated_at.desc&limit=1000`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export async function buildSitemap(): Promise<string | null> {
  const articles = await query('slug,id,published_at,updated_at');
  if (!articles) return null;
  const notices = await approvedNotices();
  const projects = await publishedProjects();
  const urls = [
    ...STATIC_PATHS.map(p => ({ loc: `${SITE_URL}${p}`, lastmod: '', freq: p === '' ? 'hourly' : 'weekly', pri: p === '' ? '1.0' : '0.7' })),
    ...articles.map(a => ({
      loc: `${SITE_URL}/article/${esc(a.slug || a.id)}`,
      lastmod: String(a.updated_at || a.published_at || '').split('T')[0],
      freq: 'weekly',
      pri: '0.8',
    })),
    ...projects.map(p => ({
      loc: `${SITE_URL}/projects/${esc(p.slug)}`,
      lastmod: String(p.updated_at || '').split('T')[0],
      freq: 'weekly',
      pri: '0.6',
    })),
    ...notices.map(n => ({
      loc: `${SITE_URL}/notices/${esc(n.slug)}`,
      lastmod: String(n.approved_at || n.created_at || '').split('T')[0],
      freq: 'monthly',
      pri: '0.5',
    })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ''}    <changefreq>${u.freq}</changefreq>
    <priority>${u.pri}</priority>
  </url>`).join('\n')}
</urlset>
`;
}

export async function buildNewsSitemap(): Promise<string | null> {
  const since = new Date(Date.now() - NEWS_WINDOW_MS).toISOString();
  const articles = await query('slug,id,title,published_at', { limit: 1000, since });
  if (!articles) return null;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${articles.map(a => `  <url>
    <loc>${SITE_URL}/article/${esc(a.slug || a.id)}</loc>
    <news:news>
      <news:publication>
        <news:name>${esc(SITE_NAME)}</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${esc(a.published_at)}</news:publication_date>
      <news:title>${esc(a.title)}</news:title>
    </news:news>
  </url>`).join('\n')}
</urlset>
`;
}

function plainText(html: string, max: number): string {
  const text = String(html || '').replace(/\[(image|video)\][^[]*\[\/\1\]/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

function imageMime(src: string): string {
  const ext = (src.split('?')[0].split('.').pop() || '').toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export async function buildFeed(): Promise<string | null> {
  const articles = await query('slug,id,title,published_at,excerpt,content,category,image', { limit: 50 });
  if (!articles) return null;
  const now = new Date().toUTCString();
  const items = articles.map(a => {
    const link = `${SITE_URL}/article/${esc(a.slug || a.id)}`;
    const pub = a.published_at ? new Date(a.published_at).toUTCString() : now;
    const desc = a.excerpt || plainText(a.content, 300);
    const enc = a.image
      ? `\n      <enclosure url="${esc(a.image)}" type="${imageMime(a.image)}" />\n      <media:content url="${esc(a.image)}" medium="image" />`
      : '';
    return `    <item>
      <title>${esc(a.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pub}</pubDate>
      <description>${esc(desc)}</description>
      <category>${esc(a.category)}</category>${enc}
    </item>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${esc(SITE_NAME)}</title>
    <link>${SITE_URL}</link>
    <description>Breaking news, analysis, and culture from the Bosomtwe District, the Ashanti Region, and beyond.</description>
    <language>en-gh</language>
    <lastBuildDate>${now}</lastBuildDate>
    <atom:link xmlns:atom="http://www.w3.org/2005/Atom" href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}
