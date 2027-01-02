import { getStudyCommentary, STUDY_COMMENTARIES } from '../data/bibleVersions';
import {
  BIBLE_OFFLINE_UPDATED_EVENT,
  getOfflineCommentarySummary,
} from './bibleOfflineDb';
import {
  downloadCommentaryPack,
  type CommentaryDownloadProgress,
} from './bibleService';

const COMPLETED_STORAGE_KEY = 'ga_offline_completed_commentaries_v1';

export interface CommentaryDownloadSnapshot {
  activeCommentaryIds: string[];
  progressByCommentary: Record<string, CommentaryDownloadProgress>;
  savedChaptersByCommentary: Record<string, number>;
  completedCommentaryIds: string[];
  catenaSavedVerses: number;
  queueingAll: boolean;
}

type Listener = (snap: CommentaryDownloadSnapshot) => void;

const listeners = new Set<Listener>();
const activeControllers = new Map<string, AbortController>();
let progressByCommentary: Record<string, CommentaryDownloadProgress> = {};
let savedChaptersByCommentary: Record<string, number> = {};
let completedSet = new Set<string>();
let catenaSavedVerses = 0;
let queueingAll = false;
let queueAbortFlag = false;
let listenersAttached = false;

function loadCompletedIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(COMPLETED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // non-fatal
  }
  return new Set();
}

function saveCompletedIds(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(Array.from(completedSet)));
  } catch {
    // non-fatal
  }
}

function buildSnapshot(): CommentaryDownloadSnapshot {
  return {
    activeCommentaryIds: Array.from(activeControllers.keys()),
    progressByCommentary: { ...progressByCommentary },
    savedChaptersByCommentary: { ...savedChaptersByCommentary },
    completedCommentaryIds: Array.from(completedSet),
    catenaSavedVerses,
    queueingAll,
  };
}

function emit(): void {
  const snap = buildSnapshot();
  listeners.forEach((fn) => fn(snap));
}

export async function refreshOfflineCommentaryStats(): Promise<void> {
  try {
    const summary = await getOfflineCommentarySummary();
    savedChaptersByCommentary = summary.savedChaptersByCommentary;
    catenaSavedVerses = summary.catenaSavedVerses;
    emit();
  } catch {
    // non-fatal
  }
}

function ensureListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  completedSet = loadCompletedIds();
  const refresh = () => {
    void refreshOfflineCommentaryStats();
  };
  window.addEventListener(BIBLE_OFFLINE_UPDATED_EVENT, refresh);
  window.addEventListener('online', refresh);
  void refreshOfflineCommentaryStats();
}

export function subscribeCommentaryDownloads(listener: Listener): () => void {
  ensureListeners();
  listeners.add(listener);
  listener(buildSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

/**
 * All 14 individual Early Church Fathers scholars share one offline ID (`church-fathers`)
 * so saving once unlocks every Church Father offline simultaneously.
 */
export function getCanonicalOfflineKey(commentaryId: string): string {
  const meta = getStudyCommentary(commentaryId);
  if (meta.provider === 'catena-db') return 'church-fathers';
  return meta.id;
}

export function isCommentaryFullySaved(
  snap: CommentaryDownloadSnapshot,
  commentaryId: string
): boolean {
  const key = getCanonicalOfflineKey(commentaryId);
  return snap.completedCommentaryIds.includes(key);
}

export function getCommentarySavedCount(
  snap: CommentaryDownloadSnapshot,
  commentaryId: string
): number {
  const key = getCanonicalOfflineKey(commentaryId);
  if (key === 'church-fathers') return snap.catenaSavedVerses;
  return snap.savedChaptersByCommentary[key] ?? 0;
}

export function stopCommentaryDownload(commentaryId: string): void {
  const key = getCanonicalOfflineKey(commentaryId);
  activeControllers.get(key)?.abort();
}

export function stopAllCommentaryDownloads(): void {
  queueAbortFlag = true;
  queueingAll = false;
  activeControllers.forEach((ctrl) => ctrl.abort());
  emit();
}

/**
 * Starts downloading a single commentary offline — supports downloading multiple
 * commentaries concurrently with independent progress bars and Pause/Resume controls.
 */
export async function startCommentaryDownload(
  commentaryId: string
): Promise<CommentaryDownloadProgress | null> {
  ensureListeners();
  const key = getCanonicalOfflineKey(commentaryId);
  const meta = getStudyCommentary(key);

  if (activeControllers.has(key)) {
    return progressByCommentary[key] ?? null;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const errProgress: CommentaryDownloadProgress = {
      commentaryId: key,
      completed: 0,
      total: 1,
      savedChapters: 0,
      currentLabel: `${meta.shortName} · Offline right now`,
      phase: 'error',
      message: 'Connect once to save this commentary offline.',
    };
    progressByCommentary = { ...progressByCommentary, [key]: errProgress };
    emit();
    return errProgress;
  }

  const controller = new AbortController();
  activeControllers.set(key, controller);
  progressByCommentary = {
    ...progressByCommentary,
    [key]: {
      commentaryId: key,
      completed: 0,
      total: 1,
      savedChapters: savedChaptersByCommentary[key] ?? 0,
      currentLabel: `Preparing ${meta.shortName}...`,
      phase: 'downloading',
    },
  };
  emit();

  try {
    const result = await downloadCommentaryPack(
      key,
      (p) => {
        progressByCommentary = { ...progressByCommentary, [key]: p };
        emit();
      },
      controller.signal
    );
    if (result.phase === 'done') {
      completedSet.add(key);
      saveCompletedIds();
    }
    return result;
  } catch {
    const errProgress: CommentaryDownloadProgress = {
      commentaryId: key,
      completed: 0,
      total: 1,
      savedChapters: savedChaptersByCommentary[key] ?? 0,
      currentLabel: `${meta.shortName} · Could not complete`,
      phase: 'error',
      message: 'Tap Download to retry from where it stopped.',
    };
    progressByCommentary = { ...progressByCommentary, [key]: errProgress };
    emit();
    return errProgress;
  } finally {
    activeControllers.delete(key);
    await refreshOfflineCommentaryStats();
    emit();
  }
}

/**
 * Queues all unsaved commentaries for permanent offline storage (2 concurrently
 * for smooth responsiveness, saving all 14 Church Fathers in one shared pack).
 */
export async function startDownloadAllCommentaries(): Promise<void> {
  ensureListeners();
  if (queueingAll) return;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emit();
    return;
  }

  const seenKeys = new Set<string>();
  const targets: string[] = [];
  for (const c of STUDY_COMMENTARIES) {
    const key = getCanonicalOfflineKey(c.id);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    if (!completedSet.has(key)) {
      // Save faster chapter/book packs before the huge shared patristic pack
      if (key === 'church-fathers') continue;
      targets.push(key);
    }
  }
  if (!completedSet.has('church-fathers')) {
    targets.push('church-fathers');
  }

  if (targets.length === 0) return;

  queueAbortFlag = false;
  queueingAll = true;
  emit();

  try {
    let cursor = 0;
    const WORKERS = 2;
    const worker = async () => {
      while (!queueAbortFlag) {
        const idx = cursor++;
        if (idx >= targets.length) break;
        const cid = targets[idx];
        if (!completedSet.has(cid)) {
          await startCommentaryDownload(cid);
        }
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, () => worker()));
  } finally {
    queueingAll = false;
    emit();
  }
}
