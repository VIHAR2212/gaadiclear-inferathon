"use client";

import React, { useEffect, useState } from "react";
import { DealAnalysisResult } from "@/types/deal";
import { CheckCircle2, Download, Lock, MessageSquare, ShieldCheck, Unlock } from "lucide-react";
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

interface EscrowFundingState {
  paymentId: string;
  orderId: string;
  verifiedAt: string;
  mockMode: boolean;
}

interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    vpa?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  handler: (response: RazorpayCheckoutResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

interface ApprovalGateProps {
  analysis: DealAnalysisResult;
  caseId: string;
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
  caseId,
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
  const lockReason = !canPay ? eligibility.lockReason || dict.errors.lockedFallback : null;

  const [fundingLoading, setFundingLoading] = useState(false);
  const [fundingError, setFundingError] = useState<string | null>(null);
  const [escrowFunding, setEscrowFunding] = useState<EscrowFundingState | null>(null);

  // Reset per-deal Razorpay escrow funding badge when switching deals
  useEffect(() => {
    setEscrowFunding(null);
    setFundingError(null);
    setFundingLoading(false);
  }, [analysis.deal_id]);

  const escrowAmountInr =
    analysis.escrow_calculation.net_payable_on_clearance_inr >= 100
      ? analysis.escrow_calculation.net_payable_on_clearance_inr
      : analysis.extracted_records.agreed_price_inr;

  const verifyEscrowFunding = async (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    mockMode: boolean;
  }) => {
    try {
      const verifyRes = await fetch("/api/escrow/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: analysis.deal_id,
          ...payload,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.verified) {
        setFundingError(verifyData.error || dict.escrowFunding.verifyFailed);
        return;
      }

      setEscrowFunding({
        paymentId: String(verifyData.paymentId),
        orderId: String(verifyData.orderId),
        verifiedAt: String(verifyData.verifiedAt),
        mockMode: Boolean(verifyData.mockMode),
      });
    } catch {
      setFundingError(dict.escrowFunding.verifyFailed);
    } finally {
      setFundingLoading(false);
    }
  };

  const handleLockEscrowFunds = async () => {
    setFundingLoading(true);
    setFundingError(null);

    try {
      const orderRes = await fetch("/api/escrow/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: analysis.deal_id,
          caseId,
          amountInr: escrowAmountInr,
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.orderId) {
        setFundingError(orderData.error || dict.escrowFunding.orderFailed);
        setFundingLoading(false);
        return;
      }

      if (orderData.mockMode === true) {
        // Demo / Test UPI fallback when Razorpay test keys are not set in env
        await verifyEscrowFunding({
          razorpay_order_id: orderData.orderId,
          razorpay_payment_id: `pay_demo_${Date.now().toString(36).toUpperCase()}`,
          razorpay_signature: "",
          mockMode: true,
        });
        return;
      }

      // Live Razorpay Test Mode: ensure checkout.js is loaded (handles fast clicks before lazyOnload completes)
      if (typeof window !== "undefined" && typeof window.Razorpay !== "function") {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>(
            'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
          );
          if (existing) {
            if (typeof window.Razorpay === "function") {
              resolve();
              return;
            }
            existing.addEventListener("load", () => resolve(), { once: true });
            existing.addEventListener(
              "error",
              () => reject(new Error("Razorpay Checkout script failed to load.")),
              { once: true }
            );
            setTimeout(() => {
              if (typeof window.Razorpay === "function") resolve();
              else reject(new Error("Razorpay Checkout script timed out."));
            }, 6000);
            return;
          }
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Razorpay Checkout script failed to load."));
          document.body.appendChild(script);
        });
      }

      if (
        typeof orderData.keyId === "string" &&
        orderData.keyId.length > 0 &&
        typeof window !== "undefined" &&
        typeof window.Razorpay === "function"
      ) {
        const checkout = new window.Razorpay({
          key: orderData.keyId,
          amount: orderData.amountPaise,
          currency: orderData.currency || "INR",
          name: "GaadiClear Escrow",
          description: `Test UPI Escrow · ${analysis.vehicle_match.registration_number} (Use success@razorpay)`,
          order_id: orderData.orderId,
          prefill: {
            vpa: "success@razorpay",
          },
          notes: {
            deal_id: analysis.deal_id,
            case_id: caseId,
          },
          theme: {
            color: "#0E5A47",
          },
          handler: (response) => {
            verifyEscrowFunding({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              mockMode: false,
            });
          },
          modal: {
            ondismiss: () => {
              setFundingLoading(false);
            },
          },
        });
        checkout.open();
        return;
      }

      setFundingError(dict.escrowFunding.orderFailed);
      setFundingLoading(false);
    } catch {
      setFundingError(dict.escrowFunding.orderFailed);
      setFundingLoading(false);
    }
  };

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
    if (escrowFunding) {
      lines.push(
        "",
        `Escrow Funding Status: FUNDED_IN_ESCROW (Payment ID: ${escrowFunding.paymentId} | Order ID: ${escrowFunding.orderId})`
      );
    }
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
    <div className="pt-4 sm:pt-5 border-t border-[var(--ax-border)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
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
          className="min-h-[40px] sm:min-h-[34px] px-2.5 py-1 text-xs"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {dict.downloadSummary}
        </AstryxButton>
      </div>

      {/* Optional Razorpay Test UPI Escrow Funding Step */}
      <div className="p-3 sm:p-3.5 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] space-y-2.5">
        {escrowFunding ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--ax-positive-subtle)] border border-[var(--ax-border)] text-xs font-semibold text-[var(--ax-positive)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {dict.escrowFunding.fundedBadgePrefix}
                {escrowFunding.paymentId}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[11px] opacity-90">
              {formatInr(escrowAmountInr)}
            </span>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-[var(--ax-text-secondary)] leading-snug">
                {dict.escrowFunding.hintText}
              </p>
            </div>
            <AstryxButton
              variant="secondary"
              disabled={fundingLoading || submittingAction !== null}
              onClick={handleLockEscrowFunds}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 text-xs shrink-0"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {fundingLoading
                  ? dict.escrowFunding.loadingLabel
                  : dict.escrowFunding.buttonLabel}
              </span>
            </AstryxButton>
          </div>
        )}

        {fundingError && <AstryxBanner tone="danger" description={fundingError} role="alert" />}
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
                {dict.approvalReceipts.whatsappSaved} ({whatsappReceipt.receipt_id})
              </span>
              <span className="font-mono text-[11px] text-[var(--ax-text-muted)]">
                {dict.approvalReceipts.savedProofPrefix}
                {whatsappReceipt.snapshot_hash.slice(0, 10)}
              </span>
            </div>
          )}
          {payoutReceipt && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--ax-positive)]">
              <span className="font-medium">
                {dict.approvalReceipts.payoutSaved} ({payoutReceipt.receipt_id} ·{" "}
                {formatInr(payoutReceipt.net_payable_inr)})
              </span>
              <span className="font-mono text-[11px] text-[var(--ax-text-muted)]">
                {dict.approvalReceipts.savedProofPrefix}
                {payoutReceipt.snapshot_hash.slice(0, 10)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
