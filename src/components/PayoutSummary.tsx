"use client";

import React, { useEffect, useRef, useState } from "react";
import { DealAnalysisResult } from "@/types/deal";
import {
  AlertTriangle,
  Check,
  Code2,
  FileDown,
  Lock,
  MoreHorizontal,
  RotateCcw,
} from "lucide-react";
import {
  formatCompactVehicleTitle,
  formatIndianPlate,
  formatInr,
  getPlainStatusMeta,
} from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { formatIstTimestamp } from "@/lib/logs/case-logs";
import { CarBrandLogo } from "@/components/CarBrandLogo";

interface VehicleAnchorCardProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
  showRawJson?: boolean;
  hidePayment?: boolean;
  isSold?: boolean;
  soldAt?: string | null;
  hasPendingChecks?: boolean;
  onDownloadPdf?: () => void;
  onToggleRawJson?: () => void;
  onReplayIntro?: () => void;
}

/**
 * Zone 2 — Dark Asphalt Vehicle Anchor Card
 * Visually separates the Finder Dock (Zone 1) from the Deal Audit Workspace (Zone 3)
 * and persists across all 4 audit steps without duplicating copy in Step 1.
 */
export const VehicleAnchorCard = React.memo(function VehicleAnchorCard({
  analysis,
  language,
  showRawJson = false,
  hidePayment = false,
  isSold = false,
  soldAt,
  hasPendingChecks = false,
  onDownloadPdf,
  onToggleRawJson,
  onReplayIntro,
}: VehicleAnchorCardProps) {
  const dict = getDictionary(language);
  const rawStatusMeta = getPlainStatusMeta(analysis.status);
  const needsPhysicalUploadBadge =
    !isSold && analysis.status === "READY_FOR_APPROVAL" && hasPendingChecks;
  const statusMeta = needsPhysicalUploadBadge
    ? { ...rawStatusMeta, tone: "amber" as const, label: "Upload Needed" }
    : rawStatusMeta;
  const localizedStatusLabel = needsPhysicalUploadBadge
    ? language === "hi"
      ? "दस्तावेज़ अपलोड करें"
      : language === "mr"
      ? "कागदपत्रे अपलोड करा"
      : "Upload Needed"
    : dict.statusLabels[analysis.status] || statusMeta.label;
  const formattedPlate = formatIndianPlate(analysis.vehicle_match.registration_number);
  const compactModelName = formatCompactVehicleTitle(analysis.vehicle_match.model_name);
  const shortBalanceLabel =
    language === "hi" ? "बकाया" : language === "mr" ? "बाकी" : "Balance";

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  const statusPillClass =
    statusMeta.tone === "emerald"
      ? "bg-[var(--anchor-ok-bg)] text-[var(--anchor-ok-ink)]"
      : statusMeta.tone === "amber"
      ? "bg-[var(--anchor-warn-bg)] text-[var(--anchor-warn-ink)]"
      : "bg-[var(--anchor-danger-bg)] text-[var(--anchor-danger-ink)]";

  return (
    <section
      aria-label="Active vehicle deal summary"
      className="gc-anchor-card rounded-xl px-3.5 sm:px-4 py-3 sm:py-3.5 overflow-visible space-y-2"
    >
      {/* Inset clipped 2px Signal Ochre top bar in dark mode (zero rounded-corner taper, zero dropdown clipping) */}
      <span aria-hidden="true" className="gc-anchor-accent-bar" />

      {/* Top Row: Single-Line Car Model + Angled SOLD Stamp + Verification Pill + Icon-Only PDF + Overflow Menu */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CarBrandLogo
            carName={analysis.vehicle_match.model_name}
            size="md"
            surface="dark"
          />
          <h2 className="text-[14px] sm:text-[16px] font-semibold tracking-[-0.02em] text-[var(--anchor-ink)] leading-snug min-w-0 truncate">
            {compactModelName}
          </h2>
          {isSold && (
            <span
              data-testid="deal-room-sold-stamp"
              className="inline-flex items-center px-2 py-0.5 rounded border-2 border-emerald-500 bg-emerald-500/15 text-emerald-400 font-mono text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-[0.12em] -rotate-2 whitespace-nowrap shrink-0 select-none"
            >
              SOLD · VERIFIED SETTLEMENT
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isSold ? (
            <span
              data-testid="deal-room-sold-pill"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] sm:text-[12px] font-bold whitespace-nowrap bg-emerald-500/18 text-emerald-400 border border-emerald-500/40"
            >
              <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" strokeWidth={2.75} aria-hidden="true" />
              <span>SOLD</span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md text-[11.5px] sm:text-[12px] font-medium whitespace-nowrap ${statusPillClass}`}
            >
              {statusMeta.tone === "emerald" && (
                <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              )}
              {statusMeta.tone === "amber" && (
                <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
              )}
              {statusMeta.tone === "rose" && (
                <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>{localizedStatusLabel}</span>
            </span>
          )}

          {onDownloadPdf && (
            <button
              type="button"
              onClick={onDownloadPdf}
              aria-label={dict.downloadSummary}
              title={dict.downloadSummary}
              className="w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg border border-[var(--anchor-border)] bg-[var(--anchor-btn-bg)] text-[var(--anchor-ink)] gc-hover-anchor-btn transition-colors"
            >
              <FileDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}

          {(onToggleRawJson || onReplayIntro) && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="More deal actions"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg border border-[var(--anchor-border)] bg-[var(--anchor-btn-bg)] text-[var(--anchor-muted)] hover:text-[var(--anchor-ink)] gc-hover-anchor-btn transition-colors"
              >
                <MoreHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-44 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-strong)] py-1 z-30"
                >
                  {onToggleRawJson && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleRawJson();
                      }}
                      className="w-full px-3 py-2 text-left text-[13px] font-medium text-[var(--ink-primary)] gc-hover-surface flex items-center gap-2"
                    >
                      <Code2 className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                      <span>{showRawJson ? dict.showSimpleView : dict.showRawJson}</span>
                    </button>
                  )}
                  {onReplayIntro && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onReplayIntro();
                      }}
                      className="w-full px-3 py-2 text-left text-[13px] font-medium text-[var(--ink-primary)] gc-hover-surface flex items-center gap-2"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                      <span>Replay Intro</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Spaced Indian Plate & Chassis (left) + Balance Micro-Label & Net Payable (right, hidden for Seller) */}
      <div className="relative flex items-baseline justify-between gap-2 pt-2 border-t border-[var(--anchor-border)]">
        <div className="font-mono text-[11.5px] sm:text-[12px] text-[var(--anchor-muted)] tabular-nums truncate min-w-0">
          {formattedPlate} · <span className="hidden sm:inline">Chassis </span>…
          {analysis.vehicle_match.chassis_last_5}
        </div>
        {hidePayment ? (
          <span
            data-testid="anchor-seller-mode-pill"
            className="text-[11px] font-medium text-[var(--anchor-muted)] whitespace-nowrap shrink-0"
          >
            RTO · Papers · Chat · Receipt
          </span>
        ) : (
          <div className="flex items-baseline gap-1.5 shrink-0">
            <span className="text-[11px] font-medium text-[var(--anchor-muted)]">
              <span className="sm:hidden">{isSold ? "Settled" : shortBalanceLabel}</span>
              <span className="hidden sm:inline">
                {isSold ? "Final Settled" : dict.finalPayableLabel}
              </span>
            </span>
            <span className="font-mono text-[15px] sm:text-[17px] font-semibold tabular-nums text-[var(--anchor-ink)] tracking-[-0.01em]">
              {formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr)}
            </span>
          </div>
        )}
      </div>

      {isSold && (
        <div
          role="status"
          data-testid="deal-completed-sold-banner"
          className="rounded-lg bg-emerald-500/12 border border-emerald-500/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px] font-medium text-emerald-400"
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <span>
              Deal Completed · Vehicle Marked SOLD
              {soldAt ? ` on ${formatIstTimestamp(soldAt)}` : ""}
            </span>
          </span>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-emerald-300/90">
            Locked
          </span>
        </div>
      )}
    </section>
  );
});

/**
 * Step 1 Ledger Strip — 3-column hairline breakdown (Deal | Token | Fines)
 * Directly on the warm stone canvas without repeating car title, plate, or balance.
 */
export const DealLedgerStrip = React.memo(function DealLedgerStrip({
  analysis,
  language,
}: {
  analysis: DealAnalysisResult;
  language: UiLanguage;
}) {
  const dict = getDictionary(language);
  const finesAmount = analysis.escrow_calculation.deductions_inr;
  const tokenAmount = analysis.extracted_records.token_paid_upi_inr;

  return (
    <section
      aria-label="Deal price breakdown"
      className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden"
    >
      <dl className="grid grid-cols-3 divide-x divide-[var(--border)]">
        <div className="px-3.5 py-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
            {dict.carPriceLabel}
          </dt>
          <dd className="text-[14px] font-mono font-semibold tabular-nums text-[var(--ink-primary)] mt-0.5">
            {formatInr(analysis.extracted_records.agreed_price_inr)}
          </dd>
        </div>

        <div className="px-3.5 py-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
            {dict.tokenPaidLabel}
          </dt>
          <dd className="text-[14px] font-mono font-semibold tabular-nums text-[var(--ink-primary)] mt-0.5">
            {tokenAmount > 0 ? `-${formatInr(tokenAmount)}` : formatInr(0)}
          </dd>
        </div>

        <div className="px-3.5 py-2.5">
          <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
            {dict.trafficFinesLabel}
          </dt>
          <dd
            className={`text-[14px] font-mono font-semibold tabular-nums mt-0.5 ${
              finesAmount > 0 ? "text-[var(--warn-ink)]" : "text-[var(--ink-primary)]"
            }`}
          >
            {finesAmount > 0 ? `-${formatInr(finesAmount)}` : formatInr(0)}
          </dd>
        </div>
      </dl>
    </section>
  );
});

export const PayoutSummary = VehicleAnchorCard;
