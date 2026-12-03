"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  ClipboardCheck,
  FileCheck2,
  History,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { DealAnalysisResult, DemoCasePreset, IncomingArtifact } from "@/types/deal";
import { ALL_PRESETS } from "@/lib/data/presets";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { useAstryxTheme } from "@/design-system/astryx/ThemeProvider";
import {
  AstryxButton,
  AstryxSegmentedControl,
  AstryxStepper,
  StepperItem,
} from "@/design-system/astryx/primitives";
import { ArtifactStream } from "@/components/ArtifactStream";
import { DealLedgerStrip, VehicleAnchorCard } from "@/components/PayoutSummary";
import { MandatoryChecks } from "@/components/MandatoryChecks";
import { OwnershipHistoryTimeline } from "@/components/OwnershipHistoryTimeline";
import { WhatsAppReplyBox } from "@/components/WhatsAppReplyBox";
import {
  ApprovalGate,
  ClientAuditReceipt,
  EscrowFundingState,
} from "@/components/ApprovalGate";
import { ClarificationBox } from "@/components/ClarificationBox";
import { ModelTracePanel } from "@/components/ModelTracePanel";
import { OwnCarCalculator } from "@/components/OwnCarCalculator";
import { RtoChecklist } from "@/components/RtoChecklist";
import { AuditReceiptsPanel } from "@/components/AuditReceiptsPanel";
import { RtoFinderDockControls, VahanKundliResults } from "@/components/RtoLookupSection";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import { useToast } from "@/components/ToastProvider";
import { ClarificationReply } from "@/lib/sie/pipeline";
import { VahanCarKundli } from "@/lib/rto/kundli";
import { formatInr } from "@/lib/ui/plain-labels";
import { downloadAuditSummaryPdf } from "@/lib/pdf/audit-summary-pdf";

type ActiveTab = "deals" | "calculator" | "checklist" | "receipts";
type DealWorkflowStep = "rto" | "papers" | "whatsapp" | "payment";
const DEAL_WORKFLOW_ORDER: readonly DealWorkflowStep[] = ["rto", "papers", "whatsapp", "payment"];

