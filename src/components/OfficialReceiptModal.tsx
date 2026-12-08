"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  buildReceiptMailtoUrl,
  buildReceiptPlainText,
  formatReceiptInr,
  getFlowTypeMeta,
  OfficialReceiptRecord,
} from "@/lib/receipts/email-receipts";
import { formatInrInWords } from "@/lib/receipts/inr-words";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { CarBrandLogo } from "@/components/CarBrandLogo";
import { detectCarBrand } from "@/lib/vehicles/car-brands";

interface OfficialReceiptModalProps {
  receipt: OfficialReceiptRecord | null;
  onClose: () => void;
}

export function OfficialReceiptModal({ receipt, onClose }: OfficialReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  useEffect(() => {
    if (!receipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, receipt]);

  if (!receipt) return null;

  const meta = getFlowTypeMeta(receipt.flowType);
  const formattedPlate = formatIndianPlate(receipt.regNumber);
  const brand = detectCarBrand(receipt.carModel);
  const isEscrowHold = receipt.flowType === "BUYER_TO_ESCROW";
  const amountWords = formatInrInWords(receipt.amountInr);
  const mailtoUrl = buildReceiptMailtoUrl(receipt);

  const handleCopy = async () => {
    const text = buildReceiptPlainText(receipt);
    let copiedOk = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copiedOk = true;
      }
    } catch {
      // Fall back to offscreen textarea selection copy inside iframes
    }
    if (!copiedOk) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copiedOk = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        copiedOk = false;
      }
    }
    if (copiedOk) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const { downloadOfficialReceiptPdf } = await import("@/lib/pdf/official-receipt-pdf");
      await downloadOfficialReceiptPdf(receipt);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const { downloadReceiptPng } = await import("@/lib/receipts/receipt-canvas");
      await downloadReceiptPng(receipt);
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="official-receipt-modal-title"
      data-testid="official-receipt-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[600px] max-h-[90vh] overflow-y-auto rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#161614] border border-[var(--border-strong)] shadow-2xl">
        {/* Dark Asphalt Masthead with Brand Logo */}
        <div className="relative bg-[#181816] px-5 pt-4 pb-3.5 border-b border-white/10">
          <span
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-[3px] bg-[#C84B11]"
          />
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <img
                src="/brand/gaadiclear-logo-dark.png"
                alt="GaadiClear"
                className="h-7 w-auto object-contain"
              />
              <h2
                id="official-receipt-modal-title"
                className="text-[15.5px] font-semibold text-[#F5F3EE] leading-snug"
              >
                {meta.title}
              </h2>
              <p className="text-[11.5px] text-[#A8A59C]">{meta.subtitle}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-extrabold uppercase tracking-[0.09em] ${
                  isEscrowHold
                    ? "border-amber-500/75 bg-amber-500/12 text-amber-300"
                    : "border-[#63C98F] bg-[#63C98F]/14 text-[#63C98F]"
                }`}
              >
                {isEscrowHold ? (
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                )}
                <span>{isEscrowHold ? "ESCROW HOLD" : "PAID · SOLD"}</span>
              </span>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close receipt modal"
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#A8A59C] hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-3.5">
          {/* Vehicle + Miniature HSRP Plate */}
          <div className="rounded-lg bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-[#121210] border border-[var(--border)] p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <CarBrandLogo carName={receipt.carModel} size="md" />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
                  {brand.displayName}
                </div>
                <div className="text-[13.5px] font-semibold text-[var(--ink-primary)] truncate">
                  {receipt.carModel}
                </div>
              </div>
            </div>
            <div className="inline-flex items-stretch h-8 rounded-[5px] bg-white border-[1.5px] border-[#181816] overflow-hidden shrink-0 select-none">
              <div className="w-[18px] bg-[#0038A8] flex flex-col items-center justify-center">
                <span className="text-[6.5px] font-extrabold text-white leading-none">
                  IND
                </span>
              </div>
              <span className="px-2.5 flex items-center font-mono text-[12px] font-extrabold tracking-[0.05em] text-[#151513]">
                {formattedPlate}
              </span>
            </div>
          </div>

          {/* Core Receipt Ledger */}
          <dl className="rounded-lg border border-[var(--border)] divide-y divide-[var(--border)] text-[12.5px]">
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-[var(--ink-muted)]">Receipt ID</dt>
              <dd className="font-mono font-semibold text-[var(--ink-primary)]">
                {receipt.receiptId}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-[var(--ink-muted)]">Deal ID / Share Code</dt>
              <dd className="font-mono text-[var(--ink-primary)]">
                {receipt.dealId}
                {receipt.shareCode ? ` · ${receipt.shareCode}` : ""}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-[var(--ink-muted)]">Payment / UTR Ref</dt>
              <dd className="font-mono text-[11.5px] text-[var(--ink-primary)] truncate max-w-[260px]">
                {receipt.transactionRef}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-[var(--ink-muted)]">Seller / Buyer</dt>
              <dd className="text-[var(--ink-primary)] font-medium text-right">
                {receipt.sellerName} / {receipt.buyerName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-[var(--ink-muted)]">Issued (IST)</dt>
              <dd className="font-mono text-[11.5px] text-[var(--ink-secondary)]">
                {formatIstTimestamp(receipt.timestamp)}
              </dd>
            </div>
            <div
              className={`px-3.5 py-2.5 space-y-0.5 ${
                isEscrowHold ? "bg-[var(--warn-bg)]" : "bg-[var(--ok-bg)]"
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <dt className="font-bold text-[var(--ink-primary)]">
                  {isEscrowHold ? "Locked in Escrow" : "Net Settled Amount"}
                </dt>
                <dd
                  className={`font-mono text-[16px] font-extrabold tabular-nums ${
                    isEscrowHold ? "text-[var(--warn-ink)]" : "text-[var(--ok-ink)]"
                  }`}
                >
                  {formatReceiptInr(receipt.amountInr)}
                </dd>
              </div>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {amountWords}
              </p>
            </div>
          </dl>

          {/* Tamper-Evident Cryptographic Seal */}
          <div className="rounded-lg bg-[#181816] border border-white/10 px-3.5 py-2.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#63C98F]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Tamper-Evident HMAC-SHA256 Signature</span>
            </div>
            <div className="font-mono text-[10.5px] text-[#EBE8E0] break-all">
              {receipt.signatureHash}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[var(--ok-ink)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>

            <button
              type="button"
              disabled={downloadingPng}
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[12px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{downloadingPng ? "PNG..." : "Download .PNG"}</span>
            </button>

            <button
              type="button"
              data-testid="modal-download-receipt-pdf-btn"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12px] font-semibold transition-colors disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{downloadingPdf ? "Building PDF..." : "Download .PDF"}</span>
            </button>

            {receipt.to.length > 0 && (
              <a
                href={mailtoUrl}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mail</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
