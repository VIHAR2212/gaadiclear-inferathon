"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, KeyRound, Play, Plus, Search, Trash2, X } from "lucide-react";
import { DemoCasePreset } from "@/types/deal";
import { UiLanguage } from "@/lib/i18n/translations";
import {
  CustomCaseRecord,
  getCasePartySummary,
  isCustomCaseId,
  resolveUserDealRole,
} from "@/lib/cases/custom-cases";
import {
  filterDealCases,
  getAutoSuggestMatches,
  SearchableCaseEntry,
  splitHighlightSegments,
} from "@/lib/cases/case-search";
import { formatIndianPlate } from "@/lib/ui/plain-labels";
import { CarBrandLogo } from "@/components/CarBrandLogo";

interface CasesOverviewGridProps {
  presets: readonly DemoCasePreset[];
  customCaseMap: ReadonlyMap<string, CustomCaseRecord>;
  soldCasesMap?: ReadonlyMap<string, string>;
  currentUserId: string | null;
  language: UiLanguage;
  onSelectCase: (preset: DemoCasePreset) => void;
  onOpenAddModal: () => void;
  onOpenJoinModal: () => void;
  onDeleteCustomCase: (caseId: string) => void;
  onStartAutoDemo?: () => void;
}

interface CaseOverviewMeta {
  title: string;
  pillLabel: string;
  pillClass: string;
  isSold?: boolean;
}

interface IndexedCasePayload {
  preset: DemoCasePreset;
  isCustom: boolean;
  customRecord?: CustomCaseRecord;
  canDelete: boolean;
  meta: CaseOverviewMeta;
}

const BUILTIN_OVERVIEW_META: Record<string, CaseOverviewMeta> = {
  "case-1": {
    title: "All Papers Clear",
    pillLabel: "Safe",
    pillClass:
      "bg-emerald-500/12 text-emerald-700 border-emerald-500/30 [html[data-ax-mode='dark']_&]:text-emerald-300",
  },
  "case-2": {
    title: "Marathi Voice + Slip",
    pillLabel: "Challan Cut",
    pillClass:
      "bg-[var(--ok-bg)] text-[var(--ok-ink)] border-[var(--ok-ink)]/25",
  },
  "case-3": {
    title: "Unknown UPI + Note",
    pillLabel: "Clarify",
    pillClass:
      "bg-[var(--warn-bg)] text-[var(--warn-ink)] border-[var(--warn-ink)]/25",
  },
  "case-4": {
    title: "Bank Loan Pending",
    pillLabel: "Loan Locked",
    pillClass:
      "bg-[var(--danger-bg)] text-[var(--danger-ink)] border-[var(--danger-ink)]/25",
  },
  "case-5": {
    title: "Rude Message Fixed",
    pillLabel: "Fixed",
    pillClass:
      "bg-[var(--warn-bg)] text-[var(--warn-ink)] border-[var(--warn-ink)]/25",
  },
};

