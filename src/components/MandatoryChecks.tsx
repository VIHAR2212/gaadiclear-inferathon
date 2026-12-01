"use client";

import React from "react";
import { DealAnalysisResult } from "@/types/deal";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { buildThreeMandatoryChecks } from "@/lib/ui/plain-labels";

interface MandatoryChecksProps {
  analysis: DealAnalysisResult;
}

export function MandatoryChecks({ analysis }: MandatoryChecksProps) {
  const checks = buildThreeMandatoryChecks(analysis);

  return (
    <div className="pt-5 border-t border-[#222222]">
      <h3 className="text-sm font-semibold text-white mb-3">
        3 Mandatory Checks Before Paying
      </h3>

      <div className="space-y-2.5">
        {checks.map((item) => {
          const stateColor =
            item.state === "passed"
              ? "text-emerald-500"
              : item.state === "warning"
              ? "text-amber-500"
              : "text-rose-500";

          return (
            <div
              key={item.id}
              className="p-3.5 rounded-xl bg-[#111111] border border-[#222222] flex items-start gap-3"
            >
              {item.state === "passed" && (
                <CheckCircle2
                  className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {item.state === "warning" && (
                <AlertTriangle
                  className="w-5 h-5 text-amber-500 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {item.state === "blocked" && (
                <XCircle
                  className="w-5 h-5 text-rose-500 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{item.title}</span>
                  <span className={`text-xs font-semibold shrink-0 ${stateColor}`}>
                    {item.stateLabel}
                  </span>
                </div>
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                  {item.explanation}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
