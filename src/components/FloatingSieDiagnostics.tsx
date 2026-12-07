"use client";

import React, { useEffect, useRef, useState } from "react";
import { Activity, CheckCircle2, Loader2, RefreshCw, X, XCircle } from "lucide-react";
import type { SieHealthResponse } from "@/app/api/sie-health/route";
import type { SieOperationType } from "@/lib/sie/client";

const OPERATION_PILL_DARK: Record<SieOperationType, string> = {
  EXTRACT: "bg-sky-500/15 border-sky-500/35 text-sky-300",
  ENCODE: "bg-purple-500/15 border-purple-500/35 text-purple-300",
  SCORE: "bg-amber-500/15 border-amber-500/35 text-amber-300",
  GUARD: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
};

interface FloatingSieDiagnosticsProps {
  health: SieHealthResponse | null;
  testing: boolean;
  onRunTest: () => void;
}

export function FloatingSieDiagnostics({
  health,
  testing,
  onRunTest,
}: FloatingSieDiagnosticsProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isLive = health?.mode === "LIVE_SIE";

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen && !testing) {
      onRunTest();
    }
  };

  return (
    <div ref={containerRef} className="hidden md:block fixed bottom-6 right-6 z-40">
      {/* Compact Dark Diagnostics Popover (anchored above bottom-right icon on desktop, centered on mobile) */}
      {open && (
        <div
          role="dialog"
          aria-label="SIE 8-Model Live Diagnostics"
          data-testid="sie-floating-popover"
          className="fixed inset-x-4 bottom-36 md:inset-x-auto md:bottom-[5.25rem] md:right-6 md:w-[440px] max-h-[72vh] flex flex-col rounded-2xl bg-[#121212] border border-white/15 text-zinc-100 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] overflow-hidden"
        >
          {/* Popover Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#0A0A0A]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#F0783E] shrink-0" aria-hidden="true" />
                <h3 className="text-[13.5px] font-semibold text-white truncate">
                  SIE 8-Model Diagnostics
                </h3>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
                <span className={isLive ? "text-emerald-400" : "text-amber-400"}>
                  {isLive ? "Live SIE Connected" : "Mock Fallback"}
                </span>
                {health && health.models.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-zinc-200 font-semibold">
                      {health.summary.okCount}/{health.summary.total} OK
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{health.latencyMs} ms</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={testing}
                onClick={onRunTest}
                data-testid="retest-all-sie-btn"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 hover:border-orange-500/50 text-[11.5px] font-medium text-zinc-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F0783E]" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#F0783E]" aria-hidden="true" />
                )}
                <span>{testing ? "Testing..." : "Re-test All 8 Models"}</span>
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close SIE diagnostics"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Popover Body */}
          <div className="overflow-y-auto gc-cases-scroll p-3 space-y-2">
            {testing && (!health || health.models.length === 0) ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#F0783E]" aria-hidden="true" />
                <p className="text-[12.5px] font-medium text-zinc-200">
                  Probing all 8 SIE Serverless models...
                </p>
                <p className="text-[11px] text-zinc-400">
                  Includes automatic cold-start retry &amp; GLM-OCR failover
                </p>
              </div>
            ) : health && health.models.length > 0 ? (
              <div className="divide-y divide-white/[0.08] rounded-xl bg-black/60 border border-white/[0.08] px-3">
                {[
                  ...health.models,
                  ...(health.embeddingProbe ? [health.embeddingProbe] : []),
                ].map((item) => {
                  const ok = item.status === "OK";
                  const op: SieOperationType = item.operation ?? "EXTRACT";
                  return (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {ok ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <XCircle
                              className="w-3.5 h-3.5 text-rose-400 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-semibold text-zinc-100 truncate">
                            {item.label}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-bold tracking-wide uppercase ${OPERATION_PILL_DARK[op]}`}
                          >
                            {op}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                              ok
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                          {item.reason}
                        </p>
                      </div>

                      <div className="font-mono text-[10.5px] text-zinc-300 tabular-nums shrink-0 text-right">
                        <div className="max-w-[165px] truncate" title={item.model}>
                          {item.model}
                        </div>
                        <div className="text-zinc-500">{item.latencyMs} ms</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center space-y-3">
                <p className="text-[12.5px] text-zinc-300">
                  Run a live ping against all 8 Superlinked Inference Engine models.
                </p>
                <button
                  type="button"
                  onClick={onRunTest}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12.5px] font-medium transition-colors"
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Test All 8 SIE Models</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Circular Icon Button with Hover Tooltip & Live Telemetry Dot */}
      <div className="group relative flex items-center justify-end">
        <span
          role="tooltip"
          className="pointer-events-none absolute right-14 whitespace-nowrap rounded-lg bg-[#121212] border border-white/15 px-2.5 py-1.5 text-[11.5px] font-medium text-zinc-100 shadow-lg opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-150"
        >
          Test All 8 SIE Models
        </span>

        <button
          type="button"
          onClick={handleToggle}
          aria-label="Test All 8 SIE Models"
          aria-expanded={open}
          data-testid="floating-sie-btn"
          className="relative w-12 h-12 rounded-full bg-[#121212] border border-white/15 hover:border-orange-500/60 shadow-lg flex items-center justify-center text-zinc-100 hover:text-orange-400 active:scale-95 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0783E] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          {testing ? (
            <Loader2 className="w-5 h-5 animate-spin text-[#F0783E]" aria-hidden="true" />
          ) : (
            <Activity className="w-5 h-5" aria-hidden="true" />
          )}

          {/* Live status telemetry indicator dot on top-right edge */}
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 flex h-2.5 w-2.5"
          >
            {isLive && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 border border-[#121212] ${
                isLive ? "bg-emerald-500" : "bg-amber-400"
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
