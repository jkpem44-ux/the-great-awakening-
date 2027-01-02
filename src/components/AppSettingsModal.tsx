import { useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bell,
  BookOpen,
  Check,
  Compass,
  HardDriveDownload,
  Headphones,
  Loader2,
  Music2,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  UserRound,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { NotificationSettingsCard } from './NotificationSettingsCard';
import {
  checkForApkUpdate,
  CURRENT_APP_VERSION,
  forceApplyWebUpdate,
  getLastGoodVersion,
  getLastLiveSyncTimestamp,
  installNativeApkUpdate,
  isApkUpdateSupported,
  performSafeBundleRollback,
  subscribeLiveContentRefresh,
  type ApkInstallProgress,
} from '../utils/appUpdates';
import {
  enableAllRemindersWithPermission,
  getNotificationPermissionState,
  playNotificationChime,
  sendTestNotification,
  syncNotificationsIfEnabled,
} from '../utils/fellowshipNotifications';
import {
  listEnglishVoices,
  subscribeVoicesChanged,
  type BibleVoiceOption,
} from '../utils/bibleVoice';
import {
  setBackgroundMusicVolume,
  toggleBackgroundMusic,
} from '../utils/backgroundMusic';
import {
  BIBLE_VERSIONS,
  DEFAULT_BIBLE_VERSION_ID,
  getBibleVersion,
} from '../data/bibleVersions';
import {
  loadBibleLocalUiPrefs,
  loadBibleStudyStore,
  saveBibleLocalUiPrefs,
  saveBibleStudyStore,
  type BibleFontSize,
} from '../utils/bibleStudyStorage';
import {
  loadUserPreferences,
  NOTIFICATION_SOUND_OPTIONS,
  requestOpenAppTour,
  resetWelcomeAndTourTips,
  safeRefreshAppCache,
  subscribeUserPreferences,
  updateUserPreferences,
  type BibleLineSpacing,
  type NotificationSoundFile,
  type UserPreferences,
} from '../utils/userPreferences';
import { getSyncQueueCount, subscribeSyncQueueCount } from '../utils/syncQueue';
import { detectDeviceContext } from '../utils/deviceAndClipboard';
import { auth } from '../lib/firebase';
import { flushPendingSyncQueue } from '../lib/memberSyncService';
import { loadFaithGrowthState } from '../utils/faithGrowthStorage';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import { LinkGuestAccountCard } from './LinkGuestAccountCard';
import { onAuthStateChanged, type User } from 'firebase/auth';

type SettingsTab = 'notifications' | 'audio' | 'reading' | 'sync';

export const OPEN_SETTINGS_EVENT = 'ga-open-app-settings';

interface AppSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onCheckUpdates: () => void;
  updateStatus: 'idle' | 'checking' | 'latest' | 'available' | 'error';
  latestVersion: string | null;
  updateDownloadUrl?: string | null;
  onOpenAccount: () => void;
  isSignedIn: boolean;
  isAdmin: boolean;
}

const SPEED_OPTIONS = [0.75, 0.9, 1.0, 1.15, 1.3];
const FONT_OPTIONS: Array<{ id: BibleFontSize; label: string }> = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
  { id: 'xl', label: 'XL' },
];
const SPACING_OPTIONS: Array<{ id: BibleLineSpacing; label: string }> = [
  { id: 'compact', label: 'Compact' },
  { id: 'comfortable', label: 'Comfortable' },
  { id: 'relaxed', label: 'Relaxed' },
];

