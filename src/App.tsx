import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import PublishModal from './components/PublishModal';
import CookieConsentBanner from './components/CookieConsentBanner';
import OfflineBanner from './components/OfflineBanner';
import { useLiteMode } from './lib/liteMode';
import { getSaved, savedToArticle, type SavedArticle } from './lib/offlineStore';
import { Article, User } from './types';
import { supabase, dbToArticle } from './lib/supabase';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { Lock, Mail, ChevronRight, AlertCircle, Search, X, PenSquare, ChevronUp } from 'lucide-react';
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

// ── Lazy page imports (code-split per route) ─────────────────────
const Home          = lazy(() => import('./pages/Home'));
const ArticleView   = lazy(() => import('./pages/ArticleView'));
const CategoryPage  = lazy(() => import('./pages/CategoryPage'));
const TrendingPage  = lazy(() => import('./pages/TrendingPage'));
const VideosPage    = lazy(() => import('./pages/VideosPage'));
const LivePage      = lazy(() => import('./pages/LivePage'));
const ArchivesPage  = lazy(() => import('./pages/ArchivesPage'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const Advertise     = lazy(() => import('./pages/Advertise'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Login         = lazy(() => import('./pages/Login'));
const ContactPage   = lazy(() => import('./pages/ContactPage'));
const CommunityPage = lazy(() => import('./pages/CommunityPage'));
const SubmitStoryPage = lazy(() => import('./pages/SubmitStoryPage'));
const AboutPage     = lazy(() => import('./pages/AboutPage'));
const CareersPage   = lazy(() => import('./pages/CareersPage'));
const PodcastsPage  = lazy(() => import('./pages/PodcastsPage'));
const EditorialsPage = lazy(() => import('./pages/EditorialsPage'));
const FactCheckPage = lazy(() => import('./pages/FactCheckPage'));
const BusinessDirectoryPage = lazy(() => import('./pages/BusinessDirectoryPage'));
const OfflinePage = lazy(() => import('./pages/OfflinePage'));
const NoticesPage = lazy(() => import('./pages/NoticesPage'));
const NoticeDetailPage = lazy(() => import('./pages/NoticeDetailPage'));
const NoticeSubmitPage = lazy(() => import('./pages/NoticeSubmitPage'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage'));

type Page = 'home' | 'article' | 'category' | 'privacy' | 'terms' | 'advertise' | 'trending' | 'videos' | 'live' | 'archives' | 'admin' | 'login' | 'community' | 'contact' | 'submit' | 'about' | 'careers' | 'podcasts' | 'editorials' | 'factcheck' | 'directory' | 'notices' | 'notice' | 'noticeSubmit' | 'projects' | 'project' | 'offline';

// ── Page title map ───────────────────────────────────────────────
const PAGE_TITLES: Partial<Record<Page, string>> = {
  home:      'Bosomtwi Web | Ashanti Region\'s Premier News Portal',
  trending:  'Trending Now | Bosomtwi Web',
  videos:    'Videos | Bosomtwi Web',
  live:      'Live TV | Bosomtwi Web',
  archives:  'Archives | Bosomtwi Web',
  privacy:   'Privacy Policy | Bosomtwi Web',
  terms:     'Terms of Service | Bosomtwi Web',
  advertise: 'Advertise With Us | Bosomtwi Web',
  admin:     'Newsroom | Bosomtwi Web',
  login:     'Login | Bosomtwi Web',
  community: 'Community Hub | Bosomtwi Web',
  contact:   'Contact Us | Bosomtwi Web',
  submit:    'Submit a Story | Bosomtwi Web',
  about:     'About Us | Bosomtwi Web',
  careers:   'Careers | Bosomtwi Web',
  podcasts:  'Podcasts | Bosomtwi Web',
  editorials: 'Editorials & Opinion | Bosomtwi Web',
  factcheck: 'Fact Check | Bosomtwi Web',
  directory: 'Business Directory | Bosomtwi Web',
  notices:   'Funeral Announcements & Community Notices | Bosomtwi Web',
  noticeSubmit: 'Place a Notice | Bosomtwi Web',
  projects:  'District Projects Tracker | Bosomtwi Web',
  offline:   'Saved articles | Bosomtwi Web',
};

// /notices, /notices/submit and /notices/<slug> → which page, and which notice.
function parseNoticePath(path: string): { page: Page; slug: string } | null {
  const m = path.replace(/\/+$/, '').match(/^\/notices(?:\/([^/]+))?$/);
  if (!m) return null;
  if (!m[1]) return { page: 'notices', slug: '' };
  if (m[1] === 'submit') return { page: 'noticeSubmit', slug: '' };
  return { page: 'notice', slug: decodeURIComponent(m[1]) };
}

// /projects and /projects/<slug>
function parseProjectPath(path: string): { page: Page; slug: string } | null {
  const m = path.replace(/\/+$/, '').match(/^\/projects(?:\/([^/]+))?$/);
  if (!m) return null;
  return m[1] ? { page: 'project', slug: decodeURIComponent(m[1]) } : { page: 'projects', slug: '' };
}

// ── Spinner for Suspense fallback ────────────────────────────────
function PageSpinner() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] bg-news-bg">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 border-4 border-ashanti-gold border-t-transparent rounded-full animate-spin" />
        <p className="text-[10px] font-black uppercase tracking-widest text-news-muted">Loading…</p>
      </div>
    </div>
  );
}


// ── Back-to-top button ───────────────────────────────────────────
function BackToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 500);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-24 left-4 md:bottom-10 md:left-8 z-[90] w-12 h-12 bg-news-card border border-news-border text-news-muted rounded-full shadow-xl flex items-center justify-center hover:bg-ashanti-gold hover:text-black hover:border-ashanti-gold transition-all"
          aria-label="Back to top">
          <ChevronUp size={20} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export default function App() {
  const lite = useLiteMode(); // re-renders the tree when Lite mode is switched
  const [user, setUser] = useState<User | null>(null);
  const [currentPage, setCurrentPage] = useState<Page>('home');
  const [activeCategory, setActiveCategory] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [isLoadingArticles, setIsLoadingArticles] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [contentLoading, setContentLoading] = useState(false);
  const [noticeSlug, setNoticeSlug] = useState('');
  const [projectSlug, setProjectSlug] = useState('');

  // ── Dynamic page title ───────────────────────────────────────
  useEffect(() => {
    if (currentPage === 'article') return; // ArticleView manages its own title
    if (currentPage === 'category') {
      document.title = `${activeCategory} News | Bosomtwi Web`;
    } else {
      document.title = PAGE_TITLES[currentPage] ?? 'Bosomtwi Web';
    }
  }, [currentPage, activeCategory]);

  // `content` is excluded here on purpose — it's the heaviest field by far
  // (full article bodies for every article, on every page load) and none of
  // the list/card views render it. It's fetched on demand in openArticle()
  // below, only for the one article a reader actually opens.
  const loadArticles = () => {
    setIsLoadingArticles(true);
    supabase
      .from('articles')
      .select('id,title,slug,category,author,published_at,excerpt,image,video_url,views,status')
      .order('published_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) console.error('[Bosomtwi] Failed to load articles:', error.message);
        setArticles(Array.isArray(data) ? data.map(dbToArticle) : []);
        setIsLoadingArticles(false);
      });
  };

  // Opens an article immediately using the lightweight data already in
  // memory (title/image/excerpt render instantly), then fetches the full
  // row — including `content` — and merges it in once it arrives.
  const openArticle = async (article: Article) => {
    setSelectedArticle(article);
    setCurrentPage('article');
    setContentLoading(true);
    try {
      const { data, error } = await supabase.from('articles').select('*').eq('id', article.id).single();
      if (error) {
        console.error('[Bosomtwi] Failed to load article content:', error.message);
        // Offline or the request failed: use the copy saved when it was last opened, if any.
        const saved = await getSaved(article.slug);
        if (saved) setSelectedArticle(prev => (prev && prev.id === article.id ? { ...prev, ...savedToArticle(saved) } : prev));
        return;
      }
      if (data) setSelectedArticle(prev => (prev && prev.id === article.id ? dbToArticle(data) : prev));
    } catch {
      const saved = await getSaved(article.slug);
      if (saved) setSelectedArticle(prev => (prev && prev.id === article.id ? { ...prev, ...savedToArticle(saved) } : prev));
    } finally {
      setContentLoading(false);
    }
  };

  useEffect(() => { loadArticles(); }, []);

  // Articles older than 30 days fall off the homepage and category pages
  // into the Archives page (which still shows everything — see
  // ArchivesPage) — a rolling window computed from `articles` on every
  // render rather than a stored flag, so it's always correct without a
  // migration or a cron job: an article ages out on its own 30 days
  // after `publishedAt`, no further action needed anywhere.
  const recentArticles = useMemo(() => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return articles.filter(a => new Date(a.publishedAt).getTime() >= cutoff);
  }, [articles]);

  // Deep-link on mount: read slug from URL before articles are loaded
  useEffect(() => {
    const path = window.location.pathname;
    const m = path.match(/^\/article\/(.+)/);
    if (m) { setPendingSlug(decodeURIComponent(m[1])); return; }
    if (path.startsWith('/category/')) {
      setActiveCategory(decodeURIComponent(path.replace('/category/', '').replace(/\/$/, '')));
      setCurrentPage('category');
      return;
    }
    const np = parseNoticePath(path);
    if (np) { setNoticeSlug(np.slug); setCurrentPage(np.page); return; }
    const pp = parseProjectPath(path);
    if (pp) { setProjectSlug(pp.slug); setCurrentPage(pp.page); return; }
    // Direct visits to static pages (/about, /factcheck, ...) used to fall
    // through to the homepage; open the matching page instead.
    const slug = path.replace(/^\/|\/$/g, '');
    const direct: Page[] = ['privacy','terms','advertise','trending','videos','live','archives','community','contact','submit','about','careers','podcasts','editorials','factcheck','directory','offline'];
    if (direct.includes(slug as Page)) setCurrentPage(slug as Page);
  }, []);

  // Deep link opened while offline (or the list failed to load): open the saved copy.
  useEffect(() => {
    if (!pendingSlug || isLoadingArticles || articles.length > 0) return;
    getSaved(pendingSlug).then(saved => {
      if (!saved) return;
      setPendingSlug(null);
      setSelectedArticle(savedToArticle(saved));
      setCurrentPage('article');
    });
  }, [pendingSlug, isLoadingArticles, articles.length]);

  // Resolve pending slug once articles are available
  useEffect(() => {
    if (!pendingSlug || articles.length === 0) return;
    const article = articles.find(a => a.slug === pendingSlug);
    if (article) {
      openArticle(article);
      setPendingSlug(null);
      return;
    }
    // Not in the list: it may be an old slug that was renamed. Follow the
    // slug_redirects table (the edge middleware does the same with a 301).
    const slug = pendingSlug;
    setPendingSlug(null);
    supabase.from('slug_redirects').select('new_slug').eq('old_slug', slug).limit(1).then(({ data }) => {
      const target = data?.[0]?.new_slug as string | undefined;
      const renamed = target ? articles.find(a => a.slug === target) : undefined;
      if (renamed) {
        history.replaceState(null, '', '/article/' + encodeURIComponent(renamed.slug));
        openArticle(renamed);
      }
    }, () => {});
  }, [articles, pendingSlug]);

  // Browser back/forward
  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      const m = path.match(/^\/article\/(.+)/);
      if (m) {
        const slug = decodeURIComponent(m[1]);
        const article = articles.find(a => a.slug === slug);
        if (article) openArticle(article);
      } else if (path.startsWith('/category/')) {
        const cat = decodeURIComponent(path.replace('/category/', ''));
        setActiveCategory(cat); setCurrentPage('category');
      } else if (parseProjectPath(path)) {
        const pp = parseProjectPath(path)!;
        setProjectSlug(pp.slug); setCurrentPage(pp.page); setSelectedArticle(null);
      } else if (parseNoticePath(path)) {
        const np = parseNoticePath(path)!;
        setNoticeSlug(np.slug); setCurrentPage(np.page); setSelectedArticle(null);
      } else {
        const page = (path.replace('/', '') || 'home') as Page;
        setCurrentPage(page); setSelectedArticle(null);
      }
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [articles]);

  useEffect(() => {
    if (!sessionStorage.getItem('bw_visited')) {
      sessionStorage.setItem('bw_visited', '1');
      supabase.rpc('increment_site_visits').then(() => {}, () => {});
    }
  }, []);

  useEffect(() => {
    // Resolves the authoritative public.users row (id, name, role) via
    // claim_user_profile() rather than trusting the session's
    // client-editable user_metadata — also means a stale/mismatched id
    // from before the RLS reconciliation fix self-heals on next reload,
    // no explicit re-login required.
    const resolveUser = async (sessionUser: unknown) => {
      if (!sessionUser) { setUser(null); return; }
      const { data, error } = await supabase.rpc('claim_user_profile');
      if (error || !data) { setUser(null); return; }
      setUser({ id: data.id, email: data.email, name: data.name, role: data.role });
    };
    supabase.auth.getSession().then(({ data: { session } }) => resolveUser(session?.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      resolveUser(session?.user);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleLogin = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    setAuthError('');
    setIsAuthenticating(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      setShowLoginModal(false);
      setEmail('');
      setPassword('');
      if (user?.role === 'journalist' || user?.role === 'admin') {
        setCurrentPage('admin');
      }
    } catch (err: any) {
      setAuthError(err.message);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCurrentPage('home');
  };

  const navigateToArticle = (article: Article) => {
    history.pushState(null, '', '/article/' + encodeURIComponent(article.slug));
    openArticle(article);
    window.scrollTo(0, 0);
  };

  const handleCategorySelect = (category: string) => {
    if (!category) {
      history.pushState(null, '', '/');
      setCurrentPage('home'); setActiveCategory('');
    } else {
      history.pushState(null, '', '/category/' + encodeURIComponent(category));
      setActiveCategory(category); setCurrentPage('category');
    }
    window.scrollTo(0, 0);
  };

  const openSaved = (saved: SavedArticle) => {
    history.pushState(null, '', '/article/' + encodeURIComponent(saved.slug));
    setSelectedArticle(savedToArticle(saved));
    setCurrentPage('article');
    window.scrollTo(0, 0);
  };

  const goNotices = (sub = '') => {
    history.pushState(null, '', '/notices' + (sub ? '/' + encodeURIComponent(sub) : ''));
    const np = parseNoticePath(window.location.pathname)!;
    setNoticeSlug(np.slug); setCurrentPage(np.page);
    window.scrollTo(0, 0);
  };

  const goProjects = (slug = '') => {
    history.pushState(null, '', '/projects' + (slug ? '/' + encodeURIComponent(slug) : ''));
    const pp = parseProjectPath(window.location.pathname)!;
    setProjectSlug(pp.slug); setCurrentPage(pp.page);
    window.scrollTo(0, 0);
  };

  const handleNavigate = (page: string) => {
    if (page === 'notices') { goNotices(); return; }
    if (page === 'projects') { goProjects(); return; }
    const knownPages: Page[] = ['home','article','category','privacy','terms','advertise','trending','videos','live','archives','admin','login','community','contact','submit','about','careers','podcasts','editorials','factcheck','directory','offline'];
    if (knownPages.includes(page as Page)) {
      history.pushState(null, '', page === 'home' ? '/' : '/' + page);
      setCurrentPage(page as Page);
    } else {
      history.pushState(null, '', '/');
      setCurrentPage('home');
    }
    window.scrollTo(0, 0);
  };

  const publishDefaultCategory = currentPage === 'category' ? activeCategory : undefined;

  const searchResults = searchQuery.trim().length > 1
    ? articles.filter(a =>
        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.author.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  return (
    <MotionConfig reducedMotion={lite ? 'always' : 'user'}>
    <div className="min-h-screen flex flex-col font-sans bg-news-bg text-news-text overflow-x-hidden">
      <Navbar
        user={user}
        onLogout={handleLogout}
        onLoginClick={() => setCurrentPage('login')}
        onCategoryClick={handleCategorySelect}
        onNavigate={handleNavigate}
        onSearchOpen={() => setShowSearch(true)}
        onAdminClick={() => setCurrentPage('admin')}
      />
      <OfflineBanner onOpenSaved={() => handleNavigate('offline')} />

      <main className="flex-grow bg-news-bg relative">
        <Suspense fallback={<PageSpinner />}>
          <AnimatePresence mode="wait">
            {currentPage === 'login' && (
              <motion.div key="login" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <Login onLoginSuccess={(loggedInUser) => { setUser(loggedInUser); setCurrentPage('admin'); }} />
              </motion.div>
            )}
            {currentPage === 'admin' && user && (user.role === 'journalist' || user.role === 'admin') && (
              <motion.div key="admin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <AdminDashboard user={user} />
              </motion.div>
            )}
            {currentPage === 'home' && (
              <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <Home onArticleClick={navigateToArticle} articles={recentArticles} onCategoryClick={handleCategorySelect} onNavigate={handleNavigate} loading={isLoadingArticles} />
              </motion.div>
            )}
            {currentPage === 'category' && (
              <motion.div key={`cat-${activeCategory}`} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }}>
                <CategoryPage category={activeCategory} onArticleClick={navigateToArticle} articles={recentArticles} onHomeClick={() => handleCategorySelect('')} loading={isLoadingArticles} user={user} onArticlePublished={loadArticles} />
              </motion.div>
            )}
            {currentPage === 'article' && selectedArticle && (
              <motion.div key="article" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }}>
                <ArticleView article={selectedArticle} onBack={() => { history.pushState(null, '', '/'); setCurrentPage('home'); setSelectedArticle(null); }} relatedArticles={articles.filter(a => a.id !== selectedArticle.id)} onArticleClick={navigateToArticle} user={user} onArticleUpdated={loadArticles} contentLoading={contentLoading} />
              </motion.div>
            )}
            {currentPage === 'trending' && (
              <motion.div key="trending" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <TrendingPage articles={articles} onArticleClick={navigateToArticle} loading={isLoadingArticles} />
              </motion.div>
            )}
            {currentPage === 'videos' && (
              <motion.div key="videos" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <VideosPage articles={articles} onArticleClick={navigateToArticle} loading={isLoadingArticles} user={user} onArticlePublished={loadArticles} />
              </motion.div>
            )}
            {currentPage === 'live' && (
              <motion.div key="live" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <LivePage articles={articles} onArticleClick={navigateToArticle} />
              </motion.div>
            )}
            {currentPage === 'archives' && (
              <motion.div key="archives" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <ArchivesPage articles={articles} onArticleClick={navigateToArticle} loading={isLoadingArticles} />
              </motion.div>
            )}
            {currentPage === 'privacy' && (
              <motion.div key="privacy" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <PrivacyPolicy onBack={() => handleNavigate('home')} />
              </motion.div>
            )}
            {currentPage === 'terms' && (
              <motion.div key="terms" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <TermsOfService onBack={() => handleNavigate('home')} />
              </motion.div>
            )}
            {currentPage === 'advertise' && (
              <motion.div key="advertise" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <Advertise onBack={() => handleNavigate('home')} />
              </motion.div>
            )}
            {currentPage === 'community' && (
              <motion.div key="community" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <CommunityPage onNavigate={handleNavigate} />
              </motion.div>
            )}
            {currentPage === 'contact' && (
              <motion.div key="contact" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <ContactPage onBack={() => handleNavigate('home')} />
              </motion.div>
            )}
            {currentPage === 'submit' && (
              <motion.div key="submit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <SubmitStoryPage onNavigate={handleNavigate} />
              </motion.div>
            )}
            {currentPage === 'offline' && (
              <motion.div key="offline" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <OfflinePage onOpen={openSaved} onHome={() => handleNavigate('home')} />
              </motion.div>
            )}
            {currentPage === 'notices' && (
              <motion.div key="notices" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <NoticesPage onOpenNotice={goNotices} onPlaceNotice={() => goNotices('submit')} />
              </motion.div>
            )}
            {currentPage === 'notice' && noticeSlug && (
              <motion.div key={'notice-' + noticeSlug} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <NoticeDetailPage slug={noticeSlug} onBack={() => goNotices()} />
              </motion.div>
            )}
            {currentPage === 'noticeSubmit' && (
              <motion.div key="noticeSubmit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <NoticeSubmitPage onViewNotices={() => goNotices()} />
              </motion.div>
            )}
            {currentPage === 'projects' && (
              <motion.div key="projects" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <ProjectsPage onOpenProject={goProjects} />
              </motion.div>
            )}
            {currentPage === 'project' && projectSlug && (
              <motion.div key={'project-' + projectSlug} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <ProjectDetailPage slug={projectSlug} onBack={() => goProjects()} />
              </motion.div>
            )}
            {currentPage === 'about' && (
              <motion.div key="about" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <AboutPage onNavigate={handleNavigate} />
              </motion.div>
            )}
            {currentPage === 'careers' && (
              <motion.div key="careers" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <CareersPage />
              </motion.div>
            )}
            {currentPage === 'podcasts' && (
              <motion.div key="podcasts" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <PodcastsPage />
              </motion.div>
            )}
            {currentPage === 'editorials' && (
              <motion.div key="editorials" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <EditorialsPage articles={articles} onArticleClick={navigateToArticle} loading={isLoadingArticles} />
              </motion.div>
            )}
            {currentPage === 'factcheck' && (
              <motion.div key="factcheck" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <FactCheckPage />
              </motion.div>
            )}
            {currentPage === 'directory' && (
              <motion.div key="directory" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <BusinessDirectoryPage />
              </motion.div>
            )}
          </AnimatePresence>
        </Suspense>

        {/* Floating publish button */}
        <AnimatePresence>
          {user && currentPage !== 'live' && (
            <motion.button
              initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
              whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }}
              onClick={() => setShowPublish(true)}
              className="fixed bottom-24 right-4 md:bottom-10 md:right-8 z-[90] w-14 h-14 bg-ashanti-gold text-black rounded-full shadow-2xl shadow-ashanti-gold/30 flex items-center justify-center border-2 border-ashanti-gold hover:bg-black hover:text-ashanti-gold transition-colors"
              title="Publish new story">
              <PenSquare size={22} />
            </motion.button>
          )}
        </AnimatePresence>

        <BackToTop />
      </main>

      <Footer onNavigate={handleNavigate} onCategoryClick={handleCategorySelect} />

      {/* ── Global Search overlay ──────────────────────────────── */}
      <AnimatePresence>
        {showSearch && (
          <div className="fixed inset-0 z-[200] flex flex-col px-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setShowSearch(false); setSearchQuery(''); }}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative bg-news-card shadow-2xl w-full max-w-2xl mx-auto mt-24 rounded-2xl overflow-hidden border border-news-border">
              <div className="flex items-center border-b border-news-border px-5 py-4">
                <Search size={18} className="text-ashanti-gold shrink-0 mr-4" />
                <input autoFocus type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search news, categories, authors…"
                  className="flex-grow text-base font-sans text-news-text bg-transparent focus:outline-none placeholder:text-news-muted" />
                <button onClick={() => { setShowSearch(false); setSearchQuery(''); }}
                  className="ml-4 p-1.5 text-news-muted hover:text-news-text rounded-full hover:bg-brand-surface transition-all">
                  <X size={16} />
                </button>
              </div>
              <div className="max-h-[65vh] overflow-y-auto">
                {searchQuery.trim().length > 1 ? (
                  searchResults.length > 0 ? (
                    <div className="p-3">
                      <p className="text-[10px] uppercase tracking-widest font-bold text-news-muted px-3 py-2">
                        {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
                      </p>
                      {searchResults.map(article => (
                        <button key={article.id} onClick={() => { navigateToArticle(article); setShowSearch(false); setSearchQuery(''); }}
                          className="w-full text-left flex items-start gap-4 p-3 hover:bg-brand-surface rounded-xl transition-colors group">
                          <img src={article.image} alt="" className="w-14 h-14 object-cover rounded-lg shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-ashanti-gold block mb-0.5">{article.category}</span>
                            <span className="font-heading font-bold text-news-text group-hover:text-ashanti-gold transition-colors leading-snug line-clamp-2 block text-sm">{article.title}</span>
                            <span className="text-[10px] text-news-muted mt-0.5 block">{article.author}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-16 px-6">
                      <p className="text-news-muted font-heading italic text-xl">No results for "{searchQuery}"</p>
                    </div>
                  )
                ) : (
                  <div className="p-5">
                    <p className="text-[10px] uppercase tracking-widest font-bold text-news-muted mb-4">Browse Sections</p>
                    <div className="flex flex-wrap gap-2">
                      {['Manhyia', 'Politics', 'Business', 'Sports', 'Entertainment', 'Technology', 'Lifestyle'].map(cat => (
                        <button key={cat} onClick={() => { handleCategorySelect(cat); setShowSearch(false); setSearchQuery(''); }}
                          className="px-4 py-2 rounded-full bg-brand-surface text-[10px] font-bold uppercase tracking-wider text-news-muted hover:bg-ashanti-gold hover:text-black transition-all border border-news-border">
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Publish modal ─────────────────────────────────────── */}
      <AnimatePresence>
        {showPublish && user && (
          <PublishModal user={user} defaultCategory={publishDefaultCategory}
            onClose={() => setShowPublish(false)}
            onPublished={() => { loadArticles(); setShowPublish(false); }} />
        )}
      </AnimatePresence>

      {/* ── Login modal ───────────────────────────────────────── */}
      <AnimatePresence>
        {showLoginModal && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowLoginModal(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-md bg-news-card rounded-3xl shadow-2xl border border-news-border overflow-hidden">
              <div className="p-10">
                <div className="mb-8 text-center">
                  <div className="font-heading text-3xl font-black mb-1 tracking-tighter text-news-text">BOSOMTWI <span className="text-ashanti-gold">WEB</span></div>
                  <p className="text-news-muted text-[10px] font-black uppercase tracking-[0.3em]">Journalist Access</p>
                </div>
                <form onSubmit={handleLogin} className="space-y-5">
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.2em] font-black text-news-muted flex items-center gap-2 mb-2"><Mail size={11} />Email</label>
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                      className="w-full border-b-2 border-news-border bg-transparent py-3 font-semibold text-news-text focus:outline-none focus:border-ashanti-gold transition-all placeholder:text-news-muted"
                      placeholder="you@bosomtwi.web" required />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-[0.2em] font-black text-news-muted flex items-center gap-2 mb-2"><Lock size={11} />Password</label>
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                      className="w-full border-b-2 border-news-border bg-transparent py-3 font-semibold text-news-text focus:outline-none focus:border-ashanti-gold transition-all placeholder:text-news-muted"
                      placeholder="••••••••" required />
                  </div>
                  {authError && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      className="flex items-center gap-2 text-red-500 text-xs font-bold bg-red-50 p-3 rounded-xl border border-red-100">
                      <AlertCircle size={13} /><span>{authError}</span>
                    </motion.div>
                  )}
                  <button type="submit" disabled={isAuthenticating}
                    className="w-full bg-ashanti-gold hover:bg-news-text text-black hover:text-ashanti-gold py-4 rounded-2xl font-black uppercase tracking-[0.2em] shadow-xl transition-all flex items-center justify-center gap-3 disabled:opacity-50 group mt-4">
                    <span>{isAuthenticating ? 'Signing in…' : 'Sign In'}</span>
                    {!isAuthenticating && <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />}
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Analytics />
      <SpeedInsights />
      <CookieConsentBanner />
    </div>
    </MotionConfig>
  );
}
