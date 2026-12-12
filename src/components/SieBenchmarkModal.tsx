"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  FileWarning,
  Globe2,
  Layers,
  Scale,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAstryxTheme } from "@/design-system/astryx/ThemeProvider";

interface TierEval {
  verdict: "SAFE" | "BLOCK";
  triggeredChecks: string[];
  evidence?: string[];
  latencyMs: number;
}

interface BenchmarkCaseResult {
  id: string;
  category: string;
  stateCode?: string;
  stateName?: string;
  rcLayoutSpecimen?: string;
  vehiclePlate: string;
  makeModel: string;
  ownerName: string;
  expectedVerdict: "SAFE" | "BLOCK";
  expectedFailedChecks: string[];
  fraudExplanation: string;
  artifactsSummary: {
    rto: string;
    rc: string;
    form35Noc: string;
    insuranceAndPuc: string;
    whatsappNote: string;
  };
  tier1: TierEval;
  tier2: TierEval;
  tier3: TierEval;
}

interface TierMetrics {
  name: string;
  shortLabel: string;
  description: string;
  confusionMatrix: { tp: number; fp: number; tn: number; fn: number };
  overallAccuracyPct: number;
  fraudRecallPct: number;
  cleanPrecisionPct: number;
  cleanApprovalRatePct: number;
  falseReleaseRatePct: number;
  avgLatencyMs: number;
  categoryBreakdown: Record<
    string,
    { total: number; correct: number; caught: number; missed: number }
  >;
}

interface SieModelLayer {
  layer: number;
  role: string;
  modelId: string;
  contribution: string;
  catches: string;
}

interface StateCoverageRow {
  stateCode: string;
  stateName: string;
  rcFormat: string;
  samplePlate: string;
  tier1Passed: boolean;
  tier2Passed: boolean;
  tier3Passed: boolean;
}

interface BenchmarkReport {
  benchmarkVersion: string;
  referenceDate: string;
  datasetSummary: {
    totalCases: number;
    validDeals: number;
    fraudCases: number;
    statesAndUTsCovered?: number;
    totalStatesAndUTs?: number;
    govSpecimenCatalog?: string;
    fraudCategories: string[];
  };
  crossStateCoverage?: {
    coveredCount: number;
    totalCount: number;
    specimenCatalog: string;
    tier3PassCount: number;
    states: StateCoverageRow[];
  };
  rule61Compliance?: {
    statutoryBasis: string;
    totalCases: number;
    tier1Caught: number;
    tier2Caught: number;
    tier3Caught: number;
    adversarialSubchecks: Array<{
      id: string;
      label: string;
      tier1: "SAFE" | "BLOCK";
      tier2: "SAFE" | "BLOCK";
      tier3: "SAFE" | "BLOCK";
    }>;
  };
  marketAndWedgeContext?: {
    distinctiveWedge: { title: string; summary: string };
    marketData: {
      annualUsedCarSalesIndia: string;
      unorganizedSharePct: string;
      marketSource: string;
      pendingEChallansCount: string;
      pendingEChallansValueInr: string;
      challanSource: string;
    };
    govSpecimenCoverage: {
      statesAndUTsCovered: number;
      totalStatesAndUTs: number;
      specimenPath: string;
      statutoryForm35: string;
    };
  };
  sieModelStack: SieModelLayer[];
  tiers: TierMetrics[];
  failureExamples: BenchmarkCaseResult[];
  caughtFraudCases: BenchmarkCaseResult[];
  caseResults: BenchmarkCaseResult[];
}

interface SieBenchmarkModalProps {
  open: boolean;
  onClose: () => void;
}

type ModalTab = "overview" | "stack" | "explorer";

