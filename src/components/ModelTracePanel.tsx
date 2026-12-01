"use client";

import React from "react";
import { SieTraceStep } from "@/types/deal";
import { getPlainTraceLabel } from "@/lib/ui/plain-labels";

interface ModelTracePanelProps {
  trace: SieTraceStep[];
}

export function ModelTracePanel({ trace }: ModelTracePanelProps) {
  return (
    <div className="pt-5 border-t border-[#222222]">
      <h3 className="text-sm font-semibold text-white mb-3">
        AI Models Used (Superlinked SIE)
      </h3>

      <div className="divide-y divide-[#222222] rounded-xl bg-[#111111] border border-[#222222] px-4">
        {trace.map((step, idx) => {
          const plainLabel = getPlainTraceLabel(step);
          const statusColor =
            step.status === "ok"
              ? "text-emerald-500"
              : step.status === "warning"
              ? "text-amber-500"
              : "text-rose-500";
          const statusText =
            step.status === "ok"
              ? "Done"
              : step.status === "warning"
              ? "Needs Check"
              : "Blocked";

          return (
            <div
              key={`${step.step}-${idx}`}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-white">{plainLabel}</span>
                  <span className="text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className={`font-medium ${statusColor}`}>{statusText}</span>
                </div>
                <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">{step.summary}</p>
              </div>

              <div className="font-mono text-[11px] text-neutral-400 tabular-nums shrink-0 sm:text-right">
                <div>{step.model}</div>
                <div className="text-neutral-500">{step.latency_ms} ms</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
