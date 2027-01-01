import { Capacitor } from '@capacitor/core';
import { mirrorSetStorageItem } from './persistentStorage';

const LIVE_VERSION_URL = 'https://the-great-awakening.fellowship-c.workers.dev/version.json';
const DISMISSED_VERSION_KEY = 'ga_dismissed_apk_version_v1';
const LAST_LIVE_SYNC_KEY = 'ga_last_live_sync_at_v1';
const LAST_APPLIED_VERSION_KEY = 'ga_last_applied_version_v1';
const LAST_GOOD_VERSION_KEY = 'ga_last_good_version_v1';
export const LIVE_CONTENT_REFRESH_EVENT = 'ga-live-content-refresh';
export const UPDATE_APPLIED_EVENT = 'ga-update-applied';

// Populated automatically by Vite / GitHub Actions as "1.<run_number>".
export const CURRENT_APP_VERSION =
  String(
    (import.meta.env as Record<string, string | undefined>).VITE_APP_VERSION ?? ''
  ).trim() || '1.0';

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string | null;
  downloadUrl: string;
  publishedAt: string | null;
  checkedAt: number;
  mode?: 'live-refresh' | 'native-required' | 'up-to-date';
  bundleHash?: string | null;
  nativeRequired?: boolean;
  notes?: string | null;
}

interface VersionManifest {
  version?: string;
  builtAt?: string;
  bundleHash?: string;
  nativeRequired?: boolean;
  minNativeVersion?: string;
  notes?: string;
}

function validateManifestIntegrity(data: unknown): VersionManifest | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.version !== 'string' || !/^[vV]?\d+(?:\.\d+)*$/.test(obj.version.trim())) {
    return null;
  }
  return {
    version: obj.version.trim().replace(/^v/i, ''),
    builtAt: typeof obj.builtAt === 'string' ? obj.builtAt : undefined,
    bundleHash: typeof obj.bundleHash === 'string' ? obj.bundleHash.slice(0, 64) : undefined,
    nativeRequired: Boolean(obj.nativeRequired),
    minNativeVersion: typeof obj.minNativeVersion === 'string' ? obj.minNativeVersion.trim() : undefined,
    notes: typeof obj.notes === 'string' ? obj.notes.slice(0, 280) : undefined,
  };
}

export function isApkUpdateSupported(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getDismissedApkVersion(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(DISMISSED_VERSION_KEY);
  } catch {
    return null;
  }
}

export function dismissApkUpdateVersion(version: string | null): void {
  if (typeof window === 'undefined' || !version) return;
  try {
    window.localStorage.setItem(DISMISSED_VERSION_KEY, version.trim());
  } catch {
    // ignore storage errors
  }
}

