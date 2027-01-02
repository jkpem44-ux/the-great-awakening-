import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, Loader2, LogIn, LogOut, Mail, UserRound, X } from 'lucide-react';
import {
  formatMemberAuthError,
  logMemberAuthError,
  setGuestModePreference,
  signInMemberWithGoogle,
  signOutMember,
} from '../lib/memberSyncService';
import { getSyncQueueCount } from '../utils/syncQueue';
import { acquireBodyScrollLock } from '../utils/bodyScrollLock';
import { useOverlayHistoryStep } from '../utils/backNavigation';
import { MemberAuthForm } from './MemberAuthForm';

interface MemberChoiceBannerProps {
  contextLabel: string;
  description: string;
  isNight?: boolean;
  onSignedIn?: (user: User) => void;
  onContinueGuest: () => void;
  onClose?: () => void;
}

export function MemberChoiceBanner({
  contextLabel,
  description,
  isNight = false,
  onSignedIn,
  onContinueGuest,
  onClose,
}: MemberChoiceBannerProps) {
  const [showAuthForm, setShowAuthForm] = useState(false);
  const [busyGoogle, setBusyGoogle] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const handleGuest = () => {
    setGuestModePreference(true);
    onContinueGuest();
  };

  const handleDirectGoogleSignIn = async () => {
    if (busyGoogle) return;
    setBusyGoogle(true);
    setGoogleError(null);
    try {
      const signedInUser = await signInMemberWithGoogle();
      onSignedIn?.(signedInUser);
    } catch (err) {
      logMemberAuthError(err, 'Google sign-in');
      setGoogleError(formatMemberAuthError(err, 'google'));
    } finally {
      setBusyGoogle(false);
    }
  };

  return (
    <div
      className={`border p-4 sm:p-5 space-y-3.5 ${
        isNight
          ? 'bg-[#12100C] border-[#D4AF37]/40 text-[#F1EAE0]'
          : 'bg-[#F3EFE6] border-[#D4AF37]/50 text-[#1C1917]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B08A24]">
            {contextLabel}
          </p>
          <p className={`text-xs sm:text-sm leading-relaxed ${isNight ? 'text-[#D2C9B8]' : 'text-[#3B352E]'}`}>
            {description}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in options"
            className={`p-1 shrink-0 cursor-pointer ${
              isNight ? 'text-[#A99F8D] hover:text-white' : 'text-[#6B6257] hover:text-[#1C1917]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {googleError && !showAuthForm && (
        <div
          role="alert"
          className={`text-xs px-3.5 py-2.5 border leading-relaxed whitespace-pre-wrap break-words ${
            isNight
              ? 'bg-[#2A1710] border-[#D97706]/45 text-[#FDE68A]'
              : 'bg-[#FFF7ED] border-[#9A3412]/35 text-[#7C2D12]'
          }`}
        >
          {googleError}
        </div>
      )}

      {showAuthForm ? (
        <div className="space-y-3 pt-1">
          <MemberAuthForm
            isNight={isNight}
            compact
            onAuthenticated={onSignedIn}
            onContinueGuest={handleGuest}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busyGoogle}
            onClick={() => void handleDirectGoogleSignIn()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-70"
          >
            {busyGoogle ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Connecting...</span>
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#1C1917"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#1C1917"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#1C1917"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#1C1917"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setGoogleError(null);
              setShowAuthForm(true);
            }}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm border transition-colors cursor-pointer whitespace-nowrap ${
              isNight
                ? 'border-[#332E26] bg-[#070705] text-[#E8DFCE] hover:border-[#D4AF37]'
                : 'border-[#C9C0B0] bg-white text-[#1C1917] hover:border-[#7F5E10]'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            Email Sign In
          </button>

          <button
            type="button"
            onClick={handleGuest}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm border transition-colors cursor-pointer whitespace-nowrap ${
              isNight
                ? 'border-[#332E26] bg-[#070705] text-[#E8DFCE] hover:border-[#D4AF37]'
                : 'border-[#C9C0B0] bg-white text-[#1C1917] hover:border-[#7F5E10]'
            }`}
          >
            <UserRound className="w-3.5 h-3.5" />
            Continue as Guest
          </button>
        </div>
      )}

      <p className={`text-[11px] leading-relaxed ${isNight ? 'text-[#A99F8D]' : 'text-[#6B6257]'}`}>
        Only your personal account can access your saved profile, notes, highlights, and prayers.
      </p>
    </div>
  );
}

interface MemberAccountButtonProps {
  authUser: User | null;
  syncing?: boolean;
  onOpenSignIn: () => void;
  onSignedOut?: () => void;
}

export function MemberAccountButton({
  authUser,
  syncing = false,
  onOpenSignIn,
  onSignedOut,
}: MemberAccountButtonProps) {
  const [signingOut, setSigningOut] = useState(false);
  const [confirmUnsyncedCount, setConfirmUnsyncedCount] = useState<number | null>(null);

  useOverlayHistoryStep(confirmUnsyncedCount !== null);

  useEffect(() => {
    if (confirmUnsyncedCount === null) return;
    const releaseLock = acquireBodyScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmUnsyncedCount(null);
    };
    const onBackOverlay = (e: Event) => {
      e.preventDefault();
      setConfirmUnsyncedCount(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('ga-close-top-overlay', onBackOverlay);
    return () => {
      releaseLock();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('ga-close-top-overlay', onBackOverlay);
    };
  }, [confirmUnsyncedCount]);

  const handleSignOut = async (force = false) => {
    if (signingOut) return;
    const pending = getSyncQueueCount();
    if (!force && pending > 0) {
      setConfirmUnsyncedCount(pending);
      return;
    }
    setConfirmUnsyncedCount(null);
    setSigningOut(true);
    try {
      await signOutMember();
      onSignedOut?.();
    } finally {
      setSigningOut(false);
    }
  };

  if (!authUser) {
    return (
      <button
        type="button"
        onClick={onOpenSignIn}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs tracking-[0.04em] border border-[#D4AF37]/45 text-[#EED486] hover:border-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <LogIn className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Sign In</span>
      </button>
    );
  }

  const label = authUser.displayName?.split(' ')[0] || authUser.email?.split('@')[0] || 'Account';

  return (
    <div className="inline-flex items-center gap-2 shrink-0">
      <span
        title={authUser.email ?? undefined}
        className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#EED486] max-w-[140px] truncate"
      >
        {syncing ? (
          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
        ) : (
          <Cloud className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="truncate">{label}</span>
      </span>
      {confirmUnsyncedCount !== null && (
        <div className="fixed inset-0 z-[120] bg-black/70 flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl border border-[#D4AF37]/45 bg-[#12100B] p-5 text-[#FAF5E9] space-y-3 shadow-2xl">
            <h3 className="font-display text-base text-[#F5E7BA]">Items Waiting to Sync</h3>
            <p className="text-xs text-[#CFC7B6] leading-relaxed">
              {confirmUnsyncedCount} item{confirmUnsyncedCount === 1 ? '' : 's'} are saved locally on this device and have not finished backing up yet. They will remain on this device when you sign out.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmUnsyncedCount(null)}
                className="px-3.5 py-2 rounded-lg border border-white/20 text-xs text-[#FAF5E9] cursor-pointer"
              >
                Stay Signed In
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut(true)}
                className="px-3.5 py-2 rounded-lg bg-[#D4AF37] text-[#0A0907] text-xs font-semibold cursor-pointer"
              >
                Sign Out Anyway
              </button>
            </div>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => void handleSignOut(false)}
        disabled={signingOut}
        title="Sign out"
        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] border border-white/20 text-[#E8DFCE] hover:border-[#D4AF37]/60 hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
      >
        {signingOut ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <LogOut className="w-3 h-3" />
        )}
        <span className="hidden sm:inline">Sign Out</span>
      </button>
    </div>
  );
}
