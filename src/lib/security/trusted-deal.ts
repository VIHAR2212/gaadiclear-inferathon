import type { DealAnalysisResult, DemoCasePreset } from "@/types/deal";
import { getPresetById } from "@/lib/data/presets";
import {
  ActiveDealRole,
  buildCustomCasePreset,
  canUserAccessDeal,
  CustomCaseRecord,
  EscrowPaymentStatus,
  isCustomCaseId,
  parseCaseReceiptsList,
  parseCustomCaseRecord,
  resolveServerDealRole,
} from "@/lib/cases/custom-cases";
import type {
  DirectPaymentClaim,
  DirectPaymentStatus,
} from "@/lib/rules/deal-guardrails";
import {
  getServerDemoCaseState,
  isBuiltInDemoCaseId,
  mergePersistedCaseStates,
  mergePersistedStateIntoPreset,
  parsePersistedCaseState,
  PersistedCaseState,
  setServerDemoCaseState,
} from "@/lib/cases/case-persistence";
import {
  findCustomCaseById,
  getFallbackCasesStore,
  isSupabaseConfigured,
  persistCustomCaseRecord,
  ResolvedRequestActor,
  setFallbackCasesStore,
} from "@/lib/db/supabase";
import {
  DealClearanceClaim,
  getUploadedArtifactsForCase,
  isEscrowAlreadyReleased,
  issueDealStateToken,
  saveVerifiedDealState,
  verifyDealStateToken,
} from "@/lib/audit/store";
import { analyzeDealCase, ClarificationReply } from "@/lib/sie/pipeline";
import { evaluateDealClearance } from "@/lib/security/document-firewall";
import {
  artifactIdsWithKind,
  resolveTrustedCaseState,
  TrustedCaseState,
} from "@/lib/security/evidence";
import { buildEvidenceScope, getSandboxId } from "@/lib/security/sandbox";
import {
  isCaseRecordSignatureValid,
  signCaseRecord,
} from "@/lib/security/case-record-signature";
import type { OfficialReceiptRecord } from "@/lib/receipts/email-receipts";
import {
  mergeUploadedDocuments,
  UploadedDocumentMeta,
} from "@/lib/documents/types";
import { getStoredDocumentsMetaForScope } from "@/lib/documents/storage";

/**
 * Server-side view of a deal, assembled ONLY from server-owned data:
 *   - built-in demo fixtures or the stored custom deal record,
 *   - verification state rebuilt from signed evidence attestations,
 *   - the caller's role derived from their verified identity.
 * Client-supplied flags, analysis JSON, roles, and amounts are never consulted.
 */
export interface DealContext {
  caseId: string;
  isCustom: boolean;
  sandboxId: string;
  scope: string;
  record: CustomCaseRecord | null;
  serverRole: ActiveDealRole | null;
  trusted: TrustedCaseState;
  preset: DemoCasePreset;
  dealStatus: "ACTIVE" | "SOLD";
  demoState: PersistedCaseState | null;
}

export type DealContextResult =
  | { ok: true; ctx: DealContext }
  | { ok: false; status: number; error: string };

