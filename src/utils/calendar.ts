import type { FellowshipScheduleItem } from '../data/fellowshipData';

function formatIcsDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(
    date.getHours()
  )}${pad(date.getMinutes())}00`;
}

function getNextOccurrence(dayName: string): Date {
  const dayMap: Record<string, number> = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
  };
  const target = dayMap[dayName] ?? 1;
  const now = new Date();
  const result = new Date(now);
  result.setHours(21, 30, 0, 0);
  const diff = (target - now.getDay() + 7) % 7;
  if (diff === 0 && now.getTime() > result.getTime()) {
    result.setDate(result.getDate() + 7);
  } else {
    result.setDate(result.getDate() + diff);
  }
  return result;
}

export function downloadFellowshipIcs(item: FellowshipScheduleItem): void {
  const start = getNextOccurrence(item.day);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const stamp = formatIcsDate(new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Great Awakening Fellowship//Schedule//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${item.id}-great-awakening-2026@fellowship`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsDate(start)}`,
    `DTEND:${formatIcsDate(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${item.icsDay}`,
    `SUMMARY:The Great Awakening — ${item.title}`,
    `DESCRIPTION:${item.description.replace(/\n/g, '\\n')} (Joel 2:28 · Minister Joel Mugalya)`,
    'LOCATION:Online Fellowship (9:30 PM – 10:30 PM)',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `great-awakening-${item.id}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
