import {
  DealAnalysisResult,
  DemoCasePreset,
  IncomingArtifact,
  PendingChallan,
  RuleEvaluation,
  SieTraceStep,
} from "@/types/deal";
import { enforceDealInvariants } from "@/lib/rules/rto-engine";
import {
  generateVahanCarKundli,
  normalizeIndianPlate,
  parseFlexibleIndianPlate,
} from "@/lib/rto/kundli";
import { SIE_MODELS } from "@/lib/sie/client";

export interface CasePartySummary {
  vehicleNumber: string;
  carName: string;
  sellerName: string;
  buyerName: string;
}

/**
 * Canonical display metadata for the 5 built-in demo cases on the All Cases Overview Grid.
 */
export const DEMO_CASE_PARTIES: Record<string, CasePartySummary> = {
  "case-1": {
    vehicleNumber: "MH12AB4589",
    carName: "Hyundai i20 Asta 2021",
    sellerName: "Rohan Deshmukh",
    buyerName: "Aditya Joshi",
  },
  "case-2": {
    vehicleNumber: "MH14JK7721",
    carName: "Honda City V MT Silver (2021)",
    sellerName: "Santosh Shinde",
    buyerName: "Pratik Kulkarni",
  },
  "case-3": {
    vehicleNumber: "MH01DR3310",
    carName: "Maruti Swift ZXI 2020",
    sellerName: "Imran Shaikh",
    buyerName: "Ramesh Kulkarni",
  },
  "case-4": {
    vehicleNumber: "MH02EX9012",
    carName: "Tata Nexon XZ+ 2022",
    sellerName: "Vivek Nair",
    buyerName: "Rohit Sharma",
  },
  "case-5": {
    vehicleNumber: "MH02EX9012",
    carName: "Tata Nexon XZ+ 2022",
    sellerName: "Vivek Nair",
    buyerName: "Rohit Sharma",
  },
};

export interface CustomCaseRecord {
  id: string;
  caseNumber: number;
  title: string;
  vehicleNumber: string;
  carName: string;
  sellerName: string;
  buyerName: string;
  agreedPriceInr: number;
  tokenPaidInr: number;
  sellerNote: string;
  createdAt: string;
}

export interface NewCustomCaseInput {
  vehicleNumber: string;
  carName: string;
  sellerName: string;
  buyerName: string;
  agreedPriceInr: number;
  tokenPaidInr: number;
  sellerNote?: string;
}

export const CUSTOM_CASES_STORAGE_KEY = "gaadiclear.customCases.v1";

const CUSTOM_CASE_ID_PATTERN = /^custom-[a-z0-9_-]{1,32}$/i;

function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function deterministicDigits(seed: string, length: number): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = (hash >>> 0).toString().padStart(length, "7");
  return unsigned.slice(0, length);
}

export function isCustomCaseId(caseId?: string | null): boolean {
  if (!caseId) return false;
  return CUSTOM_CASE_ID_PATTERN.test(caseId.trim());
}

/**
 * Safely validates and normalizes an untrusted custom case payload (from localStorage or API request).
 * Strictly rejects any ID that does not match `custom-*` so built-in Cases 1–5 can never be overridden.
 */
export function parseCustomCaseRecord(raw: unknown): CustomCaseRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  if (!isCustomCaseId(id)) return null;

  const caseNumber =
    typeof obj.caseNumber === "number" &&
    Number.isInteger(obj.caseNumber) &&
    obj.caseNumber >= 6 &&
    obj.caseNumber <= 9999
      ? obj.caseNumber
      : 6;

  const rawPlate = typeof obj.vehicleNumber === "string" ? obj.vehicleNumber : "";
  const parsedPlate = parseFlexibleIndianPlate(rawPlate);
  const vehicleNumber = parsedPlate.valid && parsedPlate.canonical
    ? parsedPlate.canonical
    : normalizeIndianPlate(rawPlate);
  if (vehicleNumber.length < 6 || vehicleNumber.length > 11) return null;

  const carName = sanitizeShortText(obj.carName, 90);
  const sellerName = sanitizeShortText(obj.sellerName, 80);
  const buyerName = sanitizeShortText(obj.buyerName, 80);
  if (!carName || !sellerName || !buyerName) return null;

  const agreedPriceInr = Number(obj.agreedPriceInr);
  const tokenPaidInr = Number(obj.tokenPaidInr ?? 0);
  if (
    !Number.isFinite(agreedPriceInr) ||
    agreedPriceInr < 1000 ||
    agreedPriceInr > 100_000_000
  ) {
    return null;
  }
  if (!Number.isFinite(tokenPaidInr) || tokenPaidInr < 0 || tokenPaidInr > agreedPriceInr) {
    return null;
  }

  const title = sanitizeShortText(obj.title, 70) || "Custom Escrow Deal";
  const sellerNote =
    typeof obj.sellerNote === "string" ? obj.sellerNote.trim().slice(0, 600) : "";
  const createdAt =
    typeof obj.createdAt === "string" && obj.createdAt.trim()
      ? obj.createdAt.trim().slice(0, 40)
      : new Date().toISOString();

  return {
    id,
    caseNumber,
    title,
    vehicleNumber,
    carName,
    sellerName,
    buyerName,
    agreedPriceInr: Math.round(agreedPriceInr),
    tokenPaidInr: Math.round(tokenPaidInr),
    sellerNote,
    createdAt,
  };
}

