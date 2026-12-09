"use client";

import React from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  MailCheck,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  AUTO_DEMO_BEATS,
  AutoDemoBeatDefinition,
  AutoDemoSpeed,
  AutoDemoStageNumber,
} from "@/lib/demo/auto-demo-engine";

interface AutoDemoHudProps {
  beat: AutoDemoBeatDefinition;
  beatIndex: number;
  paused: boolean;
  autoPausedByClick: boolean;
  speed: AutoDemoSpeed;
  minimized: boolean;
  exitingCountdownSec: number | null;
  onTogglePause: () => void;
  onPrevStage: () => void;
  onNextStage: () => void;
  onToggleSpeed: () => void;
  onToggleMinimized: () => void;
  onJumpToStage: (stage: AutoDemoStageNumber) => void;
  onExit: () => void;
}

const STAGE_NUMBERS: readonly AutoDemoStageNumber[] = [1, 2, 3, 4, 5, 6];

export function AutoDemoHud({
  beat,
  beatIndex,
  paused,
  autoPausedByClick,
  speed,
  minimized,
  exitingCountdownSec,
  onTogglePause,
  onPrevStage,
  onNextStage,
  onToggleSpeed,
  onToggleMinimized,
  onJumpToStage,
  onExit,
}: AutoDemoHudProps) {
  const totalBeats = AUTO_DEMO_BEATS.length;
  const progressPct = Math.min(100, Math.round(((beatIndex + 1) / totalBeats) * 100));
  const isFirstStage = beat.stage === 1;
  const isLastStage = beat.stage === 6;

  return (
    <aside
      aria-label="Auto Demo Presenter HUD"
      data-demo-hud="true"
      data-testid="auto-demo-hud"
      className="fixed bottom-[70px] md:bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-20px)] max-w-[680px] print:hidden"
    >
      <div className="rounded-xl bg-[#121212]/95 backdrop-blur-md border border-[#2A2A2A] shadow-[0_18px_48px_rgba(0,0,0,0.65)] text-[#F5F4F0] overflow-hidden">
        {/* Top 2.5px Orange Progress Hairline */}
        <div
          className="h-[2.5px] w-full bg-[#242424] overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
          aria-label="Auto Demo Walkthrough Progress"
        >
          <div
            className="h-full bg-[#EA580C] transition-[width] duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {minimized ? (
          /* Compact Minimized Presenter Bar */
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-[12px]">
              <span className="font-mono font-semibold text-[#F97316] tabular-nums shrink-0">
                Step {beat.stage} of 6
              </span>
              <span aria-hidden="true" className="text-zinc-600">
                ·
              </span>
              <span className="truncate font-medium text-zinc-200">{beat.stageTitle}</span>
              {paused && (
                <>
                  <span aria-hidden="true" className="text-zinc-600 hidden sm:inline">
                    ·
                  </span>
                  <span className="text-amber-400 font-medium hidden sm:inline shrink-0">
                    Paused
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={paused ? "Resume Auto Demo" : "Pause Auto Demo"}
                data-testid="hud-pause-btn"
                className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-[#1C1C1C] border border-[#2A2A2A] hover:border-[#EA580C]/60 text-[11.5px] font-medium text-zinc-100 whitespace-nowrap transition-colors"
              >
                {paused ? (
                  <>
                    <Play className="w-3 h-3 text-[#F97316]" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3 h-3 text-[#F97316]" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleMinimized}
                aria-label="Expand Presenter HUD"
                data-testid="hud-minimize-btn"
                className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1C1C1C] border border-[#2A2A2A] hover:border-zinc-500 text-zinc-300 hover:text-white transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onExit}
                aria-label="Exit Auto Demo"
                data-testid="hud-exit-btn"
                className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1C1C1C] border border-[#2A2A2A] hover:border-rose-500/60 text-zinc-400 hover:text-rose-300 transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          /* Expanded Presenter HUD & Teleprompter */
          <div className="px-3.5 sm:px-4 py-3 space-y-2.5">
            {/* Row 1: Step Badge + Stage Title + Stage Stepper + Collapse */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span
                  data-testid="hud-step-badge"
                  className="font-mono text-[11.5px] font-bold text-[#F97316] tabular-nums whitespace-nowrap shrink-0"
                >
                  Step {beat.stage} of 6
                </span>
                <span aria-hidden="true" className="text-zinc-600">
                  ·
                </span>
                <span className="text-[12.5px] font-semibold text-white truncate">
                  {beat.stageTitle}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden sm:inline text-zinc-600"
                >
                  ·
                </span>
                <span className="hidden sm:inline font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">
                  {beat.stageTimeRange}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* 6-Stage Quick Step Bar */}
                <div
                  className="hidden sm:flex items-center gap-1"
                  role="group"
                  aria-label="Jump to demo stage"
                >
                  {STAGE_NUMBERS.map((stageNum) => {
                    const isCurrent = stageNum === beat.stage;
                    const isDone = stageNum < beat.stage;
                    return (
                      <button
                        key={stageNum}
                        type="button"
                        onClick={() => onJumpToStage(stageNum)}
                        aria-label={`Jump to Stage ${stageNum}`}
                        aria-current={isCurrent ? "step" : undefined}
                        className={`h-1.5 rounded-full transition-all ${
                          isCurrent
                            ? "w-5 bg-[#EA580C]"
                            : isDone
                            ? "w-2.5 bg-emerald-500/80 hover:bg-emerald-400"
                            : "w-2.5 bg-zinc-700 hover:bg-zinc-500"
                        }`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onToggleMinimized}
                  aria-label="Minimize Presenter HUD"
                  title="Minimize HUD"
                  data-testid="hud-minimize-btn"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#1C1C1C] border border-[#2A2A2A] hover:border-zinc-500 text-zinc-400 hover:text-white transition-colors"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Row 2: 2-Line Judge Talking Cue */}
            <div
              data-testid="hud-talking-cue"
              className="rounded-lg bg-[#0A0A0A] border border-[#242424] px-3 py-2 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium text-zinc-400">
                <span>Judge Talking Cue</span>
                {exitingCountdownSec !== null ? (
                  <span className="font-mono text-emerald-400 tabular-nums">
                    Complete · Returning to your deals in {exitingCountdownSec}s
                  </span>
                ) : paused ? (
                  <span className="text-amber-400">
                    {autoPausedByClick
                      ? "Paused for live exploration · Click Resume to continue"
                      : "Paused"}
                  </span>
                ) : beat.scanningPaperLabel ? (
                  <span className="inline-flex items-center gap-1 text-[#F97316]">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>Next AI scan: {beat.scanningPaperLabel}</span>
                  </span>
                ) : (
                  <span className="text-zinc-500 truncate max-w-[260px]">
                    {beat.spotlightCaption}
                  </span>
                )}
              </div>
              <p className="text-[12.5px] leading-[1.45] text-zinc-100">
                {beat.talkingCueLine1}
              </p>
              <p className="text-[12px] leading-[1.4] text-zinc-400">
                {beat.talkingCueLine2}
              </p>
            </div>

            {/* Row 3: Interactive Presenter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePause}
                  data-testid="hud-pause-btn"
                  className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-[#EA580C] hover:bg-[#F97316] text-white text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {paused ? (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onPrevStage}
                  disabled={isFirstStage}
                  data-testid="hud-prev-btn"
                  className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] hover:border-zinc-500 disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-zinc-200 whitespace-nowrap shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  onClick={onNextStage}
                  disabled={isLastStage}
                  data-testid="hud-next-btn"
                  className="inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] hover:border-zinc-500 disabled:opacity-40 disabled:pointer-events-none text-[12px] font-medium text-zinc-200 whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleSpeed}
                  data-testid="hud-speed-btn"
                  aria-label={`Playback speed ${speed}x. Click to toggle speed.`}
                  className="inline-flex items-center justify-center h-8 px-2.5 rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] hover:border-[#EA580C]/60 font-mono text-[12px] font-semibold tabular-nums text-zinc-200 whitespace-nowrap shrink-0 transition-colors"
                >
                  {speed}x
                </button>

                <button
                  type="button"
                  onClick={onExit}
                  data-testid="hud-exit-btn"
                  className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded-lg bg-[#1A1A1A] border border-[#2A2A2A] hover:border-rose-500/60 hover:text-rose-300 text-[12px] font-medium text-zinc-300 whitespace-nowrap shrink-0 transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exit Demo</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

/**
 * Compact Stage 1 Anti-Fraud Guardrails Strip rendered inside the isolated Auto Demo
 * Deal Room to visually call out identity lock, database-verified emails, and duplicate-plate protection.
 */
export function AutoDemoGuardrailsStrip({
  highlighted,
}: {
  highlighted: boolean;
}) {
  return (
    <div
      data-testid="auto-demo-guardrails-strip"
      className={`rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-[var(--ink-secondary)] ${
        highlighted ? "gc-demo-spotlight" : ""
      }`}
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
        <ShieldCheck className="w-3.5 h-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
        <span>Active Guardrails:</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <Lock className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
        <span>Signed-in Identity Lock</span>
      </span>
      <span aria-hidden="true" className="text-[var(--ink-muted)] hidden sm:inline">
        ·
      </span>
      <span className="inline-flex items-center gap-1">
        <MailCheck className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
        <span>DB-Verified Emails</span>
      </span>
      <span aria-hidden="true" className="text-[var(--ink-muted)] hidden sm:inline">
        ·
      </span>
      <span className="inline-flex items-center gap-1">
        <ShieldAlert className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
        <span>Duplicate-Plate Blocked (MH 06 AK 4723)</span>
      </span>
    </div>
  );
}

/**
 * Compact Stage 4 Live Verification Progress Strip rendered above Step 2 Papers during Auto Demo
 * so judges see all 4 papers sequentially flipping to OK (1/4 → 4/4 → 5/5 Green Checks).
 */
export function AutoDemoPaperProgressStrip({
  verifiedCount,
  scanningLabel,
}: {
  verifiedCount: 0 | 1 | 2 | 3 | 4;
  scanningLabel: string | null;
}) {
  const steps = [
    { idx: 1, title: "RC Smart Card", detail: "Chassis …73469" },
    { idx: 2, title: "Form 35 Bank NOC", detail: "Loan Cleared" },
    { idx: 3, title: "Insurance Policy", detail: "Comprehensive Active" },
    { idx: 4, title: "PUC Certificate", detail: "BS-VI Valid" },
  ] as const;

  return (
    <div
      data-testid="auto-demo-paper-progress"
      className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[#EA580C]/40 px-3.5 py-3 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="font-semibold text-[var(--ink-primary)]">
          AI Document Verification Queue ({verifiedCount}/4 Papers · {1 + verifiedCount}/5 Checks OK)
        </span>
        {scanningLabel ? (
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#EA580C]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Verifying {scanningLabel}…</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald-500">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All 5/5 Checks Green</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {steps.map((item) => {
          const done = verifiedCount >= item.idx;
          const active = !done && scanningLabel === item.title;
          return (
            <div
              key={item.idx}
              className={`rounded-lg px-2.5 py-2 border text-[11.5px] transition-colors ${
                done
                  ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                  : active
                  ? "bg-[#EA580C]/10 border-[#EA580C]/60 text-[var(--ink-primary)]"
                  : "bg-[var(--bg-subtle)]/60 border-[var(--border)] text-[var(--ink-muted)]"
              }`}
            >
              <div className="flex items-center justify-between gap-1 font-semibold">
                <span className="truncate">{item.title}</span>
                {done ? (
                  <span className="font-mono text-[10.5px] shrink-0">OK</span>
                ) : active ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#EA580C] shrink-0" aria-hidden="true" />
                ) : (
                  <span className="font-mono text-[10px] shrink-0">…</span>
                )}
              </div>
              <div className="text-[10.5px] opacity-80 truncate mt-0.5">{item.detail}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
