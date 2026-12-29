import { loadGrowthStore, saveGrowthStore } from './growthStorage';

const STREAK_META_KEY = 'ga_fellowship_streak_meta_v1';
const STREAK_EVENT = 'ga-fellowship-streak-updated';

export type StreakActivityKind = 'scripture' | 'bible' | 'prayer' | 'fellowship' | 'app';

export interface StreakMilestone {
  days: number;
  title: string;
  encouragement: string;
}

export const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 3, title: 'Faithful Start', encouragement: 'Three days walking in the Word!' },
  { days: 7, title: 'One Week Strong', encouragement: 'A whole week rooted in God’s presence!' },
  { days: 14, title: 'Rooted & Growing', encouragement: 'Two joyful weeks of steady devotion!' },
  { days: 21, title: 'Sacred Habit', encouragement: 'Twenty-one days — your spirit is thriving!' },
  { days: 30, title: 'Revival Flame', encouragement: 'One full month! Keep shining bright!' },
  { days: 60, title: 'Watchman of Hope', encouragement: 'Sixty days faithful in prayer & Scripture!' },
  { days: 100, title: 'Steadfast Pilgrim', encouragement: '100 days of grace — what a testimony!' },
  { days: 365, title: 'Year of Awakening', encouragement: 'A full year anchored in the Word!' },
];

interface StoredStreakMeta {
  bestStreak: number;
  totalDays: number;
  activeDays: string[]; // recent local YYYY-MM-DD keys
  lastActivityAt: number; // epoch ms
  lastActivityKind: StreakActivityKind;
}

export interface StreakSnapshot {
  currentStreak: number;
  bestStreak: number;
  totalDays: number;
  checkedInToday: boolean;
  lastActivityAt: number;
  lastActivityKind: StreakActivityKind;
  hoursSinceLastActivity: number;
  nextMilestone: StreakMilestone;
  currentBadge: StreakMilestone | null;
  progressPercent: number;
  weekDays: Array<{
    iso: string;
    label: string;
    done: boolean;
    isToday: boolean;
  }>;
  encouragement: string;
}

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayIso(): string {
  return toLocalIso(new Date());
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalIso(d);
}

