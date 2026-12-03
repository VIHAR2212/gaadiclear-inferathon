"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  ClipboardCheck,
  FileCheck2,
  FileDown,
  History,
  Moon,
  RotateCcw,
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
  AstryxSurface,
  StepperItem,
} from "@/design-system/astryx/primitives";
import { ScenarioSelector } from "@/components/ScenarioSelector";
import { ArtifactStream } from "@/components/ArtifactStream";
import { PayoutSummary } from "@/components/PayoutSummary";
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
import { RtoLookupSection } from "@/components/RtoLookupSection";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import { useToast } from "@/components/ToastProvider";
import { ClarificationReply } from "@/lib/sie/pipeline";
import { formatInr, getPlainStatusMeta } from "@/lib/ui/plain-labels";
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

  const activeRequestRef = useRef<AbortController | null>(null);
  const dict = getDictionary(language);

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

  // Hydrate initial stateless HMAC dealStateToken quietly on first load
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

  // HIGH-1: Route Case 4's "Try Sample NOC" button through the verified server-side PDF fixture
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
      {
        id: "rto",
        label: s1,
        state: rtoClear ? "complete" : "blocked",
      },
      {
        id: "papers",
        label: s2,
        state: "complete",
      },
      {
        id: "whatsapp",
        label: s3,
        state: whatsappReceipt ? "complete" : "current",
      },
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
  const compactStatusMeta = getPlainStatusMeta(analysis.status);
  const compactStatusTone =
    compactStatusMeta.tone === "emerald"
      ? "text-[var(--ax-positive)]"
      : compactStatusMeta.tone === "amber"
      ? "text-[var(--ax-warning)]"
      : "text-[var(--ax-danger)]";

  const navItems: readonly {
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "deals", label: dict.navDealCheck, mobileLabel: dict.navDealCheck, Icon: ShieldCheck },
    { id: "calculator", label: dict.navCalculator, mobileLabel: dict.navCalculator, Icon: Calculator },
    { id: "checklist", label: dict.navChecklist, mobileLabel: dict.navChecklist, Icon: ClipboardCheck },
    { id: "receipts", label: dict.navReceipts, mobileLabel: dict.navReceipts, Icon: History },
  ];

  return (
    <div className="min-h-screen bg-[var(--ax-canvas)] text-[var(--ax-text-primary)] pb-20 md:pb-0">
      <WelcomeSplash replayCount={introReplayCount} />
      {/* Top Bar Contract: 3 clean single-row zones with crisp architectural top rule */}
      <header className="border-t-[3px] border-t-[var(--ax-accent)] border-b border-b-[var(--ax-border)] bg-[var(--ax-surface)]">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("deals");
            }}
            className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-[var(--ax-text-primary)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] rounded"
          >
            GaadiClear
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                    active
                      ? "text-[var(--ax-text-primary)] border-[var(--ax-accent)] font-semibold"
                      : "text-[var(--ax-text-secondary)] border-transparent hover:text-[var(--ax-text-primary)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <AstryxButton
              variant="primary"
              onClick={() => setActiveTab(activeTab === "calculator" ? "deals" : "calculator")}
              className="min-h-[38px] px-4 py-1.5 text-xs sm:text-sm"
            >
              {activeTab === "calculator" ? dict.navDealCheck : dict.topActionCheckMyCar}
            </AstryxButton>
          </div>
        </div>
      </header>

      <div id="top" className="max-w-[1120px] mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-6">
        {/* Compact Workspace Toolbar: Language Switcher + Light/Dark Mode */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 sm:pb-5 mb-3 sm:mb-6 border-b border-[var(--ax-border)]">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--ax-text-primary)] leading-snug">
            {dict.tagline}
          </h1>

          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            {/* Indian consumer language selector */}
            <AstryxSegmentedControl
              ariaLabel={dict.languageLabel}
              size="xs"
              value={language}
              onChange={setLanguage}
              options={[
                { value: "en", label: "English" },
                { value: "hi", label: "हिन्दी" },
                { value: "mr", label: "मराठी" },
              ]}
            />

            <div className="flex items-center gap-1.5">
              {/* Replay intro button (icon-only on narrow mobile to keep toolbar 1 row) */}
              <AstryxButton
                variant="ghost"
                onClick={() => setIntroReplayCount((prev) => prev + 1)}
                aria-label="Replay Intro"
                className="min-h-[36px] min-w-[36px] px-2 sm:px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Replay Intro</span>
              </AstryxButton>

              {/* Light / Dark Mode Toggle */}
              <AstryxButton
                variant="secondary"
                onClick={toggleMode}
                aria-label={`Switch to ${mode === "light" ? dict.modeDark : dict.modeLight} mode`}
                className="min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs"
              >
                {mode === "light" ? (
                  <>
                    <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{dict.modeDark}</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{dict.modeLight}</span>
                  </>
                )}
              </AstryxButton>
            </div>
          </div>
        </div>

        {/* Active View Content */}
        <main>
          {activeTab === "calculator" && <OwnCarCalculator language={language} />}

          {activeTab === "checklist" && <RtoChecklist language={language} />}

          {activeTab === "receipts" && <AuditReceiptsPanel language={language} />}

          {activeTab === "deals" && (
            <>
              <RtoLookupSection language={language} activeAnalysis={analysis} />

              <ScenarioSelector
                presets={ALL_PRESETS}
                selectedId={selectedPreset.id}
                loading={loading}
                language={language}
                onSelect={handleSelectCase}
              />

              {/* Smooth Single-Column 4-Step Guided Deal Workflow */}
              <AstryxSurface
                as="section"
                aria-label="Deal check results and approval"
                className="p-4 sm:p-6"
              >
                  {/* Interactive Stepper Header + Download Audit Summary + JSON */}
                  <div className="flex flex-col gap-3 pb-3.5 sm:pb-4 mb-4 sm:mb-5 border-b border-[var(--ax-border)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--ax-text-muted)] tabular-nums shrink-0 whitespace-nowrap">
                        {dict.workflow.stepOfPrefix} {currentStepIndex + 1} /{" "}
                        {DEAL_WORKFLOW_ORDER.length}
                      </span>
                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <AstryxButton
                          variant="secondary"
                          onClick={handleDownloadAuditPdf}
                          aria-label={dict.downloadSummary}
                          className="min-h-[36px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 text-xs whitespace-nowrap"
                        >
                          <FileDown
                            className="w-3.5 h-3.5 text-[var(--ax-accent)] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="sm:hidden">Audit PDF</span>
                          <span className="hidden sm:inline">{dict.downloadSummary}</span>
                        </AstryxButton>
                        <AstryxButton
                          variant="ghost"
                          onClick={() => setShowRawJson((prev) => !prev)}
                          className="min-h-[36px] sm:min-h-[34px] px-2 py-1 text-xs whitespace-nowrap"
                        >
                          {showRawJson ? dict.showSimpleView : dict.showRawJson}
                        </AstryxButton>
                      </div>
                    </div>

                    <div className="w-full">
                      <AstryxStepper
                        steps={progressSteps}
                        activeStepId={showRawJson ? undefined : dealStep}
                        onStepSelect={(id) => {
                          setShowRawJson(false);
                          setDealStep(id as DealWorkflowStep);
                        }}
                      />
                    </div>
                  </div>

                  {showRawJson ? (
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-3 sm:pb-4 border-b border-[var(--ax-border)] mb-3 sm:mb-4">
                        <h2 className="text-sm sm:text-base font-semibold text-[var(--ax-text-primary)]">
                          {dict.rawJsonTitle}
                        </h2>
                        <span className="font-mono text-xs text-[var(--ax-text-muted)]">
                          {analysis.deal_id}
                        </span>
                      </div>
                      <pre className="bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] rounded-xl p-3.5 sm:p-4 text-xs font-mono text-[var(--ax-text-primary)] overflow-x-auto max-h-[680px] leading-relaxed">
                        {JSON.stringify(analysis, null, 2)}
                      </pre>
                    </div>
                  ) : (
                    <div className="space-y-4 sm:space-y-5">
                      {/* Compact Deal Context Strip on Steps 2–4 so car & payout stay anchored without visual clutter */}
                      {dealStep !== "rto" && (
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pb-3.5 border-b border-[var(--ax-border)]">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                            <span className="font-display text-sm sm:text-base font-bold text-[var(--ax-text-primary)] truncate">
                              {analysis.vehicle_match.model_name}
                            </span>
                            <span className="font-mono text-xs text-[var(--ax-text-muted)]">
                              {analysis.vehicle_match.registration_number}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 text-xs shrink-0">
                            <span className="font-mono font-bold text-[var(--ax-text-primary)] tabular-nums">
                              {formatInr(analysis.escrow_calculation.net_payable_on_clearance_inr)}
                            </span>
                            <span className="text-[var(--ax-text-muted)]" aria-hidden="true">
                              ·
                            </span>
                            <span className={`font-semibold ${compactStatusTone}`}>
                              {dict.statusLabels[analysis.status] || compactStatusMeta.label}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* STEP 1: Deal Summary, Mandatory RTO Checks & Visual Ownership History */}
                      {dealStep === "rto" && (
                        <div className="space-y-4 sm:space-y-5">
                          <PayoutSummary analysis={analysis} language={language} />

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
                            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)]">
                              <span className="text-xs sm:text-sm text-[var(--ax-text-secondary)]">
                                Active bank loan detected — upload Form 35 NOC to unlock payout.
                              </span>
                              <div className="flex items-center gap-2">
                                <AstryxButton
                                  variant="secondary"
                                  disabled={uploading}
                                  onClick={handleTrySampleNoc}
                                  className="min-h-[36px] px-3 py-1.5 text-xs"
                                >
                                  <FileCheck2
                                    className="w-3.5 h-3.5 text-[var(--ax-positive)]"
                                    aria-hidden="true"
                                  />
                                  <span>{dict.trySampleNoc}</span>
                                </AstryxButton>
                                <AstryxButton
                                  variant="ghost"
                                  onClick={() => setDealStep("papers")}
                                  className="min-h-[36px] px-2.5 py-1.5 text-xs"
                                >
                                  <span>{dict.chooseFile}</span>
                                </AstryxButton>
                              </div>
                            </div>
                          )}

                          {analysis.status === "GUARDRAIL_BLOCKED_REWRITTEN" && (
                            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)]">
                              <span className="text-xs sm:text-sm text-[var(--ax-text-secondary)]">
                                An unsafe draft message was blocked and rewritten safely.
                              </span>
                              <AstryxButton
                                variant="secondary"
                                onClick={() => setDealStep("whatsapp")}
                                className="min-h-[36px] px-3 py-1.5 text-xs"
                              >
                                <span>{dict.workflow.stepLabels[2]}</span>
                                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </AstryxButton>
                            </div>
                          )}

                          <OwnershipHistoryTimeline analysis={analysis} language={language} />
                        </div>
                      )}

                      {/* STEP 2: Submitted Papers, Voice Notes & Document Upload */}
                      {dealStep === "papers" && (
                        <ArtifactStream
                          artifacts={combinedArtifacts}
                          customDraft={customDraft}
                          loading={loading}
                          uploading={uploading}
                          language={language}
                          showSampleNocButton={hasPendingLoanNoc}
                          embedded
                          showGuardrailForm={false}
                          onDraftChange={setCustomDraft}
                          onSubmitDraft={handleTestCustomMessage}
                          onUploadFile={handleUploadFile}
                          onTrySampleNoc={handleTrySampleNoc}
                        />
                      )}

                      {/* STEP 3: Guardrailed WhatsApp Reply & Live Safety Tester */}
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
                        <div className="space-y-4 sm:space-y-5">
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
                          <ModelTracePanel trace={analysis.sie_trace} language={language} />
                        </div>
                      )}

                      {/* Step-by-Step Footer Navigation */}
                      <div className="pt-4 border-t border-[var(--ax-border)] flex items-center justify-between gap-3">
                        {prevStep ? (
                          <AstryxButton
                            variant="secondary"
                            onClick={() => setDealStep(prevStep)}
                            className="min-h-[42px] sm:min-h-[38px] px-3.5 text-xs sm:text-sm"
                          >
                            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{dict.workflow.backBtn}</span>
                          </AstryxButton>
                        ) : (
                          <div aria-hidden="true" />
                        )}

                        {nextStep && nextStepLabel ? (
                          <AstryxButton
                            variant="primary"
                            onClick={() => setDealStep(nextStep)}
                            className="min-h-[42px] sm:min-h-[38px] px-4 text-xs sm:text-sm"
                          >
                            <span>
                              {dict.workflow.nextPrefix} {nextStepLabel}
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                          </AstryxButton>
                        ) : (
                          <span className="text-xs font-semibold text-[var(--ax-positive)]">
                            {payoutReceipt ? dict.workflow.doneLabel : ""}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
              </AstryxSurface>
            </>
          )}
        </main>
      </div>

      {/* Fixed Bottom Thumb-Zone Navigation Bar (Mobile < md, 64px height <= 8% viewport cap) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--ax-surface)] border-t border-[var(--ax-border)] shadow-[0_-4px_16px_rgba(15,23,42,0.08)] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto px-1">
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
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] ${
                  active
                    ? "text-[var(--ax-accent)] font-semibold"
                    : "text-[var(--ax-text-muted)] hover:text-[var(--ax-text-primary)] font-medium"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[11px] leading-none truncate max-w-[82px]">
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
