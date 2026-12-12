import { createClient, SupabaseClient } from "@supabase/supabase-js";
import {
  CustomCaseRecord,
  isCustomCaseId,
  parseCustomCaseRecord,
} from "@/lib/cases/custom-cases";
import { resolveUserDisplayName } from "@/lib/auth/display-name";

export interface DealCaseDbRow {
  id: string;
  case_number: number;
  title: string;
  vehicle_number: string;
  car_name: string;
  seller_name: string;
  buyer_name: string;
  broker_name?: string | null;
  seller_email?: string | null;
  buyer_email?: string | null;
  broker_email?: string | null;
  agreed_price_inr: number;
  token_paid_inr: number;
  seller_note: string;
  created_at: string;
  user_id: string | null;
  user_email: string | null;
  creator_role: string;
  share_code: string;
  broker_user_id?: string | null;
  buyer_user_id: string | null;
  seller_user_id: string | null;
  buyer_can_edit: boolean;
  seller_can_edit: boolean;
  verified_docs?: unknown;
  deal_status?: string | null;
  sold_at?: string | null;
  case_receipts?: unknown;
  analysis_json?: unknown;
}

export interface ApprovalReceiptDbRow {
  receipt_id: string;
  deal_id: string;
  case_id: string;
  action: string;
  approved_at: string;
  status: string;
  net_payable_inr: number;
  outgoing_message_text: string;
  hash_algorithm: string;
  snapshot_hash: string;
  created_at?: string;
}

interface CachedSupabaseClient {
  cacheKey: string;
  client: SupabaseClient;
}

const globalForSupabase = globalThis as typeof globalThis & {
  __gaadiClearSupabase?: CachedSupabaseClient | null;
  __gaadiClearFallbackCases?: CustomCaseRecord[];
};

export function getFallbackCasesStore(): CustomCaseRecord[] {
  if (!globalForSupabase.__gaadiClearFallbackCases) {
    globalForSupabase.__gaadiClearFallbackCases = [];
  }
  return globalForSupabase.__gaadiClearFallbackCases;
}

export function setFallbackCasesStore(next: CustomCaseRecord[]): void {
  globalForSupabase.__gaadiClearFallbackCases = next;
}

function readSupabaseServerCredentials(): { url: string; serviceRoleKey: string } | null {
  // Never run or expose service-role configuration in the browser
  if (typeof window !== "undefined") {
    return null;
  }

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!rawUrl || !rawKey) {
    return null;
  }

  if (
    rawUrl.includes("your-project") ||
    rawKey.includes("your_supabase_service_role_key")
  ) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
  } catch {
    return null;
  }

  return { url: rawUrl, serviceRoleKey: rawKey };
}

/**
 * Returns true strictly on the server when both NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY are validly configured.
 */
export function isSupabaseConfigured(): boolean {
  return readSupabaseServerCredentials() !== null;
}

/**
 * Server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Returns null cleanly when env vars are absent so offline/local fallback works seamlessly.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const creds = readSupabaseServerCredentials();
  if (!creds) {
    return null;
  }

  const cacheKey = `${creds.url}::${creds.serviceRoleKey.length}:${creds.serviceRoleKey.slice(-6)}`;
  if (
    globalForSupabase.__gaadiClearSupabase &&
    globalForSupabase.__gaadiClearSupabase.cacheKey === cacheKey
  ) {
    return globalForSupabase.__gaadiClearSupabase.client;
  }

  const client = createClient(creds.url, creds.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  globalForSupabase.__gaadiClearSupabase = { cacheKey, client };
  return client;
}

const SAFE_USER_ID_PATTERN = /^[A-Za-z0-9_-]{3,120}$/;

export function sanitizeUserId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  return SAFE_USER_ID_PATTERN.test(trimmed) ? trimmed : "";
}

export interface ResolvedRequestActor {
  userId: string;
  userEmail: string;
  displayName: string;
  verified: boolean;
  rejectedUnsignedIdentity: boolean;
  /** True when the caller is an unsigned demo actor (only possible with Supabase configured). */
  isDemo?: boolean;
}

/**
 * Demo actor IDs are unsigned bearer identifiers, so they must be unguessable: the browser
 * generates `demo-judge-<random hex>` / `demo-user-<random hex>` with >= 64 bits of entropy.
 * The old shared `demo-judge-gaadiclear` ID is rejected because anyone could reuse it.
 */
