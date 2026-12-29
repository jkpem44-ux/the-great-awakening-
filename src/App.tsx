import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Download,
  HeartHandshake,
  Loader2,
  MessageCircle,
  MessageSquare,
  MessageSquareQuote,
  Phone,
  Sun,
} from 'lucide-react';
import { getTodaysDailyScripture } from './data/dailyVerses';
import { downloadVerifiedPdf } from './utils/downloadPdf';
import { downloadVerifiedVideo } from './utils/downloadVideo';
import { getActiveChristianSeason } from './utils/seasonalTheme';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ScheduleSection } from './components/ScheduleSection';
import { TestimoniesSection } from './components/TestimoniesSection';
import { PdfViewerModal } from './components/PdfViewerModal';
import { type TestimonyPrefill } from './components/ShareTestimonyPage';
import { SeasonalGreetingModal, SeasonalGreetingStrip } from './components/SeasonalGreeting';
import { ShareButton } from './components/ShareButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { FellowshipOverviewTabs, type OverviewTabId } from './components/FellowshipOverviewTabs';
import { AppHomeView, type AppSheetId } from './components/AppHomeView';
import { usePWAInstall } from './hooks/usePWAInstall';
import { getNextFellowshipStatus } from './utils/timezone';
import { auth } from './lib/firebase';
import {
  checkIsCurrentUserAdmin,
  fetchApprovedTestimonies,
  type TestimonyRecord,
} from './lib/testimoniesService';
import {
  FELLOWSHIP_META,
  FELLOWSHIP_SCHEDULE,
  LEADER_MESSAGE,
} from './data/fellowshipData';

