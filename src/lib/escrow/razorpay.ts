import crypto from "crypto";

export const MIN_ESCROW_AMOUNT_INR = 100;
export const MAX_ESCROW_AMOUNT_INR = 50_000_000;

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
  return {
    valid: true,
    amountInr,
    amountPaise: Math.round(amountInr * 100),
  };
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
