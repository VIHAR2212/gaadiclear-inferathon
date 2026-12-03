"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Volume2, VolumeX } from "lucide-react";
import { DealAnalysisResult } from "@/types/deal";
import { getPlainLanguageLabel } from "@/lib/ui/plain-labels";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxButton } from "@/design-system/astryx/primitives";
import { buildWhatsAppDispatchUrl } from "@/lib/escrow/razorpay";
import { useToast } from "@/components/ToastProvider";

interface WhatsAppReplyBoxProps {
  analysis: DealAnalysisResult;
  language: UiLanguage;
}

export const WhatsAppReplyBox = React.memo(function WhatsAppReplyBox({
  analysis,
  language,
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
    <div className="pt-4 sm:pt-5 border-t border-[var(--ax-border)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2.5 sm:mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-[var(--ax-text-primary)]">
            {dict.whatsappReplyTitle}
          </h3>
          <span className="text-xs text-[var(--ax-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[var(--ax-text-secondary)]">{languageLabel}</span>
          <span className="text-xs text-[var(--ax-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span
            className={`text-xs font-semibold ${
              outgoing_message.guardrail_passed
                ? "text-[var(--ax-positive)]"
                : "text-[var(--ax-warning)]"
            }`}
          >
            {outgoing_message.guardrail_passed ? dict.safetyPassed : dict.rudeBlocked}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <AstryxButton
            variant="ghost"
            onClick={handleToggleSpeak}
            className="min-h-[40px] sm:min-h-[34px] px-2.5 py-1 text-xs"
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
            className="min-h-[40px] sm:min-h-[34px] px-2.5 py-1 text-xs"
            aria-label={dict.copyReply}
          >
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

          {canDispatchOnWhatsApp ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold bg-[var(--ax-positive)] text-white hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)]"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{dict.sendOnWhatsapp}</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold bg-[var(--ax-surface-subtle)] text-[var(--ax-text-muted)] border border-[var(--ax-border)] opacity-55 cursor-not-allowed"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{dict.sendOnWhatsapp}</span>
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5 sm:p-4 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] space-y-2.5 sm:space-y-3">
        {outgoing_message.blocked_original_draft && (
          <div className="p-2.5 sm:p-3 rounded-lg bg-[var(--ax-danger-subtle)] border border-[var(--ax-border)]">
            <div className="text-xs font-semibold text-[var(--ax-danger)] mb-1">
              {dict.blockedDraftLabel}
            </div>
            <p className="text-xs text-[var(--ax-text-secondary)] line-through leading-relaxed">
              {outgoing_message.blocked_original_draft}
            </p>
          </div>
        )}

        <p className="text-xs sm:text-sm text-[var(--ax-text-primary)] leading-relaxed">
          {outgoing_message.text}
        </p>
      </div>
    </div>
  );
});