function loadMeta(): StoredStreakMeta {
  if (typeof window === 'undefined') {
    return {
      bestStreak: 0,
      totalDays: 0,
      activeDays: [],
      lastActivityAt: 0,
      lastActivityKind: 'app',
    };
  }
  try {
    const raw = window.localStorage.getItem(STREAK_META_KEY);
    if (!raw) {
      return {
        bestStreak: 0,
        totalDays: 0,
        activeDays: [],
        lastActivityAt: 0,
        lastActivityKind: 'app',
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredStreakMeta>;
    return {
      bestStreak: typeof parsed.bestStreak === 'number' && parsed.bestStreak >= 0 ? parsed.bestStreak : 0,
      totalDays: typeof parsed.totalDays === 'number' && parsed.totalDays >= 0 ? parsed.totalDays : 0,
      activeDays: Array.isArray(parsed.activeDays)
        ? parsed.activeDays.filter((x) => typeof x === 'string').slice(-30)
        : [],
      lastActivityAt:
        typeof parsed.lastActivityAt === 'number' && Number.isFinite(parsed.lastActivityAt)
          ? parsed.lastActivityAt
          : 0,
      lastActivityKind:
        parsed.lastActivityKind === 'scripture' ||
        parsed.lastActivityKind === 'bible' ||
        parsed.lastActivityKind === 'prayer' ||
        parsed.lastActivityKind === 'fellowship' ||
        parsed.lastActivityKind === 'app'
          ? parsed.lastActivityKind
          : 'app',
    };
  } catch {
    return {
      bestStreak: 0,
      totalDays: 0,
      activeDays: [],
      lastActivityAt: 0,
      lastActivityKind: 'app',
    };
  }
}

function saveMeta(meta: StoredStreakMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STREAK_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

export function getLastActivityTimestamp(): number {
  return loadMeta().lastActivityAt;
}

export function getStreakSnapshot(): StreakSnapshot {
  const growth = loadGrowthStore();
  const meta = loadMeta();
  const today = getTodayIso();
  const yesterday = getYesterdayIso();

  const isStillAlive = growth.lastCheckInDate === today || growth.lastCheckInDate === yesterday;
  const currentStreak = isStillAlive ? Math.max(0, growth.streakCount) : 0;
  const checkedInToday = growth.lastCheckInDate === today;
  const bestStreak = Math.max(meta.bestStreak, currentStreak);
  const totalDays = Math.max(meta.totalDays, currentStreak);

  // Build Mon -> Sun week strip for current local week
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 = Sun ... 6 = Sat
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const activeSet = new Set(meta.activeDays);
  if (checkedInToday) activeSet.add(today);
  if (growth.lastCheckInDate) activeSet.add(growth.lastCheckInDate);

  const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const weekDays = dayLabels.map((label, idx) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset + idx);
    const iso = toLocalIso(d);
    return {
      iso,
      label,
      done: activeSet.has(iso),
      isToday: iso === today,
    };
  });

  const nextMilestone =
    STREAK_MILESTONES.find((m) => m.days > currentStreak) ??
    STREAK_MILESTONES[STREAK_MILESTONES.length - 1];
  const passedMilestones = STREAK_MILESTONES.filter((m) => m.days <= currentStreak);
  const currentBadge = passedMilestones.length ? passedMilestones[passedMilestones.length - 1] : null;
  const prevTarget = currentBadge?.days ?? 0;
  const span = Math.max(1, nextMilestone.days - prevTarget);
  const progressPercent =
    currentStreak >= nextMilestone.days
      ? 100
      : Math.min(100, Math.max(6, Math.round(((currentStreak - prevTarget) / span) * 100)));

  const hoursSinceLastActivity = meta.lastActivityAt
    ? Math.max(0, (Date.now() - meta.lastActivityAt) / 3_600_000)
    : 0;

  let encouragement = 'Read today’s verse or open the Bible to start your streak!';
  if (checkedInToday && currentBadge && currentBadge.days === currentStreak) {
    encouragement = currentBadge.encouragement;
  } else if (checkedInToday && currentStreak === 1) {
    encouragement = 'Awesome start today! Come back tomorrow to make it 2 days.';
  } else if (checkedInToday) {
    const remaining = Math.max(0, nextMilestone.days - currentStreak);
    encouragement =
      remaining > 0
        ? `${remaining} more ${remaining === 1 ? 'day' : 'days'} to unlock “${nextMilestone.title}”!`
        : 'Grace upon grace — keep glowing!';
  } else if (currentStreak > 0) {
    encouragement = `Keep your ${currentStreak}-day flame glowing with a quick verse today!`;
  }

  return {
    currentStreak,
    bestStreak,
    totalDays,
    checkedInToday,
    lastActivityAt: meta.lastActivityAt,
    lastActivityKind: meta.lastActivityKind,
    hoursSinceLastActivity,
    nextMilestone,
    currentBadge,
    progressPercent,
    weekDays,
    encouragement,
  };
}

/**
 * Records meaningful fellowship engagement (reading Daily Scripture, opening Bible,
 * praying, visiting fellowship resources), keeps the Growth tab streak in sync,
 * and notifies listeners so UI & 20-hour inactivity reminders refresh immediately.
 */
export function recordFellowshipActivity(kind: StreakActivityKind): StreakSnapshot {
  const today = getTodayIso();
  const yesterday = getYesterdayIso();
  const nowMs = Date.now();

  const meta = loadMeta();
  const growth = loadGrowthStore();

  // Only count meaningful devotional actions toward incrementing the daily streak
  // (merely opening the shell still refreshes lastActivityAt to reset the 20h reminder!)
  const countsForDailyCheckIn =
    kind === 'scripture' || kind === 'bible' || kind === 'prayer' || kind === 'fellowship';

  let nextStreak = growth.streakCount;
  let nextLastCheckIn = growth.lastCheckInDate;
  const activeSet = new Set(meta.activeDays);
  let totalDays = meta.totalDays;

  if (countsForDailyCheckIn && growth.lastCheckInDate !== today) {
    nextStreak = growth.lastCheckInDate === yesterday ? growth.streakCount + 1 : 1;
    nextLastCheckIn = today;
    activeSet.add(today);
    totalDays += 1;

    saveGrowthStore({
      ...growth,
      streakCount: nextStreak,
      lastCheckInDate: nextLastCheckIn,
    });
  }

  const nextMeta: StoredStreakMeta = {
    bestStreak: Math.max(meta.bestStreak, nextStreak),
    totalDays: Math.max(totalDays, nextStreak),
    activeDays: Array.from(activeSet).sort().slice(-30),
    lastActivityAt: nowMs,
    lastActivityKind: kind,
  };
  saveMeta(nextMeta);

  const snapshot = getStreakSnapshot();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<StreakSnapshot>(STREAK_EVENT, { detail: snapshot }));
  }
  return snapshot;
}

export function subscribeStreakChanges(cb: (snapshot: StreakSnapshot) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<StreakSnapshot>;
    cb(custom.detail ?? getStreakSnapshot());
  };
  window.addEventListener(STREAK_EVENT, handler);
  return () => window.removeEventListener(STREAK_EVENT, handler);
}
