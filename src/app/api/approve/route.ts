import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ApprovalAction,
  appendLocalAuditReceipt,
  AuditReceipt,
  fetchAuditReceiptsWithFallback,
  hasDurableReceiptForDeal,
  insertAuditReceiptToSupabase,
  isEscrowAlreadyReleased,
  markEscrowReleased,
  sealAuditReceipt,
  toPublicAuditReceipt,
} from "@/lib/audit/store";
import {
  enforceDealInvariants,
  evaluateEscrowEligibility,
  MIN_MATCH_CONFIDENCE,
} from "@/lib/rules/rto-engine";
import { containsUnsafeDraft } from "@/lib/sie/pipeline";
import { canUserAccessDeal, isCustomCaseId } from "@/lib/cases/custom-cases";
import { isBuiltInDemoCaseId } from "@/lib/cases/case-persistence";
import { findCustomCaseById, resolveRequestActor } from "@/lib/db/supabase";
import {
  ESCROW_FIVE_CHECK_LOCK_ERROR,
  isPaymentRoleAuthorized,
} from "@/lib/security/document-firewall";
import {
  persistContextState,
  resolveDealContext,
  resolveDealSnapshot,
} from "@/lib/security/trusted-deal";
import { verifyFundingToken } from "@/lib/escrow/funding";
import { buildOfficialReceiptCore, issueReceiptToken } from "@/lib/receipts/server-receipts";
import { hmacHex } from "@/lib/security/keys";
import { getSandboxId } from "@/lib/security/sandbox";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import {
  evaluateDealPartyReadiness,
  PARTIES_NOT_READY_ERROR,
} from "@/lib/rules/deal-guardrails";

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

  const sandboxPrefix = `demo:${getSandboxId(req)}:`;
  const { receipts, supabaseConnected } = await fetchAuditReceiptsWithFallback(100);

  // Demo receipts are visible only inside the sandbox that created them; private custom
  // deal receipts only to deal participants.
  const visibleReceipts: AuditReceipt[] = [];
  const accessCache = new Map<string, boolean>();
  for (const item of receipts) {
    if (isBuiltInDemoCaseId(item.case_id)) {
      if (item.scope && item.scope.startsWith(sandboxPrefix)) {
        visibleReceipts.push(toPublicAuditReceipt(item));
      }
      continue;
    }
    if (!isCustomCaseId(item.case_id)) continue;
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
      visibleReceipts.push(toPublicAuditReceipt(item));
    }
  }

  return NextResponse.json({
    ok: true,
    supabaseConnected,
    receipts: visibleReceipts.slice(0, 50),
  });
}

