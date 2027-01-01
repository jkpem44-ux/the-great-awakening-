import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDownUp,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  CloudOff,
  CloudUpload,
  ExternalLink,
  Eye,
  Folder,
  FolderOpen,
  GitCompare,
  Loader2,
  Lock,
  PenLine,
  Plus,
  Save,
  Search,
  Sparkles,
  SpellCheck2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  createDevotionAdmin,
  deleteDevotionAdmin,
  DEVOTION_LIMITS,
  updateDevotionAdmin,
  validateDevotionInput,
  type DevotionRecord,
  type DevotionStatus,
} from '../lib/devotionsService';
import {
  saveDevotionArchiveState,
  type DevotionArchiveStateRecord,
} from '../lib/devotionArchiveStateService';
import {
  clearDriveAccessToken,
  connectGoogleDriveSession,
  DRIVE_TOKEN_CHANGED_EVENT,
  getDriveAccessToken,
  getDriveTokenEmail,
  TARGET_DEVOTION_DRIVE_EMAIL,
} from '../lib/firebase';
import { isNativeAndroidApp } from '../lib/memberSyncService';
import {
  autoUploadSingleDevotionToDrive,
  DriveAuthExpiredError,
  syncPendingDevotionsToDrive,
} from '../lib/driveDevotionsSync';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import {
  hasLegacyHeadingMarkers,
  parseFellowshipDevotionText,
  stripLegacyHeadingMarkers,
} from '../utils/parseDevotionText';
import {
  buildThemeEditionMap,
  groupDevotionsByMonth,
  parseMonthFolderMeta,
  screenDevotionCandidate,
} from '../utils/devotionMatching';
import {
  countWords,
  proofreadDevotionFields,
  type DevotionProofreadFields,
  type DevotionProofreadResult,
} from '../utils/devotionGrammar';

interface AdminDevotionsTabProps {
  devotions: DevotionRecord[];
  archiveState?: DevotionArchiveStateRecord | null;
  callerEmail: string;
  onRefresh: () => Promise<void>;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
  busyAction: boolean;
  setBusyAction: (busy: boolean) => void;
  externalSelectId?: string | null;
  onExternalSelectConsumed?: () => void;
}

interface IgnoredDuplicateState {
  existing: DevotionRecord;
  reason: string;
}

interface GrammarSummaryState {
  result: DevotionProofreadResult;
  source: 'paste' | 'manual';
  undoSnapshot: DevotionProofreadFields;
}

interface BatchScanItem {
  devotion: DevotionRecord;
  result: DevotionProofreadResult;
  validationError: string | null;
  wordsBefore: number;
  wordsAfter: number;
}

interface BatchScanState {
  items: BatchScanItem[];
  scannedCount: number;
}

