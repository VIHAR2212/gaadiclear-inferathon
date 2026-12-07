"use client";

import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";

type ReelStage = 1 | 2 | 3 | 4;

interface CarAngleFrame {
  id: number;
  src: string;
  alt: string;
  label: string;
  kbClass: string;
}

const CAR_ANGLES: readonly CarAngleFrame[] = [
  {
    id: 0,
    src: "/showcase/mercedes-eclass-front.jpg",
    alt: "Mercedes-Benz E-Class front three-quarter dusk editorial photograph",
    label: "01 · FRONT 3/4 & LED DRL",
    kbClass: "gc-reel-kb-1",
  },
  {
    id: 1,
    src: "/showcase/mercedes-eclass-rolling.jpg",
    alt: "Mercedes-Benz E-Class rolling tracking photograph on twilight overpass",
    label: "02 · SIDE PROFILE MOTION",
    kbClass: "gc-reel-kb-2",
  },
  {
    id: 2,
    src: "/showcase/mercedes-eclass-rear.jpg",
    alt: "Mercedes-Benz E-Class rear quarter and AMG alloy architectural photograph",
    label: "03 · REAR QUARTER & ALLOY",
    kbClass: "gc-reel-kb-3",
  },
];

interface VerificationItem {
  title: string;
  detail: string;
}

const VERIFICATION_ITEMS: readonly VerificationItem[] = [
  { title: "RC Verified", detail: "Vahan Kundli + Form 23A Smart Card" },
  { title: "Challan Verified", detail: "Zero Pending Traffic Fines" },
  { title: "NOC Verified", detail: "Form 35 Bank Loan Cleared" },
  { title: "Insurance Verified", detail: "Active Comprehensive Policy" },
  { title: "All Papers Verified", detail: "9-Model Superlinked SIE Audit" },
  { title: "Your Trust Verified", detail: "Zero-Trust Firewall & Escrow Protected" },
];

const SPLASH_TOP_TOKENS = ["All", "These", "in"];
const SPLASH_HIGHLIGHT_CHARS = "One Website.".split("");

const LOOP_DURATION_MS = 14_200;

export interface AuthShowcaseReelProps {
  /** Optional muted studio commercial MP4 URL; defaults to the 3-cut editorial photography showcase. */
  videoSrc?: string;
}

/**
 * Self-contained, React.memo-wrapped 4-stage cinematic luxury car & verification reel.
 * Runs strictly on GPU-composited transforms/opacity with lightweight phase timers
 * so typing in the adjacent Sign In / Create Account form stays 100% lag-free.
 */
