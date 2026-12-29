import { useEffect, useState } from 'react';
import { Award, Check, Flame, Sparkles } from 'lucide-react';
import {
  getStreakSnapshot,
  subscribeStreakChanges,
  type StreakSnapshot,
} from '../utils/fellowshipStreak';

interface FellowshipStreakCardProps {
  onKeepStreakGoing: () => void;
}

export function FellowshipStreakCard({ onKeepStreakGoing }: FellowshipStreakCardProps) {
  const [snap, setSnap] = useState<StreakSnapshot>(() => getStreakSnapshot());

  useEffect(() => {
    setSnap(getStreakSnapshot());
    return subscribeStreakChanges(setSnap);
  }, []);

  const isLit = snap.currentStreak > 0;

  return (
    <section
      aria-label="Your daily fellowship streak"
      className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 sm:p-5 shadow-[0_6px_18px_rgba(28,25,23,0.05)] space-y-3.5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
              snap.checkedInToday
                ? 'bg-gradient-to-br from-[#2B200E] to-[#120F09] border border-[#D4AF37]/70 shadow-[0_6px_16px_rgba(212,175,55,0.25)]'
                : 'bg-[#F3EFE6] border border-[#E4DAC6]'
            }`}
          >
            <Flame
              className={`w-6 h-6 ${
                snap.checkedInToday
                  ? 'text-[#EED486] fill-[#D4AF37]'
                  : isLit
                    ? 'text-[#B45309]'
                    : 'text-[#8B8174]'
              }`}
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <p className="font-display text-lg sm:text-xl tracking-[0.03em] text-[#1C1917] tabular-nums">
                {snap.currentStreak} {snap.currentStreak === 1 ? 'Day' : 'Days'}
              </p>
              {snap.currentBadge ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7F5E10]">
                  <Award className="w-3.5 h-3.5" />
                  <span>{snap.currentBadge.title}</span>
                </span>
              ) : (
                <span className="text-xs text-[#7F5E10] font-medium">Fellowship Streak</span>
              )}
            </div>
            <p className="text-xs text-[#6B6257] leading-snug">{snap.encouragement}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onKeepStreakGoing}
          className={`shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap ${
            snap.checkedInToday
              ? 'bg-[#F3EFE6] border border-[#D4AF37]/50 text-[#7F5E10] hover:bg-[#EAE1CE]'
              : 'bg-[#1C1917] text-[#EED486] hover:bg-[#322C25]'
          }`}
        >
          {snap.checkedInToday ? (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Today Done</span>
            </>
          ) : (
            <>
              <Flame className="w-3.5 h-3.5" />
              <span>Read Now</span>
            </>
          )}
        </button>
      </div>

      {/* 7-Day Flame Week Strip */}
      <div className="grid grid-cols-7 gap-1.5 pt-0.5">
        {snap.weekDays.map((day) => (
          <div key={day.iso} className="flex flex-col items-center gap-1">
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold transition-all ${
                day.done
                  ? 'bg-[#1C1917] text-[#EED486] border border-[#D4AF37]/70'
                  : day.isToday
                    ? 'bg-[#FBF4DC] text-[#7F5E10] border-2 border-dashed border-[#D4AF37]'
                    : 'bg-[#F3EFE6] text-[#8B8174] border border-[#E4DAC6]'
              }`}
              aria-label={`${day.iso}${day.done ? ' completed' : ''}`}
            >
              {day.done ? <Check className="w-3.5 h-3.5" /> : day.label}
            </span>
            <span
              className={`text-[10px] ${
                day.isToday ? 'font-semibold text-[#7F5E10]' : 'text-[#8B8174]'
              }`}
            >
              {day.isToday ? 'Today' : day.label}
            </span>
          </div>
        ))}
      </div>

      {/* Milestone Progress Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-[#6B6257] tabular-nums">
          <span>
            Next milestone: <strong className="text-[#1C1917]">{snap.nextMilestone.title}</strong> (
            {snap.nextMilestone.days} days)
          </span>
          <span>Best: {snap.bestStreak}d</span>
        </div>
        <div className="h-2 w-full rounded-full bg-[#EFE8DA] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#B88D1D] to-[#EED486] transition-all duration-500"
            style={{ width: `${snap.currentStreak === 0 ? 4 : snap.progressPercent}%` }}
          />
        </div>
      </div>
    </section>
  );
}
