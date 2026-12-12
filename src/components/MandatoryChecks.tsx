"use client";

import React, { useRef } from "react";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { AlertTriangle, Check, Upload, X } from "lucide-react";
import {
  buildFiveMandatoryChecks,
  MandatoryChecksOptions,
} from "@/lib/ui/plain-labels";
import { UiLanguage } from "@/lib/i18n/translations";
import { formatInr } from "@/lib/ui/plain-labels";
import type { UploadDocumentCategory } from "@/lib/sie/extractors";

interface MandatoryChecksProps {
  analysis: DealAnalysisResult;
  artifacts?: IncomingArtifact[];
  language: UiLanguage;
  verifiedDocs?: MandatoryChecksOptions["verifiedDocs"];
  isCustomCase?: boolean;
  clarificationState?: MandatoryChecksOptions["clarificationState"];
  uploading?: boolean;
  uploadingCategory?: UploadDocumentCategory | null;
  caseLockedWaitingParties?: boolean;
  onUploadCategoryFile?: (file: File, category: UploadDocumentCategory) => void;
}

type CheckItem = ReturnType<typeof buildFiveMandatoryChecks>[number];

/**
 * One short, plain sentence per check, written for a buyer or seller who has never heard
 * of "Vahan Kundli" or "OCR". Fines keep the engine's own localized explanation because it
 * carries the actual amount and split.
 */
const PLAIN_COPY = {
  en: {
    titles: {
      "check-car": "RC card",
      "check-loan": "Bank loan",
      "check-fines": "Traffic fines",
      "check-insurance": "Insurance",
      "check-puc": "PUC",
    },
    carOk: "RC matches this car",
    carBad: "RC does not match this car. Upload the correct RC.",
    carNeed: "Upload a photo of the RC card.",
    loanClosed: "Bank loan closed. NOC received.",
    loanNone: "No bank loan on this car",
    loanOpen: (bank: string) => `${bank} loan is still open. Upload the bank's NOC (Form 35).`,
    insOk: "Insurance is valid",
    insNeed: "Upload the insurance paper.",
    insBad: "Insurance has expired. Upload the new policy.",
    pucOk: "PUC is valid",
    pucNeed: "Upload the PUC certificate.",
    pucBad: "PUC has expired. Upload a new one.",
    finesNone: "No pending fines",
    finesCut: (amount: string) => `${amount} in fines will be cut from the payment`,
    done: "Done",
    upload: {
      "check-car": "Upload RC",
      "check-loan": "Upload NOC",
      "check-insurance": "Upload Insurance",
      "check-puc": "Upload PUC",
    },
  },
  hi: {
    titles: {
      "check-car": "RC कार्ड",
      "check-loan": "बैंक लोन",
      "check-fines": "ट्रैफिक चालान",
      "check-insurance": "बीमा",
      "check-puc": "PUC",
    },
    carOk: "RC इसी गाड़ी की है",
    carBad: "RC इस गाड़ी से मेल नहीं खाती। सही RC अपलोड करें।",
    carNeed: "RC कार्ड की फोटो अपलोड करें।",
    loanClosed: "बैंक लोन बंद है। NOC मिल गया।",
    loanNone: "गाड़ी पर कोई बैंक लोन नहीं",
    loanOpen: (bank: string) => `${bank} का लोन अभी चालू है। बैंक का NOC (फॉर्म 35) अपलोड करें।`,
    insOk: "बीमा चालू है",
    insNeed: "बीमा का कागज़ अपलोड करें।",
    insBad: "बीमा खत्म हो गया है। नई पॉलिसी अपलोड करें।",
    pucOk: "PUC चालू है",
    pucNeed: "PUC सर्टिफिकेट अपलोड करें।",
    pucBad: "PUC खत्म हो गया है। नया PUC अपलोड करें।",
    finesNone: "कोई चालान बाकी नहीं",
    finesCut: (amount: string) => `${amount} चालान पेमेंट से कटेगा`,
    done: "हो गया",
    upload: {
      "check-car": "RC अपलोड करें",
      "check-loan": "NOC अपलोड करें",
      "check-insurance": "बीमा अपलोड करें",
      "check-puc": "PUC अपलोड करें",
    },
  },
  mr: {
    titles: {
      "check-car": "RC कार्ड",
      "check-loan": "बँक कर्ज",
      "check-fines": "ट्रॅफिक दंड",
      "check-insurance": "विमा",
      "check-puc": "PUC",
    },
    carOk: "RC याच गाडीची आहे",
    carBad: "RC या गाडीशी जुळत नाही. योग्य RC अपलोड करा.",
    carNeed: "RC कार्डचा फोटो अपलोड करा.",
    loanClosed: "बँक कर्ज बंद आहे. NOC मिळाले.",
    loanNone: "गाडीवर बँक कर्ज नाही",
    loanOpen: (bank: string) => `${bank} चे कर्ज अजून चालू आहे. बँकेचे NOC (फॉर्म 35) अपलोड करा.`,
    insOk: "विमा चालू आहे",
    insNeed: "विम्याचा कागद अपलोड करा.",
    insBad: "विमा संपला आहे. नवीन पॉलिसी अपलोड करा.",
    pucOk: "PUC चालू आहे",
    pucNeed: "PUC प्रमाणपत्र अपलोड करा.",
    pucBad: "PUC संपले आहे. नवीन PUC अपलोड करा.",
    finesNone: "कोणताही दंड बाकी नाही",
    finesCut: (amount: string) => `${amount} दंड पेमेंटमधून कापला जाईल`,
    done: "झाले",
    upload: {
      "check-car": "RC अपलोड करा",
      "check-loan": "NOC अपलोड करा",
      "check-insurance": "विमा अपलोड करा",
      "check-puc": "PUC अपलोड करा",
    },
  },
} as const;

