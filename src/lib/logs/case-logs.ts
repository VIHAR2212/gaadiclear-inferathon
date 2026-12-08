import { ActiveDealRole } from "@/lib/cases/custom-cases";

export type CaseLogRole = ActiveDealRole;
export type CaseLogActorRoleBadge = "BROKER" | "BUYER" | "SELLER";
export type CaseLogVerdict = "VERIFIED_MATCH" | "FRAUD_ALERT" | "DEAL_MISMATCH";

export interface CaseAuditLogEntry {
  id: string;
  caseId: string;
  createdAt: string;
  role: CaseLogRole;
  actorRole?: CaseLogActorRoleBadge;
  actorEmail: string;
  actorName: string;
  shareCode?: string;
  action: string;
  details: string;
  verdict: CaseLogVerdict;
  verdictReason: string;
}

export interface CreateCaseLogInput {
  caseId: string;
  role: CaseLogRole;
  actorRole?: CaseLogActorRoleBadge;
  actorEmail?: string;
  actorName?: string;
  shareCode?: string;
  action: string;
  details: string;
  verdict?: CaseLogVerdict;
  verdictReason?: string;
  // Optional structured signals for deterministic verdict evaluation
  guardrailBlocked?: boolean;
  chassisMismatch?: boolean;
  falseLoanClosureClaim?: boolean;
  dealTermsChanged?: boolean;
  thirdPartyUpiMismatch?: boolean;
}

export function toActorRoleBadge(role: CaseLogRole): CaseLogActorRoleBadge {
  if (role === "buyer") return "BUYER";
  if (role === "seller") return "SELLER";
  return "BROKER";
}

export function buildParticipantJoinedLogInput(params: {
  caseId: string;
  role: CaseLogRole;
  actorName: string;
  actorEmail: string;
  shareCode: string;
}): CreateCaseLogInput {
  const roleLabel = getRoleDisplayLabel(params.role);
  const cleanName = params.actorName.trim() || roleLabel;
  const cleanEmail = params.actorEmail.trim().toLowerCase() || "participant@gaadiclear.in";
  const cleanCode = params.shareCode.trim().toUpperCase();
  return {
    caseId: params.caseId,
    role: params.role,
    actorRole: toActorRoleBadge(params.role),
    actorName: cleanName,
    actorEmail: cleanEmail,
    shareCode: cleanCode,
    action: `Participant Joined as ${roleLabel}`,
    details: `${cleanName} (${cleanEmail}) joined Deal Room ${cleanCode} as ${roleLabel}.`,
    verdict: "VERIFIED_MATCH",
    verdictReason: `Authenticated ${roleLabel} identity verified via 10-character Share Code ${cleanCode}.`,
  };
}

export const CASE_LOGS_STORAGE_KEY = "gaadiclear.caseAuditLogs.v1";

export function formatIstTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "04 Dec 2026, 12:00 PM IST";
  }
  try {
    const formatted = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
    return `${formatted.replace(/\bam\b/i, "AM").replace(/\bpm\b/i, "PM")} IST`;
  } catch {
    return `${date.toISOString().slice(0, 16).replace("T", " ")} IST`;
  }
}

export function getVerdictBadgeMeta(verdict: CaseLogVerdict): {
  label: string;
  tone: "emerald" | "rose" | "amber";
} {
  switch (verdict) {
    case "VERIFIED_MATCH":
      return { label: "Matches Deal · Verified", tone: "emerald" };
    case "FRAUD_ALERT":
      return { label: "Fraud / False Document Alert", tone: "rose" };
    case "DEAL_MISMATCH":
      return { label: "Deal Mismatch · Review Needed", tone: "amber" };
  }
}

export function getRoleDisplayLabel(role: CaseLogRole): string {
  switch (role) {
    case "broker":
      return "Broker";
    case "buyer":
      return "Buyer";
    case "seller":
      return "Seller";
  }
}

/**
 * Deterministic fraud & deal-match classifier for every append-only case log entry.
 */
