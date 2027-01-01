import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  ShieldAlert,
  Volume2,
  X,
} from 'lucide-react';
import {
  applyNotificationPrefs,
  formatTime12Hour,
  getActiveNotificationChannelId,
  isNativeNotificationPlatform,
  loadNotificationPrefs,
  saveNotificationPrefs,
  sendTestNotification,
  subscribeNotificationPrefsChange,
  type NotificationPrefs,
} from '../utils/fellowshipNotifications';
import {
  getDndStatus,
  isDndBypassSupportedPlatform,
  openDndAccessSettings,
  openNotificationChannelSettings,
  type DndStatus,
} from '../utils/dndBypass';
import {
  loadUserPreferences,
  subscribeUserPreferences,
  updateUserPreferences,
  type UserPreferences,
} from '../utils/userPreferences';

const PRESET_TIMES = [
  { label: '6 AM', value: '06:00' },
  { label: '7 AM', value: '07:00' },
  { label: '8 AM', value: '08:00' },
  { label: '12 PM', value: '12:00' },
  { label: '7 PM', value: '19:00' },
];

function shiftMinutes(hhmm: string, deltaMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const base = (Number.isFinite(h) ? h : 7) * 60 + (Number.isFinite(m) ? m : 0);
  const wrapped = ((base + deltaMinutes) % 1440 + 1440) % 1440;
  const nextH = Math.floor(wrapped / 60);
  const nextM = wrapped % 60;
  return `${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}`;
}

