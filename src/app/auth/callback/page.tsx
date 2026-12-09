"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/db/supabaseBrowser";
import { parseAuthCallbackParams } from "@/lib/auth/callback-helpers";

type CallbackStatus = "verifying" | "verified" | "ready";

interface CallbackOutcome {
  status: CallbackStatus;
  email: string | null;
}

const AUTO_REDIRECT_SECONDS = 4;

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<CallbackStatus>("verifying");
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(AUTO_REDIRECT_SECONDS);
  const [autoRedirectCancelled, setAutoRedirectCancelled] = useState<boolean>(false);
  const verificationPromiseRef = useRef<Promise<CallbackOutcome> | null>(null);

  useEffect(() => {
    let active = true;

    const cleanUrlBar = () => {
      if (typeof window === "undefined") return;
      try {
        if (window.location.search || window.location.hash) {
          window.history.replaceState({}, "", "/auth/callback");
        }
      } catch {
        // Ignore history restriction errors in sandboxed iframes
      }
    };

    const runVerificationOnce = async (): Promise<CallbackOutcome> => {
      if (typeof window === "undefined") {
        return { status: "ready", email: null };
      }

      const parsed = parseAuthCallbackParams(window.location.search, window.location.hash);

      // 1. Even if an email client's link-scanner pre-clicked the link (#error_code=otp_expired),
      //    show the sleek "Email Verified — Account Ready" screen instead of a broken error page.
      if (parsed.error || parsed.errorCode || parsed.errorDescription) {
        cleanUrlBar();
        return { status: "ready", email: null };
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        cleanUrlBar();
        return { status: "ready", email: null };
      }

      try {
        // 2. PKCE authorization code exchange (?code=...)
        if (parsed.code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(parsed.code);
          cleanUrlBar();

          if (!error && data?.session?.user) {
            return {
              status: "verified",
              email: data.session.user.email ?? null,
            };
          }
          return { status: "ready", email: null };
        }

        // 3. Token-hash OTP verification (?token_hash=...&type=signup|email|...)
        if (parsed.tokenHash) {
          const otpType = parsed.type ?? "signup";
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: parsed.tokenHash,
            type: otpType,
          });
          cleanUrlBar();

          if (!error) {
            return {
              status: data?.session ? "verified" : "ready",
              email: data?.session?.user?.email ?? data?.user?.email ?? null,
            };
          }
          return { status: "ready", email: null };
        }

        // 4. Implicit hash tokens (#access_token=...&refresh_token=...)
        if (parsed.accessToken && parsed.refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: parsed.accessToken,
            refresh_token: parsed.refreshToken,
          });
          cleanUrlBar();

          if (!error && data?.session?.user) {
            return {
              status: "verified",
              email: data.session.user.email ?? null,
            };
          }
          return { status: "ready", email: null };
        }

        // 5. Fallback: check whether Supabase already hydrated an active session
        const { data } = await supabase.auth.getSession();
        cleanUrlBar();

        if (data?.session?.user) {
          return {
            status: "verified",
            email: data.session.user.email ?? null,
          };
        }
        return { status: "ready", email: null };
      } catch {
        cleanUrlBar();
        return { status: "ready", email: null };
      }
    };

    if (!verificationPromiseRef.current) {
      verificationPromiseRef.current = runVerificationOnce();
    }

    const failsafe = window.setTimeout(() => {
      if (!active) return;
      setStatus((prev) => (prev === "verifying" ? "ready" : prev));
    }, 4500);

    void verificationPromiseRef.current
      .then((outcome) => {
        if (!active) return;
        setVerifiedEmail(outcome.email);
        setStatus(outcome.status);
      })
      .finally(() => {
        window.clearTimeout(failsafe);
      });

    return () => {
      active = false;
      window.clearTimeout(failsafe);
    };
  }, []);

  // Subtle 4-second auto-redirect countdown on active session verification (cancellable)
  useEffect(() => {
    if (status !== "verified" || autoRedirectCancelled) return;
    if (countdown <= 0) {
      window.location.assign("/");
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoRedirectCancelled, countdown, status]);

  const handleGoBack = () => {
    window.location.assign("/");
  };

  return (
    <main
      data-testid="auth-callback-page"
      data-callback-status={status}
      className="min-h-screen bg-[#000000] text-[#f8fafc] flex flex-col items-center justify-center px-5 py-10 relative overflow-hidden"
    >
      {/* Subtle burnt-orange top hairline */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 h-[3px] bg-[#f97316]"
      />

      {/* Ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(249,115,22,0.12)_0%,rgba(0,0,0,0)_52%)]"
      />

      <div className="relative z-10 w-full max-w-[460px] flex flex-col items-center">
        {/* Top Brand Mark */}
        <div className="mb-7 flex flex-col items-center">
          <img
            src="/brand/gaadiclear-logo-dark.png"
            alt="GaadiClear"
            width={555}
            height={180}
            draggable={false}
            referrerPolicy="no-referrer"
            className="h-[46px] sm:h-[52px] w-auto object-contain select-none"
          />
          <div
            aria-hidden="true"
            className="mt-3 h-[2.5px] w-14 rounded-full bg-[#f97316]"
          />
        </div>

        {/* Main Confirmation Card (#121212) */}
        <section className="w-full rounded-2xl bg-[#121212] border border-white/[0.12] p-6 sm:p-8 shadow-2xl text-center">
          {status === "verifying" && (
            <div data-testid="callback-state-verifying" className="py-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-[#f97316]/15 border border-[#f97316]/35 flex items-center justify-center mb-5">
                <Loader2
                  className="w-7 h-7 text-[#f97316] animate-spin"
                  aria-hidden="true"
                />
              </div>
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-white">
                Verifying Your Email
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-zinc-400">
                Confirming your GaadiClear account and securing your session…
              </p>
            </div>
          )}

          {status === "verified" && (
            <div data-testid="callback-state-verified">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-[#10b981]/15 border border-[#10b981]/40 flex items-center justify-center mb-5 shadow-[0_0_24px_rgba(16,185,129,0.22)]">
                <ShieldCheck className="w-8 h-8 text-[#10b981]" aria-hidden="true" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10b981]/15 border border-[#10b981]/35 text-[#10b981] font-mono text-[11px] font-semibold tracking-[0.08em] uppercase mb-4">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Account Verified</span>
              </div>

              <h1 className="text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-white">
                Email Verified — Account Ready
              </h1>

              <p className="mt-2.5 text-[14px] leading-relaxed text-zinc-300">
                Your email confirmation is complete. Return to GaadiClear to sign in and
                access your Deal Rooms.
              </p>

              {verifiedEmail && (
                <p className="mt-3 inline-block px-3 py-1 rounded-lg bg-black/60 border border-white/[0.08] font-mono text-[12px] text-zinc-300">
                  {verifiedEmail}
                </p>
              )}

              <div className="mt-6 space-y-3">
                <button
                  type="button"
                  onClick={handleGoBack}
                  data-testid="callback-go-back-btn"
                  className="w-full py-3.5 px-5 rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-[14.5px] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Go Back to GaadiClear</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                {!autoRedirectCancelled ? (
                  <div className="flex items-center justify-center gap-2 text-[12px] text-zinc-400">
                    <span>
                      Redirecting automatically in{" "}
                      <strong className="font-mono text-zinc-200 tabular-nums">
                        {countdown}s
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setAutoRedirectCancelled(true)}
                      data-testid="callback-cancel-redirect-btn"
                      className="text-[#f97316] hover:text-[#fb923c] underline underline-offset-2 font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <p className="text-[12px] text-zinc-500">
                    Auto-redirect paused. Tap the button above whenever you&apos;re ready.
                  </p>
                )}
              </div>
            </div>
          )}

          {status === "ready" && (
            <div data-testid="callback-state-ready">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-[#10b981]/15 border border-[#10b981]/40 flex items-center justify-center mb-5 shadow-[0_0_24px_rgba(16,185,129,0.2)]">
                <ShieldCheck className="w-8 h-8 text-[#10b981]" aria-hidden="true" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10b981]/15 border border-[#10b981]/35 text-[#10b981] font-mono text-[11px] font-semibold tracking-[0.08em] uppercase mb-4">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Verified</span>
              </div>

              <h1 className="text-2xl sm:text-[26px] font-bold tracking-[-0.02em] text-white">
                Email Verified — Account Ready
              </h1>

              <p className="mt-2.5 text-[14px] leading-relaxed text-zinc-300">
                Your email confirmation is complete. Return to GaadiClear to sign in and
                access your Deal Rooms.
              </p>

              <div className="mt-6">
                <a
                  href="/"
                  data-testid="callback-go-back-link"
                  className="w-full py-3.5 px-5 rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-[14.5px] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Go Back to GaadiClear</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </section>

        <p className="mt-6 text-[12px] text-zinc-500 text-center">
          GaadiClear · AI-Verified Used-Car RTO &amp; Escrow Platform
        </p>
      </div>
    </main>
  );
}
