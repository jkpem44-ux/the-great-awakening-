import { BookMarked, Calendar, HeartHandshake, Home, Menu, MessageSquareQuote, Sun } from 'lucide-react';

interface MobileBottomNavProps {
  activeHash: string;
  drawerOpen: boolean;
  isAppMode?: boolean;
  onNavigateHome: () => void;
  onNavigateHash: (hash: string) => void;
  onOpenMenu: () => void;
}

export function MobileBottomNav({
  activeHash,
  drawerOpen,
  isAppMode = false,
  onNavigateHome,
  onNavigateHash,
  onOpenMenu,
}: MobileBottomNavProps) {
  const isBible = activeHash === '#bible' || activeHash.startsWith('#bible?');
  const isPrayer = activeHash === '#prayer-request';
  const isScripture = activeHash === '#daily-scripture';
  const isSchedule = activeHash === '#schedule';
  const isTestimonies = activeHash === '#testimonies';
  const isHome = !drawerOpen && !isBible && !isPrayer && !isScripture && !isSchedule && !isTestimonies;

  const baseClass =
    'flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-[11px] tracking-[0.02em] transition-colors cursor-pointer';

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E4DDD0] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="h-16 flex items-center px-1">
        <button
          type="button"
          onClick={onNavigateHome}
          className={`${baseClass} ${isHome ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
        >
          <Home className={`w-5 h-5 ${isHome ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
          <span>Home</span>
        </button>

        {isAppMode ? (
          <>
            <button
              type="button"
              onClick={() => onNavigateHash('#bible')}
              className={`${baseClass} ${isBible ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
            >
              <BookMarked className={`w-5 h-5 ${isBible ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span>Bible</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateHash('#prayer-request')}
              className={`${baseClass} ${isPrayer ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
            >
              <HeartHandshake className={`w-5 h-5 ${isPrayer ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span>Prayers</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onNavigateHash('#schedule')}
              className={`${baseClass} ${isSchedule ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
            >
              <Calendar className={`w-5 h-5 ${isSchedule ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span>Schedule</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateHash('#testimonies')}
              className={`${baseClass} ${isTestimonies ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
            >
              <MessageSquareQuote className={`w-5 h-5 ${isTestimonies ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              <span>Stories</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onNavigateHash('#daily-scripture')}
          className={`${baseClass} ${isScripture ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
        >
          <Sun className={`w-5 h-5 ${isScripture ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
          <span>Scripture</span>
        </button>

        <button
          type="button"
          onClick={onOpenMenu}
          aria-expanded={drawerOpen}
          className={`${baseClass} ${drawerOpen ? 'text-[#8A6510] font-semibold' : 'text-[#6B6257]'}`}
        >
          <Menu className={`w-5 h-5 ${drawerOpen ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
}
