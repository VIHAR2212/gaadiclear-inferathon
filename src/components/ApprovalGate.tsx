"use client";

import React, { useEffect, useState } from "react";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import {
  AlertTriangle,
  Banknote,
  Check,
  CreditCard,
  FileText,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { formatInr } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxBanner, AstryxButton } from "@/design-system/astryx/primitives";
import { useToast } from "@/components/ToastProvider";
import {
  normalizeReceiptEmail,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { evaluateDealClearance } from "@/lib/security/document-firewall";
import type {
  ActiveDealRole,
  EscrowPaymentStatus,
  VerifiedDocsSnapshot,
} from "@/lib/cases/custom-cases";
import { computeNetEscrowPayable } from "@/lib/escrow/razorpay";
import { EscrowUpiQrPanel } from "@/components/EscrowUpiQrPanel";
import type {
  DealPartyReadiness,
  DirectPaymentClaim,
  DirectPaymentStatus,
} from "@/lib/rules/deal-guardrails";
import { WaitingForPartiesCard } from "@/components/WaitingForPartiesCard";
import {
  BuyerDirectPayWaitingBanner,
  SellerDirectPayConfirmCard,
} from "@/components/SellerDirectPayConfirmCard";

/** Plain names for the checks that still block payment. */
const PLAIN_CHECK_NAMES: Record<string, string> = {
  "Chassis & RC": "RC card",
  "Loan NOC": "Bank loan NOC",
  "Fines & UPI": "Traffic fines",
  "Vehicle Insurance": "Insurance",
  "PUC Certificate": "PUC",
};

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
  gatewayAmountInr?: number;
  fullDealBalanceInr?: number;
  escrowLockedAmount?: number;
  escrowStatus?: EscrowPaymentStatus;
  cappedForTestUpi?: boolean;
  /** Server-signed proof that funds are held; required for an escrow (not direct) release. */
  fundingToken?: string;
}

export interface DealPartyEmails {
  sellerEmail: string;
  buyerEmail: string;
  brokerEmail: string;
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
  prefill?: { vpa?: string; email?: string };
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
  artifacts?: readonly IncomingArtifact[];
  verifiedDocs?: VerifiedDocsSnapshot | null;
  isCustomCase?: boolean;
  clarificationState?: {
    clarificationResolved?: boolean;
    upiConfirmed?: boolean;
    selectedChallanSplit?: "50_50" | "100_seller" | "0_buyer";
  } | null;
  dealStateToken?: string | null;
  authUserId?: string | null;
  authAccessToken?: string | null;
  actorRole?: ActiveDealRole;
  caseId: string;
  sellerName: string;
  buyerName: string;
  brokerName?: string;
  shareCode?: string | null;
  isSold?: boolean;
  soldAt?: string | null;
  partyEmails: DealPartyEmails;
  onSavePartyEmails: (emails: DealPartyEmails) => void;
  language: UiLanguage;
  isStepRoot?: boolean;
  sellerReadOnly?: boolean;
  submittingAction: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null;
  whatsappReceipt: ClientAuditReceipt | null;
  payoutReceipt: ClientAuditReceipt | null;
  escrowFunding: EscrowFundingState | null;
  escrowOfficialReceipt: OfficialReceiptRecord | null;
  payoutOfficialReceipt: OfficialReceiptRecord | null;
  onEscrowFunded: (
    funding: EscrowFundingState | null,
    receipt?: OfficialReceiptRecord | null
  ) => void;
  onCancelAndRefundEscrow?: () => void;
  onViewReceipt: (receipt: OfficialReceiptRecord) => void;
  onJumpToReceipt?: () => void;
  onApproveWhatsApp: () => void;
  onReleaseEscrowToSeller: () => void;
  onApprovePayout: () => void;
  hasBothParties?: boolean;
  partyReadiness?: DealPartyReadiness;
  canAssignPartyEmail?: boolean;
  assigningPartyEmail?: boolean;
  onAssignPartyEmail?: (role: "buyer" | "seller", email: string) => Promise<boolean> | boolean | void;
  directPaymentStatus?: DirectPaymentStatus;
  directPaymentClaim?: DirectPaymentClaim | null;
  directPaySubmitting?: boolean;
  onInitiateDirectPay?: () => void;
  onSellerConfirmDirectPay?: () => void;
  onSellerRejectDirectPay?: () => void;
}

