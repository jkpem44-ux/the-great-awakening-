import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, BookOpen, Loader2, Lock, RefreshCw, Settings } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { formatFriendlyFirestoreError } from '../lib/firestoreErrors';
import { fetchDevotionsAdmin, type DevotionRecord } from '../lib/devotionsService';

interface DevotionsPageProps {
  authUser: User | null;
  isAdmin: boolean;
  onBack: () => void;
  onOpenAdmin: () => void;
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
}: DevotionsPageProps) {
  const [devotions, setDevotions] = useState<DevotionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadDevotions = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const items = await fetchDevotionsAdmin();
      setDevotions(items);
      setSelectedId((prev) =>
        prev && items.some((d) => d.id === prev) ? prev : items[0]?.id ?? null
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

  const selected = devotions.find((d) => d.id === selectedId) ?? null;

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C1917] flex flex-col">
      {/* Sanctuary top bar */}
      <header className="sticky top-0 z-30 bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>

          <span className="font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase truncate">
            {FELLOWSHIP_META.shortTitle}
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

      <main className="flex-1 py-14 md:py-20 px-6 md:px-10">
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
                  Add or Edit in Admin Desk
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
                  Open the Admin Desk and switch to the Devotions tab to add your first private
                  devotion.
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
                {/* List */}
                <div className="lg:col-span-4 space-y-2">
                  {devotions.map((item) => {
                    const active = item.id === selectedId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={`w-full text-left p-4 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-white border-[#7F5E10]'
                            : 'bg-[#F3EFE6] border-[#D9D1C2] hover:border-[#A38A4B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em]">
                          <span className="text-[#7F5E10] truncate">{item.scriptureRef}</span>
                          <span
                            className={`shrink-0 font-medium ${
                              item.status === 'ready' ? 'text-[#3F6212]' : 'text-[#6B6257]'
                            }`}
                          >
                            {item.status === 'ready' ? 'Ready' : 'Draft'}
                          </span>
                        </div>
                        <p className="mt-1.5 font-display text-sm text-[#1C1917] line-clamp-2">
                          {item.title}
                        </p>
                        <p className="mt-1 text-[11px] text-[#6B6257]">
                          {item.author} · {formatDate(item.updatedAt ?? item.createdAt)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Reader */}
                <div className="lg:col-span-8">
                  {selected && (
                    <article className="bg-white border border-[#D9D1C2] p-7 sm:p-10 space-y-6">
                      <div className="pb-5 border-b border-[#E4DDD0]">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-[0.12em]">
                          <span className="text-[#7F5E10]">{selected.scriptureRef}</span>
                          <span
                            className={
                              selected.status === 'ready' ? 'text-[#3F6212] font-medium' : 'text-[#6B6257]'
                            }
                          >
                            {selected.status === 'ready'
                              ? 'Ready for Future Shuffle'
                              : 'Private Draft'}
                          </span>
                        </div>
                        <h2 className="mt-3 font-display text-2xl sm:text-3xl text-[#1C1917] leading-snug">
                          {selected.title}
                        </h2>
                        <p className="mt-2 text-xs text-[#6B6257]">
                          By {selected.author} · Updated {formatDate(selected.updatedAt ?? selected.createdAt)}
                        </p>
                      </div>

                      {selected.scriptureQuote && (
                        <blockquote className="py-5 px-6 bg-[#FAF8F3] border-y border-[#E4DDD0] font-serif text-lg italic leading-relaxed text-[#2B2621]">
                          “{selected.scriptureQuote}”
                          <footer className="mt-2 not-italic text-xs tracking-[0.1em] uppercase text-[#7F5E10]">
                            {selected.scriptureRef}
                          </footer>
                        </blockquote>
                      )}

                      <div className="space-y-4 text-[15.5px] leading-[1.85] text-[#2B2621] whitespace-pre-line">
                        {selected.body}
                      </div>

                      {selected.prayerPoint && (
                        <div className="pt-6 border-t border-[#E4DDD0]">
                          <p className="text-xs uppercase tracking-[0.12em] text-[#7F5E10]">
                            Prayer Point
                          </p>
                          <p className="mt-2 text-[15px] italic leading-relaxed text-[#3B352E] whitespace-pre-line">
                            {selected.prayerPoint}
                          </p>
                        </div>
                      )}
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
    </div>
  );
}
