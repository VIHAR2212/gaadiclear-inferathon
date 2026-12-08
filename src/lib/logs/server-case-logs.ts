import {
  CaseAuditLogEntry,
  CaseLogRole,
  CaseLogVerdict,
  CreateCaseLogInput,
  evaluateCaseLogVerdict,
  getSeededCaseLogs,
  mergeAndSortCaseLogs,
  toActorRoleBadge,
} from "@/lib/logs/case-logs";
import crypto from "crypto";
import { getSupabaseAdminClient } from "@/lib/db/supabase";

const VALID_CASE_LOG_ID_PATTERN = /^(?:case-[1-5]|custom-[A-Za-z0-9_-]{1,50})$/i;
const MAX_CASE_LOG_BUCKETS = 2000;

const globalForCaseLogs = globalThis as typeof globalThis & {
  __gaadiclearCaseLogsStore?: Map<string, CaseAuditLogEntry[]>;
};

export function getMemoryCaseLogsStore(): Map<string, CaseAuditLogEntry[]> {
  if (!globalForCaseLogs.__gaadiclearCaseLogsStore) {
    globalForCaseLogs.__gaadiclearCaseLogsStore = new Map<string, CaseAuditLogEntry[]>();
  }
  return globalForCaseLogs.__gaadiclearCaseLogsStore;
}

function pruneCaseLogsStore(store: Map<string, CaseAuditLogEntry[]>): void {
  if (store.size <= MAX_CASE_LOG_BUCKETS) return;
  for (const key of Array.from(store.keys())) {
    if (store.size <= MAX_CASE_LOG_BUCKETS) break;
    store.delete(key);
  }
}

export function sanitizeCaseLogId(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return VALID_CASE_LOG_ID_PATTERN.test(cleaned) ? cleaned : "";
}

export function sanitizeCaseLogRole(raw: unknown): CaseLogRole {
  const val = String(raw || "").trim().toLowerCase();
  if (val === "buyer" || val === "seller" || val === "broker") return val;
  return "broker";
}

export function sanitizeCaseLogVerdict(raw: unknown): CaseLogVerdict | undefined {
  const val = String(raw || "").trim().toUpperCase();
  if (val === "VERIFIED_MATCH" || val === "FRAUD_ALERT" || val === "DEAL_MISMATCH") {
    return val;
  }
  return undefined;
}

export function sanitizeCaseLogText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function mapSupabaseRowToLog(row: Record<string, unknown>): CaseAuditLogEntry | null {
  const id = sanitizeCaseLogText(row.id, 80);
  const caseId = sanitizeCaseLogId(row.case_id);
  const action = sanitizeCaseLogText(row.action, 240);
  if (!id || !caseId || !action) return null;

  const verdict = sanitizeCaseLogVerdict(row.verdict) ?? "VERIFIED_MATCH";
  const role = sanitizeCaseLogRole(row.role);
  const details = sanitizeCaseLogText(row.details, 600);
  const rawCode = sanitizeCaseLogText(row.share_code ?? row.shareCode, 20).toUpperCase();
  const extractedCodeMatch = !rawCode ? details.match(/\bDeal Room\s+([A-Z0-9]{10})\b/i) : null;
  const shareCode = rawCode || extractedCodeMatch?.[1]?.toUpperCase() || undefined;
  return {
    id,
    caseId,
    createdAt: sanitizeCaseLogText(row.created_at, 40) || new Date().toISOString(),
    role,
    actorRole: toActorRoleBadge(role),
    actorEmail: sanitizeCaseLogText(row.actor_email, 160) || "user@gaadiclear.in",
    actorName: sanitizeCaseLogText(row.actor_name, 100) || "Deal Participant",
    ...(shareCode ? { shareCode } : {}),
    action,
    details,
    verdict,
    verdictReason:
      sanitizeCaseLogText(row.verdict_reason, 300) ||
      "Recorded in GaadiClear immutable deal audit trail.",
  };
}

const BUILTIN_LOG_CASE_PATTERN = /^case-[1-5]$/i;

export interface CaseLogScopeOptions {
  /** Demo sandbox for built-in cases. Built-in logs never go to the shared cloud table. */
  sandboxId?: string | null;
}

function memoryKey(caseId: string, options?: CaseLogScopeOptions): string {
  return BUILTIN_LOG_CASE_PATTERN.test(caseId)
    ? `${options?.sandboxId || "public"}::${caseId}`
    : caseId;
}

export async function fetchCaseAuditLogs(
  caseId: string,
  options?: CaseLogScopeOptions
): Promise<{
  logs: CaseAuditLogEntry[];
  supabaseConnected: boolean;
}> {
  const cleanId = sanitizeCaseLogId(caseId);
  if (!cleanId) {
    return { logs: [], supabaseConnected: false };
  }

  const seeded = getSeededCaseLogs(cleanId);
  const memoryEntries = getMemoryCaseLogsStore().get(memoryKey(cleanId, options)) ?? [];
  let supabaseEntries: CaseAuditLogEntry[] = [];
  let supabaseConnected = false;

  const supabase = BUILTIN_LOG_CASE_PATTERN.test(cleanId) ? null : getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("case_audit_logs")
        .select("*")
        .eq("case_id", cleanId)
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

  return {
    logs: mergeAndSortCaseLogs(supabaseEntries, memoryEntries, seeded),
    supabaseConnected,
  };
}

export async function recordCaseAuditLogServer(
  input: CreateCaseLogInput,
  options?: CaseLogScopeOptions
): Promise<{
  entry: CaseAuditLogEntry;
  supabaseConnected: boolean;
}> {
  const cleanCaseId = sanitizeCaseLogId(input.caseId) || "case-1";
  const role = sanitizeCaseLogRole(input.role);
  const action = sanitizeCaseLogText(input.action, 240) || "Deal Event";
  const details = sanitizeCaseLogText(input.details, 600) || action;
  const actorEmail =
    sanitizeCaseLogText(input.actorEmail, 160).toLowerCase() || "judge@gaadiclear.in";
  const actorName =
    sanitizeCaseLogText(input.actorName, 100) ||
    (role === "seller" ? "Seller" : role === "buyer" ? "Buyer" : "Broker");

  const { verdict, verdictReason } = evaluateCaseLogVerdict({
    ...input,
    caseId: cleanCaseId,
    role,
    actorEmail,
    actorName,
    action,
    details,
  });

  const cleanShareCode = sanitizeCaseLogText(input.shareCode, 20).toUpperCase() || undefined;
  const entry: CaseAuditLogEntry = {
    id: `log-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
    caseId: cleanCaseId,
    createdAt: new Date().toISOString(),
    role,
    actorRole: input.actorRole ?? toActorRoleBadge(role),
    actorEmail,
    actorName,
    ...(cleanShareCode ? { shareCode: cleanShareCode } : {}),
    action,
    details,
    verdict,
    verdictReason,
  };

  const store = getMemoryCaseLogsStore();
  const key = memoryKey(cleanCaseId, options);
  const current = store.get(key) ?? [];
  store.set(key, [entry, ...current].slice(0, 120));
  pruneCaseLogsStore(store);

  let supabaseConnected = false;
  const supabase = BUILTIN_LOG_CASE_PATTERN.test(cleanCaseId) ? null : getSupabaseAdminClient();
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
      // Fall back safely to server memory + client localStorage
    }
  }

  return { entry, supabaseConnected };
}
