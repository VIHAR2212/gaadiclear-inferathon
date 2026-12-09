"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileText,
  FileWarning,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  COMMERCIAL_ACTS,
  COMMERCIAL_DEAL,
  COMMERCIAL_TOTAL_SECONDS,
  CommercialSnapshot,
  SIE_SPECIALIST_MODELS,
  formatCommercialTime,
  getCommercialSnapshot,
} from "@/lib/commercial/storyboard";
import { CalmAmbientSoundscape } from "@/lib/commercial/ambient-audio";

export interface CommercialPlayerProps {
  cleanMode: boolean;
  autoBgAudio: boolean;
  initialTimeSec?: number;
  startPaused?: boolean;
}

const VALID_DOCS = [
  { id: "rc", label: "RC Smart Card", file: "MH06AK4723_RC_73469.pdf", tag: "Chassis ...73469" },
  { id: "noc", label: "Form 35 Bank NOC", file: "HDFC_Form35_NOC_Signed.pdf", tag: "Rule 61 Cleared" },
  { id: "ins", label: "Insurance Policy", file: "Comprehensive_Policy_2027.pdf", tag: "Active · Zero Dep" },
  { id: "puc", label: "PUC Certificate", file: "BS6_PUC_Valid_2027.pdf", tag: "Emission Valid" },
] as const;

