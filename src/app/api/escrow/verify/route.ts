import { NextRequest, NextResponse } from "next/server";
import {
  computeNetEscrowPayable,
  getRazorpayServerConfig,
  verifyRazorpaySignature,
} from "@/lib/escrow/razorpay";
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
import {
  persistContextState,
  resolveDealContext,
  resolveDealSnapshot,
} from "@/lib/security/trusted-deal";
import {
  ESCROW_FIVE_CHECK_LOCK_ERROR,
  isPaymentRoleAuthorized,
} from "@/lib/security/document-firewall";
import {
  fundingReceiptId,
  issueFundingToken,
  parseDemoOrderId,
  parseTestCapDemoOrderId,
  verifyRazorpayPaymentWithApi,
} from "@/lib/escrow/funding";
import { buildOfficialReceiptCore, issueReceiptToken } from "@/lib/receipts/server-receipts";
import { recordCaseAuditLogServer } from "@/lib/logs/server-case-logs";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import {
  evaluateDealPartyReadiness,
  PARTIES_NOT_READY_ERROR,
} from "@/lib/rules/deal-guardrails";

function computeCanonicalNetPayable(deal: {
  extracted_records: {
    agreed_price_inr?: number;
    token_paid_upi_inr?: number;
    pending_echallans: { status: string; amount_inr: number }[];
  };
  escrow_calculation: {
    deductions_inr: number;
    net_payable_on_clearance_inr: number;
  };
}): number {
  const agreedPrice = Math.max(0, Number(deal.extracted_records.agreed_price_inr || 0));
  const tokenPaid = Math.max(0, Number(deal.extracted_records.token_paid_upi_inr || 0));
  const unpaidFines = deal.extracted_records.pending_echallans
    .filter((c) => c.status === "UNPAID")
    .reduce((sum, c) => sum + Math.max(0, Number(c.amount_inr) || 0), 0);
  const appliedFines =
    deal.escrow_calculation.deductions_inr > 0
      ? deal.escrow_calculation.deductions_inr
      : unpaidFines;
  const breakdown = computeNetEscrowPayable({
    dealPrice: agreedPrice,
    tokenPaid,
    fines: appliedFines,
  });
  return breakdown.netEscrowPayable > 0
    ? breakdown.netEscrowPayable
    : Math.max(0, Math.round(Number(deal.escrow_calculation.net_payable_on_clearance_inr || 0)));
}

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

  const rawDealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  const rawMode = typeof body?.mode === "string" ? body.mode.trim().toLowerCase() : "";
  const isDirectMode = rawMode === "direct";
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
    !caseId ||
    !orderId ||
    !paymentId ||
    rawDealId.length > 80 ||
    orderId.length > 120 ||
    paymentId.length > 120 ||
    !/^[A-Za-z0-9_]+$/.test(orderId) ||
    !/^[A-Za-z0-9_]+$/.test(paymentId)
  ) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "Valid caseId, razorpay_order_id, and razorpay_payment_id are required.",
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
  if (
    ctx.isCustom &&
    !evaluateDealPartyReadiness(ctx.record, { isCustomCase: true }).hasBothParties
  ) {
    return NextResponse.json(
      { ok: false, verified: false, error: PARTIES_NOT_READY_ERROR, waitingForParties: true },
      { status: 403 }
    );
  }
  const dealId = rawDealId || ctx.preset.expectedResult.deal_id;
  const effectiveRole = ctx.isCustom ? ctx.serverRole : rawActorRole || "broker";
  if (!effectiveRole || !isPaymentRoleAuthorized(effectiveRole)) {
    return NextResponse.json(
      { ok: false, verified: false, error: "Only the Buyer or Broker can complete payment." },
      { status: 403 }
    );
  }

  // Resolve verified deal state (and strictly enforce 5/5 checks for Direct Instant Payout)
  const snapshot = await resolveDealSnapshot(ctx, {
    dealId,
    caseId,
    ...(dealStateToken ? { dealStateToken } : {}),
  });
  if (!snapshot.ok) {
    return NextResponse.json(
      { ok: false, verified: false, error: snapshot.error },
      { status: snapshot.status }
    );
  }
  if (isDirectMode) {
    if (ctx.dealStatus === "SOLD") {
      return NextResponse.json(
        { ok: false, verified: false, error: "This vehicle deal is already marked SOLD." },
        { status: 409 }
      );
    }
    if (!snapshot.clearance?.cleared) {
      return NextResponse.json(
        {
          ok: false,
          verified: false,
          error: ESCROW_FIVE_CHECK_LOCK_ERROR,
          missingChecks: snapshot.clearance?.missing ?? [],
        },
        { status: 403 }
      );
    }
  }

  const canonicalFullNetPayable = computeCanonicalNetPayable(snapshot.deal);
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
        { ok: false, verified: false, error: "Invalid test payment fallback order ID." },
        { status: 400 }
      );
    }
    amountPaise = testCapOrder.amountPaise;
    fullDealBalanceInr = Math.max(Math.round(amountPaise / 100), canonicalFullNetPayable);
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
    fullDealBalanceInr = Math.max(
      Math.round(check.fullDealBalanceInr ?? check.amountPaise / 100),
      canonicalFullNetPayable
    );
    mockMode = false;
  } else {
    // Demo mode (no Razorpay keys): the order id itself is an HMAC-bound proof of (deal, amount)
    // issued by POST /api/escrow/order or POST /api/razorpay/create-order.
    if (!requestedMockMode) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Razorpay is not configured on this server." },
        { status: 400 }
      );
    }
    const demoOrder = parseDemoOrderId(orderId, binding);
    if (!demoOrder || !/^pay_demo_[A-Z0-9]{4,24}$/i.test(paymentId)) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Invalid demo payment order ID." },
        { status: 400 }
      );
    }
    amountPaise = demoOrder.amountPaise;
    fullDealBalanceInr = Math.max(Math.round(amountPaise / 100), canonicalFullNetPayable);
    mockMode = true;
  }

  const receiptId = fundingReceiptId(orderId, paymentId);
  if (isEscrowFundingRecorded(receiptId) || (await auditReceiptExists(receiptId))) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "This payment has already been verified and recorded.",
      },
      { status: 409 }
    );
  }

  const gatewayAmountInr = Math.round(amountPaise / 100);
  const verifiedAt = new Date().toISOString();
  const resolvedDeal = dealStateToken
    ? (() => {
        const check = verifyDealStateToken(dealStateToken, dealId, caseId);
        return check.valid ? check.deal : snapshot.deal;
      })()
    : snapshot.deal;

  // DIRECT INSTANT PAYOUT SETTLEMENT PATH (mode === "DIRECT")
  if (isDirectMode) {
    const utrNumber = `UTRGC${receiptId.slice(4, 14).toUpperCase()}`;
    const modeTag = mockMode ? "Demo Direct Settlement" : "Razorpay Direct Settlement";
    const directReceipt = sealAuditReceipt({
      receipt_id: receiptId,
      deal_id: dealId,
      case_id: caseId,
      action: "RELEASE_ESCROW",
      approved_at: verifiedAt,
      status: resolvedDeal.status,
      net_payable_inr: fullDealBalanceInr,
      outgoing_message_text: `${modeTag} · Full Balance ₹${fullDealBalanceInr.toLocaleString(
        "en-IN"
      )} · UTR ${utrNumber} · Order ${orderId} · Payment ${paymentId}`,
      ...(ctx.isCustom ? {} : { scope: ctx.scope }),
    });

    const inserted = await insertAuditReceiptToSupabase(directReceipt);
    if (inserted === "duplicate") {
      return NextResponse.json(
        {
          ok: false,
          verified: false,
          error: "This payment has already been verified and recorded.",
        },
        { status: 409 }
      );
    }
    markEscrowFundingRecorded(receiptId);
    appendLocalAuditReceipt(directReceipt);

    const receiptCore = buildOfficialReceiptCore({
      ctx,
      deal: resolvedDeal,
      receiptId: `RCPT-${receiptId.slice(4)}`,
      flowType: "DIRECT_PAYMENT",
      amountInr: fullDealBalanceInr,
      fullDealBalanceInr,
      transactionRef: utrNumber,
      orderId,
      dealSold: true,
      timestamp: verifiedAt,
    });

    const updatedCase = await persistContextState(ctx, {
      dealStatus: "SOLD",
      soldAt: verifiedAt,
      escrowStatus: "RELEASED_TO_SELLER",
      escrowLockedAmount: fullDealBalanceInr,
    });

    await recordCaseAuditLogServer(
      {
        caseId,
        role: effectiveRole === "buyer" ? "buyer" : "broker",
        actorEmail: actor.userEmail || ctx.record?.buyerEmail || "buyer@gaadiclear.in",
        actorName:
          ctx.record?.buyerName ||
          ctx.record?.brokerName ||
          (effectiveRole === "buyer" ? "Buyer" : "Broker"),
        shareCode: ctx.record?.shareCode,
        action: "Direct Payment Settled via Razorpay · Vehicle Marked SOLD",
        details: `Settled full net balance ₹${fullDealBalanceInr.toLocaleString(
          "en-IN"
        )} (Gateway ₹${gatewayAmountInr.toLocaleString(
          "en-IN"
        )}) · UTR ${utrNumber} · Payment ${paymentId} · Order ${orderId}`,
      },
      { sandboxId: ctx.sandboxId }
    );

    return NextResponse.json({
      ok: true,
      verified: true,
      mockMode,
      mode: "DIRECT",
      flowType: "DIRECT_PAYMENT",
      dealStatus: "SOLD",
      soldAt: verifiedAt,
      escrowStatus: "RELEASED_TO_SELLER",
      paymentStatus: "RELEASED_TO_SELLER",
      escrowLockedAmount: fullDealBalanceInr,
      dealId,
      caseId,
      paymentId,
      orderId,
      utrNumber,
      verifiedAt,
      amountInr: fullDealBalanceInr,
      gatewayAmountInr,
      fullDealBalanceInr,
      receipt: toPublicAuditReceipt(directReceipt),
      persisted: inserted === "inserted" ? "supabase" : "local",
      receiptToken: issueReceiptToken(receiptCore),
      ...(updatedCase ? { case: updatedCase } : {}),
    });
  }

  // ESCROW ADVANCE HOLD VERIFICATION PATH (mode === "ESCROW" / default)
  const modeTag = mockMode ? "Demo Test Escrow" : "Razorpay Test Escrow";
  const receipt = sealAuditReceipt({
    receipt_id: receiptId,
    deal_id: dealId,
    case_id: caseId,
    action: "ESCROW_FUNDED",
    approved_at: verifiedAt,
    status: "FUNDED_IN_ESCROW",
    net_payable_inr: fullDealBalanceInr,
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
    amountInr: gatewayAmountInr,
    fullDealBalanceInr,
    mockMode,
    verifiedAt,
    receiptId,
  });

  const receiptCore = buildOfficialReceiptCore({
    ctx,
    deal: resolvedDeal,
    receiptId: `RCPT-${receiptId.slice(4)}`,
    flowType: "BUYER_TO_ESCROW",
    amountInr: gatewayAmountInr,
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
    mode: "ESCROW",
    escrowStatus: "FUNDED_IN_ESCROW",
    paymentStatus: "HELD_IN_ESCROW",
    escrowLockedAmount: fullDealBalanceInr,
    dealId,
    caseId,
    paymentId,
    orderId,
    verifiedAt,
    amountInr: gatewayAmountInr,
    gatewayAmountInr,
    fullDealBalanceInr,
    receipt: toPublicAuditReceipt(receipt),
    persisted: inserted === "inserted" ? "supabase" : "local",
    fundingToken,
    receiptToken: issueReceiptToken(receiptCore),
  });
}
