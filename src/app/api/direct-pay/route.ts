import { NextRequest, NextResponse } from "next/server";
import {
  appendLocalAuditReceipt,
  hasDurableReceiptForDeal,
  insertAuditReceiptToSupabase,
  isEscrowAlreadyReleased,
  markEscrowReleased,
  sealAuditReceipt,
  toPublicAuditReceipt,
} from "@/lib/audit/store";
import { enforceDealInvariants, evaluateEscrowEligibility } from "@/lib/rules/rto-engine";
import { computeNetEscrowPayable } from "@/lib/escrow/razorpay";
import { resolveRequestActor } from "@/lib/db/supabase";
import {
  persistContextState,
  resolveDealContext,
  resolveDealSnapshot,
} from "@/lib/security/trusted-deal";
import {
  buildOfficialReceiptCore,
  issueReceiptToken,
  toOfficialReceiptRecord,
} from "@/lib/receipts/server-receipts";
import { recordCaseAuditLogServer } from "@/lib/logs/server-case-logs";
import { hmacHex } from "@/lib/security/keys";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import { DEMO_CASE_PARTIES } from "@/lib/cases/custom-cases";
import {
  buildDirectPayInitiatedLogText,
  buildDirectPaySellerConfirmedLogText,
  buildDirectPaySellerRejectedLogText,
  DirectPaymentClaim,
  DirectPaymentStatus,
  evaluateDealPartyReadiness,
  formatInrAmount,
  hasConflictingBuyerSellerIdentity,
  SAME_PARTY_ACCOUNT_ERROR,
  validateDirectPayInitiation,
  validateDirectPaySellerDecision,
} from "@/lib/rules/deal-guardrails";

type DirectPayAction = "INITIATE" | "SELLER_CONFIRM" | "SELLER_REJECT";

const ALLOWED_ACTIONS = new Set<DirectPayAction>([
  "INITIATE",
  "SELLER_CONFIRM",
  "SELLER_REJECT",
]);

function computeCanonicalNetPayable(deal: {
  extracted_records: {
    agreed_price_inr?: number;
    token_paid_upi_inr?: number;
    pending_echallans: { status: string; amount_inr: number }[];
  };
  escrow_calculation: {
    deductions_inr: number;
    net_payable_on_clearance_inr: number;
  };
}): number {
  const agreedPrice = Math.max(0, Number(deal.extracted_records.agreed_price_inr || 0));
  const tokenPaid = Math.max(0, Number(deal.extracted_records.token_paid_upi_inr || 0));
  const unpaidFines = deal.extracted_records.pending_echallans
    .filter((c) => c.status === "UNPAID")
    .reduce((sum, c) => sum + Math.max(0, Number(c.amount_inr) || 0), 0);
  const appliedFines =
    deal.escrow_calculation.deductions_inr > 0
      ? deal.escrow_calculation.deductions_inr
      : unpaidFines;
  const breakdown = computeNetEscrowPayable({
    dealPrice: agreedPrice,
    tokenPaid,
    fines: appliedFines,
  });
  return breakdown.netEscrowPayable > 0
    ? breakdown.netEscrowPayable
    : Math.max(0, Math.round(Number(deal.escrow_calculation.net_payable_on_clearance_inr || 0)));
}

/**
 * POST /api/direct-pay
 * Two-Step Direct Payment Handshake:
 *  - INITIATE (Buyer or Broker only): marks direct payment as PENDING_SELLER_CONFIRMATION.
 *    NEVER marks deal SOLD or generates receipt until Seller confirms.
 *  - SELLER_CONFIRM (Seller only — HTTP 403 for Buyer/Broker): transitions to
 *    DIRECT_PAID_CONFIRMED, marks deal SOLD, generates & persists official Receipt + audit log.
 *  - SELLER_REJECT (Seller only — HTTP 403 for Buyer/Broker): resets payment state to READY
 *    and logs "Seller reported direct payment of ₹[netPayable] not received".
 */
