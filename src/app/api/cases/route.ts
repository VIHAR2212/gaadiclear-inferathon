import { NextRequest, NextResponse } from "next/server";
import {
  buildDuplicateVehicleError,
  canUserAccessDeal,
  canUserEditDealTerms,
  createCustomCaseRecord,
  CreatorRole,
  CustomCaseRecord,
  findExistingVehiclePlateMatch,
  generateShareCode,
  getNextCustomCaseNumber,
  isCustomCaseId,
  normalizeShareCode,
  normalizeVehiclePlateKey,
  parseCustomCaseRecord,
} from "@/lib/cases/custom-cases";
import {
  buildAdaptiveDealCaseDbRow,
  getDealCasesTableColumns,
  getFallbackCasesStore,
  getSupabaseAdminClient,
  isSupabaseConfigured,
  mapDbRowToCustomCase,
  resolveRequestActor,
  setFallbackCasesStore,
} from "@/lib/db/supabase";
import {
  BUILTIN_DEMO_CASE_IDS,
  clearServerDemoCaseState,
  getAllServerDemoCaseStates,
  getServerDemoCaseState,
  isBuiltInDemoCaseId,
} from "@/lib/cases/case-persistence";
import { clearEscrowReleaseMarker, clearUploadedArtifactsForCase } from "@/lib/audit/store";
import { getPresetById } from "@/lib/data/presets";
import { buildEvidenceScope, getSandboxId } from "@/lib/security/sandbox";
import { signCaseRecord } from "@/lib/security/case-record-signature";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import { clearStoredDocumentsForScope } from "@/lib/documents/storage";
import { stripInternalStorageKeys } from "@/lib/documents/types";
import {
  buildUnregisteredEmailError,
  verifyRegisteredUserEmail,
} from "@/lib/auth/verify-registered-email";
import { isGenericPartyPlaceholder } from "@/lib/auth/display-name";
import {
  CASE_STARTED_LOG_ACTION,
  evaluateDealPartyReadiness,
  hasConflictingBuyerSellerIdentity,
  SAME_PARTY_ACCOUNT_ERROR,
} from "@/lib/rules/deal-guardrails";
import { recordCaseAuditLogServer } from "@/lib/logs/server-case-logs";

const BUILTIN_CASE_ID_PATTERN = /^case-[1-5]$/i;

/**
 * Fields that only the server may change (via /api/upload, /api/analyze, /api/approve,
 * /api/escrow/verify, /api/direct-pay, /api/receipts/send). PATCH silently ignores them so
 * older clients that still echo state keep working without being able to forge verification.
 */
const SERVER_OWNED_FIELDS = [
  "verifiedDocs",
  "verified_docs",
  "uploadedArtifacts",
  "uploaded_artifacts",
  "analysisJson",
  "analysis_json",
  "updatedAnalysis",
  "updated_analysis",
  "loanCleared",
  "loan_cleared",
  "clarificationState",
  "clarification_state",
  "dealStatus",
  "deal_status",
  "soldAt",
  "sold_at",
  "escrowStatus",
  "escrow_status",
  "escrowLockedAmount",
  "escrow_locked_amount",
  "directPaymentStatus",
  "direct_payment_status",
  "directPaymentClaim",
  "direct_payment_claim",
  "caseReceipts",
  "case_receipts",
  "uploadedFiles",
  "uploaded_files",
];

function sanitizeCaseForClient(record: CustomCaseRecord): CustomCaseRecord {
  if (!record.uploadedFiles) return record;
  return {
    ...record,
    uploadedFiles: stripInternalStorageKeys(record.uploadedFiles),
  };
}

function resetDemoSandbox(sandboxId: string, caseIds: readonly string[]): void {
  for (const demoId of caseIds) {
    clearServerDemoCaseState(sandboxId, demoId);
    const preset = getPresetById(demoId);
    if (!preset) continue;
    const scope = buildEvidenceScope({
      caseId: demoId,
      sandboxId,
      registrationNumber: preset.expectedResult.vehicle_match.registration_number,
      isBuiltInDemo: true,
    });
    clearUploadedArtifactsForCase(scope);
    clearEscrowReleaseMarker(scope);
    clearStoredDocumentsForScope(scope);
  }
}

