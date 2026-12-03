import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ApprovalAction,
  AuditReceipt,
  computeAuditHmac,
  fetchAuditReceiptsWithFallback,
  getCanonicalDealRecord,
  isEscrowAlreadyReleased,
  loadAuditRecords,
  markEscrowReleased,
  persistAuditReceiptToSupabase,
  saveAuditRecords,
  verifyDealStateToken,
} from "@/lib/audit/store";
import {
  enforceDealInvariants,
  evaluateEscrowEligibility,
  MIN_MATCH_CONFIDENCE,
} from "@/lib/rules/rto-engine";
import { containsUnsafeDraft } from "@/lib/sie/pipeline";
import { DealAnalysisResult } from "@/types/deal";

const ALLOWED_ACTIONS = new Set<ApprovalAction>(["SEND_WHATSAPP_REPLY", "RELEASE_ESCROW"]);

export async function GET() {
  const { receipts, supabaseConnected } = await fetchAuditReceiptsWithFallback(50);
  return NextResponse.json({ ok: true, supabaseConnected, receipts });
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

  try {
    // S-1 & CRITICAL-1 Zero-Trust: Read ONLY dealId, optional caseId, action,
    // optional expectedNetPayableInr, and optional HMAC-SHA256 signed dealStateToken.
    // Explicitly ignore any unsigned caller-supplied rule_evaluations, active_on_rc,
    // form_35_noc_verified, match_confidence, payout_unlocked, or deal objects.
    const dealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : undefined;
    const action = body?.action as ApprovalAction;
    const dealStateToken =
      typeof body?.dealStateToken === "string" && body.dealStateToken.trim().length > 0
        ? body.dealStateToken.trim()
        : undefined;
    const expectedNetPayableInr =
      typeof body?.expectedNetPayableInr === "number" &&
      Number.isFinite(body.expectedNetPayableInr)
        ? Math.round(body.expectedNetPayableInr)
        : undefined;

    if (!dealId) {
      return NextResponse.json(
        { ok: false, error: "A valid dealId is required for approval." },
        { status: 400 }
      );
    }

    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid approval action. Use SEND_WHATSAPP_REPLY or RELEASE_ESCROW.",
        },
        { status: 400 }
      );
    }

    let resolvedCaseId: string;
    let resolvedDeal: DealAnalysisResult;
    let releaseKey: string | number;

    if (dealStateToken) {
      // CRITICAL-1: Stateless cross-container HMAC-SHA256 verification via timingSafeEqual
      const verifiedToken = verifyDealStateToken(dealStateToken, dealId, caseId);
      if (!verifiedToken.valid) {
        return NextResponse.json(
          { ok: false, error: verifiedToken.error },
          { status: 400 }
        );
      }
      resolvedCaseId = verifiedToken.payload.caseId;
      resolvedDeal = verifiedToken.deal;
      releaseKey = `tok:${verifiedToken.payload.nonce}`;
    } else {
      // Fallback lookup from canonical server-side records (rejects mismatched dealId/caseId pairs)
      const canonical = getCanonicalDealRecord(dealId, caseId);
      if (!canonical) {
        return NextResponse.json(
          { ok: false, error: `Unknown or mismatched dealId '${dealId}'. Approval denied.` },
          { status: 404 }
        );
      }
      resolvedCaseId = canonical.caseId;
      resolvedDeal = canonical.deal;
      releaseKey = `v${canonical.version}`;
    }

    // Re-run all mandatory RTO & confidence invariants server-side
    const enforcedDeal = enforceDealInvariants(resolvedDeal);
    const eligibility = evaluateEscrowEligibility(enforcedDeal);

    if (action === "SEND_WHATSAPP_REPLY") {
      if (containsUnsafeDraft(enforcedDeal.outgoing_message.text)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Outgoing WhatsApp reply failed server safety verification and cannot be sent.",
          },
          { status: 400 }
        );
      }
    }

    if (action === "RELEASE_ESCROW") {
      const hasUnverifiedLoan =
        enforcedDeal.extracted_records.hypothecation.active_on_rc &&
        !enforcedDeal.extracted_records.hypothecation.form_35_noc_verified;
      const hasLowConfidence =
        enforcedDeal.vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE;

      if (
        !eligibility.eligible ||
        !enforcedDeal.escrow_calculation.payout_unlocked ||
        hasUnverifiedLoan ||
        hasLowConfidence
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              eligibility.lockReason ||
              "Escrow payout is locked until all mandatory RTO and confidence checks pass.",
            reasons: eligibility.reasons,
            dealId: enforcedDeal.deal_id,
            status: enforcedDeal.status,
          },
          { status: 400 }
        );
      }

      if (
        expectedNetPayableInr !== undefined &&
        expectedNetPayableInr !== enforcedDeal.escrow_calculation.net_payable_on_clearance_inr
      ) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Payout amount changed since you last viewed this deal. Refresh and review before approving.",
          },
          { status: 409 }
        );
      }

      if (isEscrowAlreadyReleased(enforcedDeal.deal_id, releaseKey)) {
        return NextResponse.json(
          {
            ok: false,
            error: `Escrow payout has already been released for ${enforcedDeal.deal_id}. Duplicate payout blocked.`,
          },
          { status: 409 }
        );
      }
    }

    const existingRecords = loadAuditRecords();
    const approvedAt = new Date().toISOString();
    const receiptId = `REC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const canonicalSnapshot = {
      receipt_id: receiptId,
      deal_id: enforcedDeal.deal_id,
      case_id: resolvedCaseId,
      action,
      approved_at: approvedAt,
      status: enforcedDeal.status,
      registration_number: enforcedDeal.vehicle_match.registration_number,
      match_confidence: enforcedDeal.vehicle_match.match_confidence,
      hypothecation: enforcedDeal.extracted_records.hypothecation,
      net_payable_inr: enforcedDeal.escrow_calculation.net_payable_on_clearance_inr,
      payout_unlocked: enforcedDeal.escrow_calculation.payout_unlocked,
      outgoing_message_text: enforcedDeal.outgoing_message.text,
    };

    // S-6: Tamper-evident HMAC-SHA256 signature for audit receipt
    const snapshotHash = computeAuditHmac(canonicalSnapshot);

    const receipt: AuditReceipt = {
      receipt_id: receiptId,
      deal_id: enforcedDeal.deal_id,
      case_id: resolvedCaseId,
      action,
      approved_at: approvedAt,
      status: enforcedDeal.status,
      net_payable_inr: enforcedDeal.escrow_calculation.net_payable_on_clearance_inr,
      outgoing_message_text: enforcedDeal.outgoing_message.text,
      hash_algorithm: "HMAC-SHA256",
      snapshot_hash: snapshotHash,
    };

    if (action === "RELEASE_ESCROW") {
      markEscrowReleased(enforcedDeal.deal_id, releaseKey);
    }

    saveAuditRecords([...existingRecords.slice(-99), receipt]);
    const savedToSupabase = await persistAuditReceiptToSupabase(receipt);

    return NextResponse.json({
      ok: true,
      receipt,
      deal: enforcedDeal,
      persisted: savedToSupabase ? "supabase" : "local",
    });
  } catch (error) {
    console.error("Approve endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to process approval request." },
      { status: 500 }
    );
  }
}
