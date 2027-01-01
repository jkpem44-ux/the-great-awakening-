import {
  updateDevotionDriveSyncState,
  type DevotionRecord,
} from '../lib/devotionsService';
import {
  saveDevotionArchiveState,
  type DevotionArchiveStateRecord,
} from '../lib/devotionArchiveStateService';
import {
  compareDevotionsChronologically,
  getChronologicalDriveMonthName,
  normalizeDateKey,
  resolveDevotionFolderLabels,
  sortDevotionsChronologically,
  type DevotionEditionInfo,
  type DevotionYearCluster,
} from '../utils/devotionMatching';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DOC_MIME = 'application/vnd.google-apps.document';
export const ROOT_DRIVE_FOLDER_NAME = 'The Great Awakening Devotions';

const RETRYABLE_STATUSES = new Set([409, 429, 500, 502, 503, 504]);
const RATE_LIMIT_403_REASONS = new Set([
  'ratelimitexceeded',
  'userratelimitexceeded',
  'sharingratelimitexceeded',
  'concurrentlimitexceeded',
  'dailylimitexceeded',
]);
const AUTH_403_REASONS = new Set([
  'insufficientpermissions',
  'insufficientfilepermissions',
  'insufficientscopes',
  'autherror',
]);
const MAX_DRIVE_RETRIES = 4;
const BATCH_UPLOAD_PACING_MS = 320;

// Module-level Promise mutexes prevent concurrent/double uploads or duplicate folder creation.
const inFlightUploadPromises = new Map<string, Promise<SingleDriveUploadResult>>();
const inFlightFolderPromises = new Map<string, Promise<string>>();

export class DriveAuthExpiredError extends Error {
  constructor(
    message = 'Your Google Drive session expired. Please reconnect with Google and try again.'
  ) {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export class DriveConversionError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'DriveConversionError';
    this.status = status;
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

/**
 * Strips invisible ASCII control characters and unpaired UTF-16 surrogates
 * (common when copy-pasting from WhatsApp/Word/PDFs) so Google Docs HTML
 * conversion never rejects a devotion with HTTP 400 or 500.
 */
function sanitizeForDrive(value: string): string {
  const withoutControls = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]/g, '');

  let clean = '';
  for (let i = 0; i < withoutControls.length; i++) {
    const code = withoutControls.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < withoutControls.length ? withoutControls.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        clean += withoutControls[i] + withoutControls[i + 1];
        i += 1;
      }
      // Drop lone high surrogate
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      // Drop lone low surrogate
    } else {
      clean += withoutControls[i];
    }
  }
  return clean;
}