const FIVE_CHECKS = [
  { id: "challan", label: "Parivahan Fines", sub: "₹500 Reconciled", threshold: 1 },
  { id: "rc", label: "RC & Chassis", sub: "...73469 Exact", threshold: 2 },
  { id: "noc", label: "Form 35 NOC", sub: "HDFC Loan Closed", threshold: 3 },
  { id: "ins", label: "Insurance", sub: "Valid till 2027", threshold: 4 },
  { id: "puc", label: "PUC Valid", sub: "BS-VI Compliant", threshold: 5 },
] as const;

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function CommercialPlayer({
  cleanMode,
  autoBgAudio,
  initialTimeSec = 0,
  startPaused = false,
}: CommercialPlayerProps) {
  const clampedInitial = Math.max(
    0,
    Math.min(COMMERCIAL_TOTAL_SECONDS, Number.isFinite(initialTimeSec) ? initialTimeSec : 0)
  );
  const [timeSec, setTimeSec] = useState<number>(clampedInitial);
  const [isPlaying, setIsPlaying] = useState<boolean>(!startPaused);
  const [speed, setSpeed] = useState<1 | 1.25>(1);
  // In ?clean=1 without bg=1, keep audio strictly muted; otherwise enabled by default.
  const [isMuted, setIsMuted] = useState<boolean>(cleanMode && !autoBgAudio);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);

  const soundscapeRef = useRef<CalmAmbientSoundscape | null>(null);
  const timeRef = useRef<number>(clampedInitial);
  const lastFrameRef = useRef<number | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep timeRef synchronized when jumping manually
  useEffect(() => {
    timeRef.current = timeSec;
  }, [timeSec]);

  // Instantiate & dispose Web Audio ambient engine
  useEffect(() => {
    const engine = new CalmAmbientSoundscape();
    soundscapeRef.current = engine;
    engine.setMuted(cleanMode && !autoBgAudio);

    if (autoBgAudio && !startPaused) {
      void engine.start();
    } else if (!cleanMode && !startPaused) {
      // Attempt gentle start; browsers that require a user gesture will unlock on first click
      void engine.start();
    }

    return () => {
      engine.dispose();
      soundscapeRef.current = null;
    };
  }, [autoBgAudio, cleanMode, startPaused]);

  // Sync mute state into Web Audio soundscape
  useEffect(() => {
    soundscapeRef.current?.setMuted(isMuted);
  }, [isMuted]);

  // Sync play/pause transitions with 1.5s fade-in / fade-out
  useEffect(() => {
    const engine = soundscapeRef.current;
    if (!engine) return;
    if (isPlaying && !isMuted) {
      void engine.start();
    } else {
      engine.pause();
    }
  }, [isPlaying, isMuted]);

  // Unlock AudioContext on first user interaction in standard /commercial mode
  useEffect(() => {
    if (cleanMode && !autoBgAudio) return;
    const handleGestureUnlock = () => {
      if (isPlaying && !isMuted) {
        void soundscapeRef.current?.start();
      }
    };
    window.addEventListener("pointerdown", handleGestureUnlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", handleGestureUnlock);
    };
  }, [autoBgAudio, cleanMode, isMuted, isPlaying]);

  // 60fps requestAnimationFrame timeline clock
  useEffect(() => {
    if (!isPlaying) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (nowMs: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = nowMs;
      }
      const deltaSec = Math.min(0.1, (nowMs - lastFrameRef.current) / 1000);
      lastFrameRef.current = nowMs;

      const nextTime = Math.min(
        COMMERCIAL_TOTAL_SECONDS,
        timeRef.current + deltaSec * speed
      );
      timeRef.current = nextTime;
      setTimeSec(nextTime);

      // Gently fade out ambient bed during the last 1.5 seconds of the commercial
      if (nextTime >= COMMERCIAL_TOTAL_SECONDS - 1.5 && nextTime < COMMERCIAL_TOTAL_SECONDS) {
        soundscapeRef.current?.pause();
      }

      if (nextTime >= COMMERCIAL_TOTAL_SECONDS) {
        setIsPlaying(false);
        soundscapeRef.current?.pause();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [isPlaying, speed]);

  // Auto-hide minimal controls after 2.8s of pointer inactivity while playing
  const bumpControls = useCallback(() => {
    if (cleanMode) return;
    setControlsVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (isPlaying) {
      hideTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    }
  }, [cleanMode, isPlaying]);

  useEffect(() => {
    if (cleanMode) return;
    if (!isPlaying) {
      setControlsVisible(true);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      return;
    }
    hideTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 2800);
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [cleanMode, isPlaying]);

  const handleTogglePlay = useCallback(() => {
    if (timeRef.current >= COMMERCIAL_TOTAL_SECONDS) {
      timeRef.current = 0;
      setTimeSec(0);
      setIsPlaying(true);
      if (!isMuted) void soundscapeRef.current?.start();
      return;
    }
    setIsPlaying((prev) => {
      const next = !prev;
      if (next && !isMuted) {
        void soundscapeRef.current?.start();
      } else {
        soundscapeRef.current?.pause();
      }
      return next;
    });
  }, [isMuted]);

  const handleRestart = useCallback(() => {
    timeRef.current = 0;
    setTimeSec(0);
    setIsPlaying(true);
    if (!isMuted) {
      void soundscapeRef.current?.start();
    }
  }, [isMuted]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      soundscapeRef.current?.setMuted(nextMuted);
      if (!nextMuted && isPlaying) {
        void soundscapeRef.current?.start();
      }
      return nextMuted;
    });
  }, [isPlaying]);

  const handleToggleSpeed = useCallback(() => {
    setSpeed((prev) => (prev === 1 ? 1.25 : 1));
  }, []);

  const handleSeek = useCallback((nextSec: number) => {
    const clamped = Math.max(0, Math.min(COMMERCIAL_TOTAL_SECONDS, nextSec));
    timeRef.current = clamped;
    setTimeSec(clamped);
  }, []);

  // Keyboard shortcuts (Space: play/pause, R: restart, M: mute) in non-clean mode
  useEffect(() => {
    if (cleanMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "r" || e.key === "R") {
        handleRestart();
      } else if (e.key === "m" || e.key === "M") {
        handleToggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cleanMode, handleRestart, handleToggleMute, handleTogglePlay]);

  const snap = useMemo(() => getCommercialSnapshot(timeSec), [timeSec]);

  return (
    <main
      onPointerMove={bumpControls}
      data-testid="commercial-stage"
      data-clean-mode={cleanMode ? "true" : "false"}
      data-act={snap.act.id}
      className="relative w-screen h-screen bg-[#000000] text-[#F5F5F7] overflow-hidden flex items-center justify-center select-none"
    >
      {/* 16:9 Widescreen Keynote Master Frame */}
      <div
        className="relative w-full max-w-[1920px] max-h-screen aspect-video bg-[#000000] overflow-hidden shadow-[0_0_120px_rgba(0,0,0,0.95)] border border-white/[0.06]"
        style={{
          maxWidth: "min(100vw, calc(100vh * 16 / 9))",
          maxHeight: "min(100vh, calc(100vw * 9 / 16))",
        }}
      >
        {/* Subtle ambient keynote grid & warm floor wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 45% at 50% 0%, rgba(234,88,12,0.09) 0%, rgba(0,0,0,0) 70%), radial-gradient(50% 40% at 50% 100%, rgba(234,88,12,0.06) 0%, rgba(0,0,0,0) 75%)",
          }}
        />

        {/* Compact Top-Left Chapter Pill (always visible, crisp & unobstructed) */}
        <div
          data-testid="commercial-chapter-pill"
          className="absolute top-3 left-5 z-40 inline-flex items-center gap-2.5 px-3.5 py-1 rounded-full bg-[#121212]/92 border border-white/12 backdrop-blur-md shadow-lg"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#EA580C]" aria-hidden="true" />
          <span className="text-[11px] font-mono font-semibold tracking-[0.14em] text-[#F5F5F7] uppercase whitespace-nowrap">
            {snap.act.pillText}
          </span>
          <span className="text-[10.5px] font-mono tabular-nums text-white/45 whitespace-nowrap">
            {formatCommercialTime(snap.timeSec)} / {formatCommercialTime(COMMERCIAL_TOTAL_SECONDS)}
          </span>
        </div>

        {/* Hairline Top Timeline Progress Bar (2px keynote scrub line) */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/[0.06] z-40">
          <div
            className="h-full bg-[#EA580C]"
            style={{
              width: `${snap.progress * 100}%`,
              transition: "width 80ms linear",
            }}
          />
        </div>

        {/* Camera Stage Wrapper — smooth compositor-only transform zoom */}
        <div
          className="relative w-full h-full will-change-transform"
          style={{
            transform: `scale(${snap.camera.scale}) translate3d(${snap.camera.translateXPercent}%, ${snap.camera.translateYPercent}%, 0)`,
            transition: "transform 480ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          {snap.mode === "title_card" ? (
            <Act1TitleCard snap={snap} />
          ) : snap.mode === "end_card" ? (
            <Act6EndCard snap={snap} />
          ) : (
            <SplitScreenDualPovStage snap={snap} />
          )}

          {/* Animated Share Code Flight Card (Act 3: Left -> Right across split divider) */}
          {snap.shareCodeFlightProgress > 0 && snap.shareCodeFlightProgress < 1 && (
            <div
              data-testid="share-code-flight"
              className="pointer-events-none absolute z-50 left-1/2 top-1/2"
              style={{
                transform: `translate3d(${
                  -28 + snap.shareCodeFlightProgress * 56
                }vw, ${
                  -8 - Math.sin(snap.shareCodeFlightProgress * Math.PI) * 7
                }vh, 0) translate(-50%, -50%) scale(${
                  1 + Math.sin(snap.shareCodeFlightProgress * Math.PI) * 0.12
                })`,
                opacity:
                  snap.shareCodeFlightProgress < 0.1
                    ? snap.shareCodeFlightProgress * 10
                    : snap.shareCodeFlightProgress > 0.9
                    ? (1 - snap.shareCodeFlightProgress) * 10
                    : 1,
              }}
            >
              <div className="px-4 py-2.5 rounded-xl bg-[#121212] border-2 border-[#EA580C] shadow-[0_12px_40px_rgba(234,88,12,0.45)] flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-[#EA580C]/15 border border-[#EA580C]/40 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-[#EA580C]" />
                </div>
                <div>
                  <div className="text-[9.5px] font-mono uppercase tracking-[0.14em] text-white/55">
                    10-Char Deal Share Code
                  </div>
                  <div className="text-[17px] font-mono font-bold tracking-[0.16em] text-white">
                    {COMMERCIAL_DEAL.shareCode}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Animated Keynote Pointer Cursor */}
          {snap.cursor.visible && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute z-50 will-change-transform"
              style={{
                left: `${snap.cursor.xPercent}%`,
                top: `${snap.cursor.yPercent}%`,
                transform: `translate(-2px, -2px) scale(${snap.cursor.clicking ? 0.9 : 1})`,
                transition: "transform 120ms ease-out",
              }}
            >
              {snap.cursor.clicking && (
                <span className="absolute -left-3 -top-3 w-8 h-8 rounded-full border-2 border-[#EA580C] bg-[#EA580C]/20 animate-ping" />
              )}
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
              >
                <path
                  d="M4 2.5L19.5 11.2L12.1 13.1L9.2 20.4L4 2.5Z"
                  fill="#FFFFFF"
                  stroke="#000000"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
              {snap.cursor.label && (
                <span className="ml-4 -mt-1 inline-block px-2 py-0.5 rounded bg-[#EA580C] text-[10px] font-mono font-semibold text-white whitespace-nowrap shadow-md">
                  {snap.cursor.label}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Minimal Auto-Hiding Player Controls (Strictly Hidden in ?clean=1 and ?clean=1&bg=1) */}
        {!cleanMode && (
          <div
            data-testid="commercial-controls"
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-50 transition-opacity duration-300"
            style={{
              opacity: controlsVisible ? 1 : 0,
              pointerEvents: controlsVisible ? "auto" : "none",
            }}
          >
            <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#121212]/95 border border-white/15 backdrop-blur-xl shadow-[0_14px_50px_rgba(0,0,0,0.85)]">
              <button
                type="button"
                onClick={handleTogglePlay}
                data-testid="commercial-play-pause"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 shrink-0" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>{timeSec >= COMMERCIAL_TOTAL_SECONDS ? "Replay" : "Play"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRestart}
                data-testid="commercial-restart"
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#F5F5F7] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
                title="Restart (R)"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Restart</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                data-testid="commercial-audio-toggle"
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isMuted
                    ? "bg-white/[0.04] border-white/10 text-white/60 hover:text-white"
                    : "bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20"
                }`}
                title="Toggle whisper-quiet ambient soundscape (M)"
              >
                {isMuted ? (
                  <span>🔇 Muted</span>
                ) : (
                  <span>🔊 Calm BG</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleSpeed}
                data-testid="commercial-speed-toggle"
                className="inline-flex items-center justify-center h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#F5F5F7] text-[12px] font-mono font-semibold transition-colors whitespace-nowrap shrink-0"
                title="Playback Speed"
              >
                {speed}x
              </button>

              {/* Compact 6-Act Jump Scrubber */}
              <div className="hidden md:flex items-center gap-1 px-1.5">
                {COMMERCIAL_ACTS.map((actItem) => {
                  const isCurrent = snap.act.id === actItem.id;
                  return (
                    <button
                      key={actItem.id}
                      type="button"
                      onClick={() => handleSeek(actItem.startSec + 0.2)}
                      title={`${actItem.code} · ${actItem.label}`}
                      className={`h-6 px-2 rounded-md text-[10.5px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                        isCurrent
                          ? "bg-[#EA580C]/25 border border-[#EA580C]/60 text-[#FDBA74] font-semibold"
                          : "bg-white/[0.04] border border-white/8 text-white/55 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      {actItem.code}
                    </button>
                  );
                })}
              </div>

              <div className="w-px h-5 bg-white/12 mx-0.5" aria-hidden="true" />

              <a
                href="/"
                data-testid="commercial-exit-link"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-white text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Exit to Live App</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/* ============================================================================
 * ACT 1: BRAND OPENING (0:00 – 0:15)
 * ========================================================================== */
function Act1TitleCard({ snap }: { snap: CommercialSnapshot }) {
  const plateReveal = Math.min(1, Math.max(0, (snap.timeSec - 1.4) / 1.4));
  const headlineReveal = Math.min(1, Math.max(0, (snap.timeSec - 3.6) / 1.4));
  const specReveal = Math.min(1, Math.max(0, (snap.timeSec - 6.4) / 1.4));

  return (
    <section
      data-testid="act-1-title-card"
      className="relative w-full h-full flex flex-col items-center justify-center px-12 text-center"
    >
      {/* Official Dark-Mode GaadiClear Brand Lockup */}
      <div
        className="mb-8 will-change-transform"
        style={{
          opacity: Math.min(1, snap.timeSec / 1.2 + 0.15),
          transform: `translate3d(0, ${Math.max(0, 14 - snap.timeSec * 12)}px, 0)`,
        }}
      >
        <img
          src="/brand/gaadiclear-logo-dark.png"
          alt="गाड़ी Clear"
          width={310}
          height={100}
          referrerPolicy="no-referrer"
          className="h-[78px] md:h-[96px] w-auto object-contain mx-auto"
        />
      </div>

      {/* Authentic Animated Indian HSRP Plate */}
      <div
        className="mb-8 will-change-transform"
        style={{
          opacity: plateReveal,
          transform: `translate3d(0, ${(1 - plateReveal) * 18}px, 0) scale(${0.94 + plateReveal * 0.06})`,
        }}
      >
        <div className="inline-flex items-stretch rounded-xl overflow-hidden border-2 border-white/85 bg-[#F8FAFC] shadow-[0_18px_60px_rgba(234,88,12,0.22)]">
          <div className="w-11 bg-[#0038A8] flex flex-col items-center justify-between py-2 px-1 text-white">
            <span className="w-4 h-4 rounded-full border border-white/80 flex items-center justify-center text-[7px] font-bold">
              ✺
            </span>
            <span className="text-[10px] font-mono font-bold tracking-wider">IND</span>
          </div>
          <div className="px-7 py-3 flex items-center gap-3 bg-gradient-to-b from-white to-[#EEF2F6]">
            <span className="text-[28px] md:text-[36px] font-mono font-extrabold tracking-[0.16em] text-[#0B0F17] tabular-nums">
              {COMMERCIAL_DEAL.plateDisplay}
            </span>
          </div>
        </div>
      </div>

      {/* Kinetic Keynote Headline */}
      <h1
        className="max-w-[820px] text-[28px] md:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-white will-change-transform"
        style={{
          opacity: headlineReveal,
          transform: `translate3d(0, ${(1 - headlineReveal) * 20}px, 0)`,
        }}
      >
        Used-Car RTO Verification &amp;{" "}
        <span className="text-[#EA580C]">Guardrail-Protected Escrow.</span>
      </h1>

      {/* Clean Showcase Deal Metrics Strip */}
      <div
        className="mt-8 grid grid-cols-3 gap-3 max-w-[680px] w-full will-change-transform"
        style={{
          opacity: specReveal,
          transform: `translate3d(0, ${(1 - specReveal) * 14}px, 0)`,
        }}
      >
        <div className="rounded-xl bg-[#121212] border border-white/10 px-4 py-3 text-left">
          <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-white/45">
            Vehicle &amp; Chassis
          </div>
          <div className="mt-1 text-[13px] font-semibold text-white truncate">
            {COMMERCIAL_DEAL.vehicleName}
          </div>
          <div className="text-[11px] font-mono text-[#FDBA74] tabular-nums">
            Chassis ...{COMMERCIAL_DEAL.chassisLast5}
          </div>
        </div>
        <div className="rounded-xl bg-[#121212] border border-white/10 px-4 py-3 text-left">
          <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-white/45">
            Net Escrow Hold
          </div>
          <div className="mt-1 text-[16px] font-mono font-bold text-emerald-400 tabular-nums">
            {formatInr(COMMERCIAL_DEAL.netEscrowInr)}
          </div>
          <div className="text-[10.5px] font-mono text-white/50 tabular-nums">
            ₹7L − ₹50k − ₹500
          </div>
        </div>
        <div className="rounded-xl bg-[#121212] border border-white/10 px-4 py-3 text-left">
          <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-white/45">
            Superlinked SIE
          </div>
          <div className="mt-1 text-[13px] font-semibold text-white">
            9 Specialist Models
          </div>
          <div className="text-[11px] font-mono text-white/55">
            Rule-Gated Auto Release
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * ACTS 2–6: SPLIT-SCREEN DUAL-POV WORKSPACE (0:15 – 1:48.5)
 * ========================================================================== */
function SplitScreenDualPovStage({ snap }: { snap: CommercialSnapshot }) {
  const leftDimmed = snap.camera.focusSide === "right";
  const rightDimmed = snap.camera.focusSide === "left";

  return (
    <section
      data-testid="split-screen-stage"
      className="relative w-full h-full pt-[56px] pb-5 px-5 grid grid-cols-2 gap-4"
    >
      {/* LEFT PANEL: BUYER / BROKER POV */}
      <div
        data-testid="buyer-pov-panel"
        className="relative rounded-2xl bg-[#0D0D0E] border border-white/12 overflow-hidden flex flex-col transition-opacity duration-500"
        style={{ opacity: leftDimmed ? 0.58 : 1 }}
      >
        <BuyerPovPanel snap={snap} />
      </div>

      {/* RIGHT PANEL: SELLER POV */}
      <div
        data-testid="seller-pov-panel"
        className="relative rounded-2xl bg-[#0D0D0E] border border-white/12 overflow-hidden flex flex-col transition-opacity duration-500"
        style={{ opacity: rightDimmed ? 0.42 : 1 }}
      >
        <SellerPovPanel snap={snap} />
      </div>

      {/* ACT 5: SUPERLINKED 9-MODEL SIE TELEMETRY OVERLAY */}
      {snap.showSieTelemetry && <SieNineModelTelemetryOverlay snap={snap} />}

      {/* ACT 6: OFFICIAL UTR SETTLEMENT RECEIPT OVERLAY */}
      {snap.showUtrReceiptModal && <UtrSettlementReceiptOverlay />}

      {/* ACT 6: FULL SCROLLING IMMUTABLE AUDIT LOG TIMELINE OVERLAY */}
      {snap.showFullAuditScroll && <FullAuditScrollOverlay snap={snap} />}
    </section>
  );
}

/* ---------- LEFT PANEL: BUYER / BROKER POV ---------- */
function BuyerPovPanel({ snap }: { snap: CommercialSnapshot }) {
  return (
    <div className="relative flex-1 flex flex-col p-4 overflow-hidden">
      {/* Panel Top Chrome */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/brand/gaadiclear-logo-dark.png"
            alt="GaadiClear"
            width={110}
            height={36}
            referrerPolicy="no-referrer"
            className="h-6 w-auto object-contain shrink-0"
          />
          <span className="px-2 py-0.5 rounded-md bg-[#EA580C]/15 border border-[#EA580C]/40 text-[10px] font-mono font-semibold text-[#FDBA74] uppercase tracking-wider whitespace-nowrap shrink-0">
            Buyer / Broker POV
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-medium text-white/70 truncate max-w-[120px]">
            {COMMERCIAL_DEAL.buyerName}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EA580C] text-white text-[10.5px] font-semibold whitespace-nowrap">
            + New Deal
          </span>
        </div>
      </div>

      {/* Vehicle Deal Room Banner + Share Code Strip */}
      <div className="mt-3 rounded-xl bg-[#121212] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="px-2 py-1 rounded bg-[#F8FAFC] text-[#0B0F17] font-mono font-extrabold text-[11px] tracking-wider border-l-4 border-[#0038A8] shrink-0">
            {COMMERCIAL_DEAL.plateDisplay}
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold text-white truncate">
              {COMMERCIAL_DEAL.vehicleName}
            </div>
            <div className="text-[10.5px] font-mono text-white/50 truncate">
              Chassis ...{COMMERCIAL_DEAL.chassisLast5} · {COMMERCIAL_DEAL.rtoOffice}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {snap.isSold ? (
            <span
              data-testid="buyer-sold-stamp"
              className="px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 font-mono font-bold text-[11px] tracking-[0.14em] uppercase"
            >
              SOLD
            </span>
          ) : (
            <div className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/12 text-right">
              <div className="text-[8.5px] font-mono uppercase tracking-wider text-white/45">
                Share Code
              </div>
              <div className="text-[11px] font-mono font-bold text-[#FDBA74] tracking-[0.12em]">
                {COMMERCIAL_DEAL.shareCode}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Workflow Tabs (1 Deals | 2 RTO | 3 Docs | 4 Pay | 5 Logs) */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        {(
          [
            { key: "deals", label: "1 Deals" },
            { key: "rto", label: "2 RTO Kundli" },
            { key: "pay", label: "4 Pay" },
            { key: "logs", label: "5 Logs" },
          ] as const
        ).map((tab) => {
          const active = snap.leftTab === tab.key;
          return (
            <div
              key={tab.key}
              className={`py-1.5 px-2 rounded-lg text-center text-[10.5px] font-mono font-semibold border transition-colors ${
                active
                  ? "bg-[#EA580C]/20 border-[#EA580C]/60 text-white"
                  : "bg-[#121212] border-white/8 text-white/45"
              }`}
            >
              {tab.label}
            </div>
          );
        })}
      </div>

      {/* Main Content Area by Active Tab */}
      <div className="mt-3 flex-1 flex flex-col gap-2.5 overflow-hidden">
        {snap.leftTab === "rto" || snap.leftTab === "deals" ? (
          <div className="rounded-xl bg-[#121212] border border-white/10 p-3.5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#FDBA74]">
                  Vahan Car Kundli · Live Lookup
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono text-emerald-300">
                  MH-06 Verified
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-black/50 border border-white/8 p-2.5">
                  <div className="text-[9.5px] font-mono uppercase text-white/45">Registered Owner</div>
                  <div className="text-[12.5px] font-semibold text-white mt-0.5">
                    {COMMERCIAL_DEAL.sellerName} (1st Owner)
                  </div>
                </div>
                <div className="rounded-lg bg-black/50 border border-white/8 p-2.5">
                  <div className="text-[9.5px] font-mono uppercase text-white/45">Chassis Tail</div>
                  <div className="text-[12.5px] font-mono font-bold text-[#FDBA74] mt-0.5">
                    MALBM51BLMM{COMMERCIAL_DEAL.chassisLast5}
                  </div>
                </div>
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5">
                  <div className="text-[9.5px] font-mono uppercase text-amber-300/80">
                    Hypothecation Gate
                  </div>
                  <div className="text-[12px] font-semibold text-amber-200 mt-0.5">
                    {COMMERCIAL_DEAL.financier} · Form 35 Needed
                  </div>
                </div>
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-2.5">
                  <div className="text-[9.5px] font-mono uppercase text-amber-300/80">
                    Pending e-Challans
                  </div>
                  <div className="text-[12px] font-mono font-semibold text-amber-200 mt-0.5 tabular-nums">
                    ₹500 Auto-Deducted in Escrow
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-2 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-white/60">
              <span>Docs Uploaded: {snap.uploadedValidDocCount}/4</span>
              <span className="text-[#EA580C]">Proceed to 4 Pay → Advance Escrow Hold</span>
            </div>
          </div>
        ) : (
          /* 4 PAY TAB: ADVANCE ESCROW HOLD + DIRECT PAY LOCK + RELEASED STATE */
          <div className="rounded-xl bg-[#121212] border border-white/10 p-3.5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-white/60">
                  Escrow Settlement Breakdown
                </span>
                <span className="text-[10.5px] font-mono text-white/55 tabular-nums">
                  Checks: {snap.checksGreenCount}/5 OK
                </span>
              </div>

              {/* 4-number math bar */}
              <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                <div className="rounded-lg bg-black/50 border border-white/8 px-2.5 py-2">
                  <div className="text-[9px] font-mono uppercase text-white/45">Agreed</div>
                  <div className="text-[12px] font-mono font-bold text-white tabular-nums mt-0.5">
                    {formatInr(COMMERCIAL_DEAL.agreedPriceInr)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/50 border border-white/8 px-2.5 py-2">
                  <div className="text-[9px] font-mono uppercase text-white/45">Token Paid</div>
                  <div className="text-[12px] font-mono font-bold text-white/80 tabular-nums mt-0.5">
                    −{formatInr(COMMERCIAL_DEAL.tokenPaidInr)}
                  </div>
                </div>
                <div className="rounded-lg bg-black/50 border border-white/8 px-2.5 py-2">
                  <div className="text-[9px] font-mono uppercase text-white/45">RTO Fines</div>
                  <div className="text-[12px] font-mono font-bold text-amber-300 tabular-nums mt-0.5">
                    −{formatInr(COMMERCIAL_DEAL.finesInr)}
                  </div>
                </div>
                <div className="rounded-lg bg-[#EA580C]/15 border border-[#EA580C]/45 px-2.5 py-2">
                  <div className="text-[9px] font-mono uppercase text-[#FDBA74]">Net Escrow</div>
                  <div className="text-[12.5px] font-mono font-extrabold text-white tabular-nums mt-0.5">
                    {formatInr(COMMERCIAL_DEAL.netEscrowInr)}
                  </div>
                </div>
              </div>

              {/* Dynamic Escrow Status Panel */}
              {snap.escrowStatus === "UNFUNDED" && (
                <div className="mt-3 space-y-2">
                  <div className="rounded-xl bg-[#EA580C] px-3.5 py-2.5 flex items-center justify-between shadow-[0_8px_24px_rgba(234,88,12,0.35)]">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-white shrink-0" />
                      <span className="text-[12.5px] font-semibold text-white">
                        Lock {formatInr(COMMERCIAL_DEAL.netEscrowInr)} in Escrow
                      </span>
                    </div>
                    <span className="text-[10px] font-mono uppercase bg-black/25 px-2 py-0.5 rounded text-white">
                      Allowed Before Docs
                    </span>
                  </div>

                  {/* Direct Pay Locked Spotlight */}
                  <div
                    data-testid="direct-pay-locked-card"
                    className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between transition-all ${
                      snap.directPaySpotlight
                        ? "bg-amber-500/15 border-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.35)]"
                        : "bg-black/45 border-white/10 opacity-75"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-semibold text-white/85">
                          Pay Directly to Seller
                        </div>
                        <div className="text-[10px] font-mono text-amber-300 truncate">
                          LOCKED · Complete 5/5 verified RTO checks first
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[9.5px] font-mono text-white/60 uppercase shrink-0">
                      Disabled
                    </span>
                  </div>
                </div>
              )}

              {snap.escrowStatus === "HELD_IN_ESCROW" && (
                <div
                  data-testid="escrow-held-banner"
                  className={`mt-3 rounded-xl p-3 border transition-all ${
                    snap.firewallRejected
                      ? "bg-emerald-500/15 border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.28)]"
                      : "bg-emerald-500/12 border-emerald-500/45"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      HELD_IN_ESCROW
                    </span>
                    <span className="text-[10px] font-mono text-white/65 tabular-nums">
                      {COMMERCIAL_DEAL.escrowPaymentId}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12.5px] font-semibold text-white">
                    {formatInr(COMMERCIAL_DEAL.netEscrowInr)} Locked Safely in Escrow
                  </div>
                  <div className="text-[10.5px] text-emerald-200/80 mt-0.5">
                    {snap.firewallRejected
                      ? "Firewall blocked tampered RC · Buyer funds remain 100% frozen & protected"
                      : "Auto-releases to Seller upon 5/5 verified checks"}
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.08] border border-white/15 text-[10.5px] font-medium text-white/90">
                      Cancel &amp; Refund Buyer
                    </span>
                    <span className="text-[10px] font-mono text-amber-300">
                      {snap.checksGreenCount}/5 Checks Complete
                    </span>
                  </div>
                </div>
              )}

              {snap.escrowStatus === "RELEASED_TO_SELLER" && (
                <div
                  data-testid="escrow-released-banner"
                  className="mt-3 rounded-xl p-3 bg-emerald-500/20 border border-emerald-400 shadow-[0_0_32px_rgba(16,185,129,0.3)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      RELEASED_TO_SELLER
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-400 text-black font-mono font-extrabold text-[10px]">
                      VEHICLE SOLD
                    </span>
                  </div>
                  <div className="mt-1.5 text-[13px] font-semibold text-white">
                    {formatInr(COMMERCIAL_DEAL.netEscrowInr)} Settled to {COMMERCIAL_DEAL.sellerName}
                  </div>
                  <div className="mt-1 text-[10.5px] font-mono text-emerald-200">
                    UTR: {COMMERCIAL_DEAL.utrNumber} · 5/5 Papers Verified Green
                  </div>
                </div>
              )}
            </div>

            {/* 5-Check Live Gate Strip */}
            <div className="mt-2.5 pt-2.5 border-t border-white/10 grid grid-cols-5 gap-1">
              {FIVE_CHECKS.map((chk) => {
                const ok = snap.checksGreenCount >= chk.threshold;
                return (
                  <div
                    key={chk.id}
                    className={`rounded-md px-1.5 py-1.5 text-center border ${
                      ok
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                        : "bg-black/45 border-white/8 text-white/45"
                    }`}
                  >
                    <div className="text-[9px] font-mono font-bold uppercase truncate">
                      {ok ? "✓ OK" : "WAIT"}
                    </div>
                    <div className="text-[8.5px] truncate mt-0.5">{chk.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ACT 2 OVERLAY: NEW DEAL REQUEST MODAL INSIDE LEFT PANEL */}
      {snap.showNewDealModal && (
        <div
          data-testid="new-deal-modal-overlay"
          className="absolute inset-3 z-30 rounded-2xl bg-[#121212]/98 border border-white/18 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.92)] flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
              <div>
                <div className="text-[13.5px] font-semibold text-white">New Deal Request</div>
                <div className="text-[10.5px] text-white/55">
                  Role-synced verified accounts · Duplicate-plate protection
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#EA580C]/20 border border-[#EA580C]/50 text-[10px] font-mono text-[#FDBA74]">
                MH 06 AK 4723
              </span>
            </div>

            {/* Role Selector: Broker | Buyer (Active) | Seller */}
            <div className="mt-3">
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-white/50 mb-1.5">
                Creating Deal As
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["Broker", "Buyer", "Seller"] as const).map((r) => {
                  const selected = r === "Buyer";
                  return (
                    <div
                      key={r}
                      className={`py-1.5 rounded-lg text-center text-[11.5px] font-semibold border ${
                        selected
                          ? "bg-[#EA580C] border-[#EA580C] text-white"
                          : "bg-black/50 border-white/10 text-white/55"
                      }`}
                    >
                      {r}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Verified Active DB Emails */}
            <div className="mt-3 space-y-2">
              <div className="rounded-lg bg-black/55 border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[9px] font-mono uppercase text-white/45">Buyer Email</div>
                  <div className="text-[11.5px] font-mono text-white truncate">
                    {COMMERCIAL_DEAL.buyerEmail}
                  </div>
                </div>
                {snap.emailVerifiedBadge && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[9.5px] font-mono text-emerald-300 whitespace-nowrap shrink-0">
                    ✓ Active GaadiClear user
                  </span>
                )}
              </div>

              <div className="rounded-lg bg-black/55 border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[9px] font-mono uppercase text-white/45">Seller Email</div>
                  <div className="text-[11.5px] font-mono text-white truncate">
                    {COMMERCIAL_DEAL.sellerEmail}
                  </div>
                </div>
                {snap.emailVerifiedBadge && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[9.5px] font-mono text-emerald-300 whitespace-nowrap shrink-0">
                    ✓ Active GaadiClear user
                  </span>
                )}
              </div>
            </div>

            {/* Duplicate-Plate Lock Protection Banner */}
            {snap.duplicateLockCallout && (
              <div className="mt-2.5 rounded-lg bg-[#EA580C]/12 border border-[#EA580C]/40 px-3 py-2 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span className="text-[10.5px] text-[#FED7AA]">
                  Duplicate-Plate Lock active: only one open escrow room allowed per registration
                </span>
              </div>
            )}
          </div>

          <div className="pt-2.5 border-t border-white/10 flex items-center justify-between">
            <span className="text-[11px] font-mono text-white/60 tabular-nums">
              Deal ₹7,00,000 · Token ₹50,000
            </span>
            <span className="px-3.5 py-1.5 rounded-lg bg-[#EA580C] text-white text-[11.5px] font-semibold">
              Create &amp; Run RTO Check
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- RIGHT PANEL: SELLER POV ---------- */
function SellerPovPanel({ snap }: { snap: CommercialSnapshot }) {
  return (
    <div className="relative flex-1 flex flex-col p-4 overflow-hidden">
      {/* Panel Top Chrome */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/brand/gaadiclear-logo-dark.png"
            alt="GaadiClear"
            width={110}
            height={36}
            referrerPolicy="no-referrer"
            className="h-6 w-auto object-contain shrink-0"
          />
          <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/40 text-[10px] font-mono font-semibold text-sky-300 uppercase tracking-wider whitespace-nowrap shrink-0">
            Seller POV
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-medium text-white/75 truncate max-w-[130px]">
            {COMMERCIAL_DEAL.sellerName}
          </span>
          {snap.isSold && (
            <span
              data-testid="seller-sold-stamp"
              className="px-2.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 font-mono font-bold text-[10.5px] tracking-wider"
            >
              SOLD
            </span>
          )}
        </div>
      </div>

      {/* BEFORE SELLER JOINS (Act 2 & Early Act 3): JOIN SHARED DEAL ROOM MODAL */}
      {!snap.sellerJoined ? (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-[380px] rounded-2xl bg-[#121212] border border-white/12 p-5 shadow-2xl">
            <div className="text-[13.5px] font-semibold text-white">Join Shared Deal Room</div>
            <div className="text-[11px] text-white/55 mt-0.5">
              Enter the 10-character Share Code shared by the Buyer or Broker
            </div>

            <div className="mt-4">
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-white/45 mb-1.5">
                Joining As
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["Broker", "Buyer", "Seller"] as const).map((r) => (
                  <div
                    key={r}
                    className={`py-1.5 rounded-lg text-center text-[11px] font-semibold border ${
                      r === "Seller"
                        ? "bg-[#EA580C] border-[#EA580C] text-white"
                        : "bg-black/45 border-white/10 text-white/45"
                    }`}
                  >
                    {r}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-white/45 mb-1.5">
                10-Character Share Code
              </div>
              <div
                className={`px-3.5 py-2.5 rounded-xl bg-black/65 border font-mono text-[16px] font-bold tracking-[0.2em] text-center ${
                  snap.timeSec >= 43.0
                    ? "border-[#EA580C] text-[#FDBA74]"
                    : "border-white/12 text-white/30"
                }`}
              >
                {snap.timeSec >= 43.0 ? COMMERCIAL_DEAL.shareCode : "••••••••••"}
              </div>
            </div>

            <div className="mt-4 py-2.5 rounded-xl bg-[#EA580C] text-center text-[12px] font-semibold text-white">
              Join Deal Room as Seller
            </div>
          </div>
        </div>
      ) : (
        /* AFTER SELLER JOINS (Act 3 -> Act 6) */
        <div className="mt-3 flex-1 flex flex-col gap-2.5 overflow-hidden">
          {/* Seller View & Upload Mode Restriction Spotlight */}
          <div
            data-testid="seller-restriction-banner"
            className={`rounded-xl px-3.5 py-2.5 border transition-all ${
              snap.sellerRestrictionSpotlight
                ? "bg-amber-500/15 border-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.35)]"
                : "bg-[#121212] border-white/10"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-amber-300">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                Seller View &amp; Upload Mode
              </span>
              <span className="text-[10px] font-mono text-white/55">
                Code: {COMMERCIAL_DEAL.shareCode}
              </span>
            </div>
            <div className="mt-1 text-[10.5px] text-white/80 leading-snug">
              Price &amp; token locked unless Broker enables edit; Seller cannot release funds
            </div>
          </div>

          {/* ACT 4: FIREWALL REJECTION BANNER */}
          {snap.wrongFileUploading && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/40 px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-300 animate-bounce" />
                <div>
                  <div className="text-[11.5px] font-mono font-semibold text-white">
                    Scanning wrong_chassis_RC.pdf ...
                  </div>
                  <div className="text-[10px] font-mono text-amber-200/80">
                    Extracting chassis &amp; PDF metadata via GLM-OCR
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-amber-300">AUDITING</span>
            </div>
          )}

          {snap.firewallRejected && (
            <div
              data-testid="firewall-rejection-banner"
              className="rounded-xl bg-red-600/20 border-2 border-red-500 px-3.5 py-3 shadow-[0_0_32px_rgba(239,68,68,0.35)]"
            >
              <div className="flex items-center gap-2 text-red-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span className="text-[11.5px] font-mono font-extrabold uppercase tracking-wider">
                  REJECTED · Security Firewall Triggered
                </span>
              </div>
              <div className="mt-1 text-[12px] font-semibold text-white leading-snug">
                Chassis Mismatch (...{COMMERCIAL_DEAL.wrongChassisLast5} vs ...
                {COMMERCIAL_DEAL.chassisLast5}) &amp; Metadata Tampering Detected
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-red-200/90">
                <span>File quarantined: wrong_chassis_RC.pdf</span>
                <span>Escrow Payout: BLOCKED</span>
              </div>
            </div>
          )}

          {/* SELLER DOCUMENT UPLOAD VAULT (4 Authentic PDFs) */}
          <div className="rounded-xl bg-[#121212] border border-white/10 p-3 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-white/55">
                Seller Document Upload Vault
              </span>
              <span className="text-[10.5px] font-mono text-emerald-300 tabular-nums">
                {snap.uploadedValidDocCount}/4 Verified PDFs
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 flex-1">
              {VALID_DOCS.map((doc, idx) => {
                const uploaded = snap.uploadedValidDocCount >= idx + 1;
                const verified = snap.checksGreenCount >= idx + 2;
                const isWrongSlot = idx === 0 && snap.firewallRejected;

                return (
                  <div
                    key={doc.id}
                    className={`rounded-xl p-2.5 border flex flex-col justify-between transition-all ${
                      isWrongSlot
                        ? "bg-red-500/12 border-red-500/60"
                        : verified
                        ? "bg-emerald-500/12 border-emerald-500/45"
                        : uploaded
                        ? "bg-[#EA580C]/12 border-[#EA580C]/50"
                        : "bg-black/45 border-white/10 border-dashed"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-white truncate">
                        {doc.label}
                      </span>
                      {isWrongSlot ? (
                        <FileWarning className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      ) : verified ? (
                        <FileCheck2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : uploaded ? (
                        <FileText className="w-3.5 h-3.5 text-[#FDBA74] shrink-0" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-white/35 shrink-0" />
                      )}
                    </div>

                    <div className="mt-1.5">
                      <div className="text-[9.5px] font-mono truncate text-white/65">
                        {isWrongSlot
                          ? "wrong_chassis_RC.pdf"
                          : uploaded
                          ? doc.file
                          : "Drop signed PDF"}
                      </div>
                      <div
                        className={`text-[9px] font-mono font-semibold uppercase mt-0.5 ${
                          isWrongSlot
                            ? "text-red-300"
                            : verified
                            ? "text-emerald-300"
                            : uploaded
                            ? "text-[#FDBA74]"
                            : "text-white/35"
                        }`}
                      >
                        {isWrongSlot
                          ? "REJECTED · TAMPERED"
                          : verified
                          ? `✓ ${doc.tag}`
                          : uploaded
                          ? "QUEUED FOR SIE AUDIT"
                          : "PENDING UPLOAD"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Locked Payout Control Indicator */}
            <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[10.5px] font-mono">
              <span className="text-white/55">
                Escrow Balance:{" "}
                <strong className="text-emerald-300 tabular-nums">
                  {formatInr(COMMERCIAL_DEAL.netEscrowInr)}
                </strong>
              </span>
              <span
                className={
                  snap.escrowStatus === "RELEASED_TO_SELLER"
                    ? "text-emerald-300 font-bold"
                    : "text-white/45"
                }
              >
                {snap.escrowStatus === "RELEASED_TO_SELLER"
                  ? "✓ Auto-Disbursed via UTR"
                  : "Release Trigger: Automated Only"}
              </span>
            </div>
          </div>

          {/* ACT 3 IMMUTABLE JOIN LOG POP-UP TOAST */}
          {snap.sellerJoinLogToast && (
            <div
              data-testid="seller-join-log-toast"
              className="rounded-xl bg-[#161618] border border-emerald-500/45 px-3.5 py-2.5 flex items-center gap-2.5 shadow-xl"
            >
              <ScrollText className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9.5px] font-mono uppercase tracking-wider text-emerald-300">
                  Immutable Audit Log Recorded
                </div>
                <div className="text-[11.5px] font-medium text-white truncate">
                  Rajesh Sharma joined Deal Room {COMMERCIAL_DEAL.shareCode} as Seller
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * ACT 5 OVERLAY: SUPERLINKED 9-MODEL SIE PARALLEL TELEMETRY
 * ========================================================================== */
function SieNineModelTelemetryOverlay({ snap }: { snap: CommercialSnapshot }) {
  return (
    <div
      data-testid="sie-telemetry-overlay"
      className="absolute inset-x-10 bottom-16 z-30 rounded-2xl bg-[#121212]/96 border border-[#EA580C]/50 p-4 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.92)]"
    >
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#EA580C]/20 border border-[#EA580C]/50 flex items-center justify-center">
            <Cpu className="w-4 h-4 text-[#EA580C]" />
          </div>
          <div>
            <div className="text-[13px] font-semibold text-white">
              Superlinked Inference Engine (SIE) · 9-Model Parallel Audit
            </div>
            <div className="text-[10.5px] font-mono text-white/55">
              Zero-trust OCR, cross-document chassis reranking, Rule 61 NOC check &amp; safety guardrails
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/12 font-mono text-[11px] font-bold text-white tabular-nums">
            {snap.completedSieModelsCount}/9 Models Done
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold tabular-nums border ${
              snap.checksGreenCount === 5
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                : "bg-[#EA580C]/20 border-[#EA580C]/50 text-[#FDBA74]"
            }`}
          >
            {snap.checksGreenCount}/5 Checks OK
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {SIE_SPECIALIST_MODELS.map((model, idx) => {
          const done = snap.completedSieModelsCount > idx;
          const active = snap.completedSieModelsCount === idx;
          return (
            <div
              key={model.id}
              className={`rounded-xl px-3 py-2 border transition-colors ${
                done
                  ? "bg-emerald-500/10 border-emerald-500/40"
                  : active
                  ? "bg-[#EA580C]/12 border-[#EA580C]/60"
                  : "bg-black/50 border-white/8"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold text-white truncate">
                  {idx + 1}. {model.role}
                </span>
                <span
                  className={`text-[9.5px] font-mono font-bold uppercase shrink-0 ${
                    done
                      ? "text-emerald-300"
                      : active
                      ? "text-[#FDBA74]"
                      : "text-white/35"
                  }`}
                >
                  {done ? "✓ PASS" : active ? "RUN" : "QUEUE"}
                </span>
              </div>
              <div className="text-[9.5px] font-mono text-white/50 truncate mt-0.5">
                {model.modelSlug}
              </div>
              <div
                className={`text-[9.5px] font-mono mt-0.5 truncate ${
                  done ? "text-emerald-200" : "text-white/35"
                }`}
              >
                {done ? model.verdict : "Evaluating artifacts..."}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
 * ACT 6 OVERLAY 1: OFFICIAL UTR SETTLEMENT RECEIPT
 * ========================================================================== */
function UtrSettlementReceiptOverlay() {
  return (
    <div
      data-testid="utr-receipt-overlay"
      className="absolute inset-0 z-30 bg-black/70 backdrop-blur-sm flex items-center justify-center p-6"
    >
      <div className="w-full max-w-[540px] rounded-2xl bg-[#121212] border border-emerald-400/55 p-6 shadow-[0_28px_90px_rgba(0,0,0,0.95)]">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-emerald-300">
                Official Escrow Settlement Receipt
              </div>
              <div className="text-[16px] font-semibold text-white">
                Autonomous Payout Released · Vehicle SOLD
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-emerald-400 text-black font-mono font-extrabold text-[11px] tracking-widest">
            SOLD
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-black/55 border border-white/10 p-3">
            <div className="text-[9.5px] font-mono uppercase text-white/45">Disbursed Amount</div>
            <div className="mt-1 text-[22px] font-mono font-extrabold text-emerald-300 tabular-nums">
              {formatInr(COMMERCIAL_DEAL.netEscrowInr)}
            </div>
          </div>
          <div className="rounded-xl bg-black/55 border border-white/10 p-3">
            <div className="text-[9.5px] font-mono uppercase text-white/45">Bank UTR Reference</div>
            <div className="mt-1.5 text-[15px] font-mono font-bold text-white tracking-wider">
              {COMMERCIAL_DEAL.utrNumber}
            </div>
          </div>
          <div className="rounded-xl bg-black/55 border border-white/10 p-3">
            <div className="text-[9.5px] font-mono uppercase text-white/45">Vehicle &amp; Chassis</div>
            <div className="mt-1 text-[12.5px] font-semibold text-white">
              {COMMERCIAL_DEAL.plateDisplay} · Kia Seltos HTX
            </div>
            <div className="text-[10.5px] font-mono text-white/55">
              Chassis ...{COMMERCIAL_DEAL.chassisLast5}
            </div>
          </div>
          <div className="rounded-xl bg-black/55 border border-white/10 p-3">
            <div className="text-[9.5px] font-mono uppercase text-white/45">Parties</div>
            <div className="mt-1 text-[12px] font-semibold text-white">
              {COMMERCIAL_DEAL.buyerName} → {COMMERCIAL_DEAL.sellerName}
            </div>
            <div className="text-[10.5px] font-mono text-emerald-300">
              Receipt: {COMMERCIAL_DEAL.receiptId}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * ACT 6 OVERLAY 2: SCROLLING TAMPER-PROOF AUDIT LOG TIMELINE
 * ========================================================================== */
function FullAuditScrollOverlay({ snap }: { snap: CommercialSnapshot }) {
  const translateYPx = -snap.auditScrollProgress * 92;

  return (
    <div
      data-testid="audit-scroll-overlay"
      className="absolute inset-x-12 inset-y-12 z-30 rounded-2xl bg-[#121212]/97 border border-white/15 p-5 shadow-[0_28px_90px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5">
          <ScrollText className="w-5 h-5 text-[#EA580C]" />
          <div>
            <div className="text-[14px] font-semibold text-white">
              Tamper-Proof Deal Audit Trail · {COMMERCIAL_DEAL.plateDisplay}
            </div>
            <div className="text-[10.5px] font-mono text-white/55">
              HMAC-signed chronological ledger · Share Code {COMMERCIAL_DEAL.shareCode}
            </div>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-[10.5px] font-mono font-semibold text-emerald-300">
          6/6 Events Sealed
        </span>
      </div>

      <div className="relative flex-1 overflow-hidden mt-3">
        <div
          className="space-y-2.5 will-change-transform"
          style={{
            transform: `translate3d(0, ${translateYPx}px, 0)`,
            transition: "transform 160ms linear",
          }}
        >
          {snap.visibleLogs.map((item) => {
            const toneStyle =
              item.tone === "crimson"
                ? "bg-red-500/12 border-red-500/45 text-red-300"
                : item.tone === "emerald"
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
                : item.tone === "amber"
                ? "bg-amber-500/10 border-amber-500/35 text-amber-300"
                : "bg-black/50 border-white/10 text-white/70";
            return (
              <div
                key={item.id}
                className={`rounded-xl px-4 py-2.5 border flex items-start justify-between gap-4 ${toneStyle}`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {item.tone === "crimson" ? (
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-white">{item.action}</div>
                    <div className="text-[11px] font-mono text-white/65 mt-0.5">{item.detail}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10.5px] font-mono font-semibold text-white/80 tabular-nums">
                    {item.timeLabel} IST
                  </div>
                  <div className="text-[9.5px] font-mono uppercase text-white/50">{item.role}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * ACT 6 END CARD (1:48.5 – 1:55)
 * ========================================================================== */
function Act6EndCard({ snap }: { snap: CommercialSnapshot }) {
  const reveal = Math.min(1, Math.max(0, (snap.timeSec - 108.5) / 1.2));

  return (
    <section
      data-testid="act-6-end-card"
      className="relative w-full h-full flex flex-col items-center justify-center px-12 text-center"
      style={{
        opacity: reveal,
        transform: `scale(${0.97 + reveal * 0.03})`,
      }}
    >
      <img
        src="/brand/gaadiclear-logo-dark.png"
        alt="गाड़ी Clear"
        width={340}
        height={110}
        referrerPolicy="no-referrer"
        className="h-[88px] md:h-[106px] w-auto object-contain mb-7"
      />

      <h2 className="text-[32px] md:text-[48px] font-semibold tracking-[-0.03em] leading-[1.1] text-white">
        Verify Every Paper.{" "}
        <span className="text-[#EA580C]">Protect Every Rupee.</span>
      </h2>

      <div className="mt-8 inline-flex items-center gap-3 px-6 py-3 rounded-2xl bg-[#121212] border border-white/15 shadow-2xl">
        <ShieldCheck className="w-5 h-5 text-[#EA580C] shrink-0" />
        <span className="text-[16px] md:text-[19px] font-mono font-semibold tracking-[0.04em] text-white">
          {COMMERCIAL_DEAL.deployUrl}
        </span>
      </div>
    </section>
  );
}
