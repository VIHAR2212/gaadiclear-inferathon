"use client";

import React, { useRef } from "react";
import { IncomingArtifact } from "@/types/deal";
import {
  FileCheck2,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Send,
  Upload,
} from "lucide-react";
import {
  getPlainLanguageLabel,
  getPlainSenderLabel,
} from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxButton, AstryxSurface } from "@/design-system/astryx/primitives";

interface ArtifactStreamProps {
  artifacts: IncomingArtifact[];
  customDraft: string;
  loading: boolean;
  uploading: boolean;
  language: UiLanguage;
  showSampleNocButton?: boolean;
  embedded?: boolean;
  showGuardrailForm?: boolean;
  onDraftChange: (value: string) => void;
  onSubmitDraft: (e: React.FormEvent) => void;
  onUploadFile: (file: File) => void;
  onTrySampleNoc?: () => void;
  className?: string;
}

function FormatIcon({ format }: { format: IncomingArtifact["format"] }) {
  switch (format) {
    case "voice_note":
      return <Mic className="w-4 h-4 text-[var(--ax-text-muted)] shrink-0" aria-hidden="true" />;
    case "photo_ocr":
    case "upi_screenshot":
      return (
        <ImageIcon className="w-4 h-4 text-[var(--ax-text-muted)] shrink-0" aria-hidden="true" />
      );
    case "pdf_doc":
      return (
        <FileText className="w-4 h-4 text-[var(--ax-text-muted)] shrink-0" aria-hidden="true" />
      );
    default:
      return (
        <MessageSquare
          className="w-4 h-4 text-[var(--ax-text-muted)] shrink-0"
          aria-hidden="true"
        />
      );
  }
}

export const ArtifactStream = React.memo(function ArtifactStream({
  artifacts,
  customDraft,
  loading,
  uploading,
  language,
  showSampleNocButton = false,
  embedded = false,
  showGuardrailForm = true,
  onDraftChange,
  onSubmitDraft,
  onUploadFile,
  onTrySampleNoc,
  className = "",
}: ArtifactStreamProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dict = getDictionary(language);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  const content = (
    <>
      <div>
        <div className="flex items-baseline justify-between gap-3 pb-3 border-b border-[var(--ax-border)]">
          <h2 id="sent-heading" className="text-sm sm:text-base font-semibold text-[var(--ax-text-primary)]">
            {dict.whatWasSent}
          </h2>
          <span className="text-xs text-[var(--ax-text-muted)] tabular-nums shrink-0">
            {artifacts.length} {artifacts.length === 1 ? dict.itemSingular : dict.itemPlural}
          </span>
        </div>

        <div className="divide-y divide-[var(--ax-border)] mt-2">
          {artifacts.map((art) => (
            <article key={art.id} className="py-4 first:pt-3 last:pb-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <FormatIcon format={art.format} />
                  <h3 className="text-sm font-semibold text-[var(--ax-text-primary)] leading-snug">
                    {art.label}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[var(--ax-text-muted)] shrink-0">
                  <span>{getPlainSenderLabel(art.sender)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{getPlainLanguageLabel(art.language)}</span>
                </div>
              </div>
              <p className="text-sm text-[var(--ax-text-secondary)] mt-1.5 leading-relaxed">
                {art.rawContent}
              </p>
            </article>
          ))}
        </div>
      </div>

      <div className="space-y-4 pt-5 border-t border-[var(--ax-border)]">
        {/* Upload own photo, PDF, or voice note */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="rounded-xl bg-[var(--ax-surface-subtle)] border border-dashed border-[var(--ax-border-strong)] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[var(--ax-text-primary)]">
              {dict.uploadTitle}
            </h3>
            <div className="flex items-center gap-2">
              {showSampleNocButton && onTrySampleNoc && (
                <AstryxButton
                  variant="secondary"
                  disabled={uploading}
                  onClick={onTrySampleNoc}
                  className="min-h-[36px] px-3 py-1.5 text-xs"
                >
                  <FileCheck2 className="w-3.5 h-3.5 text-[var(--ax-positive)]" aria-hidden="true" />
                  {dict.trySampleNoc}
                </AstryxButton>
              )}
              <AstryxButton
                variant="primary"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[36px] px-3.5 text-xs"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {uploading ? dict.readingFile : dict.chooseFile}
              </AstryxButton>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            aria-label={dict.uploadTitle}
            accept="image/*,.pdf,audio/*,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Test live outgoing message guardrail (optional when embedded in Step 2) */}
        {showGuardrailForm && (
          <form onSubmit={onSubmitDraft} className="space-y-2">
            <label
              htmlFor="custom-buyer-message"
              className="block text-sm font-semibold text-[var(--ax-text-primary)]"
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
                className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] rounded-xl px-3.5 py-2 text-sm text-[var(--ax-text-primary)] placeholder-[var(--ax-text-muted)] focus:outline-none focus:border-[var(--ax-focus-ring)]"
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
    </>
  );

  if (embedded) {
    return (
      <section aria-labelledby="sent-heading" className={`flex flex-col gap-5 ${className}`}>
        {content}
      </section>
    );
  }

  return (
    <AstryxSurface
      as="section"
      aria-labelledby="sent-heading"
      className={`lg:col-span-5 lg:sticky lg:top-6 p-4 sm:p-6 flex flex-col justify-between gap-5 sm:gap-6 ${className}`}
    >
      {content}
    </AstryxSurface>
  );
});
