"use client";

import React, { useState } from "react";
import demoCasesData from "../../data/demo-cases.json";
import { DealAnalysisResult, DemoCasePreset } from "@/types/deal";
import {
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
  CheckCircle2,
  XCircle,
  FileText,
  Mic,
  Image as ImageIcon,
  MessageSquare,
  Send,
  Lock,
  Unlock,
  Cpu,
} from "lucide-react";

const PRESETS = demoCasesData as DemoCasePreset[];

export default function GaadiClearDashboard() {
  const [selectedPreset, setSelectedPreset] = useState<DemoCasePreset>(PRESETS[0]);
  const [analysis, setAnalysis] = useState<DealAnalysisResult>(PRESETS[0].expectedResult);
  const [customDraft, setCustomDraft] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [humanApproved, setHumanApproved] = useState<boolean>(false);
  const [showRawJson, setShowRawJson] = useState<boolean>(false);

  const runPipeline = async (preset: DemoCasePreset, overrideMsg?: string) => {
    setLoading(true);
    setHumanApproved(false);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId: preset.id,
          customMessage: overrideMsg,
        }),
      });
      const data = await res.json();
      if (data.ok && data.result) {
        setAnalysis(data.result);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCase = (preset: DemoCasePreset) => {
    setSelectedPreset(preset);
    setCustomDraft("");
    runPipeline(preset);
  };

  const handleTestCustomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDraft.trim()) return;
    runPipeline(selectedPreset, customDraft);
  };

  const renderFormatIcon = (format: string) => {
    switch (format) {
      case "voice_note":
        return <Mic className="w-4 h-4 text-purple-400" />;
      case "photo_ocr":
      case "upi_screenshot":
        return <ImageIcon className="w-4 h-4 text-amber-400" />;
      case "pdf_doc":
        return <FileText className="w-4 h-4 text-sky-400" />;
      default:
        return <MessageSquare className="w-4 h-4 text-emerald-400" />;
    }
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 p-4 md:p-6">
      <header className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              INFER-A-THON • TRACK 1 B2C
            </span>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
              POWERED BY SUPERLINKED SIE
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold mt-2 tracking-tight">
            GaadiClear <span className="text-slate-400 font-normal text-lg">— Vernacular Vehicle Escrow & RTO Agent</span>
          </h1>
        </div>

        <button
          onClick={() => setShowRawJson(!showRawJson)}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium border border-slate-700 transition self-start md:self-auto"
        >
          {showRawJson ? "View Visual Audit" : "Inspect Output JSON"}
        </button>
      </header>

      <div className="max-w-7xl mx-auto my-5">
        <p className="text-xs uppercase tracking-wider text-slate-400 mb-2.5 font-semibold">
          Select Track 1 Demo Case (5 Required Scenarios)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {PRESETS.map((preset) => {
            const active = preset.id === selectedPreset.id;
            return (
              <button
                key={preset.id}
                onClick={() => handleSelectCase(preset)}
                className={`text-left p-3 rounded-xl border transition ${
                  active
                    ? "bg-indigo-600/20 border-indigo-500 text-white"
                    : "bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700"
                }`}
              >
                <div className="text-xs font-semibold text-indigo-400">{preset.badge}</div>
                <div className="text-sm font-medium mt-1 line-clamp-1">{preset.title}</div>
              </button>
            );
          })}
        </div>
      </div>

      <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-slate-900/60 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="font-semibold text-base">Incoming WhatsApp & Paper Artifacts</h2>
              <span className="text-xs text-slate-400">{selectedPreset.artifacts.length} inputs</span>
            </div>

            <div className="space-y-3 mt-4">
              {selectedPreset.artifacts.map((art) => (
                <div key={art.id} className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                      {renderFormatIcon(art.format)}
                      <span>{art.label}</span>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {art.language}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">{art.rawContent}</p>
                  <div className="mt-2 text-[11px] text-indigo-400 font-mono">
                    SIE Specialist: {art.sieModelUsed}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleTestCustomMessage} className="mt-6 pt-4 border-t border-slate-800">
            <label className="block text-xs font-semibold text-slate-400 mb-2">
              Test Qwen3Guard 4B Live (Send a message as Buyer)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                placeholder="e.g. Tell seller he is a fraud or ask politely for NOC..."
                className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                Run
              </button>
            </div>
          </form>
        </section>

        <section className="lg:col-span-7 bg-slate-900/60 border border-slate-800 rounded-2xl p-5">
          {showRawJson ? (
            <div>
              <h2 className="font-semibold text-base mb-3">Structured Reconciliation JSON Output</h2>
              <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-emerald-300 overflow-x-auto max-h-[640px]">
                {JSON.stringify(analysis, null, 2)}
              </pre>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center gap-3">
                  {analysis.status === "READY_FOR_APPROVAL" && (
                    <ShieldCheck className="w-7 h-7 text-emerald-400" />
                  )}
                  {analysis.status === "HOLD_RULE_VIOLATION" && (
                    <ShieldAlert className="w-7 h-7 text-rose-400" />
                  )}
                  {analysis.status === "NEEDS_CLARIFICATION" && (
                    <HelpCircle className="w-7 h-7 text-amber-400" />
                  )}
                  {analysis.status === "GUARDRAIL_BLOCKED_REWRITTEN" && (
                    <ShieldAlert className="w-7 h-7 text-orange-400" />
                  )}
                  <div>
                    <div className="text-xs font-mono text-slate-400">{analysis.deal_id}</div>
                    <div className="text-lg font-bold">{analysis.status.replaceAll("_", " ")}</div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400">Vehicle Match Confidence</div>
                  <div className="text-lg font-bold text-indigo-400">
                    {Math.round(analysis.vehicle_match.match_confidence * 100)}% •{" "}
                    {analysis.vehicle_match.registration_number}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-xs text-slate-400">Agreed Price</div>
                  <div className="text-base font-bold mt-1">
                    ₹{analysis.extracted_records.agreed_price_inr.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-xs text-slate-400">Challan Deductions</div>
                  <div className="text-base font-bold text-amber-400 mt-1">
                    - ₹{analysis.escrow_calculation.deductions_inr.toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-xs text-slate-400">Net Escrow Payable</div>
                  <div className="text-base font-bold text-emerald-400 mt-1">
                    ₹{analysis.escrow_calculation.net_payable_on_clearance_inr.toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
                  RTO & Escrow Rule Checks
                </h3>
                <div className="space-y-2">
                  {analysis.rule_evaluations.map((rule) => (
                    <div
                      key={rule.rule_id}
                      className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start gap-3"
                    >
                      {rule.passed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold font-mono">{rule.rule_id}</span>
                          <span className="text-[11px] text-slate-400">{rule.model_used}</span>
                        </div>
                        <p className="text-sm text-slate-300 mt-1">{rule.reason}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Bilingual Outgoing Reply ({analysis.outgoing_message.language})
                  </span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded font-mono ${
                      analysis.outgoing_message.guardrail_passed
                        ? "bg-emerald-500/10 text-emerald-400"
                        : "bg-orange-500/10 text-orange-400"
                    }`}
                  >
                    {analysis.outgoing_message.guardrail_model}:{" "}
                    {analysis.outgoing_message.guardrail_passed ? "PASSED" : "BLOCKED & REWRITTEN"}
                  </span>
                </div>

                {analysis.outgoing_message.blocked_original_draft && (
                  <div className="mb-2 p-2.5 rounded-lg bg-rose-950/40 border border-rose-800/50 text-xs text-rose-300 line-through">
                    Blocked Draft: {analysis.outgoing_message.blocked_original_draft}
                  </div>
                )}

                <p className="text-sm text-slate-100 leading-relaxed">{analysis.outgoing_message.text}</p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/30">
                <div className="flex items-center gap-2.5 text-sm">
                  {analysis.escrow_calculation.payout_unlocked ? (
                    <Unlock className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Lock className="w-5 h-5 text-rose-400" />
                  )}
                  <span>
                    {humanApproved
                      ? "Human Approved: Escrow Payout & Bilingual WhatsApp Dispatch Triggered!"
                      : analysis.escrow_calculation.payout_unlocked
                      ? "Human Approval Required Before Committing Money"
                      : "Escrow Locked Until Rule Violation / Clarification Is Resolved"}
                  </span>
                </div>

                <button
                  disabled={!analysis.escrow_calculation.payout_unlocked || humanApproved}
                  onClick={() => setHumanApproved(true)}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-sm font-semibold transition shrink-0"
                >
                  {humanApproved ? "Approved & Dispatched" : "Approve & Release Escrow"}
                </button>
              </div>

              <div>
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" /> SIE Specialist Model Execution Trace
                </h3>
                <div className="space-y-1.5">
                  {analysis.sie_trace.map((t, idx) => (
                    <div
                      key={idx}
                      className="text-xs p-2.5 rounded-lg bg-slate-950/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <div>
                        <span className="font-semibold text-slate-200">{t.step}: </span>
                        <span className="text-slate-400">{t.summary}</span>
                      </div>
                      <span className="font-mono text-[11px] text-indigo-400 shrink-0">
                        {t.model} ({t.latency_ms}ms)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
