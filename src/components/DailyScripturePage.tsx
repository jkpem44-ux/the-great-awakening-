import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  HeartHandshake,
  ImageDown,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  Share2,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { AudioNarrationBar } from './AudioNarrationBar';
import { BackgroundAudioPill } from './BackgroundAudioPill';
import { StudyTipBanner } from './StudyTipBanner';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { getDailyScriptureForOffset } from '../data/dailyVerses';
import {
  BIBLE_VERSIONS as READER_VERSIONS,
  DEFAULT_BIBLE_VERSION_ID,
  getBibleVersion,
} from '../data/bibleVersions';
import { parseScriptureReference } from '../data/kjvBooks';
import {
  fetchBibleChapter,
  fetchPassageForReference,
  type BibleChapterData,
} from '../utils/bibleService';
import {
  BIBLE_OFFLINE_UPDATED_EVENT,
  getOfflineLibraryStats,
} from '../utils/bibleOfflineDb';
import {
  loadBibleLocalUiPrefs,
  saveBibleLocalUiPrefs,
} from '../utils/bibleStudyStorage';
import { useOverlayHistoryStep } from '../utils/backNavigation';
import {
  downloadScriptureImage,
  renderScriptureCardBlob,
  shareOrDownloadScriptureImage,
} from '../utils/renderScriptureImage';
import {
  pauseNaturalSpeech,
  preloadBibleVoices,
  resumeNaturalSpeech,
  speakNaturalText,
  stopNaturalSpeech,
} from '../utils/bibleVoice';
import { recordFellowshipActivity } from '../utils/fellowshipStreak';
import { rescheduleStreakReminder } from '../utils/fellowshipNotifications';
import {
  buildVerseDeepLinkUrl,
  getPublicSiteBaseUrl,
  WEEKLY_BACKDROPS,
} from '../data/scriptureDesigns';
import { copyTextWithFallback, isMobileOrNativeDevice } from '../utils/deviceAndClipboard';
import { loadUserPreferences, subscribeUserPreferences } from '../utils/userPreferences';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';

interface DailyScripturePageProps {
  isAdmin: boolean;
  onBack: () => void;
  onOpenPrayerRequest: () => void;
  onOpenBible?: (ref: string) => void;
}

