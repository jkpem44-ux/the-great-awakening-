/**
 * Local + cloud-synced store for non-monetary, ministry-scoped Bible study rewards:
 * study tokens, collectible Scripture cards, quiz progress, and progressive milestone badges.
 */

import { mirrorSetStorageItem } from './persistentStorage';

export interface FaithGrowthState {
  tokens: number;
  unlockedCardIds: string[];
  quizBestScore: number; // 0..100 percentage
  quizCompletedIds: string[];
  completedPlansCount: number;
  unlockedBadgeIds: string[];
  notesMilestoneMax: number;
  highlightsMilestoneMax: number;
  // Kept for backward compatibility with existing Firestore rules/docs
  verseOrderCompletedIds: string[];
  memoryBestMoves: number;
  memoryWins: number;
  updatedAt: string;
}

export const DEFAULT_FAITH_GROWTH: FaithGrowthState = {
  tokens: 20, // warm starter gift so members can unlock their first card right away
  unlockedCardIds: ['joel-2-28'],
  quizBestScore: 0,
  quizCompletedIds: [],
  completedPlansCount: 0,
  unlockedBadgeIds: [],
  notesMilestoneMax: 0,
  highlightsMilestoneMax: 0,
  verseOrderCompletedIds: [],
  memoryBestMoves: 0,
  memoryWins: 0,
  updatedAt: new Date(0).toISOString(),
};

const STORAGE_KEY = 'ga_faith_growth_rewards_v1';
const EVENT_NAME = 'ga-faith-growth-updated';

function uniqueStrings(list: unknown, maxLen: number): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 60);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxLen) break;
  }
  return out;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeFaithGrowth(raw: Partial<FaithGrowthState>): FaithGrowthState {
  const unlocked = uniqueStrings(raw.unlockedCardIds, 100);
  if (!unlocked.includes('joel-2-28')) {
    unlocked.unshift('joel-2-28');
  }
  return {
    tokens: clampInt(raw.tokens, 0, 1000000, DEFAULT_FAITH_GROWTH.tokens),
    unlockedCardIds: unlocked,
    quizBestScore: clampInt(raw.quizBestScore, 0, 100, 0),
    quizCompletedIds: uniqueStrings(raw.quizCompletedIds, 200),
    completedPlansCount: clampInt(raw.completedPlansCount, 0, 500, 0),
    unlockedBadgeIds: uniqueStrings(raw.unlockedBadgeIds, 100),
    notesMilestoneMax: clampInt(raw.notesMilestoneMax, 0, 50000, 0),
    highlightsMilestoneMax: clampInt(raw.highlightsMilestoneMax, 0, 50000, 0),
    verseOrderCompletedIds: uniqueStrings(raw.verseOrderCompletedIds, 100),
    memoryBestMoves: clampInt(raw.memoryBestMoves, 0, 500, 0),
    memoryWins: clampInt(raw.memoryWins, 0, 10000, 0),
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : DEFAULT_FAITH_GROWTH.updatedAt,
  };
}

export function loadFaithGrowthState(): FaithGrowthState {
  if (typeof window === 'undefined') return DEFAULT_FAITH_GROWTH;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FAITH_GROWTH;
    const parsed = JSON.parse(raw) as Partial<FaithGrowthState>;
    return sanitizeFaithGrowth(parsed);
  } catch {
    return DEFAULT_FAITH_GROWTH;
  }
}

export function saveFaithGrowthState(next: FaithGrowthState, emit = true): void {
  const clean = sanitizeFaithGrowth({
    ...next,
    updatedAt: next.updatedAt || new Date().toISOString(),
  });
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(clean);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    mirrorSetStorageItem(STORAGE_KEY, serialized);
    if (emit) {
      window.dispatchEvent(new CustomEvent<FaithGrowthState>(EVENT_NAME, { detail: clean }));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeFaithGrowth(cb: (state: FaithGrowthState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<FaithGrowthState>;
    cb(custom.detail ?? loadFaithGrowthState());
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === STORAGE_KEY) cb(loadFaithGrowthState());
  };
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', onStorage);
  };
}

export function unlockScriptureCard(
  cardId: string,
  costTokens: number
): { ok: boolean; state: FaithGrowthState; reason?: string } {
  const current = loadFaithGrowthState();
  if (current.unlockedCardIds.includes(cardId)) {
    return { ok: true, state: current };
  }
  if (current.tokens < costTokens) {
    return {
      ok: false,
      state: current,
      reason: `Need ${costTokens - current.tokens} more study tokens.`,
    };
  }
  const next = sanitizeFaithGrowth({
    ...current,
    tokens: current.tokens - costTokens,
    unlockedCardIds: [...current.unlockedCardIds, cardId],
    updatedAt: new Date().toISOString(),
  });
  saveFaithGrowthState(next);
  return { ok: true, state: next };
}

