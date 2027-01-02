import { Capacitor } from '@capacitor/core';
import { ANDROID_APK_DOWNLOAD_URL } from '../data/appAccess';
import { mirrorSetStorageItem } from './persistentStorage';

const LIVE_VERSION_URL = 'https://the-great-awakening.fellowship-c.workers.dev/version.json';
const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/jkpem44-ux/the-great-awakening-/releases/tags/latest';
const GITHUB_APK_VERSION_URL =
  'https://github.com/jkpem44-ux/the-great-awakening-/releases/latest/download/apk-version.json';

const DISMISSED_VERSION_KEY = 'ga_dismissed_apk_version_v1';
const LAST_LIVE_SYNC_KEY = 'ga_last_live_sync_at_v1';
const LAST_APPLIED_VERSION_KEY = 'ga_last_applied_version_v1';
const LAST_APPLIED_HASH_KEY = 'ga_last_applied_bundle_hash_v1';
const LAST_GOOD_VERSION_KEY = 'ga_last_good_version_v1';
export const LIVE_CONTENT_REFRESH_EVENT = 'ga-live-content-refresh';
export const UPDATE_APPLIED_EVENT = 'ga-update-applied';

// Populated automatically by Vite / GitHub Actions as "1.<run_number>".
export const CURRENT_APP_VERSION =
  String(
    (import.meta.env as Record<string, string | undefined>).VITE_APP_VERSION ?? ''
  ).trim() || '1.0';

export const CURRENT_BUNDLE_HASH =
  typeof __APP_BUNDLE_HASH__ !== 'undefined' ? String(__APP_BUNDLE_HASH__ || '') : '';
export const CURRENT_BUILT_AT =
  typeof __APP_BUILT_AT__ !== 'undefined' ? String(__APP_BUILT_AT__ || '') : '';

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string | null;
  downloadUrl: string;
  publishedAt: string | null;
  checkedAt: number;
  mode?: 'live-refresh' | 'native-apk' | 'native-required' | 'up-to-date';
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

interface GitHubLatestRelease {
  tag_name?: string;
  name?: string;
  published_at?: string;
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
  }>;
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
    minNativeVersion:
      typeof obj.minNativeVersion === 'string' ? obj.minNativeVersion.trim() : undefined,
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
  return cleaned.split('.').map((part) => {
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

export function cleanupUpdateQueryParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_r') || url.searchParams.has('_v')) {
      url.searchParams.delete('_r');
      url.searchParams.delete('_v');
      window.history.replaceState(window.history.state, '', url.toString());
    }
  } catch {
    // ignore URL errors
  }
}

function isUserTypingInField(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return el.isContentEditable === true;
}

const AUTO_RELOAD_HASH_KEY = 'ga_auto_reload_target_hash_v1';
const AUTO_RELOAD_AT_KEY = 'ga_auto_reload_at_v1';

/**
 * Checks whether a newer app version or web bundle has just taken effect since the previous session.
 */
export function detectAndAnnounceAppliedUpdate(): string | null {
  if (typeof window === 'undefined') return null;
  cleanupUpdateQueryParams();
  try {
    const prevVersion = window.localStorage.getItem(LAST_APPLIED_VERSION_KEY);
    const prevHash = window.localStorage.getItem(LAST_APPLIED_HASH_KEY);

    if (!prevVersion) {
      window.localStorage.setItem(LAST_APPLIED_VERSION_KEY, CURRENT_APP_VERSION);
      if (CURRENT_BUNDLE_HASH) {
        window.localStorage.setItem(LAST_APPLIED_HASH_KEY, CURRENT_BUNDLE_HASH);
      }
      return null;
    }

    const versionChanged =
      prevVersion !== CURRENT_APP_VERSION && isVersionNewer(CURRENT_APP_VERSION, prevVersion);
    const hashChanged =
      Boolean(CURRENT_BUNDLE_HASH) && Boolean(prevHash) && prevHash !== CURRENT_BUNDLE_HASH;

    if (versionChanged || hashChanged) {
      window.localStorage.setItem(LAST_APPLIED_VERSION_KEY, CURRENT_APP_VERSION);
      if (CURRENT_BUNDLE_HASH) {
        window.localStorage.setItem(LAST_APPLIED_HASH_KEY, CURRENT_BUNDLE_HASH);
      }
      window.sessionStorage.removeItem(AUTO_RELOAD_HASH_KEY);
      window.dispatchEvent(
        new CustomEvent<{ version: string }>(UPDATE_APPLIED_EVENT, {
          detail: { version: CURRENT_APP_VERSION },
        })
      );
      return CURRENT_APP_VERSION;
    }

    if (CURRENT_BUNDLE_HASH && !prevHash) {
      window.localStorage.setItem(LAST_APPLIED_HASH_KEY, CURRENT_BUNDLE_HASH);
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
 * Forces pending Service Worker & stale web-shell caches (strictly keeping Bible offline storage!)
 * to refresh and reloads cleanly to the latest build without ever requiring uninstall/reinstall.
 */
export async function forceApplyWebUpdate(targetHash?: string | null): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (targetHash) {
      window.sessionStorage.setItem(AUTO_RELOAD_HASH_KEY, targetHash);
    }
    window.sessionStorage.setItem(AUTO_RELOAD_AT_KEY, String(Date.now()));
  } catch {
    // ignore sessionStorage errors
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.getRegistration(),
        new Promise<undefined>((r) => window.setTimeout(() => r(undefined), 2500)),
      ]);
      if (reg) {
        await Promise.race([
          reg.update().catch(() => undefined),
          new Promise<void>((r) => window.setTimeout(r, 2500)),
        ]);
        const pending = reg.waiting || reg.installing;
        if (pending) {
          pending.postMessage({ type: 'SKIP_WAITING' });
          await new Promise<void>((resolve) => {
            const done = () => resolve();
            const timer = window.setTimeout(done, 1100);
            const onCtrl = () => {
              window.clearTimeout(timer);
              resolve();
            };
            navigator.serviceWorker.addEventListener('controllerchange', onCtrl, { once: true });
            pending.addEventListener('statechange', () => {
              if (pending.state === 'activated' || pending.state === 'redundant') {
                window.clearTimeout(timer);
                resolve();
              }
            });
          });
        }
      }
    }
    if ('caches' in window) {
      const names = await window.caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              !name.includes('bible-scripture') &&
              !name.includes('google-fonts') &&
              !name.includes('gstatic-fonts') &&
              !name.includes('fellowship-sounds')
          )
          .map((name) => window.caches.delete(name))
      );
    }
  } catch {
    // non-fatal
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('_v');
  url.searchParams.set('_r', String(Date.now()));
  window.location.replace(url.toString());
}

