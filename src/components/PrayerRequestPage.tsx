import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { FELLOWSHIP_META } from '../data/fellowshipData';
import { FIREBASE_CONSOLE_DB_URL } from '../lib/firebase';
import { formatFriendlyFirestoreError, isQuotaExceededError } from '../lib/firestoreErrors';
import {
  PRAYER_CATEGORIES,
  PRAYER_REQUEST_LIMITS,
  submitPrayerRequest,
  validatePrayerRequestInput,
} from '../lib/prayerRequestsService';

const SUBMISSION_COOLDOWN_MS = 60_000;
const MIN_FORM_FILL_MS = 3_000;
const LAST_SUBMIT_KEY = 'ga_last_prayer_submit_at';

interface PrayerRequestPageProps {
  onBack: () => void;
  onOpenDailyScripture: () => void;
}

export function PrayerRequestPage({
  onBack,
  onOpenDailyScripture,
}: PrayerRequestPageProps) {
  const [name, setName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<string>('Spiritual Growth');
  const [body, setBody] = useState('');
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const formOpenedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [submitted]);

  const handleReset = () => {
    setName('');
    setIsAnonymous(false);
    setPhone('');
    setEmail('');
    setCategory('Spiritual Growth');
    setBody('');
    setPrivacyConfirmed(false);
    setHoneypot('');
    setError(null);
    setIsQuotaError(false);
    setSubmitted(false);
    formOpenedAtRef.current = Date.now();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    // Silent honeypot trap for automated spam bots
    if (honeypot.trim().length > 0) {
      setSubmitted(true);
      return;
    }

    // Cooldown check to prevent rapid repeated submissions from the same browser
    try {
      const lastTs = Number(window.localStorage.getItem(LAST_SUBMIT_KEY) ?? '0');
      const remainingMs = SUBMISSION_COOLDOWN_MS - (Date.now() - lastTs);
      if (lastTs > 0 && remainingMs > 0) {
        const seconds = Math.ceil(remainingMs / 1000);
        setError(
          `Please wait ${seconds} second${seconds === 1 ? '' : 's'} before sending another prayer request.`
        );
        setIsQuotaError(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } catch {
      // ignore storage errors
    }

    // Basic bot-speed check
    if (Date.now() - formOpenedAtRef.current < MIN_FORM_FILL_MS) {
      setError('Please take a moment to review your prayer request before submitting.');
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const validationError = validatePrayerRequestInput({
      name,
      isAnonymous,
      phone,
      email,
      category,
      body,
    });

    if (validationError) {
      setError(validationError);
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!privacyConfirmed) {
      setError('Please confirm the privacy notice before submitting your prayer request.');
      setIsQuotaError(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    setError(null);
    setIsQuotaError(false);

    try {
      await submitPrayerRequest({
        name,
        isAnonymous,
        phone,
        email,
        category,
        body,
      });
      try {
        window.localStorage.setItem(LAST_SUBMIT_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }
      setSubmitted(true);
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
      <header className="sticky top-0 z-30 bg-[#070705] text-[#FAF5E9] border-b border-[#D4AF37]/25">
        <div className="max-w-5xl mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="inline-flex items-center gap-2 text-xs sm:text-sm tracking-[0.04em] text-[#EED486] hover:text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>

          <span className="font-display text-xs sm:text-sm tracking-[0.14em] text-[#FAF5E9] uppercase truncate">
            {FELLOWSHIP_META.shortTitle}
          </span>
        </div>
      </header>

      {/* Hero header band */}
      <section className="bg-[#0B0A08] text-[#FAF5E9] py-14 md:py-20 border-b border-[#D4AF37]/25">
        <div className="max-w-3xl mx-auto px-6 md:px-10 text-center">
          <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            {FELLOWSHIP_META.fullTitle} · Confidential Intercession
          </p>
          <h1 className="mt-4 font-display text-3xl sm:text-4xl md:text-[2.75rem] tracking-[0.04em] text-[#FAF5E9] leading-tight text-balance">
            {submitted ? 'Prayer Request Received' : 'Share a Prayer Request'}
          </h1>
          <p className="mt-4 text-[15px] md:text-base leading-relaxed text-[#CFC7B6] max-w-xl mx-auto">
            {submitted
              ? 'Our fellowship admins will keep your request private and lift it up in prayer.'
              : 'Let our fellowship leaders stand with you in prayer. Your request is strictly private — only fellowship admins can see and read it.'}
          </p>
        </div>
      </section>

      {/* Main content */}
      <main className="flex-1 py-14 md:py-20 px-6 md:px-10">
        {submitted ? (
          <div className="max-w-2xl mx-auto bg-white border border-[#D9D1C2] p-8 sm:p-12 text-center">
            <div className="mx-auto w-14 h-14 border border-[#7F5E10]/45 bg-[#FEF3C7]/45 flex items-center justify-center text-[#7F5E10]">
              <Lock className="w-7 h-7" />
            </div>

            <p className="mt-6 text-xs tracking-[0.14em] uppercase text-[#7F5E10]">
              Private · Admins Only
            </p>
            <h2 className="mt-3 font-display text-2xl sm:text-3xl tracking-[0.03em] text-[#1C1917]">
              We Are Praying With You
            </h2>
            <p className="mt-5 text-[15.5px] leading-[1.85] text-[#4A443D] max-w-lg mx-auto">
              Your prayer request has been safely received. It is{' '}
              <span className="font-semibold text-[#1C1917]">
                never shown publicly on the website
              </span>{' '}
              — only authorized fellowship admins can see and read it as we intercede for you.
            </p>

            <div className="mt-8 pt-6 border-t border-[#E4DDD0] max-w-md mx-auto flex items-center justify-center gap-2 text-xs text-[#6B6257]">
              <Check className="w-4 h-4 text-[#3F6212] shrink-0" />
              <span>“The effectual fervent prayer of a righteous man availeth much.” — James 5:16</span>
            </div>

            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onOpenDailyScripture}
                className="w-full sm:w-auto px-7 py-3 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer"
              >
                Read Today’s Scripture
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto px-6 py-3 text-sm tracking-[0.04em] border border-[#C9C0B0] text-[#4A443D] hover:text-[#1C1917] hover:border-[#7F5E10] transition-colors cursor-pointer"
              >
                Send Another Request
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="max-w-3xl mx-auto bg-white border border-[#D9D1C2] p-6 sm:p-10 md:p-12 space-y-8"
          >
            {/* Invisible anti-spam trap */}
            <div aria-hidden="true" className="hidden">
              <label htmlFor="prayer-website-field">Website</label>
              <input
                id="prayer-website-field"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {/* Clear upfront admin-only confidentiality notice */}
            <div className="bg-[#F3EFE6] border border-[#D4AF37]/40 p-5 flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#7F5E10] shrink-0 mt-0.5" />
              <div className="text-sm leading-relaxed text-[#3B352E]">
                <p className="font-semibold text-[#1C1917]">
                  Strictly Private — Only Fellowship Admins Can Read This
                </p>
                <p className="mt-1 text-xs sm:text-sm text-[#4A443D]">
                  Your prayer request is never posted publicly and cannot be viewed by other
                  visitors. Only authorized admins of {FELLOWSHIP_META.fullTitle} can access and
                  pray over what you share.
                </p>
              </div>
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

            {/* Name + Anonymous option */}
            <div className="space-y-3">
              <label
                htmlFor="prayer-name"
                className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
              >
                Your Name <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
              </label>
              <input
                id="prayer-name"
                type="text"
                value={isAnonymous ? '' : name}
                onChange={(e) => setName(e.target.value)}
                maxLength={PRAYER_REQUEST_LIMITS.NAME_MAX}
                placeholder={isAnonymous ? 'Submitting anonymously' : 'Enter your name (or leave blank)'}
                disabled={submitting || isAnonymous}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
              />
              <label
                htmlFor="prayer-anonymous"
                className="inline-flex items-center gap-2.5 text-xs text-[#4A443D] cursor-pointer"
              >
                <input
                  id="prayer-anonymous"
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  disabled={submitting}
                  className="w-4 h-4 accent-[#7F5E10] cursor-pointer"
                />
                <span>Submit anonymously (do not attach my name)</span>
              </label>
            </div>

            {/* Optional Phone & Email for private follow-up */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="prayer-phone"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Phone Number{' '}
                  <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
                </label>
                <input
                  id="prayer-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={PRAYER_REQUEST_LIMITS.PHONE_MAX}
                  placeholder="e.g. +256 759 667 283"
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] tabular-nums focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
                <p className="mt-1.5 text-[11px] text-[#6B6257]">
                  Only add if you would like a leader to reach out privately.
                </p>
              </div>

              <div>
                <label
                  htmlFor="prayer-email"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
                >
                  Email Address{' '}
                  <span className="text-[#7A7063] normal-case tracking-normal">(Optional)</span>
                </label>
                <input
                  id="prayer-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={PRAYER_REQUEST_LIMITS.EMAIL_MAX}
                  placeholder="you@example.com"
                  disabled={submitting}
                  className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {/* Category */}
            <div>
              <label
                htmlFor="prayer-category"
                className="block text-xs tracking-[0.1em] uppercase text-[#3B352E] mb-2"
              >
                Prayer Category <span className="text-[#9A3412]">*</span>
              </label>
              <select
                id="prayer-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={submitting}
                required
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3 text-[15px] text-[#1C1917] focus:outline-none focus:border-[#7F5E10] transition-colors disabled:opacity-60"
              >
                {PRAYER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Prayer Request Body */}
            <div>
              <div className="flex items-baseline justify-between gap-4 mb-2">
                <label
                  htmlFor="prayer-body"
                  className="block text-xs tracking-[0.1em] uppercase text-[#3B352E]"
                >
                  Your Prayer Request <span className="text-[#9A3412]">*</span>
                </label>
                <span className="text-[11px] tabular-nums text-[#7A7063]">
                  {bodyLength} / {PRAYER_REQUEST_LIMITS.BODY_MAX}
                </span>
              </div>
              <textarea
                id="prayer-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={PRAYER_REQUEST_LIMITS.BODY_MAX}
                rows={7}
                placeholder="Share freely how we can pray with you..."
                required
                disabled={submitting}
                className="w-full bg-[#FAF8F3] border border-[#CFC7B7] px-4 py-3.5 text-[15.5px] leading-[1.75] text-[#1C1917] placeholder:text-[#9A9184] focus:outline-none focus:border-[#7F5E10] transition-colors resize-y disabled:opacity-60"
              />
              <p className="mt-2 text-xs text-[#6B6257]">
                Minimum {PRAYER_REQUEST_LIMITS.BODY_MIN} characters.
              </p>
            </div>

            {/* Privacy & consent notice */}
            <div className="bg-[#FAF8F3] border border-[#E4DDD0] p-5 space-y-3.5">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#7F5E10] shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed text-[#4A443D]">
                  Your request is sent directly to our private admin desk. It will never appear on
                  the public website. If you are under 18 and choose to share phone or email
                  details, please get a parent or guardian&apos;s permission first.
                </p>
              </div>

              <label
                htmlFor="prayer-privacy-consent"
                className="flex items-start gap-2.5 pt-2 border-t border-[#E4DDD0] cursor-pointer text-xs text-[#2B2621]"
              >
                <input
                  id="prayer-privacy-consent"
                  type="checkbox"
                  checked={privacyConfirmed}
                  onChange={(e) => setPrivacyConfirmed(e.target.checked)}
                  disabled={submitting}
                  className="mt-0.5 w-4 h-4 accent-[#7F5E10] shrink-0 cursor-pointer"
                />
                <span>
                  I understand that only authorized fellowship admins can see and read my prayer
                  request.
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
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 text-sm font-medium tracking-[0.05em] bg-[#1C1917] text-[#FAF8F3] hover:bg-[#322D28] transition-colors cursor-pointer disabled:opacity-70"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending Privately...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Send Private Prayer Request
                  </>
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
