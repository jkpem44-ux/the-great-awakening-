import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarCheck, CalendarPlus, ChevronDown, ExternalLink, QrCode } from 'lucide-react';
import { FellowshipInviteModal } from './FellowshipInviteModal';
import {
  FELLOWSHIP_META,
  FELLOWSHIP_SCHEDULE,
  FELLOWSHIP_STRUCTURE_INTRO,
} from '../data/fellowshipData';
import {
  buildAddAllGoogleUrl,
  buildAppleCalendarUrl,
  buildGoogleCalendarUrl,
  buildSubscribeAllAppleUrl,
  isAndroidDevice,
  isAppleDevice,
} from '../utils/calendar';
import {
  getLocalScheduleDisplay,
  getNextFellowshipStatus,
  getVisitorTimezoneShort,
  isVisitorInEastAfricaTime,
} from '../utils/timezone';
import {
  cancelAllFiveDaysReminders,
  getFiveDayScheduleStatus,
  isNativeNotificationPlatform,
  scheduleAllFiveDaysLocally,
} from '../utils/fellowshipNotifications';
import { OPEN_SETTINGS_EVENT } from './AppSettingsModal';

type ScheduleFilter = 'all' | 'revival' | 'fasting' | 'clinic';

const FILTER_OPTIONS: { id: ScheduleFilter; label: string }[] = [
  { id: 'all', label: 'All Nights' },
  { id: 'revival', label: 'Revival' },
  { id: 'fasting', label: 'Fasting & Revival' },
  { id: 'clinic', label: 'Prayer Clinic' },
];