const DEMO_ACTOR_ID_PATTERN = /^demo-(?:judge|user)-[a-f0-9]{16,64}$/;

export function isDemoActorId(userId?: string | null): boolean {
  if (typeof userId !== "string") return false;
  return DEMO_ACTOR_ID_PATTERN.test(userId.trim());
}

/**
 * Verifies an optional `Authorization: Bearer <token>` header against Supabase Auth.
 * When present and valid, returns the verified Supabase user so spoofed client userIds cannot override it.
 */
export async function verifySupabaseBearerUser(
  req?: Request | null
): Promise<{ id: string; email: string; displayName: string } | null> {
  if (!req) return null;
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 8192) {
    return null;
  }

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user?.id) {
      return null;
    }
    const email = data.user.email || "";
    const displayName = resolveUserDisplayName({
      userMetadata:
        data.user.user_metadata && typeof data.user.user_metadata === "object"
          ? (data.user.user_metadata as Record<string, unknown>)
          : null,
      email,
    });
    return {
      id: data.user.id,
      email,
      displayName,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the calling actor for API routes.
 * - When Supabase is configured: verifies Bearer token via Supabase Auth and rejects unsigned non-demo userIds
 *   or invalid Bearer tokens with `rejectedUnsignedIdentity: true` (so routes return HTTP 401).
 * - Demo Judge / local demo IDs remain usable for interactive demo sessions.
 * - When Supabase is not configured (offline/test fallback): accepts sanitized fallback userId/email.
 */
export async function resolveRequestActor(
  req?: Request | null,
  fallbackUserId?: unknown,
  fallbackEmail?: unknown,
  fallbackDisplayName?: unknown
): Promise<ResolvedRequestActor> {
  const verifiedUser = await verifySupabaseBearerUser(req);
  if (verifiedUser) {
    return {
      userId: verifiedUser.id,
      userEmail: verifiedUser.email,
      displayName: verifiedUser.displayName,
      verified: true,
      rejectedUnsignedIdentity: false,
    };
  }

  const candidateId = sanitizeUserId(fallbackUserId);
  const candidateEmail =
    typeof fallbackEmail === "string"
      ? fallbackEmail.trim().toLowerCase().slice(0, 160)
      : "";
  const candidateDisplayName = resolveUserDisplayName({
    fullName: typeof fallbackDisplayName === "string" ? fallbackDisplayName : undefined,
    email: candidateEmail,
  });

  const authHeader = req?.headers.get("authorization") || "";
  const providedBearer = authHeader.toLowerCase().startsWith("bearer ");

  if (isSupabaseConfigured()) {
    if (providedBearer || (candidateId && !isDemoActorId(candidateId))) {
      return {
        userId: "",
        userEmail: "",
        displayName: "",
        verified: false,
        rejectedUnsignedIdentity: true,
      };
    }

    if (candidateId && isDemoActorId(candidateId)) {
      return {
        userId: candidateId,
        userEmail: candidateEmail,
        displayName: candidateDisplayName,
        verified: false,
        rejectedUnsignedIdentity: false,
        isDemo: true,
      };
    }

    return {
      userId: "",
      userEmail: "",
      displayName: "",
      verified: false,
      rejectedUnsignedIdentity: false,
    };
  }

  return {
    userId: candidateId,
    userEmail: candidateEmail,
    displayName: candidateDisplayName,
    verified: false,
    rejectedUnsignedIdentity: false,
  };
}

/**
 * Looks up a canonical custom deal case by ID from Supabase public.deal_cases
 * with clean fallback to the in-memory store when offline.
 */
export async function findCustomCaseById(
  caseId: string
): Promise<CustomCaseRecord | null> {
  const trimmed = typeof caseId === "string" ? caseId.trim() : "";
  if (!trimmed || !isCustomCaseId(trimmed)) {
    return null;
  }

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("deal_cases")
        .select("*")
        .eq("id", trimmed)
        .maybeSingle();

      if (!error && data) {
        const mapped = mapDbRowToCustomCase(data);
        if (mapped) return mapped;
      }
    } catch {
      // Fall through to local fallback store
    }
  }

  return getFallbackCasesStore().find((item) => item.id === trimmed) ?? null;
}

