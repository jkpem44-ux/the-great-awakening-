import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  GitCompare,
  Loader2,
  Lock,
  UserPlus,
} from 'lucide-react';
import {
  clearDriveAccessToken,
  connectGoogleDriveSession,
  DRIVE_TOKEN_CHANGED_EVENT,
  getDriveAccessToken,
  getDriveTokenEmail,
  PRIMARY_OWNER_EMAIL,
  TARGET_DEVOTION_DRIVE_EMAIL,
} from '../lib/firebase';
import {
  formatMemberAuthError,
  isNativeAndroidApp,
  logMemberAuthError,
} from '../lib/memberSyncService';
import type { DevotionRecord } from '../lib/devotionsService';
import type { DevotionArchiveStateRecord } from '../lib/devotionArchiveStateService';
import { saveDevotionArchiveState } from '../lib/devotionArchiveStateService';
import type { AdminMemberRecord } from '../lib/testimoniesService';
import {
  createYearAndMonthFolderInDrive,
  DriveAuthExpiredError,
  executeDriveSync,
  planDriveSync,
  refreshUploadedDevotionsInDrive,
  ROOT_DRIVE_FOLDER_NAME,
  syncPendingDevotionsToDrive,
  type DriveSyncPlan,
  type DriveSyncResult,
} from '../lib/driveDevotionsSync';
import {
  buildThemeEditionMap,
  getChronologicalDriveMonthName,
  groupDevotionsByYearAndMonth,
} from '../utils/devotionMatching';

interface AdminDevotionArchivesTabProps {
  devotions: DevotionRecord[];
  admins: AdminMemberRecord[];
  archiveState?: DevotionArchiveStateRecord | null;
  callerEmail: string;
  onOpenDevotion: (id: string) => void;
  onOpenAdminTeam: () => void;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
  busyAction: boolean;
  setBusyAction: (busy: boolean) => void;
}

