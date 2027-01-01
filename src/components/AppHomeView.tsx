import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BellRing,
  BookMarked,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Film,
  Heart,
  HeartHandshake,
  History,
  Loader2,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  MessageSquare,
  MessageSquareQuote,
  Phone,
  Quote,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  FELLOWSHIP_META,
  LEADER_MESSAGE,
  TESTIMONIES,
  type TestimonyItem,
} from '../data/fellowshipData';
import type { getTodaysDailyScripture } from '../data/dailyVerses';
import type { NextFellowshipStatus } from '../utils/timezone';
import type { ActiveSeason } from '../utils/seasonalTheme';
import { deriveExcerpt, splitTestimonyParagraphs, type TestimonyRecord } from '../lib/testimoniesService';
import { FellowshipOverviewTabs, type OverviewTabId } from './FellowshipOverviewTabs';
import { ScheduleSection } from './ScheduleSection';
import { TestimoniesSection } from './TestimoniesSection';
import { SeasonalGreetingStrip } from './SeasonalGreeting';
import { ShareButton } from './ShareButton';
import { AppUpdateBanner } from './AppUpdateBanner';
import { FellowshipStreakCard } from './FellowshipStreakCard';
import {
  checkForApkUpdate,
  CURRENT_APP_VERSION,
  dismissApkUpdateVersion,
  isApkUpdateSupported,
  type AppUpdateInfo,
} from '../utils/appUpdates';
import {
  loadUserPreferences,
  requestOpenAppTour,
  updateUserPreferences,
} from '../utils/userPreferences';
import { BackgroundAudioPill } from './BackgroundAudioPill';
import { QuotesStudioModal } from './QuotesStudioModal';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import {
  loadLocalQuotesVault,
  loadSampleGateState,
  subscribeLeaderQuotes,
  type LeaderQuoteRecord,
  type SampleGateState,
} from '../lib/leaderQuotesService';
import { detectDeviceContext, setIosWebAppFallback } from '../utils/deviceAndClipboard';
import {
  attachNotificationTapListener,
  autoPromptNotificationPermissionOnFirstLaunch,
  enableAllRemindersWithPermission,
  initializeFellowshipNotifications,
  rescheduleStreakReminder,
  startWebForegroundReminderLoop,
  syncNotificationsIfEnabled,
} from '../utils/fellowshipNotifications';
import { recordFellowshipActivity } from '../utils/fellowshipStreak';

export type AppSheetId = 'fellowship' | 'schedule' | 'testimonies' | 'message' | null;

interface AppHomeViewProps {
  authUser: User | null;
  isAdmin: boolean;
  todaysScripture: ReturnType<typeof getTodaysDailyScripture>;
  nextFellowship: NextFellowshipStatus | null;
  activeSeason: ActiveSeason | null;
  approvedTestimonies: TestimonyRecord[];
  loadingCommunity: boolean;
  pdfStatus: 'idle' | 'loading' | 'done' | 'error';
  pdfError: string | null;
  videoStatus: 'idle' | 'loading' | 'done' | 'error';
  videoProgress: number | null;
  videoError: string | null;
  activeSheet: AppSheetId;
  overviewTab: OverviewTabId;
  onChangeSheet: (sheet: AppSheetId) => void;
  onChangeOverviewTab: (tab: OverviewTabId) => void;
  onOpenMenu: () => void;
  onOpenBooklet: () => void;
  onDownloadPdf: () => void;
  onDownloadVideo: () => void;
  onOpenAdmin: () => void;
  onOpenSettings: () => void;
  onOpenSeasonModal: () => void;
  onNavigateHash: (hash: string) => void;
  onOpenSubmitTestimony: () => void;
}

function getTimeGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function getFirstName(user: User | null): string | null {
  if (!user) return null;
  const raw = user.displayName?.trim() || user.email?.split('@')[0]?.trim() || '';
  if (!raw) return null;
  return raw.split(/\s+/)[0];
}

function OrnamentalDivider({ light = false }: { light?: boolean }) {
  const stroke = light ? 'rgba(212,175,55,0.45)' : 'rgba(154,116,24,0.35)';
  const fill = light ? '#D4AF37' : '#9A7418';
  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-3 w-full">
      <span className="h-px flex-1" style={{ backgroundColor: stroke }} />
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M7 1L13 7L7 13L1 7L7 1Z" stroke={fill} strokeWidth="1" />
        <circle cx="7" cy="7" r="1.5" fill={fill} />
      </svg>
      <span className="h-px flex-1" style={{ backgroundColor: stroke }} />
    </div>
  );
}

function CornerFiligree({
  className = '',
  color = 'rgba(212,175,55,0.45)',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={`pointer-events-none ${className}`}
    >
      <path d="M1 23V6C1 3.23858 3.23858 1 6 1H23" stroke={color} strokeWidth="1" />
      <path d="M5 17V8C5 6.34315 6.34315 5 8 5H17" stroke={color} strokeWidth="0.75" opacity="0.6" />
    </svg>
  );
}

