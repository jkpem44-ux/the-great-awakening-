import {
  updateDevotionDriveSyncState,
  type DevotionRecord,
} from '../lib/devotionsService';
import {
  saveDevotionArchiveState,
  type DevotionArchiveStateRecord,
} from '../lib/devotionArchiveStateService';
import {
  normalizeDateKey,
  resolveDevotionFolderLabels,
  type DevotionEditionInfo,
  type DevotionYearCluster,
} from '../utils/devotionMatching';
import { parseDevotionSections, splitFurtherStudyList } from '../utils/parseDevotionText';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DOC_MIME = 'application/vnd.google-apps.document';
export const ROOT_DRIVE_FOLDER_NAME = 'The Great Awakening Devotions';

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_DRIVE_RETRIES = 2;

// Module-level mutex prevents concurrent/double uploads of the same devotion ID.
const inFlightUploads = new Set<string>();

export class DriveAuthExpiredError extends Error {
  constructor() {
    super('Your Google Drive session expired. Please reconnect with Google and try again.');
    this.name = 'DriveAuthExpiredError';
  }
}

export interface PlannedUploadItem {
  devotion: DevotionRecord;
  yearLabel: string;
  monthLabel: string;
  fileName: string;
}

export interface DriveSyncPlan {
  rootFolderId: string | null;
  rootFolderName: string;
  yearsToCreate: string[];
  monthsToCreate: Array<{ yearLabel: string; monthLabel: string }>;
  existingYearIds: Record<string, string>;
  existingMonthIds: Record<string, string>;
  uploads: PlannedUploadItem[];
  skippedCount: number;
  totalDevotions: number;
}

export interface DriveSyncResult {
  rootFolderId: string;
  rootFolderUrl: string;
  createdFoldersCount: number;
  uploadedCount: number;
  skippedCount: number;
  failedItems: Array<{ id: string; title: string; error: string }>;
}

export interface SingleDriveUploadResult {
  status: 'uploaded' | 'already_exists' | 'skipped_in_flight';
  rootFolderId: string;
  rootFolderUrl: string;
  folderId: string;
  folderPath: string;
  fileId: string;
  docUrl: string;
}

interface DriveFileEntry {
  id: string;
  name: string;
  mimeType?: string;
  trashed?: boolean;
  parents?: string[];
  appProperties?: Record<string, string>;
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileSegment(value: string): string {
  return value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildDocUrl(fileId: string): string {
  return `https://docs.google.com/document/d/${fileId}/edit`;
}

function buildFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`;
}

function resolveItemFolderPath(yearLabel: string, monthLabel: string): string {
  return `${ROOT_DRIVE_FOLDER_NAME} / ${yearLabel} / ${monthLabel}`;
}

export function buildDriveDocFileName(
  devotion: DevotionRecord,
  edition?: DevotionEditionInfo
): string {
  const dateKey = normalizeDateKey(devotion.devotionDate);
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : sanitizeFileSegment(devotion.devotionDate || 'Undated');
  const titlePart = sanitizeFileSegment(devotion.title || 'Untitled Devotion');
  const authorPart = sanitizeFileSegment(devotion.author || '');
  const editionPart = edition ? ` [Ed. ${edition.editionNumber}]` : '';
  return [datePart, titlePart, authorPart].filter(Boolean).join(' — ') + editionPart;
}

export function buildDevotionDocHtml(devotion: DevotionRecord): string {
  const sections = parseDevotionSections(devotion.body);
  const studyRefs = splitFurtherStudyList(devotion.furtherStudy);

  const sectionHtml = sections
    .map((sec) => {
      const heading = sec.heading
        ? `<h2 style="font-size:15pt;color:#1C1917;margin:20pt 0 8pt;border-bottom:1px solid #E4DDD0;padding-bottom:4pt;">${escapeHtml(sec.heading)}</h2>`
        : '';
      const paras = sec.paragraphs
        .map((p) => `<p style="font-size:11pt;line-height:1.65;color:#2B2621;margin:0 0 10pt;">${escapeHtml(p)}</p>`)
        .join('');
      return heading + paras;
    })
    .join('');

  const studyHtml =
    studyRefs.length > 0
      ? `<h2 style="font-size:13pt;color:#7F5E10;text-transform:uppercase;letter-spacing:1pt;margin:24pt 0 8pt;">Further Study</h2><ul style="font-size:11pt;line-height:1.6;color:#2B2621;margin:0 0 16pt;">${studyRefs
          .map((ref) => `<li>${escapeHtml(ref)}</li>`)
          .join('')}</ul>`
      : '';

  const prayerHtml = devotion.prayerPoint.trim()
    ? `<h2 style="font-size:13pt;color:#7F5E10;text-transform:uppercase;letter-spacing:1pt;margin:20pt 0 8pt;">Closing Prayer</h2><p style="font-size:11pt;font-style:italic;line-height:1.65;color:#2B2621;white-space:pre-line;">${escapeHtml(devotion.prayerPoint)}</p>`
    : '';

  const quoteHtml = devotion.scriptureQuote.trim()
    ? `<blockquote style="border-left:3px solid #D4AF37;padding:8pt 14pt;margin:16pt 0;background:#FAF8F3;font-style:italic;color:#2B2621;">“${escapeHtml(devotion.scriptureQuote)}”</blockquote>`
    : '';

  const seriesHtml = devotion.seriesLabel.trim()
    ? `<p style="font-size:10pt;letter-spacing:2pt;text-transform:uppercase;color:#7F5E10;text-align:center;margin:0 0 6pt;">${escapeHtml(devotion.seriesLabel)}</p>`
    : '';

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(devotion.title)}</title></head>
<body style="font-family:Georgia,serif;color:#1C1917;max-width:680px;margin:0 auto;">
  <p style="font-size:9pt;letter-spacing:2pt;text-transform:uppercase;color:#6B6257;text-align:center;margin:0 0 8pt;">The Great Awakening Fellowship</p>
  ${seriesHtml}
  <h1 style="font-size:20pt;color:#1C1917;text-align:center;margin:0 0 10pt;">${escapeHtml(devotion.title)}</h1>
  <p style="font-size:10pt;color:#575049;text-align:center;margin:0 0 18pt;border-bottom:1px solid #D9D1C2;padding-bottom:12pt;">
    <strong>Date:</strong> ${escapeHtml(devotion.devotionDate)} &nbsp;·&nbsp;
    <strong>Theme Scripture:</strong> ${escapeHtml(devotion.scriptureRef)} &nbsp;·&nbsp;
    <strong>Preacher:</strong> ${escapeHtml(devotion.author)}
  </p>
  ${quoteHtml}
  ${sectionHtml}
  ${studyHtml}
  ${prayerHtml}
</body>
</html>`;
}

async function driveFetchJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  let attempt = 0;