/**
 * Silent, loop-safe web/PWA update check against live /version.json.
 * Automatically applies newly deployed builds when online and not mid-typing,
 * so users never have to clear cache or uninstall/reinstall to get updates.
 */
let autoCheckInFlight = false;
export async function autoCheckAndApplyWebUpdate(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (isApkUpdateSupported()) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (import.meta.env.DEV) return false;
  if (autoCheckInFlight) return false;

  autoCheckInFlight = true;
  try {
    const now = Date.now();
    // Prevent rapid reload loops even if a CDN briefly serves an older index.html
    try {
      const lastReloadAt = Number(window.sessionStorage.getItem(AUTO_RELOAD_AT_KEY) || '0');
      if (Number.isFinite(lastReloadAt) && now - lastReloadAt < 25_000) {
        return false;
      }
    } catch {
      // ignore
    }

    const rawManifest = await fetchJsonAbortable<unknown>(`/version.json?t=${now}`, 5000);
    const manifest = validateManifestIntegrity(rawManifest);
    if (!manifest) return false;

    const versionNewer = Boolean(
      manifest.version && isVersionNewer(manifest.version, CURRENT_APP_VERSION)
    );
    const hashChanged = Boolean(
      manifest.bundleHash && CURRENT_BUNDLE_HASH && manifest.bundleHash !== CURRENT_BUNDLE_HASH
    );

    if (!versionNewer && !hashChanged) {
      return false;
    }

    const targetKey = manifest.bundleHash || manifest.version || '';
    try {
      const alreadyTried = window.sessionStorage.getItem(AUTO_RELOAD_HASH_KEY);
      if (targetKey && alreadyTried === targetKey) {
        return false;
      }
    } catch {
      // ignore
    }

    // Never disrupt a user actively typing inside a form/input
    if (isUserTypingInField()) {
      return false;
    }

    await forceApplyWebUpdate(targetKey);
    return true;
  } catch {
    return false;
  } finally {
    autoCheckInFlight = false;
  }
}

async function fetchJsonAbortable<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Checks for seamless in-app / web / signed APK updates:
 * - On Web / PWA: checks service worker, /version.json version AND bundleHash so every deploy
 *   updates seamlessly.
 * - On Native Android APK: refreshes live Fellowship content AND checks GitHub's permanent
 *   latest signed APK release + Cloudflare manifest so users can install new signed builds
 *   right over the existing app without ever uninstalling.
 */
