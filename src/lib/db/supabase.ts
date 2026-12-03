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
};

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

  // Reject unconfigured placeholder values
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
  });
}
