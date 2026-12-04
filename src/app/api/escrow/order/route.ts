import { NextRequest, NextResponse } from "next/server";
import {
  computeRazorpayOrderAmount,
  extractRazorpayErrorDescription,
  getRazorpayServerConfig,
  validateEscrowAmountInr,
} from "@/lib/escrow/razorpay";

const RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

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
      amountPaise: computed.amountPaise,
      gatewayAmountInr: computed.gatewayAmountInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
      cappedForTestUpi: computed.cappedForTestUpi,
      currency: "INR",
      dealId,
      caseId,
    });
  }

  try {
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`, "utf-8").toString("base64");
    const rzpRes = await fetch(RAZORPAY_ORDERS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${basicAuth}`,
      },
      body: JSON.stringify({
        amount: computed.amountPaise,
        currency: "INR",
        receipt: dealId.slice(0, 40),
        notes: {
          deal_id: dealId,
          case_id: caseId || "",
          mode: mode || "escrow_hold",
          gateway_hold_inr: String(computed.gatewayAmountInr),
          full_deal_balance_inr: String(computed.fullDealBalanceInr),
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
      console.error("Razorpay Orders API error:", rzpRes.status, description);
      return NextResponse.json(
        {
          ok: false,
          error: description,
          razorpayStatus: rzpRes.status,
        },
        { status: 502 }
      );
    }

    const order = (await rzpRes.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
    };

    if (!order.id) {
      return NextResponse.json(
        { ok: false, error: "Razorpay did not return a valid order ID." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      mockMode: false,
      keyId,
      orderId: order.id,
      amountPaise: typeof order.amount === "number" && order.amount > 0 ? order.amount : computed.amountPaise,
      gatewayAmountInr: computed.gatewayAmountInr,
      fullDealBalanceInr: computed.fullDealBalanceInr,
      cappedForTestUpi: computed.cappedForTestUpi,
      currency: order.currency || "INR",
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
