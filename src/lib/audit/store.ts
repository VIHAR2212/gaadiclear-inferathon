import crypto from "crypto";
import fs from "fs";
import path from "path";
import demoCasesData from "../../../data/demo-cases.json";
import { DealAnalysisResult, DemoCasePreset } from "@/types/deal";
import { enforceDealInvariants } from "@/lib/rules/rto-engine";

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

const PRESETS = demoCasesData as DemoCasePreset[];

// Server-side verified state store keyed by `${caseId}` and `${dealId}`
const verifiedDealsByCase = new Map<string, DealAnalysisResult>();
const verifiedDealsByDealId = new Map<string, { caseId: string; deal: DealAnalysisResult }>();

function ensureSeeded() {
  if (verifiedDealsByCase.size > 0) return;
  for (const preset of PRESETS) {
    const enforced = enforceDealInvariants(preset.expectedResult);
    verifiedDealsByCase.set(preset.id, enforced);
    if (!verifiedDealsByDealId.has(enforced.deal_id)) {
      verifiedDealsByDealId.set(enforced.deal_id, { caseId: preset.id, deal: enforced });
    }
  }
}

export function saveVerifiedDealState(caseId: string, deal: DealAnalysisResult): DealAnalysisResult {
  ensureSeeded();
  const enforced = enforceDealInvariants(deal);
  verifiedDealsByCase.set(caseId, enforced);
  verifiedDealsByDealId.set(enforced.deal_id, { caseId, deal: enforced });
  return enforced;
}

/**
 * S-1: Looks up the canonical deal record strictly from server-side state and
 * data/demo-cases.json. Never trusts any client-supplied deal payload.
 */
export function getCanonicalDealRecord(
  dealId?: string,
  caseId?: string
): { caseId: string; deal: DealAnalysisResult } | null {
  ensureSeeded();

  if (caseId && verifiedDealsByCase.has(caseId)) {
    const stored = verifiedDealsByCase.get(caseId)!;
    if (!dealId || stored.deal_id === dealId) {
      return { caseId, deal: enforceDealInvariants(stored) };
    }
  }

  if (dealId) {
    const canonicalPreset = PRESETS.find((p) => p.expectedResult.deal_id === dealId);
    const storedByDeal = verifiedDealsByDealId.get(dealId);
    if (storedByDeal) {
      return { caseId: storedByDeal.caseId, deal: enforceDealInvariants(storedByDeal.deal) };
    }
    if (canonicalPreset) {
      return {
        caseId: canonicalPreset.id,
        deal: enforceDealInvariants(canonicalPreset.expectedResult),
      };
    }
  }

  return null;
}

const AUDIT_LOG_PATH = path.resolve(process.cwd(), "data", "audit-log.json");

export function loadAuditRecords(): AuditReceipt[] {
  try {
    if (!fs.existsSync(AUDIT_LOG_PATH)) {
      return [];
    }
    const raw = fs.readFileSync(AUDIT_LOG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditReceipt[]) : [];
  } catch {
    return [];
  }
}

export function saveAuditRecords(records: AuditReceipt[]): void {
  try {
    const dir = path.dirname(AUDIT_LOG_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(AUDIT_LOG_PATH, JSON.stringify(records, null, 2), "utf-8");
  } catch {
    // Non-fatal in read-only serverless filesystems; receipt is still returned
  }
}

/**
 * S-6: Computes a tamper-evident HMAC-SHA256 signature over the canonical
 * deal approval snapshot using APPROVAL_SECRET || SIE_API_KEY || local fallback.
 */
export function computeAuditHmac(snapshotPayload: Record<string, unknown>): string {
  const secret =
    process.env.APPROVAL_SECRET ||
    process.env.SIE_API_KEY ||
    "gaadiclear-local-audit-secret";

  return crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(snapshotPayload))
    .digest("hex");
}