export default function GaadiClearDashboard() {
  const { mode, toggleMode } = useAstryxTheme();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>("deals");
  const [language, setLanguage] = useState<UiLanguage>("en");
  const [selectedPreset, setSelectedPreset] = useState<DemoCasePreset>(ALL_PRESETS[0]);
  const [uploadedArtifacts, setUploadedArtifacts] = useState<IncomingArtifact[]>([]);
  const [analysis, setAnalysis] = useState<DealAnalysisResult>(ALL_PRESETS[0].expectedResult);
  const [dealStateToken, setDealStateToken] = useState<string | null>(null);
  const [customDraft, setCustomDraft] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [submittingAction, setSubmittingAction] = useState<
    "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null
  >(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState<ClientAuditReceipt | null>(null);
  const [payoutReceipt, setPayoutReceipt] = useState<ClientAuditReceipt | null>(null);
  const [escrowFunding, setEscrowFunding] = useState<EscrowFundingState | null>(null);
  const [showRawJson, setShowRawJson] = useState<boolean>(false);
  const [introReplayCount, setIntroReplayCount] = useState<number>(0);
  const [dealStep, setDealStep] = useState<DealWorkflowStep>("rto");
  const [activeKundli, setActiveKundli] = useState<VahanCarKundli | null>(null);

  const activeRequestRef = useRef<AbortController | null>(null);
  const dict = getDictionary(language);

  // Sync <html lang> so Devanagari line-height (1.5) applies automatically for Hindi & Marathi
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language;
    }
  }, [language]);

  useEffect(() => {
    return () => {
      activeRequestRef.current?.abort();
    };
  }, []);

  const runPipeline = useCallback(
    async (
      preset: DemoCasePreset,
      options?: {
        overrideMsg?: string;
        preserveUploads?: boolean;
        clarificationReply?: ClarificationReply;
        silent?: boolean;
      }
    ) => {
      activeRequestRef.current?.abort();
      const controller = new AbortController();
      activeRequestRef.current = controller;

      if (!options?.silent) {
        setLoading(true);
        setWhatsappReceipt(null);
        setPayoutReceipt(null);
      }

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: preset.id,
            customMessage: options?.overrideMsg,
            preserveUploads: Boolean(options?.preserveUploads),
            clarificationReply: options?.clarificationReply,
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;

        if (!res.ok || !data.ok || !data.result) {
          if (!options?.silent) {
            toast.error(
              dict.toasts.dealCheckFailedTitle,
              data.error || dict.errors.analyzeFailed
            );
          }
          return;
        }
        setAnalysis(data.result);
        setDealStateToken(typeof data.dealStateToken === "string" ? data.dealStateToken : null);
        if (options?.clarificationReply) {
          toast.success(
            dict.toasts.clarificationSavedTitle,
            `${dict.finalPayableLabel}: ${formatInr(
              data.result.escrow_calculation.net_payable_on_clearance_inr
            )}`
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!options?.silent) {
          toast.error(dict.toasts.dealCheckFailedTitle, dict.errors.analyzeNetwork);
        }
      } finally {
        if (!controller.signal.aborted && !options?.silent) {
          setLoading(false);
        }
      }
    },
    [
      dict.errors.analyzeFailed,
      dict.errors.analyzeNetwork,
      dict.finalPayableLabel,
      dict.toasts.clarificationSavedTitle,
      dict.toasts.dealCheckFailedTitle,
      toast,
    ]
  );

  useEffect(() => {
    runPipeline(ALL_PRESETS[0], { preserveUploads: false, silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectCase = useCallback(
    (preset: DemoCasePreset) => {
      setSelectedPreset(preset);
      setUploadedArtifacts([]);
      setEscrowFunding(null);
      setCustomDraft("");
      setShowRawJson(false);
      setDealStep("rto");
      setAnalysis(preset.expectedResult);
      runPipeline(preset, { preserveUploads: false });
    },
    [runPipeline]
  );

  const handleTestCustomMessage = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!customDraft.trim()) return;
      runPipeline(selectedPreset, {
        overrideMsg: customDraft.trim(),
        preserveUploads: uploadedArtifacts.length > 0,
      });
    },
    [customDraft, runPipeline, selectedPreset, uploadedArtifacts.length]
  );

  const handleClarificationSubmit = useCallback(
    (reply: ClarificationReply) => {
      runPipeline(selectedPreset, {
        preserveUploads: uploadedArtifacts.length > 0,
        clarificationReply: reply,
      });
    },
    [runPipeline, selectedPreset, uploadedArtifacts.length]
  );

  const submitUploadForm = useCallback(
    async (formData: FormData) => {
      activeRequestRef.current?.abort();
      setLoading(false);
      setUploading(true);
      setWhatsappReceipt(null);
      setPayoutReceipt(null);
      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          toast.error(dict.toasts.uploadFailedTitle, data.error || dict.errors.uploadInvalid);
          return;
        }

        if (data.artifact) {
          setUploadedArtifacts((prev) => [...prev, data.artifact as IncomingArtifact]);
        }
        if (data.result) {
          setAnalysis(data.result);
        }
        setDealStateToken(typeof data.dealStateToken === "string" ? data.dealStateToken : null);
        toast.success(
          dict.toasts.uploadSuccessTitle,
          `${dict.errors.uploadSuccessPrefix} "${data.artifact?.label || "Uploaded File"}" ${dict.errors.uploadSuccessSuffix}`
        );
      } catch {
        toast.error(dict.toasts.uploadFailedTitle, dict.errors.uploadNetwork);
      } finally {
        setUploading(false);
      }
    },
    [
      dict.errors.uploadInvalid,
      dict.errors.uploadNetwork,
      dict.errors.uploadSuccessPrefix,
      dict.errors.uploadSuccessSuffix,
      dict.toasts.uploadFailedTitle,
      dict.toasts.uploadSuccessTitle,
      toast,
    ]
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caseId", selectedPreset.id);
      await submitUploadForm(formData);
    },
    [selectedPreset.id, submitUploadForm]
  );

  const handleTrySampleNoc = useCallback(() => {
    const formData = new FormData();
    formData.append("caseId", selectedPreset.id);
    formData.append("demoSample", "form35_noc_pdf");
    submitUploadForm(formData);
  }, [selectedPreset.id, submitUploadForm]);

  const submitApproval = useCallback(
    async (action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW") => {
      setSubmittingAction(action);
      try {
        const res = await fetch("/api/approve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dealId: analysis.deal_id,
            caseId: selectedPreset.id,
            action,
            expectedNetPayableInr: analysis.escrow_calculation.net_payable_on_clearance_inr,
            dealStateToken: dealStateToken || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          toast.error(dict.toasts.actionFailedTitle, data.error || dict.errors.approvalBlocked);
          return;
        }

        const receipt = data.receipt as ClientAuditReceipt;
        if (action === "SEND_WHATSAPP_REPLY") {
          setWhatsappReceipt(receipt);
          toast.success(
            dict.toasts.whatsappApprovedTitle,
            `${receipt.receipt_id} · ${dict.approvalReceipts.savedProofPrefix}${receipt.snapshot_hash.slice(0, 10)}`
          );
        } else {
          setPayoutReceipt(receipt);
          toast.success(
            dict.toasts.payoutReleasedTitle,
            `${formatInr(receipt.net_payable_inr)} · ${receipt.receipt_id}`
          );
        }
      } catch {
        toast.error(dict.toasts.actionFailedTitle, dict.errors.approvalNetwork);
      } finally {
        setSubmittingAction(null);
      }
    },
    [
      analysis.deal_id,
      analysis.escrow_calculation.net_payable_on_clearance_inr,
      dealStateToken,
      dict.approvalReceipts.savedProofPrefix,
      dict.errors.approvalBlocked,
      dict.errors.approvalNetwork,
      dict.toasts.actionFailedTitle,
      dict.toasts.payoutReleasedTitle,
      dict.toasts.whatsappApprovedTitle,
      selectedPreset.id,
      toast,
    ]
  );

  const combinedArtifacts = useMemo(
    () => [...selectedPreset.artifacts, ...uploadedArtifacts],
    [selectedPreset.artifacts, uploadedArtifacts]
  );

  const handleDownloadAuditPdf = useCallback(() => {
    try {
      const { filename } = downloadAuditSummaryPdf({
        analysis,
        artifacts: combinedArtifacts,
        escrowFunding,
        whatsappReceipt,
        payoutReceipt,
      });
      toast.success(dict.toasts.pdfDownloadedTitle, filename);
    } catch {
      toast.error(dict.toasts.pdfFailedTitle, "Please try downloading again.");
    }
  }, [
    analysis,
    combinedArtifacts,
    dict.toasts.pdfDownloadedTitle,
    dict.toasts.pdfFailedTitle,
    escrowFunding,
    payoutReceipt,
    toast,
    whatsappReceipt,
  ]);

  const hasPendingLoanNoc =
    analysis.extracted_records.hypothecation.active_on_rc &&
    !analysis.extracted_records.hypothecation.form_35_noc_verified;

  const progressSteps = useMemo<StepperItem[]>(() => {
    const [s1, s2, s3, s4] = dict.workflow.stepLabels;
    const rtoClear = analysis.escrow_calculation.payout_unlocked;
    return [
      { id: "rto", label: s1, state: rtoClear ? "complete" : "blocked" },
      { id: "papers", label: s2, state: "complete" },
      { id: "whatsapp", label: s3, state: whatsappReceipt ? "complete" : "current" },
      {
        id: "payment",
        label: s4,
        state: payoutReceipt ? "complete" : rtoClear ? "current" : "blocked",
      },
    ];
  }, [
    analysis.escrow_calculation.payout_unlocked,
    dict.workflow.stepLabels,
    payoutReceipt,
    whatsappReceipt,
  ]);

  const currentStepIndex = DEAL_WORKFLOW_ORDER.indexOf(dealStep);
  const prevStep = currentStepIndex > 0 ? DEAL_WORKFLOW_ORDER[currentStepIndex - 1] : null;
  const nextStep =
    currentStepIndex < DEAL_WORKFLOW_ORDER.length - 1
      ? DEAL_WORKFLOW_ORDER[currentStepIndex + 1]
      : null;
  const nextStepLabel = nextStep ? dict.workflow.stepLabels[currentStepIndex + 1] : null;

  const navItems: readonly {
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: string | number }>;
  }[] = [
    { id: "deals", label: dict.navDealCheck, mobileLabel: dict.navDealCheck, Icon: ShieldCheck },
    { id: "calculator", label: dict.navCalculator, mobileLabel: dict.navCalculator, Icon: Calculator },
    { id: "checklist", label: dict.navChecklist, mobileLabel: dict.navChecklist, Icon: ClipboardCheck },
    { id: "receipts", label: dict.navReceipts, mobileLabel: dict.navReceipts, Icon: History },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] pb-[76px] md:pb-8">
      <WelcomeSplash replayCount={introReplayCount} />
      <h1 className="sr-only">GaadiClear</h1>

      {/* ZONE 1 — Unified Full-Bleed Finder Dock (Header + HSRP Plate Lookup + Preset Chips) */}
      <header className="bg-[var(--bg-dock)] border-b border-[var(--border)]">
        <div className="max-w-[760px] mx-auto px-3.5 sm:px-6 h-[52px] flex items-center justify-between gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("deals");
            }}
            className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] whitespace-nowrap shrink-0 rounded"
          >
            GaadiClear
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 text-[13px] font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? "text-[var(--ink-primary)] border-[var(--accent)]"
                      : "text-[var(--ink-secondary)] border-transparent gc-hover-ink"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <AstryxSegmentedControl
              ariaLabel={dict.languageLabel}
              size="xs"
              value={language}
              onChange={setLanguage}
              options={[
                { value: "en", label: "EN", ariaLabel: "English" },
                { value: "hi", label: "हिं", ariaLabel: "हिन्दी" },
                { value: "mr", label: "म", ariaLabel: "मराठी" },
              ]}
            />

            <button
              type="button"
              onClick={toggleMode}
              aria-label={`Switch to ${mode === "light" ? dict.modeDark : dict.modeLight} mode`}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--ink-primary)] gc-hover-surface shrink-0 transition-colors"
            >
              {mode === "light" ? (
                <Moon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {activeTab === "deals" && (
          <div className="max-w-[760px] mx-auto px-3.5 sm:px-6 pb-3">
            <RtoFinderDockControls
              language={language}
              presets={ALL_PRESETS}
              selectedPresetId={selectedPreset.id}
              loadingPreset={loading}
              kundli={activeKundli}
              onKundliChange={setActiveKundli}
              onSelectPreset={handleSelectCase}
            />
          </div>
        )}
      </header>

      {/* WORKSPACE CANVAS (#EAE7DF stone light / #0E0E0D deep carbon dark) — 14px gap below Finder Dock */}
      <div id="top" className="max-w-[760px] mx-auto px-3.5 sm:px-6 pt-3.5 pb-4 sm:py-5">
        <main className="space-y-3">
          {activeTab === "calculator" && <OwnCarCalculator language={language} />}

          {activeTab === "checklist" && <RtoChecklist language={language} />}

          {activeTab === "receipts" && <AuditReceiptsPanel language={language} />}

          {activeTab === "deals" && (
            <>
              {/* Ad-Hoc Vahan Car Kundli + 2FA Results (when user searched a plate) */}
              {activeKundli && (
                <VahanKundliResults
                  language={language}
                  kundli={activeKundli}
                  activeAnalysis={analysis}
                />
              )}

              {/* ZONE 2 — Dark Asphalt Vehicle Anchor Card (persists across all 4 steps) */}
              <VehicleAnchorCard
                analysis={analysis}
                language={language}
                showRawJson={showRawJson}
                onDownloadPdf={handleDownloadAuditPdf}
                onToggleRawJson={() => setShowRawJson((prev) => !prev)}
                onReplayIntro={() => setIntroReplayCount((prev) => prev + 1)}
              />

              {/* ZONE 3 — Flush Horizontal Underline Step Bar (1 RTO · 2 Papers · 3 Chat · 4 Pay) */}
              <AstryxStepper
                steps={progressSteps}
                activeStepId={showRawJson ? undefined : dealStep}
                onStepSelect={(id) => {
                  setShowRawJson(false);
                  setDealStep(id as DealWorkflowStep);
                }}
              />

              {showRawJson ? (
                <section className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden">
                  <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[var(--border)]">
                    <h2 className="text-[14px] font-semibold text-[var(--ink-primary)]">
                      {dict.rawJsonTitle}
                    </h2>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                        {analysis.deal_id}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRawJson(false)}
                        className="px-2.5 py-1 rounded-md text-xs font-medium border border-[var(--border)] text-[var(--ink-primary)] gc-hover-surface"
                      >
                        {dict.showSimpleView}
                      </button>
                    </div>
                  </div>
                  <pre className="p-4 text-[12px] font-mono text-[var(--ink-primary)] overflow-x-auto max-h-[600px] leading-relaxed">
                    {JSON.stringify(analysis, null, 2)}
                  </pre>
                </section>
              ) : (
                <>
                  {/* STEP 1: Flat Ledger Breakdown + Checklist + Owner & RC */}
                  {dealStep === "rto" && (
                    <>
                      <DealLedgerStrip analysis={analysis} language={language} />

                      {analysis.status === "NEEDS_CLARIFICATION" && (
                        <ClarificationBox
                          key={analysis.deal_id}
                          analysis={analysis}
                          language={language}
                          loading={loading}
                          onConfirm={handleClarificationSubmit}
                        />
                      )}

                      <MandatoryChecks analysis={analysis} language={language} />

                      {hasPendingLoanNoc && (
                        <div className="px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-l-[3px] border-l-[var(--danger-ink)] flex flex-wrap items-center justify-between gap-2.5">
                          <span className="text-[12.5px] font-medium text-[var(--danger-ink)]">
                            Upload Form 35 NOC to unlock payout.
                          </span>
                          <div className="flex items-center gap-1.5">
                            <AstryxButton
                              variant="secondary"
                              disabled={uploading}
                              onClick={handleTrySampleNoc}
                              className="min-h-[36px] px-3 py-1 text-xs"
                            >
                              <FileCheck2
                                className="w-3.5 h-3.5 text-[var(--ok-ink)]"
                                aria-hidden="true"
                              />
                              <span>{dict.trySampleNoc}</span>
                            </AstryxButton>
                            <AstryxButton
                              variant="ghost"
                              onClick={() => setDealStep("papers")}
                              className="min-h-[36px] px-2.5 py-1 text-xs"
                            >
                              <span>{dict.chooseFile}</span>
                            </AstryxButton>
                          </div>
                        </div>
                      )}

                      {analysis.status === "GUARDRAIL_BLOCKED_REWRITTEN" && (
                        <div className="px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-l-[3px] border-l-[var(--warn-ink)] flex flex-wrap items-center justify-between gap-2.5">
                          <span className="text-[12.5px] font-medium text-[var(--warn-ink)]">
                            Unsafe draft blocked &amp; rewritten safely.
                          </span>
                          <AstryxButton
                            variant="secondary"
                            onClick={() => setDealStep("whatsapp")}
                            className="min-h-[36px] px-3 py-1 text-xs"
                          >
                            <span>{dict.workflow.stepLabels[2]}</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </AstryxButton>
                        </div>
                      )}

                      <OwnershipHistoryTimeline analysis={analysis} language={language} />
                    </>
                  )}

                  {/* STEP 2: Structured 2x2 Evidence Cards & Upload */}
                  {dealStep === "papers" && (
                    <ArtifactStream
                      artifacts={combinedArtifacts}
                      customDraft={customDraft}
                      loading={loading}
                      uploading={uploading}
                      language={language}
                      showSampleNocButton={hasPendingLoanNoc}
                      showGuardrailForm={false}
                      onDraftChange={setCustomDraft}
                      onSubmitDraft={handleTestCustomMessage}
                      onUploadFile={handleUploadFile}
                      onTrySampleNoc={handleTrySampleNoc}
                    />
                  )}

                  {/* STEP 3: Guardrailed WhatsApp Reply & Live Tester */}
                  {dealStep === "whatsapp" && (
                    <WhatsAppReplyBox
                      analysis={analysis}
                      language={language}
                      isStepRoot
                      customDraft={customDraft}
                      loading={loading}
                      onDraftChange={setCustomDraft}
                      onSubmitDraft={handleTestCustomMessage}
                    />
                  )}

                  {/* STEP 4: Escrow Funding, Final Approval & AI Trace */}
                  {dealStep === "payment" && (
                    <>
                      <ApprovalGate
                        analysis={analysis}
                        caseId={selectedPreset.id}
                        language={language}
                        isStepRoot
                        submittingAction={submittingAction}
                        whatsappReceipt={whatsappReceipt}
                        payoutReceipt={payoutReceipt}
                        escrowFunding={escrowFunding}
                        onEscrowFunded={setEscrowFunding}
                        onApproveWhatsApp={() => submitApproval("SEND_WHATSAPP_REPLY")}
                        onApprovePayout={() => submitApproval("RELEASE_ESCROW")}
                      />
                      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] px-4 pb-4">
                        <ModelTracePanel trace={analysis.sie_trace} language={language} />
                      </div>
                    </>
                  )}

                  {/* Primary Step CTA Footer (48px tall carbon CTA) */}
                  <div className="flex items-center gap-2 pt-0.5">
                    {prevStep && (
                      <AstryxButton
                        variant="secondary"
                        onClick={() => setDealStep(prevStep)}
                        className="h-12 px-4 shrink-0"
                      >
                        <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{dict.workflow.backBtn}</span>
                      </AstryxButton>
                    )}

                    {nextStep && nextStepLabel ? (
                      <AstryxButton
                        variant="primary"
                        onClick={() => setDealStep(nextStep)}
                        className="flex-1 h-12 text-sm font-medium"
                      >
                        <span>
                          {dict.workflow.nextPrefix} {nextStepLabel}
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </AstryxButton>
                    ) : payoutReceipt ? (
                      <span className="ml-auto text-[13px] font-medium text-[var(--ok-ink)]">
                        {dict.workflow.doneLabel}
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>

      {/* 60px Flat Bottom Navigation Bar (Mobile < md, Signal Ochre active icon + 2px top indicator bar) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-dock)] border-t border-[var(--border)] pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px] max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors font-medium ${
                  active
                    ? "text-[var(--accent)]"
                    : "text-[var(--ink-muted)] gc-hover-ink"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-[2px] rounded-b-full bg-[var(--accent)]"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                <span className="text-[11px] leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