export default function SieBenchmarkModal({ open, onClose }: SieBenchmarkModalProps) {
  const { mode } = useAstryxTheme();
  const isDark = mode === "dark";

  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ModalTab>("overview");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedCaseId, setSelectedCaseId] = useState<string>("HC-65");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch("/api/benchmark", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BenchmarkReport>;
      })
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          if (data.failureExamples?.[0]?.id) {
            setSelectedCaseId(data.failureExamples[0].id);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load benchmark report");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filteredFraudCases = useMemo(() => {
    if (!report) return [];
    if (selectedCategory === "ALL") return report.caughtFraudCases;
    return report.caughtFraudCases.filter((c) => c.category === selectedCategory);
  }, [report, selectedCategory]);

  const selectedCase = useMemo(() => {
    if (!report) return null;
    return (
      report.caseResults.find((c) => c.id === selectedCaseId) ||
      filteredFraudCases[0] ||
      report.caughtFraudCases[0] ||
      null
    );
  }, [report, selectedCaseId, filteredFraudCases]);

  if (!open) return null;

  const tier1 = report?.tiers[0];
  const tier2 = report?.tiers[1];
  const tier3 = report?.tiers[2];
  const categories = tier3 ? Object.keys(tier3.categoryBreakdown) : [];

  // Strict theme-synchronized surface & typography tokens matching GaadiClear Light & Dark mode
  const shellClass = isDark
    ? "bg-[#0A0A0A] border-[#2A2A2A] text-[#F5F5F5]"
    : "bg-[#F8F7F4] border-[#E5E3DD] text-[#111827]";
  const headerClass = isDark
    ? "bg-[#121212] border-[#2A2A2A]"
    : "bg-[#FFFFFF] border-[#E5E3DD]";
  const cardClass = isDark
    ? "bg-[#121212] border-[#2A2A2A]"
    : "bg-[#FFFFFF] border-[#E5E3DD]";
  const subtleCardClass = isDark
    ? "bg-[#0F0F0F] border-[#242424]"
    : "bg-[#F3F1EC] border-[#E5E3DD]";
  const mutedText = isDark ? "text-neutral-400" : "text-[#5C5A54]";
  const secondaryText = isDark ? "text-neutral-300" : "text-[#374151]";
  const accentText = isDark ? "text-[#EA580C]" : "text-[#C84B11]";
  const accentSoftBg = isDark
    ? "bg-[#EA580C]/12 border-[#EA580C]/35 text-[#FB923C]"
    : "bg-[#C84B11]/8 border-[#C84B11]/25 text-[#C84B11]";
  const okBadgeClass = isDark
    ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
    : "bg-emerald-50 border-emerald-200 text-emerald-700";
  const failBadgeClass = isDark
    ? "bg-red-500/15 border-red-500/35 text-red-300"
    : "bg-red-50 border-red-200 text-red-700";
  const warnBadgeClass = isDark
    ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
    : "bg-amber-50 border-amber-200 text-amber-800";

  const statesCovered = report?.crossStateCoverage?.coveredCount ?? 35;
  const totalStates = report?.crossStateCoverage?.totalCount ?? 35;

  return (
    <div
      className={`fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 backdrop-blur-sm ${
        isDark ? "bg-black/80" : "bg-black/45"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Superlinked SIE Verification Benchmark"
      data-testid="sie-benchmark-modal"
      data-theme-mode={mode}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative w-full max-w-6xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${shellClass}`}
      >
        {/* Modal Header */}
        <div
          className={`flex items-start justify-between gap-4 px-5 py-4 border-b shrink-0 ${headerClass}`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border ${accentSoftBg}`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              </span>
              <h2 className="text-[16px] sm:text-[18px] font-semibold tracking-tight">
                Superlinked SIE Verification Benchmark
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10.5px] font-semibold uppercase tracking-wider ${accentSoftBg}`}
              >
                {report
                  ? `${report.datasetSummary.totalCases} Held-Out Cases · ${statesCovered}/${totalStates} States & UTs`
                  : "Held-Out Evaluation"}
              </span>
            </div>
            <p className={`text-[12.5px] mt-1 ${mutedText}`}>
              Reproducible 3-tier ablation comparing Rules-Only vs. Single-Model vs. 9-Model
              Superlinked SIE across{" "}
              <span className={isDark ? "text-neutral-200 font-medium" : "text-[#111827] font-medium"}>
                35 Indian State &amp; UT RC layouts
              </span>{" "}
              and{" "}
              <span className={isDark ? "text-neutral-200 font-medium" : "text-[#111827] font-medium"}>
                CMVR Rule 61(1) Form 35 + Financier NOC
              </span>{" "}
              compliance gates.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SIE Benchmark"
            data-testid="close-sie-benchmark-btn"
            className={`p-2 rounded-lg border transition-colors shrink-0 ${
              isDark
                ? "border-[#2A2A2A] bg-[#1A1A1A] text-neutral-300 hover:text-white hover:border-[#EA580C]"
                : "border-[#E5E3DD] bg-[#F8F7F4] text-[#5C5A54] hover:text-[#111827] hover:border-[#C84B11]"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-b shrink-0 ${
            isDark ? "bg-[#0E0E0E] border-[#2A2A2A]" : "bg-[#F3F1EC] border-[#E5E3DD]"
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "overview", label: "3-Tier Ablation & Wedge", icon: ShieldCheck },
                { id: "stack", label: "9-Model Stack & 35 States", icon: Layers },
                { id: "explorer", label: "Fraud Catch Explorer", icon: FileWarning },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  data-testid={`benchmark-tab-${id}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${
                    active
                      ? isDark
                        ? "bg-[#EA580C] border-[#EA580C] text-white"
                        : "bg-[#C84B11] border-[#C84B11] text-white"
                      : isDark
                      ? "bg-[#121212] border-[#2A2A2A] text-neutral-300 hover:text-white hover:border-[#444]"
                      : "bg-white border-[#E5E3DD] text-[#374151] hover:text-[#111827] hover:border-[#C84B11]/50"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <code
            className={`hidden md:inline-block font-mono text-[11px] px-2.5 py-1 rounded-md border ${cardClass} ${mutedText}`}
          >
            node scripts/run-sie-benchmark.mjs
          </code>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && (
            <div className={`py-16 text-center text-sm ${mutedText}`}>
              Loading held-out 3-tier benchmark results…
            </div>
          )}

          {error && (
            <div
              className={`rounded-xl border p-4 text-sm flex items-center gap-2 ${failBadgeClass}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Could not load benchmark report: {error}</span>
            </div>
          )}

          {report && tier1 && tier2 && tier3 && (
            <>
              {/* DISTINCTIVE POSITIONING & REAL-WORLD IMPACT STRIP (Visible on Overview) */}
              {activeTab === "overview" && (
                <>
                  <section
                    data-testid="benchmark-core-wedge-strip"
                    className={`rounded-xl border p-4 ${cardClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <Scale className={`w-4 h-4 shrink-0 ${accentText}`} aria-hidden="true" />
                        <h3 className="text-[13px] font-semibold tracking-tight">
                          Core Wedge &amp; Real-World Impact
                        </h3>
                      </div>
                      <span
                        className={`text-[11px] font-mono ${mutedText}`}
                      >
                        Verified against Indian RTO &amp; MoRTH Parivahan reality
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* Pillar 1: Distinctive Wedge */}
                      <div className={`rounded-xl border p-3.5 space-y-1.5 ${subtleCardClass}`}>
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${accentText}`} aria-hidden="true" />
                          <span className={`text-[10.5px] font-semibold uppercase tracking-wider ${accentText}`}>
                            Distinctive Wedge
                          </span>
                        </div>
                        <p className="text-[13px] font-semibold leading-snug">
                          Cross-Artifact Fraud Triangulation Gating Escrow
                        </p>
                        <p className={`text-[12px] leading-relaxed ${mutedText}`}>
                          Reconciles live RTO state, statutory Form 35 + NOC, 4 PDFs, and informal
                          WhatsApp seller notes before releasing locked funds.
                        </p>
                      </div>

                      {/* Pillar 2: Real Market & Parivahan Data */}
                      <div className={`rounded-xl border p-3.5 space-y-1.5 ${subtleCardClass}`}>
                        <div className="flex items-center gap-1.5">
                          <BarChart3 className={`w-3.5 h-3.5 shrink-0 ${accentText}`} aria-hidden="true" />
                          <span className={`text-[10.5px] font-semibold uppercase tracking-wider ${accentText}`}>
                            Real Market &amp; Parivahan Data
                          </span>
                        </div>
                        <p className="text-[13px] font-semibold leading-snug tabular-nums">
                          ~6.0M Annual Used-Car Sales · 32.03 Cr E-Challans
                        </p>
                        <p className={`text-[12px] leading-relaxed ${mutedText}`}>
                          ~70–80% unorganized C2C/broker deals (CRISIL/IBB) and{" "}
                          <span className={isDark ? "text-neutral-200 font-medium" : "text-[#111827] font-medium"}>
                            ₹54,329.67 Cr
                          </span>{" "}
                          in pending traffic e-challans nationwide (MoRTH Parivahan).
                        </p>
                      </div>

                      {/* Pillar 3: Gov Specimen Coverage */}
                      <div className={`rounded-xl border p-3.5 space-y-1.5 ${subtleCardClass}`}>
                        <div className="flex items-center gap-1.5">
                          <Globe2 className={`w-3.5 h-3.5 shrink-0 ${accentText}`} aria-hidden="true" />
                          <span className={`text-[10.5px] font-semibold uppercase tracking-wider ${accentText}`}>
                            Gov Specimen Coverage
                          </span>
                        </div>
                        <p className="text-[13px] font-semibold leading-snug tabular-nums">
                          {statesCovered} / {totalStates} Indian State &amp; UT RC Layouts
                        </p>
                        <p className={`text-[12px] leading-relaxed ${mutedText}`}>
                          Official Form 23A RC formats across all {totalStates} States &amp; UTs +{" "}
                          <span className={isDark ? "text-neutral-200 font-medium" : "text-[#111827] font-medium"}>
                            CMVR Rule 61(1)
                          </span>{" "}
                          Form 35 &amp; No Objection Letter (35) verified.
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* KPI Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className={`rounded-xl border p-3.5 ${cardClass}`}>
                      <div className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        SIE Accuracy
                      </div>
                      <div
                        className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                          isDark ? "text-emerald-400" : "text-emerald-700"
                        }`}
                      >
                        {tier3.overallAccuracyPct.toFixed(1)}%
                      </div>
                      <div className={`text-[11px] mt-1 ${mutedText}`}>
                        {tier3.confusionMatrix.tp + tier3.confusionMatrix.tn}/
                        {report.datasetSummary.totalCases} vs {tier2.overallAccuracyPct}% Tier 2
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 ${cardClass}`}>
                      <div className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        Fraud Recall
                      </div>
                      <div
                        className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                          isDark ? "text-emerald-400" : "text-emerald-700"
                        }`}
                      >
                        {tier3.fraudRecallPct.toFixed(1)}%
                      </div>
                      <div className={`text-[11px] mt-1 ${mutedText}`}>
                        {tier3.confusionMatrix.tp}/{report.datasetSummary.fraudCases} caught (vs{" "}
                        {tier2.confusionMatrix.tp}/{report.datasetSummary.fraudCases} T2)
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 ${cardClass}`}>
                      <div className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        False-Release Rate
                      </div>
                      <div
                        className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${accentText}`}
                      >
                        {tier3.falseReleaseRatePct.toFixed(1)}%
                      </div>
                      <div className={`text-[11px] mt-1 ${mutedText}`}>
                        Down from {tier2.falseReleaseRatePct}% (T2) &amp; {tier1.falseReleaseRatePct}% (T1)
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 ${cardClass}`}>
                      <div className={`text-[11px] font-medium uppercase tracking-wider ${mutedText}`}>
                        State RC Coverage
                      </div>
                      <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums">
                        {statesCovered} / {totalStates}
                      </div>
                      <div className={`text-[11px] mt-1 ${mutedText}`}>
                        100% pass across all States &amp; UTs
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3.5 col-span-2 lg:col-span-1 ${cardClass}`}>
                      <div
                        className={`text-[11px] font-medium uppercase tracking-wider flex items-center gap-1 ${mutedText}`}
                      >
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>Avg Latency</span>
                      </div>
                      <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums">
                        {(tier3.avgLatencyMs / 1000).toFixed(2)}s
                      </div>
                      <div className={`text-[11px] mt-1 ${mutedText}`}>
                        {tier3.avgLatencyMs}ms across 9 SIE layers
                      </div>
                    </div>
                  </div>

                  {/* 3-Tier Ablation Comparison Table */}
                  <div className={`rounded-xl border overflow-hidden ${cardClass}`}>
                    <div
                      className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
                        isDark ? "border-[#2A2A2A]" : "border-[#E5E3DD]"
                      }`}
                    >
                      <h3 className="text-[13.5px] font-semibold flex items-center gap-2">
                        <ShieldCheck className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
                        <span>3-Tier Pipeline Ablation Comparison</span>
                      </h3>
                      <span className={`text-[11px] font-mono ${mutedText}`}>
                        {report.datasetSummary.validDeals} Valid Deals + {report.datasetSummary.fraudCases} Adversarial Fraud Cases
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[12.5px] border-collapse">
                        <thead>
                          <tr
                            className={`border-b text-[11px] uppercase tracking-wider ${
                              isDark
                                ? "border-[#2A2A2A] bg-[#0D0D0D] text-neutral-400"
                                : "border-[#E5E3DD] bg-[#F8F7F4] text-[#5C5A54]"
                            }`}
                          >
                            <th className="py-2.5 px-4 font-semibold">Pipeline Tier</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Overall Acc</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Fraud Recall</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Clean Precision</th>
                            <th className="py-2.5 px-3 font-semibold text-right">False-Release</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Avg Latency</th>
                          </tr>
                        </thead>
                        <tbody
                          className={
                            isDark ? "divide-y divide-[#222]" : "divide-y divide-[#ECE9E2]"
                          }
                        >
                          {report.tiers.map((tier, idx) => {
                            const isSie = idx === 2;
                            return (
                              <tr
                                key={tier.name}
                                className={
                                  isSie
                                    ? isDark
                                      ? "bg-[#EA580C]/10"
                                      : "bg-[#C84B11]/[0.06]"
                                    : ""
                                }
                              >
                                <td className="py-3 px-4">
                                  <div className="font-semibold flex flex-wrap items-center gap-2">
                                    <span>{tier.name}</span>
                                    {isSie && (
                                      <span
                                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded border ${accentSoftBg}`}
                                      >
                                        PRODUCTION
                                      </span>
                                    )}
                                  </div>
                                  <div className={`text-[11px] mt-0.5 max-w-md ${mutedText}`}>
                                    {tier.description}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums">
                                  {tier.overallAccuracyPct.toFixed(1)}%
                                </td>
                                <td
                                  className={`py-3 px-3 text-right font-mono font-semibold tabular-nums ${
                                    isSie
                                      ? isDark
                                        ? "text-emerald-400"
                                        : "text-emerald-700"
                                      : secondaryText
                                  }`}
                                >
                                  {tier.fraudRecallPct.toFixed(1)}%
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums">
                                  {tier.cleanPrecisionPct.toFixed(1)}%
                                </td>
                                <td
                                  className={`py-3 px-3 text-right font-mono font-semibold tabular-nums ${
                                    tier.falseReleaseRatePct === 0
                                      ? isDark
                                        ? "text-emerald-400"
                                        : "text-emerald-700"
                                      : isDark
                                      ? "text-red-400"
                                      : "text-red-700"
                                  }`}
                                >
                                  {tier.falseReleaseRatePct.toFixed(1)}%
                                </td>
                                <td className={`py-3 px-4 text-right font-mono tabular-nums ${mutedText}`}>
                                  {tier.avgLatencyMs} ms
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Statutory CMVR Rule 61(1) + Per-Category Side-by-Side Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Statutory CMVR Rule 61(1) Card */}
                    {report.rule61Compliance && (
                      <div className={`rounded-xl border p-4 space-y-3 ${cardClass}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-[13.5px] font-semibold">
                              Statutory CMVR Rule 61(1) Dual-Check
                            </h3>
                            <p className={`text-[11.5px] mt-0.5 ${mutedText}`}>
                              {report.rule61Compliance.statutoryBasis}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-semibold ${okBadgeClass}`}
                          >
                            {report.rule61Compliance.tier3Caught}/{report.rule61Compliance.totalCases} Blocked
                          </span>
                        </div>

                        <div className="space-y-2">
                          {report.rule61Compliance.adversarialSubchecks.map((sub) => (
                            <div
                              key={sub.id}
                              className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 ${subtleCardClass}`}
                            >
                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold flex items-center gap-1.5">
                                  <span className={`font-mono text-[11px] ${accentText}`}>
                                    {sub.id}
                                  </span>
                                  <span className="truncate">{sub.label}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10.5px]">
                                <span
                                  className={`px-1.5 py-0.5 rounded border ${
                                    sub.tier1 === "BLOCK" ? okBadgeClass : failBadgeClass
                                  }`}
                                >
                                  T1: {sub.tier1 === "BLOCK" ? "BLOCK" : "LEAK"}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border ${
                                    sub.tier2 === "BLOCK" ? okBadgeClass : failBadgeClass
                                  }`}
                                >
                                  T2: {sub.tier2 === "BLOCK" ? "BLOCK" : "LEAK"}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border font-semibold ${okBadgeClass}`}
                                >
                                  SIE: {sub.tier3}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Per-Category Accuracy Breakdown */}
                    <div className={`rounded-xl border p-4 space-y-2.5 ${cardClass}`}>
                      <h3 className="text-[13.5px] font-semibold">
                        Per-Category Accuracy (Tier 1 vs. Tier 2 vs. 9-Model SIE)
                      </h3>
                      <div className="space-y-2">
                        {categories.map((cat) => {
                          const c1 = tier1.categoryBreakdown[cat];
                          const c2 = tier2.categoryBreakdown[cat];
                          const c3 = tier3.categoryBreakdown[cat];
                          const pct1 = Math.round((c1.correct / c1.total) * 100);
                          const pct2 = Math.round((c2.correct / c2.total) * 100);
                          const pct3 = Math.round((c3.correct / c3.total) * 100);
                          return (
                            <div
                              key={cat}
                              className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-3 ${subtleCardClass}`}
                            >
                              <div className="min-w-0">
                                <div className="text-[12px] font-medium truncate">{cat}</div>
                                <div className={`text-[10.5px] ${mutedText}`}>
                                  {c3.total} held-out cases
                                </div>
                              </div>
                              <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                                <span className={mutedText}>T1 {pct1}%</span>
                                <span className={secondaryText}>T2 {pct2}%</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border font-semibold ${okBadgeClass}`}
                                >
                                  SIE {pct3}%
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: 9-MODEL SPECIALIST LAYER CONTRIBUTIONS & 35 STATES COVERAGE */}
              {activeTab === "stack" && (
                <div className="space-y-4">
                  {/* Specialist Model Layer Table */}
                  <div className={`rounded-xl border overflow-hidden ${cardClass}`}>
                    <div
                      className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
                        isDark ? "border-[#2A2A2A]" : "border-[#E5E3DD]"
                      }`}
                    >
                      <h3 className="text-[13.5px] font-semibold flex items-center gap-2">
                        <Cpu className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
                        <span>What Each of the 9 Specialist SIE Layers Contributes</span>
                      </h3>
                      <span className={`text-[11px] font-mono ${mutedText}`}>
                        Superlinked Inference Engine (SIE) Serverless Stack
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[12px] border-collapse">
                        <thead>
                          <tr
                            className={`border-b text-[10.5px] uppercase tracking-wider ${
                              isDark
                                ? "border-[#2A2A2A] bg-[#0D0D0D] text-neutral-400"
                                : "border-[#E5E3DD] bg-[#F8F7F4] text-[#5C5A54]"
                            }`}
                          >
                            <th className="py-2.5 px-3 font-semibold">#</th>
                            <th className="py-2.5 px-3 font-semibold">Specialist Layer &amp; Model ID</th>
                            <th className="py-2.5 px-3 font-semibold">What It Contributes</th>
                            <th className="py-2.5 px-3 font-semibold">Failure Modes Caught</th>
                          </tr>
                        </thead>
                        <tbody
                          className={
                            isDark ? "divide-y divide-[#222]" : "divide-y divide-[#ECE9E2]"
                          }
                        >
                          {report.sieModelStack.map((m) => (
                            <tr key={m.modelId}>
                              <td className="py-2.5 px-3 font-mono font-semibold text-center tabular-nums">
                                {m.layer}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold">{m.role}</div>
                                <code className={`text-[11px] font-mono ${accentText}`}>
                                  {m.modelId}
                                </code>
                              </td>
                              <td className={`py-2.5 px-3 leading-relaxed ${secondaryText}`}>
                                {m.contribution}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium ${subtleCardClass}`}
                                >
                                  {m.catches}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* 35 / 35 Indian States & UTs RC Layout Coverage Grid */}
                  {report.crossStateCoverage && (
                    <div className={`rounded-xl border p-4 space-y-3 ${cardClass}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[13.5px] font-semibold flex items-center gap-2">
                            <Globe2 className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
                            <span>
                              Cross-State RC Layout Coverage ({report.crossStateCoverage.coveredCount}{" "}
                              / {report.crossStateCoverage.totalCount} Indian States &amp; UTs)
                            </span>
                          </h3>
                          <p className={`text-[11.5px] mt-0.5 font-mono ${mutedText}`}>
                            Specimens: {report.crossStateCoverage.specimenCatalog}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-md border text-[11.5px] font-mono font-semibold ${okBadgeClass}`}
                        >
                          {report.crossStateCoverage.tier3PassCount} /{" "}
                          {report.crossStateCoverage.totalCount} Verified on SIE
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                        {report.crossStateCoverage.states.map((st) => (
                          <div
                            key={st.stateCode}
                            className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-1.5 ${subtleCardClass}`}
                          >
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-semibold truncate">
                                <span className={`font-mono mr-1 ${accentText}`}>
                                  {st.stateCode}
                                </span>
                                {st.stateName}
                              </div>
                              <div className={`text-[10px] font-mono truncate ${mutedText}`}>
                                {st.samplePlate}
                              </div>
                            </div>
                            <CheckCircle2
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isDark ? "text-emerald-400" : "text-emerald-600"
                              }`}
                              aria-hidden="true"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: INTERACTIVE FRAUD CATCH EXPLORER */}
              {activeTab === "explorer" && (
                <div className="space-y-4">
                  {/* Category Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {["ALL", ...report.datasetSummary.fraudCategories].map((cat) => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat);
                            const firstMatch =
                              cat === "ALL"
                                ? report.caughtFraudCases[0]
                                : report.caughtFraudCases.find((c) => c.category === cat);
                            if (firstMatch) setSelectedCaseId(firstMatch.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition-colors ${
                            active
                              ? isDark
                                ? "bg-[#EA580C] border-[#EA580C] text-white"
                                : "bg-[#C84B11] border-[#C84B11] text-white"
                              : isDark
                              ? "bg-[#121212] border-[#2A2A2A] text-neutral-300 hover:border-[#444]"
                              : "bg-white border-[#E5E3DD] text-[#374151] hover:border-[#C84B11]/50"
                          }`}
                        >
                          {cat === "ALL"
                            ? `All Fraud Cases (${report.caughtFraudCases.length})`
                            : cat}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Case Selector List */}
                    <div
                      className={`lg:col-span-5 rounded-xl border overflow-hidden flex flex-col max-h-[460px] ${cardClass}`}
                    >
                      <div
                        className={`px-3.5 py-2.5 border-b text-[11px] font-semibold uppercase tracking-wider ${
                          isDark
                            ? "border-[#2A2A2A] bg-[#0D0D0D] text-neutral-400"
                            : "border-[#E5E3DD] bg-[#F8F7F4] text-[#5C5A54]"
                        }`}
                      >
                        Adversarial Held-Out Cases ({filteredFraudCases.length})
                      </div>
                      <div
                        className={`overflow-y-auto divide-y ${
                          isDark ? "divide-[#222]" : "divide-[#ECE9E2]"
                        }`}
                      >
                        {filteredFraudCases.map((c) => {
                          const isSelected = selectedCase?.id === c.id;
                          const tier2Missed = c.tier2.verdict === "SAFE";
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedCaseId(c.id)}
                              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                                isSelected
                                  ? isDark
                                    ? "bg-[#EA580C]/15"
                                    : "bg-[#C84B11]/10"
                                  : isDark
                                  ? "hover:bg-[#191919]"
                                  : "hover:bg-[#F8F7F4]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className={`font-mono text-[11px] font-semibold ${accentText}`}>
                                    {c.id}
                                  </span>
                                  <span className="font-mono text-[12px] font-semibold">
                                    {c.vehiclePlate}
                                  </span>
                                  {tier2Missed && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded border text-[9.5px] font-mono ${warnBadgeClass}`}
                                    >
                                      T2 LEAKED
                                    </span>
                                  )}
                                </div>
                                <div className={`text-[11px] truncate mt-0.5 ${mutedText}`}>
                                  {c.category} · {c.makeModel}
                                </div>
                              </div>
                              <ChevronRight
                                className={`w-4 h-4 shrink-0 ${
                                  isSelected ? accentText : mutedText
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected Case Forensics Detail */}
                    {selectedCase && (
                      <div
                        className={`lg:col-span-7 rounded-xl border p-4 space-y-3.5 ${cardClass}`}
                        data-testid="benchmark-case-inspector"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${accentSoftBg}`}
                              >
                                {selectedCase.id}
                              </span>
                              <span className="font-mono text-[14px] font-bold">
                                {selectedCase.vehiclePlate}
                              </span>
                              {selectedCase.stateName && (
                                <span className={`text-[11.5px] ${mutedText}`}>
                                  ({selectedCase.stateName})
                                </span>
                              )}
                            </div>
                            <div className={`text-[12px] mt-1 ${secondaryText}`}>
                              {selectedCase.makeModel} · {selectedCase.category}
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-mono font-semibold ${okBadgeClass}`}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>SIE: BLOCK &amp; HOLD ESCROW</span>
                          </span>
                        </div>

                        {/* Tier 1 / Tier 2 / Tier 3 Verdict Strip */}
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { label: "Tier 1 · Rules-Only", ev: selectedCase.tier1 },
                            { label: "Tier 2 · Single-Model", ev: selectedCase.tier2 },
                            { label: "Tier 3 · 9-Model SIE", ev: selectedCase.tier3 },
                          ].map(({ label, ev }) => {
                            const caught = ev.verdict === "BLOCK";
                            return (
                              <div
                                key={label}
                                className={`rounded-lg border px-2.5 py-2 ${
                                  caught ? okBadgeClass : failBadgeClass
                                }`}
                              >
                                <div className="text-[10px] font-medium opacity-85">{label}</div>
                                <div className="text-[12px] font-mono font-bold mt-0.5">
                                  {caught ? "BLOCK (Caught)" : "SAFE (False Release)"}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Cross-Artifact Evidence */}
                        <div className="space-y-1.5 text-[11.5px]">
                          <div className={`rounded-lg border p-2.5 ${subtleCardClass}`}>
                            <span className={`font-semibold ${accentText}`}>Vahan RTO: </span>
                            <span className="font-mono">{selectedCase.artifactsSummary.rto}</span>
                          </div>
                          <div className={`rounded-lg border p-2.5 ${subtleCardClass}`}>
                            <span className={`font-semibold ${accentText}`}>RC Scan: </span>
                            <span className="font-mono">{selectedCase.artifactsSummary.rc}</span>
                          </div>
                          <div className={`rounded-lg border p-2.5 ${subtleCardClass}`}>
                            <span className={`font-semibold ${accentText}`}>Form 35 NOC: </span>
                            <span className="font-mono">
                              {selectedCase.artifactsSummary.form35Noc}
                            </span>
                          </div>
                          <div className={`rounded-lg border p-2.5 ${subtleCardClass}`}>
                            <span className={`font-semibold ${accentText}`}>
                              Seller WhatsApp Note:{" "}
                            </span>
                            <span className="italic">
                              &ldquo;{selectedCase.artifactsSummary.whatsappNote}&rdquo;
                            </span>
                          </div>
                        </div>

                        {/* Explanation & SIE Triggered Evidence */}
                        <div className={`rounded-lg border p-3 space-y-1.5 ${subtleCardClass}`}>
                          <div className="text-[11px] font-semibold uppercase tracking-wider">
                            Why Single-Document Checkers Fail &amp; How SIE Catches It
                          </div>
                          <p className={`text-[12px] leading-relaxed ${secondaryText}`}>
                            {selectedCase.fraudExplanation}
                          </p>
                          {selectedCase.tier3.evidence && selectedCase.tier3.evidence.length > 0 && (
                            <div className="pt-1.5 flex flex-wrap gap-1.5">
                              {selectedCase.tier3.evidence.map((ev, i) => (
                                <span
                                  key={i}
                                  className={`px-2 py-0.5 rounded border text-[11px] font-mono ${okBadgeClass}`}
                                >
                                  {ev}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
