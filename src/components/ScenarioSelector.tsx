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
        className={`flex gap-2 sm:gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-1 px-1 md:mx-0 md:px-0 ${
          presets.length <= 5
            ? "md:grid md:grid-cols-5 md:overflow-visible md:pb-0"
            : "md:flex md:flex-wrap md:overflow-visible md:pb-0"
        }`}
      >
        {presets.map((preset, idx) => {
          const active = preset.id === selectedId;
          const meta = dict.scenarios[preset.id] || {
            caseNumber: preset.badge || `Case ${idx + 1}`,
            title: preset.expectedResult.vehicle_match.registration_number || preset.title,
          };
          return (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(preset)}
              className={`relative snap-start shrink-0 min-w-[152px] ${
                presets.length <= 5 ? "md:min-w-0" : "md:min-w-[168px] md:flex-1"
              } min-h-[56px] text-left px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                active
                  ? "gc-glass-surface text-[var(--ax-text-primary)] border-emerald-500/45 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.32),inset_0_1px_0_rgba(255,255,255,0.08)]"
                  : "bg-[var(--ax-surface-subtle)]/75 text-[var(--ax-text-secondary)] border-[var(--ax-border)] hover:bg-[var(--ax-surface)] hover:border-emerald-500/30 hover:text-[var(--ax-text-primary)]"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3.5 bottom-0 h-[2px] rounded-t-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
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
