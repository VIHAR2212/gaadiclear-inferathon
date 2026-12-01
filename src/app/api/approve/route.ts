import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ApprovalAction,
  AuditReceipt,
  computeAuditHmac,
  getCanonicalDealRecord,
  loadAuditRecords,
  saveAuditRecords,
} from "@/lib/audit/store";
import {
  enforceDealInvariants,
  evaluateEscrowEligibility,
  MIN_MATCH_CONFIDENCE,
} from "@/lib/rules/rto-engine";

const ALLOWED_ACTIONS = new Set<ApprovalAction>(["SEND_WHATSAPP_REPLY", "RELEASE_ESCROW"]);

export async function GET() {
  const records = loadAuditRecords();
  return NextResponse.json({ ok: true, receipts: records.slice(-20).reverse() });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // S-1 Zero-Trust: Read ONLY dealId, optional caseId, and action from the caller.
    // Explicitly ignore any caller-supplied rule_evaluations, active_on_rc,
    // form_35_noc_verified, match_confidence, payout_unlocked, or deal objects.
    const dealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : undefined;
    const action = body?.action as ApprovalAction;

    if (!dealId) {
      return NextResponse.json(
        { ok: false, error: "A valid dealId is required for approval." },
        { status: 400 }
      );
    }

    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        { ok: false, error: "Invalid approval action. Use SEND_WHATSAPP_REPLY or RELEASE_ESCROW." },
        { status: 400 }
      );
    }

    // Look up canonical server-side deal record from data/demo-cases.json + verified state
    const canonical = getCanonicalDealRecord(dealId, caseId);
    if (!canonical) {
      return NextResponse.json(
        { ok: false, error: `Unknown dealId '${dealId}'. Approval denied.` },
        { status: 404 }
      );
    }

    // Re-run all mandatory RTO & confidence invariants server-side
    const enforcedDeal = enforceDealInvariants(canonical.deal);
    const eligibility = evaluateEscrowEligibility(enforcedDeal);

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
    }

    // E-2: Load audit records exactly once inside POST (eliminates duplicate disk read)
    const existingRecords = loadAuditRecords();

    const approvedAt = new Date().toISOString();
    const receiptId = `REC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    const canonicalSnapshot = {
      receipt_id: receiptId,
      deal_id: enforcedDeal.deal_id,
      case_id: canonical.caseId,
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
      case_id: canonical.caseId,
      action,
      approved_at: approvedAt,
      status: enforcedDeal.status,
      net_payable_inr: enforcedDeal.escrow_calculation.net_payable_on_clearance_inr,
      outgoing_message_text: enforcedDeal.outgoing_message.text,
      hash_algorithm: "HMAC-SHA256",
      snapshot_hash: snapshotHash,
    };

    const updatedRecords = [...existingRecords.slice(-99), receipt];
    saveAuditRecords(updatedRecords);

    return NextResponse.json({
      ok: true,
      receipt,
      deal: enforcedDeal,
    });
  } catch (error) {
    console.error("Approve endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to process approval request." },
      { status: 500 }
    );
  }
}
