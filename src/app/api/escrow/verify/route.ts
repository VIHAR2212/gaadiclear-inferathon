import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getRazorpayServerConfig,
  verifyRazorpaySignature,
} from "@/lib/escrow/razorpay";
import {
  AuditReceipt,
  computeAuditHmac,
  getCanonicalDealRecord,
  loadAuditRecords,
  persistAuditReceiptToSupabase,
  saveAuditRecords,
} from "@/lib/audit/store";

async function recordEscrowFundedReceipt(params: {
  dealId: string;
  caseId?: string;
  amountInr?: number;
  orderId: string;
  paymentId: string;
  verifiedAt: string;
  mockMode: boolean;
}): Promise<{ receipt: AuditReceipt; persisted: "supabase" | "local" }> {
  const canonical = getCanonicalDealRecord(params.dealId, params.caseId);
  const resolvedCaseId = params.caseId || canonical?.caseId || "escrow";
  const resolvedAmount =
    typeof params.amountInr === "number" &&
    Number.isFinite(params.amountInr) &&
    params.amountInr > 0
      ? Math.round(params.amountInr)
      : canonical?.deal.escrow_calculation.net_payable_on_clearance_inr ?? 0;

  const receiptId = `ESC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const modeTag = params.mockMode ? "Demo Test Escrow" : "Razorpay Test Escrow";
  const summaryText = `${modeTag} Locked · Order ${params.orderId} · Payment ${params.paymentId}`;

  const canonicalSnapshot = {
    receipt_id: receiptId,
    deal_id: params.dealId,
    case_id: resolvedCaseId,
    action: "ESCROW_FUNDED" as const,
    approved_at: params.verifiedAt,
    status: "FUNDED_IN_ESCROW" as const,
    net_payable_inr: resolvedAmount,
    order_id: params.orderId,
    payment_id: params.paymentId,
    mock_mode: params.mockMode,
    outgoing_message_text: summaryText,
  };

  const receipt: AuditReceipt = {
    receipt_id: receiptId,
    deal_id: params.dealId,
    case_id: resolvedCaseId,
    action: "ESCROW_FUNDED",
    approved_at: params.verifiedAt,
    status: "FUNDED_IN_ESCROW",
    net_payable_inr: resolvedAmount,
    outgoing_message_text: summaryText,
    hash_algorithm: "HMAC-SHA256",
    snapshot_hash: computeAuditHmac(canonicalSnapshot),
  };

  const existingRecords = loadAuditRecords();
  saveAuditRecords([...existingRecords.slice(-99), receipt]);
  const savedToSupabase = await persistAuditReceiptToSupabase(receipt);

  return {
    receipt,
    persisted: savedToSupabase ? "supabase" : "local",
  };
}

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
  const caseId =
    typeof body?.caseId === "string" && body.caseId.trim().length > 0
      ? body.caseId.trim()
      : undefined;
  const amountInr =
    typeof body?.amountInr === "number" && Number.isFinite(body.amountInr)
      ? Math.round(body.amountInr)
      : undefined;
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

    const verifiedAt = new Date().toISOString();
    const { receipt, persisted } = await recordEscrowFundedReceipt({
      dealId,
      caseId,
      amountInr,
      orderId,
      paymentId,
      verifiedAt,
      mockMode: true,
    });

    return NextResponse.json({
      ok: true,
      verified: true,
      mockMode: true,
      escrowStatus: "FUNDED_IN_ESCROW",
      dealId,
      paymentId,
      orderId,
      verifiedAt,
      receipt,
      persisted,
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

  const verifiedAt = new Date().toISOString();
  const { receipt, persisted } = await recordEscrowFundedReceipt({
    dealId,
    caseId,
    amountInr,
    orderId,
    paymentId,
    verifiedAt,
    mockMode: false,
  });

  return NextResponse.json({
    ok: true,
    verified: true,
    mockMode: false,
    escrowStatus: "FUNDED_IN_ESCROW",
    dealId,
    paymentId,
    orderId,
    verifiedAt,
    receipt,
    persisted,
  });
}
