import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { downloadVerifiedPdf } from '../utils/downloadPdf';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';

interface PdfViewerModalProps {
  open: boolean;
  onClose: () => void;
}

export function PdfViewerModal({ open, onClose }: PdfViewerModalProps) {
  const [pageIndex, setPageIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pages = FELLOWSHIP_META.bookletPages;
  const totalPages = pages.length;

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setPageIndex((prev) => Math.min(totalPages - 1, prev + 1));
      if (e.key === 'ArrowLeft') setPageIndex((prev) => Math.max(0, prev - 1));
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    const releaseLock = acquireBodyScrollLock();
    window.addEventListener('keydown', handleKey);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [open, onClose, totalPages]);

  const handleDownload = async () => {
    if (status === 'loading') return;
    setStatus('loading');
    setErrorMsg(null);
    const result = await downloadVerifiedPdf(
      FELLOWSHIP_META.pdfUrl,
      FELLOWSHIP_META.pdfFilename
    );
    if (result.ok) {
      setStatus('done');
      window.setTimeout(() => setStatus('idle'), 3000);
    } else {
      setStatus('error');
      setErrorMsg(result.error ?? 'Could not download PDF.');
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-viewer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 md:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[90dvh] bg-[#0F0D0A] border border-[#D4AF37]/30 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 md:px-6 py-3.5 border-b border-[#D4AF37]/20 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="pdf-viewer-title"
              className="font-display text-sm md:text-lg tracking-[0.06em] text-[#F5E7BA] truncate"
            >
              Fellowship Booklet Edition
            </h2>
            <p className="text-xs text-[#B9B09E] truncate tabular-nums">
              {FELLOWSHIP_META.fullTitle} · Page {pageIndex + 1} of {totalPages}
            </p>
          </div>
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={zoomed ? 'Fit page to window' : 'Zoom in'}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 text-[#CFC7B6] hover:text-white border border-white/15 hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={status === 'loading'}
              className="inline-flex items-center gap-2 px-3.5 md:px-4 py-2 text-xs font-medium tracking-[0.04em] bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] disabled:opacity-70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {status === 'loading' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Preparing...
                </>
              ) : status === 'done' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  PDF Saved
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close booklet viewer"
              className="inline-flex items-center justify-center w-9 h-9 text-[#CFC7B6] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {status === 'error' && errorMsg && (
          <div
            role="alert"
            className="px-4 md:px-6 py-2.5 bg-[#2A1B12] border-b border-[#9A3412]/40 text-xs text-[#F5D0B5] flex flex-wrap items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <a
              href={FELLOWSHIP_META.pdfUrl}
              download={FELLOWSHIP_META.pdfFilename}
              className="underline text-[#FDE68A] hover:text-white whitespace-nowrap"
            >
              Direct PDF link
            </a>
          </div>
        )}

        {/* Main Booklet Page Stage */}
        <div className="flex-1 overflow-auto bg-[#171511] flex items-start justify-center p-4 md:p-6">
          <img
            src={pages[pageIndex]}
            alt={`The Great Awakening Fellowship Booklet — Page ${pageIndex + 1} of ${totalPages}`}
            referrerPolicy="no-referrer"
            className={`h-auto shadow-2xl transition-all duration-200 ${
              zoomed ? 'w-full max-w-4xl cursor-zoom-out' : 'max-h-full w-auto max-w-full cursor-zoom-in'
            }`}
            onClick={() => setZoomed((z) => !z)}
          />
        </div>

        {/* Bottom Page Navigation Bar */}
        <div className="px-4 md:px-6 py-3 border-t border-[#D4AF37]/20 bg-[#0F0D0A] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={pageIndex === 0}
            onClick={() => setPageIndex((prev) => Math.max(0, prev - 1))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#DDD5C4] border border-white/15 hover:border-[#D4AF37]/50 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {pages.map((_, idx) => {
              const active = idx === pageIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Go to page ${idx + 1}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setPageIndex(idx)}
                  className={`w-8 h-8 text-xs tabular-nums transition-colors shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0907] font-semibold'
                      : 'text-[#CFC7B6] hover:text-white border border-white/10 hover:border-[#D4AF37]/40'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={pageIndex === totalPages - 1}
            onClick={() => setPageIndex((prev) => Math.min(totalPages - 1, prev + 1))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#DDD5C4] border border-white/15 hover:border-[#D4AF37]/50 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
