"use client";

import React, { useRef } from "react";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { AlertTriangle, Check, Upload, X } from "lucide-react";
import { buildFiveMandatoryChecks } from "@/lib/ui/plain-labels";
import { UiLanguage } from "@/lib/i18n/translations";
import type { UploadDocumentCategory } from "@/lib/sie/extractors";

interface MandatoryChecksProps {
  analysis: DealAnalysisResult;
  artifacts?: IncomingArtifact[];
  language: UiLanguage;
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
  uploading = false,
  uploadingCategory = null,
  onUploadCategoryFile,
}: MandatoryChecksProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCategoryRef = useRef<UploadDocumentCategory>("auto");

  const checks = React.useMemo(
    () => buildFiveMandatoryChecks(analysis, artifacts, language),
    [analysis, artifacts, language]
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

        return (
          <div
            key={item.id}
            data-testid={`rto-check-${item.id}`}
            data-state={item.state}
            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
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

              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-[var(--ink-primary)] leading-snug">
                  {item.title}
                </div>
                <div
                  className={`text-[12px] leading-snug tabular-nums mt-0.5 ${detailColor}`}
                >
                  {item.explanation}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end sm:justify-start gap-2 shrink-0 pl-6 sm:pl-0">
              {inlineAction && (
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
              )}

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
