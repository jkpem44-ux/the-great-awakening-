import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Download,
  HardDrive,
  Loader2,
  Square,
  Trash2,
  Wifi,
} from 'lucide-react';
import { BIBLE_VERSIONS, getBibleVersion } from '../../data/bibleVersions';
import {
  BIBLE_OFFLINE_UPDATED_EVENT,
  clearOfflineBiblePacks,
  getExpectedVersionChapters,
  getOfflineLibraryStats,
  removeOfflineVersionPack,
  type OfflineDownloadProgress,
  type OfflineLibraryStats,
  type OfflinePackId,
} from '../../utils/bibleOfflineDb';
import { downloadBibleVersionPack } from '../../utils/bibleService';

interface BibleOfflineLibraryCardProps {
  versionId: string;
  commentaryId: string;
  isNight: boolean;
}

export function BibleOfflineLibraryCard({
  versionId,
  commentaryId,
  isNight,
}: BibleOfflineLibraryCardProps) {
  const [selectedVerId, setSelectedVerId] = useState<string>(versionId);
  const [stats, setStats] = useState<OfflineLibraryStats | null>(null);
  const [progress, setProgress] = useState<OfflineDownloadProgress | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [removingVer, setRemovingVer] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSelectedVerId(versionId);
  }, [versionId]);

  const refreshStats = useCallback(async () => {
    try {
      const next = await getOfflineLibraryStats();
      setStats(next);
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void refreshStats();
    const onNetChange = () => void refreshStats();
    const onOfflineUpdated = () => void refreshStats();
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);
    window.addEventListener(BIBLE_OFFLINE_UPDATED_EVENT, onOfflineUpdated);
    return () => {
      window.removeEventListener('online', onNetChange);
      window.removeEventListener('offline', onNetChange);
      window.removeEventListener(BIBLE_OFFLINE_UPDATED_EVENT, onOfflineUpdated);
      abortRef.current?.abort();
    };
  }, [refreshStats]);

  const targetVersion = useMemo(() => getBibleVersion(selectedVerId), [selectedVerId]);
  const expectedTotal = getExpectedVersionChapters(targetVersion.testamentScope);
  const savedForTarget = stats?.chaptersByVersion?.[targetVersion.id] ?? 0;
  const targetPct = Math.min(100, Math.round((savedForTarget / Math.max(1, expectedTotal)) * 100));
  const hasFullTarget = savedForTarget >= expectedTotal - 10;
  const isDownloading = progress?.phase === 'downloading';

  const startPackDownload = async (pack: OfflinePackId) => {
    if (isDownloading) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setProgress({
        pack,
        versionId: targetVersion.id,
        completed: 0,
        total: 1,
        currentLabel: 'Offline right now',
        phase: 'error',
        message: 'Connect once to download this Bible translation offline.',
      });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setConfirmClear(false);

    try {
      await downloadBibleVersionPack(
        targetVersion.id,
        pack,
        commentaryId,
        (p) => setProgress(p),
        controller.signal
      );
    } finally {
      abortRef.current = null;
      await refreshStats();
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleClearPacks = async () => {
    if (clearing || isDownloading) return;
    setClearing(true);
    try {
      await clearOfflineBiblePacks();
      setProgress(null);
      setConfirmClear(false);
      await refreshStats();
    } finally {
      setClearing(false);
    }
  };

  const handleRemoveVersion = async (verId: string) => {
    if (isDownloading || removingVer) return;
    setRemovingVer(verId);
    try {
      await removeOfflineVersionPack(verId);
      await refreshStats();
    } finally {
      setRemovingVer(null);
    }
  };

  const surface = isNight
    ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]'
    : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';
  const subtleBtn = isNight
    ? 'bg-[#1A1711] border-[#2E2921] text-[#F1EAE0] hover:border-[#D4AF37]'
    : 'bg-[#FAF8F3] border-[#D9D1C2] text-[#1C1917] hover:border-[#D4AF37]';

  const isOnline = stats?.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);
  const precision = stats?.estimatedPrecisionPercent ?? (isOnline ? 100 : 70);
  const downloadPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <section className={`p-4 sm:p-5 border space-y-4 ${surface}`} aria-label="Offline Bible Library">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <HardDrive className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <h2 className="font-display text-sm tracking-[0.06em] uppercase">
              Offline Bible Library
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] border ${
                isOnline
                  ? isNight
                    ? 'border-[#2E6B47]/60 text-[#7CE3A6] bg-[#102418]'
                    : 'border-[#2E6B47]/40 text-[#1F5C38] bg-[#EFFAF3]'
                  : isNight
                    ? 'border-[#D4AF37]/50 text-[#EED486] bg-[#211B0F]'
                    : 'border-[#B08A24]/45 text-[#7F5E10] bg-[#FAF3DF]'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
              {isOnline ? `Online · ${precision}%` : `Offline · ${precision}% Precision`}
            </span>
          </div>
          <p className={`text-xs leading-relaxed ${muted}`}>
            Download any Bible translation of your choice below for offline reading, search, and study notes.
          </p>
        </div>

        {stats && stats.totalChapters > 0 && !isDownloading && (
          <div className="shrink-0">
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClearPacks()}
                  className="px-2.5 py-1 text-[11px] bg-[#9A3412] text-white cursor-pointer disabled:opacity-60"
                >
                  {clearing ? 'Clearing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className={`px-2.5 py-1 text-[11px] border cursor-pointer ${subtleBtn}`}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border cursor-pointer ${subtleBtn} ${muted}`}
                title="Remove cached chapters only (keeps all notes & highlights)"
              >
                <Trash2 className="w-3 h-3" />
                Clear All
              </button>
            )}
          </div>
        )}
      </div>

      {/* Translation picker for download */}
      <div className="space-y-1.5">
        <label
          htmlFor="offline-bible-version-select"
          className={`block text-[10px] uppercase tracking-[0.1em] ${muted}`}
        >
          Translation to Download ({BIBLE_VERSIONS.length} Available)
        </label>
        <select
          id="offline-bible-version-select"
          value={targetVersion.id}
          disabled={isDownloading}
          onChange={(e) => setSelectedVerId(e.target.value)}
          className={`w-full min-h-[44px] px-3 py-2 text-sm sm:text-xs border focus:outline-none focus:border-[#D4AF37] cursor-pointer ${subtleBtn}`}
        >
          {BIBLE_VERSIONS.map((v) => {
            const count = stats?.chaptersByVersion?.[v.id] ?? 0;
            const exp = getExpectedVersionChapters(v.testamentScope);
            const suffix =
              count >= exp - 10
                ? ' · Saved offline'
                : count > 0
                  ? ` · ${count}/${exp} ch`
                  : '';
            return (
              <option key={v.id} value={v.id}>
                {v.shortName} — {v.name}
                {suffix}
              </option>
            );
          })}
        </select>
      </div>

      {/* Coverage counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className={`p-2.5 border ${isNight ? 'border-[#2E2921] bg-[#0F0D0A]' : 'border-[#EAE2D1] bg-[#FAF8F3]'}`}>
          <p className={`text-[10px] uppercase tracking-[0.08em] ${muted}`}>
            {targetVersion.shortName} Saved
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {stats ? `${savedForTarget} / ${expectedTotal}` : '—'}
          </p>
        </div>
        <div className={`p-2.5 border ${isNight ? 'border-[#2E2921] bg-[#0F0D0A]' : 'border-[#EAE2D1] bg-[#FAF8F3]'}`}>
          <p className={`text-[10px] uppercase tracking-[0.08em] ${muted}`}>All Chapters</p>
          <p className="mt-0.5 font-semibold tabular-nums">{stats ? stats.totalChapters : '—'}</p>
        </div>
        <div className={`p-2.5 border ${isNight ? 'border-[#2E2921] bg-[#0F0D0A]' : 'border-[#EAE2D1] bg-[#FAF8F3]'}`}>
          <p className={`text-[10px] uppercase tracking-[0.08em] ${muted}`}>Cross-Refs</p>
          <p className="mt-0.5 font-semibold tabular-nums">{stats ? stats.crossRefChapters : '—'}</p>
        </div>
        <div className={`p-2.5 border ${isNight ? 'border-[#2E2921] bg-[#0F0D0A]' : 'border-[#EAE2D1] bg-[#FAF8F3]'}`}>
          <p className={`text-[10px] uppercase tracking-[0.08em] ${muted}`}>Study Notes</p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {stats ? stats.commentaryChapters : '—'}
          </p>
        </div>
      </div>

      {/* Selected translation offline coverage bar */}
      {savedForTarget > 0 && (
        <div className="space-y-1">
          <div className={`flex items-center justify-between text-[11px] ${muted}`}>
            <span>{targetVersion.shortName} offline coverage</span>
            <span className="tabular-nums font-medium">{targetPct}%</span>
          </div>
          <div className={`h-1.5 w-full overflow-hidden ${isNight ? 'bg-[#26221B]' : 'bg-[#EAE2D1]'}`}>
            <div
              className="h-full bg-[#D4AF37] transition-all duration-300"
              style={{ width: `${targetPct}%` }}
            />
          </div>
        </div>
      )}

      {/* List of versions downloaded on this device with quick select / remove */}
      {stats && stats.downloadedVersionIds.length > 0 && (
        <div className="space-y-1.5">
          <p className={`text-[10px] uppercase tracking-[0.08em] ${muted}`}>
            Saved Translations on Device
          </p>
          <div className="flex flex-wrap gap-1.5">
            {stats.downloadedVersionIds.map((vid) => {
              const vMeta = getBibleVersion(vid);
              const count = stats.chaptersByVersion[vid] ?? 0;
              const isPicked = vid === targetVersion.id;
              return (
                <div
                  key={vid}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] border ${
                    isPicked
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                      : isNight
                        ? 'border-[#2E2921] bg-[#19150E]'
                        : 'border-[#DFD7C8] bg-[#FAF8F3]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedVerId(vid)}
                    className="font-medium cursor-pointer"
                  >
                    {vMeta.shortName}{' '}
                    <span className={`tabular-nums font-normal ${muted}`}>({count} ch)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDownloading || removingVer === vid}
                    onClick={() => void handleRemoveVersion(vid)}
                    aria-label={`Remove offline ${vMeta.shortName}`}
                    title={`Remove offline ${vMeta.shortName}`}
                    className={`p-0.5 hover:text-[#9A3412] cursor-pointer disabled:opacity-40 ${muted}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active download progress / completion notice */}
      {progress && (
        <div
          className={`p-3 border text-xs space-y-2 ${
            progress.phase === 'error'
              ? isNight
                ? 'border-[#9A3412]/50 bg-[#1B120E]'
                : 'border-[#9A3412]/40 bg-[#FEF6F2]'
              : progress.phase === 'done'
                ? isNight
                  ? 'border-[#2E6B47]/55 bg-[#102418]'
                  : 'border-[#2E6B47]/40 bg-[#EFFAF3]'
                : isNight
                  ? 'border-[#D4AF37]/45 bg-[#19150E]'
                  : 'border-[#D4AF37]/50 bg-[#FAF6E8]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
              {progress.phase === 'downloading' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37] shrink-0" />
              ) : progress.phase === 'done' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2E6B47] shrink-0" />
              ) : null}
              <span className="truncate">{progress.currentLabel}</span>
            </span>
            {progress.phase === 'downloading' ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] border border-[#D4AF37]/60 cursor-pointer shrink-0"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                Stop
              </button>
            ) : (
              <span className="tabular-nums text-[11px] shrink-0">
                {progress.completed}/{progress.total}
              </span>
            )}
          </div>
          {progress.phase === 'downloading' && (
            <div className={`h-1.5 w-full overflow-hidden ${isNight ? 'bg-[#26221B]' : 'bg-[#EAE2D1]'}`}>
              <div
                className="h-full bg-[#D4AF37] transition-all duration-200"
                style={{ width: `${downloadPct}%` }}
              />
            </div>
          )}
          {progress.message && <p className={`text-[11px] leading-relaxed ${muted}`}>{progress.message}</p>}
        </div>
      )}

      {/* Pack buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={isDownloading}
          onClick={() => void startPackDownload('essentials')}
          className={`flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs border transition-colors cursor-pointer disabled:opacity-50 touch-manipulation ${subtleBtn}`}
        >
          <Download className="w-3.5 h-3.5 text-[#B08A24] shrink-0" />
          <span>Essentials ({targetVersion.shortName} + Notes)</span>
        </button>

        <button
          type="button"
          disabled={isDownloading || targetVersion.testamentScope === 'OT'}
          onClick={() => void startPackDownload('new-testament')}
          className={`flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs border transition-colors cursor-pointer disabled:opacity-45 touch-manipulation ${subtleBtn}`}
        >
          <Download className="w-3.5 h-3.5 text-[#B08A24] shrink-0" />
          <span>New Testament ({targetVersion.shortName})</span>
        </button>

        <button
          type="button"
          disabled={isDownloading}
          onClick={() => void startPackDownload('full')}
          className="flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer disabled:opacity-50 touch-manipulation"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>
            {hasFullTarget
              ? `Refresh ${targetVersion.shortName}`
              : `Full ${targetVersion.shortName} (${expectedTotal} ch)`}
          </span>
        </button>
      </div>
    </section>
  );
}