export const AuthShowcaseReel = React.memo(function AuthShowcaseReel({
  videoSrc,
}: AuthShowcaseReelProps = {}) {
  const [loopId, setLoopId] = useState<number>(0);
  const [stage, setStage] = useState<ReelStage>(1);
  const [angleIndex, setAngleIndex] = useState<number>(0);
  const [visibleChecks, setVisibleChecks] = useState<number>(0);
  const [showCelebration, setShowCelebration] = useState<boolean>(false);
  const [videoAvailable, setVideoAvailable] = useState<boolean>(Boolean(videoSrc));

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const schedule = (fn: () => void, ms: number) => {
      timers.push(setTimeout(fn, ms));
    };

    // Stage 1 (0.0s – 4.2s): 3-cut multi-angle commercial edit
    setStage(1);
    setAngleIndex(0);
    setVisibleChecks(0);
    setShowCelebration(false);

    schedule(() => setAngleIndex(1), 1_400);
    schedule(() => setAngleIndex(2), 2_800);

    // Stage 2 (4.2s – 9.2s): Frosted-glass blur overlay + staggered 450ms checklist
    schedule(() => {
      setStage(2);
      setAngleIndex(1);
    }, 4_200);

    VERIFICATION_ITEMS.forEach((_, idx) => {
      schedule(() => setVisibleChecks(idx + 1), 4_350 + idx * 450);
    });

    // Celebration banner right after item 6 (~7.05s)
    schedule(() => {
      setShowCelebration(true);
      setAngleIndex(0);
    }, 7_150);

    // Stage 3 (9.2s – 11.6s): Kinetic Splash Letter Animation ("All These in One Website.")
    schedule(() => {
      setStage(3);
    }, 9_200);

    // Stage 4 (11.6s – 14.2s): Animated गाड़ी Clear Brand Logo Finale
    schedule(() => {
      setStage(4);
    }, 11_600);

    // Seamless repeat back to Stage 1 at 14.2s
    schedule(() => {
      setLoopId((prev) => prev + 1);
    }, LOOP_DURATION_MS);

    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [loopId]);

  const showCarBackdrop = stage === 1 || stage === 2;
  const activeAngle = CAR_ANGLES[angleIndex] ?? CAR_ANGLES[0];

  return (
    <div
      data-testid="auth-showcase-reel"
      data-reel-stage={stage}
      className="relative w-full h-full min-h-screen bg-[#000000] text-[#f8fafc] overflow-hidden select-none flex flex-col justify-center"
    >
      {/* LAYER 1 — Muted Multi-Angle Luxury Car Editorial Photography Backdrop (Stages 1 & 2) */}
      <div
        aria-hidden={!showCarBackdrop}
        className={`absolute inset-0 transition-opacity duration-700 ease-out will-change-[opacity] ${
          showCarBackdrop ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Optional MP4 commercial slot (gracefully falls back to 3-cut editorial photography) */}
        {videoSrc && videoAvailable && (
          <video
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            src={videoSrc}
            onError={() => setVideoAvailable(false)}
            className="absolute inset-0 w-full h-full object-cover z-10"
          />
        )}

        {/* 3-Cut GPU-Animated Multi-Angle Real-World Mercedes-Benz E-Class Photography */}
        {CAR_ANGLES.map((frame, idx) => {
          const isActive = angleIndex === idx;
          return (
            <div
              key={`${loopId}-${frame.id}`}
              className={`absolute inset-0 transition-opacity duration-500 ease-out will-change-[opacity] ${
                isActive ? "opacity-100" : "opacity-0"
              }`}
            >
              <img
                src={frame.src}
                alt={frame.alt}
                draggable={false}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover object-center ${
                  isActive ? frame.kbClass : ""
                }`}
              />
            </div>
          );
        })}

        {/* Clean Editorial Gradient Scrim for Text Contrast (preserves natural photo colors) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.28)_0%,rgba(0,0,0,0.08)_42%,rgba(0,0,0,0.45)_76%,rgba(0,0,0,0.88)_100%)]"
        />
      </div>

      {/* CENTER CINEMATIC STAGE AREA */}
      <div className="relative z-20 flex-1 flex items-center justify-center px-8 xl:px-12 py-10">
        {/* STAGE 1 — Minimal Camera Cut Caption over Clean Moving Car */}
        <div
          className={`absolute inset-x-8 xl:inset-x-12 bottom-10 flex items-end justify-between gap-4 transition-all duration-500 will-change-[transform,opacity] ${
            stage === 1
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-3 pointer-events-none"
          }`}
        >
          <div>
            <p className="font-mono text-[10.5px] tracking-[0.14em] text-[#f97316]">
              {activeAngle.label}
            </p>
            <h2 className="mt-1 text-2xl xl:text-[28px] font-semibold tracking-[-0.02em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
              Every paper audited before money moves.
            </h2>
          </div>
          <div className="hidden xl:flex items-center gap-1.5 pb-1">
            {CAR_ANGLES.map((a, idx) => (
              <span
                key={a.id}
                className={`h-1 rounded-full transition-all duration-300 ${
                  angleIndex === idx ? "w-7 bg-[#f97316]" : "w-2 bg-white/30"
                }`}
              />
            ))}
          </div>
        </div>

        {/* STAGE 2 — Frosted-Glass Blur Overlay + Sequential Transparent Checklist */}
        <div
          data-testid="reel-stage-2"
          aria-hidden={stage !== 2}
          className={`w-full max-w-[490px] transition-all duration-500 ease-out will-change-[transform,opacity] ${
            stage === 2
              ? "opacity-100 translate-y-0 scale-100"
              : "opacity-0 translate-y-3 scale-[0.98] pointer-events-none absolute"
          }`}
        >
          <div className="backdrop-blur-md bg-black/65 border border-white/[0.12] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-white/[0.1]">
              <div>
                <p className="font-mono text-[10px] tracking-[0.14em] text-[#f97316]">
                  MH 12 EX 9012 · AUTOMATED AUDIT
                </p>
                <h3 className="mt-0.5 text-[17px] font-semibold text-white tracking-[-0.01em]">
                  Mercedes-Benz E-Class · 6-Point Clearance
                </h3>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[#10b981] tabular-nums whitespace-nowrap">
                {visibleChecks}/6 OK
              </span>
            </div>

            <ul className="space-y-2.5">
              {VERIFICATION_ITEMS.map((item, idx) => {
                const isRevealed = visibleChecks > idx;
                return (
                  <li
                    key={item.title}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] transition-all duration-300 ease-out will-change-[transform,opacity] ${
                      isRevealed
                        ? "opacity-100 translate-y-0"
                        : "opacity-0 translate-y-2"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full bg-[#10b981]/20 border border-[#10b981]/50 text-[#10b981] shadow-[0_0_12px_rgba(16,185,129,0.35)] inline-flex items-center justify-center shrink-0"
                        aria-hidden="true"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-white leading-tight">
                          ✓ {item.title}
                        </p>
                        <p className="text-[11.5px] text-zinc-400 truncate mt-0.5">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-[#10b981] shrink-0">
                      PASS
                    </span>
                  </li>
                );
              })}
            </ul>

            {/* Highlighted Emerald + Burnt-Orange Celebration Banner */}
            <div
              data-testid="reel-celebration-banner"
              className={`mt-4 rounded-xl px-4 py-3 border border-[#10b981]/45 bg-gradient-to-r from-[#10b981]/20 via-[#10b981]/12 to-[#f97316]/20 text-center transition-all duration-400 ease-out will-change-[transform,opacity] ${
                showCelebration
                  ? "opacity-100 translate-y-0 scale-100"
                  : "opacity-0 translate-y-2 scale-[0.98]"
              }`}
            >
              <p className="text-[14px] font-semibold tracking-[-0.01em] text-white">
                🚗 Bought Car Safely · Escrow Released ✓
              </p>
            </div>
          </div>
        </div>

        {/* STAGE 3 — Kinetic Splash Letter Animation ("All These in One Website.") */}
        <div
          data-testid="reel-stage-3"
          aria-hidden={stage !== 3}
          className={`absolute inset-0 flex flex-col items-center justify-center px-10 text-center bg-[#000000] transition-opacity duration-500 will-change-[opacity] ${
            stage === 3 ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(249,115,22,0.16)_0%,rgba(0,0,0,0)_62%)]"
          />
          {stage === 3 && (
            <div key={`splash-${loopId}`} className="relative z-10 max-w-lg">
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-4xl xl:text-[46px] font-bold tracking-[-0.03em] leading-[1.12] text-white">
                {SPLASH_TOP_TOKENS.map((word, idx) => (
                  <span
                    key={word}
                    className="gc-reel-letter inline-block"
                    style={{ animationDelay: `${idx * 90}ms` }}
                  >
                    {word}
                  </span>
                ))}
              </div>
              <div className="mt-2 inline-flex flex-col items-center">
                <div className="flex items-center justify-center text-4xl xl:text-[50px] font-bold tracking-[-0.03em] leading-[1.12] text-[#f97316]">
                  {SPLASH_HIGHLIGHT_CHARS.map((ch, idx) => (
                    <span
                      key={`${ch}-${idx}`}
                      className="gc-reel-letter inline-block"
                      style={{ animationDelay: `${270 + idx * 32}ms` }}
                    >
                      {ch === " " ? "\u00A0" : ch}
                    </span>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="gc-reel-underline mt-3 h-[3px] w-full rounded-full bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#10b981]"
                />
              </div>
              <p
                className="gc-reel-letter mt-5 text-[14px] text-zinc-400"
                style={{ animationDelay: "680ms" }}
              >
                RTO Verification · Bank Loan NOC · Guardrailed Chat · Protected Escrow
              </p>
            </div>
          )}
        </div>

        {/* STAGE 4 — Clean Animated गाड़ी Clear Brand Logo Finale */}
        <div
          data-testid="reel-stage-4"
          aria-hidden={stage !== 4}
          className={`absolute inset-0 flex flex-col items-center justify-center px-10 text-center bg-[#000000] transition-opacity duration-500 will-change-[opacity] ${
            stage === 4 ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(249,115,22,0.12)_0%,rgba(0,0,0,0)_58%)]"
          />
          {stage === 4 && (
            <div key={`finale-${loopId}`} className="relative z-10 flex flex-col items-center">
              <div
                className="gc-reel-letter flex flex-col items-center"
                style={{ animationDelay: "120ms" }}
              >
                <img
                  src="/brand/gaadiclear-logo-dark.png"
                  alt="गाड़ी Clear"
                  width={555}
                  height={180}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="h-[70px] xl:h-[82px] w-auto object-contain select-none"
                />
                <span className="sr-only">गाड़ी Clear</span>
              </div>

              <div
                aria-hidden="true"
                className="gc-reel-underline mt-5 h-[2.5px] w-20 rounded-full bg-[#f97316]"
              />

              <p
                className="gc-reel-letter mt-4 text-[15px] font-medium tracking-[0.01em] text-zinc-300"
                style={{ animationDelay: "360ms" }}
              >
                AI-Verified Used-Car RTO &amp; Escrow Platform
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
