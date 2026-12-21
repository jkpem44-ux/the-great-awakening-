import { useMemo, useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import {
  FELLOWSHIP_META,
  FELLOWSHIP_SCHEDULE,
  FELLOWSHIP_STRUCTURE_INTRO,
  type FellowshipScheduleItem,
} from '../data/fellowshipData';
import { downloadFellowshipIcs } from '../utils/calendar';

type ScheduleFilter = 'all' | 'revival' | 'fasting' | 'clinic';

const FILTER_OPTIONS: { id: ScheduleFilter; label: string }[] = [
  { id: 'all', label: 'All Nights' },
  { id: 'revival', label: 'Revival' },
  { id: 'fasting', label: 'Fasting & Revival' },
  { id: 'clinic', label: 'Prayer Clinic' },
];

export function ScheduleSection() {
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const [addedId, setAddedId] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    if (filter === 'all') return FELLOWSHIP_SCHEDULE;
    return FELLOWSHIP_SCHEDULE.filter((item) => item.category === filter);
  }, [filter]);

  const handleDownloadIcs = (item: FellowshipScheduleItem) => {
    downloadFellowshipIcs(item);
    setAddedId(item.id);
    setTimeout(() => setAddedId(null), 2400);
  };

  return (
    <section
      id="schedule"
      className="bg-[#0B0A08] text-[#F4EFE6] py-20 md:py-28 border-y border-[#D4AF37]/20 scroll-mt-16"
    >
      <div className="max-w-6xl mx-auto px-6 md:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Editorial heading & intro */}
          <div className="lg:col-span-5">
            <p className="text-xs tracking-[0.14em] text-[#D4AF37]">
              Chapter Three · Weekly Rhythm
            </p>
            <h2 className="mt-4 font-display text-3xl md:text-4xl tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
              Structure of How We Do Things
            </h2>
            <p className="mt-6 text-[15px] md:text-base leading-[1.8] text-[#D2C9B8]">
              {FELLOWSHIP_STRUCTURE_INTRO}
            </p>
            <div className="mt-8 pt-6 border-t border-white/10 text-xs tracking-[0.06em] text-[#B8AE9B] space-y-1.5">
              <p>Fellowship Time · <span className="tabular-nums text-[#F4EFE6]">{FELLOWSHIP_META.meetingTime}</span></p>
              <p>Weekly Nights · <span className="text-[#F4EFE6]">{FELLOWSHIP_META.meetingDaysShort}</span></p>
            </div>
          </div>

          {/* Interactive fellowship timetable */}
          <div className="lg:col-span-7">
            <div
              role="tablist"
              aria-label="Filter fellowship nights"
              className="flex flex-wrap items-center gap-2 pb-6 border-b border-white/10"
            >
              {FILTER_OPTIONS.map((option) => {
                const active = filter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(option.id)}
                    className={`px-3.5 py-2 text-xs tracking-[0.04em] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#D4AF37] text-[#0A0907] font-medium'
                        : 'text-[#CFC7B6] hover:text-white border border-white/15 hover:border-[#D4AF37]/50'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-white/10">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="py-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="font-display text-lg md:text-xl tracking-[0.04em] text-[#F5E7BA]">
                        {item.day}
                      </h3>
                      <span aria-hidden="true" className="text-[#D4AF37]/60">
                        ·
                      </span>
                      <span className="text-sm text-[#FAF5E9]">{item.title}</span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#BFB5A3] max-w-xl">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <span className="text-xs tracking-[0.06em] text-[#EED486] tabular-nums whitespace-nowrap">
                      {item.time}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadIcs(item)}
                      className="inline-flex items-center gap-1.5 text-xs text-[#CFC7B6] hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      {addedId === item.id ? 'Reminder saved' : 'Add to calendar'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