function normalizeReg(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function applyTrustedFlags(base: DemoCasePreset, trusted: TrustedCaseState): DemoCasePreset {
  return mergePersistedStateIntoPreset(base, {
    caseId: base.id,
    verifiedDocs: { ...trusted.verifiedDocs, uploadedItems: [] },
    updatedAt: new Date().toISOString(),
  });
}

export async function resolveDealContext(
  req: Request | null | undefined,
  params: {
    caseId: string;
    actor: ResolvedRequestActor;
    clientCustomCase?: unknown;
    clientState?: unknown;
  }
): Promise<DealContextResult> {
  const caseId = (params.caseId || "").trim();
  const sandboxId = getSandboxId(req);

  if (isBuiltInDemoCaseId(caseId)) {
    const base = getPresetById(caseId);
    if (!base) return { ok: false, status: 404, error: "Unknown demo case." };
    const scope = buildEvidenceScope({
      caseId,
      sandboxId,
      registrationNumber: base.expectedResult.vehicle_match.registration_number,
      isBuiltInDemo: true,
    });
    const demoState = getServerDemoCaseState(caseId, sandboxId);
    const clientState = parsePersistedCaseState(params.clientState, caseId);
    const trusted = resolveTrustedCaseState(scope, [
      demoState,
      { uploadedArtifacts: getUploadedArtifactsForCase(scope) },
      clientState,
    ]);
    const dealStatus =
      demoState?.dealStatus === "SOLD" || isEscrowAlreadyReleased(scope) ? "SOLD" : "ACTIVE";
    return {
      ok: true,
      ctx: {
        caseId,
        isCustom: false,
        sandboxId,
        scope,
        record: null,
        serverRole: null,
        trusted,
        preset: applyTrustedFlags(base, trusted),
        dealStatus,
        demoState,
      },
    };
  }

  if (!isCustomCaseId(caseId)) {
    return { ok: false, status: 400, error: "A valid caseId is required." };
  }

  const clientRecord = parseCustomCaseRecord(params.clientCustomCase);
  const matchingClientRecord = clientRecord && clientRecord.id === caseId ? clientRecord : null;

  let record = await findCustomCaseById(caseId);
  if (!record && !isSupabaseConfigured() && isCaseRecordSignatureValid(matchingClientRecord)) {
    // Offline multi-instance fallback: accept only a record this server signed.
    record = matchingClientRecord;
    setFallbackCasesStore([
      ...getFallbackCasesStore().filter((item) => item.id !== caseId),
      matchingClientRecord!,
    ]);
  }
  if (!record) {
    return {
      ok: false,
      status: 404,
      error: "This deal was not found on the server. Refresh or re-open the deal room.",
    };
  }

  if (record.userId) {
    if (!canUserAccessDeal(record, params.actor.userId || null)) {
      return { ok: false, status: 403, error: "You do not have permission to access this private deal." };
    }
  } else if (isSupabaseConfigured()) {
    return { ok: false, status: 403, error: "This deal has no verified owner and cannot be used." };
  }

  const scope = buildEvidenceScope({
    caseId,
    sandboxId,
    registrationNumber: normalizeReg(record.vehicleNumber),
    isBuiltInDemo: false,
  });
  const trusted = resolveTrustedCaseState(scope, [
    {
      verifiedDocs: record.verifiedDocs,
      uploadedArtifacts: record.uploadedArtifacts,
      clarificationState: record.clarificationState,
    },
    { uploadedArtifacts: getUploadedArtifactsForCase(scope) },
    matchingClientRecord
      ? {
          verifiedDocs: matchingClientRecord.verifiedDocs,
          uploadedArtifacts: matchingClientRecord.uploadedArtifacts,
          clarificationState: matchingClientRecord.clarificationState,
        }
      : null,
  ]);

  const trustedRecord: CustomCaseRecord = {
    ...record,
    verifiedDocs: trusted.verifiedDocs,
    loanCleared: trusted.verifiedDocs.nocVerified,
    clarificationState: trusted.clarification ?? undefined,
    analysisJson: undefined,
    uploadedArtifacts: trusted.uploadedArtifacts,
  };

  return {
    ok: true,
    ctx: {
      caseId,
      isCustom: true,
      sandboxId,
      scope,
      record,
      serverRole: resolveServerDealRole(record, params.actor.userId || null),
      trusted,
      preset: applyTrustedFlags(buildCustomCasePreset(trustedRecord), trusted),
      dealStatus: record.dealStatus === "SOLD" || isEscrowAlreadyReleased(scope) ? "SOLD" : "ACTIVE",
      demoState: null,
    },
  };
}

export function evaluateContextClearance(
  ctx: DealContext,
  analysis: DealAnalysisResult
): DealClearanceClaim {
  const clearance = evaluateDealClearance({
    analysis,
    // Server fixtures only: uploaded documents count solely through their signed evidence
    // kinds (verifiedDocs), so an RC upload can never satisfy the insurance check via text.
    artifacts: ctx.preset.artifacts,
    dealStatus: ctx.dealStatus,
    isCustomCase: ctx.isCustom,
    clarificationState: ctx.trusted.clarification,
    verifiedDocs: ctx.trusted.verifiedDocs,
  });
  return { cleared: clearance.isDealFullyCleared, missing: clearance.missingCheckNames };
}

export function clarificationReplyFromTrusted(ctx: DealContext): ClarificationReply | undefined {
  if (!ctx.trusted.clarification) return undefined;
  return {
    confirmThirdPartySender: true,
    challanSplit: ctx.trusted.clarification.selectedChallanSplit,
  };
}

/**
 * Runs the SIE pipeline over the trusted context and issues a signed deal-state token that
 * embeds the server-evaluated clearance result.
 */
export async function analyzeWithContext(
  ctx: DealContext,
  options?: { customMessage?: string; clarificationReply?: ClarificationReply }
): Promise<{ result: DealAnalysisResult; clearance: DealClearanceClaim; dealStateToken: string }> {
  const reply = options?.clarificationReply ?? clarificationReplyFromTrusted(ctx);
  const raw = await analyzeDealCase(
    ctx.preset,
    options?.customMessage,
    ctx.trusted.uploadedArtifacts,
    reply,
    {
      rcArtifactIds: artifactIdsWithKind(ctx.trusted, "RC"),
      nocArtifactIds: artifactIdsWithKind(ctx.trusted, "FORM_35_NOC"),
    }
  );
  const result = saveVerifiedDealState(ctx.caseId, raw);
  const clearance = evaluateContextClearance(ctx, result);
  const dealStateToken = issueDealStateToken(ctx.caseId, result, { scope: ctx.scope, clearance });
  return { result, clearance, dealStateToken };
}

/**
 * Persists server-derived state for the deal (demo sandbox memory or the custom deal row).
 * Returns the updated custom record (signed for offline sync) when applicable.
 */
export async function persistContextState(
  ctx: DealContext,
  extra?: {
    analysis?: DealAnalysisResult;
    dealStatus?: "SOLD";
    soldAt?: string;
    escrowStatus?: EscrowPaymentStatus;
    escrowLockedAmount?: number;
    directPaymentStatus?: DirectPaymentStatus;
    directPaymentClaim?: DirectPaymentClaim | null;
    caseReceipts?: OfficialReceiptRecord[];
    uploadedFile?: UploadedDocumentMeta | null;
  }
): Promise<CustomCaseRecord | null> {
  const scopeFiles = getStoredDocumentsMetaForScope(ctx.scope);

  if (!ctx.isCustom) {
    const mergedFiles = mergeUploadedDocuments(
      ctx.demoState?.uploadedFiles,
      scopeFiles,
      extra?.uploadedFile ? [extra.uploadedFile] : undefined
    );
    const merged = mergePersistedCaseStates(ctx.demoState, {
      caseId: ctx.caseId,
      verifiedDocs: ctx.trusted.verifiedDocs,
      uploadedArtifacts: ctx.trusted.uploadedArtifacts,
      ...(mergedFiles.length > 0 ? { uploadedFiles: mergedFiles } : {}),
      ...(ctx.trusted.clarification ? { clarificationState: ctx.trusted.clarification } : {}),
      ...(extra?.analysis ? { updatedAnalysis: extra.analysis } : {}),
      ...(extra?.dealStatus ? { dealStatus: extra.dealStatus, soldAt: extra.soldAt ?? null } : {}),
      ...(extra?.escrowStatus ? { escrowStatus: extra.escrowStatus } : {}),
      ...(extra?.escrowLockedAmount !== undefined
        ? { escrowLockedAmount: extra.escrowLockedAmount }
        : {}),
      ...(extra?.directPaymentStatus !== undefined
        ? { directPaymentStatus: extra.directPaymentStatus }
        : {}),
      ...(extra?.directPaymentClaim !== undefined
        ? { directPaymentClaim: extra.directPaymentClaim }
        : {}),
      ...(extra?.caseReceipts ? { caseReceipts: extra.caseReceipts } : {}),
    });
    setServerDemoCaseState(merged, ctx.sandboxId);
    ctx.demoState = merged;
    return null;
  }

  const latest = (await findCustomCaseById(ctx.caseId)) ?? ctx.record;
  if (!latest) return null;
  const mergedReceipts = extra?.caseReceipts
    ? parseCaseReceiptsList([...(latest.caseReceipts ?? []), ...extra.caseReceipts])
    : latest.caseReceipts;
  const mergedFiles = mergeUploadedDocuments(
    latest.uploadedFiles,
    scopeFiles,
    extra?.uploadedFile ? [extra.uploadedFile] : undefined
  );
  const updated: CustomCaseRecord = {
    ...latest,
    verifiedDocs: ctx.trusted.verifiedDocs,
    uploadedArtifacts: ctx.trusted.uploadedArtifacts,
    ...(mergedFiles.length > 0 ? { uploadedFiles: mergedFiles } : {}),
    loanCleared: ctx.trusted.verifiedDocs.nocVerified,
    ...(ctx.trusted.clarification ? { clarificationState: ctx.trusted.clarification } : {}),
    ...(extra?.analysis ? { analysisJson: extra.analysis } : {}),
    ...(extra?.dealStatus === "SOLD"
      ? { dealStatus: "SOLD" as const, soldAt: latest.soldAt || extra.soldAt || new Date().toISOString() }
      : {}),
    ...(extra?.escrowStatus ? { escrowStatus: extra.escrowStatus } : {}),
    ...(extra?.escrowLockedAmount !== undefined
      ? { escrowLockedAmount: extra.escrowLockedAmount }
      : {}),
    ...(extra?.directPaymentStatus !== undefined
      ? { directPaymentStatus: extra.directPaymentStatus }
      : {}),
    ...(extra?.directPaymentClaim !== undefined
      ? { directPaymentClaim: extra.directPaymentClaim }
      : {}),
    ...(mergedReceipts ? { caseReceipts: mergedReceipts } : {}),
  };
  const signed = signCaseRecord(updated);
  await persistCustomCaseRecord(signed);
  ctx.record = signed;
  return signed;
}

/**
 * Returns the deal snapshot an approval/payment acts on: the signed dealStateToken the user
 * reviewed (must belong to this exact deal scope), or, when no token is supplied, a fresh
 * server-side evaluation of the trusted context.
 */
export async function resolveDealSnapshot(
  ctx: DealContext,
  params: { dealId: string; caseId: string; dealStateToken?: string }
): Promise<
  | { ok: true; deal: DealAnalysisResult; clearance: DealClearanceClaim | null; fromToken: boolean }
  | { ok: false; status: number; error: string }
> {
  if (params.dealStateToken) {
    const check = verifyDealStateToken(params.dealStateToken, params.dealId, params.caseId);
    if (!check.valid) return { ok: false, status: 400, error: check.error };
    if (check.payload.scope !== ctx.scope) {
      return { ok: false, status: 400, error: "Deal state token does not belong to this deal." };
    }
    return { ok: true, deal: check.deal, clearance: check.payload.clearance, fromToken: true };
  }
  const fresh = await analyzeWithContext(ctx);
  if (fresh.result.deal_id !== params.dealId) {
    return {
      ok: false,
      status: 404,
      error: `Unknown or mismatched dealId '${params.dealId}'. Approval denied.`,
    };
  }
  return { ok: true, deal: fresh.result, clearance: fresh.clearance, fromToken: false };
}