export function evaluateCaseLogVerdict(input: CreateCaseLogInput): {
  verdict: CaseLogVerdict;
  verdictReason: string;
} {
  const combined = `${input.action} ${input.details}`.toLowerCase();

  // 1. Red: Fraud / False Document Alert (cannot be overridden by caller-supplied VERIFIED_MATCH)
  if (
    input.guardrailBlocked ||
    input.chassisMismatch ||
    input.falseLoanClosureClaim ||
    /\b(fraud|spoofing\s+blocked|fake|forged|tampered|chassis\s+mismatch|vehicle\s+mismatch|wrong\s+document\s+type|unverified\s+vehicle|security\s+block|malicious\s+active\s+script|prompt[\s-]*injection|expired\s+document|blocked\s+by\s+qwen3guard|threat|abusive|loan\s+closed\s+without\s+noc|false\s+claim)\b/i.test(
      combined
    )
  ) {
    return {
      verdict: "FRAUD_ALERT",
      verdictReason:
        input.verdictReason ||
        (input.guardrailBlocked
          ? "Flagged by Qwen/Qwen3Guard-Gen-4B safety & anti-fraud guardrail."
          : input.chassisMismatch
          ? "Uploaded document chassis/registration conflicts with official Vahan Car Kundli."
          : "Claim or uploaded document failed GaadiClear anti-spoofing & RTO verification."),
    };
  }

  // 2. Amber: Deal Mismatch · Review Needed (cannot be downgraded to VERIFIED_MATCH)
  if (
    input.dealTermsChanged ||
    input.thirdPartyUpiMismatch ||
    /\b(price\s+changed|token\s+changed|terms\s+updated|blurry|third-party\s+upi|split\s+unclear|permission\s+changed|mismatch)\b/i.test(
      combined
    )
  ) {
    return {
      verdict: "DEAL_MISMATCH",
      verdictReason: input.dealTermsChanged
        ? "Deal price, token, or fine split was modified away from original terms — all parties should review."
        : "Details require manual confirmation against the agreed deal terms.",
    };
  }

  // Allow caller to escalate severity explicitly, never to downgrade an alert
  if (
    (input.verdict === "FRAUD_ALERT" || input.verdict === "DEAL_MISMATCH") &&
    input.verdictReason
  ) {
    return { verdict: input.verdict, verdictReason: input.verdictReason };
  }

  // 3. Green: Matches Deal · Verified
  return {
    verdict: "VERIFIED_MATCH",
    verdictReason:
      input.verdictReason ||
      "Action and extracted fields match official Vahan Car Kundli & deal records.",
  };
}

/**
 * Realistic, pre-seeded immutable audit logs for built-in Demo Cases 1–5.
 */
