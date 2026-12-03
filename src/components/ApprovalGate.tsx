"use client";

import React, { useEffect, useState } from "react";
import { DealAnalysisResult } from "@/types/deal";
import { Check, Lock, MessageSquare, ShieldCheck, Unlock } from "lucide-react";
import { evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { formatInr } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxBanner, AstryxButton } from "@/design-system/astryx/primitives";
import { useToast } from "@/components/ToastProvider";

export interface ClientAuditReceipt {
  receipt_id: string;
  action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW";
  approved_at: string;
  hash_algorithm: string;
  snapshot_hash: string;
  net_payable_inr: number;
}

export interface EscrowFundingState {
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
  prefill?: { vpa?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpayCheckoutResponse) => void;
  modal?: { ondismiss?: () => void };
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
  isStepRoot?: boolean;
  sellerReadOnly?: boolean;
  submittingAction: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null;
  whatsappReceipt: ClientAuditReceipt | null;
  payoutReceipt: ClientAuditReceipt | null;
  escrowFunding: EscrowFundingState | null;
  onEscrowFunded: (funding: EscrowFundingState | null) => void;
  onApproveWhatsApp: () => void;
  onApprovePayout: () => void;
}

export const ApprovalGate = React.memo(function ApprovalGate({
  analysis,
  caseId,
  language,
  sellerReadOnly = false,
  submittingAction,
  whatsappReceipt,
  payoutReceipt,
  escrowFunding,
  onEscrowFunded,
  onApproveWhatsApp,
  onApprovePayout,
}: ApprovalGateProps) {
  const dict = getDictionary(language);
  const toast = useToast();
  const eligibility = React.useMemo(() => evaluateEscrowEligibility(analysis), [analysis]);
  const canPay = analysis.escrow_calculation.payout_unlocked && eligibility.eligible;
  const formattedNet = formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr);
  const lockReason = !canPay ? eligibility.lockReason || dict.errors.lockedFallback : null;

  const [fundingLoading, setFundingLoading] = useState(false);

  useEffect(() => {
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
          caseId,
          amountInr: escrowAmountInr,
          ...payload,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.verified) {
        toast.error(
          dict.toasts.escrowFundingFailedTitle,
          verifyData.error || dict.escrowFunding.verifyFailed
        );
        return;
      }

      const verifiedState: EscrowFundingState = {
        paymentId: String(verifyData.paymentId),
        orderId: String(verifyData.orderId),
        verifiedAt: String(verifyData.verifiedAt),
        mockMode: Boolean(verifyData.mockMode),
      };
      onEscrowFunded(verifiedState);
      toast.success(
        dict.toasts.escrowFundedTitle,
        `${formatInr(escrowAmountInr)} · Payment ID #${verifiedState.paymentId}`
      );
    } catch {
      toast.error(dict.toasts.escrowFundingFailedTitle, dict.escrowFunding.verifyFailed);
    } finally {
      setFundingLoading(false);
    }
  };

  const handleLockEscrowFunds = async () => {
    setFundingLoading(true);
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
        toast.error(
          dict.toasts.escrowFundingFailedTitle,
          orderData.error || dict.escrowFunding.orderFailed
        );
        setFundingLoading(false);
        return;
      }

      if (orderData.mockMode === true) {
        await verifyEscrowFunding({
          razorpay_order_id: orderData.orderId,
          razorpay_payment_id: `pay_demo_${Date.now().toString(36).toUpperCase()}`,
          razorpay_signature: "",
          mockMode: true,
        });
        return;
      }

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
          prefill: { vpa: "success@razorpay" },
          notes: { deal_id: analysis.deal_id, case_id: caseId },
          theme: { color: "#161615" },
          handler: (response) => {
            verifyEscrowFunding({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              mockMode: false,
            });
          },
          modal: {
            ondismiss: () => setFundingLoading(false),
          },
        });
        checkout.open();
        return;
      }

      toast.error(dict.toasts.escrowFundingFailedTitle, dict.escrowFunding.orderFailed);
      setFundingLoading(false);
    } catch {
      toast.error(dict.toasts.escrowFundingFailedTitle, dict.escrowFunding.orderFailed);
      setFundingLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Flat Approval & Escrow Card directly on canvas */}
      <section
        aria-label={dict.finalApprovalTitle}
        className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden"
      >
        <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[var(--border)]">
          <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
            {dict.finalApprovalTitle}
          </h2>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium ${
              canPay
                ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                : "bg-[var(--danger-bg)] text-[var(--danger-ink)]"
            }`}
          >
            {canPay ? (
              <Unlock className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{canPay ? dict.payoutUnlocked : dict.payoutLocked}</span>
          </span>
        </div>

        {/* Optional Test UPI Escrow Funding row */}
        <div className="px-4 py-3 border-b border-[var(--border)]">
          {escrowFunding ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium text-[var(--ok-ink)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {dict.escrowFunding.fundedBadgePrefix}
                  {escrowFunding.paymentId}
                </span>
              </span>
              <span className="font-mono tabular-nums text-[var(--ink-primary)]">
                {formatInr(escrowAmountInr)}
              </span>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
                {dict.escrowFunding.hintText}
              </p>
              <AstryxButton
                variant="secondary"
                disabled={sellerReadOnly || fundingLoading || submittingAction !== null}
                onClick={handleLockEscrowFunds}
                className="w-full sm:w-auto min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 text-xs shrink-0"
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
        </div>

        {sellerReadOnly && (
          <div
            role="status"
            data-testid="seller-escrow-lock"
            className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--warn-bg)] text-[12px] font-medium text-[var(--warn-ink)]"
          >
            Seller View &amp; Upload Mode · Only the Buyer or Deal Creator can lock or release escrow payout.
          </div>
        )}

        {/* Action buttons: both primary CTAs use --cta-bg / secondary hairline (NEVER green buttons) */}
        <div className="p-4 flex flex-col sm:flex-row gap-2.5">
          <AstryxButton
            variant="secondary"
            disabled={Boolean(whatsappReceipt) || submittingAction !== null}
            onClick={onApproveWhatsApp}
            className="flex-1 h-12"
          >
            {whatsappReceipt ? (
              <>
                <Check className="w-4 h-4 text-[var(--ok-ink)] shrink-0" aria-hidden="true" />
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
            variant="primary"
            disabled={sellerReadOnly || !canPay || Boolean(payoutReceipt) || submittingAction !== null}
            onClick={onApprovePayout}
            className="flex-1 h-12"
          >
            {payoutReceipt ? (
              <>
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">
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

        {(whatsappReceipt || payoutReceipt) && (
          <div className="px-4 py-3 border-t border-[var(--border)] space-y-1.5 text-[12px]">
            {whatsappReceipt && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--ok-ink)]">
                <span className="font-medium">
                  {dict.approvalReceipts.whatsappSaved} ({whatsappReceipt.receipt_id})
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  {dict.approvalReceipts.savedProofPrefix}
                  {whatsappReceipt.snapshot_hash.slice(0, 10)}
                </span>
              </div>
            )}
            {payoutReceipt && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--ok-ink)]">
                <span className="font-medium">
                  {dict.approvalReceipts.payoutSaved} ({payoutReceipt.receipt_id} ·{" "}
                  {formatInr(payoutReceipt.net_payable_inr)})
                </span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  {dict.approvalReceipts.savedProofPrefix}
                  {payoutReceipt.snapshot_hash.slice(0, 10)}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {lockReason && <AstryxBanner tone="danger" description={lockReason} role="status" />}
    </div>
  );
});