function escapeDriveQueryValue(value: string): string {
  return sanitizeForDrive(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeHtml(value: string): string {
  return sanitizeForDrive(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeFileSegment(value: string): string {
  return sanitizeForDrive(value)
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
  const driveMonthName = getChronologicalDriveMonthName(monthLabel);
  return `${ROOT_DRIVE_FOLDER_NAME} / ${yearLabel} / ${driveMonthName}`.slice(0, 300);
}

function safeDevotionAppPropId(devotionId: string): string {
  return sanitizeForDrive(devotionId).trim().slice(0, 100);
}

function formatCreatedDatePrefix(devotion: DevotionRecord): string {
  if (!devotion.createdAt) return '';
  try {
    const dt = devotion.createdAt.toDate();
    if (Number.isNaN(dt.getTime())) return '';
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  } catch {
    return '';
  }
}

export function buildDriveDocFileName(
  devotion: DevotionRecord,
  edition?: DevotionEditionInfo
): string {
  const dateKey = normalizeDateKey(devotion.devotionDate);
  let datePart: string;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    datePart = dateKey;
  } else {
    const createdPrefix = formatCreatedDatePrefix(devotion);
    const rawDate = sanitizeFileSegment(devotion.devotionDate || '');
    datePart = createdPrefix
      ? rawDate
        ? `${createdPrefix} (${rawDate})`
        : createdPrefix
      : rawDate || 'Undated';
  }
  const titlePart = sanitizeFileSegment(devotion.title || 'Untitled Devotion');
  const authorPart = sanitizeFileSegment(devotion.author || '');
  const editionPart = edition ? ` [Ed. ${edition.editionNumber}]` : '';
  const combined =
    [datePart, titlePart, authorPart].filter(Boolean).join(' — ') + editionPart;
  const trimmed = combined.trim() || 'Untitled Devotion';
  return trimmed.slice(0, 180).trim();
}

const DOC_P_STYLE =
  'font-family:Arial,sans-serif;font-size:11pt;font-weight:normal;font-style:normal;line-height:1.5;color:#000000;margin:0 0 11pt 0;text-align:left;';
const DOC_LINE_P_STYLE =
  'font-family:Arial,sans-serif;font-size:11pt;font-weight:normal;font-style:normal;line-height:1.5;color:#000000;margin:0;text-align:left;';

function formatTypedInlineHtml(value: string): string {
  return escapeHtml(value)
    .replace(/\t/g, '&nbsp;&nbsp;&nbsp;&nbsp;')
    .replace(/ {2}/g, '&nbsp; ');
}

function formatTypedLinesHtml(value: string): string {
  const normalized = sanitizeForDrive(value);
  if (!normalized.trim()) return '';
  const lines = normalized.split('\n');
  return lines
    .map((line) => {
      if (!line) {
        return `<p style="${DOC_LINE_P_STYLE}">&nbsp;</p>`;
      }
      return `<p style="${DOC_LINE_P_STYLE}">${formatTypedInlineHtml(line)}</p>`;
    })
    .join('');
}

export function buildDevotionDocHtml(devotion: DevotionRecord): string {
  const blocks: string[] = [];

  if (devotion.seriesLabel.trim()) {
    blocks.push(`<p style="${DOC_P_STYLE}">${formatTypedInlineHtml(devotion.seriesLabel)}</p>`);
  }

  blocks.push(`<p style="${DOC_P_STYLE}">${formatTypedInlineHtml(devotion.title)}</p>`);

  const metaParts = [
    devotion.devotionDate.trim() ? `Date: ${devotion.devotionDate.trim()}` : '',
    devotion.scriptureRef.trim() ? `Theme Scripture: ${devotion.scriptureRef.trim()}` : '',
    devotion.author.trim() ? `Preacher: ${devotion.author.trim()}` : '',
  ].filter(Boolean);
  if (metaParts.length > 0) {
    blocks.push(`<p style="${DOC_P_STYLE}">${formatTypedInlineHtml(metaParts.join(' | '))}</p>`);
  }

  if (devotion.scriptureQuote.trim()) {
    blocks.push(`${formatTypedLinesHtml(devotion.scriptureQuote)}<p style="${DOC_LINE_P_STYLE}">&nbsp;</p>`);
  }

  if (devotion.body.trim()) {
    blocks.push(`${formatTypedLinesHtml(devotion.body)}<p style="${DOC_LINE_P_STYLE}">&nbsp;</p>`);
  }

  if (devotion.furtherStudy.trim()) {
    blocks.push(
      `<p style="${DOC_LINE_P_STYLE}">Further Study</p>${formatTypedLinesHtml(devotion.furtherStudy)}<p style="${DOC_LINE_P_STYLE}">&nbsp;</p>`
    );
  }

  if (devotion.prayerPoint.trim()) {
    blocks.push(
      `<p style="${DOC_LINE_P_STYLE}">Closing Prayer</p>${formatTypedLinesHtml(devotion.prayerPoint)}`
    );
  }

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(devotion.title)}</title></head>
<body style="font-family:Arial,sans-serif;font-size:11pt;font-weight:normal;font-style:normal;line-height:1.5;color:#000000;">
${blocks.join('\n')}
</body>
</html>`;
}

function buildSimpleFallbackHtml(devotion: DevotionRecord): string {
  const safeBody = sanitizeForDrive(devotion.body).slice(0, 450000);
  const bodyHtml = safeBody
    .split('\n')
    .map((line) =>
      line
        ? `<p style="${DOC_LINE_P_STYLE}">${escapeHtml(line)}</p>`
        : `<p style="${DOC_LINE_P_STYLE}">&nbsp;</p>`
    )
    .join('');

  return (
    `<!DOCTYPE html><html><head><meta charset="utf-8"></head>` +
    `<body style="font-family:Arial,sans-serif;font-size:11pt;font-weight:normal;font-style:normal;line-height:1.5;color:#000000;">` +
    (devotion.seriesLabel.trim()
      ? `<p style="${DOC_P_STYLE}">${escapeHtml(devotion.seriesLabel)}</p>`
      : '') +
    `<p style="${DOC_P_STYLE}">${escapeHtml(devotion.title)}</p>` +
    `<p style="${DOC_P_STYLE}">Date: ${escapeHtml(devotion.devotionDate)} | Theme Scripture: ${escapeHtml(devotion.scriptureRef)} | Preacher: ${escapeHtml(devotion.author)}</p>` +
    (devotion.scriptureQuote.trim()
      ? `<p style="${DOC_P_STYLE}">${escapeHtml(devotion.scriptureQuote).replace(/\n/g, '<br>')}</p>`
      : '') +
    bodyHtml +
    (devotion.furtherStudy.trim()
      ? `<p style="${DOC_LINE_P_STYLE}">&nbsp;</p><p style="${DOC_LINE_P_STYLE}">Further Study</p><p style="${DOC_P_STYLE}">${escapeHtml(devotion.furtherStudy).replace(/\n/g, '<br>')}</p>`
      : '') +
    (devotion.prayerPoint.trim()
      ? `<p style="${DOC_LINE_P_STYLE}">Closing Prayer</p><p style="${DOC_P_STYLE}">${escapeHtml(devotion.prayerPoint).replace(/\n/g, '<br>')}</p>`
      : '') +
    `</body></html>`
  );
}

function parseDriveErrorInfo(rawBody: string): { reason: string; message: string } {
  if (!rawBody) return { reason: '', message: '' };
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: {
        message?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    const reason = (parsed.error?.errors?.[0]?.reason ?? '').trim().toLowerCase();
    const message = (
      parsed.error?.errors?.[0]?.message ||
      parsed.error?.message ||
      rawBody
    ).trim();
    return { reason, message };
  } catch {
    return { reason: '', message: rawBody.trim() };
  }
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
        await delay(750 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 300));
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

    if (RETRYABLE_STATUSES.has(res.status)) {
      if (attempt < MAX_DRIVE_RETRIES) {
        attempt += 1;
        await delay(850 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 350));
        continue;
      }
    }

    if (!res.ok) {
      const rawText = await res.text().catch(() => '');
      const { reason, message } = parseDriveErrorInfo(rawText);
      const lowerMsg = message.toLowerCase();

      if (res.status === 403) {
        if (
          RATE_LIMIT_403_REASONS.has(reason) ||
          lowerMsg.includes('rate limit') ||
          lowerMsg.includes('too many requests')
        ) {
          if (attempt < MAX_DRIVE_RETRIES) {
            attempt += 1;
            await delay(950 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 400));
            continue;
          }
          throw new Error(
            'Google Drive temporarily slowed uploads because several files ran together. Retry safely — already uploaded devotions will be skipped.'
          );
        }

        if (
          AUTH_403_REASONS.has(reason) ||
          lowerMsg.includes('insufficient authentication scopes') ||
          lowerMsg.includes('insufficient permission')
        ) {
          throw new DriveAuthExpiredError(
            'Google Drive permission was not granted for this session. Please reconnect Google Drive and ensure the Drive permission checkbox is checked.'
          );
        }

        if (reason === 'storagequotaexceeded') {
          throw new Error(
            'Google Drive storage is full on this Google account. Free up Drive space and retry.'
          );
        }

        if (reason === 'accessnotconfigured' || reason === 'servicedisabled') {
          throw new Error(
            'Google Drive API is not enabled on this project yet. Enable the Google Drive API in Google Cloud Console and retry.'
          );
        }
      }

      const detail = message ? message.slice(0, 200) : 'Please try again.';
      if (res.status === 400 || res.status === 413) {
        throw new DriveConversionError(
          res.status,
          `Google Drive request failed (${res.status}). ${detail}`
        );
      }
      throw new Error(`Google Drive request failed (${res.status}). ${detail}`);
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

async function findChildFolderEntry(
  token: string,
  parentId: string,
  names: string | string[],
  roleTag?: { role: 'year' | 'month'; key: string; value: string }
): Promise<{ id: string; name: string } | null> {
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
    if (tagData.files?.[0]?.id) {
      return { id: tagData.files[0].id, name: tagData.files[0].name || '' };
    }
  }

  const candidateNames = Array.isArray(names) ? names : [names];
  for (const candidateName of candidateNames) {
    const cleanName = candidateName.trim();
    if (!cleanName) continue;
    const nameParams = new URLSearchParams({
      q: `mimeType = '${FOLDER_MIME}' and name = '${escapeDriveQueryValue(cleanName)}' and '${safeParent}' in parents and trashed = false`,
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
    if (data.files?.[0]?.id) {
      return { id: data.files[0].id, name: data.files[0].name || cleanName };
    }
  }
  return null;
}

async function renameDriveFolder(
  token: string,
  folderId: string,
  newName: string,
  extraAppProps?: Record<string, string>
): Promise<void> {
  await driveFetchJson<{ id?: string }>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(folderId)}?fields=id&supportsAllDrives=true`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim(),
        appProperties: {
          fellowshipApp: 'gaf-devotions',
          ...(extraAppProps ?? {}),
        },
      }),
    }
  );
}

