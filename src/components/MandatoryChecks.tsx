"use client";

import React, { useRef } from "react";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { AlertTriangle, Check, ShieldCheck, Upload, X } from "lucide-react";
import {
  buildFiveMandatoryChecks,
  MandatoryChecksOptions,
} from "@/lib/ui/plain-labels";
import { UiLanguage } from "@/lib/i18n/translations";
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
  onUploadCategoryFile?: (file: File, category: UploadDocumentCategory) => void;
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
          item.state !== "passed" && onUploadCategoryFile
            ? INLINE_UPLOAD_MAP[item.id]
            : undefined;
        const isRowUploading = Boolean(
          uploading && inlineAction && uploadingCategory === inlineAction.category
        );
        const hasDualLines = Boolean(item.vahanLine && item.paperLine);

        return (
          <div
            key={item.id}
            data-testid={`rto-check-${item.id}`}
            data-state={item.state}
            className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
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
                <div className="text-[13px] font-semibold text-[var(--ink-primary)] leading-snug">
                  {item.title}
                </div>

                {hasDualLines ? (
                  <div className="space-y-0.5 text-[11.5px] leading-snug tabular-nums">
                    <div
                      data-testid={`rto-vahan-line-${item.id}`}
                      className="text-[var(--ink-secondary)]"
                    >
                      {item.vahanLine}
                    </div>
                    <div
                      data-testid={`rto-paper-line-${item.id}`}
                      className={
                        item.paperVerified
                          ? "font-medium text-emerald-600 [html[data-ax-mode='dark']_&]:text-[#10B981]"
                          : item.state === "blocked"
                          ? "font-medium text-[var(--danger-ink)]"
                          : "font-medium text-[var(--warn-ink)]"
                      }
                    >
                      {item.paperLine}
                    </div>
                    {item.overridesVahan && (
                      <div className="pt-0.5">
                        <span
                          data-testid={`rto-override-badge-${item.id}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 [html[data-ax-mode='dark']_&]:text-[#10B981]"
                        >
                          <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Verified via Physical Paper (Overrides Vahan Kundli)</span>
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className={`text-[12px] leading-snug tabular-nums mt-0.5 ${detailColor}`}
                  >
                    {item.explanation}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end sm:justify-start gap-2 shrink-0 pl-6 sm:pl-0 sm:pt-0.5">
              {inlineAction ? (
                <button
                  type="button"
                  disabled={uploading}
                  data-testid={inlineAction.testId}
                  onClick={() => triggerRowUpload(inlineAction.category)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{isRowUploading ? "Reading..." : inlineAction.label}</span>
                </button>
              ) : hasDualLines && item.paperVerified ? (
                <span className="hidden sm:inline-flex items-center text-[11px] font-medium text-emerald-600 [html[data-ax-mode='dark']_&]:text-[#10B981] whitespace-nowrap">
                  Verified ✓
                </span>
              ) : null}

              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 ${badgeClass}`}
              >
                {item.stateLabel}
              </span>
            </div>
          </div>
        );
      })}
    </section>
  );
});
