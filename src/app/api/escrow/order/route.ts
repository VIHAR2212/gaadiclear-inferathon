import { NextRequest, NextResponse } from "next/server";
import {
  computeRazorpayOrderAmount,
  extractRazorpayErrorDescription,
  getRazorpayServerConfig,
  isRazorpayMaxAmountError,
  RAZORPAY_TEST_FALLBACK_AMOUNT_INR,
  validateEscrowAmountInr,
} from "@/lib/escrow/razorpay";

const RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

async function createRazorpayGatewayOrder(params: {
  basicAuth: string;
  amountPaise: number;
  gatewayAmountInr: number;
  fullDealBalanceInr: number;
  dealId: string;
  caseId?: string;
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
  const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : undefined;
  const mode = typeof body?.mode === "string" ? body.mode.trim().toLowerCase() : "";
  const amountValidation = validateEscrowAmountInr(body?.amountInr);

  if (!dealId || dealId.length > 64) {
    return NextResponse.json(
      { ok: false, error: "A valid dealId is required to create an escrow order." },
      { status: 400 }
    );
  }

  if (!amountValidation.valid || !amountValidation.amountInr || !amountValidation.amountPaise) {
    return NextResponse.json(
      { ok: false, error: amountValidation.error || "Invalid escrow amount." },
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
      orderId: `order_demo_${Date.now()}`,
      amount: computed.amountPaise,
      amountPaise: computed.amountPaise,
      gatewayAmountInr: computed.gatewayAmountInr,
      displayAmountInr: computed.displayAmountInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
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
      mode,
    });

    let effectiveGatewayInr = computed.gatewayAmountInr;
    let usedTestFallback = false;

    // If Razorpay Test Mode rejects a multi-lakh order due to a test maximum-amount cap,
    // automatically retry with a safe test amount while keeping displayAmountInr & fullDealBalanceInr intact.
    if (
      !result.ok &&
      isTestKey &&
      computed.fullDealBalanceInr > RAZORPAY_TEST_FALLBACK_AMOUNT_INR &&
      isRazorpayMaxAmountError(result.description)
    ) {
      const safeRetryInr = RAZORPAY_TEST_FALLBACK_AMOUNT_INR;
      const safeRetryPaise = Math.round(safeRetryInr * 100);
      const retryResult = await createRazorpayGatewayOrder({
        basicAuth,
        amountPaise: safeRetryPaise,
        gatewayAmountInr: safeRetryInr,
        fullDealBalanceInr: computed.fullDealBalanceInr,
        dealId,
        caseId,
        mode,
      });
      if (retryResult.ok) {
        result = retryResult;
        effectiveGatewayInr = safeRetryInr;
        usedTestFallback = true;
      }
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
      gatewayAmountInr: effectiveGatewayInr,
      displayAmountInr: computed.fullDealBalanceInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
      cappedForTestUpi: usedTestFallback,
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