function getOverviewMeta(
  preset: DemoCasePreset,
  isCustom: boolean,
  customRecord?: CustomCaseRecord,
  isSold = false
): CaseOverviewMeta {
  if (isSold) {
    const baseTitle = isCustom
      ? customRecord?.title || preset.title || "Custom Deal"
      : BUILTIN_OVERVIEW_META[preset.id]?.title || preset.title;
    return {
      title: baseTitle,
      pillLabel: "SOLD",
      pillClass:
        "bg-emerald-500/18 text-emerald-400 border-emerald-500/60 font-mono font-extrabold tracking-[0.12em]",
      isSold: true,
    };
  }
  if (isCustom) {
    return {
      title: customRecord?.title || preset.title || "Custom Deal",
      pillLabel: "Custom",
      pillClass:
        "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/30",
    };
  }
  return (
    BUILTIN_OVERVIEW_META[preset.id] || {
      title: preset.title,
      pillLabel: "Active",
      pillClass:
        "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border)]",
    }
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = splitHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, i) =>
        seg.match ? (
          <mark
            key={i}
            className="bg-orange-500/20 text-[#C84B11] [html[data-ax-mode='dark']_&]:bg-emerald-500/20 [html[data-ax-mode='dark']_&]:text-emerald-300 font-semibold rounded-[2px]"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

export const CasesOverviewGrid = React.memo(function CasesOverviewGrid({
  presets,
  customCaseMap,
  soldCasesMap,
  currentUserId,
  onSelectCase,
  onOpenAddModal,
  onOpenJoinModal,
  onDeleteCustomCase,
  onStartAutoDemo,
}: CasesOverviewGridProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const indexedEntries = useMemo<SearchableCaseEntry<IndexedCasePayload>[]>(() => {
    return presets.map((preset, idx) => {
      const isCustom = isCustomCaseId(preset.id);
      const customRecord = customCaseMap.get(preset.id);
      const isSold = Boolean(
        customRecord?.dealStatus === "SOLD" || soldCasesMap?.has(preset.id)
      );
      const canDelete =
        isCustom &&
        (!customRecord ||
          resolveUserDealRole(customRecord, currentUserId) === "creator");
      const caseNumberLabel = customRecord
        ? `Case ${customRecord.caseNumber}`
        : `Case ${idx + 1}`;
      const meta = getOverviewMeta(preset, isCustom, customRecord, isSold);
      const parties = getCasePartySummary(preset, customCaseMap);
      const formattedPlate = formatIndianPlate(parties.vehicleNumber);

      return {
        id: preset.id,
        caseNumberLabel,
        title: meta.title,
        vehicleNumber: parties.vehicleNumber,
        formattedPlate,
        carName: parties.carName,
        sellerName: parties.sellerName,
        buyerName: parties.buyerName,
        statusLabel: meta.pillLabel,
        payload: {
          preset,
          isCustom,
          customRecord,
          canDelete,
          meta,
        },
      };
    });
  }, [presets, customCaseMap, soldCasesMap, currentUserId]);

  const filteredEntries = useMemo(
    () => filterDealCases(indexedEntries, searchQuery),
    [indexedEntries, searchQuery]
  );

  const suggestions = useMemo(
    () => getAutoSuggestMatches(indexedEntries, searchQuery, 5),
    [indexedEntries, searchQuery]
  );

  const trimmedQuery = searchQuery.trim();
  const showDropdown = dropdownOpen && trimmedQuery.length > 0;

  useEffect(() => {
    if (!showDropdown) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [showDropdown]);

  const handleOpenSuggestion = (preset: DemoCasePreset) => {
    setDropdownOpen(false);
    setActiveIndex(-1);
    onSelectCase(preset);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setDropdownOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setDropdownOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!showDropdown || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < suggestions.length) {
      e.preventDefault();
      handleOpenSuggestion(suggestions[activeIndex].payload.preset);
    }
  };

  return (
    <section aria-label="Your Deals" className="space-y-3">
      {/* Header Bar: Title + Count on left, Join via Code + New Request on right */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.015em] text-[var(--ink-primary)] truncate">
            Your Deals
          </h2>
          <span className="font-mono text-[12px] font-semibold tabular-nums text-[var(--ink-muted)] shrink-0">
            {trimmedQuery ? `${filteredEntries.length} / ${presets.length}` : presets.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onStartAutoDemo && (
            <button
              type="button"
              onClick={onStartAutoDemo}
              data-demo-trigger="true"
              data-testid="dashboard-auto-demo-btn"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[#EA580C]/70 text-[var(--ink-primary)] hover:bg-[#EA580C]/10 hover:border-[#EA580C] text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <Play className="w-3.5 h-3.5 text-[#EA580C] fill-current shrink-0" aria-hidden="true" />
              <span>Auto Demo</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenJoinModal}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] text-[var(--ink-primary)] hover:border-orange-500/40 text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <KeyRound className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>Join with Code</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[13px] font-medium whitespace-nowrap shrink-0 active:scale-[0.985] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
          >
            <Plus className="w-4 h-4 stroke-[2.25] shrink-0" aria-hidden="true" />
            <span>New Deal</span>
          </button>
        </div>
      </div>

      {/* Prominent Instant Auto-Suggest "Search Case" Bar (Instamart-Style Live Autocomplete) */}
      <div ref={searchBoxRef} className="relative z-20">
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search deals"
            aria-expanded={showDropdown}
            aria-controls="case-autosuggest-listbox"
            aria-autocomplete="list"
            data-testid="search-case-input"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDropdownOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => {
              if (searchQuery.trim().length > 0) {
                setDropdownOpen(true);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search name or car number"
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] [html[data-ax-mode='dark']_&]:border-white/15 text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear case search"
              data-testid="clear-case-search-btn"
              className="absolute right-2 w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Instant Live Auto-Suggest Dropdown (up to 5 matches) */}
        {showDropdown && (
          <div
            id="case-autosuggest-listbox"
            role="listbox"
            aria-label="Matching deal case suggestions"
            data-testid="case-autosuggest-dropdown"
            className="absolute left-0 right-0 mt-1.5 rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border-strong)] [html[data-ax-mode='dark']_&]:border-white/15 shadow-2xl overflow-hidden"
          >
            {suggestions.length > 0 ? (
              <div className="divide-y divide-[var(--border)] [html[data-ax-mode='dark']_&]:divide-white/[0.08]">
                {suggestions.map((item, idx) => {
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      data-testid={`autosuggest-item-${item.id}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleOpenSuggestion(item.payload.preset)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        isHighlighted
                          ? "bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:bg-white/[0.06]"
                          : "hover:bg-[var(--bg-subtle)] [html[data-ax-mode='dark']_&]:hover:bg-white/[0.05]"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                            <HighlightedText
                              text={`${item.caseNumberLabel} · ${item.title}`}
                              query={trimmedQuery}
                            />
                          </span>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10.5px] font-medium border whitespace-nowrap shrink-0 ${item.payload.meta.pillClass}`}
                          >
                            {item.statusLabel}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[var(--ink-secondary)]">
                          <span className="font-mono font-semibold text-[var(--ink-primary)]">
                            <HighlightedText text={item.formattedPlate} query={trimmedQuery} />
                          </span>
                          <span aria-hidden="true" className="text-[var(--ink-muted)]">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <CarBrandLogo carName={item.carName} size="xs" />
                            <span>
                              <HighlightedText text={item.carName} query={trimmedQuery} />
                            </span>
                          </span>
                          <span aria-hidden="true" className="text-[var(--ink-muted)] hidden sm:inline">
                            ·
                          </span>
                          <span className="text-[var(--ink-muted)]">
                            Seller:{" "}
                            <span className="text-[var(--ink-secondary)] font-medium">
                              <HighlightedText text={item.sellerName} query={trimmedQuery} />
                            </span>{" "}
                            · Buyer:{" "}
                            <span className="text-[var(--ink-secondary)] font-medium">
                              <HighlightedText text={item.buyerName} query={trimmedQuery} />
                            </span>
                          </span>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent)] shrink-0">
                        <span>Open</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-[12.5px] text-[var(--ink-secondary)]">
                  No matching cases found for &ldquo;{trimmedQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    onOpenAddModal();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create New Case</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Single-Column Vertical Stack of Full-Width Horizontal Rectangle Rows */}
      <div
        data-testid="cases-scroll-container"
        className="max-h-[540px] overflow-y-auto space-y-3 pr-1 gc-cases-scroll"
      >
        {filteredEntries.length === 0 ? (
          <div
            data-testid="cases-empty-state"
            className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] [html[data-ax-mode='dark']_&]:border-white/10 px-6 py-10 text-center space-y-3"
          >
            <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
              No matching cases found
            </p>
            <p className="text-[12.5px] text-[var(--ink-muted)] max-w-md mx-auto">
              Try searching another vehicle number, car model, seller, or buyer name—or start a new deal case.
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              {trimmedQuery && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="inline-flex items-center justify-center h-9 px-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--ink-primary)] hover:border-orange-500/40 transition-colors"
                >
                  Clear Search
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddModal}
                data-testid="empty-create-case-btn"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#C84B11] hover:bg-[#D95516] text-white text-[12.5px] font-medium transition-colors"
              >
                <Plus className="w-4 h-4 stroke-[2.25]" aria-hidden="true" />
                <span>Create New Case</span>
              </button>
            </div>
          </div>
        ) : (
          filteredEntries.map((entry) => {
            const { preset, canDelete, meta } = entry.payload;

            return (
              <article
                key={entry.id}
                data-case-card={entry.id}
                className="group relative w-full rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] [html[data-ax-mode='dark']_&]:border-white/[0.10] hover:border-orange-500/45 transition-all duration-150"
              >
                <button
                  type="button"
                  onClick={() => onSelectCase(preset)}
                  className="w-full text-left pl-5 pr-12 py-4 rounded-xl grid grid-cols-1 md:grid-cols-[minmax(300px,1.75fr)_minmax(195px,1fr)_minmax(195px,1fr)_172px] items-start md:items-center gap-2.5 md:gap-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {/* Column 1: Case Number & Title on top, Vehicle Number + Car Name underneath */}
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink-primary)] leading-snug truncate">
                      <HighlightedText
                        text={`${entry.caseNumberLabel} · ${entry.title}`}
                        query={trimmedQuery}
                      />
                    </h3>
                    <p className="text-[13px] text-[var(--ink-secondary)] leading-snug flex items-center gap-1.5 min-w-0">
                      <span className="font-mono font-semibold text-[var(--ink-primary)] tracking-[0.01em] shrink-0">
                        <HighlightedText text={entry.formattedPlate} query={trimmedQuery} />
                      </span>
                      <span className="text-[var(--ink-muted)] shrink-0" aria-hidden="true">
                        ·
                      </span>
                      <CarBrandLogo carName={entry.carName} size="xs" />
                      <span className="truncate min-w-0">
                        <HighlightedText text={entry.carName} query={trimmedQuery} />
                      </span>
                    </p>
                  </div>

                  {/* Column 2: Seller — aligned strictly in one vertical line across all rows */}
                  <div className="min-w-0 text-left">
                    <p className="text-[13px] text-[var(--ink-secondary)] leading-snug whitespace-nowrap truncate">
                      <span className="text-[var(--ink-muted)]">Seller:</span>{" "}
                      <span className="font-medium text-[var(--ink-primary)]">
                        <HighlightedText text={entry.sellerName} query={trimmedQuery} />
                      </span>
                    </p>
                  </div>

                  {/* Column 3: Buyer — aligned strictly in one vertical line across all rows */}
                  <div className="min-w-0 text-left">
                    <p className="text-[13px] text-[var(--ink-secondary)] leading-snug whitespace-nowrap truncate">
                      <span className="text-[var(--ink-muted)]">Buyer:</span>{" "}
                      <span className="font-medium text-[var(--ink-primary)]">
                        <HighlightedText text={entry.buyerName} query={trimmedQuery} />
                      </span>
                    </p>
                  </div>

                  {/* Column 4: Case Status (or bold SOLD stamp) + subtle "Open →" hover indicator */}
                  <div className="flex items-center justify-between gap-2.5 shrink-0">
                    <span
                      data-testid={meta.isSold ? `case-row-sold-${entry.id}` : undefined}
                      className={`inline-flex items-center justify-center w-[108px] px-2.5 py-1 rounded-md text-[12px] border whitespace-nowrap shrink-0 ${
                        meta.isSold ? "border-2 -rotate-1" : "font-medium"
                      } ${meta.pillClass}`}
                    >
                      {meta.isSold ? "✓ SOLD" : meta.pillLabel}
                    </span>

                    <span className="inline-flex items-center justify-end gap-1 w-[52px] text-[12.5px] font-medium text-[var(--ink-muted)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-hover:text-[var(--accent)] transition-all duration-150 whitespace-nowrap shrink-0">
                      <span>Open</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </button>

                {canDelete && (
                  <button
                    type="button"
                    aria-label={`Delete ${entry.caseNumberLabel}`}
                    title={`Delete ${entry.caseNumberLabel}`}
                    onClick={() => onDeleteCustomCase(preset.id)}
                    className="absolute top-1/2 -translate-y-1/2 right-2.5 z-10 p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--danger-ink)] hover:bg-[var(--danger-bg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
});
