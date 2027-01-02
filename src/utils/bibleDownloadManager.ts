import { getBibleVersion } from '../data/bibleVersions';
import {
  BIBLE_OFFLINE_UPDATED_EVENT,
  getExpectedVersionChapters,
  getOfflineLibraryStats,
  type OfflineDownloadProgress,
  type OfflineLibraryStats,
} from './bibleOfflineDb';
import { downloadBibleVersionPack } from './bibleService';

export interface BibleDownloadSnapshot {
  activeVersionIds: string[];
  progressByVersion: Record<string, OfflineDownloadProgress>;
  stats: OfflineLibraryStats | null;
}

type Listener = (snap: BibleDownloadSnapshot) => void;

const listeners = new Set<Listener>();
const activeControllers = new Map<string, AbortController>();
let progressByVersion: Record<string, OfflineDownloadProgress> = {};
let stats: OfflineLibraryStats | null = null;
let statsListenersAttached = false;

function buildSnapshot(): BibleDownloadSnapshot {
  return {
    activeVersionIds: Array.from(activeControllers.keys()),
    progressByVersion: { ...progressByVersion },
    stats,
  };
}

function emit(): void {
  const snap = buildSnapshot();
  listeners.forEach((fn) => fn(snap));
}

export async function refreshSharedOfflineStats(): Promise<OfflineLibraryStats | null> {
  try {
    const next = await getOfflineLibraryStats();
    stats = next;
    emit();
    return next;
  } catch {
    return stats;
  }
}

function ensureGlobalListeners(): void {
  if (statsListenersAttached || typeof window === 'undefined') return;
  statsListenersAttached = true;
  const refresh = () => {
    void refreshSharedOfflineStats();
  };
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  window.addEventListener(BIBLE_OFFLINE_UPDATED_EVENT, refresh);
  void refreshSharedOfflineStats();
}

export function subscribeBibleDownloads(listener: Listener): () => void {
  ensureGlobalListeners();
  listeners.add(listener);
  listener(buildSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function isVersionFullySaved(
  currentStats: OfflineLibraryStats | null,
  versionId: string
): boolean {
  if (!currentStats) return false;
  const version = getBibleVersion(versionId);
  const expected = getExpectedVersionChapters(version.testamentScope);
  const saved = currentStats.chaptersByVersion?.[version.id] ?? 0;
  return saved >= Math.max(1, expected - 10);
}

export function getVersionSavedPercent(
  currentStats: OfflineLibraryStats | null,
  versionId: string
): number {
  if (!currentStats) return 0;
  const version = getBibleVersion(versionId);
  const expected = getExpectedVersionChapters(version.testamentScope);
  const saved = currentStats.chaptersByVersion?.[version.id] ?? 0;
  return Math.min(100, Math.round((saved / Math.max(1, expected)) * 100));
}

export function stopVersionDownload(versionId: string): void {
  const target = getBibleVersion(versionId);
  const controller = activeControllers.get(target.id);
  controller?.abort();
}

export function stopActiveBibleDownload(versionId?: string): void {
  if (versionId) {
    stopVersionDownload(versionId);
    return;
  }
  activeControllers.forEach((ctrl) => ctrl.abort());
}

/**
 * Starts a full-version offline download immediately — supports downloading
 * multiple Bible translations concurrently with independent progress and pause controls.
 */
export async function startFullVersionDownload(
  versionId: string,
  commentaryId: string
): Promise<OfflineDownloadProgress | null> {
  ensureGlobalListeners();
  const target = getBibleVersion(versionId);

  // If this exact version is already actively downloading, keep it running
  if (activeControllers.has(target.id)) {
    return progressByVersion[target.id] ?? null;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const errProgress: OfflineDownloadProgress = {
      pack: 'full',
      versionId: target.id,
      completed: 0,
      total: 1,
      currentLabel: `${target.shortName} · Offline right now`,
      phase: 'error',
      message: 'Connect once to download this Bible translation offline.',
    };
    progressByVersion = { ...progressByVersion, [target.id]: errProgress };
    emit();
    return errProgress;
  }

  const controller = new AbortController();
  activeControllers.set(target.id, controller);
  progressByVersion = {
    ...progressByVersion,
    [target.id]: {
      pack: 'full',
      versionId: target.id,
      completed: 0,
      total: getExpectedVersionChapters(target.testamentScope),
      currentLabel: `Preparing ${target.shortName}...`,
      phase: 'downloading',
    },
  };
  emit();

  try {
    const result = await downloadBibleVersionPack(
      target.id,
      'full',
      commentaryId,
      (p) => {
        progressByVersion = { ...progressByVersion, [target.id]: p };
        emit();
      },
      controller.signal
    );
    return result;
  } finally {
    activeControllers.delete(target.id);
    await refreshSharedOfflineStats();
    emit();
  }
}
