import type {
  DealAnalysisResult,
  DemoCasePreset,
  IncomingArtifact,
} from "@/types/deal";
import type {
  DealCompletionStatus,
  EscrowPaymentStatus,
  VerifiedDocsSnapshot,
} from "@/lib/cases/custom-cases";
import {
  mergeArtifactsById,
  mergeEvidenceLists,
  parseCaseReceiptsList,
  parseVerifiedDocsSnapshot,
} from "@/lib/cases/custom-cases";
import type { OfficialReceiptRecord } from "@/lib/receipts/email-receipts";
import {
  mergeUploadedDocuments,
  parseUploadedDocumentsList,
  UploadedDocumentMeta,
} from "@/lib/documents/types";
import type { ChallanSplitOption } from "@/lib/sie/pipeline";
import { enforceDealInvariants } from "@/lib/rules/rto-engine";
import { SIE_MODELS } from "@/lib/sie/client";
import {
  DirectPaymentClaim,
  DirectPaymentStatus,
  parseDirectPaymentClaim,
  parseDirectPaymentStatus,
} from "@/lib/rules/deal-guardrails";

export const BUILTIN_DEMO_CASE_IDS = [
  "case-1",
  "case-2",
  "case-3",
  "case-4",
  "case-5",
] as const;

export type BuiltInDemoCaseId = (typeof BUILTIN_DEMO_CASE_IDS)[number];

const BUILTIN_DEMO_SET = new Set<string>(BUILTIN_DEMO_CASE_IDS);

export function isBuiltInDemoCaseId(caseId?: string | null): caseId is BuiltInDemoCaseId {
  if (!caseId) return false;
  return BUILTIN_DEMO_SET.has(caseId.trim().toLowerCase());
}

export interface ClarificationState {
  clarificationResolved: boolean;
  upiConfirmed: boolean;
  selectedChallanSplit: ChallanSplitOption;
  confirmedAt?: string;
  /** Server-signed clarification attestation (lib/security/evidence.ts). */
  attestation?: string;
}

export interface PersistedCaseState {
  caseId: string;
  verifiedDocs?: VerifiedDocsSnapshot;
  uploadedArtifacts?: IncomingArtifact[];
  uploadedFiles?: UploadedDocumentMeta[];
  clarificationState?: ClarificationState | null;
  updatedAnalysis?: DealAnalysisResult | null;
  dealStatus?: DealCompletionStatus;
  soldAt?: string | null;
  escrowStatus?: EscrowPaymentStatus;
  escrowLockedAmount?: number;
  directPaymentStatus?: DirectPaymentStatus;
  directPaymentClaim?: DirectPaymentClaim | null;
  caseReceipts?: OfficialReceiptRecord[];
  updatedAt: string;
}

const VALID_SPLITS = new Set<ChallanSplitOption>(["50_50", "100_seller", "0_buyer"]);

export function parseClarificationState(raw: unknown): ClarificationState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const resolved = Boolean(obj.clarificationResolved ?? obj.clarification_resolved);
  const upiConfirmed = Boolean(obj.upiConfirmed ?? obj.upi_confirmed ?? resolved);
  const rawSplit = String(
    obj.selectedChallanSplit ?? obj.selected_challan_split ?? obj.challanSplit ?? "50_50"
  ) as ChallanSplitOption;
  const selectedChallanSplit: ChallanSplitOption = VALID_SPLITS.has(rawSplit)
    ? rawSplit
    : "50_50";
  const confirmedAt =
    typeof (obj.confirmedAt ?? obj.confirmed_at) === "string"
      ? String(obj.confirmedAt ?? obj.confirmed_at).trim().slice(0, 40)
      : undefined;

  const attestation =
    typeof obj.attestation === "string" && obj.attestation.length < 4096
      ? obj.attestation
      : undefined;

  if (!resolved && !upiConfirmed) return undefined;
  return {
    clarificationResolved: resolved,
    upiConfirmed,
    selectedChallanSplit,
    ...(confirmedAt ? { confirmedAt } : {}),
    ...(attestation ? { attestation } : {}),
  };
}