function formatDate(ts: { toDate: () => Date } | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function AdminDevotionsTab({
  devotions,
  archiveState,
  callerEmail,
  onRefresh,
  onNotice,
  onError,
  busyAction,
  setBusyAction,
  externalSelectId,
  onExternalSelectConsumed,
}: AdminDevotionsTabProps) {
  const [selectedId, setSelectedId] = useState<string>('new');
  const lastLoadedIdRef = useRef<string | null>(null);
  const drivePromptDeclinedRef = useRef(false);
  const [driveUploadingId, setDriveUploadingId] = useState<string | null>(null);

  useEffect(() => {
    const onDriveTokenChange = () => {
      if (getDriveAccessToken()) {
        drivePromptDeclinedRef.current = false;
      }
    };
    window.addEventListener(DRIVE_TOKEN_CHANGED_EVENT, onDriveTokenChange);
    return () => window.removeEventListener(DRIVE_TOKEN_CHANGED_EVENT, onDriveTokenChange);
  }, []);

  useEffect(() => {
    if (externalSelectId) {
      setSelectedId(externalSelectId);
      onExternalSelectConsumed?.();
    }
  }, [externalSelectId, onExternalSelectConsumed]);
  const [seriesLabel, setSeriesLabel] = useState('');
  const [title, setTitle] = useState('');
  const [devotionDate, setDevotionDate] = useState('');
  const [scriptureRef, setScriptureRef] = useState('');
  const [scriptureQuote, setScriptureQuote] = useState('');
  const [body, setBody] = useState('');
  const [furtherStudy, setFurtherStudy] = useState('');
  const [prayerPoint, setPrayerPoint] = useState('');
  const [author, setAuthor] = useState<string>(FELLOWSHIP_META.leader);
  const [status, setStatus] = useState<DevotionStatus>('draft');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [pasteRaw, setPasteRaw] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(true);
  const [previewMode, setPreviewMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [ignoredDuplicate, setIgnoredDuplicate] = useState<IgnoredDuplicateState | null>(null);
  const [grammarSummary, setGrammarSummary] = useState<GrammarSummaryState | null>(null);
  const [batchScan, setBatchScan] = useState<BatchScanState | null>(null);
  const [batchApplying, setBatchApplying] = useState(false);

  // Hydrate editor ONLY when switching selection (never clobber active typing on live snapshot updates)
  useEffect(() => {
    if (selectedId === 'new') {
      if (lastLoadedIdRef.current === 'new') return;
      lastLoadedIdRef.current = 'new';
      setConfirmDeleteId(null);
      setPreviewMode(false);
      setGrammarSummary(null);
      setSeriesLabel('');
      setTitle('');
      setDevotionDate('');
      setScriptureRef('');
      setScriptureQuote('');
      setBody('');
      setFurtherStudy('');
      setPrayerPoint('');
      setAuthor(FELLOWSHIP_META.leader);
      setStatus('draft');
      setShowPasteBox(true);
      return;
    }
    const found = devotions.find((d) => d.id === selectedId);
    if (!found) {
      if (lastLoadedIdRef.current === selectedId) {
        // Record may have just been created and is awaiting live snapshot tick — keep current form
        return;
      }
      setSelectedId('new');
      return;
    }
    if (lastLoadedIdRef.current === selectedId) {
      return;
    }
    lastLoadedIdRef.current = selectedId;
    setConfirmDeleteId(null);
    setPreviewMode(false);
    setGrammarSummary(null);
    setIgnoredDuplicate(null);
    const folderKey = parseMonthFolderMeta(found.devotionDate).monthKey;
    setCollapsedMonths((prev) =>
      prev[folderKey] ? { ...prev, [folderKey]: false } : prev
    );
    setSeriesLabel(found.seriesLabel ?? '');
    setTitle(found.title);
    setDevotionDate(found.devotionDate ?? '');
    setScriptureRef(found.scriptureRef);
    setScriptureQuote(found.scriptureQuote);
    setBody(found.body);
    setFurtherStudy(found.furtherStudy ?? '');
    setPrayerPoint(found.prayerPoint);
    setAuthor(found.author);
    setStatus(found.status);
    setShowPasteBox(false);
  }, [selectedId, devotions]);

  const editionMap = useMemo(() => buildThemeEditionMap(devotions), [devotions]);

  const filteredDevotions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return devotions;
    return devotions.filter((item) =>
      [item.title, item.scriptureRef, item.devotionDate, item.author, item.seriesLabel]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [devotions, searchQuery]);

  const monthFolders = useMemo(
    () => groupDevotionsByMonth(filteredDevotions, sortOrder),
    [filteredDevotions, sortOrder]
  );

  const allFoldersCollapsed =
    monthFolders.length > 0 &&
    monthFolders.every((folder) => Boolean(collapsedMonths[folder.monthKey]));

  const toggleMonthFolder = (monthKey: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

  const toggleAllFolders = () => {
    if (allFoldersCollapsed) {
      setCollapsedMonths({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const folder of monthFolders) {
      next[folder.monthKey] = true;
    }
    setCollapsedMonths(next);
  };

  const hasScreeningInput =
    title.trim().length >= 3 ||
    scriptureRef.trim().length >= 3 ||
    body.trim().length >= 20;

  const screening = useMemo(() => {
    if (!hasScreeningInput) {
      return null;
    }
    return screenDevotionCandidate(
      {
        seriesLabel,
        title,
        devotionDate,
        scriptureRef,
        body,
        author,
      },
      devotions,
      selectedId === 'new' ? null : selectedId
    );
  }, [
    hasScreeningInput,
    seriesLabel,
    title,
    devotionDate,
    scriptureRef,
    body,
    author,
    devotions,
    selectedId,
  ]);

  const handleAutoFill = () => {
    if (!pasteRaw.trim()) {
      onError('Paste your full devotion message into the quick-import box first.');
      return;
    }
    const parsed = parseFellowshipDevotionText(pasteRaw);
    const screened = screenDevotionCandidate(
      parsed,
      devotions,
      selectedId === 'new' ? null : selectedId
    );

    if (screened.status === 'exact_duplicate' && screened.exactMatch) {
      setIgnoredDuplicate({
        existing: screened.exactMatch,
        reason: screened.exactReason || 'This devotion has already been uploaded before.',
      });
      setPasteRaw('');
      onError(null);
      onNotice(
        `Already uploaded — ignored "${screened.exactMatch.title}" (${screened.exactMatch.devotionDate || 'no date'} · ${screened.exactMatch.author}). No duplicate was added.`
      );
      return;
    }

    setIgnoredDuplicate(null);
    setSeriesLabel(parsed.seriesLabel);
    setTitle(parsed.title);
    setDevotionDate(parsed.devotionDate);
    setScriptureRef(parsed.scriptureRef);
    setScriptureQuote(parsed.scriptureQuote);
    setBody(parsed.body);
    setFurtherStudy(parsed.furtherStudy);
    setPrayerPoint(parsed.prayerPoint);
    setAuthor(parsed.author);
    setPasteRaw('');
    setShowPasteBox(false);
    setGrammarSummary(null);
    onError(null);

    if (screened.status === 'same_theme_variant') {
      onNotice(
        `Same theme found (${screened.variants.length} existing) — different edition detected! Your exact typed wording and formatting were kept intact. Review the comparison notes below, then click Save.`
      );
    } else {
      onNotice(
        'Devotion filled in with your exact typed wording, line breaks, and formatting! Check the details below and click Save when ready.'
      );
    }
  };

  const handleManualGrammarCheck = () => {
    const rawFields: DevotionProofreadFields = {
      title,
      scriptureQuote,
      body,
      prayerPoint,
    };
    const proofread = proofreadDevotionFields(rawFields);
    onError(null);

    if (!proofread.hasChanges) {
      setGrammarSummary(null);
      onNotice(
        'No grammar or spelling issues found — your exact words, meaning, and length are unchanged.'
      );
      return;
    }

    setTitle(proofread.fields.title);
    setScriptureQuote(proofread.fields.scriptureQuote);
    setBody(proofread.fields.body);
    setPrayerPoint(proofread.fields.prayerPoint);
    setGrammarSummary({
      result: proofread,
      source: 'manual',
      undoSnapshot: rawFields,
    });
    onNotice(
      `Fixed ${proofread.totalChanges} grammar/spelling ${proofread.totalChanges === 1 ? 'item' : 'items'} while keeping the exact words and length. You can undo anytime below.`
    );
  };

  const handleUndoGrammar = () => {
    if (!grammarSummary) return;
    setTitle(grammarSummary.undoSnapshot.title);
    setScriptureQuote(grammarSummary.undoSnapshot.scriptureQuote);
    setBody(grammarSummary.undoSnapshot.body);
    setPrayerPoint(grammarSummary.undoSnapshot.prayerPoint);
    setGrammarSummary(null);
    onNotice('Restored the original unedited wording.');
  };

  const handleScanExistingDevotions = () => {
    onError(null);
    const items: BatchScanItem[] = [];
    for (const d of devotions) {
      const result = proofreadDevotionFields({
        title: d.title,
        scriptureQuote: d.scriptureQuote,
        body: d.body,
        prayerPoint: d.prayerPoint,
      });
      if (!result.hasChanges) continue;
      const validationError = validateDevotionInput({
        seriesLabel: d.seriesLabel ?? '',
        title: result.fields.title,
        devotionDate: d.devotionDate ?? '',
        scriptureRef: d.scriptureRef,
        scriptureQuote: result.fields.scriptureQuote,
        body: result.fields.body,
        furtherStudy: d.furtherStudy ?? '',
        prayerPoint: result.fields.prayerPoint,
        author: d.author,
        status: d.status,
      });
      items.push({
        devotion: d,
        result,
        validationError,
        wordsBefore: countWords(d.body),
        wordsAfter: countWords(result.fields.body),
      });
    }

    setBatchScan({ items, scannedCount: devotions.length });
    if (items.length === 0) {
      onNotice(
        `Scanned all ${devotions.length} saved devotions — no grammar or spelling issues found.`
      );
    } else {
      onNotice(null);
    }
  };

  const handleApplyBatchGrammar = async () => {
    if (!batchScan || batchApplying || busyAction) return;
    const validItems = batchScan.items.filter((item) => !item.validationError);
    if (validItems.length === 0) {
      onError('None of the flagged devotions can be auto-updated until their required fields are filled in.');
      return;
    }

    setBatchApplying(true);
    setBusyAction(true);
    onError(null);
    onNotice(null);
    let updatedCount = 0;
    const failedTitles: string[] = [];

    try {
      const updatedIds = new Set<string>();
      for (const item of validItems) {
        const d = item.devotion;
        try {
          await updateDevotionAdmin(d.id, {
            seriesLabel: d.seriesLabel ?? '',
            title: item.result.fields.title,
            devotionDate: d.devotionDate ?? '',
            scriptureRef: d.scriptureRef,
            scriptureQuote: item.result.fields.scriptureQuote,
            body: item.result.fields.body,
            furtherStudy: d.furtherStudy ?? '',
            prayerPoint: item.result.fields.prayerPoint,
            author: d.author,
            status: d.status,
          });
          updatedIds.add(d.id);
          updatedCount += 1;
        } catch {
          failedTitles.push(d.title);
        }
      }

      const activeToken = getDriveAccessToken();
      let driveSyncNote = '';
      if (activeToken && updatedIds.size > 0 && !isNativeAndroidApp()) {
        try {
          const updatedRecords = validItems
            .filter((i) => updatedIds.has(i.devotion.id))
            .map((i) => ({
              ...i.devotion,
              title: i.result.fields.title,
              scriptureQuote: i.result.fields.scriptureQuote,
              body: i.result.fields.body,
              prayerPoint: i.result.fields.prayerPoint,
              driveSyncStatus: 'pending' as const,
            }));
          const driveRes = await syncPendingDevotionsToDrive({
            token: activeToken,
            devotions: updatedRecords,
            editionMap,
            driveEmail: getDriveTokenEmail(),
            callerEmail,
            sharedArchiveState: archiveState,
          });
          if (driveRes.uploadedCount > 0) {
            driveSyncNote = ` Updated ${driveRes.uploadedCount} file(s) in Google Drive.`;
          }
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            clearDriveAccessToken();
          }
        }
      }

      await onRefresh();
      setBatchScan(null);

      const skippedCount = batchScan.items.length - validItems.length;
      if (failedTitles.length > 0) {
        onError(
          `Updated ${updatedCount} devotion(s), but ${failedTitles.length} could not be saved: ${failedTitles.slice(0, 3).join(', ')}.`
        );
      } else {
        onNotice(
          `Updated ${updatedCount} existing ${updatedCount === 1 ? 'devotion' : 'devotions'} with light grammar and spelling fixes — exact words and length preserved.${skippedCount > 0 ? ` (${skippedCount} older entry/entries skipped because a required field is missing.)` : ''}${driveSyncNote}`
        );
      }
    } finally {
      setBatchApplying(false);
      setBusyAction(false);
    }
  };

  const handleAdjustLegacyFormatting = async () => {
    const legacyItems = devotions.filter((d) => hasLegacyHeadingMarkers(d.body));
    if (legacyItems.length === 0 || busyAction || batchApplying) return;

    setBatchApplying(true);
    setBusyAction(true);
    onError(null);
    onNotice(null);

    let updatedCount = 0;
    const adjustedRecords: DevotionRecord[] = [];
    const failedTitles: string[] = [];

    try {
      for (const d of legacyItems) {
        const cleanBody = stripLegacyHeadingMarkers(d.body);
        const inputPayload = {
          seriesLabel: d.seriesLabel ?? '',
          title: d.title,
          devotionDate: d.devotionDate ?? '',
          scriptureRef: d.scriptureRef,
          scriptureQuote: d.scriptureQuote ?? '',
          body: cleanBody,
          furtherStudy: d.furtherStudy ?? '',
          prayerPoint: d.prayerPoint,
          author: d.author,
          status: d.status,
        };
        if (validateDevotionInput(inputPayload)) {
          failedTitles.push(d.title);
          continue;
        }
        try {
          await updateDevotionAdmin(d.id, inputPayload);
          updatedCount += 1;
          adjustedRecords.push({
            ...d,
            body: cleanBody,
            driveSyncStatus: 'pending',
          });
        } catch {
          failedTitles.push(d.title);
        }
      }

      if (selectedId !== 'new' && hasLegacyHeadingMarkers(body)) {
        setBody(stripLegacyHeadingMarkers(body));
      }

      let driveNote =
        ' Marked as pending so Google Drive updates automatically when Drive is connected.';
      const activeToken = getDriveAccessToken();
      if (activeToken && adjustedRecords.length > 0 && !isNativeAndroidApp()) {
        try {
          const driveRes = await syncPendingDevotionsToDrive({
            token: activeToken,
            devotions: adjustedRecords,
            editionMap,
            driveEmail: getDriveTokenEmail(),
            callerEmail,
            sharedArchiveState: archiveState,
          });
          driveNote = ` Immediately updated ${driveRes.uploadedCount} file(s) in Google Drive in chronological order.`;
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            clearDriveAccessToken();
          }
        }
      }

      await onRefresh();
      if (failedTitles.length > 0) {
        onError(
          `Adjusted ${updatedCount} devotion(s), but ${failedTitles.length} could not be updated: ${failedTitles.slice(0, 3).join(', ')}.`
        );
      } else {
        onNotice(
          `Adjusted ${updatedCount} existing ${updatedCount === 1 ? 'devotion' : 'devotions'} to preserve typed formatting.${driveNote}`
        );
      }
    } finally {
      setBatchApplying(false);
      setBusyAction(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyAction) return;

    const payload = {
      seriesLabel,
      title,
      devotionDate,
      scriptureRef,
      scriptureQuote,
      body,
      furtherStudy,
      prayerPoint,
      author,
      status,
    };

    const validationError = validateDevotionInput(payload);
    if (validationError) {
      onError(validationError);
      return;
    }

    // Final duplicate check right before saving so duplicates are cleanly ignored
    const screened = screenDevotionCandidate(
      payload,
      devotions,
      selectedId === 'new' ? null : selectedId
    );
    if (screened.status === 'exact_duplicate' && screened.exactMatch) {
      setIgnoredDuplicate({
        existing: screened.exactMatch,
        reason: screened.exactReason || 'This devotion has already been uploaded before.',
      });
      onError(null);
      onNotice(
        `Ignored — this exact devotion was already uploaded as "${screened.exactMatch.title}" (${screened.exactMatch.devotionDate || 'no date'} · ${screened.exactMatch.author}).`
      );
      return;
    }

    setBusyAction(true);
    onError(null);
    onNotice(null);

    try {
      // Connect Google Drive BEFORE any async Firestore calls so mobile/desktop browsers
      // still treat the OAuth popup as a direct response to clicking Save.
      let driveToken = getDriveAccessToken();
      if (
        !driveToken &&
        !isNativeAndroidApp() &&
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        !drivePromptDeclinedRef.current
      ) {
        try {
          const conn = await connectGoogleDriveSession();
          driveToken = conn.token;
          drivePromptDeclinedRef.current = false;
          void saveDevotionArchiveState(
            {
              targetDriveEmail: TARGET_DEVOTION_DRIVE_EMAIL,
              lastConnectedEmail: conn.email || '',
              lastConnectedBy: callerEmail,
            },
            archiveState
          ).catch(() => {});
        } catch (connectErr) {
          const code =
            typeof connectErr === 'object' && connectErr !== null && 'code' in connectErr
              ? String((connectErr as { code?: unknown }).code)
              : '';
          if (
            code === 'auth/popup-closed-by-user' ||
            code === 'auth/cancelled-popup-request' ||
            code === 'auth/popup-blocked'
          ) {
            drivePromptDeclinedRef.current = true;
          }
          // Still proceed to save safely to Firestore even if user skipped Drive sign-in
        }
      }

      const wasEdit = selectedId !== 'new';
      const existingBeforeSave = wasEdit
        ? devotions.find((d) => d.id === selectedId) ?? null
        : null;

      let targetId: string;
      let baseNotice: string;

      if (!wasEdit) {
        targetId = await createDevotionAdmin(payload, callerEmail);
        lastLoadedIdRef.current = targetId;
        setSelectedId(targetId);
        baseNotice =
          screened.status === 'same_theme_variant'
            ? 'New edition saved privately — kept separate from existing same-theme devotion(s).'
            : 'Devotion saved privately for admins.';
      } else {
        targetId = selectedId;
        await updateDevotionAdmin(targetId, payload);
        baseNotice = 'Devotion updated.';
      }

      setIgnoredDuplicate(null);
      await onRefresh();

      const activeDriveToken = driveToken || getDriveAccessToken();
      if (activeDriveToken) {
        setDriveUploadingId(targetId);
        try {
          const recordForDrive: DevotionRecord = {
            id: targetId,
            ...payload,
            createdBy: existingBeforeSave?.createdBy || callerEmail.trim().toLowerCase(),
            createdAt: existingBeforeSave?.createdAt ?? null,
            updatedAt: null,
            driveSyncStatus: existingBeforeSave?.driveSyncStatus ?? 'pending',
            driveFileId: existingBeforeSave?.driveFileId,
            driveFolderId: existingBeforeSave?.driveFolderId,
            driveFolderPath: existingBeforeSave?.driveFolderPath,
            driveDocUrl: existingBeforeSave?.driveDocUrl,
          };
          const driveRes = await autoUploadSingleDevotionToDrive({
            token: activeDriveToken,
            devotion: recordForDrive,
            edition: editionMap[targetId],
            driveEmail: getDriveTokenEmail(),
            callerEmail,
            sharedArchiveState: archiveState,
            updateContentIfSynced: wasEdit,
          });
          await onRefresh().catch(() => {});
          if (driveRes.status === 'uploaded') {
            onNotice(
              `${baseNotice} ${
                wasEdit
                  ? 'Updated in Google Drive'
                  : 'Uploaded immediately to Google Drive'
              } (${driveRes.folderPath}).`
            );
          } else if (driveRes.status === 'already_exists') {
            onNotice(
              `${baseNotice} Already present in Google Drive (${driveRes.folderPath}) — no duplicate created.`
            );
          } else {
            onNotice(baseNotice);
          }
        } catch (driveErr) {
          if (driveErr instanceof DriveAuthExpiredError) {
            clearDriveAccessToken();
            onNotice(
              `${baseNotice} Marked "Pending Drive" — your Google Drive session expired, reconnect in Archives to sync it automatically.`
            );
          } else {
            onNotice(
              `${baseNotice} Saved safely, but Google Drive upload failed: ${
                driveErr instanceof Error ? driveErr.message : 'upload error'
              }`
            );
          }
        } finally {
          setDriveUploadingId(null);
        }
      } else {
        onNotice(
          `${baseNotice} Saved as "Pending Drive" — it will upload into its Year & Month subfolder automatically once Google Drive is connected.`
        );
      }
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleUploadExistingToDrive = async (record: DevotionRecord) => {
    setBusyAction(true);
    setDriveUploadingId(record.id);
    onError(null);
    onNotice(null);
    try {
      let driveToken = getDriveAccessToken();
      if (!driveToken) {
        if (isNativeAndroidApp()) {
          onError('Open the Admin Desk in Chrome or your web browser to connect Google Drive.');
          return;
        }
        const conn = await connectGoogleDriveSession();
        driveToken = conn.token;
        void saveDevotionArchiveState(
          {
            targetDriveEmail: TARGET_DEVOTION_DRIVE_EMAIL,
            lastConnectedEmail: conn.email || '',
            lastConnectedBy: callerEmail,
          },
          archiveState
        ).catch(() => {});
      }

      const res = await autoUploadSingleDevotionToDrive({
        token: driveToken,
        devotion: record,
        edition: editionMap[record.id],
        driveEmail: getDriveTokenEmail(),
        callerEmail,
        sharedArchiveState: archiveState,
        updateContentIfSynced: Boolean(record.driveFileId),
      });
      await onRefresh();
      if (res.status === 'already_exists') {
        onNotice(`Already in Google Drive (${res.folderPath}) — linked without creating a duplicate.`);
      } else if (res.status === 'uploaded') {
        onNotice(`Uploaded to Google Drive (${res.folderPath}). All admins can now see it.`);
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearDriveAccessToken();
      }
      onError(err instanceof Error ? err.message : 'Could not upload devotion to Google Drive.');
    } finally {
      setDriveUploadingId(null);
      setBusyAction(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyAction) return;
    setBusyAction(true);
    onError(null);
    onNotice(null);
    try {
      await deleteDevotionAdmin(id);
      setConfirmDeleteId(null);
      setSelectedId('new');
      setIgnoredDuplicate(null);
      await onRefresh();
      onNotice('Devotion deleted.');
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const readyCount = devotions.filter((d) => d.status === 'ready').length;
  const legacyFormatCount = useMemo(
    () => devotions.filter((d) => hasLegacyHeadingMarkers(d.body)).length,
    [devotions]
  );

  return (
    <div className="p-5 sm:p-7 flex-1 space-y-5">
      {/* Privacy banner */}
      <div className="bg-[#F3EFE6] border border-[#D4AF37]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#3B352E]">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <Lock className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
          <p>
            <span className="font-semibold text-[#1C1917]">Private — Admins Only.</span> Saved
            devotions preserve your exact typed format, wording, line breaks, and constant font
            style, ordered chronologically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {legacyFormatCount > 0 && (
            <button
              type="button"
              disabled={busyAction || batchApplying}
              onClick={() => void handleAdjustLegacyFormatting()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border border-[#7F5E10] bg-white text-[#7F5E10] hover:bg-[#FAF8F3] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Adjust Legacy Format ({legacyFormatCount})
            </button>
          )}
          {devotions.length > 0 && (
            <button
              type="button"
              disabled={busyAction || batchApplying}
              onClick={handleScanExistingDevotions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border border-[#D4AF37]/70 bg-white text-[#7F5E10] hover:bg-[#FAF8F3] transition-colors cursor-pointer disabled:opacity-60"
            >
              <SpellCheck2 className="w-3.5 h-3.5" />
              Check Existing
            </button>
          )}
          <span className="tabular-nums text-[#6B6257]">
            {readyCount} ready · {devotions.length} total
          </span>
        </div>
      </div>

      {/* Batch grammar scan preview panel */}
      {batchScan && (
        <div className="bg-white border border-[#D4AF37]/70 p-4 sm:p-5 space-y-3 text-xs text-[#3B352E]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <SpellCheck2 className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold uppercase tracking-[0.08em] text-[#1C1917]">
                  {batchScan.items.length === 0
                    ? `All ${batchScan.scannedCount} Saved Devotions Look Clean`
                    : `${batchScan.items.length} of ${batchScan.scannedCount} Saved Devotions Have Grammar Fixes`}
                </p>
                <p className="text-[#575049] leading-relaxed">
                  {batchScan.items.length === 0
                    ? 'No unambiguous grammar, spelling, spacing, or apostrophe errors were found.'
                    : 'Only spelling, punctuation, apostrophes, duplicate words, and capitalization are fixed — exact words, meaning, British/Ugandan spellings, and length are kept intact.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBatchScan(null)}
              aria-label="Close grammar scan summary"
              className="text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {batchScan.items.length > 0 && (() => {
            const validCount = batchScan.items.filter((i) => !i.validationError).length;
            const skippedCount = batchScan.items.length - validCount;
            return (
              <>
                <div className="max-h-56 overflow-y-auto divide-y divide-[#E4DDD0] border border-[#E4DDD0] bg-[#FAF8F3]">
                  {batchScan.items.map(({ devotion, result, validationError, wordsBefore, wordsAfter }) => (
                    <div key={devotion.id} className="p-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-[#1C1917]">
                          {devotion.title}
                          <span className="font-normal text-[#6B6257]">
                            {' '}
                            · {devotion.devotionDate || 'No date'} · {devotion.author}
                          </span>
                        </p>
                        <span className="text-[11px] tabular-nums text-[#7F5E10]">
                          {result.totalChanges} {result.totalChanges === 1 ? 'fix' : 'fixes'} ·{' '}
                          {wordsBefore} → {wordsAfter} words
                        </span>
                      </div>
                      <p className="text-[11px] text-[#575049]">
                        {result.changes
                          .slice(0, 5)
                          .map((c) => (c.count > 1 ? `${c.label} (×${c.count})` : c.label))
                          .join(' · ')}
                        {result.changes.length > 5
                          ? ` · +${result.changes.length - 5} more`
                          : ''}
                      </p>
                      {validationError && (
                        <p className="text-[11px] text-[#9A3412]">
                          Skipped during batch update: {validationError}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-[#6B6257]">
                    {skippedCount > 0
                      ? `${skippedCount} older entry/entries will be skipped until required fields are added.`
                      : 'Review the sample fixes above before applying.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={batchApplying}
                      onClick={() => setBatchScan(null)}
                      className="px-3 py-1.5 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    {validCount > 0 && (
                      <button
                        type="button"
                        disabled={batchApplying || busyAction}
                        onClick={() => void handleApplyBatchGrammar()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium uppercase tracking-[0.06em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
                      >
                        {batchApplying ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <SpellCheck2 className="w-3.5 h-3.5" />
                        )}
                        {batchApplying
                          ? 'Applying Fixes...'
                          : `Apply Fixes to All (${validCount})`}
                      </button>
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sidebar list */}
        <div className="lg:col-span-4 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedId('new');
              setIgnoredDuplicate(null);
              onError(null);
              onNotice(null);
            }}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs uppercase tracking-[0.08em] font-medium border transition-colors cursor-pointer ${
              selectedId === 'new'
                ? 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                : 'bg-white text-[#1C1917] border-[#1C1917] hover:bg-[#F3EFE6]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            New Devotion
          </button>

          {devotions.length > 0 && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8B8174] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, date, preacher..."
                  aria-label="Search devotions"
                  className="w-full bg-white border border-[#D9D1C2] pl-8 pr-7 py-2 text-xs text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8B8174] hover:text-[#1C1917] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B6257]">
                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                  className="inline-flex items-center gap-1 hover:text-[#1C1917] transition-colors cursor-pointer"
                >
                  <ArrowDownUp className="w-3 h-3 text-[#7F5E10]" />
                  {sortOrder === 'asc' ? 'Oldest → Newest' : 'Newest → Oldest'}
                </button>
                {monthFolders.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleAllFolders}
                    className="hover:text-[#1C1917] transition-colors cursor-pointer"
                  >
                    {allFoldersCollapsed ? 'Expand all' : 'Collapse all'}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
            {devotions.length === 0 ? (
              <div className="p-4 bg-[#FAF8F3] border border-[#E4DDD0] text-xs text-[#6B6257] text-center">
                No devotions yet. Paste your first devotion on the right!
              </div>
            ) : monthFolders.length === 0 ? (
              <div className="p-4 bg-[#FAF8F3] border border-[#E4DDD0] text-xs text-[#6B6257] text-center">
                No devotions match “{searchQuery}”.
              </div>
            ) : (
              monthFolders.map((folder) => {
                const isExpanded = searchQuery.trim().length > 0 || !collapsedMonths[folder.monthKey];
                return (
                  <div
                    key={folder.monthKey}
                    className="border border-[#D9D1C2] bg-[#FAF8F3]"
                  >
                    <button
                      type="button"
                      onClick={() => toggleMonthFolder(folder.monthKey)}
                      aria-expanded={isExpanded}
                      className="w-full px-3 py-2.5 flex items-center justify-between gap-2 bg-[#F3EFE6] hover:bg-[#ECE6D9] transition-colors text-left cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {isExpanded ? (
                          <FolderOpen className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />
                        ) : (
                          <Folder className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />
                        )}
                        <span className="text-xs font-semibold tracking-[0.04em] text-[#1C1917] truncate">
                          {folder.monthLabel}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 shrink-0 text-[11px] tabular-nums text-[#6B6257]">
                        <span>{folder.items.length}</span>
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="divide-y divide-[#E4DDD0]">
                        {folder.items.map((item) => {
                          const active = item.id === selectedId;
                          const edition = editionMap[item.id];
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSelectedId(item.id);
                                setIgnoredDuplicate(null);
                                onError(null);
                                onNotice(null);
                              }}
                              className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white border-l-2 border-l-[#7F5E10]'
                                  : 'bg-[#FAF8F3] hover:bg-white/75'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em]">
                                <span className="text-[#7F5E10] truncate">
                                  {item.seriesLabel || item.scriptureRef}
                                </span>
                                <span
                                  className={`shrink-0 font-semibold ${
                                    item.status === 'ready' ? 'text-[#3F6212]' : 'text-[#6B6257]'
                                  }`}
                                >
                                  {item.status === 'ready' ? 'Ready' : 'Draft'}
                                </span>
                              </div>
                              <p className="mt-1 font-display text-sm text-[#1C1917] line-clamp-2">
                                {item.title}
                              </p>
                              <p className="mt-1 text-[11px] text-[#6B6257] leading-snug tabular-nums">
                                {item.devotionDate ? `${item.devotionDate} · ` : ''}
                                {item.author || formatDate(item.updatedAt ?? item.createdAt)}
                              </p>
                              {edition && (
                                <p className="mt-1 inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.07em] text-[#7F5E10]">
                                  <GitCompare className="w-3 h-3 shrink-0" />
                                  Edition {edition.editionNumber} of {edition.groupSize} ·{' '}
                                  {edition.sharedBasis === 'title_and_scripture'
                                    ? 'same title & scripture'
                                    : edition.sharedBasis === 'title'
                                      ? 'same title'
                                      : 'same scripture'}
                                </p>
                              )}
                              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.07em]">
                                {driveUploadingId === item.id ? (
                                  <span className="inline-flex items-center gap-1 text-[#7F5E10]">
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                    Uploading to Drive...
                                  </span>
                                ) : item.driveSyncStatus === 'synced' ? (
                                  <span className="inline-flex items-center gap-1 text-[#3F6212]">
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    In Google Drive
                                  </span>
                                ) : item.driveSyncStatus === 'failed' ? (
                                  <span className="inline-flex items-center gap-1 text-[#9A3412]">
                                    <CloudOff className="w-3 h-3 shrink-0" />
                                    Drive Retry Needed
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[#6B6257]">
                                    <CloudUpload className="w-3 h-3 shrink-0" />
                                    Pending Drive
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Editor / Preview */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-8 bg-white border border-[#D9D1C2] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E4DDD0]">
            <h3 className="font-display text-lg text-[#1C1917]">
              {selectedId === 'new' ? 'Add New Devotion' : 'Edit Devotion'}
            </h3>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  busyAction ||
                  batchApplying ||
                  (!title.trim() && !scriptureQuote.trim() && !body.trim() && !prayerPoint.trim())
                }
                onClick={handleManualGrammarCheck}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D4AF37]/60 text-[#7F5E10] hover:bg-[#FAF8F3] transition-colors cursor-pointer disabled:opacity-50"
              >
                <SpellCheck2 className="w-3.5 h-3.5" />
                Fix Grammar
              </button>

              <button
                type="button"
                onClick={() => setShowPasteBox((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D4AF37]/60 text-[#7F5E10] hover:bg-[#FAF8F3] transition-colors cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                {showPasteBox ? 'Hide Quick Paste' : 'Quick Paste'}
              </button>

              <button
                type="button"
                onClick={() => setPreviewMode((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D9D1C2] text-[#3B352E] hover:border-[#7F5E10] transition-colors cursor-pointer"
              >
                {previewMode ? (
                  <>
                    <PenLine className="w-3.5 h-3.5" />
                    Back to Edit
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </>
                )}
              </button>

              {selectedId !== 'new' && (() => {
                const activeRecord = devotions.find((d) => d.id === selectedId);
                if (!activeRecord) return null;
                if (activeRecord.driveSyncStatus === 'synced' && activeRecord.driveDocUrl) {
                  return (
                    <a
                      href={activeRecord.driveDocUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#3F6212]/40 text-[#3F6212] bg-[#FAF8F3] hover:bg-[#F3EFE6] transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Open in Drive
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  );
                }
                return (
                  <button
                    type="button"
                    disabled={busyAction || driveUploadingId === activeRecord.id}
                    onClick={() => void handleUploadExistingToDrive(activeRecord)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D4AF37]/70 text-[#7F5E10] hover:bg-[#FAF8F3] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {driveUploadingId === activeRecord.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5" />
                    )}
                    {activeRecord.driveSyncStatus === 'failed'
                      ? 'Retry Drive Upload'
                      : 'Upload to Drive'}
                  </button>
                );
              })()}

              {selectedId !== 'new' && (
                <div>
                  {confirmDeleteId === selectedId ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleDelete(selectedId)}
                        className="px-3 py-1.5 text-xs bg-[#991B1B] text-white hover:bg-[#7F1D1D] cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => setConfirmDeleteId(selectedId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D9D1C2] text-[#7C2D12] hover:bg-[#FFEDD5]/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* One-click WhatsApp Devotion Quick Paste */}
          {showPasteBox && !previewMode && (
            <div className="bg-[#FAF8F3] border border-[#D4AF37]/50 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#1C1917]">
                    Fast Upload — Paste Your Whole Devotion Once
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#575049]">
                    Copy your full formatted message (works both{' '}
                    <span className="font-medium text-[#1C1917]">with Revival Night</span> and{' '}
                    <span className="font-medium text-[#1C1917]">without</span>), paste it below,
                    and click <span className="font-medium text-[#1C1917]">Auto-Fill Fields</span>.
                    Your exact typed wording, line breaks, and formatting are kept intact.
                  </p>
                </div>
              </div>

              <textarea
                value={pasteRaw}
                onChange={(e) => setPasteRaw(e.target.value)}
                rows={6}
                placeholder="Paste your entire WhatsApp devotion message here..."
                disabled={busyAction}
                className="w-full bg-white border border-[#CFC7B7] px-3.5 py-2.5 text-xs leading-relaxed text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] resize-y"
              />

              <div className="flex flex-wrap items-center justify-end gap-2">
                {pasteRaw && (
                  <button
                    type="button"
                    onClick={() => setPasteRaw('')}
                    className="px-3 py-1.5 text-xs text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAutoFill}
                  disabled={busyAction}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium uppercase tracking-[0.06em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Auto-Fill Fields
                </button>
              </div>
            </div>
          )}

          {/* Grammar fix summary with one-click Undo */}
          {grammarSummary && (
            <div
              role="status"
              className="bg-[#FAF8F3] border border-[#D4AF37]/70 p-3.5 flex flex-wrap items-start justify-between gap-3 text-xs text-[#3B352E]"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <SpellCheck2 className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p className="font-semibold uppercase tracking-[0.07em] text-[#7F5E10]">
                    {grammarSummary.source === 'paste'
                      ? 'Auto Grammar Check Applied'
                      : 'Grammar Fixes Applied'}{' '}
                    ({grammarSummary.result.totalChanges}{' '}
                    {grammarSummary.result.totalChanges === 1 ? 'item' : 'items'})
                  </p>
                  <p className="text-[11px] text-[#575049] leading-relaxed">
                    {grammarSummary.result.changes
                      .slice(0, 6)
                      .map((c) => (c.count > 1 ? `${c.label} (×${c.count})` : c.label))
                      .join(' · ')}
                    {grammarSummary.result.changes.length > 6
                      ? ` · +${grammarSummary.result.changes.length - 6} more`
                      : ''}
                  </p>
                  <p className="text-[11px] text-[#6B6257]">
                    Original wording, British/Ugandan spellings, meaning, and length were preserved.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleUndoGrammar}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[#1C1917] bg-white text-[#1C1917] hover:bg-[#F3EFE6] transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  Undo Fixes
                </button>
                <button
                  type="button"
                  onClick={() => setGrammarSummary(null)}
                  aria-label="Dismiss grammar summary"
                  className="text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Duplicate already uploaded — ignored */}
          {(ignoredDuplicate || (screening?.status === 'exact_duplicate' && screening.exactMatch)) && (() => {
            const match = ignoredDuplicate?.existing ?? screening?.exactMatch;
            const reason =
              ignoredDuplicate?.reason ??
              screening?.exactReason ??
              'This devotion has already been uploaded before.';
            if (!match) return null;
            return (
              <div
                role="status"
                className="bg-[#F3EFE6] border border-[#9A3412]/40 p-4 space-y-2.5 text-xs text-[#3B352E]"
              >
                <div className="flex items-start gap-2.5">
                  <Ban className="w-4 h-4 text-[#9A3412] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold uppercase tracking-[0.08em] text-[#7C2D12]">
                      Already Uploaded — Ignored
                    </p>
                    <p className="leading-relaxed">
                      {reason} No second copy will be added.
                    </p>
                    <p className="pt-0.5 text-[#1C1917] font-medium">
                      Matches: “{match.title}”
                      <span className="font-normal text-[#575049]">
                        {' '}
                        · {match.devotionDate || 'No date'} · {match.author}
                        {match.seriesLabel ? ` · ${match.seriesLabel}` : ''}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <button
                    type="button"
                    onClick={() => {
                      setIgnoredDuplicate(null);
                      setSelectedId(match.id);
                      onError(null);
                      onNotice(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium border border-[#1C1917] text-[#1C1917] bg-white hover:bg-[#FAF8F3] transition-colors cursor-pointer"
                  >
                    Open Existing Devotion
                  </button>
                  {ignoredDuplicate && (
                    <button
                      type="button"
                      onClick={() => setIgnoredDuplicate(null)}
                      className="px-2.5 py-1.5 text-xs text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Same theme / scripture, different edition — allowed and distinguished */}
          {!ignoredDuplicate &&
            screening?.status === 'same_theme_variant' &&
            screening.variants.length > 0 && (
              <div className="bg-[#FAF8F3] border border-[#D4AF37]/70 p-4 space-y-3 text-xs text-[#3B352E]">
                <div className="flex items-start gap-2.5">
                  <GitCompare className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold uppercase tracking-[0.08em] text-[#7F5E10]">
                      Same Theme Found — Different Edition
                    </p>
                    <p className="mt-1 leading-relaxed text-[#4A443D]">
                      This devotion shares a title or theme scripture with{' '}
                      {screening.variants.length === 1
                        ? '1 existing devotion'
                        : `${screening.variants.length} existing devotions`}
                      , but differs in content, date, or preacher. It{' '}
                      <span className="font-medium text-[#1C1917]">will be saved separately</span>{' '}
                      and clearly labeled as its own edition.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pl-6">
                  {screening.variants.map((variant) => (
                    <div
                      key={variant.existing.id}
                      className="bg-white border border-[#E4DDD0] p-3 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-medium text-[#1C1917]">
                          {variant.existing.title}
                          <span className="font-normal text-[#6B6257]">
                            {' '}
                            · {variant.existing.devotionDate || 'No date'} ·{' '}
                            {variant.existing.author}
                            {variant.existing.seriesLabel
                              ? ` · ${variant.existing.seriesLabel}`
                              : ''}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#7F5E10]">
                          Shared: {variant.matchReasons.join(' · ')}
                        </p>
                        {variant.differences.length > 0 && (
                          <p className="text-[11px] text-[#3F6212]">
                            Differs: {variant.differences.join(' · ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(variant.existing.id);
                          onError(null);
                          onNotice(null);
                        }}
                        className="shrink-0 px-2.5 py-1 text-[11px] border border-[#D9D1C2] text-[#3B352E] hover:border-[#7F5E10] hover:text-[#1C1917] transition-colors cursor-pointer"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {previewMode ? (
            <article className="bg-[#FAF8F3] border border-[#D9D1C2] p-6 sm:p-8 space-y-5">
              <div className="pb-5 border-b border-[#E4DDD0] space-y-2">
                {seriesLabel.trim() && (
                  <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                    {seriesLabel}
                  </p>
                )}
                <h4 className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                  {title || 'Untitled Devotion'}
                </h4>
                <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                  {[
                    devotionDate.trim(),
                    scriptureRef.trim() ? `Theme Scripture: ${scriptureRef}` : '',
                    author.trim(),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              {scriptureQuote.trim() && (
                <blockquote className="py-4 px-5 bg-white border-y border-[#E4DDD0] font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                  {scriptureQuote}
                </blockquote>
              )}

              <div className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                {body}
              </div>

              {furtherStudy.trim() && (
                <div className="pt-5 border-t border-[#E4DDD0] space-y-2">
                  <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917]">
                    Further Study
                  </p>
                  <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                    {furtherStudy}
                  </p>
                </div>
              )}

              {prayerPoint.trim() && (
                <div className="pt-5 border-t border-[#E4DDD0] space-y-2">
                  <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917]">
                    Closing Prayer
                  </p>
                  <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                    {prayerPoint}
                  </p>
                </div>
              )}
            </article>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="devotion-series"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Series Header{' '}
                    <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
                  </label>
                  <input
                    id="devotion-series"
                    type="text"
                    value={seriesLabel}
                    onChange={(e) => setSeriesLabel(e.target.value)}
                    maxLength={DEVOTION_LIMITS.SERIES_LABEL_MAX}
                    placeholder="e.g. REVIVAL NIGHT 10"
                    disabled={busyAction}
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label
                    htmlFor="devotion-date"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Date <span className="text-[#9A3412]">*</span>
                  </label>
                  <input
                    id="devotion-date"
                    type="text"
                    required
                    value={devotionDate}
                    onChange={(e) => setDevotionDate(e.target.value)}
                    maxLength={DEVOTION_LIMITS.DEVOTION_DATE_MAX}
                    placeholder="15/12/2026"
                    disabled={busyAction}
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] tabular-nums focus:outline-none focus:border-[#7F5E10]"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="devotion-status"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Status
                  </label>
                  <select
                    id="devotion-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DevotionStatus)}
                    disabled={busyAction}
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                  >
                    <option value="draft">Draft (Private)</option>
                    <option value="ready">Ready for Future Shuffle</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="devotion-title"
                  className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                >
                  Devotion Title <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="devotion-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. The Full Armour Of God"
                  disabled={busyAction}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="devotion-ref"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Theme Scripture <span className="text-[#9A3412]">*</span>
                  </label>
                  <input
                    id="devotion-ref"
                    type="text"
                    value={scriptureRef}
                    onChange={(e) => setScriptureRef(e.target.value)}
                    maxLength={DEVOTION_LIMITS.SCRIPTURE_REF_MAX}
                    placeholder="e.g. Ephesians 6:10–13"
                    disabled={busyAction}
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="devotion-author"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Preacher / Author <span className="text-[#9A3412]">*</span>
                  </label>
                  <input
                    id="devotion-author"
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    maxLength={DEVOTION_LIMITS.AUTHOR_MAX}
                    placeholder="e.g. Minister Joel Mugalya"
                    disabled={busyAction}
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="devotion-quote"
                  className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                >
                  Anchor Scripture Quote{' '}
                  <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
                </label>
                <textarea
                  id="devotion-quote"
                  value={scriptureQuote}
                  onChange={(e) => setScriptureQuote(e.target.value)}
                  rows={2}
                  disabled={busyAction}
                  placeholder="Optional key verse text..."
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
                />
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="devotion-body"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E]"
                  >
                    Teaching Body <span className="text-[#9A3412]">*</span>
                  </label>
                  <span className="text-[11px] tabular-nums text-[#7A7063]">
                    {countWords(body).toLocaleString()}{' '}
                    {countWords(body) === 1 ? 'word' : 'words'} · no word limit
                  </span>
                </div>
                <textarea
                  id="devotion-body"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={10}
                  disabled={busyAction}
                  placeholder="Type or paste the teaching body exactly as it should appear..."
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
                />
                <p className="mt-1 text-[11px] text-[#6B6257]">
                  Saved and uploaded to Google Drive exactly as typed — line breaks, spacing, and
                  constant font style &amp; size are preserved.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="devotion-further-study"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Further Study <span className="text-[#9A3412]">*</span>{' '}
                    <span className="text-[#7A7063] normal-case tracking-normal">
                      (one verse per line)
                    </span>
                  </label>
                  <textarea
                    id="devotion-further-study"
                    required
                    value={furtherStudy}
                    onChange={(e) => setFurtherStudy(e.target.value)}
                    rows={4}
                    disabled={busyAction}
                    placeholder={'Ephesians 6:14–18\nJohn 17:17\nIsaiah 45:19'}
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
                  />
                </div>

                <div>
                  <label
                    htmlFor="devotion-prayer"
                    className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
                  >
                    Closing Prayer <span className="text-[#9A3412]">*</span>
                  </label>
                  <textarea
                    id="devotion-prayer"
                    required
                    value={prayerPoint}
                    onChange={(e) => setPrayerPoint(e.target.value)}
                    rows={4}
                    disabled={busyAction}
                    placeholder="Closing prayer..."
                    className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 font-sans text-[15px] font-normal leading-[1.7] text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
                  />
                </div>
              </div>
            </>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-[#E4DDD0]">
            <button
              type="submit"
              disabled={busyAction}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-medium tracking-[0.06em] uppercase bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
            >
              {busyAction ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : screening?.status === 'exact_duplicate' ? (
                <Ban className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {screening?.status === 'exact_duplicate'
                ? 'Duplicate — Ignored'
                : selectedId === 'new'
                  ? screening?.status === 'same_theme_variant'
                    ? 'Save New Edition'
                    : 'Save Private Devotion'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
