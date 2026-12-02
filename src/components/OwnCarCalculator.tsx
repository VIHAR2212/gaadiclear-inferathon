"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { CustomDealInput, evaluateCustomCarDeal } from "@/lib/calculator/deal-calculator";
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

  const evaluation = useMemo(() => evaluateCustomCarDeal(form, language), [form, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(evaluation.whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted sandbox; silently ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <AstryxSurface as="section" aria-labelledby="calc-heading" className="lg:col-span-6 p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--ax-border)]">
          <h2 id="calc-heading" className="text-lg font-semibold text-[var(--ax-text-primary)]">
            {c.heading}
          </h2>
          <AstryxButton
            variant="ghost"
            onClick={() => setForm(DEFAULT_INPUT)}
            aria-label={c.resetBtn}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            {c.resetBtn}
          </AstryxButton>
        </div>

        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="own-reg"
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
              >
                {c.regLabel}
              </label>
              <input
                id="own-reg"
                type="text"
                value={form.registrationNumber}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, registrationNumber: e.target.value }))
                }
                placeholder="MH12DE1433"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] text-sm font-mono text-[var(--ax-text-primary)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
              />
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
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
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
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
                className="block text-xs font-semibold text-[var(--ax-text-secondary)] mb-1.5"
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

      <AstryxSurface as="section" aria-label={c.resultHeading} className="lg:col-span-6 p-6 space-y-5">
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-1">
          <div>
            <div className="text-xs text-[var(--ax-text-muted)]">{dict.carPriceLabel}</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[var(--ax-text-primary)] mt-1">
              {formatInr(form.agreedPriceInr)}
            </div>
            <div className="text-xs text-[var(--ax-text-secondary)] mt-0.5 tabular-nums">
              {dict.tokenPaidLabel}: {formatInr(form.tokenPaidInr)}
            </div>
          </div>

          <div>
            <div className="text-xs text-[var(--ax-text-muted)]">{dict.trafficFinesLabel}</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[var(--ax-warning)] mt-1">
              {evaluation.challanDeductionInr > 0
                ? `- ${formatInr(evaluation.challanDeductionInr)}`
                : formatInr(0)}
            </div>
          </div>

          <div>
            <div className="text-xs text-[var(--ax-text-muted)]">{dict.finalPayableLabel}</div>
            <div
              className={`text-xl font-bold font-mono tabular-nums mt-1 ${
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
