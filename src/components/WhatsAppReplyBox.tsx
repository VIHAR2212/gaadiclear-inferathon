"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { getPlainLanguageLabel } from "@/lib/ui/plain-labels";

interface WhatsAppReplyBoxProps {
  analysis: DealAnalysisResult;
}

export function WhatsAppReplyBox({ analysis }: WhatsAppReplyBoxProps) {
  const { outgoing_message } = analysis;
  const languageLabel = getPlainLanguageLabel(outgoing_message.language);

  return (
    <div className="pt-5 border-t border-[#222222]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-semibold text-white">WhatsApp Reply Ready to Send</h3>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-neutral-400">{languageLabel}</span>
          <span className="text-neutral-600" aria-hidden="true">
            ·
          </span>
          <span
            className={
              outgoing_message.guardrail_passed
                ? "text-emerald-500 font-medium"
                : "text-amber-500 font-medium"
            }
          >
            {outgoing_message.guardrail_passed
              ? "Safety Check Passed"
              : "Rude Message Blocked & Rewritten"}
          </span>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-[#111111] border border-[#222222] space-y-3">
        {outgoing_message.blocked_original_draft && (
          <div className="p-3 rounded-lg bg-black border border-rose-500/40">
            <div className="text-xs font-semibold text-rose-500 mb-1">
              Blocked draft (not sent)
            </div>
            <p className="text-xs text-neutral-400 line-through leading-relaxed">
              {outgoing_message.blocked_original_draft}
            </p>
          </div>
        )}

        <p className="text-sm text-white leading-relaxed">{outgoing_message.text}</p>
      </div>
    </div>
  );
}
