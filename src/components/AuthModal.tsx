"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import {
  AuthUser,
  buildLocalDemoUser,
  createDemoJudgeUser,
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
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

interface AuthModalProps {
  open: boolean;
  reason?: string | null;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const STRENGTH_BAR_CLASS: Record<PasswordStrengthLabel, string> = {
  Weak: "bg-[#EF4444]",
  Fair: "bg-[#F59E0B]",
  Good: "bg-[#38BDF8]",
  Strong: "bg-[#10B981]",
};

const STRENGTH_TEXT_CLASS: Record<PasswordStrengthLabel, string> = {
  Weak: "text-[#DC2626] [html[data-ax-mode='dark']_&]:text-[#EF4444]",
  Fair: "text-[#D97706] [html[data-ax-mode='dark']_&]:text-[#F59E0B]",
  Good: "text-[#0284C7] [html[data-ax-mode='dark']_&]:text-[#38BDF8]",
  Strong: "text-[#059669] [html[data-ax-mode='dark']_&]:text-[#10B981]",
};

export function AuthModal({ open, reason, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const supabaseReady = isSupabaseBrowserConfigured();
  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const isSignUpBlocked = mode === "signup" && !passwordStrength.isStrong;

  useEffect(() => {
    if (!open) {
      setShowPassword(false);
      return;
    }
    setError(null);
    setInfoMessage(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleContinueAsDemoJudge = () => {
    const demoJudge = createDemoJudgeUser();
    saveDemoAuthUser(demoJudge);
    onAuthenticated(demoJudge);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = normalizeEmail(email);
    if (!isValidEmailAddress(trimmedEmail)) {
      setError("Please enter a valid email address (for example, name@example.com).");
      return;
    }

    if (mode === "signin" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (mode === "signup" && !passwordStrength.isStrong) {
      setError(STRONG_PASSWORD_HINT);
      return;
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
        onAuthenticated({
          id: data.user.id,
          email: data.user.email || trimmedEmail,
          isDemoJudge: false,
          accessToken: data.session?.access_token,
        });
        return;
      }

      // Sign Up flow: call server-side auto-confirmed route first
      const signupRes = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      let signupData: {
        ok?: boolean;
        fallbackLocal?: boolean;
        needsEmailConfirmation?: boolean;
        error?: string;
        user?: { id?: string; email?: string };
      } = {};
      try {
        signupData = (await signupRes.json()) as typeof signupData;
      } catch {
        signupData = {};
      }

      if (!signupRes.ok || !signupData.ok) {
        setError(
          formatFriendlyAuthError(
            signupData.error,
            "Could not create account. Please check your details and try again."
          )
        );
        return;
      }

      if (signupData.needsEmailConfirmation) {
        setInfoMessage(
          "Account created! Check your inbox and click the confirmation link, then sign in here."
        );
        setMode("signin");
        return;
      }

      if (signupData.fallbackLocal || !supabase) {
        const localUser: AuthUser = {
          id:
            typeof signupData.user?.id === "string" && signupData.user.id.trim().length > 0
              ? signupData.user.id.trim()
              : buildLocalDemoUser(trimmedEmail).id,
          email: signupData.user?.email || trimmedEmail,
          isDemoJudge: false,
        };
        saveDemoAuthUser(localUser);
        onAuthenticated(localUser);
        return;
      }

      // Immediately sign in the newly auto-confirmed Supabase user
      const { data: signInData, error: postSignupSignInError } =
        await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

      if (postSignupSignInError || !signInData.user) {
        setInfoMessage("Account created! Please sign in with your email and password.");
        setMode("signin");
        if (postSignupSignInError?.message) {
          setError(
            formatFriendlyAuthError(
              postSignupSignInError.message,
              "Account created, but automatic sign-in failed. Please sign in manually."
            )
          );
        }
        return;
      }

      onAuthenticated({
        id: signInData.user.id,
        email: signInData.user.email || trimmedEmail,
        isDemoJudge: false,
        accessToken: signInData.session?.access_token,
      });
    } catch {
      setError("Authentication request failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors";

  const activeBars =
    password.length === 0 ? 0 : Math.max(1, passwordStrength.passedCount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] shadow-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 pb-3.5 mb-4 border-b border-[var(--border)]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Private Deal Workspace</span>
            </div>
            <h2
              id="auth-modal-title"
              className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] mt-0.5"
            >
              {mode === "signin" ? "Sign in to GaadiClear" : "Create your account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {reason && (
          <p className="mb-3.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/30 px-3 py-2 text-[12px] text-[var(--ink-primary)]">
            {reason}
          </p>
        )}

        {/* Prominent 1-click Hackathon Judge Instant Access */}
        <button
          type="button"
          onClick={handleContinueAsDemoJudge}
          data-testid="demo-judge-login-btn"
          className="w-full h-11 px-4 rounded-xl bg-[#C84B11] hover:bg-[#D95516] text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.985] transition-all mb-4"
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Continue as Demo Judge (Instant Access)</span>
        </button>

        <div className="relative flex items-center justify-center my-3.5">
          <div className="absolute inset-x-0 border-t border-[var(--border)]" />
          <span className="relative px-2.5 bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ink-muted)]">
            or with email
          </span>
        </div>

        {/* Sign In / Sign Up Tabs */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] mb-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            onClick={() => {
              setMode("signin");
              setError(null);
              setInfoMessage(null);
            }}
            className={`h-8 rounded-md text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              mode === "signin"
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            onClick={() => {
              setMode("signup");
              setError(null);
              setInfoMessage(null);
            }}
            className={`h-8 rounded-md text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              mode === "signup"
                ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Up</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="broker@gaadiclear.in"
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={mode === "signup" ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={`${inputClass} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)] transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>

            {mode === "signup" && (
              <div
                data-testid="password-strength-checker"
                className="mt-2.5 rounded-xl bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-black/60 border border-[var(--border)] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[var(--ink-secondary)]">
                    Password Strength
                  </span>
                  <span
                    data-testid="password-strength-label"
                    className={`font-semibold tracking-[0.01em] ${
                      password.length === 0
                        ? "text-[var(--ink-muted)]"
                        : STRENGTH_TEXT_CLASS[passwordStrength.label]
                    }`}
                  >
                    {password.length === 0 ? "Weak" : passwordStrength.label}
                  </span>
                </div>

                {/* 4-bar visual strength meter */}
                <div
                  className="grid grid-cols-4 gap-1.5"
                  aria-label={`Password strength: ${passwordStrength.label}`}
                >
                  {[1, 2, 3, 4].map((barIndex) => {
                    const isFilled = barIndex <= activeBars;
                    return (
                      <div
                        key={barIndex}
                        className={`h-1.5 rounded-full transition-colors duration-200 ${
                          isFilled
                            ? STRENGTH_BAR_CLASS[passwordStrength.label]
                            : "bg-[var(--border-strong)] [html[data-ax-mode='dark']_&]:bg-white/[0.12]"
                        }`}
                      />
                    );
                  })}
                </div>

                {/* 4 compact requirement indicators */}
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  {passwordStrength.rules.map((rule) => (
                    <div
                      key={rule.id}
                      data-testid={`pwd-rule-${rule.id}`}
                      data-passed={rule.passed ? "true" : "false"}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                        rule.passed
                          ? "bg-[#10B981]/12 border-[#10B981]/40 text-[#059669] [html[data-ax-mode='dark']_&]:bg-[#10B981]/15 [html[data-ax-mode='dark']_&]:text-[#10B981]"
                          : "bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-white/[0.03] border-[var(--border)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center shrink-0 ${
                          rule.passed
                            ? "bg-[#10B981]/20 text-[#059669] [html[data-ax-mode='dark']_&]:bg-[#10B981]/25 [html[data-ax-mode='dark']_&]:text-[#10B981]"
                            : "bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-white/[0.06] text-[var(--ink-muted)]"
                        }`}
                        aria-hidden="true"
                      >
                        {rule.passed ? (
                          <Check className="w-2.5 h-2.5 stroke-[2.75]" />
                        ) : (
                          <span className="w-1 h-1 rounded-full bg-current" />
                        )}
                      </span>
                      <span className="truncate">{rule.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-[var(--danger-bg)] border border-[var(--danger-ink)]/30 px-3 py-2 text-[12px] font-medium text-[var(--danger-ink)]"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="rounded-lg bg-[var(--ok-bg)] border border-[var(--ok-ink)]/30 px-3 py-2 text-[12px] font-medium text-[var(--ok-ink)]"
            >
              {infoMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <button
              type="submit"
              disabled={submitting || isSignUpBlocked}
              data-testid="auth-submit-btn"
              className="w-full h-10 rounded-lg bg-[var(--cta-bg)] text-[var(--cta-ink)] text-[13px] font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{mode === "signin" ? "Sign In with Email" : "Create Account"}</span>
            </button>

            {isSignUpBlocked && (
              <p
                data-testid="strong-password-hint"
                className="text-[11px] text-[var(--ink-muted)] text-center leading-snug"
              >
                {STRONG_PASSWORD_HINT}
              </p>
            )}
          </div>

          <p className="text-[11px] text-[var(--ink-muted)] text-center pt-1">
            {supabaseReady
              ? "Secured with Supabase Auth · Your private cases stay isolated to your account."
              : "Local Demo Auth active · Cases stay isolated per account in this browser."}
          </p>
        </form>
      </div>
    </div>
  );
}
