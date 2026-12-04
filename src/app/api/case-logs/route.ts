import { NextRequest, NextResponse } from "next/server";
import {
  CaseAuditLogEntry,
  CaseLogRole,
  CaseLogVerdict,
  CreateCaseLogInput,
  evaluateCaseLogVerdict,
  getSeededCaseLogs,
  mergeAndSortCaseLogs,
} from "@/lib/logs/case-logs";
import { canUserAccessDeal, isCustomCaseId } from "@/lib/cases/custom-cases";
import {
  findCustomCaseById,
  getSupabaseAdminClient,
  resolveRequestActor,
} from "@/lib/db/supabase";

const VALID_CASE_LOG_ID_PATTERN = /^(?:case-[1-5]|custom-[A-Za-z0-9_-]{1,50})$/i;
const MAX_CASE_LOG_BUCKETS = 200;

const globalForCaseLogs = globalThis as typeof globalThis & {
  __gaadiclearCaseLogsStore?: Map<string, CaseAuditLogEntry[]>;
};

function getMemoryCaseLogsStore(): Map<string, CaseAuditLogEntry[]> {
  if (!globalForCaseLogs.__gaadiclearCaseLogsStore) {
    globalForCaseLogs.__gaadiclearCaseLogsStore = new Map<string, CaseAuditLogEntry[]>();
  }
  return globalForCaseLogs.__gaadiclearCaseLogsStore;
}

function pruneCaseLogsStore(store: Map<string, CaseAuditLogEntry[]>): void {
  if (store.size <= MAX_CASE_LOG_BUCKETS) return;
  for (const key of Array.from(store.keys())) {
    if (store.size <= MAX_CASE_LOG_BUCKETS) break;
    if (!/^case-[1-5]$/i.test(key)) {
      store.delete(key);
    }
  }
}

function sanitizeCaseId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return VALID_CASE_LOG_ID_PATTERN.test(cleaned) ? cleaned : "";
}

function sanitizeRole(raw: unknown): CaseLogRole {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "buyer" || val === "seller" || val === "broker") return val;
  return "broker";
}

function sanitizeVerdict(raw: unknown): CaseLogVerdict | undefined {
  const val = String(raw || "").trim().toUpperCase();
  if (val === "VERIFIED_MATCH" || val === "FRAUD_ALERT" || val === "DEAL_MISMATCH") {
    return val;
  }
  return undefined;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function mapSupabaseRowToLog(row: Record<string, unknown>): CaseAuditLogEntry | null {
  const id = sanitizeText(row.id, 80);
  const caseId = sanitizeCaseId(row.case_id);
  const action = sanitizeText(row.action, 240);
  if (!id || !caseId || !action) return null;

  const verdict = sanitizeVerdict(row.verdict) ?? "VERIFIED_MATCH";
  return {
    id,
    caseId,
    createdAt: sanitizeText(row.created_at, 40) || new Date().toISOString(),
    role: sanitizeRole(row.role),
    actorEmail: sanitizeText(row.actor_email, 160) || "user@gaadiclear.in",
    actorName: sanitizeText(row.actor_name, 100) || "Deal Participant",
    action,
    details: sanitizeText(row.details, 600),
    verdict,
    verdictReason:
      sanitizeText(row.verdict_reason, 300) ||
      "Recorded in GaadiClear immutable deal audit trail.",
  };
}

export async function GET(req: NextRequest) {
  const caseId = sanitizeCaseId(req.nextUrl.searchParams.get("caseId"));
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

  const seeded = getSeededCaseLogs(caseId);
  const memoryEntries = getMemoryCaseLogsStore().get(caseId) ?? [];
  let supabaseEntries: CaseAuditLogEntry[] = [];
  let supabaseConnected = false;

  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("case_audit_logs")
        .select("*")
        .eq("case_id", caseId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error && Array.isArray(data)) {
        supabaseConnected = true;
        supabaseEntries = data
          .map((row) => mapSupabaseRowToLog(row as Record<string, unknown>))
          .filter((item): item is CaseAuditLogEntry => item !== null);
      }
    } catch {
      // Graceful fallback when table isn't provisioned yet
    }
  }

  const logs = mergeAndSortCaseLogs(supabaseEntries, memoryEntries, seeded);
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

  const caseId = sanitizeCaseId(body.caseId ?? body.case_id);
  const action = sanitizeText(body.action, 240);
  const details = sanitizeText(body.details, 600);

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

  const role = sanitizeRole(body.role);
  const actorEmail =
    (actor.verified && actor.userEmail
      ? actor.userEmail.toLowerCase()
      : sanitizeText(body.actorEmail ?? body.actor_email, 160).toLowerCase()) ||
    "judge@gaadiclear.in";
  const actorName =
    sanitizeText(body.actorName ?? body.actor_name, 100) ||
    (role === "seller" ? "Seller" : role === "buyer" ? "Buyer" : "Broker");

  const input: CreateCaseLogInput = {
    caseId,
    role,
    actorEmail,
    actorName,
    action,
    details,
    verdict: sanitizeVerdict(body.verdict),
    verdictReason: sanitizeText(body.verdictReason ?? body.verdict_reason, 300) || undefined,
    guardrailBlocked: Boolean(body.guardrailBlocked),
    chassisMismatch: Boolean(body.chassisMismatch),
    falseLoanClosureClaim: Boolean(body.falseLoanClosureClaim),
    dealTermsChanged: Boolean(body.dealTermsChanged),
    thirdPartyUpiMismatch: Boolean(body.thirdPartyUpiMismatch),
  };

  const { verdict, verdictReason } = evaluateCaseLogVerdict(input);

  const entry: CaseAuditLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    caseId,
    createdAt: new Date().toISOString(),
    role,
    actorEmail,
    actorName,
    action,
    details: details || action,
    verdict,
    verdictReason,
  };

  // Always append to server memory store so immediate reads reflect it
  const store = getMemoryCaseLogsStore();
  const current = store.get(caseId) ?? [];
  store.set(caseId, [entry, ...current].slice(0, 120));
  pruneCaseLogsStore(store);

  let supabaseConnected = false;
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { error } = await supabase.from("case_audit_logs").insert({
        id: entry.id,
        case_id: entry.caseId,
        created_at: entry.createdAt,
        role: entry.role,
        actor_email: entry.actorEmail,
        actor_name: entry.actorName,
        action: entry.action,
        details: entry.details,
        verdict: entry.verdict,
        verdict_reason: entry.verdictReason,
      });
      if (!error) {
        supabaseConnected = true;
      }
    } catch {
      // Fall back silently to memory + client localStorage
    }
  }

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