const ShareTestimonyPage = lazy(() =>
  import('./components/ShareTestimonyPage').then((m) => ({ default: m.ShareTestimonyPage }))
);
const DailyScripturePage = lazy(() =>
  import('./components/DailyScripturePage').then((m) => ({ default: m.DailyScripturePage }))
);
const PrayerRequestPage = lazy(() =>
  import('./components/PrayerRequestPage').then((m) => ({ default: m.PrayerRequestPage }))
);
const DevotionsPage = lazy(() =>
  import('./components/DevotionsPage').then((m) => ({ default: m.DevotionsPage }))
);
const BibleReaderPage = lazy(() =>
  import('./components/BibleReaderPage').then((m) => ({ default: m.BibleReaderPage }))
);
const AdminModal = lazy(() =>
  import('./components/AdminModal').then((m) => ({ default: m.AdminModal }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#070705] text-[#EED486] flex items-center justify-center">
      <div className="flex items-center gap-2.5 text-sm tracking-[0.06em]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading...</span>
      </div>
    </div>
  );
}

export default function App() {
  const [pdfOpen, setPdfOpen] = useState(false);
  const [activeHash, setActiveHash] = useState(
    () => (typeof window !== 'undefined' ? window.location.hash : '')
  );
  const isSharePage = activeHash === '#share-testimony';
  const isDailyScripturePage = activeHash === '#daily-scripture';
  const isPrayerRequestPage = activeHash === '#prayer-request';
  const isDevotionsPage = activeHash === '#devotions';
  const isBiblePage = activeHash === '#bible' || activeHash.startsWith('#bible?');
  const bibleInitialRef = useMemo(() => {
    if (!activeHash.startsWith('#bible?')) return null;
    const params = new URLSearchParams(activeHash.slice('#bible?'.length));
    return params.get('ref');
  }, [activeHash]);
  const isSubPage =
    isSharePage || isDailyScripturePage || isPrayerRequestPage || isDevotionsPage || isBiblePage;
  const [adminOpen, setAdminOpen] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#admin'
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [approvedTestimonies, setApprovedTestimonies] = useState<TestimonyRecord[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(true);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [videoStatus, setVideoStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const activeSeason = useMemo(() => getActiveChristianSeason(), []);
  const [seasonModalOpen, setSeasonModalOpen] = useState(false);
  const [testimonyPrefill, setTestimonyPrefill] = useState<TestimonyPrefill | null>(null);
  const [overviewTab, setOverviewTab] = useState<OverviewTabId>('about');
  const [showFullMessage, setShowFullMessage] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appSheet, setAppSheet] = useState<AppSheetId>(null);
  const [viewOverride, setViewOverride] = useState<'auto' | 'app' | 'web'>(() => {
    if (typeof window === 'undefined') return 'auto';
    const v = new URLSearchParams(window.location.search).get('view');
    if (v === 'app' || v === 'web') return v;
    return 'auto';
  });
  const { isInstalled } = usePWAInstall();
  const isAppExperience = viewOverride === 'app' || (viewOverride === 'auto' && isInstalled);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const nextFellowship = useMemo(
    () => getNextFellowshipStatus(FELLOWSHIP_SCHEDULE, now),
    [now]
  );
  const todaysScripture = useMemo(() => getTodaysDailyScripture(now), [now]);

  useEffect(() => {
    document.title = `${FELLOWSHIP_META.fullTitle} — Arise · Revive · Impact`;
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    if (!canonicalUrl.startsWith('http://localhost') && !canonicalUrl.startsWith('http://127.')) {
      let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.setAttribute('rel', 'canonical');
        document.head.appendChild(canonical);
      }
      canonical.setAttribute('href', canonicalUrl);
      const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
      if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);
    }
  }, []);

  useEffect(() => {
    if (!activeSeason || isSubPage) return;
    const storageKey = `ga_season_seen_${activeSeason.yearKey}`;
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') return;
      const timer = window.setTimeout(() => {
        setSeasonModalOpen(true);
      }, 450);
      return () => window.clearTimeout(timer);
    } catch {
      const timer = window.setTimeout(() => {
        setSeasonModalOpen(true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [activeSeason, isSubPage]);

  const handleCloseSeasonModal = useCallback(() => {
    setSeasonModalOpen(false);
    if (!activeSeason) return;
    try {
      window.sessionStorage.setItem(`ga_season_seen_${activeSeason.yearKey}`, '1');
    } catch {
      // ignore storage errors
    }
  }, [activeSeason]);

  useEffect(() => {
    const syncRoute = () => {
      setActiveHash(window.location.hash);
      if (window.location.hash === '#admin') {
        setAdminOpen(true);
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setAuthUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        return;
      }
      checkIsCurrentUserAdmin(nextUser)
        .then((allowed) => {
          if (active) setIsAdmin(allowed);
        })
        .catch(() => {
          if (active) setIsAdmin(false);
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const closeAdminModal = useCallback(() => {
    setAdminOpen(false);
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (auth.currentUser) {
      checkIsCurrentUserAdmin(auth.currentUser)
        .then((allowed) => setIsAdmin(allowed))
        .catch(() => setIsAdmin(false));
    } else {
      setIsAdmin(false);
    }
  }, []);

  const navigateToHash = (hash: string) => {
    window.location.hash = hash;
    setActiveHash(hash.startsWith('#') ? hash : `#${hash}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const navigateHome = () => {
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setActiveHash('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openShareTestimonyPage = () => {
    setTestimonyPrefill(null);
    navigateToHash('#share-testimony');
  };

  const closeShareTestimonyPage = () => {
    setTestimonyPrefill(null);
    if (window.location.hash === '#share-testimony') {
      window.history.replaceState(null, '', '#testimonies');
    }
    setActiveHash('#testimonies');
    window.requestAnimationFrame(() => {
      document.getElementById('testimonies')?.scrollIntoView({ behavior: 'auto' });
    });
  };

  const loadApprovedTestimonies = useCallback(async () => {
    setLoadingCommunity(true);
    try {
      const records = await fetchApprovedTestimonies();
      setApprovedTestimonies(records);
    } catch (err) {
      // Keep bundled booklet testimonies visible if community fetch fails
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('unavailable') || msg.includes('offline') || msg.includes('network')) {
        console.warn('Community testimonies temporarily unavailable; showing bundled stories.');
      } else {
        console.error('Could not load approved testimonies:', err);
      }
    } finally {
      setLoadingCommunity(false);
    }
  }, []);

  useEffect(() => {
    void loadApprovedTestimonies();
    const handleOnline = () => {
      void loadApprovedTestimonies();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [loadApprovedTestimonies]);

  const handleDownloadPdf = async () => {
    if (pdfStatus === 'loading') return;
    setPdfStatus('loading');
    setPdfError(null);
    const result = await downloadVerifiedPdf(
      FELLOWSHIP_META.pdfUrl,
      FELLOWSHIP_META.pdfFilename
    );
    if (result.ok) {
      setPdfStatus('done');
      window.setTimeout(() => setPdfStatus('idle'), 3000);
    } else {
      setPdfStatus('error');
      setPdfError(result.error ?? 'Could not download PDF.');
    }
  };

  const handleDownloadVideo = async () => {
    if (videoStatus === 'loading') return;
    setVideoStatus('loading');
    setVideoProgress(0);
    setVideoError(null);
    const result = await downloadVerifiedVideo(
      FELLOWSHIP_META.introVideoUrl,
      FELLOWSHIP_META.introVideoFilename,
      (percent) => setVideoProgress(percent)
    );
    if (result.ok) {
      setVideoStatus('done');
      setVideoProgress(100);
      window.setTimeout(() => {
        setVideoStatus('idle');
        setVideoProgress(null);
      }, 3000);
    } else {
      setVideoStatus('error');
      setVideoProgress(null);
      setVideoError(result.error ?? 'Could not download video.');
    }
  };

  if (isSharePage) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <ShareTestimonyPage onBack={closeShareTestimonyPage} prefill={testimonyPrefill} />
        <AdminModal
          open={adminOpen}
          onClose={closeAdminModal}
          onApprovedChanged={() => void loadApprovedTestimonies()}
        />
        <OfflineIndicator />
      </Suspense>
    );
  }

  if (isDailyScripturePage) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <DailyScripturePage
          isAdmin={isAdmin}
          onBack={navigateHome}
          onOpenPrayerRequest={() => navigateToHash('#prayer-request')}
          onOpenBible={(ref) => navigateToHash(`#bible?ref=${encodeURIComponent(ref)}`)}
        />
        <AdminModal
          open={adminOpen}
          onClose={closeAdminModal}
          onApprovedChanged={() => void loadApprovedTestimonies()}
        />
        <OfflineIndicator />
      </Suspense>
    );
  }

  if (isBiblePage) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <BibleReaderPage
          initialRef={bibleInitialRef}
          authUser={authUser}
          onBack={navigateHome}
          onShareAsTestimony={(prefill) => {
            setTestimonyPrefill(prefill);
            navigateToHash('#share-testimony');
          }}
        />
        <AdminModal
          open={adminOpen}
          onClose={closeAdminModal}
          onApprovedChanged={() => void loadApprovedTestimonies()}
        />
        <OfflineIndicator />
      </Suspense>
    );
  }

  if (isPrayerRequestPage) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <PrayerRequestPage
          authUser={authUser}
          onBack={navigateHome}
          onOpenDailyScripture={() => navigateToHash('#daily-scripture')}
          onShareAsTestimony={(prefill) => {
            setTestimonyPrefill(prefill);
            navigateToHash('#share-testimony');
          }}
        />
        <AdminModal
          open={adminOpen}
          onClose={closeAdminModal}
          onApprovedChanged={() => void loadApprovedTestimonies()}
        />
        <OfflineIndicator />
      </Suspense>
    );
  }

  if (isDevotionsPage) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <DevotionsPage
          authUser={authUser}
          isAdmin={isAdmin}
          onBack={navigateHome}
          onOpenAdmin={() => setAdminOpen(true)}
        />
        <AdminModal
          open={adminOpen}
          onClose={closeAdminModal}
          onApprovedChanged={() => void loadApprovedTestimonies()}
        />
        <OfflineIndicator />
      </Suspense>
    );
  }

  if (isAppExperience) {
    return (
      <>
        <Navbar
          hideHeader
          onOpenBooklet={() => setPdfOpen(true)}
          isAdmin={isAdmin}
          onOpenAdmin={() => setAdminOpen(true)}
          drawerOpen={drawerOpen}
          onDrawerOpenChange={setDrawerOpen}
          onSelectOverviewTab={(tab) => {
            setOverviewTab(tab);
            setAppSheet('fellowship');
          }}
          onOpenSheet={(sheet) => setAppSheet(sheet)}
        />
        <AppHomeView
          authUser={authUser}
          isAdmin={isAdmin}
          todaysScripture={todaysScripture}
          nextFellowship={nextFellowship}
          activeSeason={activeSeason}
          approvedTestimonies={approvedTestimonies}
          loadingCommunity={loadingCommunity}
          pdfStatus={pdfStatus}
          pdfError={pdfError}
          videoStatus={videoStatus}
          videoProgress={videoProgress}
          videoError={videoError}
          activeSheet={appSheet}
          overviewTab={overviewTab}
          onChangeSheet={setAppSheet}
          onChangeOverviewTab={setOverviewTab}
          onOpenMenu={() => setDrawerOpen(true)}
          onOpenBooklet={() => setPdfOpen(true)}
          onDownloadPdf={() => void handleDownloadPdf()}
          onDownloadVideo={() => void handleDownloadVideo()}
          onOpenAdmin={() => setAdminOpen(true)}
          onOpenSeasonModal={() => setSeasonModalOpen(true)}
          onNavigateHash={navigateToHash}
          onOpenSubmitTestimony={openShareTestimonyPage}
          onSwitchToWebsiteView={() => {
            setAppSheet(null);
            setViewOverride('web');
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />
        <PdfViewerModal open={pdfOpen} onClose={() => setPdfOpen(false)} />
        {activeSeason && (
          <SeasonalGreetingModal
            season={activeSeason}
            open={seasonModalOpen}
            onClose={handleCloseSeasonModal}
          />
        )}
        <Suspense fallback={null}>
          <AdminModal
            open={adminOpen}
            onClose={closeAdminModal}
            onApprovedChanged={() => void loadApprovedTestimonies()}
          />
        </Suspense>
        <OfflineIndicator />
        <MobileBottomNav
          activeHash={activeHash}
          drawerOpen={drawerOpen}
          onNavigateHome={() => {
            setAppSheet(null);
            navigateHome();
          }}
          onNavigateHash={(hash) => {
            setAppSheet(null);
            navigateToHash(hash);
          }}
          onOpenMenu={() => setDrawerOpen(true)}
        />
      </>
    );
  }

  return (
    <div id="top" className="min-h-screen bg-[#070705] text-[#1C1917]">
      <Navbar
        onOpenBooklet={() => setPdfOpen(true)}
        isAdmin={isAdmin}
        onOpenAdmin={() => setAdminOpen(true)}
        drawerOpen={drawerOpen}
        onDrawerOpenChange={setDrawerOpen}
        onSelectOverviewTab={setOverviewTab}
      />

      <main>
        {/* Compact App Hero — Simple obsidian & gold welcome card */}
        <section className="relative bg-[#070705] text-[#F5EFE2] pt-20 pb-7 md:pb-9 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 w-[420px] h-[420px] rounded-full opacity-20 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(212,175,55,0.45) 0%, rgba(212,175,55,0.08) 45%, rgba(7,7,5,0) 75%)',
            }}
          />

          <div className="relative max-w-6xl mx-auto px-5 md:px-10">
            <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-6">
              <div className="flex-1 text-center sm:text-left">
                {activeSeason && (
                  <SeasonalGreetingStrip
                    season={activeSeason}
                    onOpenCard={() => setSeasonModalOpen(true)}
                  />
                )}
                <p className="text-[11px] tracking-[0.16em] uppercase text-[#D4AF37]">
                  {FELLOWSHIP_META.fullTitle}
                </p>

                <h1 className="mt-2 font-display text-[clamp(1.95rem,3.6vw,2.9rem)] font-medium leading-[1.1] tracking-[0.05em] text-[#FAF5E9]">
                  Arise. Revive. Impact.
                </h1>

                <p className="mt-2.5 text-sm md:text-base italic text-[#EED486] max-w-lg mx-auto sm:mx-0">
                  “{FELLOWSHIP_META.scriptureQuote}”{' '}
                  <span className="not-italic text-xs text-[#BFB5A3]">
                    — {FELLOWSHIP_META.scriptureRef}
                  </span>
                </p>

                {nextFellowship && (
                  <a
                    href="#schedule"
                    className="mt-3 inline-flex items-center gap-2 text-xs text-[#E8DFCE] hover:text-[#EED486] transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full ${
                        nextFellowship.state === 'live'
                          ? 'bg-[#EED486] animate-pulse'
                          : 'bg-[#D4AF37]'
                      }`}
                    />
                    <span className="tabular-nums">
                      {nextFellowship.state === 'live' ? 'Live Now · ' : 'Next: '}
                      {nextFellowship.compactText}
                    </span>
                  </a>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <PWAInstallButton variant="hero" label="Download GA Fellowship App" />
                  <button
                    type="button"
                    onClick={() => setPdfOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[46px] px-4 py-2.5 text-sm tracking-[0.04em] border border-[#D4AF37]/45 text-[#F5E7BA] hover:border-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Booklet PDF</span>
                  </button>
                </div>
              </div>

              <div className="shrink-0">
                {emblemFailed ? (
                  <div className="w-32 h-32 sm:w-44 sm:h-44 rounded-full border-2 border-[#D4AF37] bg-[#0D0B07] flex flex-col items-center justify-center text-center">
                    <span className="font-display text-3xl text-[#D4AF37] tracking-[0.1em]">GA</span>
                    <span className="mt-1 text-[10px] tracking-[0.14em] text-[#EED486]">
                      {FELLOWSHIP_META.appShortName}
                    </span>
                  </div>
                ) : (
                  <img
                    src={FELLOWSHIP_META.emblemImage}
                    alt="The Great Awakening Fellowship official gold emblem"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemFailed(true)}
                    className="w-36 sm:w-48 lg:w-56 h-auto object-contain select-none"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Simple Summarised App Home Hub */}
        <section
          id="resources"
          aria-labelledby="resources-section-title"
          className="bg-[#FAF8F3] text-[#1C1917] py-7 md:py-10 border-t border-[#D4AF37]/25"
        >
          <div className="max-w-6xl mx-auto px-5 md:px-10 space-y-4">
            <h2 id="resources-section-title" className="sr-only">
              Quick Fellowship Hub
            </h2>

            {/* Today's Verse Compact Card */}
            <a
              href="#daily-scripture"
              onClick={(e) => {
                e.preventDefault();
                navigateToHash('#daily-scripture');
              }}
              className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#E4DDD0] hover:border-[#C59F2B] p-4 sm:p-5 shadow-xs transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#9A7418]">
                  <Sun className="w-4 h-4 shrink-0" />
                  <span>Daily Scripture · {todaysScripture.verse.ref}</span>
                </div>
                <p className="text-sm sm:text-[15px] italic leading-snug text-[#2B2621] line-clamp-2">
                  “{todaysScripture.verse.text}”
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium tracking-[0.04em] bg-[#1C1917] text-[#FAF5E9] group-hover:bg-[#332E29] whitespace-nowrap shrink-0 self-start sm:self-center transition-colors">
                <span>Read Verse</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </a>

            {/* 4 Clean Quick-Access App Tiles (2x2 on mobile, 4-col on desktop) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <a
                href="#bible"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToHash('#bible');
                }}
                className="group bg-white border border-[#E4DDD0] hover:border-[#C59F2B] p-4 transition-colors shadow-xs"
              >
                <BookMarked className="w-5 h-5 text-[#9A7418]" />
                <h3 className="mt-2.5 font-display text-[15px] tracking-[0.02em] text-[#1C1917] group-hover:text-[#8A6510] transition-colors">
                  Bible &amp; Study
                </h3>
                <p className="mt-0.5 text-xs text-[#6B6257]">32 free versions &amp; notes</p>
              </a>

              <a
                href="#prayer-request"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToHash('#prayer-request');
                }}
                className="group bg-white border border-[#E4DDD0] hover:border-[#C59F2B] p-4 transition-colors shadow-xs"
              >
                <HeartHandshake className="w-5 h-5 text-[#9A7418]" />
                <h3 className="mt-2.5 font-display text-[15px] tracking-[0.02em] text-[#1C1917] group-hover:text-[#8A6510] transition-colors">
                  Prayer Request
                </h3>
                <p className="mt-0.5 text-xs text-[#6B6257]">Private &amp; confidential</p>
              </a>

              <a
                href="#schedule"
                className="group bg-white border border-[#E4DDD0] hover:border-[#C59F2B] p-4 transition-colors shadow-xs"
              >
                <Calendar className="w-5 h-5 text-[#9A7418]" />
                <h3 className="mt-2.5 font-display text-[15px] tracking-[0.02em] text-[#1C1917] group-hover:text-[#8A6510] transition-colors">
                  Weekly Schedule
                </h3>
                <p className="mt-0.5 text-xs text-[#6B6257]">{FELLOWSHIP_META.meetingDaysShort}</p>
              </a>

              <a
                href="#testimonies"
                className="group bg-white border border-[#E4DDD0] hover:border-[#C59F2B] p-4 transition-colors shadow-xs"
              >
                <MessageSquareQuote className="w-5 h-5 text-[#9A7418]" />
                <h3 className="mt-2.5 font-display text-[15px] tracking-[0.02em] text-[#1C1917] group-hover:text-[#8A6510] transition-colors">
                  Testimonies
                </h3>
                <p className="mt-0.5 text-xs text-[#6B6257]">Lives touched by God</p>
              </a>
            </div>

            {/* Compact Download Web App Strip (auto-hides once installed) */}
            {!isInstalled && (
              <div className="bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt={`${FELLOWSHIP_META.appShortName} app icon`}
                    className="w-11 h-11 rounded-xl border border-[#D4AF37]/50 bg-[#070705] shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-base tracking-[0.03em] text-[#FAF5E9]">
                      Get the <span className="text-[#EED486]">{FELLOWSHIP_META.appShortName}</span> App
                    </h3>
                    <p className="text-xs text-[#CFC7B6]">
                      Free web app · Works offline · Auto-updates
                    </p>
                  </div>
                </div>
                <div className="w-full sm:w-auto sm:min-w-[180px] shrink-0">
                  <PWAInstallButton variant="card" label={`Download ${FELLOWSHIP_META.appShortName}`} />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Interactive Fellowship Hub — Replaces 4 long scrolling sections with clean browsable tabs */}
        <FellowshipOverviewTabs
          activeTab={overviewTab}
          onTabChange={setOverviewTab}
          isAdmin={isAdmin}
          videoStatus={videoStatus}
          videoProgress={videoProgress}
          videoError={videoError}
          onDownloadVideo={() => void handleDownloadVideo()}
        />

        {/* Weekly Fellowship Schedule */}
        <ScheduleSection />

        {/* Testimonies Card Grid */}
        <TestimoniesSection
          approvedTestimonies={approvedTestimonies}
          loadingCommunity={loadingCommunity}
          isAdmin={isAdmin}
          onOpenSubmit={openShareTestimonyPage}
          onOpenAdmin={() => setAdminOpen(true)}
        />

        {/* Compact Closing Charge — Expands to full message in one tap */}
        <section
          id="message"
          className="bg-[#070705] text-[#F4EFE6] py-10 md:py-12 border-t border-[#D4AF37]/25 scroll-mt-16"
        >
          <div className="max-w-3xl mx-auto px-6 md:px-10">
            <div className="text-center">
              <p className="text-xs tracking-[0.16em] text-[#D4AF37]">
                Closing Charge · {LEADER_MESSAGE.scriptureRef}
              </p>
              <h2 className="mt-1.5 font-display text-2xl md:text-3xl tracking-[0.05em] text-[#FAF5E9] text-balance">
                {LEADER_MESSAGE.heading}
              </h2>
            </div>

            <blockquote className="my-5 py-4 border-y border-[#D4AF37]/25 text-center">
              <p className="font-serif text-base md:text-lg italic leading-relaxed text-[#EED486]">
                {LEADER_MESSAGE.scriptureQuote}
              </p>
              <footer className="mt-1.5 text-xs tracking-[0.14em] text-[#B9B09E]">
                {LEADER_MESSAGE.scriptureRef}
              </footer>
            </blockquote>

            <div className="space-y-4 text-[15px] md:text-base leading-[1.82] text-[#E6DFD2]">
              <p>{LEADER_MESSAGE.paragraphs[0]}</p>
              {showFullMessage &&
                LEADER_MESSAGE.paragraphs.slice(1).map((p, idx) => <p key={idx}>{p}</p>)}
            </div>

            {LEADER_MESSAGE.paragraphs.length > 1 && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setShowFullMessage((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs tracking-[0.06em] uppercase text-[#EED486] hover:text-white underline underline-offset-4 decoration-[#D4AF37]/50 cursor-pointer"
                >
                  <span>{showFullMessage ? 'Show Less' : 'Read Full Message'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      showFullMessage ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-white/10 text-center">
              <p className="font-display text-base md:text-lg tracking-[0.14em] text-[#EED486]">
                {LEADER_MESSAGE.closing}
              </p>
              <p className="mt-1 text-xs tracking-[0.14em] text-[#A99F8D]">
                {LEADER_MESSAGE.closingSub}
              </p>

              {/* Leader contact block at the end for WhatsApp, Messages & Calls */}
              <div className="mt-5 pt-4 border-t border-white/10 max-w-md mx-auto">
                <p className="text-xs tracking-[0.1em] text-[#B9B09E]">
                  For Messages, WhatsApp &amp; Calls
                </p>
                <a
                  href={FELLOWSHIP_META.leaderTelHref}
                  className="mt-1 inline-block font-display text-base tracking-[0.1em] text-[#FAF5E9] hover:text-[#EED486] tabular-nums transition-colors"
                >
                  {FELLOWSHIP_META.leaderPhone}
                </a>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs">
                  <a
                    href={FELLOWSHIP_META.leaderWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D4AF37]/45 text-[#EED486] hover:border-[#D4AF37] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={FELLOWSHIP_META.leaderSmsHref}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Message
                  </a>
                  <a
                    href={FELLOWSHIP_META.leaderTelHref}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call
                  </a>
                </div>
              </div>

              <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="inline-flex items-center gap-2 justify-center px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-4 h-4" />
                  Read Booklet Edition
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={pdfStatus === 'loading'}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm tracking-[0.04em] text-[#E8DFCE] border border-[#D4AF37]/40 hover:border-[#D4AF37] hover:text-white disabled:opacity-70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {pdfStatus === 'loading' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Preparing PDF...
                    </>
                  ) : pdfStatus === 'done' ? (
                    <>
                      <Check className="w-4 h-4" />
                      PDF Downloaded
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Download PDF Booklet
                    </>
                  )}
                </button>
                <ShareButton variant="closing" />
              </div>
              {pdfStatus === 'error' && pdfError && (
                <p role="alert" className="mt-4 text-xs text-[#F5D0B5]">
                  {pdfError}{' '}
                  <a
                    href={FELLOWSHIP_META.pdfUrl}
                    download={FELLOWSHIP_META.pdfFilename}
                    className="underline text-[#FDE68A] hover:text-white"
                  >
                    Direct PDF link
                  </a>
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet institutional footer (extra bottom padding on mobile to clear bottom nav bar) */}
      <footer className="bg-[#050504] text-[#9E9484] border-t border-white/10 pt-7 pb-24 md:pb-7">
        <div className="max-w-6xl mx-auto px-6 md:px-10 flex flex-col md:flex-row items-center justify-between gap-6 text-xs">
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <a
              href="#top"
              aria-label="Back to top"
              className="w-16 h-16 shrink-0 border border-[#D4AF37]/35 bg-[#070705] p-0.5 hover:border-[#EED486] transition-colors"
            >
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                alt={`${FELLOWSHIP_META.fullTitle} official logo`}
                className="w-full h-full object-contain"
              />
            </a>
            <div>
              <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
                {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
              </p>
              <p className="mt-1 text-[#9E9484]">
                {FELLOWSHIP_META.leader} ·{' '}
                <a
                  href={FELLOWSHIP_META.leaderTelHref}
                  className="text-[#CFC7B6] hover:text-[#EED486] tabular-nums transition-colors"
                >
                  {FELLOWSHIP_META.leaderPhone}
                </a>{' '}
                · {FELLOWSHIP_META.scriptureRef}
              </p>
              <p className="mt-1 text-[#9E9484]">
                <a
                  href={FELLOWSHIP_META.contactMailtoHref}
                  className="text-[#CFC7B6] hover:text-[#EED486] transition-colors"
                >
                  {FELLOWSHIP_META.contactEmail}
                </a>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 tracking-[0.06em]">
            <a
              href="#about"
              onClick={() => setOverviewTab('about')}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              About
            </a>
            <a
              href="#story"
              onClick={() => setOverviewTab('story')}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Story
            </a>
            <a href="#schedule" className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap">
              Schedule
            </a>
            <a
              href="#testimonies"
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Testimonies
            </a>
            <a
              href="#daily-scripture"
              onClick={(e) => {
                e.preventDefault();
                navigateToHash('#daily-scripture');
              }}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Daily Scripture
            </a>
            <a
              href="#bible"
              onClick={(e) => {
                e.preventDefault();
                navigateToHash('#bible');
              }}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Read Bible
            </a>
            <a
              href="#prayer-request"
              onClick={(e) => {
                e.preventDefault();
                navigateToHash('#prayer-request');
              }}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Prayer Request
            </a>
            {isAdmin && (
              <a
                href="#devotions"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToHash('#devotions');
                }}
                className="text-[#EED486] hover:text-white transition-colors whitespace-nowrap"
              >
                Devotions
              </a>
            )}
            <button
              type="button"
              onClick={() => setPdfOpen(true)}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer"
            >
              Booklet PDF
            </button>
            <a
              href="/privacy.html"
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Privacy Policy
            </a>
            <a
              href="/terms.html"
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Terms
            </a>
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer"
            >
              {isAdmin ? 'Admin Desk' : authUser ? 'Account' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setViewOverride('app');
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="text-[#EED486] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              App Home View
            </button>
          </div>
        </div>
      </footer>

      <PdfViewerModal open={pdfOpen} onClose={() => setPdfOpen(false)} />
      {activeSeason && (
        <SeasonalGreetingModal
          season={activeSeason}
          open={seasonModalOpen}
          onClose={handleCloseSeasonModal}
        />
      )}
      <Suspense fallback={null}>
        <AdminModal
          open={adminOpen}
          onClose={closeAdminModal}
          onApprovedChanged={() => void loadApprovedTestimonies()}
        />
      </Suspense>
      <OfflineIndicator />
      <PWAInstallBanner />
      <MobileBottomNav
        activeHash={activeHash}
        drawerOpen={drawerOpen}
        onNavigateHome={navigateHome}
        onNavigateHash={navigateToHash}
        onOpenMenu={() => setDrawerOpen(true)}
      />
    </div>
  );
}
