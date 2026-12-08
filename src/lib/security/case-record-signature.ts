import type { CustomCaseRecord } from "@/lib/cases/custom-cases";
import { hmacHex, timingSafeHexEqual } from "@/lib/security/keys";

/**
 * Signs the server-owned core of a custom deal (terms, parties, participants, status).
 * Used only when Supabase is not configured, so a deal created on one serverless instance
 * can be re-presented by its participants on another without the server trusting edits.
 * Verification state is NOT covered here; it is rebuilt from signed evidence.
 */
function coreFields(record: CustomCaseRecord): unknown[] {
  return [
    record.id,
    record.caseNumber,
    record.vehicleNumber,
    record.carName,
    record.sellerName,
    record.buyerName,
    record.brokerName || "",
    record.sellerEmail || "",
    record.buyerEmail || "",
    record.brokerEmail || "",
    record.agreedPriceInr,
    record.tokenPaidInr,
    record.sellerNote,
    record.createdAt,
    record.userId,
    record.userEmail,
    record.creatorRole,
    record.shareCode,
    record.brokerUserId || "",
    record.buyerUserId || "",
    record.sellerUserId || "",
    record.buyerCanEdit,
    record.sellerCanEdit,
    record.dealStatus || "ACTIVE",
  ];
}

export function computeCaseRecordSignature(record: CustomCaseRecord): string {
  return hmacHex("case-record", JSON.stringify(coreFields(record)));
}

export function signCaseRecord<T extends CustomCaseRecord>(record: T): T {
  return { ...record, serverSignature: computeCaseRecordSignature(record) };
}

export function isCaseRecordSignatureValid(record: CustomCaseRecord | null | undefined): boolean {
  if (!record?.serverSignature) return false;
  return timingSafeHexEqual(computeCaseRecordSignature(record), record.serverSignature);
}
