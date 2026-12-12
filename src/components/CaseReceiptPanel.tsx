"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileDown,
  Lock,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { DealAnalysisResult } from "@/types/deal";
import {
  buildReceiptPlainText,
  formatReceiptInr,
  getFlowTypeMeta,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { formatInrInWords } from "@/lib/receipts/inr-words";
import { downloadReceiptPng } from "@/lib/receipts/receipt-canvas";
import { downloadOfficialReceiptPdf } from "@/lib/pdf/official-receipt-pdf";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { CarBrandLogo } from "@/components/CarBrandLogo";
import { detectCarBrand } from "@/lib/vehicles/car-brands";
import { useToast } from "@/components/ToastProvider";

interface CaseReceiptPanelProps {
  analysis: DealAnalysisResult;
  receipts: readonly OfficialReceiptRecord[];
  sellerName: string;
  buyerName: string;
  brokerLabel: string;
  shareCode?: string | null;
  isSold: boolean;
  soldAt?: string | null;
  pendingSellerConfirmation?: boolean;
}

export function CaseReceiptPanel({
  analysis,
  receipts,
  sellerName,
  buyerName,
  brokerLabel,
  shareCode,
  isSold,
  soldAt,
  pendingSellerConfirmation = false,
}: CaseReceiptPanelProps) {
  const toast = useToast();
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const sortedReceipts = useMemo(() => {
    return [...receipts].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [receipts]);

  const activeReceipt = useMemo<OfficialReceiptRecord | null>(() => {
    if (sortedReceipts.length === 0) return null;
    if (selectedReceiptId) {
      const found = sortedReceipts.find((r) => r.receiptId === selectedReceiptId);
      if (found) return found;
    }
    return sortedReceipts[0];
  }, [selectedReceiptId, sortedReceipts]);

  const agreedPrice =
    activeReceipt?.agreedPriceInr ?? analysis.extracted_records.agreed_price_inr;
  const tokenPaid =
    activeReceipt?.tokenPaidInr ?? analysis.extracted_records.token_paid_upi_inr;
  const challanFines =
    activeReceipt?.challanFinesInr ?? analysis.escrow_calculation.deductions_inr;
  const netBalance =
    activeReceipt?.fullDealBalanceInr ??
    analysis.escrow_calculation.net_payable_on_clearance_inr;

  const hyp = analysis.extracted_records.hypothecation;
  const hypothecationStatusLabel = hyp.active_on_rc
    ? hyp.form_35_noc_verified
      ? `${hyp.financier || "Bank"} Hypothecation Cleared · Form 35 NOC Verified`
      : `${hyp.financier || "Bank"} Hypothecation Active · Form 35 NOC Pending`
    : "No Active Hypothecation on RC · Clear Title";

  if (!activeReceipt) {
    return (
      <section
        data-testid="case-receipt-empty"
        className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#161614] border border-[var(--border)] overflow-hidden"
      >
        <div className="bg-[#181816] border-b border-white/10 px-4 py-3 flex items-center justify-between gap-2 relative">
          <span
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-[2.5px] bg-[#C84B11]"
          />
          <img
            src="/brand/gaadiclear-logo-dark.png"
            alt="GaadiClear"
            className="h-7 w-auto object-contain"
          />
          <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#A8A59C]">
            Official Escrow Receipt
          </span>
        </div>

        <div className="px-5 py-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] flex items-center justify-center mx-auto">
            {pendingSellerConfirmation ? (
              <Lock className="w-5 h-5 text-amber-500" aria-hidden="true" />
            ) : (
              <Receipt className="w-5 h-5 text-[var(--ink-muted)]" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
              {pendingSellerConfirmation
                ? "Receipt unlocks after Seller confirms payment"
                : "No receipt yet"}
            </h3>
            <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
              {pendingSellerConfirmation
                ? `Waiting for Seller (${sellerName}) to confirm receiving direct payment before generating the official Direct Deal Settlement Receipt.`
                : "Your receipt will show here after the payment is made."}
            </p>
          </div>
          <div className="inline-flex flex-wrap items-center justify-center gap-2 pt-1 text-[11.5px] text-[var(--ink-muted)] font-mono">
            <span className="px-2.5 py-1 rounded-md bg-[var(--bg-subtle)] border border-[var(--border)]">
              {formatIndianPlate(analysis.vehicle_match.registration_number)}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[var(--bg-subtle)] border border-[var(--border)]">
              To pay: {formatReceiptInr(netBalance)}
            </span>
          </div>
        </div>
      </section>
    );
  }

  const meta = getFlowTypeMeta(activeReceipt.flowType);
  const formattedPlate = formatIndianPlate(activeReceipt.regNumber);
  const brand = detectCarBrand(activeReceipt.carModel);
  const isEscrowHold = activeReceipt.flowType === "BUYER_TO_ESCROW";
  const showSoldStamp = Boolean(isSold || activeReceipt.dealSold || !isEscrowHold);
  const amountWords = formatInrInWords(activeReceipt.amountInr);

  const enrichedReceipt: OfficialReceiptRecord = {
    ...activeReceipt,
    agreedPriceInr: agreedPrice,
    tokenPaidInr: tokenPaid,
    challanFinesInr: challanFines,
    sellerName: activeReceipt.sellerName || sellerName,
    buyerName: activeReceipt.buyerName || buyerName,
    brokerName: activeReceipt.brokerName || "GaadiClear Escrow Desk",
    brokerEmail: activeReceipt.brokerEmail || brokerLabel,
    shareCode: activeReceipt.shareCode || shareCode || undefined,
    dealSold: showSoldStamp,
  };

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const ok = await downloadReceiptPng(enrichedReceipt);
      if (ok) {
        toast.success("Receipt PNG Downloaded", `${activeReceipt.receiptId}.png`);
      } else {
        toast.error("PNG Export Failed", "Browser canvas export is unavailable.");
      }
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const result = await downloadOfficialReceiptPdf(enrichedReceipt, {
        hypothecationStatus: hypothecationStatusLabel,
      });
      toast.success("Official Receipt PDF Downloaded", result.filename);
    } catch {
      toast.error("PDF Export Failed", "Unable to generate official receipt PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptPlainText(enrichedReceipt));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast.success("Receipt Copied", "Official receipt summary copied to clipboard.");
    } catch {
      toast.error("Copy Failed", "Clipboard permission denied.");
    }
  };

  return (
    <section
      data-testid="case-receipt-panel"
      aria-label="Official Payment & Escrow Receipt"
      className="space-y-3"
    >
      {/* Multi-receipt selector when both Escrow Hold and Final Release receipts exist */}
      {sortedReceipts.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {sortedReceipts.map((rcpt) => {
            const rcptMeta = getFlowTypeMeta(rcpt.flowType);
            const active = rcpt.receiptId === activeReceipt.receiptId;
            return (
              <button
                key={rcpt.receiptId}
                type="button"
                onClick={() => setSelectedReceiptId(rcpt.receiptId)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--ink-primary)] border-[var(--accent)]"
                    : "bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:border-[var(--border-strong)]"
                }`}
              >
                {rcptMeta.badgeLabel} · {formatReceiptInr(rcpt.amountInr)}
              </button>
            );
          })}
        </div>
      )}

      {/* Official Certificate Sheet — Theme-matched Dark Asphalt Header + RC Paper Body */}
      <article className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#161614] border border-[var(--border-strong)] overflow-hidden">
        {/* 1. Dark Asphalt Masthead with Embedded GaadiClear Logo + Official Stamp */}
        <div className="relative bg-[#181816] px-4 sm:px-5 pt-4 pb-3.5 border-b border-white/10">
          <span
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-[3px] bg-[#C84B11]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <img
                src="/brand/gaadiclear-logo-dark.png"
                alt="GaadiClear"
                className="h-8 sm:h-9 w-auto object-contain"
              />
              <p className="text-[10.5px] font-mono uppercase tracking-[0.09em] text-[#A8A59C]">
                Official Used-Car Escrow &amp; Payment Receipt · India
              </p>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-1">
              <span
                data-testid={
                  showSoldStamp ? "receipt-sold-stamp" : "receipt-escrow-stamp"
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border-2 font-mono text-[11px] font-extrabold uppercase tracking-[0.11em] select-none ${
                  isEscrowHold
                    ? "border-amber-500/75 bg-amber-500/12 text-amber-300"
                    : "border-[#63C98F] bg-[#63C98F]/14 text-[#63C98F]"
                }`}
              >
                {isEscrowHold ? (
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} aria-hidden="true" />
                )}
                <span>
                  {isEscrowHold ? "ESCROW HOLD · LOCKED" : "PAID · VEHICLE SOLD"}
                </span>
              </span>
              <span className="text-[11px] text-[#A8A59C]">{meta.title}</span>
            </div>
          </div>
        </div>

        {/* 2. Metadata Strip */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#121210] border-b border-[var(--border)]">
          <div className="px-3.5 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
              Receipt No.
            </dt>
            <dd className="font-mono text-[12px] font-semibold text-[var(--ink-primary)] mt-0.5 truncate">
              {activeReceipt.receiptId}
            </dd>
          </div>
          <div className="px-3.5 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
              Deal Reference
            </dt>
            <dd className="font-mono text-[12px] font-semibold text-[var(--ink-primary)] mt-0.5 truncate">
              {activeReceipt.dealId}
            </dd>
          </div>
          <div className="px-3.5 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
              Share Code
            </dt>
            <dd className="font-mono text-[12px] font-semibold text-[var(--ink-primary)] mt-0.5 truncate">
              {enrichedReceipt.shareCode || "DIRECT-DEAL"}
            </dd>
          </div>
          <div className="px-3.5 py-2.5">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
              Issued (IST)
            </dt>
            <dd className="font-mono text-[11px] font-medium text-[var(--ink-primary)] mt-0.5 leading-snug">
              {formatIstTimestamp(soldAt || activeReceipt.timestamp)}
            </dd>
          </div>
        </dl>

        <div className="p-4 sm:p-5 space-y-4">
          {/* 3. Vehicle Identity + Physical HSRP Plate */}
          <div className="rounded-lg bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#121210] border border-[var(--border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <CarBrandLogo
                carName={activeReceipt.carModel}
                size="md"
                className="mt-0.5"
              />
              <div className="min-w-0 space-y-0.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                  {brand.displayName}
                </div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)] leading-snug truncate">
                  {activeReceipt.carModel}
                </div>
                <div className="font-mono text-[11.5px] text-[var(--ink-secondary)]">
                  {activeReceipt.chassisLast5
                    ? `Chassis …${activeReceipt.chassisLast5}`
                    : "Chassis Verified on RC"}{" "}
                  ·{" "}
                  <span className="text-[var(--ok-ink)] font-sans font-medium">
                    {hypothecationStatusLabel}
                  </span>
                </div>
              </div>
            </div>

            {/* Authentic Miniature HSRP Plate */}
            <div className="inline-flex items-stretch h-10 rounded-[6px] bg-white border-[1.5px] border-[#181816] overflow-hidden shrink-0 self-start sm:self-center select-none">
              <div className="w-[22px] bg-[#0038A8] flex flex-col items-center justify-center gap-0.5 px-0.5">
                <span className="w-2 h-2 rounded-full border border-white/85" />
                <span className="text-[7px] font-extrabold text-white leading-none tracking-[0.04em]">
                  IND
                </span>
              </div>
              <span className="px-3 flex items-center font-mono text-[13.5px] font-extrabold tracking-[0.06em] text-[#151513] whitespace-nowrap">
                {formattedPlate}
              </span>
            </div>
          </div>

          {/* 4. Official Financial Settlement Ledger */}
          <div className="rounded-lg border border-[var(--border)] overflow-hidden">
            <div className="px-3.5 py-2 bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#121210] border-b border-[var(--border)] flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--ink-muted)]">
                Financial Settlement Ledger (INR)
              </span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {meta.badgeLabel}
              </span>
            </div>

            <dl className="divide-y divide-[var(--border)] text-[13px]">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-[var(--ink-secondary)]">Agreed Vehicle Sale Price</dt>
                <dd className="font-mono font-semibold text-[var(--ink-primary)] tabular-nums">
                  {formatReceiptInr(agreedPrice)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-[var(--ink-secondary)]">
                  Less: Token / Advance Paid (UPI)
                </dt>
                <dd className="font-mono font-semibold text-[var(--ink-secondary)] tabular-nums">
                  {tokenPaid > 0 ? `- ${formatReceiptInr(tokenPaid)}` : formatReceiptInr(0)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-[var(--ink-secondary)]">
                  Less: Pending Traffic e-Challan Deductions
                </dt>
                <dd
                  className={`font-mono font-semibold tabular-nums ${
                    challanFines > 0 ? "text-[var(--warn-ink)]" : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {challanFines > 0
                    ? `- ${formatReceiptInr(challanFines)}`
                    : formatReceiptInr(0)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-[var(--ink-secondary)]">
                  GaadiClear Escrow &amp; Verification Fee
                </dt>
                <dd className="font-mono font-semibold text-[var(--ok-ink)] tabular-nums">
                  ₹0 (Waived)
                </dd>
              </div>
            </dl>

            <div
              className={`px-3.5 py-3 border-t border-[var(--border)] space-y-1 ${
                isEscrowHold
                  ? "bg-[var(--warn-bg)]"
                  : "bg-[var(--ok-bg)]"
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12.5px] font-bold uppercase tracking-[0.04em] text-[var(--ink-primary)]">
                  {isEscrowHold ? "Amount Locked in Escrow" : "Net Amount Paid / Settled"}
                </span>
                <span
                  data-testid="receipt-total-paid"
                  className={`font-mono text-[19px] font-extrabold tabular-nums ${
                    isEscrowHold ? "text-[var(--warn-ink)]" : "text-[var(--ok-ink)]"
                  }`}
                >
                  {formatReceiptInr(activeReceipt.amountInr)}
                </span>
              </div>
              <p className="text-[11.5px] italic text-[var(--ink-secondary)]">
                Amount in Words: <span className="font-medium not-italic">{amountWords}</span>
              </p>
            </div>
          </div>

          {/* 5. Two-Column Parties & Payment Gateway Particulars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-[var(--border)] p-3.5 space-y-2">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--accent)]">
                Verified Counterparties
              </div>
              <dl className="space-y-2 text-[12.5px]">
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-[var(--ink-muted)] shrink-0">Seller</dt>
                  <dd className="text-right min-w-0">
                    <div className="font-semibold text-[var(--ink-primary)] truncate">
                      {enrichedReceipt.sellerName}
                    </div>
                    {enrichedReceipt.sellerEmail && (
                      <div className="text-[11px] text-[var(--ink-muted)] truncate">
                        {enrichedReceipt.sellerEmail}
                      </div>
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                  <dt className="text-[var(--ink-muted)] shrink-0">Buyer</dt>
                  <dd className="text-right min-w-0">
                    <div className="font-semibold text-[var(--ink-primary)] truncate">
                      {enrichedReceipt.buyerName}
                    </div>
                    {enrichedReceipt.buyerEmail && (
                      <div className="text-[11px] text-[var(--ink-muted)] truncate">
                        {enrichedReceipt.buyerEmail}
                      </div>
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                  <dt className="text-[var(--ink-muted)] shrink-0">Escrow Desk</dt>
                  <dd className="text-right min-w-0">
                    <div className="font-semibold text-[var(--ink-primary)] truncate">
                      {enrichedReceipt.brokerName}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] truncate">
                      {brokerLabel}
                    </div>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-lg border border-[var(--border)] p-3.5 space-y-2">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[var(--accent)]">
                Payment Rail &amp; Audit Reference
              </div>
              <dl className="space-y-2 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)] shrink-0">Payment / UTR ID</dt>
                  <dd className="font-mono text-[11.5px] font-semibold text-[var(--ink-primary)] truncate">
                    {activeReceipt.transactionRef}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                  <dt className="text-[var(--ink-muted)] shrink-0">Razorpay Order</dt>
                  <dd className="font-mono text-[11.5px] text-[var(--ink-primary)] truncate">
                    {activeReceipt.orderId || "Verified Escrow / Direct"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                  <dt className="text-[var(--ink-muted)] shrink-0">Deal Balance</dt>
                  <dd className="font-mono text-[12px] font-semibold text-[var(--ink-primary)] tabular-nums">
                    {formatReceiptInr(activeReceipt.fullDealBalanceInr)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                  <dt className="text-[var(--ink-muted)] shrink-0">Dispatch</dt>
                  <dd className="text-[11.5px] font-medium text-[var(--ok-ink)] truncate">
                    {activeReceipt.deliveryMode === "SENT_VIA_RESEND"
                      ? "Emailed to Parties & Logged"
                      : "Recorded on GaadiClear Ledger"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* 6. Statutory Declaration + Tamper-Evident Cryptographic Seal */}
          <div className="rounded-lg bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#121210] border border-[var(--border)] px-3.5 py-2.5 text-[11.5px] text-[var(--ink-secondary)] leading-relaxed">
            <strong className="text-[var(--ink-primary)]">Official Declaration:</strong>{" "}
            This computer-generated receipt records a verified used-vehicle escrow or
            settlement event on GaadiClear. Ownership transfer remains governed by Central
            Motor Vehicles Rules (Form 29 / Form 30) and Rule 61 Hypothecation Termination
            (Bank Form 35 NOC) at the registering RTO.
          </div>

          <div className="rounded-lg bg-[#181816] border border-white/10 px-3.5 py-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#63C98F]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Tamper-Evident Digital Signature · HMAC-SHA256 Verified</span>
            </div>
            <div className="font-mono text-[11px] text-[#EBE8E0] break-all">
              {activeReceipt.signatureHash}
            </div>
          </div>

          {/* 7. Export Actions — Dedicated Vector PDF + Theme-Matched PNG + Copy */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="download-receipt-pdf-btn"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12.5px] font-semibold transition-colors disabled:opacity-50"
            >
              <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {downloadingPdf ? "Building PDF..." : "Download Official Receipt (.PDF)"}
              </span>
            </button>

            <button
              type="button"
              data-testid="download-receipt-png-btn"
              disabled={downloadingPng}
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg bg-[var(--bg-subtle)] hover:border-[var(--accent)] border border-[var(--border-strong)] text-[12.5px] font-semibold text-[var(--ink-primary)] transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {downloadingPng ? "Rendering PNG..." : "Download Receipt (.PNG)"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg bg-transparent hover:bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[var(--ok-ink)] shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy Text"}</span>
            </button>
          </div>
        </div>
      </article>
    </section>
  );
}