function plainCheckLine(
  item: CheckItem,
  language: UiLanguage,
  analysis: DealAnalysisResult
): string {
  const t = PLAIN_COPY[language] ?? PLAIN_COPY.en;
  const hyp = analysis.extracted_records.hypothecation;
  switch (item.id) {
    case "check-car":
      return item.state === "passed" ? t.carOk : item.state === "blocked" ? t.carBad : t.carNeed;
    case "check-loan":
      if (item.state === "passed") {
        return hyp.active_on_rc || hyp.financier ? t.loanClosed : t.loanNone;
      }
      return t.loanOpen(hyp.financier || "Bank");
    case "check-insurance":
      return item.state === "passed" ? t.insOk : item.state === "blocked" ? t.insBad : t.insNeed;
    case "check-puc":
      return item.state === "passed" ? t.pucOk : item.state === "blocked" ? t.pucBad : t.pucNeed;
    case "check-fines": {
      if (item.state !== "passed") return item.explanation;
      const fines = analysis.escrow_calculation.deductions_inr;
      return fines > 0 ? t.finesCut(formatInr(fines)) : t.finesNone;
    }
    default:
      return item.explanation;
  }
}

const INLINE_UPLOAD_MAP: Record<
  string,
  { category: UploadDocumentCategory; label: string; testId: string }
> = {
  "check-car": {
    category: "rc",
    label: "Upload RC",
    testId: "inline-upload-rc-btn",
  },
  "check-loan": {
    category: "form35_noc",
    label: "Upload NOC",
    testId: "inline-upload-noc-btn",
  },
  "check-insurance": {
    category: "insurance",
    label: "Upload Insurance",
    testId: "inline-upload-insurance-btn",
  },
  "check-puc": {
    category: "puc",
    label: "Upload PUC",
    testId: "inline-upload-puc-btn",
  },
};

