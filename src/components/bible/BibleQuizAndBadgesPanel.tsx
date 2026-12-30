import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Highlighter,
  HelpCircle,
  Layers,
  Lock,
  PenLine,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  BADGE_CATEGORY_META,
  BIBLE_QUIZ_QUESTIONS,
  computeProgressiveBadges,
  SCRIPTURE_CARDS,
  type BadgeCategoryId,
  type ScriptureCardItem,
} from '../../data/faithGrowthData';
import {
  loadFaithGrowthState,
  recordQuizResult,
  subscribeFaithGrowth,
  syncStudyMilestones,
  unlockScriptureCard,
  type FaithGrowthState,
} from '../../utils/faithGrowthStorage';
import {
  loadUserPreferences,
  subscribeUserPreferences,
} from '../../utils/userPreferences';
import { OPEN_SETTINGS_EVENT } from '../AppSettingsModal';

interface BibleQuizAndBadgesPanelProps {
  isNight: boolean;
  notesCount: number;
  highlightsCount: number;
  plansCompletedCount: number;
}

type InnerView = 'quiz' | 'badges' | 'cards';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function BibleQuizAndBadgesPanel({
  isNight,
  notesCount,
  highlightsCount,
  plansCompletedCount,
}: BibleQuizAndBadgesPanelProps) {
  const [innerView, setInnerView] = useState<InnerView>('quiz');
  const [growth, setGrowth] = useState<FaithGrowthState>(() => loadFaithGrowthState());
  const [gamesEnabled, setGamesEnabled] = useState<boolean>(
    () => loadUserPreferences().gamesEnabled
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedCard, setSelectedCard] = useState<ScriptureCardItem | null>(null);

  // Randomized quiz-only round (6 fresh questions per round, Bible knowledge + Scripture memory)
  const [quizRound, setQuizRound] = useState(() =>
    shuffle(BIBLE_QUIZ_QUESTIONS).slice(0, 6)
  );
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctIds, setCorrectIds] = useState<string[]>([]);
  const [quizDone, setQuizDone] = useState(false);

  useEffect(() => {
    const unsubGrowth = subscribeFaithGrowth(setGrowth);
    const unsubPrefs = subscribeUserPreferences((p) => setGamesEnabled(p.gamesEnabled));
    return () => {
      unsubGrowth();
      unsubPrefs();
    };
  }, []);

  const effectiveCounts = useMemo(
    () => ({
      notes: Math.max(notesCount, growth.notesMilestoneMax),
      highlights: Math.max(highlightsCount, growth.highlightsMilestoneMax),
      plans: Math.max(plansCompletedCount, growth.completedPlansCount),
    }),
    [
      notesCount,
      highlightsCount,
      plansCompletedCount,
      growth.notesMilestoneMax,
      growth.highlightsMilestoneMax,
      growth.completedPlansCount,
    ]
  );

  const badgeStatuses = useMemo(
    () => computeProgressiveBadges(effectiveCounts),
    [effectiveCounts]
  );

  // Automatically award progressive badges (starting at 1+) whenever counts increase
  useEffect(() => {
    const earnedIds = badgeStatuses.filter((b) => b.earned).map((b) => b.id);
    const res = syncStudyMilestones({
      notes: effectiveCounts.notes,
      highlights: effectiveCounts.highlights,
      plansCompleted: effectiveCounts.plans,
      earnedBadgeIds: earnedIds,
    });
    if (res.newlyUnlockedCount > 0 && gamesEnabled) {
      setNotice(
        `Unlocked ${res.newlyUnlockedCount} new milestone badge${
          res.newlyUnlockedCount === 1 ? '' : 's'
        } (+${res.newlyUnlockedCount * 5} study tokens).`
      );
    }
  }, [badgeStatuses, effectiveCounts, gamesEnabled]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const surface = isNight
    ? 'bg-[#14120D] border-[#2E2921] text-[#F1EAE0]'
    : 'bg-white border-[#DFD7C8] text-[#1C1917]';
  const muted = isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]';
  const earnedBadgeCount = badgeStatuses.filter((b) => b.earned).length;
  const activeQuestion = quizRound[quizIndex];

  const handleAnswer = (optionIdx: number) => {
    if (selectedOption !== null || !activeQuestion) return;
    setSelectedOption(optionIdx);
    const isCorrect = optionIdx === activeQuestion.correctIndex;
    const nextCorrect = isCorrect ? [...correctIds, activeQuestion.id] : correctIds;
    if (isCorrect) setCorrectIds(nextCorrect);

    window.setTimeout(() => {
      if (quizIndex + 1 >= quizRound.length) {
        const pct = Math.round((nextCorrect.length / quizRound.length) * 100);
        const earned = nextCorrect.length * 4 + (pct === 100 ? 6 : 0);
        recordQuizResult(pct, nextCorrect, earned);
        setQuizDone(true);
        setNotice(
          `Quiz complete: ${nextCorrect.length}/${quizRound.length} (+${earned} study tokens).`
        );
      } else {
        setQuizIndex((i) => i + 1);
        setSelectedOption(null);
      }
    }, 900);
  };

  const handleNewRound = () => {
    setQuizRound(shuffle(BIBLE_QUIZ_QUESTIONS).slice(0, 6));
    setQuizIndex(0);
    setSelectedOption(null);
    setCorrectIds([]);
    setQuizDone(false);
  };

  const handleUnlockCard = (card: ScriptureCardItem) => {
    const res = unlockScriptureCard(card.id, card.costTokens);
    if (res.ok) {
      setSelectedCard(card);
      setNotice(`Unlocked "${card.title}" (${card.reference}).`);
    } else {
      setNotice(res.reason || 'Complete quizzes or study milestones to earn more tokens.');
    }
  };

  if (!gamesEnabled) {
    return (
      <div className={`border p-6 text-center space-y-3 ${surface}`}>
        <Award className="w-8 h-8 text-[#D4AF37] mx-auto opacity-80" />
        <h2 className="font-display text-lg tracking-[0.04em]">Quiet Study Mode Active</h2>
        <p className={`text-xs max-w-md mx-auto leading-relaxed ${muted}`}>
          Bible quizzes, tokens, and collectible cards are currently hidden to keep your reading quiet. Your notes, highlights, and study plan badges continue saving safely in the background.
        </p>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1C1917] text-[#EED486] hover:bg-[#322C25] cursor-pointer"
        >
          Manage in App Settings
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact stats bar */}
      <div className={`border p-4 flex flex-wrap items-center justify-between gap-3 ${surface}`}>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#B08A24]">
            Bible-Only Study Quiz &amp; Milestones · Non-Monetary
          </p>
          <p className={`text-xs mt-0.5 ${muted}`}>
            Test Bible knowledge &amp; Scripture memory offline, earn study tokens, and unlock milestone badges starting from your 1st action.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-xs font-medium">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#9A7418] tabular-nums">
            <Sparkles className="w-3.5 h-3.5" />
            {growth.tokens} tokens
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#D4AF37]/40 text-[#9A7418] tabular-nums">
            <Award className="w-3.5 h-3.5" />
            {earnedBadgeCount}/{badgeStatuses.length} badges
          </span>
        </div>
      </div>

      {/* Inner tabs: strictly Quiz, Badges, Cards (no arcade/unrelated mini-games) */}
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            { id: 'quiz', label: 'Bible Quiz', icon: HelpCircle },
            { id: 'badges', label: `Badges (${earnedBadgeCount})`, icon: Award },
            { id: 'cards', label: `Cards (${growth.unlockedCardIds.length})`, icon: Layers },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = innerView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setInnerView(item.id)}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 px-2 text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0A0907]'
                  : `${surface} hover:border-[#D4AF37]`
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className={`px-3.5 py-2.5 border text-xs ${
            isNight
              ? 'bg-[#201A10] border-[#D4AF37]/45 text-[#F5E7BA]'
              : 'bg-[#FFF9E8] border-[#D4AF37]/60 text-[#7F5E10]'
          }`}
        >
          {notice}
        </div>
      )}

      {/* QUIZ ONLY */}
      {innerView === 'quiz' && (
        <div className={`border p-5 space-y-4 ${surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`font-medium ${muted}`}>
              Randomized Bible Knowledge &amp; Scripture Memory Quiz
            </span>
            <span className="tabular-nums text-[#9A7418] font-medium">
              Best: {growth.quizBestScore}% · {quizDone ? 'Complete' : `Q${quizIndex + 1} / ${quizRound.length}`}
            </span>
          </div>

          {quizDone ? (
            <div className="py-6 text-center space-y-3">
              <Award className="w-10 h-10 text-[#D4AF37] mx-auto" />
              <h3 className="font-display text-xl tracking-[0.03em]">
                {correctIds.length} of {quizRound.length} Correct
              </h3>
              <p className={`text-xs max-w-sm mx-auto leading-relaxed ${muted}`}>
                Your best score and study tokens are saved offline and backed up automatically when signed in.
              </p>
              <button
                type="button"
                onClick={handleNewRound}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Start New Randomized Quiz
              </button>
            </div>
          ) : (
            activeQuestion && (
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-[#B08A24]">
                  <span>{activeQuestion.category}</span>
                </div>
                <p className="font-serif text-base sm:text-lg leading-relaxed">
                  {activeQuestion.question}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeQuestion.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    const isRight = idx === activeQuestion.correctIndex;
                    let cls = isNight
                      ? 'border-[#332E24] bg-[#1A1711] hover:border-[#D4AF37]'
                      : 'border-[#DFD7C8] bg-[#FAF8F3] hover:border-[#D4AF37]';
                    if (selectedOption !== null) {
                      if (isRight) {
                        cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200';
                      } else if (isPicked) {
                        cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200';
                      }
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={selectedOption !== null}
                        onClick={() => handleAnswer(idx)}
                        className={`text-left min-h-[44px] px-3.5 py-3 border text-xs sm:text-sm transition-colors cursor-pointer ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {selectedOption !== null && (
                  <p className="text-xs text-[#9A7418] leading-relaxed">
                    <strong>{activeQuestion.reference}:</strong> {activeQuestion.explanation}
                  </p>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* PROGRESSIVE MILESTONE BADGES (Starting from 1st action!) */}
      {innerView === 'badges' && (
        <div className="space-y-4">
          {(['notes', 'highlights', 'plans'] as BadgeCategoryId[]).map((cat) => {
            const meta = BADGE_CATEGORY_META[cat];
            const catBadges = badgeStatuses.filter((b) => b.category === cat);
            const current = effectiveCounts[cat];
            const nextTier = catBadges.find((b) => !b.earned);
            const Icon = cat === 'notes' ? PenLine : cat === 'highlights' ? Highlighter : BookOpen;
            const progressPct = nextTier
              ? Math.min(100, Math.round((current / nextTier.minCount) * 100))
              : 100;

            return (
              <div key={cat} className={`border p-4 space-y-3 ${surface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[#D4AF37]" />
                    <h3 className="font-display text-sm tracking-[0.04em]">{meta.label}</h3>
                  </div>
                  <span className="text-xs font-medium tabular-nums text-[#9A7418]">
                    {current} {current === 1 && meta.unit.endsWith('s') ? meta.unit.slice(0, -1) : meta.unit}
                    {nextTier ? ` · Next: ${nextTier.minCount}` : ' · All tiers earned'}
                  </span>
                </div>

                <div className={`h-1.5 w-full overflow-hidden ${isNight ? 'bg-[#2A251D]' : 'bg-[#ECE6D9]'}`}>
                  <div
                    className="h-full bg-[#D4AF37] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {catBadges.map((b) => (
                    <div
                      key={b.id}
                      className={`border p-2.5 space-y-1 ${
                        b.earned
                          ? isNight
                            ? 'border-[#D4AF37]/60 bg-[#201A10]'
                            : 'border-[#D4AF37] bg-[#FFFBF0]'
                          : isNight
                            ? 'border-[#2A251D] bg-[#100E0A] opacity-65'
                            : 'border-[#EAE2D3] bg-[#FAF8F3] opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#B08A24]">
                          {b.rangeLabel}
                        </span>
                        {b.earned ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <Lock className="w-3 h-3 opacity-50 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs font-semibold leading-tight">{b.title}</p>
                      <p className={`text-[10px] leading-snug ${muted}`}>{b.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* COLLECTIBLE SCRIPTURE CARDS */}
      {innerView === 'cards' && (
        <div className="space-y-4">
          {selectedCard && (
            <div className="border border-[#D4AF37] bg-[#12100B] text-[#FAF5E9] p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-[0.16em] text-[#D4AF37]">
                  {selectedCard.theme} · {selectedCard.reference}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCard(null)}
                  className="text-xs text-[#CFC7B6] hover:text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
              <h3 className="font-display text-lg text-[#F5E7BA]">{selectedCard.title}</h3>
              <p className="font-serif italic text-sm leading-relaxed text-[#FAF5E9]/95">
                “{selectedCard.verse}”
              </p>
              <p className="text-xs text-[#CFC7B6] leading-relaxed">{selectedCard.reflection}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SCRIPTURE_CARDS.map((card) => {
              const unlocked = growth.unlockedCardIds.includes(card.id);
              return (
                <div
                  key={card.id}
                  className={`border p-4 flex flex-col justify-between gap-3 ${
                    unlocked
                      ? isNight
                        ? 'border-[#D4AF37]/50 bg-[#18150E]'
                        : 'border-[#D4AF37]/70 bg-[#FFFBF0]'
                      : surface
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-[#B08A24]">
                        {card.theme}
                      </span>
                      {unlocked ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <span className={`inline-flex items-center gap-1 text-[10px] ${muted}`}>
                          <Lock className="w-3 h-3" />
                          {card.costTokens}
                        </span>
                      )}
                    </div>
                    <h4 className="font-display text-sm tracking-[0.03em]">{card.title}</h4>
                    <p className={`text-xs ${muted}`}>{card.reference}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => (unlocked ? setSelectedCard(card) : handleUnlockCard(card))}
                    className={`w-full min-h-[44px] py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer ${
                      unlocked
                        ? 'border border-[#D4AF37]/55 text-[#9A7418] hover:bg-[#D4AF37]/10'
                        : 'bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486]'
                    }`}
                  >
                    {unlocked ? 'Read Card' : `Unlock (${card.costTokens} tokens)`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