  while (true) {
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(init?.headers ?? {}),
        },
      });
    } catch (networkErr) {
      if (attempt < MAX_DRIVE_RETRIES) {
        attempt += 1;
        await delay(500 * attempt);
        continue;
      }
      throw new Error(
        networkErr instanceof Error
          ? `Network error contacting Google Drive: ${networkErr.message}`
          : 'Network error contacting Google Drive. Please check your connection and try again.'
      );
    }

    if (res.status === 401) {
      throw new DriveAuthExpiredError();
    }

    if (RETRYABLE_STATUSES.has(res.status) && attempt < MAX_DRIVE_RETRIES) {
      attempt += 1;
      await delay(600 * attempt);
      continue;
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(
        `Google Drive request failed (${res.status}). ${text ? text.slice(0, 180) : 'Please try again.'}`
      );
    }

    return (await res.json()) as T;
  }
}

async function getDriveFileIfAlive(
  token: string,
  fileId: string,
  expectedMime?: string
): Promise<DriveFileEntry | null> {
  const cleanId = fileId.trim();
  if (!cleanId) return null;
  try {
    const params = new URLSearchParams({
      fields: 'id, name, mimeType, trashed, parents, appProperties',
      supportsAllDrives: 'true',
    });
    const entry = await driveFetchJson<DriveFileEntry>(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(cleanId)}?${params.toString()}`,
      token
    );
    if (!entry.id || entry.trashed) return null;
    if (expectedMime && entry.mimeType && entry.mimeType !== expectedMime) return null;
    return entry;
  } catch (err) {
    if (err instanceof DriveAuthExpiredError) {
      throw err;
    }
    // 404 or inaccessible (e.g. different Google account) means treat as not found
    return null;
  }
}

async function findRootFolder(token: string, rootHintId?: string | null): Promise<string | null> {
  // 1. Verify the shared rootFolderId stored in Firestore first (survives moves/renames!).
  if (rootHintId) {
    const hinted = await getDriveFileIfAlive(token, rootHintId, FOLDER_MIME);
    if (hinted?.id) return hinted.id;
  }

  // 2. Search by appProperties tag without fragile `'root' in parents`.
  const byTagParams = new URLSearchParams({
    q: `mimeType = '${FOLDER_MIME}' and trashed = false and appProperties has { key='fellowshipApp' and value='gaf-devotions' } and appProperties has { key='folderRole' and value='root' }`,
    fields: 'files(id, name)',
    pageSize: '10',
    spaces: 'drive',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const tagged = await driveFetchJson<{ files?: DriveFileEntry[] }>(
    `${DRIVE_API_BASE}/files?${byTagParams.toString()}`,
    token
  );
  if (tagged.files?.[0]?.id) return tagged.files[0].id;

  // 3. Fallback: search by exact root folder name anywhere accessible to this app.
  const byNameParams = new URLSearchParams({
    q: `mimeType = '${FOLDER_MIME}' and name = '${escapeDriveQueryValue(ROOT_DRIVE_FOLDER_NAME)}' and trashed = false`,
    fields: 'files(id, name)',
    pageSize: '10',
    spaces: 'drive',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const named = await driveFetchJson<{ files?: DriveFileEntry[] }>(
    `${DRIVE_API_BASE}/files?${byNameParams.toString()}`,
    token
  );
  return named.files?.[0]?.id ?? null;
}

async function findChildFolder(
  token: string,
  parentId: string,
  name: string,
  roleTag?: { role: 'year' | 'month'; key: string; value: string }
): Promise<string | null> {
  const safeParent = escapeDriveQueryValue(parentId);
  if (roleTag) {
    const tagParams = new URLSearchParams({
      q: `mimeType = '${FOLDER_MIME}' and '${safeParent}' in parents and trashed = false and appProperties has { key='fellowshipApp' and value='gaf-devotions' } and appProperties has { key='${escapeDriveQueryValue(roleTag.key)}' and value='${escapeDriveQueryValue(roleTag.value)}' }`,
      fields: 'files(id, name)',
      pageSize: '10',
      spaces: 'drive',
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });
    const tagData = await driveFetchJson<{ files?: DriveFileEntry[] }>(
      `${DRIVE_API_BASE}/files?${tagParams.toString()}`,
      token
    );
    if (tagData.files?.[0]?.id) return tagData.files[0].id;
  }

  const nameParams = new URLSearchParams({
    q: `mimeType = '${FOLDER_MIME}' and name = '${escapeDriveQueryValue(name)}' and '${safeParent}' in parents and trashed = false`,
    fields: 'files(id, name)',
    pageSize: '10',
    spaces: 'drive',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const data = await driveFetchJson<{ files?: DriveFileEntry[] }>(
    `${DRIVE_API_BASE}/files?${nameParams.toString()}`,
    token
  );
  return data.files?.[0]?.id ?? null;
}

async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string,
  extraAppProps?: Record<string, string>
): Promise<string> {
  const metadata: Record<string, unknown> = {
    name: name.trim(),
    mimeType: FOLDER_MIME,
    appProperties: {
      fellowshipApp: 'gaf-devotions',
      ...(extraAppProps ?? {}),
    },
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const created = await driveFetchJson<{ id?: string }>(
    `${DRIVE_API_BASE}/files?fields=id&supportsAllDrives=true`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
  if (!created.id) {
    throw new Error(`Google Drive did not return a folder ID when creating "${name}".`);
  }
  return created.id;
}

async function findExistingDocByDevotionId(
  token: string,
  devotionId: string
): Promise<DriveFileEntry | null> {
  const params = new URLSearchParams({
    q: `mimeType = '${DOC_MIME}' and trashed = false and appProperties has { key='fellowshipApp' and value='gaf-devotions' } and appProperties has { key='devotionId' and value='${escapeDriveQueryValue(devotionId)}' }`,
    fields: 'files(id, name, parents, appProperties)',
    pageSize: '5',
    spaces: 'drive',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const data = await driveFetchJson<{ files?: DriveFileEntry[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    token
  );
  return data.files?.[0] ?? null;
}

async function listDocsInFolder(
  token: string,
  folderId: string
): Promise<{ ids: Map<string, string>; names: Map<string, string> }> {
  const ids = new Map<string, string>();
  const names = new Map<string, string>();
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${escapeDriveQueryValue(folderId)}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, appProperties)',
      pageSize: '200',
      spaces: 'drive',
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const data = await driveFetchJson<{ nextPageToken?: string; files?: DriveFileEntry[] }>(
      `${DRIVE_API_BASE}/files?${params.toString()}`,
      token
    );

    for (const file of data.files ?? []) {
      if (!file.id) continue;
      if (file.appProperties?.devotionId) {
        ids.set(file.appProperties.devotionId, file.id);
      }
      if (file.name) {
        names.set(file.name.trim().toLowerCase(), file.id);
      }
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  return { ids, names };
}

/**
 * Uses Blob multipart assembly so UTF-8 characters (curly quotes, em-dashes,
 * non-breaking spaces) are encoded cleanly with accurate byte lengths.
 */
async function uploadDevotionAsGoogleDoc(
  token: string,
  folderId: string,
  fileName: string,
  devotion: DevotionRecord
): Promise<string> {
  if (!folderId.trim()) {
    throw new Error('Cannot upload devotion without a valid Month subfolder in Google Drive.');
  }

  const boundary = `gaf_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const metadata = {
    name: fileName,
    mimeType: DOC_MIME,
    parents: [folderId],
    appProperties: {
      fellowshipApp: 'gaf-devotions',
      devotionId: devotion.id,
    },
  };
  const html = buildDevotionDocHtml(devotion);

  const multipartBlob = new Blob(
    [
      `--${boundary}\r\n`,
      'Content-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(metadata),
      '\r\n',
      `--${boundary}\r\n`,
      'Content-Type: text/html; charset=UTF-8\r\n\r\n',
      html,
      '\r\n',
      `--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const created = await driveFetchJson<{ id?: string }>(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id&supportsAllDrives=true`,
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBlob,
    }
  );
  if (!created.id) {
    throw new Error(`Google Drive did not return a file ID for "${devotion.title}".`);
  }
  return created.id;
}

/**
 * Guarantees Root -> Year -> Month folder hierarchy exists inside Google Drive.
 * Never allows a devotion to fall back into Drive root without its Year/Month subfolders.
 */
export async function ensureFolderHierarchy(
  token: string,
  rootHintId: string | null | undefined,
  yearLabel: string,
  monthLabel: string
): Promise<{
  rootFolderId: string;
  yearFolderId: string;
  monthFolderId: string;
  folderPath: string;
  createdFoldersCount: number;
}> {
  let createdFoldersCount = 0;

  let rootFolderId = await findRootFolder(token, rootHintId);
  if (!rootFolderId) {
    rootFolderId = await createDriveFolder(token, ROOT_DRIVE_FOLDER_NAME, undefined, {
      folderRole: 'root',
    });
    createdFoldersCount += 1;
  }

  let yearFolderId = await findChildFolder(token, rootFolderId, yearLabel, {
    role: 'year',
    key: 'yearLabel',
    value: yearLabel,
  });
  if (!yearFolderId) {
    yearFolderId = await createDriveFolder(token, yearLabel, rootFolderId, {
      folderRole: 'year',
      yearLabel,
    });
    createdFoldersCount += 1;
  }

  let monthFolderId = await findChildFolder(token, yearFolderId, monthLabel, {
    role: 'month',
    key: 'monthLabel',
    value: monthLabel,
  });
  if (!monthFolderId) {
    monthFolderId = await createDriveFolder(token, monthLabel, yearFolderId, {
      folderRole: 'month',
      yearLabel,
      monthLabel,
    });
    createdFoldersCount += 1;
  }

  return {
    rootFolderId,
    yearFolderId,
    monthFolderId,
    folderPath: resolveItemFolderPath(yearLabel, monthLabel),
    createdFoldersCount,
  };
}

/**
 * Duplicate-proof single-devotion upload used for automatic upload on save
 * and for syncing pending devotions from other admins/devices.
 */
export async function autoUploadSingleDevotionToDrive(params: {
  token: string;
  devotion: DevotionRecord;
  edition?: DevotionEditionInfo;
  driveEmail: string | null;
  callerEmail: string;
  sharedArchiveState?: DevotionArchiveStateRecord | null;
}): Promise<SingleDriveUploadResult> {
  const { token, devotion, edition, driveEmail, callerEmail, sharedArchiveState } = params;

  if (inFlightUploads.has(devotion.id)) {
    const existingId = devotion.driveFileId || '';
    return {
      status: 'skipped_in_flight',
      rootFolderId: sharedArchiveState?.rootFolderId || '',
      rootFolderUrl: sharedArchiveState?.rootFolderUrl || '',
      folderId: devotion.driveFolderId || '',
      folderPath: devotion.driveFolderPath || '',
      fileId: existingId,
      docUrl: devotion.driveDocUrl || (existingId ? buildDocUrl(existingId) : ''),
    };
  }

  inFlightUploads.add(devotion.id);
  const syncedBy = (driveEmail || callerEmail || '').trim().toLowerCase();

  try {
    const folderLabels = resolveDevotionFolderLabels(
      devotion.devotionDate,
      devotion.createdAt ? devotion.createdAt.toMillis() : null
    );
    const hierarchy = await ensureFolderHierarchy(
      token,
      sharedArchiveState?.rootFolderId,
      folderLabels.yearLabel,
      folderLabels.monthLabel
    );
    const fileName = buildDriveDocFileName(devotion, edition);

    // 1. Check Firestore-recorded driveFileId first (prevents duplicates across admins)
    let existingFile: DriveFileEntry | null = null;
    if (devotion.driveFileId) {
      existingFile = await getDriveFileIfAlive(token, devotion.driveFileId, DOC_MIME);
    }

    // 2. Check app-wide Drive tag by devotionId (catches previous uploads even if edition changed)
    if (!existingFile) {
      existingFile = await findExistingDocByDevotionId(token, devotion.id);
    }

    // 3. Check exact filename inside the target Month subfolder
    if (!existingFile) {
      const folderDocs = await listDocsInFolder(token, hierarchy.monthFolderId);
      const matchId =
        folderDocs.ids.get(devotion.id) ?? folderDocs.names.get(fileName.trim().toLowerCase());
      if (matchId) {
        existingFile = { id: matchId, name: fileName };
      }
    }

    const rootFolderUrl = buildFolderUrl(hierarchy.rootFolderId);

    if (existingFile?.id) {
      const docUrl = buildDocUrl(existingFile.id);
      await updateDevotionDriveSyncState(devotion.id, {
        driveSyncStatus: 'synced',
        driveFileId: existingFile.id,
        driveFolderId: existingFile.parents?.[0] ?? hierarchy.monthFolderId,
        driveFolderPath: hierarchy.folderPath,
        driveDocUrl: docUrl,
        driveSyncedBy: syncedBy,
        driveLastError: '',
        markSyncedTimestamp: true,
      });
      await saveDevotionArchiveState(
        {
          rootFolderId: hierarchy.rootFolderId,
          rootFolderName: ROOT_DRIVE_FOLDER_NAME,
          rootFolderUrl,
          lastConnectedEmail: driveEmail || syncedBy,
          lastConnectedBy: callerEmail,
          markSynced: true,
        },
        sharedArchiveState
      ).catch(() => {
        // Non-fatal if metadata save races with another admin
      });
      return {
        status: 'already_exists',
        rootFolderId: hierarchy.rootFolderId,
        rootFolderUrl,
        folderId: existingFile.parents?.[0] ?? hierarchy.monthFolderId,
        folderPath: hierarchy.folderPath,
        fileId: existingFile.id,
        docUrl,
      };
    }

    const fileId = await uploadDevotionAsGoogleDoc(
      token,
      hierarchy.monthFolderId,
      fileName,
      devotion
    );
    const docUrl = buildDocUrl(fileId);

    await updateDevotionDriveSyncState(devotion.id, {
      driveSyncStatus: 'synced',
      driveFileId: fileId,
      driveFolderId: hierarchy.monthFolderId,
      driveFolderPath: hierarchy.folderPath,
      driveDocUrl: docUrl,
      driveSyncedBy: syncedBy,
      driveLastError: '',
      markSyncedTimestamp: true,
    });
    await saveDevotionArchiveState(
      {
        rootFolderId: hierarchy.rootFolderId,
        rootFolderName: ROOT_DRIVE_FOLDER_NAME,
        rootFolderUrl,
        lastConnectedEmail: driveEmail || syncedBy,
        lastConnectedBy: callerEmail,
        markSynced: true,
      },
      sharedArchiveState
    ).catch(() => {
      // Non-fatal metadata update
    });

    return {
      status: 'uploaded',
      rootFolderId: hierarchy.rootFolderId,
      rootFolderUrl,
      folderId: hierarchy.monthFolderId,
      folderPath: hierarchy.folderPath,
      fileId,
      docUrl,
    };
  } catch (err) {
    if (!(err instanceof DriveAuthExpiredError)) {
      const msg = err instanceof Error ? err.message : 'Google Drive upload failed.';
      await updateDevotionDriveSyncState(devotion.id, {
        driveSyncStatus: 'failed',
        driveLastError: msg.slice(0, 390),
      }).catch(() => {
        // Keep original Drive error as the surfaced error
      });
    }
    throw err;
  } finally {
    inFlightUploads.delete(devotion.id);
  }
}

/**
 * Normalizes cluster folder labels so even undated legacy entries always get
 * a guaranteed Year -> Month subfolder inside Drive.
 */
function normalizeClusterLabels(
  yearLabel: string,
  monthLabel: string
): { yearLabel: string; monthLabel: string } {
  const safeYear = yearLabel.trim() || 'Undated / Other';
  const rawMonth = monthLabel.trim();
  const safeMonth =
    !rawMonth || rawMonth === 'Undated / Other' ? 'General Devotions' : rawMonth;
  return { yearLabel: safeYear, monthLabel: safeMonth };
}

/**
 * Inspects Google Drive (only app-created folders/files via `drive.file`) and
 * builds a dry-run sync plan showing exactly which Year/Month folders and
 * devotions will be created or skipped before any write executes.
 */
export async function planDriveSync(
  token: string,
  yearClusters: DevotionYearCluster[],
  editionMap: Record<string, DevotionEditionInfo>,
  rootHintId?: string | null
): Promise<DriveSyncPlan> {
  const rootFolderId = await findRootFolder(token, rootHintId);
  const yearsToCreate: string[] = [];
  const monthsToCreate: Array<{ yearLabel: string; monthLabel: string }> = [];
  const existingYearIds: Record<string, string> = {};
  const existingMonthIds: Record<string, string> = {};
  const uploads: PlannedUploadItem[] = [];
  let skippedCount = 0;
  let totalDevotions = 0;

  for (const yearCluster of yearClusters) {
    const safeYearLabel = yearCluster.yearLabel.trim() || 'Undated / Other';
    let yearId: string | null = null;
    if (rootFolderId) {
      yearId = await findChildFolder(token, rootFolderId, safeYearLabel, {
        role: 'year',
        key: 'yearLabel',
        value: safeYearLabel,
      });
    }
    if (yearId) {
      existingYearIds[safeYearLabel] = yearId;
    } else if (!yearsToCreate.includes(safeYearLabel)) {
      yearsToCreate.push(safeYearLabel);
    }

    for (const monthFolder of yearCluster.months) {
      const { monthLabel: safeMonthLabel } = normalizeClusterLabels(
        safeYearLabel,
        monthFolder.monthLabel
      );
      let monthId: string | null = null;
      if (yearId) {
        monthId = await findChildFolder(token, yearId, safeMonthLabel, {
          role: 'month',
          key: 'monthLabel',
          value: safeMonthLabel,
        });
      }

      const monthCompositeKey = `${safeYearLabel}::${safeMonthLabel}`;
      let existingDocs = {
        ids: new Map<string, string>(),
        names: new Map<string, string>(),
      };

      if (monthId) {
        existingMonthIds[monthCompositeKey] = monthId;
        existingDocs = await listDocsInFolder(token, monthId);
      } else if (
        !monthsToCreate.some(
          (m) => m.yearLabel === safeYearLabel && m.monthLabel === safeMonthLabel
        )
      ) {
        monthsToCreate.push({
          yearLabel: safeYearLabel,
          monthLabel: safeMonthLabel,
        });
      }

      for (const item of monthFolder.items) {
        totalDevotions += 1;
        const fileName = buildDriveDocFileName(item, editionMap[item.id]);
        const matchInFolderId =
          existingDocs.ids.get(item.id) ??
          existingDocs.names.get(fileName.trim().toLowerCase());
        const alreadyKnownSynced =
          item.driveSyncStatus === 'synced' && Boolean(item.driveFileId);
        if (matchInFolderId || alreadyKnownSynced) {
          skippedCount += 1;
          // Backfill Firestore sync badge if found in Drive but not yet recorded
          if (matchInFolderId && item.driveSyncStatus !== 'synced') {
            await updateDevotionDriveSyncState(item.id, {
              driveSyncStatus: 'synced',
              driveFileId: matchInFolderId,
              driveFolderId: monthId ?? undefined,
              driveFolderPath: resolveItemFolderPath(safeYearLabel, safeMonthLabel),
              driveDocUrl: buildDocUrl(matchInFolderId),
              driveLastError: '',
              markSyncedTimestamp: true,
            }).catch(() => {});
          }
        } else {
          uploads.push({
            devotion: item,
            yearLabel: safeYearLabel,
            monthLabel: safeMonthLabel,
            fileName,
          });
        }
      }
    }
  }

  return {
    rootFolderId,
    rootFolderName: ROOT_DRIVE_FOLDER_NAME,
    yearsToCreate,
    monthsToCreate,
    existingYearIds,
    existingMonthIds,
    uploads,
    skippedCount,
    totalDevotions,
  };
}

/**
 * Executes a confirmed Drive sync plan — creating missing Year and Month
 * subfolders, checking duplicates by devotionId before every upload,
 * recording shared status in Firestore, and continuing past individual item failures.
 */
export async function executeDriveSync(
  token: string,
  plan: DriveSyncPlan,
  options?: {
    driveEmail?: string | null;
    callerEmail?: string;
    sharedArchiveState?: DevotionArchiveStateRecord | null;
    onProgress?: (statusText: string, done: number, total: number) => void;
  }
): Promise<DriveSyncResult> {
  const onProgress = options?.onProgress;
  const driveEmail = options?.driveEmail ?? null;
  const callerEmail = options?.callerEmail ?? '';
  const syncedBy = (driveEmail || callerEmail || '').trim().toLowerCase();

  let createdFoldersCount = 0;
  let rootFolderId = plan.rootFolderId;

  if (!rootFolderId) {
    onProgress?.(`Creating "${plan.rootFolderName}" folder...`, 0, plan.uploads.length);
    rootFolderId = await createDriveFolder(token, plan.rootFolderName, undefined, {
      folderRole: 'root',
    });
    createdFoldersCount += 1;
  }

  const rootFolderUrl = buildFolderUrl(rootFolderId);
  const yearIds: Record<string, string> = { ...plan.existingYearIds };
  const monthIds: Record<string, string> = { ...plan.existingMonthIds };

  for (const yearLabel of plan.yearsToCreate) {
    onProgress?.(`Creating "${yearLabel}" folder...`, 0, plan.uploads.length);
    const existing = await findChildFolder(token, rootFolderId, yearLabel, {
      role: 'year',
      key: 'yearLabel',
      value: yearLabel,
    });
    if (existing) {
      yearIds[yearLabel] = existing;
    } else {
      yearIds[yearLabel] = await createDriveFolder(token, yearLabel, rootFolderId, {
        folderRole: 'year',
        yearLabel,
      });
      createdFoldersCount += 1;
    }
  }

  for (const entry of plan.monthsToCreate) {
    const compositeKey = `${entry.yearLabel}::${entry.monthLabel}`;
    let parentYearId = yearIds[entry.yearLabel];
    if (!parentYearId) {
      parentYearId = await createDriveFolder(token, entry.yearLabel, rootFolderId, {
        folderRole: 'year',
        yearLabel: entry.yearLabel,
      });
      yearIds[entry.yearLabel] = parentYearId;
      createdFoldersCount += 1;
    }
    onProgress?.(`Creating "${entry.monthLabel}" subfolder...`, 0, plan.uploads.length);
    const existingMonth = await findChildFolder(token, parentYearId, entry.monthLabel, {
      role: 'month',
      key: 'monthLabel',
      value: entry.monthLabel,
    });
    if (existingMonth) {
      monthIds[compositeKey] = existingMonth;
    } else {
      monthIds[compositeKey] = await createDriveFolder(token, entry.monthLabel, parentYearId, {
        folderRole: 'month',
        yearLabel: entry.yearLabel,
        monthLabel: entry.monthLabel,
      });
      createdFoldersCount += 1;
    }
  }

  // Persist the root folder ID immediately so all other admins share it right away.
  await saveDevotionArchiveState(
    {
      rootFolderId,
      rootFolderName: plan.rootFolderName,
      rootFolderUrl,
      lastConnectedEmail: driveEmail || syncedBy,
      lastConnectedBy: callerEmail,
    },
    options?.sharedArchiveState
  ).catch(() => {});

  let uploadedCount = 0;
  let skippedCount = plan.skippedCount;
  const failedItems: Array<{ id: string; title: string; error: string }> = [];

  for (let i = 0; i < plan.uploads.length; i++) {
    const item = plan.uploads[i];
    if (inFlightUploads.has(item.devotion.id)) {
      skippedCount += 1;
      continue;
    }
    inFlightUploads.add(item.devotion.id);

    try {
      const compositeKey = `${item.yearLabel}::${item.monthLabel}`;
      let targetMonthId = monthIds[compositeKey];
      if (!targetMonthId) {
        const guaranteed = await ensureFolderHierarchy(
          token,
          rootFolderId,
          item.yearLabel,
          item.monthLabel
        );
        targetMonthId = guaranteed.monthFolderId;
        yearIds[item.yearLabel] = guaranteed.yearFolderId;
        monthIds[compositeKey] = guaranteed.monthFolderId;
        createdFoldersCount += guaranteed.createdFoldersCount;
      }

      onProgress?.(
        `Uploading "${item.devotion.title}" (${i + 1} of ${plan.uploads.length})...`,
        i,
        plan.uploads.length
      );

      // Final app-wide dedupe check by devotionId right before upload
      const alreadyInDrive = await findExistingDocByDevotionId(token, item.devotion.id);
      const folderPath = resolveItemFolderPath(item.yearLabel, item.monthLabel);

      if (alreadyInDrive?.id) {
        skippedCount += 1;
        await updateDevotionDriveSyncState(item.devotion.id, {
          driveSyncStatus: 'synced',
          driveFileId: alreadyInDrive.id,
          driveFolderId: alreadyInDrive.parents?.[0] ?? targetMonthId,
          driveFolderPath: folderPath,
          driveDocUrl: buildDocUrl(alreadyInDrive.id),
          driveSyncedBy: syncedBy,
          driveLastError: '',
          markSyncedTimestamp: true,
        }).catch(() => {});
        continue;
      }

      const fileId = await uploadDevotionAsGoogleDoc(
        token,
        targetMonthId,
        item.fileName,
        item.devotion
      );
      uploadedCount += 1;
      await updateDevotionDriveSyncState(item.devotion.id, {
        driveSyncStatus: 'synced',
        driveFileId: fileId,
        driveFolderId: targetMonthId,
        driveFolderPath: folderPath,
        driveDocUrl: buildDocUrl(fileId),
        driveSyncedBy: syncedBy,
        driveLastError: '',
        markSyncedTimestamp: true,
      }).catch(() => {});
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      failedItems.push({ id: item.devotion.id, title: item.devotion.title, error: msg });
      await updateDevotionDriveSyncState(item.devotion.id, {
        driveSyncStatus: 'failed',
        driveLastError: msg.slice(0, 390),
      }).catch(() => {});
    } finally {
      inFlightUploads.delete(item.devotion.id);
    }
  }

  await saveDevotionArchiveState(
    {
      rootFolderId,
      rootFolderName: plan.rootFolderName,
      rootFolderUrl,
      lastConnectedEmail: driveEmail || syncedBy,
      lastConnectedBy: callerEmail,
      markSynced: true,
    },
    options?.sharedArchiveState
  ).catch(() => {});

  onProgress?.('Sync complete.', plan.uploads.length, plan.uploads.length);

  return {
    rootFolderId,
    rootFolderUrl,
    createdFoldersCount,
    uploadedCount,
    skippedCount,
    failedItems,
  };
}

/**
 * Automatically uploads every devotion that is not yet marked 'synced' in Firestore
 * (for example, devotions created from the Android APK or before Drive was connected).
 */
export async function syncPendingDevotionsToDrive(params: {
  token: string;
  devotions: DevotionRecord[];
  editionMap: Record<string, DevotionEditionInfo>;
  driveEmail: string | null;
  callerEmail: string;
  sharedArchiveState?: DevotionArchiveStateRecord | null;
  onProgress?: (statusText: string, done: number, total: number) => void;
}): Promise<{
  uploadedCount: number;
  alreadyExistsCount: number;
  failedItems: Array<{ id: string; title: string; error: string }>;
  rootFolderUrl: string;
}> {
  const { token, devotions, editionMap, driveEmail, callerEmail, sharedArchiveState, onProgress } =
    params;

  const pending = devotions.filter((d) => d.driveSyncStatus !== 'synced' || !d.driveFileId);
  let uploadedCount = 0;
  let alreadyExistsCount = 0;
  const failedItems: Array<{ id: string; title: string; error: string }> = [];
  let rootFolderUrl = sharedArchiveState?.rootFolderUrl || '';

  for (let i = 0; i < pending.length; i++) {
    const item = pending[i];
    onProgress?.(
      `Auto-uploading "${item.title}" (${i + 1} of ${pending.length})...`,
      i,
      pending.length
    );
    try {
      const res = await autoUploadSingleDevotionToDrive({
        token,
        devotion: item,
        edition: editionMap[item.id],
        driveEmail,
        callerEmail,
        sharedArchiveState,
      });
      if (res.rootFolderUrl) rootFolderUrl = res.rootFolderUrl;
      if (res.status === 'uploaded') uploadedCount += 1;
      else if (res.status === 'already_exists') alreadyExistsCount += 1;
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        throw err;
      }
      failedItems.push({
        id: item.id,
        title: item.title,
        error: err instanceof Error ? err.message : 'Upload failed.',
      });
    }
  }

  onProgress?.('Auto-sync complete.', pending.length, pending.length);
  return { uploadedCount, alreadyExistsCount, failedItems, rootFolderUrl };
}