export const MandatoryChecks = React.memo(function MandatoryChecks({
  analysis,
  artifacts = [],
  language,
  verifiedDocs = null,
  isCustomCase = false,
  clarificationState = null,
  uploading = false,
  uploadingCategory = null,
  caseLockedWaitingParties = false,
  onUploadCategoryFile,
}: MandatoryChecksProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCategoryRef = useRef<UploadDocumentCategory>("auto");

  const checks = React.useMemo(
    () =>
      buildFiveMandatoryChecks(analysis, artifacts, language, {
        verifiedDocs,
        isCustomCase,
        clarificationState,
      }),
    [analysis, artifacts, clarificationState, isCustomCase, language, verifiedDocs]
  );

  const triggerRowUpload = (category: UploadDocumentCategory) => {
    pendingCategoryRef.current = category;
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleInlineFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUploadCategoryFile) {
      onUploadCategoryFile(file, pendingCategoryRef.current);
      e.target.value = "";
    }
  };

  return (
    <section
      aria-label="Verification checklist"
      data-testid="rto-mandatory-checks"
      className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] divide-y divide-[var(--border)]"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf"
        aria-label="Upload RTO verification document"
        data-testid="rto-inline-file-input"
        onChange={handleInlineFileChange}
        className="hidden"
      />

      {checks.map((item) => {
        const detailColor =
          item.state === "blocked"
            ? "text-[var(--danger-ink)]"
            : item.state === "warning"
            ? "text-[var(--warn-ink)]"
            : "text-[var(--ink-secondary)]";

        const badgeClass =
          item.state === "passed"
            ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
            : item.state === "warning"
            ? "bg-[var(--warn-bg)] text-[var(--warn-ink)]"
            : "bg-[var(--danger-bg)] text-[var(--danger-ink)]";

        const inlineAction =
          !caseLockedWaitingParties && item.state !== "passed" && onUploadCategoryFile
            ? INLINE_UPLOAD_MAP[item.id]
            : undefined;
        const isRowUploading = Boolean(
          uploading && inlineAction && uploadingCategory === inlineAction.category
        );

        return (
          <div
            key={item.id}
            data-testid={`rto-check-${item.id}`}
            data-state={item.state}
            className={`px-4 py-3 flex ${
              inlineAction ? "flex-col sm:flex-row" : "flex-row"
            } items-start justify-between gap-2.5`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {item.state === "passed" && (
                <Check
                  className="w-4 h-4 text-[var(--ok-ink)] shrink-0 mt-0.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              )}
              {item.state === "warning" && (
                <AlertTriangle
                  className="w-4 h-4 text-[var(--warn-ink)] shrink-0 mt-0.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
              {item.state === "blocked" && (
                <X
                  className="w-4 h-4 text-[var(--danger-ink)] shrink-0 mt-0.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[14px] font-semibold text-[var(--ink-primary)] leading-snug">
                  {(PLAIN_COPY[language] ?? PLAIN_COPY.en).titles[
                    item.id as keyof typeof PLAIN_COPY.en.titles
                  ] ?? item.title}
                </div>
                <div
                  data-testid={`rto-paper-line-${item.id}`}
                  className={`text-[13px] leading-snug tabular-nums ${
                    item.state === "passed" ? "text-[var(--ink-secondary)]" : detailColor
                  }`}
                >
                  {plainCheckLine(item, language, analysis)}
                </div>
              </div>
            </div>

            <div
              className={`flex items-center justify-end sm:justify-start gap-2 shrink-0 sm:pt-0.5 ${
                inlineAction ? "pl-6 sm:pl-0 self-end sm:self-auto" : "pt-0.5"
              }`}
            >
              {inlineAction ? (
                <button
                  type="button"
                  disabled={uploading}
                  data-testid={inlineAction.testId}
                  onClick={() => triggerRowUpload(inlineAction.category)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[12.5px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isRowUploading
                      ? "Reading..."
                      : (PLAIN_COPY[language] ?? PLAIN_COPY.en).upload[
                          item.id as keyof typeof PLAIN_COPY.en.upload
                        ] ?? inlineAction.label}
                  </span>
                </button>
              ) : (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 ${badgeClass}`}
                >
                  {item.state === "passed"
                    ? (PLAIN_COPY[language] ?? PLAIN_COPY.en).done
                    : item.stateLabel}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
});
