"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { CheckCircle2, Download, Lock, MessageSquare, Unlock } from "lucide-react";
import { evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { formatInr } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxBanner, AstryxButton } from "@/design-system/astryx/primitives";

export interface ClientAuditReceipt {
  receipt_id: string;
  action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW";
  approved_at: string;
  hash_algorithm: string;
  snapshot_hash: string;
  net_payable_inr: number;
}

interface ApprovalGateProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
  submittingAction: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null;
  whatsappReceipt: ClientAuditReceipt | null;
  payoutReceipt: ClientAuditReceipt | null;
  errorMessage: string | null;
  onApproveWhatsApp: () => void;
  onApprovePayout: () => void;
}

export const ApprovalGate = React.memo(function ApprovalGate({
  analysis,
  language,
  submittingAction,
  whatsappReceipt,
  payoutReceipt,
  errorMessage,
  onApproveWhatsApp,
  onApprovePayout,
}: ApprovalGateProps) {
  const dict = getDictionary(language);
  const eligibility = React.useMemo(() => evaluateEscrowEligibility(analysis), [analysis]);
  const canPay = analysis.escrow_calculation.payout_unlocked && eligibility.eligible;
  const formattedNet = formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr);
  const lockReason = !canPay
    ? eligibility.lockReason || "Locked: Complete all mandatory checks before paying the seller."
    : null;

  const handleDownloadSummary = () => {
    const lines = [
      "GaadiClear — Used-Car Escrow & RTO Safety Summary",
      `Deal ID: ${analysis.deal_id}`,
      `Car: ${analysis.vehicle_match.model_name} (${analysis.vehicle_match.registration_number})`,
      `Chassis Last 5: ...${analysis.vehicle_match.chassis_last_5} (${Math.round(
        analysis.vehicle_match.match_confidence * 100
      )}% match)`,
      `Status: ${analysis.status}`,
      "",
      `Agreed Car Price: ${formatInr(analysis.extracted_records.agreed_price_inr)}`,
      `Token Paid via UPI: ${formatInr(analysis.extracted_records.token_paid_upi_inr)}`,
      `Traffic Fines Deducted: ${formatInr(analysis.escrow_calculation.deductions_inr)}`,
      `Final Payable to Seller: ${formattedNet} (${canPay ? "UNLOCKED" : "LOCKED"})`,
      "",
      "WhatsApp Message:",
      analysis.outgoing_message.text,
    ];
    if (whatsappReceipt) {
      lines.push(
        "",
        `WhatsApp Audit Receipt: ${whatsappReceipt.receipt_id} (${whatsappReceipt.hash_algorithm}: ${whatsappReceipt.snapshot_hash})`
      );
    }
    if (payoutReceipt) {
      lines.push(
        "",
        `Escrow Payout Receipt: ${payoutReceipt.receipt_id} (${payoutReceipt.hash_algorithm}: ${payoutReceipt.snapshot_hash})`
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${analysis.deal_id}-safety-summary.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pt-5 border-t border-[var(--ax-border)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm font-semibold text-[var(--ax-text-primary)]">
            {dict.finalApprovalTitle}
          </h3>
          <span className="text-xs text-[var(--ax-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              canPay ? "text-[var(--ax-positive)]" : "text-[var(--ax-danger)]"
            }`}
          >
            {canPay ? (
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {canPay ? dict.payoutUnlocked : dict.payoutLocked}
          </span>
        </div>

        <AstryxButton
          variant="ghost"
          onClick={handleDownloadSummary}
          className="min-h-[34px] px-2.5 py-1 text-xs"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {dict.downloadSummary}
        </AstryxButton>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <AstryxButton
          variant="primary"
          disabled={Boolean(whatsappReceipt) || submittingAction !== null}
          onClick={onApproveWhatsApp}
          className="flex-1"
        >
          {whatsappReceipt ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{dict.whatsappSent}</span>
            </>
          ) : (
            <>
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {submittingAction === "SEND_WHATSAPP_REPLY"
                  ? dict.sendingWhatsapp
                  : dict.approveWhatsapp}
              </span>
            </>
          )}
        </AstryxButton>

        <AstryxButton
          variant="positive"
          disabled={!canPay || Boolean(payoutReceipt) || submittingAction !== null}
          onClick={onApprovePayout}
          className="flex-1"
        >
          {payoutReceipt ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                {dict.paidPrefix} {formattedNet}
              </span>
            </>
          ) : (
            <>
              {canPay ? (
                <Unlock className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="tabular-nums">
                {submittingAction === "RELEASE_ESCROW"
                  ? dict.processingPayout
                  : `${dict.approvePayPrefix} ${formattedNet}`}
              </span>
            </>
          )}
        </AstryxButton>
      </div>

      {lockReason && <AstryxBanner tone="danger" description={lockReason} role="status" />}

      {errorMessage && <AstryxBanner tone="danger" description={errorMessage} role="alert" />}

      {(whatsappReceipt || payoutReceipt) && (
        <div className="pt-3 border-t border-[var(--ax-border)] space-y-1.5 text-xs">
          {whatsappReceipt && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--ax-positive)]">
              <span className="font-medium">
                WhatsApp reply logged ({whatsappReceipt.receipt_id})
              </span>
              <span className="font-mono text-[11px] text-[var(--ax-text-muted)]">
                {whatsappReceipt.hash_algorithm}: {whatsappReceipt.snapshot_hash.slice(0, 16)}...
              </span>
            </div>
          )}
          {payoutReceipt && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--ax-positive)]">
              <span className="font-medium">
                Escrow payout released ({payoutReceipt.receipt_id} ·{" "}
                {formatInr(payoutReceipt.net_payable_inr)})
              </span>
              <span className="font-mono text-[11px] text-[var(--ax-text-muted)]">
                {payoutReceipt.hash_algorithm}: {payoutReceipt.snapshot_hash.slice(0, 16)}...
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
