"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

const SESSION_KEY = "gaadiclear_welcomed";
const AUTO_DISMISS_MS = 2050;
const EXIT_DURATION_MS = 460;

interface WelcomeSplashProps {
  /** Increment to replay the intro sequence on demand (e.g. from Replay Intro). */
  replayCount?: number;
}

export function WelcomeSplash({ replayCount = 0 }: WelcomeSplashProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [animRunId, setAnimRunId] = useState(0);

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const markWelcomed = useCallback(() => {
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Ignore storage errors in restricted/private browsing contexts
    }
  }, []);

  const dismissSplash = useCallback(() => {
    clearTimers();
    markWelcomed();
    setFadingOut(true);
    unmountTimerRef.current = setTimeout(() => {
      setVisible(false);
      setFadingOut(false);
    }, EXIT_DURATION_MS);
  }, [clearTimers, markWelcomed]);

  const startSplashSequence = useCallback(() => {
    clearTimers();
    setAnimRunId((prev) => prev + 1);
    setFadingOut(false);
    setVisible(true);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    dismissTimerRef.current = setTimeout(
      () => {
        dismissSplash();
      },
      prefersReduced ? 900 : AUTO_DISMISS_MS
    );
  }, [clearTimers, dismissSplash]);

  // First-visit check strictly on client after hydration (zero SSR flicker)
  useEffect(() => {
    setMounted(true);
    let skipViaQuery = false;
    let alreadyWelcomed = false;
    try {
      const params = new URLSearchParams(window.location.search);
      skipViaQuery = params.get("autostart") === "1";
      alreadyWelcomed = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      alreadyWelcomed = false;
    }

    if (!alreadyWelcomed && !skipViaQuery) {
      startSplashSequence();
    }

    return () => {
      clearTimers();
    };
  }, [clearTimers, startSplashSequence]);

  // Triggered whenever user clicks "Replay Intro"
  useEffect(() => {
    if (replayCount > 0) {
      startSplashSequence();
    }
  }, [replayCount, startSplashSequence]);

  // Silent Escape key dismissal (no visible Skip button)
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        dismissSplash();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, dismissSplash]);

  if (!mounted || !visible) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="GaadiClear RTO Verification & Escrow"
      data-testid="welcome-splash"
      onClick={dismissSplash}
      className={`fixed inset-0 z-50 bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-6 select-none transition-all duration-[460ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        fadingOut
          ? "opacity-0 -translate-y-2 scale-[0.992] pointer-events-none"
          : "opacity-100 translate-y-0 scale-100"
      }`}
    >
      <div
        key={animRunId}
        className="w-full max-w-[420px] flex flex-col items-center text-center"
      >
        {/* Beat 1: Crisp Devanagari + English GaadiClear Brand Lockup */}
        <div className="gc-splash-logo inline-flex items-center justify-center">
          <img
            src="/brand/gaadiclear-logo-light.png"
            alt="GaadiClear"
            width={555}
            height={180}
            draggable={false}
            referrerPolicy="no-referrer"
            className="h-[70px] sm:h-[90px] w-auto object-contain select-none block [html[data-ax-mode='dark']_&]:hidden"
          />
          <img
            src="/brand/gaadiclear-logo-dark.png"
            alt="GaadiClear"
            width={555}
            height={180}
            draggable={false}
            referrerPolicy="no-referrer"
            className="h-[70px] sm:h-[90px] w-auto object-contain select-none hidden [html[data-ax-mode='dark']_&]:block"
          />
        </div>

        {/* Hairline Signal Ochre Instrument Horizon */}
        <div
          aria-hidden="true"
          className="gc-splash-rule mt-5 h-[2px] w-16 rounded-full bg-[var(--accent)]"
        />

        {/* Beat 2: Tactile Indian HSRP Verification Plate Lock */}
        <div
          aria-hidden="true"
          className="gc-splash-plate relative mt-6 w-full h-[58px] rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] flex items-stretch overflow-hidden"
        >
          {/* Official IND HSRP Strip */}
          <div className="w-[36px] shrink-0 bg-[var(--hsrp-blue)] flex flex-col items-center justify-center gap-0.5 text-white">
            <span className="w-2.5 h-2.5 rounded-full border border-white/75 flex items-center justify-center">
              <span className="w-0.5 h-0.5 rounded-full bg-white/90" />
            </span>
            <span className="font-mono text-[8px] font-semibold tracking-[0.06em] leading-none">
              IND
            </span>
          </div>

          {/* Center Plate Verification Sequence */}
          <div className="relative flex-1 flex items-center justify-center gap-3 px-3 overflow-hidden">
            {/* Subtle optical verification sweep across plate */}
            <div className="gc-splash-scan pointer-events-none absolute inset-y-0 left-0 w-20" />

            <span className="gc-splash-token-1 font-mono text-[12.5px] sm:text-[13.5px] font-semibold tracking-[0.14em] text-[var(--ink-primary)] tabular-nums">
              RC
            </span>
            <span className="text-[var(--ink-muted)] text-[11px]">·</span>
            <span className="gc-splash-token-2 font-mono text-[12.5px] sm:text-[13.5px] font-semibold tracking-[0.14em] text-[var(--ink-primary)] tabular-nums">
              NOC
            </span>
            <span className="text-[var(--ink-muted)] text-[11px]">·</span>
            <span className="gc-splash-token-3 font-mono text-[12.5px] sm:text-[13.5px] font-semibold tracking-[0.14em] text-[var(--ink-primary)] tabular-nums">
              ESCROW
            </span>
          </div>

          {/* Verified Green Clearance Lock */}
          <div className="gc-splash-stamp shrink-0 px-3.5 border-l border-[var(--border)] bg-[var(--ok-bg)] flex items-center gap-1.5">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              className="w-3.5 h-3.5 text-[var(--ok-ink)] shrink-0"
            >
              <path
                d="M3.2 8.4L6.5 11.6L12.8 4.8"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="gc-splash-check-path"
              />
            </svg>
            <span className="font-mono text-[10.5px] font-semibold tracking-[0.12em] text-[var(--ok-ink)]">
              CLEAR
            </span>
          </div>
        </div>

        {/* Beat 3: Quiet Unboxed Editorial Caption */}
        <p className="gc-splash-caption mt-4 text-[12.5px] font-medium tracking-[0.01em] text-[var(--ink-muted)]">
          Used-Car RTO Verification · Safe Escrow
        </p>
      </div>
    </div>
  );
}
