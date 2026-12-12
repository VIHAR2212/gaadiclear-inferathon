import { isGenericPartyPlaceholder } from "@/lib/auth/display-name";

export type DirectPaymentStatus =
  | "READY"
  | "PENDING_SELLER_CONFIRMATION"
  | "DIRECT_PAID_CONFIRMED";

export interface DirectPaymentClaim {
  amountInr: number;
  initiatedByRole: "buyer" | "broker";
  initiatedByName: string;
  initiatedAt: string;
  sellerConfirmedAt?: string;
  sellerConfirmedByName?: string;
}

export interface DealPartyIdentityLike {
  buyerId?: string | null;
  buyerUserId?: string | null;
  buyerEmail?: string | null;
  buyerName?: string | null;
  sellerId?: string | null;
  sellerUserId?: string | null;
  sellerEmail?: string | null;
  sellerName?: string | null;
}

export interface DealPartyReadiness {
  hasBothParties: boolean;
  hasBuyer: boolean;
  hasSeller: boolean;
  missingParties: ("buyer" | "seller")[];
  missingBadgeLabels: string[];
}

export const PARTIES_NOT_READY_ERROR =
  "Both Buyer and Seller must join the Deal Room before starting checks, uploads, or payments.";

export const CASE_STARTED_LOG_ACTION =
  "Case Started · Both Buyer and Seller present in Deal Room";

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidPartyEmail(raw?: string | null): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return false;
  if (isGenericPartyPlaceholder(trimmed)) return false;
  return SIMPLE_EMAIL_RE.test(trimmed);
}

function isValidPartyId(raw?: string | null): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128) return false;
  if (isGenericPartyPlaceholder(trimmed)) return false;
  return true;
}

/**
 * Evaluates whether BOTH Buyer and Seller are attached to a Deal Room.
 * Built-in demo cases (`isCustomCase === false`) always include canonical Buyer & Seller
 * identities and return `hasBothParties: true`.
 * For custom deals, strictly requires `(buyerId || valid buyerEmail) && (sellerId || valid sellerEmail)`.
 * Placeholder labels like "Pending Seller (Share Code)" or "Pending Buyer (Share Code)" evaluate to false.
 */
export function evaluateDealPartyReadiness(
  deal: DealPartyIdentityLike | null | undefined,
  options?: { isCustomCase?: boolean }
): DealPartyReadiness {
  if (options?.isCustomCase === false || !deal) {
    return {
      hasBothParties: true,
      hasBuyer: true,
      hasSeller: true,
      missingParties: [],
      missingBadgeLabels: [],
    };
  }

  const hasBuyer =
    isValidPartyId(deal.buyerUserId ?? deal.buyerId) || isValidPartyEmail(deal.buyerEmail);
  const hasSeller =
    isValidPartyId(deal.sellerUserId ?? deal.sellerId) || isValidPartyEmail(deal.sellerEmail);

  const missingParties: ("buyer" | "seller")[] = [];
  const missingBadgeLabels: string[] = [];
  if (!hasSeller) {
    missingParties.push("seller");
    missingBadgeLabels.push("Seller: Pending");
  }
  if (!hasBuyer) {
    missingParties.push("buyer");
    missingBadgeLabels.push("Buyer: Pending");
  }

  return {
    hasBothParties: hasBuyer && hasSeller,
    hasBuyer,
    hasSeller,
    missingParties,
    missingBadgeLabels,
  };
}

export function parseDirectPaymentStatus(raw: unknown): DirectPaymentStatus | undefined {
  if (typeof raw !== "string") return undefined;
  const normalized = raw.trim().toUpperCase();
  if (
    normalized === "READY" ||
    normalized === "PENDING_SELLER_CONFIRMATION" ||
    normalized === "DIRECT_PAID_CONFIRMED"
  ) {
    return normalized;
  }
  return undefined;
}

export function parseDirectPaymentClaim(raw: unknown): DirectPaymentClaim | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const amountInr = Math.round(Number(obj.amountInr ?? obj.amount_inr));
  if (!Number.isFinite(amountInr) || amountInr <= 0) return undefined;

  const rawRole = String(obj.initiatedByRole ?? obj.initiated_by_role ?? "")
    .trim()
    .toLowerCase();
  const initiatedByRole: "buyer" | "broker" = rawRole === "buyer" ? "buyer" : "broker";

  const initiatedByName = String(
    obj.initiatedByName ?? obj.initiated_by_name ?? (initiatedByRole === "buyer" ? "Buyer" : "Broker")
  )
    .trim()
    .slice(0, 80);

  const initiatedAt =
    typeof (obj.initiatedAt ?? obj.initiated_at) === "string" &&
    String(obj.initiatedAt ?? obj.initiated_at).trim()
      ? String(obj.initiatedAt ?? obj.initiated_at).trim().slice(0, 40)
      : new Date().toISOString();

  const sellerConfirmedAt =
    typeof (obj.sellerConfirmedAt ?? obj.seller_confirmed_at) === "string" &&
    String(obj.sellerConfirmedAt ?? obj.seller_confirmed_at).trim()
      ? String(obj.sellerConfirmedAt ?? obj.seller_confirmed_at).trim().slice(0, 40)
      : undefined;

  const sellerConfirmedByName =
    typeof (obj.sellerConfirmedByName ?? obj.seller_confirmed_by_name) === "string" &&
    String(obj.sellerConfirmedByName ?? obj.seller_confirmed_by_name).trim()
      ? String(obj.sellerConfirmedByName ?? obj.seller_confirmed_by_name).trim().slice(0, 80)
      : undefined;

  return {
    amountInr,
    initiatedByRole,
    initiatedByName: initiatedByName || (initiatedByRole === "buyer" ? "Buyer" : "Broker"),
    initiatedAt,
    ...(sellerConfirmedAt ? { sellerConfirmedAt } : {}),
    ...(sellerConfirmedByName ? { sellerConfirmedByName } : {}),
  };
}

