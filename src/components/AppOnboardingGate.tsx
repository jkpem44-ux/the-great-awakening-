import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Bell, BellOff, ChevronDown, ChevronUp, Loader2, Mail, ShieldCheck, UserRound } from 'lucide-react';
import {
  formatMemberAuthError,
  logMemberAuthError,
  setGuestModePreference,
  signInMemberWithGoogle,
} from '../lib/memberSyncService';
import {
  enableDefaultRemindersAfterGrant,
  requestOsNotificationPermissionNow,
} from '../utils/fellowshipNotifications';
import { mirrorSetStorageItem } from '../utils/persistentStorage';
import { MemberAuthForm } from './MemberAuthForm';

export const APP_ONBOARDING_NOTIF_KEY = 'ga_app_onboarding_notif_v1';
const AUTO_PROMPTED_FLAG_KEY = 'ga_notif_auto_prompted_v1';

export type OnboardingNotifChoice = 'allowed' | 'declined';

export function getOnboardingNotifChoice(): OnboardingNotifChoice | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(APP_ONBOARDING_NOTIF_KEY);
    if (val === 'allowed' || val === 'declined') return val;
    return null;
  } catch {
    return null;
  }
}

export function saveOnboardingNotifChoice(choice: OnboardingNotifChoice): void {
  try {
    window.localStorage.setItem(APP_ONBOARDING_NOTIF_KEY, choice);
    window.localStorage.setItem(AUTO_PROMPTED_FLAG_KEY, '1');
  } catch {
    // ignore storage errors
  }
  mirrorSetStorageItem(APP_ONBOARDING_NOTIF_KEY, choice);
  mirrorSetStorageItem(AUTO_PROMPTED_FLAG_KEY, '1');
}

interface AppOnboardingGateProps {
  step: 'notifications' | 'auth';
  onNotifStepComplete: (choice: OnboardingNotifChoice) => void;
  onAuthComplete: (user: User | null) => void;
}