export const ApprovalGate = React.memo(function ApprovalGate({
  analysis,
  artifacts = [],
  verifiedDocs = null,
  isCustomCase = false,
  clarificationState = null,
  dealStateToken = null,
  authUserId = null,
  authAccessToken = null,
  actorRole = "broker",
  caseId,
  sellerName,
  buyerName,
  brokerName,
  shareCode,
  isSold = false,
  partyEmails,
  onSavePartyEmails,
  language,
  sellerReadOnly = false,
  submittingAction,
  whatsappReceipt,
  payoutReceipt,
  escrowFunding,
  escrowOfficialReceipt,
  payoutOfficialReceipt,
  onEscrowFunded,
  onCancelAndRefundEscrow,
  onViewReceipt,
  onJumpToReceipt,
  onApproveWhatsApp,
  onReleaseEscrowToSeller,
  onApprovePayout,
  hasBothParties = true,
  partyReadiness,
  canAssignPartyEmail = false,
  assigningPartyEmail = false,
  onAssignPartyEmail,
  directPaymentStatus = "READY",
  directPaymentClaim = null,
  directPaySubmitting = false,
  onInitiateDirectPay,
  onSellerConfirmDirectPay,
  onSellerRejectDirectPay,
}: ApprovalGateProps) {
  const dict = getDictionary(language);
  const toast = useToast();
  const eligibility = React.useMemo(() => evaluateEscrowEligibility(analysis), [analysis]);
  const clearance = React.useMemo(
    () =>
      evaluateDealClearance({
        analysis,
        artifacts,
        dealStatus: isSold ? "SOLD" : "OPEN",
        isCustomCase,
        clarificationState,
        verifiedDocs,
      }),
    [analysis, artifacts, clarificationState, isCustomCase, isSold, verifiedDocs]
  );
  const isRoleBlocked = sellerReadOnly || actorRole === "seller";
  const isPendingSellerConfirm =
    !isSold && directPaymentStatus === "PENDING_SELLER_CONFIRMATION";
  const canPay =
    hasBothParties &&
    !isRoleBlocked &&
    clearance.isDealFullyCleared &&
    analysis.escrow_calculation.payout_unlocked &&
    eligibility.eligible;
  const agreedPriceInr = Math.max(
    0,
    Math.round(Number(analysis.extracted_records.agreed_price_inr || 0))
  );
  const tokenPaidInr = Math.max(
    0,
    Math.round(Number(analysis.extracted_records.token_paid_upi_inr || 0))
  );
  const finesInr = Math.max(
    0,
    Math.round(Number(analysis.escrow_calculation.deductions_inr || 0))
  );
  const { netEscrowPayable } = computeNetEscrowPayable({
    dealPrice: agreedPriceInr,
    tokenPaid: tokenPaidInr,
    fines: finesInr,
  });
  const escrowAmountInr =
    netEscrowPayable > 0
      ? netEscrowPayable
      : analysis.escrow_calculation.net_payable_on_clearance_inr >= 100
      ? analysis.escrow_calculation.net_payable_on_clearance_inr
      : agreedPriceInr;
  const formattedNet = formatInr(escrowAmountInr);
  const activeEscrowHold =
    escrowFunding && escrowFunding.escrowStatus !== "REFUNDED_TO_BUYER" ? escrowFunding : null;
  const lockedEscrowDisplayInr =
    activeEscrowHold?.escrowLockedAmount ??
    activeEscrowHold?.fullDealBalanceInr ??
    escrowAmountInr;
  const lockReason =
    !canPay && !isSold
      ? clearance.lockBannerText || eligibility.lockReason || dict.errors.lockedFallback
      : null;

  const [fundingLoading, setFundingLoading] = useState(false);
  const [editingEmails, setEditingEmails] = useState(false);
  const [sellerEmailDraft, setSellerEmailDraft] = useState(partyEmails.sellerEmail);
  const [buyerEmailDraft, setBuyerEmailDraft] = useState(partyEmails.buyerEmail);
  const [brokerEmailDraft, setBrokerEmailDraft] = useState(partyEmails.brokerEmail);

  useEffect(() => {
    setFundingLoading(false);
  }, [analysis.deal_id]);

  useEffect(() => {
    setSellerEmailDraft(partyEmails.sellerEmail);
    setBuyerEmailDraft(partyEmails.buyerEmail);
    setBrokerEmailDraft(partyEmails.brokerEmail);
  }, [partyEmails.sellerEmail, partyEmails.buyerEmail, partyEmails.brokerEmail]);

  const handleSaveEmailsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: DealPartyEmails = {
      sellerEmail: normalizeReceiptEmail(sellerEmailDraft),
      buyerEmail: normalizeReceiptEmail(buyerEmailDraft),
      brokerEmail: normalizeReceiptEmail(brokerEmailDraft),
    };
    onSavePartyEmails(cleaned);
    setEditingEmails(false);
    toast.success(
      "Receipt emails updated",
      "Payment receipts will automatically notify the saved deal parties."
    );
  };

  const verifyEscrowFunding = async (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    mockMode: boolean;
    gatewayAmountInr: number;
    fullDealBalanceInr: number;
    cappedForTestUpi: boolean;
  }) => {
    try {
      const verifyHeaders: HeadersInit = { "Content-Type": "application/json" };
      if (authAccessToken) {
        verifyHeaders.Authorization = `Bearer ${authAccessToken}`;
      }
      const verifyRes = await fetch("/api/escrow/verify", {
        method: "POST",
        headers: verifyHeaders,
        body: JSON.stringify({
          dealId: analysis.deal_id,
          caseId,
          actorRole,
          ...(authUserId ? { userId: authUserId } : {}),
          ...(dealStateToken ? { dealStateToken } : {}),
          razorpay_order_id: payload.razorpay_order_id,
          razorpay_payment_id: payload.razorpay_payment_id,
          razorpay_signature: payload.razorpay_signature,
          mockMode: payload.mockMode,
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

      const lockedAmount =
        typeof verifyData.escrowLockedAmount === "number" && verifyData.escrowLockedAmount > 0
          ? verifyData.escrowLockedAmount
          : typeof verifyData.fullDealBalanceInr === "number" && verifyData.fullDealBalanceInr > 0
          ? verifyData.fullDealBalanceInr
          : payload.fullDealBalanceInr;

      const verifiedState: EscrowFundingState = {
        paymentId: String(verifyData.paymentId),
        orderId: String(verifyData.orderId),
        verifiedAt: String(verifyData.verifiedAt),
        mockMode: Boolean(verifyData.mockMode),
        gatewayAmountInr:
          typeof verifyData.amountInr === "number" ? verifyData.amountInr : payload.gatewayAmountInr,
        fullDealBalanceInr: lockedAmount,
        escrowLockedAmount: lockedAmount,
        escrowStatus: "HELD_IN_ESCROW",
        cappedForTestUpi: payload.cappedForTestUpi,
        ...(typeof verifyData.fundingToken === "string"
          ? { fundingToken: verifyData.fundingToken }
          : {}),
      };

      // Stage 1 Automated Multi-Party Receipt (BUYER_TO_ESCROW -> Seller & Broker, CC Buyer)
      let issuedReceipt: OfficialReceiptRecord | null = null;
      try {
        const rcptHeaders: HeadersInit = { "Content-Type": "application/json" };
        if (authAccessToken) {
          rcptHeaders.Authorization = `Bearer ${authAccessToken}`;
        }
        const rcptRes = await fetch("/api/receipts/send", {
          method: "POST",
          headers: rcptHeaders,
          body: JSON.stringify({
            receiptToken: verifyData.receiptToken,
            ...(authUserId ? { userId: authUserId } : {}),
            sellerEmail: partyEmails.sellerEmail,
            buyerEmail: partyEmails.buyerEmail,
            brokerEmail: partyEmails.brokerEmail,
          }),
        });
        const rcptData = await rcptRes.json();
        if (rcptRes.ok && rcptData?.ok && rcptData.receipt) {
          issuedReceipt = rcptData.receipt as OfficialReceiptRecord;
        }
      } catch {
        // Keep escrow verification successful even if receipt route is offline
      }

      onEscrowFunded(verifiedState, issuedReceipt);
      if (issuedReceipt) {
        onViewReceipt(issuedReceipt);
      }

      toast.success(
        "Funds Locked Safely in Escrow",
        `${formatInr(lockedAmount)} held in escrow · Auto-releases to Seller upon 5/5 verified checks · Ref #${verifiedState.paymentId}`
      );
    } catch {
      toast.error(dict.toasts.escrowFundingFailedTitle, dict.escrowFunding.verifyFailed);
    } finally {
      setFundingLoading(false);
    }
  };

  const handleLockEscrowFunds = async () => {
    if (!hasBothParties) {
      toast.error(
        "Waiting for Buyer & Seller",
        "Both Buyer and Seller must join the Deal Room before locking funds in escrow."
      );
      return;
    }
    if (isRoleBlocked || isSold) {
      toast.error(
        "Escrow Lock Restricted",
        isSold
          ? "This deal is already marked SOLD."
          : "Only the Buyer or Broker can lock funds in escrow."
      );
      return;
    }
    if (escrowAmountInr <= 0) {
      toast.error(
        "Invalid Escrow Amount",
        "Net balance payable must be greater than ₹0 to lock funds in escrow."
      );
      return;
    }
    setFundingLoading(true);
    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (authAccessToken) {
        headers.Authorization = `Bearer ${authAccessToken}`;
      }
      const orderRes = await fetch("/api/escrow/order", {
        method: "POST",
        headers,
        body: JSON.stringify({
          dealId: analysis.deal_id,
          caseId,
          amountInr: escrowAmountInr,
          mode: "escrow_hold",
          actorRole,
          ...(authUserId ? { userId: authUserId } : {}),
          ...(dealStateToken ? { dealStateToken } : {}),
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

      const gatewayAmountInr =
        typeof orderData.gatewayAmountInr === "number" && orderData.gatewayAmountInr > 0
          ? orderData.gatewayAmountInr
          : Math.round(Number(orderData.amountPaise || 0) / 100) || escrowAmountInr;
      const fullDealBalanceInr =
        typeof orderData.fullDealBalanceInr === "number" && orderData.fullDealBalanceInr > 0
          ? orderData.fullDealBalanceInr
          : escrowAmountInr;
      const cappedForTestUpi = Boolean(orderData.cappedForTestUpi);

      if (orderData.mockMode === true) {
        await verifyEscrowFunding({
          razorpay_order_id: orderData.orderId,
          razorpay_payment_id: `pay_demo_${Date.now().toString(36).toUpperCase()}`,
          razorpay_signature: "",
          mockMode: true,
          gatewayAmountInr,
          fullDealBalanceInr,
          cappedForTestUpi,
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
          amount: Number(orderData.amount ?? orderData.amountPaise),
          currency: orderData.currency || "INR",
          name: "GaadiClear Escrow",
          description: `Full Escrow Hold (${formatInr(fullDealBalanceInr)}) · ${analysis.vehicle_match.registration_number}`,
          order_id: orderData.orderId,
          prefill: {
            vpa: "success@razorpay",
            ...(partyEmails.buyerEmail ? { email: partyEmails.buyerEmail } : {}),
          },
          notes: {
            deal_id: analysis.deal_id,
            case_id: caseId,
            full_deal_balance_inr: String(fullDealBalanceInr),
          },
          theme: { color: "#121212" },
          handler: (response) => {
            verifyEscrowFunding({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              mockMode: false,
              gatewayAmountInr,
              fullDealBalanceInr,
              cappedForTestUpi,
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

  const configuredEmailsCount = [
    partyEmails.sellerEmail,
    partyEmails.buyerEmail,
    partyEmails.brokerEmail,
  ].filter(Boolean).length;

  if (!hasBothParties && partyReadiness) {
    return (
      <div className="space-y-3" data-testid="payment-gated-waiting-parties">
        <WaitingForPartiesCard
          readiness={partyReadiness}
          shareCode={shareCode}
          canAssignEmail={canAssignPartyEmail}
          assigning={assigningPartyEmail}
          onAssignEmail={onAssignPartyEmail}
          variant="tab"
          tabLabel="Payment, Escrow, and Direct Pay"
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Flat Approval & Escrow Card directly on canvas */}
      <section
        aria-label={dict.finalApprovalTitle}
        className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] overflow-hidden"
      >
        <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[var(--border)]">
          <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
            {dict.finalApprovalTitle}
          </h2>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium ${
              isSold
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 font-semibold"
                : isPendingSellerConfirm
                ? "bg-amber-500/15 text-amber-700 [html[data-ax-mode='dark']_&]:text-amber-300 border border-amber-500/35 font-semibold"
                : activeEscrowHold
                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 font-semibold"
                : canPay
                ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                : "bg-[var(--danger-bg)] text-[var(--danger-ink)]"
            }`}
          >
            {isSold || activeEscrowHold ? (
              <ShieldCheck className="w-3 h-3 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            ) : canPay ? (
              <Unlock className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isSold
                ? "SOLD · Settled"
                : isPendingSellerConfirm
                ? "Pending Seller Confirmation"
                : activeEscrowHold
                ? "HELD IN ESCROW"
                : canPay
                ? dict.payoutUnlocked
                : "Direct Payout Locked"}
            </span>
          </span>
        </div>

        {isSold ? (
          <div className="p-4 space-y-3" data-testid="payment-settled-sold-box">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-400">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Deal done · {formattedNet} paid</span>
                </p>
                <p className="text-[12px] text-[var(--ink-secondary)]">
                  Your receipt is ready to download or share.
                </p>
              </div>
              <button
                type="button"
                data-testid="payment-settled-view-receipt-btn"
                onClick={() => {
                  if (onJumpToReceipt) {
                    onJumpToReceipt();
                  } else if (payoutOfficialReceipt) {
                    onViewReceipt(payoutOfficialReceipt);
                  } else if (escrowOfficialReceipt) {
                    onViewReceipt(escrowOfficialReceipt);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span>View Receipt</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Two-Step Direct Payment Confirmation Banner (Seller sees confirm/reject; Buyer/Broker sees waiting banner) */}
            {isPendingSellerConfirm && (
              <div className="px-4 py-3.5 border-b border-[var(--border)]">
                {isRoleBlocked && onSellerConfirmDirectPay && onSellerRejectDirectPay ? (
                  <SellerDirectPayConfirmCard
                    claim={directPaymentClaim}
                    fallbackAmountInr={escrowAmountInr}
                    buyerName={buyerName}
                    vehicleModel={analysis.vehicle_match.model_name}
                    registrationNumber={analysis.vehicle_match.registration_number}
                    submitting={directPaySubmitting}
                    onConfirmReceived={onSellerConfirmDirectPay}
                    onNotReceived={onSellerRejectDirectPay}
                    location="pay"
                  />
                ) : (
                  <BuyerDirectPayWaitingBanner
                    sellerName={sellerName}
                    amountInr={directPaymentClaim?.amountInr || escrowAmountInr}
                    initiatedAt={directPaymentClaim?.initiatedAt}
                  />
                )}
              </div>
            )}

            {/* Zero-Trust 5-Check Checklist Banner (applies to Direct Payout; Escrow Lock stays open) */}
            {!canPay && !isRoleBlocked && clearance.missingCheckNames.length > 0 && (
              <div
                role="status"
                data-testid="payment-locked-checklist-banner"
                className="px-4 py-3 border-b border-amber-500/30 bg-amber-500/10 space-y-2"
              >
                <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-amber-800 [html[data-ax-mode='dark']_&]:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Direct payout requires 5/5 verified checks — you can still lock funds safely in Escrow now:
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {clearance.missingCheckNames.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-[11px] font-medium text-rose-700 [html[data-ax-mode='dark']_&]:text-rose-300"
                    >
                      <Lock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      <span>{PLAIN_CHECK_NAMES[item] ?? item}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* STAGE 1 — Escrow-First Advance Hold (Allowed BEFORE Documents Are Verified; hidden for Seller) */}
            {!isRoleBlocked && (
            <div className="px-4 py-3.5 border-b border-[var(--border)] space-y-3">
              {activeEscrowHold ? (
                <div
                  role="status"
                  data-testid="escrow-funded-banner"
                  className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-400">
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        {formatInr(lockedEscrowDisplayInr)} Locked Safely in Escrow · Auto-releases to Seller upon 5/5 verified checks
                      </span>
                    </p>
                    <p className="text-[11.5px] font-mono text-[var(--ink-secondary)]">
                      Status: HELD_IN_ESCROW · Ref #{activeEscrowHold.paymentId} · Order{" "}
                      {activeEscrowHold.orderId}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {escrowOfficialReceipt && (
                      <button
                        type="button"
                        onClick={() => onViewReceipt(escrowOfficialReceipt)}
                        data-testid="view-escrow-receipt-btn"
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300 hover:bg-emerald-500/25 text-[12px] font-medium transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View Receipt</span>
                      </button>
                    )}
                    {!canPay && !isRoleBlocked && onCancelAndRefundEscrow && (
                      <button
                        type="button"
                        onClick={onCancelAndRefundEscrow}
                        data-testid="cancel-refund-escrow-btn"
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-rose-500/40 bg-rose-500/15 text-rose-700 [html[data-ax-mode='dark']_&]:text-rose-300 hover:bg-rose-500/25 text-[12px] font-medium transition-colors"
                      >
                        <span>Cancel &amp; Refund Buyer</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Itemized Escrow Balance Breakdown (Full Net Balance Payable, NOT Token) */}
                  <div
                    data-testid="escrow-amount-breakdown"
                    className="rounded-xl bg-[var(--bg-subtle)]/70 [html[data-ax-mode='dark']_&]:bg-[#0A0A0A] border border-[var(--border)] px-3.5 py-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
                      <span>Agreed Deal Price</span>
                      <span className="font-mono tabular-nums font-medium text-[var(--ink-primary)]">
                        {formatInr(agreedPriceInr)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
                      <span>Less Token Paid</span>
                      <span className="font-mono tabular-nums font-medium text-[var(--ink-secondary)]">
                        -{formatInr(tokenPaidInr)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
                      <span>Less Traffic Fines</span>
                      <span className="font-mono tabular-nums font-medium text-[var(--ink-secondary)]">
                        -{formatInr(finesInr)}
                      </span>
                    </div>
                    <div className="pt-1.5 mt-1 border-t border-[var(--border)] flex items-center justify-between text-[13px] font-semibold text-[var(--ink-primary)]">
                      <span>Total Amount Locking in Escrow</span>
                      <span
                        data-testid="escrow-net-payable-value"
                        className="font-mono tabular-nums text-[var(--accent)]"
                      >
                        {formatInr(escrowAmountInr)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[12.5px] font-semibold text-[var(--ink-primary)] leading-snug">
                        Escrow Advance Hold (Lock Full Balance Now)
                      </p>
                      <p
                        data-testid="escrow-full-balance-caption"
                        className="text-[11.5px] text-[var(--ink-muted)] leading-snug"
                      >
                        {canPay
                          ? "All 5 checks are green. Funds locked in escrow can release to Seller right away."
                          : "Allowed before documents are verified. Money stays safely held in Escrow and auto-releases to Seller only after 5/5 checks pass."}
                      </p>
                    </div>
                    <AstryxButton
                      variant="primary"
                      disabled={
                        isRoleBlocked ||
                        isPendingSellerConfirm ||
                        escrowAmountInr <= 0 ||
                        fundingLoading ||
                        submittingAction !== null
                      }
                      onClick={handleLockEscrowFunds}
                      data-testid="lock-escrow-funds-btn"
                      className="w-full sm:w-auto min-h-[42px] sm:min-h-[38px] px-4 py-2 text-xs shrink-0"
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        {fundingLoading
                          ? dict.escrowFunding.loadingLabel
                          : `Lock ${formatInr(escrowAmountInr)} in Escrow`}
                      </span>
                    </AstryxButton>
                  </div>

                  {!isRoleBlocked && !isPendingSellerConfirm && (
                    <EscrowUpiQrPanel
                      escrowAmountInr={escrowAmountInr}
                      dealId={analysis.deal_id}
                      registrationNumber={analysis.vehicle_match.registration_number}
                      vehicleModel={analysis.vehicle_match.model_name}
                      canPay={true}
                      isRoleBlocked={isRoleBlocked}
                      lockReason={null}
                    />
                  )}
                </>
              )}
            </div>
            )}

            {/* STAGE 2 — Release Escrow to Seller (Visible once Escrow is funded AND all 5 checks pass) */}
            {activeEscrowHold && canPay && !payoutReceipt && !sellerReadOnly && (
              <div className="px-4 py-3 border-b border-[var(--border)] bg-emerald-500/5">
                <button
                  type="button"
                  disabled={submittingAction !== null}
                  onClick={onReleaseEscrowToSeller}
                  data-testid="release-escrow-to-seller-btn"
                  className="w-full h-12 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Unlock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {submittingAction === "RELEASE_ESCROW"
                      ? dict.processingPayout
                      : `Release ${formattedNet} to Seller`}
                  </span>
                </button>
                <p className="mt-1.5 text-[11px] text-center text-[var(--ink-muted)]">
                  All 5 checks are verified. Releasing marks the vehicle SOLD and generates the official UTR receipt.
                </p>
              </div>
            )}

            {sellerReadOnly && !isPendingSellerConfirm && (
              <div
                role="status"
                data-testid="seller-escrow-lock"
                className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--warn-bg)] text-[12px] font-medium text-[var(--warn-ink)]"
              >
                Only the buyer can pay or release the money.
              </div>
            )}

            {/* STAGE 3 — Approve WhatsApp + Two-Step Paid Directly to Seller (Locked until 5/5 checks pass; hidden for Seller) */}
            {!isRoleBlocked && (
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

              {!activeEscrowHold && (
                <AstryxButton
                  variant="secondary"
                  disabled={
                    isRoleBlocked ||
                    !canPay ||
                    isPendingSellerConfirm ||
                    Boolean(payoutReceipt) ||
                    submittingAction !== null ||
                    directPaySubmitting
                  }
                  onClick={onInitiateDirectPay ?? onApprovePayout}
                  data-testid="direct-pay-payout-btn"
                  title={
                    isPendingSellerConfirm
                      ? "Waiting for Seller to confirm receipt"
                      : !canPay
                      ? "Verify all 5 checks first before marking direct payment"
                      : "Marks direct payment and asks Seller to confirm receipt before marking SOLD"
                  }
                  className="flex-1 h-12"
                >
                  {payoutReceipt ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="font-mono tabular-nums">
                        {dict.paidPrefix} {formattedNet}
                      </span>
                    </>
                  ) : isPendingSellerConfirm ? (
                    <>
                      <ShieldCheck className="w-4 h-4 shrink-0 text-amber-500" aria-hidden="true" />
                      <span className="tabular-nums">Waiting for Seller Confirmation…</span>
                    </>
                  ) : (
                    <>
                      {canPay ? (
                        <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="tabular-nums">
                        {directPaySubmitting || submittingAction === "RELEASE_ESCROW"
                          ? "Marking Direct Payment…"
                          : canPay
                          ? "Paid Directly to Seller"
                          : "Paid Directly to Seller (Verify 5/5 checks first)"}
                      </span>
                    </>
                  )}
                </AstryxButton>
              )}
            </div>
            )}
          </>
        )}

        {/* Compact Receipt Emails (Seller / Buyer / Broker) strip */}
        <div
          data-testid="receipt-emails-strip"
          className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--bg-subtle)]/55 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <Mail className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[var(--ink-primary)]">
                Email receipt to:
              </span>
              {configuredEmailsCount === 0 ? (
                <span className="text-[var(--ink-muted)]">
                  No emails added (optional)
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {partyEmails.sellerEmail && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border)] font-mono text-[11px] text-[var(--ink-secondary)]">
                      Seller: {partyEmails.sellerEmail}
                    </span>
                  )}
                  {partyEmails.buyerEmail && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border)] font-mono text-[11px] text-[var(--ink-secondary)]">
                      Buyer: {partyEmails.buyerEmail}
                    </span>
                  )}
                  {partyEmails.brokerEmail && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border)] font-mono text-[11px] text-[var(--ink-secondary)]">
                      Broker: {partyEmails.brokerEmail}
                    </span>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setEditingEmails((prev) => !prev)}
              data-testid="toggle-receipt-emails-btn"
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-surface)] text-[11.5px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors shrink-0"
            >
              <Pencil className="w-3 h-3" aria-hidden="true" />
              <span>{editingEmails ? "Cancel" : configuredEmailsCount > 0 ? "Edit Emails" : "Add Emails"}</span>
            </button>
          </div>

          {editingEmails && (
            <form onSubmit={handleSaveEmailsSubmit} className="pt-1 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="pay-seller-email"
                    className="block text-[10.5px] font-medium text-[var(--ink-muted)] mb-1"
                  >
                    Seller Email
                  </label>
                  <input
                    id="pay-seller-email"
                    type="email"
                    value={sellerEmailDraft}
                    onChange={(e) => setSellerEmailDraft(e.target.value)}
                    placeholder="seller@domain.com"
                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-buyer-email"
                    className="block text-[10.5px] font-medium text-[var(--ink-muted)] mb-1"
                  >
                    Buyer Email
                  </label>
                  <input
                    id="pay-buyer-email"
                    type="email"
                    value={buyerEmailDraft}
                    onChange={(e) => setBuyerEmailDraft(e.target.value)}
                    placeholder="buyer@domain.com"
                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-broker-email"
                    className="block text-[10.5px] font-medium text-[var(--ink-muted)] mb-1"
                  >
                    Broker Email
                  </label>
                  <input
                    id="pay-broker-email"
                    type="email"
                    value={brokerEmailDraft}
                    onChange={(e) => setBrokerEmailDraft(e.target.value)}
                    placeholder="broker@domain.com"
                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  data-testid="save-receipt-emails-btn"
                  className="h-7 px-3 rounded-md bg-[#C84B11] hover:bg-[#D95516] text-white text-[11.5px] font-medium transition-colors"
                >
                  Save Receipt Emails
                </button>
              </div>
            </form>
          )}
        </div>

        {(whatsappReceipt || payoutReceipt) && (
          <div className="px-4 py-3 border-t border-[var(--border)] space-y-2 text-[12px]">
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
                <div className="space-y-0.5">
                  <span className="font-medium block">
                    {dict.approvalReceipts.payoutSaved} ({payoutReceipt.receipt_id} ·{" "}
                    {formatInr(payoutReceipt.net_payable_inr)})
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    {dict.approvalReceipts.savedProofPrefix}
                    {payoutReceipt.snapshot_hash.slice(0, 10)}
                  </span>
                </div>
                {payoutOfficialReceipt && (
                  <button
                    type="button"
                    onClick={() => onViewReceipt(payoutOfficialReceipt)}
                    data-testid="view-payout-receipt-btn"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 text-[12px] font-medium transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>View Receipt</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {lockReason && !(!canPay && clearance.missingCheckNames.length > 0) && !isSold && (
        <AstryxBanner tone="danger" description={lockReason} role="status" />
      )}
    </div>
  );
});
