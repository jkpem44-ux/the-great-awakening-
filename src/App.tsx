import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  Download,
  HeartHandshake,
  Loader2,
  MessageCircle,
  MessageSquare,
  MessageSquareQuote,
  PenLine,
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
import { AppSettingsModal, OPEN_SETTINGS_EVENT } from './components/AppSettingsModal';
import { AppTourModal } from './components/AppTourModal';
import { WebsiteEditorialModal } from './components/WebsiteEditorialModal';
import { usePWAInstall } from './hooks/usePWAInstall';
import { detectDeviceContext, IOS_WEBAPP_MODE_EVENT } from './utils/deviceAndClipboard';
import {
  checkForApkUpdate,
  detectAndAnnounceAppliedUpdate,
  subscribeLiveContentRefresh,
  subscribeUpdateApplied,
  type AppUpdateInfo,
} from './utils/appUpdates';
import {
  applyReducedMotionPreference,
  loadUserPreferences,
  OPEN_TOUR_EVENT,
  RESET_TIPS_EVENT,
  saveUserPreferences,
  SEASON_LAST_SHOWN_KEY,
  subscribeUserPreferences,
  TOUR_DISMISSED_KEY,
} from './utils/userPreferences';
import {
  loadFaithGrowthState,
  saveFaithGrowthState,
  subscribeFaithGrowth,
} from './utils/faithGrowthStorage';
import { initAutoStartBackgroundMusic } from './utils/backgroundMusic';
import {
  flushPendingSyncQueue,
  loadAndMergeCloudAppPrefs,
  loadAndMergeCloudFaithGrowth,
  saveCloudAppPrefs,
  saveCloudFaithGrowth,
} from './lib/memberSyncService';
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
  TESTIMONIES,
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsUpdateStatus, setSettingsUpdateStatus] = useState<
    'idle' | 'checking' | 'latest' | 'available' | 'error'
  >('idle');
  const [settingsUpdateInfo, setSettingsUpdateInfo] = useState<AppUpdateInfo | null>(null);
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
  const [tourOpen, setTourOpen] = useState(false);
  const [tourDismissed, setTourDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(TOUR_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [lessPopups, setLessPopups] = useState<boolean>(() => loadUserPreferences().lessPopups);
  const [appliedVersionToast, setAppliedVersionToast] = useState<string | null>(null);
  const [testimonyPrefill, setTestimonyPrefill] = useState<TestimonyPrefill | null>(null);
  const [overviewTab, setOverviewTab] = useState<OverviewTabId>('about');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appSheet, setAppSheet] = useState<AppSheetId>(null);
  const [webModal, setWebModal] = useState<AppSheetId>(null);
  const [iosWebFallback, setIosWebFallback] = useState<boolean>(
    () => detectDeviceContext().isIosWebFallback
  );
  const isNativeAndroid = useMemo(() => {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  }, []);
  const { isInstalled } = usePWAInstall();
  const deviceContext = useMemo(() => detectDeviceContext(), [iosWebFallback, isInstalled]);
  const isAppExperience = isNativeAndroid || deviceContext.isStandalonePwa;

  useEffect(() => {
    const syncIosFallback = () => {
      setIosWebFallback(detectDeviceContext().isIosWebFallback);
    };
    window.addEventListener(IOS_WEBAPP_MODE_EVENT, syncIosFallback);
    return () => window.removeEventListener(IOS_WEBAPP_MODE_EVENT, syncIosFallback);
  }, []);
  const [now, setNow] = useState<Date>(() => new Date());
  const [exitHintVisible, setExitHintVisible] = useState(false);
  const navStackRef = useRef<string[]>([]);
  const lastBackExitRef = useRef<number>(0);
  const exitHintTimerRef = useRef<number | null>(null);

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

  const getTodayDateKey = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Apply reduced motion, listen for tour events & announce newly applied app versions
  useEffect(() => {
    const initialPrefs = loadUserPreferences();
    applyReducedMotionPreference(initialPrefs.reducedMotion);
    setLessPopups(initialPrefs.lessPopups);

    const unsubPrefs = subscribeUserPreferences((p) => {
      applyReducedMotionPreference(p.reducedMotion);
      setLessPopups(p.lessPopups);
    });

    const onOpenTour = () => setTourOpen(true);
    const onOpenSettings = () => setSettingsOpen(true);
    const onResetTips = () => {
      try {
        setTourDismissed(window.localStorage.getItem(TOUR_DISMISSED_KEY) === '1');
      } catch {
        setTourDismissed(false);
      }
    };
    window.addEventListener(OPEN_TOUR_EVENT, onOpenTour);
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpenSettings);
    window.addEventListener(RESET_TIPS_EVENT, onResetTips);

    const stopAutoMusic = initAutoStartBackgroundMusic();

    let toastTimer: number | null = null;
    const showApplied = (ver: string) => {
      setAppliedVersionToast(ver);
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => setAppliedVersionToast(null), 5500);
    };
    const unsubApplied = subscribeUpdateApplied(showApplied);
    detectAndAnnounceAppliedUpdate();

    return () => {
      unsubPrefs();
      unsubApplied();
      stopAutoMusic();
      window.removeEventListener(OPEN_TOUR_EVENT, onOpenTour);
      window.removeEventListener(OPEN_SETTINGS_EVENT, onOpenSettings);
      window.removeEventListener(RESET_TIPS_EVENT, onResetTips);
      if (toastTimer !== null) window.clearTimeout(toastTimer);
    };
  }, []);

  useEffect(() => {
    if (!activeSeason || isSubPage || lessPopups) return;
    const todayKey = getTodayDateKey();
    try {
      if (window.localStorage.getItem(SEASON_LAST_SHOWN_KEY) === todayKey) return;
    } catch {
      // ignore storage read error
    }
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(SEASON_LAST_SHOWN_KEY, todayKey);
      } catch {
        // ignore storage write error
      }
      setSeasonModalOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [activeSeason, isSubPage, lessPopups]);

  const handleCloseSeasonModal = useCallback(() => {
    setSeasonModalOpen(false);
    try {
      window.localStorage.setItem(SEASON_LAST_SHOWN_KEY, getTodayDateKey());
    } catch {
      // ignore storage errors
    }
    // Queue compact guided tour sequentially right after the daily seasonal card closes
    // (never overlapping two modals, and respecting lessPopups & prior dismissal).
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(TOUR_DISMISSED_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (!dismissed && !loadUserPreferences().lessPopups) {
      window.setTimeout(() => {
        setTourOpen(true);
      }, 280);
    }
  }, []);

  const prevHashRef = useRef<string>(typeof window !== 'undefined' ? window.location.hash : '');

  useEffect(() => {
    const syncRoute = () => {
      const next = window.location.hash || '';
      const prev = prevHashRef.current || '';
      if (next !== prev && next !== '#admin' && prev !== '#admin') {
        const stack = navStackRef.current;
        if (stack[stack.length - 1] === next) {
          stack.pop();
        } else if (stack[stack.length - 1] !== prev) {
          stack.push(prev);
          if (stack.length > 30) stack.shift();
        }
      }
      prevHashRef.current = next;
      setActiveHash(next);
      if (next === '#admin') {
        setAdminOpen(true);
      } else if (next === '#schedule' || next === '#testimonies' || next === '#message') {
        const sheet = next.slice(1) as 'schedule' | 'testimonies' | 'message';
        if (isAppExperience) setAppSheet(sheet);
        else setWebModal(sheet);
      } else if (next === '#about' || next === '#story' || next === '#leadership' || next === '#video') {
        setOverviewTab(next.slice(1) as OverviewTabId);
        if (isAppExperience) setAppSheet('fellowship');
        else setWebModal('fellowship');
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, [isAppExperience]);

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

      // Restore & merge preferences + faith-growth rewards and flush pending offline queue
      const uid = nextUser.uid;
      void (async () => {
        await flushPendingSyncQueue(uid, loadUserPreferences(), loadFaithGrowthState());
        const [mergedPrefs, mergedGrowth] = await Promise.all([
          loadAndMergeCloudAppPrefs(uid, loadUserPreferences()),
          loadAndMergeCloudFaithGrowth(uid, loadFaithGrowthState()),
        ]);
        if (!active) return;
        saveUserPreferences(mergedPrefs, false);
        saveFaithGrowthState(mergedGrowth, false);
      })();
    });

    let prefsDebounce: number | null = null;
    let growthDebounce: number | null = null;

    const unsubPrefsBackup = subscribeUserPreferences((nextPrefs) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      if (prefsDebounce !== null) window.clearTimeout(prefsDebounce);
      prefsDebounce = window.setTimeout(() => {
        void saveCloudAppPrefs(uid, nextPrefs);
      }, 1200);
    });

    const unsubGrowthBackup = subscribeFaithGrowth((nextGrowth) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      if (growthDebounce !== null) window.clearTimeout(growthDebounce);
      growthDebounce = window.setTimeout(() => {
        void saveCloudFaithGrowth(uid, nextGrowth);
      }, 1200);
    });

    const onOnlineFlush = () => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      void flushPendingSyncQueue(uid, loadUserPreferences(), loadFaithGrowthState());
    };
    window.addEventListener('online', onOnlineFlush);

    return () => {
      active = false;
      unsubscribe();
      unsubPrefsBackup();
      unsubGrowthBackup();
      window.removeEventListener('online', onOnlineFlush);
      if (prefsDebounce !== null) window.clearTimeout(prefsDebounce);
      if (growthDebounce !== null) window.clearTimeout(growthDebounce);
    };
  }, []);

  const closeAdminModal = useCallback(() => {
    setAdminOpen(false);
    if (window.location.hash === '#admin') {
      prevHashRef.current = '';
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setActiveHash('');
    }
    if (auth.currentUser) {
      checkIsCurrentUserAdmin(auth.currentUser)
        .then((allowed) => setIsAdmin(allowed))
        .catch(() => setIsAdmin(false));
    } else {
      setIsAdmin(false);
    }
  }, []);

  const navigateToHash = useCallback((hash: string) => {
    const normalized = hash.startsWith('#') ? hash : `#${hash}`;
    const current = window.location.hash || '';
    if (current !== normalized) {
      const stack = navStackRef.current;
      if (stack[stack.length - 1] !== current) {
        stack.push(current);
        if (stack.length > 30) stack.shift();
      }
    }
    prevHashRef.current = normalized;
    window.location.hash = normalized;
    setActiveHash(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateHome = useCallback(() => {
    navStackRef.current = [];
    prevHashRef.current = '';
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setActiveHash('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateBack = useCallback(() => {
    const prev = navStackRef.current.pop();
    if (prev !== undefined && prev !== '') {
      prevHashRef.current = prev;
      window.history.replaceState(null, '', prev);
      setActiveHash(prev);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    prevHashRef.current = '';
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setActiveHash('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const backStateRef = useRef({
    adminOpen,
    settingsOpen,
    tourOpen,
    pdfOpen,
    seasonModalOpen,
    drawerOpen,
    appSheet,
    webModal,
    activeHash,
    closeAdminModal,
    handleCloseSeasonModal,
    navigateBack,
  });
  backStateRef.current = {
    adminOpen,
    settingsOpen,
    tourOpen,
    pdfOpen,
    seasonModalOpen,
    drawerOpen,
    appSheet,
    webModal,
    activeHash,
    closeAdminModal,
    handleCloseSeasonModal,
    navigateBack,
  };

  // Android hardware / system Back button: close overlays, walk history stack, exit only from root Home
  useEffect(() => {
    if (!isNativeAndroid) return;
    let active = true;
    let removeListener: (() => void) | null = null;

    void import('@capacitor/app')
      .then(({ App: CapApp }) =>
        CapApp.addListener('backButton', () => {
          const s = backStateRef.current;
          const overlayEvent = new CustomEvent('ga-close-top-overlay', { cancelable: true });
          if (!window.dispatchEvent(overlayEvent)) {
            return;
          }
          if (s.adminOpen) {
            s.closeAdminModal();
            return;
          }
          if (s.settingsOpen) {
            setSettingsOpen(false);
            return;
          }
          if (s.tourOpen) {
            setTourOpen(false);
            return;
          }
          if (s.pdfOpen) {
            setPdfOpen(false);
            return;
          }
          if (s.seasonModalOpen) {
            s.handleCloseSeasonModal();
            return;
          }
          if (s.drawerOpen) {
            setDrawerOpen(false);
            return;
          }
          if (s.appSheet) {
            setAppSheet(null);
            return;
          }
          if (s.webModal) {
            setWebModal(null);
            return;
          }
          if (navStackRef.current.length > 0 || (s.activeHash && s.activeHash !== '#top')) {
            s.navigateBack();
            return;
          }

          // Already at root Home with no open overlays or prior history
          const nowMs = Date.now();
          if (nowMs - lastBackExitRef.current < 2500) {
            void CapApp.exitApp();
            return;
          }
          lastBackExitRef.current = nowMs;
          setExitHintVisible(true);
          if (exitHintTimerRef.current !== null) {
            window.clearTimeout(exitHintTimerRef.current);
          }
          exitHintTimerRef.current = window.setTimeout(() => setExitHintVisible(false), 2400);
        })
      )
      .then((handle) => {
        if (active) {
          removeListener = () => void handle.remove();
        } else {
          void handle.remove();
        }
      })
      .catch(() => {
        // non-fatal
      });

    return () => {
      active = false;
      removeListener?.();
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
      }
    };
  }, [isNativeAndroid]);

  const openShareTestimonyPage = () => {
    setTestimonyPrefill(null);
    navigateToHash('#share-testimony');
  };

  const closeShareTestimonyPage = () => {
    setTestimonyPrefill(null);
    if (navStackRef.current.length > 0) {
      navigateBack();
      return;
    }
    prevHashRef.current = '#testimonies';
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
    const unsubscribeRefresh = subscribeLiveContentRefresh(() => {
      void loadApprovedTestimonies();
    });
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      unsubscribeRefresh();
    };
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

  const handleCheckSettingsUpdates = async () => {
    setSettingsUpdateStatus('checking');
    try {
      const info = await checkForApkUpdate();
      setSettingsUpdateInfo(info);
      setSettingsUpdateStatus(info.hasUpdate ? 'available' : 'latest');
    } catch {
      setSettingsUpdateStatus('error');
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
          onBack={navigateBack}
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
          onBack={navigateBack}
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
          onBack={navigateBack}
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
          onBack={navigateBack}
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
          isAppMode
          onOpenBooklet={() => setPdfOpen(true)}
          isAdmin={isAdmin}
          onOpenAdmin={() => setAdminOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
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
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSeasonModal={() => setSeasonModalOpen(true)}
          onNavigateHash={navigateToHash}
          onOpenSubmitTestimony={openShareTestimonyPage}
        />
        <AppSettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onCheckUpdates={() => void handleCheckSettingsUpdates()}
          updateStatus={settingsUpdateStatus}
          latestVersion={settingsUpdateInfo?.latestVersion ?? null}
          onOpenAccount={() => setAdminOpen(true)}
          isSignedIn={Boolean(authUser)}
          isAdmin={isAdmin}
        />
        <PdfViewerModal open={pdfOpen} onClose={() => setPdfOpen(false)} />
        {activeSeason && (
          <SeasonalGreetingModal
            season={activeSeason}
            open={seasonModalOpen}
            onClose={handleCloseSeasonModal}
          />
        )}
        <AppTourModal
          open={tourOpen}
          onClose={() => {
            setTourOpen(false);
            setTourDismissed(true);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        {!seasonModalOpen && !tourOpen && !lessPopups && !tourDismissed && !settingsOpen && !adminOpen && (
          <div
            role="region"
            aria-label="Guided app tour prompt"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-40 rounded-2xl bg-[#0D0B07]/95 border border-[#D4AF37]/55 text-[#FAF5E9] px-4 py-3 shadow-2xl flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#EED486]">Quick App Tour</p>
              <p className="text-[11px] text-[#CFC7B6] leading-snug">
                Learn offline Bible, audio, alerts &amp; live updates.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0A0907] text-[11px] font-semibold cursor-pointer"
              >
                Start
              </button>
              <button
                type="button"
                onClick={() => {
                  setTourDismissed(true);
                  try {
                    window.localStorage.setItem(TOUR_DISMISSED_KEY, '1');
                  } catch {
                    // ignore
                  }
                }}
                aria-label="Dismiss tour prompt"
                className="px-2 py-1.5 text-[11px] text-[#B9B09E] hover:text-white cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>
        )}
        {appliedVersionToast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[75] px-4 py-2 rounded-full bg-[#0B0A08]/95 border border-[#D4AF37]/55 text-[#FAF5E9] text-xs shadow-xl whitespace-nowrap"
          >
            Updated to v{appliedVersionToast} seamlessly
          </div>
        )}
        <Suspense fallback={null}>
          <AdminModal
            open={adminOpen}
            onClose={closeAdminModal}
            onApprovedChanged={() => void loadApprovedTestimonies()}
          />
        </Suspense>
        <OfflineIndicator />
        {exitHintVisible && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-full bg-[#0B0A08]/95 border border-[#D4AF37]/50 text-[#FAF5E9] text-xs tracking-[0.04em] shadow-xl pointer-events-none whitespace-nowrap"
          >
            Press back again to exit
          </div>
        )}
        <MobileBottomNav
          activeHash={activeHash}
          drawerOpen={drawerOpen}
          isAppMode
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

  const totalTestimonyCount = TESTIMONIES.length + approvedTestimonies.length;
  const openWebFellowship = (tab: OverviewTabId) => {
    setOverviewTab(tab);
    setWebModal('fellowship');
  };

  return (
    <div id="top" className="min-h-screen bg-[#070705] text-[#1C1917]">
      <Navbar
        onOpenBooklet={() => setPdfOpen(true)}
        isAdmin={isAdmin}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        drawerOpen={drawerOpen}
        onDrawerOpenChange={setDrawerOpen}
        onSelectOverviewTab={openWebFellowship}
        onOpenSheet={(sheet) => setWebModal(sheet)}
      />

      <main>
        {/* 1. Architectural Editorial Hero (sharp magazine style, distinct from the curved App Home) */}
        <section className="relative bg-[#070705] text-[#F5EFE2] pt-[calc(5.75rem+env(safe-area-inset-top))] md:pt-[calc(6.75rem+env(safe-area-inset-top))] pb-9 md:pb-14 border-b border-[#D4AF37]/30 overflow-hidden">
          <div className="max-w-6xl mx-auto px-5 md:px-10">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-center">
              <div className="md:col-span-8 text-center md:text-left">
                {activeSeason && (
                  <div className="mb-3">
                    <SeasonalGreetingStrip
                      season={activeSeason}
                      onOpenCard={() => setSeasonModalOpen(true)}
                    />
                  </div>
                )}

                <p className="text-[11px] tracking-[0.2em] uppercase text-[#D4AF37]">
                  {FELLOWSHIP_META.fullTitle} · Est. {FELLOWSHIP_META.foundedDate}
                </p>

                <h1 className="mt-2.5 font-display text-[clamp(2rem,4vw,3.35rem)] font-medium leading-[1.06] tracking-[0.05em] text-[#FAF5E9] text-balance">
                  Arise. Revive. Impact.
                </h1>

                <p className="mt-3 text-sm md:text-[15.5px] italic text-[#EED486] max-w-xl mx-auto md:mx-0">
                  “{FELLOWSHIP_META.scriptureQuote}”{' '}
                  <span className="not-italic text-xs text-[#BFB5A3]">
                    — {FELLOWSHIP_META.scriptureRef}
                  </span>
                </p>

                {nextFellowship && (
                  <button
                    type="button"
                    onClick={() => setWebModal('schedule')}
                    className="mt-4 inline-flex items-center gap-2 text-xs text-[#E8DFCE] hover:text-[#EED486] border-b border-[#D4AF37]/40 pb-0.5 transition-colors cursor-pointer"
                  >
                    <span className="tabular-nums">
                      {nextFellowship.state === 'live' ? 'Live Now · ' : 'Next Gathering · '}
                      {nextFellowship.compactText}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </button>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center md:justify-start gap-3">
                  <PWAInstallButton variant="hero" label={`Download ${FELLOWSHIP_META.appShortName}`} />
                  <button
                    type="button"
                    onClick={() => setPdfOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[46px] px-5 py-2.5 text-sm tracking-[0.04em] border border-[#D4AF37]/50 text-[#F5E7BA] hover:border-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Read Booklet</span>
                  </button>
                </div>
              </div>

              {/* Clean Framed Emblem Plate */}
              <div className="md:col-span-4 flex justify-center md:justify-end">
                <div className="border border-[#D4AF37]/30 p-3 bg-[#0C0B08]">
                  {emblemFailed ? (
                    <div className="w-36 h-36 sm:w-48 sm:h-48 flex flex-col items-center justify-center text-center">
                      <span className="font-display text-4xl text-[#D4AF37] tracking-[0.1em]">GA</span>
                      <span className="mt-1 text-[10px] tracking-[0.16em] text-[#EED486]">
                        {FELLOWSHIP_META.appShortName}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={FELLOWSHIP_META.emblemImage}
                      alt="The Great Awakening Fellowship official gold emblem"
                      referrerPolicy="no-referrer"
                      onError={() => setEmblemFailed(true)}
                      className="w-36 sm:w-48 md:w-52 h-auto object-contain select-none"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Daily Scripture & Exclusive App Showcase — Balanced 2-Column Editorial Band */}
        <section
          id="resources"
          aria-labelledby="resources-section-title"
          className="bg-[#FAF8F3] text-[#1C1917] py-8 md:py-10 border-b border-[#E4DDD0]"
        >
          <h2 id="resources-section-title" className="sr-only">
            Daily Word and App Showcase
          </h2>

          <div className="max-w-6xl mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Crisp Broadsheet Daily Scripture Block */}
            <a
              href="#daily-scripture"
              onClick={(e) => {
                e.preventDefault();
                navigateToHash('#daily-scripture');
              }}
              className="lg:col-span-5 group bg-white border border-[#D9D1C2] hover:border-[#7F5E10] p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-2.5">
                <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#8A6510]">
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  <span>Daily Scripture · {todaysScripture.verse.ref}</span>
                </p>
                <p className="font-serif text-base italic leading-relaxed text-[#2B2621] line-clamp-3">
                  “{todaysScripture.verse.text}”
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.06em] uppercase text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
                <span>Open Today’s Verse</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </a>

            {/* Right: Sharp Obsidian Exclusive-in-App Showcase (Admin Only) */}
            {isAdmin && (
              <div className="lg:col-span-7 bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/45 p-5 sm:p-6 flex flex-col justify-between gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src="/pwa-192x192.png"
                      alt={`${FELLOWSHIP_META.appShortName} app icon`}
                      className="w-12 h-12 rounded-lg border border-[#D4AF37]/50 bg-[#070705] shrink-0 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] tracking-[0.16em] uppercase text-[#D4AF37]">
                        Only in the App · Free
                      </p>
                      <h3 className="font-display text-lg sm:text-xl tracking-[0.03em] text-[#FAF5E9]">
                        {FELLOWSHIP_META.appShortName}
                      </h3>
                    </div>
                  </div>
                  {!isInstalled && (
                    <div className="w-full sm:w-auto sm:min-w-[175px] shrink-0">
                      <PWAInstallButton variant="card" label="Download" />
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="flex items-start gap-2.5 text-[#E6DFD2]">
                    <BookMarked className="w-4 h-4 text-[#EED486] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-white">32-Version Bible</p>
                      <p className="text-[#BFB5A3]">Offline study &amp; notes</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 text-[#E6DFD2]">
                    <HeartHandshake className="w-4 h-4 text-[#EED486] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-white">Prayer Journal</p>
                      <p className="text-[#BFB5A3]">Private &amp; answered logs</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 text-[#E6DFD2]">
                    <Sun className="w-4 h-4 text-[#EED486] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-white">Personal Home</p>
                      <p className="text-[#BFB5A3]">Daily card &amp; update alerts</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. Summarised Fellowship Dossier & At-a-Glance Index */}
        <section
          id="about"
          aria-labelledby="dossier-title"
          className="bg-[#F3EFE6] text-[#1C1917] py-9 md:py-11 border-b border-[#D9D1C2]"
        >
          <span id="story" className="sr-only" aria-hidden="true" />
          <span id="leadership" className="sr-only" aria-hidden="true" />
          <span id="video" className="sr-only" aria-hidden="true" />

          <div className="max-w-6xl mx-auto px-5 md:px-10 space-y-6">
            {/* Header row */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#D9D1C2]">
              <div>
                <p className="text-[11px] tracking-[0.16em] uppercase text-[#7F5E10]">
                  Fellowship Overview · Click Any Chapter
                </p>
                <h2
                  id="dossier-title"
                  className="mt-1 font-display text-2xl md:text-3xl tracking-[0.03em] text-[#1C1917]"
                >
                  Inside The Great Awakening
                </h2>
              </div>
              <p className="text-xs text-[#6B6257]">
                Full details open cleanly without leaving this page.
              </p>
            </div>

            {/* 4-Column Numbered Editorial Dossier Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#D9D1C2] bg-[#FAF8F3] divide-y sm:divide-y-0 sm:divide-x divide-[#D9D1C2]">
              {[
                {
                  num: '01',
                  tab: 'about' as OverviewTabId,
                  title: 'Who We Are',
                  summary: 'Our family identity & Joel 2:28 global revival vision.',
                },
                {
                  num: '02',
                  tab: 'story' as OverviewTabId,
                  title: 'Our Story',
                  summary: 'Founded Dec 20, 2025 — why & how we started.',
                },
                {
                  num: '03',
                  tab: 'leadership' as OverviewTabId,
                  title: 'Impact & Leader',
                  summary: 'Transformed lives & Minister Joel Mugalya.',
                },
                {
                  num: '04',
                  tab: 'video' as OverviewTabId,
                  title: 'Welcome Film',
                  summary: 'Watch our 4-minute fellowship introduction.',
                },
              ].map((chapter) => (
                <button
                  key={chapter.num}
                  type="button"
                  onClick={() => openWebFellowship(chapter.tab)}
                  className="group text-left p-5 hover:bg-white transition-colors flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-2">
                    <span className="text-xs font-medium tracking-[0.14em] text-[#8A6510] tabular-nums">
                      {chapter.num}
                    </span>
                    <h3 className="font-display text-lg tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
                      {chapter.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#575049]">{chapter.summary}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium tracking-[0.06em] uppercase text-[#7F5E10] group-hover:text-[#1C1917]">
                    <span>{chapter.tab === 'video' ? 'Watch' : 'Read'}</span>
                    <ArrowRight className="w-3 h-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                </button>
              ))}
            </div>

            {/* Balanced 2-Column Summary: Weekly Schedule + Living Testimonies */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left: Compact Weekly Schedule Card */}
              <div
                id="schedule"
                className="lg:col-span-5 bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/30 p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[11px] tracking-[0.14em] uppercase text-[#D4AF37]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Weekly Schedule · {FELLOWSHIP_META.meetingTime}</span>
                  </div>
                  <h3 className="font-display text-xl tracking-[0.03em] text-white">
                    5 Nights of Revival &amp; Prayer
                  </h3>
                  <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-[#EED486] pt-1">
                    {FELLOWSHIP_SCHEDULE.map((s, idx) => (
                      <span key={s.id} className="inline-flex items-center gap-2.5">
                        <span>{s.day.slice(0, 3)}</span>
                        {idx < FELLOWSHIP_SCHEDULE.length - 1 && (
                          <span aria-hidden="true" className="text-[#D4AF37]/40">
                            ·
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs leading-relaxed text-[#CFC7B6]">
                    Revival nights, Tuesday &amp; Friday fasting, plus Saturday’s Prayer Clinic.
                  </p>
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setWebModal('schedule')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                  >
                    <span>Schedule &amp; Reminders</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  {nextFellowship && (
                    <span className="text-[11px] text-[#BFB5A3] tabular-nums">
                      {nextFellowship.compactText}
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Compact Living Testimonies Index Card */}
              <div
                id="testimonies"
                className="lg:col-span-7 bg-[#FAF8F3] text-[#1C1917] border border-[#D9D1C2] p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[11px] tracking-[0.14em] uppercase text-[#7F5E10]">
                      <MessageSquareQuote className="w-3.5 h-3.5" />
                      <span>Living Witnesses</span>
                    </p>
                    <span className="text-xs text-[#6B6257] tabular-nums">
                      {totalTestimonyCount} stories
                    </span>
                  </div>

                  <h3 className="font-display text-xl tracking-[0.03em] text-[#1C1917]">
                    Testimonies &amp; Lives Impacted
                  </h3>

                  <div className="divide-y divide-[#E4DDD0] border-t border-[#E4DDD0]">
                    {TESTIMONIES.slice(0, 2).map((item) => (
                      <div key={item.id} className="py-2.5 flex items-baseline justify-between gap-4">
                        <p className="text-xs sm:text-[13px] italic text-[#3F3A34] line-clamp-1">
                          “{item.excerpt}”
                        </p>
                        <span className="text-xs font-medium text-[#7F5E10] whitespace-nowrap shrink-0">
                          {item.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E4DDD0] flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setWebModal('testimonies')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium tracking-[0.04em] bg-[#1C1917] text-[#FAF5E9] hover:bg-[#322C25] transition-colors cursor-pointer"
                  >
                    <span>Read All {totalTestimonyCount} Stories</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#EED486]" />
                  </button>
                  <button
                    type="button"
                    onClick={openShareTestimonyPage}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border border-[#D4AF37]/60 text-[#7F5E10] hover:border-[#7F5E10] hover:text-[#1C1917] transition-colors cursor-pointer"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>Record Testimony</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Compact Closing Charge & Leader Contact Strip */}
        <section
          id="message"
          className="bg-[#070705] text-[#F4EFE6] py-8 md:py-10 border-t border-[#D4AF37]/25"
        >
          <div className="max-w-6xl mx-auto px-5 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            <div className="lg:col-span-7 space-y-3 text-center lg:text-left">
              <p className="text-[11px] tracking-[0.16em] uppercase text-[#D4AF37]">
                Closing Charge · {LEADER_MESSAGE.scriptureRef}
              </p>
              <h2 className="font-display text-xl md:text-2xl tracking-[0.04em] text-[#FAF5E9]">
                {LEADER_MESSAGE.heading}
              </h2>
              <p className="text-sm italic leading-relaxed text-[#EED486]">
                {LEADER_MESSAGE.scriptureQuote}
              </p>
              <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => setWebModal('message')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                >
                  <span>Read Full Message</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPdfOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs text-[#E8DFCE] border border-[#D4AF37]/40 hover:border-[#D4AF37] hover:text-white transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Booklet PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={pdfStatus === 'loading'}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs text-[#E8DFCE] border border-white/20 hover:border-[#D4AF37]/60 hover:text-white disabled:opacity-70 transition-colors cursor-pointer"
                >
                  {pdfStatus === 'loading' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : pdfStatus === 'done' ? (
                    <Check className="w-3.5 h-3.5 text-[#EED486]" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{pdfStatus === 'done' ? 'Downloaded' : 'Save PDF'}</span>
                </button>
                <ShareButton variant="closing" />
              </div>
              {pdfStatus === 'error' && pdfError && (
                <p role="alert" className="text-xs text-[#F5D0B5]">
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

            <div className="lg:col-span-5 border border-white/15 bg-[#0E0C09] p-5 text-center lg:text-left space-y-3">
              <p className="text-[11px] tracking-[0.14em] uppercase text-[#BFB5A3]">
                Connect With Leadership
              </p>
              <div>
                <p className="font-display text-base tracking-[0.06em] text-[#EED486]">
                  {LEADER_MESSAGE.closing}
                </p>
                <a
                  href={FELLOWSHIP_META.leaderTelHref}
                  className="mt-0.5 inline-block text-sm text-[#FAF5E9] hover:text-[#EED486] tabular-nums transition-colors"
                >
                  {FELLOWSHIP_META.leaderPhone}
                </a>
              </div>
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 text-xs">
                <a
                  href={FELLOWSHIP_META.leaderWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D4AF37]/45 text-[#EED486] hover:border-[#D4AF37] hover:text-white transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <a
                  href={FELLOWSHIP_META.leaderSmsHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Message
                </a>
                <a
                  href={FELLOWSHIP_META.leaderTelHref}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet institutional footer */}
      <footer className="bg-[#050504] text-[#9E9484] border-t border-white/10 pt-6 pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-6">
        <div className="max-w-6xl mx-auto px-5 md:px-10 flex flex-col md:flex-row items-center justify-between gap-5 text-xs">
          <div className="flex items-center gap-3.5 text-center sm:text-left">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="Back to top"
              className="w-11 h-11 shrink-0 border border-[#D4AF37]/35 bg-[#070705] p-0.5 hover:border-[#EED486] transition-colors"
            >
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                alt={`${FELLOWSHIP_META.fullTitle} official logo`}
                className="w-full h-full object-contain"
              />
            </a>
            <div>
              <p className="font-display tracking-[0.1em] text-[#E8DFCE]">
                {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
              </p>
              <p className="mt-0.5 text-[#9E9484]">
                <a
                  href={FELLOWSHIP_META.contactMailtoHref}
                  className="text-[#CFC7B6] hover:text-[#EED486] transition-colors"
                >
                  {FELLOWSHIP_META.contactEmail}
                </a>{' '}
                · {FELLOWSHIP_META.scriptureRef}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 tracking-[0.05em]">
            <button
              type="button"
              onClick={() => openWebFellowship('about')}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setWebModal('schedule')}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer"
            >
              Schedule
            </button>
            <button
              type="button"
              onClick={() => setWebModal('testimonies')}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap cursor-pointer"
            >
              Testimonies
            </button>
            <a
              href="/privacy.html"
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
            >
              Privacy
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

      {/* Sharp Editorial Modals — Keeps 100% of every website section accessible in one click */}
      <WebsiteEditorialModal
        open={webModal === 'fellowship'}
        kicker="Fellowship Dossier"
        title="Who We Are, Our Story & Welcome Film"
        onClose={() => setWebModal(null)}
      >
        <FellowshipOverviewTabs
          activeTab={overviewTab}
          onTabChange={setOverviewTab}
          isAdmin={isAdmin}
          videoStatus={videoStatus}
          videoProgress={videoProgress}
          videoError={videoError}
          onDownloadVideo={() => void handleDownloadVideo()}
        />
      </WebsiteEditorialModal>

      <WebsiteEditorialModal
        open={webModal === 'schedule'}
        kicker="Weekly Gatherings"
        title="Schedule, Local Times & Reminders"
        onClose={() => setWebModal(null)}
      >
        <ScheduleSection />
      </WebsiteEditorialModal>

      <WebsiteEditorialModal
        open={webModal === 'testimonies'}
        kicker="Living Witnesses"
        title="Testimonies & Lives Impacted"
        onClose={() => setWebModal(null)}
      >
        <TestimoniesSection
          approvedTestimonies={approvedTestimonies}
          loadingCommunity={loadingCommunity}
          isAdmin={isAdmin}
          onOpenSubmit={() => {
            setWebModal(null);
            openShareTestimonyPage();
          }}
          onOpenAdmin={() => {
            setWebModal(null);
            setAdminOpen(true);
          }}
        />
      </WebsiteEditorialModal>

      <WebsiteEditorialModal
        open={webModal === 'message'}
        kicker={LEADER_MESSAGE.scriptureRef}
        title={LEADER_MESSAGE.heading}
        onClose={() => setWebModal(null)}
      >
        <div className="bg-[#070705] text-[#F4EFE6] px-6 sm:px-10 py-8 sm:py-10">
          <div className="max-w-2xl mx-auto space-y-5">
            <blockquote className="py-4 border-y border-[#D4AF37]/30 text-center">
              <p className="font-serif text-lg sm:text-xl italic leading-relaxed text-[#EED486]">
                {LEADER_MESSAGE.scriptureQuote}
              </p>
              <footer className="mt-1.5 text-xs tracking-[0.14em] text-[#B9B09E]">
                {LEADER_MESSAGE.scriptureRef}
              </footer>
            </blockquote>
            <div className="space-y-4 text-[15.5px] leading-[1.82] text-[#E6DFD2]">
              {LEADER_MESSAGE.paragraphs.map((p, idx) => (
                <p key={idx} className={idx === 0 ? 'editorial-dropcap-dark' : ''}>
                  {p}
                </p>
              ))}
            </div>
            <div className="pt-5 border-t border-white/15 text-center space-y-1">
              <p className="font-display text-lg tracking-[0.12em] text-[#EED486]">
                {LEADER_MESSAGE.closing}
              </p>
              <p className="text-xs tracking-[0.14em] text-[#A99F8D]">
                {LEADER_MESSAGE.closingSub}
              </p>
            </div>
          </div>
        </div>
      </WebsiteEditorialModal>

      <PdfViewerModal open={pdfOpen} onClose={() => setPdfOpen(false)} />
      {activeSeason && (
        <SeasonalGreetingModal
          season={activeSeason}
          open={seasonModalOpen}
          onClose={handleCloseSeasonModal}
        />
      )}
      <AppSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onCheckUpdates={() => void handleCheckSettingsUpdates()}
        updateStatus={settingsUpdateStatus}
        latestVersion={settingsUpdateInfo?.latestVersion ?? null}
        onOpenAccount={() => setAdminOpen(true)}
        isSignedIn={Boolean(authUser)}
        isAdmin={isAdmin}
      />
      <AppTourModal
        open={tourOpen}
        onClose={() => {
          setTourOpen(false);
          setTourDismissed(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {appliedVersionToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[75] px-4 py-2 rounded-full bg-[#0B0A08]/95 border border-[#D4AF37]/55 text-[#FAF5E9] text-xs shadow-xl whitespace-nowrap"
        >
          Updated to v{appliedVersionToast} seamlessly
        </div>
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
        onNavigateHome={() => {
          setWebModal(null);
          navigateHome();
        }}
        onNavigateHash={(hash) => {
          if (hash === '#schedule') {
            setWebModal('schedule');
          } else if (hash === '#testimonies') {
            setWebModal('testimonies');
          } else {
            setWebModal(null);
            navigateToHash(hash);
          }
        }}
        onOpenMenu={() => setDrawerOpen(true)}
      />
    </div>
  );
}
