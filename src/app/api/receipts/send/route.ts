import { NextRequest, NextResponse } from "next/server";
import {
  buildReceiptEmailHtml,
  buildReceiptEmailSubject,
  buildReceiptPlainText,
  formatReceiptInr,
  getFlowTypeMeta,
  normalizeReceiptEmail,
} from "@/lib/receipts/email-receipts";
import { resolveRequestActor } from "@/lib/db/supabase";
import { persistContextState, resolveDealContext } from "@/lib/security/trusted-deal";
import { toOfficialReceiptRecord, verifyReceiptToken } from "@/lib/receipts/server-receipts";
import { recordCaseAuditLogServer } from "@/lib/logs/server-case-logs";
import { rateLimitOrNull } from "@/lib/security/rate-limit";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";

const globalForReceiptDispatch = globalThis as typeof globalThis & {
  __gaadiClearDispatchedReceipts?: Set<string>;
};
function dispatchedReceipts(): Set<string> {
  if (!globalForReceiptDispatch.__gaadiClearDispatchedReceipts) {
    globalForReceiptDispatch.__gaadiClearDispatchedReceipts = new Set();
  }
  return globalForReceiptDispatch.__gaadiClearDispatchedReceipts;
}

/**
 * Dispatches an official receipt that the server itself composed and signed in
 * /api/approve or /api/escrow/verify. Amounts, names, ids and the signature hash all come
 * from the signed token. Recipients:
 *   - custom deals: only the party emails stored on the deal record,
 *   - built-in demo cases: caller-provided emails (demo only), rate-limited, once per receipt.
 */
export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "receipts-send", 10, 10 * 60_000);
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

  const core = verifyReceiptToken(body?.receiptToken);
  if (!core) {
    return NextResponse.json(
      { ok: false, error: "A server-issued receiptToken is required to send a receipt." },
      { status: 400 }
    );
  }

  const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
  if (actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Valid authentication token required." },
      { status: 401 }
    );
  }
  const resolved = await resolveDealContext(req, {
    caseId: core.caseId,
    actor,
    clientCustomCase: body?.customCase,
  });
  if (!resolved.ok) {
    return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
  }
  const ctx = resolved.ctx;
  if (ctx.scope !== core.scope) {
    return NextResponse.json(
      { ok: false, error: "This receipt does not belong to your deal session." },
      { status: 403 }
    );
  }

  const emails = ctx.isCustom
    ? {
        sellerEmail: normalizeReceiptEmail(ctx.record?.sellerEmail),
        buyerEmail: normalizeReceiptEmail(ctx.record?.buyerEmail),
        brokerEmail: normalizeReceiptEmail(ctx.record?.brokerEmail || ctx.record?.userEmail),
      }
    : {
        sellerEmail: normalizeReceiptEmail(typeof body?.sellerEmail === "string" ? body.sellerEmail : ""),
        buyerEmail: normalizeReceiptEmail(typeof body?.buyerEmail === "string" ? body.buyerEmail : ""),
        brokerEmail: normalizeReceiptEmail(typeof body?.brokerEmail === "string" ? body.brokerEmail : ""),
      };

  let receipt = toOfficialReceiptRecord(core, emails, { mode: "LOGGED_AND_READY" });
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || "";
  const fromEmail =
    process.env.RECEIPT_FROM_EMAIL?.trim() || "GaadiClear Escrow <onboarding@resend.dev>";
  const to = receipt.to.length > 0 ? receipt.to : receipt.cc;
  const cc = receipt.to.length > 0 ? receipt.cc : [];
  const alreadyDispatched = dispatchedReceipts().has(core.receiptId);

  let deliveryMode: "SENT_VIA_RESEND" | "LOGGED_AND_READY" = "LOGGED_AND_READY";
  let deliveryNote =
    receipt.recipients.length === 0
      ? "Receipt logged. Add party emails or click Open in Email App to send."
      : alreadyDispatched
      ? "Receipt was already emailed. Download it or open it in your email app anytime."
      : "Receipt logged & ready for download or email dispatch.";

  if (resendApiKey && to.length > 0 && !alreadyDispatched) {
    try {
      const resendRes = await fetch(RESEND_EMAILS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to,
          ...(cc.length > 0 ? { cc } : {}),
          subject: buildReceiptEmailSubject(receipt),
          html: buildReceiptEmailHtml(receipt),
          text: buildReceiptPlainText(receipt),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (resendRes.ok) {
        dispatchedReceipts().add(core.receiptId);
        deliveryMode = "SENT_VIA_RESEND";
        deliveryNote = `Official receipt emailed via Resend to ${receipt.recipients
          .map((r) => `${r.role} (${r.email})`)
          .join(", ")}.`;
      } else {
        console.error("Resend receipt email failed:", resendRes.status);
        deliveryNote = `Receipt logged (email gateway returned HTTP ${resendRes.status}). Use Download or Open in Email App.`;
      }
    } catch {
      deliveryNote = "Receipt logged (email gateway offline). Download or Open in Email App anytime.";
    }
  }

  receipt = { ...receipt, deliveryMode, deliveryNote };
  await persistContextState(ctx, { caseReceipts: [receipt] });

  const meta = getFlowTypeMeta(core.flowType);
  await recordCaseAuditLogServer(
    {
      caseId: core.caseId,
      role: core.flowType === "BUYER_TO_ESCROW" ? "buyer" : "broker",
      actorEmail: "escrow@gaadiclear.in",
      actorName: "GaadiClear Escrow",
      action: `${meta.title} (${core.receiptId})`,
      details: `${meta.badgeLabel} · ${formatReceiptInr(core.amountInr)} · Ref ${core.transactionRef}`,
      verdict: "VERIFIED_MATCH",
      verdictReason:
        deliveryMode === "SENT_VIA_RESEND"
          ? "Server-issued payment receipt emailed via Resend."
          : "Server-issued payment receipt logged to the deal ledger.",
    },
    { sandboxId: ctx.isCustom ? null : ctx.sandboxId }
  );

  return NextResponse.json({
    ok: true,
    mode: deliveryMode,
    receiptId: receipt.receiptId,
    signatureHash: receipt.signatureHash,
    timestamp: receipt.timestamp,
    to: receipt.to,
    cc: receipt.cc,
    recipients: receipt.recipients,
    deliveryNote,
    receipt,
  });
}
