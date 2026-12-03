"use client";

import React from "react";
import { ArrowRight, KeyRound, Plus, Trash2 } from "lucide-react";
import { DemoCasePreset } from "@/types/deal";
import { UiLanguage } from "@/lib/i18n/translations";
import {
  CustomCaseRecord,
  getCasePartySummary,
  isCustomCaseId,
  resolveUserDealRole,
} from "@/lib/cases/custom-cases";
import { formatIndianPlate } from "@/lib/ui/plain-labels";

interface CasesOverviewGridProps {
  presets: readonly DemoCasePreset[];
  customCaseMap: ReadonlyMap<string, CustomCaseRecord>;
  currentUserId: string | null;
  language: UiLanguage;
  onSelectCase: (preset: DemoCasePreset) => void;
  onOpenAddModal: () => void;
  onOpenJoinModal: () => void;
  onDeleteCustomCase: (caseId: string) => void;
}

interface CaseOverviewMeta {
  title: string;
  pillLabel: string;
  pillClass: string;
}

const BUILTIN_OVERVIEW_META: Record<string, CaseOverviewMeta> = {
  "case-1": {
    title: "All Papers Clear",
    pillLabel: "Safe",
    pillClass:
      "bg-emerald-500/12 text-emerald-700 border-emerald-500/30 [html[data-ax-mode='dark']_&]:text-emerald-300",
  },
  "case-2": {
    title: "Marathi Voice + Slip",
    pillLabel: "Challan Cut",
    pillClass:
      "bg-[var(--ok-bg)] text-[var(--ok-ink)] border-[var(--ok-ink)]/25",
  },
  "case-3": {
    title: "Unknown UPI + Note",
    pillLabel: "Clarify",
    pillClass:
      "bg-[var(--warn-bg)] text-[var(--warn-ink)] border-[var(--warn-ink)]/25",
  },
  "case-4": {
    title: "Bank Loan Pending",
    pillLabel: "Loan Locked",
    pillClass:
      "bg-[var(--danger-bg)] text-[var(--danger-ink)] border-[var(--danger-ink)]/25",
  },
  "case-5": {
    title: "Rude Message Fixed",
    pillLabel: "Fixed",
    pillClass:
      "bg-[var(--warn-bg)] text-[var(--warn-ink)] border-[var(--warn-ink)]/25",
  },
};

function getOverviewMeta(
  preset: DemoCasePreset,
  isCustom: boolean,
  customRecord?: CustomCaseRecord
): CaseOverviewMeta {
  if (isCustom) {
    return {
      title: customRecord?.title || preset.title || "Custom Deal",
      pillLabel: "Custom",
      pillClass:
        "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30",
    };
  }
  return (
    BUILTIN_OVERVIEW_META[preset.id] || {
      title: preset.title,
      pillLabel: "Active",
      pillClass:
        "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border)]",
    }
  );
}

export const CasesOverviewGrid = React.memo(function CasesOverviewGrid({
  presets,
  customCaseMap,
  currentUserId,
  onSelectCase,
  onOpenAddModal,
  onOpenJoinModal,
  onDeleteCustomCase,
}: CasesOverviewGridProps) {
  return (
    <section aria-label="Active Deal Cases" className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] truncate">
            Active Deal Cases
          </h2>
          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border)] font-mono text-[11px] font-semibold tabular-nums text-[var(--ink-muted)] shrink-0">
            {presets.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenJoinModal}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--ink-primary)] hover:border-orange-500/40 text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <KeyRound className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>Join via 10-Char Code</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-medium whitespace-nowrap shrink-0 active:scale-[0.985] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
          >
            <Plus className="w-4 h-4 stroke-[2.25] shrink-0" aria-hidden="true" />
            <span>New Request</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {presets.map((preset, idx) => {
          const isCustom = isCustomCaseId(preset.id);
          const customRecord = customCaseMap.get(preset.id);
          const canDelete =
            isCustom &&
            (!customRecord ||
              resolveUserDealRole(customRecord, currentUserId) === "creator");
          const caseNumberLabel = customRecord
            ? `Case ${customRecord.caseNumber}`
            : `Case ${idx + 1}`;
          const meta = getOverviewMeta(preset, isCustom, customRecord);
          const parties = getCasePartySummary(preset, customCaseMap);
          const formattedPlate = formatIndianPlate(parties.vehicleNumber);

          return (
            <article
              key={preset.id}
              data-case-card={preset.id}
              className="group relative rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-orange-500/40 hover:-translate-y-0.5 hover:shadow-[0_10px_26px_-14px_rgba(200,75,17,0.35)] transition-all duration-200"
            >
              <button
                type="button"
                onClick={() => onSelectCase(preset)}
                className="w-full h-full text-left px-4 pt-4 pb-3 rounded-xl flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <div className="space-y-2">
                  {/* Line 1: Case Number, Title & compact status pill */}
                  <div
                    className={`flex items-start justify-between gap-2 ${
                      canDelete ? "pr-8" : ""
                    }`}
                  >
                    <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)] leading-snug">
                      {caseNumberLabel} · {meta.title}
                    </h3>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap shrink-0 ${meta.pillClass}`}
                    >
                      {meta.pillLabel}
                    </span>
                  </div>

                  {/* Line 2: Vehicle Number & Car Name */}
                  <p className="text-[12.5px] text-[var(--ink-secondary)] leading-snug">
                    <span className="font-mono font-semibold text-[var(--ink-primary)] tracking-[0.01em]">
                      {formattedPlate}
                    </span>
                    <span className="mx-1.5 text-[var(--ink-muted)]" aria-hidden="true">
                      ·
                    </span>
                    <span>{parties.carName}</span>
                  </p>
                </div>

                {/* Line 3: Seller & Buyer + subtle bottom-right hover cue */}
                <div className="pt-2.5 border-t border-[var(--border)] flex flex-col gap-1.5">
                  <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
                    <span className="text-[var(--ink-muted)]">Seller:</span>{" "}
                    <span className="font-medium text-[var(--ink-primary)]">
                      {parties.sellerName}
                    </span>
                    <span className="mx-1.5 text-[var(--ink-muted)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[var(--ink-muted)]">Buyer:</span>{" "}
                    <span className="font-medium text-[var(--ink-primary)]">
                      {parties.buyerName}
                    </span>
                  </p>

                  <div className="flex items-center justify-end h-4">
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-hover:text-[var(--accent)] transition-all duration-200">
                      <span>Open Deal</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </div>
              </button>

              {canDelete && (
                <button
                  type="button"
                  aria-label={`Delete ${caseNumberLabel}`}
                  title={`Delete ${caseNumberLabel}`}
                  onClick={() => onDeleteCustomCase(preset.id)}
                  className="absolute top-3.5 right-3 z-10 p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--danger-ink)] hover:bg-[var(--danger-bg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
});
