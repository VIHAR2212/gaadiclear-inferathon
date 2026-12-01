"use client";

import React from "react";
import { DemoCasePreset } from "@/types/deal";
import { getPlainScenarioMeta } from "@/lib/ui/plain-labels";

interface ScenarioSelectorProps {
  presets: DemoCasePreset[];
  selectedId: string;
  loading: boolean;
  onSelect: (preset: DemoCasePreset) => void;
}

export function ScenarioSelector({
  presets,
  selectedId,
  loading,
  onSelect,
}: ScenarioSelectorProps) {
  return (
    <section aria-labelledby="scenario-heading" className="mb-6">
      <div className="flex items-center justify-between gap-4 mb-3">
        <h2 id="scenario-heading" className="text-sm font-semibold text-neutral-300">
          Step 1: Pick a Test Scenario (5 Real Examples)
        </h2>
        {loading && (
          <span className="text-xs text-neutral-400 tabular-nums">Checking documents...</span>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Test scenarios"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5"
      >
        {presets.map((preset, idx) => {
          const active = preset.id === selectedId;
          const { caseNumber, plainTitle } = getPlainScenarioMeta(preset.id, preset.title, idx);
          return (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(preset)}
              className={`text-left px-4 py-3.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                active
                  ? "bg-white text-black border-white"
                  : "bg-[#0A0A0A] text-white border-[#222222] hover:bg-[#111111] hover:border-neutral-700"
              }`}
            >
              <div
                className={`text-xs font-medium ${
                  active ? "text-neutral-700" : "text-neutral-400"
                }`}
              >
                {caseNumber}
              </div>
              <div className="text-sm font-semibold mt-1 leading-snug">{plainTitle}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
