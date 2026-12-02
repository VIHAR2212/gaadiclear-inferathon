import { NextRequest, NextResponse } from "next/server";
import {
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
  const amountValidation = validateEscrowAmountInr(body?.amountInr);

  if (!dealId || dealId.length > 64) {
    return NextResponse.json(
      { ok: false, error: "A valid dealId is required to create an escrow order." },
      { status: 400 }
    );
  }

  if (!amountValidation.valid || !amountValidation.amountPaise) {
    return NextResponse.json(
      { ok: false, error: amountValidation.error || "Invalid escrow amount." },
      { status: 400 }
    );
  }

  const { keyId, keySecret, liveEnabled } = getRazorpayServerConfig();

  // Safe fallback when Razorpay test credentials are not configured in environment
  if (!liveEnabled || !keyId || !keySecret) {
    return NextResponse.json({
      ok: true,
      mockMode: true,
      orderId: `order_demo_${Date.now()}`,
      amountPaise: amountValidation.amountPaise,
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
        amount: amountValidation.amountPaise,
        currency: "INR",
        receipt: dealId.slice(0, 40),
        notes: {
          deal_id: dealId,
          case_id: caseId || "",
          platform: "GaadiClear",
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!rzpRes.ok) {
      console.error("Razorpay Orders API error:", rzpRes.status);
      return NextResponse.json(
        { ok: false, error: "Could not create Razorpay test escrow order right now." },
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
      amountPaise: typeof order.amount === "number" ? order.amount : amountValidation.amountPaise,
      currency: order.currency || "INR",
      dealId,
      caseId,
    });
  } catch (error) {
    console.error("Escrow order creation failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to contact Razorpay Orders API." },
      { status: 502 }
    );
  }
}
