import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  HeartHandshake,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BibleQuizAndBadgesPanel } from './BibleQuizAndBadgesPanel';
import {
  READING_PLANS,
  STARTER_MEMORY_VERSES,
  WEEKLY_STUDY_GUIDES,
} from '../../data/readingPlans';
import { FELLOWSHIP_META } from '../../data/fellowshipData';
import type { BibleStudyStore } from '../../utils/bibleStudyStorage';
import { copyTextWithFallback } from '../../utils/deviceAndClipboard';
import {
  loadGrowthStore,
  saveGrowthStore,
  togglePlanDay,
  type GrowthStore,
  type PersonalPrayerCategory,
  type PersonalPrayerItem,
} from '../../utils/growthStorage';

export type GrowSubTab = 'plans' | 'quiz' | 'memory' | 'prayers' | 'guides';

interface BibleGrowSectionProps {
  studyStore: BibleStudyStore;
  isNight: boolean;
  initialTab?: GrowSubTab;
  onOpenScripture: (book: string, chapter: number, verse?: number) => void;
  onShareAsTestimony?: (prefill: { title: string; body: string }) => void;
}

const PRAYER_CATEGORIES: PersonalPrayerCategory[] = [
  'Personal',
  'Family',
  'Healing',
  'Guidance',
  'Studies / Work',
  'Fellowship',
];

function buildMaskedVerseText(text: string): string {
  const words = text.split(/\s+/);
  return words
    .map((word, idx) => {
      const bare = word.replace(/[^a-zA-Z]/g, '');
      if (bare.length <= 3) return word;
      if (idx % 3 === 1) {
        return word.replace(/[a-zA-Z]+/, '_____');
      }
      return word;
    })
    .join(' ');
}

