"use client";

import React from "react";
import { Zap } from "lucide-react";
import { SieTraceStep } from "@/types/deal";
import { getPlainTraceLabel } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxDisclosure } from "@/design-system/astryx/primitives";
import { SieHealthPanel } from "@/components/SieHealthPanel";
import type { SieHealthResponse } from "@/app/api/sie-health/route";
import {
  enrichSieTraceSteps,
  SieAiTraceStep,
  SieOperationType,
} from "@/lib/sie/client";

interface ModelTracePanelProps {
  trace: SieTraceStep[];
  aiTrace?: SieAiTraceStep[] | null;
  sieMode?: "live" | "fallback";
  language: UiLanguage;
  sieHealth?: SieHealthResponse | null;
  testingSie?: boolean;
  onTestAllSie?: () => void;
}

export const OPERATION_PILL_STYLES: Record<SieOperationType, string> = {
  EXTRACT:
    "bg-sky-500/15 border-sky-500/35 text-sky-700 [html[data-ax-mode='dark']_&]:text-sky-300",
  ENCODE:
    "bg-purple-500/15 border-purple-500/35 text-purple-700 [html[data-ax-mode='dark']_&]:text-purple-300",
  SCORE:
    "bg-amber-500/15 border-amber-500/35 text-amber-700 [html[data-ax-mode='dark']_&]:text-amber-300",
  GUARD:
    "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300",
};

export const ModelTracePanel = React.memo(function ModelTracePanel({
  trace,
  aiTrace = null,
  sieMode,
  language,
  sieHealth = null,
  testingSie = false,
  onTestAllSie,
}: ModelTracePanelProps) {
  const isLive = sieMode === "live" || sieHealth?.mode === "LIVE_SIE";

  const enrichedSteps: SieAiTraceStep[] = React.useMemo(() => {
    if (aiTrace && aiTrace.length > 0) {
      return aiTrace;
    }
    return enrichSieTraceSteps(trace, isLive);
  }, [aiTrace, isLive, trace]);

  const totalMs = enrichedSteps.reduce((sum, s) => sum + (s.latencyMs || 0), 0);

  return (
    <AstryxDisclosure
      title={getDictionary(language).aiModelsTitle}
      summaryText={`${enrichedSteps.length} steps · ${totalMs} ms`}
      defaultOpen={false}
      borderless
    >
      <div className="space-y-3" data-testid="ai-trace-sie-drawer">
        {/* Live SIE Serverless Status Pill + Total Pipeline Latency */}
        <div
          data-testid="ai-trace-sie-status-pill"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-strip)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0B] border border-[var(--border)] px-3 py-2"
        >
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
              isLive
                ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                : "bg-amber-500/12 border-amber-500/35 text-amber-800 [html[data-ax-mode='dark']_&]:text-amber-300"
            }`}
          >
            <Zap className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>
              {isLive
                ? "Live SIE Serverless · api.superlinked.com/v1"
                : "SIE Serverless · api.superlinked.com/v1 (Fallback)"}
            </span>
          </span>

          <span className="font-mono text-[11px] font-semibold text-[var(--ink-secondary)] tabular-nums">
            Total pipeline: {totalMs} ms
          </span>
        </div>

        {onTestAllSie && (
          <SieHealthPanel
            health={sieHealth}
            testing={testingSie}
            onRunTest={onTestAllSie}
          />
        )}

        <div className="divide-y divide-[var(--border)] rounded-lg bg-[var(--bg-strip)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0B] border border-[var(--border)] px-3.5">
          {enrichedSteps.map((step, idx) => {
            const plainLabel = getPlainTraceLabel({
              step: step.step,
              model: step.model,
              latency_ms: step.latencyMs,
              status: step.status,
              summary: step.summary,
            });
            const statusColor =
              step.status === "ok"
                ? "text-[var(--ok-ink)]"
                : step.status === "warning"
                ? "text-[var(--warn-ink)]"
                : "text-[var(--danger-ink)]";
            const statusText =
              step.status === "ok"
                ? "Done"
                : step.status === "warning"
                ? "Needs Check"
                : "Blocked";

            return (
              <div
                key={`${step.step}-${idx}`}
                data-testid={`ai-trace-step-${step.operation.toLowerCase()}`}
                className="py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tracking-wide uppercase ${OPERATION_PILL_STYLES[step.operation]}`}
                    >
                      {step.operation}
                    </span>
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {plainLabel}
                    </span>
                    <span className="text-[var(--ink-muted)]" aria-hidden="true">
                      ·
                    </span>
                    <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {step.summary}
                  </p>
                </div>

                <div className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0 sm:text-right">
                  <div className="text-[var(--ink-primary)] font-medium">{step.model}</div>
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    {step.endpoint} · {step.latencyMs} ms
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AstryxDisclosure>
  );
});