async function findOrRenameMonthFolder(
  token: string,
  yearFolderId: string,
  yearLabel: string,
  canonicalMonthLabel: string
): Promise<string | null> {
  const driveMonthName = getChronologicalDriveMonthName(canonicalMonthLabel);
  const found = await findChildFolderEntry(
    token,
    yearFolderId,
    [driveMonthName, canonicalMonthLabel],
    {
      role: 'month',
      key: 'monthLabel',
      value: canonicalMonthLabel,
    }
  );
  if (!found) return null;
  if (found.name.trim() !== driveMonthName) {
    await renameDriveFolder(token, found.id, driveMonthName, {
      folderRole: 'month',
      yearLabel,
      monthLabel: canonicalMonthLabel,
    }).catch(() => {});
  }
  return found.id;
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
  const safeId = safeDevotionAppPropId(devotionId);
  if (!safeId) return null;
  const params = new URLSearchParams({
    q: `mimeType = '${DOC_MIME}' and trashed = false and appProperties has { key='fellowshipApp' and value='gaf-devotions' } and appProperties has { key='devotionId' and value='${escapeDriveQueryValue(safeId)}' }`,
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

function buildMultipartDocBody(
  metadata: Record<string, unknown>,
  html: string
): { boundary: string; body: Blob } {
  const boundary = `gaf_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const body = new Blob(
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
  return { boundary, body };
}

/**
 * Uses Blob multipart assembly with UTF-8 control-char sanitization and
 * automatic simplified-HTML fallback if Google Docs rejects complex markup.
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

  const metadata = {
    name: sanitizeForDrive(fileName).trim().slice(0, 180) || 'Untitled Devotion',
    mimeType: DOC_MIME,
    parents: [folderId],
    appProperties: {
      fellowshipApp: 'gaf-devotions',
      devotionId: safeDevotionAppPropId(devotion.id),
    },
  };

  const tryCreate = async (html: string): Promise<string> => {
    const { boundary, body } = buildMultipartDocBody(metadata, html);
    const created = await driveFetchJson<{ id?: string }>(
      `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id&supportsAllDrives=true`,
      token,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      }
    );
    if (!created.id) {
      throw new Error(`Google Drive did not return a file ID for "${devotion.title}".`);
    }
    return created.id;
  };

  try {
    return await tryCreate(buildDevotionDocHtml(devotion));
  } catch (err) {
    if (err instanceof DriveConversionError) {
      return await tryCreate(buildSimpleFallbackHtml(devotion));
    }
    throw err;
  }
}

/**
 * Updates an existing Google Doc in place when a devotion is edited or reformatted,
 * keeping the exact same fileId & URL so zero duplicates are ever created, and
 * moving parents if the devotion's date moved it to another chronological Month folder.
 */
async function updateDevotionGoogleDoc(
  token: string,
  fileId: string,
  fileName: string,
  devotion: DevotionRecord,
  targetFolderId?: string,
  currentParents?: string[]
): Promise<string> {
  const metadata = {
    name: sanitizeForDrive(fileName).trim().slice(0, 180) || 'Untitled Devotion',
    appProperties: {
      fellowshipApp: 'gaf-devotions',
      devotionId: safeDevotionAppPropId(devotion.id),
    },
  };

  const queryParams = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id',
    supportsAllDrives: 'true',
  });

  if (targetFolderId && (!currentParents || !currentParents.includes(targetFolderId))) {
    queryParams.set('addParents', targetFolderId);
    if (currentParents && currentParents.length > 0) {
      const toRemove = currentParents.filter((p) => p !== targetFolderId).join(',');
      if (toRemove) {
        queryParams.set('removeParents', toRemove);
      }
    }
  }

  const tryPatch = async (html: string): Promise<string> => {
    const { boundary, body } = buildMultipartDocBody(metadata, html);
    const updated = await driveFetchJson<{ id?: string }>(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?${queryParams.toString()}`,
      token,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      }
    );
    return updated.id || fileId;
  };

  try {
    return await tryPatch(buildDevotionDocHtml(devotion));
  } catch (err) {
    if (err instanceof DriveConversionError) {
      return await tryPatch(buildSimpleFallbackHtml(devotion));
    }
    throw err;
  }
}

