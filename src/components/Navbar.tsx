import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookMarked,
  BookOpen,
  Calendar,
  ChevronDown,
  Film,
  Heart,
  HeartHandshake,
  History,
  Lock,
  Menu,
  MessageCircle,
  MessageSquareQuote,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import type { User as FirebaseAuthUser } from 'firebase/auth';
import { ShareButton } from './ShareButton';
import { BackgroundAudioPill } from './BackgroundAudioPill';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';

interface NavbarProps {
  onOpenBooklet: () => void;
  isAdmin?: boolean;
  authUser?: FirebaseAuthUser | null;
  onOpenAdmin?: () => void;
  drawerOpen?: boolean;
  onDrawerOpenChange?: (open: boolean) => void;
  onSelectOverviewTab?: (tab: 'about' | 'story' | 'leadership' | 'video') => void;
  hideHeader?: boolean;
  isAppMode?: boolean;
  onOpenSheet?: (sheet: 'schedule' | 'testimonies' | 'message') => void;
  onOpenSettings?: () => void;
}

const SECTION_LINKS = [
  { href: '#about', label: 'Who We Are' },
  { href: '#story', label: 'Our Story' },
  { href: '#leadership', label: 'Impact & Leader' },
  { href: '#video', label: 'Welcome Film' },
  { href: '#schedule', label: 'Schedule' },
  { href: '#testimonies', label: 'Testimonies' },
  { href: '#message', label: 'Message' },
];