function parseVersionParts(version: string): number[] {
  const cleaned = version.replace(/^v/i, '').trim();
  return cleaned
    .split('.')
    .map((part) => {
      const n = parseInt(part, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
}

export function isVersionNewer(latest: string, current: string): boolean {
  const a = parseVersionParts(latest);
  const b = parseVersionParts(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const ai = a[i] ?? 0;
    const bi = b[i] ?? 0;
    if (ai > bi) return true;
    if (ai < bi) return false;
  }
  return false;
}

export function triggerLiveContentRefresh(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_LIVE_SYNC_KEY, String(Date.now()));
    window.dispatchEvent(new CustomEvent(LIVE_CONTENT_REFRESH_EVENT));
  } catch {
    // non-fatal
  }
}

export function getLastLiveSyncTimestamp(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_LIVE_SYNC_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function subscribeLiveContentRefresh(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb();
  window.addEventListener(LIVE_CONTENT_REFRESH_EVENT, handler);
  return () => window.removeEventListener(LIVE_CONTENT_REFRESH_EVENT, handler);
}

/**
 * Checks whether a newer app version has just taken effect since the user's previous session.
 * Emits UPDATE_APPLIED_EVENT once per genuinely new version so the UI shows a brief toast
 * ONLY when an update actually applied.
 */
export function detectAndAnnounceAppliedUpdate(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const prev = window.localStorage.getItem(LAST_APPLIED_VERSION_KEY);
    if (!prev) {
      window.localStorage.setItem(LAST_APPLIED_VERSION_KEY, CURRENT_APP_VERSION);
      return null;
    }
    if (prev !== CURRENT_APP_VERSION && isVersionNewer(CURRENT_APP_VERSION, prev)) {
      window.localStorage.setItem(LAST_APPLIED_VERSION_KEY, CURRENT_APP_VERSION);
      window.dispatchEvent(
        new CustomEvent<{ version: string }>(UPDATE_APPLIED_EVENT, {
          detail: { version: CURRENT_APP_VERSION },
        })
      );
      return CURRENT_APP_VERSION;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function subscribeUpdateApplied(cb: (version: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent<{ version?: string }>).detail;
    if (detail?.version) cb(detail.version);
  };
  window.addEventListener(UPDATE_APPLIED_EVENT, handler);
  return () => window.removeEventListener(UPDATE_APPLIED_EVENT, handler);
}

/**
 * Checks for seamless in-app / web updates without ever prompting Android users
 * to open a browser and re-download an APK.
 * - On Web / PWA: checks service worker + /version.json and triggers silent auto-update.
 * - On Native Android: refreshes live Fellowship content online and checks remote version.json.
 */
export async function checkForApkUpdate(): Promise<AppUpdateInfo> {
  const now = Date.now();
  const isNative = isApkUpdateSupported();

  // Fail gracefully when offline without throwing or stalling UI
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      hasUpdate: false,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: CURRENT_APP_VERSION,
      downloadUrl: '',
      publishedAt: null,
      checkedAt: now,
      mode: 'up-to-date',
    };
  }

  // Signal live content refresh (e.g., approved testimonies & daily data) when online
  triggerLiveContentRefresh();

  // Web / PWA: verify manifest integrity and stage Service Worker update silently in background
  if (!isNative) {
    let swHasWaiting = false;
    try {
      const reg = await Promise.race([
        navigator.serviceWorker?.getRegistration() ?? Promise.resolve(undefined),
        new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), 4000)),
      ]);
      if (reg) {
        await Promise.race([
          reg.update(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 4500)),
        ]);
        swHasWaiting = Boolean(reg.waiting);
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch (err) {
      console.warn('Service worker update check skipped:', err);
    }

    const webController = new AbortController();
    const webTimeout = window.setTimeout(() => webController.abort(), 5000);
    let manifest: VersionManifest | null = null;
    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        signal: webController.signal,
      });
      if (res.ok) {
        manifest = validateManifestIntegrity(await res.json());
        try {
          window.localStorage.setItem(LAST_LIVE_SYNC_KEY, String(Date.now()));
        } catch {
          // non-fatal
        }
      }
    } catch (err) {
      console.warn('Web version check unavailable:', err);
    } finally {
      window.clearTimeout(webTimeout);
    }

    const latestVersion = manifest?.version || CURRENT_APP_VERSION;
    const newer = Boolean(manifest?.version && isVersionNewer(manifest.version, CURRENT_APP_VERSION));
    const hasUpdate = swHasWaiting || newer;

    if (newer && manifest?.version) {
      void import('./fellowshipNotifications')
        .then(({ sendUpdateReadyLocalNotification }) =>
          sendUpdateReadyLocalNotification(manifest!.version!, false)
        )
        .catch((err) => {
          console.warn('Update-ready notification skipped:', err);
        });
    }

    return {
      hasUpdate,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion,
      downloadUrl: '',
      publishedAt: manifest?.builtAt ?? null,
      checkedAt: now,
      bundleHash: manifest?.bundleHash ?? null,
      nativeRequired: false,
      notes: manifest?.notes ?? null,
      mode: hasUpdate ? 'live-refresh' : 'up-to-date',
    };
  }

  // Native Android: NEVER redirect users out to Chrome!
  // Silently check remote version manifest, verify integrity, and notify in-app if a rare native APK update is required.
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6000);
  let manifest: VersionManifest | null = null;

  try {
    const res = await fetch(`${LIVE_VERSION_URL}?t=${now}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.ok) {
      manifest = validateManifestIntegrity(await res.json());
      try {
        window.localStorage.setItem(LAST_LIVE_SYNC_KEY, String(Date.now()));
      } catch {
        // non-fatal
      }
    } else {
      console.warn(`Update manifest returned HTTP ${res.status}`);
    }
  } catch (err) {
    console.warn('Native version manifest check failed:', err);
  } finally {
    window.clearTimeout(timeout);
  }

  const latestVersion = manifest?.version || CURRENT_APP_VERSION;
  const newer = Boolean(manifest?.version && isVersionNewer(manifest.version, CURRENT_APP_VERSION));
  const requiresNativeApk = Boolean(
    manifest &&
      ((manifest.nativeRequired && newer) ||
        (manifest.minNativeVersion && isVersionNewer(manifest.minNativeVersion, CURRENT_APP_VERSION)))
  );
  const hasUpdate = requiresNativeApk || newer;

  if (hasUpdate && manifest?.version) {
    void import('./fellowshipNotifications')
      .then(({ sendUpdateReadyLocalNotification }) =>
        sendUpdateReadyLocalNotification(manifest!.version!, requiresNativeApk)
      )
      .catch((err) => {
        console.warn('Native update-ready notification skipped:', err);
      });
  }

  return {
    hasUpdate,
    currentVersion: CURRENT_APP_VERSION,
    latestVersion,
    downloadUrl: '',
    publishedAt: manifest?.builtAt ?? null,
    checkedAt: now,
    bundleHash: manifest?.bundleHash ?? null,
    nativeRequired: requiresNativeApk,
    notes: manifest?.notes ?? null,
    mode: requiresNativeApk ? 'native-required' : newer ? 'live-refresh' : 'up-to-date',
  };
}

export function getLastGoodVersion(): string {
  if (typeof window === 'undefined') return CURRENT_APP_VERSION;
  try {
    return window.localStorage.getItem(LAST_GOOD_VERSION_KEY) || CURRENT_APP_VERSION;
  } catch {
    return CURRENT_APP_VERSION;
  }
}

export function markCurrentBundleHealthy(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_GOOD_VERSION_KEY, CURRENT_APP_VERSION);
    mirrorSetStorageItem(LAST_GOOD_VERSION_KEY, CURRENT_APP_VERSION);
    window.sessionStorage.removeItem('ga_boot_retry_count');
  } catch {
    // non-fatal
  }
}

/**
 * Safe non-destructive OTA bundle rollback & cache recovery.
 * Unregisters stalled/broken web Service Workers and clears UI shell caches while
 * strictly preserving offline Bible scripture, notes, highlights, streaks, rewards,
 * preferences, and Firebase sign-in. Never forces an APK uninstall.
 */
export async function performSafeBundleRollback(reloadAfter = true): Promise<{
  clearedCaches: number;
  unregisteredWorkers: number;
  restoredVersion: string;
}> {
  const restoredVersion = getLastGoodVersion();
  let clearedCaches = 0;
  let unregisteredWorkers = 0;

  if (typeof window !== 'undefined') {
    if ('serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          if (await reg.unregister()) {
            unregisteredWorkers += 1;
          }
        }
      } catch {
        // non-fatal
      }
    }

    if ('caches' in window) {
      try {
        const names = await window.caches.keys();
        for (const name of names) {
          // Strictly preserve bundled offline Bible scripture caches
          if (name.includes('bible-scripture')) continue;
          if (await window.caches.delete(name)) {
            clearedCaches += 1;
          }
        }
      } catch {
        // non-fatal
      }
    }

    if (reloadAfter) {
      window.setTimeout(() => {
        window.location.reload();
      }, 250);
    }
  }

  return { clearedCaches, unregisteredWorkers, restoredVersion };
}

