import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import { enforceDealInvariants } from "@/lib/rules/rto-engine";
import { ALL_PRESETS, getPresetByDealId } from "@/lib/data/presets";

export type ApprovalAction = "SEND_WHATSAPP_REPLY" | "RELEASE_ESCROW";

export interface AuditReceipt {
  receipt_id: string;
  deal_id: string;
  case_id: string;
  action: ApprovalAction;
  approved_at: string;
  status: DealAnalysisResult["status"];
  net_payable_inr: number;
  outgoing_message_text: string;
  hash_algorithm: "HMAC-SHA256";
  snapshot_hash: string;
}

interface StoredDealState {
  caseId: string;
  deal: DealAnalysisResult;
  version: number;
}

// Ephemeral per-process fallback secret when APPROVAL_SECRET env var is not configured
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

// Server-side verified state store keyed by caseId and dealId
const verifiedDealsByCase = new Map<string, StoredDealState>();
const verifiedDealsByDealId = new Map<string, StoredDealState>();
const uploadedArtifactsByCase = new Map<string, IncomingArtifact[]>();
const releasedEscrowKeys = new Set<string>();

let stateVersionCounter = 1;
let auditRecordsCache: AuditReceipt[] | null = null;

function getAuditSigningSecret(): string {
  const configured = process.env.APPROVAL_SECRET?.trim();
  return configured && configured.length > 0 ? configured : EPHEMERAL_FALLBACK_SECRET;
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
 * Double-spend guard: tracks whether RELEASE_ESCROW has already been executed
 * for a given canonical deal snapshot version.
 */
export function isEscrowAlreadyReleased(dealId: string, version: number): boolean {
  return releasedEscrowKeys.has(`${dealId}::v${version}`);
}

export function markEscrowReleased(dealId: string, version: number): void {
  releasedEscrowKeys.add(`${dealId}::v${version}`);
}

const AUDIT_LOG_PATH = path.resolve(process.cwd(), "data", "audit-log.json");

export function loadAuditRecords(): AuditReceipt[] {
  if (auditRecordsCache !== null) {
    return [...auditRecordsCache];
  }
  try {
    if (!fs.existsSync(AUDIT_LOG_PATH)) {
      auditRecordsCache = [];
      return [];
    }
    const raw = fs.readFileSync(AUDIT_LOG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    auditRecordsCache = Array.isArray(parsed) ? (parsed as AuditReceipt[]) : [];
    return [...auditRecordsCache];
  } catch {
    auditRecordsCache = [];
    return [];
  }
}

export function saveAuditRecords(records: AuditReceipt[]): void {
  const bounded = records.slice(-100);
  auditRecordsCache = bounded;
  try {
    const dir = path.dirname(AUDIT_LOG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(AUDIT_LOG_PATH, JSON.stringify(bounded, null, 2), "utf-8");
  } catch {
    // Non-fatal in read-only serverless filesystems; receipt is still cached and returned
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
