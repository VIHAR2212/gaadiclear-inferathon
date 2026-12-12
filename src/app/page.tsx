"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Calculator,
  ClipboardCheck,
  FileCheck2,
  History,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Sun,
  Upload,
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
  DealPartyEmails,
  EscrowFundingState,
} from "@/components/ApprovalGate";
import { OfficialReceiptModal } from "@/components/OfficialReceiptModal";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";
import { CaseReceiptPanel } from "@/components/CaseReceiptPanel";
import {
  ClarificationBox,
  ClarificationResolvedBanner,
} from "@/components/ClarificationBox";
import { ModelTracePanel } from "@/components/ModelTracePanel";
import { RtoChecklist } from "@/components/RtoChecklist";
import { AuditReceiptsPanel } from "@/components/AuditReceiptsPanel";
import { RtoFinderDockControls, VahanKundliResults } from "@/components/RtoLookupSection";
import { CasesOverviewGrid } from "@/components/CasesOverviewGrid";
import { AddCaseModal } from "@/components/AddCaseModal";
import { AuthGateScreen } from "@/components/AuthGateScreen";
import { AuthModal } from "@/components/AuthModal";
import { JoinCaseModal } from "@/components/JoinCaseModal";
import { DealAccessBar } from "@/components/DealAccessBar";
import { CaseLogsPanel } from "@/components/CaseLogsPanel";
import { WaitingForPartiesCard } from "@/components/WaitingForPartiesCard";
import { SellerDirectPayConfirmCard } from "@/components/SellerDirectPayConfirmCard";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import SieBenchmarkModal from "@/components/SieBenchmarkModal";
import { useToast } from "@/components/ToastProvider";
import {
  buildDirectPayWaitingBannerText,
  DirectPaymentClaim,
  DirectPaymentStatus,
  evaluateDealPartyReadiness,
} from "@/lib/rules/deal-guardrails";
import { ClarificationReply } from "@/lib/sie/pipeline";
import type { SieAiTraceStep } from "@/lib/sie/client";
import type { UploadDocumentCategory } from "@/lib/sie/extractors";
import { VahanCarKundli } from "@/lib/rto/kundli";
import {
  formatCleanArtifactTitle,
  formatInr,
  hasVerifiedInsuranceArtifact,
  hasVerifiedPucArtifact,
} from "@/lib/ui/plain-labels";
import {
  mergeUploadedDocuments,
  parseUploadedDocumentMeta,
  UploadedDocumentMeta,
} from "@/lib/documents/types";
import {
  evaluateDealClearance,
  mapCategoryToExpectedDocType,
} from "@/lib/security/document-firewall";
import { evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { downloadAuditSummaryPdf } from "@/lib/pdf/audit-summary-pdf";
import type { SieHealthResponse } from "@/app/api/sie-health/route";
import {
  AuthUser,
  clearDemoAuthUser,
  extractAuthUserFromSupabase,
  getSupabaseBrowserClient,
  loadDemoAuthUser,
} from "@/lib/db/supabaseBrowser";
import {
  clearPendingDealRedirect,
  loadPendingDealRedirect,
  parsePendingDealRedirect,
  PendingDealRedirect,
  savePendingDealRedirect,
} from "@/lib/auth/pending-redirect";
import { resolveUserDisplayName } from "@/lib/auth/display-name";
import {
  ActiveDealRole,
  buildCustomCasePreset,
  buildDuplicateVehicleError,
  buildVerifiedDocsSnapshot,
  canUserAccessDeal,
  createCustomCaseRecord,
  CustomCaseRecord,
  EscrowPaymentStatus,
  findExistingVehiclePlateMatch,
  getCasePartySummary,
  getNextCustomCaseNumber,
  isCustomCaseId,
  JoinRole,
  loadCustomCasesFromStorage,
  loadJoinedRolesFromStorage,
  mergeArtifactsById,
  mergeEvidenceLists,
  NewCustomCaseInput,
  normalizeShareCode,
  normalizeVehiclePlateKey,
  parseCustomCaseRecord,
  resolveActiveDealRole,
  saveCustomCasesToStorage,
  saveJoinedRoleToStorage,
  VerifiedDocsSnapshot,
} from "@/lib/cases/custom-cases";
import {
  BUILTIN_DEMO_CASE_IDS,
  ClarificationState,
  clearAllDemoCaseStatesFromStorage,
  isBuiltInDemoCaseId,
  loadActiveSessionCase,
  loadAllDemoCaseStatesFromStorage,
  loadPersistedCaseStateFromStorage,
  mergePersistedCaseStates,
  mergePersistedStateIntoPreset,
  parsePersistedCaseState,
  PersistedCaseState,
  saveActiveSessionCase,
  savePersistedCaseStateToStorage,
} from "@/lib/cases/case-persistence";
import {
  loadCasePartyEmailsFromStorage,
  loadOfficialReceiptsFromStorage,
  OfficialReceiptRecord,
  PaymentReceiptFlowType,
  saveCasePartyEmailsToStorage,
  saveOfficialReceiptToStorage,
} from "@/lib/receipts/email-receipts";
import {
  appendLocalCaseLog,
  buildParticipantJoinedLogInput,
  CaseAuditLogEntry,
  CreateCaseLogInput,
  evaluateCaseLogVerdict,
  getSeededCaseLogs,
  loadLocalCaseLogs,
  mergeAndSortCaseLogs,
} from "@/lib/logs/case-logs";
import {
  buildAnalyzeCacheKey,
  clearAllAnalyzeCache,
  getCachedAnalyzeResult,
  invalidateAnalyzeCacheForCase,
  setCachedAnalyzeResult,
} from "@/lib/cache/client-cache";

const OwnCarCalculator = dynamic(
  () => import("@/components/OwnCarCalculator").then((mod) => mod.OwnCarCalculator),
  { ssr: false }
);

const FloatingSieDiagnostics = dynamic(
  () => import("@/components/FloatingSieDiagnostics").then((mod) => mod.FloatingSieDiagnostics),
  { ssr: false }
);

type ActiveTab = "deals" | "calculator" | "checklist" | "receipts";
type DealWorkflowStep = "rto" | "papers" | "whatsapp" | "payment" | "receipt";

const RECEIPT_STEP_LABEL: Record<string, string> = { en: "Receipt", hi: "रसीद", mr: "पावती" };
const FULL_WORKFLOW_ORDER: readonly DealWorkflowStep[] = [
  "rto",
  "papers",
  "whatsapp",
  "payment",
  "receipt",
];
const SELLER_WORKFLOW_ORDER: readonly DealWorkflowStep[] = [
  "rto",
  "papers",
  "whatsapp",
  "receipt",
];

const SOLD_DEALS_STORAGE_KEY = "gaadiclear.soldDeals.v1";
const ESCROW_HOLD_STORAGE_KEY = "gaadiclear.escrowFundingByCase.v1";

function loadEscrowFundingMapFromStorage(): Record<string, EscrowFundingState> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ESCROW_HOLD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, EscrowFundingState>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveEscrowFundingForCaseInStorage(
  caseId: string,
  funding: EscrowFundingState | null
): void {
  if (typeof window === "undefined" || !caseId) return;
  try {
    const existing = loadEscrowFundingMapFromStorage();
    if (!funding) {
      delete existing[caseId];
    } else {
      existing[caseId] = funding;
    }
    window.localStorage.setItem(ESCROW_HOLD_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors safely
  }
}

function loadSoldDealsFromStorage(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SOLD_DEALS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSoldDealToStorage(caseId: string, soldAt: string): void {
  if (typeof window === "undefined" || !caseId) return;
  try {
    const existing = loadSoldDealsFromStorage();
    existing[caseId] = soldAt;
    window.localStorage.setItem(SOLD_DEALS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors safely
  }
}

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
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [pendingRedirect, setPendingRedirect] = useState<PendingDealRedirect | null>(null);
  const pendingRedirectConsumedRef = useRef<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<"new" | "join" | null>(null);
  const [customCases, setCustomCases] = useState<CustomCaseRecord[]>([]);
  const [demoCaseStates, setDemoCaseStates] = useState<Record<string, PersistedCaseState>>({});
  const [resettingDemo, setResettingDemo] = useState<boolean>(false);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean>(false);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [joinModalOpen, setJoinModalOpen] = useState<boolean>(false);
  const [savingDealAccess, setSavingDealAccess] = useState<boolean>(false);
  const [assigningPartyEmail, setAssigningPartyEmail] = useState<boolean>(false);
  const [directPaySubmitting, setDirectPaySubmitting] = useState<boolean>(false);
  const [sieHealth, setSieHealth] = useState<SieHealthResponse | null>(null);
  const [testingSie, setTestingSie] = useState<boolean>(false);
  const [aiTrace, setAiTrace] = useState<SieAiTraceStep[]>([]);
  const [sieMode, setSieMode] = useState<"live" | "fallback">("fallback");
  const [uploadedArtifacts, setUploadedArtifacts] = useState<IncomingArtifact[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedDocumentMeta[]>([]);
  const [previewDoc, setPreviewDoc] = useState<{
    artifact: IncomingArtifact;
    fileMeta: UploadedDocumentMeta;
  } | null>(null);
  const [downloadingArtifactId, setDownloadingArtifactId] = useState<string | null>(null);
  const [syncingDocs, setSyncingDocs] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<DealAnalysisResult>(ALL_PRESETS[0].expectedResult);
  const [dealStateToken, setDealStateToken] = useState<string | null>(null);
  const [customDraft, setCustomDraft] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadingCategory, setUploadingCategory] = useState<UploadDocumentCategory | null>(null);
  const bannerNocInputRef = useRef<HTMLInputElement | null>(null);
  const sessionRestoredRef = useRef<boolean>(false);
  const [submittingAction, setSubmittingAction] = useState<
    "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW" | null
  >(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState<ClientAuditReceipt | null>(null);
  const [payoutReceipt, setPayoutReceipt] = useState<ClientAuditReceipt | null>(null);
  const [escrowFunding, setEscrowFunding] = useState<EscrowFundingState | null>(null);
  const [escrowFundingByCase, setEscrowFundingByCase] = useState<
    Record<string, EscrowFundingState>
  >({});
  const autoReleaseTriggeredRef = useRef<Set<string>>(new Set());
  const [escrowOfficialReceipt, setEscrowOfficialReceipt] = useState<OfficialReceiptRecord | null>(
    null
  );
  const [payoutOfficialReceipt, setPayoutOfficialReceipt] = useState<OfficialReceiptRecord | null>(
    null
  );
  const [activeOfficialReceipt, setActiveOfficialReceipt] = useState<OfficialReceiptRecord | null>(
    null
  );
  const [officialReceiptsById, setOfficialReceiptsById] = useState<
    Record<string, OfficialReceiptRecord>
  >({});
  const [caseEmailsOverrides, setCaseEmailsOverrides] = useState<
    Record<string, DealPartyEmails>
  >({});
  const [soldDealsByCase, setSoldDealsByCase] = useState<Record<string, string>>({});
  const [showRawJson, setShowRawJson] = useState<boolean>(false);
  const [introReplayCount, setIntroReplayCount] = useState<number>(0);
  const [dealStep, setDealStep] = useState<DealWorkflowStep>("rto");
  const [activeKundli, setActiveKundli] = useState<VahanCarKundli | null>(null);
  const [joinedRoleByCase, setJoinedRoleByCase] = useState<Record<string, ActiveDealRole>>({});
  const [showCaseLogs, setShowCaseLogs] = useState<boolean>(false);
  const [showBenchmarkModal, setShowBenchmarkModal] = useState<boolean>(false);
  const [caseLogs, setCaseLogs] = useState<CaseAuditLogEntry[]>([]);
  const [loadingCaseLogs, setLoadingCaseLogs] = useState<boolean>(false);

  const activeRequestRef = useRef<AbortController | null>(null);
  // Last server-signed clarification attestation returned by /api/analyze
  const serverClarificationRef = useRef<ClarificationState | null>(null);
  const dict = getDictionary(language);

  useEffect(() => {
    setOfficialReceiptsById(loadOfficialReceiptsFromStorage());
    setCaseEmailsOverrides(loadCasePartyEmailsFromStorage());
    setSoldDealsByCase(loadSoldDealsFromStorage());
    setEscrowFundingByCase(loadEscrowFundingMapFromStorage());
    const localDemos = loadAllDemoCaseStatesFromStorage();
    if (Object.keys(localDemos).length > 0) {
      setDemoCaseStates(localDemos);
    }

    const controller = new AbortController();
    void Promise.all([
      fetch("/api/cases", { signal: controller.signal })
        .then((res) => res.json())
        .catch(() => null),
      fetch("/api/sie-health?quick=1", { signal: controller.signal })
        .then((res) => res.json())
        .catch(() => null),
    ]).then(([casesData, healthData]) => {
      if (controller.signal.aborted) return;
      if (casesData?.ok) {
        if (typeof casesData.supabaseConnected === "boolean") {
          setSupabaseConnected(casesData.supabaseConnected);
        }
        if (casesData.demoStates && typeof casesData.demoStates === "object") {
          setDemoCaseStates((prev) => {
            const next = { ...prev };
            for (const [cid, rawState] of Object.entries(
              casesData.demoStates as Record<string, unknown>
            )) {
              if (!isBuiltInDemoCaseId(cid)) continue;
              const parsed = parsePersistedCaseState(rawState, cid);
              if (!parsed) continue;
              const merged = mergePersistedCaseStates(next[cid], parsed);
              next[cid] = merged;
              savePersistedCaseStateToStorage(merged);
            }
            return next;
          });
        }
      }
      if (healthData?.ok) {
        const parsedHealth = healthData as SieHealthResponse;
        setSieHealth((prev) => (prev && prev.models.length > 0 ? prev : parsedHealth));
      }
    });
    return () => controller.abort();
  }, []);

  // Capture and preserve pending ?code= / ?case= / ?role= deep links across login & OAuth redirects,
  // and forward any Supabase email confirmation hash/query landed on `/` to `/auth/callback`.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawHash = window.location.hash || "";
    const rawSearch = window.location.search || "";
    const hashParams = new URLSearchParams(rawHash.startsWith("#") ? rawHash.slice(1) : rawHash);
    const searchParams = new URLSearchParams(rawSearch.startsWith("?") ? rawSearch.slice(1) : rawSearch);
    const isEmailAuthLanding =
      hashParams.has("error_code") ||
      hashParams.has("access_token") ||
      searchParams.get("type") === "signup" ||
      searchParams.has("token_hash") ||
      (searchParams.has("error_code") && searchParams.has("error"));
    if (isEmailAuthLanding) {
      window.location.replace(`/auth/callback${rawSearch}${rawHash}`);
      return;
    }

    const fromUrl = parsePendingDealRedirect(rawSearch);
    if (fromUrl) {
      savePendingDealRedirect(fromUrl);
      setPendingRedirect(fromUrl);
      return;
    }
    const fromStorage = loadPendingDealRedirect();
    if (fromStorage) {
      setPendingRedirect(fromStorage);
    }
  }, []);

  // Hydrate auth session from Supabase Auth or Demo Judge local session (zero flash via authLoading)
  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();

    if (!supabase) {
      const localDemo = loadDemoAuthUser();
      if (active) {
        setAuthUser(localDemo);
        setAuthLoading(false);
      }
      return;
    }

    let settled = false;
    const finishAuthLoading = () => {
      if (!active || settled) return;
      settled = true;
      setAuthLoading(false);
    };
    const failsafeTimer = window.setTimeout(() => {
      if (!active || settled) return;
      setAuthUser((prev) => prev ?? loadDemoAuthUser());
      finishAuthLoading();
    }, 1500);

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const session = data.session;
        const extracted = session?.user
          ? extractAuthUserFromSupabase(session.user, session.access_token)
          : null;
        if (extracted) {
          setAuthUser(extracted);
        } else {
          setAuthUser(loadDemoAuthUser());
        }
      })
      .catch(() => {
        if (!active) return;
        setAuthUser(loadDemoAuthUser());
      })
      .finally(() => {
        window.clearTimeout(failsafeTimer);
        finishAuthLoading();
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const extracted = session?.user
        ? extractAuthUserFromSupabase(session.user, session.access_token)
        : null;
      if (extracted) {
        setAuthUser(extracted);
      } else {
        setAuthUser(loadDemoAuthUser());
      }
      window.clearTimeout(failsafeTimer);
      finishAuthLoading();
    });

    return () => {
      active = false;
      window.clearTimeout(failsafeTimer);
      listener.subscription.unsubscribe();
    };
  }, []);

  // Initial /api/cases and /api/sie-health?quick=1 sync run in parallel above via Promise.all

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

        if (data.demoStates && typeof data.demoStates === "object") {
          setDemoCaseStates((prev) => {
            const next = { ...prev };
            for (const [cid, rawState] of Object.entries(
              data.demoStates as Record<string, unknown>
            )) {
              if (!isBuiltInDemoCaseId(cid)) continue;
              const parsed = parsePersistedCaseState(rawState, cid);
              if (!parsed) continue;
              const merged = mergePersistedCaseStates(next[cid], parsed);
              next[cid] = merged;
              savePersistedCaseStateToStorage(merged);
            }
            return next;
          });
        }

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
    () => [
      ...ALL_PRESETS.map((preset) =>
        mergePersistedStateIntoPreset(preset, demoCaseStates[preset.id])
      ),
      ...customCases.map((record) => buildCustomCasePreset(record)),
    ],
    [customCases, demoCaseStates]
  );

  const selectedPreset = useMemo<DemoCasePreset | null>(
    () => (selectedCaseId ? allPresets.find((p) => p.id === selectedCaseId) ?? null : null),
    [allPresets, selectedCaseId]
  );

  // Hydrate persistent joined roles ("broker" | "buyer" | "seller") for signed-in user or guest phone joiner
  useEffect(() => {
    const roleScopeId = authUser?.id || "guest";
    setJoinedRoleByCase(loadJoinedRolesFromStorage(roleScopeId));
  }, [authUser?.id]);

  const activeCustomCase = useMemo<CustomCaseRecord | null>(
    () => (selectedPreset ? customCaseMap.get(selectedPreset.id) ?? null : null),
    [customCaseMap, selectedPreset]
  );

  const activeDemoState = useMemo<PersistedCaseState | null>(
    () =>
      selectedPreset && isBuiltInDemoCaseId(selectedPreset.id)
        ? demoCaseStates[selectedPreset.id] ?? null
        : null,
    [demoCaseStates, selectedPreset]
  );

  const activeVerifiedDocs = useMemo<VerifiedDocsSnapshot | null>(
    () => activeCustomCase?.verifiedDocs ?? activeDemoState?.verifiedDocs ?? null,
    [activeCustomCase?.verifiedDocs, activeDemoState?.verifiedDocs]
  );

  const activeClarificationState = useMemo<ClarificationState | null>(
    () => activeCustomCase?.clarificationState ?? activeDemoState?.clarificationState ?? null,
    [activeCustomCase?.clarificationState, activeDemoState?.clarificationState]
  );

  const soldCasesMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const [cid, ts] of Object.entries(soldDealsByCase)) {
      if (ts) map.set(cid, ts);
    }
    for (const [cid, state] of Object.entries(demoCaseStates)) {
      if (state.dealStatus === "SOLD") {
        map.set(cid, state.soldAt || state.updatedAt);
      }
    }
    for (const record of customCases) {
      if (record.dealStatus === "SOLD") {
        map.set(record.id, record.soldAt || record.createdAt);
      }
    }
    return map;
  }, [customCases, demoCaseStates, soldDealsByCase]);

  const activeCaseSoldAt = useMemo<string | null>(() => {
    if (!selectedPreset) return null;
    if (activeCustomCase?.dealStatus === "SOLD") {
      return activeCustomCase.soldAt || activeCustomCase.createdAt;
    }
    if (activeDemoState?.dealStatus === "SOLD") {
      return activeDemoState.soldAt || activeDemoState.updatedAt;
    }
    return soldCasesMap.get(selectedPreset.id) ?? null;
  }, [activeCustomCase, activeDemoState, selectedPreset, soldCasesMap]);

  const isActiveCaseSold = Boolean(activeCaseSoldAt);

  const activeCaseReceipts = useMemo<OfficialReceiptRecord[]>(() => {
    if (!selectedPreset) return [];
    const byId = new Map<string, OfficialReceiptRecord>();
    if (activeCustomCase?.caseReceipts) {
      for (const item of activeCustomCase.caseReceipts) {
        byId.set(item.receiptId, item);
      }
    }
    if (activeDemoState?.caseReceipts) {
      for (const item of activeDemoState.caseReceipts) {
        byId.set(item.receiptId, item);
      }
    }
    for (const item of Object.values(officialReceiptsById)) {
      if (item.caseId === selectedPreset.id) {
        byId.set(item.receiptId, item);
      }
    }
    if (escrowOfficialReceipt && escrowOfficialReceipt.caseId === selectedPreset.id) {
      byId.set(escrowOfficialReceipt.receiptId, escrowOfficialReceipt);
    }
    if (payoutOfficialReceipt && payoutOfficialReceipt.caseId === selectedPreset.id) {
      byId.set(payoutOfficialReceipt.receiptId, payoutOfficialReceipt);
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [
    activeCustomCase?.caseReceipts,
    activeDemoState?.caseReceipts,
    escrowOfficialReceipt,
    officialReceiptsById,
    payoutOfficialReceipt,
    selectedPreset,
  ]);

  const loggedInDisplayName = useMemo(
    () => resolveUserDisplayName(authUser),
    [authUser]
  );

  const activeDealRole = useMemo<ActiveDealRole>(() => {
    const joinedOverride = selectedPreset ? joinedRoleByCase[selectedPreset.id] ?? null : null;
    return resolveActiveDealRole(activeCustomCase, authUser?.id ?? null, joinedOverride);
  }, [activeCustomCase, authUser?.id, joinedRoleByCase, selectedPreset]);

  const isSellerRole = activeDealRole === "seller";

  const activePartyReadiness = useMemo(
    () =>
      evaluateDealPartyReadiness(activeCustomCase, {
        isCustomCase: Boolean(activeCustomCase),
      }),
    [activeCustomCase]
  );
  const hasBothParties = activePartyReadiness.hasBothParties;
  const canAssignPartyEmail = Boolean(
    activeCustomCase &&
      authUser &&
      !isActiveCaseSold &&
      (activeCustomCase.userId === authUser.id || activeDealRole === "broker")
  );
  const activeDirectPaymentStatus: DirectPaymentStatus =
    (activeCustomCase
      ? activeCustomCase.directPaymentStatus
      : activeDemoState?.directPaymentStatus) ?? "READY";
  const activeDirectPaymentClaim: DirectPaymentClaim | null =
    (activeCustomCase
      ? activeCustomCase.directPaymentClaim
      : activeDemoState?.directPaymentClaim) ?? null;
  const isPendingDirectSellerConfirm =
    !isActiveCaseSold && activeDirectPaymentStatus === "PENDING_SELLER_CONFIRMATION";

  // Hard clamp: Seller can NEVER access Step 4 ("payment") unless confirming a pending direct payment
  useEffect(() => {
    if (isSellerRole && dealStep === "payment" && !isPendingDirectSellerConfirm) {
      setDealStep("whatsapp");
    }
  }, [dealStep, isPendingDirectSellerConfirm, isSellerRole]);

  // Fetch immutable per-case audit logs whenever a case is opened
  useEffect(() => {
    if (!selectedCaseId) {
      setCaseLogs([]);
      setShowCaseLogs(false);
      return;
    }

    const seeded = getSeededCaseLogs(selectedCaseId);
    const local = loadLocalCaseLogs(selectedCaseId);
    setCaseLogs(mergeAndSortCaseLogs(local, seeded));

    const controller = new AbortController();
    const headers: HeadersInit = {};
    if (authUser?.accessToken) {
      headers.Authorization = `Bearer ${authUser.accessToken}`;
    }
    const userParam = authUser?.id ? `&userId=${encodeURIComponent(authUser.id)}` : "";
    setLoadingCaseLogs(true);
    fetch(`/api/case-logs?caseId=${encodeURIComponent(selectedCaseId)}${userParam}`, {
      headers,
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((data) => {
        if (controller.signal.aborted || !data?.ok || !Array.isArray(data.logs)) return;
        setCaseLogs(mergeAndSortCaseLogs(data.logs as CaseAuditLogEntry[], local, seeded));
      })
      .catch(() => {
        // Seeded + local logs remain visible offline
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingCaseLogs(false);
        }
      });

    return () => controller.abort();
  }, [authUser?.accessToken, authUser?.id, selectedCaseId]);

  const sellerReadOnly = useMemo<boolean>(() => {
    if (!activeCustomCase) return isSellerRole;
    return isSellerRole && !activeCustomCase.sellerCanEdit;
  }, [activeCustomCase, isSellerRole]);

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

  const persistCaseProgress = useCallback(
    (patch: {
      caseId: string;
      verifiedDocs?: VerifiedDocsSnapshot;
      uploadedArtifacts?: IncomingArtifact[];
      uploadedFiles?: UploadedDocumentMeta[];
      clarificationState?: ClarificationState | null;
      updatedAnalysis?: DealAnalysisResult | null;
      dealStatus?: "ACTIVE" | "SOLD";
      soldAt?: string | null;
      escrowStatus?: EscrowPaymentStatus;
      escrowLockedAmount?: number;
      caseReceipts?: OfficialReceiptRecord[];
    }) => {
      const { caseId } = patch;
      if (!caseId) return;

      const patchHeaders: HeadersInit = { "Content-Type": "application/json" };
      if (authUser?.accessToken) {
        patchHeaders.Authorization = `Bearer ${authUser.accessToken}`;
      }

      if (isBuiltInDemoCaseId(caseId)) {
        const currentState =
          demoCaseStates[caseId] ?? loadPersistedCaseStateFromStorage(caseId);
        const merged = mergePersistedCaseStates(currentState, {
          caseId,
          verifiedDocs: patch.verifiedDocs,
          uploadedArtifacts: patch.uploadedArtifacts,
          uploadedFiles: patch.uploadedFiles,
          clarificationState: patch.clarificationState ?? undefined,
          updatedAnalysis: patch.updatedAnalysis ?? undefined,
          dealStatus: patch.dealStatus,
          soldAt: patch.soldAt ?? undefined,
          escrowStatus: patch.escrowStatus,
          escrowLockedAmount: patch.escrowLockedAmount,
          caseReceipts: patch.caseReceipts,
        });
        setDemoCaseStates((prev) => ({ ...prev, [caseId]: merged }));
        savePersistedCaseStateToStorage(merged);

        void fetch("/api/cases", {
          method: "PATCH",
          headers: patchHeaders,
          body: JSON.stringify({
            id: caseId,
            verifiedDocs: merged.verifiedDocs,
            uploadedArtifacts: merged.uploadedArtifacts,
            clarificationState: merged.clarificationState,
            updatedAnalysis: merged.updatedAnalysis,
            dealStatus: merged.dealStatus,
            soldAt: merged.soldAt,
            ...(merged.escrowStatus ? { escrowStatus: merged.escrowStatus } : {}),
            ...(merged.escrowLockedAmount !== undefined
              ? { escrowLockedAmount: merged.escrowLockedAmount }
              : {}),
            caseReceipts: merged.caseReceipts,
          }),
        }).catch(() => {
          // Local persisted demo state already saved cleanly
        });
        return;
      }

      const customRec = customCaseMap.get(caseId);
      if (!customRec) return;

      const mergedUploaded = mergeArtifactsById(
        customRec.uploadedArtifacts,
        patch.uploadedArtifacts
      ).slice(-16);
      const mergedFiles = mergeUploadedDocuments(
        customRec.uploadedFiles,
        patch.uploadedFiles
      );
      const nextVerified = patch.verifiedDocs ?? customRec.verifiedDocs;
      const nextClarification =
        patch.clarificationState !== undefined
          ? patch.clarificationState ?? undefined
          : customRec.clarificationState;
      const nextAnalysis = patch.updatedAnalysis ?? customRec.analysisJson;
      const nextReceipts = patch.caseReceipts
        ? [
            ...(customRec.caseReceipts || []).filter(
              (existing) =>
                !patch.caseReceipts!.some((inc) => inc.receiptId === existing.receiptId)
            ),
            ...patch.caseReceipts,
          ]
        : customRec.caseReceipts;
      const nextDealStatus =
        patch.dealStatus === "SOLD" || customRec.dealStatus === "SOLD"
          ? "SOLD"
          : customRec.dealStatus;
      const nextSoldAt =
        nextDealStatus === "SOLD"
          ? customRec.soldAt || patch.soldAt || new Date().toISOString()
          : customRec.soldAt;
      const nextEscrowStatus = patch.escrowStatus ?? customRec.escrowStatus;
      const nextEscrowLockedAmount =
        patch.escrowLockedAmount !== undefined
          ? patch.escrowLockedAmount
          : customRec.escrowLockedAmount;
      const loanCleared = Boolean(
        nextVerified?.nocVerified ||
          nextAnalysis?.extracted_records.hypothecation.form_35_noc_verified ||
          customRec.loanCleared
      );

      const locallyUpdated: CustomCaseRecord = {
        ...customRec,
        loanCleared,
        ...(nextVerified ? { verifiedDocs: nextVerified } : {}),
        ...(nextClarification ? { clarificationState: nextClarification } : {}),
        ...(nextAnalysis ? { analysisJson: nextAnalysis } : {}),
        ...(mergedUploaded.length > 0 ? { uploadedArtifacts: mergedUploaded } : {}),
        ...(mergedFiles.length > 0 ? { uploadedFiles: mergedFiles } : {}),
        ...(nextDealStatus ? { dealStatus: nextDealStatus } : {}),
        ...(nextSoldAt ? { soldAt: nextSoldAt } : {}),
        ...(nextEscrowStatus ? { escrowStatus: nextEscrowStatus } : {}),
        ...(nextEscrowLockedAmount !== undefined
          ? { escrowLockedAmount: nextEscrowLockedAmount }
          : {}),
        ...(nextReceipts ? { caseReceipts: nextReceipts } : {}),
      };

      setCustomCases((prev) =>
        prev.map((item) => (item.id === locallyUpdated.id ? locallyUpdated : item))
      );
      upsertCaseInLocalStorage(locallyUpdated);
      savePersistedCaseStateToStorage(
        {
          caseId: locallyUpdated.id,
          verifiedDocs: locallyUpdated.verifiedDocs,
          uploadedArtifacts: locallyUpdated.uploadedArtifacts,
          uploadedFiles: locallyUpdated.uploadedFiles,
          clarificationState: locallyUpdated.clarificationState,
          updatedAnalysis: locallyUpdated.analysisJson,
          dealStatus: locallyUpdated.dealStatus,
          soldAt: locallyUpdated.soldAt,
          ...(locallyUpdated.escrowStatus ? { escrowStatus: locallyUpdated.escrowStatus } : {}),
          ...(locallyUpdated.escrowLockedAmount !== undefined
            ? { escrowLockedAmount: locallyUpdated.escrowLockedAmount }
            : {}),
          caseReceipts: locallyUpdated.caseReceipts,
          updatedAt: new Date().toISOString(),
        },
        locallyUpdated.shareCode
      );

      void fetch("/api/cases", {
        method: "PATCH",
        headers: patchHeaders,
        body: JSON.stringify({
          id: locallyUpdated.id,
          userId: authUser?.id || "",
          shareCode: locallyUpdated.shareCode,
          loanCleared,
          verifiedDocs: locallyUpdated.verifiedDocs,
          clarificationState: locallyUpdated.clarificationState,
          analysisJson: locallyUpdated.analysisJson,
          ...(locallyUpdated.escrowStatus ? { escrowStatus: locallyUpdated.escrowStatus } : {}),
          ...(locallyUpdated.escrowLockedAmount !== undefined
            ? { escrowLockedAmount: locallyUpdated.escrowLockedAmount }
            : {}),
          uploadedArtifacts: locallyUpdated.uploadedArtifacts,
          dealStatus: locallyUpdated.dealStatus,
          soldAt: locallyUpdated.soldAt,
          caseReceipts: locallyUpdated.caseReceipts,
        }),
      })
        .then((r) => r.json())
        .then((patchData) => {
          if (patchData?.ok && patchData.case) {
            const parsed = parseCustomCaseRecord(patchData.case);
            if (parsed) {
              setCustomCases((prev) =>
                prev.map((item) => (item.id === parsed.id ? parsed : item))
              );
              upsertCaseInLocalStorage(parsed);
            }
          }
        })
        .catch(() => {
          // Local custom case state already saved cleanly
        });
    },
    [authUser?.accessToken, authUser?.id, customCaseMap, demoCaseStates]
  );

  const runPipeline = useCallback(
    async (
      preset: DemoCasePreset,
      options?: {
        overrideMsg?: string;
        preserveUploads?: boolean;
        clarificationReply?: ClarificationReply;
        silent?: boolean;
        customCaseRecord?: CustomCaseRecord;
        persistedState?: PersistedCaseState | null;
        bypassCache?: boolean;
      }
    ) => {
      activeRequestRef.current?.abort();
      const controller = new AbortController();
      activeRequestRef.current = controller;

      const customRecord = options?.customCaseRecord ?? customCaseMap.get(preset.id);
      const effectiveClarification =
        customRecord?.clarificationState ?? options?.persistedState?.clarificationState ?? null;
      const cacheArtifacts = mergeArtifactsById(
        preset.artifacts,
        customRecord?.uploadedArtifacts,
        options?.persistedState?.uploadedArtifacts
      );
      const canUseAnalyzeCache =
        !options?.overrideMsg && !options?.clarificationReply && !options?.bypassCache;
      const analyzeCacheKey = canUseAnalyzeCache
        ? buildAnalyzeCacheKey({
            caseId: preset.id,
            artifacts: cacheArtifacts,
            dealPrice:
              customRecord?.agreedPriceInr ??
              preset.expectedResult.extracted_records.agreed_price_inr,
            tokenAmount:
              customRecord?.tokenPaidInr ??
              preset.expectedResult.extracted_records.token_paid_upi_inr,
            challanAmount: preset.expectedResult.extracted_records.pending_echallans.reduce(
              (sum, ch) => sum + ch.amount_inr,
              0
            ),
            clarificationFlag: effectiveClarification?.clarificationResolved
              ? effectiveClarification.selectedChallanSplit
              : undefined,
          })
        : "";

      if (analyzeCacheKey) {
        const cached = getCachedAnalyzeResult(analyzeCacheKey);
        if (cached) {
          serverClarificationRef.current = cached.clarificationState;
          setAnalysis(cached.result);
          setDealStateToken(cached.dealStateToken);
          if (cached.aiTrace.length > 0) {
            setAiTrace(cached.aiTrace);
          }
          if (cached.sieMode) {
            setSieMode(cached.sieMode);
          }
          if (!options?.silent) {
            setWhatsappReceipt(null);
            setPayoutReceipt(null);
            setLoading(false);
          }
          return cached.result;
        }
      }

      if (!options?.silent) {
        setLoading(true);
        setDealStateToken(null);
        setWhatsappReceipt(null);
        setPayoutReceipt(null);
      }

      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers,
          body: JSON.stringify({
            caseId: preset.id,
            customMessage: options?.overrideMsg,
            preserveUploads: Boolean(options?.preserveUploads),
            clarificationReply: options?.clarificationReply,
            userId: authUser?.id,
            ...(customRecord ? { customCase: customRecord } : {}),
            ...(options?.persistedState ? { persistedState: options.persistedState } : {}),
          }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return null;

        if (!res.ok || !data.ok || !data.result) {
          if (!options?.silent) {
            toast.error(
              dict.toasts.dealCheckFailedTitle,
              data.error || dict.errors.analyzeFailed
            );
          }
          return null;
        }
        const resolved = data.result as DealAnalysisResult;
        const resolvedClarification =
          data.clarificationState && typeof data.clarificationState === "object"
            ? (data.clarificationState as ClarificationState)
            : null;
        const resolvedToken =
          typeof data.dealStateToken === "string" ? data.dealStateToken : null;
        const resolvedTrace = Array.isArray(data.ai_trace)
          ? (data.ai_trace as SieAiTraceStep[])
          : [];
        const resolvedSieMode =
          data.sieMode === "live" || data.sieMode === "fallback" ? data.sieMode : null;

        serverClarificationRef.current = resolvedClarification;
        setAnalysis(resolved);
        setDealStateToken(resolvedToken);
        if (resolvedTrace.length > 0) {
          setAiTrace(resolvedTrace);
        }
        if (resolvedSieMode) {
          setSieMode(resolvedSieMode);
        }
        if (analyzeCacheKey) {
          setCachedAnalyzeResult(analyzeCacheKey, {
            result: resolved,
            dealStateToken: resolvedToken,
            aiTrace: resolvedTrace,
            sieMode: resolvedSieMode,
            clarificationState: resolvedClarification,
          });
        }
        if (options?.clarificationReply) {
          toast.success(
            dict.toasts.clarificationSavedTitle,
            `${dict.finalPayableLabel}: ${formatInr(
              resolved.escrow_calculation.net_payable_on_clearance_inr
            )}`
          );
        }
        return resolved;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return null;
        }
        if (!options?.silent) {
          toast.error(dict.toasts.dealCheckFailedTitle, dict.errors.analyzeNetwork);
        }
        return null;
      } finally {
        if (!controller.signal.aborted && !options?.silent) {
          setLoading(false);
        }
      }
    },
    [
      authUser?.accessToken,
      authUser?.id,
      customCaseMap,
      dict.errors.analyzeFailed,
      dict.errors.analyzeNetwork,
      dict.finalPayableLabel,
      dict.toasts.clarificationSavedTitle,
      dict.toasts.dealCheckFailedTitle,
      toast,
    ]
  );

  const appendCaseLog = useCallback(
    async (
      input: Omit<CreateCaseLogInput, "role" | "actorEmail" | "actorName"> & {
        role?: ActiveDealRole;
      }
    ) => {
      const role: ActiveDealRole = input.role ?? activeDealRole;
      const actorEmail = authUser?.email || "judge@gaadiclear.in";
      const actorName = authUser?.fullName
        ? authUser.fullName
        : authUser?.isDemoJudge
        ? `Demo Judge (${role === "seller" ? "Seller" : role === "buyer" ? "Buyer" : "Broker"})`
        : authUser?.email
        ? authUser.email.split("@")[0]
        : role === "seller"
        ? "Seller"
        : role === "buyer"
        ? "Buyer"
        : "Broker";

      const fullInput: CreateCaseLogInput = {
        ...input,
        role,
        actorEmail,
        actorName,
      };
      const evaluated = evaluateCaseLogVerdict(fullInput);
      const fallbackEntry: CaseAuditLogEntry = {
        id: `log-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        caseId: input.caseId,
        createdAt: new Date().toISOString(),
        role,
        actorEmail,
        actorName,
        action: input.action,
        details: input.details,
        verdict: evaluated.verdict,
        verdictReason: evaluated.verdictReason,
      };

      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/case-logs", {
          method: "POST",
          headers,
          body: JSON.stringify({
            ...fullInput,
            userId: authUser?.id,
          }),
        });
        const data = await res.json();
        const saved: CaseAuditLogEntry =
          res.ok && data?.ok && data.log ? (data.log as CaseAuditLogEntry) : fallbackEntry;
        appendLocalCaseLog(saved);
        if (selectedCaseId === saved.caseId) {
          setCaseLogs((prev) => mergeAndSortCaseLogs([saved], prev));
        }
      } catch {
        appendLocalCaseLog(fallbackEntry);
        if (selectedCaseId === fallbackEntry.caseId) {
          setCaseLogs((prev) => mergeAndSortCaseLogs([fallbackEntry], prev));
        }
      }
    },
    [activeDealRole, authUser, selectedCaseId]
  );

  const handleSelectCase = useCallback(
    async (
      preset: DemoCasePreset,
      customRecordOverride?: CustomCaseRecord,
      options?: { forceCleanReset?: boolean }
    ): Promise<DealAnalysisResult | null> => {
      const targetRecord = customRecordOverride ?? customCaseMap.get(preset.id);
      const savedDemo =
        !options?.forceCleanReset && isBuiltInDemoCaseId(preset.id)
          ? demoCaseStates[preset.id] ?? loadPersistedCaseStateFromStorage(preset.id)
          : null;

      const hydratedPreset = targetRecord
        ? buildCustomCasePreset(targetRecord)
        : savedDemo
        ? mergePersistedStateIntoPreset(preset, savedDemo)
        : preset;

      const restoredUploads = targetRecord
        ? targetRecord.uploadedArtifacts ?? []
        : savedDemo?.uploadedArtifacts ?? [];
      const restoredFiles = targetRecord
        ? targetRecord.uploadedFiles ?? []
        : savedDemo?.uploadedFiles ?? [];

      const hasSavedProgress = Boolean(
        !options?.forceCleanReset &&
          (restoredUploads.length > 0 ||
            savedDemo?.clarificationState?.clarificationResolved ||
            savedDemo?.verifiedDocs?.rcVerified ||
            savedDemo?.verifiedDocs?.nocVerified ||
            savedDemo?.verifiedDocs?.insuranceVerified ||
            savedDemo?.verifiedDocs?.pucVerified ||
            targetRecord?.clarificationState?.clarificationResolved ||
            targetRecord?.verifiedDocs?.rcVerified ||
            targetRecord?.verifiedDocs?.nocVerified ||
            targetRecord?.verifiedDocs?.insuranceVerified ||
            targetRecord?.verifiedDocs?.pucVerified)
      );

      setSelectedCaseId(hydratedPreset.id);
      saveActiveSessionCase(hydratedPreset.id, targetRecord?.shareCode ?? null);
      setUploadedArtifacts(restoredUploads);
      setUploadedFiles(restoredFiles);
      setPreviewDoc(null);
      setLastSyncedAt(new Date().toISOString());
      const storedEscrowMap = loadEscrowFundingMapFromStorage();
      const restoredEscrowHold = options?.forceCleanReset
        ? null
        : escrowFundingByCase[hydratedPreset.id] ?? storedEscrowMap[hydratedPreset.id] ?? null;
      setEscrowFunding(
        restoredEscrowHold && restoredEscrowHold.escrowStatus !== "REFUNDED_TO_BUYER"
          ? restoredEscrowHold
          : null
      );
      setEscrowOfficialReceipt(null);
      setPayoutOfficialReceipt(null);
      setCustomDraft("");
      setShowRawJson(false);
      setShowCaseLogs(false);
      setDealStep("rto");
      setAnalysis(hydratedPreset.expectedResult);

      const resolved = await runPipeline(hydratedPreset, {
        preserveUploads: hasSavedProgress,
        customCaseRecord: targetRecord,
        persistedState: savedDemo,
        bypassCache: Boolean(options?.forceCleanReset),
      });

      // Cross-device fresh sync for custom cases: pull latest verifiedDocs, uploadedFiles, SOLD status & receipts (signed-in users only)
      if (targetRecord?.shareCode && authUser?.id) {
        const expectedId = targetRecord.id;
        const syncHeaders: HeadersInit = {};
        if (authUser.accessToken) {
          syncHeaders.Authorization = `Bearer ${authUser.accessToken}`;
        }
        void fetch(
          `/api/cases?caseId=${encodeURIComponent(expectedId)}&userId=${encodeURIComponent(
            authUser.id
          )}`,
          { headers: syncHeaders }
        )
          .then((r) => r.json())
          .then((data) => {
            if (!data?.ok || !data.case) return;
            const fresh = parseCustomCaseRecord(data.case);
            if (!fresh || fresh.id !== expectedId) return;
            setCustomCases((prev) =>
              prev.map((item) => (item.id === fresh.id ? fresh : item))
            );
            upsertCaseInLocalStorage(fresh);
            if (fresh.uploadedArtifacts && fresh.uploadedArtifacts.length > 0) {
              setUploadedArtifacts((prev) =>
                mergeArtifactsById(prev, fresh.uploadedArtifacts)
              );
            }
            if (fresh.uploadedFiles && fresh.uploadedFiles.length > 0) {
              setUploadedFiles((prev) => mergeUploadedDocuments(prev, fresh.uploadedFiles));
            }
            setLastSyncedAt(new Date().toISOString());
            if (fresh.dealStatus === "SOLD") {
              const soldTs = fresh.soldAt || fresh.createdAt;
              saveSoldDealToStorage(fresh.id, soldTs);
              setSoldDealsByCase((prev) => ({ ...prev, [fresh.id]: soldTs }));
            }
            if (fresh.caseReceipts && fresh.caseReceipts.length > 0) {
              for (const rcpt of fresh.caseReceipts) {
                saveOfficialReceiptToStorage(rcpt);
              }
              setOfficialReceiptsById((prev) => {
                const next = { ...prev };
                for (const rcpt of fresh.caseReceipts || []) {
                  next[rcpt.receiptId] = rcpt;
                }
                return next;
              });
            }
            const freshPreset = buildCustomCasePreset(fresh);
            setAnalysis(freshPreset.expectedResult);
          })
          .catch(() => {
            // Keep already hydrated local state cleanly
          });
      }

      return resolved;
    },
    [authUser?.accessToken, authUser?.id, customCaseMap, demoCaseStates, joinedRoleByCase, runPipeline]
  );

  // Reload persistence: immediately re-open the last active Deal Room from sessionStorage once authenticated
  useEffect(() => {
    if (!authUser || authLoading || pendingRedirect || sessionRestoredRef.current || selectedCaseId) {
      return;
    }
    const savedSession = loadActiveSessionCase();
    if (!savedSession.caseId) {
      sessionRestoredRef.current = true;
      return;
    }
    const matchedPreset = allPresets.find((item) => item.id === savedSession.caseId);
    if (matchedPreset) {
      sessionRestoredRef.current = true;
      void handleSelectCase(matchedPreset, customCaseMap.get(matchedPreset.id));
    }
  }, [allPresets, authLoading, authUser, customCaseMap, handleSelectCase, pendingRedirect, selectedCaseId]);

  const handleBackToCases = useCallback(() => {
    activeRequestRef.current?.abort();
    setLoading(false);
    setShowRawJson(false);
    setShowCaseLogs(false);
    setPreviewDoc(null);
    setSelectedCaseId(null);
    saveActiveSessionCase(null);
  }, []);

  const handleOpenNewRequest = useCallback(() => {
    if (!authUser) {
      setPendingAuthAction("new");
      setAuthReason("Sign in to start a new deal.");
      setAuthModalOpen(true);
      return;
    }
    setAddModalOpen(true);
  }, [authUser]);

  // Strictly require sign-in before joining any shared deal room via 10-character share code
  const handleOpenJoinModal = useCallback(() => {
    if (!authUser) {
      setPendingAuthAction("join");
      setAuthReason("Sign in to join a deal with its code.");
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
        user.isDemoJudge ? "Demo Buyer/Broker Access Enabled" : "Signed In",
        user.fullName ? `${user.fullName} · ${user.email}` : user.email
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
    clearPendingDealRedirect();
    pendingRedirectConsumedRef.current = false;
    sessionRestoredRef.current = false;
    setPendingRedirect(null);
    setAuthUser(null);
    setCustomCases([]);
    handleBackToCases();
    toast.success("Signed Out", "Sign in to access GaadiClear Deal Rooms.");
  }, [handleBackToCases, toast]);

  const handleTestAllSieModels = useCallback(async () => {
    setTestingSie(true);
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
    async (input: NewCustomCaseInput): Promise<{ ok: boolean; error?: string }> => {
      const startedAt = Date.now();
      const normalizedPlate = normalizeVehiclePlateKey(input.vehicleNumber);
      const localDuplicate = findExistingVehiclePlateMatch(
        normalizedPlate,
        [...loadCustomCasesFromStorage(), ...customCases],
        true
      );
      if (localDuplicate) {
        const dupMsg = buildDuplicateVehicleError(localDuplicate);
        toast.error("Duplicate Vehicle Number", dupMsg);
        return { ok: false, error: dupMsg };
      }

      const enrichedInput: NewCustomCaseInput = {
        ...input,
        userId: authUser?.id,
        userEmail: authUser?.email,
        userName: loggedInDisplayName || input.userName,
      };
      let savedRecord: CustomCaseRecord | null = null;
      let persistedToCloud = false;
      let cloudErrorMessage: string | null = null;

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
          persistedToCloud = data.persisted === "supabase";
        } else if (res.status === 409) {
          const conflictError =
            typeof data?.error === "string" && data.error.trim()
              ? data.error.trim()
              : buildDuplicateVehicleError(normalizedPlate || input.vehicleNumber);
          toast.error("Duplicate Vehicle Number", conflictError);
          return { ok: false, error: conflictError };
        } else if (res.status === 400 || res.status === 401 || res.status === 403) {
          const rejectedError =
            typeof data?.error === "string" && data.error.trim()
              ? data.error.trim()
              : "Could not create deal case. Please check your details.";
          toast.error("Could not create case", rejectedError);
          return { ok: false, error: rejectedError };
        } else if (!res.ok) {
          cloudErrorMessage =
            typeof data?.error === "string" && data.error.trim()
              ? data.error.trim()
              : `Cloud database returned HTTP ${res.status}.`;
        }
      } catch {
        cloudErrorMessage = "Network or database offline.";
      }

      const created = savedRecord ?? createCustomCaseRecord(enrichedInput, customCases);
      if (!created) {
        const errMsg = "Please check the entered vehicle details.";
        toast.error("Could not create case", errMsg);
        return { ok: false, error: errMsg };
      }

      const updated = [
        ...customCases.filter((item) => item.id !== created.id),
        created,
      ];
      setCustomCases(updated);
      upsertCaseInLocalStorage(created);
      savePersistedCaseStateToStorage(
        {
          caseId: created.id,
          verifiedDocs: created.verifiedDocs,
          uploadedArtifacts: created.uploadedArtifacts,
          updatedAnalysis: created.analysisJson,
          updatedAt: new Date().toISOString(),
        },
        created.shareCode
      );
      const roleScopeId = authUser?.id || "guest";
      const creatorEffectiveRole: ActiveDealRole =
        created.creatorRole === "buyer"
          ? "buyer"
          : created.creatorRole === "seller"
          ? "seller"
          : "broker";
      saveJoinedRoleToStorage(created.id, roleScopeId, creatorEffectiveRole);
      setJoinedRoleByCase((prev) => ({ ...prev, [created.id]: creatorEffectiveRole }));

      setActiveTab("deals");
      const newPreset = buildCustomCasePreset(created);
      await handleSelectCase(newPreset, created);

      // Ensure smooth "Creating Deal Room" progressive animation completes cleanly with zero grid flash
      const elapsed = Date.now() - startedAt;
      if (elapsed < 650) {
        await new Promise((resolve) => setTimeout(resolve, 650 - elapsed));
      }

      setAddModalOpen(false);
      void appendCaseLog({
        caseId: created.id,
        role: creatorEffectiveRole,
        action: `Created Deal Case ${created.caseNumber} (${created.vehicleNumber})`,
        details: `${created.carName} · Seller: ${created.sellerName} · Buyer: ${created.buyerName} · Price: ${formatInr(created.agreedPriceInr)} · Token: ${formatInr(created.tokenPaidInr)} · Share Code: ${created.shareCode}`,
      });

      if (persistedToCloud) {
        toast.success(
          `Case ${created.caseNumber} synced to cloud`,
          `Share Code: ${created.shareCode} · Ready to join on any phone or device`
        );
      } else {
        toast.warning(
          `Saved on this device only (Code ${created.shareCode})`,
          cloudErrorMessage
            ? `${cloudErrorMessage} Another phone cannot join this code until cloud sync succeeds.`
            : "Cloud database is not connected in this environment, so another phone cannot join this code yet.",
          9000
        );
      }
      return { ok: true };
    },
    [appendCaseLog, authUser, customCases, handleSelectCase, loggedInDisplayName, toast]
  );

  const handleJoinCase = useCallback(
    async (
      shareCode: string,
      role: JoinRole
    ): Promise<{ ok: boolean; error?: string }> => {
      const cleanCode = normalizeShareCode(shareCode);
      const lowerRole = role.toLowerCase();
      const cleanRole: JoinRole =
        lowerRole === "broker" ? "broker" : lowerRole === "seller" ? "seller" : "buyer";

      if (!authUser?.id) {
        setPendingAuthAction("join");
        setAuthReason("Sign in to join a deal with its code.");
        setJoinModalOpen(false);
        setAuthModalOpen(true);
        return {
          ok: false,
          error: "Please sign in to join a shared deal room.",
        };
      }

      let joined: CustomCaseRecord | null = null;
      let resolvedRole: ActiveDealRole = cleanRole;
      let serverJoinLog: CaseAuditLogEntry | null = null;
      let serverCaseStartedLog: CaseAuditLogEntry | null = null;
      let serverError: string | null = null;
      let hardRejected = false;

      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/cases/join", {
          method: "POST",
          headers,
          body: JSON.stringify({
            shareCode: cleanCode,
            role: cleanRole,
            userId: authUser.id,
            userEmail: authUser.email,
            userName: loggedInDisplayName,
          }),
        });

        const data = await res.json();
        if (res.ok && data?.ok && data.case) {
          joined = parseCustomCaseRecord(data.case);
          const rawJoinedRole = String(data.role ?? data.joinedAs ?? cleanRole).toLowerCase();
          resolvedRole =
            rawJoinedRole === "broker"
              ? "broker"
              : rawJoinedRole === "seller"
              ? "seller"
              : "buyer";
          if (data.joinLog && typeof data.joinLog === "object") {
            serverJoinLog = data.joinLog as CaseAuditLogEntry;
          }
          if (data.caseStartedLog && typeof data.caseStartedLog === "object") {
            serverCaseStartedLog = data.caseStartedLog as CaseAuditLogEntry;
          }
        } else {
          serverError = data?.error || "Deal Share Code not found.";
          if (res.status === 409 || res.status === 401 || res.status === 403) {
            hardRejected = true;
          }
        }
      } catch {
        serverError = "Network error while checking Deal Share Code.";
      }

      // Same-browser localStorage fallback if tested locally without cloud persistence
      if (!joined && !hardRejected) {
        const localMatch =
          loadCustomCasesFromStorage().find(
            (item) => normalizeShareCode(item.shareCode) === cleanCode
          ) ??
          customCases.find((item) => normalizeShareCode(item.shareCode) === cleanCode) ??
          null;
        if (localMatch) {
          const isCreatorLocal = Boolean(localMatch.userId && localMatch.userId === authUser.id);
          if (
            !isCreatorLocal &&
            cleanRole === "broker" &&
            ((localMatch.brokerUserId && localMatch.brokerUserId !== authUser.id) ||
              (localMatch.creatorRole === "broker" &&
                localMatch.userId &&
                localMatch.userId !== authUser.id))
          ) {
            return {
              ok: false,
              error: "This deal's Broker slot is already claimed by another verified user.",
            };
          }
          joined = !isCreatorLocal
            ? {
                ...localMatch,
                brokerUserId:
                  cleanRole === "broker" ? authUser.id : localMatch.brokerUserId ?? null,
                buyerUserId: cleanRole === "buyer" ? authUser.id : localMatch.buyerUserId,
                sellerUserId: cleanRole === "seller" ? authUser.id : localMatch.sellerUserId,
                ...(cleanRole === "broker" && loggedInDisplayName
                  ? { brokerName: loggedInDisplayName }
                  : {}),
                ...(cleanRole === "broker" && authUser.email
                  ? { brokerEmail: authUser.email.toLowerCase() }
                  : {}),
                buyerName:
                  cleanRole === "buyer" && loggedInDisplayName
                    ? loggedInDisplayName
                    : localMatch.buyerName,
                sellerName:
                  cleanRole === "seller" && loggedInDisplayName
                    ? loggedInDisplayName
                    : localMatch.sellerName,
              }
            : localMatch;
          resolvedRole = cleanRole;
        }
      }

      if (!joined) {
        return {
          ok: false,
          error:
            serverError ||
            `No active deal found for share code ${cleanCode}. Double-check the 10-character code.`,
        };
      }

      // Persist strict lowercase role ("broker" | "buyer" | "seller") in state & localStorage
      const roleScopeId = authUser?.id || "guest";
      saveJoinedRoleToStorage(joined.id, roleScopeId, resolvedRole);
      setJoinedRoleByCase((prev) => ({ ...prev, [joined!.id]: resolvedRole }));

      setCustomCases((prev) =>
        [...prev.filter((item) => item.id !== joined!.id), joined!].sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        )
      );
      upsertCaseInLocalStorage(joined);

      // Immediately persist & prepend participant join audit log (+ Case Started log if 2nd party joined)
      if (serverJoinLog) {
        appendLocalCaseLog(serverJoinLog);
        setCaseLogs((prev) => mergeAndSortCaseLogs([serverJoinLog!], prev));
      } else {
        const joinLogInput = buildParticipantJoinedLogInput({
          caseId: joined.id,
          role: resolvedRole,
          actorName: loggedInDisplayName || authUser.email,
          actorEmail: authUser.email,
          shareCode: joined.shareCode,
        });
        void appendCaseLog(joinLogInput);
      }
      if (serverCaseStartedLog) {
        appendLocalCaseLog(serverCaseStartedLog);
        setCaseLogs((prev) => mergeAndSortCaseLogs([serverCaseStartedLog!], prev));
      }

      setActiveTab("deals");
      const preset = buildCustomCasePreset(joined);
      handleSelectCase(preset, joined);

      const roleDisplay =
        resolvedRole === "broker" ? "Broker" : resolvedRole === "seller" ? "Seller" : "Buyer";
      toast.success(
        `Joined Deal ${joined.shareCode}`,
        `Opened as ${roleDisplay} · ${joined.vehicleNumber}`
      );
      return { ok: true };
    },
    [appendCaseLog, authUser, customCases, handleSelectCase, loggedInDisplayName, toast]
  );

  // Automatically open pending shared link (?code=... or ?case=...) right after authentication
  useEffect(() => {
    if (!authUser || authLoading || !pendingRedirect || pendingRedirectConsumedRef.current) {
      return;
    }

    const cleanUrlQuery = () => {
      if (typeof window !== "undefined" && window.location.search) {
        try {
          window.history.replaceState({}, "", window.location.pathname);
        } catch {
          // Ignore history errors in sandboxed iframes
        }
      }
    };

    if (pendingRedirect.code) {
      const targetCode = pendingRedirect.code;
      const targetRole = pendingRedirect.role ?? "buyer";
      pendingRedirectConsumedRef.current = true;
      sessionRestoredRef.current = true;
      clearPendingDealRedirect();
      setPendingRedirect(null);
      cleanUrlQuery();
      void handleJoinCase(targetCode, targetRole).then((result) => {
        if (!result.ok && result.error) {
          toast.error("Could not open shared deal", result.error);
        }
      });
      return;
    }

    if (pendingRedirect.caseId) {
      const matchedPreset = allPresets.find((item) => item.id === pendingRedirect.caseId);
      if (matchedPreset) {
        pendingRedirectConsumedRef.current = true;
        sessionRestoredRef.current = true;
        clearPendingDealRedirect();
        setPendingRedirect(null);
        cleanUrlQuery();
        setActiveTab("deals");
        void handleSelectCase(matchedPreset, customCaseMap.get(matchedPreset.id));
      }
    }
  }, [
    allPresets,
    authLoading,
    authUser,
    customCaseMap,
    handleJoinCase,
    handleSelectCase,
    pendingRedirect,
    toast,
  ]);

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
        const permLabel =
          field === "buyerCanEdit"
            ? `Buyer Can Edit Terms: ${nextValue ? "ON" : "OFF"}`
            : `Seller Can Edit Terms: ${nextValue ? "ON" : "OFF"}`;
        void appendCaseLog({
          caseId: updatedRecord.id,
          action: "Deal Permission Changed",
          details: permLabel,
          dealTermsChanged: true,
        });
        toast.success("Deal permissions updated", permLabel);
      } catch {
        toast.error("Permission update failed", "Network error while saving permissions.");
      } finally {
        setSavingDealAccess(false);
      }
    },
    [activeCustomCase, appendCaseLog, authUser, toast]
  );

  const handleUpdateDealTerms = useCallback(
    async (patch: {
      agreedPriceInr: number;
      tokenPaidInr: number;
      sellerNote: string;
      sellerEmail?: string;
      buyerEmail?: string;
      brokerEmail?: string;
    }) => {
      if (!activeCustomCase || !authUser) return;
      const oldPrice = activeCustomCase.agreedPriceInr;
      const oldToken = activeCustomCase.tokenPaidInr;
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
            ...(authUser.email ? { userEmail: authUser.email } : {}),
            ...(loggedInDisplayName ? { userName: loggedInDisplayName } : {}),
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
        if (data.caseStartedLog && typeof data.caseStartedLog === "object") {
          const startedLog = data.caseStartedLog as CaseAuditLogEntry;
          appendLocalCaseLog(startedLog);
          setCaseLogs((prev) => mergeAndSortCaseLogs([startedLog], prev));
        }
        const changes: string[] = [];
        if (oldPrice !== updatedRecord.agreedPriceInr) {
          changes.push(`Price changed: ${formatInr(oldPrice)} → ${formatInr(updatedRecord.agreedPriceInr)}`);
        }
        if (oldToken !== updatedRecord.tokenPaidInr) {
          changes.push(`Token changed: ${formatInr(oldToken)} → ${formatInr(updatedRecord.tokenPaidInr)}`);
        }
        if (changes.length === 0) {
          changes.push(`Deal note updated: "${updatedRecord.sellerNote || "Cleared"}"`);
        }
        void appendCaseLog({
          caseId: updatedRecord.id,
          action: "Deal Terms Updated",
          details: changes.join(" · "),
          dealTermsChanged: true,
        });
        invalidateAnalyzeCacheForCase(updatedRecord.id);
        const updatedPreset = buildCustomCasePreset(updatedRecord);
        runPipeline(updatedPreset, {
          preserveUploads: uploadedArtifacts.length > 0,
          customCaseRecord: updatedRecord,
          bypassCache: true,
        });
        toast.success("Deal terms updated", `Agreed price: ${formatInr(updatedRecord.agreedPriceInr)}`);
      } catch {
        toast.error("Terms update failed", "Network error while updating deal terms.");
      } finally {
        setSavingDealAccess(false);
      }
    },
    [activeCustomCase, appendCaseLog, authUser, loggedInDisplayName, runPipeline, toast, uploadedArtifacts.length]
  );

  const handleAssignPartyEmail = useCallback(
    async (role: "buyer" | "seller", rawEmail: string): Promise<boolean> => {
      if (!activeCustomCase || !authUser) return false;
      const email = rawEmail.trim().toLowerCase();
      if (!email) return false;
      setAssigningPartyEmail(true);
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
            ...(authUser.email ? { userEmail: authUser.email } : {}),
            ...(loggedInDisplayName ? { userName: loggedInDisplayName } : {}),
            ...(role === "seller" ? { sellerEmail: email } : { buyerEmail: email }),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.case) {
          toast.error(
            "Active User Email Required",
            data?.error || "Only active registered GaadiClear users can be assigned."
          );
          return false;
        }
        const updatedRecord = parseCustomCaseRecord(data.case);
        if (!updatedRecord) return false;
        setCustomCases((prev) =>
          prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
        );
        upsertCaseInLocalStorage(updatedRecord);
        if (data.caseStartedLog && typeof data.caseStartedLog === "object") {
          const startedLog = data.caseStartedLog as CaseAuditLogEntry;
          appendLocalCaseLog(startedLog);
          setCaseLogs((prev) => mergeAndSortCaseLogs([startedLog], prev));
        }
        invalidateAnalyzeCacheForCase(updatedRecord.id);
        const nowReady = evaluateDealPartyReadiness(updatedRecord, {
          isCustomCase: true,
        }).hasBothParties;
        toast.success(
          nowReady ? "Case Started · Deal Room Unlocked" : `${role === "seller" ? "Seller" : "Buyer"} Assigned`,
          nowReady
            ? "Both Buyer and Seller are present. Checks, uploads, and payments are now unlocked."
            : `${email} verified and added to this Deal Room.`
        );
        return true;
      } catch {
        toast.error("Could not assign user", "Network error while verifying active user email.");
        return false;
      } finally {
        setAssigningPartyEmail(false);
      }
    },
    [activeCustomCase, authUser, loggedInDisplayName, toast]
  );

  const handleDirectPayAction = useCallback(
    async (action: "INITIATE" | "SELLER_CONFIRM" | "SELLER_REJECT") => {
      if (!selectedPreset) return;
      setDirectPaySubmitting(true);
      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/direct-pay", {
          method: "POST",
          headers,
          body: JSON.stringify({
            caseId: selectedPreset.id,
            dealId: analysis.deal_id,
            action,
            actorRole: activeDealRole,
            ...(authUser?.id ? { userId: authUser.id } : {}),
            ...(authUser?.email ? { userEmail: authUser.email } : {}),
            ...(loggedInDisplayName ? { userName: loggedInDisplayName } : {}),
            ...(dealStateToken ? { dealStateToken } : {}),
            ...(activeCustomCase ? { customCase: activeCustomCase } : {}),
            ...(activeDemoState ? { persistedState: activeDemoState } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          toast.error(
            "Direct Payment Action Blocked",
            data?.error || "Could not complete direct payment confirmation."
          );
          return;
        }

        if (data.log && typeof data.log === "object") {
          const serverLog = data.log as CaseAuditLogEntry;
          appendLocalCaseLog(serverLog);
          setCaseLogs((prev) => mergeAndSortCaseLogs([serverLog], prev));
        }

        if (data.case && isCustomCaseId(selectedPreset.id)) {
          const parsedCase = parseCustomCaseRecord(data.case);
          if (parsedCase) {
            setCustomCases((prev) =>
              prev.map((item) => (item.id === parsedCase.id ? parsedCase : item))
            );
            upsertCaseInLocalStorage(parsedCase);
          }
        } else if (isBuiltInDemoCaseId(selectedPreset.id)) {
          const nextStatus = data.directPaymentStatus as DirectPaymentStatus;
          const nextClaim = (data.directPaymentClaim ?? null) as DirectPaymentClaim | null;
          setDemoCaseStates((prev) => {
            const merged = mergePersistedCaseStates(prev[selectedPreset.id], {
              caseId: selectedPreset.id,
              directPaymentStatus: nextStatus,
              directPaymentClaim: nextClaim,
              ...(data.dealStatus === "SOLD"
                ? {
                    dealStatus: "SOLD" as const,
                    soldAt: (data.soldAt as string) || new Date().toISOString(),
                    escrowStatus: "RELEASED_TO_SELLER" as EscrowPaymentStatus,
                  }
                : {}),
              ...(data.officialReceipt
                ? { caseReceipts: [data.officialReceipt as OfficialReceiptRecord] }
                : {}),
            });
            savePersistedCaseStateToStorage(merged);
            return { ...prev, [selectedPreset.id]: merged };
          });
        }

        if (action === "INITIATE") {
          const sellerLabel =
            (typeof data.sellerName === "string" && data.sellerName.trim()) ||
            getCasePartySummary(selectedPreset, customCaseMap).sellerName ||
            "Seller";
          const amountInr =
            typeof data.netPayable === "number"
              ? data.netPayable
              : analysis.escrow_calculation.net_payable_on_clearance_inr;
          toast.success(
            "Waiting for Seller Confirmation",
            buildDirectPayWaitingBannerText(sellerLabel, amountInr)
          );
          return;
        }

        if (action === "SELLER_REJECT") {
          toast.warning(
            "Direct Payment Marked Not Received",
            "Payment status has been reset to READY and logged in Activity."
          );
          if (isSellerRole && dealStep === "payment") {
            setDealStep("whatsapp");
          }
          return;
        }

        // SELLER_CONFIRM -> SOLD + Official Receipt
        const soldTs =
          typeof data.soldAt === "string" ? data.soldAt : new Date().toISOString();
        saveSoldDealToStorage(selectedPreset.id, soldTs);
        setSoldDealsByCase((prev) => ({ ...prev, [selectedPreset.id]: soldTs }));

        if (data.receipt) {
          setPayoutReceipt(data.receipt as ClientAuditReceipt);
        }
        if (data.officialReceipt) {
          const official = data.officialReceipt as OfficialReceiptRecord;
          saveOfficialReceiptToStorage(official);
          setOfficialReceiptsById((prev) => ({ ...prev, [official.receiptId]: official }));
          setPayoutOfficialReceipt(official);
          setActiveOfficialReceipt(official);
        }
        toast.success(
          "Payment Confirmed · Vehicle Marked SOLD",
          "Official Receipt generated and available in the Receipt tab."
        );
        if (isSellerRole) {
          setDealStep("receipt");
        }
      } catch {
        toast.error(
          "Direct Payment Request Failed",
          "Network error while syncing direct payment confirmation."
        );
      } finally {
        setDirectPaySubmitting(false);
      }
    },
    [
      activeCustomCase,
      activeDealRole,
      activeDemoState,
      customCaseMap,
      analysis.deal_id,
      analysis.escrow_calculation.net_payable_on_clearance_inr,
      authUser?.accessToken,
      authUser?.email,
      authUser?.id,
      dealStateToken,
      dealStep,
      isSellerRole,
      loggedInDisplayName,
      selectedPreset,
      toast,
    ]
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

  const handleResetDemo = useCallback(async () => {
    setResettingDemo(true);
    try {
      clearAllDemoCaseStatesFromStorage();
      clearAllAnalyzeCache();
      setDemoCaseStates({});
      setSoldDealsByCase((prev) => {
        const next = { ...prev };
        for (const id of BUILTIN_DEMO_CASE_IDS) {
          delete next[id];
        }
        try {
          window.localStorage.setItem(SOLD_DEALS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error safely
        }
        return next;
      });
      setEscrowFundingByCase((prev) => {
        const next = { ...prev };
        for (const id of BUILTIN_DEMO_CASE_IDS) {
          delete next[id];
        }
        try {
          window.localStorage.setItem(ESCROW_HOLD_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error safely
        }
        return next;
      });
      autoReleaseTriggeredRef.current.clear();

      try {
        await fetch("/api/cases", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resetAllDemo: true }),
        });
      } catch {
        // Local demo reset already completed cleanly
      }

      if (selectedCaseId && isBuiltInDemoCaseId(selectedCaseId)) {
        const cleanPreset = ALL_PRESETS.find((p) => p.id === selectedCaseId);
        if (cleanPreset) {
          await handleSelectCase(cleanPreset, undefined, { forceCleanReset: true });
        }
      }

      toast.success(
        "Demo cases reset",
        "Cases 1–5 restored to their clean initial scenarios."
      );
    } finally {
      setResettingDemo(false);
    }
  }, [handleSelectCase, selectedCaseId, toast]);

  const handleTestCustomMessage = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedPreset || !customDraft.trim()) return;
      const draftText = customDraft.trim();
      const analyzed = await runPipeline(selectedPreset, {
        overrideMsg: draftText,
        preserveUploads: true,
        persistedState: activeDemoState,
      });
      if (!analyzed) return;
      const wasBlocked =
        !analyzed.outgoing_message.guardrail_passed ||
        Boolean(analyzed.outgoing_message.blocked_original_draft);
      void appendCaseLog({
        caseId: selectedPreset.id,
        action: wasBlocked
          ? "WhatsApp Draft Blocked & Rewritten by Qwen3Guard"
          : "WhatsApp Message Safety Checked",
        details: wasBlocked
          ? `Draft flagged by Qwen/Qwen3Guard-Gen-4B: "${draftText.slice(0, 120)}"`
          : `Verified safe draft: "${draftText.slice(0, 120)}"`,
        guardrailBlocked: wasBlocked,
      });
    },
    [activeDemoState, appendCaseLog, customDraft, runPipeline, selectedPreset]
  );

  const handleClarificationSubmit = useCallback(
    async (reply: ClarificationReply) => {
      if (!selectedPreset) return;
      const resolved = await runPipeline(selectedPreset, {
        preserveUploads: true,
        clarificationReply: reply,
        persistedState: activeDemoState,
      });
      if (!resolved) return;

      const nextClarification: ClarificationState = serverClarificationRef.current ?? {
        clarificationResolved: true,
        upiConfirmed: Boolean(reply.confirmThirdPartySender),
        selectedChallanSplit: reply.challanSplit,
        confirmedAt: new Date().toISOString(),
      };

      invalidateAnalyzeCacheForCase(selectedPreset.id);
      persistCaseProgress({
        caseId: selectedPreset.id,
        clarificationState: nextClarification,
        updatedAnalysis: resolved,
      });

      void appendCaseLog({
        caseId: selectedPreset.id,
        action: "Confirmed UPI & Fine Split Clarification",
        details: `Confirmed Buyer UPI sender & challan deduction split (${reply.challanSplit}) · Recalculated Balance: ${formatInr(
          resolved.escrow_calculation.net_payable_on_clearance_inr
        )}.`,
      });
    },
    [activeDemoState, appendCaseLog, persistCaseProgress, runPipeline, selectedPreset]
  );

  const submitUploadForm = useCallback(
    async (formData: FormData, categoryHint: UploadDocumentCategory | null = null) => {
      activeRequestRef.current?.abort();
      setLoading(false);
      setUploading(true);
      setUploadingCategory(categoryHint);
      setWhatsappReceipt(null);
      setPayoutReceipt(null);
      const wasLoanBlockedBefore =
        analysis.extracted_records.hypothecation.active_on_rc &&
        !analysis.extracted_records.hypothecation.form_35_noc_verified;
      try {
        const headers: HeadersInit = {};
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        if (authUser?.id && !formData.has("userId")) {
          formData.append("userId", authUser.id);
        }
        if (activeDemoState && !formData.has("persistedState")) {
          formData.append("persistedState", JSON.stringify(activeDemoState));
        }
        const res = await fetch("/api/upload", {
          method: "POST",
          headers,
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          if (data?.fraudLog) {
            const fraudEntry = data.fraudLog as CaseAuditLogEntry;
            appendLocalCaseLog(fraudEntry);
            if (selectedPreset?.id === fraudEntry.caseId) {
              setCaseLogs((prev) => mergeAndSortCaseLogs([fraudEntry], prev));
            }
          }
          toast.error(
            data?.fraudBlocked ? "Document Rejected by Firewall" : dict.toasts.uploadFailedTitle,
            data.error || dict.errors.uploadInvalid
          );
          return;
        }

        const uploadedArt = data.artifact as IncomingArtifact | undefined;
        const uploadedFileMeta = parseUploadedDocumentMeta(data.uploadedFile);
        const updatedResult = data.result as DealAnalysisResult | undefined;
        const effectiveCategory =
          (data.effectiveCategory as UploadDocumentCategory | undefined) || categoryHint || "auto";

        const nextUploadedList = uploadedArt
          ? mergeArtifactsById(uploadedArtifacts, [uploadedArt])
          : uploadedArtifacts;
        const nextUploadedFiles = uploadedFileMeta
          ? mergeUploadedDocuments(uploadedFiles, [uploadedFileMeta])
          : uploadedFiles;

        if (uploadedArt) {
          setUploadedArtifacts(nextUploadedList);
        }
        if (uploadedFileMeta) {
          setUploadedFiles(nextUploadedFiles);
        }
        setLastSyncedAt(new Date().toISOString());
        if (updatedResult) {
          setAnalysis(updatedResult);
        }
        setDealStateToken(typeof data.dealStateToken === "string" ? data.dealStateToken : null);
        if (Array.isArray(data.ai_trace)) {
          setAiTrace(data.ai_trace as SieAiTraceStep[]);
        }
        if (data.sieMode === "live" || data.sieMode === "fallback") {
          setSieMode(data.sieMode);
        }

        const nocJustVerified = Boolean(
          updatedResult &&
            updatedResult.extracted_records.hypothecation.form_35_noc_verified &&
            (wasLoanBlockedBefore || effectiveCategory === "form35_noc")
        );

        // Persist verified_docs, analysis_json, uploadedArtifacts & uploadedFiles across reloads & devices
        if (selectedPreset && updatedResult) {
          const allCaseArtifacts = mergeArtifactsById(
            selectedPreset.artifacts,
            nextUploadedList
          );
          const serverVerified = data.verifiedDocs as VerifiedDocsSnapshot | undefined;
          const computedVerified = buildVerifiedDocsSnapshot(
            updatedResult,
            allCaseArtifacts,
            activeVerifiedDocs
          );
          const nextVerifiedDocs: VerifiedDocsSnapshot = {
            rcVerified: Boolean(
              computedVerified.rcVerified ||
                serverVerified?.rcVerified ||
                effectiveCategory === "rc"
            ),
            nocVerified: Boolean(
              computedVerified.nocVerified ||
                serverVerified?.nocVerified ||
                effectiveCategory === "form35_noc"
            ),
            insuranceVerified: Boolean(
              computedVerified.insuranceVerified ||
                serverVerified?.insuranceVerified ||
                effectiveCategory === "insurance"
            ),
            pucVerified: Boolean(
              computedVerified.pucVerified ||
                serverVerified?.pucVerified ||
                effectiveCategory === "puc"
            ),
            uploadedItems: mergeArtifactsById(
              computedVerified.uploadedItems,
              nextUploadedList
            ).slice(-16),
            updatedAt: new Date().toISOString(),
            // Server-signed evidence: the only part of this snapshot the server trusts
            ...(mergeEvidenceLists(activeVerifiedDocs?.evidence, serverVerified?.evidence)
              ? {
                  evidence: mergeEvidenceLists(
                    activeVerifiedDocs?.evidence,
                    serverVerified?.evidence
                  ),
                }
              : {}),
          };

          if (data.case) {
            const serverCase = parseCustomCaseRecord(data.case);
            if (serverCase) {
              setCustomCases((prev) =>
                prev.map((item) => (item.id === serverCase.id ? serverCase : item))
              );
              upsertCaseInLocalStorage(serverCase);
              if (serverCase.uploadedFiles && serverCase.uploadedFiles.length > 0) {
                setUploadedFiles((prev) => mergeUploadedDocuments(prev, serverCase.uploadedFiles));
              }
            }
          }

          invalidateAnalyzeCacheForCase(selectedPreset.id);
          persistCaseProgress({
            caseId: selectedPreset.id,
            verifiedDocs: nextVerifiedDocs,
            uploadedArtifacts: nextUploadedList,
            uploadedFiles: nextUploadedFiles,
            updatedAnalysis: updatedResult,
          });
        }

        if (selectedPreset && uploadedArt) {
          const chassisMismatch = updatedResult
            ? !updatedResult.vehicle_match.chassis_cross_doc_match
            : false;
          const falseLoanClaim = Boolean(
            updatedResult &&
              updatedResult.extracted_records.hypothecation.active_on_rc &&
              !updatedResult.extracted_records.hypothecation.form_35_noc_verified &&
              /\b(closed|settled|no\s+dues)\b/i.test(uploadedArt.rawContent)
          );

          const logAction = nocJustVerified
            ? "Form 35 Bank NOC uploaded & verified — Loan NOC unlocked"
            : effectiveCategory === "rc"
            ? "Physical RC uploaded & verified via SIE OCR"
            : effectiveCategory === "insurance"
            ? "Vehicle Insurance Policy uploaded & verified"
            : effectiveCategory === "puc"
            ? "PUC Certificate uploaded & verified"
            : `Uploaded Document: ${uploadedArt.label}`;

          void appendCaseLog({
            caseId: selectedPreset.id,
            action: logAction,
            details: uploadedArt.rawContent.slice(0, 220),
            chassisMismatch,
            falseLoanClosureClaim: falseLoanClaim,
          });
        }

        toast.success(
          nocJustVerified
            ? "Form 35 NOC Verified · Payout Unlocked"
            : effectiveCategory === "rc"
            ? "RC & Chassis Verified via SIE OCR"
            : dict.toasts.uploadSuccessTitle,
          nocJustVerified
            ? "Loan NOC cleared — Physical paper verified and overrides Vahan Kundli."
            : `${dict.errors.uploadSuccessPrefix} "${data.artifact?.label || "Uploaded File"}" ${dict.errors.uploadSuccessSuffix}`
        );
      } catch {
        toast.error(dict.toasts.uploadFailedTitle, dict.errors.uploadNetwork);
      } finally {
        setUploading(false);
        setUploadingCategory(null);
      }
    },
    [
      activeDemoState,
      activeVerifiedDocs,
      analysis.extracted_records.hypothecation.active_on_rc,
      analysis.extracted_records.hypothecation.form_35_noc_verified,
      appendCaseLog,
      authUser?.accessToken,
      authUser?.id,
      dict.errors.uploadInvalid,
      dict.errors.uploadNetwork,
      dict.errors.uploadSuccessPrefix,
      dict.errors.uploadSuccessSuffix,
      dict.toasts.uploadFailedTitle,
      dict.toasts.uploadSuccessTitle,
      persistCaseProgress,
      selectedPreset,
      toast,
      uploadedArtifacts,
      uploadedFiles,
    ]
  );

  const handleUploadFile = useCallback(
    async (file: File, docCategory: UploadDocumentCategory = "auto") => {
      if (!selectedPreset) return;
      const formData = new FormData();
      formData.append("file", file);
      formData.append("caseId", selectedPreset.id);
      formData.append("docCategory", docCategory);
      const expectedDocType = mapCategoryToExpectedDocType(docCategory);
      if (expectedDocType) {
        formData.append("expectedDocType", expectedDocType);
      }
      formData.append("expectedRegNumber", analysis.vehicle_match.registration_number);
      formData.append("expectedChassisLast5", analysis.vehicle_match.chassis_last_5);
      formData.append("sender", activeDealRole === "buyer" ? "buyer" : "seller");
      formData.append("actorRole", activeDealRole);
      if (authUser?.email) {
        formData.append("actorEmail", authUser.email);
      }
      const customRecord = customCaseMap.get(selectedPreset.id);
      if (customRecord) {
        formData.append("customCase", JSON.stringify(customRecord));
      }
      await submitUploadForm(formData, docCategory);
    },
    [
      activeDealRole,
      analysis.vehicle_match.chassis_last_5,
      analysis.vehicle_match.registration_number,
      authUser?.email,
      customCaseMap,
      selectedPreset,
      submitUploadForm,
    ]
  );

  const handleTrySampleNoc = useCallback(() => {
    if (!selectedPreset) return;
    const formData = new FormData();
    formData.append("caseId", selectedPreset.id);
    formData.append("demoSample", "form35_noc_pdf");
    formData.append("expectedDocType", "FORM_35_NOC");
    formData.append("expectedRegNumber", analysis.vehicle_match.registration_number);
    formData.append("expectedChassisLast5", analysis.vehicle_match.chassis_last_5);
    formData.append("actorRole", activeDealRole);
    const customRecord = customCaseMap.get(selectedPreset.id);
    if (customRecord) {
      formData.append("customCase", JSON.stringify(customRecord));
    }
    submitUploadForm(formData, "form35_noc");
  }, [
    activeDealRole,
    analysis.vehicle_match.chassis_last_5,
    analysis.vehicle_match.registration_number,
    customCaseMap,
    selectedPreset,
    submitUploadForm,
  ]);

  const handleAddSampleInsurance = useCallback(() => {
    if (!selectedPreset) return;
    const formData = new FormData();
    formData.append("caseId", selectedPreset.id);
    formData.append("demoSample", "insurance_policy_pdf");
    formData.append("expectedDocType", "INSURANCE");
    formData.append("expectedRegNumber", analysis.vehicle_match.registration_number);
    formData.append("expectedChassisLast5", analysis.vehicle_match.chassis_last_5);
    formData.append("actorRole", activeDealRole);
    const customRecord = customCaseMap.get(selectedPreset.id);
    if (customRecord) {
      formData.append("customCase", JSON.stringify(customRecord));
    }
    submitUploadForm(formData, "insurance");
  }, [
    activeDealRole,
    analysis.vehicle_match.chassis_last_5,
    analysis.vehicle_match.registration_number,
    customCaseMap,
    selectedPreset,
    submitUploadForm,
  ]);

  const handleAddSamplePuc = useCallback(() => {
    if (!selectedPreset) return;
    const formData = new FormData();
    formData.append("caseId", selectedPreset.id);
    formData.append("demoSample", "puc_certificate_pdf");
    formData.append("expectedDocType", "PUC");
    formData.append("expectedRegNumber", analysis.vehicle_match.registration_number);
    formData.append("expectedChassisLast5", analysis.vehicle_match.chassis_last_5);
    formData.append("actorRole", activeDealRole);
    const customRecord = customCaseMap.get(selectedPreset.id);
    if (customRecord) {
      formData.append("customCase", JSON.stringify(customRecord));
    }
    submitUploadForm(formData, "puc");
  }, [
    activeDealRole,
    analysis.vehicle_match.chassis_last_5,
    analysis.vehicle_match.registration_number,
    customCaseMap,
    selectedPreset,
    submitUploadForm,
  ]);

  const activePartySummary = useMemo(
    () => (selectedPreset ? getCasePartySummary(selectedPreset, customCaseMap) : null),
    [customCaseMap, selectedPreset]
  );

  const activePartyEmails = useMemo<DealPartyEmails>(() => {
    if (!selectedPreset) {
      return { sellerEmail: "", buyerEmail: "", brokerEmail: authUser?.email || "" };
    }
    const override = caseEmailsOverrides[selectedPreset.id];
    const customRec = customCaseMap.get(selectedPreset.id);
    return {
      sellerEmail: override?.sellerEmail ?? customRec?.sellerEmail ?? "",
      buyerEmail: override?.buyerEmail ?? customRec?.buyerEmail ?? "",
      brokerEmail:
        override?.brokerEmail ??
        customRec?.brokerEmail ??
        customRec?.userEmail ??
        authUser?.email ??
        "",
    };
  }, [authUser?.email, caseEmailsOverrides, customCaseMap, selectedPreset]);

  const registerOfficialReceipt = useCallback((receipt: OfficialReceiptRecord) => {
    saveOfficialReceiptToStorage(receipt);
    setOfficialReceiptsById((prev) => ({
      ...prev,
      [receipt.receiptId]: receipt,
    }));
  }, []);

  const handleSavePartyEmails = useCallback(
    (emails: DealPartyEmails) => {
      if (!selectedPreset) return;
      saveCasePartyEmailsToStorage(selectedPreset.id, emails);
      setCaseEmailsOverrides((prev) => ({
        ...prev,
        [selectedPreset.id]: emails,
      }));

      // Also persist onto Supabase deal_cases if this is a custom case & user is signed in
      const customRec = customCaseMap.get(selectedPreset.id);
      if (customRec && authUser) {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        void fetch("/api/cases", {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            id: customRec.id,
            userId: authUser.id,
            sellerEmail: emails.sellerEmail,
            buyerEmail: emails.buyerEmail,
            brokerEmail: emails.brokerEmail,
          }),
        })
          .then((res) => res.json())
          .then((data) => {
            if (data?.ok && data.case) {
              const parsed = parseCustomCaseRecord(data.case);
              if (parsed) {
                setCustomCases((prev) =>
                  prev.map((item) => (item.id === parsed.id ? parsed : item))
                );
                upsertCaseInLocalStorage(parsed);
              }
            }
          })
          .catch(() => {
            // Local email override already saved safely
          });
      }
    },
    [authUser, customCaseMap, selectedPreset]
  );

  const submitApproval = useCallback(
    async (
      action: "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW",
      paymentFlowType?: Extract<PaymentReceiptFlowType, "ESCROW_TO_SELLER" | "DIRECT_PAYMENT">,
      options?: { autoRelease?: boolean }
    ) => {
      if (!selectedPreset) return;
      if (isSellerRole && action === "RELEASE_ESCROW") {
        toast.error("Seller Portal Restricted", "Escrow and payout controls are restricted to Buyer & Broker.");
        return;
      }
      setSubmittingAction(action);
      try {
        const headers: HeadersInit = { "Content-Type": "application/json" };
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const res = await fetch("/api/approve", {
          method: "POST",
          headers,
          body: JSON.stringify({
            dealId: analysis.deal_id,
            caseId: selectedPreset.id,
            action,
            actorRole: activeDealRole,
            userId: authUser?.id,
            expectedNetPayableInr: analysis.escrow_calculation.net_payable_on_clearance_inr,
            dealStateToken: dealStateToken || undefined,
            ...(escrowFunding?.fundingToken ? { fundingToken: escrowFunding.fundingToken } : {}),
            ...(customCaseMap.get(selectedPreset.id)
              ? { customCase: customCaseMap.get(selectedPreset.id) }
              : {}),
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
          void appendCaseLog({
            caseId: selectedPreset.id,
            action: "Approved Safe WhatsApp Update",
            details: `Receipt ${receipt.receipt_id} · Snapshot ${receipt.snapshot_hash.slice(0, 10)}`,
          });
          toast.success(
            dict.toasts.whatsappApprovedTitle,
            `${receipt.receipt_id} · ${dict.approvalReceipts.savedProofPrefix}${receipt.snapshot_hash.slice(0, 10)}`
          );
        } else {
          setPayoutReceipt(receipt);
          // The server decides escrow vs direct settlement from verified funding proof
          const resolvedFlow: Extract<
            PaymentReceiptFlowType,
            "ESCROW_TO_SELLER" | "DIRECT_PAYMENT"
          > =
            data.flowType === "ESCROW_TO_SELLER" || data.flowType === "DIRECT_PAYMENT"
              ? data.flowType
              : paymentFlowType ?? (escrowFunding ? "ESCROW_TO_SELLER" : "DIRECT_PAYMENT");
          if (escrowFunding) {
            const releasedState: EscrowFundingState = {
              ...escrowFunding,
              escrowStatus: "RELEASED_TO_SELLER",
              escrowLockedAmount:
                escrowFunding.escrowLockedAmount ??
                escrowFunding.fullDealBalanceInr ??
                receipt.net_payable_inr,
            };
            setEscrowFunding(releasedState);
            setEscrowFundingByCase((prev) => ({
              ...prev,
              [selectedPreset.id]: releasedState,
            }));
            saveEscrowFundingForCaseInStorage(selectedPreset.id, releasedState);
          }
          if (data.case) {
            const serverCase = parseCustomCaseRecord(data.case);
            if (serverCase) {
              setCustomCases((prev) =>
                prev.map((item) => (item.id === serverCase.id ? serverCase : item))
              );
              upsertCaseInLocalStorage(serverCase);
            }
          }

          // Automatically dispatch multi-party email receipt & save to Deal Room Receipt tab
          let officialReceipt: OfficialReceiptRecord | null = null;
          const customRecForPayout = customCaseMap.get(selectedPreset.id);
          const soldAtIso = new Date().toISOString();
          try {
            const rcptHeaders: HeadersInit = { "Content-Type": "application/json" };
            if (authUser?.accessToken) {
              rcptHeaders.Authorization = `Bearer ${authUser.accessToken}`;
            }
            // The server composed and signed this receipt; we only choose demo recipients
            const rcptRes = await fetch("/api/receipts/send", {
              method: "POST",
              headers: rcptHeaders,
              body: JSON.stringify({
                receiptToken: data.receiptToken,
                userId: authUser?.id,
                ...(customRecForPayout ? { customCase: customRecForPayout } : {}),
                sellerEmail: activePartyEmails.sellerEmail,
                buyerEmail: activePartyEmails.buyerEmail,
                brokerEmail: activePartyEmails.brokerEmail,
              }),
            });
            const rcptData = await rcptRes.json();
            if (rcptRes.ok && rcptData?.ok && rcptData.receipt) {
              officialReceipt = rcptData.receipt as OfficialReceiptRecord;
              registerOfficialReceipt(officialReceipt);
              setPayoutOfficialReceipt(officialReceipt);
              setActiveOfficialReceipt(officialReceipt);
            }
          } catch {
            // Keep payout approval successful even if email route fails
          }

          // Mark vehicle SOLD in state, localStorage, and Supabase (works for both demo cases 1-5 & custom deals)
          saveSoldDealToStorage(selectedPreset.id, soldAtIso);
          setSoldDealsByCase((prev) => ({ ...prev, [selectedPreset.id]: soldAtIso }));
          persistCaseProgress({
            caseId: selectedPreset.id,
            dealStatus: "SOLD",
            soldAt: soldAtIso,
            escrowStatus: "RELEASED_TO_SELLER",
            escrowLockedAmount: receipt.net_payable_inr,
            ...(officialReceipt ? { caseReceipts: [officialReceipt] } : {}),
          });

          const isAuto = Boolean(options?.autoRelease);
          void appendCaseLog({
            caseId: selectedPreset.id,
            action: isAuto
              ? "Auto-Released Escrow to Seller · Vehicle Marked SOLD"
              : "Deal Completed · Vehicle Marked SOLD",
            details: `${
              isAuto
                ? `All 5/5 checks verified green · Escrow auto-released to Seller (${formatInr(
                    receipt.net_payable_inr
                  )}) · Status: RELEASED_TO_SELLER`
                : resolvedFlow === "ESCROW_TO_SELLER"
                ? `Escrow released to Seller (${formatInr(receipt.net_payable_inr)}) · Status: RELEASED_TO_SELLER`
                : `Direct payment settled (${formatInr(receipt.net_payable_inr)})`
            } · Receipt ${receipt.receipt_id} · Verified against RTO Rule 61 & Vahan Kundli${
              officialReceipt?.recipients.length
                ? ` · Notified: ${officialReceipt.recipients.map((r) => r.role).join(", ")}`
                : ""
            }`,
          });
          toast.success(
            isAuto
              ? "5/5 Verified · Escrow Auto-Released to Seller"
              : "Deal Completed · Vehicle Marked SOLD",
            `${formatInr(receipt.net_payable_inr)} settled · UTR Receipt ${receipt.receipt_id} saved to Receipt tab`
          );
        }
      } catch {
        toast.error(dict.toasts.actionFailedTitle, dict.errors.approvalNetwork);
      } finally {
        setSubmittingAction(null);
      }
    },
    [
      activeDealRole,
      activePartyEmails.brokerEmail,
      activePartyEmails.buyerEmail,
      activePartyEmails.sellerEmail,
      activePartySummary?.buyerName,
      activePartySummary?.sellerName,
      analysis.deal_id,
      analysis.escrow_calculation.deductions_inr,
      analysis.escrow_calculation.net_payable_on_clearance_inr,
      analysis.extracted_records.agreed_price_inr,
      analysis.extracted_records.token_paid_upi_inr,
      analysis.vehicle_match.chassis_last_5,
      analysis.vehicle_match.model_name,
      analysis.vehicle_match.registration_number,
      appendCaseLog,
      authUser?.accessToken,
      authUser?.email,
      authUser?.id,
      customCaseMap,
      dealStateToken,
      dict.approvalReceipts.savedProofPrefix,
      dict.errors.approvalBlocked,
      dict.errors.approvalNetwork,
      dict.toasts.actionFailedTitle,
      dict.toasts.whatsappApprovedTitle,
      escrowFunding,
      isSellerRole,
      persistCaseProgress,
      registerOfficialReceipt,
      selectedPreset,
      toast,
    ]
  );

  const handleEscrowFunded = useCallback(
    (funding: EscrowFundingState | null, issuedReceipt?: OfficialReceiptRecord | null) => {
      const normalizedFunding = funding
        ? {
            ...funding,
            escrowStatus: funding.escrowStatus ?? ("HELD_IN_ESCROW" as const),
            escrowLockedAmount:
              funding.escrowLockedAmount ??
              funding.fullDealBalanceInr ??
              analysis.escrow_calculation.net_payable_on_clearance_inr,
          }
        : null;
      setEscrowFunding(normalizedFunding);
      if (selectedPreset) {
        setEscrowFundingByCase((prev) => {
          const next = { ...prev };
          if (normalizedFunding) {
            next[selectedPreset.id] = normalizedFunding;
          } else {
            delete next[selectedPreset.id];
          }
          return next;
        });
        saveEscrowFundingForCaseInStorage(selectedPreset.id, normalizedFunding);
      }
      if (issuedReceipt) {
        registerOfficialReceipt(issuedReceipt);
        setEscrowOfficialReceipt(issuedReceipt);
      }
      if (normalizedFunding && selectedPreset) {
        const fullAmt =
          normalizedFunding.escrowLockedAmount ??
          normalizedFunding.fullDealBalanceInr ??
          analysis.escrow_calculation.net_payable_on_clearance_inr;
        persistCaseProgress({
          caseId: selectedPreset.id,
          escrowStatus: "HELD_IN_ESCROW",
          escrowLockedAmount: fullAmt,
          ...(issuedReceipt ? { caseReceipts: [issuedReceipt] } : {}),
        });
        void appendCaseLog({
          caseId: selectedPreset.id,
          action: `Locked Full Balance in Escrow (${formatInr(fullAmt)}) · HELD_IN_ESCROW`,
          details: `Payment ID ${normalizedFunding.paymentId} · Order ${normalizedFunding.orderId} · Locked Amount ${formatInr(
            fullAmt
          )} · Auto-releases upon 5/5 verified checks${
            issuedReceipt ? ` · Receipt ${issuedReceipt.receiptId}` : ""
          }`,
        });
      }
    },
    [
      analysis.escrow_calculation.net_payable_on_clearance_inr,
      appendCaseLog,
      persistCaseProgress,
      registerOfficialReceipt,
      selectedPreset,
    ]
  );

  const handleCancelAndRefundEscrow = useCallback(() => {
    if (!selectedPreset || !escrowFunding || isSellerRole) return;
    const refundedAmt =
      escrowFunding.escrowLockedAmount ??
      escrowFunding.fullDealBalanceInr ??
      analysis.escrow_calculation.net_payable_on_clearance_inr;
    const refId = escrowFunding.paymentId;

    setEscrowFunding(null);
    setEscrowFundingByCase((prev) => {
      const next = { ...prev };
      delete next[selectedPreset.id];
      return next;
    });
    saveEscrowFundingForCaseInStorage(selectedPreset.id, null);
    persistCaseProgress({
      caseId: selectedPreset.id,
      escrowStatus: "REFUNDED_TO_BUYER",
    });

    void appendCaseLog({
      caseId: selectedPreset.id,
      action: `Escrow Hold Cancelled · Refunded ${formatInr(refundedAmt)} to Buyer`,
      details: `Refunded Payment ID ${refId} · Order ${escrowFunding.orderId} · Checks were still incomplete · Status: REFUNDED_TO_BUYER`,
    });
    toast.success(
      "Escrow Cancelled · Buyer Refunded",
      `${formatInr(refundedAmt)} released back to Buyer (Ref #${refId}).`
    );
  }, [
    analysis.escrow_calculation.net_payable_on_clearance_inr,
    appendCaseLog,
    escrowFunding,
    isSellerRole,
    persistCaseProgress,
    selectedPreset,
    toast,
  ]);

  const combinedArtifacts = useMemo(
    () => (selectedPreset ? mergeArtifactsById(selectedPreset.artifacts, uploadedArtifacts) : []),
    [selectedPreset, uploadedArtifacts]
  );

  const uploadedFilesByArtifactId = useMemo(() => {
    const merged = mergeUploadedDocuments(
      activeCustomCase?.uploadedFiles,
      activeDemoState?.uploadedFiles,
      uploadedFiles
    );
    const map = new Map<string, UploadedDocumentMeta>();
    for (const item of merged) {
      map.set(item.artifactId, item);
    }
    return map;
  }, [activeCustomCase?.uploadedFiles, activeDemoState?.uploadedFiles, uploadedFiles]);

  const knownArtifactIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    knownArtifactIdsRef.current = new Set(combinedArtifacts.map((art) => art.id));
  }, [combinedArtifacts]);

  const syncInFlightRef = useRef<boolean>(false);

  const syncActiveDeal = useCallback(
    async (options?: { manual?: boolean }) => {
      if (!selectedCaseId || uploading || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      if (options?.manual) {
        setSyncingDocs(true);
      }
      const targetCaseId = selectedCaseId;
      try {
        const headers: HeadersInit = {};
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const params = new URLSearchParams({ caseId: targetCaseId });
        if (authUser?.id) {
          params.set("userId", authUser.id);
        }
        const res = await fetch(`/api/cases?${params.toString()}`, {
          headers,
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) return;

        if (isCustomCaseId(targetCaseId) && data.case) {
          const fresh = parseCustomCaseRecord(data.case);
          if (!fresh || fresh.id !== targetCaseId) return;

          const incomingArtifacts = mergeArtifactsById(
            fresh.verifiedDocs?.uploadedItems,
            fresh.uploadedArtifacts
          );
          const newlyArrived = incomingArtifacts.filter(
            (art) => !knownArtifactIdsRef.current.has(art.id)
          );
          const incomingFiles = fresh.uploadedFiles ?? [];
          const hasNewFiles = incomingFiles.some(
            (f) => !uploadedFilesByArtifactId.has(f.artifactId)
          );
          const dealJustSold = fresh.dealStatus === "SOLD" && !isActiveCaseSold;
          const prevCustom = customCaseMap.get(fresh.id);
          const partiesChanged =
            Boolean(prevCustom) &&
            (prevCustom?.buyerUserId !== fresh.buyerUserId ||
              prevCustom?.sellerUserId !== fresh.sellerUserId ||
              prevCustom?.buyerEmail !== fresh.buyerEmail ||
              prevCustom?.sellerEmail !== fresh.sellerEmail);
          const directPayChanged =
            Boolean(prevCustom) &&
            (prevCustom?.directPaymentStatus !== fresh.directPaymentStatus ||
              prevCustom?.directPaymentClaim?.initiatedAt !==
                fresh.directPaymentClaim?.initiatedAt);

          if (
            newlyArrived.length > 0 ||
            hasNewFiles ||
            dealJustSold ||
            partiesChanged ||
            directPayChanged ||
            options?.manual
          ) {
            setCustomCases((prev) =>
              prev.map((item) => (item.id === fresh.id ? fresh : item))
            );
            upsertCaseInLocalStorage(fresh);
            if (incomingArtifacts.length > 0) {
              setUploadedArtifacts((prev) => mergeArtifactsById(prev, incomingArtifacts));
            }
            if (incomingFiles.length > 0) {
              setUploadedFiles((prev) => mergeUploadedDocuments(prev, incomingFiles));
            }
            if (fresh.dealStatus === "SOLD") {
              const soldTs = fresh.soldAt || fresh.createdAt;
              saveSoldDealToStorage(fresh.id, soldTs);
              setSoldDealsByCase((prev) => ({ ...prev, [fresh.id]: soldTs }));
            }
            if (fresh.caseReceipts && fresh.caseReceipts.length > 0) {
              for (const rcpt of fresh.caseReceipts) {
                saveOfficialReceiptToStorage(rcpt);
              }
              setOfficialReceiptsById((prev) => {
                const next = { ...prev };
                for (const rcpt of fresh.caseReceipts || []) {
                  next[rcpt.receiptId] = rcpt;
                }
                return next;
              });
            }
            invalidateAnalyzeCacheForCase(fresh.id);
            const freshPreset = buildCustomCasePreset(fresh);
            setAnalysis(freshPreset.expectedResult);
          }

          setLastSyncedAt(new Date().toISOString());

          if (newlyArrived.length > 0) {
            const firstNew = newlyArrived[0];
            const newMeta = incomingFiles.find((f) => f.artifactId === firstNew.id);
            const fromWho =
              newMeta?.uploadedByRole === "seller"
                ? "Seller"
                : newMeta?.uploadedByRole === "buyer"
                ? "Buyer"
                : "Broker";
            toast.success(
              newlyArrived.length === 1
                ? `New paper from ${fromWho}`
                : `${newlyArrived.length} new papers synced`,
              formatCleanArtifactTitle(firstNew.label)
            );
          } else if (
            partiesChanged &&
            evaluateDealPartyReadiness(fresh, { isCustomCase: true }).hasBothParties
          ) {
            toast.success(
              "Case Started · Deal Room Unlocked",
              "Both Buyer and Seller are now present in this Deal Room."
            );
          } else if (options?.manual) {
            toast.success("Papers up to date", "All uploaded documents are synced.");
          }
          return;
        }

        if (isBuiltInDemoCaseId(targetCaseId)) {
          const parsedDemo = data.demoState
            ? parsePersistedCaseState(data.demoState, targetCaseId)
            : null;
          if (parsedDemo) {
            const incomingArtifacts = mergeArtifactsById(
              parsedDemo.verifiedDocs?.uploadedItems,
              parsedDemo.uploadedArtifacts
            );
            const newlyArrived = incomingArtifacts.filter(
              (art) => !knownArtifactIdsRef.current.has(art.id)
            );
            const incomingFiles = parsedDemo.uploadedFiles ?? [];
            const hasNewFiles = incomingFiles.some(
              (f) => !uploadedFilesByArtifactId.has(f.artifactId)
            );
            const demoDirectPayChanged =
              parsedDemo.directPaymentStatus !== activeDemoState?.directPaymentStatus ||
              parsedDemo.dealStatus !== activeDemoState?.dealStatus;

            if (
              newlyArrived.length > 0 ||
              hasNewFiles ||
              demoDirectPayChanged ||
              options?.manual
            ) {
              setDemoCaseStates((prev) => {
                const merged = mergePersistedCaseStates(prev[targetCaseId], parsedDemo);
                savePersistedCaseStateToStorage(merged);
                return { ...prev, [targetCaseId]: merged };
              });
              if (incomingArtifacts.length > 0) {
                setUploadedArtifacts((prev) => mergeArtifactsById(prev, incomingArtifacts));
              }
              if (incomingFiles.length > 0) {
                setUploadedFiles((prev) => mergeUploadedDocuments(prev, incomingFiles));
              }
              if (parsedDemo.updatedAnalysis) {
                setAnalysis(parsedDemo.updatedAnalysis);
              }
            }
          }
          setLastSyncedAt(new Date().toISOString());
          if (options?.manual) {
            toast.success("Papers up to date", "All uploaded documents are synced.");
          }
        }
      } catch {
        if (options?.manual) {
          toast.error("Sync failed", "Could not refresh papers right now.");
        }
      } finally {
        syncInFlightRef.current = false;
        if (options?.manual) {
          setSyncingDocs(false);
        }
      }
    },
    [
      activeDemoState?.dealStatus,
      activeDemoState?.directPaymentStatus,
      authUser?.accessToken,
      authUser?.id,
      customCaseMap,
      isActiveCaseSold,
      selectedCaseId,
      toast,
      uploadedFilesByArtifactId,
      uploading,
    ]
  );

  // Live background auto-sync while a Deal Room is open (pauses when tab is hidden)
  useEffect(() => {
    if (!selectedCaseId || activeTab !== "deals" || !authUser) return;

    const intervalId = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void syncActiveDeal({ manual: false });
    }, 6000);

    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void syncActiveDeal({ manual: false });
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [activeTab, authUser, selectedCaseId, syncActiveDeal]);

  const handleDownloadDocument = useCallback(
    async (
      _artifact: IncomingArtifact,
      fileMeta: UploadedDocumentMeta,
      existingBlob?: Blob | null
    ) => {
      if (!selectedCaseId) return;

      const triggerBrowserDownload = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.rel = "noopener";
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      };

      if (existingBlob) {
        triggerBrowserDownload(existingBlob, fileMeta.filename);
        return;
      }

      setDownloadingArtifactId(fileMeta.artifactId);
      try {
        const headers: HeadersInit = {};
        if (authUser?.accessToken) {
          headers.Authorization = `Bearer ${authUser.accessToken}`;
        }
        const params = new URLSearchParams({
          caseId: selectedCaseId,
          artifactId: fileMeta.artifactId,
          download: "1",
        });
        if (authUser?.id) {
          params.set("userId", authUser.id);
        }
        const res = await fetch(`/api/documents?${params.toString()}`, { headers });
        if (!res.ok) {
          let message = "Could not download the uploaded document.";
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson?.error) message = errJson.error;
          } catch {
            // Keep default message
          }
          toast.error("Download unavailable", message);
          return;
        }
        const blob = await res.blob();
        triggerBrowserDownload(blob, fileMeta.filename);
      } catch {
        toast.error("Download failed", "Network error while downloading the document.");
      } finally {
        setDownloadingArtifactId(null);
      }
    },
    [authUser?.accessToken, authUser?.id, selectedCaseId, toast]
  );

  const insuranceUploaded = useMemo(
    () =>
      hasVerifiedInsuranceArtifact(combinedArtifacts).present ||
      analysis.deal_id === "GC-2026-MH12-8841",
    [analysis.deal_id, combinedArtifacts]
  );

  const pucUploaded = useMemo(
    () =>
      hasVerifiedPucArtifact(combinedArtifacts).present ||
      analysis.deal_id === "GC-2026-MH12-8841",
    [analysis.deal_id, combinedArtifacts]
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

  // Escrow-First Auto-Release Trigger: whenever a deal with HELD_IN_ESCROW reaches 5/5 green checks,
  // automatically release funds to Seller, generate UTR settlement receipt, mark SOLD, and log audit entry.
  useEffect(() => {
    if (
      !selectedPreset ||
      !escrowFunding ||
      escrowFunding.escrowStatus === "RELEASED_TO_SELLER" ||
      escrowFunding.escrowStatus === "REFUNDED_TO_BUYER" ||
      isActiveCaseSold ||
      payoutReceipt ||
      isSellerRole ||
      submittingAction !== null ||
      loading ||
      uploading
    ) {
      return;
    }
    const clearance = evaluateDealClearance({
      analysis,
      artifacts: combinedArtifacts,
      dealStatus: "OPEN",
      isCustomCase: Boolean(activeCustomCase),
      clarificationState: activeClarificationState,
      verifiedDocs: activeVerifiedDocs,
    });
    const eligibility = evaluateEscrowEligibility(analysis);
    if (
      !clearance.isDealFullyCleared ||
      !analysis.escrow_calculation.payout_unlocked ||
      !eligibility.eligible
    ) {
      return;
    }
    const releaseKey = `${selectedPreset.id}:${escrowFunding.paymentId}`;
    if (autoReleaseTriggeredRef.current.has(releaseKey)) {
      return;
    }
    autoReleaseTriggeredRef.current.add(releaseKey);
    void submitApproval("RELEASE_ESCROW", "ESCROW_TO_SELLER", { autoRelease: true });
  }, [
    activeClarificationState,
    activeCustomCase,
    activeVerifiedDocs,
    analysis,
    combinedArtifacts,
    escrowFunding,
    isActiveCaseSold,
    isSellerRole,
    loading,
    payoutReceipt,
    selectedPreset,
    submitApproval,
    submittingAction,
    uploading,
  ]);

  const hasPendingLoanNoc =
    analysis.extracted_records.hypothecation.active_on_rc &&
    !analysis.extracted_records.hypothecation.form_35_noc_verified;

  const canUseSampleNoc =
    hasBothParties &&
    hasPendingLoanNoc &&
    (!activeCustomCase || !supabaseConnected || Boolean(authUser?.isDemoJudge));

  const sellerCanViewPayStep = isSellerRole && isPendingDirectSellerConfirm;
  const activeWorkflowOrder =
    isSellerRole && !sellerCanViewPayStep ? SELLER_WORKFLOW_ORDER : FULL_WORKFLOW_ORDER;

  const receiptTabLocked =
    isPendingDirectSellerConfirm && activeCaseReceipts.length === 0;

  const progressSteps = useMemo<StepperItem[]>(() => {
    const [s1, s2, s3, s4] = dict.workflow.stepLabels;
    const clearance = evaluateDealClearance({
      analysis,
      artifacts: combinedArtifacts,
      dealStatus: isActiveCaseSold ? "SOLD" : "OPEN",
      isCustomCase: Boolean(activeCustomCase),
      clarificationState: activeClarificationState,
      verifiedDocs: activeVerifiedDocs,
    });
    const rtoClear = clearance.allFiveChecksGreen;
    const hasReceipt = activeCaseReceipts.length > 0;
    const baseThreeSteps: StepperItem[] = [
      { id: "rto", label: s1, state: !hasBothParties ? "upcoming" : rtoClear ? "complete" : "blocked" },
      { id: "papers", label: s2, state: !hasBothParties ? "upcoming" : "complete" },
      { id: "whatsapp", label: s3, state: !hasBothParties ? "upcoming" : whatsappReceipt ? "complete" : "current" },
    ];
    const receiptStep: StepperItem = {
      id: "receipt",
      label: RECEIPT_STEP_LABEL[language] ?? "Receipt",
      state: hasReceipt ? "complete" : "upcoming",
      hideIndex: true,
      showGreenDot: hasReceipt,
      disabled: receiptTabLocked,
      disabledTooltip: receiptTabLocked
        ? "Receipt unlocks after Seller confirms payment"
        : undefined,
    };
    if (isSellerRole && !sellerCanViewPayStep) {
      return [...baseThreeSteps, receiptStep];
    }
    const hasEscrowHold = Boolean(
      escrowFunding && escrowFunding.escrowStatus !== "REFUNDED_TO_BUYER"
    );
    return [
      ...baseThreeSteps,
      {
        id: "payment",
        label: s4,
        state: !hasBothParties
          ? "upcoming"
          : payoutReceipt || isActiveCaseSold
          ? "complete"
          : rtoClear || hasEscrowHold || isPendingDirectSellerConfirm
          ? "current"
          : "current",
      },
      receiptStep,
    ];
  }, [
    activeCaseReceipts.length,
    activeClarificationState,
    activeCustomCase,
    activeVerifiedDocs,
    analysis,
    combinedArtifacts,
    dict.workflow.stepLabels,
    escrowFunding,
    hasBothParties,
    isActiveCaseSold,
    isPendingDirectSellerConfirm,
    isSellerRole,
    language,
    payoutReceipt,
    receiptTabLocked,
    sellerCanViewPayStep,
    whatsappReceipt,
  ]);

  const clampedStep: DealWorkflowStep =
    isSellerRole && !sellerCanViewPayStep && dealStep === "payment"
      ? "whatsapp"
      : receiptTabLocked && dealStep === "receipt"
      ? isSellerRole && !sellerCanViewPayStep
        ? "whatsapp"
        : "payment"
      : dealStep;
  const currentStepIndex = activeWorkflowOrder.indexOf(clampedStep);
  const prevStep = currentStepIndex > 0 ? activeWorkflowOrder[currentStepIndex - 1] : null;
  const nextStep =
    currentStepIndex >= 0 && currentStepIndex < activeWorkflowOrder.length - 1
      ? activeWorkflowOrder[currentStepIndex + 1]
      : null;
  const stepLabelById: Record<DealWorkflowStep, string> = {
    rto: dict.workflow.stepLabels[0],
    papers: dict.workflow.stepLabels[1],
    whatsapp: dict.workflow.stepLabels[2],
    payment: dict.workflow.stepLabels[3],
    receipt: RECEIPT_STEP_LABEL[language] ?? "Receipt",
  };
  const nextStepLabel = nextStep ? stepLabelById[nextStep] : null;

  const activeCaseShortLabel = useMemo(() => {
    if (!selectedPreset) return "Case";
    if (activeCustomCase) return `Case ${activeCustomCase.caseNumber}`;
    const idx = ALL_PRESETS.findIndex((p) => p.id === selectedPreset.id);
    return idx >= 0 ? `Case ${idx + 1}` : selectedPreset.badge;
  }, [activeCustomCase, selectedPreset]);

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

  if (authLoading) {
    return (
      <div
        data-testid="auth-loading-screen"
        className="min-h-screen bg-[#000000] text-[#f8fafc] flex flex-col items-center justify-center px-6 select-none"
      >
        <img
          src="/brand/gaadiclear-logo-dark.png"
          alt="GaadiClear"
          width={555}
          height={180}
          draggable={false}
          referrerPolicy="no-referrer"
          className="h-[46px] sm:h-[54px] w-auto object-contain select-none"
        />
        <div
          aria-hidden="true"
          className="mt-3.5 h-[2.5px] w-14 rounded-full bg-[#f97316]"
        />
        <div className="mt-6 inline-flex items-center gap-2.5 text-[13px] text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#f97316]" aria-hidden="true" />
          <span>Verifying session…</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthGateScreen
        pendingRedirect={pendingRedirect}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] pb-[76px] md:pb-8">
      <WelcomeSplash replayCount={introReplayCount} />
      <h1 className="sr-only">GaadiClear</h1>

      {/* ZONE 1 — Unified Full-Bleed Finder Dock (Header + HSRP Plate Lookup + Preset Chips) */}
      <header className="bg-[var(--bg-dock)] border-b border-[var(--border)]">
        <div className="max-w-[1120px] mx-auto px-3.5 sm:px-6 h-[52px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#top"
              aria-label="GaadiClear"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab("deals");
                handleBackToCases();
              }}
              className="inline-flex items-center shrink-0 rounded py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <img
                src="/brand/gaadiclear-logo-light.png"
                alt="GaadiClear"
                width={555}
                height={180}
                draggable={false}
                referrerPolicy="no-referrer"
                className="h-[30px] sm:h-[34px] w-auto object-contain select-none block [html[data-ax-mode='dark']_&]:hidden"
              />
              <img
                src="/brand/gaadiclear-logo-dark.png"
                alt="GaadiClear"
                width={555}
                height={180}
                draggable={false}
                referrerPolicy="no-referrer"
                className="h-[30px] sm:h-[34px] w-auto object-contain select-none hidden [html[data-ax-mode='dark']_&]:block"
              />
            </a>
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
            <button
              type="button"
              onClick={() => setShowBenchmarkModal(true)}
              data-testid="header-sie-benchmark-btn"
              aria-label="SIE Benchmark"
              title="Open Superlinked SIE Verification Benchmark"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.85} aria-hidden="true" />
              <span className="hidden sm:inline">SIE Benchmark</span>
            </button>

            {authUser ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  data-testid="user-email-pill"
                  title={
                    authUser.fullName
                      ? `${authUser.fullName} · ${authUser.email}`
                      : authUser.email
                  }
                  className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border)] text-[11.5px] font-medium text-[var(--ink-primary)] max-w-[170px]"
                >
                  <User className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{authUser.fullName || authUser.email}</span>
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
              onSelectPreset={(preset) => {
                void handleSelectCase(preset);
              }}
              onResetDemo={handleResetDemo}
              resettingDemo={resettingDemo}
            />
          </div>
        )}
      </header>

      {/* WORKSPACE CANVAS (#EAE7DF stone light / #0E0E0D deep carbon dark) — 14px gap below Finder Dock */}
      <div
        id="top"
        className={`${
          activeTab === "deals" && !selectedPreset
            ? "max-w-[1120px]"
            : activeTab === "calculator"
            ? "max-w-[760px] lg:max-w-[1120px]"
            : "max-w-[760px]"
        } mx-auto px-3.5 sm:px-6 pt-4 pb-6 sm:py-6 transition-[max-width] duration-200`}
      >
        <main className="space-y-3">
          {activeTab === "calculator" && <OwnCarCalculator language={language} />}

          {activeTab === "checklist" && <RtoChecklist language={language} />}

          {activeTab === "receipts" && (
            <AuditReceiptsPanel
              language={language}
              userId={authUser?.id ?? null}
              accessToken={authUser?.accessToken ?? null}
              officialReceiptsMap={officialReceiptsById}
              onViewReceipt={(rcpt) => setActiveOfficialReceipt(rcpt)}
            />
          )}

          {activeTab === "deals" && (
            <>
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
                  soldCasesMap={soldCasesMap}
                  currentUserId={authUser?.id ?? null}
                  language={language}
                  onSelectCase={handleSelectCase}
                  onOpenAddModal={handleOpenNewRequest}
                  onOpenJoinModal={handleOpenJoinModal}
                  onDeleteCustomCase={handleDeleteCustomCase}
                />
              ) : (
                <>
                  {/* Top Action Bar: All Cases Back Button + Tamper-Proof Per-Case Logs Tab */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleBackToCases()}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[12.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-orange-500/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>All Cases</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {!activeCustomCase && selectedPreset && (
                        <div
                          role="group"
                          aria-label="Demo role view"
                          data-testid="demo-role-switcher"
                          className="inline-flex items-center h-8 p-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[11.5px]"
                        >
                          {(["broker", "buyer", "seller"] as const).map((roleOption) => {
                            const active = activeDealRole === roleOption;
                            return (
                              <button
                                key={roleOption}
                                type="button"
                                onClick={() => {
                                  const roleScopeId = authUser?.id || "guest";
                                  saveJoinedRoleToStorage(
                                    selectedPreset.id,
                                    roleScopeId,
                                    roleOption
                                  );
                                  setJoinedRoleByCase((prev) => ({
                                    ...prev,
                                    [selectedPreset.id]: roleOption,
                                  }));
                                }}
                                aria-pressed={active}
                                data-testid={`demo-role-btn-${roleOption}`}
                                className={`h-7 px-2.5 rounded-md font-medium capitalize transition-colors ${
                                  active
                                    ? "bg-[var(--accent)] text-white"
                                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                                }`}
                              >
                                {roleOption}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setShowRawJson(false);
                          setShowCaseLogs((prev) => !prev);
                        }}
                        data-testid="case-logs-toggle-btn"
                        aria-pressed={showCaseLogs}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[12.5px] font-medium transition-colors ${
                          showCaseLogs
                            ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                            : "bg-[var(--bg-surface)] border-[var(--border)] text-[var(--ink-primary)] hover:border-[var(--accent)]"
                        }`}
                      >
                        <ScrollText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Activity</span>
                        <span className="font-mono text-[11px] px-1.5 py-0.2 rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)] tabular-nums">
                          {caseLogs.length}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Strict Seller Portal Banner (Seller Gets RTO, Papers, Chat & Receipt — NO Payment) */}
                  {isSellerRole && (
                    <div
                      data-testid="seller-portal-banner"
                      role="status"
                      className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-4 py-2.5 flex items-center gap-2.5 text-[12.5px] font-medium text-sky-800 [html[data-ax-mode='dark']_&]:text-sky-200"
                    >
                      <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" aria-hidden="true" />
                      <span>
                        You are the seller. You can see the checks, add papers and send messages. Only the buyer can pay.
                      </span>
                    </div>
                  )}

                  {/* 10-Char Share Code & Role-Based Permission Control Bar (custom deals) */}
                  {activeCustomCase && (
                    <div className="space-y-2">
                      <DealAccessBar
                        record={activeCustomCase}
                        currentUserId={authUser?.id ?? null}
                        activeRole={activeDealRole}
                        isSold={isActiveCaseSold}
                        saving={savingDealAccess}
                        onTogglePermission={handleTogglePermission}
                        onUpdateTerms={handleUpdateDealTerms}
                      />
                    </div>
                  )}

                  {/* Guardrail 1: Gate Case Start Until BOTH Buyer & Seller Are Present */}
                  {activeCustomCase && !hasBothParties && (
                    <WaitingForPartiesCard
                      readiness={activePartyReadiness}
                      shareCode={activeCustomCase.shareCode}
                      canAssignEmail={canAssignPartyEmail}
                      assigning={assigningPartyEmail}
                      onAssignEmail={handleAssignPartyEmail}
                      variant="header"
                    />
                  )}

                  {/* Guardrail 2: Prominent Seller Direct Payment Confirmation Card in Deal Room Header */}
                  {isSellerRole && isPendingDirectSellerConfirm && (
                    <SellerDirectPayConfirmCard
                      claim={activeDirectPaymentClaim}
                      fallbackAmountInr={
                        analysis.escrow_calculation.net_payable_on_clearance_inr
                      }
                      buyerName={activePartySummary?.buyerName || "Verified Buyer"}
                      vehicleModel={analysis.vehicle_match.model_name}
                      registrationNumber={analysis.vehicle_match.registration_number}
                      submitting={directPaySubmitting}
                      onConfirmReceived={() => void handleDirectPayAction("SELLER_CONFIRM")}
                      onNotReceived={() => void handleDirectPayAction("SELLER_REJECT")}
                      location="header"
                    />
                  )}

                  {/* ZONE 2 — Dark Asphalt Vehicle Anchor Card (persists across all steps) */}
                  <VehicleAnchorCard
                    analysis={analysis}
                    language={language}
                    showRawJson={showRawJson}
                    hidePayment={isSellerRole}
                    isSold={isActiveCaseSold}
                    soldAt={activeCaseSoldAt}
                    hasPendingChecks={progressSteps[0]?.state !== "complete"}
                    onDownloadPdf={handleDownloadAuditPdf}
                    onToggleRawJson={() => {
                      setShowCaseLogs(false);
                      setShowRawJson((prev) => !prev);
                    }}
                    onReplayIntro={() => setIntroReplayCount((prev) => prev + 1)}
                  />

                  {/* ZONE 3 — Flush Horizontal Underline Step Bar (Seller: 3 Steps + Receipt, or 4 Pay when confirming direct pay) */}
                  <AstryxStepper
                    steps={progressSteps}
                    activeStepId={showRawJson || showCaseLogs ? undefined : clampedStep}
                    onStepSelect={(id) => {
                      if (isSellerRole && !sellerCanViewPayStep && id === "payment") return;
                      if (id === "receipt" && receiptTabLocked) return;
                      setShowRawJson(false);
                      setShowCaseLogs(false);
                      setDealStep(id as DealWorkflowStep);
                    }}
                  />

              {showCaseLogs ? (
                <CaseLogsPanel
                  caseLabel={activeCaseShortLabel}
                  vehicleNumber={analysis.vehicle_match.registration_number}
                  logs={caseLogs}
                  loading={loadingCaseLogs}
                  onClose={() => setShowCaseLogs(false)}
                />
              ) : showRawJson ? (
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
                  {/* STEP 1: Flat Ledger Breakdown + 5 RTO Checks (incl. Insurance & PUC) + Owner & RC */}
                  {clampedStep === "rto" && (
                    <>
                      {activeCustomCase && !hasBothParties && (
                        <WaitingForPartiesCard
                          readiness={activePartyReadiness}
                          shareCode={activeCustomCase.shareCode}
                          canAssignEmail={canAssignPartyEmail}
                          assigning={assigningPartyEmail}
                          onAssignEmail={handleAssignPartyEmail}
                          variant="tab"
                          tabLabel="1 Check"
                        />
                      )}

                      <DealLedgerStrip analysis={analysis} language={language} />

                      {hasBothParties && analysis.status === "NEEDS_CLARIFICATION" ? (
                        <ClarificationBox
                          key={analysis.deal_id}
                          analysis={analysis}
                          language={language}
                          loading={loading}
                          onConfirm={handleClarificationSubmit}
                        />
                      ) : activeClarificationState?.clarificationResolved ? (
                        <ClarificationResolvedBanner
                          senderName={analysis.extracted_records.upi_sender_name}
                          challanSplit={activeClarificationState.selectedChallanSplit}
                          netPayableInr={
                            analysis.escrow_calculation.net_payable_on_clearance_inr
                          }
                        />
                      ) : null}

                      <MandatoryChecks
                        analysis={analysis}
                        artifacts={combinedArtifacts}
                        language={language}
                        verifiedDocs={activeVerifiedDocs}
                        isCustomCase={Boolean(activeCustomCase)}
                        clarificationState={activeClarificationState}
                        uploading={uploading}
                        uploadingCategory={uploadingCategory}
                        caseLockedWaitingParties={!hasBothParties}
                        onUploadCategoryFile={handleUploadFile}
                      />

                      {hasBothParties && hasPendingLoanNoc && canUseSampleNoc && (
                        <div
                          data-testid="pending-noc-alert-banner"
                          className="px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5"
                        >
                          <span className="text-[13px] font-medium text-[var(--ink-secondary)]">
                            Trying the demo? Add a sample bank NOC to unlock payment.
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={bannerNocInputRef}
                              type="file"
                              accept="image/*,.pdf"
                              aria-label="Upload Form 35 NOC file"
                              data-testid="banner-noc-file-input"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  void handleUploadFile(file, "form35_noc");
                                  e.target.value = "";
                                }
                              }}
                              className="hidden"
                            />
                            {canUseSampleNoc && (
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
                            )}

                          </div>
                        </div>
                      )}

                      {analysis.status === "GUARDRAIL_BLOCKED_REWRITTEN" && (
                        <div className="px-4 py-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-l-[3px] border-l-[var(--warn-ink)] flex flex-wrap items-center justify-between gap-2.5">
                          <span className="text-[12.5px] font-medium text-[var(--warn-ink)]">
                            We changed a rude message into a polite one.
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

                  {/* STEP 2: Structured 2x2 Evidence Cards & Upload (RC, Form 35 NOC, Insurance, PUC, Voice) */}
                  {clampedStep === "papers" && (
                    <div className="space-y-3">
                      {activeCustomCase && !hasBothParties && (
                        <WaitingForPartiesCard
                          readiness={activePartyReadiness}
                          shareCode={activeCustomCase.shareCode}
                          canAssignEmail={canAssignPartyEmail}
                          assigning={assigningPartyEmail}
                          onAssignEmail={handleAssignPartyEmail}
                          variant="tab"
                          tabLabel="2 Papers"
                        />
                      )}
                      <ArtifactStream
                        artifacts={combinedArtifacts}
                        uploadedFilesByArtifactId={uploadedFilesByArtifactId}
                        syncingDocs={syncingDocs}
                        lastSyncedAt={lastSyncedAt}
                        downloadingArtifactId={downloadingArtifactId}
                        customDraft={customDraft}
                        loading={loading}
                        uploading={uploading}
                        language={language}
                        showSampleNocButton={canUseSampleNoc}
                        showSampleInsuranceButton={hasBothParties && !insuranceUploaded}
                        showSamplePucButton={hasBothParties && !pucUploaded}
                        caseLockedWaitingParties={!hasBothParties}
                        showGuardrailForm={false}
                        onDraftChange={setCustomDraft}
                        onSubmitDraft={handleTestCustomMessage}
                        onUploadFile={handleUploadFile}
                        onRefreshDocs={() => void syncActiveDeal({ manual: true })}
                        onPreviewDocument={(artifact, fileMeta) =>
                          setPreviewDoc({ artifact, fileMeta })
                        }
                        onDownloadDocument={(artifact, fileMeta) =>
                          void handleDownloadDocument(artifact, fileMeta)
                        }
                        onTrySampleNoc={handleTrySampleNoc}
                        onAddSampleInsurance={handleAddSampleInsurance}
                        onAddSamplePuc={handleAddSamplePuc}
                      />
                    </div>
                  )}

                  {/* STEP 3: Guardrailed WhatsApp Reply & Live Tester */}
                  {clampedStep === "whatsapp" && (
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

                  {/* STEP 4: Escrow Funding, Final Approval & Two-Step Direct Pay Confirmation */}
                  {(!isSellerRole || sellerCanViewPayStep) && clampedStep === "payment" && (
                    <>
                      <ApprovalGate
                        analysis={analysis}
                        artifacts={combinedArtifacts}
                        verifiedDocs={activeVerifiedDocs}
                        isCustomCase={Boolean(activeCustomCase)}
                        clarificationState={activeClarificationState}
                        dealStateToken={dealStateToken}
                        authUserId={authUser?.id ?? null}
                        authAccessToken={authUser?.accessToken ?? null}
                        actorRole={activeDealRole}
                        caseId={selectedPreset.id}
                        sellerName={activePartySummary?.sellerName || "Registered Seller"}
                        buyerName={activePartySummary?.buyerName || "Verified Buyer"}
                        brokerName={
                          activeCustomCase?.brokerName ||
                          (activeCustomCase?.creatorRole === "broker"
                            ? loggedInDisplayName
                            : "") ||
                          activePartyEmails.brokerEmail ||
                          activeCustomCase?.userEmail ||
                          loggedInDisplayName ||
                          "GaadiClear Escrow Desk"
                        }
                        shareCode={activeCustomCase?.shareCode ?? null}
                        isSold={isActiveCaseSold}
                        soldAt={activeCaseSoldAt}
                        partyEmails={activePartyEmails}
                        onSavePartyEmails={handleSavePartyEmails}
                        language={language}
                        isStepRoot
                        sellerReadOnly={sellerReadOnly}
                        submittingAction={submittingAction}
                        whatsappReceipt={whatsappReceipt}
                        payoutReceipt={payoutReceipt}
                        escrowFunding={escrowFunding}
                        escrowOfficialReceipt={escrowOfficialReceipt}
                        payoutOfficialReceipt={payoutOfficialReceipt}
                        onEscrowFunded={handleEscrowFunded}
                        onCancelAndRefundEscrow={handleCancelAndRefundEscrow}
                        onViewReceipt={(rcpt) => setActiveOfficialReceipt(rcpt)}
                        onJumpToReceipt={() => setDealStep("receipt")}
                        onApproveWhatsApp={() => submitApproval("SEND_WHATSAPP_REPLY")}
                        onReleaseEscrowToSeller={() =>
                          submitApproval("RELEASE_ESCROW", "ESCROW_TO_SELLER")
                        }
                        onApprovePayout={() => void handleDirectPayAction("INITIATE")}
                        hasBothParties={hasBothParties}
                        partyReadiness={activePartyReadiness}
                        canAssignPartyEmail={canAssignPartyEmail}
                        assigningPartyEmail={assigningPartyEmail}
                        onAssignPartyEmail={handleAssignPartyEmail}
                        directPaymentStatus={activeDirectPaymentStatus}
                        directPaymentClaim={activeDirectPaymentClaim}
                        directPaySubmitting={directPaySubmitting}
                        onInitiateDirectPay={() => void handleDirectPayAction("INITIATE")}
                        onSellerConfirmDirectPay={() =>
                          void handleDirectPayAction("SELLER_CONFIRM")
                        }
                        onSellerRejectDirectPay={() =>
                          void handleDirectPayAction("SELLER_REJECT")
                        }
                      />
                      {!isSellerRole && (
                        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] px-4">
                          <ModelTracePanel
                            trace={analysis.sie_trace}
                            aiTrace={aiTrace}
                            sieMode={sieMode}
                            language={language}
                            sieHealth={sieHealth}
                            testingSie={testingSie}
                            onTestAllSie={handleTestAllSieModels}
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* RECEIPT TAB: Official Payment & Escrow Receipt (Visible to Broker, Buyer & Seller) */}
                  {clampedStep === "receipt" && (
                    <CaseReceiptPanel
                      analysis={analysis}
                      receipts={activeCaseReceipts}
                      sellerName={activePartySummary?.sellerName || "Registered Seller"}
                      buyerName={activePartySummary?.buyerName || "Verified Buyer"}
                      brokerLabel={
                        activeCustomCase?.brokerName ||
                        (activeCustomCase?.creatorRole === "broker"
                          ? loggedInDisplayName
                          : "") ||
                        activePartyEmails.brokerEmail ||
                        activeCustomCase?.userEmail ||
                        loggedInDisplayName ||
                        "GaadiClear Escrow Desk"
                      }
                      shareCode={activeCustomCase?.shareCode ?? null}
                      isSold={isActiveCaseSold}
                      soldAt={activeCaseSoldAt}
                      pendingSellerConfirmation={isPendingDirectSellerConfirm}
                    />
                  )}

                  {/* Primary Step CTA Footer */}
                  <div className="flex items-center gap-2 pt-0.5 print:hidden">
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

                    {nextStep === "receipt" && receiptTabLocked ? (
                      <div
                        data-testid="receipt-locked-footer-note"
                        className="flex-1 h-12 px-4 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-center justify-center gap-2 text-[13px] font-medium"
                      >
                        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Receipt unlocks after Seller confirms payment</span>
                      </div>
                    ) : nextStep && nextStepLabel ? (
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
                    ) : isSellerRole && clampedStep === "receipt" ? (
                      <span
                        data-testid="seller-workflow-end-note"
                        className="ml-auto text-[12.5px] font-medium text-[var(--ink-secondary)]"
                      >
                        Seller Portal · Payment &amp; Escrow controls stay with Buyer &amp; Broker
                      </span>
                    ) : isActiveCaseSold || payoutReceipt ? (
                      <span className="ml-auto text-[13px] font-medium text-[var(--ok-ink)]">
                        {isActiveCaseSold ? "✓ Vehicle Marked SOLD" : dict.workflow.doneLabel}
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
        loggedInDisplayName={loggedInDisplayName}
        defaultBrokerEmail={authUser?.email || ""}
        authUserId={authUser?.id ?? null}
        authAccessToken={authUser?.accessToken ?? null}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateCustomCase}
      />

      <JoinCaseModal
        open={joinModalOpen}
        isAuthenticated={Boolean(authUser)}
        loggedInDisplayName={loggedInDisplayName}
        onRequireSignIn={() => {
          setJoinModalOpen(false);
          setPendingAuthAction("join");
          setAuthReason("Sign in to join a deal with its code.");
          setAuthModalOpen(true);
        }}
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

      <OfficialReceiptModal
        receipt={activeOfficialReceipt}
        onClose={() => setActiveOfficialReceipt(null)}
      />

      <DocumentPreviewModal
        caseId={selectedCaseId ?? ""}
        artifact={previewDoc?.artifact ?? null}
        fileMeta={previewDoc?.fileMeta ?? null}
        authUserId={authUser?.id ?? null}
        authAccessToken={authUser?.accessToken ?? null}
        onClose={() => setPreviewDoc(null)}
        onDownload={(artifact, fileMeta, existingBlob) =>
          void handleDownloadDocument(artifact, fileMeta, existingBlob)
        }
      />

      <SieBenchmarkModal
        open={showBenchmarkModal}
        onClose={() => setShowBenchmarkModal(false)}
      />

      {/* Floating Bottom-Right Circular SIE 8-Model Diagnostics Icon & Popover */}
      <FloatingSieDiagnostics
        health={sieHealth}
        testing={testingSie}
        onRunTest={handleTestAllSieModels}
      />
    </div>
  );
}
