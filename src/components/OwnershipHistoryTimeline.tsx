"use client";

import React, { useMemo } from "react";
import { DealAnalysisResult } from "@/types/deal";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import {
  formatOwnerOrdinal,
  resolveOwnershipHistory,
} from "@/lib/rto/ownership-history";
import { formatRedactedPiiFooter } from "@/lib/ui/plain-labels";

interface OwnershipHistoryTimelineProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
}

function compactYearOnly(dateStr: string): string {
  const yearMatch = dateStr.match(/\b(19|20)\d{2}\b/);
  return yearMatch ? yearMatch[0] : dateStr;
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

  const piiFooter = useMemo(
    () => formatRedactedPiiFooter(analysis.extracted_records.pii_redacted_fields),
    [analysis.extracted_records.pii_redacted_fields]
  );

  const formatSerial = (serial: number) =>
    language === "en"
      ? `${formatOwnerOrdinal(serial)} ${t.ownerWord}`
      : `${t.ownerWord} #${serial}`;

  return (
    <section
      aria-label={t.heading}
      className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden"
    >
      {/* Flat Owner & RC rows — zero blue wash, zero NOC duplication, zero owner truncation at 360px */}
      <ol className="divide-y divide-[var(--border)]">
        {summary.entries.map((entry) => {
          const fullDateRange = `${entry.acquiredDate}–${
            entry.transferredDate || t.presentLabel
          }`;
          const compactDateRange = `${compactYearOnly(entry.acquiredDate)}–${
            entry.transferredDate ? compactYearOnly(entry.transferredDate) : t.presentLabel
          }`;

          return (
            <li
              key={`${entry.ownerSerial}-${entry.ownerMasked}`}
              className="px-4 py-2.5 space-y-0.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0 text-[13px] font-semibold text-[var(--ink-primary)]">
                  <span>{formatSerial(entry.ownerSerial)}</span>
                  <span aria-hidden="true" className="mx-1 text-[var(--ink-muted)] font-normal">
                    ·
                  </span>
                  <span>{entry.ownerMasked}</span>
                </div>
                <span className="font-mono text-[11.5px] text-[var(--ink-muted)] tabular-nums shrink-0 whitespace-nowrap">
                  <span className="sm:hidden">{compactDateRange}</span>
                  <span className="hidden sm:inline">{fullDateRange}</span>
                </span>
              </div>

              <div className="text-[12px] text-[var(--ink-secondary)]">
                {entry.isCurrent && summary.rcValidUpto
                  ? `${t.rcValidPrefix} ${summary.rcValidUpto} · ${entry.rtoOffice || entry.ownerType}`
                  : `${entry.ownerType} · ${entry.rtoOffice}`}
              </div>
            </li>
          );
        })}
      </ol>

      {piiFooter && (
        <div className="px-4 py-2 border-t border-[var(--border)] font-mono text-[10.5px] sm:text-[11.5px] tracking-[-0.02em] text-[var(--ink-muted)] leading-snug flex flex-wrap items-center gap-x-1 gap-y-0.5">
          {piiFooter.split(" · ").map((part, idx) => (
            <React.Fragment key={part}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span className="whitespace-nowrap">{part}</span>
            </React.Fragment>
          ))}
        </div>
      )}
    </section>
  );
});
