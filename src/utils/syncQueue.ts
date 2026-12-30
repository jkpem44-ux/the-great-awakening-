/**
 * Lightweight offline-first sync queue backed by localStorage.
 * Tracks pending cloud backup jobs (preferences, faith growth, highlights,
 * notes, prayer receipts) so members can see "N items waiting to sync",
 * auto-flush when reconnected, and get a safety warning before signing out.
 */

import { mirrorSetStorageItem } from './persistentStorage';

export type SyncQueueKind =
  | 'appPrefs'
  | 'faithGrowth'
  | 'bibleHighlight'
  | 'bibleNote'
  | 'studyState'
  | 'leaderQuote';

export interface SyncQueueItem {
  id: string; // dedupe key, e.g. "appPrefs:main"
  kind: SyncQueueKind;
  queuedAt: string;
}

const SYNC_QUEUE_KEY = 'ga_offline_sync_queue_v1';
const SYNC_QUEUE_EVENT = 'ga-sync-queue-updated';
const MAX_QUEUE_ITEMS = 150;

export function loadSyncQueue(): SyncQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SyncQueueItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SyncQueueItem).id === 'string' &&
        typeof (item as SyncQueueItem).kind === 'string'
    );
  } catch {
    return [];
  }
}

function saveSyncQueue(items: SyncQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = items.slice(-MAX_QUEUE_ITEMS);
    const serialized = JSON.stringify(trimmed);
    window.localStorage.setItem(SYNC_QUEUE_KEY, serialized);
    mirrorSetStorageItem(SYNC_QUEUE_KEY, serialized);
    window.dispatchEvent(new CustomEvent<number>(SYNC_QUEUE_EVENT, { detail: trimmed.length }));
  } catch {
    // ignore quota errors
  }
}

export function getSyncQueueCount(): number {
  return loadSyncQueue().length;
}

export function enqueueSyncItem(kind: SyncQueueKind, id = `${kind}:main`): void {
  const existing = loadSyncQueue().filter((i) => i.id !== id);
  existing.push({ id, kind, queuedAt: new Date().toISOString() });
  saveSyncQueue(existing);
}

export function clearSyncItem(id: string): void {
  const existing = loadSyncQueue();
  const next = existing.filter((i) => i.id !== id);
  if (next.length !== existing.length) {
    saveSyncQueue(next);
  }
}

export function clearSyncItemsByKind(kind: SyncQueueKind): void {
  const existing = loadSyncQueue();
  const next = existing.filter((i) => i.kind !== kind);
  if (next.length !== existing.length) {
    saveSyncQueue(next);
  }
}

export function subscribeSyncQueueCount(cb: (count: number) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const custom = ev as CustomEvent<number>;
    cb(typeof custom.detail === 'number' ? custom.detail : getSyncQueueCount());
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === SYNC_QUEUE_KEY) cb(getSyncQueueCount());
  };
  window.addEventListener(SYNC_QUEUE_EVENT, handler);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SYNC_QUEUE_EVENT, handler);
    window.removeEventListener('storage', onStorage);
  };
}
