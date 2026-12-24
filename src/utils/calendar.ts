import { FELLOWSHIP_META, type FellowshipScheduleItem } from '../data/fellowshipData';
import { getNextFellowshipOccurrence } from './timezone';

function formatIcsUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(
    date.getUTCDate()
  )}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function buildEventLines(item: FellowshipScheduleItem, stamp: string): string[] {
  const { start, end } = getNextFellowshipOccurrence(item.dayIndex);
  const summary = `The Great Awakening — ${item.title}`;
  const description = `${item.description}\n\nFellowship Time: 9:30 PM – 10:30 PM EAT (East Africa Time, UTC+3)\nLeader: ${FELLOWSHIP_META.leader} (${FELLOWSHIP_META.leaderPhone})\nWebsite: ${FELLOWSHIP_META.websiteUrl}\n\nJoel 2:28 · Arise · Revive · Impact`;

  return [
    'BEGIN:VEVENT',
    `UID:${item.id}-weekly@the-great-awakening-fellowship`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${item.icsDay}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText('Online Fellowship · ' + FELLOWSHIP_META.websiteUrl)}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${summary} begins in 15 minutes.`)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${summary} is starting now!`)}`,
    'END:VALARM',
    'END:VEVENT',
  ];
}

function triggerIcsDownload(lines: string[], filename: string): void {
  const blob = new Blob([lines.join('\r\n') + '\r\n'], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Direct one-tap Google Calendar URL (opens Google Calendar app on Android/desktop)
 * with weekly recurrence locked to Africa/Kampala (East Africa Time, UTC+3).
 */
export function buildGoogleCalendarUrl(item: FellowshipScheduleItem): string {
  const { start, end } = getNextFellowshipOccurrence(item.dayIndex);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `The Great Awakening — ${item.title}`,
    dates: `${formatIcsUtc(start)}/${formatIcsUtc(end)}`,
    recur: `RRULE:FREQ=WEEKLY;BYDAY=${item.icsDay}`,
    ctz: FELLOWSHIP_META.timezone,
    details: `${item.description}\n\nFellowship Time: 9:30 PM – 10:30 PM EAT (automatically shown in your local time)\nLeader: ${FELLOWSHIP_META.leader} (${FELLOWSHIP_META.leaderPhone})\nWebsite: ${FELLOWSHIP_META.websiteUrl}\n\nJoel 2:28 · Arise · Revive · Impact`,
    location: 'Online Fellowship',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadFellowshipIcs(item: FellowshipScheduleItem): void {
  const stamp = formatIcsUtc(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Great Awakening Fellowship//Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`The Great Awakening — ${item.day}`)}`,
    `X-WR-TIMEZONE:${FELLOWSHIP_META.timezone}`,
    ...buildEventLines(item, stamp),
    'END:VCALENDAR',
  ];
  triggerIcsDownload(lines, `great-awakening-${item.id}.ics`);
}

export function downloadAllFellowshipNightsIcs(items: FellowshipScheduleItem[]): void {
  const stamp = formatIcsUtc(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Great Awakening Fellowship//Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:The Great Awakening Fellowship',
    `X-WR-TIMEZONE:${FELLOWSHIP_META.timezone}`,
    ...items.flatMap((item) => buildEventLines(item, stamp)),
    'END:VCALENDAR',
  ];
  triggerIcsDownload(lines, 'the-great-awakening-weekly-schedule.ics');
}
