"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Check, RotateCcw, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { DealAnalysisResult, DemoCasePreset } from "@/types/deal";
import {
  compareDealWithVahanKundli,
  VahanCarKundli,
} from "@/lib/rto/kundli";
import {
  formatIndianPlate,
  formatInr,
  getPlainScenarioMeta,
} from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { useToast } from "@/components/ToastProvider";
import { CarBrandLogo } from "@/components/CarBrandLogo";
import { getCachedRtoLookup, setCachedRtoLookup } from "@/lib/cache/client-cache";

interface RtoFinderDockControlsProps {
  language: UiLanguage;
  presets: readonly DemoCasePreset[];
  selectedPresetId: string | null;
  loadingPreset?: boolean;
  kundli: VahanCarKundli | null;
  onKundliChange: (next: VahanCarKundli | null) => void;
  onSelectPreset: (preset: DemoCasePreset) => void;
  onResetDemo?: () => void;
  resettingDemo?: boolean;
}

/**
 * Zone 1 Controls — HSRP License Plate Input + Combined Demo Case Chip Row
 * Rendered directly inside the full-bleed white Finder Dock.
 */
export function RtoFinderDockControls({
  language,
  presets,
  selectedPresetId,
  loadingPreset = false,
  kundli,
  onKundliChange,
  onSelectPreset,
  onResetDemo,
  resettingDemo = false,
}: RtoFinderDockControlsProps) {
  const dict = getDictionary(language);
  const t = dict.rtoLookup;
  const toast = useToast();

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const performLookup = async (rawReg: string) => {
    const trimmed = rawReg.trim();
    if (!trimmed) {
      onKundliChange(null);
      toast.error(dict.toasts.rtoLookupFailedTitle, t.emptyError);
      return;
    }

    const cached = getCachedRtoLookup(trimmed);
    if (cached) {
      onKundliChange(cached);
      setQuery(formatIndianPlate(cached.registrationNumber));
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/rto-lookup?reg=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.kundli) {
        onKundliChange(null);
        toast.error(dict.toasts.rtoLookupFailedTitle, data.error || t.emptyError);
        return;
      }
      const nextKundli = data.kundli as VahanCarKundli;
      setCachedRtoLookup(trimmed, nextKundli);
      onKundliChange(nextKundli);
      setQuery(formatIndianPlate(nextKundli.registrationNumber));
    } catch {
      onKundliChange(null);
      toast.error(dict.toasts.rtoLookupFailedTitle, "Lookup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(query);
  };

  const handleClear = () => {
    setQuery("");
    onKundliChange(null);
  };

  return (
    <div className="space-y-2.5">
      {/* HSRP License Plate Input (48px height, 26px blue IND strip — ONLY blue permitted in UI) */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center h-12 rounded-[10px] bg-[var(--bg-surface)] border-[1.5px] border-[var(--border-strong)] focus-within:border-[var(--accent)] overflow-hidden transition-colors"
      >
        <div
          aria-hidden="true"
          className="w-[26px] self-stretch bg-[var(--hsrp-blue)] flex flex-col items-center justify-center gap-0.5 shrink-0 select-none"
        >
          <span className="w-2.5 h-2.5 rounded-full border border-white/80 flex items-center justify-center">
            <span className="w-0.5 h-0.5 rounded-full bg-white" />
          </span>
          <span className="text-[8px] font-bold tracking-[0.05em] text-white leading-none">
            IND
          </span>
        </div>

        <input
          type="text"
          aria-label="Vehicle registration number"
          value={query}
          onChange={(e) => setQuery(e.target.value.toUpperCase())}
          placeholder="MH 03 B 2651"
          maxLength={15}
          autoComplete="off"
          spellCheck={false}
          className="flex-1 min-w-0 h-full px-3 bg-transparent font-mono text-[15px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] placeholder:font-medium focus:outline-none focus-visible:shadow-none"
        />

        {kundli && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={t.clearBtn}
            className="w-9 h-9 mr-0.5 inline-flex items-center justify-center rounded-[7px] text-[var(--ink-muted)] gc-hover-ink gc-hover-surface shrink-0 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="submit"
          disabled={loading}
          className="h-9 px-3.5 mr-[5px] rounded-[7px] bg-[var(--cta-bg)] text-[var(--cta-ink)] text-xs font-medium whitespace-nowrap shrink-0 gc-hover-cta disabled:opacity-45 transition-opacity"
        >
          {loading ? t.searching : dict.checkBtn}
        </button>
      </form>

      {kundli && (
        <p
          role="note"
          data-testid="simulated-vahan-notice"
          className="text-[11px] leading-snug text-[var(--ink-muted)]"
        >
          Simulated Vahan data for this demo. Owner, loan, challan, insurance and PUC details are
          generated from the plate number and are not fetched from the Government Vahan database.
        </p>
      )}

      {/* Compact Case Switcher Bar — shown ONLY when a case is open, wrapped cleanly so the 5th pill never clips */}
      {selectedPresetId !== null && (
        <div
          role="tablist"
          aria-label="Active vehicle cases"
          className="hidden md:flex flex-wrap items-center gap-2 pt-0.5"
        >
          {presets.map((preset, idx) => {
            const isSelected = preset.id === selectedPresetId;
            const localized = dict.scenarios[preset.id];
            const fallback = getPlainScenarioMeta(preset.id, preset.title, idx);
            const shortTitle = localized?.title || fallback.plainTitle;
            const plate = preset.expectedResult.vehicle_match.registration_number;

            return (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                disabled={loadingPreset && isSelected}
                onClick={() => {
                  onKundliChange(null);
                  onSelectPreset(preset);
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                  isSelected
                    ? "bg-[var(--accent-soft)] text-[var(--ink-primary)] border-[1.5px] border-[var(--accent)]"
                    : "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border)] gc-hover-ink"
                }`}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
                  />
                )}
                <span className="font-mono text-[11.5px] tracking-tight">{plate}</span>
                <span aria-hidden="true" className="text-[var(--ink-muted)]">
                  ·
                </span>
                <span>{shortTitle}</span>
              </button>
            );
          })}

          {onResetDemo && (
            <button
              type="button"
              data-testid="reset-demo-btn"
              disabled={resettingDemo}
              onClick={onResetDemo}
              title="Reset Cases 1–5 back to their initial judge demo state"
              className="min-h-[34px] px-2.5 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 bg-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-dashed border-[var(--border-strong)] hover:border-[var(--accent)] disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{resettingDemo ? "Resetting..." : "Reset Demo"}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Optional Ad-Hoc Vahan Car Kundli + 2FA Result Cards
 * Rendered directly on the warm stone canvas below Zone 1 whenever a plate lookup is active.
 */
export function VahanKundliResults({
  language,
  kundli,
  activeAnalysis,
}: {
  language: UiLanguage;
  kundli: VahanCarKundli;
  activeAnalysis?: DealAnalysisResult | null;
}) {
  const dict = getDictionary(language);
  const t = dict.rtoLookup;

  const statusMeta = useMemo(() => {
    if (kundli.loanActive) {
      return {
        label: t.statusLoanActive,
        pillClass: "bg-[var(--danger-bg)] text-[var(--danger-ink)]",
        Icon: ShieldAlert,
      };
    }
    if (kundli.pendingChallanAmountInr > 0) {
      return {
        label: t.statusFinesPending,
        pillClass: "bg-[var(--warn-bg)] text-[var(--warn-ink)]",
        Icon: AlertTriangle,
      };
    }
    return {
      label: t.statusClear,
      pillClass: "bg-[var(--ok-bg)] text-[var(--ok-ink)]",
      Icon: Check,
    };
  }, [kundli, t.statusClear, t.statusFinesPending, t.statusLoanActive]);

  const twoFactorResult = useMemo(
    () => compareDealWithVahanKundli(kundli, activeAnalysis),
    [kundli, activeAnalysis]
  );

  return (
    <div data-testid="vahan-kundli-card" className="space-y-3">
      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden">
        <div className="px-4 py-3.5 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CarBrandLogo carName={kundli.carModel} size="sm" />
              <div className="text-[15px] font-semibold text-[var(--ink-primary)] leading-snug">
                {kundli.carModel}
              </div>
            </div>
            <div className="font-mono text-[12px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
              {formatIndianPlate(kundli.registrationNumber)} · {kundli.rtoOffice} ·{" "}
              {kundli.ownershipSerial}
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium shrink-0 ${statusMeta.pillClass}`}
          >
            <statusMeta.Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{statusMeta.label}</span>
          </span>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
          <div className="px-4 py-2.5">
            <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
              Registered Owner
            </dt>
            <dd className="text-[13px] font-semibold text-[var(--ink-primary)] mt-0.5">
              {kundli.ownerName}
            </dd>
          </div>
          <div className="px-4 py-2.5">
            <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
              Bank Loan
            </dt>
            <dd
              className={`text-[13px] font-semibold mt-0.5 ${
                kundli.loanActive ? "text-[var(--danger-ink)]" : "text-[var(--ok-ink)]"
              }`}
            >
              {kundli.loanActive
                ? `${kundli.hypothecationBank} (Active)`
                : kundli.hypothecationBank}
            </dd>
          </div>
          <div className="px-4 py-2.5">
            <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
              e-Challans
            </dt>
            <dd
              className={`text-[13px] font-mono font-semibold tabular-nums mt-0.5 ${
                kundli.pendingChallanAmountInr > 0
                  ? "text-[var(--warn-ink)]"
                  : "text-[var(--ink-primary)]"
              }`}
            >
              {kundli.pendingChallanCount} · {formatInr(kundli.pendingChallanAmountInr)}
            </dd>
          </div>
          <div className="px-4 py-2.5">
            <dt className="text-[11px] font-medium text-[var(--ink-muted)]">
              Insurance &amp; PUC
            </dt>
            <dd className="text-[12px] font-medium text-[var(--ink-primary)] mt-0.5">
              {kundli.insuranceValidTill} ·{" "}
              <span className="text-[var(--ok-ink)]">{kundli.blacklistStatus}</span>
            </dd>
          </div>
        </dl>
      </div>

      <div
        data-testid="vahan-2fa-banner"
        role="status"
        className={`rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-l-[3px] px-4 py-3 space-y-2 ${
          twoFactorResult.status === "VERIFIED"
            ? "border-l-[var(--ok-ink)]"
            : "border-l-[var(--danger-ink)]"
        }`}
      >
        <div className="flex items-center gap-2">
          {twoFactorResult.status === "VERIFIED" ? (
            <ShieldCheck
              className="w-4 h-4 shrink-0 text-[var(--ok-ink)]"
              aria-hidden="true"
            />
          ) : (
            <ShieldAlert
              className="w-4 h-4 shrink-0 text-[var(--danger-ink)]"
              aria-hidden="true"
            />
          )}
          <span
            className={`text-[13px] font-semibold ${
              twoFactorResult.status === "VERIFIED"
                ? "text-[var(--ok-ink)]"
                : "text-[var(--danger-ink)]"
            }`}
          >
            {twoFactorResult.headline}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px] pt-1 border-t border-[var(--border)]">
          <div>
            <dt className="text-[var(--ink-muted)]">{twoFactorResult.factor1Label}</dt>
            <dd className="text-[var(--ink-primary)] font-medium mt-0.5">
              {twoFactorResult.factor1Detail}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--ink-muted)]">{twoFactorResult.factor2Label}</dt>
            <dd className="text-[var(--ink-primary)] font-medium mt-0.5">
              {twoFactorResult.factor2Detail}
            </dd>
          </div>
        </dl>

        <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
          {twoFactorResult.reason}
        </p>
      </div>
    </div>
  );
}
