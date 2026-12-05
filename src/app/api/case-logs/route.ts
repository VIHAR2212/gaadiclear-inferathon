import { NextRequest, NextResponse } from "next/server";
import { CreateCaseLogInput } from "@/lib/logs/case-logs";
import { canUserAccessDeal, isCustomCaseId } from "@/lib/cases/custom-cases";
import { findCustomCaseById, resolveRequestActor } from "@/lib/db/supabase";
import {
  fetchCaseAuditLogs,
  recordCaseAuditLogServer,
  sanitizeCaseLogId,
  sanitizeCaseLogRole,
  sanitizeCaseLogText,
  sanitizeCaseLogVerdict,
} from "@/lib/logs/server-case-logs";

export async function GET(req: NextRequest) {
  const caseId = sanitizeCaseLogId(req.nextUrl.searchParams.get("caseId"));
  if (!caseId) {
    return NextResponse.json(
      { ok: false, error: "A valid 'caseId' query parameter is required." },
      { status: 400 }
    );
  }

  if (isCustomCaseId(caseId)) {
    const queryUserId = req.nextUrl.searchParams.get("userId") ?? "";
    const actor = await resolveRequestActor(req, queryUserId);
    if (actor.rejectedUnsignedIdentity) {
      return NextResponse.json(
        { ok: false, error: "Valid authentication token required to read private deal logs." },
        { status: 401 }
      );
    }
    const deal = await findCustomCaseById(caseId);
    if (deal && deal.userId && !canUserAccessDeal(deal, actor.userId || null)) {
      return NextResponse.json(
        { ok: false, error: "You do not have permission to view logs for this private deal." },
        { status: 403 }
      );
    }
  }

  const { logs, supabaseConnected } = await fetchCaseAuditLogs(caseId);
  return NextResponse.json({
    ok: true,
    immutable: true,
    supabaseConnected,
    caseId,
    logs,
  });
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

  const caseId = sanitizeCaseLogId(body.caseId ?? body.case_id);
  const action = sanitizeCaseLogText(body.action, 240);
  const details = sanitizeCaseLogText(body.details, 600);

  if (!caseId || !action) {
    return NextResponse.json(
      { ok: false, error: "Both a valid 'caseId' and 'action' are required to append a case log." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(
    req,
    body.userId ?? body.user_id,
    body.actorEmail ?? body.actor_email
  );
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required to append private deal logs." },
      { status: 401 }
    );
  }

  if (isCustomCaseId(caseId)) {
    const deal = await findCustomCaseById(caseId);
    if (deal && deal.userId && !canUserAccessDeal(deal, actor.userId || null)) {
      return NextResponse.json(
        { ok: false, error: "You do not have permission to log events on this private deal." },
        { status: 403 }
      );
    }
  }

  const role = sanitizeCaseLogRole(body.role);
  const actorEmail =
    (actor.verified && actor.userEmail
      ? actor.userEmail.toLowerCase()
      : sanitizeCaseLogText(body.actorEmail ?? body.actor_email, 160).toLowerCase()) ||
    "judge@gaadiclear.in";
  const actorName =
    sanitizeCaseLogText(body.actorName ?? body.actor_name, 100) ||
    (role === "seller" ? "Seller" : role === "buyer" ? "Buyer" : "Broker");

  const input: CreateCaseLogInput = {
    caseId,
    role,
    actorEmail,
    actorName,
    action,
    details,
    verdict: sanitizeCaseLogVerdict(body.verdict),
    verdictReason: sanitizeCaseLogText(body.verdictReason ?? body.verdict_reason, 300) || undefined,
    guardrailBlocked: Boolean(body.guardrailBlocked),
    chassisMismatch: Boolean(body.chassisMismatch),
    falseLoanClosureClaim: Boolean(body.falseLoanClosureClaim),
    dealTermsChanged: Boolean(body.dealTermsChanged),
    thirdPartyUpiMismatch: Boolean(body.thirdPartyUpiMismatch),
  };

  const { entry, supabaseConnected } = await recordCaseAuditLogServer(input);

  return NextResponse.json(
    {
      ok: true,
      immutable: true,
      supabaseConnected,
      log: entry,
    },
    { status: 201 }
  );
}

function methodNotAllowedResponse() {
  return NextResponse.json(
    {
      ok: false,
      error: "Case audit logs are strictly immutable and append-only. Edits and deletions are forbidden.",
    },
    { status: 405, headers: { Allow: "GET, POST" } }
  );
}

export async function PUT() {
  return methodNotAllowedResponse();
}

export async function PATCH() {
  return methodNotAllowedResponse();
}

export async function DELETE() {
  return methodNotAllowedResponse();
}
