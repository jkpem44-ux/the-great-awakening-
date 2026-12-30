import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';

interface WebsiteEditorialModalProps {
  open: boolean;
  kicker: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function WebsiteEditorialModal({
  open,
  kicker,
  title,
  onClose,
  children,
}: WebsiteEditorialModalProps) {
  useEffect(() => {
    if (!open) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#050504]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-5xl max-h-[90dvh] flex flex-col bg-[#FAF8F3] border border-[#D4AF37]/50 shadow-2xl overflow-hidden">
        {/* Sharp architectural header bar */}
        <div className="bg-[#070705] text-[#FAF5E9] px-4 sm:px-7 py-4 border-b border-[#D4AF37]/30 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.16em] uppercase text-[#D4AF37] truncate">
              {FELLOWSHIP_META.shortTitle} · {kicker}
            </p>
            <h2 className="mt-0.5 font-display text-lg sm:text-xl tracking-[0.04em] text-[#FAF5E9] truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex items-center justify-center w-10 h-10 border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </div>,
    document.body
  );
}
