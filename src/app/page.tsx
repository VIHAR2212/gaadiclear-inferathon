"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Calculator,
  ClipboardCheck,
  FileCheck2,
  History,
  Loader2,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  User,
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
import { CasesOverviewGrid } from "@/components/CasesOverviewGrid";
import { AddCaseModal } from "@/components/AddCaseModal";
import { AuthModal } from "@/components/AuthModal";
import { JoinCaseModal } from "@/components/JoinCaseModal";
import { DealAccessBar } from "@/components/DealAccessBar";
import { SieHealthPanel } from "@/components/SieHealthPanel";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import { useToast } from "@/components/ToastProvider";
import { ClarificationReply } from "@/lib/sie/pipeline";
import { VahanCarKundli } from "@/lib/rto/kundli";
import { formatInr } from "@/lib/ui/plain-labels";
import { downloadAuditSummaryPdf } from "@/lib/pdf/audit-summary-pdf";
import type { SieHealthResponse } from "@/app/api/sie-health/route";
import {
  AuthUser,
  clearDemoAuthUser,
  getSupabaseBrowserClient,
  loadDemoAuthUser,
} from "@/lib/db/supabaseBrowser";
import {
  buildCustomCasePreset,
  canUserAccessDeal,
  createCustomCaseRecord,
  CustomCaseRecord,
  getNextCustomCaseNumber,
  isCustomCaseId,
  JoinRole,
  loadCustomCasesFromStorage,
  NewCustomCaseInput,
  parseCustomCaseRecord,
  resolveUserDealRole,
  saveCustomCasesToStorage,
} from "@/lib/cases/custom-cases";

type ActiveTab = "deals" | "calculator" | "checklist" | "receipts";
type DealWorkflowStep = "rto" | "papers" | "whatsapp" | "payment";
const DEAL_WORKFLOW_ORDER: readonly DealWorkflowStep[] = ["rto", "papers", "whatsapp", "payment"];

function upsertCaseInLocalStorage(record: CustomCaseRecord): void {
  const existing = loadCustomCasesFromStorage();
  const next = [...existing.filter((item) => item.id !== record.id), record].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
  saveCustomCasesToStorage(next);
}

function removeCaseFromLocalStorage(caseId: string): void {
  const existing = loadCustomCasesFromStorage();
  saveCustomCasesToStorage(existing.filter((item) => item.id !== caseId));
}