export function NotificationSettingsCard() {
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(() => loadUserPreferences());
  const [dndStatus, setDndStatus] = useState<DndStatus | null>(null);
  const [dndBusy, setDndBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [toastPreview, setToastPreview] = useState<{ title: string; body: string } | null>(null);
  const timeDebounceRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prefsRef = useRef<NotificationPrefs>(prefs);
  prefsRef.current = prefs;
  const native = isNativeNotificationPlatform();
  const androidNative = isDndBypassSupportedPlatform();
  const prevDndGrantedRef = useRef<boolean | null>(null);

  const refreshDndStatus = useCallback(async (resyncIfNewlyGranted = false) => {
    if (!androidNative) return;
    const chId = await getActiveNotificationChannelId('daily');
    const nextStatus = await getDndStatus(chId);
    const wasGranted = prevDndGrantedRef.current;
    prevDndGrantedRef.current = nextStatus.granted;
    setDndStatus(nextStatus);
    if (
      resyncIfNewlyGranted &&
      wasGranted === false &&
      nextStatus.granted &&
      loadUserPreferences().bypassDndEnabled
    ) {
      const current = loadNotificationPrefs();
      if (
        current.dailyVerseEnabled ||
        current.gatheringReminderEnabled ||
        current.streakReminderEnabled
      ) {
        void applyNotificationPrefs(current, false);
      }
      setStatus({
        ok: true,
        text: 'Do Not Disturb access enabled! Priority pop-up alerts are now active.',
      });
    }
  }, [androidNative]);

  useEffect(() => {
    return subscribeNotificationPrefsChange((updated) => {
      setPrefs(updated);
    });
  }, []);

  useEffect(() => {
    return subscribeUserPreferences((updated) => {
      setUserPrefs(updated);
    });
  }, []);

  useEffect(() => {
    if (!androidNative) return;
    void refreshDndStatus(false);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshDndStatus(true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [androidNative, refreshDndStatus]);

  useEffect(() => {
    return () => {
      if (timeDebounceRef.current !== null) {
        window.clearTimeout(timeDebounceRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handlePriorityToggle = async (key: 'bypassDndEnabled' | 'ringInSilentMode') => {
    const nextValue = !userPrefs[key];
    const updated = updateUserPreferences(() => ({ [key]: nextValue }));
    setUserPrefs(updated);
    setStatus(null);
    const current = prefsRef.current;
    const anyOn =
      current.dailyVerseEnabled ||
      current.gatheringReminderEnabled ||
      current.streakReminderEnabled;
    if (anyOn) {
      setSyncing(true);
      try {
        await applyNotificationPrefs(current, false);
      } catch {
        setStatus({
          ok: false,
          text: 'Preference saved, but could not refresh scheduled alerts right now.',
        });
      } finally {
        setSyncing(false);
      }
    }
    if (androidNative) {
      await refreshDndStatus(false);
    }
    if (key === 'bypassDndEnabled' && nextValue) {
      if (dndStatus?.pluginAvailable && !dndStatus.granted) {
        setStatus({
          ok: false,
          text: 'Tap "Allow DND Bypass" below to approve Do Not Disturb access in Android Settings.',
        });
      } else if (dndStatus?.granted) {
        setStatus({
          ok: true,
          text: 'Priority alerts will now break through Do Not Disturb.',
        });
      } else if (dndStatus && !dndStatus.pluginAvailable) {
        setStatus({
          ok: true,
          text: 'Heads-up pop-up priority enabled. Install the latest APK update to unlock direct DND bypass.',
        });
      }
    } else if (key === 'ringInSilentMode' && nextValue) {
      setStatus({
        ok: true,
        text: 'Alerts will use the alarm audio channel so they can chime in Silent or Vibrate mode.',
      });
    }
  };

  const handleOpenDndSettings = async () => {
    setDndBusy(true);
    setStatus(null);
    try {
      const res = await openDndAccessSettings();
      if (!res.ok && res.message) {
        setStatus({ ok: false, text: res.message });
      }
    } finally {
      setDndBusy(false);
    }
  };

  const handleOpenChannelSettings = async () => {
    setDndBusy(true);
    setStatus(null);
    try {
      const channelId = await getActiveNotificationChannelId('daily');
      const res = await openNotificationChannelSettings(channelId);
      if (!res.ok && res.message) {
        setStatus({ ok: false, text: res.message });
      }
    } finally {
      setDndBusy(false);
    }
  };

  const commitPrefs = async (next: NotificationPrefs, requestPermission = true) => {
    setSyncing(true);
    setStatus(null);
    try {
      const result = await applyNotificationPrefs(next, requestPermission);
      if (!result.ok) {
        setPrefs(loadNotificationPrefs());
      }
      setStatus({ ok: result.ok, text: result.message });
    } catch {
      setPrefs(loadNotificationPrefs());
      setStatus({
        ok: false,
        text: 'Could not update reminders right now. Please try again.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleToggle = (key: 'dailyVerseEnabled' | 'gatheringReminderEnabled') => {
    const nextEnabled = !prefsRef.current[key];
    const otherEnabled =
      key === 'dailyVerseEnabled'
        ? prefsRef.current.gatheringReminderEnabled
        : prefsRef.current.dailyVerseEnabled;
    const anyOn = nextEnabled || otherEnabled;

    const next: NotificationPrefs = {
      ...prefsRef.current,
      [key]: nextEnabled,
      // Quietly maintain inactivity reminder when notifications are active without showing a separate switch
      streakReminderEnabled: anyOn,
    };
    setPrefs(next);
    void commitPrefs(next, true);
  };

  const handleTimeChange = (newTime: string, immediate = false) => {
    const validTime = /^\d{2}:\d{2}$/.test(newTime) ? newTime : '07:00';
    const next: NotificationPrefs = {
      ...prefsRef.current,
      dailyVerseTime: validTime,
    };
    setPrefs(next);

    if (timeDebounceRef.current !== null) {
      window.clearTimeout(timeDebounceRef.current);
    }

    const applyTime = () => {
      if (next.dailyVerseEnabled) {
        void commitPrefs(next, false);
      } else {
        const existing = loadNotificationPrefs();
        saveNotificationPrefs({ ...existing, dailyVerseTime: validTime });
        setStatus({
          ok: true,
          text: `Daily time set to ${formatTime12Hour(validTime)}.`,
        });
      }
    };

    if (immediate) {
      applyTime();
    } else {
      timeDebounceRef.current = window.setTimeout(applyTime, 350);
    }
  };

  const lastTestTapRef = useRef<number>(0);

  const handleTest = async (kind: 'daily' | 'fellowship' = 'daily') => {
    const nowMs = Date.now();
    if (testing || nowMs - lastTestTapRef.current < 900) return;
    lastTestTapRef.current = nowMs;
    setTesting(true);
    setStatus(null);
    let timeoutId: number | null = null;
    try {
      const result = await Promise.race([
        sendTestNotification(kind),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error('Test alert timed out after 10 seconds.')),
            10_000
          );
        }),
      ]);
      setStatus({ ok: result.ok, text: result.message });
      if (result.previewTitle && result.previewBody) {
        setToastPreview({ title: result.previewTitle, body: result.previewBody });
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => setToastPreview(null), 5000);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : typeof err === 'string'
            ? err
            : 'Unknown notification error.';
      setStatus({
        ok: false,
        text: `Test alert failed: ${msg}`,
      });
    } finally {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      setTesting(false);
    }
  };

  const active = prefs.dailyVerseEnabled || prefs.gatheringReminderEnabled;

  return (
    <section
      aria-label="Notification Settings"
      className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 sm:p-5 space-y-4 shadow-[0_4px_14px_rgba(28,25,23,0.04)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              active
                ? 'bg-[#1C1917] border-[#D4AF37]/60 text-[#EED486]'
                : 'bg-[#F3EFE6] border-[#E4DAC6] text-[#8A6510]'
            }`}
          >
            {syncing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : active ? (
              <BellRing className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base tracking-[0.03em] text-[#1C1917]">
              Notifications
            </h3>
            <p className="text-xs text-[#6B6257] leading-relaxed">
              {native
                ? 'Runs silently on your phone even when closed.'
                : 'Manage Daily Scripture and fellowship alerts.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing}
          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#D9D1C2] bg-white text-xs font-medium text-[#1C1917] hover:border-[#9A7418] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 shrink-0"
        >
          {testing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Bell className="w-3.5 h-3.5 text-[#9A7418]" />
          )}
          <span>Test</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {/* Daily Scripture Toggle + Effortless Time Selector */}
        <div className="rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] overflow-hidden">
          <button
            type="button"
            role="switch"
            aria-checked={prefs.dailyVerseEnabled}
            onClick={() => handleToggle('dailyVerseEnabled')}
            className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#1C1917]">Daily Scripture</p>
              <p className="text-[11px] text-[#6B6257] tabular-nums">
                {prefs.dailyVerseEnabled
                  ? `Scheduled daily at ${formatTime12Hour(prefs.dailyVerseTime)}`
                  : 'Off · Tap to receive daily verses'}
              </p>
            </div>
            <span
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shrink-0 ${
                prefs.dailyVerseEnabled ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full shadow-xs transition-transform ${
                  prefs.dailyVerseEnabled
                    ? 'translate-x-6 bg-[#EED486]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </span>
          </button>

          {/* Easy Time Picker: -15m / Clock / +15m + Preset Chips */}
          <div className="border-t border-[#E7DEC9] bg-[#FDFBF5] px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575049]">
                <Clock className="w-3.5 h-3.5 text-[#9A7418]" />
                <span>Daily Time</span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="15 minutes earlier"
                  onClick={() => handleTimeChange(shiftMinutes(prefs.dailyVerseTime, -15), true)}
                  className="w-9 h-9 rounded-lg border border-[#CFC5B2] bg-white flex items-center justify-center text-[#1C1917] hover:border-[#9A7418] active:scale-[0.96] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="time"
                  aria-label="Daily Scripture reminder time"
                  value={prefs.dailyVerseTime}
                  onChange={(e) => handleTimeChange(e.target.value, false)}
                  className="min-h-[38px] rounded-lg border border-[#CFC5B2] bg-white px-2.5 py-1 text-sm font-semibold text-[#1C1917] tabular-nums focus:outline-none focus:border-[#9A7418] cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="15 minutes later"
                  onClick={() => handleTimeChange(shiftMinutes(prefs.dailyVerseTime, 15), true)}
                  className="w-9 h-9 rounded-lg border border-[#CFC5B2] bg-white flex items-center justify-center text-[#1C1917] hover:border-[#9A7418] active:scale-[0.96] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_TIMES.map((preset) => {
                const selected = prefs.dailyVerseTime === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => handleTimeChange(preset.value, true)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium tabular-nums transition-all active:scale-[0.96] cursor-pointer ${
                      selected
                        ? 'bg-[#1C1917] text-[#EED486] border border-[#1C1917]'
                        : 'bg-white text-[#575049] border border-[#DDD4C1] hover:border-[#9A7418]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 30-Minute Fellowship Gathering Reminder */}
        <button
          type="button"
          role="switch"
          aria-checked={prefs.gatheringReminderEnabled}
          onClick={() => handleToggle('gatheringReminderEnabled')}
          className="w-full min-h-[56px] rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1C1917]">Fellowship in 30 Mins</p>
            <p className="text-[11px] text-[#6B6257]">
              Alert 30 minutes before Mon, Tue, Wed, Fri &amp; Sat nights
            </p>
          </div>
          <span
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shrink-0 ${
              prefs.gatheringReminderEnabled ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full shadow-xs transition-transform ${
                prefs.gatheringReminderEnabled
                  ? 'translate-x-6 bg-[#EED486]'
                  : 'translate-x-1 bg-white'
              }`}
            />
          </span>
        </button>

        {/* Android-only Do Not Disturb & Silent Mode Priority Alerts */}
        {androidNative && (
          <div className="rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] overflow-hidden">
            <div className="px-4 py-3 flex items-start justify-between gap-2.5 border-b border-[#E7DEC9] bg-[#FDFBF5]">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#1C1917] text-[#EED486] flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1917]">Do Not Disturb &amp; Silent Mode</p>
                  <p className="text-[11px] text-[#6B6257] leading-relaxed">
                    Let priority alerts pop up over DND or chime like an alarm in silent mode.
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.06em] shrink-0 whitespace-nowrap border ${
                  dndStatus?.granted
                    ? 'bg-[#ECFDF5] border-[#BBF7D0] text-[#166534]'
                    : dndStatus && !dndStatus.pluginAvailable
                      ? 'bg-[#F3EFE6] border-[#DDD4C1] text-[#6B6257]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                }`}
              >
                {dndStatus?.granted
                  ? 'Allowed'
                  : dndStatus && !dndStatus.pluginAvailable
                    ? 'Update App'
                    : 'Needs Access'}
              </span>
            </div>

            <div className="divide-y divide-[#E7DEC9]">
              <button
                type="button"
                role="switch"
                aria-checked={userPrefs.bypassDndEnabled}
                onClick={() => void handlePriorityToggle('bypassDndEnabled')}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1917]">Pop-up Over Do Not Disturb</p>
                  <p className="text-[11px] text-[#6B6257]">
                    Uses a high-priority banner channel that can override DND
                  </p>
                </div>
                <span
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shrink-0 ${
                    userPrefs.bypassDndEnabled ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full shadow-xs transition-transform ${
                      userPrefs.bypassDndEnabled
                        ? 'translate-x-6 bg-[#EED486]'
                        : 'translate-x-1 bg-white'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={userPrefs.ringInSilentMode}
                onClick={() => void handlePriorityToggle('ringInSilentMode')}
                className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
              >
                <div className="min-w-0 flex items-start gap-2">
                  <Volume2 className="w-4 h-4 text-[#9A7418] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1C1917]">Chime in Silent Mode</p>
                    <p className="text-[11px] text-[#6B6257]">
                      Plays via the alarm stream even when ringer is silent or vibrate
                    </p>
                  </div>
                </div>
                <span
                  className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shrink-0 ${
                    userPrefs.ringInSilentMode ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full shadow-xs transition-transform ${
                      userPrefs.ringInSilentMode
                        ? 'translate-x-6 bg-[#EED486]'
                        : 'translate-x-1 bg-white'
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="border-t border-[#E7DEC9] bg-[#FDFBF5] px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={dndBusy}
                  onClick={() => void handleOpenDndSettings()}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#1C1917] text-[#EED486] hover:bg-[#322D28] text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {dndBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  <span>{dndStatus?.granted ? 'Manage DND Access' : 'Allow DND Bypass'}</span>
                </button>
                <button
                  type="button"
                  disabled={dndBusy}
                  onClick={() => void handleOpenChannelSettings()}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#D9D1C2] bg-white hover:border-[#9A7418] text-xs font-medium text-[#1C1917] cursor-pointer disabled:opacity-60"
                >
                  <BellRing className="w-3.5 h-3.5 text-[#9A7418]" />
                  <span>Channel Settings</span>
                </button>
              </div>
              <p className="text-[11px] text-[#6B6257] leading-relaxed">
                {dndStatus && !dndStatus.pluginAvailable
                  ? 'Rebuild & install the latest Android APK to unlock the direct Do Not Disturb Access toggle.'
                  : 'Android requires one-time approval in Settings before any app can break through Do Not Disturb.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {toastPreview && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl bg-[#0D0B07] border border-[#D4AF37]/55 text-[#FAF5E9] px-3.5 py-3 shadow-lg flex items-start gap-2.5"
        >
          <span className="w-8 h-8 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/50 flex items-center justify-center shrink-0 mt-0.5">
            <BellRing className="w-4 h-4 text-[#EED486]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#EED486] truncate">{toastPreview.title}</p>
            <p className="mt-0.5 text-xs text-[#EAE2D3] leading-relaxed">{toastPreview.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastPreview(null)}
            aria-label="Dismiss notification preview"
            className="p-1 text-[#B9B09E] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {status && (
        <p
          role={status.ok ? 'status' : 'alert'}
          className={`flex items-start gap-1.5 text-xs leading-relaxed ${
            status.ok ? 'text-[#166534]' : 'text-[#9A3412]'
          }`}
        >
          {status.ok && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
          <span>{status.text}</span>
        </p>
      )}
    </section>
  );
}
