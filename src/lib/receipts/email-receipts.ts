export type PaymentReceiptFlowType =
  | "BUYER_TO_ESCROW"
  | "ESCROW_TO_SELLER"
  | "DIRECT_PAYMENT";

export type ReceiptPartyRole = "Seller" | "Buyer" | "Broker";

export interface ReceiptRecipient {
  role: ReceiptPartyRole;
  email: string;
  bucket: "to" | "cc";
}

export interface PartyEmailsInput {
  sellerEmail?: string | null;
  buyerEmail?: string | null;
  brokerEmail?: string | null;
}

export interface ResolvedReceiptRecipients {
  to: string[];
  cc: string[];
  recipients: ReceiptRecipient[];
}

export interface OfficialReceiptRecord {
  receiptId: string;
  caseId: string;
  dealId: string;
  regNumber: string;
  carModel: string;
  chassisLast5?: string;
  shareCode?: string;
  flowType: PaymentReceiptFlowType;
  amountInr: number;
  fullDealBalanceInr: number;
  agreedPriceInr?: number;
  tokenPaidInr?: number;
  challanFinesInr?: number;
  transactionRef: string;
  orderId?: string;
  sellerName: string;
  buyerName: string;
  brokerName?: string;
  sellerEmail?: string;
  buyerEmail?: string;
  brokerEmail?: string;
  dealSold?: boolean;
  recipients: ReceiptRecipient[];
  to: string[];
  cc: string[];
  signatureHash: string;
  timestamp: string;
  deliveryMode: "SENT_VIA_RESEND" | "LOGGED_AND_READY";
  deliveryNote?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const OFFICIAL_RECEIPTS_STORAGE_KEY = "gaadiclear.officialReceipts.v1";
export const CASE_PARTY_EMAILS_STORAGE_KEY = "gaadiclear.casePartyEmails.v1";

export function normalizeReceiptEmail(raw?: string | null): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().toLowerCase().slice(0, 160);
  return EMAIL_REGEX.test(cleaned) ? cleaned : "";
}

