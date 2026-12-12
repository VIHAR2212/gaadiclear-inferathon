"use client";

import React, { useRef, useState } from "react";
import { IncomingArtifact } from "@/types/deal";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  Leaf,
  Loader2,
  MessageSquare,
  Mic,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  ArtifactBadgeType,
  formatCleanArtifactTitle,
  getPlainSenderLabel,
  getShortLanguageCode,
  parseArtifactFacts,
} from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxButton } from "@/design-system/astryx/primitives";
import type { UploadDocumentCategory } from "@/lib/sie/extractors";
import {
  formatFileSizeBytes,
  getShortFileKindLabel,
  UploadedDocumentMeta,
} from "@/lib/documents/types";

interface ArtifactStreamProps {
  artifacts: IncomingArtifact[];
  uploadedFilesByArtifactId?: ReadonlyMap<string, UploadedDocumentMeta>;
  syncingDocs?: boolean;
  lastSyncedAt?: string | null;
  downloadingArtifactId?: string | null;
  customDraft: string;
  loading: boolean;
  uploading: boolean;
  language: UiLanguage;
  showSampleNocButton?: boolean;
  showSampleInsuranceButton?: boolean;
  showSamplePucButton?: boolean;
  caseLockedWaitingParties?: boolean;
  embedded?: boolean;
  showGuardrailForm?: boolean;
  onDraftChange: (value: string) => void;
  onSubmitDraft: (e: React.FormEvent) => void;
  onUploadFile: (file: File, docCategory?: UploadDocumentCategory) => void;
  onRefreshDocs?: () => void;
  onPreviewDocument?: (artifact: IncomingArtifact, fileMeta: UploadedDocumentMeta) => void;
  onDownloadDocument?: (artifact: IncomingArtifact, fileMeta: UploadedDocumentMeta) => void;
  onTrySampleNoc?: () => void;
  onAddSampleInsurance?: () => void;
  onAddSamplePuc?: () => void;
  className?: string;
}

const UPLOAD_CATEGORIES: readonly { id: UploadDocumentCategory; label: string }[] = [
  { id: "rc", label: "RC Card" },
  { id: "form35_noc", label: "Bank NOC (Form 35)" },
  { id: "insurance", label: "Insurance" },
  { id: "puc", label: "PUC" },
  { id: "voice", label: "Voice Note" },
];

function TypeBadge({ type }: { type: ArtifactBadgeType }) {
  const config: Record<
    ArtifactBadgeType,
    {
      bg: string;
      ink: string;
      Icon: React.ComponentType<{ className?: string; strokeWidth?: string | number }>;
    }
  > = {
    IMG: {
      bg: "bg-[var(--doc-img-bg)]",
      ink: "text-[var(--doc-img-ink)]",
      Icon: ImageIcon,
    },
    PDF: {
      bg: "bg-[var(--doc-pdf-bg)]",
      ink: "text-[var(--doc-pdf-ink)]",
      Icon: FileText,
    },
    MIC: {
      bg: "bg-[var(--doc-mic-bg)]",
      ink: "text-[var(--doc-mic-ink)]",
      Icon: Mic,
    },
    TXT: {
      bg: "bg-[var(--doc-txt-bg)]",
      ink: "text-[var(--doc-txt-ink)]",
      Icon: MessageSquare,
    },
  };

  const { bg, ink, Icon } = config[type];

  return (
    <span
      aria-label={type}
      className={`w-7 h-7 rounded-md inline-flex items-center justify-center shrink-0 ${bg} ${ink}`}
    >
      <Icon className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
    </span>
  );
}

function formatSyncClock(iso?: string | null): string {
  if (!iso) return "Auto-sync on";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Auto-sync on";
  return `Synced ${d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  })}`;
}

