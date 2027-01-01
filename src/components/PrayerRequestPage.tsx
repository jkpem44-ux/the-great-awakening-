import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { FIREBASE_CONSOLE_DB_URL } from '../lib/firebase';
import { formatFriendlyFirestoreError, isQuotaExceededError } from '../lib/firestoreErrors';
import {
  fetchPrayerTracker,
  isValidTrackerIdFormat,
  loadSavedPrayerReceipts,
  markPrayerAnsweredBySender,
  PRAYER_CATEGORIES,
  PRAYER_REQUEST_LIMITS,
  removeLocalPrayerReceipt,
  requestPrayerRemovalBySender,
  submitPrayerRequest,
  upsertLocalPrayerReceipt,
  validatePrayerRequestInput,
  type PrayerStatus,
  type SavedPrayerReceipt,
} from '../lib/prayerRequestsService';

import type { User } from 'firebase/auth';
import {
  deleteCloudPrayerReceipt,
  hasChosenGuestMode,
  loadAndMergeCloudPrayerReceipts,
  saveCloudPrayerReceipt,
} from '../lib/memberSyncService';
import { MemberAccountButton, MemberChoiceBanner } from './MemberAuthPanel';
import { copyTextWithFallback } from '../utils/deviceAndClipboard';

const SUBMISSION_COOLDOWN_MS = 60_000;
const MIN_FORM_FILL_MS = 3_000;
const LAST_SUBMIT_KEY = 'ga_last_prayer_submit_at';

type PageTab = 'send' | 'mine';

interface TestimonyPrefill {
  name: string;
  phone: string;
  body: string;
}

interface PrayerRequestPageProps {
  authUser?: User | null;
  onBack: () => void;
  onOpenDailyScripture: () => void;
  onShareAsTestimony?: (prefill: TestimonyPrefill) => void;
}

function formatIsoDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function statusBadgeMeta(
  status: PrayerStatus,
  removalRequested: boolean,
  removedByAdmin?: boolean
): { label: string; className: string } {
  if (removedByAdmin) {
    return {
      label: 'Removed by Admin',
      className: 'bg-[#F3EFE6] text-[#6B6257] border-[#D9D1C2]',
    };
  }
  if (removalRequested) {
    return {
      label: 'Removal Pending Approval',
      className: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/40',
    };
  }
  if (status === 'answered') {
    return {
      label: 'Answered',
      className: 'bg-[#ECFDF5] text-[#166534] border-[#166534]/30',
    };
  }
  if (status === 'praying') {
    return {
      label: 'Being Prayed For',
      className: 'bg-[#FEF3C7]/70 text-[#7F5E10] border-[#D4AF37]/50',
    };
  }
  return {
    label: 'Received',
    className: 'bg-[#F3EFE6] text-[#575049] border-[#CFC7B7]',
  };
}

