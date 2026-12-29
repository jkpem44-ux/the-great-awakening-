import { Capacitor } from '@capacitor/core';
import { FELLOWSHIP_META } from '../data/fellowshipData';

const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/jkpem44-ux/the-great-awakening-/releases/latest';
const DISMISSED_VERSION_KEY = 'ga_dismissed_apk_version_v1';

// Populated automatically by GitHub Actions as "1.<run_number>" inside every APK build.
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

function extractVersionFromReleaseText(...candidates: Array<string | undefined>): string | null {
  for (const text of candidates) {
    if (!text) continue;
    const match = text.match(/\bv?(\d+\.\d+(?:\.\d+)?)\b/);
    if (match) return match[1];
  }
  return null;
}

export async function checkForApkUpdate(): Promise<AppUpdateInfo> {
  // Website & iPhone Safari PWA auto-update via service worker — never nag them with an APK banner!
  if (!isApkUpdateSupported()) {
    // Proactively ask the service worker to check for a fresh web bundle instead
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      // non-fatal
    }
    return {
      hasUpdate: false,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: CURRENT_APP_VERSION,
      downloadUrl: FELLOWSHIP_META.androidApkUrl,
      publishedAt: null,
      checkedAt: Date.now(),
    };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      name?: string;
      tag_name?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const apkAsset = data.assets?.find((a) =>
      (a.name ?? '').toLowerCase().endsWith('.apk')
    );
    const downloadUrl = apkAsset?.browser_download_url || FELLOWSHIP_META.androidApkUrl;
    const latestVersion = extractVersionFromReleaseText(data.name, data.tag_name);
    const dismissed = getDismissedApkVersion();

    // Only notify if strictly newer than installed APK AND user hasn't already dismissed this exact release
    const isActuallyNewer = latestVersion
      ? isVersionNewer(latestVersion, CURRENT_APP_VERSION)
      : false;
    const notDismissed = !dismissed || (latestVersion ? isVersionNewer(latestVersion, dismissed) : false);

    // If user is already on the latest or newer version, clear stale dismissal record cleanly
    if (latestVersion && !isActuallyNewer && dismissed) {
      try {
        window.localStorage.removeItem(DISMISSED_VERSION_KEY);
      } catch {
        // ignore
      }
    }

    return {
      hasUpdate: isActuallyNewer && notDismissed,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion,
      downloadUrl,
      publishedAt: data.published_at ?? null,
      checkedAt: Date.now(),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
