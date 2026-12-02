import { NextRequest, NextResponse } from "next/server";
import {
  getRazorpayServerConfig,
  verifyRazorpaySignature,
} from "@/lib/escrow/razorpay";

export async function POST(req: NextRequest) {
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
  const orderId =
    typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
  const paymentId =
    typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
  const signature =
    typeof body?.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";
  const requestedMockMode = body?.mockMode === true;

  if (!dealId || !orderId || !paymentId) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "dealId, razorpay_order_id, and razorpay_payment_id are required.",
      },
      { status: 400 }
    );
  }

  const { keySecret, liveEnabled } = getRazorpayServerConfig();

  // Security guard: never allow client-supplied mockMode to bypass live signature checks
  // when Razorpay keys are configured on the server.
  if (requestedMockMode && !liveEnabled) {
    if (!orderId.startsWith("order_demo_")) {
      return NextResponse.json(
        { ok: false, verified: false, error: "Invalid demo escrow order ID." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      verified: true,
      mockMode: true,
      escrowStatus: "FUNDED_IN_ESCROW",
      dealId,
      paymentId,
      orderId,
      verifiedAt: new Date().toISOString(),
    });
  }

  if (!keySecret) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "Razorpay secret is not configured on the server for live signature verification.",
      },
      { status: 400 }
    );
  }

  const isSignatureValid = verifyRazorpaySignature(orderId, paymentId, signature, keySecret);
  if (!isSignatureValid) {
    return NextResponse.json(
      {
        ok: false,
        verified: false,
        error: "Razorpay payment signature verification failed.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    verified: true,
    mockMode: false,
    escrowStatus: "FUNDED_IN_ESCROW",
    dealId,
    paymentId,
    orderId,
    verifiedAt: new Date().toISOString(),
  });
}
