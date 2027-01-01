import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, TARGET_DEVOTION_DRIVE_EMAIL } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const ARCHIVE_STATE_COLLECTION = 'devotionArchiveState';
const ARCHIVE_STATE_DOC_ID = 'main';
const ARCHIVE_STATE_PATH = `${ARCHIVE_STATE_COLLECTION}/${ARCHIVE_STATE_DOC_ID}`;

export const ARCHIVE_STATE_LIMITS = {
  ROOT_FOLDER_ID_MAX: 160,
  ROOT_FOLDER_NAME_MAX: 200,
  ROOT_FOLDER_URL_MAX: 300,
  EMAIL_MAX: 254,
} as const;

const DRIVE_FOLDER_URL_PATTERN = /^https:\/\/drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]+$/;

export interface DevotionArchiveStateRecord {
  rootFolderId: string;
  rootFolderName: string;
  rootFolderUrl: string;
  targetDriveEmail: string;
  lastConnectedEmail: string;
  lastConnectedBy: string;
  lastSyncedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function normalizeFolderUrl(raw: string): string {
  const trimmed = clampString(raw, ARCHIVE_STATE_LIMITS.ROOT_FOLDER_URL_MAX);
  return DRIVE_FOLDER_URL_PATTERN.test(trimmed) ? trimmed : '';
}

const LEGACY_DRIVE_EMAIL_TYPO = 'greatawakeningfellowship@gmail.com';

function normalizeTargetDriveEmail(raw: unknown): string {
  if (typeof raw !== 'string') return TARGET_DEVOTION_DRIVE_EMAIL;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned === LEGACY_DRIVE_EMAIL_TYPO) {
    return TARGET_DEVOTION_DRIVE_EMAIL;
  }
  return cleaned;
}

function mapArchiveState(data: Record<string, unknown>): DevotionArchiveStateRecord {
  return {
    rootFolderId: typeof data.rootFolderId === 'string' ? data.rootFolderId : '',
    rootFolderName: typeof data.rootFolderName === 'string' ? data.rootFolderName : '',
    rootFolderUrl: typeof data.rootFolderUrl === 'string' ? data.rootFolderUrl : '',
    targetDriveEmail: normalizeTargetDriveEmail(data.targetDriveEmail),
    lastConnectedEmail:
      typeof data.lastConnectedEmail === 'string' ? data.lastConnectedEmail : '',
    lastConnectedBy: typeof data.lastConnectedBy === 'string' ? data.lastConnectedBy : '',
    lastSyncedAt: data.lastSyncedAt instanceof Timestamp ? data.lastSyncedAt : null,
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
  };
}

export async function fetchDevotionArchiveState(): Promise<DevotionArchiveStateRecord | null> {
  try {
    const snap = await getDoc(doc(db, ARCHIVE_STATE_COLLECTION, ARCHIVE_STATE_DOC_ID));
    if (!snap.exists()) return null;
    return mapArchiveState(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ARCHIVE_STATE_PATH);
  }
}

export function subscribeDevotionArchiveState(
  onData: (state: DevotionArchiveStateRecord | null) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, ARCHIVE_STATE_COLLECTION, ARCHIVE_STATE_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapArchiveState(snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        try {
          handleFirestoreError(error, OperationType.GET, ARCHIVE_STATE_PATH);
        } catch {
          // Swallow inside background subscription callback when caller did not provide onError
        }
      }
    }
  );
}

export interface SaveDevotionArchiveStateInput {
  rootFolderId?: string;
  rootFolderName?: string;
  rootFolderUrl?: string;
  targetDriveEmail?: string;
  lastConnectedEmail?: string;
  lastConnectedBy?: string;
  markSynced?: boolean;
}

/**
 * Safely saves shared Drive archive metadata in `/devotionArchiveState/main`
 * while preserving previously stored folder details when only updating connection
 * or sync timestamps. Never stores OAuth access tokens.
 */
export async function saveDevotionArchiveState(
  input: SaveDevotionArchiveStateInput,
  existing?: DevotionArchiveStateRecord | null
): Promise<void> {
  let base = existing;
  if (base === undefined) {
    try {
      const snap = await getDoc(doc(db, ARCHIVE_STATE_COLLECTION, ARCHIVE_STATE_DOC_ID));
      base = snap.exists() ? mapArchiveState(snap.data() as Record<string, unknown>) : null;
    } catch {
      base = null;
    }
  }

  const rootFolderId = clampString(
    input.rootFolderId ?? base?.rootFolderId ?? '',
    ARCHIVE_STATE_LIMITS.ROOT_FOLDER_ID_MAX
  );
  const rootFolderName =
    clampString(
      input.rootFolderName ?? base?.rootFolderName ?? 'The Great Awakening Devotions',
      ARCHIVE_STATE_LIMITS.ROOT_FOLDER_NAME_MAX
    ) || 'The Great Awakening Devotions';
  const rawUrl =
    input.rootFolderUrl ??
    base?.rootFolderUrl ??
    (rootFolderId ? `https://drive.google.com/drive/folders/${rootFolderId}` : '');
  const rootFolderUrl = normalizeFolderUrl(rawUrl);

  const payload: Record<string, unknown> = {
    rootFolderId,
    rootFolderName,
    rootFolderUrl,
    targetDriveEmail: clampString(
      normalizeTargetDriveEmail(input.targetDriveEmail ?? base?.targetDriveEmail),
      ARCHIVE_STATE_LIMITS.EMAIL_MAX
    ),
    lastConnectedEmail: clampString(
      (input.lastConnectedEmail ?? base?.lastConnectedEmail ?? '').toLowerCase(),
      ARCHIVE_STATE_LIMITS.EMAIL_MAX
    ),
    lastConnectedBy: clampString(
      (input.lastConnectedBy ?? base?.lastConnectedBy ?? '').toLowerCase(),
      ARCHIVE_STATE_LIMITS.EMAIL_MAX
    ),
    updatedAt: serverTimestamp(),
  };

  if (input.markSynced) {
    payload.lastSyncedAt = serverTimestamp();
  } else if (base?.lastSyncedAt) {
    payload.lastSyncedAt = base.lastSyncedAt;
  }

  try {
    await setDoc(doc(db, ARCHIVE_STATE_COLLECTION, ARCHIVE_STATE_DOC_ID), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ARCHIVE_STATE_PATH);
  }
}
