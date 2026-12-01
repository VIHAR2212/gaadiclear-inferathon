"use client";

import React, { useState } from "react";
import demoCasesData from "../../data/demo-cases.json";
import { DealAnalysisResult, DemoCasePreset, IncomingArtifact } from "@/types/deal";
import { ScenarioSelector } from "@/components/ScenarioSelector";
import { ArtifactStream } from "@/components/ArtifactStream";
import { PayoutSummary } from "@/components/PayoutSummary";
import { MandatoryChecks } from "@/components/MandatoryChecks";
import { WhatsAppReplyBox } from "@/components/WhatsAppReplyBox";
import { ApprovalGate, ClientAuditReceipt } from "@/components/ApprovalGate";
import { ModelTracePanel } from "@/components/ModelTracePanel";

const PRESETS = demoCasesData as DemoCasePreset[];

export default function GaadiClearDashboard() {
  const [selectedPreset, setSelectedPreset] = useState<DemoCasePreset>(PRESETS[0]);
  const [uploadedArtifacts, setUploadedArtifacts] = useState<IncomingArtifact[]>([]);
  const [analysis, setAnalysis] = useState<DealAnalysisResult>(PRESETS[0].expectedResult);
  const [customDraft, setCustomDraft] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadNotice, setUploadNotice] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);
  const [submittingAction, setSubmittingAction] = useState<
    "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null
  >(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState<ClientAuditReceipt | null>(null);
  const [payoutReceipt, setPayoutReceipt] = useState<ClientAuditReceipt | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState<boolean>(false);

  const runPipeline = async (preset: DemoCasePreset, overrideMsg?: string) => {
    setLoading(true);
    setApprovalError(null);
    setWhatsappReceipt(null);
    setPayoutReceipt(null);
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
    } catch (err) {
      console.error("Failed to analyze deal:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectCase = (preset: DemoCasePreset) => {
    setSelectedPreset(preset);
    setUploadedArtifacts([]);
    setUploadNotice(null);
    setCustomDraft("");
    setAnalysis(preset.expectedResult);
    runPipeline(preset);
  };

  const handleTestCustomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDraft.trim()) return;
    runPipeline(selectedPreset, customDraft.trim());
  };

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    setUploadNotice(null);
    setApprovalError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caseId", selectedPreset.id);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUploadNotice({
          type: "error",
          message: data.error || "Could not read that file. Try a JPG, PNG, PDF, or audio clip.",
        });
        return;
      }

      if (data.artifact) {
        setUploadedArtifacts((prev) => [...prev, data.artifact as IncomingArtifact]);
      }
      if (data.result) {
        setAnalysis(data.result);
      }
      setUploadNotice({
        type: "ok",
        message: `Added as "${data.artifact?.label || "Uploaded File"}" and checked against all deal rules.`,
      });
    } catch {
      setUploadNotice({
        type: "error",
        message: "Upload failed due to a network error. Please try again.",
      });
    } finally {
      setUploading(false);
    }
  };

  const submitApproval = async (action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW") => {
    setSubmittingAction(action);
    setApprovalError(null);
    try {
      const res = await fetch("/api/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: analysis.deal_id,
          caseId: selectedPreset.id,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setApprovalError(data.error || "Approval was blocked by server safety rules.");
        return;
      }

      if (action === "SEND_WHATSAPP_REPLY") {
        setWhatsappReceipt(data.receipt as ClientAuditReceipt);
      } else {
        setPayoutReceipt(data.receipt as ClientAuditReceipt);
      }
    } catch {
      setApprovalError("Could not complete approval right now. Please try again.");
    } finally {
      setSubmittingAction(null);
    }
  };

  const combinedArtifacts = [...selectedPreset.artifacts, ...uploadedArtifacts];

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <header className="flex items-start sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-[#222222]">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              GaadiClear
            </h1>
            <p className="text-sm text-neutral-400 mt-1">
              Used-Car Document Check &amp; Safe Escrow Payouts
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowRawJson((prev) => !prev)}
            className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] border border-[#222222] text-xs sm:text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {showRawJson ? "Show Simple View" : "Show Raw JSON"}
          </button>
        </header>

        <ScenarioSelector
          presets={PRESETS}
          selectedId={selectedPreset.id}
          loading={loading}
          onSelect={handleSelectCase}
        />

        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <ArtifactStream
            artifacts={combinedArtifacts}
            customDraft={customDraft}
            loading={loading}
            uploading={uploading}
            uploadNotice={uploadNotice}
            onDraftChange={setCustomDraft}
            onSubmitDraft={handleTestCustomMessage}
            onUploadFile={handleUploadFile}
          />

          <section
            aria-label="Deal check results and approval"
            className="lg:col-span-7 bg-[#0A0A0A] border border-[#222222] rounded-2xl p-6"
          >
            {showRawJson ? (
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#222222] mb-4">
                  <h2 className="text-base font-semibold text-white">Raw JSON Output</h2>
                  <span className="font-mono text-xs text-neutral-400">{analysis.deal_id}</span>
                </div>
                <pre className="bg-black border border-[#222222] rounded-xl p-4 text-xs font-mono text-neutral-200 overflow-x-auto max-h-[680px] leading-relaxed">
                  {JSON.stringify(analysis, null, 2)}
                </pre>
              </div>
            ) : (
              <div className="space-y-5">
                <PayoutSummary analysis={analysis} />
                <MandatoryChecks analysis={analysis} />
                <WhatsAppReplyBox analysis={analysis} />
                <ApprovalGate
                  analysis={analysis}
                  submittingAction={submittingAction}
                  whatsappReceipt={whatsappReceipt}
                  payoutReceipt={payoutReceipt}
                  errorMessage={approvalError}
                  onApproveWhatsApp={() => submitApproval("SEND_WHATSAPP_REPLY")}
                  onApprovePayout={() => submitApproval("RELEASE_ESCROW")}
                />
                <ModelTracePanel trace={analysis.sie_trace} />
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
