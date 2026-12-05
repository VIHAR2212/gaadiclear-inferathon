"use client";

import React from "react";
import { Activity, CheckCircle2, Loader2, XCircle } from "lucide-react";
import type { SieHealthResponse } from "@/app/api/sie-health/route";
import type { SieOperationType } from "@/lib/sie/client";

const OPERATION_PILL_STYLES: Record<SieOperationType, string> = {
  EXTRACT:
    "bg-sky-500/15 border-sky-500/35 text-sky-700 [html[data-ax-mode='dark']_&]:text-sky-300",
  ENCODE:
    "bg-purple-500/15 border-purple-500/35 text-purple-700 [html[data-ax-mode='dark']_&]:text-purple-300",
  SCORE:
    "bg-amber-500/15 border-amber-500/35 text-amber-700 [html[data-ax-mode='dark']_&]:text-amber-300",
  GUARD:
    "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300",
};

interface SieHealthPanelProps {
  health: SieHealthResponse | null;
  testing: boolean;
  onRunTest: () => void;
  compact?: boolean;
  hideHeader?: boolean;
}

export function SieHealthPanel({
  health,
  testing,
  onRunTest,
  compact = false,
  hideHeader = false,
}: SieHealthPanelProps) {
  const isLive = health?.mode === "LIVE_SIE";

  return (
    <div
      data-testid="sie-health-panel"
      className={
        compact
          ? "rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] p-3.5 space-y-3"
          : "space-y-3"
      }
    >
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="sie-mode-badge"
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${
                isLive
                  ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                  : "bg-[var(--warn-bg)] border-[var(--warn-ink)]/25 text-[var(--warn-ink)]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${
                  isLive ? "bg-emerald-500" : "bg-[var(--warn-ink)]"
                }`}
              />
              <span>{isLive ? "Live SIE Connected" : "Mock Fallback"}</span>
            </span>

            {health && health.models.length > 0 && (
              <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {health.summary.okCount}/{health.summary.total} OK · {health.latencyMs} ms
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={testing}
            onClick={onRunTest}
            data-testid="test-all-sie-btn"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Activity className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            )}
            <span>{testing ? "Testing 8 Models..." : "Test All 8 SIE Models"}</span>
          </button>
        </div>
      )}

      {health && health.models.length > 0 && (
        <div className="divide-y divide-[var(--border)] rounded-lg bg-[var(--bg-strip)] border border-[var(--border)] px-3">
          {[
            ...health.models,
            ...(health.embeddingProbe ? [health.embeddingProbe] : []),
          ].map((item) => {
            const ok = item.status === "OK";
            const op: SieOperationType = item.operation ?? "EXTRACT";
            return (
              <div
                key={item.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ok ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[var(--ok-ink)] shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="w-3.5 h-3.5 text-[var(--danger-ink)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <span className="font-semibold text-[var(--ink-primary)] truncate">
                      {item.label}
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded border font-mono text-[9.5px] font-bold tracking-wide uppercase ${OPERATION_PILL_STYLES[op]}`}
                    >
                      {op}
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded font-mono text-[10px] font-semibold ${
                        ok
                          ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                          : "bg-[var(--danger-bg)] text-[var(--danger-ink)]"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 truncate">
                    {item.reason}
                  </p>
                </div>

                <div className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0 sm:text-right">
                  <div>{item.model}</div>
                  <div className="text-[var(--ink-muted)]">{item.latencyMs} ms</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