export function DailyScripturePage({
  isAdmin,
  onBack,
  onOpenPrayerRequest,
  onOpenBible,
}: DailyScripturePageProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [adminOffset, setAdminOffset] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [captionCopied, setCaptionCopied] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const [iosPreview, setIosPreview] = useState<{ url: string; filename: string } | null>(null);

  // Sync preferred Bible version two-way with the Bible Reader (defaults to KJV)
  const [selectedVersionId, setSelectedVersionId] = useState<string>(() => {
    const saved = loadBibleLocalUiPrefs().preferredVersion || DEFAULT_BIBLE_VERSION_ID;
    return getBibleVersion(saved).id;
  });
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionFilter, setVersionFilter] = useState('');
  const [offlineVersionIds, setOfflineVersionIds] = useState<Set<string>>(() => new Set());
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [chapterModalData, setChapterModalData] = useState<BibleChapterData | null>(null);
  const [chapterModalLoading, setChapterModalLoading] = useState(false);
  const [chapterModalError, setChapterModalError] = useState<string | null>(null);
  const [translatedVerse, setTranslatedVerse] = useState<{
    key: string;
    text: string;
    resolvedVersion: string;
    isFallbackToKjv: boolean;
  } | null>(null);
  const [loadingVersionText, setLoadingVersionText] = useState(false);

  // Clean full-screen image lightbox (rendered PNG without any share icons covering it)
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxBusy, setLightboxBusy] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const lightboxReqIdRef = useRef(0);
  const isMobileDevice = useMemo(() => isMobileOrNativeDevice(), []);
  const saveButtonLabel = isMobileDevice ? 'Save to Phone' : 'Save to Computer';
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioBarOpen, setAudioBarOpen] = useState(false);
  const [narrationEnabled, setNarrationEnabled] = useState<boolean>(
    () => loadUserPreferences().narrationEnabled
  );
  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const selectedVersion = useMemo(
    () => getBibleVersion(selectedVersionId),
    [selectedVersionId]
  );

  // Stay synced if changed in another tab or in App Settings
  useEffect(() => {
    const syncVersion = () => {
      setSelectedVersionId(
        getBibleVersion(loadBibleLocalUiPrefs().preferredVersion || DEFAULT_BIBLE_VERSION_ID).id
      );
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ga_bible_ui_prefs_v2') syncVersion();
    };
    const unsubPrefs = subscribeUserPreferences((p) => {
      setNarrationEnabled(p.narrationEnabled);
      if (!p.narrationEnabled) {
        stopNaturalSpeech();
        setIsSpeaking(false);
        setIsPaused(false);
        setAudioBarOpen(false);
      }
    });
    window.addEventListener('storage', onStorage);
    window.addEventListener('ga-bible-prefs-sync', syncVersion);
    return () => {
      unsubPrefs();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('ga-bible-prefs-sync', syncVersion);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (iosPreview?.url) {
        URL.revokeObjectURL(iosPreview.url);
      }
    };
  }, [iosPreview]);

  useEffect(() => {
    return () => {
      if (lightboxUrl) {
        URL.revokeObjectURL(lightboxUrl);
      }
    };
  }, [lightboxUrl]);

  useEffect(() => {
    const refreshOfflineVersions = () => {
      void getOfflineLibraryStats()
        .then((stats) => {
          setOfflineVersionIds(new Set(stats.downloadedVersionIds));
        })
        .catch(() => {
          // non-fatal
        });
    };
    refreshOfflineVersions();
    window.addEventListener(BIBLE_OFFLINE_UPDATED_EVENT, refreshOfflineVersions);
    return () => {
      window.removeEventListener(BIBLE_OFFLINE_UPDATED_EVENT, refreshOfflineVersions);
    };
  }, [versionModalOpen]);

  useOverlayHistoryStep(Boolean(iosPreview));
  useOverlayHistoryStep(versionModalOpen);
  useOverlayHistoryStep(chapterModalOpen);
  useOverlayHistoryStep(lightboxOpen);

  // Lock scroll & close overlays with Escape key or Android Back
  useEffect(() => {
    if (!lightboxOpen && !versionModalOpen && !chapterModalOpen && !iosPreview) return;
    const releaseLock = acquireBodyScrollLock();
    const closeTopmost = () => {
      if (iosPreview) {
        setIosPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return null;
        });
      } else if (versionModalOpen) {
        setVersionModalOpen(false);
      } else if (chapterModalOpen) {
        setChapterModalOpen(false);
      } else if (lightboxOpen) {
        lightboxReqIdRef.current += 1;
        setLightboxOpen(false);
        setLightboxBusy(false);
        setLightboxUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') closeTopmost();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      closeTopmost();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [lightboxOpen, versionModalOpen, chapterModalOpen, iosPreview]);

  // Automatically refresh if the page stays open past midnight (Africa/Kampala)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Immediately reset to today if user is not an admin (e.g. signs out)
  useEffect(() => {
    if (!isAdmin && adminOffset !== 0) {
      setAdminOffset(0);
    }
  }, [isAdmin, adminOffset]);

  const effectiveOffset = isAdmin ? Math.min(0, adminOffset) : 0;

  useEffect(() => {
    preloadBibleVoices();
    if (effectiveOffset === 0) {
      recordFellowshipActivity('scripture');
      void rescheduleStreakReminder();
    }
  }, [effectiveOffset]);

  useEffect(() => {
    if (!speechSupported) return;
    stopNaturalSpeech();
    setIsSpeaking(false);
    setIsPaused(false);
    return () => {
      stopNaturalSpeech();
    };
  }, [speechSupported, effectiveOffset, selectedVersionId]);

  const { verse, formattedDate, weekday } = useMemo(
    () => getDailyScriptureForOffset(now, effectiveOffset),
    [now, effectiveOffset]
  );

  // Daily Scripture always uses the locked image provided for that specific day.
  const backdrop = WEEKLY_BACKDROPS[weekday] ?? WEEKLY_BACKDROPS[0];

  // Fetch today's Daily Scripture in the user's chosen Bible translation
  const translationKey = `${selectedVersion.id}|${verse.ref}`;
  useEffect(() => {
    if (selectedVersion.id === 'KJV') {
      setTranslatedVerse(null);
      setLoadingVersionText(false);
      return;
    }

    const parsed = parseScriptureReference(verse.ref);
    if (!parsed) {
      setTranslatedVerse(null);
      setLoadingVersionText(false);
      return;
    }

    let cancelled = false;
    setLoadingVersionText(true);
    void fetchPassageForReference(
      selectedVersion.id,
      parsed.book,
      parsed.chapter,
      parsed.verse ?? 1,
      parsed.endVerse
    )
      .then((res) => {
        if (cancelled) return;
        if (res && res.text.trim()) {
          setTranslatedVerse({
            key: translationKey,
            text: res.text.trim(),
            resolvedVersion: res.resolvedVersion,
            isFallbackToKjv: res.isFallbackToKjv,
          });
        } else {
          setTranslatedVerse(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVersionText(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedVersion.id, verse.ref, translationKey]);

  const activeTranslation =
    selectedVersion.id !== 'KJV' && translatedVerse?.key === translationKey
      ? translatedVerse
      : null;
  const displayText = activeTranslation ? activeTranslation.text : verse.text;
  const displayVersionLabel = activeTranslation
    ? activeTranslation.resolvedVersion
    : 'KJV';
  const showFallbackNotice = Boolean(activeTranslation?.isFallbackToKjv);

  const verseForImage = useMemo(
    () => ({ ...verse, text: displayText }),
    [verse, displayText]
  );

  const imageHeaderMeta = useMemo(
    () => `${formattedDate}  ·  ${verse.theme.toUpperCase()}  ·  ${displayVersionLabel}`,
    [formattedDate, verse.theme, displayVersionLabel]
  );

  // Always advertise our official public website link + direct verse link
  const homeUrl = useMemo(() => getPublicSiteBaseUrl(), []);
  const verseUrl = useMemo(
    () => buildVerseDeepLinkUrl(homeUrl, verse.ref),
    [homeUrl, verse.ref]
  );
  const dailyPageUrl = `${homeUrl}#daily-scripture`;

  const shareText = useMemo(
    () =>
      `Daily Scripture (${formattedDate}) — ${FELLOWSHIP_META.fullTitle}\n\n"${displayText}"\n— ${verse.ref} (${displayVersionLabel})\n\nRead this verse directly:\n${verseUrl}\nDaily Scripture: ${dailyPageUrl}`,
    [formattedDate, displayText, verse.ref, displayVersionLabel, verseUrl, dailyPageUrl]
  );

  const shortShareText = useMemo(
    () =>
      `"${displayText}" — ${verse.ref} (${displayVersionLabel})\n\n${FELLOWSHIP_META.fullTitle}`,
    [displayText, verse.ref, displayVersionLabel]
  );

  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    [shareText]
  );

  const facebookHref = useMemo(
    () =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
        verseUrl
      )}&quote=${encodeURIComponent(shortShareText)}`,
    [verseUrl, shortShareText]
  );

  const xHref = useMemo(
    () =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        shortShareText
      )}&url=${encodeURIComponent(verseUrl)}`,
    [shortShareText, verseUrl]
  );

  const telegramHref = useMemo(
    () =>
      `https://t.me/share/url?url=${encodeURIComponent(
        verseUrl
      )}&text=${encodeURIComponent(shortShareText)}`,
    [verseUrl, shortShareText]
  );

  const featuredVersions = useMemo(
    () =>
      ['KJV', 'BSB', 'WEB', 'ASV', 'NET', 'LEB']
        .map((id) => getBibleVersion(id)),
    []
  );

  const handleSelectVersion = (versionId: string) => {
    const nextVersion = getBibleVersion(versionId);
    setSelectedVersionId(nextVersion.id);
    const currentPrefs = loadBibleLocalUiPrefs();
    saveBibleLocalUiPrefs({ ...currentPrefs, preferredVersion: nextVersion.id });
    setVersionModalOpen(false);
  };

  const handleOpenInPageChapter = async (verId = selectedVersion.id) => {
    const parsed = parseScriptureReference(verse.ref);
    if (!parsed) return;
    setChapterModalOpen(true);
    setChapterModalLoading(true);
    setChapterModalError(null);
    try {
      const data = await fetchBibleChapter(verId, parsed.book, parsed.chapter);
      setChapterModalData(data);
    } catch (err) {
      setChapterModalData(null);
      setChapterModalError(
        err instanceof Error ? err.message : 'Could not load this chapter right now.'
      );
    } finally {
      setChapterModalLoading(false);
    }
  };

  const handleCopy = async (forCaption = false) => {
    const ok = await copyTextWithFallback(shareText);
    if (!ok) return;
    if (forCaption) {
      setCaptionCopied(true);
      setImageFeedback('Copied! Paste into TikTok, Instagram, or any app.');
      window.setTimeout(() => setCaptionCopied(false), 2400);
      window.setTimeout(() => setImageFeedback(null), 3200);
    } else {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Daily Scripture — ${verse.ref} (${displayVersionLabel}) | ${FELLOWSHIP_META.shortTitle}`,
          text: shareText,
          url: verseUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    await handleCopy(true);
  };

  const handleShareAsImage = async () => {
    if (imageBusy) return;
    setImageBusy(true);
    setImageFeedback(null);
    try {
      const outcome = await shareOrDownloadScriptureImage({
        verse: verseForImage,
        formattedDate,
        dayName: backdrop.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: imageHeaderMeta,
        versionLabel: displayVersionLabel,
        backgroundImageUrl: backdrop.image,
        isEmblemSanctuary: backdrop.isEmblemSanctuary,
      });
      if (outcome === 'downloaded') {
        setImageFeedback('Image saved — upload to TikTok, Instagram, or any app');
      } else {
        setImageFeedback('Image ready to share to any app');
      }
      window.setTimeout(() => setImageFeedback(null), 3200);
    } catch {
      setImageFeedback('Could not prepare image. Please try again.');
      window.setTimeout(() => setImageFeedback(null), 3500);
    } finally {
      setImageBusy(false);
    }
  };

  const handleSaveToPhone = async () => {
    if (saveBusy || imageBusy) return;
    setSaveBusy(true);
    setImageFeedback(null);
    try {
      const result = await downloadScriptureImage({
        verse: verseForImage,
        formattedDate,
        dayName: backdrop.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: imageHeaderMeta,
        versionLabel: displayVersionLabel,
        backgroundImageUrl: backdrop.image,
        isEmblemSanctuary: backdrop.isEmblemSanctuary,
      });
      if (result.mode === 'preview' && result.url) {
        setIosPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return { url: result.url!, filename: result.filename };
        });
      } else {
        setImageFeedback(
          isMobileDevice ? 'Saved to your phone Gallery / Downloads' : 'Saved to your Downloads folder'
        );
        window.setTimeout(() => setImageFeedback(null), 3200);
      }
    } catch {
      setImageFeedback('Could not save image. Please try again.');
      window.setTimeout(() => setImageFeedback(null), 3500);
    } finally {
      setSaveBusy(false);
    }
  };

  const handleOpenLightbox = async () => {
    const reqId = ++lightboxReqIdRef.current;
    setLightboxOpen(true);
    setLightboxBusy(true);
    try {
      const { blob } = await renderScriptureCardBlob({
        verse: verseForImage,
        formattedDate,
        dayName: backdrop.dayName,
        siteUrl: homeUrl,
        shareUrl: verseUrl,
        headerMeta: imageHeaderMeta,
        versionLabel: displayVersionLabel,
        backgroundImageUrl: backdrop.image,
        isEmblemSanctuary: backdrop.isEmblemSanctuary,
      });
      if (lightboxReqIdRef.current !== reqId) return;
      const nextUrl = URL.createObjectURL(blob);
      setLightboxUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch {
      if (lightboxReqIdRef.current !== reqId) return;
      setLightboxOpen(false);
      setImageFeedback('Could not open full-screen image. Please try again.');
      window.setTimeout(() => setImageFeedback(null), 3200);
    } finally {
      if (lightboxReqIdRef.current === reqId) {
        setLightboxBusy(false);
      }
    }
  };

  const closeLightbox = () => {
    lightboxReqIdRef.current += 1;
    setLightboxOpen(false);
    setLightboxBusy(false);
    setLightboxUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleCardKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void handleOpenLightbox();
    }
  };

  const closeIosPreview = () => {
    setIosPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C1917] flex flex-col">
      {/* Sanctuary top navigation bar */}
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

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BackgroundAudioPill compact tone="dark" />
            {onOpenBible && (
              <button
                type="button"
                onClick={() => onOpenBible(verse.ref)}
                title="Open Bible"
                aria-label="Open Bible"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[#D4AF37]/50 bg-[#18150F] text-[#EED486] hover:border-[#EED486] hover:text-white text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Bible</span>
              </button>
            )}
            <span className="inline-flex items-center gap-2 font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase min-w-0">
              <span className="w-7 h-7 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#070705] shrink-0 block">
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                  alt={`${FELLOWSHIP_META.fullTitle} logo`}
                  className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
                />
              </span>
              <span className="hidden sm:inline truncate">{FELLOWSHIP_META.shortTitle}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 py-10 sm:py-14 md:py-16 px-4 sm:px-6 md:px-10">
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Today-only header label (+ admin-only past-day viewer, never future) */}
          <div className="text-center space-y-1.5">
            <p className="text-xs tracking-[0.16em] uppercase text-[#7F5E10]">
              {effectiveOffset === 0 ? 'Today’s Word' : 'Past Reading (Admin Only)'} · {formattedDate}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl md:text-4xl tracking-[0.04em] text-[#1C1917]">
              Daily Scripture
            </h1>
            <p className="text-xs sm:text-sm text-[#6B6257]">
              A new Scripture is revealed each morning at midnight (EAT).
            </p>

            {/* Compact Bible version selector (synced with Bible Reader) */}
            <div className="pt-2.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setVersionModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-1.5 text-xs tracking-[0.06em] border border-[#D4AF37]/60 bg-white text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#7F5E10]" />
                <span className="font-medium">{displayVersionLabel}</span>
                <span className="text-[#8B8174]">· Change Version</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#8B8174]" />
              </button>
              {speechSupported && narrationEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeaking) {
                      stopNaturalSpeech();
                      setIsSpeaking(false);
                      setIsPaused(false);
                      return;
                    }
                    setAudioBarOpen(true);
                    speakNaturalText(`Daily Scripture, ${verse.ref}. ${displayText}`, {
                      onStart: () => {
                        setIsSpeaking(true);
                        setIsPaused(false);
                      },
                      onPause: () => setIsPaused(true),
                      onResume: () => setIsPaused(false),
                      onEnd: () => {
                        setIsSpeaking(false);
                        setIsPaused(false);
                      },
                      onError: () => {
                        setIsSpeaking(false);
                        setIsPaused(false);
                      },
                    });
                  }}
                  aria-pressed={isSpeaking}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs tracking-[0.06em] border transition-colors cursor-pointer ${
                    isSpeaking
                      ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                      : 'border-[#D4AF37]/60 bg-white text-[#7F5E10] hover:border-[#7F5E10]'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen</span>
                    </>
                  )}
                </button>
              )}
              {loadingVersionText && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#7F5E10]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Loading {selectedVersion.shortName}...
                </span>
              )}
            </div>

            {speechSupported && narrationEnabled && audioBarOpen && (
              <div className="max-w-xl mx-auto pt-3 text-left">
                <AudioNarrationBar
                  title={`Daily Scripture · ${verse.ref}`}
                  isPlaying={isSpeaking}
                  isPaused={isPaused}
                  onPlayOrResume={() => {
                    if (isSpeaking && isPaused) {
                      resumeNaturalSpeech();
                      return;
                    }
                    speakNaturalText(`Daily Scripture, ${verse.ref}. ${displayText}`, {
                      onStart: () => {
                        setIsSpeaking(true);
                        setIsPaused(false);
                      },
                      onPause: () => setIsPaused(true),
                      onResume: () => setIsPaused(false),
                      onEnd: () => {
                        setIsSpeaking(false);
                        setIsPaused(false);
                      },
                      onError: () => {
                        setIsSpeaking(false);
                        setIsPaused(false);
                      },
                    });
                  }}
                  onPause={() => pauseNaturalSpeech()}
                  onStop={() => {
                    stopNaturalSpeech();
                    setIsSpeaking(false);
                    setIsPaused(false);
                  }}
                  onVoiceOrRateChanged={() => {
                    if (isSpeaking && !isPaused) {
                      speakNaturalText(`Daily Scripture, ${verse.ref}. ${displayText}`, {
                        onStart: () => {
                          setIsSpeaking(true);
                          setIsPaused(false);
                        },
                        onPause: () => setIsPaused(true),
                        onResume: () => setIsPaused(false),
                        onEnd: () => {
                          setIsSpeaking(false);
                          setIsPaused(false);
                        },
                        onError: () => {
                          setIsSpeaking(false);
                          setIsPaused(false);
                        },
                      });
                    }
                  }}
                />
              </div>
            )}

            <div className="max-w-xl mx-auto pt-2 text-left">
              <StudyTipBanner
                tipId="daily_scripture_share"
                title="Daily Devotion Tip"
                text="Tap Listen for spoken narration with optional gentle instrumental music, or tap the artwork card to view and save it cleanly."
              />
            </div>

            {showFallbackNotice && (
              <p className="text-[11px] text-[#7F5E10] pt-1">
                Showing KJV because {selectedVersion.shortName} contains the{' '}
                {selectedVersion.testamentScope === 'NT' ? 'New Testament' : 'Old Testament'} only.
              </p>
            )}

            {isAdmin && (
              <div className="pt-3 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAdminOffset((prev) => Math.min(0, prev - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs tracking-[0.04em] border border-[#D9D1C2] bg-white text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous Day
                </button>

                <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.1em] text-[#7F5E10] px-2">
                  <Lock className="w-3 h-3" />
                  Admin Past View
                </span>

                {effectiveOffset < 0 && (
                  <button
                    type="button"
                    onClick={() => setAdminOffset((prev) => Math.min(0, prev + 1))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs tracking-[0.04em] border border-[#D9D1C2] bg-white text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
                  >
                    {effectiveOffset === -1 ? 'Back to Today' : 'Newer Day'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {effectiveOffset < -1 && (
                  <button
                    type="button"
                    onClick={() => setAdminOffset(0)}
                    className="text-xs underline text-[#7F5E10] hover:text-[#1C1917] px-1 cursor-pointer"
                  >
                    Today
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Pure Daily Scripture artwork card — tap anywhere on it to view full screen without icons */}
          <div className="space-y-2.5">
            <article
              role="button"
              tabIndex={0}
              onClick={() => void handleOpenLightbox()}
              onKeyDown={handleCardKeyDown}
              aria-label={`View ${verse.ref} daily scripture image full screen`}
              className="group relative overflow-hidden border border-[#D4AF37]/45 bg-[#070705] text-[#FAF5E9] shadow-[0_24px_60px_rgba(7,7,5,0.28)] min-h-[410px] sm:min-h-[460px] flex flex-col justify-between cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
            >
              {/* Rotating weekly background layer (locked for each day) */}
              {backdrop.isEmblemSanctuary ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#050504] flex items-center justify-center overflow-hidden"
                >
                  <div
                    className="absolute inset-0 opacity-75"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 48%, rgba(212,175,55,0.28) 0%, rgba(127,94,16,0.12) 32%, rgba(7,7,5,0.92) 68%, #050504 100%)',
                    }}
                  />
                  <img
                    src={FELLOWSHIP_META.emblemImage}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-[72%] max-w-[460px] h-auto object-contain opacity-[0.18] select-none mix-blend-lighten"
                  />
                </div>
              ) : (
                <img
                  src={backdrop.image}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center select-none transition-transform duration-700 group-hover:scale-[1.015]"
                />
              )}

              {/* Readability scrim */}
              <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${backdrop.scrimClass}`} />

              {/* Subtle inner gold hairline frame */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-3 sm:inset-4 border border-[#D4AF37]/25"
              />

              {/* Top brand emblem crest */}
              <div className="relative z-10 pt-8 sm:pt-10 px-6 flex flex-col items-center text-center">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border border-[#D4AF37]/50 bg-[#050504]/85 p-1 overflow-hidden flex items-center justify-center shadow-lg">
                  <img
                    src={FELLOWSHIP_META.emblemImage}
                    alt="The Great Awakening Fellowship crest"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain rounded-full"
                  />
                </div>
                <p className="mt-3 text-[11px] tracking-[0.2em] uppercase text-[#EED486]">
                  {FELLOWSHIP_META.fullTitle}
                </p>
                <p className="mt-1 text-[11px] tracking-[0.14em] uppercase text-[#CFC7B6]/90">
                  {verse.theme} · {displayVersionLabel}
                </p>
              </div>

              {/* Center Scripture quote */}
              <div className="relative z-10 px-7 sm:px-14 md:px-20 py-8 sm:py-10 text-center">
                <blockquote className="font-serif text-[1.35rem] sm:text-[1.75rem] md:text-[2rem] italic leading-[1.58] text-[#FAF5E9] max-w-2xl mx-auto [text-shadow:0_2px_18px_rgba(0,0,0,0.72)]">
                  “{displayText}”
                </blockquote>

                <div className="mt-7 flex items-center justify-center gap-3">
                  <span aria-hidden="true" className="h-px w-8 bg-[#D4AF37]/55" />
                  <p className="font-display text-sm sm:text-base tracking-[0.16em] uppercase text-[#EED486]">
                    {verse.ref}
                  </p>
                  <span aria-hidden="true" className="h-px w-8 bg-[#D4AF37]/55" />
                </div>
              </div>

              {/* Clean bottom footer label (no share buttons covering the picture!) */}
              <div className="relative z-10 pb-8 sm:pb-10 px-6 text-center">
                <p className="text-[11px] tracking-[0.12em] uppercase text-[#CFC7B6]/75">
                  {backdrop.label} · Arise · Revive · Impact
                </p>
              </div>
            </article>

            <p className="text-center text-[11px] tracking-[0.06em] text-[#6B6257]">
              Tap the picture above to view it cleanly full screen without any buttons or icons.
            </p>
          </div>

          {/* Share to ANY platform — neatly below the artwork card */}
          <section className="bg-white border border-[#D9D1C2] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs tracking-[0.08em] uppercase bg-[#D4AF37] text-[#0A0907] font-medium hover:bg-[#EED486] transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share to Any App
              </button>

              <button
                type="button"
                onClick={() => void handleShareAsImage()}
                disabled={imageBusy || saveBusy}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs tracking-[0.08em] uppercase bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-65"
              >
                {imageBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#EED486]" />
                ) : (
                  <ImageDown className="w-3.5 h-3.5 text-[#EED486]" />
                )}
                {imageBusy ? 'Creating Image...' : 'Share as Image'}
              </button>

              <button
                type="button"
                onClick={() => void handleSaveToPhone()}
                disabled={saveBusy || imageBusy}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs tracking-[0.08em] uppercase border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors cursor-pointer disabled:opacity-65"
              >
                {saveBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {saveBusy ? 'Saving...' : saveButtonLabel}
              </button>

              <button
                type="button"
                onClick={() => void handleCopy(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs tracking-[0.08em] uppercase border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#7F5E10]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Verse'}
              </button>
            </div>

            {/* Direct social platform quick-share strip */}
            <div className="pt-3 border-t border-[#E4DDD0] space-y-2.5">
              <p className="text-center text-[11px] uppercase tracking-[0.12em] text-[#6B6257]">
                Or share directly on
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#7F5E10]" />
                  WhatsApp
                </a>

                <a
                  href={facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#7F5E10]" />
                  Facebook
                </a>

                <a
                  href={xHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#7F5E10]" />
                  X (Twitter)
                </a>

                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors"
                >
                  <Send className="w-3.5 h-3.5 text-[#7F5E10]" />
                  Telegram
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopy(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs border border-[#D9D1C2] bg-[#FAF8F3] text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors cursor-pointer"
                >
                  {captionCopied ? (
                    <Check className="w-3.5 h-3.5 text-[#7F5E10]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#7F5E10]" />
                  )}
                  {captionCopied ? 'Copied for Caption' : 'Copy for TikTok / IG'}
                </button>
              </div>
              <p className="text-center text-[11px] text-[#6B6257]">
                On your phone, <span className="font-medium text-[#1C1917]">Share to Any App</span> or{' '}
                <span className="font-medium text-[#1C1917]">Share as Image</span> opens TikTok,
                Instagram, Facebook, X, WhatsApp, and every other app you have installed.
              </p>
            </div>

            {imageFeedback && (
              <p role="status" className="text-center text-xs font-medium text-[#7F5E10]">
                {imageFeedback}
              </p>
            )}
          </section>

          {/* Read in another Bible translation (100% built-in, zero external redirects) */}
          <section className="bg-[#F3EFE6] border border-[#D9D1C2] p-6 sm:p-8">
            <div className="text-center max-w-xl mx-auto">
              <p className="text-xs tracking-[0.14em] uppercase text-[#7F5E10]">
                Compare Translations
              </p>
              <h2 className="mt-2 font-display text-xl sm:text-2xl tracking-[0.03em] text-[#1C1917]">
                Read {verse.ref} in Your Preferred Version
              </h2>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#575049]">
                Switch right here between {READER_VERSIONS.length} built-in Bible translations or
                read the full chapter inside {FELLOWSHIP_META.shortTitle}.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                {onOpenBible ? (
                  <button
                    type="button"
                    onClick={() => onOpenBible(verse.ref)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#EED486]" />
                    Read {verse.ref} in Bible
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleOpenInPageChapter()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] font-medium bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#EED486]" />
                    Read Full Chapter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setVersionModalOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-[0.06em] border border-[#D9D1C2] bg-white text-[#1C1917] hover:border-[#7F5E10] hover:text-[#7F5E10] transition-colors cursor-pointer"
                >
                  All {READER_VERSIONS.length} Translations ({displayVersionLabel})
                </button>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {featuredVersions.map((ver) => {
                const isActive = ver.id === selectedVersion.id;
                const isSavedOffline = offlineVersionIds.has(ver.id);
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      handleSelectVersion(ver.id);
                      if (chapterModalOpen) {
                        void handleOpenInPageChapter(ver.id);
                      } else {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    className={`group text-left border px-4 py-3.5 flex items-center justify-between gap-2 transition-colors cursor-pointer touch-manipulation ${
                      isActive
                        ? 'bg-[#FFFDF7] border-[#7F5E10] ring-1 ring-[#D4AF37]/50'
                        : 'bg-white border-[#D9D1C2] hover:border-[#7F5E10]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm tracking-[0.08em] text-[#1C1917] group-hover:text-[#7F5E10] transition-colors">
                          {ver.shortName}
                        </span>
                        {isSavedOffline && (
                          <span className="text-[9px] uppercase tracking-[0.08em] px-1.5 py-0.5 bg-[#F3EFE6] text-[#7F5E10]">
                            Offline
                          </span>
                        )}
                      </div>
                      <span className="block mt-0.5 text-[11px] text-[#6B6257] truncate">
                        {ver.name}
                      </span>
                    </div>
                    {isActive && <Check className="w-3.5 h-3.5 text-[#7F5E10] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Quiet invitation to share a private prayer request */}
          <section className="bg-[#0B0A08] text-[#FAF5E9] border border-[#D4AF37]/30 p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 text-xs tracking-[0.14em] uppercase text-[#D4AF37]">
                <HeartHandshake className="w-4 h-4" />
                <span>Need Prayer?</span>
              </div>
              <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-[#CFC7B6] max-w-lg">
                If you are carrying a burden today, share a confidential prayer request. Only our
                fellowship admins can see and read it.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPrayerRequest}
              className="px-6 py-3 text-xs sm:text-sm font-medium tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Submit Prayer Request
            </button>
          </section>
        </div>
      </main>

      {/* Quiet footer */}
      <footer className="bg-[#070705] text-[#9E9484] border-t border-white/10 py-8 px-6 text-center text-xs">
        <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
          {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
        </p>
        <p className="mt-1">
          {FELLOWSHIP_META.leader} · {FELLOWSHIP_META.leaderPhone}
        </p>
      </footer>

      {/* Pure Full-Screen Image Lightbox — NO WhatsApp, Share, or Copy icons over the picture */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${verse.ref} full-screen scripture image`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeLightbox();
          }}
          className="fixed inset-0 z-50 bg-[#040403]/95 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
        >
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close full-screen image"
            className="fixed top-4 right-4 z-10 w-10 h-10 rounded-full bg-black/60 border border-white/25 text-white hover:border-[#D4AF37] hover:text-[#EED486] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {lightboxBusy || !lightboxUrl ? (
            <div className="flex flex-col items-center gap-3 text-[#EED486]">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs tracking-[0.12em] uppercase">Opening image...</p>
            </div>
          ) : (
            <img
              src={lightboxUrl}
              alt={`${verse.ref} (${displayVersionLabel}) daily scripture`}
              className="max-h-[90dvh] max-w-[94vw] w-auto h-auto object-contain shadow-2xl select-none"
            />
          )}
        </div>
      )}

      {/* Bible Version Picker Modal (syncs directly with Bible Reader) */}
      {versionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose Bible translation"
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setVersionModalOpen(false);
              setVersionFilter('');
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[85dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm tracking-[0.12em] uppercase text-[#EED486]">
                  Bible Translations ({READER_VERSIONS.length})
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  Applies to both Daily Scripture and the Bible Reader
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVersionModalOpen(false);
                  setVersionFilter('');
                }}
                aria-label="Close translations"
                className="text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-2.5 bg-white border-b border-[#E4DDD0]">
              <input
                type="text"
                value={versionFilter}
                onChange={(e) => setVersionFilter(e.target.value)}
                placeholder="Filter translations (e.g. KJV, NET, Webster, Darby)..."
                aria-label="Filter Bible translations"
                className="w-full px-3 py-2 text-base sm:text-xs bg-[#FAF8F3] border border-[#D9D1C2] focus:outline-none focus:border-[#7F5E10]"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#E4DDD0]">
              {READER_VERSIONS.filter((v) => {
                const q = versionFilter.trim().toLowerCase();
                if (!q) return true;
                return `${v.shortName} ${v.name} ${v.styleNote}`.toLowerCase().includes(q);
              }).map((v) => {
                const active = v.id === selectedVersion.id;
                const isSavedOffline = offlineVersionIds.has(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      handleSelectVersion(v.id);
                      setVersionFilter('');
                      if (chapterModalOpen) {
                        void handleOpenInPageChapter(v.id);
                      }
                    }}
                    className={`w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer touch-manipulation ${
                      active ? 'bg-[#F3EFE6]' : 'bg-white hover:bg-[#FAF8F3]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1C1917]">
                        <span className="font-display text-[#7F5E10] mr-2">{v.shortName}</span>
                        {v.name}
                        {isSavedOffline && (
                          <span className="ml-2 text-[10px] uppercase tracking-[0.06em] px-1.5 py-0.5 bg-[#EAE2D1] text-[#7F5E10]">
                            Offline
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B6257]">
                        {v.styleNote}
                        {v.testamentScope === 'OT'
                          ? ' · Old Testament'
                          : v.testamentScope === 'NT'
                            ? ' · New Testament'
                            : ''}
                      </p>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#7F5E10] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* In-Page Chapter Reader Modal (for web visitors — zero external redirects) */}
      {chapterModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${verse.ref} full chapter`}
          className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setChapterModalOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[86dvh] flex flex-col bg-[#FAF8F3] text-[#1C1917] border border-[#D4AF37]/50">
            <div className="bg-[#070705] text-[#FAF5E9] px-5 py-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-sm tracking-[0.12em] uppercase text-[#EED486] truncate">
                  {chapterModalData
                    ? `${chapterModalData.book} ${chapterModalData.chapter} (${chapterModalData.versionId})`
                    : verse.ref}
                </h2>
                <p className="text-[11px] text-[#A99F8D]">
                  Highlighting {verse.ref}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setVersionModalOpen(true)}
                  className="px-2.5 py-1 text-[11px] border border-[#D4AF37]/45 text-[#EED486] hover:border-white cursor-pointer"
                >
                  {selectedVersion.shortName}
                </button>
                <button
                  type="button"
                  onClick={() => setChapterModalOpen(false)}
                  aria-label="Close chapter viewer"
                  className="text-[#CFC7B6] hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-2.5">
              {chapterModalLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#6B6257]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#7F5E10]" />
                  <span>Loading chapter...</span>
                </div>
              ) : chapterModalError ? (
                <div className="p-4 border border-[#9A3412]/40 bg-[#FFF7ED] text-xs text-[#7C2D12] text-center space-y-3">
                  <p>{chapterModalError}</p>
                  <button
                    type="button"
                    onClick={() => void handleOpenInPageChapter()}
                    className="px-4 py-1.5 bg-[#1C1917] text-[#FAF8F3] text-xs uppercase tracking-[0.06em] cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : chapterModalData ? (
                (() => {
                  const parsed = parseScriptureReference(verse.ref);
                  const startV = parsed?.verse ?? 0;
                  const endV = parsed?.endVerse ?? startV;
                  return chapterModalData.verses.map((v) => {
                    const isTarget = startV > 0 && v.verse >= startV && v.verse <= endV;
                    return (
                      <p
                        key={v.verse}
                        className={`font-serif text-[15.5px] leading-[1.8] px-3 py-1.5 transition-opacity ${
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

      {/* iPhone / iPad Save-to-Photos preview modal */}
      {iosPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save scripture image to Photos"
          className="fixed inset-0 z-50 bg-[#050504]/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-[#0D0B07] border border-[#D4AF37]/40 p-5 text-center space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-xs tracking-[0.12em] uppercase text-[#EED486]">
                Save to Photos
              </p>
              <button
                type="button"
                onClick={closeIosPreview}
                aria-label="Close image preview"
                className="p-1 text-[#CFC7B6] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <img
              src={iosPreview.url}
              alt={`${verse.ref} daily scripture card`}
              className="w-full h-auto border border-[#D4AF37]/30"
            />

            <p className="text-xs leading-relaxed text-[#CFC7B6]">
              Press and hold the image above, then tap{' '}
              <span className="text-[#FAF5E9] font-medium">Save to Photos</span> to add it directly
              to your gallery.
            </p>

            <div className="flex items-center justify-center gap-2.5 pt-1">
              <a
                href={iosPreview.url}
                download={iosPreview.filename}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs uppercase tracking-[0.06em] border border-[#D4AF37]/55 text-[#EED486] hover:text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Save File
              </a>
              <button
                type="button"
                onClick={closeIosPreview}
                className="px-4 py-2 text-xs uppercase tracking-[0.06em] bg-[#D4AF37] text-[#0A0907] font-medium cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
