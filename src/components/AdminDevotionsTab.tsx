import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Lock, Plus, Save, Trash2 } from 'lucide-react';
import {
  createDevotionAdmin,
  deleteDevotionAdmin,
  DEVOTION_LIMITS,
  updateDevotionAdmin,
  validateDevotionInput,
  type DevotionRecord,
  type DevotionStatus,
} from '../lib/devotionsService';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { FELLOWSHIP_META } from '../data/fellowshipData';

interface AdminDevotionsTabProps {
  devotions: DevotionRecord[];
  callerEmail: string;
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

export function AdminDevotionsTab({
  devotions,
  callerEmail,
  onRefresh,
  onNotice,
  onError,
  busyAction,
  setBusyAction,
}: AdminDevotionsTabProps) {
  const [selectedId, setSelectedId] = useState<string>('new');
  const [title, setTitle] = useState('');
  const [scriptureRef, setScriptureRef] = useState('');
  const [scriptureQuote, setScriptureQuote] = useState('');
  const [body, setBody] = useState('');
  const [prayerPoint, setPrayerPoint] = useState('');
  const [author, setAuthor] = useState<string>(FELLOWSHIP_META.leader);
  const [status, setStatus] = useState<DevotionStatus>('draft');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDeleteId(null);
    if (selectedId === 'new') {
      setTitle('');
      setScriptureRef('');
      setScriptureQuote('');
      setBody('');
      setPrayerPoint('');
      setAuthor(FELLOWSHIP_META.leader);
      setStatus('draft');
      return;
    }
    const found = devotions.find((d) => d.id === selectedId);
    if (!found) {
      setSelectedId('new');
      return;
    }
    setTitle(found.title);
    setScriptureRef(found.scriptureRef);
    setScriptureQuote(found.scriptureQuote);
    setBody(found.body);
    setPrayerPoint(found.prayerPoint);
    setAuthor(found.author);
    setStatus(found.status);
  }, [selectedId, devotions]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyAction) return;

    const payload = {
      title,
      scriptureRef,
      scriptureQuote,
      body,
      prayerPoint,
      author,
      status,
    };

    const validationError = validateDevotionInput(payload);
    if (validationError) {
      onError(validationError);
      return;
    }

    setBusyAction(true);
    onError(null);
    onNotice(null);
    try {
      if (selectedId === 'new') {
        const newId = await createDevotionAdmin(payload, callerEmail);
        await onRefresh();
        setSelectedId(newId);
        onNotice('Devotion saved privately for admins.');
      } else {
        await updateDevotionAdmin(selectedId, payload);
        await onRefresh();
        onNotice('Devotion updated.');
      }
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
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
      await onRefresh();
      onNotice('Devotion deleted.');
    } catch (err) {
      onError(formatFriendlyFirestoreError(err));
    } finally {
      setBusyAction(false);
    }
  };

  const readyCount = devotions.filter((d) => d.status === 'ready').length;

  return (
    <div className="p-5 sm:p-7 flex-1 space-y-5">
      {/* Privacy banner */}
      <div className="bg-[#F3EFE6] border border-[#D4AF37]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#3B352E]">
        <div className="flex items-start gap-2">
          <Lock className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
          <p>
            <span className="font-semibold text-[#1C1917]">Private — Admins Only.</span> Saved
            devotions are <span className="font-medium">not shown to public visitors yet</span>.
            Mark them as <span className="font-medium">Ready</span> so they are queued for the
            daily shuffle whenever you give the go-ahead.
          </p>
        </div>
        <span className="shrink-0 tabular-nums text-[#6B6257]">
          {readyCount} ready · {devotions.length} total
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sidebar list */}
        <div className="lg:col-span-4 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedId('new');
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

          <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
            {devotions.length === 0 ? (
              <div className="p-4 bg-[#FAF8F3] border border-[#E4DDD0] text-xs text-[#6B6257] text-center">
                No devotions yet. Create your first one on the right.
              </div>
            ) : (
              devotions.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      onError(null);
                      onNotice(null);
                    }}
                    className={`w-full text-left p-3.5 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-white border-[#7F5E10]'
                        : 'bg-[#FAF8F3] border-[#E4DDD0] hover:border-[#C9C0B0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em]">
                      <span className="text-[#7F5E10] truncate">{item.scriptureRef}</span>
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
                    <p className="mt-1 text-[11px] text-[#8B8174]">
                      {item.author} · {formatDate(item.updatedAt ?? item.createdAt)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Editor form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-8 bg-white border border-[#D9D1C2] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E4DDD0]">
            <h3 className="font-display text-lg text-[#1C1917]">
              {selectedId === 'new' ? 'Add New Devotion' : 'Edit Devotion'}
            </h3>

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

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-8">
              <label
                htmlFor="devotion-title"
                className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
              >
                Title <span className="text-[#9A3412]">*</span>
              </label>
              <input
                id="devotion-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={DEVOTION_LIMITS.TITLE_MAX}
                placeholder="e.g. Waiting on the Lord for Fresh Fire"
                disabled={busyAction}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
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
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3 py-2.5 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
              >
                <option value="draft">Draft (Private)</option>
                <option value="ready">Ready for Future Shuffle</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="devotion-ref"
                className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
              >
                Scripture Reference <span className="text-[#9A3412]">*</span>
              </label>
              <input
                id="devotion-ref"
                type="text"
                value={scriptureRef}
                onChange={(e) => setScriptureRef(e.target.value)}
                maxLength={DEVOTION_LIMITS.SCRIPTURE_REF_MAX}
                placeholder="e.g. Isaiah 40:31"
                disabled={busyAction}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
              />
            </div>

            <div>
              <label
                htmlFor="devotion-author"
                className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
              >
                Author / Minister <span className="text-[#9A3412]">*</span>
              </label>
              <input
                id="devotion-author"
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                maxLength={DEVOTION_LIMITS.AUTHOR_MAX}
                placeholder="e.g. Minister Joel Mugalya"
                disabled={busyAction}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm text-[#1C1917] focus:outline-none focus:border-[#7F5E10]"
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
              maxLength={DEVOTION_LIMITS.SCRIPTURE_QUOTE_MAX}
              rows={2}
              disabled={busyAction}
              placeholder="Paste the key verse quote here..."
              className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label
                htmlFor="devotion-body"
                className="block text-xs uppercase tracking-[0.08em] text-[#3B352E]"
              >
                Devotion Message <span className="text-[#9A3412]">*</span>
              </label>
              <span className="text-[11px] tabular-nums text-[#7A7063]">
                {body.trim().length} / {DEVOTION_LIMITS.BODY_MAX}
              </span>
            </div>
            <textarea
              id="devotion-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={DEVOTION_LIMITS.BODY_MAX}
              rows={8}
              disabled={busyAction}
              placeholder="Write the full devotional message here..."
              className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
            />
          </div>

          <div>
            <label
              htmlFor="devotion-prayer"
              className="block text-xs uppercase tracking-[0.08em] text-[#3B352E] mb-1.5"
            >
              Closing Prayer Point{' '}
              <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
            </label>
            <textarea
              id="devotion-prayer"
              value={prayerPoint}
              onChange={(e) => setPrayerPoint(e.target.value)}
              maxLength={DEVOTION_LIMITS.PRAYER_POINT_MAX}
              rows={2}
              disabled={busyAction}
              placeholder="Optional closing prayer..."
              className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-3.5 py-2.5 text-sm leading-relaxed text-[#1C1917] focus:outline-none focus:border-[#7F5E10] resize-y"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <button
              type="submit"
              disabled={busyAction}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-medium tracking-[0.06em] uppercase bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
            >
              {busyAction ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {selectedId === 'new' ? 'Save Private Devotion' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
