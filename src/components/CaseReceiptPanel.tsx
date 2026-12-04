"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { DealAnalysisResult } from "@/types/deal";
import {
  formatReceiptInr,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import {
  generateReceiptPngDataUrl,
  getReceiptPaymentTypeLabel,
} from "@/lib/receipts/receipt-canvas";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";

interface CaseReceiptPanelProps {
  analysis: DealAnalysisResult;
  receipts: readonly OfficialReceiptRecord[];
  sellerName: string;
  buyerName: string;
  brokerLabel?: string;
  shareCode?: string | null;
  isSold?: boolean;
  soldAt?: string | null;
}

export const CaseReceiptPanel = React.memo(function CaseReceiptPanel({
  analysis,
  receipts,
  sellerName,
  buyerName,
  brokerLabel,
  shareCode,
  isSold = false,
  soldAt,
}: CaseReceiptPanelProps) {
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const orderedReceipts = useMemo(() => {
    return [...receipts].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [receipts]);

  const activeReceipt = useMemo(() => {
    if (orderedReceipts.length === 0) return null;
    if (selectedReceiptId) {
      const hit = orderedReceipts.find((r) => r.receiptId === selectedReceiptId);
      if (hit) return hit;
    }
    return orderedReceipts[0];
  }, [orderedReceipts, selectedReceiptId]);

  if (!activeReceipt) {
    return (
      <section
        aria-label="Official Deal Payment Receipt"
        data-testid="case-receipt-empty"
        className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] px-6 py-10 text-center space-y-2.5"
      >
        <div className="w-11 h-11 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--ink-muted)]">
          <FileText className="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
          No Payment Receipt Generated Yet
        </h3>
        <p className="text-[12.5px] text-[var(--ink-secondary)] max-w-md mx-auto leading-relaxed">
          No payment receipt generated yet. Once Escrow Hold or Final Settlement is completed, the official receipt will appear here for Broker, Buyer, and Seller.
        </p>
      </section>
    );
  }

  const agreedPriceInr =
    activeReceipt.agreedPriceInr ?? analysis.extracted_records.agreed_price_inr;
  const tokenPaidInr =
    activeReceipt.tokenPaidInr ?? analysis.extracted_records.token_paid_upi_inr;
  const challanFinesInr =
    activeReceipt.challanFinesInr ?? analysis.escrow_calculation.deductions_inr;
  const netPaidInr = activeReceipt.fullDealBalanceInr || activeReceipt.amountInr;
  const effectiveShareCode = activeReceipt.shareCode || shareCode || null;
  const effectiveBroker =
    activeReceipt.brokerName ||
    activeReceipt.brokerEmail ||
    brokerLabel ||
    "GaadiClear Escrow Desk";
  const showSoldStamp =
    isSold ||
    Boolean(activeReceipt.dealSold) ||
    activeReceipt.flowType === "ESCROW_TO_SELLER" ||
    activeReceipt.flowType === "DIRECT_PAYMENT";

  const enrichedForDownload: OfficialReceiptRecord = {
    ...activeReceipt,
    agreedPriceInr,
    tokenPaidInr,
    challanFinesInr,
    ...(effectiveShareCode ? { shareCode: effectiveShareCode } : {}),
    brokerName: effectiveBroker,
    dealSold: showSoldStamp,
  };

  const handleDownloadPng = () => {
    try {
      const dataUrl = generateReceiptPngDataUrl(enrichedForDownload);
      if (!dataUrl) return;
      const anchor = document.createElement("a");
      anchor.href = dataUrl;
      anchor.download = `GaadiClear-Receipt-${activeReceipt.receiptId}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setDownloadedId(activeReceipt.receiptId);
      setTimeout(() => setDownloadedId(null), 2400);
    } catch {
      // Ignore download errors cleanly
    }
  };

  const handlePrintPdf = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <section
      aria-label="GaadiClear Payment and Escrow Receipt"
      data-testid="case-receipt-panel"
      className="space-y-3"
    >
      {/* Switcher when multiple payment receipts exist (e.g. Escrow Hold + Final Settlement) */}
      {orderedReceipts.length > 1 && (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Select payment receipt"
        >
          {orderedReceipts.map((item) => {
            const isSelected = item.receiptId === activeReceipt.receiptId;
            return (
              <button
                key={item.receiptId}
                type="button"
                onClick={() => setSelectedReceiptId(item.receiptId)}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[12px] font-medium transition-colors ${
                  isSelected
                    ? "bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border-[var(--accent)] text-[var(--ink-primary)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                <span>{getReceiptPaymentTypeLabel(item.flowType)}</span>
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                  · {formatReceiptInr(item.amountInr)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Official Structured GaadiClear Payment & Escrow Receipt Card */}
      <article
        data-testid="official-case-receipt-card"
        className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] overflow-hidden"
      >
        {/* Top Header with Bold PAID / SOLD Stamp */}
        <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0A0A0A] flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--accent)]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>GaadiClear Official Receipt</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {activeReceipt.receiptId}
              </span>
            </div>
            <h3 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              GaadiClear Payment &amp; Escrow Receipt
            </h3>
            <p className="text-[12px] text-[var(--ink-secondary)]">
              {getReceiptPaymentTypeLabel(activeReceipt.flowType)} · Visible to Broker, Buyer &amp; Seller
            </p>
          </div>

          {/* Bold PAID / SOLD Rubber Stamp */}
          <div
            data-testid="receipt-paid-sold-stamp"
            className={`inline-flex flex-col items-center justify-center px-3 py-1.5 rounded-lg border-2 font-mono font-extrabold uppercase tracking-[0.12em] select-none -rotate-2 shrink-0 ${
              showSoldStamp
                ? "border-emerald-500 bg-emerald-500/12 text-emerald-500"
                : "border-amber-500 bg-amber-500/12 text-amber-400"
            }`}
          >
            <span className="text-[13px] leading-none">
              {showSoldStamp ? "PAID / SOLD" : "ESCROW PAID"}
            </span>
            <span className="text-[9px] tracking-[0.16em] opacity-85 mt-0.5">
              {showSoldStamp ? "VERIFIED SETTLEMENT" : "FUNDS LOCKED"}
            </span>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Financial Breakdown Grid */}
          <div className="rounded-xl bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0D] border border-[var(--border)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Financial Breakdown
              </span>
              <span className="text-[11px] font-medium text-emerald-500 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{getReceiptPaymentTypeLabel(activeReceipt.flowType)}</span>
              </span>
            </div>
            <dl className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
              <div className="px-3.5 py-3">
                <dt className="text-[11px] text-[var(--ink-muted)]">Agreed Deal Price</dt>
                <dd className="font-mono text-[14px] font-semibold tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {formatReceiptInr(agreedPriceInr)}
                </dd>
              </div>
              <div className="px-3.5 py-3">
                <dt className="text-[11px] text-[var(--ink-muted)]">Token Deducted</dt>
                <dd className="font-mono text-[14px] font-semibold tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {tokenPaidInr > 0 ? `-${formatReceiptInr(tokenPaidInr)}` : formatReceiptInr(0)}
                </dd>
              </div>
              <div className="px-3.5 py-3">
                <dt className="text-[11px] text-[var(--ink-muted)]">Challan Fines Deducted</dt>
                <dd
                  className={`font-mono text-[14px] font-semibold tabular-nums mt-0.5 ${
                    challanFinesInr > 0 ? "text-[var(--warn-ink)]" : "text-[var(--ink-primary)]"
                  }`}
                >
                  {challanFinesInr > 0
                    ? `-${formatReceiptInr(challanFinesInr)}`
                    : formatReceiptInr(0)}
                </dd>
              </div>
              <div className="px-3.5 py-3 bg-emerald-500/8">
                <dt className="text-[11px] font-semibold text-emerald-500">Net Amount Paid</dt>
                <dd
                  data-testid="receipt-tab-net-paid"
                  className="font-mono text-[16px] font-bold tabular-nums text-emerald-500 mt-0.5"
                >
                  {formatReceiptInr(netPaidInr)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Two-column structured details: Transaction & Vehicle + Parties & Timestamp */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0D] border border-[var(--border)] p-3.5 space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Vehicle &amp; Payment Reference
              </h4>
              <dl className="divide-y divide-[var(--border)] text-[12px]">
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Receipt ID</dt>
                  <dd className="font-mono font-semibold text-[var(--ink-primary)] text-right">
                    {activeReceipt.receiptId}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Razorpay Payment ID</dt>
                  <dd className="font-mono text-[var(--ink-primary)] text-right break-all">
                    {activeReceipt.transactionRef}
                  </dd>
                </div>
                {activeReceipt.orderId && (
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <dt className="text-[var(--ink-muted)]">Razorpay Order ID</dt>
                    <dd className="font-mono text-[var(--ink-secondary)] text-right break-all">
                      {activeReceipt.orderId}
                    </dd>
                  </div>
                )}
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Car Model</dt>
                  <dd className="font-medium text-[var(--ink-primary)] text-right">
                    {activeReceipt.carModel}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Registration No</dt>
                  <dd className="font-mono font-semibold text-[var(--ink-primary)] text-right">
                    {formatIndianPlate(activeReceipt.regNumber)}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Chassis Last 5</dt>
                  <dd className="font-mono text-[var(--ink-primary)] text-right">
                    …{activeReceipt.chassisLast5 || analysis.vehicle_match.chassis_last_5}
                  </dd>
                </div>
                {effectiveShareCode && (
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <dt className="text-[var(--ink-muted)]">10-Char Share Code</dt>
                    <dd className="font-mono font-bold tracking-[0.08em] text-[var(--accent)] text-right">
                      {effectiveShareCode}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-xl bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0D] border border-[var(--border)] p-3.5 space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                Parties &amp; Timestamp (IST)
              </h4>
              <dl className="divide-y divide-[var(--border)] text-[12px]">
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Buyer</dt>
                  <dd className="font-medium text-[var(--ink-primary)] text-right">
                    {activeReceipt.buyerName || buyerName}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Seller</dt>
                  <dd className="font-medium text-[var(--ink-primary)] text-right">
                    {activeReceipt.sellerName || sellerName}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Broker</dt>
                  <dd className="font-medium text-[var(--ink-primary)] text-right truncate max-w-[200px]">
                    {effectiveBroker}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Payment Type</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] text-right">
                    {getReceiptPaymentTypeLabel(activeReceipt.flowType)}
                  </dd>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-muted)]">Date &amp; Time (IST)</dt>
                  <dd className="font-mono text-[var(--ink-primary)] text-right">
                    {formatIstTimestamp(activeReceipt.timestamp)}
                  </dd>
                </div>
                {showSoldStamp && soldAt && (
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <dt className="text-emerald-500 font-medium">Marked SOLD</dt>
                    <dd className="font-mono text-emerald-500 text-right">
                      {formatIstTimestamp(soldAt)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* Cryptographic Proof */}
          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 px-3.5 py-2.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-emerald-500">
              Tamper-Evident SHA-256 HMAC Signature
            </p>
            <p className="font-mono text-[10.5px] text-[var(--ink-primary)] break-all mt-0.5">
              {activeReceipt.signatureHash}
            </p>
          </div>

          {/* Two Official Actions: Download Receipt (.PNG) & Print / Save PDF */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1 print:hidden">
            <button
              type="button"
              onClick={handleDownloadPng}
              data-testid="receipt-tab-download-png-btn"
              className="flex-1 h-11 px-4 rounded-xl bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {downloadedId === activeReceipt.receiptId
                  ? "Downloaded Receipt (.PNG)"
                  : "Download Receipt (.PNG)"}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              data-testid="receipt-tab-print-pdf-btn"
              className="flex-1 h-11 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>
      </article>
    </section>
  );
});