export function parsePersistedCaseState(
  raw: unknown,
  fallbackCaseId?: string
): PersistedCaseState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const caseId =
    typeof obj.caseId === "string" && obj.caseId.trim()
      ? obj.caseId.trim()
      : typeof obj.case_id === "string" && obj.case_id.trim()
      ? obj.case_id.trim()
      : typeof obj.id === "string" && obj.id.trim()
      ? obj.id.trim()
      : (fallbackCaseId || "").trim();

  if (!caseId) return null;

  const verifiedDocs = parseVerifiedDocsSnapshot(obj.verifiedDocs ?? obj.verified_docs);
  const rawUploaded = obj.uploadedArtifacts ?? obj.uploaded_artifacts;
  const uploadedArtifacts = Array.isArray(rawUploaded)
    ? (rawUploaded as IncomingArtifact[])
        .filter(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.rawContent === "string"
        )
        .slice(-16)
    : undefined;

  const clarificationState = parseClarificationState(
    obj.clarificationState ?? obj.clarification_state
  );

  const rawAnalysis = obj.updatedAnalysis ?? obj.updated_analysis ?? obj.analysisJson ?? obj.analysis_json;
  let updatedAnalysis: DealAnalysisResult | undefined;
  if (
    rawAnalysis &&
    typeof rawAnalysis === "object" &&
    typeof (rawAnalysis as DealAnalysisResult).deal_id === "string" &&
    (rawAnalysis as DealAnalysisResult).vehicle_match &&
    (rawAnalysis as DealAnalysisResult).extracted_records
  ) {
    const cloned = { ...(rawAnalysis as unknown as Record<string, unknown>) };
    delete cloned._gaadiclear_sync;
    updatedAnalysis = cloned as unknown as DealAnalysisResult;
  }

  const rawDealStatus = String(obj.dealStatus ?? obj.deal_status ?? "")
    .trim()
    .toUpperCase();
  const dealStatus: DealCompletionStatus | undefined =
    rawDealStatus === "SOLD" ? "SOLD" : rawDealStatus === "ACTIVE" ? "ACTIVE" : undefined;

  const rawSoldAt = obj.soldAt ?? obj.sold_at;
  const soldAt =
    typeof rawSoldAt === "string" && rawSoldAt.trim()
      ? rawSoldAt.trim().slice(0, 40)
      : dealStatus === "SOLD"
      ? new Date().toISOString()
      : null;

  const rawEscrowStatus = String(obj.escrowStatus ?? obj.escrow_status ?? "")
    .trim()
    .toUpperCase();
  const escrowStatus: EscrowPaymentStatus | undefined =
    rawEscrowStatus === "HELD_IN_ESCROW" ||
    rawEscrowStatus === "RELEASED_TO_SELLER" ||
    rawEscrowStatus === "REFUNDED_TO_BUYER"
      ? rawEscrowStatus
      : undefined;

  const rawEscrowLockedAmount = Number(
    obj.escrowLockedAmount ?? obj.escrow_locked_amount
  );
  const escrowLockedAmount =
    Number.isFinite(rawEscrowLockedAmount) && rawEscrowLockedAmount > 0
      ? Math.round(rawEscrowLockedAmount)
      : undefined;

  const directPaymentStatus = parseDirectPaymentStatus(
    obj.directPaymentStatus ?? obj.direct_payment_status
  );
  const directPaymentClaim = parseDirectPaymentClaim(
    obj.directPaymentClaim ?? obj.direct_payment_claim
  );

  const caseReceipts = parseCaseReceiptsList(obj.caseReceipts ?? obj.case_receipts);
  const uploadedFiles = parseUploadedDocumentsList(obj.uploadedFiles ?? obj.uploaded_files);
  const updatedAt =
    typeof (obj.updatedAt ?? obj.updated_at) === "string" &&
    String(obj.updatedAt ?? obj.updated_at).trim()
      ? String(obj.updatedAt ?? obj.updated_at).trim().slice(0, 40)
      : new Date().toISOString();

  return {
    caseId,
    ...(verifiedDocs ? { verifiedDocs } : {}),
    ...(uploadedArtifacts && uploadedArtifacts.length > 0 ? { uploadedArtifacts } : {}),
    ...(uploadedFiles && uploadedFiles.length > 0 ? { uploadedFiles } : {}),
    ...(clarificationState ? { clarificationState } : {}),
    ...(updatedAnalysis ? { updatedAnalysis } : {}),
    ...(dealStatus ? { dealStatus } : {}),
    ...(soldAt ? { soldAt } : {}),
    ...(escrowStatus ? { escrowStatus } : {}),
    ...(escrowLockedAmount !== undefined ? { escrowLockedAmount } : {}),
    ...(directPaymentStatus ? { directPaymentStatus } : {}),
    ...(directPaymentClaim ? { directPaymentClaim } : {}),
    ...(caseReceipts ? { caseReceipts } : {}),
    updatedAt,
  };
}