export function AppOnboardingGate({
  step,
  onNotifStepComplete,
  onAuthComplete,
}: AppOnboardingGateProps) {
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifDenied, setNotifDenied] = useState(false);
  const [emblemError, setEmblemError] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notifNotice, setNotifNotice] = useState<string | null>(null);

  const handleAllowNotifications = async () => {
    if (notifBusy) return;
    setNotifBusy(true);
    setNotifNotice(null);
    setNotifDenied(false);
    try {
      // Prompt the phone's own OS permission dialog immediately on tap (zero queue/channel lag)
      const outcome = await requestOsNotificationPermissionNow();
      if (outcome === 'granted') {
        saveOnboardingNotifChoice('allowed');
        // Move straight to Step 2 with zero delay; schedule channels & reminders quietly in background
        void enableDefaultRemindersAfterGrant().catch((err) => {
          console.warn('Background reminder scheduling skipped:', err);
        });
        onNotifStepComplete('allowed');
        return;
      }
      saveOnboardingNotifChoice('declined');
      setNotifDenied(true);
      setNotifNotice(
        outcome === 'unsupported'
          ? 'This device does not support system alerts. You can still use everything offline.'
          : 'Permission was not granted. You can enable it anytime in Phone Settings → Apps → GA Fellowship → Notifications.'
      );
    } catch {
      saveOnboardingNotifChoice('declined');
      setNotifDenied(true);
      setNotifNotice(
        'Could not open the phone notification prompt right now. You can enable it anytime in Phone Settings.'
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handleSkipNotifications = () => {
    if (notifBusy) return;
    saveOnboardingNotifChoice('declined');
    onNotifStepComplete('declined');
  };

  const handleGoogleSignIn = async () => {
    if (googleBusy) return;
    setGoogleBusy(true);
    setAuthError(null);
    try {
      const user = await signInMemberWithGoogle();
      setGuestModePreference(false);
      onAuthComplete(user);
    } catch (err) {
      logMemberAuthError(err, 'Onboarding Google sign-in');
      setAuthError(formatMemberAuthError(err, 'google'));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleContinueAsGuest = () => {
    setAuthError(null);
    setGuestModePreference(true);
    onAuthComplete(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step === 'notifications' ? 'Notification preferences' : 'Account setup'}
      className="min-h-[100dvh] w-full bg-[#070705] bg-[radial-gradient(circle_at_50%_14%,rgba(212,175,55,0.16),transparent_56%)] text-[#FAF5E9] flex flex-col overflow-y-auto px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="w-full max-w-md mx-auto my-auto flex flex-col items-center">
        {/* Step indicator & branding */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-16 h-16 rounded-full border border-[#D4AF37]/60 bg-[#0D0B07] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.18)] mb-3.5 overflow-hidden">
            {emblemError ? (
              <span className="font-display text-xl tracking-[0.08em] text-[#EED486]">GA</span>
            ) : (
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                alt="The Great Awakening Fellowship"
                decoding="async"
                onError={() => setEmblemError(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
            The Great Awakening Fellowship
          </p>
          <div className="mt-2.5 flex items-center gap-2" aria-label={`Step ${step === 'notifications' ? 1 : 2} of 2`}>
            <span
              className={`h-1.5 rounded-full transition-all ${
                step === 'notifications' ? 'w-7 bg-[#D4AF37]' : 'w-3 bg-[#D4AF37]/55'
              }`}
            />
            <span
              className={`h-1.5 rounded-full transition-all ${
                step === 'auth' ? 'w-7 bg-[#D4AF37]' : 'w-3 bg-white/20'
              }`}
            />
          </div>
        </div>

        {step === 'notifications' ? (
          <div className="w-full rounded-3xl bg-[#100E0A]/95 border border-[#D4AF37]/35 p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5 text-[#EED486]" />
              </div>
              <div className="space-y-1 min-w-0">
                <h1 className="font-display text-xl tracking-[0.03em] text-[#FAF5E9]">
                  Stay Gently Connected
                </h1>
                <p className="text-xs leading-relaxed text-[#CFC7B6]">
                  Allow local notifications for offline Bible reminders, upcoming fellowship gatherings, and seamless background update readiness.
                </p>
              </div>
            </div>

            <ul className="space-y-2.5 text-xs text-[#E3D9C5] bg-[#090806] border border-white/10 rounded-2xl p-4">
              <li className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0" />
                <span>Works offline — daily Scripture and streak reminders fire directly on your phone.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0" />
                <span>30-minute alerts before fellowship services and prayer gatherings.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0" />
                <span>Quiet readiness when new offline content or updates arrive.</span>
              </li>
            </ul>

            {notifNotice && (
              <p className="text-xs text-[#FDE68A] bg-[#2A1710] border border-[#D97706]/45 rounded-xl px-3.5 py-2.5">
                {notifNotice}
              </p>
            )}

            <div className="space-y-2.5 pt-1">
              {notifDenied ? (
                <button
                  type="button"
                  onClick={handleSkipNotifications}
                  className="w-full min-h-[48px] rounded-2xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Continue</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={notifBusy}
                  onClick={() => void handleAllowNotifications()}
                  className="w-full min-h-[48px] rounded-2xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-65 cursor-pointer"
                >
                  {notifBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                  <span>{notifBusy ? 'Opening permission prompt...' : 'Allow Notifications'}</span>
                </button>
              )}

              {!notifDenied && (
                <button
                  type="button"
                  disabled={notifBusy}
                  onClick={handleSkipNotifications}
                  className="w-full min-h-[44px] rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-[#CFC7B6] text-xs font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  <span>Not Now</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="w-full rounded-3xl bg-[#100E0A]/95 border border-[#D4AF37]/35 p-6 shadow-2xl space-y-4">
            <div className="text-center space-y-1.5">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center mb-2">
                <ShieldCheck className="w-5 h-5 text-[#EED486]" />
              </div>
              <h1 className="font-display text-xl tracking-[0.03em] text-[#FAF5E9]">
                Choose How to Continue
              </h1>
              <p className="text-xs leading-relaxed text-[#CFC7B6]">
                Sign in to sync your Bible notes, highlights, and prayer records — or continue offline as a guest anytime.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-xl bg-[#2A1710] border border-[#D97706]/50 px-3.5 py-2.5 text-xs text-[#FDE68A] leading-relaxed whitespace-pre-wrap break-words"
              >
                {authError}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={googleBusy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[48px] rounded-2xl bg-[#FAF5E9] hover:bg-white text-[#1C1917] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors disabled:opacity-65 cursor-pointer"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                <span>{googleBusy ? 'Connecting Google...' : 'Continue with Google'}</span>
              </button>

              <button
                type="button"
                onClick={handleContinueAsGuest}
                className="w-full min-h-[48px] rounded-2xl bg-[#D4AF37] hover:bg-[#EED486] text-[#0A0907] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserRound className="w-4 h-4" />
                <span>Continue as Guest</span>
              </button>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowEmailForm((open) => !open)}
                className="w-full min-h-[40px] rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-[#E3D9C5] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Use Email &amp; Password</span>
                {showEmailForm ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#BFB5A3]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#BFB5A3]" />
                )}
              </button>

              {showEmailForm && (
                <div className="mt-3 pt-3 border-t border-white/10">
                  <MemberAuthForm
                    isNight
                    compact
                    onAuthenticated={(user) => {
                      setGuestModePreference(false);
                      onAuthComplete(user);
                    }}
                    onContinueGuest={handleContinueAsGuest}
                  />
                </div>
              )}
            </div>

            <p className="text-center text-[11px] text-[#9A9080] leading-relaxed">
              Guest mode works 100% offline with your Bible, highlights, notes, and local reminders stored safely on this device.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
