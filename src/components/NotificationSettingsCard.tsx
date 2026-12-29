import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Check, Clock, Flame, Loader2 } from 'lucide-react';
import {
  applyNotificationPrefs,
  formatTime12Hour,
  isNativeNotificationPlatform,
  loadNotificationPrefs,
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

export function NotificationSettingsCard() {
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const timeDebounceRef = useRef<number | null>(null);
  const prefsRef = useRef<NotificationPrefs>(prefs);
  prefsRef.current = prefs;
  const native = isNativeNotificationPlatform();

  // Stay live-synced if permission bar or first-launch prompt turns reminders on automatically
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
    };
  }, []);

  const commitPrefs = async (next: NotificationPrefs, requestPermission = true) => {
    setSyncing(true);
    setStatus(null);
    const result = await applyNotificationPrefs(next, requestPermission);
    if (!result.ok && result.permission === 'denied') {
      setPrefs(loadNotificationPrefs());
    }
    setStatus({ ok: result.ok, text: result.message });
    setSyncing(false);
  };

  // Optimistic instant toggle so switches feel snappy and responsive on every phone
  const handleToggle = (key: 'dailyVerseEnabled' | 'gatheringReminderEnabled' | 'streakReminderEnabled') => {
    const next: NotificationPrefs = {
      ...prefsRef.current,
      [key]: !prefsRef.current[key],
    };
    setPrefs(next);
    void commitPrefs(next, true);
  };

  // Never disable or block the time input while typing/spinning the clock on Android/iOS!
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
        // Save the chosen time quietly so it's ready as soon as Daily Scripture is toggled on
        try {
          const existing = loadNotificationPrefs();
          const saved = { ...existing, dailyVerseTime: validTime };
          window.localStorage.setItem('ga_notification_prefs_v1', JSON.stringify(saved));
          setStatus({
            ok: true,
            text: `Daily time saved as ${formatTime12Hour(validTime)}. Switch Daily Scripture on whenever you're ready.`,
          });
        } catch {
          // ignore
        }
      }
    };

    if (immediate) {
      applyTime();
    } else {
      timeDebounceRef.current = window.setTimeout(applyTime, 450);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    const result = await sendTestNotification();
    setStatus({ ok: result.ok, text: result.message });
    setTesting(false);
  };

  const active =
    prefs.dailyVerseEnabled || prefs.gatheringReminderEnabled || prefs.streakReminderEnabled;

  return (
    <section
      aria-label="Phone notifications and reminders"
      className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-5 space-y-4 shadow-[0_6px_18px_rgba(28,25,23,0.04)]"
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
              Reminders &amp; Alerts
            </h3>
            <p className="text-xs text-[#6B6257] leading-relaxed">
              {native
                ? 'Works even when the app is closed. Tap any row to toggle.'
                : 'Stay on track with daily verses, fellowship nights, and your streak.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl border border-[#D9D1C2] bg-white text-xs font-medium text-[#1C1917] hover:border-[#9A7418] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 shrink-0"
        >
          {testing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Bell className="w-3.5 h-3.5 text-[#9A7418]" />
          )}
          <span>Test Alert</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {/* Toggle 1: Daily Scripture + Always-Editable Time Picker */}
        <div className="rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] overflow-hidden">
          <button
            type="button"
            role="switch"
            aria-checked={prefs.dailyVerseEnabled}
            onClick={() => handleToggle('dailyVerseEnabled')}
            className="w-full min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#1C1917]">Daily Scripture</p>
              <p className="text-[11px] text-[#6B6257] tabular-nums">
                {prefs.dailyVerseEnabled
                  ? `Scheduled daily at ${formatTime12Hour(prefs.dailyVerseTime)}`
                  : 'Notify me each morning with the new verse'}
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

          {/* Always visible time controls so anyone can change the time effortlessly */}
          <div className="border-t border-[#E7DEC9] bg-[#FDFBF5] px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#575049]">
                <Clock className="w-3.5 h-3.5 text-[#9A7418]" />
                <span>Reminder Time</span>
              </span>
              <input
                type="time"
                aria-label="Daily Scripture reminder time"
                value={prefs.dailyVerseTime}
                onChange={(e) => handleTimeChange(e.target.value, false)}
                className="min-h-[40px] rounded-lg border border-[#CFC5B2] bg-white px-3 py-1.5 text-sm font-medium text-[#1C1917] tabular-nums focus:outline-none focus:border-[#9A7418] focus:ring-2 focus:ring-[#D4AF37]/25 cursor-pointer"
              />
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

        {/* Toggle 2: 30-Minute Fellowship Gathering Reminder */}
        <button
          type="button"
          role="switch"
          aria-checked={prefs.gatheringReminderEnabled}
          onClick={() => handleToggle('gatheringReminderEnabled')}
          className="w-full min-h-[58px] rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1C1917]">Fellowship in 30 Mins</p>
            <p className="text-[11px] text-[#6B6257]">
              Alert me 30 minutes before Mon, Tue, Wed, Fri &amp; Sat nights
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

        {/* Toggle 3: 20-Hour Streak Saver Reminder */}
        <button
          type="button"
          role="switch"
          aria-checked={prefs.streakReminderEnabled}
          onClick={() => handleToggle('streakReminderEnabled')}
          className="w-full min-h-[58px] rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F3ECDC] active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Flame className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#1C1917]">Streak Saver (20 hrs)</p>
              <p className="text-[11px] text-[#6B6257]">
                Gentle nudge if I haven’t read or visited in 20 hours
              </p>
            </div>
          </div>
          <span
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors shrink-0 ${
              prefs.streakReminderEnabled ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full shadow-xs transition-transform ${
                prefs.streakReminderEnabled
                  ? 'translate-x-6 bg-[#EED486]'
                  : 'translate-x-1 bg-white'
              }`}
            />
          </span>
        </button>
      </div>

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
