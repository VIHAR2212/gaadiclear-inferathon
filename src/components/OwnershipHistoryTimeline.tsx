"use client";

import React, { useMemo } from "react";
import { DealAnalysisResult } from "@/types/deal";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import {
  formatOwnerOrdinal,
  resolveOwnershipHistory,
} from "@/lib/rto/ownership-history";

interface OwnershipHistoryTimelineProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
}

export const OwnershipHistoryTimeline = React.memo(function OwnershipHistoryTimeline({
  analysis,
  language,
}: OwnershipHistoryTimelineProps) {
  const dict = getDictionary(language);
  const t = dict.ownershipHistory;

  const summary = useMemo(
    () =>
      resolveOwnershipHistory(
        analysis.vehicle_match.registration_number,
        analysis.extracted_records.hypothecation
      ),
    [
      analysis.vehicle_match.registration_number,
      analysis.extracted_records.hypothecation,
    ]
  );

  const summaryToneClass =
    summary.riskTone === "positive"
      ? "text-[var(--ax-positive)]"
      : summary.riskTone === "warning"
      ? "text-[var(--ax-warning)]"
      : "text-[var(--ax-text-secondary)]";

  const previousLabel =
    summary.previousOwnersCount === 0
      ? t.zeroPrevious
      : summary.previousOwnersCount === 1
      ? t.onePrevious
      : t.multiPrevious.replace("{count}", String(summary.previousOwnersCount));

  const currentOrdinalLabel =
    language === "en"
      ? `${formatOwnerOrdinal(summary.currentOwnerSerial)} ${t.ownerWord}`
      : `${t.ownerWord} #${summary.currentOwnerSerial}`;

  const desktopGridClass =
    summary.entries.length === 1
      ? "sm:grid-cols-2"
      : summary.entries.length === 2
      ? "sm:grid-cols-2"
      : "sm:grid-cols-3";

  return (
    <section
      aria-labelledby="ownership-history-heading"
      className="pt-4 sm:pt-5 border-t border-[var(--ax-border)]"
    >
      {/* Header Row: Title + Unboxed Previous-Owner Summary + RTO Metadata */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-3 mb-3.5 sm:mb-4">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3
            id="ownership-history-heading"
            className="text-sm font-semibold text-[var(--ax-text-primary)]"
          >
            {t.heading}
          </h3>
          <span className="text-xs text-[var(--ax-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className={`text-xs font-semibold tabular-nums ${summaryToneClass}`}>
            {currentOrdinalLabel} ({previousLabel})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--ax-text-muted)]">
          <span>{summary.rtoOffice}</span>
          {summary.rcValidUpto && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {t.rcValidPrefix} {summary.rcValidUpto}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Mobile (< sm): Compact Vertical Connected Timeline */}
      <ol
        aria-label={t.heading}
        className="sm:hidden relative space-y-3.5 pl-7"
      >
        {summary.entries.map((entry, idx) => {
          const isLast = idx === summary.entries.length - 1;
          const dateRange = `${entry.acquiredDate} – ${
            entry.transferredDate || t.presentLabel
          }`;
          return (
            <li key={`${entry.ownerSerial}-${entry.ownerMasked}`} className="relative">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute left-[-19px] top-6 bottom-[-18px] w-[1.5px] bg-[var(--ax-border-strong)]"
                />
              )}
              <span
                aria-hidden="true"
                className={`absolute left-[-28px] top-0.5 w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold tabular-nums border ${
                  entry.isCurrent
                    ? "bg-[var(--ax-accent)] text-[var(--ax-accent-fg)] border-[var(--ax-accent)]"
                    : "bg-[var(--ax-surface)] text-[var(--ax-text-secondary)] border-[var(--ax-border-strong)]"
                }`}
              >
                {entry.ownerSerial}
              </span>

              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[var(--ax-text-primary)]">
                    {entry.ownerMasked}
                  </span>
                  <span className="text-[11px] text-[var(--ax-text-muted)] ml-1.5">
                    {entry.isCurrent ? t.currentSeller : t.previousOwner}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[var(--ax-text-muted)] tabular-nums shrink-0">
                  {dateRange}
                </span>
              </div>

              <div className="text-xs text-[var(--ax-text-secondary)] mt-0.5 leading-snug">
                {entry.ownerType}
                {entry.transferNote ? ` · ${entry.transferNote}` : ""}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Desktop (sm+): Horizontal Connected Editorial Ledger Timeline */}
      <ol
        aria-label={t.heading}
        className={`hidden sm:grid ${desktopGridClass} gap-4 relative`}
      >
        {summary.entries.map((entry, idx) => {
          const isLast = idx === summary.entries.length - 1;
          const dateRange = `${entry.acquiredDate} – ${
            entry.transferredDate || t.presentLabel
          }`;
          const showTrailingConnector =
            !isLast || (summary.entries.length === 1 && summary.matchedInRto);

          return (
            <li
              key={`${entry.ownerSerial}-${entry.ownerMasked}`}
              className="relative min-w-0"
            >
              {/* Node + horizontal connector rail */}
              <div className="flex items-center gap-2 mb-2.5">
                <span
                  aria-hidden="true"
                  className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold tabular-nums border shrink-0 ${
                    entry.isCurrent
                      ? "bg-[var(--ax-accent)] text-[var(--ax-accent-fg)] border-[var(--ax-accent)]"
                      : "bg-[var(--ax-surface)] text-[var(--ax-text-secondary)] border-[var(--ax-border-strong)]"
                  }`}
                >
                  {entry.ownerSerial}
                </span>
                <span className="text-[11px] font-semibold text-[var(--ax-text-muted)] whitespace-nowrap">
                  {entry.isCurrent ? t.currentSeller : t.previousOwner}
                </span>
                {showTrailingConnector && (
                  <span
                    aria-hidden="true"
                    className={`h-[1.5px] flex-1 ${
                      entry.isCurrent
                        ? "border-t border-dashed border-[var(--ax-border-strong)]"
                        : "bg-[var(--ax-border-strong)]"
                    }`}
                  />
                )}
              </div>

              <div className="pr-2">
                <div className="text-xs sm:text-sm font-semibold text-[var(--ax-text-primary)] truncate">
                  {entry.ownerMasked}
                </div>
                <div className="font-mono text-[11px] text-[var(--ax-text-muted)] tabular-nums mt-0.5">
                  {dateRange} · {entry.ownerType}
                </div>
                {entry.transferNote && (
                  <p className="text-xs text-[var(--ax-text-secondary)] mt-1 leading-snug">
                    {entry.transferNote}
                  </p>
                )}
              </div>
            </li>
          );
        })}

        {/* For Single-Owner cars on Desktop, show the upcoming Buyer Transfer milestone right next to Owner 1 */}
        {summary.entries.length === 1 && summary.matchedInRto && (
          <li className="relative min-w-0">
            <div className="flex items-center gap-2 mb-2.5">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold tabular-nums border border-dashed border-[var(--ax-border-strong)] bg-[var(--ax-surface-subtle)] text-[var(--ax-text-muted)] shrink-0"
              >
                2
              </span>
              <span className="text-[11px] font-semibold text-[var(--ax-text-muted)] whitespace-nowrap">
                {t.upcomingTransfer}
              </span>
            </div>

            <div className="pr-2">
              <div className="text-xs sm:text-sm font-semibold text-[var(--ax-text-secondary)]">
                {t.buyerNextLabel}
              </div>
              <div className="font-mono text-[11px] text-[var(--ax-text-muted)] mt-0.5">
                {t.form2930Label}
              </div>
              <p className="text-xs text-[var(--ax-text-muted)] mt-1 leading-snug">
                {t.singleOwnerBenefit}
              </p>
            </div>
          </li>
        )}
      </ol>
    </section>
  );
});
