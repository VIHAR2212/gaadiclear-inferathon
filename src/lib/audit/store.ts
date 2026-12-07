import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import type { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { enforceDealInvariants } from "@/lib/rules/rto-engine";
import { ALL_PRESETS, getPresetByDealId } from "@/lib/data/presets";
import { ApprovalReceiptDbRow, getSupabaseAdminClient } from "@/lib/db/supabase";
import {
  hmacHex,
  signPayload,
  timingSafeHexEqual,
  verifyPayload,
} from "@/lib/security/keys";

export type ApprovalAction = "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW";
export type AuditReceiptAction = ApprovalAction | "ESCROW_FUNDED";

export interface AuditReceipt {
  receipt_id: string;
  deal_id: string;
  case_id: string;
  action: AuditReceiptAction;
  approved_at: string;
  status: DealAnalysisResult["status"] | "FUNDED_IN_ESCROW";
  net_payable_inr: number;
  outgoing_message_text: string;
  hash_algorithm: "HMAC-SHA256";
  snapshot_hash: string;
  /** Internal only: demo sandbox scope. Stripped before returning receipts to clients. */
  scope?: string;
}

export interface DealClearanceClaim {
  cleared: boolean;
  missing: string[];
}

export interface DealStateTokenPayload {
  v: 2;
  caseId: string;
  dealId: string;
  scope: string;
  payout_unlocked: boolean;
  net_payable_inr: number;
  clearance: DealClearanceClaim | null;
  snapshotDigest: string;
  issuedAt: number;
  nonce: string;
  deal: DealAnalysisResult;
}

interface StoredDealState {
  caseId: string;
  deal: DealAnalysisResult;
  version: number;
}

const DEAL_STATE_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

const MAX_RUNTIME_CUSTOM_DEALS = 300;
const MAX_RUNTIME_SCOPES = 2000;
const MAX_UPLOADS_PER_SCOPE = 30;
const MAX_RUNTIME_REPLAY_KEYS = 5000;
const BUILTIN_CASE_ID_SET = new Set(ALL_PRESETS.map((p) => p.id));

interface GaadiClearRuntimeStore {
  verifiedDealsByCase: Map<string, StoredDealState>;
  verifiedDealsByDealId: Map<string, StoredDealState>;
  uploadedArtifactsByScope: Map<string, IncomingArtifact[]>;
  releasedEscrowKeys: Set<string>;
  verifiedEscrowPaymentKeys: Set<string>;
}

const globalForAudit = globalThis as typeof globalThis & {
  __gaadiClearAuditStoreV2?: GaadiClearRuntimeStore;
};

const runtimeStore: GaadiClearRuntimeStore =
  globalForAudit.__gaadiClearAuditStoreV2 ??
  (globalForAudit.__gaadiClearAuditStoreV2 = {
    verifiedDealsByCase: new Map<string, StoredDealState>(),
    verifiedDealsByDealId: new Map<string, StoredDealState>(),
    uploadedArtifactsByScope: new Map<string, IncomingArtifact[]>(),
    releasedEscrowKeys: new Set<string>(),
    verifiedEscrowPaymentKeys: new Set<string>(),
  });

const verifiedDealsByCase = runtimeStore.verifiedDealsByCase;
const verifiedDealsByDealId = runtimeStore.verifiedDealsByDealId;
const uploadedArtifactsByScope = runtimeStore.uploadedArtifactsByScope;
const releasedEscrowKeys = runtimeStore.releasedEscrowKeys;
const verifiedEscrowPaymentKeys = runtimeStore.verifiedEscrowPaymentKeys;

function pruneCustomEntries<T>(map: Map<string, T>, maxSize: number): void {
  if (map.size <= maxSize) return;
  for (const key of Array.from(map.keys())) {
    if (map.size <= maxSize) break;
    if (!BUILTIN_CASE_ID_SET.has(key)) {
      map.delete(key);
    }
  }
}

function pruneSet(set: Set<string>, maxSize: number): void {
  if (set.size <= maxSize) return;
  for (const key of Array.from(set)) {
    if (set.size <= maxSize) break;
    set.delete(key);
  }
}

let stateVersionCounter = 1;
let auditRecordsCache: AuditReceipt[] | null = null;
let auditRecordsCacheMtimeMs = 0;

/**
 * Vercel-safe writable audit log path in os.tmpdir(). This is a per-instance cache only;
 * Supabase public.approval_receipts is the durable ledger when configured.
 */
// The env override also keeps Next's build tracer (@vercel/nft) from statically resolving
// this path and scanning the entire OS temp directory at build time.
export const AUDIT_LOG_PATH = path.join(
  process.env.GAADICLEAR_AUDIT_DIR || os.tmpdir(),
  "gaadiclear-audit-log.json"
);

function ensureSeeded() {
  if (verifiedDealsByCase.size > 0) return;
  for (const preset of ALL_PRESETS) {
    const enforced = enforceDealInvariants(preset.expectedResult);
    const entry: StoredDealState = {
      caseId: preset.id,
      deal: enforced,
      version: stateVersionCounter++,
    };
    verifiedDealsByCase.set(preset.id, entry);
    if (!verifiedDealsByDealId.has(enforced.deal_id)) {
      verifiedDealsByDealId.set(enforced.deal_id, entry);
    }
  }
}

/**
 * Caches the last server-computed analysis for a custom deal (never for built-in demo
 * fixtures, which are shared across sandboxes and must stay pristine).
 */
export function saveVerifiedDealState(
  caseId: string,
  deal: DealAnalysisResult
): DealAnalysisResult {
  ensureSeeded();
  const enforced = enforceDealInvariants(deal);
  if (BUILTIN_CASE_ID_SET.has(caseId)) {
    return enforced;
  }
  const entry: StoredDealState = {
    caseId,
    deal: enforced,
    version: stateVersionCounter++,
  };
  verifiedDealsByCase.set(caseId, entry);
  verifiedDealsByDealId.set(enforced.deal_id, entry);
  pruneCustomEntries(verifiedDealsByCase, MAX_RUNTIME_CUSTOM_DEALS);
  pruneCustomEntries(verifiedDealsByDealId, MAX_RUNTIME_CUSTOM_DEALS);
  return enforced;
}

/**
 * Uploaded artifacts cache, keyed by evidence scope (deal + sandbox). Artifacts only count
 * toward verification when they also carry a valid signed attestation.
 */
export function getUploadedArtifactsForCase(scopeKey: string): IncomingArtifact[] {
  return [...(uploadedArtifactsByScope.get(scopeKey) || [])];
}

export function addUploadedArtifactForCase(
  scopeKey: string,
  artifact: IncomingArtifact
): IncomingArtifact[] {
  const existing = (uploadedArtifactsByScope.get(scopeKey) || []).filter(
    (item) => item.id !== artifact.id
  );
  const next = [...existing, artifact].slice(-MAX_UPLOADS_PER_SCOPE);
  uploadedArtifactsByScope.delete(scopeKey);
  uploadedArtifactsByScope.set(scopeKey, next);
  if (uploadedArtifactsByScope.size > MAX_RUNTIME_SCOPES) {
    const oldest = uploadedArtifactsByScope.keys().next().value;
    if (oldest) uploadedArtifactsByScope.delete(oldest);
  }
  return [...next];
}

export function clearUploadedArtifactsForCase(scopeKey: string): void {
  uploadedArtifactsByScope.delete(scopeKey);
}

/**
 * Looks up the canonical deal record strictly from server-side state and
 * data/demo-cases.json. Never trusts any client-supplied deal payload.
 * Rejects mismatched (dealId, caseId) pairs instead of returning the wrong deal.
 */
export function getCanonicalDealRecord(
  dealId?: string,
  caseId?: string
): { caseId: string; deal: DealAnalysisResult; version: number } | null {
  ensureSeeded();

  const normalizedDealId = dealId?.trim();
  const normalizedCaseId = caseId?.trim();

  if (normalizedCaseId) {
    const storedByCase = verifiedDealsByCase.get(normalizedCaseId);
    if (!storedByCase) {
      return null;
    }
    if (normalizedDealId && storedByCase.deal.deal_id !== normalizedDealId) {
      return null;
    }
    return {
      caseId: storedByCase.caseId,
      deal: enforceDealInvariants(storedByCase.deal),
      version: storedByCase.version,
    };
  }

  if (normalizedDealId) {
    const storedByDeal = verifiedDealsByDealId.get(normalizedDealId);
    if (storedByDeal) {
      return {
        caseId: storedByDeal.caseId,
        deal: enforceDealInvariants(storedByDeal.deal),
        version: storedByDeal.version,
      };
    }
    const canonicalPreset = getPresetByDealId(normalizedDealId);
    if (canonicalPreset) {
      return {
        caseId: canonicalPreset.id,
        deal: enforceDealInvariants(canonicalPreset.expectedResult),
        version: 0,
      };
    }
  }

  return null;
}

export function computeDealSnapshotDigest(deal: DealAnalysisResult): string {
  return crypto.createHash("sha256").update(JSON.stringify(deal)).digest("hex");
}

/**
 * Issues an HMAC-SHA256 signed stateless dealStateToken from /api/analyze and /api/upload.
 * Besides the deal snapshot it carries the evidence scope and the server-evaluated
 * 5-check clearance, so /api/approve and /api/escrow/order can trust the gate result across
 * serverless instances without re-reading client state.
 */
export function issueDealStateToken(
  caseId: string,
  deal: DealAnalysisResult,
  options?: { scope?: string; clearance?: DealClearanceClaim | null }
): string {
  const enforced = enforceDealInvariants(deal);
  const payload: DealStateTokenPayload = {
    v: 2,
    caseId,
    dealId: enforced.deal_id,
    scope: options?.scope ?? "",
    payout_unlocked: enforced.escrow_calculation.payout_unlocked,
    net_payable_inr: enforced.escrow_calculation.net_payable_on_clearance_inr,
    clearance: options?.clearance ?? null,
    snapshotDigest: computeDealSnapshotDigest(enforced),
    issuedAt: Date.now(),
    nonce: crypto.randomBytes(8).toString("hex"),
    deal: enforced,
  };
  return signPayload("deal-state", payload);
}

export type DealStateTokenVerification =
  | { valid: true; payload: DealStateTokenPayload; deal: DealAnalysisResult }
  | { valid: false; error: string };

export function verifyDealStateToken(
  token: string,
  expectedDealId?: string,
  expectedCaseId?: string
): DealStateTokenVerification {
  if (typeof token !== "string" || token.length < 32 || token.length > 65_536) {
    return { valid: false, error: "Invalid deal state token." };
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !/^[a-f0-9]{64}$/i.test(parts[1] || "")) {
    return { valid: false, error: "Malformed deal state token." };
  }

  const parsed = verifyPayload<DealStateTokenPayload>("deal-state", token);
  if (!parsed) {
    return { valid: false, error: "Deal state token signature verification failed." };
  }

  if (
    parsed.v !== 2 ||
    typeof parsed.caseId !== "string" ||
    typeof parsed.dealId !== "string" ||
    typeof parsed.scope !== "string" ||
    typeof parsed.issuedAt !== "number" ||
    typeof parsed.nonce !== "string" ||
    typeof parsed.snapshotDigest !== "string" ||
    !parsed.deal
  ) {
    return { valid: false, error: "Incomplete deal state token payload." };
  }

  const now = Date.now();
  if (now - parsed.issuedAt > DEAL_STATE_TOKEN_TTL_MS || parsed.issuedAt - now > 60_000) {
    return { valid: false, error: "Deal state token expired. Refresh and re-check the deal." };
  }

  if (expectedDealId && parsed.dealId !== expectedDealId) {
    return { valid: false, error: "Deal state token does not match the requested dealId." };
  }

  if (expectedCaseId && parsed.caseId !== expectedCaseId) {
    return { valid: false, error: "Deal state token does not match the requested caseId." };
  }

  if (!timingSafeHexEqual(parsed.snapshotDigest, computeDealSnapshotDigest(parsed.deal))) {
    return { valid: false, error: "Deal state snapshot digest mismatch." };
  }

  return { valid: true, payload: parsed, deal: enforceDealInvariants(parsed.deal) };
}

/**
 * Double-spend guard keyed by DEAL (evidence scope), not by token. Re-running analysis to
 * obtain a fresh token can never release the same deal twice.
 */
export function isEscrowAlreadyReleased(scopeKey: string): boolean {
  return releasedEscrowKeys.has(scopeKey);
}

export function markEscrowReleased(scopeKey: string): void {
  releasedEscrowKeys.add(scopeKey);
  pruneSet(releasedEscrowKeys, MAX_RUNTIME_REPLAY_KEYS);
}

export function clearEscrowReleaseMarker(scopeKey: string): void {
  releasedEscrowKeys.delete(scopeKey);
}

/**
 * Replay guard for escrow funding verification (keyed by deterministic receipt id).
 */
export function isEscrowFundingRecorded(fundingKey: string): boolean {
  return verifiedEscrowPaymentKeys.has(fundingKey);
}

export function markEscrowFundingRecorded(fundingKey: string): void {
  verifiedEscrowPaymentKeys.add(fundingKey);
  pruneSet(verifiedEscrowPaymentKeys, MAX_RUNTIME_REPLAY_KEYS);
}

export function invalidateAuditRecordsCache(): void {
  auditRecordsCache = null;
  auditRecordsCacheMtimeMs = 0;
}

export function loadAuditRecords(): AuditReceipt[] {
  try {
    if (!fs.existsSync(AUDIT_LOG_PATH)) {
      auditRecordsCache = [];
      auditRecordsCacheMtimeMs = 0;
      return [];
    }
    const stat = fs.statSync(AUDIT_LOG_PATH);
    if (auditRecordsCache !== null && stat.mtimeMs === auditRecordsCacheMtimeMs) {
      return [...auditRecordsCache];
    }
    const raw = fs.readFileSync(AUDIT_LOG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    auditRecordsCache = Array.isArray(parsed) ? (parsed as AuditReceipt[]) : [];
    auditRecordsCacheMtimeMs = stat.mtimeMs;
    return [...auditRecordsCache];
  } catch {
    return auditRecordsCache ? [...auditRecordsCache] : [];
  }
}

export function saveAuditRecords(records: AuditReceipt[]): void {
  const bounded = records.slice(-200);
  // Invalidate cache before writing so readers always observe the latest persisted state
  invalidateAuditRecordsCache();
  try {
    const dir = path.dirname(AUDIT_LOG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(AUDIT_LOG_PATH, JSON.stringify(bounded, null, 2), "utf-8");
    const stat = fs.statSync(AUDIT_LOG_PATH);
    auditRecordsCache = bounded;
    auditRecordsCacheMtimeMs = stat.mtimeMs;
  } catch {
    // Non-fatal fallback: keep bounded records in memory if tmpdir write is restricted
    auditRecordsCache = bounded;
  }
}

/**
 * Computes a tamper-evident HMAC-SHA256 over an arbitrary canonical payload.
 */
export function computeAuditHmac(snapshotPayload: Record<string, unknown>): string {
  return hmacHex("audit-receipt", JSON.stringify(snapshotPayload));
}

export function verifyAuditHmac(
  snapshotPayload: Record<string, unknown>,
  providedSignature: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(providedSignature)) {
    return false;
  }
  return timingSafeHexEqual(computeAuditHmac(snapshotPayload), providedSignature);
}

/**
 * The receipt hash covers exactly the fields stored on the receipt, so anyone holding a
 * receipt can ask /api/receipts/verify whether it was issued unmodified by this server.
 */
function receiptHashInput(receipt: Omit<AuditReceipt, "snapshot_hash" | "hash_algorithm" | "scope">) {
  return {
    receipt_id: receipt.receipt_id,
    deal_id: receipt.deal_id,
    case_id: receipt.case_id,
    action: receipt.action,
    approved_at: receipt.approved_at,
    status: receipt.status,
    net_payable_inr: receipt.net_payable_inr,
    outgoing_message_text: receipt.outgoing_message_text,
  };
}

export function sealAuditReceipt(
  unsigned: Omit<AuditReceipt, "snapshot_hash" | "hash_algorithm">
): AuditReceipt {
  return {
    ...unsigned,
    hash_algorithm: "HMAC-SHA256",
    snapshot_hash: computeAuditHmac(receiptHashInput(unsigned)),
  };
}

export function verifyAuditReceipt(receipt: unknown): boolean {
  if (!receipt || typeof receipt !== "object") return false;
  const r = receipt as AuditReceipt;
  if (
    typeof r.receipt_id !== "string" ||
    typeof r.deal_id !== "string" ||
    typeof r.case_id !== "string" ||
    typeof r.action !== "string" ||
    typeof r.approved_at !== "string" ||
    typeof r.status !== "string" ||
    typeof r.net_payable_inr !== "number" ||
    typeof r.outgoing_message_text !== "string" ||
    typeof r.snapshot_hash !== "string"
  ) {
    return false;
  }
  return verifyAuditHmac(receiptHashInput(r), r.snapshot_hash);
}

export function toPublicAuditReceipt(receipt: AuditReceipt): AuditReceipt {
  const { scope: _scope, ...rest } = receipt;
  return rest;
}

export function appendLocalAuditReceipt(receipt: AuditReceipt): void {
  const existing = loadAuditRecords();
  if (existing.some((item) => item.receipt_id === receipt.receipt_id)) return;
  saveAuditRecords([...existing.slice(-199), receipt]);
}

/**
 * Returns true when a receipt with this id already exists (local cache or Supabase).
 */
export async function auditReceiptExists(receiptId: string): Promise<boolean> {
  if (loadAuditRecords().some((item) => item.receipt_id === receiptId)) return true;
  const supabase = getSupabaseAdminClient();
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from("approval_receipts")
      .select("receipt_id")
      .eq("receipt_id", receiptId)
      .limit(1);
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

/**
 * Returns true when a durable receipt of `action` exists for `dealId` + `caseId` in Supabase.
 */
export async function hasDurableReceiptForDeal(
  dealId: string,
  caseId: string,
  action: AuditReceiptAction
): Promise<boolean> {
  const supabase = getSupabaseAdminClient();
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from("approval_receipts")
      .select("receipt_id")
      .eq("deal_id", dealId)
      .eq("case_id", caseId)
      .eq("action", action)
      .limit(1);
    return !error && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

const VALID_RECEIPT_ACTIONS = new Set<AuditReceiptAction>([
  "SEND_WHATSAPP_REPLY",
  "RELEASE_ESCROW",
  "ESCROW_FUNDED",
]);

function mapDbRowToAuditReceipt(raw: unknown): AuditReceipt | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const receiptId = typeof row.receipt_id === "string" ? row.receipt_id.trim() : "";
  const dealId = typeof row.deal_id === "string" ? row.deal_id.trim() : "";
  const caseId = typeof row.case_id === "string" ? row.case_id.trim() : "";
  const actionRaw = typeof row.action === "string" ? row.action.trim() : "";
  if (!receiptId || !dealId || !VALID_RECEIPT_ACTIONS.has(actionRaw as AuditReceiptAction)) {
    return null;
  }

  const approvedAt =
    typeof row.approved_at === "string" && row.approved_at.trim()
      ? row.approved_at.trim()
      : typeof row.created_at === "string" && row.created_at.trim()
      ? row.created_at.trim()
      : new Date().toISOString();

  const statusRaw = typeof row.status === "string" ? row.status.trim() : "READY_FOR_APPROVAL";
  const netPayable = Number(row.net_payable_inr ?? 0);

  return {
    receipt_id: receiptId,
    deal_id: dealId,
    case_id: caseId || "unknown",
    action: actionRaw as AuditReceiptAction,
    approved_at: approvedAt,
    status: statusRaw as AuditReceipt["status"],
    net_payable_inr: Number.isFinite(netPayable) ? Math.max(0, Math.round(netPayable)) : 0,
    outgoing_message_text:
      typeof row.outgoing_message_text === "string" ? row.outgoing_message_text : "",
    hash_algorithm: "HMAC-SHA256",
    snapshot_hash: typeof row.snapshot_hash === "string" ? row.snapshot_hash : "",
  };
}

export type ReceiptInsertResult = "inserted" | "duplicate" | "unavailable";

/**
 * Inserts a receipt into Supabase public.approval_receipts. Demo-sandbox receipts are never
 * written to the shared cloud ledger. Returns "duplicate" on a unique-key conflict, which
 * callers use as a durable replay / double-release guard (see supabase/security-hardening.sql).
 */
export async function insertAuditReceiptToSupabase(
  receipt: AuditReceipt
): Promise<ReceiptInsertResult> {
  if (receipt.scope) return "unavailable";
  const supabase = getSupabaseAdminClient();
  if (!supabase) return "unavailable";

  const row: ApprovalReceiptDbRow = {
    receipt_id: receipt.receipt_id,
    deal_id: receipt.deal_id,
    case_id: receipt.case_id,
    action: receipt.action,
    approved_at: receipt.approved_at,
    status: receipt.status,
    net_payable_inr: receipt.net_payable_inr,
    outgoing_message_text: receipt.outgoing_message_text,
    hash_algorithm: receipt.hash_algorithm,
    snapshot_hash: receipt.snapshot_hash,
    created_at: receipt.approved_at,
  };

  try {
    let { error } = await supabase.from("approval_receipts").insert(row);
    if (error && error.message.toLowerCase().includes("created_at")) {
      const { created_at: _omit, ...minimalRow } = row;
      ({ error } = await supabase.from("approval_receipts").insert(minimalRow));
    }
    if (!error) return "inserted";
    if ((error as { code?: string }).code === "23505") return "duplicate";
    console.error("Supabase approval_receipts insert failed:", error.message);
    return "unavailable";
  } catch (err) {
    console.error("Unexpected error persisting approval receipt to Supabase:", err);
    return "unavailable";
  }
}

export async function persistAuditReceiptToSupabase(receipt: AuditReceipt): Promise<boolean> {
  return (await insertAuditReceiptToSupabase(receipt)) === "inserted";
}

/**
 * Reads permanent approval & escrow receipts from Supabase public.approval_receipts
 * ordered by created_at desc, merged with local /tmp audit records so newly minted
 * receipts never vanish if Supabase insert falls back to local storage.
 */
export async function fetchAuditReceiptsWithFallback(
  limit = 50
): Promise<{ receipts: AuditReceipt[]; supabaseConnected: boolean }> {
  const boundedLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const localReceipts = loadAuditRecords().slice(-boundedLimit).reverse();
  const supabase = getSupabaseAdminClient();

  if (!supabase) {
    return { receipts: localReceipts, supabaseConnected: false };
  }

  try {
    const { data, error } = await supabase
      .from("approval_receipts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(boundedLimit);

    if (error) {
      console.error("Supabase approval_receipts select failed:", error.message);
      return { receipts: localReceipts, supabaseConnected: false };
    }

    const mergedReceipts: AuditReceipt[] = [];
    const seen = new Set<string>();
    for (const row of data || []) {
      const mapped = mapDbRowToAuditReceipt(row);
      if (mapped && !seen.has(mapped.receipt_id)) {
        seen.add(mapped.receipt_id);
        mergedReceipts.push(mapped);
      }
    }
    for (const localItem of localReceipts) {
      if (localItem && !seen.has(localItem.receipt_id)) {
        seen.add(localItem.receipt_id);
        mergedReceipts.push(localItem);
      }
    }

    mergedReceipts.sort(
      (a, b) => new Date(b.approved_at).getTime() - new Date(a.approved_at).getTime()
    );

    return { receipts: mergedReceipts.slice(0, boundedLimit), supabaseConnected: true };
  } catch (err) {
    console.error("Unexpected error fetching approval receipts from Supabase:", err);
    return { receipts: localReceipts, supabaseConnected: false };
  }
}
