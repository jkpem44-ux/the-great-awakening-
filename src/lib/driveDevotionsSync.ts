import type { DevotionRecord } from '../lib/devotionsService';
import {
  normalizeDateKey,
  type DevotionEditionInfo,
  type DevotionYearCluster,
} from '../utils/devotionMatching';
import { parseDevotionSections, splitFurtherStudyList } from '../utils/parseDevotionText';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const DOC_MIME = 'application/vnd.google-apps.document';
export const ROOT_DRIVE_FOLDER_NAME = 'The Great Awakening Devotions';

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
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Google Drive request failed (${res.status}). ${text ? text.slice(0, 180) : 'Please try again.'}`
    );
  }

  return (await res.json()) as T;
}

interface DriveFileEntry {
  id: string;
  name: string;
  appProperties?: Record<string, string>;
}

async function findFolderByName(
  token: string,
  name: string,
  parentId?: string
): Promise<string | null> {
  const clauses = [
    `mimeType = '${FOLDER_MIME}'`,
    `name = '${escapeDriveQueryValue(name)}'`,
    'trashed = false',
  ];
  if (parentId) {
    clauses.push(`'${escapeDriveQueryValue(parentId)}' in parents`);
  } else {
    clauses.push(`'root' in parents`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id, name)',
    pageSize: '10',
    spaces: 'drive',
  });

  const data = await driveFetchJson<{ files?: DriveFileEntry[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    token
  );
  return data.files?.[0]?.id ?? null;
}

async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string
): Promise<string> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: FOLDER_MIME,
    appProperties: { fellowshipApp: 'gaf-devotions' },
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const created = await driveFetchJson<{ id: string }>(
    `${DRIVE_API_BASE}/files?fields=id`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
  return created.id;
}

async function listDocsInFolder(
  token: string,
  folderId: string
): Promise<{ ids: Set<string>; names: Set<string> }> {
  const ids = new Set<string>();
  const names = new Set<string>();
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${escapeDriveQueryValue(folderId)}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, appProperties)',
      pageSize: '200',
      spaces: 'drive',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const data = await driveFetchJson<{ nextPageToken?: string; files?: DriveFileEntry[] }>(
      `${DRIVE_API_BASE}/files?${params.toString()}`,
      token
    );

    for (const file of data.files ?? []) {
      if (file.appProperties?.devotionId) {
        ids.add(file.appProperties.devotionId);
      }
      if (file.name) {
        names.add(file.name.trim().toLowerCase());
      }
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  return { ids, names };
}

async function uploadDevotionAsGoogleDoc(
  token: string,
  folderId: string,
  fileName: string,
  devotion: DevotionRecord
): Promise<string> {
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

  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: text/html; charset=UTF-8\r\n\r\n' +
    `${html}\r\n` +
    `--${boundary}--`;

  const created = await driveFetchJson<{ id: string }>(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id`,
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  return created.id;
}

/**
 * Inspects Google Drive (only app-created folders/files via `drive.file`) and
 * builds a dry-run sync plan showing exactly which Year/Month folders and
 * devotions will be created or skipped before any write executes.
 */
