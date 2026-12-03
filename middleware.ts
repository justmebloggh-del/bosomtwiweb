// Vercel Edge Middleware — the production fix for "every route serves the
// homepage's metadata" (see MAINTENANCE_PLAN.md, Task 1).
//
// This is a static Vite SPA with no server framework in production (the
// previous attempt at Node serverless functions under /api was removed
// after it crashed on Vercel with ESM/CJS runtime mismatches — see git
// history on vercel.json). Edge Middleware runs on a different runtime
// (Web-standard Request/Response, no Node APIs) and is framework-agnostic
// on Vercel, so it avoids that failure mode entirely.
//
// Approach: fetch this deployment's own built index.html, rewrite the
// homepage-default <title>/meta/JSON-LD tags with the real route's values
// (fetched from Supabase with the anon key, same as the client), and
// return that as the response — so crawlers and non-JS link-preview bots
// (Facebook/WhatsApp/X) see per-article metadata without a full SSR
// framework migration. The React app still mounts and hydrates normally
// on top of this HTML.
import {
  articleHead,
  categoryHead,
  CLIENT_ONLY_PATHS,
  fetchArticleBySlug,
  fetchSlugRedirect,
  normalizePath,
  pageNotFoundHead,
  PATH_REDIRECTS,
  injectHead,
  notFoundHead,
  staticPageHead,
} from './src/lib/seo';

// Every extensionless path except the homepage. Static assets (anything
// with a dot, plus /assets/) are excluded so they bypass the middleware.
// Paths nothing below claims get a real 404.
export const config = {
  matcher: ['/((?!assets/|.*\\.).+)'],
};

const LIVE_CACHE = 's-maxage=300, stale-while-revalidate=86400';
const NOT_FOUND_CACHE = 's-maxage=60, stale-while-revalidate=300';

export default async function middleware(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = normalizePath(url.pathname);

  const redirectTo = PATH_REDIRECTS[pathname];
  if (redirectTo) {
    return new Response(null, { status: 301, headers: { location: redirectTo + url.search, 'cache-control': 'public, s-maxage=86400' } });
  }

  // Fetch the deployment's own static shell. This is a distinct path
  // ("/index.html") that this middleware's matcher doesn't cover, so it
  // can't recurse back into itself.
  const origin = await fetch(new URL('/index.html', url.origin));
  if (!origin.ok) return origin;
  const html = await origin.text();

  const articleMatch = pathname.match(/^\/article\/([^/]+)\/?$/);
  if (articleMatch) {
    const slug = decodeURIComponent(articleMatch[1]);
    const article = await fetchArticleBySlug(slug);
    if (!article) {
      // Renamed article? 301 to its new slug so old shared links keep working.
      const newSlug = await fetchSlugRedirect(slug);
      if (newSlug) {
        return new Response(null, {
          status: 301,
          headers: { location: `/article/${encodeURIComponent(newSlug)}`, 'cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' },
        });
      }
      return new Response(injectHead(html, notFoundHead()), {
        status: 404,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': NOT_FOUND_CACHE },
      });
    }
    return new Response(injectHead(html, articleHead(article)), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': LIVE_CACHE },
    });
  }

  const categoryMatch = pathname.match(/^\/category\/([^/]+)\/?$/);
  if (categoryMatch) {
    const category = decodeURIComponent(categoryMatch[1]);
    return new Response(injectHead(html, categoryHead(category)), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': LIVE_CACHE },
    });
  }

  const staticMeta = staticPageHead(pathname);
  if (staticMeta) {
    return new Response(injectHead(html, staticMeta), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': LIVE_CACHE },
    });
  }

  if (CLIENT_ONLY_PATHS.includes(pathname)) {
    // `origin`'s body is already consumed above, so rebuild from `html`.
    return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': LIVE_CACHE } });
  }

  // Anything else is not a real page: serve the shell with a true 404 so
  // Google doesn't index it as a copy of the homepage.
  return new Response(injectHead(html, pageNotFoundHead()), {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': NOT_FOUND_CACHE },
  });
}