export function PrayerRequestPage({
  authUser = null,
  onBack,
  onOpenDailyScripture,
  onShareAsTestimony,
}: PrayerRequestPageProps) {
  const [activeTab, setActiveTab] = useState<PageTab>('send');
  const [guestMode, setGuestMode] = useState<boolean>(() => hasChosenGuestMode());
  const [showAuthPanel, setShowAuthPanel] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const syncedUidRef = useRef<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<string>('Spiritual Growth');
  const [body, setBody] = useState('');
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<SavedPrayerReceipt | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // My Requests state
  const [receipts, setReceipts] = useState<SavedPrayerReceipt[]>(() => loadSavedPrayerReceipts());
  const [syncingReceipts, setSyncingReceipts] = useState(false);
  const [mineNotice, setMineNotice] = useState<string | null>(null);
  const [mineError, setMineError] = useState<string | null>(null);

  // Load request by tracking code (for another phone/laptop)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  // Inline card action states
  const [activeAction, setActiveAction] = useState<{
    trackerId: string;
    type: 'answered' | 'removal';
  } | null>(null);
  const [answeredNoteDraft, setAnsweredNoteDraft] = useState('');
  const [shareAnsweredDraft, setShareAnsweredDraft] = useState(false);
  const [removalReasonDraft, setRemovalReasonDraft] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [dismissedTestimonyPromptIds, setDismissedTestimonyPromptIds] = useState<string[]>([]);
  const [justAnsweredId, setJustAnsweredId] = useState<string | null>(null);

  const formOpenedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [submittedReceipt, activeTab]);

  const copyTrackingCode = async (code: string) => {
    const ok = await copyTextWithFallback(code);
    if (!ok) return;
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2500);
  };

  const refreshSavedRequests = useCallback(async (showSpinner = true) => {
    const local = loadSavedPrayerReceipts();
    setReceipts(local);
    if (local.length === 0) return;

    if (showSpinner) setSyncingReceipts(true);
    setMineError(null);

    try {
      const changed: SavedPrayerReceipt[] = [];
      const results = await Promise.all(
        local.map(async (item) => {
          try {
            const tracker = await fetchPrayerTracker(item.trackerId);
            const next: SavedPrayerReceipt = !tracker
              ? { ...item, removedByAdmin: true }
              : {
                  ...item,
                  status: tracker.status,
                  category: tracker.category,
                  snippet: tracker.snippet || item.snippet,
                  removalRequested: tracker.removalRequested,
                  removalReason: tracker.removalReason ?? item.removalReason,
                  answeredNote: tracker.answeredNote ?? item.answeredNote,
                  shareAnsweredPrayer: tracker.shareAnsweredPrayer,
                  removedByAdmin: false,
                };
            const didChange =
              next.status !== item.status ||
              next.category !== item.category ||
              next.snippet !== item.snippet ||
              Boolean(next.removalRequested) !== Boolean(item.removalRequested) ||
              next.removalReason !== item.removalReason ||
              next.answeredNote !== item.answeredNote ||
              Boolean(next.shareAnsweredPrayer) !== Boolean(item.shareAnsweredPrayer) ||
              Boolean(next.removedByAdmin) !== Boolean(item.removedByAdmin);
            if (didChange) {
              changed.push(next);
            }
            return next;
          } catch {
            return item;
          }
        })
      );

      for (const updated of changed) {
        upsertLocalPrayerReceipt(updated);
        if (authUser) {
          void saveCloudPrayerReceipt(authUser.uid, updated).catch((err) =>
            console.warn('[prayerSync] Failed to update cloud receipt:', err)
          );
        }
      }
      setReceipts(results);
    } catch (err) {
      setMineError(formatFriendlyFirestoreError(err));
    } finally {
      if (showSpinner) setSyncingReceipts(false);
    }
  }, [authUser]);

  // Sync saved prayer receipts when signed in with Google
  useEffect(() => {
    if (!authUser) {
      syncedUidRef.current = null;
      return;
    }
    if (syncedUidRef.current === authUser.uid) return;
    syncedUidRef.current = authUser.uid;
    let active = true;
    setCloudSyncing(true);
    setShowAuthPanel(false);
    setGuestMode(false);

    const local = loadSavedPrayerReceipts();
    loadAndMergeCloudPrayerReceipts(authUser.uid, local)
      .then((merged) => {
        if (!active) return;
        for (const item of merged) {
          upsertLocalPrayerReceipt(item);
        }
        setReceipts(merged);
      })
      .catch((err) => {
        console.warn('[prayerSync] Failed to merge cloud receipts:', err);
      })
      .finally(() => {
        if (active) setCloudSyncing(false);
      });

    return () => {
      active = false;
    };
  }, [authUser]);

  useEffect(() => {
    if (activeTab === 'mine') {
      void refreshSavedRequests(true);
    }
  }, [activeTab, refreshSavedRequests]);

  const handleReset = () => {
    setName('');
    setPhone('');
    setEmail('');
    setCategory('Spiritual Growth');
    setBody('');
    setPrivacyConfirmed(false);
    setHoneypot('');
    setError(null);
    setIsQuotaError(false);
    setSubmittedReceipt(null);
    formOpenedAtRef.current = Date.now();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    // Silent honeypot trap for automated spam bots
    if (honeypot.trim().length > 0) {
      setSubmittedReceipt({
        trackerId: '',
        requestId: '',
        name: name.trim(),
        phone: phone.trim(),
        category: 'Other',
        body: '',
        snippet: '',
        status: 'new',
        removalRequested: false,
        shareAnsweredPrayer: false,
        createdAtIso: new Date().toISOString(),
      });
      return;
    }

    // Cooldown check to prevent rapid repeated submissions from the same browser
    try {
      const lastTs = Number(window.localStorage.getItem(LAST_SUBMIT_KEY) ?? '0');
      const remainingMs = SUBMISSION_COOLDOWN_MS - (Date.now() - lastTs);
      if (lastTs > 0 && remainingMs > 0) {
        const seconds = Math.ceil(remainingMs / 1000);
        setError(
          `Please wait ${seconds} second${seconds === 1 ? '' : 's'} before sending another prayer request.`
        );
        setIsQuotaError(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } catch {
      // ignore storage errors
    }

    // Basic bot-speed check
    if (Date.now() - formOpenedAtRef.current < MIN_FORM_FILL_MS) {
      setError('Please take a moment to review your prayer request before submitting.');
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const validationError = validatePrayerRequestInput({
      name,
      phone,
      email,
      category,
      body,
    });

    if (validationError) {
      setError(validationError);
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!privacyConfirmed) {
      setError('Please confirm the privacy notice before submitting your prayer request.');
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    setError(null);
    setIsQuotaError(false);

    try {
      const result = await submitPrayerRequest({
        name,
        phone,
        email,
        category,
        body,
      });
      try {
        window.localStorage.setItem(LAST_SUBMIT_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }
      setReceipts(loadSavedPrayerReceipts());
      if (authUser) {
        void saveCloudPrayerReceipt(authUser.uid, result.receipt).catch((err) =>
          console.warn('[prayerSync] Failed to save submitted receipt:', err)
        );
      }
      setSubmittedReceipt(result.receipt);
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupByCode = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = lookupCode.trim();
    setMineError(null);
    setMineNotice(null);

    if (!isValidTrackerIdFormat(cleaned)) {
      setMineError('Please enter a valid tracking code starting with "pt_".');
      return;
    }

    setLookupBusy(true);
    try {
      const tracker = await fetchPrayerTracker(cleaned);
      if (!tracker) {
        setMineError(
          'No active prayer request was found for that code. It may have already been removed by an admin.'
        );
        return;
      }

      const existing = receipts.find((r) => r.trackerId === cleaned);
      const merged: SavedPrayerReceipt = existing
        ? {
            ...existing,
            status: tracker.status,
            category: tracker.category,
            snippet: tracker.snippet || existing.snippet,
            removalRequested: tracker.removalRequested,
            removalReason: tracker.removalReason,
            answeredNote: tracker.answeredNote,
            shareAnsweredPrayer: tracker.shareAnsweredPrayer,
            removedByAdmin: false,
          }
        : {
            trackerId: tracker.trackerId,
            requestId: tracker.requestId,
            name: '',
            phone: '',
            category: tracker.category,
            body: tracker.snippet,
            snippet: tracker.snippet,
            status: tracker.status,
            removalRequested: tracker.removalRequested,
            removalReason: tracker.removalReason,
            answeredNote: tracker.answeredNote,
            shareAnsweredPrayer: tracker.shareAnsweredPrayer,
            removedByAdmin: false,
            createdAtIso: tracker.createdAt
              ? tracker.createdAt.toDate().toISOString()
              : new Date().toISOString(),
          };

      const nextList = upsertLocalPrayerReceipt(merged);
      setReceipts(nextList);
      if (authUser) {
        void saveCloudPrayerReceipt(authUser.uid, merged).catch((err) =>
          console.warn('[prayerSync] Failed to save looked-up receipt:', err)
        );
      }
      setLookupCode('');
      setMineNotice(
        authUser
          ? 'Prayer request loaded and synced to your Google account.'
          : 'Prayer request loaded and saved to this device.'
      );
    } catch (err) {
      setMineError(formatFriendlyFirestoreError(err));
    } finally {
      setLookupBusy(false);
    }
  };

  const openAnsweredForm = (receipt: SavedPrayerReceipt) => {
    setMineError(null);
    setMineNotice(null);
    setAnsweredNoteDraft(receipt.answeredNote ?? '');
    setShareAnsweredDraft(Boolean(receipt.shareAnsweredPrayer));
    setActiveAction({ trackerId: receipt.trackerId, type: 'answered' });
  };

  const openRemovalForm = (receipt: SavedPrayerReceipt) => {
    setMineError(null);
    setMineNotice(null);
    setRemovalReasonDraft(receipt.removalReason ?? '');
    setActiveAction({ trackerId: receipt.trackerId, type: 'removal' });
  };

  const handleConfirmAnswered = async (receipt: SavedPrayerReceipt) => {
    if (actionBusyId) return;
    setActionBusyId(receipt.trackerId);
    setMineError(null);
    setMineNotice(null);
    try {
      const cleanedNote = answeredNoteDraft.trim();
      await markPrayerAnsweredBySender(receipt.trackerId, cleanedNote, shareAnsweredDraft);
      const updated: SavedPrayerReceipt = {
        ...receipt,
        status: 'answered',
        answeredNote: cleanedNote,
        shareAnsweredPrayer: shareAnsweredDraft,
        removedByAdmin: false,
      };
      upsertLocalPrayerReceipt(updated);
      if (authUser) {
        void saveCloudPrayerReceipt(authUser.uid, updated).catch((err) =>
          console.warn('[prayerSync] Failed to sync answered receipt:', err)
        );
      }
      setReceipts((prev) =>
        prev.map((item) => (item.trackerId === receipt.trackerId ? updated : item))
      );
      setActiveAction(null);
      setJustAnsweredId(receipt.trackerId);
      setDismissedTestimonyPromptIds((prev) => prev.filter((id) => id !== receipt.trackerId));
      setMineNotice('Praise God! Your prayer request has been marked as answered.');
    } catch (err) {
      setMineError(formatFriendlyFirestoreError(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmRemoval = async (receipt: SavedPrayerReceipt) => {
    if (actionBusyId) return;
    setActionBusyId(receipt.trackerId);
    setMineError(null);
    setMineNotice(null);
    try {
      const cleanedReason = removalReasonDraft.trim();
      await requestPrayerRemovalBySender(receipt.trackerId, cleanedReason);
      const updated: SavedPrayerReceipt = {
        ...receipt,
        removalRequested: true,
        removalReason: cleanedReason,
      };
      upsertLocalPrayerReceipt(updated);
      if (authUser) {
        void saveCloudPrayerReceipt(authUser.uid, updated).catch((err) =>
          console.warn('[prayerSync] Failed to sync removal request:', err)
        );
      }
      setReceipts((prev) =>
        prev.map((item) => (item.trackerId === receipt.trackerId ? updated : item))
      );
      setActiveAction(null);
      setMineNotice(
        'Your removal request has been sent. Once a fellowship admin approves it, the prayer request will be removed from the website.'
      );
    } catch (err) {
      setMineError(formatFriendlyFirestoreError(err));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleClearLocal = (trackerId: string) => {
    const next = removeLocalPrayerReceipt(trackerId);
    setReceipts(next);
    if (authUser) {
      void deleteCloudPrayerReceipt(authUser.uid, trackerId).catch((err) =>
        console.warn('[prayerSync] Failed to delete cloud receipt:', err)
      );
    }
    setMineNotice(
      authUser ? 'Removed from your saved list.' : 'Removed from this device.'
    );
  };

  const handleOpenMyRequestsAfterSubmit = () => {
    setSubmittedReceipt(null);
    setActiveTab('mine');
  };

  const bodyLength = body.trim().length;

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C1917] flex flex-col">
      {/* Sanctuary top navigation bar */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>

          <div className="flex items-center gap-3 shrink-0 min-w-0">
            <span className="hidden sm:inline-flex items-center gap-2 font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase min-w-0">
              <span className="w-7 h-7 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#070705] shrink-0 block">
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                  alt={`${FELLOWSHIP_META.fullTitle} logo`}
                  className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
                />
              </span>
              <span className="truncate">{FELLOWSHIP_META.shortTitle}</span>
            </span>
            <MemberAccountButton
              authUser={authUser}
              syncing={cloudSyncing}
              onOpenSignIn={() => setShowAuthPanel(true)}
            />
          </div>
        </div>
      </header>

      {/* Hero header band */}
      <section className="bg-[#0B0A08] text-[#FAF5E9] py-12 md:py-16 border-b border-[#D4AF37]/25">
        <div className="max-w-3xl mx-auto px-6 md:px-10 text-center">
          <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            {FELLOWSHIP_META.fullTitle} · Confidential Intercession
          </p>
          <h1 className="mt-4 font-display text-3xl sm:text-4xl md:text-[2.75rem] tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
            {activeTab === 'mine'
              ? 'My Prayer Requests'
              : submittedReceipt
                ? 'Prayer Request Received'
                : 'Share a Prayer Request'}
          </h1>
          <p className="mt-4 text-[15px] md:text-base leading-relaxed text-[#CFC7B6] max-w-xl mx-auto">
            {activeTab === 'mine'
              ? 'Check on the prayers you have sent, mark them as answered, share your testimony, or request removal.'
              : submittedReceipt
                ? 'Our fellowship admins will keep your request private and lift it up in prayer.'
                : 'Let our fellowship leaders stand with you in prayer. Your request is strictly private — only fellowship admins can see and read it.'}
          </p>

          {/* Tab switcher */}
          <div className="mt-8 inline-flex max-w-full flex-wrap sm:flex-nowrap justify-center border border-[#D4AF37]/40 bg-[#070705] p-1 gap-1 sm:gap-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('send');
                setMineNotice(null);
                setMineError(null);
              }}
              className={`px-3.5 sm:px-5 py-2 text-xs sm:text-sm tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'send'
                  ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                  : 'text-[#CFC7B6] hover:text-white'
              }`}
            >
              Send a Prayer Request
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('mine');
                setError(null);
              }}
              className={`px-3.5 sm:px-5 py-2 text-xs sm:text-sm tracking-[0.04em] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'mine'
                  ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                  : 'text-[#CFC7B6] hover:text-white'
              }`}
            >
              My Requests ({receipts.length})
            </button>
          </div>
        </div>
      </section>

      {/* Main content */}
      <main className="flex-1 py-10 sm:py-12 md:py-16 px-4 sm:px-6 md:px-10">
        {!authUser && (!guestMode || showAuthPanel) && (
          <div className="max-w-3xl mx-auto mb-8">
            <MemberChoiceBanner
              contextLabel="Keep Your Prayer Requests Across Devices"
              description="Sign in with Google so every prayer request you send stays synced under My Requests on your phone and laptop — or continue as a guest on this device."
              onSignedIn={() => setShowAuthPanel(false)}
              onContinueGuest={() => {
                setGuestMode(true);
                setShowAuthPanel(false);
              }}
              onClose={guestMode ? () => setShowAuthPanel(false) : undefined}
            />
          </div>
        )}

        {activeTab === 'mine' ? (
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Refresh + private info */}
            <div className="bg-[#F3EFE6] border border-[#D4AF37]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#7F5E10] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-relaxed text-[#3B352E]">
                  {authUser
                    ? 'Your saved prayer requests are synced privately to your Google account across devices. No other visitor can ever see your prayers or contact details.'
                    : 'Only requests saved on this device or opened with your private tracking code are shown here. No other visitor can ever see your prayers or contact details.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshSavedRequests(true)}
                disabled={syncingReceipts || receipts.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs tracking-[0.04em] border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-[#FAF8F3] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingReceipts ? 'animate-spin' : ''}`} />
                Refresh Status
              </button>
            </div>

            {mineError && (
              <div
                role="alert"
                className="border border-[#9A3412]/35 bg-[#FFF7ED] px-4 py-3 text-sm text-[#7C2D12]"
              >
                {mineError}
              </div>
            )}

            {mineNotice && (
              <div
                role="status"
                className="border border-[#166534]/30 bg-[#ECFDF5] px-4 py-3 text-sm text-[#166534]"
              >
                {mineNotice}
              </div>
            )}

            {/* Load by private tracking code */}
            <form
              onSubmit={handleLookupByCode}
              className="bg-white border border-[#D9D1C2] p-5 sm:p-6 space-y-3"
            >
              <label
                htmlFor="lookup-tracking-code"
                className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
              >
                Load Request From Another Device
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="lookup-tracking-code"
                  type="text"
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value)}
                  placeholder="Paste your tracking code (starts with pt_)"
                  disabled={lookupBusy}
                  className="flex-1 bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-2.5 text-sm font-mono text-[#1C1917] placeholder:text-[#9A9184] placeholder:font-sans focus:outline-none focus:border-[#7F5E10]"
                />
                <button
                  type="submit"
                  disabled={lookupBusy || lookupCode.trim().length === 0}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-medium bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {lookupBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  Load Request
                </button>
              </div>
            </form>

            {/* Saved requests list */}
            {receipts.length === 0 ? (
              <div className="bg-white border border-[#D9D1C2] p-10 text-center space-y-4">
                <p className="font-display text-xl text-[#1C1917]">No Saved Requests Yet</p>
                <p className="text-sm text-[#575049] max-w-md mx-auto">
                  When you send a prayer request from this device, it appears here automatically so
                  you can mark it as answered or request removal anytime.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('send')}
                  className="inline-flex items-center justify-center px-6 py-2.5 text-sm font-medium bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
                >
                  Send Your First Prayer Request
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {receipts.map((receipt) => {
                  const badge = statusBadgeMeta(
                    receipt.status,
                    receipt.removalRequested,
                    receipt.removedByAdmin
                  );
                  const isEditingAnswered =
                    activeAction?.trackerId === receipt.trackerId &&
                    activeAction.type === 'answered';
                  const isEditingRemoval =
                    activeAction?.trackerId === receipt.trackerId &&
                    activeAction.type === 'removal';
                  const isBusy = actionBusyId === receipt.trackerId;
                  const showTestimonyPrompt =
                    receipt.status === 'answered' &&
                    !receipt.removedByAdmin &&
                    !dismissedTestimonyPromptIds.includes(receipt.trackerId);

                  return (
                    <article
                      key={receipt.trackerId}
                      className="bg-white border border-[#D9D1C2] p-5 sm:p-7 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E4DDD0]">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.12em] text-[#7F5E10]">
                            {receipt.category}
                          </p>
                          <p className="mt-1 text-xs text-[#6B6257]">
                            Sent {formatIsoDate(receipt.createdAtIso)}
                            {receipt.name ? ` · ${receipt.name}` : ''}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center px-2.5 py-1 text-[11px] font-medium tracking-[0.04em] uppercase border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <p className="text-[15px] leading-[1.75] text-[#2B2621] whitespace-pre-line">
                        {receipt.body || receipt.snippet}
                      </p>

                      {/* Tracking code line */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F3] border border-[#E4DDD0] px-3.5 py-2 text-xs">
                        <span className="text-[#575049]">
                          Tracking Code:{' '}
                          <code className="font-mono text-[#1C1917] break-all">
                            {receipt.trackerId}
                          </code>
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyTrackingCode(receipt.trackerId)}
                          className="inline-flex items-center gap-1 text-[#7F5E10] hover:text-[#1C1917] cursor-pointer whitespace-nowrap"
                        >
                          {copiedCode === receipt.trackerId ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>

                      {/* Answered praise note display */}
                      {receipt.status === 'answered' && receipt.answeredNote && (
                        <div className="bg-[#ECFDF5] border border-[#166534]/25 p-4 text-sm text-[#14532D] space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">
                            Praise Note
                          </p>
                          <p className="whitespace-pre-line leading-relaxed">
                            {receipt.answeredNote}
                          </p>
                          <p className="text-[11px] text-[#166534]/80 pt-1">
                            {receipt.shareAnsweredPrayer
                              ? 'You gave permission for fellowship admins to share this as an answered prayer (without your phone or email).'
                              : 'Private — fellowship admins will not share this publicly.'}
                          </p>
                        </div>
                      )}

                      {/* Removal pending notice */}
                      {receipt.removalRequested && !receipt.removedByAdmin && (
                        <div className="bg-[#FFFBEB] border border-[#D97706]/35 px-4 py-3 text-xs sm:text-sm text-[#92400E]">
                          <p className="font-medium">Removal requested — waiting for admin approval.</p>
                          {receipt.removalReason && (
                            <p className="mt-1 text-xs">Reason: {receipt.removalReason}</p>
                          )}
                        </div>
                      )}

                      {/* Removed by admin notice */}
                      {receipt.removedByAdmin && (
                        <div className="bg-[#F3EFE6] border border-[#D9D1C2] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#575049]">
                          <span>
                            This prayer request has been approved for removal and deleted from the
                            website.
                          </span>
                          <button
                            type="button"
                            onClick={() => handleClearLocal(receipt.trackerId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#C9C0B0] text-[#1C1917] hover:border-[#7F5E10] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Clear from This Device
                          </button>
                        </div>
                      )}

                      {/* Would you like to testify? prompt */}
                      {showTestimonyPrompt && onShareAsTestimony && (
                        <div
                          className={`border p-4 sm:p-5 space-y-3 ${
                            justAnsweredId === receipt.trackerId
                              ? 'bg-[#FEF3C7]/45 border-[#D4AF37]'
                              : 'bg-[#FAF8F3] border-[#D4AF37]/50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Sparkles className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                            <div>
                              <p className="font-display text-base text-[#1C1917]">
                                Would you like to testify?
                              </p>
                              <p className="mt-1 text-xs sm:text-sm text-[#4A443D] leading-relaxed">
                                Your answered prayer can encourage someone else in the fellowship.
                                We can carry your details straight into the testimony form.
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                onShareAsTestimony({
                                  name: receipt.name,
                                  phone: receipt.phone,
                                  body: receipt.answeredNote?.trim() || receipt.body,
                                })
                              }
                              className="px-4 py-2 text-xs sm:text-sm font-medium bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
                            >
                              Yes, Share My Testimony
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDismissedTestimonyPromptIds((prev) => [
                                  ...prev,
                                  receipt.trackerId,
                                ])
                              }
                              className="px-3 py-2 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                            >
                              Not Right Now
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Action buttons */}
                      {!receipt.removedByAdmin && !isEditingAnswered && !isEditingRemoval && (
                        <div className="pt-2 flex flex-wrap items-center gap-3">
                          {receipt.status !== 'answered' && (
                            <button
                              type="button"
                              onClick={() => openAnsweredForm(receipt)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#166534] text-white hover:bg-[#14532D] transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Mark as Answered
                            </button>
                          )}
                          {!receipt.removalRequested && (
                            <button
                              type="button"
                              onClick={() => openRemovalForm(receipt)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs border border-[#C9C0B0] text-[#7C2D12] hover:border-[#9A3412] hover:bg-[#FFF7ED] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Request Removal
                            </button>
                          )}
                        </div>
                      )}

                      {/* Inline Mark as Answered form */}
                      {isEditingAnswered && (
                        <div className="bg-[#FAF8F3] border border-[#166534]/35 p-4 space-y-3">
                          <label
                            htmlFor={`answered-note-${receipt.trackerId}`}
                            className="block text-xs uppercase tracking-[0.08em] text-[#14532D]"
                          >
                            How did God answer this prayer?{' '}
                            <span className="normal-case text-[#575049]">(Optional praise note)</span>
                          </label>
                          <textarea
                            id={`answered-note-${receipt.trackerId}`}
                            rows={3}
                            maxLength={PRAYER_REQUEST_LIMITS.ANSWERED_NOTE_MAX}
                            value={answeredNoteDraft}
                            onChange={(e) => setAnsweredNoteDraft(e.target.value)}
                            placeholder="Write a short praise report..."
                            disabled={isBusy}
                            className="w-full bg-white border border-[#CFC7B7] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#166534]"
                          />
                          <label className="flex items-start gap-2.5 text-xs text-[#2B2621] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={shareAnsweredDraft}
                              onChange={(e) => setShareAnsweredDraft(e.target.checked)}
                              disabled={isBusy}
                              className="mt-0.5 w-4 h-4 accent-[#166534] shrink-0 cursor-pointer"
                            />
                            <span>
                              Allow fellowship admins to share this as an answered prayer (without
                              my phone number or email).
                            </span>
                          </label>
                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmAnswered(receipt)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#166534] text-white hover:bg-[#14532D] cursor-pointer disabled:opacity-70"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              Confirm Answered
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setActiveAction(null)}
                              className="px-3 py-2 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Inline Request Removal form */}
                      {isEditingRemoval && (
                        <div className="bg-[#FFFBEB] border border-[#D97706]/35 p-4 space-y-3">
                          <label
                            htmlFor={`removal-reason-${receipt.trackerId}`}
                            className="block text-xs uppercase tracking-[0.08em] text-[#92400E]"
                          >
                            Reason for removal{' '}
                            <span className="normal-case text-[#7C2D12]">(Optional)</span>
                          </label>
                          <textarea
                            id={`removal-reason-${receipt.trackerId}`}
                            rows={2}
                            maxLength={PRAYER_REQUEST_LIMITS.REMOVAL_REASON_MAX}
                            value={removalReasonDraft}
                            onChange={(e) => setRemovalReasonDraft(e.target.value)}
                            placeholder="Let admins know why you want this request removed..."
                            disabled={isBusy}
                            className="w-full bg-white border border-[#D9D1C2] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#D97706]"
                          />
                          <p className="text-[11px] text-[#7C2D12]">
                            An admin will review your request. Once approved, it will be permanently
                            removed from the website.
                          </p>
                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmRemoval(receipt)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#9A3412] text-white hover:bg-[#7C2D12] cursor-pointer disabled:opacity-70"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Send Removal Request
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setActiveAction(null)}
                              className="px-3 py-2 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : submittedReceipt ? (
          <div className="max-w-2xl mx-auto bg-white border border-[#D9D1C2] p-8 sm:p-12 text-center">
            <div className="mx-auto w-14 h-14 border border-[#7F5E10]/45 bg-[#FEF3C7]/45 flex items-center justify-center text-[#7F5E10]">
              <Lock className="w-7 h-7" />
            </div>

            <p className="mt-6 text-xs tracking-[0.14em] uppercase text-[#7F5E10]">
              Private · Admins Only
            </p>
            <h2 className="mt-3 font-display text-2xl sm:text-3xl tracking-[0.03em] text-[#1C1917]">
              We Are Praying With You
            </h2>
            <p className="mt-5 text-[15.5px] leading-[1.85] text-[#4A443D] max-w-lg mx-auto">
              Your prayer request has been safely received. It is{' '}
              <span className="font-semibold text-[#1C1917]">
                never shown publicly on the website
              </span>{' '}
              — only authorized fellowship admins can see and read it as we intercede for you.
            </p>

            {submittedReceipt.trackerId && (
              <div className="mt-7 max-w-md mx-auto bg-[#FAF8F3] border border-[#D4AF37]/50 p-5 text-left space-y-2.5">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#7F5E10] font-semibold">
                  Your Private Tracking Code
                </p>
                <div className="flex items-center justify-between gap-2 bg-white border border-[#D9D1C2] px-3 py-2">
                  <code className="text-xs font-mono text-[#1C1917] break-all">
                    {submittedReceipt.trackerId}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyTrackingCode(submittedReceipt.trackerId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] cursor-pointer shrink-0"
                  >
                    {copiedCode === submittedReceipt.trackerId ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Code
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-[#575049]">
                  Saved automatically on this device under <strong>My Requests</strong>. Keep this
                  code private if you ever want to mark this prayer answered or request removal from
                  another phone or laptop.
                </p>
              </div>
            )}

            <div className="mt-8 pt-6 border-t border-[#E4DDD0] max-w-md mx-auto flex items-center justify-center gap-2 text-xs text-[#6B6257]">
              <Check className="w-4 h-4 text-[#3F6212] shrink-0" />
              <span>“The effectual fervent prayer of a righteous man availeth much.” — James 5:16</span>
            </div>

            <div className="mt-10 flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3.5">
              {submittedReceipt.trackerId && (
                <button
                  type="button"
                  onClick={handleOpenMyRequestsAfterSubmit}
                  className="w-full sm:w-auto px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
                >
                  View My Requests
                </button>
              )}
              <button
                type="button"
                onClick={onOpenDailyScripture}
                className="w-full sm:w-auto px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
              >
                Read Today’s Scripture
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto px-6 py-3 text-sm tracking-[0.04em] border border-[#C9C0B0] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
              >
                Send Another Request
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="max-w-3xl mx-auto bg-white border border-[#D9D1C2] p-6 sm:p-10 md:p-12 space-y-8"
          >
            {/* Invisible anti-spam trap */}
            <div aria-hidden="true" className="hidden">
              <label htmlFor="prayer-website-field">Website</label>
              <input
                id="prayer-website-field"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {/* Clear upfront admin-only confidentiality notice */}
            <div className="bg-[#F3EFE6] border border-[#D4AF37]/40 p-5 flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#7F5E10] shrink-0 mt-0.5" />
              <div className="text-sm leading-relaxed text-[#3B352E]">
                <p className="font-semibold text-[#1C1917]">
                  Strictly Private — Only Fellowship Admins Can Read This
                </p>
                <p className="mt-1 text-xs sm:text-sm text-[#4A443D]">
                  Your name and phone number are required so fellowship leaders can verify and
                  pray with you responsibly, and are never shown publicly on the website.
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#9A3412]/35 bg-[#FFF7ED] px-4 py-3.5 text-sm text-[#7C2D12]"
              >
                <p>{error}</p>
                {isQuotaError && (
                  <a
                    href={FIREBASE_CONSOLE_DB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-block underline text-xs text-[#9A3412]"
                  >
                    Open database usage in Firebase Console
                  </a>
                )}
              </div>
            )}

            {/* Required Name */}
            <div className="space-y-2">
              <label
                htmlFor="prayer-name"
                className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
              >
                Your Name <span className="text-[#9A3412]">*</span>
              </label>
              <input
                id="prayer-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={PRAYER_REQUEST_LIMITS.NAME_MAX}
                placeholder="Enter your full name"
                required
                disabled={submitting}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
              />
            </div>

            {/* Required Phone & Optional Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="prayer-phone"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Phone Number <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="prayer-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={PRAYER_REQUEST_LIMITS.PHONE_MAX}
                  placeholder="e.g. +256 759 667 283"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] tabular-nums focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
                <p className="mt-1.5 text-[11px] text-[#6B6257]">
                  Strictly private — visible only to authorized fellowship admins.
                </p>
              </div>

              <div>
                <label
                  htmlFor="prayer-email"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Email Address{' '}
                  <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
                </label>
                <input
                  id="prayer-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={PRAYER_REQUEST_LIMITS.EMAIL_MAX}
                  placeholder="you@example.com"
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {/* Category */}
            <div>
              <label
                htmlFor="prayer-category"
                className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
              >
                Prayer Category <span className="text-[#9A3412]">*</span>
              </label>
              <select
                id="prayer-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={submitting}
                required
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
              >
                {PRAYER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Prayer Request Body */}
            <div>
              <div className="flex items-baseline justify-between gap-4 mb-2">
                <label
                  htmlFor="prayer-body"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
                >
                  Your Prayer Request <span className="text-[#9A3412]">*</span>
                </label>
                <span className="text-[11px] tabular-nums text-[#7A7063]">
                  {bodyLength} / {PRAYER_REQUEST_LIMITS.BODY_MAX}
                </span>
              </div>
              <textarea
                id="prayer-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={PRAYER_REQUEST_LIMITS.BODY_MAX}
                rows={7}
                placeholder="Share freely how we can pray with you..."
                required
                disabled={submitting}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3.5 text-[15.5px] leading-[1.75] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors resize-y disabled:opacity-60"
              />
              <p className="mt-2 text-xs text-[#6B6257]">
                Minimum {PRAYER_REQUEST_LIMITS.BODY_MIN} characters.
              </p>
            </div>

            {/* Privacy & consent notice */}
            <div className="bg-[#FAF8F3] border border-[#E4DDD0] p-5 space-y-3.5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed text-[#4A443D]">
                  Your request is sent directly to our private admin desk. It will never appear on
                  the public website. After submitting, you will receive a private tracking code so
                  you can mark it as answered or request removal anytime. If you are under 18,
                  please get a parent or guardian&apos;s permission before sharing contact details.
                </p>
              </div>

              <label
                htmlFor="prayer-privacy-consent"
                className="flex items-start gap-2.5 pt-2 border-t border-[#E4DDD0] cursor-pointer text-xs text-[#2B2621]"
              >
                <input
                  id="prayer-privacy-consent"
                  type="checkbox"
                  checked={privacyConfirmed}
                  onChange={(e) => setPrivacyConfirmed(e.target.checked)}
                  disabled={submitting}
                  className="mt-0.5 w-4 h-4 accent-[#7F5E10] shrink-0 cursor-pointer"
                />
                <span>
                  I understand that only authorized fellowship admins can see and read my prayer
                  request.
                </span>
              </label>
            </div>

            {/* Submit Actions */}
            <div className="pt-6 border-t border-[#E4DDD0] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-4">
              <button
                type="button"
                onClick={onBack}
                disabled={submitting}
                className="px-6 py-3 text-sm tracking-[0.04em] border border-[#C9C0B0] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer disabled:opacity-60"
              >
                Cancel &amp; Go Back
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending Privately...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Send Private Prayer Request
                  </>
                )}
              </button>
            </div>
          </form>
        )}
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
    </div>
  );
}
