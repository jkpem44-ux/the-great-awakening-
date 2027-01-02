import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudOff,
  Download,
  HardDrive,
  Loader2,
  ScrollText,
  Search,
  Square,
  Wifi,
} from 'lucide-react';
import {
  BIBLE_VERSIONS,
  getBibleVersion,
  getCommentaryScopeLabel,
  STUDY_COMMENTARIES,
} from '../../data/bibleVersions';
import { getExpectedVersionChapters } from '../../utils/bibleOfflineDb';
import {
  getVersionSavedPercent,
  isVersionFullySaved,
  startFullVersionDownload,
  stopActiveBibleDownload,
  stopVersionDownload,
  subscribeBibleDownloads,
  type BibleDownloadSnapshot,
} from '../../utils/bibleDownloadManager';
import {
  getCanonicalOfflineKey,
  getCommentarySavedCount,
  isCommentaryFullySaved,
  startCommentaryDownload,
  startDownloadAllCommentaries,
  stopAllCommentaryDownloads,
  stopCommentaryDownload,
  subscribeCommentaryDownloads,
  type CommentaryDownloadSnapshot,
} from '../../utils/commentaryDownloadManager';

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
  const [activeTab, setActiveTab] = useState<'versions' | 'commentaries'>('versions');
  const [snap, setSnap] = useState<BibleDownloadSnapshot>({
    activeVersionIds: [],
    progressByVersion: {},
    stats: null,
  });
  const [cSnap, setCSnap] = useState<CommentaryDownloadSnapshot>({
    activeCommentaryIds: [],
    progressByCommentary: {},
    savedChaptersByCommentary: {},
    completedCommentaryIds: [],
    catenaSavedVerses: 0,
    queueingAll: false,
  });
  const [filterText, setFilterText] = useState('');
  const [commentaryFilter, setCommentaryFilter] = useState('');

  useEffect(() => {
    const unsubBible = subscribeBibleDownloads(setSnap);
    const unsubComm = subscribeCommentaryDownloads(setCSnap);
    return () => {
      unsubBible();
      unsubComm();
    };
  }, []);

  const { activeVersionIds, progressByVersion, stats } = snap;
  const activeSet = useMemo(() => new Set(activeVersionIds), [activeVersionIds]);
  const isOnline = stats?.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine : true);
  const precision = stats?.estimatedPrecisionPercent ?? (isOnline ? 100 : 70);

  const activeProgressItems = useMemo(
    () =>
      activeVersionIds
        .map((vid) => progressByVersion[vid])
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [activeVersionIds, progressByVersion]
  );

  const recentNonActiveItems = useMemo(() => {
    if (activeProgressItems.length > 0) return [];
    return Object.values(progressByVersion)
      .filter((p) => p.phase === 'done' || p.phase === 'error')
      .slice(-2);
  }, [activeProgressItems.length, progressByVersion]);

  const visibleVersions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = BIBLE_VERSIONS.filter((v) => {
      if (!q) return true;
      return `${v.shortName} ${v.name} ${v.styleNote}`.toLowerCase().includes(q);
    });
    // Put current version first, then actively downloading, then saved versions, then rest
    return [...list].sort((a, b) => {
      if (a.id === versionId) return -1;
      if (b.id === versionId) return 1;
      const aActive = activeSet.has(a.id) ? 1 : 0;
      const bActive = activeSet.has(b.id) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      const aSaved = isVersionFullySaved(stats, a.id) ? 1 : 0;
      const bSaved = isVersionFullySaved(stats, b.id) ? 1 : 0;
      if (aSaved !== bSaved) return bSaved - aSaved;
      return 0;
    });
  }, [filterText, stats, versionId, activeSet]);

  // Group all 14 Church Father scholars into 1 shared offline pack row so users download once for all 14
  const commentaryPacks = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      key: string;
      name: string;
      shortName: string;
      description: string;
      scopeLabel: string;
      isSharedPatristic: boolean;
    }> = [];
    for (const c of STUDY_COMMENTARIES) {
      const key = getCanonicalOfflineKey(c.id);
      if (seen.has(key)) continue;
      seen.add(key);
      if (key === 'church-fathers') {
        list.push({
          key,
          name: 'Early Church Fathers Collection (14 Scholars)',
          shortName: 'Church Fathers',
          description:
            'Saves Augustine, Chrysostom, Jerome, Aquinas, Basil, Gregory of Nyssa, Bede, Ambrosiaster, Clement, Haydock, Lapide, Challoner & Cyril together.',
          scopeLabel: 'Whole Bible',
          isSharedPatristic: true,
        });
      } else {
        list.push({
          key,
          name: c.name,
          shortName: c.shortName,
          description: c.description,
          scopeLabel: getCommentaryScopeLabel(c.scope),
          isSharedPatristic: false,
        });
      }
    }
    const q = commentaryFilter.trim().toLowerCase();
    const filtered = list.filter((item) => {
      if (!q) return true;
      return `${item.shortName} ${item.name} ${item.description} ${item.scopeLabel}`
        .toLowerCase()
        .includes(q);
    });
    const activeCSet = new Set(cSnap.activeCommentaryIds);
    return [...filtered].sort((a, b) => {
      const aAct = activeCSet.has(a.key) ? 1 : 0;
      const bAct = activeCSet.has(b.key) ? 1 : 0;
      if (aAct !== bAct) return bAct - aAct;
      if (a.isSharedPatristic !== b.isSharedPatristic) return a.isSharedPatristic ? -1 : 1;
      if (a.key === getCanonicalOfflineKey(commentaryId)) return -1;
      if (b.key === getCanonicalOfflineKey(commentaryId)) return 1;
      const aSaved = isCommentaryFullySaved(cSnap, a.key) ? 1 : 0;
      const bSaved = isCommentaryFullySaved(cSnap, b.key) ? 1 : 0;
      if (aSaved !== bSaved) return bSaved - aSaved;
      return 0;
    });
  }, [commentaryFilter, cSnap, commentaryId]);

  const savedScholarCount = useMemo(
    () => STUDY_COMMENTARIES.filter((c) => isCommentaryFullySaved(cSnap, c.id)).length,
    [cSnap]
  );

  const activeCommentaryProgressItems = useMemo(
    () =>
      cSnap.activeCommentaryIds
        .map((cid) => cSnap.progressByCommentary[cid])
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [cSnap.activeCommentaryIds, cSnap.progressByCommentary]
  );

  const surface = isNight
    ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]'
    : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';
  const subtleBox = isNight
    ? 'bg-[#1A1711] border-[#2E2921] text-[#F1EAE0]'
    : 'bg-[#FAF8F3] border-[#D9D1C2] text-[#1C1917]';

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
              {isOnline ? `Online · ${precision}%` : `Offline · ${precision}%`}
            </span>
          </div>
          <p className={`text-xs leading-relaxed ${muted}`}>
            {activeTab === 'versions'
              ? 'Download full Bible versions for offline reading and search. You can download multiple versions at the same time.'
              : 'Save all 41 study commentaries offline on this device. Multiple commentaries can download at once, and saved notes cannot be deleted accidentally.'}
          </p>
        </div>

        <div className="text-right text-[11px] tabular-nums shrink-0 space-y-1">
          {activeTab === 'versions' ? (
            <>
              <div>
                <span className="font-semibold">
                  {stats
                    ? stats.downloadedVersionIds.filter((id) => isVersionFullySaved(stats, id))
                        .length
                    : 0}
                </span>
                <span className={muted}> / {BIBLE_VERSIONS.length} saved</span>
              </div>
              {activeVersionIds.length > 1 && (
                <button
                  type="button"
                  onClick={() => stopActiveBibleDownload()}
                  className="text-[10px] uppercase tracking-[0.06em] text-[#B08A24] hover:underline cursor-pointer"
                >
                  Pause all ({activeVersionIds.length})
                </button>
              )}
            </>
          ) : (
            <>
              <div>
                <span className="font-semibold">{savedScholarCount}</span>
                <span className={muted}> / {STUDY_COMMENTARIES.length} saved</span>
              </div>
              {cSnap.queueingAll || cSnap.activeCommentaryIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => stopAllCommentaryDownloads()}
                  className="text-[10px] uppercase tracking-[0.06em] text-[#B08A24] hover:underline cursor-pointer"
                >
                  Pause all ({cSnap.activeCommentaryIds.length})
                </button>
              ) : savedScholarCount < STUDY_COMMENTARIES.length ? (
                <button
                  type="button"
                  onClick={() => void startDownloadAllCommentaries()}
                  className="text-[10px] uppercase tracking-[0.06em] font-medium text-[#B08A24] hover:underline cursor-pointer"
                >
                  Save All Offline
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Tabs: Bible Versions | Commentaries */}
      <div
        role="tablist"
        aria-label="Offline library sections"
        className={`grid grid-cols-2 border ${isNight ? 'border-[#2E2921]' : 'border-[#DFD7C8]'}`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'versions'}
          onClick={() => setActiveTab('versions')}
          className={`px-3 py-2 text-xs font-medium transition-colors cursor-pointer touch-manipulation ${
            activeTab === 'versions'
              ? 'bg-[#D4AF37] text-[#0A0907]'
              : `${muted} hover:text-[#D4AF37]`
          }`}
        >
          Bible Versions ({BIBLE_VERSIONS.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'commentaries'}
          onClick={() => setActiveTab('commentaries')}
          className={`px-3 py-2 text-xs font-medium border-l transition-colors cursor-pointer touch-manipulation ${
            isNight ? 'border-[#2E2921]' : 'border-[#DFD7C8]'
          } ${
            activeTab === 'commentaries'
              ? 'bg-[#D4AF37] text-[#0A0907]'
              : `${muted} hover:text-[#D4AF37]`
          }`}
        >
          Commentaries ({STUDY_COMMENTARIES.length})
        </button>
      </div>

      {activeTab === 'versions' ? (
        <>
          {/* Active concurrent download progress bars */}
          {activeProgressItems.length > 0 && (
            <div
              className={`p-3 border text-xs space-y-2.5 ${
                isNight
                  ? 'border-[#D4AF37]/45 bg-[#19150E]'
                  : 'border-[#D4AF37]/50 bg-[#FAF6E8]'
              }`}
            >
              {activeProgressItems.map((item) => {
                const pct =
                  item.total > 0 ? Math.min(100, Math.round((item.completed / item.total) * 100)) : 0;
                const vid = item.versionId ?? '';
                return (
                  <div key={vid || item.currentLabel} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37] shrink-0" />
                        <span className="truncate">{item.currentLabel}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => stopVersionDownload(vid)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] border border-[#D4AF37]/60 cursor-pointer shrink-0 tabular-nums"
                      >
                        <span>{pct}%</span>
                        <Square className="w-2.5 h-2.5 fill-current" />
                      </button>
                    </div>
                    <div className={`h-1.5 w-full overflow-hidden ${isNight ? 'bg-[#26221B]' : 'bg-[#EAE2D1]'}`}>
                      <div
                        className="h-full bg-[#D4AF37] transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Recent completed / error notices when idle */}
          {recentNonActiveItems.map((item) => (
            <div
              key={`${item.versionId}-${item.phase}`}
              className={`p-3 border text-xs flex items-start justify-between gap-2 ${
                item.phase === 'error'
                  ? isNight
                    ? 'border-[#9A3412]/50 bg-[#1B120E]'
                    : 'border-[#9A3412]/40 bg-[#FEF6F2]'
                  : isNight
                    ? 'border-[#2E6B47]/55 bg-[#102418]'
                    : 'border-[#2E6B47]/40 bg-[#EFFAF3]'
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {item.phase === 'done' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2E6B47] shrink-0" />
                  )}
                  <span className="truncate">{item.currentLabel}</span>
                </span>
                {item.message && <p className={`text-[11px] leading-relaxed ${muted}`}>{item.message}</p>}
              </div>
              <span className="tabular-nums text-[11px] shrink-0">
                {item.completed}/{item.total}
              </span>
            </div>
          ))}

          {/* Search translations */}
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter Bible versions..."
              aria-label="Filter offline Bible versions"
              className={`w-full pl-8 pr-3 py-2 text-sm sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${subtleBox}`}
            />
          </div>

          {/* Side-by-side concurrent full-version download rows (no testament-only, no delete) */}
          <div
            className={`max-h-[340px] overflow-y-auto divide-y border ${
              isNight ? 'divide-[#26221B] border-[#2E2921]' : 'divide-[#EAE2D1] border-[#E4DDD0]'
            }`}
          >
            {visibleVersions.map((v) => {
              const meta = getBibleVersion(v.id);
              const expected = getExpectedVersionChapters(meta.testamentScope);
              const saved = stats?.chaptersByVersion?.[meta.id] ?? 0;
              const pct = getVersionSavedPercent(stats, meta.id);
              const isSavedFull = isVersionFullySaved(stats, meta.id);
              const isThisDownloading = activeSet.has(meta.id);
              const itemProgress = progressByVersion[meta.id];
              const activePct =
                isThisDownloading && itemProgress && itemProgress.total > 0
                  ? Math.min(100, Math.round((itemProgress.completed / itemProgress.total) * 100))
                  : pct;

              return (
                <div
                  key={meta.id}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                    meta.id === versionId
                      ? isNight
                        ? 'bg-[#1D180F]'
                        : 'bg-[#FAF6EA]'
                      : isNight
                        ? 'bg-[#14120D]'
                        : 'bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] font-medium truncate">
                      <span className="font-display text-[#B08A24] mr-1.5">{meta.shortName}</span>
                      {meta.name}
                    </p>
                    <p className={`text-[11px] truncate ${muted}`}>
                      {meta.styleNote}
                      {saved > 0 && !isSavedFull ? ` · ${saved}/${expected} ch` : ''}
                    </p>
                  </div>

                  {isSavedFull ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.06em] font-medium bg-[#2E6B47]/15 text-[#2E6B47] shrink-0">
                      <Check className="w-3 h-3" />
                      Saved
                    </span>
                  ) : isThisDownloading ? (
                    <button
                      type="button"
                      onClick={() => stopVersionDownload(meta.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[#D4AF37] bg-[#D4AF37]/15 text-[#B08A24] tabular-nums shrink-0 cursor-pointer"
                    >
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{activePct}%</span>
                      <Square className="w-2.5 h-2.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startFullVersionDownload(meta.id, commentaryId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer shrink-0 touch-manipulation"
                    >
                      <Download className="w-3 h-3" />
                      <span>{saved > 0 ? `Resume (${pct}%)` : 'Download'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* Save All Offline CTA */}
          {savedScholarCount < STUDY_COMMENTARIES.length && !cSnap.queueingAll && (
            <button
              type="button"
              onClick={() => void startDownloadAllCommentaries()}
              className="w-full py-2.5 px-4 text-xs uppercase tracking-[0.08em] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors touch-manipulation"
            >
              <Download className="w-3.5 h-3.5" />
              Save All Commentaries Offline ({STUDY_COMMENTARIES.length - savedScholarCount} remaining)
            </button>
          )}

          {/* Active concurrent commentary download progress bars */}
          {activeCommentaryProgressItems.length > 0 && (
            <div
              className={`p-3 border text-xs space-y-2.5 ${
                isNight
                  ? 'border-[#D4AF37]/45 bg-[#19150E]'
                  : 'border-[#D4AF37]/50 bg-[#FAF6E8]'
              }`}
            >
              {activeCommentaryProgressItems.map((item) => {
                const pct =
                  item.total > 0 ? Math.min(100, Math.round((item.completed / item.total) * 100)) : 0;
                return (
                  <div key={item.commentaryId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37] shrink-0" />
                        <span className="truncate">{item.currentLabel}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => stopCommentaryDownload(item.commentaryId)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] border border-[#D4AF37]/60 cursor-pointer shrink-0 tabular-nums"
                      >
                        <span>{pct}%</span>
                        <Square className="w-2.5 h-2.5 fill-current" />
                      </button>
                    </div>
                    <div className={`h-1.5 w-full overflow-hidden ${isNight ? 'bg-[#26221B]' : 'bg-[#EAE2D1]'}`}>
                      <div
                        className="h-full bg-[#D4AF37] transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Filter commentaries */}
          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
            <input
              type="text"
              value={commentaryFilter}
              onChange={(e) => setCommentaryFilter(e.target.value)}
              placeholder="Filter commentaries or scholars..."
              aria-label="Filter offline commentaries"
              className={`w-full pl-8 pr-3 py-2 text-sm sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${subtleBox}`}
            />
          </div>

          {/* Side-by-side commentary offline download list */}
          <div
            className={`max-h-[340px] overflow-y-auto divide-y border ${
              isNight ? 'divide-[#26221B] border-[#2E2921]' : 'divide-[#EAE2D1] border-[#E4DDD0]'
            }`}
          >
            {commentaryPacks.map((item) => {
              const savedCount = getCommentarySavedCount(cSnap, item.key);
              const isDone = isCommentaryFullySaved(cSnap, item.key);
              const isDownloading = cSnap.activeCommentaryIds.includes(item.key);
              const prog = cSnap.progressByCommentary[item.key];
              const activePct =
                isDownloading && prog && prog.total > 0
                  ? Math.min(100, Math.round((prog.completed / prog.total) * 100))
                  : 0;

              return (
                <div
                  key={item.key}
                  className={`px-3.5 flex items-center justify-between gap-3 ${
                    item.isSharedPatristic
                      ? isNight
                        ? 'py-3.5 bg-[#1D160C] border-l-4 border-l-[#C89648]'
                        : 'py-3.5 bg-[#FAF2E1] border-l-4 border-l-[#8B5A20]'
                      : item.key === getCanonicalOfflineKey(commentaryId)
                        ? isNight
                          ? 'py-2.5 bg-[#1D180F]'
                          : 'py-2.5 bg-[#FAF6EA]'
                        : isNight
                          ? 'py-2.5 bg-[#14120D]'
                          : 'py-2.5 bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    {item.isSharedPatristic && (
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] uppercase tracking-[0.09em] font-medium ${
                            isNight
                              ? 'bg-[#C89648]/20 text-[#F3D299] border border-[#C89648]/45'
                              : 'bg-[#8B5A20] text-[#FAF5E9]'
                          }`}
                        >
                          <ScrollText className="w-3 h-3" />
                          14 Historic Voices · AD 100–1700
                        </span>
                      </div>
                    )}
                    <p
                      className={`truncate ${
                        item.isSharedPatristic
                          ? `font-display text-[13px] font-medium ${
                              isNight ? 'text-[#F3D299]' : 'text-[#472C0D]'
                            }`
                          : 'text-xs sm:text-[13px] font-medium'
                      }`}
                    >
                      {item.name}
                      <span
                        className={`ml-1.5 text-[10px] font-normal font-sans ${
                          item.isSharedPatristic
                            ? isNight
                              ? 'text-[#D6B882]'
                              : 'text-[#704919]'
                            : muted
                        }`}
                      >
                        · {item.scopeLabel}
                      </span>
                    </p>
                    <p
                      className={`text-[11px] ${
                        item.isSharedPatristic
                          ? `leading-relaxed mt-0.5 ${isNight ? 'text-[#D6B882]/90' : 'text-[#5C462A]'}`
                          : `truncate ${muted}`
                      }`}
                    >
                      {savedCount > 0 && !isDone
                        ? item.isSharedPatristic
                          ? `${savedCount} verses saved so far · ${item.description}`
                          : `${savedCount} chapters saved so far · ${item.description}`
                        : item.description}
                    </p>
                  </div>

                  {isDone ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.06em] font-medium bg-[#2E6B47]/15 text-[#2E6B47] shrink-0">
                      <Check className="w-3 h-3" />
                      Saved
                    </span>
                  ) : isDownloading ? (
                    <button
                      type="button"
                      onClick={() => stopCommentaryDownload(item.key)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[#D4AF37] bg-[#D4AF37]/15 text-[#B08A24] tabular-nums shrink-0 cursor-pointer"
                    >
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{activePct}%</span>
                      <Square className="w-2.5 h-2.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startCommentaryDownload(item.key)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer shrink-0 touch-manipulation"
                    >
                      <Download className="w-3 h-3" />
                      <span>{savedCount > 0 ? 'Resume' : 'Download'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