export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "approve", 30, 60_000);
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

  try {
    // Zero-Trust: only dealId, caseId, action, the server-signed dealStateToken and an
    // optional server-signed fundingToken are read. Every flag, role, and amount the
    // browser might send is ignored.
    const dealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
    const action = body?.action as ApprovalAction;
    const dealStateToken =
      typeof body?.dealStateToken === "string" && body.dealStateToken.trim().length > 0
        ? body.dealStateToken.trim()
        : "";
    const expectedNetPayableInr =
      typeof body?.expectedNetPayableInr === "number" &&
      Number.isFinite(body.expectedNetPayableInr)
        ? Math.round(body.expectedNetPayableInr)
        : undefined;

    if (!dealId || !caseId) {
      return NextResponse.json(
        { ok: false, error: "A valid dealId and caseId are required for approval." },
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

    const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
    if (actor.rejectedUnsignedIdentity) {
      return NextResponse.json(
        { ok: false, error: "Valid authentication token required to approve this private deal." },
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

    const snapshot = await resolveDealSnapshot(ctx, {
      dealId,
      caseId,
      ...(dealStateToken ? { dealStateToken } : {}),
    });
    if (!snapshot.ok) {
      return NextResponse.json({ ok: false, error: snapshot.error }, { status: snapshot.status });
    }

    const rawActorRole = typeof body?.actorRole === "string" ? body.actorRole.trim() : "";
    const effectiveRole = ctx.isCustom ? ctx.serverRole : rawActorRole || "broker";
    if (!effectiveRole) {
      return NextResponse.json(
        { ok: false, error: "You do not have permission to approve actions on this private deal." },
        { status: 403 }
      );
    }

    if (action === "RELEASE_ESCROW" && !isPaymentRoleAuthorized(effectiveRole)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Seller accounts cannot release escrow payout. Only the Buyer or Broker can approve payout.",
        },
        { status: 403 }
      );
    }

    const enforcedDeal = enforceDealInvariants(snapshot.deal);
    const eligibility = evaluateEscrowEligibility(enforcedDeal);
    const approvedAt = new Date().toISOString();
    const netPayable = enforcedDeal.escrow_calculation.net_payable_on_clearance_inr;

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
      const receipt = sealAuditReceipt({
        receipt_id: `REC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
        deal_id: enforcedDeal.deal_id,
        case_id: caseId,
        action,
        approved_at: approvedAt,
        status: enforcedDeal.status,
        net_payable_inr: netPayable,
        outgoing_message_text: enforcedDeal.outgoing_message.text,
        ...(ctx.isCustom ? {} : { scope: ctx.scope }),
      });
      const inserted = await insertAuditReceiptToSupabase(receipt);
      appendLocalAuditReceipt(receipt);
      return NextResponse.json({
        ok: true,
        receipt: toPublicAuditReceipt(receipt),
        deal: enforcedDeal,
        persisted: inserted === "inserted" ? "supabase" : "local",
      });
    }

    // ---------------- RELEASE_ESCROW ----------------
    const hasUnverifiedLoan =
      enforcedDeal.extracted_records.hypothecation.active_on_rc &&
      !enforcedDeal.extracted_records.hypothecation.form_35_noc_verified;
    const hasLowConfidence = enforcedDeal.vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE;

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

    // 5-check clearance evaluated by the server when the token was issued, plus live SOLD state
    const clearance = snapshot.clearance;
    if (!clearance?.cleared || ctx.dealStatus === "SOLD") {
      return NextResponse.json(
        {
          ok: false,
          error:
            ctx.dealStatus === "SOLD"
              ? `Escrow payout has already been released for ${enforcedDeal.deal_id}. Duplicate payout blocked.`
              : ESCROW_FIVE_CHECK_LOCK_ERROR,
          missingChecks: clearance?.missing ?? [],
          dealId: enforcedDeal.deal_id,
          status: enforcedDeal.status,
        },
        { status: ctx.dealStatus === "SOLD" ? 409 : 403 }
      );
    }

    if (expectedNetPayableInr !== undefined && expectedNetPayableInr !== netPayable) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Payout amount changed since you last viewed this deal. Refresh and review before approving.",
        },
        { status: 409 }
      );
    }

    if (
      isEscrowAlreadyReleased(ctx.scope) ||
      (ctx.isCustom &&
        (await hasDurableReceiptForDeal(enforcedDeal.deal_id, caseId, "RELEASE_ESCROW")))
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: `Escrow payout has already been released for ${enforcedDeal.deal_id}. Duplicate payout blocked.`,
        },
        { status: 409 }
      );
    }

    // Escrow vs direct settlement is decided by server-verified funding, not by the client
    const fundingProof = verifyFundingToken(body?.fundingToken, {
      scope: ctx.scope,
      dealId: enforcedDeal.deal_id,
      caseId,
    });
    const escrowFunded =
      Boolean(fundingProof) ||
      (ctx.isCustom &&
        (await hasDurableReceiptForDeal(enforcedDeal.deal_id, caseId, "ESCROW_FUNDED")));
    const flowType = escrowFunded ? "ESCROW_TO_SELLER" : "DIRECT_PAYMENT";

    // Deterministic receipt id per deal: a unique constraint on approval_receipts.receipt_id
    // makes a second release impossible even across serverless instances.
    const receiptId = `REC-${hmacHex("release-key", ctx.scope).slice(0, 12).toUpperCase()}`;
    const receipt = sealAuditReceipt({
      receipt_id: receiptId,
      deal_id: enforcedDeal.deal_id,
      case_id: caseId,
      action,
      approved_at: approvedAt,
      status: enforcedDeal.status,
      net_payable_inr: netPayable,
      outgoing_message_text:
        flowType === "ESCROW_TO_SELLER"
          ? `Escrow released to seller · Funding ${fundingProof?.receiptId ?? "on record"}`
          : "Direct settlement approved (no escrow funds were held by GaadiClear)",
      ...(ctx.isCustom ? {} : { scope: ctx.scope }),
    });

    const inserted = await insertAuditReceiptToSupabase(receipt);
    if (inserted === "duplicate") {
      return NextResponse.json(
        {
          ok: false,
          error: `Escrow payout has already been released for ${enforcedDeal.deal_id}. Duplicate payout blocked.`,
        },
        { status: 409 }
      );
    }
    markEscrowReleased(ctx.scope);
    appendLocalAuditReceipt(receipt);

    const receiptCore = buildOfficialReceiptCore({
      ctx,
      deal: enforcedDeal,
      receiptId,
      flowType,
      amountInr: netPayable,
      fullDealBalanceInr: netPayable,
      transactionRef: fundingProof?.paymentId || receiptId,
      ...(fundingProof?.orderId ? { orderId: fundingProof.orderId } : {}),
      dealSold: true,
      timestamp: approvedAt,
    });

    const updatedCase = await persistContextState(ctx, {
      analysis: enforcedDeal,
      dealStatus: "SOLD",
      soldAt: approvedAt,
      escrowStatus: "RELEASED_TO_SELLER",
      escrowLockedAmount: netPayable,
    });

    return NextResponse.json({
      ok: true,
      receipt: toPublicAuditReceipt(receipt),
      deal: enforcedDeal,
      flowType,
      escrowStatus: "RELEASED_TO_SELLER",
      escrowLockedAmount: netPayable,
      persisted: inserted === "inserted" ? "supabase" : "local",
      receiptToken: issueReceiptToken(receiptCore),
      ...(updatedCase ? { case: updatedCase } : {}),
    });
  } catch (error) {
    console.error("Approve endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to process approval request." },
      { status: 500 }
    );
  }
}
