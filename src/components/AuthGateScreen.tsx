"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  AuthUser,
  buildLocalDemoUser,
  createDemoJudgeUser,
  extractAuthUserFromSupabase,
  getSupabaseBrowserClient,
  saveDemoAuthUser,
} from "@/lib/db/supabaseBrowser";
import {
  evaluatePasswordStrength,
  formatFriendlyAuthError,
  isValidEmailAddress,
  normalizeEmail,
  PasswordStrengthLabel,
  STRONG_PASSWORD_HINT,
} from "@/lib/auth/validation";
import {
  PendingDealRedirect,
  sanitizePersonName,
} from "@/lib/auth/pending-redirect";
import { buildEmailCallbackUrl } from "@/lib/auth/callback-helpers";
import { AuthShowcaseReel } from "@/components/AuthShowcaseReel";

interface AuthGateScreenProps {
  pendingRedirect?: PendingDealRedirect | null;
  onAuthenticated: (user: AuthUser) => void;
}

const STRENGTH_BAR_CLASS: Record<PasswordStrengthLabel, string> = {
  Weak: "bg-[#EF4444]",
  Fair: "bg-[#F59E0B]",
  Good: "bg-[#38BDF8]",
  Strong: "bg-[#10B981]",
};

const STRENGTH_TEXT_CLASS: Record<PasswordStrengthLabel, string> = {
  Weak: "text-[#EF4444]",
  Fair: "text-[#F59E0B]",
  Good: "text-[#38BDF8]",
  Strong: "text-[#10B981]",
};