export function Navbar({
  onOpenBooklet,
  isAdmin = false,
  onOpenAdmin,
  drawerOpen,
  onDrawerOpenChange,
  onSelectOverviewTab,
  hideHeader = false,
  isAppMode = false,
  onOpenSheet,
  onOpenSettings,
}: NavbarProps) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const [fellowshipMenuOpen, setFellowshipMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isDrawerOpen = drawerOpen ?? internalDrawerOpen;
  const setDrawerOpen = (open: boolean) => {
    setInternalDrawerOpen(open);
    onDrawerOpenChange?.(open);
  };

  useEffect(() => {
    const handleScroll = () => {
      const top = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(top > 24);
      setScrollProgress(docHeight > 0 ? Math.min(100, Math.max(0, (top / docHeight) * 100)) : 0);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!fellowshipMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setFellowshipMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFellowshipMenuOpen(false);
    };
    const handleBackOverlay = (event: Event) => {
      event.preventDefault();
      setFellowshipMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('ga-close-top-overlay', handleBackOverlay);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('ga-close-top-overlay', handleBackOverlay);
    };
  }, [fellowshipMenuOpen]);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const releaseLock = acquireBodyScrollLock();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen]);

  const handleOverviewNav = (tab: 'about' | 'story' | 'leadership' | 'video') => {
    onSelectOverviewTab?.(tab);
    setDrawerOpen(false);
    setFellowshipMenuOpen(false);
  };

  return (
    <>
      {!hideHeader && (
      <header
        className={`fixed top-0 left-0 right-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-200 ${
          isAppMode
            ? scrolled || isDrawerOpen
              ? 'bg-[#070705]/95 backdrop-blur-md border-b border-[#D4AF37]/20'
              : 'bg-[#070705]/85 backdrop-blur-sm border-b border-white/10'
            : scrolled || isDrawerOpen
              ? 'bg-[#FAF8F3]/98 backdrop-blur-md border-b border-[#CFC5B2]'
              : 'bg-[#FAF8F3] border-b border-[#DFD6C5]'
        }`}
      >
        {/* Whisper-thin reading depth indicator */}
        <div
          aria-hidden="true"
          className={`absolute bottom-0 left-0 h-[1.5px] transition-[width] duration-150 ease-out ${
            isAppMode ? 'bg-[#D4AF37]' : 'bg-[#8A6510]'
          }`}
          style={{ width: `${scrollProgress}%` }}
        />

        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-2 lg:gap-6">
          {/* Zone 1: Menu trigger on mobile + Brand logo mark & wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              aria-label={isDrawerOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isDrawerOpen}
              onClick={() => setDrawerOpen(!isDrawerOpen)}
              className={`md:hidden inline-flex items-center justify-center w-9 h-9 -ml-1 sm:ml-0 transition-colors cursor-pointer shrink-0 ${
                isAppMode
                  ? 'text-[#F5E7BA] hover:text-white'
                  : 'text-[#1C1917] hover:text-[#8A6510]'
              }`}
            >
              <Menu className="w-5 h-5" />
            </button>

            <a
              href="#top"
              className={`inline-flex items-center gap-2 sm:gap-2.5 font-display text-sm sm:text-base lg:text-lg tracking-[0.04em] sm:tracking-[0.06em] lg:tracking-[0.1em] transition-colors min-w-0 ${
                isAppMode
                  ? 'text-[#F5E7BA] hover:text-white'
                  : 'text-[#1C1917] hover:text-[#7F5E10]'
              }`}
            >
              <span
                className={`w-8 h-8 lg:w-9 lg:h-9 rounded-full overflow-hidden border bg-[#070705] shrink-0 block ${
                  isAppMode ? 'border-[#D4AF37]/55' : 'border-[#9A7418]/65'
                }`}
              >
                <img
                  src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                  alt={`${FELLOWSHIP_META.fullTitle} logo`}
                  className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
                />
              </span>
              <span className="sm:hidden truncate">{FELLOWSHIP_META.appShortName}</span>
              <span className="hidden sm:inline whitespace-nowrap">{FELLOWSHIP_META.shortTitle}</span>
            </a>
          </div>

          {/* Zone 2: Desktop primary navigation links */}
          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-3 lg:gap-5 xl:gap-6 text-xs lg:text-[13px] tracking-[0.03em] lg:tracking-[0.05em] ${
              isAppMode ? 'text-[#CFC7B6]' : 'text-[#4A443D]'
            }`}
          >
            <div ref={menuRef} className="relative shrink-0">
              <button
                type="button"
                aria-expanded={fellowshipMenuOpen}
                aria-haspopup="true"
                onClick={() => setFellowshipMenuOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-8 hover:underline ${
                  isAppMode
                    ? 'hover:text-[#F5E7BA] decoration-[#D4AF37]/60'
                    : 'hover:text-[#1C1917] decoration-[#8A6510]/60'
                }`}
              >
                <span>Fellowship</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    isAppMode ? 'text-[#D4AF37]/80' : 'text-[#8A6510]'
                  } ${fellowshipMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {fellowshipMenuOpen && (
                <div
                  role="menu"
                  className={`absolute left-0 top-full mt-3 w-48 py-1.5 shadow-xl z-50 border ${
                    isAppMode
                      ? 'bg-[#0C0B08] border-[#D4AF37]/30'
                      : 'bg-[#FFFDF8] border-[#CFC5B2]'
                  }`}
                >
                  {SECTION_LINKS.map((link) => (
                    <a
                      key={link.href}
                      role="menuitem"
                      href={link.href}
                      onClick={(e) => {
                        if (link.href === '#about') {
                          e.preventDefault();
                          handleOverviewNav('about');
                        } else if (link.href === '#story') {
                          e.preventDefault();
                          handleOverviewNav('story');
                        } else if (link.href === '#leadership') {
                          e.preventDefault();
                          handleOverviewNav('leadership');
                        } else if (link.href === '#video') {
                          e.preventDefault();
                          handleOverviewNav('video');
                        } else if (onOpenSheet && link.href === '#schedule') {
                          e.preventDefault();
                          setFellowshipMenuOpen(false);
                          onOpenSheet('schedule');
                        } else if (onOpenSheet && link.href === '#testimonies') {
                          e.preventDefault();
                          setFellowshipMenuOpen(false);
                          onOpenSheet('testimonies');
                        } else if (onOpenSheet && link.href === '#message') {
                          e.preventDefault();
                          setFellowshipMenuOpen(false);
                          onOpenSheet('message');
                        } else {
                          setFellowshipMenuOpen(false);
                        }
                      }}
                      className={`block px-4 py-2.5 text-xs lg:text-[13px] transition-colors whitespace-nowrap ${
                        isAppMode
                          ? 'text-[#E6DEC9] hover:bg-[#D4AF37]/15 hover:text-[#FAF5E9]'
                          : 'text-[#3F3A34] hover:bg-[#F3EFE6] hover:text-[#1C1917]'
                      }`}
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <a
              href="#daily-scripture"
              className={`transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline ${
                isAppMode
                  ? 'text-[#EED486] hover:text-white decoration-[#D4AF37]'
                  : 'text-[#7F5E10] font-medium hover:text-[#1C1917] decoration-[#8A6510]'
              }`}
            >
              <span className="xl:hidden">Scripture</span>
              <span className="hidden xl:inline">Daily Scripture</span>
            </a>

            {isAppMode && (
              <>
                <a
                  href="#bible"
                  className="text-[#EED486] hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline decoration-[#D4AF37]"
                >
                  <span className="lg:hidden">Bible</span>
                  <span className="hidden lg:inline">Read Bible</span>
                </a>

                <a
                  href="#prayer-request"
                  className="text-[#EED486] hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline decoration-[#D4AF37]"
                >
                  <span className="xl:hidden">Prayer</span>
                  <span className="hidden xl:inline">Prayer Request</span>
                </a>
              </>
            )}

            {isAdmin && (
              <a
                href="#devotions"
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline ${
                  isAppMode
                    ? 'text-[#F5E7BA] hover:text-white decoration-[#D4AF37]'
                    : 'text-[#7F5E10] hover:text-[#1C1917] decoration-[#8A6510]'
                }`}
              >
                <span>Devotions</span>
                <Lock className={`w-3 h-3 shrink-0 ${isAppMode ? 'text-[#D4AF37]/80' : 'text-[#8A6510]'}`} />
              </a>
            )}

            {onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-8 hover:underline ${
                  isAppMode
                    ? isAdmin
                      ? 'text-[#F5E7BA] hover:text-white decoration-[#D4AF37]/70'
                      : 'text-[#CFC7B6] hover:text-[#F5E7BA] decoration-[#D4AF37]/70'
                    : isAdmin
                      ? 'text-[#7F5E10] font-medium hover:text-[#1C1917] decoration-[#8A6510]'
                      : 'text-[#4A443D] hover:text-[#1C1917] decoration-[#8A6510]'
                }`}
              >
                <span>{isAdmin ? 'Admin Desk' : 'Sign In'}</span>
                {isAdmin && (
                  <Lock className={`w-3 h-3 shrink-0 ${isAppMode ? 'text-[#D4AF37]/80' : 'text-[#8A6510]'}`} />
                )}
              </button>
            )}
          </nav>

          {/* Header actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <BackgroundAudioPill compact tone={isAppMode ? 'dark' : 'light'} />
            <ShareButton variant={isAppMode ? 'hero' : 'light'} className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={onOpenBooklet}
              className={`hidden md:inline-flex items-center justify-center px-3.5 lg:px-5 py-2 text-xs lg:text-[13px] font-medium tracking-[0.04em] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                isAppMode
                  ? 'bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486]'
                  : 'bg-[#1C1917] text-[#FAF5E9] hover:bg-[#3A332C]'
              }`}
            >
              Read Booklet
            </button>
          </div>
        </div>
      </header>
      )}

      {/* Clean Ministry-App Slide-Out Side Drawer (Obsidian/Gold header + crisp white grouped list) */}
      {isDrawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${FELLOWSHIP_META.appShortName} menu`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
            className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px] flex"
          >
            <aside className="w-[82vw] max-w-[320px] h-full bg-white text-[#1C1917] shadow-2xl flex flex-col overflow-hidden">
              {/* Header — distinct editorial paper header on public web, obsidian-gold in App Shell */}
              <div
                className={`px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-6 relative shrink-0 ${
                  isAppMode
                    ? 'text-[#FAF5E9]'
                    : 'bg-[#FAF8F3] text-[#1C1917] border-b border-[#DFD6C5]'
                }`}
                style={
                  isAppMode
                    ? {
                        background:
                          'linear-gradient(145deg, #1B150A 0%, #0D0B07 60%, #070705 100%)',
                      }
                    : undefined
                }
              >
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className={`absolute top-3.5 right-3.5 p-1.5 cursor-pointer ${
                    isAppMode ? 'text-[#CFC7B6] hover:text-white' : 'text-[#575049] hover:text-[#1C1917]'
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>

                <div
                  className={`w-16 h-16 rounded-full overflow-hidden border-2 bg-[#070705] shadow-md ${
                    isAppMode ? 'border-[#D4AF37]' : 'border-[#9A7418]/75'
                  }`}
                >
                  <img
                    src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                    alt={`${FELLOWSHIP_META.fullTitle} emblem`}
                    className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
                  />
                </div>
                <p
                  className={`mt-4 font-display text-xl tracking-[0.04em] leading-tight ${
                    isAppMode ? 'text-white' : 'text-[#1C1917]'
                  }`}
                >
                  The Great Awakening
                </p>
                <p
                  className={`mt-1 text-[11px] tracking-[0.22em] uppercase ${
                    isAppMode ? 'text-[#EED486]' : 'text-[#8A6510]'
                  }`}
                >
                  Fellowship
                </p>
              </div>

              {/* Clean Grouped Scrollable Navigation */}
              <div className="flex-1 overflow-y-auto bg-white divide-y divide-[#EFEAE0]">
                {/* SPIRITUAL */}
                <div className="px-6 py-4 space-y-1">
                  <p className="pb-1.5 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#9A7418]">
                    Spiritual
                  </p>
                  <a
                    href="#daily-scripture"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <Sun className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Daily Scripture</span>
                  </a>
                  {isAppMode && (
                    <>
                      <a
                        href="#bible"
                        onClick={() => setDrawerOpen(false)}
                        className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                      >
                        <BookMarked className="w-5 h-5 text-[#9A7418] shrink-0" />
                        <span>Bible &amp; Study</span>
                      </a>
                      <a
                        href="#prayer-request"
                        onClick={() => setDrawerOpen(false)}
                        className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                      >
                        <HeartHandshake className="w-5 h-5 text-[#9A7418] shrink-0" />
                        <span>Prayer Request</span>
                      </a>
                    </>
                  )}
                  <a
                    href="#video"
                    onClick={(e) => {
                      e.preventDefault();
                      handleOverviewNav('video');
                    }}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <Film className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Welcome Film</span>
                  </a>
                  {isAdmin && (
                    <a
                      href="#devotions"
                      onClick={() => setDrawerOpen(false)}
                      className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                    >
                      <Lock className="w-5 h-5 text-[#9A7418] shrink-0" />
                      <span>Devotions</span>
                    </a>
                  )}
                </div>

                {/* COMMUNITY */}
                <div className="px-6 py-4 space-y-1">
                  <p className="pb-1.5 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#9A7418]">
                    Community
                  </p>
                  <a
                    href="#about"
                    onClick={(e) => {
                      e.preventDefault();
                      handleOverviewNav('about');
                    }}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <Users className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Who We Are</span>
                  </a>
                  <a
                    href="#story"
                    onClick={(e) => {
                      e.preventDefault();
                      handleOverviewNav('story');
                    }}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <History className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Our Story</span>
                  </a>
                  <a
                    href="#leadership"
                    onClick={(e) => {
                      e.preventDefault();
                      handleOverviewNav('leadership');
                    }}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <Heart className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Impact &amp; Leader</span>
                  </a>
                  <a
                    href="#schedule"
                    onClick={(e) => {
                      setDrawerOpen(false);
                      if (onOpenSheet) {
                        e.preventDefault();
                        onOpenSheet('schedule');
                      }
                    }}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <Calendar className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Weekly Schedule</span>
                  </a>
                  <a
                    href="#testimonies"
                    onClick={(e) => {
                      setDrawerOpen(false);
                      if (onOpenSheet) {
                        e.preventDefault();
                        onOpenSheet('testimonies');
                      }
                    }}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <MessageSquareQuote className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Testimonies</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenBooklet();
                    }}
                    className="w-full flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors cursor-pointer text-left"
                  >
                    <BookOpen className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>Booklet PDF</span>
                  </button>
                </div>

                {/* CONNECT */}
                <div className="px-6 py-4 space-y-2">
                  <p className="pb-1 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#9A7418]">
                    Connect
                  </p>
                  <a
                    href={FELLOWSHIP_META.leaderWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors"
                  >
                    <MessageCircle className="w-5 h-5 text-[#9A7418] shrink-0" />
                    <span>WhatsApp Leader</span>
                  </a>
                  {isAppMode && onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenSettings();
                      }}
                      className="w-full flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors cursor-pointer text-left"
                    >
                      <Settings className="w-5 h-5 text-[#9A7418] shrink-0" />
                      <span>App Settings</span>
                    </button>
                  )}
                  {onOpenAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        onOpenAdmin();
                      }}
                      className="w-full flex items-center gap-3.5 py-2.5 text-[15px] font-medium text-[#1C1917] hover:text-[#8A6510] transition-colors cursor-pointer text-left"
                    >
                      {isAdmin ? (
                        <ShieldCheck className="w-5 h-5 text-[#9A7418] shrink-0" />
                      ) : (
                        <User className="w-5 h-5 text-[#9A7418] shrink-0" />
                      )}
                      <span>{isAdmin ? 'Admin Desk' : 'Sign In'}</span>
                    </button>
                  )}
                </div>
              </div>
            </aside>
          </div>,
          document.body
        )}
    </>
  );
}
