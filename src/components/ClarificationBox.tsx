"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { DealAnalysisResult } from "@/types/deal";
import { ChallanSplitOption, ClarificationReply } from "@/lib/sie/pipeline";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { formatInr } from "@/lib/ui/plain-labels";
import { AstryxButton } from "@/design-system/astryx/primitives";

interface ClarificationBoxProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
  loading: boolean;
  onConfirm: (reply: ClarificationReply) => void;
}

export const ClarificationBox = React.memo(function ClarificationBox({
  analysis,
  language,
  loading,
  onConfirm,
}: ClarificationBoxProps) {
  const dict = getDictionary(language);
  const c = dict.clarification;

  const [confirmedSender, setConfirmedSender] = useState(false);
  const [challanSplit, setChallanSplit] = useState<ChallanSplitOption>("50_50");

  const cleanSender = analysis.extracted_records.upi_sender_name
    .replace(/\s*\(Unmatched Third Party\)/i, "")
    .trim();

  const totalUnpaidChallan = analysis.extracted_records.pending_echallans
    .filter((item) => item.status === "UNPAID")
    .reduce((sum, item) => sum + Math.max(0, Number(item.amount_inr) || 0), 0);

  const halfCut = Math.round(totalUnpaidChallan / 2);

  const splitOptions: Array<{
    id: ChallanSplitOption;
    label: string;
    detail: string;
  }> = [
    {
      id: "50_50",
      label: c.split5050,
      detail: `${formatInr(halfCut)} ${c.cutSuffix}`,
    },
    {
      id: "100_seller",
      label: c.split100Seller,
      detail: `${formatInr(totalUnpaidChallan)} ${c.cutSuffix}`,
    },
    {
      id: "0_buyer",
      label: c.split0Buyer,
      detail: `${formatInr(0)} ${c.cutSuffix}`,
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedSender) return;
    onConfirm({
      confirmThirdPartySender: true,
      challanSplit,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="clarification-heading"
      className="p-4 rounded-xl bg-[var(--ax-warning-subtle)] border border-[var(--ax-border-strong)] space-y-4"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="w-5 h-5 text-[var(--ax-warning)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3
            id="clarification-heading"
            className="text-sm font-semibold text-[var(--ax-text-primary)]"
          >
            {c.heading}
          </h3>
          <p className="text-xs text-[var(--ax-text-secondary)] mt-0.5 leading-relaxed">
            {c.subtitle}
          </p>
        </div>
      </div>

      {/* Step 1: Confirm third-party UPI sender */}
      <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[var(--ax-surface)] border border-[var(--ax-border)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={confirmedSender}
          onChange={(e) => setConfirmedSender(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-[var(--ax-border-strong)] accent-[var(--ax-positive)] shrink-0"
        />
        <span className="text-xs sm:text-sm text-[var(--ax-text-primary)] leading-snug">
          {c.confirmSenderLabel.replace("{sender}", cleanSender)}
        </span>
      </label>

      {/* Step 2: Pick challan split */}
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-[var(--ax-text-primary)]">
          {c.challanSplitLabel.replace("{amount}", formatInr(totalUnpaidChallan))}
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {splitOptions.map((opt) => {
            const active = challanSplit === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setChallanSplit(opt.id)}
                className={`p-2.5 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                  active
                    ? "bg-[var(--ax-accent)] text-[var(--ax-accent-fg)] border-[var(--ax-accent)]"
                    : "bg-[var(--ax-surface)] text-[var(--ax-text-primary)] border-[var(--ax-border)] hover:bg-[var(--ax-surface-hover)]"
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div
                  className={`text-[11px] mt-0.5 font-mono tabular-nums ${
                    active ? "opacity-80" : "text-[var(--ax-text-muted)]"
                  }`}
                >
                  {opt.detail}
                </div>
              </button>
            );
          })}
        </div>
      </fieldset>

      <AstryxButton
        type="submit"
        variant="positive"
        disabled={!confirmedSender || loading}
        className="w-full"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{loading ? c.confirmingBtn : c.confirmBtn}</span>
      </AstryxButton>
    </form>
  );
});
