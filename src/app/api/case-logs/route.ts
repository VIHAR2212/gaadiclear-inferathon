import { NextRequest, NextResponse } from "next/server";
import { CreateCaseLogInput } from "@/lib/logs/case-logs";
import {
  canUserAccessDeal,
  isCustomCaseId,
  resolveServerDealRole,
} from "@/lib/cases/custom-cases";
import { findCustomCaseById, isSupabaseConfigured, resolveRequestActor } from "@/lib/db/supabase";
import { getSandboxId } from "@/lib/security/sandbox";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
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
    if (!deal) {
      return NextResponse.json({ ok: false, error: "Deal case not found." }, { status: 404 });
    }
    if (
      deal.userId
        ? !canUserAccessDeal(deal, actor.userId || null)
        : isSupabaseConfigured()
    ) {
      return NextResponse.json(
        { ok: false, error: "You do not have permission to view logs for this private deal." },
        { status: 403 }
      );
    }
  }

  const { logs, supabaseConnected } = await fetchCaseAuditLogs(caseId, {
    sandboxId: getSandboxId(req),
  });
  return NextResponse.json({
    ok: true,
    immutable: true,
    supabaseConnected,
    caseId,
    logs,
  });
}

export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "case-logs", 60, 60_000);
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

  // Custom deals: the logged role is derived from the caller's verified membership.
  // Demo cases: the demo role switcher is honored but entries stay inside this sandbox.
  let role = sanitizeCaseLogRole(body.role);
  if (isCustomCaseId(caseId)) {
    const deal = await findCustomCaseById(caseId);
    if (!deal) {
      return NextResponse.json({ ok: false, error: "Deal case not found." }, { status: 404 });
    }
    const serverRole = deal.userId
      ? canUserAccessDeal(deal, actor.userId || null)
        ? resolveServerDealRole(deal, actor.userId || null)
        : null
      : isSupabaseConfigured()
      ? null
      : "broker";
    if (!serverRole) {
      return NextResponse.json(
        { ok: false, error: "You do not have permission to log events on this private deal." },
        { status: 403 }
      );
    }
    role = serverRole;
  }

  const providedEmail = sanitizeCaseLogText(body.actorEmail ?? body.actor_email, 160).toLowerCase();
  const actorEmail =
    actor.verified && actor.userEmail
      ? actor.userEmail.toLowerCase()
      : providedEmail
      ? `${providedEmail} (unverified)`.slice(0, 160)
      : "unverified-participant@gaadiclear.in";
  const providedName = sanitizeCaseLogText(body.actorName ?? body.actor_name, 80);
  const actorName =
    (actor.verified
      ? providedName || actorEmail.split("@")[0]
      : providedName
      ? `${providedName} (unverified)`
      : "") || (role === "seller" ? "Seller" : role === "buyer" ? "Buyer" : "Broker");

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

  const { entry, supabaseConnected } = await recordCaseAuditLogServer(input, {
    sandboxId: getSandboxId(req),
  });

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
