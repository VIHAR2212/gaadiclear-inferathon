"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

const SESSION_KEY = "gaadiclear_welcomed";
const AUTO_DISMISS_MS = 2800;
const FADE_DURATION_MS = 700;

interface WelcomeSplashProps {
  /** Increment to replay the welcome splash on demand (e.g. for demo recordings). */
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
    }, FADE_DURATION_MS);
  }, [clearTimers, markWelcomed]);

  const startSplashSequence = useCallback(() => {
    clearTimers();
    setAnimRunId((prev) => prev + 1);
    setFadingOut(false);
    setVisible(true);

    dismissTimerRef.current = setTimeout(() => {
      dismissSplash();
    }, AUTO_DISMISS_MS);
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

  // Allow Escape key to skip cleanly while visible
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
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to GaadiClear"
      data-testid="welcome-splash"
      className={`fixed inset-0 z-50 bg-[var(--ax-canvas)] flex flex-col items-center justify-center px-6 select-none transition-opacity duration-700 ease-out ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div
        key={animRunId}
        className="flex flex-col items-center justify-center text-center max-w-full"
      >
        <div className="relative inline-flex flex-col items-center">
          <h1
            style={{ fontFamily: "'Dancing Script', cursive" }}
            className="gc-welcome-ink text-[2.25rem] sm:text-[4rem] md:text-[5rem] font-bold leading-[1.18] text-[var(--ax-text-primary)] whitespace-nowrap px-3"
          >
            Welcome to GaadiClear!
          </h1>

          {/* Synchronized calligraphic underline flourish in brand accent */}
          <svg
            viewBox="0 0 520 30"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="w-[240px] sm:w-[410px] md:w-[500px] h-7 -mt-1 overflow-visible"
          >
            <path
              d="M12 18 C 120 26, 265 6, 405 14 C 455 17, 488 12, 508 8"
              stroke="var(--ax-accent)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="gc-welcome-stroke"
            />
          </svg>
        </div>

        <p className="gc-welcome-subtitle mt-5 text-sm sm:text-base font-medium tracking-wide text-[var(--ax-text-secondary)]">
          AI-Verified Used Car Escrow &amp; RTO Protection
        </p>
      </div>

      <button
        type="button"
        onClick={dismissSplash}
        className="fixed bottom-6 right-6 min-h-[44px] min-w-[68px] px-4 py-2 rounded-xl text-xs font-semibold text-[var(--ax-text-secondary)] hover:text-[var(--ax-text-primary)] bg-[var(--ax-surface)] border border-[var(--ax-border)] hover:border-[var(--ax-border-strong)] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)]"
      >
        Skip
      </button>
    </div>
  );
}