export function AuthGateScreen({
  pendingRedirect = null,
  onAuthenticated,
}: AuthGateScreenProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailReceiptsOptIn, setEmailReceiptsOptIn] = useState(true);
  const [agreedToTerms, setAgreedToTerms] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const isSignUpPasswordWeak = mode === "signup" && !passwordStrength.isStrong;
  const activeBars = password.length === 0 ? 0 : Math.max(1, passwordStrength.passedCount);

  const switchMode = (nextMode: "signin" | "signup") => {
    setMode(nextMode);
    setError(null);
    setInfoMessage(null);
  };

  const handleDemoAccess = () => {
    const demoUser = createDemoJudgeUser();
    saveDemoAuthUser(demoUser);
    onAuthenticated(demoUser);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = normalizeEmail(email);
    const cleanFirst = sanitizePersonName(firstName, 60);
    const cleanLast = sanitizePersonName(lastName, 60);
    const cleanFull = sanitizePersonName([cleanFirst, cleanLast].filter(Boolean).join(" "), 120);

    if (!isValidEmailAddress(trimmedEmail)) {
      setError("Please enter a valid email address (for example, name@example.com).");
      return;
    }

    if (mode === "signin" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (mode === "signup") {
      if (!cleanFirst) {
        setError("Please enter your first name to create an account.");
        return;
      }
      if (!passwordStrength.isStrong) {
        setError(STRONG_PASSWORD_HINT);
        return;
      }
      if (!agreedToTerms) {
        setError("Please agree to GaadiClear's Escrow Terms & Privacy Policy to continue.");
        return;
      }
    }

    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();

      if (mode === "signin") {
        if (!supabase) {
          const localUser = buildLocalDemoUser(trimmedEmail);
          saveDemoAuthUser(localUser);
          onAuthenticated(localUser);
          return;
        }

        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError || !data.user) {
          setError(
            formatFriendlyAuthError(signInError?.message, "Invalid email or password.")
          );
          return;
        }
        const extracted = extractAuthUserFromSupabase(
          data.user,
          data.session?.access_token
        );
        if (extracted) {
          onAuthenticated(extracted);
        }
        return;
      }

      // Sign-Up flow
      if (!supabase) {
        const localUser = buildLocalDemoUser(trimmedEmail, {
          firstName: cleanFirst,
          lastName: cleanLast,
          fullName: cleanFull,
        });
        saveDemoAuthUser(localUser);
        onAuthenticated(localUser);
        return;
      }

      const emailRedirectTo = buildEmailCallbackUrl(window.location.origin);
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo,
          data: {
            full_name: cleanFull || trimmedEmail.split("@")[0],
            first_name: cleanFirst,
            last_name: cleanLast,
            email_receipts_opt_in: emailReceiptsOptIn,
          },
        },
      });

      if (signUpError) {
        setError(
          formatFriendlyAuthError(
            signUpError.message,
            "Could not create account. Please check your details and try again."
          )
        );
        return;
      }

      if (signUpData.session && signUpData.user) {
        const extracted = extractAuthUserFromSupabase(
          signUpData.user,
          signUpData.session.access_token
        );
        if (extracted) {
          onAuthenticated({
            ...extracted,
            fullName: extracted.fullName || cleanFull || undefined,
            firstName: extracted.firstName || cleanFirst || undefined,
            lastName: extracted.lastName || cleanLast || undefined,
          });
          return;
        }
      }

      setInfoMessage(
        `Confirmation link sent to ${trimmedEmail}. Click the link in your inbox, then tap 'Go Back to GaadiClear' to enter.`
      );
      setMode("signin");
    } catch {
      setError("Authentication request failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full h-11 px-3.5 rounded-xl bg-[#121212] border border-white/[0.12] text-[14px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#f97316] transition-colors";

  return (
    <div
      data-testid="auth-gate-screen"
      className="min-h-screen bg-[#000000] text-[#f8fafc] grid lg:grid-cols-2"
    >
      {/* LEFT PANEL — Auth Form Card (#0a0a0a / #121212) */}
      <section className="flex flex-col justify-center items-center px-5 py-10 sm:px-10 lg:px-14 bg-[#0a0a0a] border-b lg:border-b-0 lg:border-r border-white/[0.08]">
        <div className="w-full max-w-[420px]">
          {/* Top Brand Mark + Burnt-Orange Accent Bar */}
          <div className="mb-7">
            <img
              src="/brand/gaadiclear-logo-dark.png"
              alt="GaadiClear"
              width={555}
              height={180}
              draggable={false}
              referrerPolicy="no-referrer"
              className="h-[38px] w-auto object-contain select-none"
            />
            <div
              aria-hidden="true"
              className="mt-2.5 h-[2.5px] w-12 rounded-full bg-[#f97316]"
            />
          </div>

          {/* Pending Shared Link Preservation Banner */}
          {pendingRedirect && (pendingRedirect.code || pendingRedirect.caseId) && (
            <div
              data-testid="pending-redirect-notice"
              className="mb-5 rounded-xl border border-[#f97316]/35 bg-[#f97316]/10 px-3.5 py-2.5 flex items-center gap-2.5 text-[12.5px] text-zinc-100"
            >
              <Link2 className="w-4 h-4 text-[#f97316] shrink-0" aria-hidden="true" />
              <span>
                {pendingRedirect.code
                  ? `Sign in to open shared Deal Code ${pendingRedirect.code}${
                      pendingRedirect.role ? ` as ${pendingRedirect.role}` : ""
                    }.`
                  : `Sign in to open Deal Room (${pendingRedirect.caseId}) directly.`}
              </span>
            </div>
          )}

          {/* Mode Toggle Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#121212] border border-white/[0.1] mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              data-testid="auth-tab-signin"
              onClick={() => switchMode("signin")}
              className={`h-9 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                mode === "signin"
                  ? "bg-white text-black font-semibold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              data-testid="auth-tab-signup"
              onClick={() => switchMode("signup")}
              className={`h-9 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                mode === "signup"
                  ? "bg-white text-black font-semibold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Create an account
            </button>
          </div>

          {/* Crisp Heading */}
          <div className="mb-6">
            <h1 className="text-3xl font-bold tracking-[-0.02em] text-white">
              {mode === "signin" ? "Sign in" : "Create an account"}
            </h1>
            <p className="mt-1.5 text-[13.5px] text-zinc-400">
              {mode === "signin"
                ? "Access your RTO verification checks and protected escrow deal rooms."
                : "Verify RC papers, bank NOCs, and lock escrow safely before paying."}
            </p>
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {mode === "signup" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="gate-first-name"
                    className="block text-[12px] font-medium text-zinc-300 mb-1.5"
                  >
                    First name
                  </label>
                  <input
                    id="gate-first-name"
                    data-testid="auth-first-name-input"
                    type="text"
                    autoComplete="given-name"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Vihar"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="gate-last-name"
                    className="block text-[12px] font-medium text-zinc-300 mb-1.5"
                  >
                    Last name
                  </label>
                  <input
                    id="gate-last-name"
                    data-testid="auth-last-name-input"
                    type="text"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Makwana"
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="gate-email"
                className="block text-[12px] font-medium text-zinc-300 mb-1.5"
              >
                Email
              </label>
              <input
                id="gate-email"
                data-testid="auth-email-input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="gate-password"
                className="block text-[12px] font-medium text-zinc-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="gate-password"
                  data-testid="auth-password-input"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "signup" ? 8 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  data-testid="auth-password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {mode === "signup" && password.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">Password strength</span>
                    <span className={`font-semibold ${STRENGTH_TEXT_CLASS[passwordStrength.label]}`}>
                      {passwordStrength.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((idx) => (
                      <div
                        key={idx}
                        className={`h-1 rounded-full transition-colors ${
                          idx <= activeBars
                            ? STRENGTH_BAR_CLASS[passwordStrength.label]
                            : "bg-white/[0.12]"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {passwordStrength.rules.map((rule) => (
                      <span
                        key={rule.id}
                        className={`inline-flex items-center gap-1.5 text-[11px] ${
                          rule.passed ? "text-[#10b981]" : "text-zinc-500"
                        }`}
                      >
                        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{rule.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {mode === "signup" && (
              <div className="space-y-2.5 pt-1">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={emailReceiptsOptIn}
                    onChange={(e) => setEmailReceiptsOptIn(e.target.checked)}
                    data-testid="auth-receipts-checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#121212] accent-[#f97316]"
                  />
                  <span className="text-[12px] leading-snug text-zinc-300">
                    Send me deal escrow &amp; RTO verification receipts via email
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    data-testid="auth-terms-checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#121212] accent-[#f97316]"
                  />
                  <span className="text-[12px] leading-snug text-zinc-300">
                    I agree to GaadiClear&apos;s Escrow Terms &amp; Privacy Policy
                  </span>
                </label>
              </div>
            )}

            {error && (
              <div
                role="alert"
                data-testid="auth-gate-error"
                className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-[12.5px] font-medium text-red-300"
              >
                {error}
              </div>
            )}

            {infoMessage && (
              <div
                role="status"
                data-testid="auth-gate-info"
                className="rounded-xl border border-[#10b981]/35 bg-[#10b981]/10 px-3.5 py-2.5 text-[12.5px] font-medium text-[#10b981]"
              >
                {infoMessage}
              </div>
            )}

            {/* Primary High-Contrast Submit Button */}
            <button
              type="submit"
              disabled={submitting || isSignUpPasswordWeak}
              data-testid="auth-gate-submit-btn"
              className="w-full py-3 px-4 rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{mode === "signin" ? "Sign In" : "Create Account"}</span>
            </button>
          </form>

          {/* 1-Click Judge / Demo Access Footer Button */}
          <div className="mt-4 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={handleDemoAccess}
              disabled={submitting}
              data-testid="auth-gate-demo-btn"
              className="w-full py-2.5 px-4 rounded-xl border border-white/[0.12] bg-[#121212]/60 text-[13px] font-medium text-zinc-300 hover:text-white hover:border-[#f97316] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#f97316] shrink-0" aria-hidden="true" />
              <span>Continue with Demo Buyer/Broker Account (1-Click)</span>
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT PANEL — Zero-Lag 4-Stage Cinematic Luxury Car & Verification Reel */}
      <aside className="hidden lg:flex relative overflow-hidden bg-[#000000]">
        <AuthShowcaseReel />
      </aside>
    </div>
  );
}
