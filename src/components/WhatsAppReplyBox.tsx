"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Send, Volume2, VolumeX } from "lucide-react";
import { DealAnalysisResult } from "@/types/deal";
import { getPlainLanguageLabel } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxButton } from "@/design-system/astryx/primitives";
import { buildWhatsAppDispatchUrl } from "@/lib/escrow/razorpay";
import { useToast } from "@/components/ToastProvider";

interface WhatsAppReplyBoxProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
  isStepRoot?: boolean;
  customDraft?: string;
  loading?: boolean;
  onDraftChange?: (value: string) => void;
  onSubmitDraft?: (e: React.FormEvent) => void;
}

export const WhatsAppReplyBox = React.memo(function WhatsAppReplyBox({
  analysis,
  language,
  customDraft = "",
  loading = false,
  onDraftChange,
  onSubmitDraft,
}: WhatsAppReplyBoxProps) {
  const dict = getDictionary(language);
  const toast = useToast();
  const { outgoing_message } = analysis;
  const languageLabel = getPlainLanguageLabel(outgoing_message.language);
  const canDispatchOnWhatsApp = outgoing_message.guardrail_passed === true;
  const whatsappUrl = buildWhatsAppDispatchUrl(outgoing_message.text);

  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSpeaking(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [outgoing_message.text]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(outgoing_message.text);
      setCopied(true);
      toast.info(dict.toasts.copiedTitle, dict.toasts.copiedDescription);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  const handleToggleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(outgoing_message.text);
    utterance.lang =
      outgoing_message.language === "mr-IN"
        ? "mr-IN"
        : outgoing_message.language === "hi-IN" || outgoing_message.language === "hinglish"
        ? "hi-IN"
        : "en-IN";
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="space-y-3">
      {/* Flat Reply Card directly on canvas */}
      <section
        aria-label={dict.whatsappReplyTitle}
        className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden"
      >
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
              {dict.whatsappReplyTitle}
            </h2>
            <span className="text-[12px] text-[var(--ink-muted)]" aria-hidden="true">
              ·
            </span>
            <span className="text-[12px] text-[var(--ink-secondary)]">{languageLabel}</span>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium shrink-0 ${
              outgoing_message.guardrail_passed
                ? "bg-[var(--ok-bg)] text-[var(--ok-ink)]"
                : "bg-[var(--warn-bg)] text-[var(--warn-ink)]"
            }`}
          >
            {outgoing_message.guardrail_passed && (
              <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            )}
            <span>{outgoing_message.guardrail_passed ? dict.safetyPassed : dict.rudeBlocked}</span>
          </span>
        </div>

        <div className="p-4 space-y-3">
          {outgoing_message.blocked_original_draft && (
            <div className="px-3 py-2.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border)] border-l-[3px] border-l-[var(--danger-ink)]">
              <div className="text-[11.5px] font-semibold text-[var(--danger-ink)] mb-0.5">
                {dict.blockedDraftLabel}
              </div>
              <p className="text-[12px] text-[var(--ink-secondary)] line-through leading-relaxed">
                {outgoing_message.blocked_original_draft}
              </p>
            </div>
          )}

          <p className="text-[13.5px] text-[var(--ink-primary)] leading-relaxed">
            {outgoing_message.text}
          </p>
        </div>

        <div className="px-4 py-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <AstryxButton
              variant="secondary"
              onClick={handleToggleSpeak}
              className="min-h-[38px] px-3 py-1.5 text-xs"
              aria-label={speaking ? dict.stopListening : dict.listenReply}
            >
              {speaking ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{dict.stopListening}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{dict.listenReply}</span>
                </>
              )}
            </AstryxButton>

            <AstryxButton
              variant="secondary"
              onClick={handleCopy}
              className="min-h-[38px] px-3 py-1.5 text-xs"
              aria-label={dict.copyReply}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--ok-ink)]" aria-hidden="true" />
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

          {canDispatchOnWhatsApp ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-[10px] text-xs font-medium bg-[var(--cta-bg)] text-[var(--cta-ink)] gc-hover-cta transition-opacity"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{dict.sendOnWhatsapp}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-[10px] text-xs font-medium bg-[var(--bg-subtle)] text-[var(--ink-muted)] border border-[var(--border)] opacity-55 cursor-not-allowed"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{dict.sendOnWhatsapp}</span>
            </button>
          )}
        </div>
      </section>

      {/* Flat Guardrail Live Tester Card directly on canvas */}
      {onDraftChange && onSubmitDraft && (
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
