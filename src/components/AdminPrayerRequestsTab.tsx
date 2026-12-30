import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Save,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  declineRemovalRequestAdmin,
  deletePrayerRequestAdmin,
  PRAYER_REQUEST_LIMITS,
  updatePrayerRequestAdmin,
  type PrayerRequestRecord,
  type PrayerStatus,
} from '../lib/prayerRequestsService';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { getPublicSiteBaseUrl } from '../data/scriptureDesigns';
import { copyTextWithFallback } from '../utils/deviceAndClipboard';

type PrayerFilter = 'new' | 'praying' | 'answered' | 'removals' | 'all';

interface AdminPrayerRequestsTabProps {
  requests: PrayerRequestRecord[];
  onRefresh: () => Promise<void>;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
  busyAction: boolean;
  setBusyAction: (busy: boolean) => void;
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

function buildAnsweredPrayerShareText(item: PrayerRequestRecord): string {
  const baseUrl = getPublicSiteBaseUrl();
  const praise = item.answeredNote?.trim()
    ? item.answeredNote.trim()
    : `God has answered a ${item.category.toLowerCase()} prayer request lifted up by our fellowship!`;
  return [
    'ANSWERED PRAYER — The Great Awakening Fellowship',
    `Category: ${item.category}`,
    '',
    praise,
    '',
    'Have a prayer need or testimony to share?',
    `${baseUrl}/#prayer-request`,
  ].join('\n');
}

export function AdminPrayerRequestsTab({
  requests,
  onRefresh,
  onNotice,
  onError,
  busyAction,
  setBusyAction,
}: AdminPrayerRequestsTabProps) {
  const [filter, setFilter] = useState<PrayerFilter>('new');
  const [selectedId, setSelectedId] = useState<string | null>(requests[0]?.id ?? null);
  const [statusDraft, setStatusDraft] = useState<PrayerStatus>('new');
  const [noteDraft, setNoteDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmApproveRemovalId, setConfirmApproveRemovalId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId((prev) => {
      if (prev && requests.some((r) => r.id === prev)) return prev;
      const firstRemoval = requests.find((r) => r.removalRequested);
      if (firstRemoval) return firstRemoval.id;
      const firstNew = requests.find((r) => r.status === 'new');
      return firstNew ? firstNew.id : requests[0]?.id ?? null;
    });
  }, [requests]);

  const selected = requests.find((r) => r.id === selectedId) ?? null;

  useEffect(() => {
    setConfirmDeleteId(null);
    setConfirmApproveRemovalId(null);
    if (!selected) {
      setStatusDraft('new');
      setNoteDraft('');
      return;
    }
    setStatusDraft(selected.status);
    setNoteDraft(selected.adminNote ?? '');
  }, [selected]);

  const counts = {
    new: requests.filter((r) => r.status === 'new').length,
    praying: requests.filter((r) => r.status === 'praying').length,
    answered: requests.filter((r) => r.status === 'answered').length,
    removals: requests.filter((r) => Boolean(r.removalRequested)).length,
    all: requests.length,
  };

  const filtered =
    filter === 'all'
      ? requests
      : filter === 'removals'
        ? requests.filter((r) => Boolean(r.removalRequested))
        : requests.filter((r) => r.status === filter);

  useEffect(() => {
    if (selectedId && filtered.some((r) => r.id === selectedId)) return;
    setSelectedId(filtered[0]?.id ?? null);
  }, [filter, filtered, selectedId]);

