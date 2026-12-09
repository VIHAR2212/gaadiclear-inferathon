import crypto from "crypto";

export const MIN_ESCROW_AMOUNT_INR = 100;
export const MAX_ESCROW_AMOUNT_INR = 50_000_000;
export const RAZORPAY_STANDARD_ORDER_CAP_INR = 500_000;
export const ESCROW_HOLD_TEST_CAP_INR = 50_000;
export const RAZORPAY_TEST_FALLBACK_AMOUNT_INR = 50_000;

export type RazorpayOrderMode = "escrow_hold" | "escrow" | "direct" | "ESCROW" | "DIRECT";

export function computeGatewayOrderCap(netPayableInr: number): {
  fullNetPayable: number;
  gatewayRupees: number;
  gatewayPaise: number;
  cappedAtGatewayLimit: boolean;
} {
  const fullNetPayable = Math.max(MIN_ESCROW_AMOUNT_INR, Math.round(Number(netPayableInr)));
  const gatewayRupees = Math.min(fullNetPayable, RAZORPAY_STANDARD_ORDER_CAP_INR);
  return {
    fullNetPayable,
    gatewayRupees,
    gatewayPaise: Math.round(gatewayRupees * 100),
    cappedAtGatewayLimit: fullNetPayable > RAZORPAY_STANDARD_ORDER_CAP_INR,
  };
}

export function getRazorpayServerConfig(): {
  keyId: string | null;
  keySecret: string | null;
  liveEnabled: boolean;
} {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() || null;
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || null;
  return {
    keyId,
    keySecret,
    liveEnabled: Boolean(keyId && keySecret),
  };
}

export function validateEscrowAmountInr(amountInr: unknown): {
  valid: boolean;
  amountInr?: number;
  amountPaise?: number;
  error?: string;
} {
  if (typeof amountInr !== "number" || !Number.isFinite(amountInr)) {
    return { valid: false, error: "Escrow amount must be a valid number in INR." };
  }
  if (amountInr < MIN_ESCROW_AMOUNT_INR || amountInr > MAX_ESCROW_AMOUNT_INR) {
    return {
      valid: false,
      error: `Escrow amount must be between ₹${MIN_ESCROW_AMOUNT_INR.toLocaleString(
        "en-IN"
      )} and ₹${MAX_ESCROW_AMOUNT_INR.toLocaleString("en-IN")}.`,
    };
  }
  const roundedPaise = Math.round(Number(amountInr) * 100);
  if (!Number.isFinite(roundedPaise) || roundedPaise <= 0) {
    return { valid: false, error: "Escrow amount must be greater than zero." };
  }
  return {
    valid: true,
    amountInr: Math.round(Number(amountInr)),
    amountPaise: roundedPaise,
  };
}

/**
 * Exact full-balance escrow payable math:
 * netEscrowPayable = max(0, dealPrice - tokenPaid - fines)
 * Never substitutes tokenPaid as the escrow lock amount.
 */
export function computeNetEscrowPayable(params: {
  dealPrice?: number | null;
  tokenPaid?: number | null;
  fines?: number | null;
}): {
  dealPrice: number;
  tokenPaid: number;
  fines: number;
  netEscrowPayable: number;
  amountPaise: number;
} {
  const dealPrice = Math.max(0, Math.round(Number(params.dealPrice || 0)));
  const tokenPaid = Math.max(0, Math.round(Number(params.tokenPaid || 0)));
  const fines = Math.max(0, Math.round(Number(params.fines || 0)));
  const netEscrowPayable = Math.max(0, dealPrice - tokenPaid - fines);
  return {
    dealPrice,
    tokenPaid,
    fines,
    netEscrowPayable,
    amountPaise: Math.round(netEscrowPayable * 100),
  };
}

/**
 * Computes the exact full gateway order amount in INR & paise for Razorpay orders.
 * Never clamps or caps the requested Balance to Pay amount so Razorpay Checkout displays
 * and charges the exact full deal balance (e.g., ₹15,98,500 -> 159850000 paise).
 */
export function computeRazorpayOrderAmount(
  amountInr: number,
  _options?: { mode?: string | null; isTestKey?: boolean }
): {
  fullDealBalanceInr: number;
  displayAmountInr: number;
  gatewayAmountInr: number;
  amountPaise: number;
  cappedForTestUpi: boolean;
} {
  const safeFull = Math.max(MIN_ESCROW_AMOUNT_INR, Math.round(Number(amountInr)));
  const amountPaise = Math.max(
    MIN_ESCROW_AMOUNT_INR * 100,
    Math.round(Number(safeFull) * 100)
  );

  return {
    fullDealBalanceInr: safeFull,
    displayAmountInr: safeFull,
    gatewayAmountInr: safeFull,
    amountPaise,
    cappedForTestUpi: false,
  };
}

/**
 * Detects whether a Razorpay error response indicates a Test Mode single-order maximum limit.
 */
export function isRazorpayMaxAmountError(description: string): boolean {
  return /maximum\s+amount|exceeds\s+maximum|amount\s+exceeds|max\s+amount\s+limit/i.test(
    description
  );
}

/**
 * Extracts Razorpay's exact error description from an HTTP error payload so failures
 * are surfaced clearly without leaking credentials.
 */
export function extractRazorpayErrorDescription(payload: unknown, status: number): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const nested =
      record.error && typeof record.error === "object"
        ? (record.error as Record<string, unknown>)
        : null;
    const desc =
      typeof nested?.description === "string" && nested.description.trim()
        ? nested.description.trim()
        : typeof record.message === "string" && record.message.trim()
        ? record.message.trim()
        : "";
    if (desc) {
      return `Razorpay error (${status}): ${desc.slice(0, 260)}`;
    }
  }
  return `Razorpay Orders API returned HTTP ${status}. Check Razorpay test mode keys and amount limits.`;
}

/**
 * Computes Razorpay Checkout HMAC-SHA256 signature over `${orderId}|${paymentId}`.
 */
export function computeRazorpaySignature(
  orderId: string,
  paymentId: string,
  secret: string
): string {
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

/**
 * Timing-safe verification of Razorpay Checkout HMAC-SHA256 payment signature.
 */
export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  secret: string
): boolean {
  if (
    !orderId ||
    !paymentId ||
    !secret ||
    !/^[a-f0-9]{64}$/i.test(providedSignature.trim())
  ) {
    return false;
  }

  const expectedHex = computeRazorpaySignature(orderId, paymentId, secret);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const providedBuf = Buffer.from(providedSignature.trim().toLowerCase(), "hex");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Builds the 1-click WhatsApp wa.me URL for a guardrail-approved outgoing message.
 */
export function buildWhatsAppDispatchUrl(messageText: string): string {
  return `https://wa.me/?text=${encodeURIComponent(messageText)}`;
}
