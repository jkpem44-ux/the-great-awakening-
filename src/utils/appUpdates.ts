import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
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
  versionCode?: number;
  builtAt?: string;
  apkUpdatedAt?: string;
  apkSizeBytes?: number;
  bundleHash?: string;
  nativeRequired?: boolean;
  minNativeVersion?: string;
  notes?: string;
  apkDownloadUrl?: string;
}

interface GitHubLatestRelease {
  tag_name?: string;
  name?: string;
  published_at?: string;
  assets?: Array<{
    name?: string;
    browser_download_url?: string;
    updated_at?: string;
    size?: number;
  }>;
}

export interface ApkInstallProgress {
  phase: 'connecting' | 'downloading' | 'installing' | 'error';
  percent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  version?: string;
  message?: string;
}

interface AppUpdaterPluginInterface {
  getInstalledAppInfo(): Promise<{
    packageName: string;
    versionName: string;
    versionCode: number;
    canInstallPackages: boolean;
  }>;
  openInstallUnknownAppsSettings(): Promise<{ opened: boolean }>;
  fetchJson(opts: { url: string }): Promise<{ status: number; body: string }>;
  downloadAndInstallApk(opts: {
    url: string;
    version?: string;
  }): Promise<{
    started: boolean;
    needsPermission?: boolean;
    alreadyDownloading?: boolean;
    installedPromptShown?: boolean;
    bytes?: number;
    message?: string;
  }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: ApkInstallProgress) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterPluginInterface>('AppUpdater');

function hasNativeAppUpdater(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AppUpdater');
  } catch {
    return false;
  }
}

function validateManifestIntegrity(data: unknown): VersionManifest | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.version !== 'string' || !/^[vV]?\d+(?:\.\d+)*$/.test(obj.version.trim())) {
    return null;
  }
  return {
    version: obj.version.trim().replace(/^v/i, ''),
    versionCode:
      typeof obj.versionCode === 'number' && Number.isFinite(obj.versionCode)
        ? Math.floor(obj.versionCode)
        : undefined,
    builtAt: typeof obj.builtAt === 'string' ? obj.builtAt : undefined,
    apkUpdatedAt: typeof obj.apkUpdatedAt === 'string' ? obj.apkUpdatedAt : undefined,
    apkSizeBytes:
      typeof obj.apkSizeBytes === 'number' && Number.isFinite(obj.apkSizeBytes)
        ? obj.apkSizeBytes
        : undefined,
    bundleHash: typeof obj.bundleHash === 'string' ? obj.bundleHash.slice(0, 64) : undefined,
    nativeRequired: Boolean(obj.nativeRequired),
    minNativeVersion:
      typeof obj.minNativeVersion === 'string' ? obj.minNativeVersion.trim() : undefined,
    notes: typeof obj.notes === 'string' ? obj.notes.slice(0, 280) : undefined,
    apkDownloadUrl:
      typeof obj.apkDownloadUrl === 'string' && obj.apkDownloadUrl.startsWith('https://')
        ? obj.apkDownloadUrl
        : undefined,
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
  // On native Android APK, prefer native HttpURLConnection to bypass WebView CORS
  // restrictions on GitHub release-assets redirects and cross-origin manifests.
  if (hasNativeAppUpdater()) {
    try {
      const nativeRes = await Promise.race([
        AppUpdater.fetchJson({ url }),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs + 1500)),
      ]);
      if (nativeRes && typeof nativeRes.body === 'string' && nativeRes.body.trim()) {
        return JSON.parse(nativeRes.body) as T;
      }
    } catch {
      // Fall through to standard WebView fetch below
    }
  }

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

