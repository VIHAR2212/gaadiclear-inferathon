import { NextRequest, NextResponse } from "next/server";
import {
  computeGatewayOrderCap,
  computeNetEscrowPayable,
  extractRazorpayErrorDescription,
  getRazorpayServerConfig,
  validateEscrowAmountInr,
} from "@/lib/escrow/razorpay";
import {
  ESCROW_FIVE_CHECK_LOCK_ERROR,
  isPaymentRoleAuthorized,
} from "@/lib/security/document-firewall";
import { resolveRequestActor } from "@/lib/db/supabase";
import { resolveDealContext, resolveDealSnapshot } from "@/lib/security/trusted-deal";
import {
  issueDemoOrderId,
  issueTestCapDemoOrderId,
  scopeFingerprint,
} from "@/lib/escrow/funding";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import {
  evaluateDealPartyReadiness,
  PARTIES_NOT_READY_ERROR,
} from "@/lib/rules/deal-guardrails";

const RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

async function createRazorpayGatewayOrder(params: {
  basicAuth: string;
  amountPaise: number;
  gatewayAmountInr: number;
  fullDealBalanceInr: number;
  dealId: string;
  caseId?: string;
  scope: string;
  paymentMode: "DIRECT" | "ESCROW";
  rawMode: string;
}): Promise<
  | { ok: true; order: { id: string; amount: number; currency: string } }
  | { ok: false; status: number; description: string }