export function ScheduleSection() {
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const [now, setNow] = useState<Date>(() => new Date());
  const [inviteOpen, setInviteOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fiveDayBusy, setFiveDayBusy] = useState(false);
  const [fiveDayStatus, setFiveDayStatus] = useState(() => getFiveDayScheduleStatus());
  const [fiveDayFeedback, setFiveDayFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const isNativeApk = useMemo(() => isNativeNotificationPlatform(), []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleItems = useMemo(() => {
    if (filter === 'all') return FELLOWSHIP_SCHEDULE;
    return FELLOWSHIP_SCHEDULE.filter((item) => item.category === filter);
  }, [filter]);

  const nextStatus = useMemo(
    () => getNextFellowshipStatus(FELLOWSHIP_SCHEDULE, now),
    [now]
  );

  const isVisitorEAT = useMemo(() => isVisitorInEastAfricaTime(now), [now]);
  const visitorTz = useMemo(() => getVisitorTimezoneShort(now), [now]);
  const isApple = useMemo(() => isAppleDevice(), []);
  const isAndroid = useMemo(() => isAndroidDevice(), []);

  // Recompute start date when `now` advances so recurring event starts on the next valid night
  const addAllGoogleUrl = useMemo(() => buildAddAllGoogleUrl(isAndroid), [isAndroid, now]);
  const subscribeAllAppleUrl = useMemo(() => buildSubscribeAllAppleUrl(), []);

  const primaryAllUrl = isApple ? subscribeAllAppleUrl : addAllGoogleUrl;
  const primaryOpensSameTab = isApple || isAndroid;
  const secondaryAllUrl = isApple ? addAllGoogleUrl : subscribeAllAppleUrl;
  const secondaryOpensSameTab = !isApple; // webcal:// stays in same tab to launch native app
  const secondaryAllLabel = isApple
    ? 'Add all 5 nights to Google Calendar'
    : 'Apple / Outlook Calendar';

  return (
    <section
      id="schedule"
      className="bg-[#0B0A08] text-[#F4EFE6] py-10 md:py-14 border-y border-[#D4AF37]/20 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Compact heading, next fellowship & calendar actions */}
          <div className="lg:col-span-5">
            <p className="text-xs tracking-[0.14em] text-[#D4AF37]">
              Weekly Rhythm · {FELLOWSHIP_META.meetingDaysShort}
            </p>
            <h2 className="mt-2 font-display text-[clamp(1.35rem,3vw,1.875rem)] tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
              Structure of How We Do Things
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#D2C9B8] line-clamp-3">
              {FELLOWSHIP_STRUCTURE_INTRO}
            </p>

            {/* Live Next Fellowship Indicator */}
            {nextStatus && (
              <div className="mt-4 p-3.5 bg-[#14120E] border border-[#D4AF37]/30">
                <div className="flex items-center gap-2 text-[11px] tracking-[0.14em] uppercase text-[#D4AF37]">
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      nextStatus.state === 'live'
                        ? 'bg-[#EED486] animate-pulse'
                        : 'bg-[#D4AF37]'
                    }`}
                  />
                  {nextStatus.state === 'live'
                    ? 'Fellowship Live Now'
                    : nextStatus.state === 'today'
                      ? 'Next Fellowship · Today'
                      : 'Next Fellowship'}
                </div>
                <p className="mt-1 font-display text-base tracking-[0.03em] text-[#FAF5E9]">
                  {nextStatus.headline}
                </p>
                <p className="mt-0.5 text-xs text-[#BFB5A3] tabular-nums">
                  {nextStatus.countdown}
                  {!nextStatus.display.isVisitorInEAT && (
                    <span className="text-[#9E9484]"> · 9:30 PM – 10:30 PM EAT</span>
                  )}
                </p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#B8AE9B]">
              <span>
                Base:{' '}
                <span className="tabular-nums text-[#F4EFE6]">{FELLOWSHIP_META.meetingTime}</span>
              </span>
              <span>
                Zone:{' '}
                <span className="text-[#F4EFE6]">
                  {isVisitorEAT ? 'EAT' : visitorTz}
                </span>
              </span>
            </div>

            {/* Native Android APK: local 5-day reminders (never opens Calendar app) · Web: Calendar links */}
            <div className="mt-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                {isNativeApk ? (
                  <button
                    type="button"
                    disabled={fiveDayBusy}
                    onClick={async () => {
                      setFiveDayBusy(true);
                      setFiveDayFeedback(null);
                      const res = await scheduleAllFiveDaysLocally();
                      setFiveDayStatus(getFiveDayScheduleStatus());
                      setFiveDayFeedback({ ok: res.ok, text: res.message });
                      setFiveDayBusy(false);
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <CalendarCheck className="w-4 h-4 shrink-0" />
                    {fiveDayBusy
                      ? 'Scheduling...'
                      : fiveDayStatus.active
                        ? '5-Day Alerts Active'
                        : 'Add All 5 Nights'}
                  </button>
                ) : (
                  <a
                    href={primaryAllUrl}
                    target={primaryOpensSameTab ? undefined : '_blank'}
                    rel={primaryOpensSameTab ? undefined : 'noopener noreferrer'}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors whitespace-nowrap"
                  >
                    <CalendarCheck className="w-4 h-4 shrink-0" />
                    Add All 5 Nights
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2.5 text-xs text-[#EED486] border border-[#D4AF37]/45 hover:border-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  Invite / QR Code
                </button>
              </div>

              {isNativeApk && (fiveDayStatus.active || fiveDayFeedback) && (
                <div className="p-3 bg-[#14120E] border border-[#D4AF37]/35 space-y-2">
                  <p
                    className={`text-xs leading-snug ${
                      fiveDayFeedback && !fiveDayFeedback.ok
                        ? 'text-amber-200'
                        : 'text-[#F5E7BA]'
                    }`}
                  >
                    {fiveDayFeedback
                      ? fiveDayFeedback.text
                      : `All ${fiveDayStatus.scheduledCount || 5} weekly fellowship reminders are scheduled right inside GA Fellowship.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT))}
                      className="text-[11px] font-medium text-[#D4AF37] hover:text-[#F5E7BA] underline underline-offset-4 cursor-pointer"
                    >
                      Manage Alerts
                    </button>
                    {fiveDayStatus.active && (
                      <button
                        type="button"
                        onClick={async () => {
                          await cancelAllFiveDaysReminders();
                          setFiveDayStatus(getFiveDayScheduleStatus());
                          setFiveDayFeedback({
                            ok: true,
                            text: 'All 5-day local reminders were cancelled.',
                          });
                        }}
                        className="text-[11px] text-[#CFC7B6] hover:text-white underline underline-offset-4 cursor-pointer"
                      >
                        Cancel 5-Day Alerts
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!isNativeApk && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <a
                    href={secondaryAllUrl}
                    target={secondaryOpensSameTab ? undefined : '_blank'}
                    rel={secondaryOpensSameTab ? undefined : 'noopener noreferrer'}
                    className="inline-flex items-center gap-1 text-xs text-[#CFC7B6] hover:text-[#F5E7BA] underline underline-offset-4 decoration-[#D4AF37]/40 hover:decoration-[#D4AF37] transition-colors"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {secondaryAllLabel}
                  </a>
                </div>
              )}

              <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[#A99F8D]">
                <Bell className="w-3.5 h-3.5 text-[#D4AF37]/80 shrink-0 mt-0.5" />
                <span>
                  {isNativeApk
                    ? 'Schedules gentle weekly phone alerts 30 minutes before all 5 nights directly inside the app — no Calendar app redirect.'
                    : isAndroid
                      ? 'Opens Google Calendar directly — tap Save for reminders. (Inside WhatsApp, tap ⋮ → Open in Chrome first.)'
                      : isApple
                        ? 'Subscribes all 5 nights in Apple Calendar with reminders.'
                        : 'Pre-fills all 5 weekly nights in your calendar for automatic reminders.'}
                </span>
              </p>
            </div>
          </div>

          {/* Compact interactive fellowship timetable (tap any night to expand) */}
          <div className="lg:col-span-7">
            <div
              role="tablist"
              aria-label="Filter fellowship nights"
              className="flex flex-wrap items-center gap-1.5 pb-4 border-b border-white/10"
            >
              {FILTER_OPTIONS.map((option) => {
                const active = filter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(option.id)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs tracking-[0.04em] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                        : 'text-[#CFC7B6] hover:text-white border border-white/15 hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-white/10 border-b border-white/10">
              {visibleItems.map((item) => {
                const local = getLocalScheduleDisplay(item, now);
                const isNext = nextStatus?.item.id === item.id;
                const isOpen = expandedId === item.id;
                const googleUrl = buildGoogleCalendarUrl(item, isAndroid);
                const appleUrl = buildAppleCalendarUrl(item);

                return (
                  <div key={item.id} className="py-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      className="w-full text-left flex items-center justify-between gap-3 py-1 cursor-pointer group"
                    >
                      <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className="font-display text-base tracking-[0.04em] text-[#F5E7BA] group-hover:text-white transition-colors">
                          {local.isDifferentDay ? local.localDay : item.day}
                        </h3>
                        <span aria-hidden="true" className="text-[#D4AF37]/60">
                          ·
                        </span>
                        <span className="text-sm text-[#FAF5E9]">{item.title}</span>
                        {isNext && (
                          <span className="text-[10px] tracking-[0.12em] uppercase text-[#EED486] border border-[#D4AF37]/40 px-1.5 py-0.5">
                            {nextStatus.state === 'live' ? 'Live Now' : 'Next'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="hidden sm:inline text-xs tracking-[0.04em] text-[#EED486] tabular-nums whitespace-nowrap">
                          {local.localTimeRange}
                          {!local.isVisitorInEAT && ` ${local.localTzLabel}`}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#D4AF37] transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    <div className="sm:hidden text-[11px] text-[#EED486] tabular-nums mt-0.5">
                      {local.localTimeRange}
                      {!local.isVisitorInEAT && ` ${local.localTzLabel}`}
                    </div>

                    {isOpen && (
                      <div className="pt-2.5 pb-1.5 space-y-2.5">
                        <p className="text-sm leading-relaxed text-[#CFC7B6] max-w-xl">
                          {item.description}
                        </p>
                        {local.isDifferentDay && (
                          <p className="text-[11px] text-[#9E9484]">
                            {item.day} night in East Africa ({item.time})
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                          <a
                            href={googleUrl}
                            target={isAndroid ? undefined : '_blank'}
                            rel={isAndroid ? undefined : 'noopener noreferrer'}
                            className="inline-flex items-center gap-1 text-xs text-[#EED486] hover:text-white transition-colors whitespace-nowrap"
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            {isAndroid ? 'Add to Calendar App' : 'Google Calendar'}
                          </a>
                          <a
                            href={appleUrl}
                            className="inline-flex items-center gap-1 text-xs text-[#CFC7B6] hover:text-[#F5E7BA] transition-colors whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {isApple ? 'Apple Calendar' : 'Apple / Outlook'}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-[#9E9484]">
              Tap any night above to read details or add a reminder.
            </p>
          </div>
        </div>
      </div>

      <FellowshipInviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </section>
  );
}