export function formatInrAmount(amountInr: number): string {
  const safe = Math.max(0, Math.round(Number(amountInr) || 0));
  return `₹${safe.toLocaleString("en-IN")}`;
}

export function buildDirectPayInitiatedLogText(
  amountInr: number,
  initiatorRole: "buyer" | "broker"
): string {
  const roleLabel = initiatorRole === "buyer" ? "Buyer" : "Broker";
  return `Direct payment of ${formatInrAmount(amountInr)} marked by ${roleLabel} · Waiting for Seller confirmation`;
}

export function buildDirectPayWaitingBannerText(
  sellerName: string,
  amountInr: number
): string {
  const cleanSeller = sellerName.trim() || "Seller";
  return `Waiting for Seller (${cleanSeller}) to confirm receipt of ${formatInrAmount(amountInr)}`;
}

export function buildDirectPaySellerRejectedLogText(amountInr: number): string {
  return `Seller reported direct payment of ${formatInrAmount(amountInr)} not received`;
}

export function buildDirectPaySellerConfirmedLogText(
  sellerName: string,
  amountInr: number
): string {
  const cleanSeller = sellerName.trim() || "Seller";
  return `Seller ${cleanSeller} confirmed receiving ${formatInrAmount(amountInr)} · Deal marked SOLD & Receipt generated`;
}

export interface DirectPayValidationResult {
  ok: boolean;
  status: number;
  error?: string;
}

export function validateDirectPayInitiation(params: {
  hasBothParties: boolean;
  role: string | null | undefined;
  dealStatus: "ACTIVE" | "SOLD";
  allFiveChecksGreen: boolean;
  currentStatus?: DirectPaymentStatus;
}): DirectPayValidationResult {
  if (!params.hasBothParties) {
    return { ok: false, status: 403, error: PARTIES_NOT_READY_ERROR };
  }
  const role = (params.role || "").trim().toLowerCase();
  if (role !== "buyer" && role !== "broker") {
    return {
      ok: false,
      status: 403,
      error: "Only the Buyer or Broker can mark a direct payment to the Seller.",
    };
  }
  if (params.dealStatus === "SOLD" || params.currentStatus === "DIRECT_PAID_CONFIRMED") {
    return {
      ok: false,
      status: 409,
      error: "This vehicle deal is already marked SOLD and settled.",
    };
  }
  if (!params.allFiveChecksGreen) {
    return {
      ok: false,
      status: 403,
      error: "All 5 verification checks must be green before marking direct payment to the Seller.",
    };
  }
  if (params.currentStatus === "PENDING_SELLER_CONFIRMATION") {
    return {
      ok: false,
      status: 409,
      error: "Direct payment is already pending Seller confirmation.",
    };
  }
  return { ok: true, status: 200 };
}

export function validateDirectPaySellerDecision(params: {
  hasBothParties: boolean;
  role: string | null | undefined;
  dealStatus: "ACTIVE" | "SOLD";
  currentStatus?: DirectPaymentStatus;
}): DirectPayValidationResult {
  if (!params.hasBothParties) {
    return { ok: false, status: 403, error: PARTIES_NOT_READY_ERROR };
  }
  const role = (params.role || "").trim().toLowerCase();
  if (role !== "seller") {
    return {
      ok: false,
      status: 403,
      error: "Only the Seller can confirm or reject receipt of direct payment.",
    };
  }
  if (params.dealStatus === "SOLD" || params.currentStatus === "DIRECT_PAID_CONFIRMED") {
    return {
      ok: false,
      status: 409,
      error: "Direct payment has already been confirmed and this vehicle is marked SOLD.",
    };
  }
  if (params.currentStatus !== "PENDING_SELLER_CONFIRMATION") {
    return {
      ok: false,
      status: 409,
      error: "No direct payment confirmation is currently pending from the Buyer or Broker.",
    };
  }
  return { ok: true, status: 200 };
}