export function AppSettingsModal({
  open,
  onClose,
  onCheckUpdates,
  updateStatus,
  latestVersion,
  updateDownloadUrl = null,
  onOpenAccount,
  isSignedIn,
  isAdmin,
}: AppSettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('notifications');
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadUserPreferences());
  const [voices, setVoices] = useState<BibleVoiceOption[]>(() => listEnglishVoices());
  const [fontSize, setFontSize] = useState<BibleFontSize>(() => loadBibleStudyStore().fontSize);
  const [defaultVersion, setDefaultVersion] = useState<string>(() =>
    getBibleVersion(loadBibleLocalUiPrefs().preferredVersion || DEFAULT_BIBLE_VERSION_ID).id
  );
  const [permState, setPermState] = useState<string>('prompt');
  const [permBusy, setPermBusy] = useState(false);
  const [testGatheringBusy, setTestGatheringBusy] = useState(false);
  const [cacheBusy, setCacheBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [bgCheckBusy, setBgCheckBusy] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => getLastLiveSyncTimestamp());
  const [swState, setSwState] = useState<'native' | 'active' | 'updating' | 'online-only'>(() =>
    isApkUpdateSupported() ? 'native' : 'online-only'
  );
  const [queueCount, setQueueCount] = useState<number>(() => getSyncQueueCount());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackTone, setFeedbackTone] = useState<'ok' | 'error'>('ok');
  const [apkInstalling, setApkInstalling] = useState(false);
  const [apkProgress, setApkProgress] = useState<ApkInstallProgress | null>(null);
  const deviceInfo = detectDeviceContext();

  const refreshBackgroundStatus = async () => {
    setLastSyncAt(getLastLiveSyncTimestamp());
    if (isApkUpdateSupported()) {
      setSwState('native');
      return;
    }
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (!reg) {
        setSwState('online-only');
      } else if (reg.waiting || reg.installing) {
        setSwState('updating');
      } else if (reg.active) {
        setSwState('active');
      } else {
        setSwState('online-only');
      }
    } catch {
      setSwState('online-only');
    }
  };

  useEffect(() => {
    const unsubPrefs = subscribeUserPreferences(setPrefs);
    const unsubVoices = subscribeVoicesChanged(() => setVoices(listEnglishVoices()));
    const unsubQueue = subscribeSyncQueueCount(setQueueCount);
    const unsubLive = subscribeLiveContentRefresh(() => setLastSyncAt(getLastLiveSyncTimestamp()));
    return () => {
      unsubPrefs();
      unsubVoices();
      unsubQueue();
      unsubLive();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setFontSize(loadBibleStudyStore().fontSize);
    setDefaultVersion(
      getBibleVersion(loadBibleLocalUiPrefs().preferredVersion || DEFAULT_BIBLE_VERSION_ID).id
    );
    setVoices(listEnglishVoices());
    setFeedback(null);
    setAuthUser(auth.currentUser);
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => setAuthUser(nextUser));
    void getNotificationPermissionState().then(setPermState);
    void refreshBackgroundStatus();

    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      unsubAuth();
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, onClose]);

  if (!open) return null;

  const nativeApk = isApkUpdateSupported();

  const flashFeedback = (msg: string, tone: 'ok' | 'error' = 'ok') => {
    setFeedbackTone(tone);
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 5200);
  };

  const handleRequestPermission = async () => {
    setPermBusy(true);
    try {
      const res = await enableAllRemindersWithPermission();
      const nextState = await getNotificationPermissionState();
      setPermState(nextState);
      flashFeedback(res.message, res.ok ? 'ok' : 'error');
    } catch {
      flashFeedback(
        'Could not update notification permissions right now. Please try again.',
        'error'
      );
    } finally {
      setPermBusy(false);
    }
  };

  const handleFontSizeChange = (next: BibleFontSize) => {
    setFontSize(next);
    const store = loadBibleStudyStore();
    saveBibleStudyStore({ ...store, fontSize: next });
    window.dispatchEvent(new CustomEvent('ga-bible-prefs-sync'));
  };

  const handleDefaultVersionChange = (versionId: string) => {
    const clean = getBibleVersion(versionId).id;
    setDefaultVersion(clean);
    const ui = loadBibleLocalUiPrefs();
    saveBibleLocalUiPrefs({ ...ui, preferredVersion: clean });
    window.dispatchEvent(new CustomEvent('ga-bible-prefs-sync'));
  };

  const handleSoundChange = (kind: 'daily' | 'fellowship', file: NotificationSoundFile) => {
    updateUserPreferences(() =>
      kind === 'daily' ? { dailySound: file } : { fellowshipSound: file }
    );
    playNotificationChime(kind, file);
    void syncNotificationsIfEnabled();
    flashFeedback(
      `${kind === 'daily' ? 'Daily Scripture' : 'Fellowship Schedule'} chime updated.`
    );
  };

  const handleSafeRefreshCache = async () => {
    setCacheBusy(true);
    try {
      const res = await safeRefreshAppCache();
      flashFeedback(res.message);
    } catch {
      flashFeedback('Could not refresh cache right now; offline Bible remains safe.');
    } finally {
      setCacheBusy(false);
    }
  };

  const handleSafeBundleRollback = async () => {
    setCacheBusy(true);
    try {
      const res = await performSafeBundleRollback(false);
      await refreshBackgroundStatus();
      flashFeedback(
        `Cleared ${res.clearedCaches} UI cache${res.clearedCaches === 1 ? '' : 's'} & reset ${res.unregisteredWorkers} worker${res.unregisteredWorkers === 1 ? '' : 's'} (stable v${res.restoredVersion}; Bible & account untouched).`
      );
    } catch {
      flashFeedback('Could not reset UI caches right now.');
    } finally {
      setCacheBusy(false);
    }
  };

  const handleManualSyncNow = async () => {
    const user = auth.currentUser;
    if (!user) {
      flashFeedback('Sign in to back up your preferences, rewards, and notes across devices.');
      return;
    }
    setSyncBusy(true);
    try {
      const res = await flushPendingSyncQueue(user.uid, loadUserPreferences(), loadFaithGrowthState());
      setQueueCount(res.remaining);
      flashFeedback(
        res.remaining === 0
          ? 'All changes are backed up to your account.'
          : `${res.remaining} item${res.remaining === 1 ? '' : 's'} still waiting to sync (check internet).`
      );
    } catch {
      flashFeedback('Sync paused while offline. Changes remain queued safely.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleBackgroundCheckAndSync = async () => {
    setBgCheckBusy(true);
    try {
      await checkForApkUpdate();
      await syncNotificationsIfEnabled();
      const user = auth.currentUser;
      if (user) {
        const res = await flushPendingSyncQueue(
          user.uid,
          loadUserPreferences(),
          loadFaithGrowthState()
        );
        setQueueCount(res.remaining);
      }
      await refreshBackgroundStatus();
      flashFeedback(
        nativeApk
          ? 'Live fellowship content & local notification schedules refreshed.'
          : 'Live content synced and Service Worker checked.'
      );
    } catch {
      flashFeedback('Could not reach live sync right now; offline mode remains active.');
    } finally {
      setBgCheckBusy(false);
    }
  };

  const formatLastSync = (ts: number | null): string => {
    if (!ts) return 'Not yet synced';
    const diffMs = Date.now() - ts;
    if (diffMs < 60_000) return 'Just now';
    try {
      return new Date(ts).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return 'Recently';
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Bell }> = [
    { id: 'notifications', label: 'Alerts', icon: Bell },
    { id: 'audio', label: 'Audio', icon: Headphones },
    { id: 'reading', label: 'Reading', icon: BookOpen },
    { id: 'sync', label: 'Sync', icon: HardDriveDownload },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#050504]/80 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full sm:max-w-xl max-h-[90dvh] rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col bg-[#FAF8F3] border border-[#D4AF37]/45 shadow-2xl">
        {/* Header */}
        <div className="bg-[#0B0A08] text-[#FAF5E9] px-5 sm:px-6 pt-3 pb-3.5 border-b border-[#D4AF37]/25 shrink-0">
          <div aria-hidden="true" className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                <Settings2 className="w-4 h-4 text-[#EED486]" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] tracking-[0.14em] text-[#D4AF37] uppercase">GA Fellowship</p>
                <h2 className="font-display text-lg tracking-[0.04em] truncate">App Settings</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Section Tabs */}
          <div
            role="tablist"
            aria-label="Settings sections"
            className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5"
          >
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`min-h-[40px] px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium tracking-[0.02em] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0907]'
                      : 'bg-white/5 text-[#D2C9B8] border border-white/10 hover:border-[#D4AF37]/45 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
          {feedback && (
            <div
              role={feedbackTone === 'error' ? 'alert' : 'status'}
              className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 border ${
                feedbackTone === 'error'
                  ? 'bg-[#FFF7ED] border-[#9A3412]/35 text-[#7C2D12]'
                  : 'bg-[#EEF7F0] border-[#166534]/25 text-[#166534]'
              }`}
            >
              {feedbackTone === 'ok' && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
              <span className="leading-relaxed">{feedback}</span>
            </div>
          )}

          {tab === 'notifications' && (
            <>
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1C1917]">
                    Permission Status:{' '}
                    <span
                      className={
                        permState === 'granted'
                          ? 'text-[#166534]'
                          : permState === 'denied'
                            ? 'text-[#9A3412]'
                            : 'text-[#7F5E10]'
                      }
                    >
                      {permState === 'granted'
                        ? 'Allowed'
                        : permState === 'denied'
                          ? 'Blocked'
                          : permState === 'unsupported'
                            ? 'Browser Toast Only'
                            : 'Not Yet Allowed'}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#6B6257] mt-0.5">
                    {permState === 'denied'
                      ? 'Enable notifications in your phone or browser settings to receive chimes.'
                      : 'Allow alerts so Daily Scripture and Fellowship reminders arrive on time.'}
                  </p>
                </div>
                {permState !== 'granted' && permState !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => void handleRequestPermission()}
                    disabled={permBusy}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322D28] text-xs font-medium cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {permBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Allow Alerts</span>
                  </button>
                )}
              </div>

              <NotificationSettingsCard />

              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <p className="text-xs font-medium text-[#1C1917]">Test Fellowship Gathering Alert</p>
                  <p className="text-[11px] text-[#6B6257]">
                    Preview the evening gathering reminder chime &amp; banner.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={testGatheringBusy}
                  onClick={async () => {
                    if (testGatheringBusy) return;
                    setTestGatheringBusy(true);
                    let timeoutId: number | null = null;
                    try {
                      const res = await Promise.race([
                        sendTestNotification('fellowship'),
                        new Promise<never>((_, reject) => {
                          timeoutId = window.setTimeout(
                            () => reject(new Error('Test alert timed out after 10 seconds.')),
                            10_000
                          );
                        }),
                      ]);
                      flashFeedback(res.message, res.ok ? 'ok' : 'error');
                    } catch (err) {
                      const msg =
                        err instanceof Error && err.message
                          ? err.message
                          : typeof err === 'string'
                            ? err
                            : 'Unknown error.';
                      flashFeedback(`Test gathering alert failed: ${msg}`, 'error');
                    } finally {
                      if (timeoutId !== null) window.clearTimeout(timeoutId);
                      setTestGatheringBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#D9D1C2] bg-[#FAF8F3] hover:border-[#9A7418] text-xs font-medium text-[#1C1917] cursor-pointer disabled:opacity-60"
                >
                  {testGatheringBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9A7418]" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 text-[#9A7418]" />
                  )}
                  <span>Test Gathering</span>
                </button>
              </div>
            </>
          )}

          {tab === 'audio' && (
            <div className="space-y-4">
              {/* Spoken Verse Narration */}
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <ToggleRow
                  title="Bible Verse Narration"
                  description="Show Listen button with best available device voice."
                  checked={prefs.narrationEnabled}
                  onToggle={() =>
                    updateUserPreferences((p) => ({ narrationEnabled: !p.narrationEnabled }))
                  }
                />

                <div className="pt-2 border-t border-[#EAE2D3] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#575049]">Speech Speed</span>
                    <select
                      value={String(prefs.speechRate)}
                      onChange={(e) =>
                        updateUserPreferences(() => ({ speechRate: Number(e.target.value) }))
                      }
                      className="w-full min-h-[40px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-3 text-xs text-[#1C1917]"
                    >
                      {SPEED_OPTIONS.map((spd) => (
                        <option key={spd} value={String(spd)}>
                          {spd.toFixed(spd === 1 ? 1 : 2).replace(/\.00$/, '.0')}×
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#575049]">Preferred Voice</span>
                    <select
                      value={prefs.preferredVoiceURI}
                      onChange={(e) =>
                        updateUserPreferences(() => ({ preferredVoiceURI: e.target.value }))
                      }
                      className="w-full min-h-[40px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-3 text-xs text-[#1C1917]"
                    >
                      <option value="">Auto Best Natural Voice</option>
                      {voices.slice(0, 15).map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.label}
                          {v.isNeural ? ' ★' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Background Instrumental Music */}
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <ToggleRow
                  title="Background Instrumental Music"
                  description="Gentle looping piano & pad track (auto-starts on tap; mute anytime from the header pill)."
                  checked={prefs.musicEnabled}
                  onToggle={() => void toggleBackgroundMusic()}
                  icon={<Music2 className="w-4 h-4 text-[#9A7418]" />}
                />

                <label className="block space-y-1.5 pt-2 border-t border-[#EAE2D3]">
                  <div className="flex items-center justify-between text-xs text-[#575049]">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Volume2 className="w-3.5 h-3.5 text-[#9A7418]" />
                      Music Volume
                    </span>
                    <span className="tabular-nums font-medium text-[#1C1917]">
                      {Math.round(prefs.musicVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={Math.round(prefs.musicVolume * 100)}
                    onChange={(e) => setBackgroundMusicVolume(Number(e.target.value) / 100)}
                    className="w-full accent-[#D4AF37] cursor-pointer"
                  />
                </label>

                <div className="pt-2 border-t border-[#EAE2D3]">
                  <ToggleRow
                    title="Auto-Duck Music"
                    description="Quietly lower music during verse narration & notification chimes."
                    checked={prefs.autoDucking}
                    onToggle={() =>
                      updateUserPreferences((p) => ({ autoDucking: !p.autoDucking }))
                    }
                  />
                </div>
              </div>

              {/* Notification Sound Selection */}
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <div>
                  <h3 className="font-display text-sm tracking-[0.03em] text-[#1C1917]">
                    Notification Chimes
                  </h3>
                  <p className="text-[11px] text-[#6B6257]">
                    Pick gentle tones for each alert channel and tap play to preview.
                  </p>
                </div>

                <SoundPickerRow
                  label="Daily Scripture Alert"
                  selected={prefs.dailySound}
                  onSelect={(file) => handleSoundChange('daily', file)}
                  onPreview={() => playNotificationChime('daily', prefs.dailySound)}
                />

                <SoundPickerRow
                  label="Fellowship Schedule Alert"
                  selected={prefs.fellowshipSound}
                  onSelect={(file) => handleSoundChange('fellowship', file)}
                  onPreview={() => playNotificationChime('fellowship', prefs.fellowshipSound)}
                />
              </div>
            </div>
          )}

          {tab === 'reading' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3.5">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#1C1917]">Bible Font Size</p>
                  <div className="grid grid-cols-4 gap-2">
                    {FONT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleFontSizeChange(opt.id)}
                        className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          fontSize === opt.id
                            ? 'bg-[#1C1917] border-[#1C1917] text-[#EED486]'
                            : 'bg-[#FAF8F3] border-[#D9D1C2] text-[#1C1917] hover:border-[#9A7418]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#1C1917]">Line Spacing</p>
                  <div className="grid grid-cols-3 gap-2">
                    {SPACING_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateUserPreferences(() => ({ lineSpacing: opt.id }))
                        }
                        className={`min-h-[40px] rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                          prefs.lineSpacing === opt.id
                            ? 'bg-[#1C1917] border-[#1C1917] text-[#EED486]'
                            : 'bg-[#FAF8F3] border-[#D9D1C2] text-[#1C1917] hover:border-[#9A7418]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#1C1917]">Default Bible Translation</span>
                  <select
                    value={defaultVersion}
                    onChange={(e) => handleDefaultVersionChange(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-3 text-xs text-[#1C1917]"
                  >
                    {BIBLE_VERSIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.shortName} — {v.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <ToggleRow
                  title="Reduced Motion"
                  description="Minimize transitions and gentle animations throughout the app."
                  checked={prefs.reducedMotion}
                  onToggle={() =>
                    updateUserPreferences((p) => ({ reducedMotion: !p.reducedMotion }))
                  }
                />
                <div className="pt-2 border-t border-[#EAE2D3]">
                  <ToggleRow
                    title="Less Popups"
                    description="Suppress automatic daily welcome modal, tour prompts, and study tips."
                    checked={prefs.lessPopups}
                    onToggle={() =>
                      updateUserPreferences((p) => ({ lessPopups: !p.lessPopups }))
                    }
                  />
                </div>
                <div className="pt-2 border-t border-[#EAE2D3]">
                  <ToggleRow
                    title="Bible Quiz & Study Rewards"
                    description="Show the randomized Bible quiz, tokens, and study cards inside the Bible’s Grow tab (turn off for quiet study)."
                    checked={prefs.gamesEnabled}
                    onToggle={() =>
                      updateUserPreferences((p) => ({ gamesEnabled: !p.gamesEnabled }))
                    }
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    requestOpenAppTour();
                  }}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] hover:border-[#9A7418] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
                    <Compass className="w-4 h-4 text-[#9A7418]" />
                    <span>Replay Guided App Tour</span>
                  </span>
                  <span className="text-xs text-[#7F5E10] font-medium">Start</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetWelcomeAndTourTips();
                    flashFeedback('Daily welcome message and study tips have been reset.');
                  }}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] hover:border-[#9A7418] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
                    <RotateCcw className="w-4 h-4 text-[#9A7418]" />
                    <span>Reset Daily Welcome &amp; Tour Tips</span>
                  </span>
                  <span className="text-xs text-[#6B6257]">Reset</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'sync' && (
            <div className="space-y-4">
              <LinkGuestAccountCard
                user={authUser}
                onLinked={(linkedUser) => {
                  setAuthUser(linkedUser);
                  void flushPendingSyncQueue(
                    linkedUser.uid,
                    loadUserPreferences(),
                    loadFaithGrowthState()
                  ).then((res) => setQueueCount(res.remaining));
                  flashFeedback('Account linked! Your notes, highlights, and settings are backing up.');
                }}
                onManageAccount={() => {
                  onClose();
                  onOpenAccount();
                }}
              />

              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <ToggleRow
                  title="Automatic Background Updates"
                  description="Silently check, verify, and stage app updates in the background—never opening a browser."
                  checked={prefs.autoBackgroundUpdates}
                  onToggle={() =>
                    updateUserPreferences((p) => ({
                      autoBackgroundUpdates: !p.autoBackgroundUpdates,
                      autoUpdatePrompted: true,
                    }))
                  }
                />
                <div className="pt-2 border-t border-[#EAE2D3]">
                  <ToggleRow
                    title="Background Sync & Live Content"
                    description="Refresh approved testimonies and member sync queue when online."
                    checked={prefs.backgroundSync}
                    onToggle={() =>
                      updateUserPreferences((p) => ({ backgroundSync: !p.backgroundSync }))
                    }
                  />
                </div>
                <div className="pt-2 border-t border-[#EAE2D3]">
                  <ToggleRow
                    title="Wi-Fi-Only Background Audio"
                    description="Pause streaming instrumental music on cellular/data-saver networks."
                    checked={prefs.wifiOnlyAudio}
                    onToggle={() =>
                      updateUserPreferences((p) => ({ wifiOnlyAudio: !p.wifiOnlyAudio }))
                    }
                    icon={<Wifi className="w-4 h-4 text-[#9A7418]" />}
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm tracking-[0.03em] text-[#1C1917]">
                      Offline Sync Queue
                    </h3>
                    <p className="text-[11px] text-[#6B6257] mt-0.5">
                      Device: <span className="font-medium text-[#1C1917]">{deviceInfo.platformLabel}</span>
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap ${
                      queueCount > 0
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {queueCount > 0
                      ? `${queueCount} item${queueCount === 1 ? '' : 's'} waiting to sync`
                      : 'All backed up'}
                  </span>
                </div>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => void handleManualSyncNow()}
                    disabled={syncBusy}
                    className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#D4AF37]/55 bg-[#FBF7EC] hover:bg-[#F3E9CF] text-xs font-medium text-[#7F5E10] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {syncBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{syncBusy ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                )}
              </div>

              {/* Background Activity Status Card */}
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm tracking-[0.03em] text-[#1C1917] inline-flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-[#9A7418]" />
                      <span>Background Activity</span>
                    </h3>
                    <p className="text-[11px] text-[#6B6257] mt-0.5">
                      Last Live Sync:{' '}
                      <span className="font-medium text-[#1C1917] tabular-nums">
                        {formatLastSync(lastSyncAt)}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap ${
                      swState === 'native' || swState === 'active'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : swState === 'updating'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-[#F3EFE6] text-[#575049] border border-[#D9D1C2]'
                    }`}
                  >
                    {swState === 'native'
                      ? 'Native Alarms + Resume Sync'
                      : swState === 'active'
                        ? 'SW Active'
                        : swState === 'updating'
                          ? 'SW Updating'
                          : 'Online Sync Only'}
                  </span>
                </div>

                <div className="rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] p-3 flex items-start gap-2.5">
                  <BatteryCharging className="w-4 h-4 text-[#9A7418] shrink-0 mt-0.5" />
                  <div className="text-[11px] text-[#4A443D] leading-relaxed">
                    <p className="font-medium text-[#1C1917]">
                      Android Battery &amp; Doze Note
                    </p>
                    <p className="mt-0.5">
                      On Android phones (including Xiaomi MIUI/HyperOS, Samsung, TECNO, Infinix, and
                      Oppo/Realme), strict battery savers can delay background reminders or sync.
                      Setting this app to <strong>Autostart</strong> and{' '}
                      <strong>Unrestricted / No restrictions</strong> under Battery Settings keeps
                      your chimes on time.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleBackgroundCheckAndSync()}
                  disabled={bgCheckBusy}
                  className="w-full min-h-[40px] px-3.5 rounded-xl border border-[#D4AF37]/55 bg-[#FBF7EC] hover:bg-[#F3E9CF] text-xs font-medium text-[#7F5E10] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {bgCheckBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{bgCheckBusy ? 'Checking & Syncing...' : 'Check & Sync Now'}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <div>
                  <h3 className="font-display text-sm tracking-[0.03em] text-[#1C1917]">
                    Safe Cache Refresh
                  </h3>
                  <p className="text-[11px] text-[#6B6257] leading-relaxed mt-0.5">
                    Refreshes UI assets and images only. Never wipes your offline Bible chapters,
                    notes, highlights, streaks, rewards, or sign-in.
                  </p>
                </div>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleSafeRefreshCache()}
                    disabled={cacheBusy}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322D28] text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {cacheBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>{cacheBusy ? 'Refreshing Cache...' : 'Refresh App Cache Safely'}</span>
                  </button>
                  {!nativeApk && (
                    <button
                      type="button"
                      onClick={() => void handleSafeBundleRollback()}
                      disabled={cacheBusy}
                      className="w-full min-h-[38px] px-3.5 rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] hover:border-[#9A7418] text-[11px] font-medium text-[#575049] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#9A7418]" />
                      <span>Reset Stuck Update Worker (Last Good v{getLastGoodVersion()})</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Account & App Updates Footer Card (always accessible) */}
          <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccount();
              }}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] hover:border-[#9A7418] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
                {isAdmin ? (
                  <ShieldCheck className="w-4 h-4 text-[#9A7418]" />
                ) : (
                  <UserRound className="w-4 h-4 text-[#9A7418]" />
                )}
                <span>{isAdmin ? 'Admin Desk' : isSignedIn ? 'Fellowship Account' : 'Sign In / Create Account'}</span>
              </span>
              <span className="text-xs text-[#7F5E10] font-medium">Open</span>
            </button>

            <button
              type="button"
              onClick={onCheckUpdates}
              disabled={updateStatus === 'checking'}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] hover:border-[#9A7418] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1C1917]">
                <RefreshCw
                  className={`w-4 h-4 text-[#9A7418] ${updateStatus === 'checking' ? 'animate-spin' : ''}`}
                />
                <span>App Updates</span>
              </span>
              <span className="text-xs text-[#6B6257] tabular-nums">
                {updateStatus === 'checking'
                  ? 'Checking...'
                  : updateStatus === 'latest'
                    ? nativeApk
                      ? `v${CURRENT_APP_VERSION} · Up to date`
                      : 'Up to date'
                    : updateStatus === 'available' && latestVersion
                      ? `v${latestVersion} Ready`
                      : updateStatus === 'error'
                        ? 'Try again'
                        : nativeApk
                          ? `v${CURRENT_APP_VERSION} · Check`
                          : 'Check'}
              </span>
            </button>

            {updateStatus === 'available' && (
              nativeApk && updateDownloadUrl ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={apkInstalling}
                    onClick={async () => {
                      if (apkInstalling) return;
                      setApkInstalling(true);
                      setApkProgress({
                        phase: 'connecting',
                        percent: 0,
                        version: latestVersion ?? '',
                      });
                      const res = await installNativeApkUpdate(
                        updateDownloadUrl,
                        latestVersion,
                        (ev) => setApkProgress(ev)
                      );
                      setApkInstalling(false);
                      flashFeedback(res.message, res.ok ? 'ok' : 'error');
                      if (res.fallbackToBrowser) {
                        const a = document.createElement('a');
                        a.href = updateDownloadUrl;
                        a.target = '_blank';
                        a.rel = 'noopener noreferrer';
                        a.download = 'GA-Fellowship.apk';
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                      }
                    }}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322D28] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-75 tabular-nums"
                  >
                    {apkInstalling ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <HardDriveDownload className="w-4 h-4" />
                    )}
                    <span>
                      {apkInstalling
                        ? apkProgress?.phase === 'installing'
                          ? 'Opening Android Installer...'
                          : apkProgress && apkProgress.percent > 0
                            ? `Downloading Update (${apkProgress.percent}%)`
                            : 'Preparing Update...'
                        : `Install Update${latestVersion ? ` (v${latestVersion})` : ''} · No Uninstall Needed`}
                    </span>
                  </button>
                  {apkInstalling && apkProgress && (
                    <div className="h-1.5 w-full rounded-full bg-[#E4DAC6] overflow-hidden">
                      <div
                        className="h-full bg-[#B08A24] transition-all duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, apkProgress.percent || 0))}%` }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void forceApplyWebUpdate()}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#1C1917] text-[#EED486] hover:bg-[#322D28] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Apply Update Now</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onToggle,
  icon,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#1C1917] inline-flex items-center gap-1.5">
          {icon}
          <span>{title}</span>
        </p>
        <p className="text-[11px] text-[#6B6257] leading-relaxed mt-0.5">{description}</p>
      </div>
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
          checked ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 rounded-full shadow-xs transition-transform ${
            checked ? 'translate-x-5.5 bg-[#EED486]' : 'translate-x-1 bg-white'
          }`}
        />
      </span>
    </button>
  );
}

function SoundPickerRow({
  label,
  selected,
  onSelect,
  onPreview,
}: {
  label: string;
  selected: NotificationSoundFile;
  onSelect: (file: NotificationSoundFile) => void;
  onPreview: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE2D3]">
      <span className="text-xs font-medium text-[#1C1917]">{label}</span>
      <div className="flex items-center gap-1.5">
        <select
          aria-label={label}
          value={selected}
          onChange={(e) => onSelect(e.target.value as NotificationSoundFile)}
          className="min-h-[36px] rounded-lg border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs text-[#1C1917] cursor-pointer"
        >
          {NOTIFICATION_SOUND_OPTIONS.map((opt) => (
            <option key={opt.file} value={opt.file}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onPreview}
          aria-label={`Preview ${label} sound`}
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#D9D1C2] bg-[#FAF8F3] text-[#7F5E10] hover:border-[#9A7418] cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
        </button>
      </div>
    </div>
  );
}