const SEEDED_CASE_LOGS: Record<string, CaseAuditLogEntry[]> = {
  "case-1": [
    {
      id: "seed-c1-1",
      caseId: "case-1",
      createdAt: "2026-12-03T06:15:00.000Z",
      role: "seller",
      actorEmail: "rohan.deshmukh@gaadiclear.in",
      actorName: "Rohan Deshmukh",
      action: "Uploaded RC Smart Card Photo & HDFC Bank Form 35 NOC (PDF)",
      details: "MH12AB4589 · Chassis …94821 · HDFC Loan A/C 9928174 CLOSED verified via LightOnOCR.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Registration, chassis ending 94821, and Form 35 NOC match Pune RTO Vahan record.",
    },
    {
      id: "seed-c1-2",
      caseId: "case-1",
      createdAt: "2026-12-03T06:28:00.000Z",
      role: "seller",
      actorEmail: "rohan.deshmukh@gaadiclear.in",
      actorName: "Rohan Deshmukh",
      action: "Uploaded Vehicle Insurance Policy (PDF) & PUC Certificate (PDF)",
      details: "Comprehensive Insurance valid till 14 Nov 2027 · BS-VI PUC emission check clear till 22 May 2027.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Active motor policy and PUC expiry dates match official Vahan Car Kundli.",
    },
    {
      id: "seed-c1-3",
      caseId: "case-1",
      createdAt: "2026-12-03T06:42:00.000Z",
      role: "buyer",
      actorEmail: "aditya.joshi@gaadiclear.in",
      actorName: "Aditya Joshi",
      action: "Uploaded GPay Token Receipt (₹50,000)",
      details: "UTR 633489102944 to GaadiClear Escrow · Agreed Price ₹4,85,000 · Net Payable ₹4,35,000.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Verified Buyer UPI sender matches deal party and escrow calculation.",
    },
  ],
  "case-2": [
    {
      id: "seed-c2-1",
      caseId: "case-2",
      createdAt: "2026-12-03T07:05:00.000Z",
      role: "seller",
      actorEmail: "santosh.shinde@gaadiclear.in",
      actorName: "Santosh Shinde",
      action: "Uploaded Marathi Voice Note & Handwritten Bech-Nama Slip",
      details: "MH14JK7721 Honda City 2021 · Price ₹6,20,000 · Token ₹40,000 · Seller bears ₹2,000 challan.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Voice transcript and handwritten slip align with Pimpri-Chinchwad RTO record.",
    },
    {
      id: "seed-c2-2",
      caseId: "case-2",
      createdAt: "2026-12-03T07:18:00.000Z",
      role: "broker",
      actorEmail: "broker.pune@gaadiclear.in",
      actorName: "GaadiClear Desk",
      action: "Parivahan e-Challan Reconciled (-₹2,000)",
      details: "1 unpaid overspeeding e-Challan deducted from Seller payout · Net payable adjusted to ₹5,78,000.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Matches Parivahan e-Challan PDF and Seller voice confirmation.",
    },
  ],
  "case-3": [
    {
      id: "seed-c3-1",
      caseId: "case-3",
      createdAt: "2026-12-03T08:10:00.000Z",
      role: "buyer",
      actorEmail: "ramesh.kulkarni@gaadiclear.in",
      actorName: "Ramesh Kulkarni",
      action: "Uploaded UPI Screenshot from Third-Party Account",
      details: "₹25,000 paid by 'Suresh Enterprises' (not Buyer Ramesh Kulkarni) + blurry ₹3,500 challan split note.",
      verdict: "DEAL_MISMATCH",
      verdictReason: "Unmatched third-party UPI sender and unclear 50-50 fine split require confirmation before escrow release.",
    },
  ],
  "case-4": [
    {
      id: "seed-c4-1",
      caseId: "case-4",
      createdAt: "2026-12-03T09:00:00.000Z",
      role: "broker",
      actorEmail: "broker.mumbai@gaadiclear.in",
      actorName: "GaadiClear Desk",
      action: "Fetched Official Vahan RC Record (MH02EX9012)",
      details: "Tata Nexon XZ+ 2022 · Active ICICI Bank Ltd Hypothecation found on Mumbai West (Andheri) RTO.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Official Vahan Car Kundli retrieved and locked as Rule 61 baseline.",
    },
    {
      id: "seed-c4-2",
      caseId: "case-4",
      createdAt: "2026-12-03T09:14:00.000Z",
      role: "seller",
      actorEmail: "vivek.nair@gaadiclear.in",
      actorName: "Vivek Nair",
      action: "Uploaded Voice Note Claiming 'ICICI Loan Closed' Without Form 35 NOC",
      details: "Seller verbally claimed loan is closed and offered to send NOC next week while Vahan shows ACTIVE ICICI Bank loan.",
      verdict: "FRAUD_ALERT",
      verdictReason: "Contradicts Vahan Active Hypothecation — Form 35 Bank NOC missing; payout hard-locked by RTO Rule 61.",
    },
  ],
  "case-5": [
    {
      id: "seed-c5-1",
      caseId: "case-5",
      createdAt: "2026-12-03T10:02:00.000Z",
      role: "broker",
      actorEmail: "broker.mumbai@gaadiclear.in",
      actorName: "GaadiClear Desk",
      action: "Verified Active ICICI Loan Hold on MH02EX9012",
      details: "Escrow remains protected pending verified Bank Form 35 NOC.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Aligned with official Mumbai West RTO Vahan hypothecation record.",
    },
    {
      id: "seed-c5-2",
      caseId: "case-5",
      createdAt: "2026-12-03T10:15:00.000Z",
      role: "buyer",
      actorEmail: "rohit.sharma@gaadiclear.in",
      actorName: "Rohit Sharma",
      action: "WhatsApp Draft Blocked by Qwen/Qwen3Guard-Gen-4B",
      details: "Abusive/threatening buyer message ('fraud dhokhebaaz police FIR') intercepted and safely rewritten.",
      verdict: "FRAUD_ALERT",
      verdictReason: "Flagged by Qwen/Qwen3Guard-Gen-4B outgoing safety guardrail; original threat blocked from delivery.",
    },
  ],
};

export function getSeededCaseLogs(caseId: string): CaseAuditLogEntry[] {
  const seeded = SEEDED_CASE_LOGS[caseId];
  return seeded ? seeded.map((item) => ({ ...item })) : [];
}

export function loadLocalCaseLogs(caseId: string): CaseAuditLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CASE_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, CaseAuditLogEntry[]>;
    const list = parsed?.[caseId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function appendLocalCaseLog(entry: CaseAuditLogEntry): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(CASE_LOGS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, CaseAuditLogEntry[]>) : {};
    const store: Record<string, CaseAuditLogEntry[]> =
      parsed && typeof parsed === "object" ? { ...parsed } : {};
    const existing = Array.isArray(store[entry.caseId]) ? store[entry.caseId] : [];
    if (!existing.some((item) => item.id === entry.id)) {
      store[entry.caseId] = [...existing, entry];
      window.localStorage.setItem(CASE_LOGS_STORAGE_KEY, JSON.stringify(store));
    }
  } catch {
    // Ignore storage errors safely
  }
}

export function mergeAndSortCaseLogs(
  ...groups: readonly (readonly CaseAuditLogEntry[])[]
): CaseAuditLogEntry[] {
  const byId = new Map<string, CaseAuditLogEntry>();
  for (const group of groups) {
    for (const item of group) {
      if (item && item.id && !byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
