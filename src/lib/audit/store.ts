import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { enforceDealInvariants } from "@/lib/rules/rto-engine";
import { ALL_PRESETS, getPresetByDealId } from "@/lib/data/presets";
import { ApprovalReceiptDbRow, getSupabaseAdminClient } from "@/lib/db/supabase";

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
}

export interface DealStateTokenPayload {
  v: 1;
  caseId: string;
  dealId: string;
  payout_unlocked: boolean;
  net_payable_inr: number;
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
const MAX_RUNTIME_REPLAY_KEYS = 1000;
const BUILTIN_CASE_ID_SET = new Set(ALL_PRESETS.map((p) => p.id));

interface GaadiClearRuntimeStore {
  ephemeralFallbackSecret: string;
  verifiedDealsByCase: Map<string, StoredDealState>;
  verifiedDealsByDealId: Map<string, StoredDealState>;
  uploadedArtifactsByCase: Map<string, IncomingArtifact[]>;
  releasedEscrowKeys: Set<string>;
  verifiedEscrowPaymentKeys: Set<string>;
}

const globalForAudit = globalThis as typeof globalThis & {
  __gaadiClearAuditStore?: GaadiClearRuntimeStore;
};

const runtimeStore: GaadiClearRuntimeStore =
  globalForAudit.__gaadiClearAuditStore ??
  (globalForAudit.__gaadiClearAuditStore = {
    ephemeralFallbackSecret: crypto.randomBytes(32).toString("hex"),
    verifiedDealsByCase: new Map<string, StoredDealState>(),
    verifiedDealsByDealId: new Map<string, StoredDealState>(),
    uploadedArtifactsByCase: new Map<string, IncomingArtifact[]>(),
    releasedEscrowKeys: new Set<string>(),
    verifiedEscrowPaymentKeys: new Set<string>(),
  });

// Ensure older hot-reloaded globals also carry verifiedEscrowPaymentKeys
if (!runtimeStore.verifiedEscrowPaymentKeys) {
  runtimeStore.verifiedEscrowPaymentKeys = new Set<string>();
}

// Server-side verified state store keyed by caseId and dealId (shared across Next.js route bundles)
const verifiedDealsByCase = runtimeStore.verifiedDealsByCase;
const verifiedDealsByDealId = runtimeStore.verifiedDealsByDealId;
const uploadedArtifactsByCase = runtimeStore.uploadedArtifactsByCase;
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
 * CRITICAL-1: Vercel-safe writable audit log path in os.tmpdir()
 * (avoids EROFS failures on Vercel's read-only process.cwd()/data directory).
 */
export const AUDIT_LOG_PATH = path.join(os.tmpdir(), "gaadiclear-audit-log.json");

function getAuditSigningSecret(): string {
  const approvalSecret = process.env.APPROVAL_SECRET?.trim();
  if (approvalSecret && approvalSecret.length > 0) {
    return approvalSecret;
  }
  const sieKey = process.env.SIE_API_KEY?.trim();
  if (sieKey && sieKey !== "your_superlinked_sie_api_key_here") {
    return sieKey;
  }
  return runtimeStore.ephemeralFallbackSecret;
}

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

export function saveVerifiedDealState(
  caseId: string,
  deal: DealAnalysisResult
): DealAnalysisResult {
  ensureSeeded();
  const enforced = enforceDealInvariants(deal);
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

export function getUploadedArtifactsForCase(caseId: string): IncomingArtifact[] {
  return [...(uploadedArtifactsByCase.get(caseId) || [])];
}

export function addUploadedArtifactForCase(
  caseId: string,
  artifact: IncomingArtifact
): IncomingArtifact[] {
  const existing = uploadedArtifactsByCase.get(caseId) || [];
  const next = [...existing.slice(-9), artifact];
  uploadedArtifactsByCase.set(caseId, next);
  pruneCustomEntries(uploadedArtifactsByCase, MAX_RUNTIME_CUSTOM_DEALS);
  return [...next];
}

export function clearUploadedArtifactsForCase(caseId: string): void {
  uploadedArtifactsByCase.delete(caseId);
}

/**
 * S-1: Looks up the canonical deal record strictly from server-side state and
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

/**
 * CRITICAL-1: Computes SHA-256 digest of a canonical DealAnalysisResult snapshot.
 */
export function computeDealSnapshotDigest(deal: DealAnalysisResult): string {
  return crypto.createHash("sha256").update(JSON.stringify(deal)).digest("hex");
}

/**
 * CRITICAL-1: Issues an HMAC-SHA256 signed stateless dealStateToken from /api/analyze
 * and /api/upload so /api/approve can verify the exact server-computed deal state
 * across Vercel serverless containers without trusting unsigned client flags.
 */
export function issueDealStateToken(caseId: string, deal: DealAnalysisResult): string {
  const enforced = enforceDealInvariants(deal);
  const snapshotDigest = computeDealSnapshotDigest(enforced);
  const payload: DealStateTokenPayload = {
    v: 1,
    caseId,
    dealId: enforced.deal_id,
    payout_unlocked: enforced.escrow_calculation.payout_unlocked,
    net_payable_inr: enforced.escrow_calculation.net_payable_on_clearance_inr,
    snapshotDigest,
    issuedAt: Date.now(),
    nonce: crypto.randomBytes(8).toString("hex"),
    deal: enforced,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", getAuditSigningSecret())
    .update(encodedPayload)
    .digest("hex");

  return `${encodedPayload}.${signature}`;
}

export type DealStateTokenVerification =
  | { valid: true; payload: DealStateTokenPayload; deal: DealAnalysisResult }
  | { valid: false; error: string };

/**
 * CRITICAL-1: Verifies an HMAC-SHA256 signed dealStateToken using crypto.timingSafeEqual,
 * checks snapshot integrity, expiry, dealId/caseId binding, and re-runs enforceDealInvariants.
 */
export function verifyDealStateToken(
  token: string,
  expectedDealId?: string,
  expectedCaseId?: string
): DealStateTokenVerification {
  if (typeof token !== "string" || token.length < 32 || token.length > 65_536) {
    return { valid: false, error: "Invalid deal state token." };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, error: "Malformed deal state token." };
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !/^[a-f0-9]{64}$/i.test(providedSignature)) {
    return { valid: false, error: "Malformed deal state token signature." };
  }

  const expectedSignature = crypto
    .createHmac("sha256", getAuditSigningSecret())
    .update(encodedPayload)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSignature, "hex");
  const providedBuf = Buffer.from(providedSignature, "hex");
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { valid: false, error: "Deal state token signature verification failed." };
  }

  let parsed: DealStateTokenPayload;
  try {
    parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf-8")
    ) as DealStateTokenPayload;
  } catch {
    return { valid: false, error: "Corrupted deal state token payload." };
  }

