"use client";

import React from "react";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { DemoCasePreset } from "@/types/deal";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import {
  CustomCaseRecord,
  getCasePartySummary,
  isCustomCaseId,
} from "@/lib/cases/custom-cases";
import { HsrpPlateBadge } from "@/components/HsrpPlateBadge";

interface CasesOverviewGridProps {
  presets: readonly DemoCasePreset[];
  customCaseMap: ReadonlyMap<string, CustomCaseRecord>;
  language: UiLanguage;
  onSelectCase: (preset: DemoCasePreset) => void;
  onOpenAddModal: () => void;
  onDeleteCustomCase: (caseId: string) => void;
}

interface CaseSignalStyle {
  label: string;
  topBarClass: string;
  pillClass: string;
  dotClass: string;
}

function getCaseSignalStyle(caseId: string, isCustom: boolean): CaseSignalStyle {
  if (isCustom) {
    return {
      label: "Custom Deal",
      topBarClass: "bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400",
      pillClass:
        "bg-cyan-500/12 text-cyan-600 dark:text-cyan-300 border-cyan-500/30 [html[data-ax-mode='dark']_&]:text-cyan-300",
      dotClass: "bg-cyan-400",
    };
  }
  switch (caseId) {
    case "case-1":
      return {
        label: "Safe to Pay",
        topBarClass: "bg-gradient-to-r from-emerald-400 via-emerald-500 to-teal-400",
        pillClass:
          "bg-emerald-500/12 text-emerald-700 border-emerald-500/30 [html[data-ax-mode='dark']_&]:text-emerald-300",
        dotClass: "bg-emerald-400",
      };
    case "case-2":
      return {
        label: "Challan Auto-Cut",
        topBarClass: "bg-gradient-to-r from-teal-400 via-cyan-400 to-emerald-400",
        pillClass:
          "bg-teal-500/12 text-teal-700 border-teal-500/30 [html[data-ax-mode='dark']_&]:text-teal-300",
        dotClass: "bg-teal-400",
      };
    case "case-3":
      return {
        label: "Needs Clarification",
        topBarClass: "bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-500",
        pillClass:
          "bg-amber-500/12 text-amber-700 border-amber-500/30 [html[data-ax-mode='dark']_&]:text-amber-300",
        dotClass: "bg-amber-400",
      };
    case "case-4":
      return {
        label: "Loan Locked",
        topBarClass: "bg-gradient-to-r from-rose-500 via-red-500 to-rose-400",
        pillClass:
          "bg-rose-500/12 text-rose-700 border-rose-500/30 [html[data-ax-mode='dark']_&]:text-rose-300",
        dotClass: "bg-rose-400",
      };
    case "case-5":
      return {
        label: "Guardrail Fixed",
        topBarClass: "bg-gradient-to-r from-orange-400 via-amber-500 to-orange-500",
        pillClass:
          "bg-orange-500/12 text-orange-700 border-orange-500/30 [html[data-ax-mode='dark']_&]:text-orange-300",
        dotClass: "bg-orange-400",
      };
    default:
      return {
        label: "Custom Deal",
        topBarClass: "bg-gradient-to-r from-emerald-400 via-cyan-400 to-sky-400",
        pillClass:
          "bg-emerald-500/12 text-emerald-700 border-emerald-500/30 [html[data-ax-mode='dark']_&]:text-emerald-300",
        dotClass: "bg-emerald-400",
      };
  }
}

