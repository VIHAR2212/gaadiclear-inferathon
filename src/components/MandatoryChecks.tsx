"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { AlertTriangle, Check, X } from "lucide-react";
import { buildThreeMandatoryChecks } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";

interface MandatoryChecksProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
}

export const MandatoryChecks = React.memo(function MandatoryChecks({
  analysis,
  language,
}: MandatoryChecksProps) {
  const dict = getDictionary(language);
  const checks = React.useMemo(
    () => buildThreeMandatoryChecks(analysis, language),
    [analysis, language]
  );

  const titleById: Record<string, string> = {
    "check-car": dict.checkTitles.car,
    "check-loan": dict.checkTitles.loan,
    "check-fines": dict.checkTitles.fines,
  };

  return (
    <section
      aria-label="Verification checklist"
      className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] divide-y divide-[var(--border)]"
    >
      {checks.map((item) => {
        const detailColor =
          item.state === "blocked"
            ? "text-[var(--danger-ink)]"
            : item.state === "warning"
            ? "text-[var(--warn-ink)]"
            : "text-[var(--ink-secondary)]";

        return (
          <div
            key={item.id}
            className="px-4 py-3 flex items-start gap-2.5"
          >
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
                {titleById[item.id] || item.title}
              </div>
              <div
                className={`text-[12px] leading-snug tabular-nums mt-0.5 ${detailColor}`}
              >
                {item.explanation}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
});