export function recordQuizResult(
  scorePercent: number,
  newlyCorrectIds: string[],
  tokensEarned: number
): FaithGrowthState {
  const current = loadFaithGrowthState();
  const mergedQuizIds = uniqueStrings([...current.quizCompletedIds, ...newlyCorrectIds], 200);
  const next = sanitizeFaithGrowth({
    ...current,
    tokens: current.tokens + Math.max(0, Math.round(tokensEarned)),
    quizBestScore: Math.max(current.quizBestScore, Math.round(scorePercent)),
    quizCompletedIds: mergedQuizIds,
    updatedAt: new Date().toISOString(),
  });
  saveFaithGrowthState(next);
  return next;
}

export function syncStudyMilestones(counts: {
  notes: number;
  highlights: number;
  plansCompleted: number;
  earnedBadgeIds: string[];
}): { newlyUnlockedCount: number; state: FaithGrowthState } {
  const current = loadFaithGrowthState();
  const prevSet = new Set(current.unlockedBadgeIds);
  const newlyUnlocked = counts.earnedBadgeIds.filter((id) => !prevSet.has(id));
  const nextNotesMax = Math.max(current.notesMilestoneMax, counts.notes);
  const nextHlMax = Math.max(current.highlightsMilestoneMax, counts.highlights);
  const nextPlans = Math.max(current.completedPlansCount, counts.plansCompleted);
  const mergedBadges = uniqueStrings([...current.unlockedBadgeIds, ...counts.earnedBadgeIds], 100);

  if (
    newlyUnlocked.length === 0 &&
    nextNotesMax === current.notesMilestoneMax &&
    nextHlMax === current.highlightsMilestoneMax &&
    nextPlans === current.completedPlansCount
  ) {
    return { newlyUnlockedCount: 0, state: current };
  }

  // Reward 5 non-monetary study tokens for each newly earned milestone badge
  const next = sanitizeFaithGrowth({
    ...current,
    tokens: current.tokens + newlyUnlocked.length * 5,
    completedPlansCount: nextPlans,
    notesMilestoneMax: nextNotesMax,
    highlightsMilestoneMax: nextHlMax,
    unlockedBadgeIds: mergedBadges,
    updatedAt: new Date().toISOString(),
  });
  saveFaithGrowthState(next);
  return { newlyUnlockedCount: newlyUnlocked.length, state: next };
}

export function mergeCloudFaithGrowth(
  local: FaithGrowthState,
  cloud: FaithGrowthState | null
): FaithGrowthState {
  if (!cloud) return sanitizeFaithGrowth(local);
  const unlockedCardIds = uniqueStrings([...local.unlockedCardIds, ...cloud.unlockedCardIds], 100);
  const quizCompletedIds = uniqueStrings([...local.quizCompletedIds, ...cloud.quizCompletedIds], 200);
  const unlockedBadgeIds = uniqueStrings([...local.unlockedBadgeIds, ...cloud.unlockedBadgeIds], 100);
  const verseOrderCompletedIds = uniqueStrings(
    [...local.verseOrderCompletedIds, ...cloud.verseOrderCompletedIds],
    100
  );
  const bestMoves =
    local.memoryBestMoves > 0 && cloud.memoryBestMoves > 0
      ? Math.min(local.memoryBestMoves, cloud.memoryBestMoves)
      : Math.max(local.memoryBestMoves, cloud.memoryBestMoves);

  return sanitizeFaithGrowth({
    tokens: Math.max(local.tokens, cloud.tokens),
    unlockedCardIds,
    quizBestScore: Math.max(local.quizBestScore, cloud.quizBestScore),
    quizCompletedIds,
    completedPlansCount: Math.max(local.completedPlansCount, cloud.completedPlansCount),
    unlockedBadgeIds,
    notesMilestoneMax: Math.max(local.notesMilestoneMax, cloud.notesMilestoneMax),
    highlightsMilestoneMax: Math.max(local.highlightsMilestoneMax, cloud.highlightsMilestoneMax),
    verseOrderCompletedIds,
    memoryBestMoves: bestMoves,
    memoryWins: Math.max(local.memoryWins, cloud.memoryWins),
    updatedAt: local.updatedAt > cloud.updatedAt ? local.updatedAt : cloud.updatedAt,
  });
}