const MONTH_OPTIONS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function formatArchiveTime(ts: { toDate: () => Date } | null | undefined): string {
  if (!ts) return 'Not yet';
  try {
    return ts.toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function AdminDevotionArchivesTab({
  devotions,
  admins,
  archiveState,
  callerEmail,
  onOpenDevotion,
  onOpenAdminTeam,
  onNotice,
  onError,
  busyAction,
  setBusyAction,
}: AdminDevotionArchivesTabProps) {
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [collapsedYears, setCollapsedYears] = useState<Record<string, boolean>>({});
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});

  // In-memory Drive session state synced live with firebase.ts cache
  const [driveEmail, setDriveEmail] = useState<string | null>(() => getDriveTokenEmail());
  const [hasDriveToken, setHasDriveToken] = useState<boolean>(() => Boolean(getDriveAccessToken()));
  const [driveConnecting, setDriveConnecting] = useState(false);

  useEffect(() => {
    const syncDriveTokenState = () => {
      setHasDriveToken(Boolean(getDriveAccessToken()));
      setDriveEmail(getDriveTokenEmail());
    };
    syncDriveTokenState();
    window.addEventListener(DRIVE_TOKEN_CHANGED_EVENT, syncDriveTokenState);
    return () => window.removeEventListener(DRIVE_TOKEN_CHANGED_EVENT, syncDriveTokenState);
  }, []);

  // Dry-run sync plan confirmation state (explicit user confirmation before bulk writes)
  const [syncPlan, setSyncPlan] = useState<DriveSyncPlan | null>(null);
  const [syncProgress, setSyncProgress] = useState<{ text: string; done: number; total: number } | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<DriveSyncResult | null>(null);

  // Manual Year / Month folder opener for upcoming years (e.g. 2027 Devotions / January 2027)
  const defaultNextYear = String(new Date().getFullYear());
  const [newFolderYear, setNewFolderYear] = useState(defaultNextYear);
  const [newFolderMonth, setNewFolderMonth] = useState<string>('');
  const [createdFolderLink, setCreatedFolderLink] = useState<{ label: string; url: string } | null>(null);

  const editionMap = useMemo(() => buildThemeEditionMap(devotions), [devotions]);
  const yearClusters = useMemo(
    () => groupDevotionsByYearAndMonth(devotions, sortOrder),
    [devotions, sortOrder]
  );

  const syncCounts = useMemo(() => {
    let synced = 0;
    let failed = 0;
    let pending = 0;
    for (const d of devotions) {
      if (d.driveSyncStatus === 'synced' && d.driveFileId) synced += 1;
      else if (d.driveSyncStatus === 'failed') failed += 1;
      else pending += 1;
    }
    return { synced, failed, pending, unsynced: pending + failed };
  }, [devotions]);

  const isTargetEmailAdmin = useMemo(() => {
    const target = TARGET_DEVOTION_DRIVE_EMAIL.toLowerCase();
    return (
      target === PRIMARY_OWNER_EMAIL.toLowerCase() ||
      admins.some((m) => m.email.toLowerCase() === target)
    );
  }, [admins]);

  const allCollapsed =
    yearClusters.length > 0 &&
    yearClusters.every((yc) => Boolean(collapsedYears[yc.yearKey]));

  const toggleAllYears = () => {
    if (allCollapsed) {
      setCollapsedYears({});
      setCollapsedMonths({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const yc of yearClusters) {
      next[yc.yearKey] = true;
    }
    setCollapsedYears(next);
  };

  const handleConnectDrive = async () => {
    if (isNativeAndroidApp()) {
      onError(
        'Google Drive archive sync uses Google browser OAuth. Please open the Admin Desk in a desktop or mobile web browser to connect Google Drive.'
      );
      return;
    }
    setDriveConnecting(true);
    onError(null);
    onNotice(null);
    setSyncPlan(null);
    try {
      const { token, email: signedEmail } = await connectGoogleDriveSession();
      setDriveEmail(signedEmail);
      setHasDriveToken(true);

      // Record shared connection metadata (never OAuth token) so all admins see the latest Drive target.
      await saveDevotionArchiveState(
        {
          targetDriveEmail: TARGET_DEVOTION_DRIVE_EMAIL,
          lastConnectedEmail: signedEmail || '',
          lastConnectedBy: callerEmail,
        },
        archiveState
      ).catch(() => {});

      const mismatchNote =
        signedEmail === TARGET_DEVOTION_DRIVE_EMAIL.toLowerCase()
          ? ''
          : ` Note: target fellowship Drive email is ${TARGET_DEVOTION_DRIVE_EMAIL}.`;

      const unsyncedItems = devotions.filter(
        (d) => !(d.driveSyncStatus === 'synced' && d.driveFileId)
      );

      if (unsyncedItems.length === 0) {
        onNotice(
          `Connected Google Drive for ${signedEmail || 'your Google account'}.${mismatchNote} All devotions are already synced.`
        );
        return;
      }

      setDriveConnecting(false);
      setBusyAction(true);
      setSyncProgress({
        text: `Uploading ${unsyncedItems.length} pending devotion${
          unsyncedItems.length === 1 ? '' : 's'
        } into Year & Month subfolders...`,
        done: 0,
        total: unsyncedItems.length,
      });

      const res = await syncPendingDevotionsToDrive({
        token,
        devotions,
        editionMap,
        driveEmail: signedEmail,
        callerEmail,
        sharedArchiveState: archiveState,
        onProgress: (text, done, total) => {
          setSyncProgress({ text, done, total });
        },
      });

      if (res.failedItems.length > 0) {
        onError(
          `Connected Google Drive (${signedEmail || 'Google account'}).${mismatchNote} Uploaded ${
            res.uploadedCount
          }, linked ${res.alreadyExistsCount} existing, and ${
            res.failedItems.length
          } failed (${res.failedItems
            .slice(0, 2)
            .map((f) => `${f.title}: ${f.error}`)
            .join('; ')}).`
        );
      } else {
        onNotice(
          `Connected Google Drive for ${
            signedEmail || 'your Google account'
          }.${mismatchNote} Immediately uploaded ${res.uploadedCount} devotion${
            res.uploadedCount === 1 ? '' : 's'
          } into Year & Month subfolders${
            res.alreadyExistsCount > 0
              ? ` and linked ${res.alreadyExistsCount} existing without duplicates`
              : ''
          }.`
        );
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleExpiredToken();
        onError(err.message);
        return;
      }
      logMemberAuthError(err, 'Google sign-in for Drive access');
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (err instanceof Error && !code) {
        onError(err.message);
      } else {
        const formatted = formatMemberAuthError(err, 'google');
        onError(
          formatted.replace(
            'Please try Email & Password or Continue as Guest, or retry in a full browser tab.',
            'Please retry in a full browser tab or check popup permissions.'
          )
        );
      }
    } finally {
      setDriveConnecting(false);
      setBusyAction(false);
      setSyncProgress(null);
    }
  };

  const handleDisconnectDrive = () => {
    clearDriveAccessToken();
    setHasDriveToken(false);
    setDriveEmail(null);
    setSyncPlan(null);
    setSyncProgress(null);
    onNotice('Google Drive connection cleared from this browser session.');
  };

  const handleExpiredToken = () => {
    clearDriveAccessToken();
    setHasDriveToken(false);
    setDriveEmail(null);
    setSyncPlan(null);
    setSyncProgress(null);
  };

  const handleAutoUploadPending = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      handleExpiredToken();
      onError('Your Google Drive session expired. Please reconnect with Google first.');
      return;
    }
    if (syncCounts.unsynced === 0) {
      onNotice('Every devotion is already uploaded to Google Drive.');
      return;
    }

    setBusyAction(true);
    onError(null);
    onNotice(null);
    setSyncPlan(null);
    setSyncProgress({
      text: `Preparing Year & Month subfolders for ${syncCounts.unsynced} pending devotion${syncCounts.unsynced === 1 ? '' : 's'}...`,
      done: 0,
      total: syncCounts.unsynced,
    });
    try {
      const res = await syncPendingDevotionsToDrive({
        token,
        devotions,
        editionMap,
        driveEmail,
        callerEmail,
        sharedArchiveState: archiveState,
        onProgress: (text, done, total) => {
          setSyncProgress({ text, done, total });
        },
      });
      if (res.failedItems.length > 0) {
        onError(
          `Uploaded ${res.uploadedCount}, linked ${res.alreadyExistsCount} existing, and ${res.failedItems.length} failed (${res.failedItems
            .slice(0, 2)
            .map((f) => f.title)
            .join(', ')}). You can retry right away without duplicates.`
        );
      } else {
        onNotice(
          `Auto-upload complete: ${res.uploadedCount} new devotion${res.uploadedCount === 1 ? '' : 's'} uploaded into Year & Month subfolders${
            res.alreadyExistsCount > 0
              ? `, ${res.alreadyExistsCount} already existed in Drive (no duplicate created)`
              : ''
          }. All admins can now see them.`
        );
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleExpiredToken();
      }
      onError(err instanceof Error ? err.message : 'Auto-upload failed.');
    } finally {
      setBusyAction(false);
      setSyncProgress(null);
    }
  };

  const handlePrepareSync = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      handleExpiredToken();
      onError('Please sign in with Google to connect Google Drive first.');
      return;
    }
    if (devotions.length === 0) {
      onError('There are no devotions to sync yet. Add your first devotion in the Devotions tab.');
      return;
    }

    setBusyAction(true);
    onError(null);
    onNotice(null);
    setSyncPlan(null);
    setLastSyncResult(null);
    try {
      const plan = await planDriveSync(token, yearClusters, editionMap, archiveState?.rootFolderId);
      setSyncPlan(plan);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleExpiredToken();
      }
      onError(err instanceof Error ? err.message : 'Could not check Google Drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmSync = async () => {
    const token = getDriveAccessToken();
    if (!token || !syncPlan) return;

    setBusyAction(true);
    onError(null);
    onNotice(null);
    setSyncProgress({ text: 'Preparing folders...', done: 0, total: syncPlan.uploads.length });
    try {
      const result = await executeDriveSync(token, syncPlan, {
        driveEmail,
        callerEmail,
        sharedArchiveState: archiveState,
        onProgress: (text, done, total) => {
          setSyncProgress({ text, done, total });
        },
      });
      setLastSyncResult(result);
      setSyncPlan(null);
      if (result.failedItems.length > 0) {
        onError(
          `Synced ${result.uploadedCount} new devotion${result.uploadedCount === 1 ? '' : 's'}, skipped ${result.skippedCount} existing, and ${result.failedItems.length} failed. Retry safely anytime — already uploaded files will not be duplicated.`
        );
      } else {
        onNotice(
          `Google Drive synced: ${result.uploadedCount} new devotion${
            result.uploadedCount === 1 ? '' : 's'
          } uploaded, ${result.skippedCount} already present and skipped. All admins can now see the updated status.`
        );
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleExpiredToken();
      }
      onError(err instanceof Error ? err.message : 'Google Drive upload failed.');
    } finally {
      setBusyAction(false);
      setSyncProgress(null);
    }
  };

  const handleRefreshExistingDriveFiles = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      handleExpiredToken();
      onError('Your Google Drive session expired. Please reconnect with Google first.');
      return;
    }
    if (devotions.length === 0) {
      onNotice('There are no devotions to update in Google Drive yet.');
      return;
    }

    setBusyAction(true);
    onError(null);
    onNotice(null);
    setSyncPlan(null);
    setSyncProgress({
      text: `Updating all ${devotions.length} Google Drive file${
        devotions.length === 1 ? '' : 's'
      } and Month folders chronologically...`,
      done: 0,
      total: devotions.length,
    });
    try {
      const res = await refreshUploadedDevotionsInDrive({
        token,
        devotions,
        editionMap,
        driveEmail,
        callerEmail,
        sharedArchiveState: archiveState,
        onProgress: (text, done, total) => {
          setSyncProgress({ text, done, total });
        },
      });
      if (res.failedItems.length > 0) {
        onError(
          `Updated ${res.updatedCount} Google Drive file${
            res.updatedCount === 1 ? '' : 's'
          } chronologically, and ${res.failedItems.length} failed (${res.failedItems
            .slice(0, 2)
            .map((f) => f.title)
            .join(', ')}). You can retry safely without duplicates.`
        );
      } else {
        onNotice(
          `Updated all ${res.updatedCount} Google Drive file${
            res.updatedCount === 1 ? '' : 's'
          } & Month subfolders chronologically with constant font formatting.`
        );
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleExpiredToken();
      }
      onError(err instanceof Error ? err.message : 'Could not update Google Drive files.');
    } finally {
      setBusyAction(false);
      setSyncProgress(null);
    }
  };

  const handleCreateYearOrMonthFolder = async () => {
    const token = getDriveAccessToken();
    if (!token) {
      handleExpiredToken();
      onError('Please connect Google Drive first.');
      return;
    }
    const cleanYear = newFolderYear.trim();
    if (!/^\d{4}$/.test(cleanYear)) {
      onError('Please enter a 4-digit year (e.g. 2027).');
      return;
    }

    setBusyAction(true);
    onError(null);
    onNotice(null);
    try {
      const res = await createYearAndMonthFolderInDrive(
        token,
        cleanYear,
        newFolderMonth || undefined,
        archiveState?.rootFolderId,
        archiveState,
        driveEmail,
        callerEmail
      );
      setCreatedFolderLink({ label: res.createdLabel, url: res.yearFolderUrl });
      onNotice(`Folder ready in Google Drive: "${res.createdLabel}".`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleExpiredToken();
      }
      onError(err instanceof Error ? err.message : 'Could not create Drive folder.');
    } finally {
      setBusyAction(false);
    }
  };

  const driveMatchesTarget =
    driveEmail?.toLowerCase() === TARGET_DEVOTION_DRIVE_EMAIL.toLowerCase();

  return (
    <div className="px-3.5 py-4 sm:p-7 flex-1 space-y-4 sm:space-y-6 min-w-0 w-full">
      {/* Privacy banner */}
      <div className="bg-[#F3EFE6] border border-[#D4AF37]/40 px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 text-xs text-[#3B352E]">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <Lock className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
          <p className="min-w-0 flex-1 leading-relaxed break-words">
            <span className="font-semibold text-[#1C1917]">Admin-Only Year &amp; Month Clusters.</span>{' '}
            Your regular list in the <span className="font-medium">Devotions</span> tab stays intact.
            Here, every devotion is neatly clustered by <span className="font-medium">Year</span>{' '}
            (<span className="tabular-nums">2026 Devotions</span>,{' '}
            <span className="tabular-nums">2027 Devotions</span>, and each new year automatically)
            with chronological <span className="font-medium">month subfolders</span> inside.
          </p>
        </div>
        <span className="shrink-0 self-start sm:self-center tabular-nums font-medium text-[#6B6257] pl-6 sm:pl-0">
          {yearClusters.length} year{yearClusters.length === 1 ? '' : 's'} · {devotions.length} total
        </span>
      </div>

      {/* Google Drive Sync Section */}
      <section className="bg-white border border-[#D9D1C2] p-4 sm:p-6 space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <p className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] text-[#7F5E10]">
              <CloudUpload className="w-4 h-4 shrink-0" />
              <span>Google Drive Archive Sync</span>
            </p>
            <h3 className="font-display text-base sm:text-lg text-[#1C1917] leading-snug break-words">
              <span className="block sm:inline text-[11px] sm:text-lg font-sans sm:font-display uppercase sm:normal-case tracking-[0.06em] sm:tracking-normal text-[#575049] sm:text-[#1C1917]">
                Target Drive:
              </span>{' '}
              <span className="break-all text-[#1C1917]">{TARGET_DEVOTION_DRIVE_EMAIL}</span>
            </h3>
            <p className="text-xs leading-relaxed text-[#575049] max-w-2xl break-words">
              Syncs your clusters into{' '}
              <span className="font-medium text-[#1C1917]">{ROOT_DRIVE_FOLDER_NAME}</span> with
              matching year folders and month subfolders, saving each devotion as a formatted Google
              Doc and skipping any that are already uploaded. Only folders and documents created by
              this app are accessed.
            </p>
          </div>

          {hasDriveToken && (
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#EFE9DD] min-w-0">
              <span className="text-xs text-[#3F6212] font-medium break-all min-w-0">
                Connected: {driveEmail || 'Google account'}
              </span>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleDisconnectDrive}
                className="px-3 py-1.5 min-h-[36px] sm:min-h-0 text-[11px] border border-[#D9D1C2] text-[#575049] hover:text-[#1C1917] hover:border-[#7F5E10] cursor-pointer shrink-0 touch-manipulation"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>

        {/* Shared status visible to ALL admins even before connecting Drive in this browser */}
        <div className="bg-[#FAF8F3] border border-[#E4DDD0] px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#3B352E]">
          <div className="space-y-1 min-w-0 flex-1">
            <p className="font-medium text-[#1C1917] flex flex-wrap items-center gap-x-3 gap-y-1.5 tabular-nums">
              <span className="inline-flex items-center gap-1 text-[#3F6212]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {syncCounts.synced} in Drive
              </span>
              <span className="inline-flex items-center gap-1 text-[#7F5E10]">
                <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                {syncCounts.pending} pending
              </span>
              {syncCounts.failed > 0 && (
                <span className="inline-flex items-center gap-1 text-[#9A3412]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {syncCounts.failed} need retry
                </span>
              )}
            </p>
            <p className="text-[11px] leading-relaxed text-[#6B6257] break-words">
              {archiveState?.lastSyncedAt
                ? `Shared archive last synced ${formatArchiveTime(archiveState.lastSyncedAt)}${
                    archiveState.lastConnectedEmail
                      ? ` via ${archiveState.lastConnectedEmail}`
                      : ''
                  }.`
                : 'Shared archive status is synced live across every admin so no duplicate files are created.'}
            </p>
          </div>
          {(lastSyncResult?.rootFolderUrl || archiveState?.rootFolderUrl) && (
            <a
              href={lastSyncResult?.rootFolderUrl || archiveState?.rootFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs sm:text-[11px] font-medium border border-[#D4AF37]/60 bg-white text-[#7F5E10] hover:bg-[#F3EFE6] transition-colors shrink-0 text-center touch-manipulation"
            >
              <span>Open Shared Drive Folder</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          )}
        </div>

        {/* Helpful reminder if greatawakeningfellowship1@gmail.com isn't in Admin Team yet */}
        {!isTargetEmailAdmin && (
          <div className="bg-[#FAF8F3] border border-[#D4AF37]/50 px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#3B352E]">
            <p className="min-w-0 flex-1 leading-relaxed break-words">
              To sign directly into the Admin Desk and upload to{' '}
              <span className="font-semibold text-[#1C1917] break-all">
                {TARGET_DEVOTION_DRIVE_EMAIL}
              </span>
              , add it under <span className="font-medium">Admin Team</span> first.
            </p>
            <button
              type="button"
              onClick={onOpenAdminTeam}
              className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-3.5 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs border border-[#1C1917] text-[#1C1917] bg-white hover:bg-[#F3EFE6] transition-colors cursor-pointer shrink-0 touch-manipulation"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Open Admin Team</span>
            </button>
          </div>
        )}

        {!hasDriveToken ? (
          <div className="pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-[#E4DDD0]">
            <div className="space-y-1.5 min-w-0 flex-1 max-w-2xl">
              <p className="text-xs leading-relaxed text-[#575049] break-words">
                Connect{' '}
                <span className="font-medium text-[#1C1917] break-all">
                  {TARGET_DEVOTION_DRIVE_EMAIL}
                </span>{' '}
                once — any pending devotions upload immediately into Year &amp; Month subfolders,
                and every devotion saved afterward uploads automatically without pressing another
                button.
              </p>
              <p className="text-[11px] leading-relaxed text-[#7A7063] break-words">
                For Google account security, browser sessions keep Drive access in memory only —
                after a full page refresh (~1 hour), one quick click reconnects while every folder
                link and uploaded status stays permanently shared across all admins.
              </p>
            </div>
            <button
              type="button"
              disabled={driveConnecting || busyAction}
              onClick={() => void handleConnectDrive()}
              className="inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-4 py-2.5 min-h-[44px] bg-white border border-[#747775] rounded-[4px] text-[13px] font-medium text-[#1F1F1F] hover:bg-[#F8F9FA] transition-colors cursor-pointer disabled:opacity-60 shrink-0 touch-manipulation"
            >
              {driveConnecting ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#1F1F1F] shrink-0" />
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              )}
              <span>Reconnect Google Drive</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4 pt-3 border-t border-[#E4DDD0] min-w-0">
            {!driveMatchesTarget && (
              <div className="bg-[#FAF8F3] border border-[#D4AF37]/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#575049]">
                <span className="min-w-0 leading-relaxed break-words">
                  Currently connected as{' '}
                  <span className="font-medium text-[#1C1917] break-all">{driveEmail}</span> (not{' '}
                  <span className="break-all">{TARGET_DEVOTION_DRIVE_EMAIL}</span>). Uploads will go
                  into the connected account’s Drive.
                </span>
                <button
                  type="button"
                  onClick={() => void handleConnectDrive()}
                  className="self-start sm:self-center text-xs font-medium text-[#7F5E10] hover:underline cursor-pointer shrink-0 py-1 touch-manipulation"
                >
                  Switch Google Account
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
              {syncCounts.failed > 0 && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleAutoUploadPending()}
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 sm:px-5 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-medium uppercase tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer disabled:opacity-60 text-center leading-snug touch-manipulation"
                >
                  {busyAction && syncProgress ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Retry Failed Uploads ({syncCounts.failed})</span>
                </button>
              )}

              <button
                type="button"
                disabled={busyAction || devotions.length === 0}
                onClick={() => void handlePrepareSync()}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 sm:px-5 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-medium uppercase tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-60 text-center leading-snug touch-manipulation"
              >
                {busyAction && !syncProgress ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Check &amp; Sync to Google Drive</span>
              </button>

              {devotions.length > 0 && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleRefreshExistingDriveFiles()}
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 sm:px-5 py-2.5 min-h-[44px] sm:min-h-0 text-xs font-medium uppercase tracking-[0.05em] border border-[#1C1917] bg-white text-[#1C1917] hover:bg-[#F3EFE6] transition-colors cursor-pointer disabled:opacity-60 text-center leading-snug touch-manipulation"
                >
                  <CloudUpload className="w-3.5 h-3.5 shrink-0 text-[#7F5E10]" />
                  <span>Update Drive Files &amp; Order ({devotions.length})</span>
                </button>
              )}

              {(lastSyncResult?.rootFolderUrl || archiveState?.rootFolderUrl) && (
                <a
                  href={lastSyncResult?.rootFolderUrl || archiveState?.rootFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs border border-[#D4AF37]/60 text-[#7F5E10] hover:bg-[#FAF8F3] transition-colors text-center touch-manipulation"
                >
                  <span>Open Folder in Google Drive</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              )}
            </div>
            {syncCounts.pending > 0 && !syncProgress && (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7F5E10]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  Uploading {syncCounts.pending} pending devotion
                  {syncCounts.pending === 1 ? '' : 's'} to Google Drive automatically...
                </span>
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-[#6B6257] break-words">
              Connected for this session — every devotion placed or saved in the{' '}
              <span className="font-medium">Devotions</span> tab uploads immediately into its Year
              &amp; Month subfolder without duplicate files.
            </p>

            {/* Live upload progress */}
            {syncProgress && (
              <div className="bg-[#FAF8F3] border border-[#D9D1C2] px-3.5 sm:px-4 py-3 text-xs text-[#3B352E] flex items-start gap-2.5">
                <Loader2 className="w-4 h-4 animate-spin text-[#7F5E10] shrink-0 mt-0.5" />
                <span className="min-w-0 flex-1 leading-relaxed break-words">{syncProgress.text}</span>
              </div>
            )}

            {/* Explicit user confirmation before creating folders & uploading docs */}
            {syncPlan && (
              <div className="bg-[#FAF8F3] border border-[#7F5E10]/50 p-3.5 sm:p-4 space-y-3 text-xs text-[#3B352E] min-w-0">
                <p className="font-semibold uppercase tracking-[0.06em] text-[#1C1917] leading-snug break-words">
                  Confirm Upload to Google Drive{' '}
                  <span className="normal-case font-medium break-all">({driveEmail})</span>
                </p>
                <p className="leading-relaxed break-words">
                  Review what will happen inside{' '}
                  <span className="font-medium text-[#1C1917]">{syncPlan.rootFolderName}</span>.
                  Existing folders and already-uploaded devotions will not be overwritten or
                  duplicated.
                </p>

                <ul className="space-y-1.5 pl-4 list-disc text-[#2B2621] leading-relaxed break-words">
                  <li>
                    New year folders to create:{' '}
                    <span className="font-medium">
                      {syncPlan.yearsToCreate.length > 0
                        ? syncPlan.yearsToCreate.join(', ')
                        : 'None (all already exist)'}
                    </span>
                  </li>
                  <li>
                    New month subfolders to create:{' '}
                    <span className="font-medium">
                      {syncPlan.monthsToCreate.length > 0
                        ? syncPlan.monthsToCreate
                            .map((m) => `${getChronologicalDriveMonthName(m.monthLabel)}`)
                            .join(', ')
                        : 'None (all already exist)'}
                    </span>
                  </li>
                  <li>
                    New devotions to upload as Google Docs:{' '}
                    <span className="font-semibold text-[#1C1917]">{syncPlan.uploads.length}</span>
                  </li>
                  <li>
                    Already uploaded (will be skipped):{' '}
                    <span className="font-medium">{syncPlan.skippedCount}</span>
                  </li>
                </ul>

                {syncPlan.uploads.length === 0 &&
                syncPlan.yearsToCreate.length === 0 &&
                syncPlan.monthsToCreate.length === 0 ? (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <span className="inline-flex items-center gap-1.5 text-[#3F6212] font-medium">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Everything is already up to date in Google Drive.</span>
                    </span>
                    {syncPlan.rootFolderId && (
                      <a
                        href={`https://drive.google.com/drive/folders/${syncPlan.rootFolderId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#7F5E10] hover:underline py-1"
                      >
                        Open Drive Folder
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setSyncPlan(null)}
                      className="text-[#6B6257] hover:text-[#1C1917] cursor-pointer py-1 px-2"
                    >
                      Close
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleConfirmSync()}
                      className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-medium uppercase tracking-[0.06em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] cursor-pointer touch-manipulation"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Confirm &amp; Upload</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => setSyncPlan(null)}
                      className="w-full sm:w-auto px-3 py-2 min-h-[40px] sm:min-h-0 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer border border-[#D9D1C2] sm:border-0 bg-white sm:bg-transparent touch-manipulation"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Open a new Year folder or Month subfolder directly in Drive */}
            <div className="pt-3 border-t border-[#E4DDD0] grid grid-cols-2 sm:flex sm:flex-wrap sm:items-end gap-3">
              <div className="col-span-1">
                <label
                  htmlFor="drive-new-year"
                  className="block text-[11px] uppercase tracking-[0.06em] text-[#575049] mb-1"
                >
                  Open Year Folder
                </label>
                <input
                  id="drive-new-year"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={newFolderYear}
                  onChange={(e) => setNewFolderYear(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="2027"
                  disabled={busyAction}
                  className="w-full sm:w-24 min-h-[42px] sm:min-h-0 bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 sm:py-1.5 text-xs tabular-nums text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                />
              </div>

              <div className="col-span-1 min-w-0">
                <label
                  htmlFor="drive-new-month"
                  className="block text-[11px] uppercase tracking-[0.06em] text-[#575049] mb-1 truncate"
                >
                  Month (Optional)
                </label>
                <select
                  id="drive-new-month"
                  value={newFolderMonth}
                  onChange={(e) => setNewFolderMonth(e.target.value)}
                  disabled={busyAction}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-0 bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 sm:py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                >
                  <option value="">Year folder only</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleCreateYearOrMonthFolder()}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs border border-[#1C1917] text-[#1C1917] bg-white hover:bg-[#F3EFE6] transition-colors cursor-pointer disabled:opacity-60 touch-manipulation"
              >
                <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Create in Drive</span>
              </button>

              {createdFolderLink && (
                <a
                  href={createdFolderLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="col-span-2 inline-flex items-center gap-1.5 text-xs text-[#7F5E10] hover:underline py-1.5 break-words"
                >
                  <span>Open {createdFolderLink.label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Year -> Month Cluster View */}
      <div className="space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
          <h3 className="font-display text-base sm:text-lg text-[#1C1917] leading-snug">
            Yearly &amp; Monthly Devotion Clusters
          </h3>
          {yearClusters.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#575049]">
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="inline-flex items-center gap-1.5 py-1.5 sm:py-0 min-h-[36px] sm:min-h-0 hover:text-[#1C1917] transition-colors cursor-pointer touch-manipulation"
              >
                <ArrowDownUp className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />
                <span>{sortOrder === 'asc' ? 'Oldest → Newest' : 'Newest → Oldest'}</span>
              </button>
              <button
                type="button"
                onClick={toggleAllYears}
                className="py-1.5 sm:py-0 min-h-[36px] sm:min-h-0 hover:text-[#1C1917] transition-colors cursor-pointer touch-manipulation"
              >
                {allCollapsed ? 'Expand all years' : 'Collapse all years'}
              </button>
            </div>
          )}
        </div>

        {yearClusters.length === 0 ? (
          <div className="bg-white border border-[#D9D1C2] p-6 sm:p-10 text-center text-sm leading-relaxed text-[#6B6257]">
            No devotion clusters yet. As soon as you add a devotion in the{' '}
            <span className="font-medium text-[#1C1917]">Devotions</span> tab, its Year folder
            (for example <span className="font-medium">2026 Devotions</span> or{' '}
            <span className="font-medium">2027 Devotions</span>) and month subfolder will appear
            here automatically.
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-5">
            {yearClusters.map((yearCluster) => {
              const yearExpanded = !collapsedYears[yearCluster.yearKey];
              return (
                <section
                  key={yearCluster.yearKey}
                  className="bg-white border border-[#D9D1C2] min-w-0"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedYears((prev) => ({
                        ...prev,
                        [yearCluster.yearKey]: !prev[yearCluster.yearKey],
                      }))
                    }
                    aria-expanded={yearExpanded}
                    className="w-full px-4 sm:px-5 py-3.5 sm:py-4 bg-[#0B0A08] text-[#FAF5E9] flex items-center justify-between gap-3 text-left cursor-pointer touch-manipulation"
                  >
                    <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      {yearExpanded ? (
                        <FolderOpen className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5 sm:mt-0" />
                      ) : (
                        <Folder className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5 sm:mt-0" />
                      )}
                      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-3">
                        <span className="font-display text-base sm:text-lg tracking-[0.03em] leading-snug break-words">
                          {yearCluster.yearLabel}
                        </span>
                        <span className="text-[11px] sm:text-xs text-[#CFC7B6] tabular-nums shrink-0">
                          {yearCluster.months.length} month
                          {yearCluster.months.length === 1 ? '' : 's'} · {yearCluster.totalCount}{' '}
                          devotion{yearCluster.totalCount === 1 ? '' : 's'} ·{' '}
                          {yearCluster.readyCount} ready
                        </span>
                      </div>
                    </div>
                    {yearExpanded ? (
                      <ChevronDown className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    )}
                  </button>

                  {yearExpanded && (
                    <div className="p-3 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                      {yearCluster.months.map((monthFolder) => {
                        const monthExpanded = !collapsedMonths[monthFolder.monthKey];
                        return (
                          <div
                            key={monthFolder.monthKey}
                            className="border border-[#D9D1C2] bg-[#FAF8F3] min-w-0"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedMonths((prev) => ({
                                  ...prev,
                                  [monthFolder.monthKey]: !prev[monthFolder.monthKey],
                                }))
                              }
                              aria-expanded={monthExpanded}
                              className="w-full px-3.5 sm:px-4 py-3 min-h-[44px] bg-[#F3EFE6] hover:bg-[#ECE6D9] transition-colors flex items-center justify-between gap-2 text-left cursor-pointer touch-manipulation"
                            >
                              <span className="inline-flex items-center gap-2 min-w-0 flex-1">
                                {monthExpanded ? (
                                  <FolderOpen className="w-4 h-4 text-[#7F5E10] shrink-0" />
                                ) : (
                                  <Folder className="w-4 h-4 text-[#7F5E10] shrink-0" />
                                )}
                                <span className="text-sm font-semibold tracking-[0.02em] text-[#1C1917] truncate">
                                  {monthFolder.monthLabel}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-2 text-xs text-[#6B6257] tabular-nums shrink-0">
                                <span>{monthFolder.items.length}</span>
                                {monthExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>

                            {monthExpanded && (
                              <ul className="divide-y divide-[#E4DDD0]">
                                {monthFolder.items.map((item) => {
                                  const edition = editionMap[item.id];
                                  return (
                                    <li
                                      key={item.id}
                                      className="px-3.5 sm:px-4 py-3 hover:bg-white transition-colors space-y-1.5 min-w-0"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => onOpenDevotion(item.id)}
                                        className="w-full text-left cursor-pointer space-y-1 min-w-0 touch-manipulation"
                                      >
                                        <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.06em] min-w-0">
                                          <span className="text-[#7F5E10] truncate min-w-0 flex-1">
                                            {item.seriesLabel || item.scriptureRef}
                                          </span>
                                          <span
                                            className={`shrink-0 font-semibold ${
                                              item.status === 'ready'
                                                ? 'text-[#3F6212]'
                                                : 'text-[#6B6257]'
                                            }`}
                                          >
                                            {item.status === 'ready' ? 'Ready' : 'Draft'}
                                          </span>
                                        </div>
                                        <p className="font-display text-sm text-[#1C1917] leading-snug break-words">
                                          {item.title}
                                        </p>
                                        <p className="text-[11px] text-[#6B6257] tabular-nums leading-relaxed break-words">
                                          {item.devotionDate} · {item.author}
                                        </p>
                                        {edition && (
                                          <p className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.06em] text-[#7F5E10]">
                                            <GitCompare className="w-3 h-3 shrink-0" />
                                            Edition {edition.editionNumber} of {edition.groupSize}
                                          </p>
                                        )}
                                      </button>
                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] uppercase tracking-[0.06em]">
                                        {item.driveSyncStatus === 'synced' && item.driveFileId ? (
                                          <>
                                            <span className="inline-flex items-center gap-1 text-[#3F6212]">
                                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                                              In Drive
                                            </span>
                                            {item.driveDocUrl && (
                                              <a
                                                href={item.driveDocUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[#7F5E10] hover:underline py-1"
                                              >
                                                Open Doc
                                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                              </a>
                                            )}
                                          </>
                                        ) : item.driveSyncStatus === 'failed' ? (
                                          <span
                                            title={item.driveLastError || 'Drive upload failed'}
                                            className="inline-flex items-center gap-1 text-[#9A3412]"
                                          >
                                            <AlertCircle className="w-3 h-3 shrink-0" />
                                            Retry Needed
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 text-[#6B6257]">
                                            <CloudUpload className="w-3 h-3 shrink-0" />
                                            Pending Drive
                                          </span>
                                        )}
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
