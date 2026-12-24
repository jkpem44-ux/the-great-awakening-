import {
  FELLOWSHIP_META,
  FELLOWSHIP_SCHEDULE,
  type FellowshipScheduleItem,
} from '../data/fellowshipData';
import { getNextFellowshipOccurrence, getNextFellowshipStatus } from './timezone';

const FEED_HOST = FELLOWSHIP_META.websiteUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
const FEED_BASE_WEBCAL = `webcal://${FEED_HOST}/assets/calendar`;
const ALL_NIGHTS_WEBCAL = `${FEED_BASE_WEBCAL}/the-great-awakening-weekly.ics`;
const ALL_DAYS_BYDAY = FELLOWSHIP_SCHEDULE.map((item) => item.icsDay).join(',');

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

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

/**
 * Wraps a Google Calendar TEMPLATE URL in an Android Chrome intent:// URI
 * so Android launches the native Google Calendar app directly (NOT the website)
 * and safely falls back to the pre-filled Save screen if the app isn't installed.
 */
function wrapForAndroidCalendarApp(httpsUrl: string): string {
  const pathAndQuery = httpsUrl.replace(/^https?:\/\//, '');
  const fallback = encodeURIComponent(httpsUrl);
  return `intent://${pathAndQuery}#Intent;scheme=https;package=com.google.android.calendar;S.browser_fallback_url=${fallback};end`;
}

function buildGoogleTemplateUrl(params: {
  text: string;
  start: Date;
  end: Date;
  byDay: string;
  details: string;
}): string {
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.text,
    dates: `${formatCalendarUtc(params.start)}/${formatCalendarUtc(params.end)}`,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${params.byDay}`,
    ctz: FELLOWSHIP_META.timezone,
    details: params.details,
    location: 'Online Fellowship',
  });
  // URLSearchParams encodes ';', ',', ':' so the string is safe inside Android intent:// URIs
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

/**
 * Direct link to add ONE weekly recurring fellowship night:
 * - Android: opens the native Google Calendar app directly via intent://
 * - Desktop / iOS Google option: opens the pre-filled Save event screen
 */
export function buildGoogleCalendarUrl(
  item: FellowshipScheduleItem,
  useAndroidIntent: boolean = isAndroidDevice()
): string {
  const { start, end } = getNextFellowshipOccurrence(item.dayIndex);
  const httpsUrl = buildGoogleTemplateUrl({
    text: `The Great Awakening — ${item.title}`,
    start,
    end,
    byDay: item.icsDay,
    details: `${item.description}\n\nFellowship Time: 9:30 PM – 10:30 PM EAT (automatically shown in your local time)\nLeader: ${FELLOWSHIP_META.leader} (${FELLOWSHIP_META.leaderPhone})\nWebsite: ${FELLOWSHIP_META.websiteUrl}\n\nJoel 2:28 · Arise · Revive · Impact`,
  });
  return useAndroidIntent ? wrapForAndroidCalendarApp(httpsUrl) : httpsUrl;
}

/**
 * Direct webcal:// subscription URL for ONE weekly recurring fellowship night
 * (launches Apple Calendar / Outlook directly — no file download).
 */
export function buildAppleCalendarUrl(item: FellowshipScheduleItem): string {
  return `${FEED_BASE_WEBCAL}/${item.id}.ics`;
}

/**
 * Direct link to add ALL 5 weekly fellowship nights (Mon, Tue, Wed, Fri & Sat)
 * in ONE tap as a repeating event (never lands on an empty Week view!):
 * - Android: opens the native Google Calendar app directly via intent://
 * - Desktop / iOS Google option: opens the pre-filled Save screen
 */
export function buildAddAllGoogleUrl(useAndroidIntent: boolean = isAndroidDevice()): string {
  const next = getNextFellowshipStatus(FELLOWSHIP_SCHEDULE);
  const fallbackOcc = getNextFellowshipOccurrence(FELLOWSHIP_SCHEDULE[0].dayIndex);
  const start = next ? next.display.start : fallbackOcc.start;
  const end = next ? next.display.end : fallbackOcc.end;

  const summaryList = FELLOWSHIP_SCHEDULE.map((item) => `• ${item.day}: ${item.title}`).join('\n');
  const httpsUrl = buildGoogleTemplateUrl({
    text: 'The Great Awakening Fellowship',
    start,
    end,
    byDay: ALL_DAYS_BYDAY,
    details: `Weekly Fellowship Nights (9:30 PM – 10:30 PM EAT, shown in your local time):\n${summaryList}\n\nLeader: ${FELLOWSHIP_META.leader} (${FELLOWSHIP_META.leaderPhone})\nWebsite: ${FELLOWSHIP_META.websiteUrl}\n\nJoel 2:28 · Arise · Revive · Impact`,
  });
  return useAndroidIntent ? wrapForAndroidCalendarApp(httpsUrl) : httpsUrl;
}

/**
 * Direct webcal:// subscription link for ALL 5 fellowship nights at once
 * (launches Apple Calendar / Outlook directly with 15-min & start-time alerts).
 */
export function buildSubscribeAllAppleUrl(): string {
  return ALL_NIGHTS_WEBCAL;
}