export const CasesOverviewGrid = React.memo(function CasesOverviewGrid({
  presets,
  customCaseMap,
  language,
  onSelectCase,
  onOpenAddModal,
  onDeleteCustomCase,
}: CasesOverviewGridProps) {
  const dict = getDictionary(language);

  return (
    <section aria-label="Active Deal Cases" className="mt-3 sm:mt-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--ax-text-primary)]">
            Active Deal Cases
          </h2>
          <span className="text-xs font-mono font-semibold tabular-nums text-[var(--ax-text-muted)] px-2 py-0.5 rounded-md bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)]">
            {presets.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4.5 py-2 rounded-xl text-sm font-bold text-[#021810] bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-600 border border-emerald-300/40 shadow-[0_0_24px_-4px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-105 hover:-translate-y-[1px] active:scale-[0.985] transition-all duration-150 self-start sm:self-auto whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ax-canvas)] px-4"
        >
          <Plus className="w-4 h-4 stroke-[2.5] shrink-0" aria-hidden="true" />
          <span>Add New Case</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {presets.map((preset, idx) => {
          const isCustom = isCustomCaseId(preset.id);
          const customRecord = customCaseMap.get(preset.id);
          const scenarioCopy = dict.scenarios[preset.id];
          const caseNumberLabel = customRecord
            ? `Case ${customRecord.caseNumber}`
            : scenarioCopy?.caseNumber || `Case ${idx + 1}`;
          const caseTitleText = customRecord
            ? customRecord.title
            : scenarioCopy?.title || preset.title;
          const parties = getCasePartySummary(preset, customCaseMap);
          const signal = getCaseSignalStyle(preset.id, isCustom);

          return (
            <article
              key={preset.id}
              data-case-card={preset.id}
              className="group relative rounded-2xl gc-glass-surface border overflow-hidden hover:-translate-y-0.5 hover:border-emerald-500/40 hover:shadow-[0_12px_32px_-12px_rgba(16,185,129,0.22),inset_0_1px_0_0_rgba(255,255,255,0.1)] transition-all duration-200"
            >
              {/* Crisp 2px color-coded top accent bar */}
              <div aria-hidden="true" className={`h-[2px] w-full ${signal.topBarClass}`} />

              <button
                type="button"
                onClick={() => onSelectCase(preset)}
                className="w-full h-full text-left p-5 rounded-b-2xl flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)]"
              >
                <div className="space-y-3.5">
                  {/* Top Row: Case Number & Status Signal Pill */}
                  <div className={`flex items-start justify-between gap-2 ${isCustom ? "pr-9" : ""}`}>
                    <h3 className="font-display text-[15px] sm:text-base font-bold tracking-tight text-[var(--ax-text-primary)] leading-snug">
                      {caseNumberLabel} — {caseTitleText}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${signal.pillClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${signal.dotClass}`}
                      />
                      {signal.label}
                    </span>
                  </div>

                  {/* Authentic Indian HSRP Number Plate + Car Model & Year */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <HsrpPlateBadge
                      registrationNumber={parties.vehicleNumber}
                      size="sm"
                      format="compact"
                    />
                    <span className="text-sm font-medium text-[var(--ax-text-secondary)] leading-snug">
                      {parties.carName}
                    </span>
                  </div>
                </div>

                {/* Seller -> Buyer Chips + Open Deal Footer */}
                <div className="pt-3.5 border-t border-[var(--ax-border)] space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-[var(--ax-text-secondary)] max-w-full">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-500 font-mono text-[10px] font-bold shrink-0"
                      >
                        S
                      </span>
                      <span className="text-[var(--ax-text-muted)]">Seller:</span>
                      <span className="font-semibold text-[var(--ax-text-primary)] truncate">
                        {parties.sellerName}
                      </span>
                    </span>

                    <ArrowRight
                      className="w-3.5 h-3.5 text-[var(--ax-text-muted)] shrink-0"
                      aria-hidden="true"
                    />

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-[var(--ax-text-secondary)] max-w-full">
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-sky-500/15 text-sky-400 font-mono text-[10px] font-bold shrink-0"
                      >
                        B
                      </span>
                      <span className="text-[var(--ax-text-muted)]">Buyer:</span>
                      <span className="font-semibold text-[var(--ax-text-primary)] truncate">
                        {parties.buyerName}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-end text-xs font-semibold text-[var(--ax-text-muted)] group-hover:text-[var(--ax-accent)] transition-colors">
                    <span>Open Deal</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 ml-1 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </button>

              {isCustom && (
                <button
                  type="button"
                  aria-label={`Delete ${caseNumberLabel}`}
                  title={`Delete ${caseNumberLabel}`}
                  onClick={() => onDeleteCustomCase(preset.id)}
                  className="absolute top-4 right-3.5 z-10 p-1.5 rounded-lg text-[var(--ax-text-muted)] hover:text-[var(--ax-danger)] hover:bg-[var(--ax-danger-bg)] border border-transparent hover:border-[var(--ax-danger-border)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)]"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
});
