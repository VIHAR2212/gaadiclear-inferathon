"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Calculator,
  ClipboardCheck,
  FileCheck2,
  FileDown,
  History,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { DealAnalysisResult, DemoCasePreset, IncomingArtifact } from "@/types/deal";
import { ALL_PRESETS } from "@/lib/data/presets";
import {
  buildCustomCasePreset,
  createCustomCaseRecord,
  CustomCaseRecord,
  getNextCustomCaseNumber,
  isCustomCaseId,
  loadCustomCasesFromStorage,
  NewCustomCaseInput,
  saveCustomCasesToStorage,
} from "@/lib/cases/custom-cases";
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
import { CasesOverviewGrid } from "@/components/CasesOverviewGrid";
import { AddCaseModal } from "@/components/AddCaseModal";
import { ArtifactStream } from "@/components/ArtifactStream";
import { PayoutSummary } from "@/components/PayoutSummary";
import { MandatoryChecks } from "@/components/MandatoryChecks";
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
import { formatInr } from "@/lib/ui/plain-labels";
import { downloadAuditSummaryPdf } from "@/lib/pdf/audit-summary-pdf";

type ActiveTab = "deals" | "calculator" | "checklist" | "receipts";

export default function GaadiClearDashboard() {
  const { mode, toggleMode } = useAstryxTheme();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>("deals");
  const [language, setLanguage] = useState<UiLanguage>("en");
  const [customCases, setCustomCases] = useState<CustomCaseRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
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
  const [mobileDealPane, setMobileDealPane] = useState<"analysis" | "papers">("analysis");

  const activeRequestRef = useRef<AbortController | null>(null);
  const dict = getDictionary(language);

  // Hydrate persisted custom cases from localStorage on client mount
  useEffect(() => {
    setCustomCases(loadCustomCasesFromStorage());
  }, []);

  useEffect(() => {
    return () => {
      activeRequestRef.current?.abort();
    };
  }, []);

  const customCaseMap = useMemo(() => {
    const map = new Map<string, CustomCaseRecord>();
    for (const item of customCases) {
      map.set(item.id, item);
    }
    return map;
  }, [customCases]);

  const allPresets = useMemo<readonly DemoCasePreset[]>(() => {
    const builtCustom = customCases.map((record) => buildCustomCasePreset(record));
    return [...ALL_PRESETS, ...builtCustom];
  }, [customCases]);

  const selectedPreset = useMemo<DemoCasePreset | null>(() => {
    if (!selectedCaseId) return null;
    return allPresets.find((p) => p.id === selectedCaseId) ?? null;
  }, [allPresets, selectedCaseId]);

  const nextCustomCaseNumber = useMemo(
    () => getNextCustomCaseNumber(customCases),
    [customCases]
  );

  const runPipeline = useCallback(
    async (
      preset: DemoCasePreset,
      options?: {
        overrideMsg?: string;
        preserveUploads?: boolean;
        clarificationReply?: ClarificationReply;
        silent?: boolean;
        customCaseOverride?: CustomCaseRecord;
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

      const customCasePayload =
        options?.customCaseOverride ??
        (isCustomCaseId(preset.id) ? customCaseMap.get(preset.id) : undefined);

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: preset.id,
            customCase: customCasePayload,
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
      customCaseMap,
      dict.errors.analyzeFailed,
      dict.errors.analyzeNetwork,
      dict.finalPayableLabel,
      dict.toasts.clarificationSavedTitle,
      dict.toasts.dealCheckFailedTitle,
      toast,
    ]
  );

  const handleSelectCase = useCallback(
    (preset: DemoCasePreset, customCaseOverride?: CustomCaseRecord) => {
      setSelectedCaseId(preset.id);
      setUploadedArtifacts([]);
      setEscrowFunding(null);
      setWhatsappReceipt(null);
      setPayoutReceipt(null);
      setDealStateToken(null);
      setCustomDraft("");
      setShowRawJson(false);
      setMobileDealPane("analysis");
      setAnalysis(preset.expectedResult);
      runPipeline(preset, {
        preserveUploads: false,
        customCaseOverride,
      });
    },
    [runPipeline]
  );

  const handleBackToCases = useCallback(() => {
    activeRequestRef.current?.abort();
    setLoading(false);
    setSelectedCaseId(null);
  }, []);

  const handleCreateCustomCase = useCallback(
    (input: NewCustomCaseInput) => {
      const created = createCustomCaseRecord(input, customCases);
      if (!created) {
        toast.error(dict.toasts.dealCheckFailedTitle, "Please check the entered case details.");
        return;
      }

      const updated = [...customCases, created];
      setCustomCases(updated);
      saveCustomCasesToStorage(updated);
      setAddModalOpen(false);

      const newPreset = buildCustomCasePreset(created);
      handleSelectCase(newPreset, created);
      toast.success(
        `Case ${created.caseNumber} Created`,
        `${created.vehicleNumber} · ${created.carName}`
      );
    },
    [customCases, dict.toasts.dealCheckFailedTitle, handleSelectCase, toast]
  );

  const handleDeleteCustomCase = useCallback(
    (caseId: string) => {
      if (!isCustomCaseId(caseId)) return;
      const target = customCases.find((item) => item.id === caseId);
      const updated = customCases.filter((item) => item.id !== caseId);
      setCustomCases(updated);
      saveCustomCasesToStorage(updated);

      if (selectedCaseId === caseId) {
        activeRequestRef.current?.abort();
        setSelectedCaseId(null);
      }

      if (target) {
        toast.info(
          `Case ${target.caseNumber} Deleted`,
          `${target.vehicleNumber} removed from your saved cases.`
        );
      }
    },
    [customCases, selectedCaseId, toast]
  );

  const handleTestCustomMessage = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedPreset || !customDraft.trim()) return;
      runPipeline(selectedPreset, {
        overrideMsg: customDraft.trim(),
        preserveUploads: uploadedArtifacts.length > 0,
      });
    },
    [customDraft, runPipeline, selectedPreset, uploadedArtifacts.length]
  );

  const handleClarificationSubmit = useCallback(
    (reply: ClarificationReply) => {
      if (!selectedPreset) return;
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

  const appendCustomCaseIfNeeded = useCallback(
    (formData: FormData, caseId: string) => {
      if (isCustomCaseId(caseId)) {
        const record = customCaseMap.get(caseId);
        if (record) {
          formData.append("customCase", JSON.stringify(record));
        }
      }
    },
    [customCaseMap]
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (!selectedPreset) return;
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caseId", selectedPreset.id);
      appendCustomCaseIfNeeded(formData, selectedPreset.id);
      await submitUploadForm(formData);
    },
    [appendCustomCaseIfNeeded, selectedPreset, submitUploadForm]
  );

  // HIGH-1: Route "Try Sample NOC" button through the verified server-side PDF fixture
  const handleTrySampleNoc = useCallback(() => {
    if (!selectedPreset) return;
    const formData = new FormData();
    formData.append("caseId", selectedPreset.id);
    formData.append("demoSample", "form35_noc_pdf");
    appendCustomCaseIfNeeded(formData, selectedPreset.id);
    submitUploadForm(formData);
  }, [appendCustomCaseIfNeeded, selectedPreset, submitUploadForm]);

  const submitApproval = useCallback(
    async (action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW") => {
      if (!selectedPreset) return;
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
      selectedPreset,
      toast,
    ]
  );

  const combinedArtifacts = useMemo(
    () => (selectedPreset ? [...selectedPreset.artifacts, ...uploadedArtifacts] : []),
    [selectedPreset, uploadedArtifacts]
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
    <div className="min-h-screen gc-ambient-canvas text-[var(--ax-text-primary)] pb-20 md:pb-0">
      <WelcomeSplash replayCount={introReplayCount} />
      {/* Top Bar Contract: 3 clean single-row zones with frosted obsidian glass + emerald shimmer hairline */}
      <header className="sticky top-0 z-30 relative border-b border-[var(--ax-border)] bg-[var(--ax-header-bg)] backdrop-blur-xl">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-emerald-500/75 to-transparent"
        />
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab("deals");
              setSelectedCaseId(null);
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

      <div id="top" className="max-w-[1360px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7">
        {/* Refined Hero Bar & Live AI Telemetry Strip + Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 sm:pb-6 mb-5 sm:mb-6 border-b border-[var(--ax-border)]">
          <div className="space-y-2.5 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[11px] sm:text-xs font-medium text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] max-w-full">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="truncate">
                SIE 8-Model Engine Online · RTO Rule 61 Active · 2FA Escrow Guard
              </span>
            </div>

            <div>
              <h1 className="font-display gc-hero-title text-2xl sm:text-[30px] font-bold tracking-tight leading-tight">
                {dict.tagline}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ax-text-secondary)] mt-1 leading-relaxed">
                Verify RC ownership, bank NOC, and challans before releasing escrow funds.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2 shrink-0">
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
              <RtoLookupSection
                language={language}
                activeAnalysis={selectedPreset ? analysis : null}
              />

              {!selectedPreset ? (
                <div key="cases-overview" className="gc-view-enter">
                  <CasesOverviewGrid
                    presets={allPresets}
                    customCaseMap={customCaseMap}
                    language={language}
                    onSelectCase={(preset) => handleSelectCase(preset)}
                    onOpenAddModal={() => setAddModalOpen(true)}
                    onDeleteCustomCase={handleDeleteCustomCase}
                  />
                </div>
              ) : (
                <div key={`deal-room-${selectedPreset.id}`} className="gc-view-enter">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                    <AstryxButton
                      variant="secondary"
                      onClick={handleBackToCases}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>All Cases</span>
                    </AstryxButton>

                    <button
                      type="button"
                      onClick={() => setAddModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold text-[#021810] bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-600 border border-emerald-300/40 shadow-[0_0_20px_-4px_rgba(16,185,129,0.5),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-105 active:scale-[0.985] transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      <Plus className="w-4 h-4 stroke-[2.5] shrink-0" aria-hidden="true" />
                      <span>Add New Case</span>
                    </button>
                  </div>

                  <ScenarioSelector
                    presets={allPresets}
                    selectedId={selectedPreset.id}
                    loading={loading}
                    language={language}
                    onSelect={(preset) => handleSelectCase(preset)}
                  />

                  {/* Mobile View Switcher (< lg): puts Deal Analysis immediately above the fold without scrolling past raw papers */}
                  <div className="lg:hidden mb-3.5">
                    <AstryxSegmentedControl
                      ariaLabel="Deal view"
                      fullWidth
                      size="sm"
                      value={mobileDealPane}
                      onChange={setMobileDealPane}
                      options={[
                        { value: "analysis", label: dict.matchAndPayoutTitle },
                        {
                          value: "papers",
                          label: `${dict.whatWasSent} (${combinedArtifacts.length})`,
                        },
                      ]}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
                    <ArtifactStream
                      artifacts={combinedArtifacts}
                      customDraft={customDraft}
                      loading={loading}
                      uploading={uploading}
                      language={language}
                      showSampleNocButton={hasPendingLoanNoc}
                      onDraftChange={setCustomDraft}
                      onSubmitDraft={handleTestCustomMessage}
                      onUploadFile={handleUploadFile}
                      onTrySampleNoc={handleTrySampleNoc}
                      className={mobileDealPane === "papers" ? "flex" : "hidden lg:flex"}
                    />

                    <AstryxSurface
                      as="section"
                      aria-label="Deal check results and approval"
                      className={`lg:col-span-7 p-4 sm:p-6 ${
                        mobileDealPane === "analysis" ? "block" : "hidden lg:block"
                      }`}
                    >
                      {/* Compact vertical-friendly stepper header on mobile, horizontal bar on desktop */}
                      <div className="flex flex-col gap-3 pb-3 sm:pb-4 mb-3.5 sm:mb-5 border-b border-[var(--ax-border)]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--ax-text-muted)] tabular-nums shrink-0">
                            {progressSteps.filter((s) => s.state === "complete").length}/
                            {progressSteps.length} steps
                          </span>
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            {hasPendingLoanNoc && (
                              <AstryxButton
                                variant="secondary"
                                disabled={uploading}
                                onClick={handleTrySampleNoc}
                                className="sm:hidden min-h-[36px] px-2.5 py-1 text-xs"
                              >
                                <FileCheck2
                                  className="w-3.5 h-3.5 text-[var(--ax-positive)]"
                                  aria-hidden="true"
                                />
                                <span>{dict.trySampleNoc}</span>
                              </AstryxButton>
                            )}
                            <AstryxButton
                              variant="secondary"
                              onClick={handleDownloadAuditPdf}
                              className="min-h-[36px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 text-xs"
                            >
                              <FileDown className="w-3.5 h-3.5 text-[var(--ax-accent)] shrink-0" aria-hidden="true" />
                              <span>{dict.downloadSummary}</span>
                            </AstryxButton>
                            <AstryxButton
                              variant="ghost"
                              onClick={() => setShowRawJson((prev) => !prev)}
                              className="min-h-[36px] sm:min-h-[34px] px-2 py-1 text-xs"
                            >
                              {showRawJson ? dict.showSimpleView : dict.showRawJson}
                            </AstryxButton>
                          </div>
                        </div>

                        <div className="w-full">
                          <AstryxStepper steps={progressSteps} />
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
                            escrowFunding={escrowFunding}
                            onEscrowFunded={setEscrowFunding}
                            onApproveWhatsApp={() => submitApproval("SEND_WHATSAPP_REPLY")}
                            onApprovePayout={() => submitApproval("RELEASE_ESCROW")}
                          />
                          <ModelTracePanel trace={analysis.sie_trace} language={language} />
                        </div>
                      )}
                    </AstryxSurface>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <AddCaseModal
        open={addModalOpen}
        nextCaseNumber={nextCustomCaseNumber}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateCustomCase}
      />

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
