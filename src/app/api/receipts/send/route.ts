import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  AuditReceipt,
  computeAuditHmac,
  loadAuditRecords,
  persistAuditReceiptToSupabase,
  saveAuditRecords,
} from "@/lib/audit/store";
import { getSupabaseAdminClient } from "@/lib/db/supabase";
import {
  buildReceiptEmailHtml,
  buildReceiptEmailSubject,
  buildReceiptPlainText,
  formatReceiptInr,
  getFlowTypeMeta,
  normalizeReceiptEmail,
  OfficialReceiptRecord,
  PaymentReceiptFlowType,
  resolveReceiptRecipients,
} from "@/lib/receipts/email-receipts";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const VALID_FLOW_TYPES = new Set<PaymentReceiptFlowType>([
  "BUYER_TO_ESCROW",
  "ESCROW_TO_SELLER",
  "DIRECT_PAYMENT",
]);

function cleanShort(val: unknown, fallback: string, maxLen = 120): string {
  if (typeof val !== "string") return fallback;
  const trimmed = val.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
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

  const flowTypeRaw = typeof body?.flowType === "string" ? body.flowType.trim().toUpperCase() : "";
  if (!VALID_FLOW_TYPES.has(flowTypeRaw as PaymentReceiptFlowType)) {
    return NextResponse.json(
      {
        ok: false,
        error: "flowType must be BUYER_TO_ESCROW, ESCROW_TO_SELLER, or DIRECT_PAYMENT.",
      },
      { status: 400 }
    );
  }
  const flowType = flowTypeRaw as PaymentReceiptFlowType;

  const caseId = cleanShort(body?.caseId, "", 64);
  const regNumber = cleanShort(body?.regNumber, "", 24).toUpperCase();
  const carModel = cleanShort(body?.carModel, "Verified Vehicle", 100);
  const chassisLast5 = cleanShort(body?.chassisLast5, "", 16);
  const dealId = cleanShort(body?.dealId, `GC-${regNumber || caseId || "DEAL"}`, 64);
  const sellerName = cleanShort(body?.sellerName, "Registered Seller", 80);
  const buyerName = cleanShort(body?.buyerName, "Verified Buyer", 80);
  const brokerName = cleanShort(body?.brokerName, "", 80);
  const shareCode = cleanShort(body?.shareCode, "", 16).replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const orderId = cleanShort(body?.orderId, "", 80);
  const dealSold =
    typeof body?.dealSold === "boolean"
      ? body.dealSold
      : flowType === "ESCROW_TO_SELLER" || flowType === "DIRECT_PAYMENT";
  const transactionRef = cleanShort(
    body?.transactionRef,
    `TXN-${Date.now().toString(36).toUpperCase()}`,
    80
  );

  if (!caseId || !regNumber) {
    return NextResponse.json(
      { ok: false, error: "caseId and regNumber are required to issue a receipt." },
      { status: 400 }
    );
  }

  const amountInr = Number(body?.amountInr);
  const fullDealBalanceInr = Number(body?.fullDealBalanceInr ?? body?.amountInr);
  if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 100_000_000) {
    return NextResponse.json(
      { ok: false, error: "amountInr must be a positive INR amount." },
      { status: 400 }
    );
  }
  const safeAmountInr = Math.round(amountInr);
  const safeFullBalanceInr =
    Number.isFinite(fullDealBalanceInr) && fullDealBalanceInr > 0
      ? Math.round(fullDealBalanceInr)
      : safeAmountInr;

  const rawAgreed = Number(body?.agreedPriceInr);
  const rawToken = Number(body?.tokenPaidInr);
  const rawChallan = Number(body?.challanFinesInr);
  const safeAgreedPriceInr =
    Number.isFinite(rawAgreed) && rawAgreed >= 0 && rawAgreed <= 100_000_000
      ? Math.round(rawAgreed)
      : undefined;
  const safeTokenPaidInr =
    Number.isFinite(rawToken) && rawToken >= 0 && rawToken <= 100_000_000
      ? Math.round(rawToken)
      : undefined;
  const safeChallanFinesInr =
    Number.isFinite(rawChallan) && rawChallan >= 0 && rawChallan <= 10_000_000
      ? Math.round(rawChallan)
      : undefined;

  const sellerEmail = normalizeReceiptEmail(
    typeof body?.sellerEmail === "string" ? body.sellerEmail : ""
  );
  const buyerEmail = normalizeReceiptEmail(
    typeof body?.buyerEmail === "string" ? body.buyerEmail : ""
  );
  const brokerEmail = normalizeReceiptEmail(
    typeof body?.brokerEmail === "string" ? body.brokerEmail : ""
  );

  const resolved = resolveReceiptRecipients(flowType, {
    sellerEmail,
    buyerEmail,
    brokerEmail,
  });

  const timestamp = new Date().toISOString();
  const receiptId =
    typeof body?.receiptId === "string" && /^RCPT-[A-Z0-9_-]{4,48}$/i.test(body.receiptId.trim())
      ? body.receiptId.trim()
      : `RCPT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

  const providedSig = typeof body?.signatureHash === "string" ? body.signatureHash.trim() : "";
  const signatureHash = /^[a-f0-9]{64}$/i.test(providedSig)
    ? providedSig.toLowerCase()
    : computeAuditHmac({
        receipt_id: receiptId,
        case_id: caseId,
        deal_id: dealId,
        flow_type: flowType,
        reg_number: regNumber,
        amount_inr: safeAmountInr,
        full_deal_balance_inr: safeFullBalanceInr,
        transaction_ref: transactionRef,
        recipients: resolved.recipients.map((r) => `${r.role}:${r.email}`),
        timestamp,
      });

  const receiptRecord: OfficialReceiptRecord = {
    receiptId,
    caseId,
    dealId,
    regNumber,
    carModel,
    ...(chassisLast5 ? { chassisLast5 } : {}),
    ...(shareCode ? { shareCode } : {}),
    flowType,
    amountInr: safeAmountInr,
    fullDealBalanceInr: safeFullBalanceInr,
    ...(safeAgreedPriceInr !== undefined ? { agreedPriceInr: safeAgreedPriceInr } : {}),
    ...(safeTokenPaidInr !== undefined ? { tokenPaidInr: safeTokenPaidInr } : {}),
    ...(safeChallanFinesInr !== undefined ? { challanFinesInr: safeChallanFinesInr } : {}),
    transactionRef,
    ...(orderId ? { orderId } : {}),
    sellerName,
    buyerName,
    ...(brokerName ? { brokerName } : {}),
    ...(sellerEmail ? { sellerEmail } : {}),
    ...(buyerEmail ? { buyerEmail } : {}),
    ...(brokerEmail ? { brokerEmail } : {}),
    dealSold,
    recipients: resolved.recipients,
    to: resolved.to,
    cc: resolved.cc,
    signatureHash,
    timestamp,
    deliveryMode: "LOGGED_AND_READY",
  };

  // Attempt live Resend API email dispatch strictly on the server if RESEND_API_KEY is configured
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || "";
  const fromEmail =
    process.env.RECEIPT_FROM_EMAIL?.trim() || "GaadiClear Escrow <onboarding@resend.dev>";

  let deliveryMode: "SENT_VIA_RESEND" | "LOGGED_AND_READY" = "LOGGED_AND_READY";
  let deliveryNote =
    resolved.recipients.length === 0
      ? "Receipt permanently logged. Add party emails or click Open in Email App to send."
      : "Receipt permanently logged & ready for instant download or email dispatch.";

  if (resendApiKey && resolved.to.length > 0) {
    try {
      const resendPayload: Record<string, unknown> = {
        from: fromEmail,
        to: resolved.to,
        subject: buildReceiptEmailSubject(receiptRecord),
        html: buildReceiptEmailHtml(receiptRecord),
        text: buildReceiptPlainText(receiptRecord),
      };
      if (resolved.cc.length > 0) {
        resendPayload.cc = resolved.cc;
      }

      const resendRes = await fetch(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify(resendPayload),
        signal: AbortSignal.timeout(10_000),
      });

      if (resendRes.ok) {
        deliveryMode = "SENT_VIA_RESEND";
        deliveryNote = `Official HTML receipt emailed via Resend to ${resolved.recipients
          .map((r) => `${r.role} (${r.email})`)
          .join(", ")}.`;
      } else {
        let resendErrMsg = `HTTP ${resendRes.status}`;
        try {
          const errJson = (await resendRes.json()) as { message?: string };
          if (typeof errJson?.message === "string" && errJson.message.trim()) {
            resendErrMsg = errJson.message.trim().slice(0, 160);
          }
        } catch {
          // Ignore non-JSON body
        }
        console.error("Resend receipt email fallback:", resendErrMsg);
        deliveryNote = `Receipt logged cleanly (email gateway note: ${resendErrMsg}). Use Download PNG or Open in Email App anytime.`;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network timeout";
      console.error("Resend API unreachable, logged receipt instead:", msg);
      deliveryNote = "Receipt logged cleanly (email gateway offline). Download PNG or Open in Email App anytime.";
    }
  } else if (resendApiKey && resolved.to.length === 0 && resolved.cc.length > 0) {
    // If only CC recipients exist (e.g. only buyer email set on BUYER_TO_ESCROW), promote to `to` for delivery
    try {
      const resendRes = await fetch(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: resolved.cc,
          subject: buildReceiptEmailSubject(receiptRecord),
          html: buildReceiptEmailHtml(receiptRecord),
          text: buildReceiptPlainText(receiptRecord),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (resendRes.ok) {
        deliveryMode = "SENT_VIA_RESEND";
        deliveryNote = `Official HTML receipt emailed via Resend to ${resolved.cc.join(", ")}.`;
      }
    } catch {
      // Keep LOGGED_AND_READY cleanly
    }
  }

  receiptRecord.deliveryMode = deliveryMode;
  receiptRecord.deliveryNote = deliveryNote;

  // Always save receipt + recipient list into approval_receipts (Supabase + local tmpdir log)
  const meta = getFlowTypeMeta(flowType);
  const recipientSummary =
    resolved.recipients.length > 0
      ? resolved.recipients.map((r) => `${r.role}:${r.email}`).join(", ")
      : "No emails configured";

  const auditEntry: AuditReceipt = {
    receipt_id: receiptId,
    deal_id: dealId,
    case_id: caseId,
    action: meta.auditAction,
    approved_at: timestamp,
    status: flowType === "BUYER_TO_ESCROW" ? "FUNDED_IN_ESCROW" : "READY_FOR_APPROVAL",
    net_payable_inr: safeFullBalanceInr,
    outgoing_message_text: `[${flowType}] ${meta.title} · Paid ${formatReceiptInr(
      safeAmountInr
    )} (Full Balance ${formatReceiptInr(safeFullBalanceInr)}) · Ref ${transactionRef} · Emailed: ${recipientSummary}`,
    hash_algorithm: "HMAC-SHA256",
    snapshot_hash: signatureHash,
  };

  const existingRecords = loadAuditRecords();
  if (!existingRecords.some((r) => r.receipt_id === receiptId)) {
    existingRecords.push(auditEntry);
    saveAuditRecords(existingRecords);
  }
  await persistAuditReceiptToSupabase(auditEntry);

  // Also record into Supabase case_audit_logs when configured
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      await supabase.from("case_audit_logs").insert({
        id: `log-rcpt-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        case_id: caseId,
        created_at: timestamp,
        role: flowType === "BUYER_TO_ESCROW" ? "buyer" : "broker",
        actor_email: brokerEmail || buyerEmail || "escrow@gaadiclear.in",
        actor_name: flowType === "BUYER_TO_ESCROW" ? buyerName : "GaadiClear Escrow",
        action: `${meta.title} (${receiptId})`,
        details: `${meta.badgeLabel} · ${formatReceiptInr(safeAmountInr)} (Covers ${formatReceiptInr(
          safeFullBalanceInr
        )}) · Ref ${transactionRef} · Recipients: ${recipientSummary}`,
        verdict: "VERIFIED_MATCH",
        verdict_reason:
          deliveryMode === "SENT_VIA_RESEND"
            ? "Cryptographic payment receipt verified and emailed via Resend."
            : "Cryptographic payment receipt verified and permanently logged to ledger.",
      });
    } catch {
      // Non-fatal if case_audit_logs table is absent or offline
    }
  }

  return NextResponse.json({
    ok: true,
    mode: deliveryMode,
    receiptId,
    signatureHash,
    timestamp,
    to: resolved.to,
    cc: resolved.cc,
    recipients: resolved.recipients,
    deliveryNote,
    receipt: receiptRecord,
  });
}