  const handleSave = async () => {
    if (!selected || busyAction) return;
    setBusyAction(true);
    onError(null);
    onNotice(null);
    try {
      await updatePrayerRequestAdmin(selected.id, statusDraft, noteDraft, selected.trackerId);
      await onRefresh();
      onNotice('Prayer request updated.');
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDelete = async (item: PrayerRequestRecord, fromRemovalApproval = false) => {
    if (busyAction) return;
    setBusyAction(true);
    onError(null);
    onNotice(null);
    try {
      await deletePrayerRequestAdmin(item.id, item.trackerId);
      setConfirmDeleteId(null);
      setConfirmApproveRemovalId(null);
      await onRefresh();
      onNotice(
        fromRemovalApproval
          ? 'Removal approved — prayer request has been permanently removed from the website.'
          : 'Prayer request deleted.'
      );
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeclineRemoval = async (item: PrayerRequestRecord) => {
    if (busyAction) return;
    setBusyAction(true);
    onError(null);
    onNotice(null);
    try {
      await declineRemovalRequestAdmin(item.id, item.trackerId);
      setConfirmApproveRemovalId(null);
      await onRefresh();
      onNotice('Removal request declined — prayer request remains active.');
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopyAnsweredShare = async (item: PrayerRequestRecord) => {
    const ok = await copyTextWithFallback(buildAnsweredPrayerShareText(item));
    if (!ok) {
      onError('Could not copy to clipboard.');
      return;
    }
    setCopiedShareId(item.id);
    onNotice('Answered prayer copied (no phone or email included).');
    window.setTimeout(
      () => setCopiedShareId((prev) => (prev === item.id ? null : prev)),
      2500
    );
  };

  return (
    <div className="p-5 sm:p-7 flex-1 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4DDD0]">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'new', label: `New (${counts.new})` },
              { id: 'praying', label: `Praying (${counts.praying})` },
              { id: 'answered', label: `Answered (${counts.answered})` },
              { id: 'removals', label: `Removal Requests (${counts.removals})` },
              { id: 'all', label: `All (${counts.all})` },
            ] as const
          ).map((item) => {
            const highlightRemoval =
              item.id === 'removals' && counts.removals > 0 && filter !== item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3 py-1.5 text-xs tracking-[0.04em] border transition-colors cursor-pointer ${
                  filter === item.id
                    ? 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                    : highlightRemoval
                      ? 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/50 font-medium hover:border-[#92400E]'
                      : 'bg-white text-[#575049] border-[#D9D1C2] hover:border-[#7F5E10]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6B6257]">
          <Lock className="w-3.5 h-3.5 text-[#7F5E10]" />
          Strictly private — admins only
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center bg-white border border-[#D9D1C2] text-sm text-[#6B6257]">
          No prayer requests in this view yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Request list */}
          <div className="lg:col-span-5 space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {filtered.map((item) => {
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white border-[#7F5E10]'
                      : item.removalRequested
                        ? 'bg-[#FFFBEB] border-[#D97706]/40 hover:border-[#92400E]'
                        : 'bg-[#FAF8F3] border-[#E4DDD0] hover:border-[#C9C0B0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em]">
                    <span className="text-[#7F5E10] truncate">{item.category}</span>
                    <span
                      className={`font-semibold shrink-0 ${
                        item.status === 'new'
                          ? 'text-[#9A3412]'
                          : item.status === 'praying'
                            ? 'text-[#7F5E10]'
                            : 'text-[#3F6212]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-sm text-[#1C1917] truncate">
                    {item.isAnonymous ? 'Anonymous' : item.name}
                  </p>
                  <p className="mt-1 text-xs text-[#575049] line-clamp-2">{item.body}</p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-[#8B8174]">{formatDate(item.createdAt)}</span>
                    {item.removalRequested ? (
                      <span className="font-medium text-[#92400E]">Removal Requested</span>
                    ) : item.status === 'answered' && item.shareAnsweredPrayer ? (
                      <span className="font-medium text-[#166534]">Shareable Praise</span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail pane */}
          <div className="lg:col-span-7">
            {selected && (
              <div className="bg-white border border-[#D9D1C2] p-5 sm:p-6 space-y-5">
                <div className="pb-4 border-b border-[#E4DDD0] flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.1em] text-[#7F5E10]">
                      {selected.category}
                    </p>
                    <h3 className="mt-1 font-display text-xl text-[#1C1917]">
                      {selected.isAnonymous ? 'Anonymous' : selected.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#6B6257]">
                      Submitted {formatDate(selected.createdAt)}
                    </p>
                  </div>

                  {confirmDeleteId === selected.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleDelete(selected, false)}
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
                      onClick={() => setConfirmDeleteId(selected.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D9D1C2] text-[#7C2D12] hover:bg-[#FFEDD5]/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>

                {/* Removal Request Review Banner */}
                {selected.removalRequested && (
                  <div className="bg-[#FFFBEB] border border-[#D97706]/50 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
                      <div className="text-sm text-[#92400E]">
                        <p className="font-semibold">Sender Requested Removal</p>
                        <p className="mt-1 text-xs leading-relaxed">
                          {selected.removalReason?.trim()
                            ? `Reason: “${selected.removalReason.trim()}”`
                            : 'No reason provided. Approve to permanently remove this prayer request from the website.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {confirmApproveRemovalId === selected.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleDelete(selected, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#991B1B] text-white hover:bg-[#7F1D1D] cursor-pointer disabled:opacity-70"
                          >
                            {busyAction && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            Confirm Permanent Removal
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => setConfirmApproveRemovalId(null)}
                            className="px-3 py-2 text-xs text-[#575049] hover:text-[#1C1917] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => setConfirmApproveRemovalId(selected.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#9A3412] text-white hover:bg-[#7C2D12] cursor-pointer disabled:opacity-70"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Approve &amp; Remove from Website
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleDeclineRemoval(selected)}
                            className="px-3.5 py-2 text-xs border border-[#D9D1C2] bg-white text-[#1C1917] hover:border-[#7F5E10] cursor-pointer disabled:opacity-70"
                          >
                            Keep Request
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Full prayer request text */}
                <div className="bg-[#FAF8F3] border border-[#E4DDD0] p-4 text-[15px] leading-[1.75] text-[#2B2621] whitespace-pre-line">
                  {selected.body}
                </div>

                {/* Answered Prayer Report & Sharing Controls */}
                {selected.status === 'answered' && (
                  <div className="bg-[#ECFDF5] border border-[#166534]/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#14532D]">
                        <Sparkles className="w-3.5 h-3.5" />
                        Answered Prayer
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 border ${
                          selected.shareAnsweredPrayer
                            ? 'bg-white text-[#166534] border-[#166534]/35'
                            : 'bg-[#F3EFE6] text-[#575049] border-[#CFC7B7]'
                        }`}
                      >
                        {selected.shareAnsweredPrayer
                          ? 'Sender permitted sharing'
                          : 'Keep private — do not share publicly'}
                      </span>
                    </div>

                    {selected.answeredNote?.trim() ? (
                      <p className="text-sm leading-relaxed text-[#14532D] whitespace-pre-line">
                        {selected.answeredNote.trim()}
                      </p>
                    ) : (
                      <p className="text-xs italic text-[#166534]/80">
                        No praise note was added yet.
                      </p>
                    )}

                    {selected.shareAnsweredPrayer ? (
                      <div className="pt-1 space-y-2">
                        <p className="text-[11px] text-[#14532D]/90">
                          Admins may choose whether to share this answered prayer or keep it
                          private. Shared text never includes phone numbers or email addresses.
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyAnsweredShare(selected)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#166534] text-white hover:bg-[#14532D] cursor-pointer"
                          >
                            {copiedShareId === selected.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy Answered Prayer
                              </>
                            )}
                          </button>
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(
                              buildAnsweredPrayerShareText(selected)
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#166534] bg-white text-[#166534] hover:bg-[#166534] hover:text-white transition-colors"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            Share on WhatsApp
                          </a>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#4A443D] pt-1">
                        The sender asked not to share this publicly. You can reach out privately to
                        ask if they would like to submit a testimony.
                      </p>
                    )}
                  </div>
                )}

                {/* Private follow-up contact */}
                {(selected.phone || selected.email) && (
                  <div className="pt-2 space-y-2">
                    <p className="text-[11px] uppercase tracking-[0.1em] text-[#6B6257]">
                      Private Follow-Up Contact
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {selected.phone && (
                        <>
                          <a
                            href={`tel:${selected.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D9D1C2] text-[#1C1917] hover:border-[#7F5E10] tabular-nums"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#7F5E10]" />
                            {selected.phone}
                          </a>
                          <a
                            href={`https://wa.me/${selected.phone.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D9D1C2] text-[#1C1917] hover:border-[#7F5E10]"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-[#7F5E10]" />
                            WhatsApp
                          </a>
                        </>
                      )}
                      {selected.email && (
                        <a
                          href={`mailto:${selected.email}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D9D1C2] text-[#1C1917] hover:border-[#7F5E10]"
                        >
                          <Mail className="w-3.5 h-3.5 text-[#7F5E10]" />
                          {selected.email}
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Admin tracking status & private note */}
                <div className="pt-4 border-t border-[#E4DDD0] space-y-4">
                  <div>
                    <label
                      htmlFor="admin-prayer-status"
                      className="block text-xs uppercase tracking-[0.1em] text-[#3B352E] mb-1.5"
                    >
                      Prayer Status
                    </label>
                    <select
                      id="admin-prayer-status"
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as PrayerStatus)}
                      disabled={busyAction}
                      className="w-full sm:w-56 bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
                    >
                      <option value="new">New</option>
                      <option value="praying">Praying</option>
                      <option value="answered">Answered</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-prayer-note"
                      className="block text-xs uppercase tracking-[0.1em] text-[#3B352E] mb-1.5"
                    >
                      Private Admin Note
                    </label>
                    <textarea
                      id="admin-prayer-note"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      maxLength={PRAYER_REQUEST_LIMITS.ADMIN_NOTE_MAX}
                      rows={3}
                      disabled={busyAction}
                      placeholder="Add private prayer follow-up notes for fellow admins..."
                      className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] resize-y"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium tracking-[0.06em] uppercase bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
                  >
                    {busyAction ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Save Update
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