export function getNextCustomCaseNumber(existing: readonly CustomCaseRecord[]): number {
  let maxNum = 5;
  for (const item of existing) {
    if (item.caseNumber > maxNum) {
      maxNum = item.caseNumber;
    }
  }
  return maxNum + 1;
}

export function createCustomCaseRecord(
  input: NewCustomCaseInput,
  existing: readonly CustomCaseRecord[]
): CustomCaseRecord | null {
  const nextNumber = getNextCustomCaseNumber(existing);
  const candidate: CustomCaseRecord = {
    id: `custom-${nextNumber}`,
    caseNumber: nextNumber,
    title: "Custom Escrow Deal",
    vehicleNumber: input.vehicleNumber,
    carName: input.carName,
    sellerName: input.sellerName,
    buyerName: input.buyerName,
    agreedPriceInr: input.agreedPriceInr,
    tokenPaidInr: input.tokenPaidInr,
    sellerNote: input.sellerNote?.trim() || "",
    createdAt: new Date().toISOString(),
  };
  return parseCustomCaseRecord(candidate);
}

export function loadCustomCasesFromStorage(): CustomCaseRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_CASES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: CustomCaseRecord[] = [];
    const seen = new Set<string>();
    for (const entry of parsed) {
      const record = parseCustomCaseRecord(entry);
      if (record && !seen.has(record.id)) {
        seen.add(record.id);
        valid.push(record);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCustomCasesToStorage(cases: readonly CustomCaseRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOM_CASES_STORAGE_KEY, JSON.stringify(cases));
  } catch {
    // Ignore storage quota / private-browsing failures safely
  }
}

export function getCasePartySummary(
  preset: DemoCasePreset,
  customMap?: ReadonlyMap<string, CustomCaseRecord>
): CasePartySummary {
  const custom = customMap?.get(preset.id);
  if (custom) {
    return {
      vehicleNumber: custom.vehicleNumber,
      carName: custom.carName,
      sellerName: custom.sellerName,
      buyerName: custom.buyerName,
    };
  }
  const builtIn = DEMO_CASE_PARTIES[preset.id];
  if (builtIn) {
    return builtIn;
  }
  return {
    vehicleNumber: preset.expectedResult.vehicle_match.registration_number,
    carName: preset.expectedResult.vehicle_match.model_name,
    sellerName: "Registered Owner",
    buyerName: preset.expectedResult.extracted_records.upi_sender_name || "Buyer",
  };
}

/**
 * Builds a complete DemoCasePreset for a user-created custom case using the deterministic
 * Vahan Car Kundli lookup and the deterministic RTO rule engine so custom cases work across
 * /api/analyze, /api/upload, WhatsApp guardrails, Razorpay Test UPI, and /api/approve.
 */
