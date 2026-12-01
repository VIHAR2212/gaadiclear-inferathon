"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { CheckCircle2, Lock, MessageSquare, Unlock } from "lucide-react";
import { evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { formatInr } from "@/lib/ui/plain-labels";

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
  submittingAction: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null;
  whatsappReceipt: ClientAuditReceipt | null;
  payoutReceipt: ClientAuditReceipt | null;
  errorMessage: string | null;
  onApproveWhatsApp: () => void;
  onApprovePayout: () => void;
}

export function ApprovalGate({
  analysis,
  submittingAction,
  whatsappReceipt,
  payoutReceipt,
  errorMessage,
  onApproveWhatsApp,
  onApprovePayout,
}: ApprovalGateProps) {
  const eligibility = evaluateEscrowEligibility(analysis);
  const canPay = analysis.escrow_calculation.payout_unlocked && eligibility.eligible;
  const formattedNet = formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr);
  const lockReason = !canPay
    ? eligibility.lockReason || "Locked: Complete all mandatory checks before paying the seller."
    : null;

  return (
    <div className="pt-5 border-t border-[#222222]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-semibold text-white">Step 2: Your Final Approval</h3>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          {canPay ? (
            <>
              <Unlock className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
              <span className="text-emerald-500">Payout Unlocked</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
              <span className="text-rose-500">Payout Locked</span>
            </>
          )}
        </div>
      </div>

      <div className="p-4 rounded-xl bg-[#111111] border border-[#222222] space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          {/* Button 1: Approve & Send WhatsApp Reply */}
          <button
            type="button"
            disabled={Boolean(whatsappReceipt) || submittingAction !== null}
            onClick={onApproveWhatsApp}
            className="flex-1 px-4 py-2.5 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-900 disabled:text-neutral-500 disabled:border disabled:border-[#222222] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {whatsappReceipt ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>WhatsApp Reply Sent</span>
              </>
            ) : (
              <>
                <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {submittingAction === "SEND_WHATSAPP_REPLY"
                    ? "Sending..."
                    : "Approve & Send WhatsApp Reply"}
                </span>
              </>
            )}
          </button>

          {/* Button 2: Approve & Pay Seller ₹... */}
          <button
            type="button"
            disabled={!canPay || Boolean(payoutReceipt) || submittingAction !== null}
            onClick={onApprovePayout}
            className="flex-1 px-4 py-2.5 rounded-lg bg-emerald-500 text-black hover:bg-emerald-400 disabled:bg-neutral-900 disabled:text-neutral-500 disabled:border disabled:border-[#222222] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {payoutReceipt ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>Paid {formattedNet}</span>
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
                    ? "Processing Payout..."
                    : `Approve & Pay Seller ${formattedNet}`}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Clear 1-line lock reason whenever disabled */}
        {lockReason && (
          <p className="text-xs text-rose-500 leading-relaxed" role="status">
            {lockReason}
          </p>
        )}

        {errorMessage && (
          <p className="text-xs text-rose-500 leading-relaxed" role="alert">
            {errorMessage}
          </p>
        )}

        {/* Signed HMAC-SHA256 Audit Receipts */}
        {(whatsappReceipt || payoutReceipt) && (
          <div className="pt-3 border-t border-[#222222] space-y-1.5 text-xs">
            {whatsappReceipt && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-500">
                <span>WhatsApp reply logged ({whatsappReceipt.receipt_id})</span>
                <span className="font-mono text-[11px] text-neutral-400">
                  {whatsappReceipt.hash_algorithm}: {whatsappReceipt.snapshot_hash.slice(0, 16)}...
                </span>
              </div>
            )}
            {payoutReceipt && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-500">
                <span>
                  Escrow payout released ({payoutReceipt.receipt_id} ·{" "}
                  {formatInr(payoutReceipt.net_payable_inr)})
                </span>
                <span className="font-mono text-[11px] text-neutral-400">
                  {payoutReceipt.hash_algorithm}: {payoutReceipt.snapshot_hash.slice(0, 16)}...
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
