import { useEffect, useState } from 'react';
import { Lock, Menu, X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';

interface NavbarProps {
  onOpenBooklet: () => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

const NAV_LINKS = [
  { href: '#about', label: 'About' },
  { href: '#story', label: 'Story' },
  { href: '#schedule', label: 'Schedule' },
  { href: '#testimonies', label: 'Testimonies' },
  { href: '#message', label: 'Message' },
];

const MOBILE_EXTRA_LINKS = [
  { href: '#daily-scripture', label: 'Daily Scripture' },
  { href: '#prayer-request', label: 'Prayer Request' },
];

export function Navbar({ onOpenBooklet, isAdmin = false, onOpenAdmin }: NavbarProps) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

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

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          className="font-display text-sm sm:text-base lg:text-lg tracking-[0.1em] lg:tracking-[0.12em] text-[#F5E7BA] hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          {FELLOWSHIP_META.shortTitle}
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-4 lg:gap-7 text-xs lg:text-[13px] tracking-[0.04em] lg:tracking-[0.06em] text-[#CFC7B6]"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-[#F5E7BA] transition-colors whitespace-nowrap shrink-0 underline-offset-8 hover:underline decoration-[#D4AF37]/60"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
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
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center h-11 text-sm tracking-[0.06em] text-[#DDD5C4] hover:text-[#F5E7BA] border-b border-white/5"
            >
              {link.label}
            </a>
          ))}
          {MOBILE_EXTRA_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="flex items-center h-11 text-sm tracking-[0.06em] text-[#EED486] hover:text-white border-b border-white/5"
            >
              {link.label}
            </a>
          ))}
          {isAdmin && (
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
          )}
          <div className="pt-4">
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
