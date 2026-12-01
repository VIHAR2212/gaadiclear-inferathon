"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatInr, getPlainStatusMeta } from "@/lib/ui/plain-labels";

interface PayoutSummaryProps {
  analysis: DealAnalysisResult;
}

export function PayoutSummary({ analysis }: PayoutSummaryProps) {
  const statusMeta = getPlainStatusMeta(analysis.status);
  const confidencePct = Math.round(analysis.vehicle_match.match_confidence * 100);

  const toneText =
    statusMeta.tone === "emerald"
      ? "text-emerald-500"
      : statusMeta.tone === "amber"
      ? "text-amber-500"
      : "text-rose-500";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#222222]">
        <div>
          <h2 className="text-base font-semibold text-white">Car Match &amp; Final Payout Math</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400 mt-1.5">
            <span className="text-white font-medium">{analysis.vehicle_match.model_name}</span>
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
          <span>{statusMeta.label}</span>
        </div>
      </div>

      {/* 3 clean financial figures */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl bg-[#111111] border border-[#222222]">
          <div className="text-xs text-neutral-400">Car Price</div>
          <div className="text-xl font-bold text-white font-mono tabular-nums mt-1.5">
            {formatInr(analysis.extracted_records.agreed_price_inr)}
          </div>
          <div className="text-xs text-neutral-400 mt-1 tabular-nums">
            Token paid: {formatInr(analysis.extracted_records.token_paid_upi_inr)}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#111111] border border-[#222222]">
          <div className="text-xs text-neutral-400">Traffic Fines Deducted</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${
              analysis.escrow_calculation.deductions_inr > 0 ? "text-amber-500" : "text-white"
            }`}
          >
            {analysis.escrow_calculation.deductions_inr > 0
              ? `- ${formatInr(analysis.escrow_calculation.deductions_inr)}`
              : formatInr(0)}
          </div>
          <div className="text-xs text-neutral-400 mt-1 tabular-nums">
            {analysis.extracted_records.pending_echallans.length === 0
              ? "No unpaid fines"
              : `${analysis.extracted_records.pending_echallans.length} unpaid fine found`}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#111111] border border-[#222222]">
          <div className="text-xs text-neutral-400">Final Amount to Pay Seller</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${
              analysis.escrow_calculation.payout_unlocked ? "text-emerald-500" : "text-white"
            }`}
          >
            {formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr)}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            {analysis.escrow_calculation.payout_unlocked
              ? "Unlocked for your approval"
              : "Held safely in escrow"}
          </div>
        </div>
      </div>

      {analysis.extracted_records.pii_redacted_fields.length > 0 && (
        <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-neutral-300 font-medium">Private info hidden:</span>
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
}
