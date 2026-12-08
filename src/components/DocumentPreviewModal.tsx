"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { IncomingArtifact } from "@/types/deal";
import {
  formatFileSizeBytes,
  getDocumentPreviewKind,
  getShortFileKindLabel,
  UploadedDocumentMeta,
} from "@/lib/documents/types";
import { formatCleanArtifactTitle, getPlainSenderLabel } from "@/lib/ui/plain-labels";

interface DocumentPreviewModalProps {
  caseId: string;
  artifact: IncomingArtifact | null;
  fileMeta: UploadedDocumentMeta | null;
  authUserId?: string | null;
  authAccessToken?: string | null;
  onClose: () => void;
  onDownload: (
    artifact: IncomingArtifact,
    fileMeta: UploadedDocumentMeta,
    existingBlob?: Blob | null
  ) => void;
}

export function DocumentPreviewModal({
  caseId,
  artifact,
  fileMeta,
  authUserId,
  authAccessToken,
  onClose,
  onDownload,
}: DocumentPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [imageZoomed, setImageZoomed] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const blobRef = useRef<Blob | null>(null);

  const open = Boolean(artifact && fileMeta);
  const previewKind = fileMeta
    ? getDocumentPreviewKind(fileMeta.mimeType, fileMeta.filename)
    : "pdf";

  const revokeUrl = useCallback((url: string | null) => {
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore cleanup errors
      }
    }
  }, []);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  // Fetch authenticated file bytes into an in-memory Blob URL
  useEffect(() => {
    if (!artifact || !fileMeta || !caseId) {
      setBlobUrl((prev) => {
        revokeUrl(prev);
        return null;
      });
      blobRef.current = null;
      setTextContent(null);
      setError(null);
      setLoading(false);
      setImageZoomed(false);
      setImageBroken(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setTextContent(null);
    setImageZoomed(false);
    setImageBroken(false);
    blobRef.current = null;

    const params = new URLSearchParams({
      caseId,
      artifactId: fileMeta.artifactId,
    });
    if (authUserId) {
      params.set("userId", authUserId);
    }

    const headers: HeadersInit = {};
    if (authAccessToken) {
      headers.Authorization = `Bearer ${authAccessToken}`;
    }

    let createdUrl: string | null = null;

    fetch(`/api/documents?${params.toString()}`, {
      headers,
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          let message = "Could not load the uploaded document.";
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson?.error) message = errJson.error;
          } catch {
            // Keep default friendly message
          }
          throw new Error(message);
        }
        return res.blob();
      })
      .then(async (blob) => {
        if (cancelled) return;
        blobRef.current = blob;
        if (previewKind === "text") {
          const text = await blob.text();
          if (!cancelled) {
            setTextContent(text);
          }
        }
        createdUrl = URL.createObjectURL(blob);
        if (cancelled) {
          revokeUrl(createdUrl);
          return;
        }
        setBlobUrl((prev) => {
          revokeUrl(prev);
          return createdUrl;
        });
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(
          err instanceof Error && err.message
            ? err.message
            : "Could not load the uploaded document."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
      if (createdUrl) {
        revokeUrl(createdUrl);
      }
    };
  }, [artifact, authAccessToken, authUserId, caseId, fileMeta, previewKind, reloadNonce, revokeUrl]);

  if (!artifact || !fileMeta) return null;

  const title = formatCleanArtifactTitle(artifact.label);
  const uploaderLabel =
    fileMeta.uploadedByRole === "seller"
      ? "From Seller"
      : fileMeta.uploadedByRole === "buyer"
      ? "From Buyer"
      : getPlainSenderLabel(artifact.sender);
  const kindLabel = getShortFileKindLabel(fileMeta.mimeType, fileMeta.filename);
  const sizeLabel = formatFileSizeBytes(fileMeta.sizeBytes);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-modal-title"
      data-testid="document-preview-modal"
      className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[880px] max-h-[92vh] flex flex-col overflow-hidden rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#161614] border border-[var(--border-strong)] shadow-2xl">
        {/* Dark Asphalt Masthead */}
        <div className="relative bg-[#181816] px-4 sm:px-5 pt-4 pb-3.5 border-b border-white/10 shrink-0">
          <span
            aria-hidden="true"
            className="absolute top-0 inset-x-0 h-[3px] bg-[#C84B11]"
          />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="document-preview-modal-title"
                className="text-[15.5px] font-semibold text-[#F5F3EE] leading-snug truncate"
              >
                {title}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[#A8A59C] font-mono tabular-nums">
                <span className="font-sans">{uploaderLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{kindLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{sizeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[260px]" title={fileMeta.filename}>
                  {fileMeta.filename}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {previewKind === "image" && blobUrl && !loading && !error && !imageBroken && (
                <button
                  type="button"
                  onClick={() => setImageZoomed((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[12px] font-medium text-[#F5F3EE] transition-colors whitespace-nowrap shrink-0"
                >
                  {imageZoomed ? (
                    <>
                      <ZoomOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Fit</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Zoom</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                data-testid="modal-download-doc-btn"
                onClick={() => onDownload(artifact, fileMeta, blobRef.current)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#AE3F0D] text-[12px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close document preview"
                data-testid="modal-close-doc-btn"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[#E5E3DC] transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Document Viewport */}
        <div className="flex-1 min-h-[320px] overflow-auto bg-[var(--bg-strip)] p-4 sm:p-5">
          {loading ? (
            <div className="h-[360px] flex flex-col items-center justify-center gap-3 text-[var(--ink-secondary)]">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <p className="text-[13px] font-medium">Loading original document…</p>
            </div>
          ) : error ? (
            <div className="h-[320px] flex flex-col items-center justify-center text-center gap-3 max-w-md mx-auto">
              <div className="w-11 h-11 rounded-full bg-[var(--danger-bg)] text-[var(--danger-ink)] flex items-center justify-center">
                <AlertCircle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Preview unavailable
                </p>
                <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
                  {error}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12.5px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(artifact, fileMeta, blobRef.current)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--cta-bg)] text-[var(--cta-ink)] text-[12.5px] font-medium transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Original</span>
                </button>
              </div>
            </div>
          ) : previewKind === "image" && blobUrl ? (
            <div className="flex flex-col items-center justify-center min-h-[340px]">
              {imageBroken ? (
                <div className="py-12 text-center space-y-2 text-[var(--ink-secondary)]">
                  <ImageIcon className="w-8 h-8 mx-auto text-[var(--ink-muted)]" aria-hidden="true" />
                  <p className="text-[13px] font-medium">
                    This image could not be displayed inline.
                  </p>
                  <button
                    type="button"
                    onClick={() => onDownload(artifact, fileMeta, blobRef.current)}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--cta-bg)] text-[var(--cta-ink)] text-[12.5px] font-medium"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download Image</span>
                  </button>
                </div>
              ) : (
                <img
                  src={blobUrl}
                  alt={title}
                  referrerPolicy="no-referrer"
                  onError={() => setImageBroken(true)}
                  className={`rounded-lg border border-[var(--border)] bg-black/5 transition-transform duration-150 ${
                    imageZoomed
                      ? "max-w-none w-auto h-auto"
                      : "max-w-full max-h-[68vh] w-auto h-auto object-contain"
                  }`}
                />
              )}
            </div>
          ) : previewKind === "pdf" && blobUrl ? (
            <div className="space-y-2.5">
              <iframe
                src={blobUrl}
                title={title}
                data-testid="pdf-preview-frame"
                className="w-full h-[66vh] min-h-[420px] rounded-lg border border-[var(--border)] bg-white"
              />
              <p className="text-[11.5px] text-[var(--ink-muted)] text-center">
                If your browser restricts embedded PDF previews, use the Download button above to open the original file.
              </p>
            </div>
          ) : previewKind === "audio" && blobUrl ? (
            <div className="max-w-xl mx-auto py-4 space-y-4">
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-lg bg-[var(--doc-mic-bg)] text-[var(--doc-mic-ink)] inline-flex items-center justify-center shrink-0">
                    <Mic className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--ink-primary)] truncate">
                      {fileMeta.filename}
                    </p>
                    <p className="text-[11.5px] text-[var(--ink-muted)]">
                      {uploaderLabel} · Voice recording
                    </p>
                  </div>
                </div>
                <audio
                  controls
                  src={blobUrl}
                  data-testid="audio-preview-player"
                  className="w-full"
                >
                  Your browser does not support inline audio playback.
                </audio>
              </div>

              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 space-y-1.5">
                <p className="text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                  Verified Transcript
                </p>
                <p className="font-mono text-[12px] text-[var(--ink-primary)] leading-relaxed whitespace-pre-wrap break-words">
                  {artifact.rawContent}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--ink-secondary)]">
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>{fileMeta.filename}</span>
              </div>
              <pre className="font-mono text-[12px] text-[var(--ink-primary)] leading-relaxed whitespace-pre-wrap break-words">
                {textContent ?? artifact.rawContent}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