export async function checkForApkUpdate(): Promise<AppUpdateInfo> {
  const now = Date.now();
  const isNative = isApkUpdateSupported();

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

  triggerLiveContentRefresh();

  // -------- Web / Desktop / iOS PWA --------
  if (!isNative) {
    let swHasWaiting = false;
    try {
      const reg = await Promise.race([
        navigator.serviceWorker?.getRegistration() ?? Promise.resolve(undefined),
        new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), 3500)),
      ]);
      if (reg) {
        await Promise.race([
          reg.update(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
        ]);
        swHasWaiting = Boolean(reg.waiting);
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch {
      // non-fatal
    }

    const rawManifest = await fetchJsonAbortable<unknown>(`/version.json?t=${now}`, 5000);
    const manifest = validateManifestIntegrity(rawManifest);
    if (manifest) {
      try {
        window.localStorage.setItem(LAST_LIVE_SYNC_KEY, String(Date.now()));
      } catch {
        // non-fatal
      }
    }

    const latestVersion = manifest?.version || CURRENT_APP_VERSION;
    const versionNewer = Boolean(
      manifest?.version && isVersionNewer(manifest.version, CURRENT_APP_VERSION)
    );
    const hashChanged = Boolean(
      manifest?.bundleHash && CURRENT_BUNDLE_HASH && manifest.bundleHash !== CURRENT_BUNDLE_HASH
    );
    const hasUpdate = swHasWaiting || versionNewer || hashChanged;

    if (hasUpdate && manifest?.version) {
      void import('./fellowshipNotifications')
        .then(({ sendUpdateReadyLocalNotification }) =>
          sendUpdateReadyLocalNotification(manifest.version!, false)
        )
        .catch(() => undefined);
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

  // -------- Native Capacitor Android APK --------
  const [liveRaw, ghApkRaw, ghRelease] = await Promise.all([
    fetchJsonAbortable<unknown>(`${LIVE_VERSION_URL}?t=${now}`, 6000),
    fetchJsonAbortable<unknown>(`${GITHUB_APK_VERSION_URL}?t=${now}`, 6000),
    fetchJsonAbortable<GitHubLatestRelease>(GITHUB_LATEST_RELEASE_URL, 6500),
  ]);

  const liveManifest = validateManifestIntegrity(liveRaw);
  const ghApkManifest = validateManifestIntegrity(ghApkRaw);

  let ghVersion: string | null = ghApkManifest?.version ?? null;
  if (!ghVersion && ghRelease?.name) {
    const match = ghRelease.name.match(/v?(\d+\.\d+(?:\.\d+)?)/i);
    if (match?.[1]) ghVersion = match[1];
  }

  const apkAsset = ghRelease?.assets?.find((a) =>
    String(a.name ?? '')
      .toLowerCase()
      .endsWith('.apk')
  );
  const resolvedApkUrl = apkAsset?.browser_download_url || ANDROID_APK_DOWNLOAD_URL;
  const ghPublishedAt = ghApkManifest?.builtAt || ghRelease?.published_at || null;

  const ghNewerByVersion = Boolean(ghVersion && isVersionNewer(ghVersion, CURRENT_APP_VERSION));
  const currentBuiltMs = CURRENT_BUILT_AT ? Date.parse(CURRENT_BUILT_AT) : 0;
  const ghPublishedMs = ghPublishedAt ? Date.parse(ghPublishedAt) : 0;
  const liveBuiltMs = liveManifest?.builtAt ? Date.parse(liveManifest.builtAt) : 0;

  const ghNewerByTime =
    Number.isFinite(ghPublishedMs) &&
    Number.isFinite(currentBuiltMs) &&
    currentBuiltMs > 0 &&
    ghPublishedMs - currentBuiltMs > 180_000 &&
    (!ghVersion || ghVersion === CURRENT_APP_VERSION || CURRENT_APP_VERSION === '1.0');

  const manifestNativeNewer = Boolean(
    liveManifest &&
      ((liveManifest.nativeRequired &&
        liveManifest.version &&
        isVersionNewer(liveManifest.version, CURRENT_APP_VERSION)) ||
        (liveManifest.minNativeVersion &&
          isVersionNewer(liveManifest.minNativeVersion, CURRENT_APP_VERSION)))
  );

  // Also check if web deploy is newer than APK assets even if release tag matched
  const webBuildAhead =
    Number.isFinite(liveBuiltMs) &&
    Number.isFinite(currentBuiltMs) &&
    currentBuiltMs > 0 &&
    liveBuiltMs - currentBuiltMs > 300_000 &&
    ghPublishedMs >= liveBuiltMs - 600_000;

  const hasApkUpdate =
    ghNewerByVersion || ghNewerByTime || manifestNativeNewer || (webBuildAhead && Boolean(ghVersion));

  const latestVersion =
    (ghVersion && isVersionNewer(ghVersion, CURRENT_APP_VERSION) ? ghVersion : null) ||
    (liveManifest?.version && isVersionNewer(liveManifest.version, CURRENT_APP_VERSION)
      ? liveManifest.version
      : null) ||
    ghVersion ||
    CURRENT_APP_VERSION;

  if (hasApkUpdate) {
    void import('./fellowshipNotifications')
      .then(({ sendUpdateReadyLocalNotification }) =>
        sendUpdateReadyLocalNotification(latestVersion, true)
      )
      .catch(() => undefined);
  }

  return {
    hasUpdate: hasApkUpdate,
    currentVersion: CURRENT_APP_VERSION,
    latestVersion,
    downloadUrl: hasApkUpdate ? resolvedApkUrl : '',
    publishedAt: ghPublishedAt ?? liveManifest?.builtAt ?? null,
    checkedAt: now,
    bundleHash: ghApkManifest?.bundleHash ?? liveManifest?.bundleHash ?? null,
    nativeRequired: hasApkUpdate,
    notes: liveManifest?.notes ?? null,
    mode: hasApkUpdate ? 'native-apk' : 'up-to-date',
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
