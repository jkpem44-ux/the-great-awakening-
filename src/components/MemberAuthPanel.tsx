import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, Loader2, LogIn, LogOut, UserRound, X } from 'lucide-react';
import { setGuestModePreference, signOutMember } from '../lib/memberSyncService';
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

  const handleGuest = () => {
    setGuestModePreference(true);
    onContinueGuest();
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

      {showAuthForm ? (
        <div className="space-y-3 pt-1">
          <MemberAuthForm isNight={isNight} compact onAuthenticated={onSignedIn} />
          <button
            type="button"
            onClick={handleGuest}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm border transition-colors cursor-pointer ${
              isNight
                ? 'border-[#332E26] bg-[#070705] text-[#E8DFCE] hover:border-[#D4AF37]'
                : 'border-[#C9C0B0] bg-white text-[#1C1917] hover:border-[#7F5E10]'
            }`}
          >
            <UserRound className="w-3.5 h-3.5" />
            Continue as Guest
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowAuthForm(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In / Create Account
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

  const handleSignOut = async () => {
    if (signingOut) return;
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
      <button
        type="button"
        onClick={() => void handleSignOut()}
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