export function mergePersistedCaseStates(
  existing: PersistedCaseState | null | undefined,
  incoming: Partial<PersistedCaseState> & { caseId: string }
): PersistedCaseState {
  const mergedUploaded = mergeArtifactsById(
    existing?.uploadedArtifacts,
    incoming.uploadedArtifacts
  ).slice(-16);
  const mergedFiles = mergeUploadedDocuments(
    existing?.uploadedFiles,
    incoming.uploadedFiles
  );

  const mergedVerified: VerifiedDocsSnapshot | undefined =
    existing?.verifiedDocs || incoming.verifiedDocs
      ? {
          rcVerified: Boolean(existing?.verifiedDocs?.rcVerified || incoming.verifiedDocs?.rcVerified),
          nocVerified: Boolean(existing?.verifiedDocs?.nocVerified || incoming.verifiedDocs?.nocVerified),
          insuranceVerified: Boolean(
            existing?.verifiedDocs?.insuranceVerified || incoming.verifiedDocs?.insuranceVerified
          ),
          pucVerified: Boolean(existing?.verifiedDocs?.pucVerified || incoming.verifiedDocs?.pucVerified),
          uploadedItems: mergeArtifactsById(
            existing?.verifiedDocs?.uploadedItems,
            incoming.verifiedDocs?.uploadedItems,
            mergedUploaded
          ).slice(-16),
          updatedAt: new Date().toISOString(),
          ...(mergeEvidenceLists(existing?.verifiedDocs?.evidence, incoming.verifiedDocs?.evidence)
            ? {
                evidence: mergeEvidenceLists(
                  existing?.verifiedDocs?.evidence,
                  incoming.verifiedDocs?.evidence
                ),
              }
            : {}),
        }
      : undefined;

  const mergedReceipts = parseCaseReceiptsList([
    ...(existing?.caseReceipts ?? []),
    ...(incoming.caseReceipts ?? []),
  ]);

  const dealStatus: DealCompletionStatus | undefined =
    existing?.dealStatus === "SOLD" || incoming.dealStatus === "SOLD"
      ? "SOLD"
      : incoming.dealStatus ?? existing?.dealStatus;

  const soldAt =
    dealStatus === "SOLD"
      ? existing?.soldAt || incoming.soldAt || new Date().toISOString()
      : null;

  const clarificationState =
    incoming.clarificationState ?? existing?.clarificationState ?? undefined;

  const escrowStatus = incoming.escrowStatus ?? existing?.escrowStatus;
  const escrowLockedAmount =
    incoming.escrowLockedAmount !== undefined
      ? incoming.escrowLockedAmount
      : existing?.escrowLockedAmount;

  const directPaymentStatus =
    incoming.directPaymentStatus !== undefined
      ? incoming.directPaymentStatus
      : existing?.directPaymentStatus;
  const directPaymentClaim =
    incoming.directPaymentClaim !== undefined
      ? incoming.directPaymentClaim
      : existing?.directPaymentClaim;

  return {
    caseId: incoming.caseId,
    ...(mergedVerified ? { verifiedDocs: mergedVerified } : {}),
    ...(mergedUploaded.length > 0 ? { uploadedArtifacts: mergedUploaded } : {}),
    ...(mergedFiles.length > 0 ? { uploadedFiles: mergedFiles } : {}),
    ...(clarificationState ? { clarificationState } : {}),
    ...(incoming.updatedAnalysis !== undefined
      ? { updatedAnalysis: incoming.updatedAnalysis }
      : existing?.updatedAnalysis
      ? { updatedAnalysis: existing.updatedAnalysis }
      : {}),
    ...(dealStatus ? { dealStatus } : {}),
    ...(soldAt ? { soldAt } : {}),
    ...(escrowStatus ? { escrowStatus } : {}),
    ...(escrowLockedAmount !== undefined ? { escrowLockedAmount } : {}),
    ...(directPaymentStatus ? { directPaymentStatus } : {}),
    ...(directPaymentClaim ? { directPaymentClaim } : {}),
    ...(mergedReceipts ? { caseReceipts: mergedReceipts } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Merges persisted deal/demo state (uploaded papers, verified docs, clarification state,
 * updated analysis) onto a DemoCasePreset so reloads never revert verified progress.
 */
export function mergePersistedStateIntoPreset(
  preset: DemoCasePreset,
  persisted: PersistedCaseState | null | undefined
): DemoCasePreset {
  if (!persisted) return preset;

  const mergedArtifacts = mergeArtifactsById(
    preset.artifacts,
    persisted.verifiedDocs?.uploadedItems,
    persisted.uploadedArtifacts
  );

  const expectedReg = preset.expectedResult.vehicle_match.registration_number.toUpperCase();
  const baseAnalysis =
    persisted.updatedAnalysis &&
    persisted.updatedAnalysis.vehicle_match?.registration_number?.toUpperCase() === expectedReg
      ? structuredClone(persisted.updatedAnalysis)
      : structuredClone(preset.expectedResult);

  if (persisted.verifiedDocs?.nocVerified) {
    baseAnalysis.extracted_records.hypothecation.form_35_noc_verified = true;
    const nocIdx = baseAnalysis.rule_evaluations.findIndex(
      (r) => r.rule_id === "RTO_NOC_MANDATORY"
    );
    const passedNoc = {
      rule_id: "RTO_NOC_MANDATORY" as const,
      passed: true,
      confidence: 0.98,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: `Form 35 Bank NOC verified · Loan cleared (${expectedReg}).`,
    };
    if (nocIdx >= 0) {
      baseAnalysis.rule_evaluations[nocIdx] = passedNoc;
    } else {
      baseAnalysis.rule_evaluations.push(passedNoc);
    }
  }

  if (persisted.verifiedDocs?.rcVerified) {
    baseAnalysis.vehicle_match.chassis_cross_doc_match = true;
    const senderFailed = baseAnalysis.rule_evaluations.some(
      (r) => r.rule_id === "SENDER_IDENTITY_VERIFIED" && !r.passed
    );
    if (!senderFailed) {
      baseAnalysis.vehicle_match.match_confidence = Math.max(
        baseAnalysis.vehicle_match.match_confidence,
        0.96
      );
    }
  }

  if (persisted.clarificationState?.clarificationResolved) {
    baseAnalysis.vehicle_match.match_confidence = Math.max(
      baseAnalysis.vehicle_match.match_confidence,
      0.96
    );
    baseAnalysis.vehicle_match.chassis_cross_doc_match = true;
    for (const rule of baseAnalysis.rule_evaluations) {
      if (
        rule.rule_id === "SENDER_IDENTITY_VERIFIED" ||
        rule.rule_id === "CHALLAN_RECONCILED" ||
        rule.rule_id === "CHASSIS_CROSS_MATCH"
      ) {
        rule.passed = true;
      }
    }
    if (baseAnalysis.status === "NEEDS_CLARIFICATION") {
      baseAnalysis.status = "READY_FOR_APPROVAL";
    }
  }

  return {
    ...preset,
    artifacts: mergedArtifacts,
    expectedResult: enforceDealInvariants(baseAnalysis),
  };
}

// ---------- Client localStorage & sessionStorage Helpers ----------

export const CASE_STATE_STORAGE_PREFIX = "gaadiclear_case_state_";
export const SHARE_STATE_STORAGE_PREFIX = "gaadiclear_share_state_";
export const ACTIVE_SESSION_CASE_KEY = "gaadiclear.activeSessionCase.v1";

export function getCaseStateStorageKey(caseId: string): string {
  return `${CASE_STATE_STORAGE_PREFIX}${caseId.trim()}`;
}

export function savePersistedCaseStateToStorage(
  state: PersistedCaseState,
  shareCode?: string | null
): void {
  if (typeof window === "undefined" || !state.caseId) return;
  try {
    const serialized = JSON.stringify(state);
    window.localStorage.setItem(getCaseStateStorageKey(state.caseId), serialized);
    if (shareCode && shareCode.trim()) {
      window.localStorage.setItem(
        `${SHARE_STATE_STORAGE_PREFIX}${shareCode.trim().toUpperCase()}`,
        serialized
      );
    }
  } catch {
    // Ignore storage quota / private-browsing errors safely
  }
}

export function loadPersistedCaseStateFromStorage(
  caseId: string,
  shareCode?: string | null
): PersistedCaseState | null {
  if (typeof window === "undefined") return null;
  try {
    const byIdRaw = caseId ? window.localStorage.getItem(getCaseStateStorageKey(caseId)) : null;
    if (byIdRaw) {
      const parsed = parsePersistedCaseState(JSON.parse(byIdRaw), caseId);
      if (parsed) return parsed;
    }
    if (shareCode && shareCode.trim()) {
      const byShareRaw = window.localStorage.getItem(
        `${SHARE_STATE_STORAGE_PREFIX}${shareCode.trim().toUpperCase()}`
      );
      if (byShareRaw) {
        const parsed = parsePersistedCaseState(JSON.parse(byShareRaw), caseId);
        if (parsed) return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function loadAllDemoCaseStatesFromStorage(): Record<string, PersistedCaseState> {
  if (typeof window === "undefined") return {};
  const result: Record<string, PersistedCaseState> = {};
  for (const id of BUILTIN_DEMO_CASE_IDS) {
    const state = loadPersistedCaseStateFromStorage(id);
    if (state) {
      result[id] = state;
    }
  }
  return result;
}

export function clearAllDemoCaseStatesFromStorage(): void {
  if (typeof window === "undefined") return;
  try {
    for (const id of BUILTIN_DEMO_CASE_IDS) {
      window.localStorage.removeItem(getCaseStateStorageKey(id));
    }
  } catch {
    // Ignore storage errors safely
  }
}

export function saveActiveSessionCase(
  caseId: string | null,
  shareCode?: string | null
): void {
  if (typeof window === "undefined") return;
  try {
    if (!caseId) {
      window.sessionStorage.removeItem(ACTIVE_SESSION_CASE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      ACTIVE_SESSION_CASE_KEY,
      JSON.stringify({ caseId, shareCode: shareCode || null })
    );
  } catch {
    // Ignore sessionStorage errors safely
  }
}

export function loadActiveSessionCase(): { caseId: string | null; shareCode: string | null } {
  if (typeof window === "undefined") return { caseId: null, shareCode: null };
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_SESSION_CASE_KEY);
    if (!raw) return { caseId: null, shareCode: null };
    const parsed = JSON.parse(raw) as { caseId?: unknown; shareCode?: unknown };
    return {
      caseId: typeof parsed.caseId === "string" && parsed.caseId.trim() ? parsed.caseId.trim() : null,
      shareCode:
        typeof parsed.shareCode === "string" && parsed.shareCode.trim()
          ? parsed.shareCode.trim().toUpperCase()
          : null,
    };
  } catch {
    return { caseId: null, shareCode: null };
  }
}

// ---------- Server-Side Store for Demo Cases (case-1..case-5), isolated per sandbox ----------

const MAX_SERVER_DEMO_STATES = 2000;

const globalForDemoStates = globalThis as typeof globalThis & {
  __gaadiClearDemoCaseStatesV2?: Map<string, PersistedCaseState>;
};

function getDemoStatesStore(): Map<string, PersistedCaseState> {
  if (!globalForDemoStates.__gaadiClearDemoCaseStatesV2) {
    globalForDemoStates.__gaadiClearDemoCaseStatesV2 = new Map();
  }
  return globalForDemoStates.__gaadiClearDemoCaseStatesV2;
}

function demoStateKey(sandboxId: string, caseId: string): string {
  return `${sandboxId}::${caseId.trim().toLowerCase()}`;
}

export function getServerDemoCaseState(
  caseId: string,
  sandboxId: string
): PersistedCaseState | null {
  if (!isBuiltInDemoCaseId(caseId)) return null;
  return getDemoStatesStore().get(demoStateKey(sandboxId, caseId)) ?? null;
}

export function getAllServerDemoCaseStates(sandboxId: string): Record<string, PersistedCaseState> {
  const out: Record<string, PersistedCaseState> = {};
  for (const id of BUILTIN_DEMO_CASE_IDS) {
    const state = getDemoStatesStore().get(demoStateKey(sandboxId, id));
    if (state) out[id] = state;
  }
  return out;
}

export function setServerDemoCaseState(state: PersistedCaseState, sandboxId: string): void {
  if (!isBuiltInDemoCaseId(state.caseId)) return;
  const store = getDemoStatesStore();
  const key = demoStateKey(sandboxId, state.caseId);
  store.delete(key);
  store.set(key, state);
  if (store.size > MAX_SERVER_DEMO_STATES) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
}

export function clearServerDemoCaseState(sandboxId: string, caseId?: string): void {
  const store = getDemoStatesStore();
  if (caseId) {
    store.delete(demoStateKey(sandboxId, caseId));
    return;
  }
  for (const id of BUILTIN_DEMO_CASE_IDS) {
    store.delete(demoStateKey(sandboxId, id));
  }
}
