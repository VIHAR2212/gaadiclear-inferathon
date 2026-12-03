"use client";

import React, { useEffect, useState } from "react";
import { Loader2, LogIn, ShieldCheck, Sparkles, UserPlus, X } from "lucide-react";
import {
  AuthUser,
  buildLocalDemoUser,
  DEMO_JUDGE_USER,
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
  saveDemoAuthUser,
} from "@/lib/db/supabaseBrowser";

interface AuthModalProps {
  open: boolean;
  reason?: string | null;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthModal({ open, reason, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const supabaseReady = isSupabaseBrowserConfigured();

  useEffect(() => {
    if (!open) return;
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
    saveDemoAuthUser(DEMO_JUDGE_USER);
    onAuthenticated(DEMO_JUDGE_USER);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        // Clean local fallback session when Supabase public auth keys are absent
        const localUser = buildLocalDemoUser(trimmedEmail);
        saveDemoAuthUser(localUser);
        onAuthenticated(localUser);
        return;
      }

      if (mode === "signin") {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError || !data.user) {
          setError(signInError?.message || "Invalid email or password.");
          return;
        }
        onAuthenticated({
          id: data.user.id,
          email: data.user.email || trimmedEmail,
          isDemoJudge: false,
          accessToken: data.session?.access_token,
        });
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpError) {
          setError(signUpError.message || "Could not create account.");
          return;
        }
        if (data.user && data.session) {
          onAuthenticated({
            id: data.user.id,
            email: data.user.email || trimmedEmail,
            isDemoJudge: false,
            accessToken: data.session.access_token,
          });
          return;
        }
        setInfoMessage(
          "Account created! Check your email inbox to confirm, or sign in right away if confirmation is disabled."
        );
        setMode("signin");
      }
    } catch {
      setError("Authentication request failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full h-10 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors";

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
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={inputClass}
            />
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

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 rounded-lg bg-[var(--cta-bg)] text-[var(--cta-ink)] text-[13px] font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{mode === "signin" ? "Sign In with Email" : "Create Account"}</span>
          </button>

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