export async function GET(req: NextRequest) {
  const queryUserId = req.nextUrl.searchParams.get("userId") ?? "";
  const requestedCaseId = (
    req.nextUrl.searchParams.get("caseId") ??
    req.nextUrl.searchParams.get("id") ??
    ""
  ).trim();
  const actor = await resolveRequestActor(req, queryUserId);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to access private deals." },
      { status: 401 }
    );
  }
  const actorId = actor.userId;
  const sandboxId = getSandboxId(req);

  // Lightweight single-deal sync (used by live auto-sync & Step 2 Refresh button)
  if (requestedCaseId) {
    if (isBuiltInDemoCaseId(requestedCaseId)) {
      const demoState = getServerDemoCaseState(requestedCaseId, sandboxId);
      const publicDemoState = demoState
        ? {
            ...demoState,
            ...(demoState.uploadedFiles
              ? { uploadedFiles: stripInternalStorageKeys(demoState.uploadedFiles) }
              : {}),
          }
        : null;
      return NextResponse.json({
        ok: true,
        supabaseConnected: isSupabaseConfigured(),
        caseId: requestedCaseId,
        demoState: publicDemoState,
      });
    }

    if (!isCustomCaseId(requestedCaseId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid caseId parameter." },
        { status: 400 }
      );
    }

    const supabaseForSingle = getSupabaseAdminClient();
    if (!supabaseForSingle) {
      const found = getFallbackCasesStore().find((item) => item.id === requestedCaseId) ?? null;
      if (!found) {
        return NextResponse.json({ ok: false, error: "Deal case not found." }, { status: 404 });
      }
      if (!canUserAccessDeal(found, actorId || null)) {
        return NextResponse.json(
          { ok: false, error: "You do not have permission to view this private deal." },
          { status: 403 }
        );
      }
      return NextResponse.json({
        ok: true,
        supabaseConnected: false,
        case: sanitizeCaseForClient(signCaseRecord(found)),
      });
    }

    if (!actorId) {
      return NextResponse.json(
        { ok: false, error: "Please sign in to sync this deal." },
        { status: 401 }
      );
    }

    try {
      const { data, error } = await supabaseForSingle
        .from("deal_cases")
        .select("*")
        .eq("id", requestedCaseId)
        .maybeSingle();
      if (error) {
        return NextResponse.json(
          { ok: false, supabaseConnected: false, error: "Could not sync deal right now." },
          { status: 502 }
        );
      }
      const parsed = data ? mapDbRowToCustomCase(data) : null;
      if (!parsed) {
        return NextResponse.json({ ok: false, error: "Deal case not found." }, { status: 404 });
      }
      if (!canUserAccessDeal(parsed, actorId)) {
        return NextResponse.json(
          { ok: false, error: "You do not have permission to view this private deal." },
          { status: 403 }
        );
      }
      return NextResponse.json({
        ok: true,
        supabaseConnected: true,
        case: sanitizeCaseForClient(parsed),
      });
    } catch (err) {
      console.error("Unexpected error in single-case GET /api/cases:", err);
      return NextResponse.json(
        { ok: false, supabaseConnected: false, error: "Could not sync deal right now." },
        { status: 502 }
      );
    }
  }

  const demoStates = getAllServerDemoCaseStates(sandboxId);

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    const visible = getFallbackCasesStore()
      .filter((item) => canUserAccessDeal(item, actorId || null))
      .map((item) => sanitizeCaseForClient(signCaseRecord(item)));
    return NextResponse.json({
      ok: true,
      supabaseConnected: false,
      cases: visible,
      demoStates,
    });
  }

  if (!actorId) {
    return NextResponse.json({
      ok: true,
      supabaseConnected: true,
      cases: [],
      demoStates,
    });
  }

  try {
    // actorId is either a Supabase-verified UUID or a strict demo-<hex> id, so it is safe
    // to embed in the PostgREST filter expression.
    const tableCols = await getDealCasesTableColumns();
    const hasBrokerCol = Boolean(tableCols?.has("broker_user_id"));
    const orFilter = hasBrokerCol
      ? `user_id.eq.${actorId},broker_user_id.eq.${actorId},buyer_user_id.eq.${actorId},seller_user_id.eq.${actorId}`
      : `user_id.eq.${actorId},buyer_user_id.eq.${actorId},seller_user_id.eq.${actorId}`;
    const { data, error } = await supabase
      .from("deal_cases")
      .select("*")
      .or(orFilter)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Supabase GET /api/cases failed:", error.message);
      return NextResponse.json(
        { ok: false, supabaseConnected: false, error: "Could not load your deals right now." },
        { status: 502 }
      );
    }

    const cases: CustomCaseRecord[] = [];
    const seen = new Set<string>();
    for (const row of data || []) {
      const parsed = mapDbRowToCustomCase(row);
      if (parsed && !seen.has(parsed.id) && canUserAccessDeal(parsed, actorId)) {
        seen.add(parsed.id);
        cases.push(sanitizeCaseForClient(parsed));
      }
    }

    return NextResponse.json({ ok: true, supabaseConnected: true, cases, demoStates });
  } catch (err) {
    console.error("Unexpected error in GET /api/cases:", err);
    return NextResponse.json(
      { ok: false, supabaseConnected: false, error: "Could not load your deals right now." },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "cases-create", 15, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const rawId = typeof body?.id === "string" ? body.id.trim() : "";
  if (rawId && BUILTIN_CASE_ID_PATTERN.test(rawId)) {
    return NextResponse.json(
      { ok: false, error: "Built-in demo cases 1 to 5 cannot be modified." },
      { status: 403 }
    );
  }

  const actor = await resolveRequestActor(
    req,
    body?.userId ?? body?.user_id,
    body?.userEmail ?? body?.user_email,
    body?.userName ?? body?.user_name
  );
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to create a deal." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdminClient();
  if (supabase && !actor.userId) {
    return NextResponse.json(
      { ok: false, error: "Please sign in before creating a private deal." },
      { status: 401 }
    );
  }

  const fallbackCases = getFallbackCasesStore();
  let existingCases: CustomCaseRecord[] = [...fallbackCases];
  if (supabase) {
    try {
      const { data } = await supabase
        .from("deal_cases")
        .select("*")
        .order("created_at", { ascending: true });
      if (Array.isArray(data)) {
        const dbCases = data
          .map((row) => {
            const mapped = mapDbRowToCustomCase(row);
            if (mapped) return mapped;
            const rawRow = row as Record<string, unknown>;
            const nested =
              (rawRow.payload ?? rawRow.deal_data ?? rawRow.case_data ?? rawRow.data) as
                | Record<string, unknown>
                | undefined;
            const plate = String(
              rawRow.vehicle_number ??
                rawRow.registration_number ??
                rawRow.reg_number ??
                rawRow.plate_number ??
                nested?.vehicleNumber ??
                ""
            );
            return {
              id: String(rawRow.id || ""),
              caseNumber: Number(rawRow.case_number ?? rawRow.case_no ?? 0),
              shareCode: String(rawRow.share_code || ""),
              vehicleNumber: plate,
            } as CustomCaseRecord;
          })
          .filter((item) => isCustomCaseId(item.id) || Boolean(item.vehicleNumber));
        const byId = new Map<string, CustomCaseRecord>();
        for (const item of fallbackCases) byId.set(item.id, item);
        for (const item of dbCases) byId.set(item.id, item);
        existingCases = Array.from(byId.values());
      }
    } catch {
      // Keep fallback list for case numbering & duplicate checks
    }
  }

  // Duplicate car plate check across ALL users (Supabase deal_cases + in-memory + built-in demo cases)
  const rawVehicleNumber = String(body?.vehicleNumber ?? "");
  const normalizedPlate = normalizeVehiclePlateKey(rawVehicleNumber);
  if (normalizedPlate) {
    const duplicateMatch = findExistingVehiclePlateMatch(normalizedPlate, existingCases, true);
    if (duplicateMatch) {
      return NextResponse.json(
        {
          ok: false,
          code: "DUPLICATE_VEHICLE",
          vehicleNumber: duplicateMatch,
          error: buildDuplicateVehicleError(duplicateMatch),
        },
        { status: 409 }
      );
    }
  }

  const rawCreatorRole = String(body?.creatorRole ?? body?.creator_role ?? "broker").toLowerCase();
  const creatorRole: CreatorRole =
    rawCreatorRole === "buyer"
      ? "buyer"
      : rawCreatorRole === "seller"
      ? "seller"
      : "broker";

  const hasExplicitActorName = Boolean(
    (actor.verified && actor.displayName) ||
      (typeof (body?.userName ?? body?.user_name) === "string" &&
        String(body?.userName ?? body?.user_name).trim().length > 0)
  );
  const resolvedCreatorName = hasExplicitActorName ? actor.displayName : "";

  const explicitSellerName =
    typeof body?.sellerName === "string" ? body.sellerName.trim() : "";
  const explicitBuyerName =
    typeof body?.buyerName === "string" ? body.buyerName.trim() : "";
  const explicitBrokerName =
    typeof (body?.brokerName ?? body?.broker_name) === "string"
      ? String(body?.brokerName ?? body?.broker_name).trim()
      : "";

  const rawSellerEmail =
    typeof (body?.sellerEmail ?? body?.seller_email) === "string"
      ? String(body?.sellerEmail ?? body?.seller_email).trim().toLowerCase()
      : creatorRole === "seller"
      ? actor.userEmail.trim().toLowerCase()
      : "";
  const rawBuyerEmail =
    typeof (body?.buyerEmail ?? body?.buyer_email) === "string"
      ? String(body?.buyerEmail ?? body?.buyer_email).trim().toLowerCase()
      : creatorRole === "buyer"
      ? actor.userEmail.trim().toLowerCase()
      : "";
  const rawBrokerEmail =
    typeof (body?.brokerEmail ?? body?.broker_email) === "string"
      ? String(body?.brokerEmail ?? body?.broker_email).trim().toLowerCase()
      : creatorRole === "broker"
      ? actor.userEmail.trim().toLowerCase()
      : "";

  // Verify every non-empty party email belongs to a registered GaadiClear user (empty "" stays allowed)
  const emailChecks = await Promise.all([
    rawBrokerEmail
      ? verifyRegisteredUserEmail(rawBrokerEmail, {
          callerEmail: actor.userEmail,
          callerDisplayName: actor.displayName,
        })
      : Promise.resolve(null),
    rawBuyerEmail
      ? verifyRegisteredUserEmail(rawBuyerEmail, {
          callerEmail: actor.userEmail,
          callerDisplayName: actor.displayName,
        })
      : Promise.resolve(null),
    rawSellerEmail
      ? verifyRegisteredUserEmail(rawSellerEmail, {
          callerEmail: actor.userEmail,
          callerDisplayName: actor.displayName,
        })
      : Promise.resolve(null),
  ]);

  const [brokerEmailCheck, buyerEmailCheck, sellerEmailCheck] = emailChecks;
  for (const check of emailChecks) {
    if (check && !check.exists) {
      return NextResponse.json(
        {
          ok: false,
          code: "UNREGISTERED_EMAIL",
          email: check.email,
          error: buildUnregisteredEmailError(check.email),
        },
        { status: 422 }
      );
    }
  }

  if (
    hasConflictingBuyerSellerIdentity({
      buyerUserId: creatorRole === "buyer" ? actor.userId : buyerEmailCheck?.userId,
      sellerUserId: creatorRole === "seller" ? actor.userId : sellerEmailCheck?.userId,
      buyerEmail: rawBuyerEmail,
      sellerEmail: rawSellerEmail,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        code: "SAME_BUYER_SELLER",
        error: SAME_PARTY_ACCOUNT_ERROR,
      },
      { status: 400 }
    );
  }

  let boundSellerName =
    creatorRole === "seller" && resolvedCreatorName
      ? resolvedCreatorName
      : explicitSellerName || (creatorRole === "seller" ? actor.displayName : "");
  let boundBuyerName =
    creatorRole === "buyer" && resolvedCreatorName
      ? resolvedCreatorName
      : explicitBuyerName || (creatorRole === "buyer" ? actor.displayName : "");
  let boundBrokerName =
    creatorRole === "broker" && resolvedCreatorName
      ? resolvedCreatorName
      : explicitBrokerName || (creatorRole === "broker" ? actor.displayName : "");

  // Auto-populate party names from verified Supabase Auth display names when not already set
  if (
    sellerEmailCheck?.exists &&
    sellerEmailCheck.displayName &&
    (!boundSellerName || isGenericPartyPlaceholder(boundSellerName))
  ) {
    boundSellerName = sellerEmailCheck.displayName;
  }
  if (
    buyerEmailCheck?.exists &&
    buyerEmailCheck.displayName &&
    (!boundBuyerName || isGenericPartyPlaceholder(boundBuyerName))
  ) {
    boundBuyerName = buyerEmailCheck.displayName;
  }
  if (
    brokerEmailCheck?.exists &&
    brokerEmailCheck.displayName &&
    (!boundBrokerName || isGenericPartyPlaceholder(boundBrokerName))
  ) {
    boundBrokerName = brokerEmailCheck.displayName;
  }

  // Only user-entered terms are accepted. Participants, ids, share codes, verification
  // state and status are always assigned by the server.
  const candidate = createCustomCaseRecord(
    {
      vehicleNumber: rawVehicleNumber,
      carName: String(body?.carName ?? ""),
      sellerName: boundSellerName,
      buyerName: boundBuyerName,
      brokerName: boundBrokerName,
      sellerEmail: rawSellerEmail,
      buyerEmail: rawBuyerEmail,
      brokerEmail: rawBrokerEmail,
      agreedPriceInr: Number(body?.agreedPriceInr),
      tokenPaidInr: Number(body?.tokenPaidInr ?? 0),
      sellerNote: typeof body?.sellerNote === "string" ? body.sellerNote : "",
      creatorRole,
      userId: actor.userId,
      userEmail: actor.userEmail,
      userName: resolvedCreatorName || undefined,
      buyerCanEdit: typeof body?.buyerCanEdit === "boolean" ? body.buyerCanEdit : true,
      sellerCanEdit: typeof body?.sellerCanEdit === "boolean" ? body.sellerCanEdit : false,
    },
    existingCases
  );

  if (!candidate) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Invalid deal case fields. Provide a valid Indian vehicle number, car model, and positive INR price.",
      },
      { status: 400 }
    );
  }

  const existingShareCodes = new Set(
    existingCases.map((c) => normalizeShareCode(c.shareCode || ""))
  );
  let record: CustomCaseRecord = candidate;
  while (existingShareCodes.has(record.shareCode)) {
    record = { ...record, shareCode: generateShareCode() };
  }

  if (!supabase) {
    const nextNum = getNextCustomCaseNumber(getFallbackCasesStore());
    if (getFallbackCasesStore().some((c) => c.id === record.id)) {
      record = { ...record, id: `custom-${nextNum}`, caseNumber: nextNum };
    }
    const signed = signCaseRecord(record);
    setFallbackCasesStore([...getFallbackCasesStore(), signed]);
    return NextResponse.json(
      { ok: true, persisted: "local", supabaseConnected: false, case: signed },
      { status: 201 }
    );
  }

  try {
    const tableCols = await getDealCasesTableColumns();
    let lastError: string | null = null;
    // Retry on primary-key / share-code collisions from concurrent creators
    for (let attempt = 0; attempt < 4; attempt++) {
      const dbRow = buildAdaptiveDealCaseDbRow(record, tableCols);
      const { data, error } = await supabase.from("deal_cases").insert(dbRow).select("*").single();
      if (!error) {
        const saved = mapDbRowToCustomCase(data) ?? record;
        setFallbackCasesStore([
          ...getFallbackCasesStore().filter((c) => c.id !== saved.id),
          saved,
        ]);
        return NextResponse.json(
          {
            ok: true,
            persisted: "supabase",
            supabaseConnected: isSupabaseConfigured(),
            case: saved,
          },
          { status: 201 }
        );
      }
      lastError = error.message;
      if ((error as { code?: string }).code !== "23505") break;
      const nextNum = record.caseNumber + 1 + attempt;
      record = {
        ...record,
        id: `custom-${nextNum}`,
        caseNumber: nextNum,
        shareCode: generateShareCode(),
      };
    }

    console.error("Supabase POST /api/cases failed:", lastError);
    return NextResponse.json(
      {
        ok: false,
        persisted: "error",
        supabaseConnected: false,
        error: "Cloud database save failed. Please try again.",
      },
      { status: 500 }
    );
  } catch (err) {
    console.error("Unexpected error in POST /api/cases:", err);
    return NextResponse.json(
      {
        ok: false,
        persisted: "error",
        supabaseConnected: false,
        error: "Cloud database save failed. Please try again.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const limited = rateLimitOrNull(req, "cases-update", 60, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const sandboxId = getSandboxId(req);

  // Reset built-in demo cases back to the clean fixtures (this browser's sandbox only)
  if (body?.resetAllDemo === true || body?.id === "reset-demo") {
    resetDemoSandbox(sandboxId, BUILTIN_DEMO_CASE_IDS);
    return NextResponse.json({
      ok: true,
      resetDemo: true,
      persisted: "local",
      supabaseConnected: false,
    });
  }

  const caseId = typeof body?.id === "string" ? body.id.trim() : "";
  if (!caseId) {
    return NextResponse.json(
      { ok: false, error: "A valid case id is required." },
      { status: 400 }
    );
  }

  if (isBuiltInDemoCaseId(caseId)) {
    if (body?.resetDemo === true) {
      resetDemoSandbox(sandboxId, [caseId]);
      return NextResponse.json({ ok: true, resetDemo: true, caseId });
    }
    // Demo verification state is written only by /api/upload, /api/analyze & /api/approve.
    return NextResponse.json({
      ok: true,
      persisted: "local",
      supabaseConnected: false,
      demoState: getServerDemoCaseState(caseId, sandboxId),
      ignoredFields: SERVER_OWNED_FIELDS.filter((key) => body[key] !== undefined),
    });
  }

  if (!isCustomCaseId(caseId)) {
    return NextResponse.json(
      { ok: false, error: "Invalid custom case id." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(
    req,
    body?.userId ?? body?.user_id,
    body?.userEmail ?? body?.user_email,
    body?.userName ?? body?.user_name
  );
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to update this deal." },
      { status: 401 }
    );
  }
  const supabase = getSupabaseAdminClient();

  let existing: CustomCaseRecord | null = null;
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("deal_cases")
        .select("*")
        .eq("id", caseId)
        .maybeSingle();
      if (!error && data) {
        existing = mapDbRowToCustomCase(data);
      }
    } catch {
      // Not found below
    }
  } else {
    existing = getFallbackCasesStore().find((c) => c.id === caseId) ?? null;
  }

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Deal case not found." }, { status: 404 });
  }

  if (existing.userId ? !canUserAccessDeal(existing, actor.userId || null) : Boolean(supabase)) {
    return NextResponse.json(
      { ok: false, error: "You do not have permission to update this deal." },
      { status: 403 }
    );
  }

  const isCreator = existing.userId
    ? Boolean(actor.userId) && existing.userId === actor.userId
    : !supabase;
  const isJoinedBroker = Boolean(actor.userId) && existing.brokerUserId === actor.userId;
  const canManagePermissions = isCreator || isJoinedBroker;
  const wantsPermissionToggle =
    typeof body?.buyerCanEdit === "boolean" ||
    typeof body?.sellerCanEdit === "boolean" ||
    typeof body?.buyer_can_edit === "boolean" ||
    typeof body?.seller_can_edit === "boolean";

  if (wantsPermissionToggle && existing.dealStatus === "SOLD") {
    return NextResponse.json(
      { ok: false, error: "This vehicle deal is marked SOLD and permissions are permanently locked." },
      { status: 409 }
    );
  }

  if (wantsPermissionToggle && !canManagePermissions) {
    return NextResponse.json(
      { ok: false, error: "Only the deal creator or verified Broker can change edit permissions." },
      { status: 403 }
    );
  }

  const wantsTermsEdit =
    body?.agreedPriceInr !== undefined ||
    body?.tokenPaidInr !== undefined ||
    body?.sellerNote !== undefined ||
    body?.carName !== undefined ||
    body?.sellerName !== undefined ||
    body?.buyerName !== undefined ||
    body?.sellerEmail !== undefined ||
    body?.seller_email !== undefined ||
    body?.buyerEmail !== undefined ||
    body?.buyer_email !== undefined ||
    body?.brokerEmail !== undefined ||
    body?.broker_email !== undefined;

  if (wantsTermsEdit && existing.dealStatus === "SOLD") {
    return NextResponse.json(
      { ok: false, error: "This vehicle deal is marked SOLD and terms are permanently locked." },
      { status: 409 }
    );
  }

  if (wantsTermsEdit && !canUserEditDealTerms(existing, actor.userId || null)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "View & Upload Mode: creator approval is required before you can edit deal terms.",
      },
      { status: 403 }
    );
  }

  const pick = <T,>(camel: unknown, snake: unknown, fallback: T): T =>
    (camel !== undefined ? camel : snake !== undefined ? snake : fallback) as T;

  const hasSellerEmailPatch = body?.sellerEmail !== undefined || body?.seller_email !== undefined;
  const hasBuyerEmailPatch = body?.buyerEmail !== undefined || body?.buyer_email !== undefined;
  const hasBrokerEmailPatch = body?.brokerEmail !== undefined || body?.broker_email !== undefined;

  const nextSellerEmail = hasSellerEmailPatch
    ? String(body?.sellerEmail ?? body?.seller_email ?? "").trim()
    : existing.sellerEmail || "";
  const nextBuyerEmail = hasBuyerEmailPatch
    ? String(body?.buyerEmail ?? body?.buyer_email ?? "").trim()
    : existing.buyerEmail || "";
  const nextBrokerEmail = hasBrokerEmailPatch
    ? String(body?.brokerEmail ?? body?.broker_email ?? "").trim()
    : existing.brokerEmail || "";

  // Verify any newly assigned or modified party emails against active registered GaadiClear users
  const emailVerifyOpts = {
    callerEmail: actor.userEmail,
    callerDisplayName: actor.displayName,
  };
  const [sellerEmailCheck, buyerEmailCheck, brokerEmailCheck] = await Promise.all([
    hasSellerEmailPatch &&
    nextSellerEmail &&
    nextSellerEmail.toLowerCase() !== (existing.sellerEmail || "").toLowerCase()
      ? verifyRegisteredUserEmail(nextSellerEmail, emailVerifyOpts)
      : Promise.resolve(null),
    hasBuyerEmailPatch &&
    nextBuyerEmail &&
    nextBuyerEmail.toLowerCase() !== (existing.buyerEmail || "").toLowerCase()
      ? verifyRegisteredUserEmail(nextBuyerEmail, emailVerifyOpts)
      : Promise.resolve(null),
    hasBrokerEmailPatch &&
    nextBrokerEmail &&
    nextBrokerEmail.toLowerCase() !== (existing.brokerEmail || "").toLowerCase()
      ? verifyRegisteredUserEmail(nextBrokerEmail, emailVerifyOpts)
      : Promise.resolve(null),
  ]);

  if (sellerEmailCheck && !sellerEmailCheck.exists) {
    return NextResponse.json(
      { ok: false, error: buildUnregisteredEmailError(nextSellerEmail), field: "sellerEmail" },
      { status: 400 }
    );
  }
  if (buyerEmailCheck && !buyerEmailCheck.exists) {
    return NextResponse.json(
      { ok: false, error: buildUnregisteredEmailError(nextBuyerEmail), field: "buyerEmail" },
      { status: 400 }
    );
  }
  if (brokerEmailCheck && !brokerEmailCheck.exists) {
    return NextResponse.json(
      { ok: false, error: buildUnregisteredEmailError(nextBrokerEmail), field: "brokerEmail" },
      { status: 400 }
    );
  }

  let nextSellerName =
    typeof body?.sellerName === "string" ? body.sellerName : existing.sellerName;
  let nextBuyerName =
    typeof body?.buyerName === "string" ? body.buyerName : existing.buyerName;

  if (
    sellerEmailCheck?.exists &&
    sellerEmailCheck.displayName &&
    (!nextSellerName || isGenericPartyPlaceholder(nextSellerName))
  ) {
    nextSellerName = sellerEmailCheck.displayName;
  }
  if (
    buyerEmailCheck?.exists &&
    buyerEmailCheck.displayName &&
    (!nextBuyerName || isGenericPartyPlaceholder(nextBuyerName))
  ) {
    nextBuyerName = buyerEmailCheck.displayName;
  }

  const nextSellerUserId =
    sellerEmailCheck?.exists && sellerEmailCheck.userId && !existing.sellerUserId
      ? sellerEmailCheck.userId
      : existing.sellerUserId;
  const nextBuyerUserId =
    buyerEmailCheck?.exists && buyerEmailCheck.userId && !existing.buyerUserId
      ? buyerEmailCheck.userId
      : existing.buyerUserId;

  if (
    hasConflictingBuyerSellerIdentity({
      buyerUserId: nextBuyerUserId,
      sellerUserId: nextSellerUserId,
      buyerEmail: nextBuyerEmail,
      sellerEmail: nextSellerEmail,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        code: "SAME_BUYER_SELLER",
        error: SAME_PARTY_ACCOUNT_ERROR,
      },
      { status: 400 }
    );
  }

  const wasReadyBefore = evaluateDealPartyReadiness(existing, {
    isCustomCase: true,
  }).hasBothParties;

  const updated = parseCustomCaseRecord({
    ...existing,
    buyerCanEdit:
      typeof (body?.buyerCanEdit ?? body?.buyer_can_edit) === "boolean"
        ? pick(body?.buyerCanEdit, body?.buyer_can_edit, existing.buyerCanEdit)
        : existing.buyerCanEdit,
    sellerCanEdit:
      typeof (body?.sellerCanEdit ?? body?.seller_can_edit) === "boolean"
        ? pick(body?.sellerCanEdit, body?.seller_can_edit, existing.sellerCanEdit)
        : existing.sellerCanEdit,
    agreedPriceInr:
      body?.agreedPriceInr !== undefined ? Number(body.agreedPriceInr) : existing.agreedPriceInr,
    tokenPaidInr:
      body?.tokenPaidInr !== undefined ? Number(body.tokenPaidInr) : existing.tokenPaidInr,
    sellerNote: typeof body?.sellerNote === "string" ? body.sellerNote : existing.sellerNote,
    carName: typeof body?.carName === "string" ? body.carName : existing.carName,
    sellerName: nextSellerName,
    buyerName: nextBuyerName,
    sellerEmail: nextSellerEmail,
    buyerEmail: nextBuyerEmail,
    brokerEmail: nextBrokerEmail,
    ...(sellerEmailCheck?.exists && sellerEmailCheck.userId && !existing.sellerUserId
      ? { sellerUserId: sellerEmailCheck.userId }
      : {}),
    ...(buyerEmailCheck?.exists && buyerEmailCheck.userId && !existing.buyerUserId
      ? { buyerUserId: buyerEmailCheck.userId }
      : {}),
    ...(brokerEmailCheck?.exists && brokerEmailCheck.userId && !existing.brokerUserId
      ? { brokerUserId: brokerEmailCheck.userId }
      : {}),
  });

  if (!updated) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid deal update values. Ensure token paid does not exceed agreed price.",
      },
      { status: 400 }
    );
  }

  const ignoredFields = SERVER_OWNED_FIELDS.filter((key) => body[key] !== undefined);
  const signed = signCaseRecord(updated);
  const isNowReady = evaluateDealPartyReadiness(signed, { isCustomCase: true }).hasBothParties;

  const maybeRecordCaseStartedLog = async (targetCase: CustomCaseRecord) => {
    if (wasReadyBefore || !isNowReady) return null;
    const { entry } = await recordCaseAuditLogServer(
      {
        caseId: targetCase.id,
        role: isCreator && targetCase.creatorRole === "buyer" ? "buyer" : isCreator && targetCase.creatorRole === "seller" ? "seller" : "broker",
        actorEmail: actor.userEmail || targetCase.userEmail || "system@gaadiclear.in",
        actorName: actor.displayName || "Deal Coordinator",
        shareCode: targetCase.shareCode,
        action: CASE_STARTED_LOG_ACTION,
        details: `Buyer (${targetCase.buyerName || targetCase.buyerEmail || "Verified Buyer"}) and Seller (${targetCase.sellerName || targetCase.sellerEmail || "Verified Seller"}) are both present · Deal Room workflow unlocked.`,
      },
      { sandboxId: getSandboxId(req) }
    );
    return entry;
  };

  if (!supabase) {
    setFallbackCasesStore([
      ...getFallbackCasesStore().filter((c) => c.id !== signed.id),
      signed,
    ]);
    const caseStartedLog = await maybeRecordCaseStartedLog(signed);
    return NextResponse.json({
      ok: true,
      persisted: "local",
      supabaseConnected: false,
      case: signed,
      ignoredFields,
      ...(caseStartedLog ? { caseStartedLog } : {}),
    });
  }

  try {
    const tableCols = await getDealCasesTableColumns();
    const fullAdaptive = buildAdaptiveDealCaseDbRow(signed, tableCols);
    delete fullAdaptive.id;
    delete fullAdaptive.created_at;
    delete fullAdaptive.share_code;
    const { data, error } = await supabase
      .from("deal_cases")
      .update(fullAdaptive)
      .eq("id", signed.id)
      .select("*")
      .single();

    if (error) {
      console.error("Supabase PATCH /api/cases failed:", error.message);
      return NextResponse.json(
        { ok: false, supabaseConnected: false, error: "Could not save the deal update." },
        { status: 502 }
      );
    }

    const saved = mapDbRowToCustomCase(data) ?? signed;
    setFallbackCasesStore([
      ...getFallbackCasesStore().filter((c) => c.id !== saved.id),
      saved,
    ]);
    const caseStartedLog = await maybeRecordCaseStartedLog(saved);
    return NextResponse.json({
      ok: true,
      persisted: "supabase",
      supabaseConnected: true,
      case: saved,
      ignoredFields,
      ...(caseStartedLog ? { caseStartedLog } : {}),
    });
  } catch (err) {
    console.error("Unexpected error in PATCH /api/cases:", err);
    return NextResponse.json(
      { ok: false, supabaseConnected: false, error: "Could not save the deal update." },
      { status: 502 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";
  const queryUserId = req.nextUrl.searchParams.get("userId") || "";
  const actor = await resolveRequestActor(req, queryUserId);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to delete this deal." },
      { status: 401 }
    );
  }

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "A custom case id query parameter is required." },
      { status: 400 }
    );
  }

  if (BUILTIN_CASE_ID_PATTERN.test(id)) {
    return NextResponse.json(
      { ok: false, error: "Built-in demo cases 1 to 5 are protected and cannot be deleted." },
      { status: 403 }
    );
  }

  if (!isCustomCaseId(id)) {
    return NextResponse.json(
      { ok: false, error: "Invalid custom case id." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdminClient();

  if (supabase) {
    try {
      const { data: existingRow } = await supabase
        .from("deal_cases")
        .select("id, user_id")
        .eq("id", id)
        .maybeSingle();

      if (!existingRow) {
        return NextResponse.json({ ok: false, error: "Deal case not found." }, { status: 404 });
      }

      if (!actor.userId || existingRow.user_id !== actor.userId) {
        return NextResponse.json(
          { ok: false, error: "Only the deal creator can delete this case." },
          { status: 403 }
        );
      }

      const { error } = await supabase.from("deal_cases").delete().eq("id", id);
      if (error) {
        console.error("Supabase DELETE /api/cases failed:", error.message);
        return NextResponse.json(
          { ok: false, error: "Failed to delete case from database." },
          { status: 500 }
        );
      }

      setFallbackCasesStore(getFallbackCasesStore().filter((item) => item.id !== id));
      return NextResponse.json({ ok: true, deletedId: id, supabaseConnected: true });
    } catch (err) {
      console.error("Unexpected error in DELETE /api/cases:", err);
      return NextResponse.json(
        { ok: false, error: "Failed to delete case from database." },
        { status: 500 }
      );
    }
  }

  const existingLocal = getFallbackCasesStore().find((item) => item.id === id);
  if (existingLocal?.userId && existingLocal.userId !== actor.userId) {
    return NextResponse.json(
      { ok: false, error: "Only the deal creator can delete this case." },
      { status: 403 }
    );
  }

  setFallbackCasesStore(getFallbackCasesStore().filter((item) => item.id !== id));
  return NextResponse.json({ ok: true, deletedId: id, supabaseConnected: false });
}
