/**
 * Zero-dependency IndexedDB persistence mirror & binary media vault.
 * - Synchronizes critical localStorage keys into IndexedDB (`ga_fellowship_idb_v1`)
 *   so Android WebView / Safari ITP cache pressure never wipes user preferences,
 *   notification settings, offline sync queues, faith growth rewards, or quote drafts.
 * - Stores full-resolution quote card images in IndexedDB `media` store so large
 *   base64 assets never hit localStorage's ~5MB quota or get truncated.
 */

const IDB_NAME = 'ga_fellowship_idb_v1';
const IDB_VERSION = 1;
const KV_STORE = 'kv';
const MEDIA_STORE = 'media';

export const MIRRORED_STORAGE_KEYS = [
  'ga_user_preferences_v1',
  'ga_notification_prefs_v1',
  'ga_offline_sync_queue_v1',
  'ga_faith_growth_rewards_v1',
  'ga_quotes_sample_gate_v1',
  'ga_leader_quotes_vault_v1',
  'ga_five_day_local_alerts_v1',
  'ga_kjv_study_store_v1',
  'ga_bible_ui_prefs_v2',
  'ga_last_good_version_v1',
] as const;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openPersistentDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(KV_STORE)) {
          db.createObjectStore(KV_STORE);
        }
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          db.createObjectStore(MEDIA_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export function mirrorSetStorageItem(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  void openPersistentDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).put(value, key);
    } catch {
      // Non-fatal fallback to localStorage
    }
  });
}

export function mirrorRemoveStorageItem(key: string): void {
  if (typeof window === 'undefined') return;
  void openPersistentDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).delete(key);
    } catch {
      // Non-fatal
    }
  });
}

/**
 * Hydrates missing or evicted localStorage keys from IndexedDB on startup,
 * and backfills IndexedDB from any existing localStorage keys.
 * Bounded by a tight timeout so startup rendering is never delayed.
 */
export async function hydratePersistentStorage(timeoutMs = 220): Promise<void> {
  if (typeof window === 'undefined') return;

  const hydrateWork = (async () => {
    const db = await openPersistentDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(KV_STORE, 'readwrite');
        const store = tx.objectStore(KV_STORE);
        let pending = MIRRORED_STORAGE_KEYS.length;
        const done = () => {
          pending -= 1;
          if (pending <= 0) resolve();
        };

        for (const key of MIRRORED_STORAGE_KEYS) {
          const req = store.get(key);
          req.onsuccess = () => {
            try {
              const idbVal = typeof req.result === 'string' ? req.result : null;
              const lsVal = window.localStorage.getItem(key);
              if (!lsVal && idbVal) {
                window.localStorage.setItem(key, idbVal);
              } else if (lsVal && !idbVal) {
                store.put(lsVal, key);
              }
            } catch {
              // ignore storage quota errors
            }
            done();
          };
          req.onerror = done;
        }
      } catch {
        resolve();
      }
    });
  })();

  await Promise.race([
    hydrateWork,
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export async function saveOfflineMediaUrl(mediaKey: string, dataUrl: string): Promise<boolean> {
  if (!mediaKey || !dataUrl) return false;
  const db = await openPersistentDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).put(dataUrl, mediaKey);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadOfflineMediaUrl(mediaKey: string): Promise<string | null> {
  if (!mediaKey) return null;
  const db = await openPersistentDb();
  if (!db) return null;
  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(mediaKey);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteOfflineMediaUrl(mediaKey: string): Promise<void> {
  if (!mediaKey) return;
  const db = await openPersistentDb();
  if (!db) return;
  try {
    const tx = db.transaction(MEDIA_STORE, 'readwrite');
    tx.objectStore(MEDIA_STORE).delete(mediaKey);
  } catch {
    // non-fatal
  }
}
