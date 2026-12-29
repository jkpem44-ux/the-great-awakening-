import { FELLOWSHIP_META } from '../data/fellowshipData';

const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/jkpem44-ux/the-great-awakening-/releases/latest';

// Populated automatically by GitHub Actions as "1.<run_number>" inside every APK build.
// Early builds created before versioning was added default to "1.0" so they will detect newer builds cleanly.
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

function extractVersionFromReleaseName(name: string): string | null {
  const match = name.match(/\bv?(\d+\.\d+(?:\.\d+)?)\b/);
  return match ? match[1] : null;
}

export async function checkForApkUpdate(): Promise<AppUpdateInfo> {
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
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const apkAsset = data.assets?.find((a) =>
      (a.name ?? '').toLowerCase().endsWith('.apk')
    );
    const downloadUrl = apkAsset?.browser_download_url || FELLOWSHIP_META.androidApkUrl;
    const latestVersion = data.name ? extractVersionFromReleaseName(data.name) : null;

    return {
      hasUpdate: latestVersion ? isVersionNewer(latestVersion, CURRENT_APP_VERSION) : false,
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