export default function GaadiClearDashboard() {
  const { mode, toggleMode } = useAstryxTheme();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>("deals");
  const [language, setLanguage] = useState<UiLanguage>("en");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<"new" | "join" | null>(null);
  const [customCases, setCustomCases] = useState<CustomCaseRecord[]>([]);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(false);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [joinModalOpen, setJoinModalOpen] = useState<boolean>(false);
  const [savingDealAccess, setSavingDealAccess] = useState<boolean>(false);
  const [sieHealth, setSieHealth] = useState<SieHealthResponse | null>(null);
  const [testingSie, setTestingSie] = useState<boolean>(false);
  const [showSieDiagnostics, setShowSieDiagnostics] = useState<boolean>(false);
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

  // Hydrate auth session from Supabase Auth or Demo Judge local session
  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      const localDemo = loadDemoAuthUser();
      if (active && localDemo) {
        setAuthUser(localDemo);
      }
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const session = data.session;
        if (session?.user?.id && session.user.email) {
          setAuthUser({
            id: session.user.id,
            email: session.user.email,
            isDemoJudge: false,
            accessToken: session.access_token,
          });
        } else {
          const localDemo = loadDemoAuthUser();
          if (localDemo) {
            setAuthUser(localDemo);
          }
        }
      })
      .catch(() => {
        if (!active) return;
        const localDemo = loadDemoAuthUser();
        if (localDemo) {
          setAuthUser(localDemo);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user?.id && session.user.email) {
        setAuthUser({
          id: session.user.id,
          email: session.user.email,
          isDemoJudge: false,
          accessToken: session.access_token,
        });
      } else {
        const localDemo = loadDemoAuthUser();
        setAuthUser(localDemo);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Quick non-probing check on mount to display Live SIE Connected vs Mock Fallback immediately
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/sie-health?quick=1", { signal: controller.signal })
      .then((res) => res.json())
      .then((data: SieHealthResponse) => {
        if (!controller.signal.aborted && data?.ok) {
          setSieHealth((prev) => (prev && prev.models.length > 0 ? prev : data));
        }
      })
      .catch(() => {
        // Ignore offline/network glitch on quick check
      });
    return () => controller.abort();
  }, []);

  // Load ONLY the authenticated user's own or shared deals (strict account isolation)
  useEffect(() => {
    const currentUserId = authUser?.id ?? null;

    if (!currentUserId) {
      setCustomCases([]);
      setSelectedCaseId((prev) => (prev && isCustomCaseId(prev) ? null : prev));
      return;
    }

    const localVisible = loadCustomCasesFromStorage().filter((item) =>
      canUserAccessDeal(item, currentUserId)
    );
    setCustomCases(localVisible);

    const controller = new AbortController();
    const headers: HeadersInit = {};
    if (authUser?.accessToken) {
      headers.Authorization = `Bearer ${authUser.accessToken}`;
    }

    fetch(`/api/cases?userId=${encodeURIComponent(currentUserId)}`, {
      headers,
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((data) => {
        if (controller.signal.aborted || !data || !data.ok) return;
        const isLive = Boolean(data.supabaseConnected);
        setSupabaseConnected(isLive);

        const remoteCases: CustomCaseRecord[] = Array.isArray(data.cases)
          ? data.cases
              .map((entry: unknown) => parseCustomCaseRecord(entry))
              .filter(
                (item: CustomCaseRecord | null): item is CustomCaseRecord =>
                  item !== null && canUserAccessDeal(item, currentUserId)
              )
          : [];

        if (isLive) {
          const sortedRemote = [...remoteCases].sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt)
          );
          setCustomCases(sortedRemote);
          for (const item of sortedRemote) {
            upsertCaseInLocalStorage(item);
          }
          return;
        }

        const mergedMap = new Map<string, CustomCaseRecord>();
        for (const item of localVisible) {
          mergedMap.set(item.id, item);
        }
        for (const item of remoteCases) {
          mergedMap.set(item.id, item);
          upsertCaseInLocalStorage(item);
        }
        const merged = Array.from(mergedMap.values()).sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        );
        setCustomCases(merged);
      })
      .catch(() => {
        // Offline/local fallback already filtered to currentUserId
      });

    return () => controller.abort();
  }, [authUser]);

  const customCaseMap = useMemo(() => {
    const map = new Map<string, CustomCaseRecord>();
    for (const record of customCases) {
      map.set(record.id, record);
    }
    return map;
  }, [customCases]);

  const allPresets = useMemo<DemoCasePreset[]>(
    () => [...ALL_PRESETS, ...customCases.map((record) => buildCustomCasePreset(record))],
    [customCases]
  );

  const selectedPreset = useMemo<DemoCasePreset | null>(
    () => (selectedCaseId ? allPresets.find((p) => p.id === selectedCaseId) ?? null : null),
    [allPresets, selectedCaseId]
  );

  const activeCustomCase = useMemo<CustomCaseRecord | null>(
    () => (selectedPreset ? customCaseMap.get(selectedPreset.id) ?? null : null),
    [customCaseMap, selectedPreset]
  );

  const sellerReadOnly = useMemo<boolean>(() => {
    if (!activeCustomCase) return false;
    const role = resolveUserDealRole(activeCustomCase, authUser?.id ?? null);
    return role === "seller" && !activeCustomCase.sellerCanEdit;
  }, [activeCustomCase, authUser?.id]);

  const nextCustomCaseNumber = useMemo(
    () => getNextCustomCaseNumber(customCases),
    [customCases]
  );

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
        customCaseRecord?: CustomCaseRecord;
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

      const customRecord = options?.customCaseRecord ?? customCaseMap.get(preset.id);

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caseId: preset.id,
            customMessage: options?.overrideMsg,
            preserveUploads: Boolean(options?.preserveUploads),
            clarificationReply: options?.clarificationReply,
            ...(customRecord ? { customCase: customRecord } : {}),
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
    (preset: DemoCasePreset, customRecordOverride?: CustomCaseRecord) => {
      setSelectedCaseId(preset.id);
      setUploadedArtifacts([]);
      setEscrowFunding(null);
      setCustomDraft("");
      setShowRawJson(false);
      setDealStep("rto");
      setAnalysis(preset.expectedResult);
      runPipeline(preset, {
        preserveUploads: false,
        customCaseRecord: customRecordOverride,
      });
    },
    [runPipeline]
  );

  const handleBackToCases = useCallback(() => {
    activeRequestRef.current?.abort();
    setLoading(false);
    setShowRawJson(false);
    setSelectedCaseId(null);
  }, []);

  const handleOpenNewRequest = useCallback(() => {
    if (!authUser) {
      setPendingAuthAction("new");
      setAuthReason("Sign in or continue as Demo Judge to create a private deal room.");
      setAuthModalOpen(true);
      return;
    }
    setAddModalOpen(true);
  }, [authUser]);

  const handleOpenJoinModal = useCallback(() => {
    if (!authUser) {
      setPendingAuthAction("join");
      setAuthReason("Sign in or continue as Demo Judge to join a deal with a 10-char code.");
      setAuthModalOpen(true);
      return;
    }
    setJoinModalOpen(true);
  }, [authUser]);

  const handleAuthenticated = useCallback(
    (user: AuthUser) => {
      setAuthUser(user);
      setAuthModalOpen(false);
      setAuthReason(null);
      const nextAction = pendingAuthAction;
      setPendingAuthAction(null);
      if (nextAction === "new") {
        setAddModalOpen(true);
      } else if (nextAction === "join") {
        setJoinModalOpen(true);
      }
      toast.success(
        user.isDemoJudge ? "Demo Judge Access Enabled" : "Signed In",
        user.email
      );
    },
    [pendingAuthAction, toast]
  );

  const handleSignOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network errors during sign out
      }
    }
    clearDemoAuthUser();
    setAuthUser(null);
    setCustomCases([]);
    if (selectedCaseId && isCustomCaseId(selectedCaseId)) {
      handleBackToCases();
    }
    toast.success("Signed Out", "Your private deals are now hidden.");
  }, [handleBackToCases, selectedCaseId, toast]);

  const handleTestAllSieModels = useCallback(async () => {
    setTestingSie(true);
    setShowSieDiagnostics(true);
    try {
      const res = await fetch("/api/sie-health");
      const data = (await res.json()) as SieHealthResponse;
      if (res.ok && data?.ok) {
        setSieHealth(data);
        toast.success(
          data.mode === "LIVE_SIE" ? "Live SIE Probe Complete" : "SIE Mock Fallback Active",
          `${data.summary.okCount}/${data.summary.total} models OK · ${data.latencyMs} ms`
        );
      } else {
        toast.error("SIE Diagnostics Failed", "Unable to reach /api/sie-health.");
      }
    } catch {
      toast.error("SIE Diagnostics Failed", "Network error while probing SIE models.");
    } finally {
      setTestingSie(false);
    }
  }, [toast]);

  const handleCreateCustomCase = useCallback(
    async (input: NewCustomCaseInput) => {
      const enrichedInput: NewCustomCaseInput = {
        ...input,
        userId: authUser?.id,
        userEmail: authUser?.email,
      };
      let savedRecord: CustomCaseRecord | null = null;
      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/cases", {
          method: "POST",
          headers,
          body: JSON.stringify(enrichedInput),
        });
        const data = await res.json();
        if (typeof data?.supabaseConnected === "boolean") {
          setSupabaseConnected(data.supabaseConnected);
        }
        if (res.ok && data?.ok && data.case) {
          savedRecord = parseCustomCaseRecord(data.case);
        }
      } catch {
        // Fall back to localStorage record creation when offline
      }

      const created = savedRecord ?? createCustomCaseRecord(enrichedInput, customCases);
      if (!created) {
        toast.error("Could not create case", "Please check the entered vehicle details.");
        return;
      }

      const updated = [
        ...customCases.filter((item) => item.id !== created.id),
        created,
      ];
      setCustomCases(updated);
      upsertCaseInLocalStorage(created);
      setAddModalOpen(false);
      setActiveTab("deals");
      const newPreset = buildCustomCasePreset(created);
      handleSelectCase(newPreset, created);
      toast.success(
        `Case ${created.caseNumber} created`,
        `Share Code: ${created.shareCode} · ${created.vehicleNumber}`
      );
    },
    [authUser, customCases, handleSelectCase, toast]
  );

  const handleJoinCase = useCallback(
    async (
      shareCode: string,
      role: JoinRole
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!authUser) {
        return { ok: false, error: "Please sign in first to join a shared deal." };
      }
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (authUser.accessToken) {
        headers.Authorization = `Bearer ${authUser.accessToken}`;
      }

      const res = await fetch("/api/cases/join", {
        method: "POST",
        headers,
        body: JSON.stringify({
          shareCode,
          role,
          userId: authUser.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.case) {
        return {
          ok: false,
          error: data?.error || "Deal Share Code not found.",
        };
      }

      const joined = parseCustomCaseRecord(data.case);
      if (!joined) {
        return { ok: false, error: "Invalid deal payload returned from server." };
      }

      setCustomCases((prev) =>
        [...prev.filter((item) => item.id !== joined.id), joined].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        )
      );
      upsertCaseInLocalStorage(joined);
      setActiveTab("deals");
      const preset = buildCustomCasePreset(joined);
      handleSelectCase(preset, joined);
      toast.success(
        `Joined Deal ${joined.shareCode}`,
        `Opened as ${role === "buyer" ? "Buyer" : "Seller"} · ${joined.vehicleNumber}`
      );
      return { ok: true };
    },
    [authUser, handleSelectCase, toast]
  );

  const handleTogglePermission = useCallback(
    async (field: "buyerCanEdit" | "sellerCanEdit", nextValue: boolean) => {
      if (!activeCustomCase || !authUser) return;
      setSavingDealAccess(true);
      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/cases", {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            id: activeCustomCase.id,
            userId: authUser.id,
            [field]: nextValue,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.case) {
          toast.error("Permission update failed", data?.error || "Could not update permissions.");
          return;
        }
        const updatedRecord = parseCustomCaseRecord(data.case);
        if (!updatedRecord) return;
        setCustomCases((prev) =>
          prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
        );
        upsertCaseInLocalStorage(updatedRecord);
        toast.success(
          "Deal permissions updated",
          field === "buyerCanEdit"
            ? `Buyer Can Edit Terms: ${nextValue ? "ON" : "OFF"}`
            : `Seller Can Edit Terms: ${nextValue ? "ON" : "OFF"}`
        );
      } catch {
        toast.error("Permission update failed", "Network error while saving permissions.");
      } finally {
        setSavingDealAccess(false);
      }
    },
    [activeCustomCase, authUser, toast]
  );

  const handleUpdateDealTerms = useCallback(
    async (patch: { agreedPriceInr: number; tokenPaidInr: number; sellerNote: string }) => {
      if (!activeCustomCase || !authUser) return;
      setSavingDealAccess(true);
      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/cases", {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            id: activeCustomCase.id,
            userId: authUser.id,
            ...patch,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.case) {
          toast.error("Terms update blocked", data?.error || "You do not have permission to edit terms.");
          return;
        }
        const updatedRecord = parseCustomCaseRecord(data.case);
        if (!updatedRecord) return;
        setCustomCases((prev) =>
          prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
        );
        upsertCaseInLocalStorage(updatedRecord);
        const updatedPreset = buildCustomCasePreset(updatedRecord);
        runPipeline(updatedPreset, {
          preserveUploads: uploadedArtifacts.length > 0,
          customCaseRecord: updatedRecord,
        });
        toast.success("Deal terms updated", `Agreed price: ${formatInr(updatedRecord.agreedPriceInr)}`);
      } catch {
        toast.error("Terms update failed", "Network error while updating deal terms.");
      } finally {
        setSavingDealAccess(false);
      }
    },
    [activeCustomCase, authUser, runPipeline, toast, uploadedArtifacts.length]
  );

  const handleDeleteCustomCase = useCallback(
    async (caseId: string) => {
      if (!isCustomCaseId(caseId)) return;
      const updated = customCases.filter((item) => item.id !== caseId);
      setCustomCases(updated);
      removeCaseFromLocalStorage(caseId);
      if (selectedCaseId === caseId) {
        handleBackToCases();
      }

      try {
        const headers: HeadersInit = {};
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const userQuery = authUser?.id ? `&userId=${encodeURIComponent(authUser.id)}` : "";
        await fetch(`/api/cases?id=${encodeURIComponent(caseId)}${userQuery}`, {
          method: "DELETE",
          headers,
        });
      } catch {
        // Keep local deletion intact even if offline
      }

      toast.success("Custom case deleted", "Built-in demo cases 1–5 remain protected.");
    },
    [authUser, customCases, handleBackToCases, selectedCaseId, toast]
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

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (!selectedPreset) return;
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caseId", selectedPreset.id);
      const customRecord = customCaseMap.get(selectedPreset.id);
      if (customRecord) {
        formData.append("customCase", JSON.stringify(customRecord));
      }
      await submitUploadForm(formData);
    },
    [customCaseMap, selectedPreset, submitUploadForm]
  );

  const handleTrySampleNoc = useCallback(() => {
    if (!selectedPreset) return;
    const formData = new FormData();
    formData.append("caseId", selectedPreset.id);
    formData.append("demoSample", "form35_noc_pdf");
    const customRecord = customCaseMap.get(selectedPreset.id);
    if (customRecord) {
      formData.append("customCase", JSON.stringify(customRecord));
    }
    submitUploadForm(formData);
  }, [customCaseMap, selectedPreset, submitUploadForm]);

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
        <div className="max-w-[920px] mx-auto px-3.5 sm:px-6 h-[52px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab("deals");
                handleBackToCases();
              }}
              className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] whitespace-nowrap shrink-0 rounded"
            >
              GaadiClear
            </a>

            {supabaseConnected && (
              <span
                data-testid="live-db-badge"
                className="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300 whitespace-nowrap shrink-0"
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                />
                <span>Live DB</span>
              </span>
            )}
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 text-[13px] font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id === "deals") {
                      handleBackToCases();
                    }
                  }}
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
            {authUser ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  data-testid="user-email-pill"
                  title={authUser.email}
                  className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border)] text-[11.5px] font-medium text-[var(--ink-primary)] max-w-[140px]"
                >
                  <User className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{authUser.email}</span>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  data-testid="sign-out-btn"
                  aria-label="Sign Out"
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPendingAuthAction(null);
                  setAuthReason(null);
                  setAuthModalOpen(true);
                }}
                data-testid="sign-in-btn"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}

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
              onClick={() => setIntroReplayCount((prev) => prev + 1)}
              aria-label="Replay Intro"
              title="Replay Intro"
              className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] gc-hover-surface shrink-0 transition-colors"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleMode}
              aria-label={`Switch to ${mode === "light" ? dict.modeDark : dict.modeLight} mode`}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--ink-primary)] gc-hover-surface shrink-0 transition-colors"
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
              presets={allPresets}
              selectedPresetId={selectedPreset?.id ?? null}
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
              {/* Sleek SIE 8-Model Engine Status Strip & Live Diagnostics */}
              <div
                data-testid="sie-status-strip"
                className="rounded-xl bg-[var(--bg-surface)] [html[data-ax-mode='dark']_&]:bg-[#121212] border border-[var(--border)] px-3.5 py-2.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      data-testid="top-sie-mode-badge"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${
                        sieHealth?.mode === "LIVE_SIE"
                          ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 [html[data-ax-mode='dark']_&]:text-emerald-300"
                          : "bg-[var(--warn-bg)] border-[var(--warn-ink)]/25 text-[var(--warn-ink)]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          sieHealth?.mode === "LIVE_SIE"
                            ? "bg-emerald-500"
                            : "bg-[var(--warn-ink)]"
                        }`}
                      />
                      <span>
                        {sieHealth?.mode === "LIVE_SIE"
                          ? "Live SIE Connected"
                          : "Mock Fallback"}
                      </span>
                    </span>
                    <span className="text-[12px] text-[var(--ink-secondary)] whitespace-nowrap">
                      SIE 8-Model Engine
                    </span>
                    {sieHealth && sieHealth.models.length > 0 && (
                      <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                        {sieHealth.summary.okCount}/{sieHealth.summary.total} OK ·{" "}
                        {sieHealth.latencyMs} ms
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {showSieDiagnostics && sieHealth && sieHealth.models.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowSieDiagnostics(false)}
                        className="text-[11.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] px-2 py-1"
                      >
                        Hide
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={testingSie}
                      onClick={handleTestAllSieModels}
                      data-testid="top-test-sie-btn"
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      {testingSie ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Activity className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      )}
                      <span>
                        {testingSie ? "Testing 8 Models..." : "Test All 8 SIE Models"}
                      </span>
                    </button>
                  </div>
                </div>

                {showSieDiagnostics && sieHealth && sieHealth.models.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border)]">
                    <SieHealthPanel
                      health={sieHealth}
                      testing={testingSie}
                      onRunTest={handleTestAllSieModels}
                      hideHeader
                    />
                  </div>
                )}
              </div>

              {/* Ad-Hoc Vahan Car Kundli + 2FA Results (when user searched a plate) */}
              {activeKundli && (
                <VahanKundliResults
                  language={language}
                  kundli={activeKundli}
                  activeAnalysis={selectedPreset ? analysis : null}
                />
              )}

              {!selectedPreset ? (
                <CasesOverviewGrid
                  presets={allPresets}
                  customCaseMap={customCaseMap}
                  currentUserId={authUser?.id ?? null}
                  language={language}
                  onSelectCase={handleSelectCase}
                  onOpenAddModal={handleOpenNewRequest}
                  onOpenJoinModal={handleOpenJoinModal}
                  onDeleteCustomCase={handleDeleteCustomCase}
                />
              ) : (
                <>
                  {/* Crisp Back Button to return to the Active Deal Cases overview */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleBackToCases}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-orange-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>All Cases</span>
                    </button>
                  </div>

                  {/* 10-Char Share Code & Role-Based Permission Control Bar (custom deals) */}
                  {activeCustomCase && (
                    <DealAccessBar
                      record={activeCustomCase}
                      currentUserId={authUser?.id ?? null}
                      saving={savingDealAccess}
                      onTogglePermission={handleTogglePermission}
                      onUpdateTerms={handleUpdateDealTerms}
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
                        sellerReadOnly={sellerReadOnly}
                        submittingAction={submittingAction}
                        whatsappReceipt={whatsappReceipt}
                        payoutReceipt={payoutReceipt}
                        escrowFunding={escrowFunding}
                        onEscrowFunded={setEscrowFunding}
                        onApproveWhatsApp={() => submitApproval("SEND_WHATSAPP_REPLY")}
                        onApprovePayout={() => submitApproval("RELEASE_ESCROW")}
                      />
                      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] px-4">
                        <ModelTracePanel
                          trace={analysis.sie_trace}
                          language={language}
                          sieHealth={sieHealth}
                          testingSie={testingSie}
                          onTestAllSie={handleTestAllSieModels}
                        />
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
            </>
          )}
        </main>
      </div>

      {/* 60px Flat Bottom Navigation Bar (Mobile < md, Signal Ochre active icon + 2px top indicator bar) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-dock)] border-t border-[var(--border)] pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px] max-w-lg mx-auto">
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
                  if (item.id === "deals") {
                    handleBackToCases();
                  }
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
                    className="absolute top-[-1px] inset-x-0 h-[2px] bg-[var(--accent)]"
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

      <AddCaseModal
        open={addModalOpen}
        nextCaseNumber={nextCustomCaseNumber}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateCustomCase}
      />

      <JoinCaseModal
        open={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        onJoin={handleJoinCase}
      />

      <AuthModal
        open={authModalOpen}
        reason={authReason}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingAuthAction(null);
          setAuthReason(null);
        }}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
