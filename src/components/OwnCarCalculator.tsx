"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { CustomDealInput, evaluateCustomCarDeal } from "@/lib/calculator/deal-calculator";
import {
  evaluateOwnCar2FA,
  normalizeIndianPlate,
  parseFlexibleIndianPlate,
  VahanCarKundli,
} from "@/lib/rto/kundli";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { formatInr } from "@/lib/ui/plain-labels";
import {
  AstryxBanner,
  AstryxButton,
  AstryxSegmentedControl,
  AstryxSurface,
} from "@/design-system/astryx/primitives";

const DEFAULT_INPUT: CustomDealInput = {
  registrationNumber: "MH12DE1433",
  modelName: "Maruti Swift VXI 2021",
  agreedPriceInr: 525000,
  tokenPaidInr: 25000,
  unpaidChallanInr: 1500,
  hasActiveBankLoan: true,
  bankName: "HDFC Bank",
  hasForm35Noc: false,
};

export function OwnCarCalculator({ language }: { language: UiLanguage }) {
  const dict = getDictionary(language);
  const c = dict.calculator;

  const [form, setForm] = useState<CustomDealInput>(DEFAULT_INPUT);
  const [copied, setCopied] = useState(false);

  const [kundli, setKundli] = useState<VahanCarKundli | null>(null);
  const [fetchingKundli, setFetchingKundli] = useState(false);
  const [kundliError, setKundliError] = useState<string | null>(null);

  const activeAbortRef = useRef<AbortController | null>(null);
  const lastFetchedPlateRef = useRef<string>("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const evaluation = useMemo(() => evaluateCustomCarDeal(form, language), [form, language]);
  const own2FA = useMemo(
    () => (kundli ? evaluateOwnCar2FA(kundli, form) : null),
    [kundli, form]
  );

  const fetchCarKundli = useCallback(async (rawReg: string, explicit = false) => {
    const normalized = normalizeIndianPlate(rawReg);
    if (!normalized) {
      if (explicit) {
        setKundliError("Enter a car number like MH03B2651.");
      }
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setFetchingKundli(true);
    setKundliError(null);

    try {
      const res = await fetch(`/api/rto-lookup?reg=${encodeURIComponent(normalized)}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;

      if (!res.ok || !data.ok || !data.kundli) {
        setKundli(null);
        if (explicit) {
          setKundliError(data.error || "Could not find details for that car number.");
        }
        return;
      }

      const fetched = data.kundli as VahanCarKundli;
      lastFetchedPlateRef.current = fetched.registrationNumber;
      setKundli(fetched);
      setKundliError(null);

      // Auto-populate Car Model, Pending Fines, Active Bank Loan, and Bank Name from Vahan Kundli
      setForm((prev) => ({
        ...prev,
        modelName: fetched.carModel,
        unpaidChallanInr: fetched.pendingChallanAmountInr,
        hasActiveBankLoan: fetched.loanActive,
        bankName: fetched.loanActive ? fetched.hypothecationBank : "",
        hasForm35Noc: !fetched.loanActive,
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (explicit) {
        setKundliError("No internet connection. Please try again.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setFetchingKundli(false);
      }
    }
  }, []);

  // Auto-fetch Full Car Kundli 600ms after user stops typing any valid Indian plate
  useEffect(() => {
    const parsed = parseFlexibleIndianPlate(form.registrationNumber);
    if (!parsed.valid || !parsed.canonical) {
      return;
    }
    if (parsed.canonical === lastFetchedPlateRef.current) {
      return;
    }

    const timer = setTimeout(() => {
      fetchCarKundli(parsed.canonical!, false);
    }, 600);

    return () => clearTimeout(timer);
  }, [form.registrationNumber, fetchCarKundli]);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleReset = () => {
    activeAbortRef.current?.abort();
    lastFetchedPlateRef.current = "";
    setKundli(null);
    setKundliError(null);
    setForm(DEFAULT_INPUT);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(evaluation.whatsappMessage);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted sandbox; silently ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      <AstryxSurface
        as="section"
        aria-labelledby="calc-heading"
        className="lg:col-span-5 p-6 md:p-7 lg:sticky lg:top-[68px]"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--ax-border)]">
          <h2 id="calc-heading" className="text-lg font-semibold text-[var(--ax-text-primary)]">
            {c.heading}
          </h2>
          <AstryxButton variant="ghost" onClick={handleReset} aria-label={c.resetBtn}>
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            {c.resetBtn}
          </AstryxButton>
        </div>

        <div className="mt-5 space-y-4">
          <div className="space-y-4">
            <div>
              <label
                htmlFor="own-reg"
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
              >
                {c.regLabel}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="own-reg"
                  type="text"
                  value={form.registrationNumber}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      registrationNumber: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="E.g. MH03B2651 or MH12AB4589"
                  maxLength={15}
                  className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm font-mono uppercase text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
                />
                <AstryxButton
                  type="button"
                  variant="secondary"
                  disabled={fetchingKundli}
                  onClick={() => fetchCarKundli(form.registrationNumber, true)}
                  className="min-h-[42px] px-3.5 text-xs shrink-0"
                >
                  {fetchingKundli ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Getting...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Get Details</span>
                    </>
                  )}
                </AstryxButton>
              </div>
              {kundliError && (
                <p className="text-xs text-[var(--ax-danger)] mt-1.5" role="alert">
                  {kundliError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="own-model"
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
              >
                {c.modelLabel}
              </label>
              <input
                id="own-model"
                type="text"
                value={form.modelName}
                onChange={(e) => setForm((prev) => ({ ...prev, modelName: e.target.value }))}
                placeholder="Maruti Swift VXI 2021"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-2 gap-4 items-end">
            <div className="lg:col-span-2">
              <label
                htmlFor="own-price"
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
              >
                {c.priceLabel}
              </label>
              <input
                id="own-price"
                type="number"
                min={0}
                step={5000}
                value={form.agreedPriceInr}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, agreedPriceInr: Number(e.target.value) || 0 }))
                }
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm font-mono tabular-nums text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
              />
            </div>

            <div>
              <label
                htmlFor="own-token"
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5 whitespace-nowrap"
              >
                {c.tokenLabel}
              </label>
              <input
                id="own-token"
                type="number"
                min={0}
                step={5000}
                value={form.tokenPaidInr}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, tokenPaidInr: Number(e.target.value) || 0 }))
                }
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm font-mono tabular-nums text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
              />
            </div>

            <div>
              <label
                htmlFor="own-challan"
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5 whitespace-nowrap"
              >
                {c.challanLabel}
              </label>
              <input
                id="own-challan"
                type="number"
                min={0}
                step={500}
                value={form.unpaidChallanInr}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, unpaidChallanInr: Number(e.target.value) || 0 }))
                }
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm font-mono tabular-nums text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--ax-border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium text-[var(--ax-text-primary)]">
                {c.loanQuestion}
              </span>
              <AstryxSegmentedControl
                ariaLabel={c.loanQuestion}
                value={form.hasActiveBankLoan ? "yes" : "no"}
                onChange={(v) =>
                  setForm((prev) => ({
                    ...prev,
                    hasActiveBankLoan: v === "yes",
                    hasForm35Noc: v === "no" ? true : prev.hasForm35Noc,
                  }))
                }
                options={[
                  { value: "yes", label: c.yesLabel },
                  { value: "no", label: c.noLabel },
                ]}
              />
            </div>

            {form.hasActiveBankLoan && (
              <div className="space-y-4 pt-2">
                <div>
                  <label
                    htmlFor="own-bank"
                    className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
                  >
                    {c.bankNameLabel}
                  </label>
                  <input
                    id="own-bank"
                    type="text"
                    value={form.bankName}
                    onChange={(e) => setForm((prev) => ({ ...prev, bankName: e.target.value }))}
                    placeholder="HDFC Bank / ICICI Bank / SBI"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium text-[var(--ax-text-primary)]">
                    {c.nocQuestion}
                  </span>
                  <AstryxSegmentedControl
                    ariaLabel={c.nocQuestion}
                    value={form.hasForm35Noc ? "yes" : "no"}
                    onChange={(v) => setForm((prev) => ({ ...prev, hasForm35Noc: v === "yes" }))}
                    options={[
                      { value: "yes", label: c.yesLabel },
                      { value: "no", label: c.noLabel },
                    ]}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </AstryxSurface>

      <AstryxSurface
        as="section"
        aria-label={c.resultHeading}
        className="lg:col-span-7 p-6 md:p-7 space-y-5 md:space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--ax-border)]">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ax-text-primary)]">
              {c.resultHeading}
            </h2>
            <p className="text-xs text-[var(--ax-text-muted)] mt-1 font-mono">
              {evaluation.normalizedReg}
              {form.modelName.trim() ? ` · ${form.modelName.trim()}` : ""}
            </p>
          </div>
          <div
            className={`flex items-center gap-1.5 text-sm font-semibold ${
              evaluation.payoutUnlocked
                ? "text-[var(--ax-positive)]"
                : "text-[var(--ax-danger)]"
            }`}
          >
            {evaluation.payoutUnlocked ? (
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {evaluation.payoutUnlocked ? dict.payoutUnlocked : dict.payoutLocked}
            </span>
          </div>
        </div>

        {/* Compact #000000 Official Vahan Kundli & 2FA Status Strip */}
        {kundli && own2FA && (
          <div
            data-testid="calculator-kundli-strip"
            className="rounded-xl bg-[var(--ax-canvas)] border border-[var(--ax-border)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--ax-border)]">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-[var(--ax-text-primary)]">
                  Car details (sample data)
                </span>
                <span className="text-xs text-[var(--ax-text-muted)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-[var(--ax-text-secondary)]">
                  {kundli.rtoOffice}
                </span>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-[var(--ax-surface-subtle)] border border-[var(--ax-border-strong)] text-[var(--ax-text-primary)]">
                {kundli.ownershipSerial}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-[1.1fr_1fr_1.2fr] gap-x-5 gap-y-2.5 text-xs">
              <div className="min-w-0">
                <dt className="text-[var(--ax-text-muted)]">Owner</dt>
                <dd className="font-semibold text-[var(--ax-text-primary)] mt-0.5">
                  {kundli.ownerName}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[var(--ax-text-muted)]">Insurance</dt>
                <dd className="font-semibold text-[var(--ax-text-primary)] mt-0.5">
                  {kundli.insuranceValidTill}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[var(--ax-text-muted)]">PUC</dt>
                <dd className="font-semibold text-[var(--ax-text-primary)] mt-0.5">
                  {kundli.pucValidTill}
                </dd>
              </div>
            </dl>

            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                own2FA.status === "VERIFIED"
                  ? "bg-[var(--ax-positive-subtle)] border-[var(--ax-positive)]/40 text-[var(--ax-positive)]"
                  : own2FA.status === "LOCKED_CHALLAN"
                  ? "bg-[var(--ax-warning-subtle)] border-[var(--ax-warning)]/40 text-[var(--ax-warning)]"
                  : "bg-[var(--ax-danger-subtle)] border-[var(--ax-danger)]/40 text-[var(--ax-danger)]"
              }`}
            >
              {own2FA.status === "VERIFIED" ? (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : own2FA.status === "LOCKED_CHALLAN" ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <div className="font-semibold">
                  {own2FA.status === "VERIFIED"
                    ? "Details match your deal"
                    : own2FA.status === "LOCKED_CHALLAN"
                    ? "This car has pending traffic fines"
                    : "This car still has a bank loan"}
                </div>
                {own2FA.status !== "VERIFIED" && (
                  <div className="text-[var(--ax-text-secondary)] mt-0.5 leading-relaxed">
                    {own2FA.detail}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-1 md:gap-0 md:py-0 md:rounded-xl md:border md:border-[var(--ax-border)] md:divide-x md:divide-[var(--ax-border)]">
          <div className="min-w-0 md:p-4">
            <div className="text-xs text-[var(--ax-text-muted)]">{dict.carPriceLabel}</div>
            <div className="text-xl md:text-lg lg:text-xl font-bold font-mono tabular-nums text-[var(--ax-text-primary)] mt-1 whitespace-nowrap">
              {formatInr(form.agreedPriceInr)}
            </div>
            <div className="text-xs text-[var(--ax-text-secondary)] mt-0.5 tabular-nums">
              {dict.tokenPaidLabel}: {formatInr(form.tokenPaidInr)}
            </div>
          </div>

          <div className="min-w-0 md:p-4">
            <div className="text-xs text-[var(--ax-text-muted)]">{dict.trafficFinesLabel}</div>
            <div className="text-xl md:text-lg lg:text-xl font-bold font-mono tabular-nums text-[var(--ax-warning)] mt-1 whitespace-nowrap">
              {evaluation.challanDeductionInr > 0
                ? `- ${formatInr(evaluation.challanDeductionInr)}`
                : formatInr(0)}
            </div>
          </div>

          <div className="min-w-0 md:p-4 md:bg-[var(--ax-surface-subtle)] md:rounded-r-xl">
            <div className="text-xs text-[var(--ax-text-muted)]">{dict.finalPayableLabel}</div>
            <div
              className={`text-xl md:text-lg lg:text-xl font-bold font-mono tabular-nums mt-1 whitespace-nowrap ${
                evaluation.payoutUnlocked
                  ? "text-[var(--ax-positive)]"
                  : "text-[var(--ax-text-primary)]"
              }`}
            >
              {formatInr(evaluation.netPayableInr)}
            </div>
          </div>
        </div>

        <AstryxBanner
          tone={evaluation.payoutUnlocked ? "positive" : "danger"}
          description={
            evaluation.payoutUnlocked
              ? c.safeVerdict
              : evaluation.lockReason || c.holdVerdict
          }
        />

        <div className="pt-4 border-t border-[var(--ax-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--ax-text-primary)]">
              {c.whatsappDraftHeading}
            </h3>
            <AstryxButton variant="secondary" onClick={handleCopy} className="min-h-[36px] px-3 text-xs">
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--ax-positive)]" aria-hidden="true" />
                  <span>{dict.copiedReply}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{dict.copyReply}</span>
                </>
              )}
            </AstryxButton>
          </div>
          <p className="text-sm text-[var(--ax-text-primary)] bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] rounded-xl p-4 leading-relaxed">
            {evaluation.whatsappMessage}
          </p>
        </div>
      </AstryxSurface>
    </div>
  );
}
