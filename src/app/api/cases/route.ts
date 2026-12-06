import { NextRequest, NextResponse } from "next/server";
import {
  canUserAccessDeal,
  canUserEditDealTerms,
  createCustomCaseRecord,
  CreatorRole,
  CustomCaseRecord,
  generateShareCode,
  getNextCustomCaseNumber,
  isCustomCaseId,
  isValidShareCode,
  mergeArtifactsById,
  normalizeShareCode,
  parseCaseReceiptsList,
  parseCustomCaseRecord,
  parseVerifiedDocsSnapshot,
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
  mergePersistedCaseStates,
  parseClarificationState,
  parsePersistedCaseState,
  PersistedCaseState,
  setServerDemoCaseState,
} from "@/lib/cases/case-persistence";
import { clearUploadedArtifactsForCase } from "@/lib/audit/store";
import { getPresetById } from "@/lib/data/presets";
import { DEMO_CASE_PARTIES } from "@/lib/cases/custom-cases";

const BUILTIN_CASE_ID_PATTERN = /^case-[1-5]$/i;

function extractDemoStateFromDbRow(row: Record<string, unknown>): PersistedCaseState | null {
  const caseId = typeof row.id === "string" ? row.id.trim() : "";
  if (!isBuiltInDemoCaseId(caseId)) return null;
  const rawAnalysis =
    row.analysis_json && typeof row.analysis_json === "object"
      ? (row.analysis_json as Record<string, unknown>)
      : null;
  const sync =
    rawAnalysis && rawAnalysis._gaadiclear_sync && typeof rawAnalysis._gaadiclear_sync === "object"
      ? (rawAnalysis._gaadiclear_sync as Record<string, unknown>)
      : null;

  return parsePersistedCaseState(
    {
      caseId,
      verifiedDocs: row.verified_docs ?? sync?.verifiedDocs,
      uploadedArtifacts: row.uploaded_artifacts ?? sync?.uploadedArtifacts,
      clarificationState: row.clarification_state ?? sync?.clarificationState,
      updatedAnalysis: rawAnalysis,
      dealStatus: row.deal_status ?? sync?.dealStatus,
      soldAt: row.sold_at ?? sync?.soldAt,
      caseReceipts: row.case_receipts ?? sync?.caseReceipts,
      updatedAt:
        typeof sync?.updatedAt === "string"
          ? sync.updatedAt
          : typeof row.created_at === "string"
          ? row.created_at
          : new Date().toISOString(),
    },
    caseId
  );
}

async function fetchPersistedDemoStates(): Promise<Record<string, PersistedCaseState>> {
  const merged: Record<string, PersistedCaseState> = getAllServerDemoCaseStates();
  const supabase = getSupabaseAdminClient();
  if (!supabase) return merged;

  try {
    const { data, error } = await supabase
      .from("deal_cases")
      .select("*")
      .in("id", [...BUILTIN_DEMO_CASE_IDS]);
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const parsed = extractDemoStateFromDbRow(row as Record<string, unknown>);
        if (parsed) {
          merged[parsed.caseId] = merged[parsed.caseId]
            ? mergePersistedCaseStates(parsed, merged[parsed.caseId])
            : parsed;
        }
      }
    }
  } catch {
    // Keep in-memory fallback demo states cleanly
  }
  return merged;
}