> {
  const rzpRes = await fetch(RAZORPAY_ORDERS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${params.basicAuth}`,
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.dealId.slice(0, 40),
      notes: {
        dealId: params.dealId,
        deal_id: params.dealId,
        case_id: params.caseId || "",
        paymentMode: params.paymentMode,
        mode: params.rawMode || (params.paymentMode === "DIRECT" ? "direct" : "escrow_hold"),
        fullNetPayable: String(params.fullDealBalanceInr),
        full_deal_balance_inr: String(params.fullDealBalanceInr),
        gateway_hold_inr: String(params.gatewayAmountInr),
        gc_scope: scopeFingerprint(params.scope),
        platform: "GaadiClear",
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!rzpRes.ok) {
    let errPayload: unknown = null;
    try {
      errPayload = await rzpRes.json();
    } catch {
      errPayload = null;
    }
    const description = extractRazorpayErrorDescription(errPayload, rzpRes.status);
    return { ok: false, status: rzpRes.status, description };
  }

  const order = (await rzpRes.json()) as {
    id?: string;
    amount?: number;
    currency?: string;
  };
  if (!order.id) {
    return {
      ok: false,
      status: 502,
      description: "Razorpay did not return a valid order ID.",
    };
  }
  return {
    ok: true,
    order: {
      id: order.id,
      amount:
        typeof order.amount === "number" && order.amount > 0
          ? order.amount
          : params.amountPaise,
      currency: order.currency || "INR",
    },
  };
}

export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "escrow-order", 20, 60_000);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const rawDealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  const rawMode = typeof body?.mode === "string" ? body.mode.trim().toLowerCase() : "";
  const rawActorRole =
    typeof body?.actorRole === "string"
      ? body.actorRole.trim()
      : typeof body?.role === "string"
      ? body.role.trim()
      : "";
  const dealStateToken =
    typeof body?.dealStateToken === "string" && body.dealStateToken.trim().length > 0
      ? body.dealStateToken.trim()
      : "";

  if (!caseId || rawDealId.length > 64) {
    return NextResponse.json(
      { ok: false, error: "A valid caseId is required to create a Razorpay order." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to initiate payment on this deal." },
      { status: 401 }
    );
  }

  const resolved = await resolveDealContext(req, {
    caseId,
    actor,
    clientCustomCase: body?.customCase,
  });
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }
  const ctx = resolved.ctx;
  if (
    ctx.isCustom &&
    !evaluateDealPartyReadiness(ctx.record, { isCustomCase: true }).hasBothParties
  ) {
    return NextResponse.json(
      { ok: false, error: PARTIES_NOT_READY_ERROR, waitingForParties: true },
      { status: 403 }
    );
  }
  const dealId = rawDealId || ctx.preset.expectedResult.deal_id;

  // Zero-Trust Role Gate: custom deals use the server-resolved role only; built-in demo
  // cases honor the demo role switcher. Sellers can NEVER initiate escrow or payment.
  const effectiveRole = ctx.isCustom ? ctx.serverRole : rawActorRole || "broker";
  if (!effectiveRole || !isPaymentRoleAuthorized(effectiveRole)) {
    return NextResponse.json({ ok: false, error: ESCROW_FIVE_CHECK_LOCK_ERROR }, { status: 403 });
  }

  const snapshot = await resolveDealSnapshot(ctx, {
    dealId,
    caseId,
    ...(dealStateToken ? { dealStateToken } : {}),
  });
  if (!snapshot.ok) {
    return NextResponse.json({ ok: false, error: snapshot.error }, { status: snapshot.status });
  }

  // Escrow-First Workflow:
  // - Advance escrow holds (mode === "escrow_hold" or "escrow") are allowed BEFORE documents are verified.
  // - Direct instant payout (mode === "direct") strictly requires 5/5 verified checks.
  const isAdvanceEscrowHold = rawMode === "escrow_hold" || rawMode === "escrow";
  const paymentMode: "DIRECT" | "ESCROW" = rawMode === "direct" ? "DIRECT" : "ESCROW";

  if (ctx.dealStatus === "SOLD") {
    return NextResponse.json(
      { ok: false, error: "This vehicle deal is already marked SOLD and settled." },
      { status: 403 }
    );
  }
  if (!isAdvanceEscrowHold && !snapshot.clearance?.cleared) {
    return NextResponse.json(
      {
        ok: false,
        error: ESCROW_FIVE_CHECK_LOCK_ERROR,
        missingChecks: snapshot.clearance?.missing ?? [],
      },
      { status: 403 }
    );
  }

  // Server-canonical full net payable: max(0, dealPrice - tokenPaid - fines).
  // Never trust client-supplied amounts and never charge only tokenPaid.
  const agreedPrice = Math.max(0, Number(snapshot.deal.extracted_records.agreed_price_inr || 0));
  const tokenPaid = Math.max(0, Number(snapshot.deal.extracted_records.token_paid_upi_inr || 0));
  const unpaidFines = snapshot.deal.extracted_records.pending_echallans
    .filter((c) => c.status === "UNPAID")
    .reduce((sum, c) => sum + Math.max(0, Number(c.amount_inr) || 0), 0);
  const appliedFines =
    snapshot.deal.escrow_calculation.deductions_inr > 0
      ? snapshot.deal.escrow_calculation.deductions_inr
      : unpaidFines;
  const breakdown = computeNetEscrowPayable({
    dealPrice: agreedPrice,
    tokenPaid,
    fines: appliedFines,
  });
  const netPayable =
    breakdown.netEscrowPayable > 0
      ? breakdown.netEscrowPayable
      : snapshot.deal.escrow_calculation.net_payable_on_clearance_inr;

  const amountValidation = validateEscrowAmountInr(netPayable);
  if (!amountValidation.valid || !amountValidation.amountInr) {
    return NextResponse.json(
      { ok: false, error: "There is no outstanding balance to settle for this deal." },
      { status: 400 }
    );
  }

  // Cap the Razorpay Standard Checkout gateway order at ₹5,00,000 (50,000,000 paise)
  // while preserving the exact full netPayable in notes & response so deals > ₹5L
  // (e.g. ₹5,50,000 or ₹6,49,500) always open Razorpay Checkout cleanly and settle in full.
  const { fullNetPayable, gatewayRupees, gatewayPaise, cappedAtGatewayLimit } =
    computeGatewayOrderCap(amountValidation.amountInr);

  const { keyId, keySecret, liveEnabled } = getRazorpayServerConfig();
  const isTestKey = Boolean(keyId && keyId.startsWith("rzp_test_"));

  // Safe fallback when Razorpay credentials are not configured in environment
  if (!liveEnabled || !keyId || !keySecret) {
    const demoOrderId = issueDemoOrderId(
      { scope: ctx.scope, dealId, caseId },
      gatewayPaise
    );
    return NextResponse.json({
      ok: true,
      mockMode: true,
      orderId: demoOrderId,
      order_id: demoOrderId,
      amount: gatewayPaise,
      amountPaise: gatewayPaise,
      gatewayAmountInr: gatewayRupees,
      displayAmountInr: fullNetPayable,
      netPayable: fullNetPayable,
      fullDealBalanceInr: fullNetPayable,
      escrowLockedAmount: fullNetPayable,
      escrowStatus: paymentMode === "DIRECT" ? "RELEASED_TO_SELLER" : "HELD_IN_ESCROW",
      paymentMode,
      breakdown,
      cappedForTestUpi: false,
      cappedAtGatewayLimit,
      currency: "INR",
      dealId,
      caseId,
    });
  }

  const buildTestFallbackResponse = (fallbackReason: string) => {
    const fallbackOrderId = issueTestCapDemoOrderId(
      { scope: ctx.scope, dealId, caseId },
      gatewayPaise
    );
    return NextResponse.json({
      ok: true,
      mockMode: true,
      fallbackReason,
      orderId: fallbackOrderId,
      order_id: fallbackOrderId,
      amount: gatewayPaise,
      amountPaise: gatewayPaise,
      gatewayAmountInr: gatewayRupees,
      displayAmountInr: fullNetPayable,
      netPayable: fullNetPayable,
      fullDealBalanceInr: fullNetPayable,
      escrowLockedAmount: fullNetPayable,
      escrowStatus: paymentMode === "DIRECT" ? "RELEASED_TO_SELLER" : "HELD_IN_ESCROW",
      paymentMode,
      breakdown,
      cappedForTestUpi: false,
      cappedAtGatewayLimit,
      currency: "INR",
      dealId,
      caseId,
    });
  };

  try {
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`, "utf-8").toString("base64");
    const result = await createRazorpayGatewayOrder({
      basicAuth,
      amountPaise: gatewayPaise,
      gatewayAmountInr: gatewayRupees,
      fullDealBalanceInr: fullNetPayable,
      dealId,
      caseId,
      scope: ctx.scope,
      paymentMode,
      rawMode,
    });

    // If Razorpay Test Mode rejects the request (e.g., test-account limit or invalid sandbox state),
    // return a clean HMAC-bound fallback order payload so demo checkout completes cleanly.
    if (!result.ok && isTestKey) {
      console.warn("Razorpay Test Mode order fallback:", result.status, result.description);
      return buildTestFallbackResponse(result.description);
    }

    if (!result.ok) {
      console.error("Razorpay Orders API error:", result.status, result.description);
      return NextResponse.json(
        {
          ok: false,
          error: result.description,
          razorpayStatus: result.status,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      mockMode: false,
      key: keyId,
      keyId,
      orderId: result.order.id,
      order_id: result.order.id,
      amount: result.order.amount,
      amountPaise: result.order.amount,
      gatewayAmountInr: gatewayRupees,
      displayAmountInr: fullNetPayable,
      netPayable: fullNetPayable,
      fullDealBalanceInr: fullNetPayable,
      escrowLockedAmount: fullNetPayable,
      escrowStatus: paymentMode === "DIRECT" ? "RELEASED_TO_SELLER" : "HELD_IN_ESCROW",
      paymentMode,
      breakdown,
      cappedForTestUpi: false,
      cappedAtGatewayLimit,
      currency: result.order.currency || "INR",
      dealId,
      caseId,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Network timeout";
    console.error("Razorpay order creation failed:", detail);
    if (isTestKey) {
      return buildTestFallbackResponse(`Razorpay test API unreachable (${detail})`);
    }
    return NextResponse.json(
      { ok: false, error: `Failed to contact Razorpay Orders API (${detail}).` },
      { status: 502 }
    );
  }
}
