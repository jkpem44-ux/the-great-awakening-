import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  MessageCircle,
} from 'lucide-react';
import { getTodaysDailyScripture } from '../data/dailyVerses';
import { FELLOWSHIP_META, FELLOWSHIP_SCHEDULE } from '../data/fellowshipData';
import type { TestimonyRecord } from '../lib/testimoniesService';
import type { PrayerRequestRecord } from '../lib/prayerRequestsService';
import type { DevotionRecord } from '../lib/devotionsService';
import { getNextFellowshipStatus } from '../utils/timezone';
import { copyTextWithFallback } from '../utils/deviceAndClipboard';

interface AdminOverviewTabProps {
  testimonies: TestimonyRecord[];
  prayerRequests: PrayerRequestRecord[];
  devotions: DevotionRecord[];
  adminCount: number;
  onOpenTab: (tab: 'testimonies' | 'prayers' | 'devotions' | 'admins') => void;
}

export function AdminOverviewTab({
  testimonies,
  prayerRequests,
  devotions,
  adminCount,
  onOpenTab,
}: AdminOverviewTabProps) {
  const [includePraise, setIncludePraise] = useState(true);
  const [customNote, setCustomNote] = useState('');
  const [copied, setCopied] = useState(false);

  const pendingTestimonies = testimonies.filter((t) => t.status === 'pending').length;
  const approvedTestimonies = testimonies.filter((t) => t.status === 'approved').length;
  const newPrayers = prayerRequests.filter((p) => p.status === 'new').length;
  const activePraying = prayerRequests.filter((p) => p.status === 'praying').length;
  const answeredPrayers = prayerRequests.filter((p) => p.status === 'answered').length;
  const latestApprovedTestimony = testimonies.find((t) => t.status === 'approved');

  const todayScripture = useMemo(() => getTodaysDailyScripture(new Date()), []);
  const nextMeeting = useMemo(() => getNextFellowshipStatus(FELLOWSHIP_SCHEDULE, new Date()), []);

  const bulletinText = useMemo(() => {
    const lines = [
      `🔥 *${FELLOWSHIP_META.fullTitle.toUpperCase()}*`,
      `${FELLOWSHIP_META.motto.join(' · ')} (${FELLOWSHIP_META.scriptureRef})`,
      '',
      `📖 *Today’s Scripture — ${todayScripture.verse.ref}*`,
      `“${todayScripture.verse.text}”`,
      '',
    ];

    if (nextMeeting) {
      lines.push(`⏰ *Next Fellowship:* ${nextMeeting.headline}`);
      lines.push(`Base Time: ${FELLOWSHIP_META.meetingTime} (${FELLOWSHIP_META.meetingDaysShort})`);
      lines.push('');
    }

    if (includePraise && latestApprovedTestimony) {
      lines.push(`🙌 *Praise Highlight — ${latestApprovedTestimony.name}*`);
      lines.push(latestApprovedTestimony.excerpt);
      lines.push('');
    }

    if (customNote.trim()) {
      lines.push(`📢 *Leader’s Note:*`);
      lines.push(customNote.trim());
      lines.push('');
    }

    lines.push('Read the Bible (32 versions + Study Notes), send prayer requests & share testimonies:');
    lines.push(FELLOWSHIP_META.websiteUrl);

    return lines.join('\n');
  }, [todayScripture, nextMeeting, includePraise, latestApprovedTestimony, customNote]);

  const handleCopy = async () => {
    const ok = await copyTextWithFallback(bulletinText);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(bulletinText)}`;

  return (
    <div className="p-5 sm:p-7 space-y-6 bg-[#FAF8F3] text-[#1C1917]">
      {/* At-a-glance follow-up counters */}
      <div className="space-y-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#7F5E10]">
            Follow-Up Snapshot
          </p>
          <h3 className="mt-0.5 font-display text-xl tracking-[0.04em]">
            Fellowship Desk at a Glance
          </h3>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onOpenTab('prayers')}
            className="text-left p-4 bg-white border border-[#D9D1C2] hover:border-[#7F5E10] transition-colors cursor-pointer"
          >
            <p className="text-[11px] uppercase tracking-[0.08em] text-[#6B6257]">
              New Prayers
            </p>
            <p className="mt-1 font-display text-2xl tabular-nums text-[#1C1917]">
              {newPrayers}
            </p>
            <p className="mt-1 text-[11px] text-[#7F5E10] inline-flex items-center gap-1">
              <span>{activePraying} praying</span>
              <ArrowRight className="w-3 h-3" />
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenTab('testimonies')}
            className="text-left p-4 bg-white border border-[#D9D1C2] hover:border-[#7F5E10] transition-colors cursor-pointer"
          >
            <p className="text-[11px] uppercase tracking-[0.08em] text-[#6B6257]">
              Pending Testimonies
            </p>
            <p className="mt-1 font-display text-2xl tabular-nums text-[#1C1917]">
              {pendingTestimonies}
            </p>
            <p className="mt-1 text-[11px] text-[#7F5E10] inline-flex items-center gap-1">
              <span>{approvedTestimonies} live</span>
              <ArrowRight className="w-3 h-3" />
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenTab('prayers')}
            className="text-left p-4 bg-white border border-[#D9D1C2] hover:border-[#7F5E10] transition-colors cursor-pointer"
          >
            <p className="text-[11px] uppercase tracking-[0.08em] text-[#6B6257]">
              Answered Prayers
            </p>
            <p className="mt-1 font-display text-2xl tabular-nums text-[#7F5E10]">
              {answeredPrayers}
            </p>
            <p className="mt-1 text-[11px] text-[#6B6257]">Praise reports</p>
          </button>

          <button
            type="button"
            onClick={() => onOpenTab('devotions')}
            className="text-left p-4 bg-white border border-[#D9D1C2] hover:border-[#7F5E10] transition-colors cursor-pointer"
          >
            <p className="text-[11px] uppercase tracking-[0.08em] text-[#6B6257]">
              Devotions / Team
            </p>
            <p className="mt-1 font-display text-2xl tabular-nums text-[#1C1917]">
              {devotions.length}
            </p>
            <p className="mt-1 text-[11px] text-[#6B6257]">{adminCount} active admins</p>
          </button>
        </div>
      </div>

      {/* One-Tap WhatsApp Channel Bulletin Generator */}
      <div className="p-5 bg-white border border-[#D9D1C2] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#7F5E10]">
              Channel &amp; Group Tool
            </p>
            <h4 className="mt-0.5 font-display text-lg tracking-[0.04em]">
              One-Tap WhatsApp Bulletin
            </h4>
          </div>
          {latestApprovedTestimony && (
            <label className="inline-flex items-center gap-2 text-xs text-[#4E463B] cursor-pointer">
              <input
                type="checkbox"
                checked={includePraise}
                onChange={(e) => setIncludePraise(e.target.checked)}
                className="accent-[#7F5E10]"
              />
              <span>Include latest testimony</span>
            </label>
          )}
        </div>

        <input
          type="text"
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder="Optional announcement (e.g. Tonight is our Fasting & Revival Night — come expecting!)"
          className="w-full px-3 py-2 text-sm bg-[#FAF8F3] border border-[#CFC7B7] focus:outline-none focus:border-[#7F5E10]"
        />

        <pre className="p-4 bg-[#FAF8F3] border border-[#E4DDD0] text-xs leading-relaxed whitespace-pre-wrap font-sans text-[#1C1917] max-h-60 overflow-y-auto">
          {bulletinText}
        </pre>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-[#1C1917] text-[#FAF5E9] hover:bg-[#332E26] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Copied — Ready to Paste!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#EED486]" />
                <span>Copy for WhatsApp Channel</span>
              </>
            )}
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Open in WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
