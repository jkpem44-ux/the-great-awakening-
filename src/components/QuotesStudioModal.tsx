import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  History,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  Quote,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import {
  approveSampleGate,
  ASPECT_RATIO_DIMENSIONS,
  buildQuotesBackupJson,
  computeQuoteContentHash,
  DEFAULT_SAMPLE_QUOTE,
  exportQuoteCardPreset,
  fetchAllAdminQuotes,
  findDuplicateQuoteInVault,
  loadLocalQuotesVault,
  loadSampleGateState,
  makeQuoteId,
  normalizeQuotePhotoOnCanvas,
  permanentlyDeleteQuote,
  REFERENCE_POSTER_SAMPLES,
  renderTextQuoteCardOnCanvas,
  resetSampleGate,
  restoreQuoteFromTrash,
  revertQuoteToOriginal,
  SAMPLE_PRESERVATION_CHECKS,
  SAMPLE_QUOTE_IMAGE_PATH,
  saveQuoteToVault,
  softDeleteQuote,
  subscribeLeaderQuotes,
  type LeaderQuoteRecord,
  type QuoteAspectRatio,
  type QuoteExportPreset,
  type QuoteStatus,
  type SampleGateState,
} from '../lib/leaderQuotesService';
import { getSyncQueueCount, subscribeSyncQueueCount } from '../utils/syncQueue';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import { useOverlayHistoryStep } from '../utils/backNavigation';

type StudioTab = 'sample' | 'photo' | 'text' | 'vault';
type VaultFilter = 'all' | 'admin_only' | 'draft' | 'published' | 'trash';

interface QuotesStudioModalProps {
  open: boolean;
  onClose: () => void;
  adminEmail?: string | null;
}

const ASPECT_OPTIONS: QuoteAspectRatio[] = ['2:3', '4:5', '1:1', '9:16'];

function statusLabel(status: QuoteStatus): string {
  if (status === 'published') return 'Published';
  if (status === 'draft') return 'Draft';
  return 'Admin Only';
}

function statusPillClass(status: QuoteStatus): string {
  if (status === 'published') return 'bg-[#EEF7F0] text-[#166534] border-[#166534]/25';
  if (status === 'draft') return 'bg-[#F3EFE6] text-[#575049] border-[#D9D1C2]';
  return 'bg-[#FBF3DC] text-[#7F5E10] border-[#D4AF37]/45';
}

