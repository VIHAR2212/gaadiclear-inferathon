"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Lock,
  QrCode,
  Smartphone,
} from "lucide-react";
import {
  buildUpiPaymentUri,
  generateUpiQrDataUrl,
  getBankTransferDetails,
  getEscrowUpiConfig,
  PaymentRail,
  planBalancePayment,
  sanitizeUpiRef,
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

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    setCopiedField(null);
  }, [dealId]);

  // The payee is always the platform's configured escrow VPA. Letting users retarget the
  // QR would turn "escrow" into a direct, unprotected payment to any UPI ID.
  const activeVpa = baseConfig.payeeVpa;

  const plan = useMemo(() => planBalancePayment(escrowAmountInr), [escrowAmountInr]);
  const bank = useMemo(() => getBankTransferDetails(), []);
  const breakdown = { qrAmountInr: plan.amountInr };

  const formattedPlate = useMemo(
    () => formatIndianPlate(registrationNumber),
    [registrationNumber]
  );

  const paymentRef = useMemo(() => {
    const deal = sanitizeUpiRef(dealId, 18) || "DEAL";
    const prefixed = deal.startsWith("GC-") ? deal : `GC-${deal}`;
    const reg = sanitizeUpiRef(registrationNumber, 14);
    return sanitizeUpiRef(reg ? `${prefixed}-${reg}` : prefixed, 35);
  }, [dealId, registrationNumber]);

  const upiResult = useMemo(() => {
    if (!canPay || isRoleBlocked || !plan.upiAllowed) return null;
    return buildUpiPaymentUri({
      amountInr: plan.amountInr,
      dealId,
      registrationNumber: formattedPlate,
      payeeVpa: activeVpa,
    });
  }, [canPay, isRoleBlocked, plan.upiAllowed, plan.amountInr, dealId, formattedPlate, activeVpa]);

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

  const handleCopy = async (value: string, field: string, label = "Copied") => {
    const ok = await copyTextReliable(value);
    if (ok) {
      setCopiedField(field);
      toast.success(label, value);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } else {
      toast.error(
        "Clipboard unavailable",
        "Please copy the details by hand."
      );
    }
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
        upiResult.isDemoVpa ? "GaadiClear UPI (Demo)" : "GaadiClear UPI",
        36,
        58
      );

      ctx.fillStyle = "#A3A39E";
      ctx.font = "500 16px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(`${formattedPlate} · ${vehicleModel.slice(0, 32)}`, 36, 92);

      // Amount strip
      ctx.fillStyle = "#181816";
      ctx.font = "600 15px system-ui, -apple-system, sans-serif";
      ctx.fillText("AMOUNT TO PAY", 36, 162);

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
        `Saved UPI QR for ${formatInr(breakdown.qrAmountInr)}.`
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
              Payment details are locked
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              {isRoleBlocked
                ? "Only the buyer can see the payment details."
                : "They unlock after all checks pass."}
            </p>
          </div>
        </div>
        <QrCode className="w-4 h-4 text-[var(--ink-muted)] opacity-50 shrink-0" aria-hidden="true" />
      </div>
    );
  }

  if (!plan.upiAllowed) {
    const railNotes: Record<PaymentRail, string> = {
      RTGS: "RTGS: for ₹2 lakh or more, no upper limit",
      NEFT: "NEFT: any amount",
      IMPS: "IMPS: instant, up to ₹5 lakh at many banks",
      UPI: "UPI",
    };
    const rows: Array<{ key: string; label: string; value: string; mono?: boolean }> = [
      { key: "name", label: "Account name", value: bank.accountName },
      { key: "number", label: "Account number", value: bank.accountNumber, mono: true },
      { key: "ifsc", label: "IFSC", value: bank.ifsc, mono: true },
      { key: "bank", label: "Bank", value: bank.bankName },
      { key: "amount", label: "Amount", value: formatInr(plan.amountInr), mono: true },
      { key: "ref", label: "Write in remarks", value: paymentRef, mono: true },
    ];
    return (
      <div
        data-testid="escrow-bank-transfer-panel"
        aria-label="Pay by bank transfer"
        className="mt-3.5 pt-3.5 border-t border-[var(--border)] space-y-2.5"
      >
        <div className="space-y-0.5">
          <h3 className="text-[13px] font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>Or pay by bank transfer</span>
          </h3>
          <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
            UPI allows only ₹1 lakh a day, so send{" "}
            <strong className="font-mono tabular-nums text-[var(--ink-primary)]">
              {formatInr(plan.amountInr)}
            </strong>{" "}
            from your bank app.
          </p>
          <ul className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed list-disc pl-4">
            {plan.rails.map((rail) => (
              <li key={rail}>{railNotes[rail]}</li>
            ))}
          </ul>
        </div>

        {bank.isDemo && (
          <div
            role="note"
            data-testid="escrow-bank-demo-notice"
            className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--warn-bg)] text-[var(--warn-ink)] text-[11px] leading-snug"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Demo bank details. Do not send real money.</span>
          </div>
        )}

        <dl className="rounded-lg border border-[var(--border)] divide-y divide-[var(--border)] text-[12px]">
          {rows.map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-[var(--ink-muted)] shrink-0">{row.label}</dt>
              <dd className="flex items-center gap-2 min-w-0">
                <span
                  className={`text-right text-[var(--ink-primary)] ${
                    row.mono ? "font-mono tabular-nums break-all" : "font-medium truncate"
                  }`}
                >
                  {row.value}
                </span>
                {row.key !== "bank" && row.key !== "amount" && (
                  <button
                    type="button"
                    onClick={() => handleCopy(row.value, row.key, `${row.label} copied`)}
                    aria-label={`Copy ${row.label}`}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[var(--accent)] hover:bg-[var(--bg-subtle)] shrink-0"
                  >
                    {copiedField === row.key ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-[var(--ink-muted)]">
          A small token or booking amount (up to ₹1 lakh) can still be paid by UPI.
        </p>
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
                alt={`UPI QR code to pay ${formatInr(breakdown.qrAmountInr)} to GaadiClear for ${formattedPlate}`}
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
                <span>Or pay by UPI</span>
              </h3>
              <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {formattedPlate}
              </span>
            </div>
            <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
              Scan with any UPI app to pay{" "}
              <strong className="font-mono tabular-nums text-[var(--ink-primary)]">
                {formatInr(breakdown.qrAmountInr)}
              </strong>
              .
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
                Demo UPI ID. Do not send real money to{" "}
                <strong className="font-mono">{upiResult.payeeVpa}</strong>.
              </span>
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
                    data-testid="escrow-upi-copy-vpa-btn"
                    onClick={() => handleCopy(upiResult.payeeVpa, "vpa", "UPI ID copied")}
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
                onClick={() => handleCopy(upiResult.uri, "link", "UPI link copied")}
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