export function buildCustomCasePreset(record: CustomCaseRecord): DemoCasePreset {
  const kundliRes = generateVahanCarKundli(record.vehicleNumber);
  const kundli = kundliRes.kundli;

  const regNo = kundli?.registrationNumber || normalizeIndianPlate(record.vehicleNumber);
  const chassisLast5 = deterministicDigits(`${regNo}#chassis`, 5);
  const utrCode = `UTR${deterministicDigits(`${regNo}#${record.tokenPaidInr}`, 9)}`;
  const rtoOffice = kundli?.rtoOffice || "Regional Transport Office";
  const loanActive = kundli ? kundli.loanActive : false;
  const financier = loanActive && kundli ? kundli.hypothecationBank : null;
  const challanCount = kundli ? kundli.pendingChallanCount : 0;
  const challanTotal = kundli ? kundli.pendingChallanAmountInr : 0;

  const pendingChallans: PendingChallan[] = [];
  if (challanCount > 0 && challanTotal > 0) {
    if (challanCount === 1) {
      pendingChallans.push({
        challan_no: `ECH-${regNo.slice(0, 4)}-${deterministicDigits(regNo, 4)}`,
        violation: "Overspeeding / Signal Jump (Parivahan e-Challan)",
        amount_inr: challanTotal,
        status: "UNPAID",
      });
    } else {
      const firstAmt = Math.round(challanTotal / 2);
      const secondAmt = challanTotal - firstAmt;
      pendingChallans.push(
        {
          challan_no: `ECH-${regNo.slice(0, 4)}-${deterministicDigits(`${regNo}#1`, 4)}`,
          violation: "No-Parking Zone Camera Fine",
          amount_inr: firstAmt,
          status: "UNPAID",
        },
        {
          challan_no: `ECH-${regNo.slice(0, 4)}-${deterministicDigits(`${regNo}#2`, 4)}`,
          violation: "Red Light Violation (CCTV)",
          amount_inr: secondAmt,
          status: "UNPAID",
        }
      );
    }
  }

  const artifacts: IncomingArtifact[] = [
    {
      id: `${record.id}-rc`,
      format: "photo_ocr",
      language: "en-IN",
      sender: "seller",
      label: `RC & Vahan Record (${regNo})`,
      rawContent: `REG NO: ${regNo} | MODEL: ${record.carName} | OWNER: ${record.sellerName} | CHASSIS: MA3EW${chassisLast5} | RTO: ${rtoOffice} | HYPOTHECATION: ${
        loanActive && financier ? `${financier} (ACTIVE)` : "NONE"
      } | PENDING CHALLANS: INR ${challanTotal.toLocaleString("en-IN")}`,
      sieModelUsed: SIE_MODELS.PHOTO_OCR,
    },
  ];

  if (record.tokenPaidInr > 0) {
    artifacts.push({
      id: `${record.id}-upi`,
      format: "upi_screenshot",
      language: "en-IN",
      sender: "buyer",
      label: `UPI Token Receipt (₹${record.tokenPaidInr.toLocaleString("en-IN")})`,
      rawContent: `UPI PAID: INR ${record.tokenPaidInr.toLocaleString("en-IN")} | FROM: ${
        record.buyerName
      } | TO: ${record.sellerName} | AGREED PRICE: INR ${record.agreedPriceInr.toLocaleString(
        "en-IN"
      )} | REF: ${utrCode}`,
      sieModelUsed: SIE_MODELS.PHOTO_OCR,
    });
  }

  artifacts.push({
    id: `${record.id}-note`,
    format: "whatsapp_text",
    language: "en-IN",
    sender: "seller",
    label: "Deal Summary & Seller Note",
    rawContent:
      record.sellerNote ||
      `Deal agreed between Seller ${record.sellerName} and Buyer ${record.buyerName} for ${
        record.carName
      } (${regNo}) at ₹${record.agreedPriceInr.toLocaleString("en-IN")}. Token received: ₹${record.tokenPaidInr.toLocaleString(
        "en-IN"
      )}.`,
    sieModelUsed: SIE_MODELS.STRUCTURED_JSON,
  });

  const grossBalance = Math.max(0, record.agreedPriceInr - record.tokenPaidInr);
  const netPayable = Math.max(0, grossBalance - challanTotal);

  const ruleEvaluations: RuleEvaluation[] = [
    {
      rule_id: "CHASSIS_CROSS_MATCH",
      passed: true,
      confidence: 0.96,
      model_used: SIE_MODELS.RERANKER,
      reason: `Registration ${regNo} and chassis ending ${chassisLast5} verified against ${rtoOffice} Vahan records.`,
    },
    {
      rule_id: "RTO_NOC_MANDATORY",
      passed: !loanActive,
      confidence: 0.98,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: loanActive
        ? `Active ${financier} hypothecation detected on Vahan RC. Bank Form 35 NOC must be verified before releasing escrow.`
        : "No active bank loan hypothecation found on Vahan RC.",
    },
    {
      rule_id: "CHALLAN_RECONCILED",
      passed: true,
      confidence: 0.97,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason:
        challanTotal > 0
          ? `${challanCount} pending Parivahan e-challan(s) totalling ₹${challanTotal.toLocaleString(
              "en-IN"
            )} automatically deducted from final payout.`
          : "Zero unpaid Parivahan e-challans found.",
    },
    {
      rule_id: "SENDER_IDENTITY_VERIFIED",
      passed: true,
      confidence: 0.95,
      model_used: SIE_MODELS.PII_REDACT,
      reason: `Buyer ${record.buyerName} and Seller ${record.sellerName} details recorded cleanly.`,
    },
  ];

  const outgoingText = loanActive
    ? `Namaste ${record.sellerName}, your ₹${netPayable.toLocaleString(
        "en-IN"
      )} escrow balance for ${record.carName} (${regNo}) is on safety hold because Vahan shows an active ${financier} loan. Please upload the bank Form 35 NOC so Buyer ${
        record.buyerName
      } can unlock payout.`
    : `Namaste ${record.sellerName}, all RTO papers for ${record.carName} (${regNo}) are verified${
        challanTotal > 0
          ? ` (after ₹${challanTotal.toLocaleString("en-IN")} traffic fine adjustment)`
          : ""
      }. Net escrow payout of ₹${netPayable.toLocaleString(
        "en-IN"
      )} from ${record.buyerName} is ready for final human approval.`;

  const sieTrace: SieTraceStep[] = [
    {
      step: "1. Vahan RC & Document Extraction",
      model: SIE_MODELS.PHOTO_OCR,
      latency_ms: 148,
      status: "ok",
      summary: `Extracted ${regNo} (${record.carName}), Owner ${record.sellerName}, and token ₹${record.tokenPaidInr.toLocaleString("en-IN")}.`,
    },
    {
      step: "2. Vehicle & RTO Cross-Match",
      model: SIE_MODELS.RERANKER,
      latency_ms: 92,
      status: "ok",
      summary: `Matched ${regNo} with ${rtoOffice} record (96% confidence).`,
    },
    {
      step: "3. Deterministic RTO Rule Gate",
      model: SIE_MODELS.RULE_DECIDER,
      latency_ms: 74,
      status: loanActive ? "blocked" : "ok",
      summary: loanActive
        ? `Rule 61 HOLD: Active ${financier} hypothecation requires verified Form 35 NOC.`
        : `All mandatory RTO checks passed; net payout ₹${netPayable.toLocaleString("en-IN")}.`,
    },
    {
      step: "4. Outgoing Message Guardrail",
      model: SIE_MODELS.GUARDRAIL,
      latency_ms: 58,
      status: "ok",
      summary: "Polite WhatsApp update cleared for human sign-off.",
    },
  ];

  const baseAnalysis: DealAnalysisResult = {
    deal_id: `GC-2026-${regNo}-${record.caseNumber}`,
    case_title: `Case ${record.caseNumber} — ${record.carName}`,
    status: loanActive ? "HOLD_RULE_VIOLATION" : "READY_FOR_APPROVAL",
    requires_human_approval: true,
    vehicle_match: {
      matched_record_id: `VAHAN-${regNo}`,
      registration_number: regNo,
      model_name: record.carName,
      chassis_last_5: chassisLast5,
      chassis_cross_doc_match: true,
      match_confidence: 0.96,
      source_reference: `${rtoOffice} · Official Vahan Kundli`,
    },
    extracted_records: {
      agreed_price_inr: record.agreedPriceInr,
      token_paid_upi_inr: record.tokenPaidInr,
      upi_utr: record.tokenPaidInr > 0 ? utrCode : "NO-TOKEN-YET",
      upi_sender_name: record.buyerName,
      pending_echallans: pendingChallans,
      hypothecation: {
        active_on_rc: loanActive,
        financier,
        form_35_noc_verified: !loanActive,
      },
      pii_redacted_fields: ["owner_mobile", "buyer_upi_id"],
    },
    rule_evaluations: ruleEvaluations,
    escrow_calculation: {
      gross_balance_inr: grossBalance,
      deductions_inr: challanTotal,
      net_payable_on_clearance_inr: netPayable,
      payout_unlocked: !loanActive,
    },
    outgoing_message: {
      language: "en-IN",
      guardrail_model: SIE_MODELS.GUARDRAIL,
      guardrail_passed: true,
      text: outgoingText,
    },
    sie_trace: sieTrace,
  };

  return {
    id: record.id,
    badge: `Case ${record.caseNumber}`,
    title: record.title,
    subtitle: `${regNo} · ${record.carName}`,
    artifacts,
    expectedResult: enforceDealInvariants(baseAnalysis),
  };
}
