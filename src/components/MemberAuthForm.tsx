import { useId, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Eye, EyeOff, Loader2, Mail, UserRound } from 'lucide-react';
import {
  createMemberAccountWithEmail,
  formatMemberAuthError,
  logMemberAuthError,
  sendMemberPasswordReset,
  signInMemberWithEmail,
  signInMemberWithGoogle,
} from '../lib/memberSyncService';

type AuthMode = 'signin' | 'signup' | 'reset';

interface MemberAuthFormProps {
  isNight?: boolean;
  compact?: boolean;
  onAuthenticated?: (user: User) => void;
  onContinueGuest?: () => void;
  onCancel?: () => void;
}

export function MemberAuthForm({
  isNight = false,
  compact = false,
  onAuthenticated,
  onContinueGuest,
}: MemberAuthFormProps) {
  const fieldIdPrefix = useId();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busyEmail, setBusyEmail] = useState(false);
  const [busyGoogle, setBusyGoogle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const busy = busyEmail || busyGoogle;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusyEmail(true);
    setError(null);
    setNotice(null);

    try {
      if (mode === 'reset') {
        await sendMemberPasswordReset(email);
        setNotice(
          'Password reset link sent. Please check your email inbox (and spam folder) to choose a new password.'
        );
        return;
      }

      if (mode === 'signup') {
        const user = await createMemberAccountWithEmail(displayName, email, password, phone);
        onAuthenticated?.(user);
        return;
      }

      const user = await signInMemberWithEmail(email, password);
      onAuthenticated?.(user);
    } catch (err) {
      logMemberAuthError(err, mode === 'reset' ? 'Password reset' : 'Email sign-in');
      const msg =
        err instanceof Error && !('code' in err)
          ? err.message
          : formatMemberAuthError(err, mode === 'reset' ? 'reset' : 'email');
      setError(msg);
    } finally {
      setBusyEmail(false);
    }
  };

  const handleGoogle = async () => {
    if (busy) return;
    setBusyGoogle(true);
    setError(null);
    setNotice(null);
    try {
      const user = await signInMemberWithGoogle();
      onAuthenticated?.(user);
    } catch (err) {
      logMemberAuthError(err, 'Google sign-in');
      setError(formatMemberAuthError(err, 'google'));
    } finally {
      setBusyGoogle(false);
    }
  };

  const inputClass = `w-full px-3.5 py-2.5 text-sm border outline-none transition-colors ${
    isNight
      ? 'bg-[#070705] border-[#332E26] text-[#F4EFE6] placeholder:text-[#7E7669] focus:border-[#D4AF37]'
      : 'bg-white border-[#D5CCBC] text-[#1C1917] placeholder:text-[#8E8475] focus:border-[#9A7418]'
  }`;

  const labelClass = `block text-[11px] font-medium uppercase tracking-[0.1em] mb-1 ${
    isNight ? 'text-[#C8BFA9]' : 'text-[#575049]'
  }`;

  return (
    <div className={`w-full ${compact ? 'space-y-3' : 'space-y-4'} text-left`}>
      {/* Mode Switcher */}
      {mode !== 'reset' && (
        <div
          role="tablist"
          aria-label="Account options"
          className={`grid grid-cols-2 p-1 border ${
            isNight ? 'bg-[#0A0907] border-[#2C261F]' : 'bg-[#F0EAE0] border-[#DED5C5]'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => switchMode('signin')}
            className={`py-2 text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer ${
              mode === 'signin'
                ? isNight
                  ? 'bg-[#1C1917] text-[#EED486]'
                  : 'bg-white text-[#1C1917] shadow-xs'
                : isNight
                  ? 'text-[#A99F8D] hover:text-white'
                  : 'text-[#6B6257] hover:text-[#1C1917]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`py-2 text-xs font-medium tracking-[0.04em] transition-colors cursor-pointer ${
              mode === 'signup'
                ? isNight
                  ? 'bg-[#1C1917] text-[#EED486]'
                  : 'bg-white text-[#1C1917] shadow-xs'
                : isNight
                  ? 'text-[#A99F8D] hover:text-white'
                  : 'text-[#6B6257] hover:text-[#1C1917]'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className={`text-xs px-3.5 py-2.5 border leading-relaxed whitespace-pre-wrap break-words ${
            isNight
              ? 'bg-[#2A1710] border-[#D97706]/45 text-[#FDE68A]'
              : 'bg-[#FFF7ED] border-[#9A3412]/35 text-[#7C2D12]'
          }`}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`text-xs px-3.5 py-2.5 border leading-relaxed ${
            isNight
              ? 'bg-[#1A1F14] border-[#84CC16]/40 text-[#ECFCCB]'
              : 'bg-[#F0FDF4] border-[#166534]/30 text-[#14532D]'
          }`}
        >
          {notice}
        </div>
      )}

      {/* Email / Password Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        {mode === 'signup' && (
          <div>
            <label htmlFor={`${fieldIdPrefix}-name`} className={labelClass}>
              Full Name
            </label>
            <input
              id={`${fieldIdPrefix}-name`}
              type="text"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Sarah Namukasa"
              className={inputClass}
            />
          </div>
        )}

        <div>
          <label htmlFor={`${fieldIdPrefix}-email`} className={labelClass}>
            Email Address
          </label>
          <input
            id={`${fieldIdPrefix}-email`}
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputClass}
          />
        </div>

        {mode === 'signup' && (
          <div>
            <label htmlFor={`${fieldIdPrefix}-phone`} className={labelClass}>
              Phone Number <span className="normal-case opacity-70">(Optional)</span>
            </label>
            <input
              id={`${fieldIdPrefix}-phone`}
              type="tel"
              maxLength={30}
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+256 ..."
              className={inputClass}
            />
          </div>
        )}

        {mode !== 'reset' && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor={`${fieldIdPrefix}-password`} className={`${labelClass} mb-0`}>
                Password
              </label>
              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className={`text-[11px] hover:underline cursor-pointer ${
                    isNight ? 'text-[#EED486]' : 'text-[#7F5E10]'
                  }`}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id={`${fieldIdPrefix}-password`}
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 6 : 1}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${
                  isNight ? 'text-[#A99F8D] hover:text-white' : 'text-[#6B6257] hover:text-[#1C1917]'
                }`}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className={`w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium tracking-[0.03em] transition-colors cursor-pointer disabled:opacity-70 ${
            isNight
              ? 'bg-[#D4AF37] text-[#0A0907] hover:bg-[#EED486]'
              : 'bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28]'
          }`}
        >
          {busyEmail ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>
                {mode === 'signup'
                  ? 'Creating Account...'
                  : mode === 'reset'
                    ? 'Sending Reset Link...'
                    : 'Signing In...'}
              </span>
            </>
          ) : (
            <>
              <Mail className="w-4 h-4" />
              <span>
                {mode === 'signup'
                  ? 'Create Account'
                  : mode === 'reset'
                    ? 'Send Password Reset Link'
                    : 'Sign In'}
              </span>
            </>
          )}
        </button>

        {mode === 'reset' && (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className={`w-full py-1.5 text-xs hover:underline cursor-pointer ${
              isNight ? 'text-[#EED486]' : 'text-[#7F5E10]'
            }`}
          >
            Back to Sign In
          </button>
        )}
      </form>

      {/* Divider + Google Sign-In */}
      {mode !== 'reset' && (
        <>
          <div className="flex items-center gap-3">
            <span className={`flex-1 h-px ${isNight ? 'bg-[#332E26]' : 'bg-[#DED5C5]'}`} />
            <span
              className={`text-[11px] uppercase tracking-[0.12em] ${
                isNight ? 'text-[#8F8678]' : 'text-[#7B7266]'
              }`}
            >
              or
            </span>
            <span className={`flex-1 h-px ${isNight ? 'bg-[#332E26]' : 'bg-[#DED5C5]'}`} />
          </div>

          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={busy}
            className={`w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-medium border transition-colors cursor-pointer disabled:opacity-70 ${
              isNight
                ? 'bg-[#12100C] border-[#423B31] text-[#F4EFE6] hover:border-[#D4AF37]'
                : 'bg-white border-[#CFC6B6] text-[#1C1917] hover:border-[#1C1917]'
            }`}
          >
            {busyGoogle ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>Sign in with Google</span>
              </>
            )}
          </button>

          {onContinueGuest && (
            <button
              type="button"
              onClick={onContinueGuest}
              disabled={busy}
              className={`w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm border transition-colors cursor-pointer disabled:opacity-70 ${
                isNight
                  ? 'bg-[#070705] border-[#332E26] text-[#E8DFCE] hover:border-[#D4AF37]'
                  : 'bg-[#F8F3E9] border-[#D5CCBC] text-[#3B352E] hover:border-[#7F5E10] hover:text-[#1C1917]'
              }`}
            >
              <UserRound className="w-4 h-4 shrink-0" />
              <span>Continue as Guest</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