export function QuotesStudioModal({ open, onClose, adminEmail }: QuotesStudioModalProps) {
  const [tab, setTab] = useState<StudioTab>('sample');
  const [quotes, setQuotes] = useState<LeaderQuoteRecord[]>(() => loadLocalQuotesVault());
  const [sampleGate, setSampleGate] = useState<SampleGateState>(() => loadSampleGateState());
  const [queueCount, setQueueCount] = useState<number>(() => getSyncQueueCount());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Sample Gate preview state
  const [sampleNormalizedUrl, setSampleNormalizedUrl] = useState<string>(SAMPLE_QUOTE_IMAGE_PATH);

  // Photo Upload state
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoSourceUrl, setPhotoSourceUrl] = useState<string>('');
  const [photoNormalizedUrl, setPhotoNormalizedUrl] = useState<string>('');
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoQuoteText, setPhotoQuoteText] = useState('');
  const [photoRef, setPhotoRef] = useState('');
  const [photoTags, setPhotoTags] = useState('joel-mugalya, photo-quote');
  const [photoAspect, setPhotoAspect] = useState<QuoteAspectRatio>('2:3');
  const [brightness, setBrightness] = useState(1.03);
  const [contrast, setContrast] = useState(1.06);
  const [saturation, setSaturation] = useState(1.04);
  const [warmGoldTint, setWarmGoldTint] = useState(0.05);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Text-to-Card state
  const [cardQuoteText, setCardQuoteText] = useState(
    REFERENCE_POSTER_SAMPLES[0].quoteText
  );
  const [cardHighlights, setCardHighlights] = useState(
    REFERENCE_POSTER_SAMPLES[0].highlightWords
  );
  const [cardAuthor, setCardAuthor] = useState(REFERENCE_POSTER_SAMPLES[0].author);
  const [cardRef, setCardRef] = useState('');
  const [cardTags, setCardTags] = useState('intimacy, devotion');
  const [cardAspect, setCardAspect] = useState<QuoteAspectRatio>('2:3');
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string>('');
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [cardFitMeta, setCardFitMeta] = useState<{ fontSize?: number; lines?: number } | null>(null);

  // Vault & Trash state
  const [vaultFilter, setVaultFilter] = useState<VaultFilter>('all');
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [photoDuplicateNote, setPhotoDuplicateNote] = useState<string | null>(null);
  const [textDuplicateNote, setTextDuplicateNote] = useState<string | null>(null);
  const [detectedKeywords, setDetectedKeywords] = useState<string[]>([]);
  const [exportingPresetKey, setExportingPresetKey] = useState<string | null>(null);
  const sampleRenderReqRef = useRef(0);
  const photoRenderReqRef = useRef(0);
  const textRenderReqRef = useRef(0);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 4200);
  };

  useEffect(() => {
    const unsubQuotes = subscribeLeaderQuotes(() => {
      setQuotes(loadLocalQuotesVault());
      setSampleGate(loadSampleGateState());
    });
    const unsubQueue = subscribeSyncQueueCount(setQueueCount);
    return () => {
      unsubQuotes();
      unsubQueue();
    };
  }, []);

  useOverlayHistoryStep(open);

  useEffect(() => {
    if (!open) return;
    setQuotes(loadLocalQuotesVault());
    setSampleGate(loadSampleGateState());
    void fetchAllAdminQuotes().then(setQuotes);

    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, onClose]);

  // Generate Sample #1 normalized Canvas preview
  useEffect(() => {
    if (!open || tab !== 'sample') return;
    let active = true;
    const reqId = ++sampleRenderReqRef.current;
    void normalizeQuotePhotoOnCanvas(SAMPLE_QUOTE_IMAGE_PATH, {
      aspectRatio: '2:3',
      brightness: 1.03,
      contrast: 1.05,
      saturation: 1.04,
      warmGoldTint: 0.04,
    })
      .then((res) => {
        if (active && reqId === sampleRenderReqRef.current) setSampleNormalizedUrl(res.dataUrl);
      })
      .catch(() => {
        if (active && reqId === sampleRenderReqRef.current) setSampleNormalizedUrl(SAMPLE_QUOTE_IMAGE_PATH);
      });
    return () => {
      active = false;
    };
  }, [open, tab]);

  // Re-render photo normalization whenever sliders or source photo change
  useEffect(() => {
    if (!open || tab !== 'photo' || !photoSourceUrl) return;
    let active = true;
    const reqId = ++photoRenderReqRef.current;
    const t = window.setTimeout(() => {
      void normalizeQuotePhotoOnCanvas(photoSourceUrl, {
        aspectRatio: photoAspect,
        brightness,
        contrast,
        saturation,
        warmGoldTint,
      })
        .then((res) => {
          if (!active || reqId !== photoRenderReqRef.current) return;
          setPhotoNormalizedUrl(res.dataUrl);
          setPhotoBlob(res.blob);
        })
        .catch(() => {
          if (active && reqId === photoRenderReqRef.current) setPhotoNormalizedUrl(photoSourceUrl);
        });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [open, tab, photoSourceUrl, photoAspect, brightness, contrast, saturation, warmGoldTint]);

  // Render Text-to-Card Canvas preview
  useEffect(() => {
    if (!open || tab !== 'text') return;
    let active = true;
    const reqId = ++textRenderReqRef.current;
    const t = window.setTimeout(() => {
      void renderTextQuoteCardOnCanvas({
        quoteText: cardQuoteText || 'Walk in quietness before the Lord.',
        highlightWords: cardHighlights,
        author: cardAuthor,
        reference: cardRef,
        aspectRatio: cardAspect,
      })
        .then((res) => {
          if (!active || reqId !== textRenderReqRef.current) return;
          setCardPreviewUrl(res.dataUrl);
          setCardBlob(res.blob);
          setDetectedKeywords(res.detectedHighlights);
          setCardFitMeta({ fontSize: res.appliedFontSize, lines: res.lineCount });
        })
        .catch(() => {
          // non-fatal
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [open, tab, cardQuoteText, cardHighlights, cardAuthor, cardRef, cardAspect]);

  const counts = useMemo(() => {
    const activeItems = quotes.filter((q) => !q.isDeleted);
    return {
      total: activeItems.length,
      adminOnly: activeItems.filter((q) => q.status === 'admin_only').length,
      draft: activeItems.filter((q) => q.status === 'draft').length,
      published: activeItems.filter((q) => q.status === 'published').length,
      trash: quotes.filter((q) => q.isDeleted).length,
    };
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    if (vaultFilter === 'trash') return quotes.filter((q) => q.isDeleted);
    const activeItems = quotes.filter((q) => !q.isDeleted);
    if (vaultFilter === 'all') return activeItems;
    return activeItems.filter((q) => q.status === vaultFilter);
  }, [quotes, vaultFilter]);

  if (!open || typeof document === 'undefined') return null;

  const isGateApproved = sampleGate.status === 'approved';

  const sampleMetadataPreview = {
    collection: '/leaderQuotes/sample_joel_quiet_places_01',
    author: DEFAULT_SAMPLE_QUOTE.author,
    quoteText: DEFAULT_SAMPLE_QUOTE.quoteText,
    highlightWords: DEFAULT_SAMPLE_QUOTE.highlightWords,
    aspectRatio: DEFAULT_SAMPLE_QUOTE.aspectRatio,
    status: DEFAULT_SAMPLE_QUOTE.status,
    sourceType: DEFAULT_SAMPLE_QUOTE.sourceType,
    version: 1,
    isDeleted: false,
    storageOriginalPath: DEFAULT_SAMPLE_QUOTE.storageOriginalPath,
    storageNormalizedPath: DEFAULT_SAMPLE_QUOTE.storageNormalizedPath,
    versionsSubcollection: '/leaderQuotes/sample_joel_quiet_places_01/versions/v1',
  };

  const handleSelectFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter((f) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
    );
    if (valid.length === 0) {
      flash('Please select JPG, PNG, or WebP images.');
      return;
    }
    const capped = isGateApproved ? valid.slice(0, 20) : valid.slice(0, 1);
    if (!isGateApproved && valid.length > 1) {
      flash('Batch upload is locked until Sample #1 is approved. Loaded first image only.');
    }
    setPhotoFiles(capped);
    setPhotoDuplicateNote(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoSourceUrl(reader.result);
      }
    };
    reader.readAsDataURL(capped[0]);
  };

  const handleSavePhoto = async (allowDuplicate = false) => {
    if (!photoSourceUrl || !photoFiles[0]) {
      flash('Choose an image file first.');
      return;
    }
    setBusy(true);
    try {
      const filesToProcess = isGateApproved ? photoFiles : photoFiles.slice(0, 1);
      let savedCount = 0;
      let skippedDuplicates = 0;
      for (const file of filesToProcess) {
        const srcUrl =
          filesToProcess.length === 1
            ? photoSourceUrl
            : await new Promise<string>((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(String(r.result || ''));
                r.onerror = () => reject(new Error('File read error'));
                r.readAsDataURL(file);
              });
        const caption =
          photoQuoteText.trim() ||
          file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 180) ||
          'Joel Mugalya Photo Quote';
        const contentHash = await computeQuoteContentHash({
          sourceType: 'photo',
          quoteText: photoQuoteText.trim(),
          sourceDataUrl: srcUrl,
        });
        const duplicate = findDuplicateQuoteInVault({
          contentHash,
          quoteText: photoQuoteText.trim(),
        });
        if (duplicate && !allowDuplicate) {
          if (filesToProcess.length === 1) {
            setPhotoDuplicateNote(
              `Matches an existing card in Vault (“${duplicate.quoteText.slice(0, 68)}”).`
            );
            setBusy(false);
            return;
          }
          skippedDuplicates += 1;
          continue;
        }
        const norm = await normalizeQuotePhotoOnCanvas(srcUrl, {
          aspectRatio: photoAspect,
          brightness,
          contrast,
          saturation,
          warmGoldTint,
        });
        const id = makeQuoteId('jq_photo');
        const record: LeaderQuoteRecord = {
          id,
          author: 'Joel Mugalya',
          quoteText: caption,
          highlightWords: '',
          reference: photoRef.trim(),
          dateLabel: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          tags: photoTags.split(',').map((t) => t.trim()).filter(Boolean),
          aspectRatio: photoAspect,
          status: 'admin_only', // Always defaults to hidden Admin Only until explicitly published
          sourceType: 'photo',
          version: 1,
          isDeleted: false,
          originalImageUrl: srcUrl,
          normalizedImageUrl: norm.dataUrl,
          storageOriginalPath: `leaderQuotes/${id}/original.${file.type === 'image/png' ? 'png' : 'jpg'}`,
          storageNormalizedPath: `leaderQuotes/${id}/normalized.webp`,
          createdBy: (adminEmail || 'admin').toLowerCase(),
          createdAtIso: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
          versions: [],
          contentHash,
          syncState: 'local',
        };
        await saveQuoteToVault(record, 'Photo normalized with zero crop (archived original preserved)', {
          originalBlob: file,
          normalizedBlob: norm.blob,
        });
        savedCount += 1;
      }
      setPhotoFiles([]);
      setPhotoSourceUrl('');
      setPhotoNormalizedUrl('');
      setPhotoBlob(null);
      setPhotoQuoteText('');
      setPhotoRef('');
      setPhotoDuplicateNote(null);
      setQuotes(loadLocalQuotesVault());
      const skipMsg =
        skippedDuplicates > 0
          ? ` Skipped ${skippedDuplicates} duplicate${skippedDuplicates === 1 ? '' : 's'}.`
          : '';
      flash(
        savedCount > 0
          ? `Saved ${savedCount} quote card${savedCount === 1 ? '' : 's'} to Admin-Only Vault (hidden from members).${skipMsg}`
          : `All selected images matched existing cards in the Vault (0 added).`
      );
      setTab('vault');
    } catch {
      flash('Could not normalize photo. Please try a smaller JPG, PNG, or WebP image.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTextCard = async (allowDuplicate = false) => {
    if (cardQuoteText.trim().length < 6) {
      flash('Please enter the quote text first.');
      return;
    }
    setBusy(true);
    try {
      const contentHash = await computeQuoteContentHash({
        sourceType: 'text',
        quoteText: cardQuoteText.trim(),
      });
      const duplicate = findDuplicateQuoteInVault({
        contentHash,
        quoteText: cardQuoteText.trim(),
      });
      if (duplicate && !allowDuplicate) {
        setTextDuplicateNote(
          `A quote with matching wording is already in the Vault (${statusLabel(duplicate.status)} · v${duplicate.version}).`
        );
        setBusy(false);
        return;
      }
      const rendered = await renderTextQuoteCardOnCanvas({
        quoteText: cardQuoteText.trim(),
        highlightWords: cardHighlights,
        author: cardAuthor.trim() || 'Joel Mugalya',
        reference: cardRef.trim(),
        aspectRatio: cardAspect,
      });
      const id = makeQuoteId('jq_text');
      const record: LeaderQuoteRecord = {
        id,
        author: cardAuthor.trim() || 'Joel Mugalya',
        quoteText: cardQuoteText.trim(),
        highlightWords: cardHighlights.trim(),
        reference: cardRef.trim(),
        dateLabel: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        tags: cardTags.split(',').map((t) => t.trim()).filter(Boolean),
        aspectRatio: cardAspect,
        status: 'admin_only', // Always hidden by default until explicitly toggled to published
        sourceType: 'text',
        version: 1,
        isDeleted: false,
        originalImageUrl: '',
        normalizedImageUrl: rendered.dataUrl,
        storageOriginalPath: `leaderQuotes/${id}/source.json`,
        storageNormalizedPath: `leaderQuotes/${id}/normalized.webp`,
        createdBy: (adminEmail || 'admin').toLowerCase(),
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
        versions: [],
        contentHash,
        syncState: 'local',
      };
      await saveQuoteToVault(record, `Created uniform ${cardAspect} obsidian-gold quote card`, {
        normalizedBlob: rendered.blob,
      });
      setTextDuplicateNote(null);
      setQuotes(loadLocalQuotesVault());
      flash('Quote card saved to Admin-Only Vault (hidden until published).');
      setTab('vault');
    } catch {
      flash('Could not render quote card. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadDataUrl = (url: string, filename: string) => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const handleExportBackup = () => {
    const json = buildQuotesBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ga-quotes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    flash('Exported Quotes Vault JSON backup.');
  };

  const handleToggleStatus = async (item: LeaderQuoteRecord, nextStatus: QuoteStatus) => {
    setBusy(true);
    await saveQuoteToVault(
      { ...item, status: nextStatus },
      `Visibility changed from ${statusLabel(item.status)} to ${statusLabel(nextStatus)}`
    );
    setQuotes(loadLocalQuotesVault());
    setBusy(false);
    flash(
      nextStatus === 'published'
        ? 'Quote is now visible to members in Published gallery.'
        : `Quote set to ${statusLabel(nextStatus)} (hidden from members).`
    );
  };

  const handleRevertToOriginal = async (item: LeaderQuoteRecord) => {
    setBusy(true);
    try {
      await revertQuoteToOriginal(item.id);
      setQuotes(loadLocalQuotesVault());
      flash('Reverted card to its original v1 framing and saved a new snapshot.');
    } catch {
      flash('Could not revert quote card right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPreset = async (item: LeaderQuoteRecord, preset: QuoteExportPreset) => {
    const key = `${item.id}:${preset}`;
    setExportingPresetKey(key);
    try {
      const res = await exportQuoteCardPreset(item, preset);
      handleDownloadDataUrl(res.dataUrl, res.filename);
      flash(`Downloaded ${res.label}.`);
    } catch {
      flash('Could not export preset image right now.');
    } finally {
      setExportingPresetKey(null);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Joel Mugalya Quotes Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="w-full sm:max-w-5xl max-h-[93dvh] rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col bg-[#FAF8F3] border border-[#D4AF37]/50 shadow-2xl">
        {/* Header */}
        <div className="bg-[#0B0A08] text-[#FAF5E9] px-5 sm:px-6 pt-3 pb-3.5 border-b border-[#D4AF37]/25 shrink-0">
          <div aria-hidden="true" className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
                <Quote className="w-4 h-4 text-[#EED486]" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] tracking-[0.14em] uppercase text-[#D4AF37]">
                  Admin Only · Quotes Vault &amp; Studio
                </p>
                <h2 className="font-display text-base sm:text-lg tracking-[0.04em] truncate">
                  Quotes by Joel Mugalya
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border ${
                  isGateApproved
                    ? 'bg-[#166534]/20 border-[#22c55e]/40 text-[#bbf7d0]'
                    : 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#EED486]'
                }`}
              >
                {isGateApproved ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                {isGateApproved ? 'Batch Unlocked' : 'Sample Gate Locked'}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Quotes Studio"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 4 Studio Tabs */}
          <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="tablist" aria-label="Quotes Studio tabs">
            {[
              { id: 'sample' as StudioTab, label: 'Sample Gate', icon: ShieldCheck },
              { id: 'photo' as StudioTab, label: 'Photo Upload', icon: ImagePlus },
              { id: 'text' as StudioTab, label: 'Text-to-Card', icon: Type },
              { id: 'vault' as StudioTab, label: `Vault (${counts.total})`, icon: Layers },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`min-h-[40px] px-2.5 rounded-lg flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0907]'
                      : 'bg-white/5 text-[#D2C9B8] border border-white/10 hover:border-[#D4AF37]/45 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
          {feedback && (
            <div
              role="status"
              className="rounded-xl bg-[#EEF7F0] border border-[#166534]/25 px-3.5 py-2.5 text-xs text-[#166534] flex items-center gap-2"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* TAB 1: SAMPLE-FIRST GATE */}
          {tab === 'sample' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#12100B] text-[#FAF5E9] border border-[#D4AF37]/45 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#EED486] inline-flex items-center gap-1.5">
                    {isGateApproved ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80]" />
                        Sample #1 Approved — Batch Import Unlocked
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 text-[#EED486]" />
                        Sample-First Gate Active — Batch Import Locked
                      </>
                    )}
                  </p>
                  <p className="text-xs text-[#CFC7B6] leading-relaxed">
                    Review the normalized layout, logo/watermark preservation check, metadata record, and
                    admin-only storage plan below before unlocking multi-image batch processing.
                  </p>
                </div>
                {isGateApproved ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSampleGate(resetSampleGate());
                      flash('Batch mode locked again pending sample review.');
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-white/20 text-xs text-[#E8DFCE] hover:border-[#D4AF37] shrink-0 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Re-Lock Gate
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const next = approveSampleGate(adminEmail);
                      setSampleGate(next);
                      flash('Sample #1 confirmed. Batch photo upload is now unlocked.');
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Approve Sample &amp; Unlock Batch
                  </button>
                )}
              </div>

              {/* 1. Side-by-Side Normalized Visual Layout */}
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <h3 className="font-display text-sm tracking-[0.04em] text-[#1C1917]">
                  1. Normalized Visual Layout Preview (Original vs. Zero-Crop Canvas Frame)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <figure className="space-y-1.5">
                    <div className="rounded-xl overflow-hidden border border-[#D9D1C2] bg-[#070705] aspect-[2/3]">
                      <img
                        src={SAMPLE_QUOTE_IMAGE_PATH}
                        alt="Original Sample #1 Joel Mugalya Quote"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <figcaption className="text-[11px] text-[#6B6257] text-center">
                      Archived Original (Untouched)
                    </figcaption>
                  </figure>
                  <figure className="space-y-1.5">
                    <div className="rounded-xl overflow-hidden border border-[#D4AF37]/60 bg-[#070705] aspect-[2/3]">
                      <img
                        src={sampleNormalizedUrl}
                        alt="Normalized Sample #1 Preview"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <figcaption className="text-[11px] text-[#7F5E10] font-medium text-center">
                      Normalized 2:3 Frame (Zero Crop · Warm Gold Polish)
                    </figcaption>
                  </figure>
                </div>

                {/* All 5 Reference Posters Strip (Direct Replica Benchmark) */}
                <div className="pt-3 border-t border-[#EAE2D3] space-y-2.5">
                  <p className="text-[11px] font-medium text-[#575049]">
                    Reference Posters Used for Direct Replica Matching ({REFERENCE_POSTER_SAMPLES.length})
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {REFERENCE_POSTER_SAMPLES.map((sample) => (
                      <div
                        key={sample.id}
                        className="rounded-xl border border-[#DFD6C5] bg-[#FAF8F3] p-1.5 flex flex-col gap-1.5"
                      >
                        <div className="rounded-lg overflow-hidden bg-[#070705] aspect-[2/3]">
                          <img
                            src={sample.imagePath}
                            alt={`${sample.label} reference quote poster`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setCardQuoteText(sample.quoteText);
                            setCardHighlights(sample.highlightWords);
                            setCardAuthor(sample.author);
                            setCardAspect('2:3');
                            setTab('text');
                            flash(`Loaded ${sample.label} into Auto-Designer to compare replica.`);
                          }}
                          className="w-full min-h-[28px] px-1.5 rounded-lg bg-[#1C1917] text-[#EED486] hover:bg-[#322C25] text-[10px] font-medium cursor-pointer"
                        >
                          {sample.label} · Test
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. Logo / Watermark Preservation Check */}
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-2.5">
                <h3 className="font-display text-sm tracking-[0.04em] text-[#1C1917]">
                  2. Logo, Wordmark &amp; Signature Preservation Check
                </h3>
                <ul className="space-y-2">
                  {SAMPLE_PRESERVATION_CHECKS.map((chk) => (
                    <li
                      key={chk.id}
                      className="rounded-xl bg-[#F8F3E9] border border-[#E7DEC9] px-3 py-2 flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#1C1917]">{chk.label}</p>
                        <p className="text-[11px] text-[#6B6257]">{chk.note}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 3. Metadata Record Structure & 4. Storage / Visibility Plan */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-2">
                  <h3 className="font-display text-sm tracking-[0.04em] text-[#1C1917]">
                    3. Firestore Metadata Record Structure
                  </h3>
                  <pre className="rounded-xl bg-[#0B0A08] text-[#EED486] p-3 text-[10.5px] leading-relaxed overflow-x-auto">
                    {JSON.stringify(sampleMetadataPreview, null, 2)}
                  </pre>
                </div>

                <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-2.5 text-xs text-[#4A443D]">
                  <h3 className="font-display text-sm tracking-[0.04em] text-[#1C1917]">
                    4. Storage, Backup &amp; Visibility Plan
                  </h3>
                  <ul className="space-y-2 leading-relaxed">
                    <li>
                      <strong className="text-[#1C1917]">Default Visibility:</strong> Strictly{' '}
                      <span className="font-medium text-[#7F5E10]">admin_only</span>. Non-admins cannot
                      read drafts, archived originals, or uploads until you explicitly switch a quote to{' '}
                      <span className="font-medium text-[#166534]">published</span>.
                    </li>
                    <li>
                      <strong className="text-[#1C1917]">Storage Paths:</strong>{' '}
                      <code className="text-[11px] bg-[#F3EFE6] px-1 py-0.5 rounded">
                        leaderQuotes/{'{quoteId}'}/original.*
                      </code>{' '}
                      and{' '}
                      <code className="text-[11px] bg-[#F3EFE6] px-1 py-0.5 rounded">
                        normalized.webp
                      </code>
                      . Local vault fallback works offline or before bucket rules are enabled.
                    </li>
                    <li>
                      <strong className="text-[#1C1917]">Safety Vault:</strong> Every edit writes a
                      version snapshot in <code className="text-[11px]">versions/vN</code>. Deletes go
                      to Trash first (<code className="text-[11px]">isDeleted: true</code>) and can be
                      restored anytime.
                    </li>
                    <li>
                      <strong className="text-[#1C1917]">Sync Queue:</strong>{' '}
                      {queueCount > 0
                        ? `${queueCount} item(s) waiting to sync when online.`
                        : 'All offline changes synced & ready.'}
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PHOTO UPLOAD */}
          {tab === 'photo' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm tracking-[0.04em] text-[#1C1917] inline-flex items-center gap-1.5">
                    {isGateApproved ? (
                      <Unlock className="w-4 h-4 text-[#166534]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#9A7418]" />
                    )}
                    {isGateApproved
                      ? 'Batch Photo Import Unlocked (up to 20 JPG/PNG/WebP)'
                      : 'Single Photo Mode (Batch Locked Until Sample Gate Approved)'}
                  </h3>
                  <p className="text-[11px] text-[#6B6257] mt-0.5">
                    Non-destructive Canvas framing keeps logos, wordmarks, and signatures uncropped.
                    Originals are archived separately.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple={isGateApproved}
                  onChange={(e) => handleSelectFiles(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#1C1917] text-[#EED486] text-xs font-medium hover:bg-[#322C25] cursor-pointer shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>{isGateApproved ? 'Choose Photo(s)' : 'Choose 1 Photo'}</span>
                </button>
              </div>

              {photoFiles.length > 0 && (
                <p className="text-xs text-[#7F5E10] font-medium px-1">
                  Loaded {photoFiles.length} file{photoFiles.length === 1 ? '' : 's'}:{' '}
                  {photoFiles.map((f) => f.name).join(', ')}
                </p>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#575049]">
                      Quote Text / Caption (for search &amp; accessibility)
                    </label>
                    <textarea
                      rows={3}
                      value={photoQuoteText}
                      onChange={(e) => setPhotoQuoteText(e.target.value)}
                      placeholder="Type the quote text shown on the image..."
                      className="w-full rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] p-2.5 text-xs text-[#1C1917]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-medium text-[#575049]">Reference (optional)</span>
                      <input
                        type="text"
                        value={photoRef}
                        onChange={(e) => setPhotoRef(e.target.value)}
                        placeholder="e.g. Psalm 46:10"
                        className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-medium text-[#575049]">Aspect Ratio</span>
                      <select
                        value={photoAspect}
                        onChange={(e) => setPhotoAspect(e.target.value as QuoteAspectRatio)}
                        className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                      >
                        {ASPECT_OPTIONS.map((a) => (
                          <option key={a} value={a}>
                            {ASPECT_RATIO_DIMENSIONS[a].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-medium text-[#575049]">Tags (comma-separated)</span>
                    <input
                      type="text"
                      value={photoTags}
                      onChange={(e) => setPhotoTags(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                    />
                  </label>

                  <div className="pt-2 border-t border-[#EAE2D3] space-y-2 text-[11px]">
                    <SliderRow label="Brightness" value={brightness} min={0.85} max={1.25} step={0.01} onChange={setBrightness} />
                    <SliderRow label="Contrast" value={contrast} min={0.85} max={1.3} step={0.01} onChange={setContrast} />
                    <SliderRow label="Saturation" value={saturation} min={0.8} max={1.25} step={0.01} onChange={setSaturation} />
                    <SliderRow label="Warm Gold Tint" value={warmGoldTint} min={0} max={0.14} step={0.01} onChange={setWarmGoldTint} />
                  </div>

                  {photoDuplicateNote && (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-[11px] text-amber-900 space-y-2">
                      <p className="font-medium">Duplicate Check: {photoDuplicateNote}</p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSavePhoto(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-900 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Save Duplicate Anyway
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy || !photoSourceUrl}
                    onClick={() => void handleSavePhoto(false)}
                    className="w-full min-h-[42px] rounded-xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-55 cursor-pointer"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>Save to Admin-Only Vault</span>
                  </button>
                  {photoNormalizedUrl && photoBlob && (
                    <button
                      type="button"
                      onClick={() => handleDownloadDataUrl(photoNormalizedUrl, 'joel-mugalya-normalized.jpg')}
                      className="w-full min-h-[36px] rounded-xl border border-[#D9D1C2] text-xs text-[#1C1917] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Normalized Preview</span>
                    </button>
                  )}
                </div>

                <div className="lg:col-span-7 rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[#6B6257] text-center">Original</p>
                    <div className="rounded-xl overflow-hidden border border-[#D9D1C2] bg-[#0B0A08] aspect-[4/5] flex items-center justify-center">
                      {photoSourceUrl ? (
                        <img src={photoSourceUrl} alt="Original preview" className="w-full h-full object-contain" />
                      ) : (
                        <span className="text-[11px] text-[#9A9080] px-4 text-center">
                          Pick an image to preview side-by-side
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[#7F5E10] text-center">Normalized (Zero Crop)</p>
                    <div className="rounded-xl overflow-hidden border border-[#D4AF37]/55 bg-[#0B0A08] aspect-[4/5] flex items-center justify-center">
                      {photoNormalizedUrl ? (
                        <img src={photoNormalizedUrl} alt="Normalized preview" className="w-full h-full object-contain" />
                      ) : (
                        <span className="text-[11px] text-[#9A9080] px-4 text-center">
                          Warm obsidian-gold frame will appear here
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TEXT-TO-CARD AUTO-DESIGNER */}
          {tab === 'text' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#9A7418]" />
                  <h3 className="font-display text-sm tracking-[0.04em] text-[#1C1917]">
                    Obsidian &amp; Gold Auto-Designer
                  </h3>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#575049]">Quote Text</span>
                  <textarea
                    rows={4}
                    value={cardQuoteText}
                    onChange={(e) => setCardQuoteText(e.target.value)}
                    className="w-full rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] p-2.5 text-xs text-[#1C1917]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#575049]">
                    Gold Highlight Words (optional — auto-detected when blank)
                  </span>
                  <input
                    type="text"
                    value={cardHighlights}
                    onChange={(e) => setCardHighlights(e.target.value)}
                    placeholder="Auto-highlights Spirit, God, Lord, Grace..."
                    className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                  />
                  {detectedKeywords.length > 0 && (
                    <span className="block text-[10.5px] text-[#7F5E10]">
                      Active gold emphasis: {detectedKeywords.join(', ')}
                    </span>
                  )}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#575049]">Author Signature</span>
                    <input
                      type="text"
                      value={cardAuthor}
                      onChange={(e) => setCardAuthor(e.target.value)}
                      className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#575049]">Scripture Ref (optional)</span>
                    <input
                      type="text"
                      value={cardRef}
                      onChange={(e) => setCardRef(e.target.value)}
                      placeholder="Joel 2:28"
                      className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                    />
                  </label>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#575049]">Aspect Ratio</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {ASPECT_OPTIONS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => setCardAspect(a)}
                        className={`min-h-[34px] rounded-lg border text-[11px] font-medium cursor-pointer ${
                          cardAspect === a
                            ? 'bg-[#1C1917] text-[#EED486] border-[#1C1917]'
                            : 'bg-[#FAF8F3] text-[#1C1917] border-[#D9D1C2]'
                        }`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#575049]">Tags</span>
                  <input
                    type="text"
                    value={cardTags}
                    onChange={(e) => setCardTags(e.target.value)}
                    className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] px-2.5 text-xs"
                  />
                </label>

                {textDuplicateNote && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-[11px] text-amber-900 space-y-2">
                    <p className="font-medium">Duplicate Check: {textDuplicateNote}</p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveTextCard(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-900 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Save Duplicate Anyway
                    </button>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveTextCard(false)}
                    className="w-full min-h-[42px] rounded-xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>Save Card to Admin-Only Vault</span>
                  </button>
                  <button
                    type="button"
                    disabled={!cardPreviewUrl}
                    onClick={() =>
                      handleDownloadDataUrl(cardPreviewUrl, `joel-mugalya-${cardAspect.replace(':', 'x')}.png`)
                    }
                    className="w-full min-h-[38px] rounded-xl border border-[#D9D1C2] text-xs font-medium text-[#1C1917] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#9A7418]" />
                    <span>Download PNG ({cardAspect})</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 flex flex-col items-center justify-center gap-2">
                <p className="text-[11px] font-medium text-[#7F5E10] text-center">
                  Live {ASPECT_RATIO_DIMENSIONS[cardAspect].label} Preview ({ASPECT_RATIO_DIMENSIONS[cardAspect].useCase})
                  {cardFitMeta?.fontSize && cardFitMeta?.lines
                    ? ` · Auto-fit ${cardFitMeta.fontSize}px / ${cardFitMeta.lines} lines`
                    : ''}
                </p>
                <div className="rounded-xl overflow-hidden border border-[#D4AF37]/60 bg-[#070705] w-full max-w-[380px] max-h-[62dvh] sm:max-h-[520px] flex items-center justify-center shadow-lg">
                  {cardPreviewUrl ? (
                    <img
                      src={cardPreviewUrl}
                      alt="Generated obsidian and gold quote card preview"
                      className="max-h-[60dvh] sm:max-h-[510px] w-full object-contain"
                    />
                  ) : (
                    <div className="p-10 text-xs text-[#BFB5A3] flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Rendering card...
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: VAULT & TRASH */}
          {tab === 'vault' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${counts.total})` },
                      { id: 'admin_only', label: `Admin Only (${counts.adminOnly})` },
                      { id: 'draft', label: `Draft (${counts.draft})` },
                      { id: 'published', label: `Published (${counts.published})` },
                      { id: 'trash', label: `Trash (${counts.trash})` },
                    ] as Array<{ id: VaultFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setVaultFilter(f.id)}
                      className={`min-h-[32px] px-3 rounded-lg text-[11px] font-medium border cursor-pointer ${
                        vaultFilter === f.id
                          ? 'bg-[#1C1917] text-[#EED486] border-[#1C1917]'
                          : 'bg-[#FFFDF8] text-[#4A443D] border-[#D9D1C2]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void fetchAllAdminQuotes().then(setQuotes)}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg border border-[#D9D1C2] bg-white text-[11px] text-[#1C1917] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#9A7418]" />
                    Sync
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-[#1C1917] text-[#EED486] text-[11px] font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON Backup
                  </button>
                </div>
              </div>

              {filteredQuotes.length === 0 ? (
                <div className="rounded-2xl bg-[#FFFDF8] border border-dashed border-[#D4AF37]/50 p-8 text-center text-xs text-[#6B6257]">
                  No quote cards in this filter yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredQuotes.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-3.5 flex flex-col gap-3"
                    >
                      <div className="flex gap-3">
                        <div className="w-20 h-28 rounded-lg overflow-hidden border border-[#D4AF37]/45 bg-[#070705] shrink-0">
                          {item.normalizedImageUrl ? (
                            <img
                              src={item.normalizedImageUrl}
                              alt={item.quoteText.slice(0, 60)}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[10px] text-[#BFB5A3] p-1 text-center">
                              No preview
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-semibold ${statusPillClass(
                                item.status
                              )}`}
                            >
                              {item.isDeleted ? 'In Trash' : statusLabel(item.status)}
                            </span>
                            <span className="text-[10px] text-[#7A7063] tabular-nums">
                              v{item.version} · {item.aspectRatio}
                            </span>
                            <span className="text-[10px] text-[#7A7063]">
                              {item.syncState === 'synced'
                                ? '· Synced'
                                : item.syncState === 'queued'
                                  ? '· Queued'
                                  : '· Local Vault'}
                            </span>
                          </div>
                          <p className="font-serif italic text-xs text-[#1C1917] line-clamp-3 leading-relaxed">
                            “{item.quoteText}”
                          </p>
                          <p className="text-[10.5px] text-[#6B6257]">
                            — {item.author}
                            {item.reference ? ` · ${item.reference}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EAE2D3]">
                        {item.isDeleted ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void restoreQuoteFromTrash(item.id).then(() => {
                                  setQuotes(loadLocalQuotesVault());
                                  flash('Quote restored from Trash.');
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EEF7F0] border border-[#166534]/25 text-[11px] font-medium text-[#166534] cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </button>
                            {confirmDeleteId === item.id ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void permanentlyDeleteQuote(item.id).then(() => {
                                    setConfirmDeleteId(null);
                                    setQuotes(loadLocalQuotesVault());
                                    flash('Quote permanently removed.');
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#991B1B] text-white text-[11px] font-medium cursor-pointer"
                              >
                                Confirm Permanent Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DC2626]/35 text-[11px] font-medium text-[#991B1B] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Delete Forever
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {item.status === 'published' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleStatus(item, 'admin_only')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#FBF3DC] text-[11px] font-medium text-[#7F5E10] cursor-pointer"
                              >
                                <EyeOff className="w-3 h-3" />
                                Set Admin Only
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleStatus(item, 'published')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#166534] text-white text-[11px] font-medium cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                Publish to Members
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedVersionId((curr) => (curr === item.id ? null : item.id))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9D1C2] text-[11px] text-[#4A443D] cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              History ({item.versions?.length || 1})
                            </button>
                            {item.version > 1 && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRevertToOriginal(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9D1C2] text-[11px] text-[#575049] hover:border-[#9A7418] cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3 text-[#9A7418]" />
                                Revert Original
                              </button>
                            )}
                            {!item.isSample && (
                              <button
                                type="button"
                                onClick={() =>
                                  void softDeleteQuote(item.id).then(() => {
                                    setQuotes(loadLocalQuotesVault());
                                    flash('Moved to Trash (recoverable anytime).');
                                  })
                                }
                                className="ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-[#9A3412] hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Trash
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {!item.isDeleted && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span className="text-[#7A7063] font-medium">Export:</span>
                          {(
                            [
                              { id: 'poster', label: 'Poster 2:3' },
                              { id: 'feed', label: 'Feed 4:5' },
                              { id: 'story', label: 'Story 9:16' },
                              { id: 'wallpaper', label: 'Wallpaper' },
                            ] as Array<{ id: QuoteExportPreset; label: string }>
                          ).map((preset) => {
                            const key = `${item.id}:${preset.id}`;
                            const isExporting = exportingPresetKey === key;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                disabled={Boolean(exportingPresetKey)}
                                onClick={() => void handleExportPreset(item, preset.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DFD6C5] bg-[#F8F3E9] hover:border-[#9A7418] text-[#4A443D] cursor-pointer disabled:opacity-55"
                              >
                                {isExporting ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3 text-[#9A7418]" />
                                )}
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {expandedVersionId === item.id && (
                        <div className="rounded-xl bg-[#F3EFE6] border border-[#DFD6C5] p-2.5 space-y-1.5 text-[10.5px]">
                          {(item.versions || []).length === 0 ? (
                            <p className="text-[#6B6257]">No snapshot log yet.</p>
                          ) : (
                            item.versions.map((v) => (
                              <div key={`${v.versionId}-${v.savedAtIso}`} className="flex justify-between gap-2">
                                <span className="text-[#1C1917]">
                                  <strong>v{v.version}</strong> ({statusLabel(v.status)}) — {v.changeNote}
                                </span>
                                <span className="text-[#7A7063] shrink-0">
                                  {v.savedAtIso.slice(0, 10)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
}) {
  return (
    <label className="block space-y-0.5">
      <div className="flex justify-between text-[#575049]">
        <span>{label}</span>
        <span className="tabular-nums font-medium text-[#1C1917]">{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#D4AF37] cursor-pointer"
      />
    </label>
  );
}
