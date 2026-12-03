// A real <a href> laid over a card (the "stretched link" pattern) so that
// crawlers can follow it. Plain clicks are cancelled here and handled by the
// card's existing onClick (SPA navigation) through event bubbling; modified
// clicks (new tab, etc.) are left to the browser and kept from bubbling so the
// SPA handler doesn't also navigate. The parent must be `position: relative`.
interface ArticleLinkProps {
  article: { slug: string; title: string };
}

export default function ArticleLink({ article }: ArticleLinkProps) {
  return (
    <a
      href={`/article/${encodeURIComponent(article.slug)}`}
      className="absolute inset-0 z-10"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          e.stopPropagation();
          return;
        }
        e.preventDefault();
      }}
    >
      <span className="sr-only">{article.title}</span>
    </a>
  );
}
