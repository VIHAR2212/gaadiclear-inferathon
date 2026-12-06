"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Pencil,
  QrCode,
  Smartphone,
} from "lucide-react";
import {
  buildUpiPaymentUri,
  computeUpiQrAmount,
  generateUpiQrDataUrl,
  getEscrowUpiConfig,
  isValidUpiVpa,
  NPCI_STANDARD_UPI_LIMIT_INR,
  UpiQrAmountMode,
} from "@/lib/escrow/upi-qr";
import { formatIndianPlate, formatInr } from "@/lib/ui/plain-labels";
import { useToast } from "@/components/ToastProvider";

interface EscrowUpiQrPanelProps {
  escrowAmountInr: number;
  dealId: string;
  registrationNumber: string;
  vehicleModel: string;
  canPay: boolean;
  isRoleBlocked: boolean;
  lockReason?: string | null;
}

export const EscrowUpiQrPanel = React.memo(function EscrowUpiQrPanel({
  escrowAmountInr,
  dealId,
  registrationNumber,
  vehicleModel,
  canPay,
  isRoleBlocked,
  lockReason,
}: EscrowUpiQrPanelProps) {
  const toast = useToast();
  const baseConfig = useMemo(() => getEscrowUpiConfig(), []);

  const [amountMode, setAmountMode] = useState<UpiQrAmountMode>("full");
  const [customVpa, setCustomVpa] = useState<string>("");
  const [editingVpa, setEditingVpa] = useState(false);
  const [vpaDraft, setVpaDraft] = useState("");
  const [vpaError, setVpaError] = useState<string | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"vpa" | "link" | null>(null);
  const [downloading, setDownloading] = useState(false);

  // Reset mode when switching to a different deal
  useEffect(() => {
    setAmountMode("full");
    setCopiedField(null);
    setEditingVpa(false);
    setVpaError(null);
  }, [dealId]);

  const activeVpa = customVpa || baseConfig.payeeVpa;

  const breakdown = useMemo(
    () => computeUpiQrAmount(escrowAmountInr, amountMode),
    [escrowAmountInr, amountMode]
  );

  const formattedPlate = useMemo(
    () => formatIndianPlate(registrationNumber),
    [registrationNumber]
  );

  const upiResult = useMemo(() => {
    if (!canPay || isRoleBlocked) return null;
    return buildUpiPaymentUri({
      amountInr: breakdown.qrAmountInr,
      dealId,
      registrationNumber: formattedPlate,
      payeeVpa: activeVpa,
      trancheLabel: breakdown.isTrancheMode
        ? `Tranche 1/${breakdown.trancheCount}`
        : undefined,
    });
  }, [
    canPay,
    isRoleBlocked,
    breakdown.qrAmountInr,
    breakdown.isTrancheMode,
    breakdown.trancheCount,
    dealId,
    formattedPlate,
    activeVpa,
  ]);

  useEffect(() => {
    if (!upiResult || !upiResult.valid) {
      setQrDataUrl(null);
      setQrError(upiResult && !upiResult.valid ? upiResult.error : null);
      return;
    }

    let cancelled = false;
    setQrError(null);
    generateUpiQrDataUrl(upiResult.uri, 340)
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl(null);
          setQrError("Could not generate UPI QR code for this deal.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [upiResult]);

  const copyTextReliable = async (value: string): Promise<boolean> => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Fall through to legacy selection copy for sandboxed iframes
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const handleCopy = async (value: string, field: "vpa" | "link") => {
    const ok = await copyTextReliable(value);
    if (ok) {
      setCopiedField(field);
      toast.success(
        field === "vpa" ? "Escrow UPI ID copied" : "UPI payment link copied",
        field === "vpa"
          ? `${value} · Ready to paste in GPay, PhonePe, or Paytm.`
          : `Encoded for ${formatInr(breakdown.qrAmountInr)} (${formattedPlate}).`
      );
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } else {
      toast.error(
        "Clipboard unavailable",
        "Copy the UPI ID directly from the payment panel."
      );
    }
  };

  const handleOpenVpaEditor = () => {
    setVpaDraft(customVpa || (baseConfig.isDemoVpa ? "" : baseConfig.payeeVpa));
    setVpaError(null);
    setEditingVpa(true);
  };

  const handleSaveCustomVpa = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = vpaDraft.trim().toLowerCase();
    if (!trimmed) {
      setCustomVpa("");
      setEditingVpa(false);
      setVpaError(null);
      return;
    }
    if (!isValidUpiVpa(trimmed)) {
      setVpaError("Enter a valid NPCI UPI ID like merchant@okhdfcbank or dealer@icici.");
      return;
    }
    setCustomVpa(trimmed);
    setEditingVpa(false);
    setVpaError(null);
    toast.success(
      "Payee UPI ID updated",
      `QR code regenerated for ${trimmed} (${formatInr(breakdown.qrAmountInr)}).`
    );
  };

  const handleDownloadQrPng = async () => {
    if (!qrDataUrl || !upiResult || !upiResult.valid) return;
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      const width = 640;
      const height = 840;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      // RC-Paper card background
      ctx.fillStyle = "#F7F5F0";
      ctx.fillRect(0, 0, width, height);

      // Top Asphalt header bar
      ctx.fillStyle = "#181816";
      ctx.fillRect(0, 0, width, 118);

      // Signal Ochre top hairline
      ctx.fillStyle = "#C84B11";
      ctx.fillRect(0, 0, width, 5);

      ctx.fillStyle = "#FAFAF8";
      ctx.font = "700 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        upiResult.isDemoVpa ? "GaadiClear Escrow UPI (Demo)" : "GaadiClear Escrow UPI",
        36,
        58
      );

      ctx.fillStyle = "#A3A39E";
      ctx.font = "500 16px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(`${formattedPlate} · ${vehicleModel.slice(0, 32)}`, 36, 92);

      // Amount strip
      ctx.fillStyle = "#181816";
      ctx.font = "600 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        breakdown.isTrancheMode
          ? `UPI TRANCHE 1 OF ${breakdown.trancheCount} (FULL BALANCE ${formatInr(
              breakdown.fullEscrowInr
            )})`
          : "EXACT ESCROW AMOUNT TO PAY",
        36,
        162
      );

      ctx.fillStyle = "#C84B11";
      ctx.font = "700 42px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(formatInr(breakdown.qrAmountInr), 36, 212);

      // White quiet-zone QR container
      const qrBoxSize = 392;
      const qrBoxX = (width - qrBoxSize) / 2;
      const qrBoxY = 244;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);
      ctx.strokeStyle = "#DDD9CF";
      ctx.lineWidth = 2;
      ctx.strokeRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error("QR image load failed"));
        qrImg.src = qrDataUrl;
      });
      ctx.drawImage(qrImg, qrBoxX + 16, qrBoxY + 16, qrBoxSize - 32, qrBoxSize - 32);

      // Footer details
      ctx.fillStyle = "#181816";
      ctx.font = "600 20px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.fillText(upiResult.payeeVpa, width / 2, 684);

      ctx.fillStyle = "#57554E";
      ctx.font = "500 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Scan with GPay · PhonePe · Paytm · BHIM · Any UPI App",
        width / 2,
        722
      );

      ctx.fillStyle = "#7A776E";
      ctx.font = "500 13px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(`Ref: ${upiResult.transactionRef}`, width / 2, 760);

      if (upiResult.isDemoVpa) {
        ctx.fillStyle = "#9A4A06";
        ctx.font = "600 13px system-ui, -apple-system, sans-serif";
        ctx.fillText(
          "DEMO UPI HANDLE — DO NOT TRANSFER REAL FUNDS WITHOUT CONFIGURED VPA",
          width / 2,
          798
        );
      }

      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `GaadiClear-UPI-QR-${formattedPlate.replace(/\s+/g, "-")}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success(
        "UPI QR downloaded",
        `Saved scannable escrow QR for ${formatInr(breakdown.qrAmountInr)}.`
      );
    } catch {
      toast.error("Download failed", "Could not export the UPI QR image.");
    } finally {
      setDownloading(false);
    }
  };

  if (!canPay || isRoleBlocked) {
    return (
      <div
        data-testid="escrow-upi-qr-locked"
        className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-between gap-3 text-[12px] text-[var(--ink-muted)]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] inline-flex items-center justify-center shrink-0">
            <Lock className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-medium text-[var(--ink-secondary)] leading-snug">
              Instant UPI Escrow QR Locked
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              {isRoleBlocked
                ? "Seller view is upload-only — Buyer or Broker generates the payment QR."
                : lockReason ||
                  "Complete all 5 mandatory RTO & document checks to generate a scannable UPI QR."}
            </p>
          </div>
        </div>
        <QrCode className="w-4 h-4 text-[var(--ink-muted)] opacity-50 shrink-0" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      data-testid="escrow-upi-qr-panel"
      aria-label="Instant UPI Escrow QR Code"
      className="mt-3.5 pt-3.5 border-t border-[var(--border)]"
    >
      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
        {/* Left: Crisp scannable QR plate with mandatory white quiet zone in Light & Dark modes */}
        <div className="flex flex-col items-center shrink-0">
          <div className="bg-white p-2.5 rounded-xl border border-black/10 shadow-sm w-[164px] h-[164px] flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`UPI QR code to pay ${formatInr(breakdown.qrAmountInr)} into GaadiClear Escrow for ${formattedPlate}`}
                data-testid="escrow-upi-qr-img"
                width={144}
                height={144}
                className="w-[144px] h-[144px] block rounded-sm"
              />
            ) : (
              <div className="w-[144px] h-[144px] rounded bg-neutral-100 flex flex-col items-center justify-center gap-1.5 text-neutral-500 text-[11px] text-center px-2">
                <QrCode className="w-5 h-5" aria-hidden="true" />
                <span>{qrError || "Generating QR..."}</span>
              </div>
            )}
          </div>
          <p
            data-testid="escrow-upi-amount"
            className="mt-2 font-mono text-[13px] font-semibold tabular-nums text-[var(--ink-primary)]"
          >
            {formatInr(breakdown.qrAmountInr)}
          </p>
        </div>

        {/* Right: Structured UPI details, optional NPCI ₹1L tranche toggle, and instant actions */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span>Pay Instantly via UPI QR</span>
              </h3>
              <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {formattedPlate}
              </span>
            </div>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
              Scan with any UPI app to pay{" "}
              <strong className="font-mono tabular-nums text-[var(--ink-primary)]">
                {formatInr(breakdown.qrAmountInr)}
              </strong>{" "}
              with the deal reference pre-filled.
            </p>
          </div>

          {/* Honest Demo VPA Disclosure (RBI Escrow Transparency) */}
          {upiResult?.valid && upiResult.isDemoVpa && (
            <div
              role="note"
              data-testid="escrow-upi-demo-notice"
              className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--warn-bg)] text-[var(--warn-ink)] text-[11px] leading-snug"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Demo UPI handle active — do not send real money to{" "}
                <strong className="font-mono">{upiResult.payeeVpa}</strong>. Set a verified merchant or escrow UPI ID before live payment.
              </span>
            </div>
          )}

          {/* Segmented control when deal balance exceeds standard ₹1,00,000 retail UPI per-tx cap */}
          {breakdown.needsTrancheSplit && (
            <div className="space-y-1">
              <div
                role="group"
                aria-label="UPI QR amount mode"
                className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)]"
              >
                <button
                  type="button"
                  data-testid="escrow-upi-mode-full"
                  onClick={() => setAmountMode("full")}
                  aria-pressed={amountMode === "full"}
                  className={`px-2.5 py-1 text-[11.5px] font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    amountMode === "full"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  Exact {formatInr(breakdown.fullEscrowInr)}
                </button>
                <button
                  type="button"
                  data-testid="escrow-upi-mode-tranche"
                  onClick={() => setAmountMode("upi_tranche")}
                  aria-pressed={amountMode === "upi_tranche"}
                  className={`px-2.5 py-1 text-[11.5px] font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    amountMode === "upi_tranche"
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-sm"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {formatInr(NPCI_STANDARD_UPI_LIMIT_INR)} UPI Tranche (1/{breakdown.trancheCount})
                </button>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                {breakdown.isTrancheMode
                  ? `Split across ${breakdown.trancheCount} UPI transfers for banks enforcing the ₹1,00,000 single-transfer limit.`
                  : "Standard retail UPI apps cap single transfers at ₹1,00,000 — switch to UPI Tranche if your bank prompts a limit."}
              </p>
            </div>
          )}

          {/* Payee VPA Row + Optional Live VPA Override */}
          {upiResult?.valid && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[11.5px]">
                <div className="min-w-0 truncate">
                  <span className="text-[var(--ink-muted)] mr-1.5">UPI ID</span>
                  <span
                    data-testid="escrow-upi-vpa"
                    className="font-mono font-medium text-[var(--ink-primary)]"
                  >
                    {upiResult.payeeVpa}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    data-testid="escrow-upi-edit-vpa-btn"
                    onClick={() => (editingVpa ? setEditingVpa(false) : handleOpenVpaEditor())}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] whitespace-nowrap"
                  >
                    <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{editingVpa ? "Cancel" : "Change"}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="escrow-upi-copy-vpa-btn"
                    onClick={() => handleCopy(upiResult.payeeVpa, "vpa")}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
                  >
                    {copiedField === "vpa" ? (
                      <>
                        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Copy UPI ID</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {editingVpa && (
                <form
                  onSubmit={handleSaveCustomVpa}
                  data-testid="escrow-upi-vpa-form"
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5"
                >
                  <input
                    type="text"
                    aria-label="Verified Escrow or Seller UPI ID"
                    data-testid="escrow-upi-vpa-input"
                    value={vpaDraft}
                    onChange={(e) => {
                      setVpaDraft(e.target.value);
                      if (vpaError) setVpaError(null);
                    }}
                    placeholder="merchant@okhdfcbank"
                    className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12px] font-mono text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    data-testid="escrow-upi-vpa-save-btn"
                    className="h-8 px-3 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors"
                  >
                    Update QR
                  </button>
                </form>
              )}
              {vpaError && (
                <p role="alert" className="text-[11px] text-[var(--danger-ink)]">
                  {vpaError}
                </p>
              )}
            </div>
          )}

          {/* Action Row */}
          {upiResult?.valid && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <a
                href={upiResult.uri}
                data-testid="escrow-upi-open-link"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Open in UPI App</span>
              </a>

              <button
                type="button"
                data-testid="escrow-upi-download-btn"
                disabled={!qrDataUrl || downloading}
                onClick={handleDownloadQrPng}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[12px] font-medium transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{downloading ? "Saving..." : "Download QR"}</span>
              </button>

              <button
                type="button"
                data-testid="escrow-upi-copy-link-btn"
                onClick={() => handleCopy(upiResult.uri, "link")}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
              >
                {copiedField === "link" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--ok-ink)] shrink-0" aria-hidden="true" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy UPI Link</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Clean unboxed metadata strip (zero-pill discipline) */}
          <p className="text-[11px] text-[var(--ink-muted)] flex flex-wrap items-center gap-1.5">
            <span>GPay</span>
            <span aria-hidden="true">·</span>
            <span>PhonePe</span>
            <span aria-hidden="true">·</span>
            <span>Paytm</span>
            <span aria-hidden="true">·</span>
            <span>BHIM</span>
            {upiResult?.valid && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">Ref {upiResult.transactionRef}</span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
});
