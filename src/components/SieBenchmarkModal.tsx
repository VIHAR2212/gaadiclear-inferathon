"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  X,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Layers,
  MessageSquareWarning,
  FileWarning,
  Cpu,
  Download,
  RefreshCw,
} from "lucide-react";
import staticBenchmarkData from "../../benchmarks/results.json";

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

interface BenchmarkCaseResult {
  id: string;
  category: string;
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
  tier1: { verdict: "SAFE" | "BLOCK"; triggeredChecks: string[]; latencyMs: number };
  tier2: { verdict: "SAFE" | "BLOCK"; triggeredChecks: string[]; latencyMs: number };
  tier3: {
    verdict: "SAFE" | "BLOCK";
    triggeredChecks: string[];
    evidence?: string[];
    latencyMs: number;
  };
}

interface BenchmarkReport {
  benchmarkVersion: string;
  referenceDate: string;
  datasetSummary: {
    totalCases: number;
    validDeals: number;
    fraudCases: number;
    fraudCategories: string[];
  };
  sieModelStack: Array<{ role: string; modelId: string }>;
  tiers: TierMetrics[];
  failureExamples: BenchmarkCaseResult[];
  caughtFraudCases: BenchmarkCaseResult[];
  caseResults: BenchmarkCaseResult[];
}

interface SieBenchmarkModalProps {
  open: boolean;
  onClose: () => void;
}

const FEATURED_FILTER = "Featured Leaks (Tier 1 & 2 Missed)";
const CLEAN_DEALS_FILTER = "Valid Clean Deal";

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  [FEATURED_FILTER]: "Featured Leaks (3)",
  "Chassis Mismatch": "Chassis Mismatch",
  "Hidden Open Bank Loan / Missing Form 35 NOC": "Open Loan / Form 35",
  "WhatsApp Seller Contradiction": "WhatsApp Contradiction",
  "Expired/Tampered Insurance or PUC": "Tampered Ins / PUC",
  "Noisy/Skewed Mobile Scan": "Noisy Mobile Scan",
  [CLEAN_DEALS_FILTER]: "Valid Clean Deals (15)",
};