export function escapeHtml(input: string): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatReceiptInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${safe.toLocaleString("en-IN")}`;
}

export function getFlowTypeMeta(flowType: PaymentReceiptFlowType): {
  badgeLabel: string;
  title: string;
  subtitle: string;
  accentHex: string;
  auditAction: "ESCROW_FUNDED" | "RELEASE_ESCROW";
} {
  switch (flowType) {
    case "BUYER_TO_ESCROW":
      return {
        badgeLabel: "Buyer → Escrow",
        title: "Escrow Hold Confirmation Receipt",
        subtitle: "Buyer funds verified & locked in GaadiClear Escrow",
        accentHex: "#F59E0B",
        auditAction: "ESCROW_FUNDED",
      };
    case "ESCROW_TO_SELLER":
      return {
        badgeLabel: "Escrow → Seller",
        title: "Escrow Payout Release Receipt",
        subtitle: "All RTO & Form 35 NOC checks clear · Escrow released to Seller",
        accentHex: "#10B981",
        auditAction: "RELEASE_ESCROW",
      };
    case "DIRECT_PAYMENT":
      return {
        badgeLabel: "Direct Payment",
        title: "Direct Deal Settlement Receipt",
        subtitle: "RTO-verified direct settlement confirmed across deal parties",
        accentHex: "#EA580C",
        auditAction: "RELEASE_ESCROW",
      };
  }
}

/**
 * Resolves and deduplicates email recipients strictly according to payment flow:
 * - BUYER_TO_ESCROW: To Seller & Broker, CC Buyer
 * - ESCROW_TO_SELLER: To Seller, CC Buyer & Broker
 * - DIRECT_PAYMENT: To Seller, Buyer & Broker
 */
export function resolveReceiptRecipients(
  flowType: PaymentReceiptFlowType,
  emails: PartyEmailsInput
): ResolvedReceiptRecipients {
  const sellerEmail = normalizeReceiptEmail(emails.sellerEmail);
  const buyerEmail = normalizeReceiptEmail(emails.buyerEmail);
  const brokerEmail = normalizeReceiptEmail(emails.brokerEmail);

  const candidates: Array<{ role: ReceiptPartyRole; email: string; bucket: "to" | "cc" }> = [];

  if (flowType === "BUYER_TO_ESCROW") {
    if (sellerEmail) candidates.push({ role: "Seller", email: sellerEmail, bucket: "to" });
    if (brokerEmail) candidates.push({ role: "Broker", email: brokerEmail, bucket: "to" });
    if (buyerEmail) candidates.push({ role: "Buyer", email: buyerEmail, bucket: "cc" });
  } else if (flowType === "ESCROW_TO_SELLER") {
    if (sellerEmail) candidates.push({ role: "Seller", email: sellerEmail, bucket: "to" });
    if (buyerEmail) candidates.push({ role: "Buyer", email: buyerEmail, bucket: "cc" });
    if (brokerEmail) candidates.push({ role: "Broker", email: brokerEmail, bucket: "cc" });
  } else {
    // DIRECT_PAYMENT -> all parties on primary To line
    if (sellerEmail) candidates.push({ role: "Seller", email: sellerEmail, bucket: "to" });
    if (buyerEmail) candidates.push({ role: "Buyer", email: buyerEmail, bucket: "to" });
    if (brokerEmail) candidates.push({ role: "Broker", email: brokerEmail, bucket: "to" });
  }

  // Deduplicate emails case-insensitively while prioritizing "to" over "cc"
  const seenEmails = new Set<string>();
  const recipients: ReceiptRecipient[] = [];
  const to: string[] = [];
  const cc: string[] = [];

  for (const item of candidates.filter((c) => c.bucket === "to")) {
    if (seenEmails.has(item.email)) continue;
    seenEmails.add(item.email);
    recipients.push(item);
    to.push(item.email);
  }

  for (const item of candidates.filter((c) => c.bucket === "cc")) {
    if (seenEmails.has(item.email)) continue;
    seenEmails.add(item.email);
    recipients.push(item);
    cc.push(item.email);
  }

  return { to, cc, recipients };
}

export function buildReceiptEmailSubject(receipt: OfficialReceiptRecord): string {
  const meta = getFlowTypeMeta(receipt.flowType);
  return `[GaadiClear] ${meta.badgeLabel} Receipt · ${receipt.regNumber} · ${formatReceiptInr(
    receipt.amountInr
  )} (${receipt.receiptId})`;
}

export function buildReceiptPlainText(receipt: OfficialReceiptRecord): string {
  const meta = getFlowTypeMeta(receipt.flowType);
  const recipientLine =
    receipt.recipients.length > 0
      ? receipt.recipients.map((r) => `${r.role} (${r.email})`).join(", ")
      : "No party emails configured yet";

  const lines = [
    `GAADICLEAR OFFICIAL PAYMENT RECEIPT`,
    `===================================`,
    `Flow: ${meta.title} (${meta.badgeLabel})`,
    `Receipt ID: ${receipt.receiptId}`,
    `Deal ID: ${receipt.dealId}`,
    `Timestamp: ${receipt.timestamp}`,
    ``,
    `VEHICLE DETAILS`,
    `Registration: ${receipt.regNumber}`,
    `Model: ${receipt.carModel}`,
    ...(receipt.chassisLast5 ? [`Chassis (Last 5): ...${receipt.chassisLast5}`] : []),
    ``,
    `PAYMENT SUMMARY`,
    `Amount Transacted: ${formatReceiptInr(receipt.amountInr)}`,
    `Full Deal Balance Covered: ${formatReceiptInr(receipt.fullDealBalanceInr)}`,
    `Transaction Ref: ${receipt.transactionRef}`,
    ``,
    `DEAL PARTIES`,
    `Seller: ${receipt.sellerName}${receipt.sellerEmail ? ` <${receipt.sellerEmail}>` : ""}`,
    `Buyer: ${receipt.buyerName}${receipt.buyerEmail ? ` <${receipt.buyerEmail}>` : ""}`,
    ...(receipt.brokerEmail ? [`Broker: ${receipt.brokerEmail}`] : []),
    `Recipients: ${recipientLine}`,
    ``,
    `CRYPTOGRAPHIC PROOF`,
    `HMAC-SHA256: ${receipt.signatureHash}`,
    `Verified via Vahan Car Kundli · RTO Rule 61 Protected · GaadiClear Escrow`,
  ];

  return lines.join("\n");
}

export function buildReceiptEmailHtml(receipt: OfficialReceiptRecord): string {
  const meta = getFlowTypeMeta(receipt.flowType);
  const safeReceiptId = escapeHtml(receipt.receiptId);
  const safeDealId = escapeHtml(receipt.dealId);
  const safeReg = escapeHtml(receipt.regNumber);
  const safeModel = escapeHtml(receipt.carModel);
  const safeChassis = receipt.chassisLast5 ? escapeHtml(receipt.chassisLast5) : "";
  const safeTxRef = escapeHtml(receipt.transactionRef);
  const safeSeller = escapeHtml(receipt.sellerName);
  const safeBuyer = escapeHtml(receipt.buyerName);
  const safeTimestamp = escapeHtml(receipt.timestamp);
  const safeSig = escapeHtml(receipt.signatureHash);
  const safeAmount = escapeHtml(formatReceiptInr(receipt.amountInr));
  const safeFullBalance = escapeHtml(formatReceiptInr(receipt.fullDealBalanceInr));
  const recipientsHtml =
    receipt.recipients.length > 0
      ? receipt.recipients
          .map(
            (r) =>
              `<span style="display:inline-block;margin:2px 6px 2px 0;padding:3px 8px;border-radius:6px;background:#1c1c1e;border:1px solid #2e2e32;color:#e5e7eb;font-size:12px;">${escapeHtml(
                r.role
              )}: ${escapeHtml(r.email)}</span>`
          )
          .join("")
      : `<span style="color:#9ca3af;font-size:12px;">Logged to GaadiClear Ledger</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(buildReceiptEmailSubject(receipt))}</title></head>