export async function installNativeApkUpdate(
  downloadUrl: string,
  version: string | null | undefined,
  onProgress?: (progress: ApkInstallProgress) => void
): Promise<{
  ok: boolean;
  needsPermission?: boolean;
  fallbackToBrowser?: boolean;
  message: string;
}> {
  const safeUrl = (downloadUrl || ANDROID_APK_DOWNLOAD_URL).trim();
  if (!safeUrl.startsWith('https://')) {
    return {
      ok: false,
      message: 'Update link is invalid. Please try checking for updates again.',
    };
  }

  if (!hasNativeAppUpdater()) {
    return {
      ok: false,
      fallbackToBrowser: true,
      message:
        'Opening the update download. Tap the downloaded file and choose Install directly over your existing app—do not uninstall first.',
    };
  }

  let listener: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      listener = await AppUpdater.addListener('downloadProgress', (ev) => {
        onProgress(ev);
      });
    }
    const res = await AppUpdater.downloadAndInstallApk({
      url: safeUrl,
      version: version ?? '',
    });
    if (res.needsPermission) {
      return {
        ok: false,
        needsPermission: true,
        message:
          res.message ||
          'Allow "Install unknown apps" for GA Fellowship, then return and tap Install Update again.',
      };
    }
    if (res.alreadyDownloading) {
      return {
        ok: true,
        message: res.message || 'Update is already downloading in the background.',
      };
    }
    if (res.started) {
      return {
        ok: true,
        message:
          'Update ready. Tap Update / Install on the Android screen—your Bibles, notes, and login stay intact.',
      };
    }
    return {
      ok: false,
      message: res.message || 'Could not start the in-app update right now.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not download update.';
    return {
      ok: false,
      fallbackToBrowser: true,
      message: msg,
    };
  } finally {
    if (listener) {
      await listener.remove().catch(() => undefined);
    }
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
  let installedVersion = CURRENT_APP_VERSION;
  let installedVersionCode = 0;
  if (hasNativeAppUpdater()) {
    try {
      const info = await AppUpdater.getInstalledAppInfo();
      if (info?.versionName) {
        installedVersion = info.versionName.trim().replace(/^v/i, '');
      }
      if (typeof info?.versionCode === 'number' && Number.isFinite(info.versionCode)) {
        installedVersionCode = info.versionCode;
      }
    } catch {
      // keep Vite-stamped CURRENT_APP_VERSION
    }
  }

  const [ghApkRaw, liveRaw, ghRelease] = await Promise.all([
    fetchJsonAbortable<unknown>(`${GITHUB_APK_VERSION_URL}?t=${now}`, 7000),
    fetchJsonAbortable<unknown>(`${LIVE_VERSION_URL}?t=${now}`, 6000),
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
  const resolvedApkUrl =
    ghApkManifest?.apkDownloadUrl || apkAsset?.browser_download_url || ANDROID_APK_DOWNLOAD_URL;
  // IMPORTANT: softprops/action-gh-release reuses tag "latest", so ghRelease.published_at stays frozen
  // at the first release date. Prefer apkUpdatedAt or apkAsset.updated_at for accurate build freshness!
  const ghPublishedAt =
    ghApkManifest?.apkUpdatedAt ||
    apkAsset?.updated_at ||
    ghApkManifest?.builtAt ||
    ghRelease?.published_at ||
    null;

  const ghNewerByVersionCode = Boolean(
    installedVersionCode > 0 &&
      typeof ghApkManifest?.versionCode === 'number' &&
      ghApkManifest.versionCode > installedVersionCode
  );
  const ghNewerByVersion = Boolean(ghVersion && isVersionNewer(ghVersion, installedVersion));
  const currentBuiltMs = CURRENT_BUILT_AT ? Date.parse(CURRENT_BUILT_AT) : 0;
  const ghPublishedMs = ghPublishedAt ? Date.parse(ghPublishedAt) : 0;
  const liveBuiltMs = liveManifest?.builtAt ? Date.parse(liveManifest.builtAt) : 0;

  const ghNewerByTime =
    Number.isFinite(ghPublishedMs) &&
    Number.isFinite(currentBuiltMs) &&
    currentBuiltMs > 0 &&
    ghPublishedMs - currentBuiltMs > 180_000 &&
    (!ghVersion || ghVersion === installedVersion || installedVersion === '1.0');

  const manifestNativeNewer = Boolean(
    liveManifest &&
      ((liveManifest.nativeRequired &&
        liveManifest.version &&
        isVersionNewer(liveManifest.version, installedVersion)) ||
        (liveManifest.minNativeVersion &&
          isVersionNewer(liveManifest.minNativeVersion, installedVersion)))
  );

  // Also detect when the deployed web build is noticeably newer than the installed APK
  const webBuildAhead =
    Number.isFinite(liveBuiltMs) &&
    Number.isFinite(currentBuiltMs) &&
    currentBuiltMs > 0 &&
    liveBuiltMs - currentBuiltMs > 300_000 &&
    (!Number.isFinite(ghPublishedMs) || ghPublishedMs === 0 || ghPublishedMs >= liveBuiltMs - 600_000);

  const hasApkUpdate =
    ghNewerByVersionCode ||
    ghNewerByVersion ||
    ghNewerByTime ||
    manifestNativeNewer ||
    webBuildAhead;

  const latestVersion =
    (ghVersion && isVersionNewer(ghVersion, installedVersion) ? ghVersion : null) ||
    (liveManifest?.version && isVersionNewer(liveManifest.version, installedVersion)
      ? liveManifest.version
      : null) ||
    ghVersion ||
    installedVersion;

  if (hasApkUpdate) {
    void import('./fellowshipNotifications')
      .then(({ sendUpdateReadyLocalNotification }) =>
        sendUpdateReadyLocalNotification(latestVersion, true)
      )
      .catch(() => undefined);
  }

  return {
    hasUpdate: hasApkUpdate,
    currentVersion: installedVersion,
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
