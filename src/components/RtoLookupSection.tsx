"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { DealAnalysisResult } from "@/types/deal";
import { QUICK_SAMPLE_REGISTRATIONS } from "@/lib/rto/lookup";
import {
  compareDealWithVahanKundli,
  VahanCarKundli,
} from "@/lib/rto/kundli";
import { formatInr } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxButton, AstryxSurface } from "@/design-system/astryx/primitives";
import { HsrpPlateBadge } from "@/components/HsrpPlateBadge";
import { useToast } from "@/components/ToastProvider";

interface RtoLookupSectionProps {
  language: UiLanguage;
  activeAnalysis?: DealAnalysisResult | null;
}

const KUNDLI_QUICK_CHIPS = [
  ...QUICK_SAMPLE_REGISTRATIONS,
  "MH03B2651",
] as const;

export function RtoLookupSection({ language, activeAnalysis }: RtoLookupSectionProps) {
  const dict = getDictionary(language);
  const t = dict.rtoLookup;
  const toast = useToast();

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [kundli, setKundli] = useState<VahanCarKundli | null>(null);

  const performLookup = async (rawReg: string) => {
    const trimmed = rawReg.trim();
    if (!trimmed) {
      setKundli(null);
      toast.error(dict.toasts.rtoLookupFailedTitle, t.emptyError);
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`/api/rto-lookup?reg=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.kundli) {
        setKundli(null);
        toast.error(dict.toasts.rtoLookupFailedTitle, data.error || t.emptyError);
        return;
      }
      setKundli(data.kundli as VahanCarKundli);
    } catch {
      setKundli(null);
      toast.error(dict.toasts.rtoLookupFailedTitle, "Lookup failed. Please try again.");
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
    setKundli(null);
  };

  const statusMeta = useMemo(() => {
    if (!kundli) return null;
    if (kundli.loanActive) {
      return {
        label: t.statusLoanActive,
        toneClass: "text-[var(--ax-danger)]",
        Icon: ShieldAlert,
      };
    }
    if (kundli.pendingChallanAmountInr > 0) {
      return {
        label: t.statusFinesPending,
        toneClass: "text-[var(--ax-warning)]",
        Icon: AlertTriangle,
      };
    }
    return {
      label: t.statusClear,
      toneClass: "text-[var(--ax-positive)]",
      Icon: CheckCircle2,
    };
  }, [kundli, t.statusClear, t.statusFinesPending, t.statusLoanActive]);

  const twoFactorResult = useMemo(
    () => (kundli ? compareDealWithVahanKundli(kundli, activeAnalysis) : null),
    [kundli, activeAnalysis]
  );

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
            {KUNDLI_QUICK_CHIPS.map((sample) => (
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
            placeholder="E.g. MH03B2651 or MH12AB4589"
            maxLength={15}
            className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] font-mono text-xs sm:text-sm uppercase text-[var(--ax-text-primary)] placeholder-[var(--ax-text-muted)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
          />
          <AstryxButton type="submit" variant="primary" disabled={loading}>
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? t.searching : t.searchBtn}</span>
          </AstryxButton>
          {kundli && (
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

      {kundli && statusMeta && twoFactorResult && (
        <div
          data-testid="vahan-kundli-card"
          className="mt-4 pt-4 border-t border-[var(--ax-border)] space-y-4"
        >
          {/* Official Vahan Car Kundli Card */}
          <div className="rounded-xl bg-[var(--ax-surface-subtle)]/80 border border-[var(--ax-border)] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--ax-border)]">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--ax-text-muted)]">
                  Official Vahan Car Kundli · {kundli.rtoOffice} · {kundli.state}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2">
                  <HsrpPlateBadge
                    registrationNumber={kundli.registrationNumber}
                    size="md"
                    format="spaced"
                  />
                  <span className="text-sm sm:text-base font-semibold text-[var(--ax-text-primary)]">
                    {kundli.carModel}
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-[var(--ax-surface)] border border-[var(--ax-border-strong)] text-[var(--ax-text-primary)]">
                    {kundli.ownershipSerial}
                  </span>
                </div>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 text-sm font-semibold shrink-0 ${statusMeta.toneClass}`}
              >
                <statusMeta.Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{statusMeta.label}</span>
              </div>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-4">
              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">Registered Owner</dt>
                <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                  {kundli.ownerName}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">Bank Loan Status</dt>
                <dd
                  className={`text-sm font-semibold mt-1 ${
                    kundli.loanActive
                      ? "text-[var(--ax-danger)]"
                      : "text-[var(--ax-positive)]"
                  }`}
                >
                  {kundli.loanActive
                    ? `${kundli.hypothecationBank} (Active)`
                    : kundli.hypothecationBank}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">Pending e-Challans</dt>
                <dd
                  className={`text-sm font-semibold font-mono tabular-nums mt-1 ${
                    kundli.pendingChallanAmountInr > 0
                      ? "text-[var(--ax-warning)]"
                      : "text-[var(--ax-positive)]"
                  }`}
                >
                  {kundli.pendingChallanCount} · {formatInr(kundli.pendingChallanAmountInr)}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">Insurance Status</dt>
                <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                  {kundli.insuranceValidTill}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[var(--ax-text-muted)]">PUC &amp; Blacklist</dt>
                <dd className="text-sm font-semibold text-[var(--ax-text-primary)] mt-1">
                  {kundli.pucValidTill} ·{" "}
                  <span className="text-[var(--ax-positive)]">{kundli.blacklistStatus}</span>
                </dd>
              </div>
            </dl>
          </div>

          {/* 2FA Verification Banner: Factor 1 (Seller WhatsApp Docs) vs Factor 2 (Official Vahan Kundli) */}
          <div
            data-testid="vahan-2fa-banner"
            role="status"
            className={`rounded-xl border p-3.5 sm:p-4 space-y-2.5 ${
              twoFactorResult.status === "VERIFIED"
                ? "bg-[var(--ax-positive-subtle)] border-[var(--ax-positive)]/40"
                : "bg-[var(--ax-danger-subtle)] border-[var(--ax-danger)]/40"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {twoFactorResult.status === "VERIFIED" ? (
                <ShieldCheck
                  className="w-4 h-4 shrink-0 text-[var(--ax-positive)]"
                  aria-hidden="true"
                />
              ) : (
                <ShieldAlert
                  className="w-4 h-4 shrink-0 text-[var(--ax-danger)]"
                  aria-hidden="true"
                />
              )}
              <span
                className={`text-sm font-semibold ${
                  twoFactorResult.status === "VERIFIED"
                    ? "text-[var(--ax-positive)]"
                    : "text-[var(--ax-danger)]"
                }`}
              >
                {twoFactorResult.headline}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg bg-[var(--ax-canvas)]/70 border border-[var(--ax-border)] px-3 py-2">
                <div className="text-[var(--ax-text-muted)] font-medium">
                  {twoFactorResult.factor1Label}
                </div>
                <div className="text-[var(--ax-text-primary)] font-medium mt-0.5">
                  {twoFactorResult.factor1Detail}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--ax-canvas)]/70 border border-[var(--ax-border)] px-3 py-2">
                <div className="text-[var(--ax-text-muted)] font-medium">
                  {twoFactorResult.factor2Label}
                </div>
                <div className="text-[var(--ax-text-primary)] font-medium mt-0.5">
                  {twoFactorResult.factor2Detail}
                </div>
              </div>
            </div>

            <p className="text-xs text-[var(--ax-text-secondary)] leading-relaxed">
              {twoFactorResult.reason}
            </p>
          </div>
        </div>
      )}
    </AstryxSurface>
  );
}
