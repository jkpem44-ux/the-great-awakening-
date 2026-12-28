import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarCheck, CalendarPlus, ExternalLink, QrCode } from 'lucide-react';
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
      className="bg-[#0B0A08] text-[#F4EFE6] py-20 md:py-28 border-y border-[#D4AF37]/20 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-6 md:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Editorial heading & intro */}
          <div className="lg:col-span-5">
            <p className="text-xs tracking-[0.14em] text-[#D4AF37]">
              Chapter Three · Weekly Rhythm
            </p>
            <h2 className="mt-4 font-display text-3xl md:text-4xl tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
              Structure of How We Do Things
            </h2>
            <p className="mt-6 text-[15px] md:text-base leading-[1.8] text-[#D2C9B8]">
              {FELLOWSHIP_STRUCTURE_INTRO}
            </p>

            {/* Live Next Fellowship Indicator */}
            {nextStatus && (
              <div className="mt-7 p-4 bg-[#14120E] border border-[#D4AF37]/30">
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
                <p className="mt-2 font-display text-base md:text-lg tracking-[0.03em] text-[#FAF5E9]">
                  {nextStatus.headline}
                </p>
                <p className="mt-1 text-xs text-[#BFB5A3] tabular-nums">
                  {nextStatus.countdown}
                  {!nextStatus.display.isVisitorInEAT && (
                    <span className="text-[#9E9484]">
                      {' '}
                      · 9:30 PM – 10:30 PM EAT
                    </span>
                  )}
                </p>
              </div>
            )}

            <div className="mt-7 pt-6 border-t border-white/10 text-xs tracking-[0.05em] text-[#B8AE9B] space-y-2">
              <p>
                Base Time ·{' '}
                <span className="tabular-nums text-[#F4EFE6]">
                  {FELLOWSHIP_META.meetingTime}
                </span>
              </p>
              <p>
                Your Timezone ·{' '}
                <span className="text-[#F4EFE6]">
                  {isVisitorEAT ? 'East Africa Time (EAT)' : visitorTz}
                </span>
              </p>
              <p>
                Weekly Nights ·{' '}
                <span className="text-[#F4EFE6]">{FELLOWSHIP_META.meetingDaysShort}</span>
              </p>
            </div>

            {/* Direct system calendar app launch (never dumps a file download or blank week view) */}
            <div className="mt-7 space-y-3">
              <a
                href={primaryAllUrl}
                target={primaryOpensSameTab ? undefined : '_blank'}
                rel={primaryOpensSameTab ? undefined : 'noopener noreferrer'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-3 text-xs sm:text-sm font-medium tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors"
              >
                <CalendarCheck className="w-4 h-4 shrink-0" />
                Add All 5 Nights to Calendar
              </a>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <a
                  href={secondaryAllUrl}
                  target={secondaryOpensSameTab ? undefined : '_blank'}
                  rel={secondaryOpensSameTab ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center gap-1.5 text-xs text-[#CFC7B6] hover:text-[#F5E7BA] underline underline-offset-4 decoration-[#D4AF37]/40 hover:decoration-[#D4AF37] transition-colors"
                >
                  <ExternalLink className="w-3 h-3 shrink-0" />
                  {secondaryAllLabel}
                </a>

                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#EED486] hover:text-white underline underline-offset-4 decoration-[#D4AF37]/50 hover:decoration-[#D4AF37] transition-colors cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  Invite a Friend / QR Code
                </button>
              </div>

              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#A99F8D]">
                <Bell className="w-3.5 h-3.5 text-[#D4AF37]/80 shrink-0 mt-0.5" />
                <span>
                  {isAndroid
                    ? 'Opens your Google Calendar app directly with all 5 weekly nights ready to tap Save — no file download. (If opened inside WhatsApp, tap ⋮ → Open in Chrome first.)'
                    : isApple
                      ? 'Opens your Apple Calendar app directly to subscribe to all 5 nights with 15-minute and start-time reminders.'
                      : 'Opens your calendar with all 5 weekly nights pre-filled — just tap Save to get automatic reminders.'}
                </span>
              </p>
            </div>
          </div>

          {/* Interactive fellowship timetable */}
          <div className="lg:col-span-7">
            <div
              role="tablist"
              aria-label="Filter fellowship nights"
              className="flex flex-wrap items-center gap-2 pb-6 border-b border-white/10"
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
                    className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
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

            <div className="divide-y divide-white/10">
              {visibleItems.map((item) => {
                const local = getLocalScheduleDisplay(item, now);
                const isNext = nextStatus?.item.id === item.id;
                const googleUrl = buildGoogleCalendarUrl(item, isAndroid);
                const appleUrl = buildAppleCalendarUrl(item);

                return (
                  <div
                    key={item.id}
                    className="py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h3 className="font-display text-lg md:text-xl tracking-[0.04em] text-[#F5E7BA]">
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
                      <p className="mt-2 text-sm leading-relaxed text-[#BFB5A3] max-w-xl">
                        {item.description}
                      </p>
                      {local.isDifferentDay && (
                        <p className="mt-1.5 text-[11px] text-[#9E9484]">
                          {item.day} night in East Africa ({item.time})
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:items-end justify-between gap-2.5 shrink-0">
                      <div className="sm:text-right">
                        <span className="block text-xs tracking-[0.06em] text-[#EED486] tabular-nums whitespace-nowrap">
                          {local.localTimeRange}
                          {!local.isVisitorInEAT && ` ${local.localTzLabel}`}
                        </span>
                        {!local.isVisitorInEAT && !local.isDifferentDay && (
                          <span className="block mt-0.5 text-[11px] text-[#9E9484] tabular-nums whitespace-nowrap">
                            {item.time}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <a
                          href={googleUrl}
                          target={isAndroid ? undefined : '_blank'}
                          rel={isAndroid ? undefined : 'noopener noreferrer'}
                          className="inline-flex items-center gap-1 text-xs text-[#EED486] hover:text-white transition-colors whitespace-nowrap shrink-0 py-0.5"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          {isAndroid ? 'Calendar App' : 'Google Calendar'}
                        </a>
                        <a
                          href={appleUrl}
                          className="inline-flex items-center gap-1 text-xs text-[#CFC7B6] hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 py-0.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {isApple ? 'Apple Calendar' : 'Apple / Outlook'}
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <FellowshipInviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </section>
  );
}
