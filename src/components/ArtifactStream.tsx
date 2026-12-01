"use client";

import React, { useRef } from "react";
import { IncomingArtifact } from "@/types/deal";
import {
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Send,
  Upload,
} from "lucide-react";
import {
  getPlainFormatLabel,
  getPlainLanguageLabel,
  getPlainSenderLabel,
} from "@/lib/ui/plain-labels";

interface ArtifactStreamProps {
  artifacts: IncomingArtifact[];
  customDraft: string;
  loading: boolean;
  uploading: boolean;
  uploadNotice: { type: "ok" | "error"; message: string } | null;
  onDraftChange: (value: string) => void;
  onSubmitDraft: (e: React.FormEvent) => void;
  onUploadFile: (file: File) => void;
}

function FormatIcon({ format }: { format: IncomingArtifact["format"] }) {
  switch (format) {
    case "voice_note":
      return <Mic className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />;
    case "photo_ocr":
    case "upi_screenshot":
      return <ImageIcon className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />;
    case "pdf_doc":
      return <FileText className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />;
    default:
      return <MessageSquare className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />;
  }
}

export function ArtifactStream({
  artifacts,
  customDraft,
  loading,
  uploading,
  uploadNotice,
  onDraftChange,
  onSubmitDraft,
  onUploadFile,
}: ArtifactStreamProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  return (
    <section
      aria-labelledby="sent-heading"
      className="lg:col-span-5 lg:sticky lg:top-6 bg-[#0A0A0A] border border-[#222222] rounded-2xl p-6 flex flex-col justify-between gap-6"
    >
      <div>
        <div className="flex items-baseline justify-between gap-3 pb-4 border-b border-[#222222]">
          <h2 id="sent-heading" className="text-base font-semibold text-white">
            What Buyer &amp; Seller Sent
          </h2>
          <span className="text-xs text-neutral-400 tabular-nums shrink-0">
            {artifacts.length} {artifacts.length === 1 ? "item" : "items"}
          </span>
        </div>

        <div className="divide-y divide-[#222222] mt-2">
          {artifacts.map((art) => (
            <article key={art.id} className="py-4 first:pt-3 last:pb-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <FormatIcon format={art.format} />
                  <h3 className="text-sm font-semibold text-white leading-snug">{art.label}</h3>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-neutral-400 shrink-0">
                  <span>{getPlainSenderLabel(art.sender)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{getPlainLanguageLabel(art.language)}</span>
                </div>
              </div>
              <p className="text-sm text-neutral-300 mt-2 leading-relaxed">{art.rawContent}</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-neutral-400">
                <span>{getPlainFormatLabel(art.format)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-neutral-400 truncate">
                  {art.sieModelUsed}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="space-y-5 pt-5 border-t border-[#222222]">
        {/* Upload own photo, PDF, or voice note */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="rounded-xl bg-[#111111] border border-dashed border-[#333333] p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Test With Your Own Photo, PDF, or Voice Note
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Upload an RC photo, bank NOC PDF, challan slip, or audio clip (max 10 MB).
              </p>
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-800 disabled:text-neutral-500 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {uploading ? "Reading..." : "Choose File"}
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            aria-label="Test With Your Own Photo, PDF, or Voice Note"
            accept="image/*,.pdf,audio/*,.txt"
            onChange={handleFileChange}
            className="hidden"
          />

          {uploadNotice && (
            <p
              className={`mt-3 text-xs leading-relaxed ${
                uploadNotice.type === "ok" ? "text-emerald-500" : "text-rose-500"
              }`}
            >
              {uploadNotice.message}
            </p>
          )}
        </div>

        {/* Test live outgoing message guardrail */}
        <form onSubmit={onSubmitDraft} className="space-y-2.5">
          <label
            htmlFor="custom-buyer-message"
            className="block text-sm font-semibold text-white"
          >
            Test Safety Check With Your Own Message
          </label>
          <p className="text-xs text-neutral-400">
            Try a rude threat (like &ldquo;tu nakli hai, FIR karunga&rdquo;) or a polite NOC request.
          </p>
          <div className="flex gap-2">
            <input
              id="custom-buyer-message"
              type="text"
              value={customDraft}
              onChange={(e) => onDraftChange(e.target.value)}
              placeholder="Write a WhatsApp message as the buyer..."
              className="flex-1 min-w-0 bg-[#111111] border border-[#222222] rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-white"
            />
            <button
              type="submit"
              disabled={loading || !customDraft.trim()}
              className="px-4 py-2.5 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-900 disabled:text-neutral-500 disabled:border disabled:border-[#222222] text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Check
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
