import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  HeartHandshake,
  Loader2,
  MessageCircle,
  MessageSquare,
  Phone,
  Sun,
} from 'lucide-react';
import { getTodaysDailyScripture } from './data/dailyVerses';
import { downloadVerifiedPdf } from './utils/downloadPdf';
import { downloadVerifiedVideo } from './utils/downloadVideo';
import { getActiveChristianSeason } from './utils/seasonalTheme';
import { Navbar } from './components/Navbar';
import { ScheduleSection } from './components/ScheduleSection';
import { TestimoniesSection } from './components/TestimoniesSection';
import { PdfViewerModal } from './components/PdfViewerModal';
import { type TestimonyPrefill } from './components/ShareTestimonyPage';
import { SeasonalGreetingModal, SeasonalGreetingStrip } from './components/SeasonalGreeting';
import { ShareButton } from './components/ShareButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { FellowshipOverviewTabs, type OverviewTabId } from './components/FellowshipOverviewTabs';
import { usePWAInstall } from './hooks/usePWAInstall';
import { getNextFellowshipStatus, getVisitorTimezoneShort, isVisitorInEastAfricaTime } from './utils/timezone';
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
  const { isInstalled } = usePWAInstall();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const nextFellowship = useMemo(
    () => getNextFellowshipStatus(FELLOWSHIP_SCHEDULE, now),
    [now]
  );
  const visitorInEAT = useMemo(() => isVisitorInEastAfricaTime(now), [now]);
  const visitorTz = useMemo(() => getVisitorTimezoneShort(now), [now]);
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
      console.error('Could not load approved testimonies:', err);
    } finally {
      setLoadingCommunity(false);
    }
  }, []);

  useEffect(() => {
    void loadApprovedTestimonies();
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

  return (
    <div id="top" className="min-h-screen bg-[#070705] text-[#1C1917]">
      <Navbar
        onOpenBooklet={() => setPdfOpen(true)}
        isAdmin={isAdmin}
        onOpenAdmin={() => setAdminOpen(true)}
      />

      <main>
        {/* Sanctuary Hero — Seamless obsidian backdrop matching the exact PDF cover emblem */}
        <section className="relative bg-[#070705] text-[#F5EFE2] pt-20 md:pt-24 overflow-hidden">
          {/* Restrained warm sanctuary glow behind the emblem */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2 w-[560px] h-[560px] rounded-full opacity-20 blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(212,175,55,0.45) 0%, rgba(212,175,55,0.08) 45%, rgba(7,7,5,0) 75%)',
            }}
          />

          <div className="relative max-w-6xl mx-auto px-6 md:px-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center min-h-[calc(100vh-12rem)] pb-12 md:pb-16">
              {/* Editorial headline column */}
              <div className="lg:col-span-6 text-center lg:text-left">
                {activeSeason && (
                  <SeasonalGreetingStrip
                    season={activeSeason}
                    onOpenCard={() => setSeasonModalOpen(true)}
                  />
                )}
                <p className="text-xs tracking-[0.16em] text-[#D4AF37]">
                  {FELLOWSHIP_META.fullTitle} · {FELLOWSHIP_META.year}
                </p>

                <h1 className="mt-5 font-display text-[clamp(2.35rem,4.4vw,3.85rem)] font-medium leading-[1.12] tracking-[0.06em] text-[#FAF5E9] text-balance">
                  Arise. Revive. Impact.
                </h1>

                <p className="mt-6 text-lg md:text-xl italic leading-relaxed text-[#EED486] max-w-xl mx-auto lg:mx-0">
                  “{FELLOWSHIP_META.scriptureQuote}”
                  <span className="not-italic block mt-2 text-xs tracking-[0.16em] text-[#B9B09E]">
                    {FELLOWSHIP_META.scriptureRef} · {FELLOWSHIP_META.leader}
                  </span>
                </p>

                <p className="mt-6 text-[15px] md:text-base leading-[1.8] text-[#D2C9B8] max-w-lg mx-auto lg:mx-0">
                  A family of faith-driven young people hungry for God, carrying one another’s
                  burdens and gathering in prayer to prepare a generation for spiritual awakening.
                </p>

                <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-3 sm:gap-4">
                  <PWAInstallButton variant="hero" />
                  <a
                    href="#about"
                    onClick={() => setOverviewTab('about')}
                    className="inline-flex items-center justify-center min-h-[46px] px-5 py-3 text-sm tracking-[0.04em] border border-[#D4AF37]/45 text-[#F5E7BA] hover:border-[#EED486] hover:text-white transition-colors duration-200 whitespace-nowrap shrink-0"
                  >
                    Explore Fellowship
                  </a>
                  <button
                    type="button"
                    onClick={() => setPdfOpen(true)}
                    className="inline-flex items-center gap-2 px-2 py-2 text-sm tracking-[0.04em] text-[#E8DFCE] hover:text-white underline underline-offset-8 decoration-[#D4AF37]/50 hover:decoration-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    Booklet PDF
                  </button>
                </div>

                {/* High-visibility quick actions: Daily Scripture, KJV Bible & Prayer Request */}
                <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl mx-auto lg:mx-0">
                  <a
                    href="#daily-scripture"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToHash('#daily-scripture');
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 text-[13px] font-medium tracking-[0.03em] text-[#FAF5E9] bg-[#D4AF37]/[0.12] border border-[#D4AF37]/55 hover:bg-[#D4AF37]/25 hover:border-[#EED486] transition-colors whitespace-nowrap"
                  >
                    <Sun className="w-4 h-4 text-[#EED486] shrink-0" />
                    <span>Daily Scripture</span>
                  </a>
                  <a
                    href="#bible"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToHash('#bible');
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 text-[13px] font-medium tracking-[0.03em] text-[#FAF5E9] bg-[#D4AF37]/[0.12] border border-[#D4AF37]/55 hover:bg-[#D4AF37]/25 hover:border-[#EED486] transition-colors whitespace-nowrap"
                  >
                    <BookMarked className="w-4 h-4 text-[#EED486] shrink-0" />
                    <span>Read Bible</span>
                  </a>
                  <a
                    href="#prayer-request"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToHash('#prayer-request');
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 text-[13px] font-medium tracking-[0.03em] text-[#FAF5E9] bg-[#D4AF37]/[0.12] border border-[#D4AF37]/55 hover:bg-[#D4AF37]/25 hover:border-[#EED486] transition-colors whitespace-nowrap"
                  >
                    <HeartHandshake className="w-4 h-4 text-[#EED486] shrink-0" />
                    <span>Prayer Request</span>
                  </a>
                </div>

                {/* Leader direct contact at beginning */}
                <div className="mt-6 pt-5 border-t border-white/10 max-w-xl mx-auto lg:mx-0 flex flex-col sm:flex-row sm:items-center justify-center lg:justify-start gap-x-4 gap-y-2 text-xs text-[#CFC7B6]">
                  <span className="whitespace-nowrap">
                    <span className="text-[#EED486] font-medium">{FELLOWSHIP_META.leader}</span>
                    <span aria-hidden="true" className="mx-2 text-white/30">·</span>
                    <a
                      href={FELLOWSHIP_META.leaderTelHref}
                      className="text-[#FAF5E9] tabular-nums hover:text-[#EED486] transition-colors"
                    >
                      {FELLOWSHIP_META.leaderPhone}
                    </a>
                  </span>
                  <div className="flex items-center justify-center lg:justify-start gap-3.5 text-[#D4AF37]">
                    <a
                      href={FELLOWSHIP_META.leaderWhatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <a
                      href={FELLOWSHIP_META.leaderSmsHref}
                      className="inline-flex items-center gap-1 hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message
                    </a>
                    <a
                      href={FELLOWSHIP_META.leaderTelHref}
                      className="inline-flex items-center gap-1 hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                    <span aria-hidden="true" className="text-white/20">·</span>
                    <ShareButton variant="hero" />
                  </div>
                </div>
              </div>

              {/* Exact authentic PDF cover emblem */}
              <div className="lg:col-span-6 flex items-center justify-center">
                {emblemFailed ? (
                  <div className="w-full max-w-md aspect-square border border-[#D4AF37]/40 bg-[#0D0B07] flex flex-col items-center justify-center p-8 text-center">
                    <span className="font-display text-5xl text-[#D4AF37] tracking-[0.12em]">
                      GA
                    </span>
                    <span className="mt-4 font-display text-xl text-[#FAF5E9] tracking-[0.14em]">
                      Great Awakening
                    </span>
                    <span className="mt-2 text-xs tracking-[0.16em] text-[#EED486]">
                      Arise · Revive · Impact
                    </span>
                    <span className="mt-4 text-xs text-[#B9B09E]">{FELLOWSHIP_META.leader}</span>
                  </div>
                ) : (
                  <img
                    src={FELLOWSHIP_META.emblemImage}
                    alt="The Great Awakening Fellowship official gold emblem — GA crest with dove, cross, open Bible, Arise Revive Impact, Joel 2:28, and Minister Joel Mugalya"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemFailed(true)}
                    className="w-full max-w-[460px] lg:max-w-[500px] h-auto object-contain select-none"
                  />
                )}
              </div>
            </div>

            {/* Operational utility ribbon */}
            <div className="border-t border-[#D4AF37]/20 py-5 grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-4 text-xs">
              <div>
                <span className="block tracking-[0.1em] text-[#9E9484]">Founded</span>
                <span className="mt-1 block text-[#F4EFE6] tabular-nums">
                  {FELLOWSHIP_META.foundedDate}
                </span>
              </div>
              <div>
                <span className="block tracking-[0.1em] text-[#9E9484]">Gathering Days</span>
                <span className="mt-1 block text-[#F4EFE6]">
                  {FELLOWSHIP_META.meetingDaysShort}
                </span>
              </div>
              <div>
                <span className="block tracking-[0.1em] text-[#9E9484]">
                  {nextFellowship?.state === 'live' ? 'Happening Now' : 'Next Fellowship'}
                </span>
                <a
                  href="#schedule"
                  className="mt-1 inline-flex items-center gap-1.5 text-[#F4EFE6] hover:text-[#EED486] tabular-nums transition-colors"
                >
                  {nextFellowship?.state === 'live' && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#EED486] animate-pulse shrink-0"
                    />
                  )}
                  <span>
                    {nextFellowship
                      ? nextFellowship.compactText
                      : visitorInEAT
                        ? FELLOWSHIP_META.meetingTime
                        : `${FELLOWSHIP_META.meetingTime} (${visitorTz})`}
                  </span>
                </a>
              </div>
              <div>
                <span className="block tracking-[0.1em] text-[#9E9484]">Leadership</span>
                <span className="mt-1 block text-[#F4EFE6]">
                  {FELLOWSHIP_META.leader}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Dedicated Daily Fellowship Resources Band — Daily Scripture, KJV Bible & Prayer Request */}
        <section
          id="resources"
          aria-labelledby="resources-section-title"
          className="bg-[#FAF8F3] text-[#1C1917] py-16 md:py-20 border-t border-[#D4AF37]/30"
        >
          <div className="max-w-6xl mx-auto px-6 md:px-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs tracking-[0.14em] text-[#7F5E10]">
                  Word &amp; Prayer · Open Daily
                </p>
                <h2
                  id="resources-section-title"
                  className="mt-2 font-display text-2xl md:text-3xl tracking-[0.03em] text-[#1C1917] text-balance"
                >
                  Scripture, Study &amp; Intercession
                </h2>
              </div>
              <p className="text-sm text-[#575049] max-w-md md:text-right">
                Read today’s verse, read the Bible in multiple versions, or send a private prayer request
                directly to the fellowship leadership.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 bg-[#F3EFE6] border border-[#D9D1C2] divide-y lg:divide-y-0 lg:divide-x divide-[#D9D1C2]">
              {/* Daily Scripture */}
              <div className="p-7 md:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 text-xs tracking-[0.12em] text-[#7F5E10]">
                    <Sun className="w-4 h-4 shrink-0" />
                    <span>Daily Scripture · {todaysScripture.verse.theme}</span>
                  </div>
                  <h3 className="mt-3 font-display text-xl tracking-[0.03em] text-[#1C1917]">
                    {todaysScripture.verse.ref}
                  </h3>
                  <p className="mt-2.5 text-sm italic leading-relaxed text-[#443E37] line-clamp-3">
                    “{todaysScripture.verse.text}”
                  </p>
                  <p className="mt-2 text-xs text-[#6B6257]">{todaysScripture.formattedDate}</p>
                </div>
                <div>
                  <a
                    href="#daily-scripture"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToHash('#daily-scripture');
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium tracking-[0.03em] bg-[#1C1917] text-[#FAF5E9] hover:bg-[#332E29] transition-colors whitespace-nowrap"
                  >
                    <span>Read Today’s Verse</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>

              {/* Bible Reader */}
              <div className="p-7 md:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 text-xs tracking-[0.12em] text-[#7F5E10]">
                    <BookMarked className="w-4 h-4 shrink-0" />
                    <span>66 Books · 32 Free Translations</span>
                  </div>
                  <h3 className="mt-3 font-display text-xl tracking-[0.03em] text-[#1C1917]">
                    Bible Reader &amp; Study
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#443E37]">
                    Search all 66 books, compare 32 free translations side by side, listen aloud,
                    read Study Bible notes, track reading plans, highlights, and personal notes.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigateToHash(`#bible?ref=${encodeURIComponent('1 Chronicles 4:10')}`)
                    }
                    className="mt-2.5 text-xs font-medium text-[#7F5E10] underline underline-offset-4 decoration-[#7F5E10]/40 hover:decoration-[#7F5E10] cursor-pointer"
                  >
                    Jump to 2027 Theme: 1 Chronicles 4:10
                  </button>
                </div>
                <div>
                  <a
                    href="#bible"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToHash('#bible');
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium tracking-[0.03em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors whitespace-nowrap"
                  >
                    <span>Open Bible</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>

              {/* Private Prayer Request */}
              <div className="p-7 md:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 text-xs tracking-[0.12em] text-[#7F5E10]">
                    <HeartHandshake className="w-4 h-4 shrink-0" />
                    <span>Strictly Confidential</span>
                  </div>
                  <h3 className="mt-3 font-display text-xl tracking-[0.03em] text-[#1C1917]">
                    Send a Prayer Request
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#443E37]">
                    Share any burden, thanksgiving, or need privately with Minister Joel Mugalya
                    and the intercession team. Requests are never published on the website.
                  </p>
                </div>
                <div>
                  <a
                    href="#prayer-request"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToHash('#prayer-request');
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium tracking-[0.03em] bg-[#1C1917] text-[#FAF5E9] hover:bg-[#332E29] transition-colors whitespace-nowrap"
                  >
                    <span>Send Prayer Request</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>
            </div>

            {/* Compact Vidmate-style Web App Install Strip (auto-hides once installed) */}
            {!isInstalled && (
              <div className="mt-6 bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/40 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="Awakening app icon"
                    className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-[#D4AF37]/50 bg-[#070705] shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] tracking-[0.14em] uppercase text-[#D4AF37]">
                      Official Web App · Free &amp; No Play Store Needed
                    </p>
                    <h3 className="mt-0.5 font-display text-lg sm:text-xl tracking-[0.03em] text-[#FAF5E9]">
                      Get the <span className="text-[#EED486]">Awakening</span> App
                    </h3>
                    <p className="mt-0.5 text-xs sm:text-sm text-[#CFC7B6]">
                      Install directly from the web for one-tap access, offline Bible reading, daily
                      scripture, and prayer lists.
                    </p>
                  </div>
                </div>
                <div className="w-full sm:w-auto sm:min-w-[190px] shrink-0">
                  <PWAInstallButton variant="card" label="Install App Now" />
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
          className="bg-[#070705] text-[#F4EFE6] py-16 md:py-20 border-t border-[#D4AF37]/25 scroll-mt-16"
        >
          <div className="max-w-3xl mx-auto px-6 md:px-10">
            <div className="text-center">
              <p className="text-xs tracking-[0.16em] text-[#D4AF37]">
                Closing Charge · {LEADER_MESSAGE.scriptureRef}
              </p>
              <h2 className="mt-2 font-display text-2xl md:text-3xl tracking-[0.05em] text-[#FAF5E9] text-balance">
                {LEADER_MESSAGE.heading}
              </h2>
            </div>

            <blockquote className="my-8 py-6 border-y border-[#D4AF37]/25 text-center">
              <p className="font-serif text-lg md:text-xl italic leading-relaxed text-[#EED486]">
                {LEADER_MESSAGE.scriptureQuote}
              </p>
              <footer className="mt-2 text-xs tracking-[0.14em] text-[#B9B09E]">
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

            <div className="mt-10 pt-8 border-t border-white/10 text-center">
              <p className="font-display text-lg md:text-xl tracking-[0.14em] text-[#EED486]">
                {LEADER_MESSAGE.closing}
              </p>
              <p className="mt-1.5 text-xs tracking-[0.14em] text-[#A99F8D]">
                {LEADER_MESSAGE.closingSub}
              </p>

              {/* Leader contact block at the end for WhatsApp, Messages & Calls */}
              <div className="mt-7 pt-6 border-t border-white/10 max-w-md mx-auto">
                <p className="text-xs tracking-[0.1em] text-[#B9B09E]">
                  For Messages, WhatsApp &amp; Calls
                </p>
                <a
                  href={FELLOWSHIP_META.leaderTelHref}
                  className="mt-1.5 inline-block font-display text-lg tracking-[0.1em] text-[#FAF5E9] hover:text-[#EED486] tabular-nums transition-colors"
                >
                  {FELLOWSHIP_META.leaderPhone}
                </a>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
                  <a
                    href={FELLOWSHIP_META.leaderWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#D4AF37]/45 text-[#EED486] hover:border-[#D4AF37] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={FELLOWSHIP_META.leaderSmsHref}
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Message
                  </a>
                  <a
                    href={FELLOWSHIP_META.leaderTelHref}
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call
                  </a>
                </div>
              </div>

              <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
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

      {/* Quiet institutional footer */}
      <footer className="bg-[#050504] text-[#9E9484] border-t border-white/10 py-10">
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
    </div>
  );
}