<body style="margin:0;padding:24px;background:#000000;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#121212;border:1px solid #262626;border-radius:16px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #262626;background:#0a0a0a;">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:${meta.accentHex};font-weight:700;">
        GaadiClear Official Receipt · ${escapeHtml(meta.badgeLabel)}
      </div>
      <h1 style="margin:6px 0 4px;font-size:20px;color:#ffffff;">${escapeHtml(meta.title)}</h1>
      <p style="margin:0;font-size:13px;color:#a3a3a3;">${escapeHtml(meta.subtitle)}</p>
    </div>
    <div style="padding:22px 24px;">
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:8px 0;color:#9ca3af;">Receipt ID</td><td style="padding:8px 0;text-align:right;font-family:monospace;color:#ffffff;font-weight:600;">${safeReceiptId}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Deal ID</td><td style="padding:8px 0;text-align:right;font-family:monospace;color:#e5e5e5;border-top:1px solid #1f1f1f;">${safeDealId}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Vehicle</td><td style="padding:8px 0;text-align:right;color:#ffffff;font-weight:600;border-top:1px solid #1f1f1f;">${safeReg} · ${safeModel}${safeChassis ? ` (Chassis …${safeChassis})` : ""}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Amount Transacted</td><td style="padding:8px 0;text-align:right;font-family:monospace;font-size:16px;font-weight:700;color:${meta.accentHex};border-top:1px solid #1f1f1f;">${safeAmount}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Full Deal Balance Covered</td><td style="padding:8px 0;text-align:right;font-family:monospace;color:#ffffff;font-weight:600;border-top:1px solid #1f1f1f;">${safeFullBalance}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Transaction Reference</td><td style="padding:8px 0;text-align:right;font-family:monospace;color:#e5e5e5;border-top:1px solid #1f1f1f;">${safeTxRef}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Seller / Buyer</td><td style="padding:8px 0;text-align:right;color:#e5e5e5;border-top:1px solid #1f1f1f;">${safeSeller} / ${safeBuyer}</td></tr>
        <tr><td style="padding:8px 0;color:#9ca3af;border-top:1px solid #1f1f1f;">Timestamp</td><td style="padding:8px 0;text-align:right;font-family:monospace;color:#d4d4d4;border-top:1px solid #1f1f1f;">${safeTimestamp}</td></tr>
      </table>
      <div style="margin-top:16px;padding-top:14px;border-top:1px solid #262626;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#9ca3af;margin-bottom:6px;">Notified Deal Parties</div>
        <div>${recipientsHtml}</div>
      </div>
      <div style="margin-top:16px;padding:12px;border-radius:10px;background:#09090b;border:1px solid #262626;">
        <div style="font-size:11px;color:#9ca3af;margin-bottom:4px;">Tamper-Evident HMAC-SHA256 Signature</div>
        <div style="font-family:monospace;font-size:11px;word-break:break-all;color:#34d399;">${safeSig}</div>
      </div>
    </div>
    <div style="padding:14px 24px;border-top:1px solid #262626;background:#0a0a0a;font-size:11px;color:#737373;text-align:center;">
      Verified via Vahan · Escrow Protected · GaadiClear India
    </div>
  </div>
</body>
</html>`;
}

export function buildReceiptMailtoUrl(receipt: OfficialReceiptRecord): string {
  const primaryTo = receipt.to.join(",");
  const params = new URLSearchParams();
  if (receipt.cc.length > 0) {
    params.set("cc", receipt.cc.join(","));
  }
  params.set("subject", buildReceiptEmailSubject(receipt));
  params.set("body", buildReceiptPlainText(receipt));
  return `mailto:${encodeURIComponent(primaryTo).replace(/%2C/gi, ",")}?${params.toString()}`;
}

export function loadOfficialReceiptsFromStorage(): Record<string, OfficialReceiptRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(OFFICIAL_RECEIPTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfficialReceiptRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveOfficialReceiptToStorage(receipt: OfficialReceiptRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadOfficialReceiptsFromStorage();
    existing[receipt.receiptId] = receipt;
    // Keep bounded to most recent 100 entries
    const entries = Object.entries(existing).slice(-100);
    window.localStorage.setItem(
      OFFICIAL_RECEIPTS_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCasePartyEmailsFromStorage(): Record<
  string,
  { sellerEmail: string; buyerEmail: string; brokerEmail: string }
> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CASE_PARTY_EMAILS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<
      string,
      { sellerEmail: string; buyerEmail: string; brokerEmail: string }
    >;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCasePartyEmailsToStorage(
  caseId: string,
  emails: { sellerEmail: string; buyerEmail: string; brokerEmail: string }
): void {
  if (typeof window === "undefined" || !caseId) return;
  try {
    const existing = loadCasePartyEmailsFromStorage();
    existing[caseId] = {
      sellerEmail: normalizeReceiptEmail(emails.sellerEmail),
      buyerEmail: normalizeReceiptEmail(emails.buyerEmail),
      brokerEmail: normalizeReceiptEmail(emails.brokerEmail),
    };
    window.localStorage.setItem(CASE_PARTY_EMAILS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors
  }
}
