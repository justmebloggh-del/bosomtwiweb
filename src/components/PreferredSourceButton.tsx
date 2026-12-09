import { GOOGLE_FAVORITES_URL } from '../lib/links';

// Google's "favorites" (preferred source) button. The publisher.js script is
// loaded async from index.html and upgrades the div below into Google's own
// button. The plain link is always shown as a fallback for readers whose
// browser blocks or delays the script.
// Docs: https://developers.google.com/search/docs/appearance/preferred-sources
export default function PreferredSourceButton({
  theme = 'light',
  className = '',
}: {
  theme?: 'light' | 'dark';
  className?: string;
}) {
  const linkColor = theme === 'dark' ? 'text-white/60 hover:text-ashanti-gold' : 'text-news-muted hover:text-ashanti-gold';
  return (
    <div className={className}>
      <div google-favorites-btn="" data-label="source" data-theme={theme}></div>
      <a
        href={GOOGLE_FAVORITES_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`mt-1 inline-flex min-h-[44px] items-center text-xs underline underline-offset-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ashanti-gold ${linkColor}`}
      >
        Add BosomtwiWeb as a preferred source on Google
      </a>
    </div>
  );
}
