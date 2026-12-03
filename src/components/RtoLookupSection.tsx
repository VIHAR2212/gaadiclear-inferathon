"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  QUICK_SAMPLE_REGISTRATIONS,
  RtoVehicleRecord,
} from "@/lib/rto/lookup";
import { formatInr } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxBanner, AstryxButton, AstryxSurface } from "@/design-system/astryx/primitives";

interface RtoLookupSectionProps {
  language: UiLanguage;
}

export function RtoLookupSection({ language }: RtoLookupSectionProps) {
  const dict = getDictionary(language);
  const t = dict.rtoLookup;

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<RtoVehicleRecord | null>(null);

  const performLookup = async (rawReg: string) => {
    const trimmed = rawReg.trim();
    if (!trimmed) {
      setError(t.emptyError);
      setRecord(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/rto-lookup?reg=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.record) {
        setRecord(null);
        setError(data.error || t.emptyError);
        return;
      }
      setRecord(data.record as RtoVehicleRecord);
    } catch {
      setRecord(null);
      setError("Lookup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(query);
  };

  const handleSampleClick = (reg: string) => {
    setQuery(reg);
    performLookup(reg);
  };

  const handleClear = () => {
    setQuery("");
    setError(null);
    setRecord(null);
  };

  const statusMeta = record
    ? record.status === "CLEAR"
      ? {
          label: t.statusClear,
          toneClass: "text-[var(--ax-positive)]",
          Icon: CheckCircle2,
        }
      : record.status === "LOAN_ACTIVE"
      ? {
          label: t.statusLoanActive,
          toneClass: "text-[var(--ax-danger)]",
          Icon: ShieldAlert,
        }
      : record.status === "FINES_PENDING"
      ? {
          label: t.statusFinesPending,
          toneClass: "text-[var(--ax-warning)]",
          Icon: AlertTriangle,
        }
      : {
          label: t.statusOfficeMatched,
          toneClass: "text-[var(--ax-text-secondary)]",
          Icon: Building2,
        }
    : null;

  return (
    <AstryxSurface
      as="section"
      aria-labelledby="rto-lookup-heading"
      className="p-3.5 sm:p-5 mb-3.5 sm:mb-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 min-w-0">
          <h2
            id="rto-lookup-heading"
            className="text-sm sm:text-base font-semibold text-[var(--ax-text-primary)] whitespace-nowrap shrink-0"
          >
            {t.heading}
          </h2>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            {QUICK_SAMPLE_REGISTRATIONS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => handleSampleClick(sample)}
                className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-mono font-medium text-[var(--ax-text-secondary)] bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] hover:text-[var(--ax-text-primary)] hover:border-[var(--ax-border-strong)] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)]"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 w-full lg:w-auto lg:min-w-[380px]"
        >
          <input
            type="text"
            aria-label={t.heading}
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            placeholder={t.placeholder}
            maxLength={15}
            className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] font-mono text-xs sm:text-sm uppercase text-[var(--ax-text-primary)] placeholder-[var(--ax-text-muted)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
          />
          <AstryxButton type="submit" variant="primary" disabled={loading}>
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? t.searching : t.searchBtn}</span>
          </AstryxButton>
          {(record || error) && (
            <AstryxButton
              type="button"
              variant="ghost"
              onClick={handleClear}
              aria-label={t.clearBtn}
              className="px-2.5"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </AstryxButton>
          )}
        </form>
      </div>

      {error && (
        <div className="mt-3">
          <AstryxBanner tone="danger" description={error} role="alert" />
        </div>
      )}

      {record && statusMeta && (
        <div className="mt-5 pt-5 border-t border-[var(--ax-border)]">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--ax-border)]">
            <div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-lg font-bold font-mono tracking-tight text-[var(--ax-text-primary)]">
                  {record.formattedRegistration}
                </span>
                {record.modelName && (
                  <span className="text-sm font-semibold text-[var(--ax-text-secondary)]">
                    {record.modelName}
                  </span>
                )}
              </div>
              <div className="text-xs text-[var(--ax-text-muted)] mt-1">
                {record.rtoOffice} · {record.stateName}
              </div>
            </div>

            <div className={`inline-flex items-center gap-1.5 text-sm font-semibold shrink-0 ${statusMeta.toneClass}`}>
              <statusMeta.Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{statusMeta.label}</span>
            </div>
          </div>

          {record.matchedInRegistry ? (
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-4 pt-4">
              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">{t.ownerLabel}</dt>
                <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                  {record.ownerMasked}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">{t.fuelColorLabel}</dt>
                <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                  {record.fuelType} · {record.color}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">{t.chassisLabel}</dt>
                <dd className="text-sm font-semibold font-mono text-[var(--ax-text-primary)] mt-1">
                  ...{record.chassisLast5}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">{t.loanLabel}</dt>
                <dd
                  className={`text-sm font-semibold mt-1 ${
                    record.bankLoan?.active
                      ? "text-[var(--ax-danger)]"
                      : "text-[var(--ax-positive)]"
                  }`}
                >
                  {record.bankLoan?.active
                    ? `${record.bankLoan.financier} (${t.loanActiveShort})`
                    : record.bankLoan?.financier
                    ? `${record.bankLoan.financier} (${t.loanClosedShort})`
                    : t.noLoanShort}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">{t.finesLabel}</dt>
                <dd
                  className={`text-sm font-semibold font-mono tabular-nums mt-1 ${
                    (record.unpaidChallanInr || 0) > 0
                      ? "text-[var(--ax-warning)]"
                      : "text-[var(--ax-positive)]"
                  }`}
                >
                  {formatInr(record.unpaidChallanInr || 0)}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">{t.rcValidLabel}</dt>
                <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                  {record.rcValidUpto}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="pt-4 space-y-3">
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-3">
                <div>
                  <dt className="text-xs text-[var(--ax-text-muted)]">{t.rtoOfficeLabel}</dt>
                  <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                    {record.rtoOffice}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--ax-text-muted)]">{t.stateLabel}</dt>
                  <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                    {record.stateName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--ax-text-muted)]">{t.seriesLabel}</dt>
                  <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                    {record.seriesType}
                  </dd>
                </div>
              </dl>
              {record.note && (
                <p className="text-xs text-[var(--ax-text-secondary)]">{record.note}</p>
              )}
            </div>
          )}
        </div>
      )}
    </AstryxSurface>
  );
}