export function BibleGrowSection({
  studyStore,
  isNight,
  initialTab = 'plans',
  onOpenScripture,
  onShareAsTestimony,
}: BibleGrowSectionProps) {
  const [subTab, setSubTab] = useState<GrowSubTab>(initialTab);
  const [growth, setGrowth] = useState<GrowthStore>(() => loadGrowthStore());
  const [activePlanId, setActivePlanId] = useState<string>(READING_PLANS[0].id);

  // Memory cards state
  const [cardIndex, setCardIndex] = useState(0);
  const [memoryMode, setMemoryMode] = useState<'flip' | 'blank'>('flip');
  const [cardFlipped, setCardFlipped] = useState(false);

  // Personal prayer journal state
  const [prayerTitle, setPrayerTitle] = useState('');
  const [prayerDetails, setPrayerDetails] = useState('');
  const [prayerCategory, setPrayerCategory] = useState<PersonalPrayerCategory>('Personal');
  const [prayerFilter, setPrayerFilter] = useState<'active' | 'answered' | 'all'>('active');

  // Study guide copy feedback
  const [copiedGuideId, setCopiedGuideId] = useState<string | null>(null);

  const persistGrowth = (next: GrowthStore) => {
    setGrowth(next);
    saveGrowthStore(next);
  };

  const surface = isNight
    ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]'
    : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';

  // Reading Plan derived state
  const activePlan = READING_PLANS.find((p) => p.id === activePlanId) ?? READING_PLANS[0];
  const completedForActive = growth.completedDays[activePlan.id] ?? [];
  const pctComplete = Math.round((completedForActive.length / activePlan.days.length) * 100);
  const nextUnreadDay = activePlan.days.find((d) => !completedForActive.includes(d.day));
  const notesCount = useMemo(
    () => Object.values(studyStore.notes).filter((n) => n.note && n.note.trim().length > 0).length,
    [studyStore.notes]
  );
  const highlightsCount = useMemo(
    () => Object.keys(studyStore.highlights).length,
    [studyStore.highlights]
  );
  const plansCompletedCount = useMemo(
    () =>
      READING_PLANS.filter(
        (plan) => (growth.completedDays[plan.id] ?? []).length >= plan.days.length
      ).length,
    [growth.completedDays]
  );

  // Scripture Memory deck = user's highlighted verses + starter fellowship verses
  const memoryDeck = useMemo(() => {
    const highlighted = Object.values(studyStore.highlights)
      .filter((h) => h.textPreview && h.textPreview.trim().length > 10)
      .map((h) => ({
        ref: h.ref,
        book: h.book,
        chapter: h.chapter,
        verse: h.verse,
        text: h.textPreview,
        fromHighlight: true,
      }));
    const seen = new Set(highlighted.map((c) => c.ref));
    const starters = STARTER_MEMORY_VERSES.filter((s) => !seen.has(s.ref)).map((s) => ({
      ...s,
      fromHighlight: false,
    }));
    return [...highlighted, ...starters];
  }, [studyStore.highlights]);

  const currentCard = memoryDeck[cardIndex % Math.max(1, memoryDeck.length)];
  const isCardMastered = currentCard
    ? growth.masteredMemoryRefs.includes(currentCard.ref)
    : false;

  const handleToggleMastered = (ref: string) => {
    const has = growth.masteredMemoryRefs.includes(ref);
    persistGrowth({
      ...growth,
      masteredMemoryRefs: has
        ? growth.masteredMemoryRefs.filter((r) => r !== ref)
        : [...growth.masteredMemoryRefs, ref],
    });
  };

  // Personal Prayers
  const handleAddPrayer = (e: FormEvent) => {
    e.preventDefault();
    if (!prayerTitle.trim()) return;
    const item: PersonalPrayerItem = {
      id: `pp_${Date.now()}`,
      title: prayerTitle.trim(),
      details: prayerDetails.trim(),
      category: prayerCategory,
      createdAt: new Date().toISOString(),
    };
    persistGrowth({
      ...growth,
      personalPrayers: [item, ...growth.personalPrayers],
    });
    setPrayerTitle('');
    setPrayerDetails('');
  };

  const handleToggleAnswered = (id: string) => {
    persistGrowth({
      ...growth,
      personalPrayers: growth.personalPrayers.map((p) =>
        p.id === id
          ? { ...p, answeredAt: p.answeredAt ? undefined : new Date().toISOString() }
          : p
      ),
    });
  };

  const handleDeletePrayer = (id: string) => {
    persistGrowth({
      ...growth,
      personalPrayers: growth.personalPrayers.filter((p) => p.id !== id),
    });
  };

  const filteredPrayers = useMemo(() => {
    return growth.personalPrayers.filter((p) => {
      if (prayerFilter === 'active') return !p.answeredAt;
      if (prayerFilter === 'answered') return Boolean(p.answeredAt);
      return true;
    });
  }, [growth.personalPrayers, prayerFilter]);

  const handleCopyGuide = async (guideId: string) => {
    const guide = WEEKLY_STUDY_GUIDES.find((g) => g.id === guideId);
    if (!guide) return;
    const lines = [
      `*${FELLOWSHIP_META.fullTitle}*`,
      `📖 *${guide.weekLabel}: ${guide.title}*`,
      `Theme Verse: ${guide.themeVerse}`,
      '',
      guide.summary,
      '',
      '*Key Scriptures:*',
      ...guide.passages.map((p) => `• ${p.ref} — ${p.note}`),
      '',
      '*Reflection Prompts:*',
      ...guide.discussionPrompts.map((q, i) => `${i + 1}. ${q}`),
      '',
      `Join & read together: ${FELLOWSHIP_META.websiteUrl}#bible`,
    ];
    const ok = await copyTextWithFallback(lines.join('\n'));
    if (!ok) return;
    setCopiedGuideId(guideId);
    window.setTimeout(() => setCopiedGuideId(null), 2200);
  };

  const tabs: Array<{ id: GrowSubTab; label: string; icon: typeof CalendarCheck }> = [
    { id: 'plans', label: 'Reading Plans', icon: CalendarCheck },
    { id: 'quiz', label: 'Quiz & Badges', icon: Award },
    { id: 'memory', label: 'Memory Cards', icon: Sparkles },
    { id: 'prayers', label: 'My Prayers', icon: HeartHandshake },
    { id: 'guides', label: 'Study Guides', icon: BookOpen },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Streak badge */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#D4AF37]/25 pb-5">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#B08A24]">
            Daily Consistency &amp; Growth
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl tracking-[0.04em]">
            Grow Together
          </h1>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 border text-xs ${
            isNight
              ? 'bg-[#201A10] border-[#D4AF37]/45 text-[#EED486]'
              : 'bg-[#FFF9E8] border-[#D4AF37]/60 text-[#7F5E10]'
          }`}
        >
          <Flame className="w-4 h-4 text-[#D4AF37]" />
          <span className="font-semibold tabular-nums">
            {growth.streakCount} {growth.streakCount === 1 ? 'Day' : 'Days'} Streak
          </span>
        </div>
      </div>

      {/* Sub-tab navigation */}
      <div className="flex flex-nowrap overflow-x-auto gap-1.5 pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                active
                  ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                  : `${surface} hover:border-[#D4AF37]`
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* BIBLE-ONLY QUIZ, TOKENS, CARDS & PROGRESSIVE BADGES */}
      {subTab === 'quiz' && (
        <BibleQuizAndBadgesPanel
          isNight={isNight}
          notesCount={notesCount}
          highlightsCount={highlightsCount}
          plansCompletedCount={plansCompletedCount}
        />
      )}

      {/* 1. READING PLANS */}
      {subTab === 'plans' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {READING_PLANS.map((plan) => {
              const done = (growth.completedDays[plan.id] ?? []).length;
              const pct = Math.round((done / plan.days.length) * 100);
              const selected = plan.id === activePlan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setActivePlanId(plan.id)}
                  className={`text-left p-4 border transition-colors space-y-2 cursor-pointer ${
                    selected
                      ? isNight
                        ? 'bg-[#1E1910] border-[#D4AF37]'
                        : 'bg-[#FFFBF0] border-[#D4AF37]'
                      : `${surface} hover:border-[#D4AF37]/70`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm tracking-[0.04em]">{plan.title}</span>
                    <span className={`text-[10px] uppercase tracking-[0.1em] ${muted}`}>
                      {plan.durationLabel}
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${muted}`}>{plan.subtitle}</p>
                  <div className="pt-1 space-y-1">
                    <div className={`h-1.5 w-full overflow-hidden ${isNight ? 'bg-[#2A251D]' : 'bg-[#ECE6D9]'}`}>
                      <div
                        className="h-full bg-[#D4AF37] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className={`text-[10px] tabular-nums ${muted}`}>
                      {done} of {plan.days.length} completed ({pct}%)
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active plan day-by-day checklist */}
          <div className={`p-5 border space-y-4 ${surface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg tracking-[0.04em]">{activePlan.title}</h2>
                <p className={`text-xs ${muted}`}>
                  Progress: {completedForActive.length}/{activePlan.days.length} days ({pctComplete}%)
                </p>
              </div>
              {nextUnreadDay && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenScripture(nextUnreadDay.book, nextUnreadDay.chapter, nextUnreadDay.verse)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer"
                >
                  <span>Read Day {nextUnreadDay.day}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="divide-y divide-[#D4AF37]/15 max-h-[420px] overflow-y-auto">
              {activePlan.days.map((d) => {
                const isDone = completedForActive.includes(d.day);
                return (
                  <div
                    key={d.day}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => persistGrowth(togglePlanDay(growth, activePlan.id, d.day))}
                      aria-label={`Mark Day ${d.day} ${isDone ? 'incomplete' : 'complete'}`}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                    >
                      <span
                        className={`w-5 h-5 shrink-0 inline-flex items-center justify-center border transition-colors ${
                          isDone
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                            : isNight
                            ? 'border-[#3B3429] group-hover:border-[#D4AF37]'
                            : 'border-[#CFC7B7] group-hover:border-[#D4AF37]'
                        }`}
                      >
                        {isDone && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-xs sm:text-sm truncate ${isDone ? 'line-through opacity-60' : 'font-medium'}`}>
                          Day {d.day}: {d.title}
                        </p>
                        <p className={`text-[11px] ${muted}`}>{d.refLabel}</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenScripture(d.book, d.chapter, d.verse)}
                      className="shrink-0 text-[11px] text-[#B08A24] hover:underline cursor-pointer"
                    >
                      Open →
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. SCRIPTURE MEMORY CARDS */}
      {subTab === 'memory' && currentCard && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-xs ${muted}`}>
              Card {(cardIndex % memoryDeck.length) + 1} of {memoryDeck.length} ·{' '}
              {growth.masteredMemoryRefs.length} mastered
              {currentCard.fromHighlight ? ' · From your Highlights' : ' · Fellowship Core Verse'}
            </p>
            <div className="inline-flex border border-[#D4AF37]/35 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setMemoryMode('flip');
                  setCardFlipped(false);
                }}
                className={`px-3 py-1 cursor-pointer ${
                  memoryMode === 'flip'
                    ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                    : muted
                }`}
              >
                Flip Card
              </button>
              <button
                type="button"
                onClick={() => {
                  setMemoryMode('blank');
                  setCardFlipped(false);
                }}
                className={`px-3 py-1 cursor-pointer ${
                  memoryMode === 'blank'
                    ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                    : muted
                }`}
              >
                Fill Blanks
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCardFlipped((v) => !v)}
            className={`w-full min-h-[220px] p-6 sm:p-8 border border-l-2 border-l-[#D4AF37] text-center flex flex-col items-center justify-center gap-4 transition-colors cursor-pointer ${surface}`}
          >
            <span className="font-display text-sm tracking-[0.12em] uppercase text-[#B08A24]">
              {currentCard.ref}
            </span>
            {memoryMode === 'flip' && !cardFlipped ? (
              <p className={`text-xs sm:text-sm ${muted}`}>
                Say the verse aloud from memory, then tap to reveal.
              </p>
            ) : memoryMode === 'blank' && !cardFlipped ? (
              <p className="font-serif text-base sm:text-lg leading-[1.85] max-w-xl">
                “{buildMaskedVerseText(currentCard.text)}”
                <span className={`block mt-3 font-sans text-[11px] ${muted}`}>
                  Tap to reveal the full verse
                </span>
              </p>
            ) : (
              <p className="font-serif text-base sm:text-lg italic leading-[1.85] max-w-xl">
                “{currentCard.text}”
              </p>
            )}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCardFlipped(false);
                  setCardIndex((i) => (i - 1 + memoryDeck.length) % memoryDeck.length);
                }}
                className={`px-3.5 py-2 text-xs border cursor-pointer ${surface} hover:border-[#D4AF37]`}
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  setCardFlipped(false);
                  setCardIndex((i) => (i + 1) % memoryDeck.length);
                }}
                className={`px-3.5 py-2 text-xs border cursor-pointer ${surface} hover:border-[#D4AF37]`}
              >
                Next Verse
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleMastered(currentCard.ref)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border cursor-pointer ${
                  isCardMastered
                    ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                    : `${surface} hover:border-[#D4AF37]`
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isCardMastered ? 'Mastered' : 'Mark Mastered'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenScripture(currentCard.book, currentCard.chapter, currentCard.verse)
                }
                className="px-3 py-2 text-xs text-[#B08A24] hover:underline cursor-pointer"
              >
                Read in Bible →
              </button>
            </div>
          </div>
          <p className={`text-[11px] ${muted}`}>
            Tip: Highlight any verse while reading to automatically add it to your Memory Cards.
          </p>
        </div>
      )}

      {/* 3. PERSONAL PRAYER LIST */}
      {subTab === 'prayers' && (
        <div className="space-y-5">
          <form onSubmit={handleAddPrayer} className={`p-4 sm:p-5 border space-y-3 ${surface}`}>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#B08A24] font-medium">
              Add a Private Prayer Point (Saved on Your Device)
            </p>
            <input
              type="text"
              required
              value={prayerTitle}
              onChange={(e) => setPrayerTitle(e.target.value)}
              placeholder="What are you praying for? (e.g. Peace & wisdom for exams)"
              className={`w-full px-3 py-2.5 text-base sm:text-xs border focus:outline-none focus:border-[#D4AF37] ${surface}`}
            />
            <textarea
              rows={2}
              value={prayerDetails}
              onChange={(e) => setPrayerDetails(e.target.value)}
              placeholder="Optional scripture promise or details..."
              className={`w-full px-3 py-2 text-base sm:text-xs border focus:outline-none focus:border-[#D4AF37] resize-y ${surface}`}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {PRAYER_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPrayerCategory(cat)}
                    className={`px-2.5 py-1 text-[11px] border cursor-pointer ${
                      prayerCategory === cat
                        ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907] font-medium'
                        : `${surface} hover:border-[#D4AF37]`
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Prayer</span>
              </button>
            </div>
          </form>

          <div className="flex items-center gap-1.5">
            {(['active', 'answered', 'all'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPrayerFilter(f)}
                className={`px-3 py-1.5 text-xs border cursor-pointer capitalize ${
                  prayerFilter === f
                    ? isNight
                      ? 'bg-[#D4AF37] text-[#0A0907] border-[#D4AF37] font-medium'
                      : 'bg-[#1C1917] text-[#FAF8F3] border-[#1C1917]'
                    : `${surface} hover:border-[#D4AF37]`
                }`}
              >
                {f} (
                {
                  growth.personalPrayers.filter((p) =>
                    f === 'active' ? !p.answeredAt : f === 'answered' ? Boolean(p.answeredAt) : true
                  ).length
                }
                )
              </button>
            ))}
          </div>

          {filteredPrayers.length === 0 ? (
            <div className={`p-8 border text-center text-xs ${surface} ${muted}`}>
              {prayerFilter === 'answered'
                ? 'No answered prayers marked yet. When God answers, tap "Mark Answered" to celebrate!'
                : 'Your private prayer list is empty. Add your first prayer point above.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPrayers.map((p) => {
                const answered = Boolean(p.answeredAt);
                return (
                  <article key={p.id} className={`p-4 border space-y-2 ${surface}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className={`text-sm font-medium ${answered ? 'text-[#B08A24]' : ''}`}>
                          {p.title}
                        </p>
                        <p className={`text-[11px] ${muted}`}>
                          {p.category} ·{' '}
                          {answered ? 'Answered ✓' : `Added ${new Date(p.createdAt).toLocaleDateString()}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePrayer(p.id)}
                        aria-label="Delete prayer"
                        className={`p-1 ${muted} hover:text-[#9A3412] cursor-pointer`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {p.details && (
                      <p className={`text-xs leading-relaxed whitespace-pre-line ${muted}`}>
                        {p.details}
                      </p>
                    )}
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleAnswered(p.id)}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                          answered ? muted : 'text-[#B08A24] hover:underline'
                        }`}
                      >
                        {answered ? (
                          <>
                            <RotateCcw className="w-3 h-3" />
                            <span>Move back to Active</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark Answered</span>
                          </>
                        )}
                      </button>
                      {answered && onShareAsTestimony && (
                        <button
                          type="button"
                          onClick={() =>
                            onShareAsTestimony({
                              title: p.title,
                              body: `Praise God! I had been praying for: ${p.title}.${
                                p.details ? ` ${p.details}` : ''
                              } God answered my prayer!`,
                            })
                          }
                          className="text-[11px] font-medium text-[#B08A24] hover:underline cursor-pointer"
                        >
                          Share as Testimony →
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. WEEKLY FELLOWSHIP STUDY GUIDES */}
      {subTab === 'guides' && (
        <div className="space-y-4">
          {WEEKLY_STUDY_GUIDES.map((guide) => (
            <article key={guide.id} className={`p-5 border space-y-4 ${surface}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#B08A24]">
                    {guide.weekLabel} · {guide.themeVerse}
                  </p>
                  <h2 className="mt-1 font-display text-lg tracking-[0.04em]">{guide.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyGuide(guide.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border cursor-pointer ${surface} hover:border-[#D4AF37]`}
                >
                  {copiedGuideId === guide.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Copied for WhatsApp</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#B08A24]" />
                      <span>Copy for WhatsApp</span>
                    </>
                  )}
                </button>
              </div>

              <p className={`text-sm leading-relaxed ${muted}`}>{guide.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {guide.passages.map((p) => (
                  <button
                    key={p.ref}
                    type="button"
                    onClick={() => onOpenScripture(p.book, p.chapter, p.verse)}
                    className={`text-left p-3 border transition-colors cursor-pointer ${
                      isNight
                        ? 'bg-[#191610] border-[#2E2921] hover:border-[#D4AF37]'
                        : 'bg-[#FAF8F3] border-[#E4DDD0] hover:border-[#D4AF37]'
                    }`}
                  >
                    <p className="text-xs font-medium text-[#B08A24]">{p.ref}</p>
                    <p className={`mt-0.5 text-[11px] leading-snug ${muted}`}>{p.note}</p>
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-[#D4AF37]/20">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[#B08A24]">
                  Discussion &amp; Reflection Prompts
                </p>
                <ol className="list-decimal list-inside space-y-1 text-xs sm:text-sm leading-relaxed">
                  {guide.discussionPrompts.map((prompt, idx) => (
                    <li key={idx}>{prompt}</li>
                  ))}
                </ol>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
