import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ApprovalAction,
  AuditReceipt,
  computeAuditHmac,
  fetchAuditReceiptsWithFallback,
  getCanonicalDealRecord,
  getUploadedArtifactsForCase,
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
import {
  buildCustomCasePreset,
  canUserAccessDeal,
  CustomCaseRecord,
  isCustomCaseId,
  mergeArtifactsById,
  resolveActiveDealRole,
} from "@/lib/cases/custom-cases";
import { findCustomCaseById, resolveRequestActor } from "@/lib/db/supabase";
import { getPresetById } from "@/lib/data/presets";
import {
  ESCROW_FIVE_CHECK_LOCK_ERROR,
  evaluateDealClearance,
  isPaymentRoleAuthorized,
} from "@/lib/security/document-firewall";

const ALLOWED_ACTIONS = new Set<ApprovalAction>(["SEND_WHATSAPP_REPLY", "RELEASE_ESCROW"]);

export async function GET(req: NextRequest) {
  const queryUserId = req?.nextUrl?.searchParams.get("userId") ?? "";
  const actor = await resolveRequestActor(req, queryUserId);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to view private audit receipts." },
      { status: 401 }
    );
  }

  const { receipts, supabaseConnected } = await fetchAuditReceiptsWithFallback(50);

  // Filter private custom-* deal receipts so strangers cannot inspect another user's private deals
  const visibleReceipts: AuditReceipt[] = [];
  const accessCache = new Map<string, boolean>();
  for (const item of receipts) {
    if (!isCustomCaseId(item.case_id)) {
      visibleReceipts.push(item);
      continue;
    }
    let allowed = accessCache.get(item.case_id);
    if (allowed === undefined) {
      const deal = await findCustomCaseById(item.case_id);
      if (!deal) {
        allowed = false;
      } else if (!deal.userId) {
        allowed = !supabaseConnected;
      } else {
        allowed = canUserAccessDeal(deal, actor.userId || null);
      }
      accessCache.set(item.case_id, allowed);
    }
    if (allowed) {
      visibleReceipts.push(item);
    }
  }

  return NextResponse.json({ ok: true, supabaseConnected, receipts: visibleReceipts });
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

    const rawActorRole =
      typeof body?.actorRole === "string"
        ? body.actorRole.trim()
        : typeof body?.role === "string"
        ? body.role.trim()
        : "";

    if (action === "RELEASE_ESCROW" && !isPaymentRoleAuthorized(rawActorRole)) {
      return NextResponse.json(
        {
          ok: false,
          error: ESCROW_FIVE_CHECK_LOCK_ERROR,
        },
        { status: 403 }
      );
    }

    // Server-side RBAC enforcement for custom deals (never rely on client-only Seller restriction)
    let canonicalCustom: CustomCaseRecord | null = null;
    if (isCustomCaseId(resolvedCaseId)) {
      const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
      if (actor.rejectedUnsignedIdentity) {
        return NextResponse.json(
          { ok: false, error: "Valid authentication token required to approve this private deal." },
          { status: 401 }
        );
      }
      canonicalCustom = await findCustomCaseById(resolvedCaseId);
      if (canonicalCustom) {
        if (
          canonicalCustom.userId &&
          !canUserAccessDeal(canonicalCustom, actor.userId || null)
        ) {
          return NextResponse.json(
            { ok: false, error: "You do not have permission to approve actions on this private deal." },
            { status: 403 }
          );
        }
        const actorRole = resolveActiveDealRole(canonicalCustom, actor.userId || null);
        if (action === "RELEASE_ESCROW" && actorRole === "seller") {
          return NextResponse.json(
            {
              ok: false,
              error:
                "Seller accounts cannot release escrow payout. Only the Buyer or Broker can approve payout.",
            },
            { status: 403 }
          );
        }
      }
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

      // Zero-Trust 5-Check Clearance Gate (RC, Loan NOC, Fines & UPI, Vehicle Insurance, PUC + not SOLD)
      const casePresetArtifacts = canonicalCustom
        ? buildCustomCasePreset(canonicalCustom).artifacts
        : getPresetById(resolvedCaseId)?.artifacts ?? [];
      const mergedArtifacts = mergeArtifactsById(
        casePresetArtifacts,
        getUploadedArtifactsForCase(resolvedCaseId)
      );
      const clearance = evaluateDealClearance({
        analysis: enforcedDeal,
        artifacts: mergedArtifacts,
        dealStatus: canonicalCustom?.dealStatus ?? "OPEN",
        isCustomCase: Boolean(canonicalCustom),
        clarificationState: canonicalCustom?.clarificationState ?? null,
        verifiedDocs: canonicalCustom?.verifiedDocs ?? null,
      });

      if (!clearance.isDealFullyCleared) {
        return NextResponse.json(
          {
            ok: false,
            error: ESCROW_FIVE_CHECK_LOCK_ERROR,
            missingChecks: clearance.missingCheckNames,
            checks: clearance.checks,
            dealId: enforcedDeal.deal_id,
            status: enforcedDeal.status,
          },
          { status: 403 }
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
