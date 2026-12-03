"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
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
    <div className="pt-4 sm:pt-5 border-t border-[var(--ax-border)]">
      <h3 className="text-sm font-semibold text-[var(--ax-text-primary)] mb-2 sm:mb-3">
        {dict.mandatoryChecksTitle}
      </h3>

      <div className="divide-y divide-[var(--ax-border)]">
        {checks.map((item) => {
          const stateColor =
            item.state === "passed"
              ? "text-[var(--ax-positive)]"
              : item.state === "warning"
              ? "text-[var(--ax-warning)]"
              : "text-[var(--ax-danger)]";

          const localizedState = dict.checkStates[item.state];

          return (
            <div key={item.id} className="py-2.5 sm:py-3 first:pt-1 last:pb-1 flex items-start gap-2.5 sm:gap-3">
              {item.state === "passed" && (
                <CheckCircle2
                  className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--ax-positive)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {item.state === "warning" && (
                <AlertTriangle
                  className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--ax-warning)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {item.state === "blocked" && (
                <XCircle
                  className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--ax-danger)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[var(--ax-text-primary)]">
                    {titleById[item.id] || item.title}
                  </span>
                  <span className={`text-xs font-semibold shrink-0 ${stateColor}`}>
                    {localizedState}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--ax-text-secondary)] mt-0.5 leading-snug sm:leading-relaxed">
                  {item.explanation}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
