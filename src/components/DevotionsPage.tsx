import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownUp,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GitCompare,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import {
  BIBLE_VERSIONS as READER_VERSIONS,
  DEFAULT_BIBLE_VERSION_ID,
  getBibleVersion,
} from '../data/bibleVersions';
import { parseScriptureReference } from '../data/kjvBooks';
import { fetchBibleChapter, type BibleChapterData } from '../utils/bibleService';
import { loadBibleLocalUiPrefs } from '../utils/bibleStudyStorage';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import { useOverlayHistoryStep } from '../utils/backNavigation';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { fetchDevotionsAdmin, type DevotionRecord } from '../lib/devotionsService';
import { cleanBulletLine } from '../utils/parseDevotionText';
import {
  buildThemeEditionMap,
  groupDevotionsByMonth,
  parseMonthFolderMeta,
} from '../utils/devotionMatching';

interface DevotionsPageProps {
  authUser: User | null;
  isAdmin: boolean;
  onBack: () => void;
  onOpenAdmin: () => void;
  onOpenBible?: (ref: string) => void;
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

export function DevotionsPage({
  authUser,
  isAdmin,
  onBack,
  onOpenAdmin,
  onOpenBible,
}: DevotionsPageProps) {
  const [devotions, setDevotions] = useState<DevotionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [passageRef, setPassageRef] = useState<string | null>(null);
  const [passageVersionId, setPassageVersionId] = useState<string>(
    () => loadBibleLocalUiPrefs().preferredVersion || DEFAULT_BIBLE_VERSION_ID
  );
  const [passageChapter, setPassageChapter] = useState<BibleChapterData | null>(null);
  const [passageLoading, setPassageLoading] = useState(false);
  const [passageError, setPassageError] = useState<string | null>(null);

  const loadDevotions = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const items = await fetchDevotionsAdmin();
      const ordered = groupDevotionsByMonth(items, 'asc');
      const firstId = ordered[0]?.items[0]?.id ?? items[0]?.id ?? null;
      setDevotions(items);
      setSelectedId((prev) =>
        prev && items.some((d) => d.id === prev) ? prev : firstId
      );
    } catch (err) {
      setError(formatFriendlyFirestoreError(err));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadDevotions();
    } else {
      setDevotions([]);
      setSelectedId(null);
    }
  }, [isAdmin, loadDevotions]);

  const loadScriptureModal = useCallback(async (refText: string, verId: string) => {
    const parsed = parseScriptureReference(refText);
    if (!parsed) {
      setPassageChapter(null);
      setPassageError(`Could not parse reference “${refText}”.`);
      return;
    }
    setPassageLoading(true);
    setPassageError(null);
    try {
      const data = await fetchBibleChapter(verId, parsed.book, parsed.chapter);
      setPassageChapter(data);
    } catch (err) {
      setPassageChapter(null);
      setPassageError(
        err instanceof Error ? err.message : 'Could not load that passage right now.'
      );
    } finally {
      setPassageLoading(false);
    }
  }, []);

  const openScriptureModal = useCallback(
    (refText: string) => {
      const cleaned = refText.trim();
      if (!cleaned) return;
      setPassageRef(cleaned);
      void loadScriptureModal(cleaned, passageVersionId);
    },
    [loadScriptureModal, passageVersionId]
  );

  useOverlayHistoryStep(Boolean(passageRef));

  useEffect(() => {
    if (!passageRef) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPassageRef(null);
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      setPassageRef(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [passageRef]);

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

  const selectDevotion = (item: DevotionRecord) => {
    setSelectedId(item.id);
    const folderKey = parseMonthFolderMeta(item.devotionDate).monthKey;
    setCollapsedMonths((prev) =>
      prev[folderKey] ? { ...prev, [folderKey]: false } : prev
    );
  };

  const selected = devotions.find((d) => d.id === selectedId) ?? null;
  const selectedEdition = selected ? editionMap[selected.id] ?? null : null;
  const selectedPeers = useMemo(() => {
    if (!selectedEdition) return [];
    return selectedEdition.peerIds
      .map((peerId) => devotions.find((d) => d.id === peerId))
      .filter((d): d is DevotionRecord => Boolean(d));
  }, [selectedEdition, devotions]);
  const furtherStudyLines = useMemo(
    () =>
      selected?.furtherStudy
        ? selected.furtherStudy.replace(/\r\n/g, '\n').split('\n')
        : [],
    [selected?.furtherStudy]
  );

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C1917] flex flex-col">
      {/* Sanctuary top bar */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>

          <span className="inline-flex items-center gap-2 font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase min-w-0">
            <span className="w-7 h-7 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#070705] shrink-0 block">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                alt={`${FELLOWSHIP_META.fullTitle} logo`}
                className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
              />
            </span>
            <span className="truncate">{FELLOWSHIP_META.shortTitle}</span>
          </span>
        </div>
      </header>

      {/* Hero header */}
      <section className="bg-[#0B0A08] text-[#FAF5E9] py-14 md:py-20 border-b border-[#D4AF37]/25">
        <div className="max-w-3xl mx-auto px-6 md:px-10 text-center">
          <p className="inline-flex items-center gap-1.5 text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            <Lock className="w-3.5 h-3.5" />
            Private · Fellowship Admins Only
          </p>
          <h1 className="mt-4 font-display text-3xl sm:text-4xl md:text-[2.75rem] tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
            Fellowship Devotions Library
          </h1>
          <p className="mt-4 text-[15px] md:text-base leading-relaxed text-[#CFC7B6] max-w-xl mx-auto">
            Draft and store devotionals privately here. Nothing in this library is shown to public
            visitors until you ask to include them in the daily shuffle.
          </p>
        </div>
      </section>

      <main className="flex-1 py-10 sm:py-16 md:py-20 pb-24 px-4 sm:px-8 md:px-10">
        {!isAdmin ? (
          <div className="max-w-xl mx-auto bg-white border border-[#D9D1C2] p-8 sm:p-12 text-center">
            <div className="mx-auto w-14 h-14 border border-[#7F5E10]/45 bg-[#FEF3C7]/45 flex items-center justify-center text-[#7F5E10]">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="mt-6 font-display text-2xl tracking-[0.03em] text-[#1C1917]">
              Private Admin Area
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-[#575049]">
              {authUser
                ? `You are signed in as ${authUser.email}, which is not listed as a fellowship admin. Only verified admins can view devotions right now.`
                : 'These devotions are currently private and visible only to authorized fellowship admins. Sign in with an admin account to access this library.'}
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenAdmin}
                className="w-full sm:w-auto px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
              >
                {authUser ? 'Open Admin Desk' : 'Admin Sign In'}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="w-full sm:w-auto px-6 py-3 text-sm tracking-[0.04em] border border-[#C9C0B0] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
              >
                Return Home
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4DDD0] pb-4">
              <p className="text-xs sm:text-sm text-[#575049]">
                {devotions.length} devotion{devotions.length === 1 ? '' : 's'} saved ·{' '}
                <span className="font-medium text-[#1C1917]">
                  {devotions.filter((d) => d.status === 'ready').length} marked ready
                </span>{' '}
                for future daily shuffle
              </p>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadDevotions()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D9D1C2] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium tracking-[0.04em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Paste or Edit in Admin Desk
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#9A3412]/35 bg-[#FFF7ED] px-4 py-3 text-sm text-[#7C2D12]"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-[#575049]">
                <Loader2 className="w-6 h-6 animate-spin text-[#7F5E10]" />
                <p className="mt-3 text-sm">Loading private devotions...</p>
              </div>
            ) : devotions.length === 0 ? (
              <div className="bg-white border border-[#D9D1C2] p-10 sm:p-14 text-center">
                <BookOpen className="w-8 h-8 mx-auto text-[#8B8174]" />
                <h2 className="mt-4 font-display text-xl text-[#1C1917]">No Devotions Added Yet</h2>
                <p className="mt-2 text-sm text-[#575049] max-w-md mx-auto">
                  Open the Admin Desk and switch to the Devotions tab to paste and save your first
                  private devotion in seconds.
                </p>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="mt-6 px-6 py-2.5 text-sm font-medium bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
                >
                  Open Admin Desk
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Chronological Month Folders */}
                <div className="lg:col-span-4 space-y-2.5">
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#8B8174] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search title, date, preacher..."
                        aria-label="Search devotions library"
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

                  <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
                    {monthFolders.length === 0 ? (
                      <div className="p-4 bg-[#F3EFE6] border border-[#D9D1C2] text-xs text-[#6B6257] text-center">
                        No devotions match “{searchQuery}”.
                      </div>
                    ) : (
                      monthFolders.map((folder) => {
                        const isExpanded =
                          searchQuery.trim().length > 0 || !collapsedMonths[folder.monthKey];
                        return (
                          <div
                            key={folder.monthKey}
                            className="border border-[#D9D1C2] bg-[#F3EFE6]"
                          >
                            <button
                              type="button"
                              onClick={() => toggleMonthFolder(folder.monthKey)}
                              aria-expanded={isExpanded}
                              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[#ECE6D9] hover:bg-[#E4DDD0] transition-colors text-left cursor-pointer"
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
                              <div className="divide-y divide-[#D9D1C2]">
                                {folder.items.map((item) => {
                                  const active = item.id === selectedId;
                                  const edition = editionMap[item.id];
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => selectDevotion(item)}
                                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                                        active
                                          ? 'bg-white border-l-2 border-l-[#7F5E10]'
                                          : 'bg-[#F3EFE6] hover:bg-white/75'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em]">
                                        <span className="text-[#7F5E10] truncate">
                                          {item.seriesLabel || item.scriptureRef}
                                        </span>
                                        <span
                                          className={`shrink-0 font-medium ${
                                            item.status === 'ready'
                                              ? 'text-[#3F6212]'
                                              : 'text-[#6B6257]'
                                          }`}
                                        >
                                          {item.status === 'ready' ? 'Ready' : 'Draft'}
                                        </span>
                                      </div>
                                      <p className="mt-1.5 font-display text-sm text-[#1C1917] line-clamp-2">
                                        {item.title}
                                      </p>
                                      <p className="mt-1 text-[11px] text-[#6B6257] tabular-nums">
                                        {item.devotionDate ? `${item.devotionDate} · ` : ''}
                                        {item.author}
                                      </p>
                                      {edition && (
                                        <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.07em] text-[#7F5E10]">
                                          <GitCompare className="w-3 h-3 shrink-0" />
                                          Edition {edition.editionNumber} of {edition.groupSize}
                                        </p>
                                      )}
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

                {/* Editorial Devotion Reader */}
                <div className="lg:col-span-8">
                  {selected && (
                    <article className="bg-white border border-[#D9D1C2] p-6 sm:p-10 space-y-6">
                      <header className="pb-6 border-b border-[#E4DDD0] space-y-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] uppercase tracking-[0.12em]">
                          <span
                            className={
                              selected.status === 'ready'
                                ? 'text-[#3F6212] font-medium'
                                : 'text-[#6B6257]'
                            }
                          >
                            {selected.status === 'ready'
                              ? 'Ready for Future Shuffle'
                              : 'Private Draft'}
                          </span>
                          {selectedEdition && (
                            <>
                              <span aria-hidden="true" className="text-[#C9C0B0]">·</span>
                              <span className="text-[#7F5E10] font-medium">
                                Edition {selectedEdition.editionNumber} of{' '}
                                {selectedEdition.groupSize}
                              </span>
                            </>
                          )}
                        </div>

                        {selected.seriesLabel.trim() && (
                          <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                            {selected.seriesLabel}
                          </p>
                        )}

                        <h2 className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                          {selected.title}
                        </h2>

                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917]">
                          {selected.devotionDate && (
                            <span className="whitespace-pre-wrap">{selected.devotionDate}</span>
                          )}
                          {selected.scriptureRef && (
                            <button
                              type="button"
                              onClick={() => openScriptureModal(selected.scriptureRef)}
                              className="inline-flex items-center gap-1.5 font-sans text-[15px] font-normal not-italic text-[#7F5E10] underline decoration-[#7F5E10]/45 underline-offset-4 hover:text-[#1C1917] cursor-pointer text-left"
                            >
                              <BookOpen className="w-3.5 h-3.5 shrink-0" />
                              <span>{selected.scriptureRef}</span>
                            </button>
                          )}
                          {selected.author && (
                            <span className="whitespace-pre-wrap">{selected.author}</span>
                          )}
                        </div>

                        {selectedPeers.length > 0 && (
                          <div className="pt-3 mt-3 border-t border-[#E4DDD0] text-left bg-[#FAF8F3] px-4 py-3 space-y-2">
                            <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.09em] text-[#7F5E10] font-medium">
                              <GitCompare className="w-3.5 h-3.5" />
                              Other editions sharing this{' '}
                              {selectedEdition?.sharedBasis === 'title_and_scripture'
                                ? 'title & scripture'
                                : selectedEdition?.sharedBasis === 'title'
                                  ? 'title'
                                  : 'theme scripture'}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {selectedPeers.map((peer) => {
                                const peerEd = editionMap[peer.id];
                                return (
                                  <button
                                    key={peer.id}
                                    type="button"
                                    onClick={() => selectDevotion(peer)}
                                    className="text-left text-xs px-3 py-1.5 bg-white border border-[#D9D1C2] hover:border-[#7F5E10] text-[#2B2621] transition-colors cursor-pointer"
                                  >
                                    <span className="font-medium text-[#7F5E10]">
                                      Ed. {peerEd?.editionNumber ?? '—'}:
                                    </span>{' '}
                                    {peer.devotionDate || 'No date'} · {peer.author}
                                    {peer.seriesLabel ? ` (${peer.seriesLabel})` : ''}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </header>

                      {selected.scriptureQuote.trim() && (
                        <blockquote className="py-4 px-5 bg-[#FAF8F3] border-y border-[#E4DDD0] font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                          {selected.scriptureQuote}
                        </blockquote>
                      )}

                      {/* Exact typed teaching body with constant font style & size */}
                      <div className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                        {selected.body}
                      </div>

                      {/* Further Study clickable references preserving typed format */}
                      {selected.furtherStudy.trim() && (
                        <section className="pt-6 border-t border-[#E4DDD0] space-y-2">
                          <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917]">
                            Further Study
                          </p>
                          <div className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917]">
                            {furtherStudyLines.map((line, idx) => {
                              const cleanedRef = cleanBulletLine(line);
                              const parsed = cleanedRef ? parseScriptureReference(cleanedRef) : null;
                              if (!line.trim()) {
                                return <div key={idx} className="h-[1.7em]" aria-hidden="true" />;
                              }
                              if (parsed) {
                                return (
                                  <div key={idx}>
                                    <button
                                      type="button"
                                      onClick={() => openScriptureModal(cleanedRef)}
                                      className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] hover:text-[#7F5E10] underline decoration-[#7F5E10]/40 underline-offset-4 cursor-pointer text-left whitespace-pre-wrap break-words"
                                    >
                                      {line}
                                    </button>
                                  </div>
                                );
                              }
                              return (
                                <div key={idx} className="whitespace-pre-wrap break-words">
                                  {line}
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}

                      {/* Closing Prayer */}
                      {selected.prayerPoint.trim() && (
                        <section className="bg-[#F3EFE6] border border-[#D4AF37]/35 p-5 sm:p-6 space-y-2">
                          <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917]">
                            Closing Prayer
                          </p>
                          <p className="font-sans text-[15px] font-normal not-italic leading-[1.7] text-[#1C1917] whitespace-pre-wrap break-words">
                            {selected.prayerPoint}
                          </p>
                        </section>
                      )}

                      <footer className="pt-4 border-t border-[#E4DDD0] text-center text-[11px] text-[#8B8174]">
                        Last updated {formatDate(selected.updatedAt ?? selected.createdAt)}
                      </footer>
                    </article>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="bg-[#070705] text-[#9E9484] border-t border-white/10 py-8 px-6 text-center text-xs">
        <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
          {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
        </p>
        <p className="mt-1">Private Admin Library</p>
      </footer>

      {passageRef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={passageRef}
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPassageRef(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[85dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-sm tracking-[0.1em] uppercase text-[#EED486] truncate">
                  {passageRef}
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  {getBibleVersion(passageVersionId).name}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Bible translation"
                  value={passageVersionId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPassageVersionId(nextId);
                    if (passageRef) void loadScriptureModal(passageRef, nextId);
                  }}
                  className="bg-[#18150F] border border-[#D4AF37]/45 text-[#EED486] text-xs px-2 py-1 focus:outline-none cursor-pointer"
                >
                  {READER_VERSIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.shortName}
                    </option>
                  ))}
                </select>
                {onOpenBible && (
                  <button
                    type="button"
                    onClick={() => {
                      const refToOpen = passageRef;
                      setPassageRef(null);
                      onOpenBible(refToOpen);
                    }}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
                  >
                    Open in Bible
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPassageRef(null)}
                  aria-label="Close scripture"
                  className="text-[#CFC7B6] hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-2.5">
              {passageLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#6B6257]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#7F5E10]" />
                  <span>Loading {passageRef}...</span>
                </div>
              ) : passageError ? (
                <div className="p-4 border border-[#9A3412]/40 bg-[#FFF7ED] text-xs text-[#7C2D12] text-center space-y-3">
                  <p>{passageError}</p>
                  <button
                    type="button"
                    onClick={() => void loadScriptureModal(passageRef, passageVersionId)}
                    className="px-4 py-1.5 bg-[#1C1917] text-[#FAF8F3] text-xs uppercase tracking-[0.06em] cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : passageChapter ? (
                (() => {
                  const parsed = parseScriptureReference(passageRef);
                  const startV = parsed?.verse ?? 0;
                  const endV = parsed?.endVerse ?? startV;
                  return passageChapter.verses.map((v) => {
                    const isTarget = startV > 0 && v.verse >= startV && v.verse <= endV;
                    return (
                      <p
                        key={v.verse}
                        className={`font-serif text-[15.5px] leading-[1.8] px-3 py-1.5 ${
                          startV > 0
                            ? isTarget
                              ? 'bg-[#F8F1DF] ring-1 ring-[#D4AF37]/75 text-[#1C1917]'
                              : 'text-[#1C1917]/55'
                            : 'text-[#1C1917]'
                        }`}
                      >
                        <sup className="mr-1.5 text-[11px] font-sans font-semibold text-[#7F5E10]">
                          {v.verse}
                        </sup>
                        {v.text}
                      </p>
                    );
                  });
                })()
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
