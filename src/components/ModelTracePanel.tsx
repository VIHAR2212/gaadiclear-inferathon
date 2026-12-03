"use client";

import React from "react";
import { SieTraceStep } from "@/types/deal";
import { getPlainTraceLabel } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxDisclosure } from "@/design-system/astryx/primitives";

interface ModelTracePanelProps {
  trace: SieTraceStep[];
  language: UiLanguage;
}

export const ModelTracePanel = React.memo(function ModelTracePanel({
  trace,
  language,
}: ModelTracePanelProps) {
  const dict = getDictionary(language);
  const totalMs = trace.reduce((sum, s) => sum + (s.latency_ms || 0), 0);

  return (
    <AstryxDisclosure
      title={dict.aiModelsTitle}
      summaryText={`${trace.length} steps · ${totalMs} ms`}
      defaultOpen={false}
      borderless
    >
      <div className="divide-y divide-[var(--border)] rounded-lg bg-[var(--bg-strip)] border border-[var(--border)] px-3.5">
        {trace.map((step, idx) => {
          const plainLabel = getPlainTraceLabel(step);
          const statusColor =
            step.status === "ok"
              ? "text-[var(--ok-ink)]"
              : step.status === "warning"
              ? "text-[var(--warn-ink)]"
              : "text-[var(--danger-ink)]";
          const statusText =
            step.status === "ok" ? "Done" : step.status === "warning" ? "Needs Check" : "Blocked";

          return (
            <div
              key={`${step.step}-${idx}`}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink-primary)]">{plainLabel}</span>
                  <span className="text-[var(--ink-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                  {step.summary}
                </p>
              </div>

              <div className="font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums shrink-0 sm:text-right">
                <div>{step.model}</div>
                <div className="text-[var(--ink-muted)]">{step.latency_ms} ms</div>
              </div>
            </div>
          );
        })}
      </div>
    </AstryxDisclosure>
  );
});