  if (
    !parsed ||
    parsed.v !== 1 ||
    typeof parsed.caseId !== "string" ||
    typeof parsed.dealId !== "string" ||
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

  const actualDigest = computeDealSnapshotDigest(parsed.deal);
  const expectedDigestBuf = Buffer.from(parsed.snapshotDigest, "hex");
  const actualDigestBuf = Buffer.from(actualDigest, "hex");
  if (
    expectedDigestBuf.length !== actualDigestBuf.length ||
    !crypto.timingSafeEqual(expectedDigestBuf, actualDigestBuf)
  ) {
    return { valid: false, error: "Deal state snapshot digest mismatch." };
  }

  // Always re-run mandatory invariants server-side
  const enforced = enforceDealInvariants(parsed.deal);
  return { valid: true, payload: parsed, deal: enforced };
}

/**
 * Double-spend guard: tracks whether RELEASE_ESCROW has already been executed
 * for a given canonical deal snapshot version or stateless token nonce.
 */
export function isEscrowAlreadyReleased(dealId: string, releaseKey: number | string): boolean {
  return releasedEscrowKeys.has(`${dealId}::${releaseKey}`);
}

export function markEscrowReleased(dealId: string, releaseKey: number | string): void {
  releasedEscrowKeys.add(`${dealId}::${releaseKey}`);
  pruneSet(releasedEscrowKeys, MAX_RUNTIME_REPLAY_KEYS);
}

/**
 * Replay guard for Razorpay escrow funding verification so a single (orderId, paymentId)
 * pair cannot be replayed to mint duplicate ESCROW_FUNDED audit receipts.
 */
export function isEscrowFundingRecorded(orderId: string, paymentId: string): boolean {
  return verifiedEscrowPaymentKeys.has(`${orderId}::${paymentId}`);
}

export function markEscrowFundingRecorded(orderId: string, paymentId: string): void {
  verifiedEscrowPaymentKeys.add(`${orderId}::${paymentId}`);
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
  const bounded = records.slice(-100);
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
 * S-6: Computes a tamper-evident HMAC-SHA256 signature over the canonical
 * deal approval snapshot using APPROVAL_SECRET (with ephemeral in-memory randomBytes fallback).
 */
export function computeAuditHmac(snapshotPayload: Record<string, unknown>): string {
  return crypto
    .createHmac("sha256", getAuditSigningSecret())
    .update(JSON.stringify(snapshotPayload))
    .digest("hex");
}

/**
 * Timing-safe verification of an audit snapshot HMAC-SHA256 signature.
 */
export function verifyAuditHmac(
  snapshotPayload: Record<string, unknown>,
  providedSignature: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(providedSignature)) {
    return false;
  }
  const expected = computeAuditHmac(snapshotPayload);
  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(providedSignature, "hex");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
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

/**
 * Inserts a verified approval or escrow receipt into Supabase public.approval_receipts
 * when configured. Never throws on offline/unconfigured setups so /tmp fallback stays reliable.
 */
export async function persistAuditReceiptToSupabase(receipt: AuditReceipt): Promise<boolean> {
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return false;
  }

  try {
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

    const { error } = await supabase.from("approval_receipts").insert(row);
    if (error) {
      // Adaptive retry without optional created_at column if schema uses DB default only
      if (error.message.toLowerCase().includes("created_at")) {
        const { created_at: _omit, ...minimalRow } = row;
        const retry = await supabase.from("approval_receipts").insert(minimalRow);
        if (!retry.error) {
          return true;
        }
      }
      console.error("Supabase approval_receipts insert failed:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error("Unexpected error persisting approval receipt to Supabase:", err);
    return false;
  }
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
