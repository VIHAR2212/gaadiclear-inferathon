"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Download, Mail, ShieldCheck, X } from "lucide-react";
import {
  buildReceiptMailtoUrl,
  formatReceiptInr,
  getFlowTypeMeta,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { generateReceiptPngDataUrl } from "@/lib/receipts/receipt-canvas";

interface OfficialReceiptModalProps {
  receipt: OfficialReceiptRecord | null;
  onClose: () => void;
}

export function OfficialReceiptModal({ receipt, onClose }: OfficialReceiptModalProps) {
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!receipt) return;
    setDownloaded(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const meta = getFlowTypeMeta(receipt.flowType);
  const mailtoHref = buildReceiptMailtoUrl(receipt);

  const badgeToneClass =
    receipt.flowType === "ESCROW_TO_SELLER"
      ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-400"
      : receipt.flowType === "BUYER_TO_ESCROW"
      ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
      : "bg-orange-500/15 border-orange-500/35 text-orange-300";

  const handleDownloadPng = () => {
    try {
      const dataUrl = generateReceiptPngDataUrl(receipt);
      if (!dataUrl) return;
      const anchor = document.createElement("a");
      anchor.href = dataUrl;
      anchor.download = `GaadiClear-Receipt-${receipt.receiptId}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2400);
    } catch {
      // Ignore download errors cleanly
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="official-receipt-title"
      data-testid="official-receipt-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0A0A0A] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="receipt-flow-badge"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold uppercase tracking-[0.04em] ${badgeToneClass}`}
              >
                <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{meta.badgeLabel}</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {receipt.receiptId}
              </span>
            </div>
            <h2
              id="official-receipt-title"
              className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] mt-1.5"
            >
              {meta.title}
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)] mt-0.5">
              {meta.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Receipt Body */}
        <div className="p-5 space-y-4">
          {/* Amount & Full Deal Balance */}
          <div className="rounded-xl bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0D] border border-[var(--border)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                {receipt.flowType === "BUYER_TO_ESCROW"
                  ? "Escrow Hold Transacted"
                  : "Amount Released"}
              </p>
              <p
                data-testid="receipt-amount-inr"
                className="font-mono tabular-nums text-[24px] font-bold text-[var(--ink-primary)] mt-0.5"
              >
                {formatReceiptInr(receipt.amountInr)}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                Full Deal Balance
              </p>
              <p className="font-mono tabular-nums text-[16px] font-semibold text-emerald-500 mt-0.5">
                {formatReceiptInr(receipt.fullDealBalanceInr)}
              </p>
            </div>
          </div>

          {/* Structured Details */}
          <dl className="divide-y divide-[var(--border)] text-[12.5px]">
            <div className="py-2 flex items-center justify-between gap-3">
              <dt className="text-[var(--ink-muted)]">Vehicle</dt>
              <dd className="font-medium text-[var(--ink-primary)] text-right">
                <span className="font-mono font-semibold">
                  {formatIndianPlate(receipt.regNumber)}
                </span>{" "}
                · {receipt.carModel}
                {receipt.chassisLast5 ? (
                  <span className="font-mono text-[11px] text-[var(--ink-muted)] ml-1">
                    (…{receipt.chassisLast5})
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-3">
              <dt className="text-[var(--ink-muted)]">Transaction Ref</dt>
              <dd className="font-mono text-[var(--ink-primary)] text-right">
                {receipt.transactionRef}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-3">
              <dt className="text-[var(--ink-muted)]">Seller / Buyer</dt>
              <dd className="text-[var(--ink-primary)] text-right">
                {receipt.sellerName} / {receipt.buyerName}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-3">
              <dt className="text-[var(--ink-muted)]">Timestamp</dt>
              <dd className="font-mono text-[var(--ink-secondary)] text-right">
                {formatIstTimestamp(receipt.timestamp)}
              </dd>
            </div>
          </dl>

          {/* Emailed-To Badges */}
          <div className="rounded-xl bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#0B0B0D] border border-[var(--border)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                Emailed-To Parties
              </span>
              <span
                data-testid="receipt-delivery-mode"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {receipt.deliveryMode === "SENT_VIA_RESEND"
                    ? "Sent via Resend"
                    : "Logged & Ready"}
                </span>
              </span>
            </div>

            {receipt.recipients.length > 0 ? (
              <div className="flex flex-wrap gap-1.5" data-testid="receipt-recipient-badges">
                {receipt.recipients.map((item) => (
                  <span
                    key={`${item.role}-${item.email}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border)] text-[11.5px] text-[var(--ink-primary)]"
                  >
                    <span className="font-semibold text-[var(--accent)]">
                      {item.role}
                      {item.bucket === "cc" ? " (CC)" : ""}:
                    </span>
                    <span className="font-mono text-[11px]">{item.email}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--ink-secondary)]">
                No party emails were added for this deal yet. Add emails in Step 4 or click Open in Email App below.
              </p>
            )}

            {receipt.deliveryNote && (
              <p className="text-[11.5px] text-[var(--ink-muted)] leading-snug">
                {receipt.deliveryNote}
              </p>
            )}
          </div>

          {/* SHA-256 HMAC Signature */}
          <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-emerald-500 mb-1">
              SHA-256 HMAC Cryptographic Signature
            </p>
            <p
              data-testid="receipt-signature-hash"
              className="font-mono text-[10px] tracking-tight text-[var(--ink-primary)] break-all leading-relaxed"
            >
              {receipt.signatureHash}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadPng}
              data-testid="download-receipt-png-btn"
              className="flex-1 h-11 px-4 rounded-xl bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{downloaded ? "Downloaded Receipt (.PNG)" : "Download Receipt (.PNG)"}</span>
            </button>

            <a
              href={mailtoHref}
              data-testid="open-receipt-mailto-link"
              className="flex-1 h-11 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Open in Email App (mailto:)</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
