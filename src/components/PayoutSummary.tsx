"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatInr, getPlainStatusMeta } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";

interface PayoutSummaryProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
}

export const PayoutSummary = React.memo(function PayoutSummary({
  analysis,
  language,
}: PayoutSummaryProps) {
  const dict = getDictionary(language);
  const statusMeta = getPlainStatusMeta(analysis.status);
  const localizedStatusLabel = dict.statusLabels[analysis.status] || statusMeta.label;
  const confidencePct = Math.round(analysis.vehicle_match.match_confidence * 100);
  const unpaidChallanCount = analysis.extracted_records.pending_echallans.filter(
    (c) => c.status === "UNPAID"
  ).length;

  const toneText =
    statusMeta.tone === "emerald"
      ? "text-[var(--ax-positive)]"
      : statusMeta.tone === "amber"
      ? "text-[var(--ax-warning)]"
      : "text-[var(--ax-danger)]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--ax-border)]">
        <div>
          <h2 className="text-base font-semibold text-[var(--ax-text-primary)]">
            {dict.matchAndPayoutTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ax-text-muted)] mt-1.5">
            <span className="text-[var(--ax-text-primary)] font-semibold">
              {analysis.vehicle_match.model_name}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{analysis.vehicle_match.registration_number}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Chassis ...{analysis.vehicle_match.chassis_last_5}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{confidencePct}% match</span>
          </div>
        </div>

        <div className={`flex items-center gap-2 text-sm font-semibold shrink-0 ${toneText}`}>
          {statusMeta.tone === "emerald" && (
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          {statusMeta.tone === "amber" && (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          {statusMeta.tone === "rose" && (
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{localizedStatusLabel}</span>
        </div>
      </div>

      {/* 3 clean financial figures separated by whitespace & hairline dividers (no nested cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 py-1">
        <div>
          <div className="text-xs text-[var(--ax-text-muted)]">{dict.carPriceLabel}</div>
          <div className="text-2xl font-bold text-[var(--ax-text-primary)] font-mono tabular-nums mt-1">
            {formatInr(analysis.extracted_records.agreed_price_inr)}
          </div>
          <div className="text-xs text-[var(--ax-text-secondary)] mt-1 tabular-nums">
            {dict.tokenPaidLabel}: {formatInr(analysis.extracted_records.token_paid_upi_inr)}
          </div>
        </div>

        <div className="sm:border-l sm:border-[var(--ax-border)] sm:pl-5">
          <div className="text-xs text-[var(--ax-text-muted)]">{dict.trafficFinesLabel}</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              analysis.escrow_calculation.deductions_inr > 0
                ? "text-[var(--ax-warning)]"
                : "text-[var(--ax-text-primary)]"
            }`}
          >
            {analysis.escrow_calculation.deductions_inr > 0
              ? `- ${formatInr(analysis.escrow_calculation.deductions_inr)}`
              : formatInr(0)}
          </div>
          {unpaidChallanCount > 0 && (
            <div className="text-xs text-[var(--ax-text-secondary)] mt-1 tabular-nums">
              {unpaidChallanCount} unpaid
            </div>
          )}
        </div>

        <div className="sm:border-l sm:border-[var(--ax-border)] sm:pl-5">
          <div className="text-xs text-[var(--ax-text-muted)]">{dict.finalPayableLabel}</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              analysis.escrow_calculation.payout_unlocked
                ? "text-[var(--ax-positive)]"
                : "text-[var(--ax-text-primary)]"
            }`}
          >
            {formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr)}
          </div>
        </div>
      </div>

      {analysis.extracted_records.pii_redacted_fields.length > 0 && (
        <div className="text-xs text-[var(--ax-text-muted)] flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 border-t border-[var(--ax-border)]">
          <span className="text-[var(--ax-text-secondary)] font-medium">
            {dict.privateInfoHidden}:
          </span>
          {analysis.extracted_records.pii_redacted_fields.map((field, index) => (
            <React.Fragment key={field}>
              {index > 0 && <span aria-hidden="true">·</span>}
              <span className="font-mono text-[11px]">{field}</span>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
});
