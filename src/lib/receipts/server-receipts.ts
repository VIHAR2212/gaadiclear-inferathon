import type { DealAnalysisResult } from "@/types/deal";
import { DEMO_CASE_PARTIES } from "@/lib/cases/custom-cases";
import {
  OfficialReceiptRecord,
  PaymentReceiptFlowType,
  resolveReceiptRecipients,
} from "@/lib/receipts/email-receipts";
import { computeAuditHmac } from "@/lib/audit/store";
import { signPayload, verifyPayload } from "@/lib/security/keys";
import type { DealContext } from "@/lib/security/trusted-deal";

/**
 * Official payment receipts are composed ONLY on the server, from the trusted deal context
 * and server-verified payment facts, then handed to the client as a signed token. The email
 * endpoint dispatches a token; it never accepts caller-supplied amounts, names, or hashes.
 */
export interface OfficialReceiptCore {
  receiptId: string;
  caseId: string;
  dealId: string;
  scope: string;
  regNumber: string;
  carModel: string;
  chassisLast5?: string;
  shareCode?: string;
  flowType: PaymentReceiptFlowType;
  amountInr: number;
  fullDealBalanceInr: number;
  agreedPriceInr: number;
  tokenPaidInr: number;
  challanFinesInr: number;
  transactionRef: string;
  orderId?: string;
  sellerName: string;
  buyerName: string;
  brokerName?: string;
  sellerEmail?: string;
  buyerEmail?: string;
  brokerEmail?: string;
  dealSold: boolean;
  timestamp: string;
  signatureHash: string;
}

interface ReceiptTokenPayload {
  v: 1;
  core: OfficialReceiptCore;
}

export function buildOfficialReceiptCore(params: {
  ctx: DealContext;
  deal: DealAnalysisResult;
  receiptId: string;
  flowType: PaymentReceiptFlowType;
  amountInr: number;
  fullDealBalanceInr: number;
  transactionRef: string;
  orderId?: string;
  dealSold: boolean;
  timestamp?: string;
}): OfficialReceiptCore {
  const { ctx, deal } = params;
  const record = ctx.record;
  const demoParty = DEMO_CASE_PARTIES[ctx.caseId];
  const timestamp = params.timestamp ?? new Date().toISOString();
  const unsigned = {
    receiptId: params.receiptId,
    caseId: ctx.caseId,
    dealId: deal.deal_id,
    scope: ctx.scope,
    regNumber: deal.vehicle_match.registration_number,
    carModel: deal.vehicle_match.model_name,
    ...(deal.vehicle_match.chassis_last_5 ? { chassisLast5: deal.vehicle_match.chassis_last_5 } : {}),
    ...(record?.shareCode ? { shareCode: record.shareCode } : {}),
    flowType: params.flowType,
    amountInr: Math.round(params.amountInr),
    fullDealBalanceInr: Math.round(params.fullDealBalanceInr),
    agreedPriceInr: deal.extracted_records.agreed_price_inr,
    tokenPaidInr: deal.extracted_records.token_paid_upi_inr,
    challanFinesInr: deal.escrow_calculation.deductions_inr,
    transactionRef: params.transactionRef,
    ...(params.orderId ? { orderId: params.orderId } : {}),
    sellerName: record?.sellerName || demoParty?.sellerName || "Registered Seller",
    buyerName: record?.buyerName || demoParty?.buyerName || "Verified Buyer",
    ...(record?.userEmail ? { brokerName: record.userEmail } : {}),
    ...(record?.sellerEmail ? { sellerEmail: record.sellerEmail } : {}),
    ...(record?.buyerEmail ? { buyerEmail: record.buyerEmail } : {}),
    ...(record?.brokerEmail ? { brokerEmail: record.brokerEmail } : {}),
    dealSold: params.dealSold,
    timestamp,
  };
  return { ...unsigned, signatureHash: computeAuditHmac(unsigned as Record<string, unknown>) };
}

export function issueReceiptToken(core: OfficialReceiptCore): string {
  return signPayload("official-receipt", { v: 1, core } satisfies ReceiptTokenPayload);
}

export function verifyReceiptToken(token: unknown): OfficialReceiptCore | null {
  const payload = verifyPayload<ReceiptTokenPayload>("official-receipt", token, 16_384);
  if (!payload || payload.v !== 1 || !payload.core || typeof payload.core.receiptId !== "string") {
    return null;
  }
  return payload.core;
}

export function toOfficialReceiptRecord(
  core: OfficialReceiptCore,
  emails: { sellerEmail?: string; buyerEmail?: string; brokerEmail?: string },
  delivery: { mode: OfficialReceiptRecord["deliveryMode"]; note?: string }
): OfficialReceiptRecord {
  const resolved = resolveReceiptRecipients(core.flowType, emails);
  const { scope: _scope, ...publicCore } = core;
  return {
    ...publicCore,
    ...(emails.sellerEmail ? { sellerEmail: emails.sellerEmail } : {}),
    ...(emails.buyerEmail ? { buyerEmail: emails.buyerEmail } : {}),
    ...(emails.brokerEmail ? { brokerEmail: emails.brokerEmail } : {}),
    recipients: resolved.recipients,
    to: resolved.to,
    cc: resolved.cc,
    deliveryMode: delivery.mode,
    ...(delivery.note ? { deliveryNote: delivery.note } : {}),
  };
}
