import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { CustomCaseRecord, parseCustomCaseRecord } from "@/lib/cases/custom-cases";

export interface DealCaseDbRow {
  id: string;
  case_number: number;
  title: string;
  vehicle_number: string;
  car_name: string;
  seller_name: string;
  buyer_name: string;
  agreed_price_inr: number;
  token_paid_inr: number;
  seller_note: string;
  created_at: string;
  user_id: string | null;
  user_email: string | null;
  creator_role: string;
  share_code: string;
  buyer_user_id: string | null;
  seller_user_id: string | null;
  buyer_can_edit: boolean;
  seller_can_edit: boolean;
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

/**
 * Verifies an optional `Authorization: Bearer <token>` header against Supabase Auth.
 * When present and valid, returns the verified Supabase user so spoofed client userIds cannot override it.
 */
export async function verifySupabaseBearerUser(
  req: Request
): Promise<{ id: string; email: string } | null> {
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
    return {
      id: data.user.id,
      email: data.user.email || "",
    };
  } catch {
    return null;
  }
}

export interface ResolvedRequestActor {
  userId: string;
  userEmail: string;
  verified: boolean;
  /** True when a caller sent a non-demo userId without a valid Supabase Bearer token while Supabase is live. */
  rejectedUnsignedIdentity: boolean;
}

export function isDemoActorId(userId: string): boolean {
  return /^demo-[A-Za-z0-9_-]{2,80}$/.test(userId);
}

/**
 * Resolves the calling actor safely:
 * - Always prefers a verified Supabase Bearer token.
 * - When Supabase is live, rejects unsigned non-demo userIds so strangers cannot spoof real user UUIDs.
 * - Allows explicit `demo-*` preview identities and offline fallback mode when Supabase is unconfigured.
 */
export async function resolveRequestActor(
  req?: Request | null,
  fallbackUserId?: unknown,
  fallbackEmail?: unknown
): Promise<ResolvedRequestActor> {
  if (req) {
    const verified = await verifySupabaseBearerUser(req);
    if (verified) {
      return {
        userId: verified.id,
        userEmail: verified.email,
        verified: true,
        rejectedUnsignedIdentity: false,
      };
    }
  }

  const candidateId = sanitizeUserId(fallbackUserId);
  const candidateEmail =
    typeof fallbackEmail === "string"
      ? fallbackEmail.trim().toLowerCase().slice(0, 160)
      : "";

  if (isSupabaseConfigured()) {
    if (candidateId && isDemoActorId(candidateId)) {
      return {
        userId: candidateId,
        userEmail: candidateEmail || "judge@gaadiclear.in",
        verified: false,
        rejectedUnsignedIdentity: false,
      };
    }
    return {
      userId: "",
      userEmail: "",
      verified: false,
      rejectedUnsignedIdentity: Boolean(candidateId),
    };
  }

  return {
    userId: candidateId,
    userEmail: candidateEmail,
    verified: false,
    rejectedUnsignedIdentity: false,
  };
}

/**
 * Looks up a canonical CustomCaseRecord by id from Supabase (when configured) or fallback memory store.
 */
export async function findCustomCaseById(caseId: string): Promise<CustomCaseRecord | null> {
  const normalizedId = caseId.trim();
  if (!normalizedId) return null;

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("deal_cases")
        .select("*")
        .eq("id", normalizedId)
        .maybeSingle();
      if (!error && data) {
        const parsed = mapDbRowToCustomCase(data);
        if (parsed) return parsed;
      }
    } catch {
      // Fall through to local fallback store
    }
  }

  return getFallbackCasesStore().find((item) => item.id === normalizedId) ?? null;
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
    agreed_price_inr: record.agreedPriceInr,
    token_paid_inr: record.tokenPaidInr,
    seller_note: record.sellerNote,
    created_at: record.createdAt,
    user_id: record.userId || null,
    user_email: record.userEmail || null,
    creator_role: record.creatorRole,
    share_code: record.shareCode,
    buyer_user_id: record.buyerUserId || null,
    seller_user_id: record.sellerUserId || null,
    buyer_can_edit: record.buyerCanEdit,
    seller_can_edit: record.sellerCanEdit,
  };
}

export function mapDbRowToCustomCase(raw: unknown): CustomCaseRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  return parseCustomCaseRecord({
    id: row.id,
    caseNumber:
      typeof row.case_number === "number"
        ? row.case_number
        : typeof row.caseNumber === "number"
        ? row.caseNumber
        : Number(row.case_number ?? row.caseNumber),
    title: row.title,
    vehicleNumber: row.vehicle_number ?? row.vehicleNumber,
    carName: row.car_name ?? row.carName,
    sellerName: row.seller_name ?? row.sellerName,
    buyerName: row.buyer_name ?? row.buyerName,
    agreedPriceInr: Number(row.agreed_price_inr ?? row.agreedPriceInr),
    tokenPaidInr: Number(row.token_paid_inr ?? row.tokenPaidInr ?? 0),
    sellerNote: row.seller_note ?? row.sellerNote ?? "",
    createdAt: row.created_at ?? row.createdAt,
    userId: row.user_id ?? row.userId ?? "",
    userEmail: row.user_email ?? row.userEmail ?? "",
    creatorRole: row.creator_role ?? row.creatorRole ?? "broker",
    shareCode: row.share_code ?? row.shareCode ?? "",
    buyerUserId: row.buyer_user_id ?? row.buyerUserId ?? null,
    sellerUserId: row.seller_user_id ?? row.sellerUserId ?? null,
    buyerCanEdit:
      typeof row.buyer_can_edit === "boolean"
        ? row.buyer_can_edit
        : typeof row.buyerCanEdit === "boolean"
        ? row.buyerCanEdit
        : true,
    sellerCanEdit:
      typeof row.seller_can_edit === "boolean"
        ? row.seller_can_edit
        : typeof row.sellerCanEdit === "boolean"
        ? row.sellerCanEdit
        : false,
  });
}
