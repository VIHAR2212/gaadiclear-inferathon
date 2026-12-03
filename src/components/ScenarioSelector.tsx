"use client";

import React from "react";
import { DemoCasePreset } from "@/types/deal";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";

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
    <section aria-label={dict.stepPickScenario} className="mb-3.5 sm:mb-5">
      {loading && (
        <div className="flex justify-end mb-1.5">
          <span className="text-xs text-[var(--ax-text-muted)] tabular-nums">
            {dict.checkingDocuments}
          </span>
        </div>
      )}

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
          return (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(preset)}
              className={`relative snap-start shrink-0 min-w-[152px] md:min-w-0 min-h-[54px] text-left px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                active
                  ? "bg-[var(--ax-surface)] text-[var(--ax-text-primary)] border-[var(--ax-border-strong)] shadow-[0_1px_2px_rgba(23,25,28,0.06)]"
                  : "bg-[var(--ax-surface-subtle)] text-[var(--ax-text-secondary)] border-[var(--ax-border)] hover:bg-[var(--ax-surface)] hover:text-[var(--ax-text-primary)]"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-t-full bg-[var(--ax-accent)]"
                />
              )}
              <div
                className={`text-[11px] font-mono font-semibold ${
                  active ? "text-[var(--ax-accent)]" : "text-[var(--ax-text-muted)]"
                }`}
              >
                {meta.caseNumber}
              </div>
              <div className="text-xs sm:text-sm font-semibold mt-0.5 leading-snug whitespace-nowrap md:whitespace-normal truncate md:overflow-visible text-[var(--ax-text-primary)]">
                {meta.title}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
});