async function persistDemoStateToSupabase(state: PersistedCaseState): Promise<boolean> {
  const supabase = getSupabaseAdminClient();
  if (!supabase || !isBuiltInDemoCaseId(state.caseId)) return false;

  try {
    const preset = getPresetById(state.caseId);
    const party = DEMO_CASE_PARTIES[state.caseId];
    const caseNum = Number(state.caseId.replace("case-", "")) || 1;
    const analysisForMeta = state.updatedAnalysis ?? preset?.expectedResult;
    const regNo =
      analysisForMeta?.vehicle_match.registration_number ||
      party?.vehicleNumber ||
      "MH12AB4589";
    const tableCols = await getDealCasesTableColumns();

    const syntheticRecord: CustomCaseRecord = {
      id: state.caseId,
      caseNumber: caseNum,
      title: preset?.title || `Demo Case ${caseNum}`,
      vehicleNumber: regNo,
      carName: party?.carName || analysisForMeta?.vehicle_match.model_name || "Demo Vehicle",
      sellerName: party?.sellerName || "Registered Owner",
      buyerName: party?.buyerName || "Verified Buyer",
      agreedPriceInr: analysisForMeta?.extracted_records.agreed_price_inr || 500000,
      tokenPaidInr: analysisForMeta?.extracted_records.token_paid_upi_inr || 0,
      sellerNote: "Built-in Judge Demo Case",
      createdAt: state.updatedAt || new Date().toISOString(),
      userId: "",
      userEmail: "demo@gaadiclear.in",
      creatorRole: "broker",
      shareCode: `DEMOCASE0${caseNum}`.slice(0, 10),
      buyerUserId: null,
      sellerUserId: null,
      buyerCanEdit: true,
      sellerCanEdit: false,
      loanCleared: Boolean(state.verifiedDocs?.nocVerified),
      dealStatus: state.dealStatus ?? "ACTIVE",
      soldAt: state.soldAt ?? null,
      verifiedDocs: state.verifiedDocs,
      clarificationState: state.clarificationState ?? undefined,
      caseReceipts: state.caseReceipts,
      analysisJson: state.updatedAnalysis ?? preset?.expectedResult ?? null,
      uploadedArtifacts: state.uploadedArtifacts,
    };

    const dbRow = buildAdaptiveDealCaseDbRow(syntheticRecord, tableCols);
    dbRow.id = state.caseId;
    const { error } = await supabase
      .from("deal_cases")
      .upsert(dbRow, { onConflict: "id" });

    return !error;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const queryUserId = req.nextUrl.searchParams.get("userId") ?? "";
  const actor = await resolveRequestActor(req, queryUserId);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to access private deals." },
      { status: 401 }
    );
  }
  const actorId = actor.userId;

  const demoStates = await fetchPersistedDemoStates();
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    // Isolate cases strictly per userId (cases with empty userId remain accessible only in unauthenticated fallback)
    const visible = getFallbackCasesStore().filter((item) =>
      canUserAccessDeal(item, actorId || null)
    );
    return NextResponse.json({
      ok: true,
      supabaseConnected: false,
      cases: visible,
      demoStates,
    });
  }

  // Strict privacy: never return any private user cases without a valid userId (demo states 1-5 are public demo presets)
  if (!actorId) {
    return NextResponse.json({
      ok: true,
      supabaseConnected: true,
      cases: [],
      demoStates,
    });
  }

  try {
    const { data, error } = await supabase
      .from("deal_cases")
      .select("*")
      .or(
        `user_id.eq.${actorId},buyer_user_id.eq.${actorId},seller_user_id.eq.${actorId}`
      )
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Supabase GET /api/cases failed:", error.message);
      const visible = getFallbackCasesStore().filter((item) =>
        canUserAccessDeal(item, actorId)
      );
      return NextResponse.json({
        ok: true,
        supabaseConnected: false,
        cases: visible,
        demoStates,
      });
    }

    const cases: CustomCaseRecord[] = [];
    const seen = new Set<string>();
    for (const row of data || []) {
      const parsed = mapDbRowToCustomCase(row);
      if (parsed && !seen.has(parsed.id) && canUserAccessDeal(parsed, actorId)) {
        seen.add(parsed.id);
        cases.push(parsed);
      }
    }

    return NextResponse.json({
      ok: true,
      supabaseConnected: true,
      cases,
      demoStates,
    });
  } catch (err) {
    console.error("Unexpected error in GET /api/cases:", err);
    const visible = getFallbackCasesStore().filter((item) =>
      canUserAccessDeal(item, actorId)
    );
    return NextResponse.json({
      ok: true,
      supabaseConnected: false,
      cases: visible,
      demoStates,
    });
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  // Never allow creating or overwriting built-in Cases 1 to 5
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
    body?.userEmail ?? body?.user_email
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
  let existingCases: CustomCaseRecord[] = getFallbackCasesStore();

  if (supabase) {
    try {
      const { data } = await supabase
        .from("deal_cases")
        .select("id, case_number, share_code")
        .order("created_at", { ascending: true });
      if (Array.isArray(data)) {
        existingCases = data
          .map((row) => ({
            id: String(row.id || ""),
            caseNumber: Number(row.case_number || 0),
            shareCode: String(row.share_code || ""),
          }))
          .filter((item) => isCustomCaseId(item.id) && Number.isInteger(item.caseNumber))
          .map(
            (item) =>
              ({
                id: item.id,
                caseNumber: item.caseNumber,
                shareCode: item.shareCode,
              }) as CustomCaseRecord
          );
      }
    } catch {
      // Keep fallback list for case numbering
    }
  }

  const creatorRole: CreatorRole =
    String(body?.creatorRole ?? body?.creator_role ?? "broker").toLowerCase() === "buyer"
      ? "buyer"
      : "broker";

  let candidate: CustomCaseRecord | null = null;
  if (rawId) {
    candidate = parseCustomCaseRecord({
      ...body,
      userId: actor.userId,
      userEmail: actor.userEmail,
      creatorRole,
    });
  }

  if (!candidate) {
    candidate = createCustomCaseRecord(
      {
        vehicleNumber: String(body?.vehicleNumber ?? ""),
        carName: String(body?.carName ?? ""),
        sellerName: String(body?.sellerName ?? ""),
        buyerName: String(body?.buyerName ?? ""),
        sellerEmail:
          typeof (body?.sellerEmail ?? body?.seller_email) === "string"
            ? String(body?.sellerEmail ?? body?.seller_email)
            : "",
        buyerEmail:
          typeof (body?.buyerEmail ?? body?.buyer_email) === "string"
            ? String(body?.buyerEmail ?? body?.buyer_email)
            : "",
        brokerEmail:
          typeof (body?.brokerEmail ?? body?.broker_email) === "string"
            ? String(body?.brokerEmail ?? body?.broker_email)
            : actor.userEmail,
        agreedPriceInr: Number(body?.agreedPriceInr),
        tokenPaidInr: Number(body?.tokenPaidInr ?? 0),
        sellerNote: typeof body?.sellerNote === "string" ? body.sellerNote : "",
        creatorRole,
        userId: actor.userId,
        userEmail: actor.userEmail,
        buyerCanEdit:
          typeof body?.buyerCanEdit === "boolean" ? body.buyerCanEdit : true,
        sellerCanEdit:
          typeof body?.sellerCanEdit === "boolean" ? body.sellerCanEdit : false,
      },
      existingCases
    );
  }

  if (!candidate) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Invalid deal case fields. Provide a valid Indian vehicle number, car model, seller, buyer, and positive INR price.",
      },
      { status: 400 }
    );
  }

  // Prevent ID collisions if multiple devices create a case simultaneously
  const existingIds = new Set(existingCases.map((c) => c.id));
  if (existingIds.has(candidate.id)) {
    const nextNum = getNextCustomCaseNumber(existingCases);
    candidate = {
      ...candidate,
      id: `custom-${nextNum}`,
      caseNumber: nextNum,
    };
  }

  // Always normalize share_code to strict uppercase 10-char alphanumeric before persisting
  const normalizedCode = normalizeShareCode(
    typeof body?.shareCode === "string" && body.shareCode.trim()
      ? body.shareCode
      : typeof body?.share_code === "string" && body.share_code.trim()
      ? body.share_code
      : candidate.shareCode
  );
  const existingShareCodes = new Set(
    existingCases.map((c) => normalizeShareCode(c.shareCode || ""))
  );
  let finalShareCode = isValidShareCode(normalizedCode)
    ? normalizedCode
    : generateShareCode();
  while (existingShareCodes.has(finalShareCode)) {
    finalShareCode = generateShareCode();
  }
  candidate = {
    ...candidate,
    shareCode: finalShareCode.trim().toUpperCase(),
  };

  if (!supabase) {
    const nextFallback = [
      ...getFallbackCasesStore().filter((c) => c.id !== candidate!.id),
      candidate,
    ];
    setFallbackCasesStore(nextFallback);
    return NextResponse.json(
      {
        ok: true,
        persisted: "local",
        supabaseConnected: false,
        case: candidate,
      },
      { status: 201 }
    );
  }

  try {
    const tableCols = await getDealCasesTableColumns();
    const dbRow = buildAdaptiveDealCaseDbRow(candidate, tableCols);
    dbRow.share_code = String(dbRow.share_code || candidate.shareCode)
      .trim()
      .toUpperCase();
    const { data, error } = await supabase
      .from("deal_cases")
      .insert(dbRow)
      .select("*")
      .single();

    if (error) {
      console.error("Supabase POST /api/cases failed:", error.message, error.details || "");
      return NextResponse.json(
        {
          ok: false,
          persisted: "error",
          supabaseConnected: false,
          error: `Cloud database save failed (${error.message}). Check Supabase public.deal_cases columns & RLS so other devices can join via share code.`,
        },
        { status: 500 }
      );
    }

    const saved = mapDbRowToCustomCase(data) ?? candidate;
    // Also mirror in fallback store for same-instance continuity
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
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown database error";
    console.error("Unexpected error in POST /api/cases:", err);
    return NextResponse.json(
      {
        ok: false,
        persisted: "error",
        supabaseConnected: false,
        error: `Cloud database save failed (${message}). Other devices will not be able to join until cloud persistence succeeds.`,
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  // Reset all 5 built-in demo cases back to clean initial state
  if (body?.resetAllDemo === true || body?.id === "reset-demo") {
    clearServerDemoCaseState();
    for (const demoId of BUILTIN_DEMO_CASE_IDS) {
      clearUploadedArtifactsForCase(demoId);
    }
    const supabase = getSupabaseAdminClient();
    let clearedCloud = false;
    if (supabase) {
      try {
        const { error } = await supabase
          .from("deal_cases")
          .delete()
          .in("id", [...BUILTIN_DEMO_CASE_IDS]);
        clearedCloud = !error;
      } catch {
        clearedCloud = false;
      }
    }
    return NextResponse.json({
      ok: true,
      resetDemo: true,
      persisted: clearedCloud ? "supabase" : "local",
      supabaseConnected: clearedCloud,
    });
  }

  const caseId = typeof body?.id === "string" ? body.id.trim() : "";
  if (!caseId) {
    return NextResponse.json(
      { ok: false, error: "A valid case id is required." },
      { status: 400 }
    );
  }

  // Persist interactive judge state on built-in demo cases (case-1..case-5) across reloads
  if (isBuiltInDemoCaseId(caseId)) {
    if (body?.resetDemo === true) {
      clearServerDemoCaseState(caseId);
      clearUploadedArtifactsForCase(caseId);
      const supabase = getSupabaseAdminClient();
      if (supabase) {
        try {
          await supabase.from("deal_cases").delete().eq("id", caseId);
        } catch {
          // Local reset succeeded
        }
      }
      return NextResponse.json({ ok: true, resetDemo: true, caseId });
    }

    const existingDemo = getServerDemoCaseState(caseId);
    const incomingState = parsePersistedCaseState(
      {
        caseId,
        verifiedDocs: body?.verifiedDocs ?? body?.verified_docs,
        uploadedArtifacts: body?.uploadedArtifacts ?? body?.uploaded_artifacts,
        clarificationState: body?.clarificationState ?? body?.clarification_state,
        updatedAnalysis:
          body?.updatedAnalysis ??
          body?.updated_analysis ??
          body?.analysisJson ??
          body?.analysis_json,
        dealStatus: body?.dealStatus ?? body?.deal_status,
        soldAt: body?.soldAt ?? body?.sold_at,
        caseReceipts: body?.caseReceipts ?? body?.case_receipts,
      },
      caseId
    );
    if (!incomingState) {
      return NextResponse.json(
        { ok: false, error: "Invalid demo case state payload." },
        { status: 400 }
      );
    }

    const mergedDemo = mergePersistedCaseStates(existingDemo, incomingState);
    setServerDemoCaseState(mergedDemo);
    const syncedCloud = await persistDemoStateToSupabase(mergedDemo);

    return NextResponse.json({
      ok: true,
      persisted: syncedCloud ? "supabase" : "local",
      supabaseConnected: syncedCloud,
      demoState: mergedDemo,
    });
  }

  if (!isCustomCaseId(caseId)) {
    return NextResponse.json(
      { ok: false, error: "Invalid custom case id." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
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
      // Fallback lookup below
    }
  }
  if (!existing) {
    existing = getFallbackCasesStore().find((c) => c.id === caseId) ?? null;
  }

  if (!existing) {
    return NextResponse.json(
      { ok: false, error: "Deal case not found." },
      { status: 404 }
    );
  }

  const providedShareCode = normalizeShareCode(
    String(body?.shareCode ?? body?.share_code ?? "")
  );
  const hasValidShareCode = Boolean(
    providedShareCode &&
      existing.shareCode &&
      providedShareCode === normalizeShareCode(existing.shareCode)
  );

  const isCreator = existing.userId
    ? Boolean(actor.userId) && existing.userId === actor.userId
    : !supabase;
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

  if (wantsPermissionToggle && !isCreator) {
    return NextResponse.json(
      { ok: false, error: "Only the deal creator can change edit permissions." },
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

  const wantsAnalysisUpdate =
    body?.analysisJson !== undefined ||
    body?.analysis_json !== undefined ||
    body?.uploadedArtifacts !== undefined ||
    body?.uploaded_artifacts !== undefined ||
    body?.verifiedDocs !== undefined ||
    body?.verified_docs !== undefined ||
    body?.loanCleared !== undefined ||
    body?.loan_cleared !== undefined;

  if (
    wantsAnalysisUpdate &&
    !canUserAccessDeal(existing, actor.userId || null) &&
    !hasValidShareCode
  ) {
    return NextResponse.json(
      { ok: false, error: "You do not have permission to update verification state on this deal." },
      { status: 403 }
    );
  }

  const wantsSettlementUpdate =
    body?.dealStatus !== undefined ||
    body?.deal_status !== undefined ||
    body?.soldAt !== undefined ||
    body?.sold_at !== undefined ||
    body?.caseReceipts !== undefined ||
    body?.case_receipts !== undefined;

  if (wantsSettlementUpdate) {
    const isSellerOnly =
      Boolean(actor.userId) &&
      existing.sellerUserId === actor.userId &&
      existing.userId !== actor.userId &&
      existing.buyerUserId !== actor.userId;
    const canSettle =
      !isSellerOnly &&
      (canUserAccessDeal(existing, actor.userId || null) || hasValidShareCode);
    if (!canSettle) {
      return NextResponse.json(
        { ok: false, error: "Only the Broker or Buyer can update settlement and payment receipts." },
        { status: 403 }
      );
    }
  }

  const nextBuyerCanEdit =
    typeof body?.buyerCanEdit === "boolean"
      ? body.buyerCanEdit
      : typeof body?.buyer_can_edit === "boolean"
      ? body.buyer_can_edit
      : existing.buyerCanEdit;

  const nextSellerCanEdit =
    typeof body?.sellerCanEdit === "boolean"
      ? body.sellerCanEdit
      : typeof body?.seller_can_edit === "boolean"
      ? body.seller_can_edit
      : existing.sellerCanEdit;

  const incomingVerifiedDocs = parseVerifiedDocsSnapshot(
    body?.verifiedDocs ?? body?.verified_docs
  );
  const mergedVerifiedDocs = incomingVerifiedDocs
    ? {
        rcVerified: Boolean(existing.verifiedDocs?.rcVerified || incomingVerifiedDocs.rcVerified),
        nocVerified: Boolean(existing.verifiedDocs?.nocVerified || incomingVerifiedDocs.nocVerified),
        insuranceVerified: Boolean(
          existing.verifiedDocs?.insuranceVerified || incomingVerifiedDocs.insuranceVerified
        ),
        pucVerified: Boolean(existing.verifiedDocs?.pucVerified || incomingVerifiedDocs.pucVerified),
        uploadedItems: mergeArtifactsById(
          existing.verifiedDocs?.uploadedItems,
          incomingVerifiedDocs.uploadedItems
        ).slice(-16),
        updatedAt: new Date().toISOString(),
      }
    : existing.verifiedDocs;

  const incomingUploadedArtifacts = Array.isArray(
    body?.uploadedArtifacts ?? body?.uploaded_artifacts
  )
    ? mergeArtifactsById(
        existing.uploadedArtifacts,
        (body?.uploadedArtifacts ?? body?.uploaded_artifacts) as CustomCaseRecord["uploadedArtifacts"]
      ).slice(-16)
    : existing.uploadedArtifacts;

  const incomingReceipts = parseCaseReceiptsList(body?.caseReceipts ?? body?.case_receipts);
  const mergedCaseReceipts = incomingReceipts
    ? parseCaseReceiptsList([...(existing.caseReceipts ?? []), ...incomingReceipts])
    : existing.caseReceipts;

  const requestedStatus = String(body?.dealStatus ?? body?.deal_status ?? "")
    .trim()
    .toUpperCase();
  const nextDealStatus =
    existing.dealStatus === "SOLD" || requestedStatus === "SOLD" ? "SOLD" : "ACTIVE";
  const nextSoldAt =
    nextDealStatus === "SOLD"
      ? existing.soldAt ||
        (typeof (body?.soldAt ?? body?.sold_at) === "string" &&
        String(body?.soldAt ?? body?.sold_at).trim()
          ? String(body?.soldAt ?? body?.sold_at).trim()
          : new Date().toISOString())
      : null;

  const incomingClarificationState = parseClarificationState(
    body?.clarificationState ?? body?.clarification_state
  );

  const updated = parseCustomCaseRecord({
    ...existing,
    buyerCanEdit: nextBuyerCanEdit,
    sellerCanEdit: nextSellerCanEdit,
    agreedPriceInr:
      body?.agreedPriceInr !== undefined
        ? Number(body.agreedPriceInr)
        : existing.agreedPriceInr,
    tokenPaidInr:
      body?.tokenPaidInr !== undefined
        ? Number(body.tokenPaidInr)
        : existing.tokenPaidInr,
    sellerNote:
      typeof body?.sellerNote === "string" ? body.sellerNote : existing.sellerNote,
    carName: typeof body?.carName === "string" ? body.carName : existing.carName,
    sellerName:
      typeof body?.sellerName === "string" ? body.sellerName : existing.sellerName,
    buyerName:
      typeof body?.buyerName === "string" ? body.buyerName : existing.buyerName,
    sellerEmail:
      body?.sellerEmail !== undefined || body?.seller_email !== undefined
        ? String(body?.sellerEmail ?? body?.seller_email ?? "")
        : existing.sellerEmail || "",
    buyerEmail:
      body?.buyerEmail !== undefined || body?.buyer_email !== undefined
        ? String(body?.buyerEmail ?? body?.buyer_email ?? "")
        : existing.buyerEmail || "",
    brokerEmail:
      body?.brokerEmail !== undefined || body?.broker_email !== undefined
        ? String(body?.brokerEmail ?? body?.broker_email ?? "")
        : existing.brokerEmail || "",
    loanCleared:
      typeof body?.loanCleared === "boolean"
        ? body.loanCleared
        : typeof body?.loan_cleared === "boolean"
        ? body.loan_cleared
        : Boolean(existing.loanCleared || mergedVerifiedDocs?.nocVerified),
    dealStatus: nextDealStatus,
    soldAt: nextSoldAt,
    verifiedDocs: mergedVerifiedDocs,
    clarificationState: incomingClarificationState ?? existing.clarificationState,
    caseReceipts: mergedCaseReceipts,
    analysisJson:
      body?.analysisJson !== undefined || body?.analysis_json !== undefined
        ? body?.analysisJson ?? body?.analysis_json
        : existing.analysisJson,
    uploadedArtifacts: incomingUploadedArtifacts,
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

  // Update fallback store
  setFallbackCasesStore([
    ...getFallbackCasesStore().filter((c) => c.id !== updated.id),
    updated,
  ]);

  if (!supabase) {
    return NextResponse.json({
      ok: true,
      persisted: "local",
      supabaseConnected: false,
      case: updated,
    });
  }

  try {
    const tableCols = await getDealCasesTableColumns();
    const fullAdaptive = buildAdaptiveDealCaseDbRow(updated, tableCols);
    // Avoid updating primary key or created_at
    delete fullAdaptive.id;
    delete fullAdaptive.created_at;
    delete fullAdaptive.share_code;
    const { data, error } = await supabase
      .from("deal_cases")
      .update(fullAdaptive)
      .eq("id", updated.id)
      .select("*")
      .single();

    if (error) {
      console.error("Supabase PATCH /api/cases failed:", error.message);
      return NextResponse.json({
        ok: true,
        persisted: "local",
        supabaseConnected: false,
        case: updated,
      });
    }

    const saved = mapDbRowToCustomCase(data) ?? updated;
    return NextResponse.json({
      ok: true,
      persisted: "supabase",
      supabaseConnected: true,
      case: saved,
    });
  } catch (err) {
    console.error("Unexpected error in PATCH /api/cases:", err);
    return NextResponse.json({
      ok: true,
      persisted: "local",
      supabaseConnected: false,
      case: updated,
    });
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
        return NextResponse.json(
          { ok: false, error: "Deal case not found." },
          { status: 404 }
        );
      }

      if (!actor.userId || (existingRow.user_id && existingRow.user_id !== actor.userId)) {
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
      return NextResponse.json({
        ok: true,
        deletedId: id,
        supabaseConnected: true,
      });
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
  return NextResponse.json({
    ok: true,
    deletedId: id,
    supabaseConnected: false,
  });
}
