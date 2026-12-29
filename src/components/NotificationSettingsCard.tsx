import { useState } from 'react';
import { Bell, BellRing, Check, Clock, Loader2 } from 'lucide-react';
import {
  applyNotificationPrefs,
  isNativeNotificationPlatform,
  loadNotificationPrefs,
  sendTestNotification,
  type NotificationPrefs,
} from '../utils/fellowshipNotifications';

export function NotificationSettingsCard() {
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const native = isNativeNotificationPlatform();

  const updatePrefs = async (next: NotificationPrefs) => {
    setPrefs(next);
    setBusy(true);
    setStatus(null);
    const result = await applyNotificationPrefs(next, true);
    if (!result.ok && result.permission === 'denied') {
      setPrefs(loadNotificationPrefs());
    }
    setStatus({ ok: result.ok, text: result.message });
    setBusy(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    const result = await sendTestNotification();
    setStatus({ ok: result.ok, text: result.message });
    setTesting(false);
  };

  const active = prefs.dailyVerseEnabled || prefs.gatheringReminderEnabled;

  return (
    <section
      aria-label="Phone notifications and reminders"
      className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${
              active
                ? 'bg-[#1C1917] border-[#D4AF37]/60 text-[#EED486]'
                : 'bg-[#F3EFE6] border-[#E4DAC6] text-[#8A6510]'
            }`}
          >
            {active ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-base tracking-[0.03em] text-[#1C1917]">
              Reminders &amp; Alerts
            </h3>
            <p className="text-xs text-[#6B6257] leading-relaxed">
              {native
                ? 'Get phone notifications even when the app is closed.'
                : 'Turn on alerts for daily scripture and upcoming fellowship nights.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleTest()}
          disabled={testing || busy}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-[#D9D1C2] text-xs font-medium text-[#1C1917] hover:border-[#9A7418] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 shrink-0"
        >
          {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5 text-[#9A7418]" />}
          <span>Test Alert</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {/* Toggle 1: Daily Scripture Upload */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1C1917]">Daily Scripture</p>
            <p className="text-[11px] text-[#6B6257]">Notify me each morning with the new verse</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {prefs.dailyVerseEnabled && (
              <label className="inline-flex items-center gap-1 text-[11px] text-[#575049]">
                <Clock className="w-3.5 h-3.5 text-[#9A7418]" />
                <span className="sr-only">Daily verse reminder time</span>
                <input
                  type="time"
                  value={prefs.dailyVerseTime}
                  disabled={busy}
                  onChange={(e) =>
                    void updatePrefs({ ...prefs, dailyVerseTime: e.target.value || '07:00' })
                  }
                  className="rounded-lg border border-[#D5CCBC] bg-white px-2 py-1 text-xs text-[#1C1917] tabular-nums"
                />
              </label>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={prefs.dailyVerseEnabled}
              disabled={busy}
              onClick={() =>
                void updatePrefs({ ...prefs, dailyVerseEnabled: !prefs.dailyVerseEnabled })
              }
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                prefs.dailyVerseEnabled ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform ${
                  prefs.dailyVerseEnabled
                    ? 'translate-x-6 bg-[#EED486]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Toggle 2: 30-Minute Fellowship Gathering Reminder */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#1C1917]">Fellowship in 30 Mins</p>
            <p className="text-[11px] text-[#6B6257]">
              Alert me 30 minutes before Mon, Tue, Wed, Fri &amp; Sat nights
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.gatheringReminderEnabled}
            disabled={busy}
            onClick={() =>
              void updatePrefs({
                ...prefs,
                gatheringReminderEnabled: !prefs.gatheringReminderEnabled,
              })
            }
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 shrink-0 ${
              prefs.gatheringReminderEnabled ? 'bg-[#1C1917]' : 'bg-[#D6CEBE]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full transition-transform ${
                prefs.gatheringReminderEnabled
                  ? 'translate-x-6 bg-[#EED486]'
                  : 'translate-x-1 bg-white'
              }`}
            />
          </button>
        </div>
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
