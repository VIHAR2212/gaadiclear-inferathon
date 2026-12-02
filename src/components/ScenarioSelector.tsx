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
    <section aria-label={dict.stepPickScenario} className="mb-6">
      {loading && (
        <div className="flex justify-end mb-2">
          <span className="text-xs text-[var(--ax-text-muted)] tabular-nums">
            {dict.checkingDocuments}
          </span>
        </div>
      )}

      <div
        role="tablist"
        aria-label={dict.stepPickScenario}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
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
              className={`text-left px-4 py-3.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                active
                  ? "bg-[var(--ax-accent-subtle)] text-[var(--ax-text-primary)] border-[var(--ax-accent)] ring-1 ring-[var(--ax-accent)]"
                  : "bg-[var(--ax-surface)] text-[var(--ax-text-primary)] border-[var(--ax-border)] hover:bg-[var(--ax-surface-hover)] hover:border-[var(--ax-border-strong)]"
              }`}
            >
              <div
                className={`text-xs font-semibold ${
                  active ? "text-[var(--ax-accent)]" : "text-[var(--ax-text-muted)]"
                }`}
              >
                {meta.caseNumber}
              </div>
              <div className="text-sm font-semibold mt-1 leading-snug">{meta.title}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
});
