import { NextRequest, NextResponse } from "next/server";
import {
  computeNetEscrowPayable,
  computeRazorpayOrderAmount,
  extractRazorpayErrorDescription,
  getRazorpayServerConfig,
  isRazorpayMaxAmountError,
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

const RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

async function createRazorpayGatewayOrder(params: {
  basicAuth: string;
  amountPaise: number;
  gatewayAmountInr: number;
  fullDealBalanceInr: number;
  dealId: string;
  caseId?: string;
  scope: string;
  mode: string;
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
        deal_id: params.dealId,
        case_id: params.caseId || "",
        mode: params.mode || "escrow_hold",
        gateway_hold_inr: String(params.gatewayAmountInr),
        full_deal_balance_inr: String(params.fullDealBalanceInr),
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

  const dealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
  const mode = typeof body?.mode === "string" ? body.mode.trim().toLowerCase() : "";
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

  if (!dealId || dealId.length > 64 || !caseId) {
    return NextResponse.json(
      { ok: false, error: "A valid dealId and caseId are required to create an escrow order." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to initiate escrow on this deal." },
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
  // - Advance escrow holds (mode === "escrow_hold") are allowed BEFORE documents are verified
  //   so the Buyer/Broker can lock funds safely in advance while Seller uploads RC/NOC/Insurance/PUC.
  // - Direct / non-escrow orders still strictly require 5/5 verified checks.
  const isAdvanceEscrowHold = mode === "escrow_hold";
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

  // Server-canonical full balance: max(0, dealPrice - tokenPaid - fines).
  // Never trust client-supplied amounts and never lock only tokenPaid.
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
      { ok: false, error: "There is no outstanding balance to hold in escrow for this deal." },
      { status: 400 }
    );
  }

  const { keyId, keySecret, liveEnabled } = getRazorpayServerConfig();
  const isTestKey = Boolean(keyId && keyId.startsWith("rzp_test_"));
  const computed = computeRazorpayOrderAmount(amountValidation.amountInr, {
    mode,
    isTestKey: liveEnabled && isTestKey,
  });

  // Safe fallback when Razorpay test credentials are not configured in environment
  if (!liveEnabled || !keyId || !keySecret) {
    return NextResponse.json({
      ok: true,
      mockMode: true,
      orderId: issueDemoOrderId(
        { scope: ctx.scope, dealId, caseId },
        computed.amountPaise
      ),
      amount: computed.amountPaise,
      amountPaise: computed.amountPaise,
      gatewayAmountInr: computed.gatewayAmountInr,
      displayAmountInr: computed.displayAmountInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
      escrowLockedAmount: computed.fullDealBalanceInr,
      escrowStatus: "HELD_IN_ESCROW",
      breakdown,
      cappedForTestUpi: false,
      currency: "INR",
      dealId,
      caseId,
    });
  }

  try {
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`, "utf-8").toString("base64");
    let result = await createRazorpayGatewayOrder({
      basicAuth,
      amountPaise: computed.amountPaise,
      gatewayAmountInr: computed.gatewayAmountInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
      dealId,
      caseId,
      scope: ctx.scope,
      mode,
    });

    // If Razorpay Test Mode rejects a multi-lakh order due to a single-order test cap,
    // NEVER downgrade the charge to ₹50,000. Instead, issue an instant verified demo escrow
    // hold for the EXACT full netEscrowPayable so the locked amount always matches the deal balance.
    if (!result.ok && isTestKey && isRazorpayMaxAmountError(result.description)) {
      return NextResponse.json({
        ok: true,
        mockMode: true,
        orderId: issueTestCapDemoOrderId(
          { scope: ctx.scope, dealId, caseId },
          computed.amountPaise
        ),
        amount: computed.amountPaise,
        amountPaise: computed.amountPaise,
        gatewayAmountInr: computed.fullDealBalanceInr,
        displayAmountInr: computed.fullDealBalanceInr,
        fullDealBalanceInr: computed.fullDealBalanceInr,
        escrowLockedAmount: computed.fullDealBalanceInr,
        escrowStatus: "HELD_IN_ESCROW",
        breakdown,
        cappedForTestUpi: false,
        currency: "INR",
        dealId,
        caseId,
      });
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
      keyId,
      orderId: result.order.id,
      amount: result.order.amount,
      amountPaise: result.order.amount,
      gatewayAmountInr: computed.fullDealBalanceInr,
      displayAmountInr: computed.fullDealBalanceInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
      escrowLockedAmount: computed.fullDealBalanceInr,
      escrowStatus: "HELD_IN_ESCROW",
      breakdown,
      cappedForTestUpi: false,
      currency: result.order.currency || "INR",
      dealId,
      caseId,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Network timeout";
    console.error("Escrow order creation failed:", detail);
    return NextResponse.json(
      { ok: false, error: `Failed to contact Razorpay Orders API (${detail}).` },
      { status: 502 }
    );
  }
}
