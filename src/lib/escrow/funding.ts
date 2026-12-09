import { hmacHex, sha256Hex, signPayload, timingSafeHexEqual, verifyPayload } from "@/lib/security/keys";

/**
 * Escrow funding proofs.
 *
 * - Demo (no Razorpay keys) order IDs are HMAC-bound to the deal scope and amount, so a
 *   client cannot invent an order or change its amount.
 * - Live orders carry `gc_scope` in Razorpay notes; verification re-fetches the order and
 *   payment from Razorpay and checks deal binding, status, and amount.
 * - A successful verification returns a signed funding token that /api/approve accepts as
 *   proof that money is actually held before it labels a payout "escrow released".
 */
export interface FundingBinding {
  scope: string;
  dealId: string;
  caseId: string;
}

export function scopeFingerprint(scope: string): string {
  return sha256Hex(`gc-scope:${scope}`).slice(0, 24);
}

function demoOrderSignature(binding: FundingBinding, amountPaise: number, ts: string): string {
  return hmacHex(
    "demo-order",
    `${binding.scope}|${binding.dealId}|${binding.caseId}|${amountPaise}|${ts}`
  ).slice(0, 24);
}

export function issueDemoOrderId(binding: FundingBinding, amountPaise: number): string {
  const ts = Date.now().toString(36);
  return `order_demo_${ts}_${amountPaise}_${demoOrderSignature(binding, amountPaise, ts)}`;
}

export function parseDemoOrderId(
  orderId: string,
  binding: FundingBinding
): { amountPaise: number } | null {
  const match = /^order_demo_([a-z0-9]{6,12})_(\d{3,12})_([a-f0-9]{24})$/.exec(orderId);
  if (!match) return null;
  const [, ts, paiseRaw, sig] = match;
  const amountPaise = Number(paiseRaw);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) return null;
  if (!timingSafeHexEqual(demoOrderSignature(binding, amountPaise, ts), sig)) return null;
  return { amountPaise };
}

function testCapOrderSignature(binding: FundingBinding, amountPaise: number, ts: string): string {
  return hmacHex(
    "testcap-demo-order",
    `${binding.scope}|${binding.dealId}|${binding.caseId}|${amountPaise}|${ts}`
  ).slice(0, 24);
}

/**
 * Issued exclusively when Razorpay Test Mode (rzp_test_*) rejects a multi-lakh order
 * for exceeding Razorpay's test-account single-order cap. Distinct HMAC domain ensures
 * offline `order_demo_*` IDs can never bypass live/test signature verification.
 */
export function issueTestCapDemoOrderId(binding: FundingBinding, amountPaise: number): string {
  const ts = Date.now().toString(36);
  return `order_testcap_${ts}_${amountPaise}_${testCapOrderSignature(binding, amountPaise, ts)}`;
}

export function parseTestCapDemoOrderId(
  orderId: string,
  binding: FundingBinding
): { amountPaise: number } | null {
  const match = /^order_testcap_([a-z0-9]{6,12})_(\d{3,12})_([a-f0-9]{24})$/.exec(orderId);
  if (!match) return null;
  const [, ts, paiseRaw, sig] = match;
  const amountPaise = Number(paiseRaw);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) return null;
  if (!timingSafeHexEqual(testCapOrderSignature(binding, amountPaise, ts), sig)) return null;
  return { amountPaise };
}

export interface FundingProof {
  v: 1;
  scope: string;
  dealId: string;
  caseId: string;
  orderId: string;
  paymentId: string;
  amountInr: number;
  fullDealBalanceInr: number;
  mockMode: boolean;
  verifiedAt: string;
  receiptId: string;
}

export function issueFundingToken(proof: Omit<FundingProof, "v">): string {
  return signPayload("escrow-funding", { v: 1, ...proof } satisfies FundingProof);
}

export function verifyFundingToken(token: unknown, binding: FundingBinding): FundingProof | null {
  const proof = verifyPayload<FundingProof>("escrow-funding", token, 8192);
  if (
    !proof ||
    proof.v !== 1 ||
    proof.scope !== binding.scope ||
    proof.dealId !== binding.dealId ||
    proof.caseId !== binding.caseId
  ) {
    return null;
  }
  return proof;
}

export function fundingReceiptId(orderId: string, paymentId: string): string {
  return `ESC-${hmacHex("escrow-funding", `${orderId}|${paymentId}`).slice(0, 16).toUpperCase()}`;
}

export interface RazorpayPaymentCheck {
  ok: boolean;
  error?: string;
  amountPaise?: number;
  fullDealBalanceInr?: number;
}

/**
 * Re-fetches the order and payment from Razorpay so the server, not the browser, decides
 * which deal was funded and with how much.
 */
export async function verifyRazorpayPaymentWithApi(params: {
  orderId: string;
  paymentId: string;
  keyId: string;
  keySecret: string;
  binding: FundingBinding;
}): Promise<RazorpayPaymentCheck> {
  const auth = Buffer.from(`${params.keyId}:${params.keySecret}`, "utf-8").toString("base64");
  const headers = { Authorization: `Basic ${auth}` };
  try {
    const [orderRes, paymentRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(params.orderId)}`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      }),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      }),
    ]);
    if (!orderRes.ok || !paymentRes.ok) {
      return { ok: false, error: "Could not confirm the payment with Razorpay." };
    }
    const order = (await orderRes.json()) as {
      amount?: number;
      notes?: Record<string, string>;
    };
    const payment = (await paymentRes.json()) as {
      order_id?: string;
      status?: string;
      amount?: number;
    };
    const notes = order.notes || {};
    const noteDealId = notes.deal_id || notes.dealId || "";
    const noteCaseId = notes.case_id || notes.caseId || "";
    if (
      noteDealId !== params.binding.dealId ||
      noteCaseId !== params.binding.caseId ||
      notes.gc_scope !== scopeFingerprint(params.binding.scope)
    ) {
      return { ok: false, error: "This Razorpay order does not belong to this deal." };
    }
    if (payment.order_id !== params.orderId) {
      return { ok: false, error: "Payment does not belong to this order." };
    }
    if (payment.status !== "captured" && payment.status !== "authorized") {
      return { ok: false, error: `Payment is not complete (status: ${payment.status || "unknown"}).` };
    }
    if (typeof order.amount !== "number" || payment.amount !== order.amount) {
      return { ok: false, error: "Payment amount does not match the escrow order." };
    }
    const fullBalance = Number(notes.fullNetPayable ?? notes.full_deal_balance_inr);
    return {
      ok: true,
      amountPaise: order.amount,
      fullDealBalanceInr:
        Number.isFinite(fullBalance) && fullBalance > 0 ? fullBalance : order.amount / 100,
    };
  } catch {
    return { ok: false, error: "Razorpay verification timed out. Please retry." };
  }
}