export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "direct-pay", 25, 60_000);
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
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
    const rawDealId = typeof body?.dealId === "string" ? body.dealId.trim() : "";
    const rawAction =
      typeof body?.action === "string" ? body.action.trim().toUpperCase() : "";
    const action = rawAction as DirectPayAction;
    const dealStateToken =
      typeof body?.dealStateToken === "string" && body.dealStateToken.trim().length > 0
        ? body.dealStateToken.trim()
        : "";
    const rawActorRole =
      typeof body?.actorRole === "string"
        ? body.actorRole.trim().toLowerCase()
        : typeof body?.role === "string"
        ? body.role.trim().toLowerCase()
        : "";

    if (!caseId) {
      return NextResponse.json(
        { ok: false, error: "A valid caseId is required for direct payment confirmation." },
        { status: 400 }
      );
    }

    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid direct payment action. Use INITIATE, SELLER_CONFIRM, or SELLER_REJECT.",
        },
        { status: 400 }
      );
    }

    const actor = await resolveRequestActor(
      req,
      body?.userId ?? body?.user_id,
      typeof body?.userEmail === "string" ? body.userEmail : undefined,
      typeof body?.userName === "string" ? body.userName : undefined
    );
    if (actor.rejectedUnsignedIdentity) {
      return NextResponse.json(
        { ok: false, error: "Valid authentication token required for this private deal." },
        { status: 401 }
      );
    }

    const resolved = await resolveDealContext(req, {
      caseId,
      actor,
      clientCustomCase: body?.customCase,
      clientState: body?.persistedState,
    });
    if (!resolved.ok) {
      return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
    }
    const ctx = resolved.ctx;
    const dealId = rawDealId || ctx.preset.expectedResult.deal_id;

    // Zero-Trust role resolution: custom deals ALWAYS use server-resolved role;
    // built-in demo cases honor the demo role switcher.
    const effectiveRole = ctx.isCustom ? ctx.serverRole : rawActorRole || "broker";
    if (!effectiveRole) {
      return NextResponse.json(
        { ok: false, error: "You do not have permission to perform payment actions on this deal." },
        { status: 403 }
      );
    }

    const partyReadiness = evaluateDealPartyReadiness(ctx.record, { isCustomCase: ctx.isCustom });

    const snapshot = await resolveDealSnapshot(ctx, {
      dealId,
      caseId,
      ...(dealStateToken ? { dealStateToken } : {}),
    });
    if (!snapshot.ok) {
      return NextResponse.json({ ok: false, error: snapshot.error }, { status: snapshot.status });
    }

    const enforcedDeal = enforceDealInvariants(snapshot.deal);
    const eligibility = evaluateEscrowEligibility(enforcedDeal);
    const netPayable = computeCanonicalNetPayable(enforcedDeal);

    const currentStatus: DirectPaymentStatus =
      (ctx.isCustom ? ctx.record?.directPaymentStatus : ctx.demoState?.directPaymentStatus) ??
      "READY";
    const existingClaim: DirectPaymentClaim | null =
      (ctx.isCustom ? ctx.record?.directPaymentClaim : ctx.demoState?.directPaymentClaim) ?? null;

    const demoParty = DEMO_CASE_PARTIES[caseId];
    const sellerName =
      ctx.record?.sellerName ||
      demoParty?.sellerName ||
      "Seller";
    const buyerName = ctx.record?.buyerName || demoParty?.buyerName || "Buyer";
    const brokerName = ctx.record?.brokerName || actor.displayName || "Broker";

    // ---------------- STEP 1: BUYER / BROKER INITIATES ----------------
    if (action === "INITIATE") {
      const check = validateDirectPayInitiation({
        hasBothParties: partyReadiness.hasBothParties,
        role: effectiveRole,
        dealStatus: ctx.dealStatus,
        allFiveChecksGreen: Boolean(
          snapshot.clearance?.cleared &&
            eligibility.eligible &&
            enforcedDeal.escrow_calculation.payout_unlocked
        ),
        currentStatus,
      });
      if (!check.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: check.error,
            missingChecks: snapshot.clearance?.missing ?? [],
          },
          { status: check.status }
        );
      }

      if (netPayable <= 0) {
        return NextResponse.json(
          { ok: false, error: "There is no outstanding balance to settle for this deal." },
          { status: 400 }
        );
      }

      if (ctx.isCustom && ctx.record && hasConflictingBuyerSellerIdentity(ctx.record)) {
        return NextResponse.json(
          { ok: false, code: "SAME_BUYER_SELLER", error: SAME_PARTY_ACCOUNT_ERROR },
          { status: 403 }
        );
      }

      const initiatedAt = new Date().toISOString();
      const initiatedByRole: "buyer" | "broker" =
        effectiveRole === "buyer" ? "buyer" : "broker";
      const initiatedByName =
        actor.displayName || (initiatedByRole === "buyer" ? buyerName : brokerName);
      const initiatedByEmail =
        (actor.userEmail ||
          (initiatedByRole === "buyer" ? ctx.record?.buyerEmail : ctx.record?.brokerEmail) ||
          "")
          .trim()
          .toLowerCase() || undefined;

      const claim: DirectPaymentClaim = {
        amountInr: netPayable,
        initiatedByRole,
        initiatedByName,
        ...(actor.userId ? { initiatedByUserId: actor.userId } : {}),
        ...(initiatedByEmail ? { initiatedByEmail } : {}),
        initiatedAt,
      };

      const updatedCase = await persistContextState(ctx, {
        analysis: enforcedDeal,
        directPaymentStatus: "PENDING_SELLER_CONFIRMATION",
        directPaymentClaim: claim,
      });

      const logAction = buildDirectPayInitiatedLogText(netPayable, initiatedByRole);
      const { entry: logEntry } = await recordCaseAuditLogServer(
        {
          caseId,
          role: initiatedByRole,
          actorEmail:
            actor.userEmail ||
            (initiatedByRole === "buyer" ? ctx.record?.buyerEmail : ctx.record?.brokerEmail) ||
            `${initiatedByRole}@gaadiclear.in`,
          actorName: initiatedByName,
          shareCode: ctx.record?.shareCode,
          action: logAction,
          details: `Vehicle ${enforcedDeal.vehicle_match.registration_number} (${enforcedDeal.vehicle_match.model_name}) · Claimed direct payment ${formatInrAmount(netPayable)} awaiting confirmation from Seller (${sellerName}). Deal remains ACTIVE until Seller confirms.`,
        },
        { sandboxId: ctx.sandboxId }
      );

      return NextResponse.json({
        ok: true,
        action,
        directPaymentStatus: "PENDING_SELLER_CONFIRMATION" as DirectPaymentStatus,
        directPaymentClaim: claim,
        dealStatus: "ACTIVE" as const,
        netPayable,
        sellerName,
        log: logEntry,
        ...(updatedCase ? { case: updatedCase } : {}),
        ...(ctx.demoState ? { demoState: ctx.demoState } : {}),
      });
    }

    // ---------------- STEP 2A: SELLER REJECTS ("Not Received") ----------------
    if (action === "SELLER_REJECT") {
      const check = validateDirectPaySellerDecision({
        hasBothParties: partyReadiness.hasBothParties,
        role: effectiveRole,
        dealStatus: ctx.dealStatus,
        currentStatus,
        isCustomCase: ctx.isCustom,
        actorUserId: actor.userId,
        actorEmail: actor.userEmail || ctx.record?.sellerEmail,
        claim: existingClaim,
        dealParties: ctx.record,
      });
      if (!check.ok) {
        return NextResponse.json({ ok: false, error: check.error }, { status: check.status });
      }

      const disputedAmount = existingClaim?.amountInr || netPayable;
      const updatedCase = await persistContextState(ctx, {
        directPaymentStatus: "READY",
        directPaymentClaim: null,
      });

      const logAction = buildDirectPaySellerRejectedLogText(disputedAmount);
      const { entry: logEntry } = await recordCaseAuditLogServer(
        {
          caseId,
          role: "seller",
          actorEmail: actor.userEmail || ctx.record?.sellerEmail || "seller@gaadiclear.in",
          actorName: actor.displayName || sellerName,
          shareCode: ctx.record?.shareCode,
          action: logAction,
          details: `Seller (${actor.displayName || sellerName}) reported direct payment of ${formatInrAmount(disputedAmount)} was NOT received for ${enforcedDeal.vehicle_match.registration_number}. Payment status reset to READY.`,
        },
        { sandboxId: ctx.sandboxId }
      );

      return NextResponse.json({
        ok: true,
        action,
        directPaymentStatus: "READY" as DirectPaymentStatus,
        directPaymentClaim: null,
        dealStatus: "ACTIVE" as const,
        netPayable: disputedAmount,
        log: logEntry,
        ...(updatedCase ? { case: updatedCase } : {}),
        ...(ctx.demoState ? { demoState: ctx.demoState } : {}),
      });
    }

    // ---------------- STEP 2B: SELLER CONFIRMS ("Yes, Payment Received") ----------------
    const confirmCheck = validateDirectPaySellerDecision({
      hasBothParties: partyReadiness.hasBothParties,
      role: effectiveRole,
      dealStatus: ctx.dealStatus,
      currentStatus,
      isCustomCase: ctx.isCustom,
      actorUserId: actor.userId,
      actorEmail: actor.userEmail || ctx.record?.sellerEmail,
      claim: existingClaim,
      dealParties: ctx.record,
    });
    if (!confirmCheck.ok) {
      return NextResponse.json(
        { ok: false, error: confirmCheck.error },
        { status: confirmCheck.status }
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
          error: `Payment has already been finalized for ${enforcedDeal.deal_id}. Duplicate confirmation blocked.`,
        },
        { status: 409 }
      );
    }

    const confirmedAt = new Date().toISOString();
    const confirmedAmount = existingClaim?.amountInr || netPayable;
    const confirmingSellerName =
      actor.displayName && actor.displayName.trim() ? actor.displayName.trim() : sellerName;

    const receiptId = `REC-${hmacHex("release-key", `direct-confirm:${ctx.scope}`).slice(0, 12).toUpperCase()}`;
    const transactionRef = `DIR-${hmacHex("official-receipt", `direct-ref:${ctx.scope}:${confirmedAt}`).slice(0, 10).toUpperCase()}`;

    const auditReceipt = sealAuditReceipt({
      receipt_id: receiptId,
      deal_id: enforcedDeal.deal_id,
      case_id: caseId,
      action: "RELEASE_ESCROW",
      approved_at: confirmedAt,
      status: enforcedDeal.status,
      net_payable_inr: confirmedAmount,
      outgoing_message_text: buildDirectPaySellerConfirmedLogText(
        confirmingSellerName,
        confirmedAmount
      ),
      ...(ctx.isCustom ? {} : { scope: ctx.scope }),
    });

    const inserted = await insertAuditReceiptToSupabase(auditReceipt);
    if (inserted === "duplicate") {
      return NextResponse.json(
        {
          ok: false,
          error: `Payment has already been finalized for ${enforcedDeal.deal_id}. Duplicate confirmation blocked.`,
        },
        { status: 409 }
      );
    }
    markEscrowReleased(ctx.scope);
    appendLocalAuditReceipt(auditReceipt);

    const receiptCore = buildOfficialReceiptCore({
      ctx,
      deal: enforcedDeal,
      receiptId,
      flowType: "DIRECT_PAYMENT",
      amountInr: confirmedAmount,
      fullDealBalanceInr: confirmedAmount,
      transactionRef,
      dealSold: true,
      timestamp: confirmedAt,
    });
    const receiptToken = issueReceiptToken(receiptCore);
    const officialReceipt = toOfficialReceiptRecord(
      receiptCore,
      {
        sellerEmail: ctx.record?.sellerEmail || actor.userEmail || undefined,
        buyerEmail: ctx.record?.buyerEmail || undefined,
        brokerEmail: ctx.record?.brokerEmail || undefined,
      },
      {
        mode: "LOGGED_AND_READY",
        note: `Seller (${confirmingSellerName}) confirmed receipt of direct payment ${formatInrAmount(confirmedAmount)}.`,
      }
    );

    const confirmedClaim: DirectPaymentClaim = {
      amountInr: confirmedAmount,
      initiatedByRole: existingClaim?.initiatedByRole ?? "buyer",
      initiatedByName: existingClaim?.initiatedByName ?? buyerName,
      ...(existingClaim?.initiatedByUserId
        ? { initiatedByUserId: existingClaim.initiatedByUserId }
        : {}),
      ...(existingClaim?.initiatedByEmail
        ? { initiatedByEmail: existingClaim.initiatedByEmail }
        : {}),
      initiatedAt: existingClaim?.initiatedAt ?? confirmedAt,
      sellerConfirmedAt: confirmedAt,
      sellerConfirmedByName: confirmingSellerName,
    };

    const updatedCase = await persistContextState(ctx, {
      analysis: enforcedDeal,
      dealStatus: "SOLD",
      soldAt: confirmedAt,
      escrowStatus: "RELEASED_TO_SELLER",
      escrowLockedAmount: confirmedAmount,
      directPaymentStatus: "DIRECT_PAID_CONFIRMED",
      directPaymentClaim: confirmedClaim,
      caseReceipts: [officialReceipt],
    });

    const logAction = buildDirectPaySellerConfirmedLogText(confirmingSellerName, confirmedAmount);
    const { entry: logEntry } = await recordCaseAuditLogServer(
      {
        caseId,
        role: "seller",
        actorEmail: actor.userEmail || ctx.record?.sellerEmail || "seller@gaadiclear.in",
        actorName: confirmingSellerName,
        shareCode: ctx.record?.shareCode,
        action: logAction,
        details: `Confirmed direct settlement ${formatInrAmount(confirmedAmount)} for ${enforcedDeal.vehicle_match.registration_number} (${enforcedDeal.vehicle_match.model_name}) · Ref ${transactionRef} · Receipt ${receiptId}`,
      },
      { sandboxId: ctx.sandboxId }
    );

    return NextResponse.json({
      ok: true,
      action,
      directPaymentStatus: "DIRECT_PAID_CONFIRMED" as DirectPaymentStatus,
      directPaymentClaim: confirmedClaim,
      dealStatus: "SOLD" as const,
      soldAt: confirmedAt,
      escrowStatus: "RELEASED_TO_SELLER" as const,
      escrowLockedAmount: confirmedAmount,
      flowType: "DIRECT_PAYMENT" as const,
      receipt: toPublicAuditReceipt(auditReceipt),
      officialReceipt,
      receiptToken,
      deal: enforcedDeal,
      log: logEntry,
      persisted: inserted === "inserted" ? "supabase" : "local",
      ...(updatedCase ? { case: updatedCase } : {}),
      ...(ctx.demoState ? { demoState: ctx.demoState } : {}),
    });
  } catch (error) {
    console.error("Direct-pay endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to process direct payment confirmation." },
      { status: 500 }
    );
  }
}