const globalForSchemaCache = globalThis as typeof globalThis & {
  __gaadiClearDealCasesCols?: { cacheKey: string; cols: Set<string>; fetchedAt: number } | null;
};

/**
 * Inspects PostgREST OpenAPI spec once (cached 5 min) strictly on the server
 * to discover exact column names of public.deal_cases.
 */
export async function getDealCasesTableColumns(): Promise<Set<string> | null> {
  const creds = readSupabaseServerCredentials();
  if (!creds) return null;

  const cacheKey = `${creds.url}::deal_cases`;
  const cached = globalForSchemaCache.__gaadiClearDealCasesCols;
  if (cached && cached.cacheKey === cacheKey && Date.now() - cached.fetchedAt < 300_000) {
    return cached.cols;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${creds.url.replace(/\/+$/, "")}/rest/v1/`, {
      headers: {
        apikey: creds.serviceRoleKey,
        Authorization: `Bearer ${creds.serviceRoleKey}`,
        Accept: "application/openapi+json, application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const spec = (await res.json()) as {
      definitions?: Record<string, { properties?: Record<string, unknown> }>;
    };
    const props = spec?.definitions?.deal_cases?.properties;
    if (!props || typeof props !== "object") return null;
    const cols = new Set(Object.keys(props));
    globalForSchemaCache.__gaadiClearDealCasesCols = {
      cacheKey,
      cols,
      fetchedAt: Date.now(),
    };
    return cols;
  } catch {
    return null;
  }
}

export function mapCustomCaseToDbRow(record: CustomCaseRecord): DealCaseDbRow {
  return {
    id: record.id,
    case_number: record.caseNumber,
    title: record.title,
    vehicle_number: record.vehicleNumber,
    car_name: record.carName,
    seller_name: record.sellerName,
    buyer_name: record.buyerName,
    broker_name: record.brokerName || null,
    seller_email: record.sellerEmail || null,
    buyer_email: record.buyerEmail || null,
    broker_email: record.brokerEmail || null,
    agreed_price_inr: record.agreedPriceInr,
    token_paid_inr: record.tokenPaidInr,
    seller_note: record.sellerNote,
    created_at: record.createdAt,
    user_id: record.userId || null,
    user_email: record.userEmail || null,
    creator_role: record.creatorRole,
    share_code: record.shareCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10),
    broker_user_id: record.brokerUserId || null,
    buyer_user_id: record.buyerUserId || null,
    seller_user_id: record.sellerUserId || null,
    buyer_can_edit: record.buyerCanEdit,
    seller_can_edit: record.sellerCanEdit,
    ...(record.verifiedDocs ? { verified_docs: record.verifiedDocs } : {}),
    ...(record.dealStatus ? { deal_status: record.dealStatus } : {}),
    ...(record.soldAt !== undefined ? { sold_at: record.soldAt } : {}),
    ...(record.caseReceipts ? { case_receipts: record.caseReceipts } : {}),
    ...(record.analysisJson ? { analysis_json: record.analysisJson } : {}),
  };
}

/**
 * Adapts the canonical DealCaseDbRow to match the exact columns present in public.deal_cases
 * (e.g., mapping car_name -> car_model / model_name or storing full fields in payload/data JSONB).
 * Always preserves normalized share_code so cross-device join lookup works reliably.
 */
export function buildAdaptiveDealCaseDbRow(
  record: CustomCaseRecord,
  availableCols: Set<string> | null
): Record<string, unknown> {
  const canonical = mapCustomCaseToDbRow(record);
  if (!availableCols || availableCols.size === 0) {
    return canonical as unknown as Record<string, unknown>;
  }

  const out: Record<string, unknown> = {};
  const assignFirstMatch = (aliases: string[], value: unknown) => {
    for (const col of aliases) {
      if (availableCols.has(col)) {
        out[col] = value;
        return;
      }
    }
  };

  assignFirstMatch(["id"], canonical.id);
  assignFirstMatch(["case_number", "case_no"], canonical.case_number);
  assignFirstMatch(["title", "case_title"], canonical.title);
  assignFirstMatch(
    ["vehicle_number", "registration_number", "reg_number", "plate_number"],
    canonical.vehicle_number
  );
  assignFirstMatch(
    ["car_name", "car_model", "model_name", "vehicle_model", "vehicle_name", "car"],
    canonical.car_name
  );
  assignFirstMatch(["seller_name", "seller"], canonical.seller_name);
  assignFirstMatch(["buyer_name", "buyer"], canonical.buyer_name);
  assignFirstMatch(["broker_name"], canonical.broker_name ?? null);
  assignFirstMatch(["seller_email"], canonical.seller_email ?? null);
  assignFirstMatch(["buyer_email"], canonical.buyer_email ?? null);
  assignFirstMatch(["broker_email"], canonical.broker_email ?? null);
  assignFirstMatch(["agreed_price_inr", "agreed_price", "price_inr", "price"], canonical.agreed_price_inr);
  assignFirstMatch(["token_paid_inr", "token_paid", "token_inr", "token"], canonical.token_paid_inr);
  assignFirstMatch(["seller_note", "notes", "note"], canonical.seller_note);
  assignFirstMatch(["created_at"], canonical.created_at);
  assignFirstMatch(["user_id", "creator_user_id"], canonical.user_id);
  assignFirstMatch(["user_email", "creator_email"], canonical.user_email);
  assignFirstMatch(["creator_role"], canonical.creator_role);
  // Always include share_code (uppercase trimmed 10 chars)
  out.share_code = canonical.share_code;
  assignFirstMatch(["broker_user_id"], canonical.broker_user_id ?? null);
  assignFirstMatch(["buyer_user_id"], canonical.buyer_user_id);
  assignFirstMatch(["seller_user_id"], canonical.seller_user_id);
  assignFirstMatch(["buyer_can_edit"], canonical.buyer_can_edit);
  assignFirstMatch(["seller_can_edit"], canonical.seller_can_edit);
  if (record.verifiedDocs) {
    assignFirstMatch(["verified_docs"], record.verifiedDocs);
  }
  if (record.dealStatus) {
    assignFirstMatch(["deal_status", "status"], record.dealStatus);
  }
  if (record.soldAt !== undefined) {
    assignFirstMatch(["sold_at"], record.soldAt);
  }
  if (record.caseReceipts) {
    assignFirstMatch(["case_receipts"], record.caseReceipts);
  }
  if (record.loanCleared !== undefined) {
    assignFirstMatch(["loan_cleared"], record.loanCleared);
  }
  if (record.uploadedArtifacts) {
    assignFirstMatch(["uploaded_artifacts"], record.uploadedArtifacts);
  }
  if (record.uploadedFiles) {
    assignFirstMatch(["uploaded_files"], record.uploadedFiles);
  }

  // Embed cross-device sync snapshot inside analysis_json so verifiedDocs, clarificationState,
  // SOLD status, caseReceipts, and uploadedFiles persist even on Supabase tables without dedicated columns yet.
  const hasSyncMeta = Boolean(
    record.verifiedDocs ||
      record.clarificationState ||
      record.dealStatus === "SOLD" ||
      record.soldAt ||
      record.escrowStatus ||
      record.escrowLockedAmount !== undefined ||
      record.directPaymentStatus ||
      record.directPaymentClaim ||
      (record.caseReceipts && record.caseReceipts.length > 0) ||
      (record.uploadedArtifacts && record.uploadedArtifacts.length > 0) ||
      (record.uploadedFiles && record.uploadedFiles.length > 0) ||
      record.loanCleared ||
      record.brokerName ||
      record.brokerUserId ||
      record.brokerEmail
  );
  if (record.analysisJson || hasSyncMeta) {
    const analysisEnvelope = {
      ...(record.analysisJson ? (record.analysisJson as unknown as Record<string, unknown>) : {}),
      ...(hasSyncMeta
        ? {
            _gaadiclear_sync: {
              verifiedDocs: record.verifiedDocs ?? null,
              clarificationState: record.clarificationState ?? null,
              dealStatus: record.dealStatus ?? "ACTIVE",
              soldAt: record.soldAt ?? null,
              ...(record.escrowStatus ? { escrowStatus: record.escrowStatus } : {}),
              ...(record.escrowLockedAmount !== undefined
                ? { escrowLockedAmount: record.escrowLockedAmount }
                : {}),
              ...(record.directPaymentStatus
                ? { directPaymentStatus: record.directPaymentStatus }
                : {}),
              directPaymentClaim: record.directPaymentClaim ?? null,
              caseReceipts: record.caseReceipts ?? [],
              uploadedArtifacts: record.uploadedArtifacts ?? [],
              uploadedFiles: record.uploadedFiles ?? [],
              loanCleared: Boolean(record.loanCleared),
              ...(record.brokerName ? { brokerName: record.brokerName } : {}),
              ...(record.brokerUserId ? { brokerUserId: record.brokerUserId } : {}),
              ...(record.brokerEmail ? { brokerEmail: record.brokerEmail } : {}),
            },
          }
        : {}),
    };
    assignFirstMatch(["analysis_json", "analysis"], analysisEnvelope);
  }

  // If the table also has a JSON/JSONB payload column, persist the full record there for zero data loss
  for (const jsonCol of ["payload", "deal_data", "case_data", "metadata", "data"]) {
    if (availableCols.has(jsonCol)) {
      out[jsonCol] = record;
      break;
    }
  }

  return out;
}

export function mapDbRowToCustomCase(raw: unknown): CustomCaseRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const nestedRaw = row.payload ?? row.deal_data ?? row.case_data ?? row.metadata ?? row.data;
  const nested =
    nestedRaw && typeof nestedRaw === "object" ? (nestedRaw as Record<string, unknown>) : null;

  const titleVal = row.title ?? row.case_title ?? nested?.title;
  const carNameVal =
    row.car_name ??
    row.car_model ??
    row.model_name ??
    row.vehicle_model ??
    row.vehicle_name ??
    row.car ??
    row.carName ??
    nested?.carName ??
    (typeof titleVal === "string" ? titleVal : "");

  return parseCustomCaseRecord({
    id: row.id ?? nested?.id,
    caseNumber:
      typeof row.case_number === "number"
        ? row.case_number
        : typeof row.case_no === "number"
        ? row.case_no
        : typeof row.caseNumber === "number"
        ? row.caseNumber
        : Number(row.case_number ?? row.case_no ?? row.caseNumber ?? nested?.caseNumber ?? 6),
    title: titleVal,
    vehicleNumber:
      row.vehicle_number ??
      row.registration_number ??
      row.reg_number ??
      row.plate_number ??
      row.vehicleNumber ??
      nested?.vehicleNumber,
    carName: carNameVal,
    sellerName: row.seller_name ?? row.seller ?? row.sellerName ?? nested?.sellerName,
    buyerName: row.buyer_name ?? row.buyer ?? row.buyerName ?? nested?.buyerName,
    brokerName:
      row.broker_name ??
      row.brokerName ??
      nested?.brokerName ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.brokerName ??
      "",
    sellerEmail: row.seller_email ?? row.sellerEmail ?? nested?.sellerEmail ?? "",
    buyerEmail: row.buyer_email ?? row.buyerEmail ?? nested?.buyerEmail ?? "",
    brokerEmail:
      row.broker_email ??
      row.brokerEmail ??
      nested?.brokerEmail ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.brokerEmail ??
      "",
    agreedPriceInr: Number(
      row.agreed_price_inr ??
        row.agreed_price ??
        row.price_inr ??
        row.price ??
        row.agreedPriceInr ??
        nested?.agreedPriceInr
    ),
    tokenPaidInr: Number(
      row.token_paid_inr ??
        row.token_paid ??
        row.token_inr ??
        row.token ??
        row.tokenPaidInr ??
        nested?.tokenPaidInr ??
        0
    ),
    sellerNote: row.seller_note ?? row.notes ?? row.note ?? row.sellerNote ?? nested?.sellerNote ?? "",
    createdAt: row.created_at ?? row.createdAt ?? nested?.createdAt,
    userId: row.user_id ?? row.creator_user_id ?? row.userId ?? nested?.userId ?? "",
    userEmail: row.user_email ?? row.creator_email ?? row.userEmail ?? nested?.userEmail ?? "",
    creatorRole: row.creator_role ?? row.creatorRole ?? nested?.creatorRole ?? "broker",
    shareCode: row.share_code ?? row.shareCode ?? nested?.shareCode ?? "",
    brokerUserId:
      row.broker_user_id ??
      row.brokerUserId ??
      nested?.brokerUserId ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.brokerUserId ??
      null,
    buyerUserId: row.buyer_user_id ?? row.buyerUserId ?? nested?.buyerUserId ?? null,
    sellerUserId: row.seller_user_id ?? row.sellerUserId ?? nested?.sellerUserId ?? null,
    buyerCanEdit:
      typeof row.buyer_can_edit === "boolean"
        ? row.buyer_can_edit
        : typeof row.buyerCanEdit === "boolean"
        ? row.buyerCanEdit
        : typeof nested?.buyerCanEdit === "boolean"
        ? nested.buyerCanEdit
        : true,
    sellerCanEdit:
      typeof row.seller_can_edit === "boolean"
        ? row.seller_can_edit
        : typeof row.sellerCanEdit === "boolean"
        ? row.sellerCanEdit
        : typeof nested?.sellerCanEdit === "boolean"
        ? nested.sellerCanEdit
        : false,
    loanCleared:
      typeof row.loan_cleared === "boolean"
        ? row.loan_cleared
        : typeof nested?.loanCleared === "boolean"
        ? nested.loanCleared
        : typeof ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.loanCleared === "boolean"
        ? Boolean(((row.analysis_json as Record<string, unknown>)._gaadiclear_sync as Record<string, unknown>).loanCleared)
        : undefined,
    dealStatus:
      row.deal_status ??
      row.dealStatus ??
      nested?.dealStatus ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.dealStatus ??
      "ACTIVE",
    soldAt:
      row.sold_at ??
      row.soldAt ??
      nested?.soldAt ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.soldAt ??
      null,
    escrowStatus:
      row.escrow_status ??
      row.escrowStatus ??
      nested?.escrowStatus ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.escrowStatus ??
      undefined,
    escrowLockedAmount:
      row.escrow_locked_amount ??
      row.escrowLockedAmount ??
      nested?.escrowLockedAmount ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.escrowLockedAmount ??
      undefined,
    directPaymentStatus:
      row.direct_payment_status ??
      row.directPaymentStatus ??
      nested?.directPaymentStatus ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.directPaymentStatus ??
      undefined,
    directPaymentClaim:
      row.direct_payment_claim ??
      row.directPaymentClaim ??
      nested?.directPaymentClaim ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.directPaymentClaim ??
      undefined,
    verifiedDocs:
      row.verified_docs ??
      row.verifiedDocs ??
      nested?.verifiedDocs ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.verifiedDocs ??
      undefined,
    clarificationState:
      row.clarification_state ??
      row.clarificationState ??
      nested?.clarificationState ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.clarificationState ??
      undefined,
    caseReceipts:
      row.case_receipts ??
      row.caseReceipts ??
      nested?.caseReceipts ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.caseReceipts ??
      undefined,
    analysisJson: (() => {
      const rawA = row.analysis_json ?? row.analysis ?? nested?.analysisJson;
      if (!rawA || typeof rawA !== "object") return undefined;
      const cloned = { ...(rawA as Record<string, unknown>) };
      delete cloned._gaadiclear_sync;
      return typeof cloned.deal_id === "string" ? cloned : undefined;
    })(),
    uploadedArtifacts:
      row.uploaded_artifacts ??
      nested?.uploadedArtifacts ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.uploadedArtifacts ??
      undefined,
    uploadedFiles:
      row.uploaded_files ??
      nested?.uploadedFiles ??
      ((row.analysis_json as Record<string, unknown> | undefined)?._gaadiclear_sync as Record<string, unknown> | undefined)?.uploadedFiles ??
      undefined,
  });
}

/**
 * Writes a server-updated custom deal (verification evidence, clarification, receipts,
 * SOLD status) to Supabase when configured and always mirrors it to the in-memory store.
 */
export async function persistCustomCaseRecord(
  record: CustomCaseRecord
): Promise<"supabase" | "local"> {
  setFallbackCasesStore([
    ...getFallbackCasesStore().filter((item) => item.id !== record.id),
    record,
  ]);
  const supabase = getSupabaseAdminClient();
  if (!supabase) return "local";
  try {
    const tableCols = await getDealCasesTableColumns();
    const row = buildAdaptiveDealCaseDbRow(record, tableCols);
    delete row.id;
    delete row.created_at;
    delete row.share_code;
    const { error } = await supabase.from("deal_cases").update(row).eq("id", record.id);
    if (error) {
      console.error("Supabase deal_cases server update failed:", error.message);
      return "local";
    }
    return "supabase";
  } catch (err) {
    console.error("Unexpected error persisting deal_cases update:", err);
    return "local";
  }
}
