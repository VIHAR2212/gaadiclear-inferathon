"use client";

import React from "react";
import { Banknote, Check, Clock, Lock, ShieldCheck, X } from "lucide-react";
import {
  buildDirectPayWaitingBannerText,
  DirectPaymentClaim,
  formatInrAmount,
} from "@/lib/rules/deal-guardrails";

export interface SellerDirectPayConfirmCardProps {
  claim: DirectPaymentClaim | null;
  fallbackAmountInr: number;
  buyerName?: string;
  vehicleModel: string;
  registrationNumber: string;
  submitting?: boolean;
  onConfirmReceived: () => void;
  onNotReceived: () => void;
  location?: "header" | "pay";
}

export const SellerDirectPayConfirmCard = React.memo(function SellerDirectPayConfirmCard({
  claim,
  fallbackAmountInr,
  buyerName,
  vehicleModel,
  registrationNumber,
  submitting = false,
  onConfirmReceived,
  onNotReceived,
  location = "header",
}: SellerDirectPayConfirmCardProps) {
  const amountInr = claim?.amountInr || fallbackAmountInr;
  const formattedAmount = formatInrAmount(amountInr);
  const cleanBuyer = (buyerName || "").trim() || claim?.initiatedByName || "Buyer";
  const initiatorLabel = claim?.initiatedByRole === "buyer" ? "Buyer" : "Broker";
  const initiatorName = claim?.initiatedByName ? ` (${claim.initiatedByName})` : "";

  return (
    <section
      role="region"
      aria-label="Confirm direct payment receipt"
      data-testid={
        location === "header"
          ? "seller-direct-pay-confirm-header"
          : "seller-direct-pay-confirm-paytab"
      }
      className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border-2 border-emerald-500/55 overflow-hidden shadow-sm"
    >
      <div className="px-4 py-3 bg-emerald-500/10 border-b border-emerald-500/25 flex items-start gap-2.5">
        <span className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300 inline-flex items-center justify-center shrink-0 mt-0.5">
          <Banknote className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-400">
            Seller Confirmation Required
          </p>
          <h2 className="text-[14.5px] font-semibold text-[var(--ink-primary)] leading-snug">
            Did you receive direct payment of{" "}
            <span className="font-mono tabular-nums text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300">
              {formattedAmount}
            </span>{" "}
            from {cleanBuyer} for {vehicleModel} ({registrationNumber})?
          </h2>
          <p className="text-[12px] text-[var(--ink-secondary)] leading-snug">
            Marked as sent by {initiatorLabel}
            {initiatorName}. Only after you confirm receipt will this vehicle be marked SOLD and the official Direct Deal Settlement Receipt generated.
          </p>
        </div>
      </div>

      <div className="px-4 py-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <button
          type="button"
          disabled={submitting}
          onClick={onConfirmReceived}
          data-testid={
            location === "header"
              ? "seller-confirm-direct-pay-header-btn"
              : "seller-confirm-direct-pay-btn"
          }
          className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[13px] font-semibold transition-colors shadow-xs"
        >
          <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          <span className="tabular-nums">
            {submitting
              ? "Confirming…"
              : `Yes, Payment Received (${formattedAmount})`}
          </span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={onNotReceived}
          data-testid={
            location === "header"
              ? "seller-reject-direct-pay-header-btn"
              : "seller-reject-direct-pay-btn"
          }
          className="sm:w-auto inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl border border-rose-500/45 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-rose-700 [html[data-ax-mode='dark']_&]:text-rose-300 text-[13px] font-semibold transition-colors whitespace-nowrap"
        >
          <X className="w-4 h-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
          <span>No, Not Received</span>
        </button>
      </div>
    </section>
  );
});

export interface BuyerDirectPayWaitingBannerProps {
  sellerName: string;
  amountInr: number;
  initiatedAt?: string;
}

export const BuyerDirectPayWaitingBanner = React.memo(function BuyerDirectPayWaitingBanner({
  sellerName,
  amountInr,
  initiatedAt,
}: BuyerDirectPayWaitingBannerProps) {
  const message = buildDirectPayWaitingBannerText(sellerName, amountInr);

  return (
    <div
      role="status"
      data-testid="direct-pay-waiting-seller-banner"
      className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-4 py-3.5 flex items-start gap-3"
    >
      <span className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-700 [html[data-ax-mode='dark']_&]:text-amber-300 inline-flex items-center justify-center shrink-0 mt-0.5">
        <Clock className="w-4 h-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-amber-800 [html[data-ax-mode='dark']_&]:text-amber-400">
          Waiting for Seller Confirmation
        </p>
        <p className="text-[13.5px] font-semibold text-amber-900 [html[data-ax-mode='dark']_&]:text-amber-200 leading-snug tabular-nums">
          {message}
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11.5px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#161616] border border-amber-500/30 font-medium">
            <Lock className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
            <span>Receipt unlocks after Seller confirms payment</span>
          </span>
          {initiatedAt && (
            <span className="font-mono text-[11px] text-[var(--ink-muted)] inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                Recorded at{" "}
                {new Date(initiatedAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                })}
              </span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
