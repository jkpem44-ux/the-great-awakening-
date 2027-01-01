import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarCheck, CalendarPlus, ChevronDown } from 'lucide-react';
import {
  FELLOWSHIP_META,
  FELLOWSHIP_SCHEDULE,
  FELLOWSHIP_STRUCTURE_INTRO,
} from '../data/fellowshipData';
import {
  getLocalScheduleDisplay,
  getNextFellowshipStatus,
  getVisitorTimezoneShort,
  isVisitorInEastAfricaTime,
} from '../utils/timezone';
import {
  cancelAllFiveDaysReminders,
  cancelSingleNightLocally,
  getFiveDayScheduleStatus,
  isNativeNotificationPlatform,
  isSingleNightReminderScheduled,
  scheduleAllFiveDaysLocally,
  scheduleSingleNightLocally,
} from '../utils/fellowshipNotifications';
import { detectDeviceContext } from '../utils/deviceAndClipboard';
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
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [fiveDayBusy, setFiveDayBusy] = useState(false);
  const [fiveDayStatus, setFiveDayStatus] = useState(() => getFiveDayScheduleStatus());
  const [fiveDayFeedback, setFiveDayFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [nightBusyId, setNightBusyId] = useState<string | null>(null);
  const [nightFeedback, setNightFeedback] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  const isNativeApk = useMemo(() => isNativeNotificationPlatform(), []);
  const isAppExperience = useMemo(() => detectDeviceContext().isAppMode, []);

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

            {/* Local reminders for browser or installed experience */}
            <div className="mt-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={fiveDayBusy}
                  onClick={async () => {
                    setFiveDayBusy(true);
                    setFiveDayFeedback(null);
                    try {
                      const res = await scheduleAllFiveDaysLocally();
                      setFiveDayStatus(getFiveDayScheduleStatus());
                      setFiveDayFeedback({ ok: res.ok, text: res.message });
                    } catch {
                      setFiveDayFeedback({
                        ok: false,
                        text: 'Could not schedule reminders right now. Please try again.',
                      });
                    } finally {
                      setFiveDayBusy(false);
                    }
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
              </div>

              {(fiveDayStatus.active || fiveDayFeedback) && (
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
                      : `All ${fiveDayStatus.scheduledCount || 5} weekly reminders are active.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAppExperience && (
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT))}
                        className="text-[11px] font-medium text-[#D4AF37] hover:text-[#F5E7BA] underline underline-offset-4 cursor-pointer"
                      >
                        Manage Alerts
                      </button>
                    )}
                    {fiveDayStatus.active && (
                      <button
                        type="button"
                        onClick={async () => {
                          setFiveDayBusy(true);
                          try {
                            await cancelAllFiveDaysReminders();
                            setFiveDayStatus(getFiveDayScheduleStatus());
                            setFiveDayFeedback({
                              ok: true,
                              text: 'All 5-day local reminders were cancelled.',
                            });
                          } catch {
                            setFiveDayFeedback({
                              ok: false,
                              text: 'Could not cancel reminders right now.',
                            });
                          } finally {
                            setFiveDayBusy(false);
                          }
                        }}
                        className="text-[11px] text-[#CFC7B6] hover:text-white underline underline-offset-4 cursor-pointer"
                      >
                        Cancel 5-Day Alerts
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[#A99F8D]">
                <Bell className="w-3.5 h-3.5 text-[#D4AF37]/80 shrink-0 mt-0.5" />
                <span>
                  {isNativeApk
                    ? 'Schedules device reminders 30 minutes before each gathering.'
                    : 'Schedules browser reminders 30 minutes before each gathering. Keep this page open if notifications are unavailable.'}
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
                          {nightFeedback?.id === item.id && nightFeedback.ok ? (
                            <button
                              type="button"
                              disabled={nightBusyId === item.id}
                              onClick={async () => {
                                setNightBusyId(item.id);
                                try {
                                  await cancelSingleNightLocally(item.id);
                                  setNightFeedback({ id: item.id, ok: true, text: `Reminder cancelled for ${item.title}.` });
                                } catch {
                                  setNightFeedback({ id: item.id, ok: false, text: 'Could not cancel reminder right now.' });
                                } finally {
                                  setNightBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 text-xs text-[#EED486] hover:text-white transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                            >
                              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                              {nightBusyId === item.id ? 'Cancelling...' : 'Cancel Reminder'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={nightBusyId === item.id}
                              onClick={async () => {
                                setNightBusyId(item.id);
                                setNightFeedback(null);
                                try {
                                  const res = await scheduleSingleNightLocally(item);
                                  setNightFeedback({ id: item.id, ok: res.ok, text: res.message });
                                } catch {
                                  setNightFeedback({ id: item.id, ok: false, text: 'Could not schedule reminder right now.' });
                                } finally {
                                  setNightBusyId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 text-xs text-[#EED486] hover:text-white transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                            >
                              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                              {nightBusyId === item.id
                                ? 'Scheduling...'
                                : isSingleNightReminderScheduled(item.id)
                                  ? 'Reminder Set'
                                  : 'Set 30-Min Reminder'}
                            </button>
                          )}
                          {isSingleNightReminderScheduled(item.id) && nightFeedback?.id !== item.id && (
                            <button
                              type="button"
                              onClick={async () => {
                                await cancelSingleNightLocally(item.id);
                                setNightFeedback({ id: item.id, ok: true, text: `Reminder cancelled for ${item.title}.` });
                              }}
                              className="text-xs text-[#CFC7B6] hover:text-white underline underline-offset-4 cursor-pointer"
                            >
                              Cancel Reminder
                            </button>
                          )}
                        </div>
                        {nightFeedback?.id === item.id && (
                          <p className={`text-[11px] ${nightFeedback.ok ? 'text-[#F5E7BA]' : 'text-amber-200'}`}>
                            {nightFeedback.text}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-[#9E9484]">
              Tap any night above to read details or set a direct reminder.
            </p>
          </div>
        </div>
      </div>

    </section>
  );
}