export function AppHomeView({
  authUser,
  isAdmin,
  todaysScripture,
  nextFellowship,
  activeSeason,
  approvedTestimonies,
  loadingCommunity,
  pdfStatus,
  pdfError,
  videoStatus,
  videoProgress,
  videoError,
  activeSheet,
  overviewTab,
  onChangeSheet,
  onChangeOverviewTab,
  onOpenMenu,
  onOpenBooklet,
  onDownloadPdf,
  onDownloadVideo,
  onOpenAdmin,
  onOpenSettings,
  onOpenSeasonModal,
  onNavigateHash,
  onOpenSubmitTestimony,
}: AppHomeViewProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [crestFailed, setCrestFailed] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'available' | 'error'>('idle');
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);
  const [promptBusy, setPromptBusy] = useState(false);
  const [showAutoUpdateConsent, setShowAutoUpdateConsent] = useState<boolean>(
    () => !loadUserPreferences().autoUpdatePrompted
  );
  const [quotesStudioOpen, setQuotesStudioOpen] = useState(false);
  const [adminQuotes, setAdminQuotes] = useState<LeaderQuoteRecord[]>(() =>
    isAdmin ? loadLocalQuotesVault() : []
  );
  const [sampleGate, setSampleGate] = useState<SampleGateState>(() => loadSampleGateState());
  const nativeApk = isApkUpdateSupported();
  const deviceContext = useMemo(() => detectDeviceContext(), []);

  useEffect(() => {
    if (!isAdmin) {
      setAdminQuotes([]);
      return;
    }
    const refreshQuotes = () => {
      setAdminQuotes(loadLocalQuotesVault());
      setSampleGate(loadSampleGateState());
    };
    refreshQuotes();
    return subscribeLeaderQuotes(refreshQuotes);
  }, [isAdmin]);

  const runUpdateCheck = async (manual: boolean) => {
    setUpdateStatus('checking');
    try {
      const info = await checkForApkUpdate();
      setUpdateInfo(info);
      if (info.hasUpdate) {
        setUpdateBannerDismissed(false);
        setUpdateStatus('available');
      } else {
        setUpdateStatus('latest');
        if (manual) {
          window.setTimeout(() => setUpdateStatus('idle'), 3500);
        }
      }
    } catch {
      setUpdateStatus(manual ? 'error' : 'idle');
      if (manual) {
        window.setTimeout(() => setUpdateStatus('idle'), 3500);
      }
    }
  };

  // Check live updates silently on open, focus, return from background, or reconnect (only when opted in)
  useEffect(() => {
    let lastCheckedAt = 0;
    const maybeCheck = () => {
      const prefs = loadUserPreferences();
      if (!prefs.autoBackgroundUpdates && !prefs.backgroundSync) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const nowMs = Date.now();
      if (nowMs - lastCheckedAt < 30_000) return;
      lastCheckedAt = nowMs;
      void runUpdateCheck(false);
    };

    maybeCheck();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') maybeCheck();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', maybeCheck);
    window.addEventListener('online', maybeCheck);

    let removeResume: (() => void) | null = null;
    let active = true;
    if (nativeApk) {
      void import('@capacitor/app')
        .then(({ App: CapApp }) =>
          CapApp.addListener('resume', () => {
            maybeCheck();
            void syncNotificationsIfEnabled();
            void rescheduleStreakReminder();
          })
        )
        .then((handle) => {
          if (active) {
            removeResume = () => void handle.remove();
          } else {
            void handle.remove();
          }
        })
        .catch(() => {
          // non-fatal
        });
    }

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', maybeCheck);
      window.removeEventListener('online', maybeCheck);
      removeResume?.();
    };
  }, [nativeApk]);

  // Initialize Android notification channels once on startup, prompt permission once, refresh reminders, and record visit
  useEffect(() => {
    recordFellowshipActivity('app');
    void initializeFellowshipNotifications().then(() => {
      void rescheduleStreakReminder();
      void syncNotificationsIfEnabled();
    });

    void autoPromptNotificationPermissionOnFirstLaunch().then((outcome) => {
      if (outcome === 'prompt-banner') {
        try {
          if (window.sessionStorage.getItem('ga_notif_prompt_dismissed') !== '1') {
            setShowNotifPrompt(true);
          }
        } catch {
          setShowNotifPrompt(true);
        }
      }
    });

    const stopWebLoop = startWebForegroundReminderLoop();
    let removeTapListener: (() => void) | null = null;
    let active = true;

    void attachNotificationTapListener((hash) => {
      if (hash === '#schedule') {
        onChangeSheet('schedule');
      } else {
        onNavigateHash(hash);
      }
    }).then((cleanup) => {
      if (active) {
        removeTapListener = cleanup;
      } else {
        cleanup();
      }
    });

    return () => {
      active = false;
      stopWebLoop();
      removeTapListener?.();
    };
  }, [onChangeSheet, onNavigateHash]);

  const handleAllowNotificationsFromBar = async () => {
    setPromptBusy(true);
    try {
      const res = await enableAllRemindersWithPermission();
      if (res.permission === 'granted' || res.permission === 'denied' || res.permission === 'unsupported') {
        setShowNotifPrompt(false);
      }
    } catch {
      setShowNotifPrompt(false);
    } finally {
      setPromptBusy(false);
    }
  };

  const handleAutoUpdateConsent = (enable: boolean) => {
    updateUserPreferences(() => ({
      autoBackgroundUpdates: enable,
      autoUpdatePrompted: true,
    }));
    setShowAutoUpdateConsent(false);
    if (enable) {
      void runUpdateCheck(false);
    }
  };

  const handleDismissNotifPrompt = () => {
    setShowNotifPrompt(false);
    try {
      window.sessionStorage.setItem('ga_notif_prompt_dismissed', '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  // Lock body scroll & close sheet on Escape or Android Back
  useEffect(() => {
    if (!activeSheet) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onChangeSheet(null);
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onChangeSheet(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [activeSheet, onChangeSheet]);

  const greeting = useMemo(() => getTimeGreeting(now), [now]);
  const firstName = useMemo(() => getFirstName(authUser), [authUser]);

  const allStories: TestimonyItem[] = useMemo(() => {
    const community: TestimonyItem[] = approvedTestimonies.map((r, idx) => ({
      id: `community-${r.id}`,
      number: String(idx + 1).padStart(2, '0'),
      name: r.name,
      role: r.role || 'Fellowship Member',
      excerpt: deriveExcerpt(r.body, r.excerpt),
      paragraphs: splitTestimonyParagraphs(r.body),
      photoUrl: r.photoUrl || undefined,
      isCommunity: true,
    }));
    return [...TESTIMONIES, ...community];
  }, [approvedTestimonies]);

  const featuredStory = allStories[featuredIndex % Math.max(1, allStories.length)] ?? TESTIMONIES[0];

  const openFellowshipTab = (tab: OverviewTabId) => {
    onChangeOverviewTab(tab);
    onChangeSheet('fellowship');
  };

  const todayLabel = useMemo(
    () =>
      now.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    [now]
  );

  return (
    <div id="top" className="min-h-screen bg-[#F5F0E6] text-[#1C1917] flex flex-col">
      {/* 1. Decorative Curved Obsidian-Gold App Header */}
      <header
        className="relative overflow-hidden text-[#FAF5E9] rounded-b-[28px] lg:rounded-b-[36px] shadow-[0_14px_38px_rgba(7,7,5,0.22)]"
        style={{
          background:
            'radial-gradient(circle at 82% 18%, rgba(212,175,55,0.26) 0%, rgba(212,175,55,0.06) 36%, rgba(16,13,8,0) 68%), linear-gradient(155deg, #1E170A 0%, #0D0B07 52%, #070705 100%)',
        }}
      >
        {/* Subtle decorative filigree corners */}
        <CornerFiligree className="absolute top-3 left-3 opacity-60 hidden sm:block" />
        <CornerFiligree className="absolute top-3 right-3 rotate-90 opacity-60 hidden sm:block" />

        {/* Subtle arched gold hairline halo behind emblem */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -bottom-24 w-72 h-72 rounded-full border border-[#D4AF37]/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -bottom-14 w-52 h-52 rounded-full border border-[#D4AF37]/20"
        />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-8 pt-[calc(1rem+env(safe-area-inset-top))] pb-12 sm:pb-14">
          {/* Compact Top App Bar Row */}
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border-[1.5px] border-[#D4AF37] bg-[#070705] shadow-[0_0_20px_rgba(212,175,55,0.28)] shrink-0 flex items-center justify-center">
                {crestFailed ? (
                  <span className="font-display text-sm text-[#EED486]">GA</span>
                ) : (
                  <img
                    src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                    alt={`${FELLOWSHIP_META.appShortName} emblem`}
                    referrerPolicy="no-referrer"
                    onError={() => setCrestFailed(true)}
                    className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
                  />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-display text-[15px] sm:text-lg tracking-[0.04em] sm:tracking-[0.06em] text-[#FAF5E9] leading-tight truncate">
                  {FELLOWSHIP_META.appShortName}
                </p>
                <p className="text-[10.5px] sm:text-[11px] tracking-[0.12em] sm:tracking-[0.14em] text-[#EED486]/90 truncate">
                  Arise · Revive · Impact
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <BackgroundAudioPill compact tone="dark" />
              <ShareButton variant="hero" />
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open app settings"
                title="App Settings"
                className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#D4AF37]/40 bg-white/5 text-[#EED486] hover:border-[#EED486] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                onClick={onOpenMenu}
                aria-label="Open menu"
                className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#D4AF37]/40 bg-white/5 text-[#FAF5E9] hover:border-[#EED486] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Warm Personal Greeting & Season Strip */}
          <div className="mt-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-xl">
              {activeSeason && (
                <div className="mb-3">
                  <SeasonalGreetingStrip season={activeSeason} onOpenCard={onOpenSeasonModal} />
                </div>
              )}
              <p className="text-xs tracking-[0.14em] text-[#D4AF37]">
                {todayLabel} · {FELLOWSHIP_META.scriptureRef}
              </p>
              <h1 className="mt-1.5 font-display text-[clamp(1.65rem,3.4vw,2.45rem)] font-medium tracking-[0.04em] leading-[1.15] text-[#FAF5E9] text-balance">
                {firstName ? `${greeting}, ${firstName}` : greeting}
              </h1>
              <p className="mt-1.5 text-sm italic text-[#E8DFCE]/90">
                “{FELLOWSHIP_META.scriptureQuote}”
              </p>
            </div>

            {/* Tappable Next Fellowship Spotlight */}
            {nextFellowship && (
              <button
                type="button"
                onClick={() => onChangeSheet('schedule')}
                className="group w-full lg:w-auto lg:min-w-[290px] text-left rounded-2xl border border-[#D4AF37]/40 bg-white/[0.06] hover:bg-white/[0.11] backdrop-blur-xs px-4 py-3.5 transition-all active:scale-[0.985] cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full border border-[#D4AF37]/50 bg-[#D4AF37]/15 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4 text-[#EED486]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] tracking-[0.12em] text-[#EED486]">
                      {nextFellowship.state === 'live' ? 'Fellowship Live Now' : 'Next Gathering'}
                    </p>
                    <p className="text-sm font-medium text-white truncate tabular-nums">
                      {nextFellowship.compactText}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#EED486] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Summarised Decorative App Canvas */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 pb-10 space-y-5">
        {/* 2. Overlapping Framed Daily Scripture Card */}
        <section
          aria-labelledby="app-daily-verse-title"
          className="relative -mt-7 rounded-2xl bg-[#FFFDF8] border border-[#D4AF37]/45 shadow-[0_12px_30px_rgba(28,25,23,0.1)] p-1.5"
        >
          <div className="relative rounded-[12px] border border-[#E7DEC9] px-5 py-5 sm:px-6 sm:py-5 overflow-hidden">
            <CornerFiligree className="absolute top-1.5 left-1.5 w-5 h-5" color="rgba(154,116,24,0.38)" />
            <CornerFiligree
              className="absolute bottom-1.5 right-1.5 rotate-180 w-5 h-5"
              color="rgba(154,116,24,0.38)"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 text-xs tracking-[0.1em] text-[#8A6510]">
                  <Sun className="w-4 h-4 shrink-0" />
                  <span id="app-daily-verse-title" className="font-medium">
                    Daily Scripture · {todaysScripture.verse.ref}
                  </span>
                </div>
                <p className="font-serif text-[15.5px] sm:text-base italic leading-relaxed text-[#2B2621] line-clamp-3">
                  “{todaysScripture.verse.text}”
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    recordFellowshipActivity('scripture');
                    void rescheduleStreakReminder();
                    onNavigateHash('#daily-scripture');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#1C1917] text-[#FAF5E9] hover:bg-[#322C25] text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Read Verse</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#EED486]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    recordFellowshipActivity('bible');
                    void rescheduleStreakReminder();
                    onNavigateHash(`#bible?ref=${encodeURIComponent(todaysScripture.verse.ref)}`);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#D4AF37]/50 bg-[#FBF7EC] text-[#7F5E10] hover:bg-[#F3E9CF] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BookMarked className="w-3.5 h-3.5" />
                  <span>Open</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* One-tap Notification Permission Bar (browsers / first run before OS permission is decided) */}
        {showNotifPrompt && (
          <section
            aria-label="Enable notifications"
            className="rounded-2xl border border-[#D4AF37]/55 text-[#FAF5E9] px-4 py-3.5 shadow-[0_10px_24px_rgba(7,7,5,0.18)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ background: 'linear-gradient(135deg, #1E170A 0%, #0E0B06 100%)' }}
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4 text-[#EED486]" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm tracking-[0.03em] text-white">
                  Enable Fellowship Notifications?
                </p>
                <p className="text-xs text-[#D5CCB8] leading-relaxed">
                  Receive Daily Scripture uploads and upcoming fellowship alerts automatically.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={promptBusy}
                onClick={() => void handleAllowNotificationsFromBar()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] active:scale-[0.97] text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {promptBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Turn On</span>
              </button>
              <button
                type="button"
                aria-label="Not now"
                onClick={handleDismissNotifPrompt}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-white/20 text-[#CFC7B6] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* One-time Background Auto-Update Consent (App Shell only; never redirects to Chrome) */}
        {showAutoUpdateConsent && !showNotifPrompt && (
          <section
            aria-label="Automatic background updates permission"
            className="rounded-2xl border border-[#D4AF37]/50 bg-[#FFFDF8] px-4 py-3.5 shadow-[0_6px_18px_rgba(28,25,23,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#FBF3DC] border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4 text-[#8A6510]" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm tracking-[0.03em] text-[#1C1917]">
                  Enable Automatic Background Updates?
                </p>
                <p className="text-xs text-[#575049] leading-relaxed">
                  Silently verify and stage updates inside the app while online, keeping your Bible and notes
                  100% offline. You will be notified when an update is ready.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleAutoUpdateConsent(true)}
                className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322C25] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Enable Auto-Updates
              </button>
              <button
                type="button"
                onClick={() => handleAutoUpdateConsent(false)}
                className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-xl border border-[#D9D1C2] text-[#575049] hover:text-[#1C1917] text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Not Now
              </button>
            </div>
          </section>
        )}

        {/* In-App Update Banner (staged web refresh or native same-keystore APK notice; never opens Chrome) */}
        {updateInfo?.hasUpdate && !updateBannerDismissed && (
          <AppUpdateBanner
            updateInfo={updateInfo}
            onDismiss={() => {
              dismissApkUpdateVersion(updateInfo.latestVersion);
              setUpdateBannerDismissed(true);
            }}
          />
        )}

        {/* Joyful Fellowship Streak Card */}
        <FellowshipStreakCard
          onKeepStreakGoing={() => {
            recordFellowshipActivity('scripture');
            void rescheduleStreakReminder();
            onNavigateHash('#daily-scripture');
          }}
        />

        {/* 3. Primary 2×2 Decorative App Hub Tiles */}
        <section aria-label="Main fellowship tools" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              recordFellowshipActivity('bible');
              void rescheduleStreakReminder();
              onNavigateHash('#bible');
            }}
            className="group relative text-left rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] hover:border-[#C59F2B] p-4 sm:p-5 shadow-[0_6px_18px_rgba(28,25,23,0.05)] transition-all active:scale-[0.98] cursor-pointer overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -right-8 w-24 h-24 rounded-full opacity-55"
              style={{
                background: 'radial-gradient(circle, rgba(212,175,55,0.2) 0%, transparent 70%)',
              }}
            />
            <span className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#FBF4DC] to-[#EFE1B3] border border-[#D4AF37]/45 flex items-center justify-center">
              <BookMarked className="w-5 h-5 text-[#7F5E10]" />
            </span>
            <h2 className="relative mt-3.5 font-display text-[15px] sm:text-base tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
              Bible &amp; Study
            </h2>
            <p className="relative mt-0.5 text-xs text-[#6B6257]">32 free translations</p>
          </button>

          <button
            type="button"
            onClick={() => {
              recordFellowshipActivity('prayer');
              void rescheduleStreakReminder();
              onNavigateHash('#prayer-request');
            }}
            className="group relative text-left rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] hover:border-[#C59F2B] p-4 sm:p-5 shadow-[0_6px_18px_rgba(28,25,23,0.05)] transition-all active:scale-[0.98] cursor-pointer overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -right-8 w-24 h-24 rounded-full opacity-55"
              style={{
                background: 'radial-gradient(circle, rgba(212,175,55,0.2) 0%, transparent 70%)',
              }}
            />
            <span className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#FBF4DC] to-[#EFE1B3] border border-[#D4AF37]/45 flex items-center justify-center">
              <HeartHandshake className="w-5 h-5 text-[#7F5E10]" />
            </span>
            <h2 className="relative mt-3.5 font-display text-[15px] sm:text-base tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
              Prayer Request
            </h2>
            <p className="relative mt-0.5 text-xs text-[#6B6257]">Private &amp; confidential</p>
          </button>

          <button
            type="button"
            onClick={() => onChangeSheet('testimonies')}
            className="group relative text-left rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] hover:border-[#C59F2B] p-4 sm:p-5 shadow-[0_6px_18px_rgba(28,25,23,0.05)] transition-all active:scale-[0.98] cursor-pointer overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -right-8 w-24 h-24 rounded-full opacity-55"
              style={{
                background: 'radial-gradient(circle, rgba(212,175,55,0.2) 0%, transparent 70%)',
              }}
            />
            <span className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#FBF4DC] to-[#EFE1B3] border border-[#D4AF37]/45 flex items-center justify-center">
              <MessageSquareQuote className="w-5 h-5 text-[#7F5E10]" />
            </span>
            <h2 className="relative mt-3.5 font-display text-[15px] sm:text-base tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
              Testimonies
            </h2>
            <p className="relative mt-0.5 text-xs text-[#6B6257] tabular-nums">
              {allStories.length} inspiring stories
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangeSheet('schedule')}
            className="group relative text-left rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] hover:border-[#C59F2B] p-4 sm:p-5 shadow-[0_6px_18px_rgba(28,25,23,0.05)] transition-all active:scale-[0.98] cursor-pointer overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-8 -right-8 w-24 h-24 rounded-full opacity-55"
              style={{
                background: 'radial-gradient(circle, rgba(212,175,55,0.2) 0%, transparent 70%)',
              }}
            />
            <span className="relative w-11 h-11 rounded-full bg-gradient-to-br from-[#FBF4DC] to-[#EFE1B3] border border-[#D4AF37]/45 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-[#7F5E10]" />
            </span>
            <h2 className="relative mt-3.5 font-display text-[15px] sm:text-base tracking-[0.03em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
              Schedule
            </h2>
            <p className="relative mt-0.5 text-xs text-[#6B6257]">{FELLOWSHIP_META.meetingDaysShort}</p>
          </button>
        </section>

        {/* 4. Explore the Fellowship — Keeps every single website section one tap away */}
        <section aria-labelledby="explore-fellowship-heading" className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2
              id="explore-fellowship-heading"
              className="font-display text-sm tracking-[0.1em] text-[#6E5212]"
            >
              Explore Fellowship
            </h2>
            <span className="text-xs text-[#7A7063]">Tap any card to read</span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {[
              { id: 'about' as OverviewTabId, label: 'Who We Are', sub: 'Identity & vision', icon: Users },
              { id: 'story' as OverviewTabId, label: 'Our Story', sub: 'Dec 20, 2025 · 01–03', icon: History },
              { id: 'leadership' as OverviewTabId, label: 'Impact & Leader', sub: 'Min. Joel Mugalya', icon: Heart },
              { id: 'video' as OverviewTabId, label: 'Welcome Film', sub: '4-min intro video', icon: Film },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openFellowshipTab(item.id)}
                  className="group text-left rounded-2xl bg-[#EFE9DC]/85 hover:bg-[#FFFDF8] border border-[#DDD4C1] hover:border-[#C59F2B] px-3.5 py-3 flex items-center gap-3 transition-all active:scale-[0.98] cursor-pointer min-h-[60px]"
                >
                  <span className="w-9 h-9 rounded-full bg-[#1C1917] text-[#EED486] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#1C1917] group-hover:text-[#7F5E10] truncate transition-colors">
                      {item.label}
                    </p>
                    <p className="text-[11px] text-[#6B6257] truncate">{item.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Two-Column Balanced Desktop Showcase: Featured Testimony + Leader's Charge & Booklet */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch pt-1">
          {/* Featured Rotating Testimony Card */}
          <div className="lg:col-span-6 rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-5 flex flex-col justify-between gap-4 shadow-[0_6px_18px_rgba(28,25,23,0.05)]">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs tracking-[0.1em] text-[#8A6510] font-medium">
                  Featured Testimony · {featuredIndex + 1} / {allStories.length}
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous testimony"
                    onClick={() =>
                      setFeaturedIndex((prev) => (prev - 1 + allStories.length) % allStories.length)
                    }
                    className="w-8 h-8 rounded-full border border-[#DDD4C1] flex items-center justify-center text-[#575049] hover:border-[#8A6510] hover:text-[#1C1917] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next testimony"
                    onClick={() => setFeaturedIndex((prev) => (prev + 1) % allStories.length)}
                    className="w-8 h-8 rounded-full border border-[#DDD4C1] flex items-center justify-center text-[#575049] hover:border-[#8A6510] hover:text-[#1C1917] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="font-serif text-[15px] italic leading-relaxed text-[#2B2621] line-clamp-3">
                “{featuredStory.excerpt}”
              </p>
            </div>

            <div className="pt-3 border-t border-[#ECE4D5] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {featuredStory.photoUrl ? (
                  <img
                    src={featuredStory.photoUrl}
                    alt={featuredStory.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-full object-cover border border-[#D4AF37]/50 shrink-0"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-full bg-[#1C1917] text-[#EED486] font-display text-xs flex items-center justify-center shrink-0">
                    {featuredStory.name.slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1917] truncate">{featuredStory.name}</p>
                  <p className="text-[11px] text-[#6B6257] truncate">{featuredStory.role}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onChangeSheet('testimonies')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7F5E10] hover:text-[#1C1917] whitespace-nowrap cursor-pointer"
              >
                <span>All Stories</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Decorative Obsidian-Gold Leader's Charge & Official Booklet Card */}
          <div
            className="lg:col-span-6 relative rounded-2xl text-[#FAF5E9] border border-[#D4AF37]/40 p-5 flex flex-col justify-between gap-4 overflow-hidden shadow-[0_10px_28px_rgba(7,7,5,0.16)]"
            style={{
              background:
                'radial-gradient(circle at 90% 10%, rgba(212,175,55,0.2) 0%, transparent 55%), linear-gradient(145deg, #191409 0%, #0A0906 100%)',
            }}
          >
            <CornerFiligree className="absolute bottom-2 right-2 rotate-180 opacity-45 w-5 h-5" />

            <div className="space-y-2 relative">
              <p className="text-xs tracking-[0.12em] text-[#EED486]">
                Closing Charge · {LEADER_MESSAGE.scriptureRef}
              </p>
              <h2 className="font-display text-lg sm:text-xl tracking-[0.04em] text-white">
                {LEADER_MESSAGE.heading}
              </h2>
              <p className="text-sm leading-relaxed text-[#DDD5C5] line-clamp-2">
                {LEADER_MESSAGE.paragraphs[0]}
              </p>
            </div>

            <div className="relative flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeSheet('message')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] text-xs font-semibold tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Read Message</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onOpenBooklet}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-[#D4AF37]/45 bg-white/5 text-[#F5E7BA] hover:bg-white/10 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Booklet PDF</span>
              </button>

              <button
                type="button"
                onClick={onDownloadPdf}
                disabled={pdfStatus === 'loading'}
                aria-label="Download Booklet PDF"
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white text-xs disabled:opacity-70 transition-colors cursor-pointer whitespace-nowrap"
              >
                {pdfStatus === 'loading' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : pdfStatus === 'done' ? (
                  <Check className="w-3.5 h-3.5 text-[#EED486]" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{pdfStatus === 'done' ? 'Saved' : 'PDF'}</span>
              </button>
            </div>
            {pdfStatus === 'error' && pdfError && (
              <p role="alert" className="text-xs text-[#F5D0B5]">
                {pdfError}
              </p>
            )}
          </div>
        </section>

        {/* 5b. Quotes by Joel Mugalya (strictly gated to verified Admins only) */}
        {isAdmin && (
          <section
            aria-labelledby="leader-quotes-heading"
            className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-5 space-y-3.5 shadow-[0_6px_18px_rgba(28,25,23,0.04)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[#1C1917] text-[#EED486] border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
                  <Quote className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="leader-quotes-heading"
                    className="font-display text-base tracking-[0.03em] text-[#1C1917] truncate"
                  >
                    Quotes by Joel Mugalya
                  </h2>
                  <p className="text-[11px] text-[#6B6257]">
                    Admin-only Vault · Sample Gate {sampleGate.status === 'approved' ? 'Approved' : 'Pending Approval'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuotesStudioOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322C25] text-xs font-medium cursor-pointer shrink-0"
              >
                <Quote className="w-3.5 h-3.5" />
                <span>Open Quotes Studio</span>
              </button>
            </div>

            <div className="rounded-xl bg-[#F8F3E9] border border-[#D4AF37]/45 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-4 text-center sm:text-left">
                <div>
                  <p className="text-sm font-semibold text-[#1C1917] tabular-nums">
                    {adminQuotes.filter((q) => !q.isDeleted && q.status === 'admin_only').length}
                  </p>
                  <p className="text-[10.5px] text-[#6B6257]">Admin Only</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#166534] tabular-nums">
                    {adminQuotes.filter((q) => !q.isDeleted && q.status === 'published').length}
                  </p>
                  <p className="text-[10.5px] text-[#6B6257]">Published</p>
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#9A3412] tabular-nums">
                    {adminQuotes.filter((q) => q.isDeleted).length}
                  </p>
                  <p className="text-[10.5px] text-[#6B6257]">In Trash</p>
                </div>
              </div>
              <p className="text-[11px] text-[#575049] max-w-sm leading-relaxed">
                {sampleGate.status === 'approved'
                  ? 'Sample styling confirmed. Single and batch imports are ready; all uploads stay hidden until published.'
                  : 'Sample #1 is pre-loaded for review. Batch import remains locked until you approve the sample layout.'}
              </p>
            </div>
          </section>
        )}

        {isAdmin && (
          <QuotesStudioModal
            open={quotesStudioOpen}
            onClose={() => setQuotesStudioOpen(false)}
            adminEmail={authUser?.email ?? null}
          />
        )}

        {/* 6. Admin Quick Shortcuts (only shown to signed-in admins) */}
        {isAdmin && (
          <section
            aria-label="Leader tools"
            className="rounded-2xl bg-[#FFFDF8] border border-[#D4AF37]/45 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
              <ShieldCheck className="w-5 h-5 text-[#9A7418] shrink-0" />
              <span>Admin Access Active</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateHash('#devotions')}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#F3EFE6] border border-[#D9D1C2] text-xs font-medium text-[#1C1917] hover:border-[#9A7418] cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#9A7418]" />
                <span>Devotions</span>
              </button>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#1C1917] text-[#EED486] text-xs font-medium hover:bg-[#322C25] cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Desk</span>
              </button>
            </div>
          </section>
        )}

        {/* 7. Direct Connect Strip (WhatsApp, Call, SMS, Email) */}
        <section
          aria-label="Connect with leadership"
          className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs tracking-[0.08em] text-[#8A6510] font-medium">
              Connect With {FELLOWSHIP_META.leader}
            </p>
            <p className="text-xs text-[#6B6257] mt-0.5 tabular-nums">
              {FELLOWSHIP_META.leaderPhone} · {FELLOWSHIP_META.contactEmail}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={FELLOWSHIP_META.leaderWhatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322C25] text-xs font-medium transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <a
              href={FELLOWSHIP_META.leaderTelHref}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#D9D1C2] text-[#1C1917] hover:border-[#8A6510] text-xs font-medium transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#8A6510]" />
              <span>Call</span>
            </a>
            <a
              href={FELLOWSHIP_META.leaderSmsHref}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl border border-[#D9D1C2] text-[#1C1917] hover:border-[#8A6510] text-xs font-medium transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#8A6510]" />
              <span>SMS</span>
            </a>
            <a
              href={FELLOWSHIP_META.contactMailtoHref}
              aria-label="Email Fellowship"
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl border border-[#D9D1C2] text-[#1C1917] hover:border-[#8A6510] transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#8A6510]" />
            </a>
          </div>
        </section>
      </main>

      {/* Quiet Minimal App Footer (clears fixed mobile bottom nav & Quick Tour card) */}
      <footer className="max-w-5xl w-full mx-auto px-5 sm:px-8 pt-2 pb-[calc(8.5rem+env(safe-area-inset-bottom))] md:pb-10 space-y-4 text-center text-xs text-[#6B6257]">
        <OrnamentalDivider />
        <p className="font-display tracking-[0.12em] text-[#3F3A34]">
          {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="hover:text-[#7F5E10] transition-colors cursor-pointer"
          >
            App Settings
          </button>
          <button
            type="button"
            onClick={() => requestOpenAppTour()}
            className="hover:text-[#7F5E10] transition-colors cursor-pointer"
          >
            App Tour
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="hover:text-[#7F5E10] transition-colors cursor-pointer"
          >
            {isAdmin ? 'Admin Desk' : authUser ? 'Account' : 'Sign In'}
          </button>
          <a href="/privacy.html" className="hover:text-[#7F5E10] transition-colors">
            Privacy Policy
          </a>
          <a href="/terms.html" className="hover:text-[#7F5E10] transition-colors">
            Terms
          </a>
          {deviceContext.isIosWebFallback && !deviceContext.isNativeApp && !deviceContext.isStandalonePwa && (
            <button
              type="button"
              onClick={() => setIosWebAppFallback(false)}
              className="hover:text-[#7F5E10] transition-colors cursor-pointer"
            >
              Standard Website
            </button>
          )}
          <button
            type="button"
            onClick={() => void runUpdateCheck(true)}
            disabled={updateStatus === 'checking'}
            className="inline-flex items-center gap-1 hover:text-[#7F5E10] transition-colors cursor-pointer tabular-nums disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
            <span>
              {updateStatus === 'checking'
                ? 'Checking...'
                : updateStatus === 'latest'
                  ? nativeApk
                    ? `v${CURRENT_APP_VERSION} · Up to date`
                    : 'Up to date'
                  : updateStatus === 'available' && updateInfo?.latestVersion
                    ? `Update v${updateInfo.latestVersion} Ready`
                    : updateStatus === 'error'
                      ? 'Could not check (offline?)'
                      : nativeApk
                        ? `v${CURRENT_APP_VERSION} · Check Updates`
                        : 'Check Updates'}
            </span>
          </button>
        </div>
      </footer>

      {/* Rich Slide-Up / Modal Sheets — Zero content lost from the full website! */}
      {activeSheet &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              activeSheet === 'fellowship'
                ? 'Explore Fellowship'
                : activeSheet === 'schedule'
                  ? 'Weekly Fellowship Schedule'
                  : activeSheet === 'testimonies'
                    ? 'Testimonies & Lives Impacted'
                    : LEADER_MESSAGE.heading
            }
            onClick={(e) => {
              if (e.target === e.currentTarget) onChangeSheet(null);
            }}
            className="fixed inset-0 z-50 bg-[#050504]/80 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          >
            <div className="w-full sm:max-w-5xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col bg-[#FAF8F3] border border-[#D4AF37]/45 shadow-2xl">
              {/* Sheet Drag Handle & Header */}
              <div className="bg-[#0B0A08] text-[#FAF5E9] px-5 sm:px-6 pt-3 pb-3.5 border-b border-[#D4AF37]/25 shrink-0">
                <div
                  aria-hidden="true"
                  className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5"
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] tracking-[0.14em] text-[#D4AF37]">
                      {FELLOWSHIP_META.appShortName}
                    </p>
                    <h2 className="font-display text-base sm:text-lg tracking-[0.04em] truncate">
                      {activeSheet === 'fellowship'
                        ? 'Who We Are, Story & Film'
                        : activeSheet === 'schedule'
                          ? 'Weekly Schedule & Reminders'
                          : activeSheet === 'testimonies'
                            ? 'Testimonies & Lives Impacted'
                            : LEADER_MESSAGE.heading}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangeSheet(null)}
                    aria-label="Close panel"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Sheet Content — Reuses full existing website sections */}
              <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
                {activeSheet === 'fellowship' && (
                  <FellowshipOverviewTabs
                    activeTab={overviewTab}
                    onTabChange={onChangeOverviewTab}
                    isAdmin={isAdmin}
                    videoStatus={videoStatus}
                    videoProgress={videoProgress}
                    videoError={videoError}
                    onDownloadVideo={onDownloadVideo}
                  />
                )}

                {activeSheet === 'schedule' && <ScheduleSection />}

                {activeSheet === 'testimonies' && (
                  <TestimoniesSection
                    approvedTestimonies={approvedTestimonies}
                    loadingCommunity={loadingCommunity}
                    isAdmin={isAdmin}
                    onOpenSubmit={() => {
                      onChangeSheet(null);
                      onOpenSubmitTestimony();
                    }}
                    onOpenAdmin={() => {
                      onChangeSheet(null);
                      onOpenAdmin();
                    }}
                  />
                )}

                {activeSheet === 'message' && (
                  <div className="bg-[#070705] text-[#F4EFE6] px-6 sm:px-10 py-8 sm:py-10">
                    <div className="max-w-2xl mx-auto space-y-6">
                      <blockquote className="py-5 border-y border-[#D4AF37]/30 text-center">
                        <p className="font-serif text-lg sm:text-xl italic leading-relaxed text-[#EED486]">
                          {LEADER_MESSAGE.scriptureQuote}
                        </p>
                        <footer className="mt-2 text-xs tracking-[0.14em] text-[#B9B09E]">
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

                      <div className="pt-5 border-t border-white/15 text-center space-y-3">
                        <p className="font-display text-lg tracking-[0.12em] text-[#EED486]">
                          {LEADER_MESSAGE.closing}
                        </p>
                        <p className="text-xs tracking-[0.14em] text-[#A99F8D]">
                          {LEADER_MESSAGE.closingSub}
                        </p>

                        <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5 text-xs">
                          <a
                            href={FELLOWSHIP_META.leaderWhatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-[#D4AF37]/50 text-[#EED486] hover:bg-[#D4AF37]/15 transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>WhatsApp</span>
                          </a>
                          <a
                            href={FELLOWSHIP_META.leaderSmsHref}
                            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 transition-colors"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>Message</span>
                          </a>
                          <a
                            href={FELLOWSHIP_META.leaderTelHref}
                            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 transition-colors"
                          >
                            <Phone className="w-4 h-4" />
                            <span>Call</span>
                          </a>
                        </div>

                        <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              onChangeSheet(null);
                              onOpenBooklet();
                            }}
                            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] text-xs font-semibold cursor-pointer"
                          >
                            <BookOpen className="w-4 h-4" />
                            <span>Read Booklet Edition</span>
                          </button>
                          <ShareButton variant="closing" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}


