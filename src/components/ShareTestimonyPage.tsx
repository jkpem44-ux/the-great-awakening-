import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Camera, Check, Clock, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { FIREBASE_CONSOLE_DB_URL } from '../lib/firebase';
import { formatFriendlyFirestoreError, isQuotaExceededError } from '../lib/firestoreErrors';
import {
  submitTestimony,
  TESTIMONY_LIMITS,
  validateSubmissionInput,
} from '../lib/testimoniesService';
import { compressPortraitPhoto } from '../utils/compressPhoto';

const SUBMISSION_COOLDOWN_MS = 60_000;
const MIN_FORM_FILL_MS = 3_000;
const LAST_SUBMIT_KEY = 'ga_last_testimony_submit_at';

export interface TestimonyPrefill {
  name?: string;
  phone?: string;
  body?: string;
}

interface ShareTestimonyPageProps {
  onBack: () => void;
  prefill?: TestimonyPrefill | null;
}

export function ShareTestimonyPage({ onBack, prefill }: ShareTestimonyPageProps) {
  const [name, setName] = useState(prefill?.name ?? '');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState(prefill?.phone ?? '');
  const [email, setEmail] = useState('');
  const [howHeard, setHowHeard] = useState('');
  const [invitedBy, setInvitedBy] = useState('');
  const [body, setBody] = useState(prefill?.body ?? '');
  const [showPrefillNotice, setShowPrefillNotice] = useState(Boolean(prefill));
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [submittedName, setSubmittedName] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formOpenedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!prefill) return;
    if (prefill.name) setName(prefill.name);
    if (prefill.phone) setPhone(prefill.phone);
    if (prefill.body) setBody(prefill.body);
    setShowPrefillNotice(true);
  }, [prefill]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [submittedName]);

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setPhotoError(null);
    setPhotoProcessing(true);
    try {
      const compressed = await compressPortraitPhoto(file);
      setPhotoUrl(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not load this photo.');
      setPhotoUrl('');
    } finally {
      setPhotoProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUrl('');
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleReset = () => {
    setName('');
    setAge('');
    setPhone('');
    setEmail('');
    setHowHeard('');
    setInvitedBy('');
    setBody('');
    setShowPrefillNotice(false);
    setPhotoUrl('');
    setPhotoError(null);
    setPrivacyConfirmed(false);
    setHoneypot('');
    setError(null);
    setIsQuotaError(false);
    setSubmittedName(null);
    formOpenedAtRef.current = Date.now();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || photoProcessing) return;

    // Silent honeypot trap for automated spam bots
    if (honeypot.trim().length > 0) {
      setSubmittedName(name.trim() || 'Friend');
      return;
    }

    // Cooldown check to prevent rapid repeated submissions from the same browser
    try {
      const lastTs = Number(window.localStorage.getItem(LAST_SUBMIT_KEY) ?? '0');
      const remainingMs = SUBMISSION_COOLDOWN_MS - (Date.now() - lastTs);
      if (lastTs > 0 && remainingMs > 0) {
        const seconds = Math.ceil(remainingMs / 1000);
        setError(`Please wait ${seconds} second${seconds === 1 ? '' : 's'} before submitting another testimony.`);
        setIsQuotaError(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } catch {
      // ignore storage errors
    }

    // Basic bot-speed check
    if (Date.now() - formOpenedAtRef.current < MIN_FORM_FILL_MS) {
      setError('Please take a moment to review your testimony before submitting.');
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const validationError = validateSubmissionInput({
      name,
      age,
      phone,
      email,
      howHeard,
      invitedBy,
      body,
      photoUrl,
    });

    if (validationError) {
      setError(validationError);
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!privacyConfirmed) {
      setError('Please confirm the privacy and youth safety notice before submitting.');
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    setError(null);
    setIsQuotaError(false);

    try {
      await submitTestimony({
        name,
        age,
        phone,
        email,
        howHeard,
        invitedBy,
        body,
        photoUrl,
      });
      try {
        window.localStorage.setItem(LAST_SUBMIT_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }
      setSubmittedName(name.trim());
    } catch (err) {
      setIsQuotaError(isQuotaExceededError(err));
      setError(formatFriendlyFirestoreError(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const bodyLength = body.trim().length;

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C1917] flex flex-col">
      {/* Sanctuary top navigation bar */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-10 h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Testimonies
          </button>

          <span className="inline-flex items-center gap-2 font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase min-w-0">
            <span className="w-7 h-7 rounded-full overflow-hidden border border-[#D4AF37]/50 bg-[#070705] shrink-0 block">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-11-28_at_15.04.13_fc726ff9.jpeg"
                alt={`${FELLOWSHIP_META.fullTitle} logo`}
                className="w-full h-full object-cover object-top scale-[1.36] origin-[50%_4%]"
              />
            </span>
            <span className="truncate">{FELLOWSHIP_META.shortTitle}</span>
          </span>
        </div>
      </header>

      {/* Hero header band */}
      <section className="bg-[#0B0A08] text-[#FAF5E9] py-14 md:py-20 border-b border-[#D4AF37]/25">
        <div className="max-w-3xl mx-auto px-6 md:px-10 text-center">
          <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            {FELLOWSHIP_META.fullTitle} · Living Witnesses
          </p>
          <h1 className="mt-4 font-display text-3xl sm:text-4xl md:text-[2.75rem] tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
            {submittedName ? 'Waiting for Approval' : 'Record Your Testimony'}
          </h1>
          <p className="mt-4 text-[15px] md:text-base leading-relaxed text-[#CFC7B6] max-w-xl mx-auto">
            {submittedName
              ? 'Your story has been safely received by our fellowship team.'
              : 'Share what the Lord has done in your life. Your testimony stays private until reviewed and approved by our admins.'}
          </p>
        </div>
      </section>

      {/* Main content */}
      <main className="flex-1 py-12 sm:py-14 md:py-20 px-4 sm:px-6 md:px-10">
        {submittedName ? (
          <div className="max-w-2xl mx-auto bg-white border border-[#D9D1C2] p-8 sm:p-12 text-center">
            <div className="mx-auto w-14 h-14 border border-[#7F5E10]/45 bg-[#FEF3C7]/45 flex items-center justify-center text-[#7F5E10]">
              <Clock className="w-7 h-7" />
            </div>

            <p className="mt-6 text-xs tracking-[0.14em] uppercase text-[#7F5E10]">
              Status · Waiting for Approval
            </p>
            <h2 className="mt-3 font-display text-2xl sm:text-3xl tracking-[0.03em] text-[#1C1917]">
              Thank You, {submittedName}
            </h2>
            <p className="mt-5 text-[15.5px] leading-[1.85] text-[#4A443D] max-w-lg mx-auto">
              Your testimony has been submitted and is now{' '}
              <span className="font-semibold text-[#1C1917]">waiting for admin approval to be uploaded</span>{' '}
              to the website. It is not visible to other visitors yet. Once a fellowship admin
              reviews and approves it, it will appear under{' '}
              <span className="text-[#1C1917]">Lives Impacted Through the Fellowship</span>.
            </p>

            <div className="mt-8 pt-6 border-t border-[#E4DDD0] max-w-md mx-auto flex items-center justify-center gap-2 text-xs text-[#6B6257]">
              <Check className="w-4 h-4 text-[#3F6212] shrink-0" />
              <span>Your phone number, email, age, and referral details remain private for admins only.</span>
            </div>

            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onBack}
                className="w-full sm:w-auto px-8 py-3 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
              >
                Return to Testimonies
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto px-6 py-3 text-sm tracking-[0.04em] border border-[#C9C0B0] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
              >
                Record Another Testimony
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="max-w-3xl mx-auto bg-white border border-[#D9D1C2] p-6 sm:p-10 md:p-12 space-y-8"
          >
            {/* Invisible anti-spam trap (ignored by screen readers and keyboard users) */}
            <div aria-hidden="true" className="hidden">
              <label htmlFor="share-website-field">Website</label>
              <input
                id="share-website-field"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {showPrefillNotice && (
              <div className="bg-[#FEF3C7]/45 border border-[#D4AF37]/60 px-4 py-3.5 text-xs sm:text-sm text-[#3B352E]">
                Pre-filled from your answered prayer. Add the remaining details below and share
                what the Lord has done.
              </div>
            )}

            <div className="pb-6 border-b border-[#E4DDD0]">
              <p className="text-xs tracking-[0.12em] uppercase text-[#7F5E10]">
                Submission Details
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#575049]">
                Fields marked with <span className="text-[#9A3412] font-semibold">*</span> are
                required. Only your photo is optional. Your phone number, email, age, how you heard
                about us, and who brought you are kept{' '}
                <span className="font-medium text-[#1C1917]">private</span> for fellowship admins
                only so we can reach out and stay in touch.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#9A3412]/35 bg-[#FFF7ED] px-4 py-3.5 text-sm text-[#7C2D12]"
              >
                <p>{error}</p>
                {isQuotaError && (
                  <a
                    href={FIREBASE_CONSOLE_DB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-block underline text-xs text-[#9A3412]"
                  >
                    Open database usage in Firebase Console
                  </a>
                )}
              </div>
            )}

            {/* Full Names & Age */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6">
              <div className="sm:col-span-8">
                <label
                  htmlFor="share-full-name"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Full Names <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="share-full-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={TESTIMONY_LIMITS.NAME_MAX}
                  placeholder="Enter your full names"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="share-age"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Age <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="share-age"
                  type="number"
                  inputMode="numeric"
                  min={TESTIMONY_LIMITS.AGE_MIN}
                  max={TESTIMONY_LIMITS.AGE_MAX}
                  step={1}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g. 22"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] tabular-nums focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {/* Phone Number & Email Address (Private — Admin Outreach Only) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="share-phone"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Phone Number <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="share-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={TESTIMONY_LIMITS.PHONE_MAX}
                  placeholder="e.g. +256 759 667 283"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] tabular-nums focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="share-email"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Email Address <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="share-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={TESTIMONY_LIMITS.EMAIL_MAX}
                  placeholder="you@example.com"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {/* How Heard & Who Brought You */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="share-how-heard"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  How did you get to know about us? <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="share-how-heard"
                  type="text"
                  value={howHeard}
                  onChange={(e) => setHowHeard(e.target.value)}
                  maxLength={TESTIMONY_LIMITS.HOW_HEARD_MAX}
                  placeholder="e.g. WhatsApp invite, church friend, link"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="share-invited-by"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Who brought you to the group? <span className="text-[#9A3412]">*</span>
                </label>
                <input
                  id="share-invited-by"
                  type="text"
                  value={invitedBy}
                  onChange={(e) => setInvitedBy(e.target.value)}
                  maxLength={TESTIMONY_LIMITS.INVITED_BY_MAX}
                  placeholder="Enter the person's name"
                  required
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {/* Full Testimony */}
            <div>
              <div className="flex items-baseline justify-between gap-4 mb-2">
                <label
                  htmlFor="share-full-testimony"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
                >
                  Your Full Testimony <span className="text-[#9A3412]">*</span>
                </label>
                <span className="text-[11px] tabular-nums text-[#7A7063]">
                  {bodyLength} / {TESTIMONY_LIMITS.BODY_MAX}
                </span>
              </div>
              <textarea
                id="share-full-testimony"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={TESTIMONY_LIMITS.BODY_MAX}
                rows={9}
                placeholder="Write freely about how God met you, answered prayer, or transformed your life through The Great Awakening Fellowship..."
                required
                disabled={submitting}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3.5 text-[15.5px] leading-[1.75] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors resize-y disabled:opacity-60"
              />
              <p className="mt-2 text-xs text-[#6B6257]">
                Minimum {TESTIMONY_LIMITS.BODY_MIN} characters. Press Enter twice to start a new
                paragraph.
              </p>
            </div>

            {/* Optional Photo Upload */}
            <div className="pt-2 border-t border-[#E4DDD0]">
              <div className="flex items-baseline justify-between gap-4 mb-3 pt-4">
                <label
                  htmlFor="share-photo-input"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
                >
                  Your Photo <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-5 bg-[#FAF8F3] border border-dashed border-[#C9C0B0] p-5">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="Selected testimony portrait preview"
                    className="w-24 h-24 object-cover border border-[#D4AF37]/50 shrink-0"
                  />
                ) : (
                  <div className="w-24 h-24 border border-[#D9D1C2] bg-[#F3EFE6] flex items-center justify-center text-[#8B8174] shrink-0">
                    {photoProcessing ? (
                      <Loader2 className="w-6 h-6 animate-spin text-[#7F5E10]" />
                    ) : (
                      <Camera className="w-6 h-6" />
                    )}
                  </div>
                )}

                <div className="flex-1 space-y-2">
                  <p className="text-sm text-[#3B352E]">
                    {photoUrl
                      ? 'Photo ready. It will only appear if an admin approves your testimony.'
                      : 'Add a clear portrait photo of yourself if you would like it shown beside your testimony.'}
                  </p>
                  <p className="text-xs text-[#6B6257]">
                    JPG, PNG, or WebP. Automatically resized so it uploads smoothly even on mobile
                    data.
                  </p>

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <input
                      ref={fileInputRef}
                      id="share-photo-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      disabled={submitting || photoProcessing}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={submitting || photoProcessing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs tracking-[0.06em] uppercase border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-[#FAF8F3] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {photoUrl ? 'Change Photo' : 'Choose Photo'}
                    </button>

                    {photoUrl && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-[#7C2D12] hover:text-[#991B1B] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  {photoError && (
                    <p role="alert" className="text-xs text-[#9A3412] pt-1">
                      {photoError}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Short Privacy & Youth Safety Notice */}
            <div className="bg-[#FAF8F3] border border-[#E4DDD0] p-5 space-y-3.5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed text-[#4A443D] space-y-1">
                  <p className="font-semibold text-[#1C1917] uppercase tracking-[0.08em] text-[11px]">
                    Privacy &amp; Youth Safety
                  </p>
                  <p>
                    Only your display name, testimony, and optional photo appear publicly after an
                    admin approves them. Your phone number, email, age, and referral details stay{' '}
                    <span className="font-medium text-[#1C1917]">strictly private</span> for
                    fellowship admins only.
                  </p>
                  <p>
                    If you are <span className="font-medium text-[#1C1917]">under 18</span>, please
                    get a parent or guardian&apos;s permission before sharing your contact details
                    or photo. You can ask us to remove or edit your story anytime via{' '}
                    <span className="tabular-nums text-[#1C1917]">
                      {FELLOWSHIP_META.leaderPhone}
                    </span>
                    .
                  </p>
                </div>
              </div>

              <label
                htmlFor="share-privacy-consent"
                className="flex items-start gap-2.5 pt-2 border-t border-[#E4DDD0] cursor-pointer text-xs text-[#2B2621]"
              >
                <input
                  id="share-privacy-consent"
                  type="checkbox"
                  checked={privacyConfirmed}
                  onChange={(e) => setPrivacyConfirmed(e.target.checked)}
                  disabled={submitting}
                  className="mt-0.5 w-4 h-4 accent-[#7F5E10] shrink-0 cursor-pointer"
                />
                <span>
                  I confirm this is my honest testimony, I agree to my details being reviewed
                  privately by fellowship admins, and if I am under 18 I have a parent or
                  guardian&apos;s permission.
                </span>
              </label>
            </div>

            {/* Submit Actions */}
            <div className="pt-6 border-t border-[#E4DDD0] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-4">
              <button
                type="button"
                onClick={onBack}
                disabled={submitting}
                className="px-6 py-3 text-sm tracking-[0.04em] border border-[#C9C0B0] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer disabled:opacity-60"
              >
                Cancel &amp; Go Back
              </button>

              <button
                type="submit"
                disabled={submitting || photoProcessing}
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting for Approval...
                  </>
                ) : (
                  'Submit Testimony for Approval'
                )}
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Quiet footer */}
      <footer className="bg-[#070705] text-[#9E9484] border-t border-white/10 py-8 px-6 text-center text-xs">
        <p className="font-display tracking-[0.12em] text-[#E8DFCE]">
          {FELLOWSHIP_META.fullTitle} @{FELLOWSHIP_META.year}
        </p>
        <p className="mt-1">
          {FELLOWSHIP_META.leader} · {FELLOWSHIP_META.leaderPhone}
        </p>
      </footer>
    </div>
  );
}