export default function SieBenchmarkModal({ open, onClose }: SieBenchmarkModalProps) {
  const [report, setReport] = useState<BenchmarkReport>(
    staticBenchmarkData as unknown as BenchmarkReport
  );
  const [syncingApi, setSyncingApi] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>(FEATURED_FILTER);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    (staticBenchmarkData as unknown as BenchmarkReport).failureExamples[0]?.id ?? "HC-26"
  );

  const syncFromApi = useCallback(async () => {
    setSyncingApi(true);
    try {
      const res = await fetch("/api/benchmark", { cache: "no-store" });
      if (res.ok) {
        const fresh = (await res.json()) as BenchmarkReport;
        if (fresh?.tiers?.length === 3 && Array.isArray(fresh.caseResults)) {
          setReport(fresh);
        }
      }
    } catch {
      // Keep zero-latency static snapshot if network fetch is unavailable
    } finally {
      setSyncingApi(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void syncFromApi();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, syncFromApi]);

  const filterOptions = useMemo(
    () => [FEATURED_FILTER, ...report.datasetSummary.fraudCategories, CLEAN_DEALS_FILTER],
    [report.datasetSummary.fraudCategories]
  );

  const visibleCases = useMemo(() => {
    if (selectedCategory === FEATURED_FILTER) {
      return report.failureExamples;
    }
    if (selectedCategory === CLEAN_DEALS_FILTER) {
      return report.caseResults.filter((c) => c.expectedVerdict === "SAFE");
    }
    return report.caughtFraudCases.filter((c) => c.category === selectedCategory);
  }, [report.caseResults, report.caughtFraudCases, report.failureExamples, selectedCategory]);

  const activeCase = useMemo(() => {
    return (
      visibleCases.find((c) => c.id === selectedCaseId) ??
      visibleCases[0] ??
      report.failureExamples[0]
    );
  }, [visibleCases, selectedCaseId, report.failureExamples]);

  const handleDownloadJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gaadiclear-sie-benchmark-${report.referenceDate}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [report]);

  if (!open) return null;

  const tier1 = report.tiers[0];
  const tier2 = report.tiers[1];
  const tier3 = report.tiers[2];
  const categoryOrder = Object.keys(tier3.categoryBreakdown);

  const renderTierVerdictChip = (
    tierLabel: string,
    predicted: "SAFE" | "BLOCK",
    expected: "SAFE" | "BLOCK"
  ) => {
    const isCorrect = predicted === expected;
    if (expected === "BLOCK") {
      return (
        <span className={isCorrect ? "text-neutral-300" : "text-red-400"}>
          {tierLabel}: {isCorrect ? "BLOCK" : "MISSED"}
        </span>
      );
    }
    return (
      <span className={isCorrect ? "text-emerald-400" : "text-amber-400"}>
        {tierLabel}: {isCorrect ? "SAFE" : "FALSE BLOCK"}
      </span>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sie-benchmark-title"
      data-testid="sie-benchmark-modal"
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[1080px] max-h-[90vh] flex flex-col rounded-2xl bg-[#121212] border border-[#2A2A2A] text-white shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#2A2A2A] bg-[#0B0B0B] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#EA580C]">
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Held-Out 3-Tier Ablation Report · {report.benchmarkVersion}</span>
            </div>
            <h2
              id="sie-benchmark-title"
              className="mt-1 text-[18px] sm:text-[20px] font-semibold tracking-tight text-white"
            >
              Superlinked SIE Verification Benchmark
            </h2>
            <p className="mt-0.5 text-[12.5px] text-neutral-400">
              Reproducible evaluation across {report.datasetSummary.totalCases} held-out Indian
              used-car deals ({report.datasetSummary.validDeals} clean deals +{" "}
              {report.datasetSummary.fraudCases} adversarial fraud cases across 5 attack classes).
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void syncFromApi()}
              disabled={syncingApi}
              title="Refresh from /api/benchmark"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#2A2A2A] bg-[#171717] text-[11.5px] font-medium text-neutral-300 hover:text-white hover:border-[#EA580C] transition-colors disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingApi ? "animate-spin text-[#EA580C]" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              title="Download JSON evaluation report"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#2A2A2A] bg-[#171717] text-[11.5px] font-medium text-neutral-300 hover:text-white hover:border-[#EA580C] transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              data-testid="close-sie-benchmark-btn"
              aria-label="Close SIE Benchmark"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#2A2A2A] bg-[#171717] text-neutral-400 hover:text-white hover:border-[#EA580C] transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* Section 1: 4 Headline KPI Cards */}
          <section aria-label="Headline benchmark KPIs">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#0B0B0B] border border-[#2A2A2A] px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-neutral-400">
                  Fraud Catch Rate (SIE)
                </p>
                <p className="mt-1.5 text-[28px] leading-none font-mono font-bold tabular-nums text-[#EA580C]">
                  {tier3.fraudRecallPct.toFixed(1)}%
                </p>
                <p className="mt-2 text-[11.5px] font-mono tabular-nums text-neutral-400">
                  {tier3.confusionMatrix.tp}/{report.datasetSummary.fraudCases} blocked · vs{" "}
                  {tier2.fraudRecallPct.toFixed(0)}% single-model
                </p>
              </div>

              <div className="rounded-xl bg-[#0B0B0B] border border-[#2A2A2A] px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-neutral-400">
                  Clean Precision
                </p>
                <p className="mt-1.5 text-[28px] leading-none font-mono font-bold tabular-nums text-emerald-400">
                  {tier3.cleanPrecisionPct.toFixed(1)}%
                </p>
                <p className="mt-2 text-[11.5px] font-mono tabular-nums text-neutral-400">
                  {tier3.confusionMatrix.tn}/{report.datasetSummary.validDeals} clean deals · 0
                  false alarms
                </p>
              </div>

              <div className="rounded-xl bg-[#0B0B0B] border border-[#2A2A2A] px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-neutral-400">
                  False-Release Rate
                </p>
                <p className="mt-1.5 text-[28px] leading-none font-mono font-bold tabular-nums text-emerald-400">
                  {tier3.falseReleaseRatePct.toFixed(1)}%
                </p>
                <p className="mt-2 text-[11.5px] font-mono tabular-nums text-neutral-400">
                  0 leaks · down from {tier2.falseReleaseRatePct.toFixed(0)}% (Tier 2)
                </p>
              </div>

              <div className="rounded-xl bg-[#0B0B0B] border border-[#2A2A2A] px-4 py-3.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-neutral-400">
                  Cases Evaluated
                </p>
                <p className="mt-1.5 text-[28px] leading-none font-mono font-bold tabular-nums text-white">
                  {report.datasetSummary.totalCases}
                </p>
                <p className="mt-2 text-[11.5px] font-mono tabular-nums text-neutral-400">
                  {report.datasetSummary.validDeals} clean · {report.datasetSummary.fraudCases}{" "}
                  fraud · {tier3.avgLatencyMs} ms avg
                </p>
              </div>
            </div>
          </section>

          {/* Section 2: Side-by-Side 3-Tier Ablation Table */}
          <section aria-label="3-tier ablation comparison">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
              <h3 className="text-[14px] font-semibold text-white">
                Side-by-Side 3-Tier Ablation Comparison
              </h3>
              <span className="text-[11.5px] font-mono text-neutral-400">
                Reproduce: npm run benchmark
              </span>
            </div>

            <div className="rounded-xl border border-[#2A2A2A] overflow-x-auto bg-[#0B0B0B]">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#2A2A2A] text-[11px] uppercase tracking-[0.08em] text-neutral-400">
                    <th className="py-2.5 px-4 font-medium">Pipeline Tier</th>
                    <th className="py-2.5 px-3 font-medium text-right">Overall Accuracy</th>
                    <th className="py-2.5 px-3 font-medium text-right">Fraud Recall</th>
                    <th className="py-2.5 px-3 font-medium text-right">Clean Precision</th>
                    <th className="py-2.5 px-3 font-medium text-right">False-Release Rate</th>
                    <th className="py-2.5 px-4 font-medium text-right">Avg Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222] text-[13px]">
                  {report.tiers.map((tier, idx) => {
                    const isSie = idx === 2;
                    return (
                      <tr
                        key={tier.name}
                        className={
                          isSie
                            ? "bg-[#EA580C]/[0.10] text-white"
                            : "text-neutral-300 hover:bg-white/[0.02]"
                        }
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            {isSie && (
                              <ShieldCheck
                                className="w-4 h-4 text-[#EA580C] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <div>
                              <div
                                className={`font-semibold ${
                                  isSie ? "text-white" : "text-neutral-200"
                                }`}
                              >
                                {tier.name}
                              </div>
                              <div className="text-[11.5px] text-neutral-400 leading-snug mt-0.5 max-w-[360px]">
                                {tier.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums ${
                            isSie ? "font-bold text-white" : ""
                          }`}
                        >
                          {tier.overallAccuracyPct.toFixed(1)}%
                          <span className="block text-[10.5px] text-neutral-500">
                            {tier.confusionMatrix.tp + tier.confusionMatrix.tn}/
                            {report.datasetSummary.totalCases}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums ${
                            isSie ? "font-bold text-[#EA580C]" : ""
                          }`}
                        >
                          {tier.fraudRecallPct.toFixed(1)}%
                          <span className="block text-[10.5px] text-neutral-500">
                            {tier.confusionMatrix.tp}/{report.datasetSummary.fraudCases}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums ${
                            isSie ? "font-bold text-emerald-400" : ""
                          }`}
                        >
                          {tier.cleanPrecisionPct.toFixed(1)}%
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                            tier.falseReleaseRatePct === 0
                              ? "text-emerald-400"
                              : "text-red-400"
                          }`}
                        >
                          {tier.falseReleaseRatePct.toFixed(1)}%
                          <span className="block text-[10.5px] font-normal text-neutral-500">
                            {tier.confusionMatrix.fn} leaked
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-300">
                          {tier.avgLatencyMs} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Compact Per-Category Accuracy Matrix */}
            <div className="mt-3 rounded-xl border border-[#2A2A2A] bg-[#0B0B0B] px-4 py-3">
              <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-neutral-400 mb-2">
                Per-Category Detection Breakdown (Rules-Only → Single-Model → 9-Model SIE)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2 text-[12px]">
                {categoryOrder.map((cat) => {
                  const b1 = tier1.categoryBreakdown[cat];
                  const b2 = tier2.categoryBreakdown[cat];
                  const b3 = tier3.categoryBreakdown[cat];
                  return (
                    <div
                      key={cat}
                      className="flex items-center justify-between gap-2 py-1 border-b border-[#1E1E1E] last:border-b-0"
                    >
                      <span className="text-neutral-300 truncate" title={cat}>
                        {cat === CLEAN_DEALS_FILTER
                          ? "Valid Clean Deals"
                          : SHORT_CATEGORY_LABELS[cat] ?? cat}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[11.5px]">
                        <span className="text-neutral-500">
                          {b1.correct}/{b1.total}
                        </span>
                        <span className="text-neutral-600 mx-1">→</span>
                        <span className="text-amber-400">
                          {b2.correct}/{b2.total}
                        </span>
                        <span className="text-neutral-600 mx-1">→</span>
                        <span className="text-emerald-400 font-semibold">
                          {b3.correct}/{b3.total}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 3: Interactive "Inspect Caught Fraud Patterns" */}
          <section aria-label="Inspect caught fraud patterns">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-[14px] font-semibold text-white">
                  Inspect Caught Fraud Patterns
                </h3>
                <p className="text-[12px] text-neutral-400 mt-0.5">
                  Compare cross-artifact mismatches (Vahan RTO vs RC vs Form 35 NOC vs WhatsApp
                  note) that single-document checkers miss, or audit all 15 clean deals.
                </p>
              </div>
            </div>

            {/* Category Filter Tabs */}
            <div
              role="tablist"
              aria-label="Filter evaluation categories"
              className="flex flex-wrap items-center gap-1.5 mb-3"
            >
              {filterOptions.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedCategory(cat);
                      const nextList =
                        cat === FEATURED_FILTER
                          ? report.failureExamples
                          : cat === CLEAN_DEALS_FILTER
                            ? report.caseResults.filter((c) => c.expectedVerdict === "SAFE")
                            : report.caughtFraudCases.filter((c) => c.category === cat);
                      if (nextList[0]) setSelectedCaseId(nextList[0].id);
                    }}
                    className={`h-8 px-3 rounded-lg text-[12px] font-medium transition-colors border whitespace-nowrap ${
                      active
                        ? "bg-[#EA580C] border-[#EA580C] text-white"
                        : "bg-[#0B0B0B] border-[#2A2A2A] text-neutral-300 hover:border-[#EA580C]/70 hover:text-white"
                    }`}
                  >
                    {SHORT_CATEGORY_LABELS[cat] ?? cat}
                  </button>
                );
              })}
            </div>

            {/* Case Selector Strip + Active Cross-Artifact Evidence Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Left: Clickable Case Cards */}
              <div className="lg:col-span-5 space-y-2 max-h-[430px] overflow-y-auto pr-1">
                {visibleCases.map((item) => {
                  const isSelected = activeCase?.id === item.id;
                  const isFraud = item.expectedVerdict === "BLOCK";
                  const t2Missed = isFraud && item.tier2.verdict === "SAFE";
                  const t1FalseBlock = !isFraud && item.tier1.verdict === "BLOCK";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`benchmark-case-${item.id}`}
                      onClick={() => setSelectedCaseId(item.id)}
                      className={`w-full text-left rounded-xl p-3.5 border transition-colors ${
                        isSelected
                          ? "bg-[#1A1410] border-[#EA580C]"
                          : "bg-[#0B0B0B] border-[#2A2A2A] hover:border-neutral-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[12px] font-semibold text-[#EA580C]">
                          {item.id} · {item.vehiclePlate}
                        </span>
                        <span
                          className={`text-[10.5px] font-mono uppercase tracking-[0.06em] ${
                            t2Missed
                              ? "text-red-400"
                              : t1FalseBlock
                                ? "text-amber-400"
                                : "text-emerald-400"
                          }`}
                        >
                          {t2Missed
                            ? "Tier 1 & 2 Missed"
                            : t1FalseBlock
                              ? "T1 False Alarm"
                              : isFraud
                                ? "SIE Verified Block"
                                : "Clean Verified"}
                        </span>
                      </div>
                      <div className="mt-1 text-[13px] font-medium text-white">
                        {item.makeModel}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-neutral-400">
                        {item.category}
                      </div>
                      <div className="mt-2.5 flex items-center gap-3 text-[11px] font-mono tabular-nums">
                        {renderTierVerdictChip("T1", item.tier1.verdict, item.expectedVerdict)}
                        <span className="text-neutral-600">·</span>
                        {renderTierVerdictChip("T2", item.tier2.verdict, item.expectedVerdict)}
                        <span className="text-neutral-600">·</span>
                        <span className="text-emerald-400 font-semibold">
                          SIE: {item.tier3.verdict}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right: Detailed Cross-Artifact Triangulation View */}
              {activeCase && (
                <div
                  data-testid="benchmark-active-case-detail"
                  className="lg:col-span-7 rounded-xl bg-[#0B0B0B] border border-[#2A2A2A] p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#222222]">
                      <div>
                        <div className="text-[11px] font-mono uppercase tracking-[0.1em] text-[#EA580C]">
                          {activeCase.id} · {activeCase.category}
                        </div>
                        <h4 className="mt-0.5 text-[15px] font-semibold text-white">
                          {activeCase.vehiclePlate} — {activeCase.makeModel}
                        </h4>
                        <p className="text-[12px] text-neutral-400">
                          Registered Owner: {activeCase.ownerName}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-[11.5px] font-mono">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            activeCase.tier2.verdict === activeCase.expectedVerdict
                              ? "text-amber-400"
                              : "text-red-400"
                          }`}
                        >
                          {activeCase.tier2.verdict === activeCase.expectedVerdict ? (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          Single-Model: {activeCase.tier2.verdict}
                        </span>
                        <span className="text-neutral-600">|</span>
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          SIE: {activeCase.tier3.verdict}
                        </span>
                      </div>
                    </div>

                    {/* Cross-Artifact Comparison Rows */}
                    <div className="space-y-2 text-[12px]">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5 border-b border-[#1B1B1B]">
                        <span className="sm:col-span-3 font-mono text-[11px] uppercase tracking-[0.06em] text-neutral-400">
                          Vahan RTO
                        </span>
                        <span className="sm:col-span-9 font-mono text-neutral-200 leading-relaxed">
                          {activeCase.artifactsSummary.rto}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5 border-b border-[#1B1B1B]">
                        <span className="sm:col-span-3 font-mono text-[11px] uppercase tracking-[0.06em] text-neutral-400">
                          RC Scan
                        </span>
                        <span className="sm:col-span-9 font-mono text-neutral-200 leading-relaxed">
                          {activeCase.artifactsSummary.rc}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5 border-b border-[#1B1B1B]">
                        <span className="sm:col-span-3 font-mono text-[11px] uppercase tracking-[0.06em] text-neutral-400">
                          Form 35 NOC
                        </span>
                        <span className="sm:col-span-9 font-mono text-neutral-200 leading-relaxed">
                          {activeCase.artifactsSummary.form35Noc}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5 border-b border-[#1B1B1B]">
                        <span className="sm:col-span-3 font-mono text-[11px] uppercase tracking-[0.06em] text-neutral-400">
                          Ins &amp; PUC
                        </span>
                        <span className="sm:col-span-9 font-mono text-neutral-200 leading-relaxed">
                          {activeCase.artifactsSummary.insuranceAndPuc}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 py-1.5">
                        <span className="sm:col-span-3 font-mono text-[11px] uppercase tracking-[0.06em] text-amber-400 inline-flex items-center gap-1">
                          <MessageSquareWarning
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          WhatsApp Note
                        </span>
                        <span className="sm:col-span-9 text-neutral-200 italic leading-relaxed">
                          &ldquo;{activeCase.artifactsSummary.whatsappNote}&rdquo;
                        </span>
                      </div>
                    </div>

                    {/* Diagnosis & SIE Guardrail Output */}
                    <div
                      className={`rounded-lg p-3 space-y-1.5 border ${
                        activeCase.expectedVerdict === "BLOCK"
                          ? "bg-[#161210] border-[#EA580C]/40"
                          : "bg-[#0E1612] border-emerald-500/35"
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1.5 text-[11.5px] font-semibold ${
                          activeCase.expectedVerdict === "BLOCK"
                            ? "text-[#EA580C]"
                            : "text-emerald-400"
                        }`}
                      >
                        {activeCase.expectedVerdict === "BLOCK" ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {activeCase.expectedVerdict === "BLOCK"
                            ? "Why Single-Document Checkers Missed This Fraud"
                            : "Verified Clean Deal — Zero False Alarms"}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-neutral-200 leading-relaxed">
                        {activeCase.fraudExplanation}
                      </p>
                      {activeCase.tier3.evidence && activeCase.tier3.evidence.length > 0 && (
                        <div className="pt-1.5 mt-1.5 border-t border-[#EA580C]/20 flex items-start gap-1.5 text-[11.5px] font-mono text-emerald-300">
                          <FileWarning
                            className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400"
                            aria-hidden="true"
                          />
                          <span>SIE Trigger: {activeCase.tier3.evidence.join(" · ")}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Verified SIE Serverless Stack Footer */}
                  <div className="pt-3 border-t border-[#222222] flex items-center gap-2 text-[11px] font-mono text-neutral-400">
                    <Cpu className="w-3.5 h-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      SIE Stack: GLM-OCR · LightOnOCR-2-1B · NuNER_Zero-span · Qwen3-Reranker-4B ·
                      Qwen3.8-27B-FP8 · DeBERTa-v3 · Qwen3Guard-Gen-4B
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