export async function planDriveSync(
  token: string,
  yearClusters: DevotionYearCluster[],
  editionMap: Record<string, DevotionEditionInfo>
): Promise<DriveSyncPlan> {
  const rootFolderId = await findFolderByName(token, ROOT_DRIVE_FOLDER_NAME);
  const yearsToCreate: string[] = [];
  const monthsToCreate: Array<{ yearLabel: string; monthLabel: string }> = [];
  const existingYearIds: Record<string, string> = {};
  const existingMonthIds: Record<string, string> = {};
  const uploads: PlannedUploadItem[] = [];
  let skippedCount = 0;
  let totalDevotions = 0;

  for (const yearCluster of yearClusters) {
    let yearId: string | null = null;
    if (rootFolderId) {
      yearId = await findFolderByName(token, yearCluster.yearLabel, rootFolderId);
    }
    if (yearId) {
      existingYearIds[yearCluster.yearLabel] = yearId;
    } else {
      yearsToCreate.push(yearCluster.yearLabel);
    }

    for (const monthFolder of yearCluster.months) {
      let monthId: string | null = null;
      if (yearId) {
        monthId = await findFolderByName(token, monthFolder.monthLabel, yearId);
      }

      const monthCompositeKey = `${yearCluster.yearLabel}::${monthFolder.monthLabel}`;
      let existingDocs = { ids: new Set<string>(), names: new Set<string>() };

      if (monthId) {
        existingMonthIds[monthCompositeKey] = monthId;
        existingDocs = await listDocsInFolder(token, monthId);
      } else {
        monthsToCreate.push({
          yearLabel: yearCluster.yearLabel,
          monthLabel: monthFolder.monthLabel,
        });
      }

      for (const item of monthFolder.items) {
        totalDevotions += 1;
        const fileName = buildDriveDocFileName(item, editionMap[item.id]);
        const alreadyExists =
          existingDocs.ids.has(item.id) || existingDocs.names.has(fileName.trim().toLowerCase());
        if (alreadyExists) {
          skippedCount += 1;
        } else {
          uploads.push({
            devotion: item,
            yearLabel: yearCluster.yearLabel,
            monthLabel: monthFolder.monthLabel,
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
 * folders and uploading only new devotions as formatted Google Docs.
 */
export async function executeDriveSync(
  token: string,
  plan: DriveSyncPlan,
  onProgress?: (statusText: string, done: number, total: number) => void
): Promise<DriveSyncResult> {
  let createdFoldersCount = 0;
  let rootFolderId = plan.rootFolderId;

  if (!rootFolderId) {
    onProgress?.(`Creating "${plan.rootFolderName}" folder...`, 0, plan.uploads.length);
    rootFolderId = await createDriveFolder(token, plan.rootFolderName);
    createdFoldersCount += 1;
  }

  const yearIds: Record<string, string> = { ...plan.existingYearIds };
  const monthIds: Record<string, string> = { ...plan.existingMonthIds };

  for (const yearLabel of plan.yearsToCreate) {
    onProgress?.(`Creating "${yearLabel}" folder...`, 0, plan.uploads.length);
    yearIds[yearLabel] = await createDriveFolder(token, yearLabel, rootFolderId);
    createdFoldersCount += 1;
  }

  for (const entry of plan.monthsToCreate) {
    const compositeKey = `${entry.yearLabel}::${entry.monthLabel}`;
    const parentYearId = yearIds[entry.yearLabel];
    onProgress?.(`Creating "${entry.monthLabel}" subfolder...`, 0, plan.uploads.length);
    monthIds[compositeKey] = await createDriveFolder(token, entry.monthLabel, parentYearId);
    createdFoldersCount += 1;
  }

  let uploadedCount = 0;
  for (let i = 0; i < plan.uploads.length; i++) {
    const item = plan.uploads[i];
    const compositeKey = `${item.yearLabel}::${item.monthLabel}`;
    const targetMonthId = monthIds[compositeKey];
    onProgress?.(
      `Uploading "${item.devotion.title}" (${i + 1} of ${plan.uploads.length})...`,
      i,
      plan.uploads.length
    );
    await uploadDevotionAsGoogleDoc(token, targetMonthId, item.fileName, item.devotion);
    uploadedCount += 1;
  }

  onProgress?.('Sync complete.', plan.uploads.length, plan.uploads.length);

  return {
    rootFolderId,
    rootFolderUrl: `https://drive.google.com/drive/folders/${rootFolderId}`,
    createdFoldersCount,
    uploadedCount,
    skippedCount: plan.skippedCount,
  };
}

/**
 * Ensures a specific Year folder (and optional Month subfolder) exists inside
 * the fellowship's Google Drive root folder. Useful for opening a new year cleanly.
 */
export async function createYearAndMonthFolderInDrive(
  token: string,
  yearNumber: string,
  monthName?: string
): Promise<{ rootFolderId: string; yearFolderUrl: string; createdLabel: string }> {
  let rootFolderId = await findFolderByName(token, ROOT_DRIVE_FOLDER_NAME);
  if (!rootFolderId) {
    rootFolderId = await createDriveFolder(token, ROOT_DRIVE_FOLDER_NAME);
  }

  const yearLabel = `${yearNumber.trim()} Devotions`;
  let yearId = await findFolderByName(token, yearLabel, rootFolderId);
  if (!yearId) {
    yearId = await createDriveFolder(token, yearLabel, rootFolderId);
  }

  if (monthName && monthName.trim()) {
    const monthLabel = `${monthName.trim()} ${yearNumber.trim()}`;
    let monthId = await findFolderByName(token, monthLabel, yearId);
    if (!monthId) {
      monthId = await createDriveFolder(token, monthLabel, yearId);
    }
    return {
      rootFolderId,
      yearFolderUrl: `https://drive.google.com/drive/folders/${monthId}`,
      createdLabel: `${yearLabel} / ${monthLabel}`,
    };
  }

  return {
    rootFolderId,
    yearFolderUrl: `https://drive.google.com/drive/folders/${yearId}`,
    createdLabel: yearLabel,
  };
}
