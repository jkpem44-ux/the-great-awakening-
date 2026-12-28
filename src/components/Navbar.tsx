import { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  ChevronDown,
  HeartHandshake,
  Lock,
  Menu,
  Sun,
  X,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  onOpenBooklet: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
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

const MOBILE_EXTRA_LINKS = [
  { href: '#daily-scripture', label: 'Daily Scripture', icon: Sun },
  { href: '#bible', label: 'Read Bible', icon: BookMarked },
  { href: '#prayer-request', label: 'Prayer Request', icon: HeartHandshake },
];

export function Navbar({ onOpenBooklet, isAdmin = false, onOpenAdmin }: NavbarProps) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fellowshipMenuOpen, setFellowshipMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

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
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [fellowshipMenuOpen]);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-200 ${
        scrolled || mobileOpen
          ? 'bg-[#070705]/95 backdrop-blur-md border-b border-[#D4AF37]/20'
          : 'bg-[#070705]/80 backdrop-blur-sm border-b border-white/10'
      }`}
    >
      {/* Whisper-thin reading depth indicator */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 h-[1.5px] bg-[#D4AF37] transition-[width] duration-150 ease-out"
        style={{ width: `${scrollProgress}%` }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-3 lg:gap-6">
        {/* Zone 1: Brand logo mark & wordmark */}
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 font-display text-sm sm:text-base lg:text-lg tracking-[0.08em] lg:tracking-[0.12em] text-[#F5E7BA] hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <span className="w-8 h-8 lg:w-9 lg:h-9 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#070705] shrink-0 block">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
              alt={`${FELLOWSHIP_META.fullTitle} logo`}
              className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
            />
          </span>
          <span className="sm:hidden">{FELLOWSHIP_META.appShortName}</span>
          <span className="hidden sm:inline">{FELLOWSHIP_META.shortTitle}</span>
        </a>

        {/* Zone 2: Direct single-line navigation links + Fellowship section dropdown */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-3 lg:gap-5 xl:gap-6 text-xs lg:text-[13px] tracking-[0.03em] lg:tracking-[0.05em] text-[#CFC7B6]"
        >
          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              aria-expanded={fellowshipMenuOpen}
              aria-haspopup="true"
              onClick={() => setFellowshipMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-8 hover:underline decoration-[#D4AF37]/60"
            >
              <span>Fellowship</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#D4AF37]/80 transition-transform duration-150 ${
                  fellowshipMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {fellowshipMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-3 w-48 bg-[#0C0B08] border border-[#D4AF37]/30 py-1.5 shadow-xl z-50"
              >
                {SECTION_LINKS.map((link) => (
                  <a
                    key={link.href}
                    role="menuitem"
                    href={link.href}
                    onClick={() => setFellowshipMenuOpen(false)}
                    className="block px-4 py-2.5 text-xs lg:text-[13px] text-[#E6DEC9] hover:bg-[#D4AF37]/15 hover:text-[#FAF5E9] transition-colors whitespace-nowrap"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <a
            href="#daily-scripture"
            className="text-[#EED486] hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline decoration-[#D4AF37]"
          >
            <span className="xl:hidden">Scripture</span>
            <span className="hidden xl:inline">Daily Scripture</span>
          </a>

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

          {isAdmin && (
            <a
              href="#devotions"
              className="inline-flex items-center gap-1 text-[#F5E7BA] hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline decoration-[#D4AF37]"
            >
              <span>Devotions</span>
              <Lock className="w-3 h-3 text-[#D4AF37]/80 shrink-0" />
            </a>
          )}

          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer underline-offset-8 hover:underline decoration-[#D4AF37]/70 ${
                isAdmin ? 'text-[#F5E7BA] hover:text-white' : 'text-[#CFC7B6] hover:text-[#F5E7BA]'
              }`}
            >
              <span>{isAdmin ? 'Admin Desk' : 'Sign In'}</span>
              {isAdmin && <Lock className="w-3 h-3 text-[#D4AF37]/80 shrink-0" />}
            </button>
          )}
        </nav>

        {/* Zone 3: Always-visible Download/Install App (mobile + desktop) + 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="lg:hidden">
            <PWAInstallButton variant="compact" label="Get App" />
          </div>
          <div className="hidden lg:flex">
            <PWAInstallButton variant="compact" label="Download App" />
          </div>
          <button
            type="button"
            onClick={onOpenBooklet}
            className="hidden md:inline-flex items-center justify-center px-3.5 lg:px-5 py-2 text-xs lg:text-[13px] font-medium tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Read Booklet
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 text-[#F5E7BA] hover:text-white transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-[#070705] border-t border-[#D4AF37]/15 px-6 py-5 space-y-1">
          {SECTION_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center h-11 text-sm tracking-[0.06em] text-[#DDD5C4] hover:text-[#F5E7BA] border-b border-white/5"
            >
              {link.label}
            </a>
          ))}
          <div className="pt-3 pb-2 space-y-2 border-b border-white/10">
            <p className="text-[11px] tracking-[0.14em] text-[#B9B09E]">Word &amp; Prayer</p>
            {MOBILE_EXTRA_LINKS.map((link) => {
              const Icon = link.icon;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 min-h-[44px] px-3.5 text-sm font-medium tracking-[0.04em] text-[#FAF5E9] bg-[#D4AF37]/[0.1] border border-[#D4AF37]/40 hover:bg-[#D4AF37]/20 transition-colors"
                >
                  <Icon className="w-4 h-4 text-[#EED486] shrink-0" />
                  <span>{link.label}</span>
                </a>
              );
            })}
          </div>
          {isAdmin ? (
            <>
              <a
                href="#devotions"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between h-11 text-sm tracking-[0.06em] text-[#EED486] hover:text-white border-b border-white/5"
              >
                <span>Devotions</span>
                <Lock className="w-3.5 h-3.5 text-[#D4AF37]/80 shrink-0" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAdmin?.();
                }}
                className="w-full flex items-center justify-between h-11 text-sm tracking-[0.06em] text-[#EED486] hover:text-white border-b border-white/5 cursor-pointer text-left"
              >
                <span>Admin Desk</span>
                <Lock className="w-3.5 h-3.5 text-[#D4AF37]/80 shrink-0" />
              </button>
            </>
          ) : (
            onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAdmin();
                }}
                className="w-full flex items-center h-11 text-sm tracking-[0.06em] text-[#CFC7B6] hover:text-[#F5E7BA] border-b border-white/5 cursor-pointer text-left"
              >
                Admin Sign In
              </button>
            )
          )}
          <div className="pt-4 space-y-2.5">
            <PWAInstallButton variant="menu" />
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenBooklet();
              }}
              className="w-full h-11 text-sm font-medium tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer"
            >
              Read Booklet
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
