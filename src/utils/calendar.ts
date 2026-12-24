import { FELLOWSHIP_META, type FellowshipScheduleItem } from '../data/fellowshipData';
import { getNextFellowshipOccurrence } from './timezone';

const FEED_HOST = FELLOWSHIP_META.websiteUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
const FEED_BASE_WEBCAL = `webcal://${FEED_HOST}/assets/calendar`;
const ALL_NIGHTS_WEBCAL = `${FEED_BASE_WEBCAL}/the-great-awakening-weekly.ics`;

function formatCalendarUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(
    date.getUTCDate()
  )}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

export function isAppleDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  return (
    /iPhone|iPad|iPod|Macintosh|MacIntel/i.test(ua) ||
    /iPhone|iPad|iPod|Mac/i.test(platform) ||
    (platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Direct one-tap Google Calendar URL for a single recurring fellowship night
 * (opens the Google Calendar app on Android/desktop — no file download).
 */
export function buildGoogleCalendarUrl(item: FellowshipScheduleItem): string {
  const { start, end } = getNextFellowshipOccurrence(item.dayIndex);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `The Great Awakening — ${item.title}`,
    dates: `${formatCalendarUtc(start)}/${formatCalendarUtc(end)}`,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${item.icsDay}`,
    ctz: FELLOWSHIP_META.timezone,
    details: `${item.description}\n\nFellowship Time: 9:30 PM – 10:30 PM EAT (automatically shown in your local time)\nLeader: ${FELLOWSHIP_META.leader} (${FELLOWSHIP_META.leaderPhone})\nWebsite: ${FELLOWSHIP_META.websiteUrl}\n\nJoel 2:28 · Arise · Revive · Impact`,
    location: 'Online Fellowship',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Direct webcal:// subscription URL for a single recurring fellowship night
 * (launches Apple Calendar / native system calendar directly — no file download).
 */
export function buildAppleCalendarUrl(item: FellowshipScheduleItem): string {
  return `${FEED_BASE_WEBCAL}/${item.id}.ics`;
}

/**
 * Direct Google Calendar subscription link for ALL 5 fellowship nights at once.
 */
export function buildSubscribeAllGoogleUrl(): string {
  return `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(ALL_NIGHTS_WEBCAL)}`;
}

/**
 * Direct webcal:// subscription link for ALL 5 fellowship nights at once
 * (launches Apple Calendar / Outlook / native calendar directly — no file download).
 */
export function buildSubscribeAllAppleUrl(): string {
  return ALL_NIGHTS_WEBCAL;
}
