"use client";

import React, { useState } from "react";
import { CheckSquare, RotateCcw, Square } from "lucide-react";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { AstryxBanner, AstryxButton, AstryxSurface } from "@/design-system/astryx/primitives";

export function RtoChecklist({ language }: { language: UiLanguage }) {
  const dict = getDictionary(language);
  const { heading, progressSuffix, allReadyMessage, resetChecklist, items } = dict.checklist;

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const completedCount = items.filter((item) => checkedIds[item.id]).length;
  const allDone = completedCount === items.length;

  const toggleItem = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <AstryxSurface as="section" aria-labelledby="checklist-heading" className="p-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--ax-border)]">
        <h2 id="checklist-heading" className="text-lg font-semibold text-[var(--ax-text-primary)]">
          {heading}
        </h2>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm font-mono tabular-nums font-semibold text-[var(--ax-text-primary)]">
            {completedCount} / {items.length} {progressSuffix}
          </span>
          <AstryxButton
            variant="ghost"
            onClick={() => setCheckedIds({})}
            disabled={completedCount === 0}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            {resetChecklist}
          </AstryxButton>
        </div>
      </div>

      {/* Clean progress bar */}
      <div className="h-1.5 w-full rounded-full bg-[var(--ax-surface-subtle)] overflow-hidden mt-5">
        <div
          className="h-full bg-[var(--ax-positive)] transition-transform duration-200 origin-left"
          style={{ transform: `scaleX(${completedCount / items.length})` }}
        />
      </div>

      {allDone && (
        <div className="mt-4">
          <AstryxBanner tone="positive" description={allReadyMessage} />
        </div>
      )}

      <ul className="divide-y divide-[var(--ax-border)] mt-4">
        {items.map((item) => {
          const isChecked = Boolean(checkedIds[item.id]);
          return (
            <li key={item.id} className="py-3.5 first:pt-2 last:pb-1">
              <button
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                onClick={() => toggleItem(item.id)}
                className="w-full text-left flex items-start gap-3.5 py-1 rounded-lg hover:bg-[var(--ax-surface-subtle)] px-2 -mx-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)]"
              >
                {isChecked ? (
                  <CheckSquare
                    className="w-5 h-5 text-[var(--ax-positive)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Square
                    className="w-5 h-5 text-[var(--ax-text-muted)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-semibold ${
                      isChecked
                        ? "line-through text-[var(--ax-text-muted)]"
                        : "text-[var(--ax-text-primary)]"
                    }`}
                  >
                    {item.title}
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--ax-text-secondary)] mt-1 leading-relaxed">
                    {item.why}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </AstryxSurface>
  );
}