interface DriveBatchHierarchyCache {
  rootFolderId?: string;
  yearFolders: Map<string, string>;
  monthFolders: Map<string, string>;
  folderDocs: Map<string, Promise<{ ids: Map<string, string>; names: Map<string, string> }>>;
}

function createBatchHierarchyCache(rootHintId?: string | null): DriveBatchHierarchyCache {
  return {
    rootFolderId: rootHintId?.trim() || undefined,
    yearFolders: new Map(),
    monthFolders: new Map(),
    folderDocs: new Map(),
  };
}

function getOrCreateFolderWithMutex(
  cacheKey: string,
  factory: () => Promise<string>
): Promise<string> {
  const existing = inFlightFolderPromises.get(cacheKey);
  if (existing) return existing;
  const created = factory().finally(() => {
    inFlightFolderPromises.delete(cacheKey);
  });
  inFlightFolderPromises.set(cacheKey, created);
  return created;
}

/**
 * Guarantees Root -> Year -> Month folder hierarchy exists inside Google Drive.
 * Never allows a devotion to fall back into Drive root without its Year/Month subfolders.
 */
export async function ensureFolderHierarchy(
  token: string,
  rootHintId: string | null | undefined,
  yearLabel: string,
  monthLabel: string,
  batchCache?: DriveBatchHierarchyCache
): Promise<{
  rootFolderId: string;
  yearFolderId: string;
  monthFolderId: string;
  folderPath: string;
  createdFoldersCount: number;
}> {
  let createdFoldersCount = 0;

  let rootFolderId = batchCache?.rootFolderId || '';
  if (!rootFolderId) {
    rootFolderId = await getOrCreateFolderWithMutex(`root::${ROOT_DRIVE_FOLDER_NAME}`, async () => {
      const found = await findRootFolder(token, rootHintId);
      if (found) return found;
      createdFoldersCount += 1;
      return await createDriveFolder(token, ROOT_DRIVE_FOLDER_NAME, undefined, {
        folderRole: 'root',
      });
    });
    if (batchCache) {
      batchCache.rootFolderId = rootFolderId;
    }
  }

  let yearFolderId = batchCache?.yearFolders.get(yearLabel) || '';
  if (!yearFolderId) {
    yearFolderId = await getOrCreateFolderWithMutex(`year::${rootFolderId}::${yearLabel}`, async () => {
      const found = await findChildFolderEntry(token, rootFolderId, yearLabel, {
        role: 'year',
        key: 'yearLabel',
        value: yearLabel,
      });
      if (found) return found.id;
      createdFoldersCount += 1;
      return await createDriveFolder(token, yearLabel, rootFolderId, {
        folderRole: 'year',
        yearLabel,
      });
    });
    batchCache?.yearFolders.set(yearLabel, yearFolderId);
  }

  const monthCacheKey = `${yearLabel}::${monthLabel}`;
  const driveMonthName = getChronologicalDriveMonthName(monthLabel);
  let monthFolderId = batchCache?.monthFolders.get(monthCacheKey) || '';
  if (!monthFolderId) {
    monthFolderId = await getOrCreateFolderWithMutex(
      `month::${yearFolderId}::${monthLabel}`,
      async () => {
        const existingId = await findOrRenameMonthFolder(
          token,
          yearFolderId,
          yearLabel,
          monthLabel
        );
        if (existingId) return existingId;
        createdFoldersCount += 1;
        return await createDriveFolder(token, driveMonthName, yearFolderId, {
          folderRole: 'month',
          yearLabel,
          monthLabel,
        });
      }
    );
    batchCache?.monthFolders.set(monthCacheKey, monthFolderId);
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
 * Duplicate-proof single-devotion upload used for immediate upload on save
 * and for syncing pending devotions from other admins/devices.
 */
export async function autoUploadSingleDevotionToDrive(params: {
  token: string;
  devotion: DevotionRecord;
  edition?: DevotionEditionInfo;
  driveEmail: string | null;
  callerEmail: string;
  sharedArchiveState?: DevotionArchiveStateRecord | null;
  batchCache?: DriveBatchHierarchyCache;
  updateContentIfSynced?: boolean;
}): Promise<SingleDriveUploadResult> {
  const {
    token,
    devotion,
    edition,
    driveEmail,
    callerEmail,
    sharedArchiveState,
    batchCache,
    updateContentIfSynced,
  } = params;

  const existingFlight = inFlightUploadPromises.get(devotion.id);
  if (existingFlight) {
    return existingFlight;
  }

  const syncedBy = (driveEmail || callerEmail || '').trim().toLowerCase();

  const uploadPromise = (async (): Promise<SingleDriveUploadResult> => {
    try {
      const folderLabels = resolveDevotionFolderLabels(
        devotion.devotionDate,
        devotion.createdAt ? devotion.createdAt.toMillis() : null
      );
      const hierarchy = await ensureFolderHierarchy(
        token,
        sharedArchiveState?.rootFolderId,
        folderLabels.yearLabel,
        folderLabels.monthLabel,
        batchCache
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

      // 3. Check exact filename inside the target Month subfolder (using batch cache when available)
      if (!existingFile) {
        let folderDocsPromise = batchCache?.folderDocs.get(hierarchy.monthFolderId);
        if (!folderDocsPromise) {
          folderDocsPromise = listDocsInFolder(token, hierarchy.monthFolderId);
          batchCache?.folderDocs.set(hierarchy.monthFolderId, folderDocsPromise);
        }
        const folderDocs = await folderDocsPromise;
        const matchId =
          folderDocs.ids.get(devotion.id) ??
          folderDocs.ids.get(safeDevotionAppPropId(devotion.id)) ??
          folderDocs.names.get(fileName.trim().toLowerCase());
        if (matchId) {
          existingFile = {
            id: matchId,
            name: fileName,
            parents: [hierarchy.monthFolderId],
          };
        }
      }

      const rootFolderUrl = buildFolderUrl(hierarchy.rootFolderId);

      if (existingFile?.id) {
        let activeFileId = existingFile.id;
        const parentMismatch = Boolean(
          existingFile.parents?.[0] && existingFile.parents[0] !== hierarchy.monthFolderId
        );
        const nameMismatch = Boolean(
          existingFile.name && existingFile.name.trim() !== fileName.trim()
        );
        const shouldUpdateDoc = Boolean(
          updateContentIfSynced ||
            devotion.driveSyncStatus !== 'synced' ||
            parentMismatch ||
            nameMismatch
        );

        if (shouldUpdateDoc) {
          activeFileId = await updateDevotionGoogleDoc(
            token,
            activeFileId,
            fileName,
            devotion,
            hierarchy.monthFolderId,
            existingFile.parents
          );
        }

        const resolvedFolderId = shouldUpdateDoc
          ? hierarchy.monthFolderId
          : existingFile.parents?.[0] ?? hierarchy.monthFolderId;
        const docUrl = buildDocUrl(activeFileId);
        await updateDevotionDriveSyncState(devotion.id, {
          driveSyncStatus: 'synced',
          driveFileId: activeFileId,
          driveFolderId: resolvedFolderId,
          driveFolderPath: hierarchy.folderPath,
          driveDocUrl: docUrl,
          driveSyncedBy: syncedBy,
          driveLastError: '',
          markSyncedTimestamp: true,
        }).catch(() => {
          // Do not overwrite a succeeded Drive doc with 'failed' if Firestore sync races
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
          status: shouldUpdateDoc ? 'uploaded' : 'already_exists',
          rootFolderId: hierarchy.rootFolderId,
          rootFolderUrl,
          folderId: resolvedFolderId,
          folderPath: hierarchy.folderPath,
          fileId: activeFileId,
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

      // Update batch folder cache so another devotion in the same batch cannot collide
      if (batchCache?.folderDocs.has(hierarchy.monthFolderId)) {
        const docs = await batchCache.folderDocs.get(hierarchy.monthFolderId)!.catch(() => null);
        if (docs) {
          docs.ids.set(devotion.id, fileId);
          docs.names.set(fileName.trim().toLowerCase(), fileId);
        }
      }

      await updateDevotionDriveSyncState(devotion.id, {
        driveSyncStatus: 'synced',
        driveFileId: fileId,
        driveFolderId: hierarchy.monthFolderId,
        driveFolderPath: hierarchy.folderPath,
        driveDocUrl: docUrl,
        driveSyncedBy: syncedBy,
        driveLastError: '',
        markSyncedTimestamp: true,
      }).catch(() => {
        // Drive upload succeeded; ignore transient Firestore sync write race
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
      inFlightUploadPromises.delete(devotion.id);
    }
  })();

  inFlightUploadPromises.set(devotion.id, uploadPromise);
  return uploadPromise;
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

  const sortedClusters = [...yearClusters].sort((a, b) => {
    if (a.isDated !== b.isDated) return a.isDated ? -1 : 1;
    return a.yearKey.localeCompare(b.yearKey);
  });

  for (const yearCluster of sortedClusters) {
    const safeYearLabel = yearCluster.yearLabel.trim() || 'Undated / Other';
    let yearId: string | null = null;
    if (rootFolderId) {
      const foundYear = await findChildFolderEntry(token, rootFolderId, safeYearLabel, {
        role: 'year',
        key: 'yearLabel',
        value: safeYearLabel,
      });
      yearId = foundYear?.id ?? null;
    }
    if (yearId) {
      existingYearIds[safeYearLabel] = yearId;
    } else if (!yearsToCreate.includes(safeYearLabel)) {
      yearsToCreate.push(safeYearLabel);
    }

    const sortedMonths = [...yearCluster.months].sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );

    for (const monthFolder of sortedMonths) {
      const { monthLabel: safeMonthLabel } = normalizeClusterLabels(
        safeYearLabel,
        monthFolder.monthLabel
      );
      let monthId: string | null = null;
      if (yearId) {
        monthId = await findOrRenameMonthFolder(token, yearId, safeYearLabel, safeMonthLabel);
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

      const chronoItems = sortDevotionsChronologically(monthFolder.items, 'asc');
      for (const item of chronoItems) {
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

  uploads.sort((a, b) => compareDevotionsChronologically(a.devotion, b.devotion, 'asc'));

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
    const existing = await findChildFolderEntry(token, rootFolderId, yearLabel, {
      role: 'year',
      key: 'yearLabel',
      value: yearLabel,
    });
    if (existing) {
      yearIds[yearLabel] = existing.id;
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
    const driveMonthName = getChronologicalDriveMonthName(entry.monthLabel);
    let parentYearId = yearIds[entry.yearLabel];
    if (!parentYearId) {
      parentYearId = await createDriveFolder(token, entry.yearLabel, rootFolderId, {
        folderRole: 'year',
        yearLabel: entry.yearLabel,
      });
      yearIds[entry.yearLabel] = parentYearId;
      createdFoldersCount += 1;
    }
    onProgress?.(`Creating "${driveMonthName}" subfolder...`, 0, plan.uploads.length);
    const existingMonthId = await findOrRenameMonthFolder(
      token,
      parentYearId,
      entry.yearLabel,
      entry.monthLabel
    );
    if (existingMonthId) {
      monthIds[compositeKey] = existingMonthId;
    } else {
      monthIds[compositeKey] = await createDriveFolder(token, driveMonthName, parentYearId, {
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
    if (inFlightUploadPromises.has(item.devotion.id)) {
      skippedCount += 1;
      continue;
    }

    const placeholderResolve = (async (): Promise<SingleDriveUploadResult> => {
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
        const docUrl = buildDocUrl(alreadyInDrive.id);
        await updateDevotionDriveSyncState(item.devotion.id, {
          driveSyncStatus: 'synced',
          driveFileId: alreadyInDrive.id,
          driveFolderId: alreadyInDrive.parents?.[0] ?? targetMonthId,
          driveFolderPath: folderPath,
          driveDocUrl: docUrl,
          driveSyncedBy: syncedBy,
          driveLastError: '',
          markSyncedTimestamp: true,
        }).catch(() => {});
        return {
          status: 'already_exists',
          rootFolderId,
          rootFolderUrl,
          folderId: alreadyInDrive.parents?.[0] ?? targetMonthId,
          folderPath,
          fileId: alreadyInDrive.id,
          docUrl,
        };
      }

      const fileId = await uploadDevotionAsGoogleDoc(
        token,
        targetMonthId,
        item.fileName,
        item.devotion
      );
      uploadedCount += 1;
      const docUrl = buildDocUrl(fileId);
      await updateDevotionDriveSyncState(item.devotion.id, {
        driveSyncStatus: 'synced',
        driveFileId: fileId,
        driveFolderId: targetMonthId,
        driveFolderPath: folderPath,
        driveDocUrl: docUrl,
        driveSyncedBy: syncedBy,
        driveLastError: '',
        markSyncedTimestamp: true,
      }).catch(() => {});
      return {
        status: 'uploaded',
        rootFolderId,
        rootFolderUrl,
        folderId: targetMonthId,
        folderPath,
        fileId,
        docUrl,
      };
    })();

    inFlightUploadPromises.set(item.devotion.id, placeholderResolve);

    try {
      await placeholderResolve;
      if (i + 1 < plan.uploads.length) {
        await delay(BATCH_UPLOAD_PACING_MS);
      }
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
      inFlightUploadPromises.delete(item.devotion.id);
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
 * Automatically uploads devotions that are not yet marked 'synced' in Firestore
 * strictly in chronological order using a shared batch folder cache and gentle
 * inter-item pacing to avoid Google Drive rate-limit errors.
 */
export async function syncPendingDevotionsToDrive(params: {
  token: string;
  devotions: DevotionRecord[];
  editionMap: Record<string, DevotionEditionInfo>;
  driveEmail: string | null;
  callerEmail: string;
  sharedArchiveState?: DevotionArchiveStateRecord | null;
  onlyPendingWithoutErrors?: boolean;
  onProgress?: (statusText: string, done: number, total: number) => void;
}): Promise<{
  uploadedCount: number;
  alreadyExistsCount: number;
  failedItems: Array<{ id: string; title: string; error: string }>;
  rootFolderUrl: string;
}> {
  const {
    token,
    devotions,
    editionMap,
    driveEmail,
    callerEmail,
    sharedArchiveState,
    onlyPendingWithoutErrors,
    onProgress,
  } = params;

  const pending = sortDevotionsChronologically(
    devotions.filter((d) => {
      const isSynced = d.driveSyncStatus === 'synced' && Boolean(d.driveFileId);
      if (isSynced) return false;
      if (onlyPendingWithoutErrors && d.driveSyncStatus === 'failed') return false;
      return true;
    }),
    'asc'
  );

  let uploadedCount = 0;
  let alreadyExistsCount = 0;
  const failedItems: Array<{ id: string; title: string; error: string }> = [];
  let rootFolderUrl = sharedArchiveState?.rootFolderUrl || '';
  const batchCache = createBatchHierarchyCache(sharedArchiveState?.rootFolderId);

  for (let i = 0; i < pending.length; i++) {
    const item = pending[i];
    onProgress?.(
      `Uploading "${item.title}" (${i + 1} of ${pending.length})...`,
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
        batchCache,
        updateContentIfSynced: Boolean(item.driveFileId),
      });
      if (res.rootFolderUrl) rootFolderUrl = res.rootFolderUrl;
      if (res.status === 'uploaded') uploadedCount += 1;
      else if (res.status === 'already_exists') alreadyExistsCount += 1;
      if (res.status === 'uploaded' && i + 1 < pending.length) {
        await delay(BATCH_UPLOAD_PACING_MS);
      }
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

  onProgress?.('Drive sync complete.', pending.length, pending.length);
  return { uploadedCount, alreadyExistsCount, failedItems, rootFolderUrl };
}

/**
 * Updates EVERY devotion (already-uploaded and pending) in strict chronological order
 * inside Google Drive in place — renaming Month subfolders chronologically
 * ("01. January 2026" .. "12. December 2026"), updating content with the constant-font
 * exact typed format, and ordering filenames chronologically with zero duplicates.
 */
export async function refreshUploadedDevotionsInDrive(params: {
  token: string;
  devotions: DevotionRecord[];
  editionMap: Record<string, DevotionEditionInfo>;
  driveEmail: string | null;
  callerEmail: string;
  sharedArchiveState?: DevotionArchiveStateRecord | null;
  onProgress?: (statusText: string, done: number, total: number) => void;
}): Promise<{
  updatedCount: number;
  failedItems: Array<{ id: string; title: string; error: string }>;
  rootFolderUrl: string;
}> {
  const {
    token,
    devotions,
    editionMap,
    driveEmail,
    callerEmail,
    sharedArchiveState,
    onProgress,
  } = params;

  const ordered = sortDevotionsChronologically(devotions, 'asc');
  let updatedCount = 0;
  const failedItems: Array<{ id: string; title: string; error: string }> = [];
  let rootFolderUrl = sharedArchiveState?.rootFolderUrl || '';
  const batchCache = createBatchHierarchyCache(sharedArchiveState?.rootFolderId);

  for (let i = 0; i < ordered.length; i++) {
    const item = ordered[i];
    onProgress?.(
      `Updating "${item.title}" in chronological order (${i + 1} of ${ordered.length})...`,
      i,
      ordered.length
    );
    try {
      const res = await autoUploadSingleDevotionToDrive({
        token,
        devotion: item,
        edition: editionMap[item.id],
        driveEmail,
        callerEmail,
        sharedArchiveState,
        batchCache,
        updateContentIfSynced: true,
      });
      if (res.rootFolderUrl) rootFolderUrl = res.rootFolderUrl;
      if (res.status === 'uploaded' || res.status === 'already_exists') {
        updatedCount += 1;
      }
      if (i + 1 < ordered.length) {
        await delay(BATCH_UPLOAD_PACING_MS);
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        throw err;
      }
      failedItems.push({
        id: item.id,
        title: item.title,
        error: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  }

  onProgress?.('All Drive files updated chronologically.', ordered.length, ordered.length);
  return { updatedCount, failedItems, rootFolderUrl };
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
  const existingYear = await findChildFolderEntry(token, rootFolderId, yearLabel, {
    role: 'year',
    key: 'yearLabel',
    value: yearLabel,
  });
  const yearId = existingYear
    ? existingYear.id
    : await createDriveFolder(token, yearLabel, rootFolderId, {
        folderRole: 'year',
        yearLabel,
      });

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
    const canonicalMonthLabel = `${monthName.trim()} ${yearNumber.trim()}`;
    const driveMonthName = getChronologicalDriveMonthName(canonicalMonthLabel);
    let monthId = await findOrRenameMonthFolder(token, yearId, yearLabel, canonicalMonthLabel);
    if (!monthId) {
      monthId = await createDriveFolder(token, driveMonthName, yearId, {
        folderRole: 'month',
        yearLabel,
        monthLabel: canonicalMonthLabel,
      });
    }
    return {
      rootFolderId,
      yearFolderUrl: buildFolderUrl(monthId),
      createdLabel: `${yearLabel} / ${driveMonthName}`,
    };
  }

  return {
    rootFolderId,
    yearFolderUrl: buildFolderUrl(yearId),
    createdLabel: yearLabel,
  };
}
