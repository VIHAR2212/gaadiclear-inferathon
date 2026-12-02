"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Moon, RotateCcw, Sun } from "lucide-react";
import { DealAnalysisResult, DemoCasePreset, IncomingArtifact } from "@/types/deal";
import { ALL_PRESETS } from "@/lib/data/presets";
import { getDictionary, UiLanguage } from "@/lib/i18n/translations";
import { useAstryxTheme } from "@/design-system/astryx/ThemeProvider";
import {
  AstryxBanner,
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
import { WhatsAppReplyBox } from "@/components/WhatsAppReplyBox";
import { ApprovalGate, ClientAuditReceipt } from "@/components/ApprovalGate";
import { ClarificationBox } from "@/components/ClarificationBox";
import { ModelTracePanel } from "@/components/ModelTracePanel";
import { OwnCarCalculator } from "@/components/OwnCarCalculator";
import { RtoChecklist } from "@/components/RtoChecklist";
import { AuditReceiptsPanel } from "@/components/AuditReceiptsPanel";
import { RtoLookupSection } from "@/components/RtoLookupSection";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import { ClarificationReply } from "@/lib/sie/pipeline";

type ActiveTab = "deals" | "calculator" | "checklist" | "receipts";

export default function GaadiClearDashboard() {
  const { mode, toggleMode } = useAstryxTheme();

  const [activeTab, setActiveTab] = useState<ActiveTab>("deals");
  const [language, setLanguage] = useState<UiLanguage>("en");
  const [selectedPreset, setSelectedPreset] = useState<DemoCasePreset>(ALL_PRESETS[0]);
  const [uploadedArtifacts, setUploadedArtifacts] = useState<IncomingArtifact[]>([]);
  const [analysis, setAnalysis] = useState<DealAnalysisResult>(ALL_PRESETS[0].expectedResult);
  const [dealStateToken, setDealStateToken] = useState<string | null>(null);
  const [customDraft, setCustomDraft] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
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
  const [introReplayCount, setIntroReplayCount] = useState<number>(0);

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
        setPipelineError(null);
        setApprovalError(null);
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
            setPipelineError(data.error || dict.errors.analyzeFailed);
          }
          return;
        }
        setAnalysis(data.result);
        setDealStateToken(typeof data.dealStateToken === "string" ? data.dealStateToken : null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!options?.silent) {
          setPipelineError(dict.errors.analyzeNetwork);
        }
      } finally {
        if (!controller.signal.aborted && !options?.silent) {
          setLoading(false);
        }
      }
    },
    [dict.errors.analyzeFailed, dict.errors.analyzeNetwork]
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
      setUploadNotice(null);
      setCustomDraft("");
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
      setUploadNotice(null);
      setApprovalError(null);
      setPipelineError(null);
      setWhatsappReceipt(null);
      setPayoutReceipt(null);
      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setUploadNotice({
            type: "error",
            message: data.error || dict.errors.uploadInvalid,
          });
          return;
        }

        if (data.artifact) {
          setUploadedArtifacts((prev) => [...prev, data.artifact as IncomingArtifact]);
        }
        if (data.result) {
          setAnalysis(data.result);
        }
        setDealStateToken(typeof data.dealStateToken === "string" ? data.dealStateToken : null);
        setUploadNotice({
          type: "ok",
          message: `${dict.errors.uploadSuccessPrefix} "${data.artifact?.label || "Uploaded File"}" ${dict.errors.uploadSuccessSuffix}`,
        });
      } catch {
        setUploadNotice({
          type: "error",
          message: dict.errors.uploadNetwork,
        });
      } finally {
        setUploading(false);
      }
    },
    [
      dict.errors.uploadInvalid,
      dict.errors.uploadNetwork,
      dict.errors.uploadSuccessPrefix,
      dict.errors.uploadSuccessSuffix,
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
      setApprovalError(null);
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
          setApprovalError(data.error || dict.errors.approvalBlocked);
          return;
        }

        if (action === "SEND_WHATSAPP_REPLY") {
          setWhatsappReceipt(data.receipt as ClientAuditReceipt);
        } else {
          setPayoutReceipt(data.receipt as ClientAuditReceipt);
        }
      } catch {
        setApprovalError(dict.errors.approvalNetwork);
      } finally {
        setSubmittingAction(null);
      }
    },
    [
      analysis.deal_id,
      analysis.escrow_calculation.net_payable_on_clearance_inr,
      dealStateToken,
      dict.errors.approvalBlocked,
      dict.errors.approvalNetwork,
      selectedPreset.id,
    ]
  );

  const combinedArtifacts = useMemo(
    () => [...selectedPreset.artifacts, ...uploadedArtifacts],
    [selectedPreset.artifacts, uploadedArtifacts]
  );

  const hasPendingLoanNoc =
    analysis.extracted_records.hypothecation.active_on_rc &&
    !analysis.extracted_records.hypothecation.form_35_noc_verified;

  const progressSteps = useMemo<StepperItem[]>(() => {
    const [s1, s2, s3, s4] = dict.progressSteps;
    const rtoClear = analysis.escrow_calculation.payout_unlocked;
    return [
      { id: "collect", label: s1, state: "complete" },
      {
        id: "rto",
        label: s2,
        state: rtoClear ? "complete" : "blocked",
      },
      {
        id: "whatsapp",
        label: s3,
        state: whatsappReceipt ? "complete" : rtoClear ? "current" : "current",
      },
      {
        id: "payout",
        label: s4,
        state: payoutReceipt ? "complete" : rtoClear ? "current" : "blocked",
      },
    ];
  }, [
    analysis.escrow_calculation.payout_unlocked,
    dict.progressSteps,
    payoutReceipt,
    whatsappReceipt,
  ]);

  const navItems: readonly { id: ActiveTab; label: string }[] = [
    { id: "deals", label: dict.navDealCheck },
    { id: "calculator", label: dict.navCalculator },
    { id: "checklist", label: dict.navChecklist },
    { id: "receipts", label: dict.navReceipts },
  ];

  return (
    <div className="min-h-screen bg-[var(--ax-canvas)] text-[var(--ax-text-primary)]">
      <WelcomeSplash replayCount={introReplayCount} />
      {/* Top Bar Contract: 3 clean single-row zones separated by gap-8 */}
      <header className="border-b border-[var(--ax-border)] bg-[var(--ax-surface)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("deals");
            }}
            className="text-xl font-bold tracking-tight text-[var(--ax-text-primary)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ax-focus-ring)] rounded"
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

      <div id="top" className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-4 mb-4 border-b border-[var(--ax-border)]"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "bg-[var(--ax-accent)] text-[var(--ax-accent-fg)]"
                    : "bg-[var(--ax-surface)] text-[var(--ax-text-secondary)] border border-[var(--ax-border)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Workspace Toolbar: Everyday Indian Language Switcher + Astryx Paint-Time Themes & Light/Dark Mode */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-5 mb-6 border-b border-[var(--ax-border)]">
          <h1 className="text-sm sm:text-base font-semibold text-[var(--ax-text-primary)] leading-snug">
            {dict.tagline}
          </h1>

          <div className="flex flex-wrap xl:flex-nowrap items-center gap-2.5 shrink-0">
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

            {/* Replay first-visit welcome animation for demo recording */}
            <AstryxButton
              variant="ghost"
              onClick={() => setIntroReplayCount((prev) => prev + 1)}
              className="min-h-[34px] px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Replay Intro</span>
            </AstryxButton>

            {/* Light / Dark Mode Toggle */}
            <AstryxButton
              variant="secondary"
              onClick={toggleMode}
              aria-label={`Switch to ${mode === "light" ? dict.modeDark : dict.modeLight} mode`}
              className="min-h-[34px] px-3 py-1.5 text-xs"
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

        {/* Active View Content */}
        <main>
          {activeTab === "calculator" && <OwnCarCalculator language={language} />}

          {activeTab === "checklist" && <RtoChecklist language={language} />}

          {activeTab === "receipts" && <AuditReceiptsPanel language={language} />}

          {activeTab === "deals" && (
            <>
              <RtoLookupSection language={language} />

              <ScenarioSelector
                presets={ALL_PRESETS}
                selectedId={selectedPreset.id}
                loading={loading}
                language={language}
                onSelect={handleSelectCase}
              />

              {pipelineError && (
                <div className="mb-6">
                  <AstryxBanner tone="danger" description={pipelineError} role="alert" />
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <ArtifactStream
                artifacts={combinedArtifacts}
                customDraft={customDraft}
                loading={loading}
                uploading={uploading}
                uploadNotice={uploadNotice}
                language={language}
                showSampleNocButton={hasPendingLoanNoc}
                onDraftChange={setCustomDraft}
                onSubmitDraft={handleTestCustomMessage}
                onUploadFile={handleUploadFile}
                onTrySampleNoc={handleTrySampleNoc}
              />

              <AstryxSurface
                as="section"
                aria-label="Deal check results and approval"
                className="lg:col-span-7 p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-5 border-b border-[var(--ax-border)]">
                  <div className="flex-1 min-w-[240px]">
                    <AstryxStepper steps={progressSteps} />
                  </div>
                  <AstryxButton
                    variant="secondary"
                    onClick={() => setShowRawJson((prev) => !prev)}
                    className="min-h-[34px] px-3 py-1.5 text-xs"
                  >
                    {showRawJson ? dict.showSimpleView : dict.showRawJson}
                  </AstryxButton>
                </div>

                {showRawJson ? (
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--ax-border)] mb-4">
                      <h2 className="text-base font-semibold text-[var(--ax-text-primary)]">
                        {dict.rawJsonTitle}
                      </h2>
                      <span className="font-mono text-xs text-[var(--ax-text-muted)]">
                        {analysis.deal_id}
                      </span>
                    </div>
                    <pre className="bg-[var(--ax-surface-subtle)] border border-[var(--ax-border)] rounded-xl p-4 text-xs font-mono text-[var(--ax-text-primary)] overflow-x-auto max-h-[680px] leading-relaxed">
                      {JSON.stringify(analysis, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div className="space-y-5">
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
                    <WhatsAppReplyBox analysis={analysis} language={language} />
                    <ApprovalGate
                      analysis={analysis}
                      caseId={selectedPreset.id}
                      language={language}
                      submittingAction={submittingAction}
                      whatsappReceipt={whatsappReceipt}
                      payoutReceipt={payoutReceipt}
                      errorMessage={approvalError}
                      onApproveWhatsApp={() => submitApproval("SEND_WHATSAPP_REPLY")}
                      onApprovePayout={() => submitApproval("RELEASE_ESCROW")}
                    />
                    <ModelTracePanel trace={analysis.sie_trace} language={language} />
                  </div>
                )}
              </AstryxSurface>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
