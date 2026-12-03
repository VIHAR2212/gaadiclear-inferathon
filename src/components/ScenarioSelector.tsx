"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { DemoCasePreset } from "@/types/deal";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { getPlainStatusMeta } from "@/lib/ui/plain-labels";

interface ScenarioSelectorProps {
  presets: readonly DemoCasePreset[];
  selectedId: string;
  loading: boolean;
  language: UiLanguage;
  onSelect: (preset: DemoCasePreset) => void;
}

export const ScenarioSelector = React.memo(function ScenarioSelector({
  presets,
  selectedId,
  loading,
  language,
  onSelect,
}: ScenarioSelectorProps) {
  const dict = getDictionary(language);

  return (
    <section aria-label={dict.stepPickScenario} className="mb-4 sm:mb-5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-[var(--ax-text-secondary)]">
          {dict.stepPickScenario}
        </span>
        {loading && (
          <span className="text-xs font-medium text-[var(--ax-accent)] tabular-nums">
            {dict.checkingDocuments}
          </span>
        )}
      </div>

      <div
        role="tablist"
        aria-label={dict.stepPickScenario}
        className="flex md:grid md:grid-cols-5 gap-2 sm:gap-2.5 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar pb-1 md:pb-0 -mx-1 px-1 md:mx-0 md:px-0"
      >
        {presets.map((preset, idx) => {
          const active = preset.id === selectedId;
          const meta = dict.scenarios[preset.id] || {
            caseNumber: `Case ${idx + 1}`,
            title: preset.title,
          };
          const tone = getPlainStatusMeta(preset.expectedResult.status).tone;

          const toneStyles =
            tone === "emerald"
              ? {
                  activeCard:
                    "bg-[var(--ax-surface)] border-[var(--ax-positive)] ring-1 ring-[var(--ax-positive)] shadow-sm",
                  inactiveCard:
                    "bg-[var(--ax-surface)]/70 border-[var(--ax-border)] hover:bg-[var(--ax-surface)] hover:border-[var(--ax-positive-border)]",
                  accentText: "text-[var(--ax-positive)]",
                  bar: "bg-[var(--ax-positive)]",
                  Icon: CheckCircle2,
                }
              : tone === "amber"
              ? {
                  activeCard:
                    "bg-[var(--ax-surface)] border-[var(--ax-warning)] ring-1 ring-[var(--ax-warning)] shadow-sm",
                  inactiveCard:
                    "bg-[var(--ax-surface)]/70 border-[var(--ax-border)] hover:bg-[var(--ax-surface)] hover:border-[var(--ax-warning-border)]",
                  accentText: "text-[var(--ax-warning)]",
                  bar: "bg-[var(--ax-warning)]",
                  Icon: AlertTriangle,
                }
              : {
                  activeCard:
                    "bg-[var(--ax-surface)] border-[var(--ax-danger)] ring-1 ring-[var(--ax-danger)] shadow-sm",
                  inactiveCard:
                    "bg-[var(--ax-surface)]/70 border-[var(--ax-border)] hover:bg-[var(--ax-surface)] hover:border-[var(--ax-danger-border)]",
                  accentText: "text-[var(--ax-danger)]",
                  bar: "bg-[var(--ax-danger)]",
                  Icon: ShieldAlert,
                };

          const StatusIcon = toneStyles.Icon;

          return (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(preset)}
              className={`relative overflow-hidden snap-start shrink-0 min-w-[158px] md:min-w-0 min-h-[60px] text-left px-3.5 py-2.5 sm:px-3.5 sm:py-3 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                active ? toneStyles.activeCard : toneStyles.inactiveCard
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-[3px] transition-opacity ${toneStyles.bar} ${
                  active ? "opacity-100" : "opacity-35"
                }`}
              />
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={`text-[11px] font-mono font-bold ${
                    active ? toneStyles.accentText : "text-[var(--ax-text-muted)]"
                  }`}
                >
                  {meta.caseNumber}
                </span>
                <StatusIcon
                  className={`w-3.5 h-3.5 shrink-0 ${toneStyles.accentText} ${
                    active ? "opacity-100" : "opacity-75"
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div
                className={`text-xs sm:text-[13px] font-semibold mt-1 leading-snug whitespace-nowrap md:whitespace-normal truncate md:overflow-visible ${
                  active ? "text-[var(--ax-text-primary)]" : "text-[var(--ax-text-secondary)]"
                }`}
              >
                {meta.title}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
});
