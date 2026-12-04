"use client";

import React from "react";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { AlertTriangle, Check, X } from "lucide-react";
import { buildFiveMandatoryChecks } from "@/lib/ui/plain-labels";
import { UiLanguage } from "@/lib/i18n/translations";

interface MandatoryChecksProps {
  analysis: DealAnalysisResult;
  artifacts?: IncomingArtifact[];
  language: UiLanguage;
}

export const MandatoryChecks = React.memo(function MandatoryChecks({
  analysis,
  artifacts = [],
  language,
}: MandatoryChecksProps) {
  const checks = React.useMemo(
    () => buildFiveMandatoryChecks(analysis, artifacts, language),
    [analysis, artifacts, language]
  );

  return (
    <section
      aria-label="Verification checklist"
      data-testid="rto-mandatory-checks"
      className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] divide-y divide-[var(--border)]"
    >
      {checks.map((item) => {
        const detailColor =
          item.state === "blocked"
            ? "text-[var(--danger-ink)]"
            : item.state === "warning"
            ? "text-[var(--warn-ink)]"
            : "text-[var(--ink-secondary)]";

        const badgeClass =
          item.state === "passed"
            ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
            : item.state === "warning"
            ? "bg-[var(--warn-bg)] text-[var(--warn-ink)]"
            : "bg-[var(--danger-bg)] text-[var(--danger-ink)]";

        return (
          <div
            key={item.id}
            data-testid={`rto-check-${item.id}`}
            data-state={item.state}
            className="px-4 py-3 flex items-start justify-between gap-2.5"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {item.state === "passed" && (
                <Check
                  className="w-4 h-4 text-[var(--ok-ink)] shrink-0 mt-0.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              )}
              {item.state === "warning" && (
                <AlertTriangle
                  className="w-4 h-4 text-[var(--warn-ink)] shrink-0 mt-0.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
              {item.state === "blocked" && (
                <X
                  className="w-4 h-4 text-[var(--danger-ink)] shrink-0 mt-0.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              )}

              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-[var(--ink-primary)] leading-snug">
                  {item.title}
                </div>
                <div
                  className={`text-[12px] leading-snug tabular-nums mt-0.5 ${detailColor}`}
                >
                  {item.explanation}
                </div>
              </div>
            </div>

            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 mt-0.5 ${badgeClass}`}
            >
              {item.stateLabel}
            </span>
          </div>
        );
      })}
    </section>
  );
});
