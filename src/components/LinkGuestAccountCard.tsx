import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Check, Link2, Loader2, Mail, ShieldCheck, UserRound } from 'lucide-react';
import {
  formatMemberAuthError,
  getUserAuthProvidersSummary,
  linkGuestAccountWithEmail,
  linkGuestAccountWithGoogle,
  logMemberAuthError,
  signInMemberWithEmail,
} from '../lib/memberSyncService';

interface LinkGuestAccountCardProps {
  user: User | null;
  onLinked?: (linkedUser: User, method: 'google' | 'email') => void;
  onManageAccount?: () => void;
}

export function LinkGuestAccountCard({
  user,
  onLinked,
  onManageAccount,
}: LinkGuestAccountCardProps) {
  const summary = getUserAuthProvidersSummary(user);
  const [emailMode, setEmailMode] = useState<'none' | 'create' | 'signin'>('none');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [busyGoogle, setBusyGoogle] = useState(false);
  const [busyEmail, setBusyEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleLinkGoogle = async () => {
    if (busyGoogle || busyEmail) return;
    setBusyGoogle(true);
    setError(null);
    setSuccess(null);
    try {
      const linkedUser = await linkGuestAccountWithGoogle();
      setEmailMode('none');
      setSuccess(
        `Linked to ${linkedUser.email || 'your Google account'}. Your notes, highlights, and settings stay intact and backed up.`
      );
      onLinked?.(linkedUser, 'google');
    } catch (err) {
      logMemberAuthError(err, 'Link guest Google account');
      setError(formatMemberAuthError(err, 'google'));
    } finally {
      setBusyGoogle(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busyEmail || busyGoogle) return;
    setBusyEmail(true);
    setError(null);
    setSuccess(null);
    try {
      const linkedUser =
        emailMode === 'signin'
          ? await signInMemberWithEmail(email, password)
          : await linkGuestAccountWithEmail(displayName, email, password, phone);
      setEmailMode('none');
      setPassword('');
      setSuccess(
        emailMode === 'signin'
          ? `Signed in as ${linkedUser.email}. Your saved data on this device is merging safely.`
          : `Linked to ${linkedUser.email}. Check your inbox to verify your email — your notes and progress stay saved.`
      );
      onLinked?.(linkedUser, 'email');
    } catch (err) {
      logMemberAuthError(err, emailMode === 'signin' ? 'Email sign-in' : 'Link guest email');
      setError(formatMemberAuthError(err, 'email'));
    } finally {
      setBusyEmail(false);
    }
  };

  if (!summary.isGuestSession && user) {
    const providerLabel =
      summary.hasGoogle && summary.hasEmailPassword
        ? 'Google & Email'
        : summary.hasGoogle
          ? 'Google Account'
          : 'Email Account';
    return (
      <div className="rounded-2xl bg-[#FFFDF8] border border-[#E4DAC6] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EEF7F0] border border-[#166534]/25 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#166534]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1C1917] truncate">
                {user.displayName || 'Linked Member Account'}
              </p>
              <p className="text-[11px] text-[#6B6257] truncate">
                {user.email || providerLabel} · {providerLabel}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EEF7F0] border border-[#166534]/25 text-[10.5px] font-medium text-[#166534] shrink-0">
            <Check className="w-3 h-3" />
            Linked
          </span>
        </div>
        {onManageAccount && (
          <button
            type="button"
            onClick={onManageAccount}
            className="w-full min-h-[38px] px-3.5 rounded-xl border border-[#D9D1C2] bg-[#FAF8F3] hover:border-[#9A7418] text-xs font-medium text-[#1C1917] cursor-pointer"
          >
            Manage Profile &amp; Account
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#FFFDF8] border border-[#D4AF37]/50 p-4 space-y-3">
      <div className="flex items-start gap-2.5">
        <span className="w-9 h-9 rounded-full bg-[#FBF3DC] border border-[#D4AF37]/50 flex items-center justify-center shrink-0 mt-0.5">
          <Link2 className="w-4 h-4 text-[#9A7418]" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm tracking-[0.03em] text-[#1C1917]">
              Link Guest Account
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3EFE6] border border-[#D9D1C2] text-[10px] font-medium text-[#575049]">
              <UserRound className="w-2.5 h-2.5" />
              Guest
            </span>
          </div>
          <p className="text-[11px] text-[#6B6257] leading-relaxed">
            Connect a Google account or email address to back up your notes, highlights, bookmarks,
            and progress across devices without losing anything saved here.
          </p>
        </div>
      </div>

      {success && (
        <div
          role="status"
          className="rounded-xl px-3 py-2 text-xs bg-[#EEF7F0] border border-[#166534]/25 text-[#166534] flex items-start gap-2"
        >
          <Check className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{success}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl px-3 py-2 text-xs bg-[#FFF7ED] border border-[#9A3412]/35 text-[#7C2D12] leading-relaxed whitespace-pre-wrap break-words"
        >
          {error}
        </div>
      )}

      {emailMode === 'none' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busyGoogle || busyEmail}
            onClick={() => void handleLinkGoogle()}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 transition-colors"
          >
            {busyGoogle ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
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
            )}
            <span>{busyGoogle ? 'Linking...' : 'Link Google Account'}</span>
          </button>

          <button
            type="button"
            disabled={busyGoogle || busyEmail}
            onClick={() => {
              setError(null);
              setSuccess(null);
              setEmailMode('create');
            }}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#D4AF37]/55 bg-[#FBF7EC] hover:bg-[#F3E9CF] text-xs font-semibold text-[#7F5E10] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Link Email Address</span>
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5 pt-1">
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEmailMode('create');
              }}
              className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                emailMode === 'create'
                  ? 'bg-[#1C1917] text-[#EED486]'
                  : 'bg-[#F3EFE6] text-[#575049]'
              }`}
            >
              Link New Email
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEmailMode('signin');
              }}
              className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                emailMode === 'signin'
                  ? 'bg-[#1C1917] text-[#EED486]'
                  : 'bg-[#F3EFE6] text-[#575049]'
              }`}
            >
              Use Existing Account
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEmailMode('none');
              }}
              className="ml-auto text-[#6B6257] hover:text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {emailMode === 'create' && (
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#D9D1C2] bg-white text-xs text-[#1C1917] focus:outline-none focus:border-[#9A7418]"
            />
          )}

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            required
            autoComplete="email"
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#D9D1C2] bg-white text-xs text-[#1C1917] focus:outline-none focus:border-[#9A7418]"
          />

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={emailMode === 'create' ? 'Create password (6+ characters)' : 'Password'}
            required
            minLength={6}
            autoComplete={emailMode === 'create' ? 'new-password' : 'current-password'}
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#D9D1C2] bg-white text-xs text-[#1C1917] focus:outline-none focus:border-[#9A7418]"
          />

          {emailMode === 'create' && (
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone / WhatsApp (optional)"
              maxLength={30}
              autoComplete="tel"
              className="w-full min-h-[40px] px-3 rounded-xl border border-[#D9D1C2] bg-white text-xs text-[#1C1917] focus:outline-none focus:border-[#9A7418]"
            />
          )}

          <button
            type="submit"
            disabled={busyEmail}
            className="w-full min-h-[42px] px-4 rounded-xl bg-[#1C1917] hover:bg-[#322C25] text-[#EED486] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65"
          >
            {busyEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>
              {busyEmail
                ? 'Connecting...'
                : emailMode === 'create'
                  ? 'Link Email & Back Up Data'
                  : 'Sign In & Merge Data'}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}
