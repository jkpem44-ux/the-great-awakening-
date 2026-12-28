export type PersonalPrayerCategory =
  | 'Personal'
  | 'Family'
  | 'Healing'
  | 'Guidance'
  | 'Studies / Work'
  | 'Fellowship';

export interface PersonalPrayerItem {
  id: string;
  title: string;
  details: string;
  category: PersonalPrayerCategory;
  createdAt: string;
  answeredAt?: string;
}

export interface GrowthStore {
  completedDays: Record<string, number[]>; // planId -> completed day numbers
  streakCount: number;
  lastCheckInDate: string | null; // YYYY-MM-DD local
  masteredMemoryRefs: string[];
  personalPrayers: PersonalPrayerItem[];
}

const GROWTH_KEY = 'ga_fellowship_growth_v1';

export const DEFAULT_GROWTH_STORE: GrowthStore = {
  completedDays: {},
  streakCount: 0,
  lastCheckInDate: null,
  masteredMemoryRefs: [],
  personalPrayers: [],
};

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayIsoLocal(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadGrowthStore(): GrowthStore {
  try {
    const raw = window.localStorage.getItem(GROWTH_KEY);
    if (!raw) return DEFAULT_GROWTH_STORE;
    const parsed = JSON.parse(raw) as Partial<GrowthStore>;
    return {
      completedDays:
        parsed.completedDays && typeof parsed.completedDays === 'object'
          ? parsed.completedDays
          : {},
      streakCount: typeof parsed.streakCount === 'number' ? parsed.streakCount : 0,
      lastCheckInDate: typeof parsed.lastCheckInDate === 'string' ? parsed.lastCheckInDate : null,
      masteredMemoryRefs: Array.isArray(parsed.masteredMemoryRefs)
        ? parsed.masteredMemoryRefs.filter((r) => typeof r === 'string')
        : [],
      personalPrayers: Array.isArray(parsed.personalPrayers)
        ? parsed.personalPrayers.filter(
            (p) => p && typeof p.id === 'string' && typeof p.title === 'string'
          )
        : [],
    };
  } catch {
    return DEFAULT_GROWTH_STORE;
  }
}

export function saveGrowthStore(store: GrowthStore): void {
  try {
    window.localStorage.setItem(GROWTH_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export function togglePlanDay(store: GrowthStore, planId: string, day: number): GrowthStore {
  const existing = store.completedDays[planId] ?? [];
  const isCompleted = existing.includes(day);
  const nextDays = isCompleted
    ? existing.filter((d) => d !== day)
    : [...existing, day].sort((a, b) => a - b);

  let streakCount = store.streakCount;
  let lastCheckInDate = store.lastCheckInDate;

  if (!isCompleted) {
    const today = getTodayIsoLocal();
    if (lastCheckInDate !== today) {
      streakCount = lastCheckInDate === getYesterdayIsoLocal() ? streakCount + 1 : 1;
      lastCheckInDate = today;
    }
  }

  return {
    ...store,
    completedDays: {
      ...store.completedDays,
      [planId]: nextDays,
    },
    streakCount,
    lastCheckInDate,
  };
}