/**
 * Ensures a specific Year folder (and optional Month subfolder) exists inside
 * the fellowship's Google Drive root folder. Useful for opening a new year cleanly.
 */
export async function createYearAndMonthFolderInDrive(
  token: string,
  yearNumber: string,
  monthName?: string,
  rootHintId?: string | null,
  sharedArchiveState?: DevotionArchiveStateRecord | null,
  driveEmail?: string | null,
  callerEmail?: string
): Promise<{ rootFolderId: string; yearFolderUrl: string; createdLabel: string }> {
  let rootFolderId = await findRootFolder(token, rootHintId);
  if (!rootFolderId) {
    rootFolderId = await createDriveFolder(token, ROOT_DRIVE_FOLDER_NAME, undefined, {
      folderRole: 'root',
    });
  }

  const yearLabel = `${yearNumber.trim()} Devotions`;
  let yearId = await findChildFolder(token, rootFolderId, yearLabel, {
    role: 'year',
    key: 'yearLabel',
    value: yearLabel,
  });
  if (!yearId) {
    yearId = await createDriveFolder(token, yearLabel, rootFolderId, {
      folderRole: 'year',
      yearLabel,
    });
  }

  await saveDevotionArchiveState(
    {
      rootFolderId,
      rootFolderName: ROOT_DRIVE_FOLDER_NAME,
      rootFolderUrl: buildFolderUrl(rootFolderId),
      lastConnectedEmail: driveEmail || sharedArchiveState?.lastConnectedEmail || '',
      lastConnectedBy: callerEmail || sharedArchiveState?.lastConnectedBy || '',
    },
    sharedArchiveState
  ).catch(() => {});

  if (monthName && monthName.trim()) {
    const monthLabel = `${monthName.trim()} ${yearNumber.trim()}`;
    let monthId = await findChildFolder(token, yearId, monthLabel, {
      role: 'month',
      key: 'monthLabel',
      value: monthLabel,
    });
    if (!monthId) {
      monthId = await createDriveFolder(token, monthLabel, yearId, {
        folderRole: 'month',
        yearLabel,
        monthLabel,
      });
    }
    return {
      rootFolderId,
      yearFolderUrl: buildFolderUrl(monthId),
      createdLabel: `${yearLabel} / ${monthLabel}`,
    };
  }

  return {
    rootFolderId,
    yearFolderUrl: buildFolderUrl(yearId),
    createdLabel: yearLabel,
  };
}