export const ArtifactStream = React.memo(function ArtifactStream({
  artifacts,
  uploadedFilesByArtifactId,
  syncingDocs = false,
  lastSyncedAt = null,
  downloadingArtifactId = null,
  customDraft,
  loading,
  uploading,
  language,
  showSampleNocButton = false,
  showSampleInsuranceButton = true,
  showSamplePucButton = true,
  caseLockedWaitingParties = false,
  showGuardrailForm = false,
  onDraftChange,
  onSubmitDraft,
  onUploadFile,
  onRefreshDocs,
  onPreviewDocument,
  onDownloadDocument,
  onTrySampleNoc,
  onAddSampleInsurance,
  onAddSamplePuc,
  className = "",
}: ArtifactStreamProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [docCategory, setDocCategory] = useState<UploadDocumentCategory>("rc");
  const dict = getDictionary(language);

  const attachedFilesCount = artifacts.reduce(
    (acc, art) => acc + (uploadedFilesByArtifactId?.has(art.id) ? 1 : 0),
    0
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file, docCategory);
      e.target.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (caseLockedWaitingParties) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file, docCategory);
    }
  };

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Step 2 Papers Toolbar — quiet unboxed metadata + manual Refresh control */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[var(--ink-secondary)]">
          <span className="font-semibold text-[var(--ink-primary)] tabular-nums">
            {artifacts.length} {artifacts.length === 1 ? "paper" : "papers"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {attachedFilesCount} original {attachedFilesCount === 1 ? "file" : "files"}
          </span>
          <span aria-hidden="true">·</span>
          <span
            data-testid="papers-sync-timestamp"
            className="font-mono text-[11.5px] text-[var(--ink-muted)] tabular-nums"
          >
            {syncingDocs ? "Syncing…" : formatSyncClock(lastSyncedAt)}
          </span>
        </div>

        {onRefreshDocs && (
          <button
            type="button"
            onClick={onRefreshDocs}
            disabled={syncingDocs}
            data-testid="refresh-papers-btn"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${syncingDocs ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {/* Individual Evidence Cards directly on the warm stone canvas (10px gaps, zero outer wrapper) */}
      <div className="space-y-2.5" aria-label={dict.whatWasSent}>
        {artifacts.map((art) => {
          const parsed = parseArtifactFacts(art);
          const fileMeta = uploadedFilesByArtifactId?.get(art.id) ?? null;
          const isDownloadingThis = downloadingArtifactId === art.id;
          const statusPillClass =
            parsed.statusTone === "ok"
              ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
              : parsed.statusTone === "warn"
              ? "bg-[var(--warn-bg)] text-[var(--warn-ink)]"
              : "bg-[var(--danger-bg)] text-[var(--danger-ink)]";

          const senderDisplay = fileMeta
            ? fileMeta.uploadedByRole === "seller"
              ? "From Seller"
              : fileMeta.uploadedByRole === "buyer"
              ? "From Buyer"
              : "From Broker"
            : getPlainSenderLabel(art.sender);

          return (
            <article
              key={art.id}
              data-testid={`artifact-card-${art.id}`}
              className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-3.5 space-y-2.5"
            >
              {/* Part 1: Top Row — 28px Type Badge + Title / Fixed Line-2 Metadata (Left) + Status Pill (Right) */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <TypeBadge type={parsed.badgeType} />
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-semibold text-[var(--ink-primary)] leading-snug">
                      {formatCleanArtifactTitle(art.label)}
                    </h3>
                    <div className="text-[11.5px] text-[var(--ink-muted)] leading-tight mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{senderDisplay}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getShortLanguageCode(art.language)}</span>
                      {fileMeta && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {getShortFileKindLabel(fileMeta.mimeType, fileMeta.filename)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatFileSizeBytes(fileMeta.sizeBytes)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 ${statusPillClass}`}
                >
                  {parsed.statusTone === "ok" && (
                    <Check className="w-3 h-3 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                  )}
                  {parsed.statusTone === "warn" && (
                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  {parsed.statusTone === "danger" && (
                    <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{parsed.statusLabel}</span>
                </span>
              </div>

              {/* Part 2: Compact 2-Column Recessed Extracted Data Strip */}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-[var(--bg-strip)] px-2.5 py-2 border border-[var(--border)]/70">
                {parsed.facts.map((fact) => (
                  <div key={`${art.id}-${fact.label}`} className="min-w-0">
                    <dt className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--ink-strip-label)] leading-tight">
                      {fact.label}
                    </dt>
                    <dd className="font-mono text-[12.5px] font-semibold text-[var(--ink-primary)] tabular-nums truncate mt-0.5">
                      {fact.value}
                    </dd>
                  </div>
                ))}
              </dl>

              {/* Part 3: Footer Actions — Preview & Download (when original file exists) + Collapsible Full Text */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <details className="group flex-1 min-w-[140px]">
                    <summary className="list-none cursor-pointer inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-muted)] gc-hover-ink select-none [&::-webkit-details-marker]:hidden">
                      <span>Show full text</span>
                      <ChevronDown
                        className="w-3.5 h-3.5 transition-transform duration-150 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="mt-2 pt-2 border-t border-[var(--border)] font-mono text-[11.5px] text-[var(--ink-secondary)] leading-relaxed break-words">
                      {art.rawContent}
                    </p>
                  </details>

                  {fileMeta && (onPreviewDocument || onDownloadDocument) && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onPreviewDocument && (
                        <button
                          type="button"
                          onClick={() => onPreviewDocument(art, fileMeta)}
                          data-testid={`preview-doc-btn-${art.id}`}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[12px] font-medium text-[var(--accent)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Preview</span>
                        </button>
                      )}
                      {onDownloadDocument && (
                        <button
                          type="button"
                          disabled={isDownloadingThis}
                          onClick={() => onDownloadDocument(art, fileMeta)}
                          data-testid={`download-doc-btn-${art.id}`}
                          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                        >
                          {isDownloadingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>Download</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Flat Upload Card directly on canvas (hidden while waiting for both parties) */}
      {!caseLockedWaitingParties && (
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="rounded-xl bg-[var(--bg-surface)] border border-dashed border-[var(--border-strong)] p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
            {dict.uploadTitle}
          </span>
          <AstryxButton
            variant="primary"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[36px] px-3.5 py-1.5 text-xs"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            {uploading ? dict.readingFile : dict.chooseFile}
          </AstryxButton>
        </div>

        {/* Document Type Selector for RC / Form 35 NOC / Vehicle Insurance / PUC / Voice */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--ink-muted)] mr-1">
            Which paper is this?
          </span>
          {UPLOAD_CATEGORIES.map((cat) => {
            const active = docCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setDocCategory(cat.id)}
                className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium border transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* 1-Click Sample Proof Uploads (Form 35 NOC, Vehicle Insurance Policy, PUC Certificate) */}
        {(showSampleNocButton || showSampleInsuranceButton || showSamplePucButton) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
              No paper handy? Try a sample:
            </span>
            {showSampleNocButton && onTrySampleNoc && (
              <AstryxButton
                variant="secondary"
                disabled={uploading}
                onClick={onTrySampleNoc}
                data-testid="try-sample-noc-btn"
                className="min-h-[34px] px-3 py-1 text-xs"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-[var(--ok-ink)]" aria-hidden="true" />
                {dict.trySampleNoc}
              </AstryxButton>
            )}
            {showSampleInsuranceButton && onAddSampleInsurance && (
              <AstryxButton
                variant="secondary"
                disabled={uploading}
                onClick={onAddSampleInsurance}
                data-testid="add-sample-insurance-btn"
                className="min-h-[34px] px-3 py-1 text-xs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                <span>Sample Insurance</span>
              </AstryxButton>
            )}
            {showSamplePucButton && onAddSamplePuc && (
              <AstryxButton
                variant="secondary"
                disabled={uploading}
                onClick={onAddSamplePuc}
                data-testid="add-sample-puc-btn"
                className="min-h-[34px] px-3 py-1 text-xs"
              >
                <Leaf className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                <span>Sample PUC</span>
              </AstryxButton>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          aria-label={dict.uploadTitle}
          accept="image/*,.pdf,audio/*,.txt"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
      )}

      {showGuardrailForm && (
        <form
          onSubmit={onSubmitDraft}
          className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 space-y-2"
        >
          <label
            htmlFor="custom-buyer-message"
            className="block text-[13px] font-semibold text-[var(--ink-primary)]"
          >
            {dict.safetyCheckTitle}
          </label>
          <div className="flex gap-2">
            <input
              id="custom-buyer-message"
              type="text"
              value={customDraft}
              onChange={(e) => onDraftChange(e.target.value)}
              placeholder={dict.safetyInputPlaceholder}
              className="flex-1 min-w-0 min-h-[44px] bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-[10px] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
            />
            <AstryxButton
              type="submit"
              variant="primary"
              disabled={loading || !customDraft.trim()}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              {dict.checkBtn}
            </AstryxButton>
          </div>
        </form>
      )}
    </div>
  );
});
