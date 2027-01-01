import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Check, Clock, Loader2, Minus, Plus, X } from 'lucide-react';
import {
  applyNotificationPrefs,
  formatTime12Hour,
  isNativeNotificationPlatform,
  loadNotificationPrefs,
  saveNotificationPrefs,
  sendTestNotification,
  subscribeNotificationPrefsChange,
  type NotificationPrefs,
} from '../utils/fellowshipNotifications';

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
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [toastPreview, setToastPreview] = useState<{ title: string; body: string } | null>(null);
  const timeDebounceRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prefsRef = useRef<NotificationPrefs>(prefs);
  prefsRef.current = prefs;
  const native = isNativeNotificationPlatform();

  useEffect(() => {
    return subscribeNotificationPrefsChange((updated) => {
      setPrefs(updated);
    });
  }, []);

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
