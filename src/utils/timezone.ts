import { FELLOWSHIP_META, type FellowshipScheduleItem } from '../data/fellowshipData';

const EAT_OFFSET_MS = FELLOWSHIP_META.timezoneOffsetMinutes * 60 * 1000;
const DURATION_MS = FELLOWSHIP_META.durationMinutes * 60 * 1000;
const EAT_START_HOUR_UTC = FELLOWSHIP_META.startHourEAT - FELLOWSHIP_META.timezoneOffsetMinutes / 60; // 18:30 UTC
const EAT_START_MINUTE_UTC = FELLOWSHIP_META.startMinuteEAT;

export interface LocalScheduleDisplay {
  start: Date;
  end: Date;
  localDay: string;
  localTimeRange: string;
  localTzLabel: string;
  eatTimeRange: string;
  isDifferentDay: boolean;
  isVisitorInEAT: boolean;
}

export interface NextFellowshipStatus {
  state: 'live' | 'today' | 'upcoming';
  item: FellowshipScheduleItem;
  display: LocalScheduleDisplay;
  headline: string;
  countdown: string;
  compactText: string;
}

/**
 * Returns the exact next UTC Date instant for a fellowship night
 * (based on 9:30 PM – 10:30 PM Africa/Kampala / UTC+3).
 * If that night's fellowship is currently in progress, returns the current session's start.
 */
export function getNextFellowshipOccurrence(
  dayIndexEAT: number,
  now: Date = new Date()
): { start: Date; end: Date; isLive: boolean } {
  // Shift "now" into EAT frame using UTC getters
  const nowEat = new Date(now.getTime() + EAT_OFFSET_MS);
  const eatDay = nowEat.getUTCDay();
  let diffDays = (dayIndexEAT - eatDay + 7) % 7;

  const makeUtcStart = (daysAhead: number) => {
    return new Date(
      Date.UTC(
        nowEat.getUTCFullYear(),
        nowEat.getUTCMonth(),
        nowEat.getUTCDate() + daysAhead,
        EAT_START_HOUR_UTC,
        EAT_START_MINUTE_UTC,
        0,
        0
      )
    );
  };

  let start = makeUtcStart(diffDays);
  let end = new Date(start.getTime() + DURATION_MS);

  if (now.getTime() >= end.getTime()) {
    diffDays = diffDays === 0 ? 7 : diffDays + 7;
    start = makeUtcStart(diffDays);
    end = new Date(start.getTime() + DURATION_MS);
  }

  const isLive = now.getTime() >= start.getTime() && now.getTime() < end.getTime();
  return { start, end, isLive };
}

export function getVisitorTimezoneShort(referenceDate: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      timeZoneName: 'short',
    }).formatToParts(referenceDate);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) return tzPart;
  } catch {
    // ignore fallback below
  }
  const offsetMin = -referenceDate.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m ? `UTC${sign}${h}:${String(m).padStart(2, '0')}` : `UTC${sign}${h}`;
}

export function isVisitorInEastAfricaTime(referenceDate: Date = new Date()): boolean {
  // getTimezoneOffset() returns -180 for UTC+3
  return referenceDate.getTimezoneOffset() === -FELLOWSHIP_META.timezoneOffsetMinutes;
}

function formatLocalTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

function formatLocalDay(date: Date): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
    }).format(date);
  } catch {
    return date.toLocaleDateString([], { weekday: 'long' });
  }
}

export function getLocalScheduleDisplay(
  item: FellowshipScheduleItem,
  now: Date = new Date()
): LocalScheduleDisplay {
  const { start, end } = getNextFellowshipOccurrence(item.dayIndex, now);
  const localDay = formatLocalDay(start);
  const localTimeRange = `${formatLocalTime(start)} – ${formatLocalTime(end)}`;
  const localTzLabel = getVisitorTimezoneShort(start);
  const isVisitorInEAT = isVisitorInEastAfricaTime(start);

  return {
    start,
    end,
    localDay,
    localTimeRange,
    localTzLabel,
    eatTimeRange: item.time,
    isDifferentDay: localDay.toLowerCase() !== item.day.toLowerCase(),
    isVisitorInEAT,
  };
}

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatCountdown(ms: number): string {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
  if (totalMinutes <= 1) return 'in less than a minute';
  if (totalMinutes < 60) return `in ${totalMinutes} min`;

  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days >= 1) {
    return hours > 0 ? `in ${days}d ${hours}h` : `in ${days}d`;
  }
  return minutes > 0 ? `in ${hours}h ${minutes}m` : `in ${hours}h`;
}

export function getNextFellowshipStatus(
  items: FellowshipScheduleItem[],
  now: Date = new Date()
): NextFellowshipStatus | null {
  if (!items.length) return null;

  let best: {
    item: FellowshipScheduleItem;
    start: Date;
    end: Date;
    isLive: boolean;
  } | null = null;

  for (const item of items) {
    const occ = getNextFellowshipOccurrence(item.dayIndex, now);
    if (!best) {
      best = { item, ...occ };
      continue;
    }
    if (occ.isLive && !best.isLive) {
      best = { item, ...occ };
    } else if (occ.isLive === best.isLive && occ.start.getTime() < best.start.getTime()) {
      best = { item, ...occ };
    }
  }

  if (!best) return null;

  const display = getLocalScheduleDisplay(best.item, now);
  const tzSuffix = display.isVisitorInEAT ? '' : ` (${display.localTzLabel})`;

  if (best.isLive) {
    const remainingMs = best.end.getTime() - now.getTime();
    const minsLeft = Math.max(1, Math.ceil(remainingMs / 60000));
    const countdown = minsLeft === 1 ? '1 min remaining' : `${minsLeft} min remaining`;
    return {
      state: 'live',
      item: best.item,
      display,
      headline: `Happening Now · ${best.item.title}`,
      countdown,
      compactText: `Live now · Ends ${formatLocalTime(best.end)}${tzSuffix}`,
    };
  }

  const countdown = formatCountdown(best.start.getTime() - now.getTime());
  const isToday = isSameLocalCalendarDay(best.start, now);

  if (isToday) {
    return {
      state: 'today',
      item: best.item,
      display,
      headline: `Tonight · ${best.item.title} at ${formatLocalTime(best.start)}${tzSuffix}`,
      countdown,
      compactText: `Tonight at ${formatLocalTime(best.start)} · ${countdown}`,
    };
  }

  return {
    state: 'upcoming',
    item: best.item,
    display,
    headline: `Next · ${display.localDay} ${best.item.title} at ${formatLocalTime(best.start)}${tzSuffix}`,
    countdown,
    compactText: `${display.localDay.slice(0, 3)} ${formatLocalTime(best.start)} · ${countdown}`,
  };
}
