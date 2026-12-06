"use client";

import React, { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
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
    { id: "50_50", label: c.split5050, detail: `${formatInr(halfCut)} ${c.cutSuffix}` },
    { id: "100_seller", label: c.split100Seller, detail: `${formatInr(totalUnpaidChallan)} ${c.cutSuffix}` },
    { id: "0_buyer", label: c.split0Buyer, detail: `${formatInr(0)} ${c.cutSuffix}` },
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
      className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-l-[3px] border-l-[var(--warn-ink)] space-y-3.5"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="w-4 h-4 text-[var(--warn-ink)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <h3
            id="clarification-heading"
            className="text-[13px] font-semibold text-[var(--ink-primary)]"
          >
            {c.heading}
          </h3>
          <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
            {c.subtitle}
          </p>
        </div>
      </div>

      <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={confirmedSender}
          onChange={(e) => setConfirmedSender(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--cta-bg)] shrink-0"
        />
        <span className="text-[12.5px] text-[var(--ink-primary)] leading-snug">
          {c.confirmSenderLabel.replace("{sender}", cleanSender)}
        </span>
      </label>

      <fieldset className="space-y-2">
        <legend className="text-[12px] font-medium text-[var(--ink-secondary)]">
          {c.challanSplitLabel.replace("{amount}", formatInr(totalUnpaidChallan))}
        </legend>
        <div className="grid grid-cols-3 gap-1.5">
          {splitOptions.map((opt) => {
            const active = challanSplit === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setChallanSplit(opt.id)}
                className={`p-2.5 rounded-lg border text-left transition-colors ${
                  active
                    ? "bg-[var(--cta-bg)] text-[var(--cta-ink)] border-[var(--cta-bg)]"
                    : "bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border)] gc-hover-surface"
                }`}
              >
                <div className="text-[12px] font-medium leading-tight">{opt.label}</div>
                <div
                  className={`text-[11px] mt-0.5 font-mono tabular-nums ${
                    active ? "opacity-80" : "text-[var(--ink-muted)]"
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
        variant="primary"
        disabled={!confirmedSender || loading}
        data-testid="clarification-confirm-btn"
        className="w-full h-12"
      >
        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{loading ? c.confirmingBtn : c.confirmBtn}</span>
      </AstryxButton>
    </form>
  );
});

export const ClarificationResolvedBanner = React.memo(function ClarificationResolvedBanner({
  senderName,
  challanSplit,
  netPayableInr,
}: {
  senderName: string;
  challanSplit: ChallanSplitOption;
  netPayableInr: number;
}) {
  const splitText =
    challanSplit === "100_seller"
      ? "100% Seller"
      : challanSplit === "0_buyer"
      ? "Buyer Pays (₹0 Cut)"
      : "50-50 Split";
  const cleanSender = senderName
    .replace(/\s*\((?:Unmatched Third Party|Buyer Confirmed)\)/i, "")
    .trim();

  return (
    <div
      data-testid="clarification-resolved-banner"
      role="status"
      className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2 min-w-0">
        <Check
          className="w-4 h-4 text-emerald-600 [html[data-ax-mode='dark']_&]:text-[#10B981] shrink-0"
          strokeWidth={2.25}
          aria-hidden="true"
        />
        <span className="text-[13px] font-semibold text-emerald-700 [html[data-ax-mode='dark']_&]:text-[#10B981]">
          ✓ Details Confirmed &amp; Recalculated
        </span>
      </div>
      <span className="text-[12px] font-medium text-[var(--ink-secondary)] tabular-nums">
        UPI ({cleanSender}) · Split: {splitText} · Balance {formatInr(netPayableInr)}
      </span>
    </div>
  );
});

