import { NextRequest, NextResponse } from "next/server";
import { getRazorpayServerConfig, verifyRazorpaySignature } from "@/lib/escrow/razorpay";
import {
  appendLocalAuditReceipt,
  auditReceiptExists,
  insertAuditReceiptToSupabase,
  isEscrowFundingRecorded,
  markEscrowFundingRecorded,
  sealAuditReceipt,
  toPublicAuditReceipt,
  verifyDealStateToken,
} from "@/lib/audit/store";
import { resolveRequestActor } from "@/lib/db/supabase";
import { persistContextState, resolveDealContext } from "@/lib/security/trusted-deal";
import { isPaymentRoleAuthorized } from "@/lib/security/document-firewall";
import {
  fundingReceiptId,
  issueFundingToken,
  parseDemoOrderId,
  parseTestCapDemoOrderId,
  verifyRazorpayPaymentWithApi,
} from "@/lib/escrow/funding";
import { buildOfficialReceiptCore, issueReceiptToken } from "@/lib/receipts/server-receipts";
import { rateLimitOrNull } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "escrow-verify", 20, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, verified: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const dealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  const orderId =
    typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
  const paymentId =
    typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
  const signature =
    typeof body?.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";
  const requestedMockMode = body?.mockMode === true;
  const dealStateToken =
    typeof body?.dealStateToken === "string" ? body.dealStateToken.trim() : "";
  const rawActorRole = typeof body?.actorRole === "string" ? body.actorRole.trim() : "";

  if (
    !dealId ||
    !caseId ||
    !orderId ||
    !paymentId ||
    dealId.length > 80 ||
    orderId.length > 120 ||
    paymentId.length > 120 ||
    !/^[A-Za-z0-9_]+$/.test(orderId) ||
    !/^[A-Za-z0-9_]+$/.test(paymentId)
  ) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "Valid dealId, caseId, razorpay_order_id, and razorpay_payment_id are required.",
      },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, verified: false, error: "Valid authentication token required." },
      { status: 401 }
    );
  }
  const resolved = await resolveDealContext(req, {
    caseId,
    actor,
    clientCustomCase: body?.customCase,
  });
  if (!resolved.ok) {
    return NextResponse.json(
      { ok: false, verified: false, error: resolved.error },
      { status: resolved.status }
    );
  }
  const ctx = resolved.ctx;
  const effectiveRole = ctx.isCustom ? ctx.serverRole : rawActorRole || "broker";
  if (!effectiveRole || !isPaymentRoleAuthorized(effectiveRole)) {
    return NextResponse.json(
      { ok: false, verified: false, error: "Only the Buyer or Broker can fund escrow." },
      { status: 403 }
    );
  }

  const binding = { scope: ctx.scope, dealId, caseId };
  const { keyId, keySecret, liveEnabled } = getRazorpayServerConfig();
  let amountPaise: number;
  let fullDealBalanceInr: number;
  let mockMode: boolean;

  const isTestCapOrder =
    liveEnabled &&
    Boolean(keyId && keyId.startsWith("rzp_test_")) &&
    orderId.startsWith("order_testcap_") &&
    requestedMockMode;

  if (isTestCapOrder) {
    const testCapOrder = parseTestCapDemoOrderId(orderId, binding);
    if (!testCapOrder || !/^pay_demo_[A-Z0-9]{4,24}$/i.test(paymentId)) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Invalid test escrow fallback order ID." },
        { status: 400 }
      );
    }
    amountPaise = testCapOrder.amountPaise;
    fullDealBalanceInr = Math.round(amountPaise / 100);
    mockMode = true;
  } else if (liveEnabled && keyId && keySecret) {
    if (!verifyRazorpaySignature(orderId, paymentId, signature, keySecret)) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Razorpay payment signature verification failed." },
        { status: 400 }
      );
    }
    const check = await verifyRazorpayPaymentWithApi({ orderId, paymentId, keyId, keySecret, binding });
    if (!check.ok || !check.amountPaise) {
      return NextResponse.json(
        { ok: false, verified: false, error: check.error || "Payment could not be verified." },
        { status: 400 }
      );
    }
    amountPaise = check.amountPaise;
    fullDealBalanceInr = Math.round(check.fullDealBalanceInr ?? check.amountPaise / 100);
    mockMode = false;
  } else {
    // Demo mode (no Razorpay keys): the order id itself is an HMAC-bound proof of (deal, amount)
    // issued by POST /api/escrow/order.
    if (!requestedMockMode) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Razorpay is not configured on this server." },
        { status: 400 }
      );
    }
    const demoOrder = parseDemoOrderId(orderId, binding);
    if (!demoOrder || !/^pay_demo_[A-Z0-9]{4,24}$/i.test(paymentId)) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Invalid demo escrow order ID." },
        { status: 400 }
      );
    }
    amountPaise = demoOrder.amountPaise;
    fullDealBalanceInr = Math.round(amountPaise / 100);
    mockMode = true;
  }

  const receiptId = fundingReceiptId(orderId, paymentId);
  if (isEscrowFundingRecorded(receiptId) || (await auditReceiptExists(receiptId))) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "This escrow payment has already been verified and recorded.",
      },
      { status: 409 }
    );
  }

  const amountInr = Math.round(amountPaise / 100);
  const verifiedAt = new Date().toISOString();
  const modeTag = mockMode ? "Demo Test Escrow" : "Razorpay Test Escrow";
  const receipt = sealAuditReceipt({
    receipt_id: receiptId,
    deal_id: dealId,
    case_id: caseId,
    action: "ESCROW_FUNDED",
    approved_at: verifiedAt,
    status: "FUNDED_IN_ESCROW",
    net_payable_inr: amountInr,
    outgoing_message_text: `${modeTag} Locked · Order ${orderId} · Payment ${paymentId}`,
    ...(ctx.isCustom ? {} : { scope: ctx.scope }),
  });

  const inserted = await insertAuditReceiptToSupabase(receipt);
  if (inserted === "duplicate") {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "This escrow payment has already been verified and recorded.",
      },
      { status: 409 }
    );
  }
  markEscrowFundingRecorded(receiptId);
  appendLocalAuditReceipt(receipt);

  const fundingToken = issueFundingToken({
    scope: ctx.scope,
    dealId,
    caseId,
    orderId,
    paymentId,
    amountInr,
    fullDealBalanceInr,
    mockMode,
    verifiedAt,
    receiptId,
  });

  const deal = ctx.preset.expectedResult;
  const receiptCore = buildOfficialReceiptCore({
    ctx,
    deal: dealStateToken
      ? (() => {
          const check = verifyDealStateToken(dealStateToken, dealId, caseId);
          return check.valid ? check.deal : deal;
        })()
      : deal,
    receiptId: `RCPT-${receiptId.slice(4)}`,
    flowType: "BUYER_TO_ESCROW",
    amountInr,
    fullDealBalanceInr,
    transactionRef: paymentId,
    orderId,
    dealSold: false,
    timestamp: verifiedAt,
  });

  await persistContextState(ctx, {
    escrowStatus: "HELD_IN_ESCROW",
    escrowLockedAmount: fullDealBalanceInr,
  });

  return NextResponse.json({
    ok: true,
    verified: true,
    mockMode,
    escrowStatus: "FUNDED_IN_ESCROW",
    paymentStatus: "HELD_IN_ESCROW",
    escrowLockedAmount: fullDealBalanceInr,
    dealId,
    paymentId,
    orderId,
    verifiedAt,
    amountInr,
    fullDealBalanceInr,
    receipt: toPublicAuditReceipt(receipt),
    persisted: inserted === "inserted" ? "supabase" : "local",
    fundingToken,
    receiptToken: issueReceiptToken(receiptCore),
  });
}
