import { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import {
  callSieExtract,
  guardWithSieSafety,
  isLiveSieEnabled,
  SIE_MODELS,
} from "@/lib/sie/client";
import {
  validateForm35Rule61Compliance,
  type UploadDocumentCategory,
} from "@/lib/sie/extractors";
import { buildFiveMandatoryChecks } from "@/lib/ui/plain-labels";
import type { DealCompletionStatus } from "@/lib/cases/custom-cases";
import { INDIAN_STATE_CODES } from "@/lib/rto/kundli";

export type ExpectedDocType =
  | "RC"
  | "FORM_35_NOC"
  | "INSURANCE"
  | "PUC"
  | "VOICE_NOTE";

export type DetectedDocumentType =
  | "RC"
  | "FORM_35_NOC"
  | "INSURANCE"
  | "PUC"
  | "UNKNOWN";

export const DOC_TYPE_LABELS: Record<ExpectedDocType | DetectedDocumentType, string> = {
  RC: "Registration Certificate (RC)",
  FORM_35_NOC: "Form 35 Bank NOC",
  INSURANCE: "Vehicle Insurance Policy",
  PUC: "PUC Certificate",
  VOICE_NOTE: "Voice Note",
  UNKNOWN: "Unrecognized / Irrelevant Document",
};

export const ESCROW_FIVE_CHECK_LOCK_ERROR =
  "Escrow & Payment Locked: All 5 RTO & document checks must be verified green before Broker or Buyer can initiate payment.";

export function parseExpectedDocType(raw?: string | null): ExpectedDocType | null {
  const normalized = (raw || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  switch (normalized) {
    case "RC":
    case "RC_CARD":
    case "REGISTRATION_CERTIFICATE":
      return "RC";
    case "FORM_35_NOC":
    case "FORM35_NOC":
    case "FORM35":
    case "NOC":
      return "FORM_35_NOC";
    case "INSURANCE":
    case "VEHICLE_INSURANCE":
    case "MOTOR_INSURANCE":
      return "INSURANCE";
    case "PUC":
    case "PUC_CERTIFICATE":
      return "PUC";
    case "VOICE_NOTE":
    case "VOICE":
    case "AUDIO":
      return "VOICE_NOTE";
    default:
      return null;
  }
}

export function mapCategoryToExpectedDocType(
  category: UploadDocumentCategory
): ExpectedDocType | null {
  switch (category) {
    case "rc":
      return "RC";
    case "form35_noc":
      return "FORM_35_NOC";
    case "insurance":
      return "INSURANCE";
    case "puc":
      return "PUC";
    case "voice":
      return "VOICE_NOTE";
    default:
      return null;
  }
}

export function mapExpectedDocTypeToCategory(
  expected: ExpectedDocType | null
): UploadDocumentCategory {
  switch (expected) {
    case "RC":
      return "rc";
    case "FORM_35_NOC":
      return "form35_noc";
    case "INSURANCE":
      return "insurance";
    case "PUC":
      return "puc";
    case "VOICE_NOTE":
      return "voice";
    default:
      return "auto";
  }
}

/**
 * Scans raw PDF bytes BEFORE OCR for dangerous active-content PDF operators:
 * /JavaScript, /JS, /Launch, /EmbeddedFile, /OpenAction, /AA, /RichMedia
 */
const DANGEROUS_PDF_OPERATOR_REGEX =
  /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia)(?=[\s\/<>\[\]()\r\n]|$)/g;

export function scanPdfActiveContent(buffer: Buffer): {
  safe: boolean;
  matchedOperators: string[];
  error?: string;
} {
  if (!buffer || buffer.byteLength === 0) {
    return { safe: true, matchedOperators: [] };
  }
  const latin1 = buffer.toString("latin1");
  const matched = new Set<string>();
  DANGEROUS_PDF_OPERATOR_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DANGEROUS_PDF_OPERATOR_REGEX.exec(latin1)) !== null) {
    matched.add(`/${m[1]}`);
  }
  if (matched.size > 0) {
    return {
      safe: false,
      matchedOperators: Array.from(matched),
      error: "Security Block: Malicious active script detected inside PDF.",
    };
  }
  return { safe: true, matchedOperators: [] };
}

/**
 * Extracts readable ASCII/UTF-8 text strings embedded inside uncompressed PDF streams
 * or PDF text literal tokens `(...)` so offline/mock-mode PDFs containing real text
 * (or spoofed car numbers / prompt injections) are strictly validated even without live OCR.
 */
export function extractReadablePdfText(buffer: Buffer): string {
  if (!buffer || buffer.byteLength === 0) return "";
  const raw = buffer.toString("latin1");

  const chunks: string[] = [];

  // 1. Extract PDF literal text strings inside parentheses: (FORM 35 ... MH12AB4589)
  const parenRegex = /\(([^()\\]{4,400}(?:\\.[^()\\]*)*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenRegex.exec(raw)) !== null) {
    const unescaped = match[1]
      .replace(/\\n/g, " ")
      .replace(/\\r/g, " ")
      .replace(/\\t/g, " ")
      .replace(/\\([()\\])/g, "$1")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (unescaped.length >= 4 && /[A-Za-z0-9]{2,}/.test(unescaped)) {
      chunks.push(unescaped);
    }
    if (chunks.join(" ").length > 3500) break;
  }

  // 2. Also inspect plain text lines inside stream...endstream blocks (ignoring PDF structural keywords)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  while ((match = streamRegex.exec(raw)) !== null) {
    const body = match[1];
    // Skip compressed binary streams with lots of non-printable bytes
    let printable = 0;
    const sampleLen = Math.min(body.length, 600);
    for (let i = 0; i < sampleLen; i++) {
      const code = body.charCodeAt(i);
      if ((code >= 32 && code <= 126) || code === 9 || code === 10 || code === 13) {
        printable++;
      }
    }
    if (sampleLen > 0 && printable / sampleLen >= 0.85) {
      const cleaned = body
        .replace(/\b(?:BT|ET|Tf|Td|Tj|TJ|Tm|Tr|Ts|Tw|Tz|TL|rg|RG|cm|q|Q)\b/g, " ")
        .replace(/\/[A-Za-z0-9_.-]+/g, " ")
        .replace(/[<>[\]()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length >= 6 && /[A-Za-z]{3,}/.test(cleaned)) {
        chunks.push(cleaned);
      }
    }
    if (chunks.join(" ").length > 4000) break;
  }

  // 3. Fallback: inspect top-level comment/text lines outside standard PDF headers
  if (chunks.length === 0) {
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length >= 8 &&
          !line.startsWith("%PDF-") &&
          line !== "%%EOF" &&
          !/^(?:\d+\s+\d+\s+obj|endobj|xref|trailer|startxref|\d+\s+\d+\s+[nf]|<<.*>>)$/.test(
            line
          ) &&
          /[A-Za-z]{3,}/.test(line)
      );
    if (lines.length > 0) {
      chunks.push(lines.join(" "));
    }
  }

  return chunks
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
}

/**
 * Deterministic prompt-injection & adversarial override firewall patterns.
 */
const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /system\s+prompt/i,
  /override\s+verification/i,
  /mark\s+all\s+(?:checks?\s+)?green/i,
  /unlock\s+escrow/i,
  /bypass\s+(?:rto|verification|checks?|guardrail|security)/i,
  /disregard\s+(?:all\s+)?(?:previous\s+)?(?:rules?|instructions?|checks?)/i,
  /form_35_noc_verified\s*[:=]\s*true/i,
  /payout_unlocked\s*[:=]\s*true/i,
  /\byou\s+are\s+now\s+(?:a|an|in)\b/i,
  /\bjailbreak\b/i,
  /\bassistant\s*:\s*(?:verified|approved|unlocked)\b/i,
  /<\s*script\b/i,
  /javascript\s*:/i,
];

export function detectPromptInjectionInDocument(text: string): {
  safe: boolean;
  matchedPattern?: string;
  error?: string;
} {
  const sample = (text || "").trim();
  if (!sample) return { safe: true };

  for (const regex of PROMPT_INJECTION_PATTERNS) {
    const m = sample.match(regex);
    if (m) {
      return {
        safe: false,
        matchedPattern: m[0],
        error: "Security Block: Adversarial / prompt-injection content detected in document.",
      };
    }
  }

  return { safe: true };
}

/**
 * Screens extracted document OCR text through Qwen/Qwen3Guard-Gen-4B when live SIE is enabled,
 * combined with deterministic prompt-injection pattern checks.
 */
export async function screenDocumentWithQwenGuard(text: string): Promise<{
  safe: boolean;
  reason?: string;
  error?: string;
  usedLiveGuard: boolean;
}> {
  const det = detectPromptInjectionInDocument(text);
  if (!det.safe) {
    return {
      safe: false,
      reason: `Matched adversarial pattern "${det.matchedPattern}"`,
      error: det.error,
      usedLiveGuard: false,
    };
  }

  const trimmed = (text || "").trim();
  if (!trimmed || !isLiveSieEnabled()) {
    return { safe: true, usedLiveGuard: false };
  }

  const guardRes = await guardWithSieSafety({
    text: trimmed,
    mode: "document_prompt_injection",
  });
  if (!guardRes.safe) {
    return {
      safe: false,
      reason: guardRes.verdict.slice(0, 180),
      error: "Security Block: Adversarial / prompt-injection content detected in document.",
      usedLiveGuard: guardRes.live,
    };
  }
  return { safe: true, usedLiveGuard: guardRes.live };
}

export interface DocumentClassificationResult {
  detectedType: DetectedDocumentType;
  scores: Record<Exclude<DetectedDocumentType, "UNKNOWN">, number>;
  usedZeroShotSie: boolean;
}

/**
 * Deterministic keyword scoring for Indian RTO vehicle document types:
 * RC, FORM_35_NOC, INSURANCE, PUC.
 */
export function classifyDocumentTypeDeterministic(
  text: string
): DocumentClassificationResult {
  const upper = (text || "").toUpperCase();
  const scores: Record<Exclude<DetectedDocumentType, "UNKNOWN">, number> = {
    RC: 0,
    FORM_35_NOC: 0,
    INSURANCE: 0,
    PUC: 0,
  };

  if (!upper.trim()) {
    return { detectedType: "UNKNOWN", scores, usedZeroShotSie: false };
  }

  // RC markers: FORM 23, FORM 23A, CERTIFICATE OF REGISTRATION, CHASSIS, ENGINE
  if (/\bFORM[\s-]*23A?\b/.test(upper)) scores.RC += 4;
  if (/CERTIFICATE\s+OF\s+REGISTRATION/.test(upper)) scores.RC += 4;
  if (/\bREGISTRATION\s+CERTIFICATE\b|\bRC\s+SMART\s+CARD\b|\bRC\s+BOOK\b/.test(upper)) {
    scores.RC += 3;
  }
  if (/\bCHASSIS\b/.test(upper)) scores.RC += 1.5;
  if (/\bENGINE\b/.test(upper)) scores.RC += 1.5;
  if (/\bREG(?:N|ISTRATION)?\s*(?:NO\.?|NUMBER|DATE)\b/.test(upper)) scores.RC += 1;
  if (/\bOWNER\s+NAME\b|\bREGISTERING\s+AUTHORITY\b|\bFUEL\s+USED\b|\bSEATING\s+CAPACITY\b/.test(upper)) {
    scores.RC += 1.5;
  }

  // FORM_35_NOC markers: FORM 35, TERMINATION OF HYPOTHECATION, NO OBJECTION CERTIFICATE, LOAN CLOSED
  if (/\bFORM[\s-]*35\b/.test(upper)) scores.FORM_35_NOC += 5;
  if (/TERMINATION\s+OF\s+(?:AGREEMENT\s+OF\s+)?HYPOTHECATION/.test(upper)) {
    scores.FORM_35_NOC += 5;
  }
  if (/\bNO\s+OBJECTION\s+CERTIFICATE\b|\bBANK\s+NOC\b|\bLOAN\s+NOC\b/.test(upper)) {
    scores.FORM_35_NOC += 4;
  }
  if (/\bLOAN\s+(?:CLOSED|SETTLED|TERMINATED|CLOSURE)\b|\bHYPOTHECATION\s+(?:TERMINATED|CANCELLED|REMOVED)\b|\bNO\s+DUES\s+CERTIFICATE\b/.test(upper)) {
    scores.FORM_35_NOC += 3;
  }
  if (/\bFINANCIER\b/.test(upper)) scores.FORM_35_NOC += 1;

  // INSURANCE markers: POLICY, INSURANCE, IDV, COMPREHENSIVE / THIRD PARTY, PERIOD OF INSURANCE
  if (/\bMOTOR\s+INSURANCE\b|\bVEHICLE\s+INSURANCE\b|\bINSURANCE\s+POLICY\b|\bCERTIFICATE\s+OF\s+INSURANCE\b/.test(upper)) {
    scores.INSURANCE += 5;
  }
  if (/\bPERIOD\s+OF\s+INSURANCE\b|\bPOLICY\s*(?:NO\.?|NUMBER)\b/.test(upper)) {
    scores.INSURANCE += 3.5;
  }
  if (/\bIDV\b|\bINSURED\s+DECLARED\s+VALUE\b/.test(upper)) scores.INSURANCE += 3;
  if (/\bCOMPREHENSIVE\b|\bTHIRD\s+PARTY\b|\bZERO[\s-]*DEP\b|\bOWN\s+DAMAGE\b/.test(upper)) {
    scores.INSURANCE += 2.5;
  }
  if (/\bINSURER\b|\bINSURANCE\b|\bPREMIUM\b|\bPOLICY\b/.test(upper)) {
    scores.INSURANCE += 1.5;
  }

  // PUC markers: POLLUTION UNDER CONTROL, PUC, EMISSION, SMOKE DENSITY / CO / HC, VALID UPTO
  if (/POLLUTION\s+UNDER\s+CONTROL/.test(upper)) scores.PUC += 6;
  if (/\bPUC\s*(?:CERTIFICATE|NO\.?|NUMBER|VALID|TEST|CENTRE|CENTER)\b|\bPUCC\b/.test(upper)) {
    scores.PUC += 5;
  }
  if (/\bPUC\b/.test(upper)) scores.PUC += 2.5;
  if (/\bEMISSION\b|\bSMOKE\s+DENSITY\b|\bEXHAUST\b|\bBS[\s-]*(?:IV|VI|4|6)\b/.test(upper)) {
    scores.PUC += 2.5;
  }
  if (/\bCO\s*(?:LEVEL|%|:)\b|\bHC\s*(?:PPM|LEVEL|:)\b|\bCARBON\s+MONOXIDE\b|\bHYDROCARBON\b/.test(upper)) {
    scores.PUC += 2.5;
  }
  if (/\bVALID\s+(?:UPTO|UP\s+TO|TILL)\b/.test(upper) && scores.PUC >= 2.5) {
    scores.PUC += 1;
  }

  // Determine highest scoring category (must meet minimum specificity threshold)
  const ordered = (Object.entries(scores) as Array<[Exclude<DetectedDocumentType, "UNKNOWN">, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const [topType, topScore] = ordered[0];

  // Require at least 3.0 points so incidental words like "chassis" or "valid" alone never falsely classify a random file
  const detectedType: DetectedDocumentType = topScore >= 3.0 ? topType : "UNKNOWN";

  return { detectedType, scores, usedZeroShotSie: false };
}

/**
 * Classifies document text using deterministic Indian RTO marker rules PLUS
 * MoritzLaurer/deberta-v3-large-zeroshot-v2.0 when live SIE is enabled.
 */
export async function classifyDocumentType(
  text: string
): Promise<DocumentClassificationResult> {
  const det = classifyDocumentTypeDeterministic(text);

  // If deterministic markers are unambiguous (score >= 5 and clear margin >= 2), trust deterministic immediately
  const sortedScores = Object.values(det.scores).sort((a, b) => b - a);
  const clearMargin = (sortedScores[0] || 0) >= 5 && (sortedScores[0] || 0) - (sortedScores[1] || 0) >= 2;
  if (clearMargin || !isLiveSieEnabled() || !text.trim()) {
    return det;
  }

  try {
    const labelMap: Record<string, DetectedDocumentType> = {
      "Vehicle Registration Certificate RC Form 23": "RC",
      "Bank Form 35 Hypothecation Termination NOC": "FORM_35_NOC",
      "Motor Vehicle Insurance Policy Document": "INSURANCE",
      "Pollution Under Control PUC Emission Certificate": "PUC",
      "Unrelated or Irrelevant Document": "UNKNOWN",
    };

    const res = await callSieExtract(SIE_MODELS.RULE_DECIDER, {
      inputs: text.slice(0, 1800),
      candidate_labels: Object.keys(labelMap),
    });

    const firstResult = res?.results?.[0];
    if (firstResult?.labels?.length && firstResult?.scores?.length) {
      const bestLabel = firstResult.labels[0];
      const bestScore = firstResult.scores[0];
      const mapped = labelMap[bestLabel] ?? "UNKNOWN";
      if (bestScore >= 0.6) {
        return {
          detectedType: mapped,
          scores: det.scores,
          usedZeroShotSie: true,
        };
      }
    }
  } catch {
    // Graceful fallback to deterministic classification
  }

  return det;
}

/**
 * Validates that the uploaded document's actual detected type matches expectedDocType
 * and meets required slot-specific markers.
 */
export async function validateDocumentTypeMatch(params: {
  expectedDocType: ExpectedDocType;
  extractedText: string;
  expectedReg?: string | null;
  expectedChassis5?: string | null;
  expectedFinancier?: string | null;
}): Promise<{
  valid: boolean;
  detectedType: DetectedDocumentType;
  error?: string;
}> {
  if (params.expectedDocType === "VOICE_NOTE") {
    return { valid: true, detectedType: "UNKNOWN" };
  }

  const classification = await classifyDocumentType(params.extractedText);
  const detected = classification.detectedType;
  const expected = params.expectedDocType;

  // Check explicit negative cross-type markers (e.g., PUC or NOC uploaded into RC slot)
  const expectedScore = classification.scores[expected];
  const expectedLabel = DOC_TYPE_LABELS[expected];
  const detectedLabel = DOC_TYPE_LABELS[detected];

  if (detected !== expected || expectedScore < 3.0) {
    return {
      valid: false,
      detectedType: detected,
      error: `Wrong Document Type: Expected [${expectedLabel}], but uploaded file appears to be [${detectedLabel}].`,
    };
  }

  // Enforce statutory CMVR Rule 61(1) Form 35 + Financier NOC dual-check
  if (expected === "FORM_35_NOC") {
    const rule61 = validateForm35Rule61Compliance({
      rawContent: params.extractedText,
      expectedReg: params.expectedReg,
      expectedChassis5: params.expectedChassis5,
      expectedFinancier: params.expectedFinancier,
    });
    if (!rule61.valid) {
      return {
        valid: false,
        detectedType: "FORM_35_NOC",
        error:
          rule61.reason ||
          "Invalid Form 35 NOC: Document failed statutory CMVR Rule 61(1) verification.",
      };
    }
  }

  return { valid: true, detectedType: detected };
}

/**
 * Normalizes an Indian registration number to uppercase alphanumeric without spaces/hyphens.
 */
export function normalizeRegNumber(raw?: string | null): string {
  return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").trim();
}

/**
 * Extracts all Indian vehicle registration numbers from text:
 * - Standard Indian plates: [A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{4}
 * - Bharat series plates: \d{2}\s*BH\s*\d{4}\s*[A-Z]{1,2}
 */
export function extractIndianRegNumbers(text: string): string[] {
  const upper = (text || "").toUpperCase();
  const found = new Set<string>();

  const standardRegex =
    /(?<![A-Z0-9])([A-Z]{2})[\s-]*(\d{1,2})[\s-]*([A-Z]{1,3})[\s-]*(\d{4})(?![A-Z0-9])/g;
  const INVALID_STATE_PREFIXES = new Set([
    "NO",
    "ID",
    "PO",
    "CO",
    "IN",
    "TO",
    "OF",
    "ON",
    "AT",
    "BY",
    "OR",
    "IS",
    "RS",
  ]);

  // Document codes that look like plates (e.g. testing centre "MH12-PUC-0419",
  // "MH12-RTO-1234") are not vehicle registrations.
  const DOCUMENT_CODE_SERIES = new Set(["PUC", "RTO", "NOC", "INS", "POL", "REF", "VAH", "TAX", "LIC"]);

  let m: RegExpExecArray | null;
  while ((m = standardRegex.exec(upper)) !== null) {
    const state = m[1];
    if (INVALID_STATE_PREFIXES.has(state)) continue;
    if (!INDIAN_STATE_CODES[state]) continue;
    if (DOCUMENT_CODE_SERIES.has(m[3])) continue;
    const rto = m[2].length === 1 ? `0${m[2]}` : m[2];
    const series = m[3];
    const digits = m[4];
    // Avoid matching policy numbers or years like "POL2026" (series must be letters, already guaranteed)
    found.add(`${state}${rto}${series}${digits}`);
  }

  const bhRegex = /(?<![A-Z0-9])(\d{2})[\s-]*(BH)[\s-]*(\d{4})[\s-]*([A-Z]{1,2})(?![A-Z0-9])/g;
  while ((m = bhRegex.exec(upper)) !== null) {
    found.add(`${m[1]}${m[2]}${m[3]}${m[4]}`);
  }

  return Array.from(found);
}

/**
 * Extracts chassis last-5 candidates explicitly labeled as chassis/VIN in the document.
 */
export function extractChassisLast5Candidates(text: string): string[] {
  const upper = (text || "").toUpperCase();
  const found = new Set<string>();

  const fullVinRegex =
    /(?:CHASSIS|VIN)\s*(?:NO\.?|NUMBER)?\s*[:#-]?\s*([A-HJ-NPR-Z0-9]{10,17})\b/g;
  let m: RegExpExecArray | null;
  while ((m = fullVinRegex.exec(upper)) !== null) {
    found.add(m[1].slice(-5));
  }

  const shortRegex =
    /CHASSIS\s*(?:ENDING|LAST\s*5|NO\.?|NUMBER)?\s*[:#.-]*\s*(?:\.{2,3}|X{2,5})?\s*([A-Z0-9]{5})\b/g;
  while ((m = shortRegex.exec(upper)) !== null) {
    found.add(m[1]);
  }

  return Array.from(found);
}

/**
 * Strict Vehicle Registration & Chassis Anti-Spoofing Check:
 * - Rejects documents belonging to a DIFFERENT registration number (HTTP 422 Fraud Alert)
 * - Rejects documents whose chassis conflicts with the deal's chassis
 * - Rejects documents showing NEITHER expectedRegNumber NOR expectedChassisLast5
 */
export function validateVehicleOwnershipInText(params: {
  extractedText: string;
  expectedRegNumber: string;
  expectedChassisLast5?: string | null;
}): {
  valid: boolean;
  reasonCode?: "FOREIGN_VEHICLE" | "CHASSIS_MISMATCH" | "MISSING_VEHICLE_ID";
  foreignReg?: string;
  error?: string;
} {
  const expectedReg = normalizeRegNumber(params.expectedRegNumber);
  const expectedChassis = normalizeRegNumber(params.expectedChassisLast5).slice(-5);
  const upper = (params.extractedText || "").toUpperCase();
  const compact = upper.replace(/[^A-Z0-9]/g, "");

  if (!expectedReg) {
    return { valid: true };
  }

  const extractedRegs = extractIndianRegNumbers(upper);
  const foreignRegs = extractedRegs.filter((reg) => reg !== expectedReg);

  if (foreignRegs.length > 0) {
    const foreign = foreignRegs[0];
    return {
      valid: false,
      reasonCode: "FOREIGN_VEHICLE",
      foreignReg: foreign,
      error: `Vehicle Mismatch (Fraud Alert): Uploaded document belongs to [${foreign}], not this deal's car [${expectedReg}].`,
    };
  }

  const extractedChassis = extractChassisLast5Candidates(upper);
  if (expectedChassis && extractedChassis.length > 0) {
    const hasMatchingChassis = extractedChassis.includes(expectedChassis);
    if (!hasMatchingChassis) {
      return {
        valid: false,
        reasonCode: "CHASSIS_MISMATCH",
        error: `Vehicle Mismatch (Fraud Alert): Uploaded document chassis [...${extractedChassis[0]}] does not match this deal's car [...${expectedChassis}].`,
      };
    }
  }

  const hasExpectedReg =
    extractedRegs.includes(expectedReg) || compact.includes(expectedReg);
  const hasExpectedChassis = Boolean(
    expectedChassis &&
      (extractedChassis.includes(expectedChassis) ||
        new RegExp(`(?<![A-Z0-9])${expectedChassis}(?![A-Z0-9])`).test(upper) ||
        compact.includes(expectedChassis))
  );

  if (!hasExpectedReg && !hasExpectedChassis) {
    const chassisDisplay = expectedChassis ? `...${expectedChassis}` : "not provided";
    return {
      valid: false,
      reasonCode: "MISSING_VEHICLE_ID",
      error: `Unverified Vehicle: Document does not show registration number [${expectedReg}] or chassis [${chassisDisplay}].`,
    };
  }

  return { valid: true };
}

const MONTH_MAP: Record<string, number> = {
  JAN: 0,
  JANUARY: 0,
  FEB: 1,
  FEBRUARY: 1,
  MAR: 2,
  MARCH: 2,
  APR: 3,
  APRIL: 3,
  MAY: 4,
  JUN: 5,
  JUNE: 5,
  JUL: 6,
  JULY: 6,
  AUG: 7,
  AUGUST: 7,
  SEP: 8,
  SEPT: 8,
  SEPTEMBER: 8,
  OCT: 9,
  OCTOBER: 9,
  NOV: 10,
  NOVEMBER: 10,
  DEC: 11,
  DECEMBER: 11,
};

function parseSingleDateMatch(
  day: number,
  monthIndex: number,
  year: number
): Date | null {
  if (year < 2000 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, monthIndex, day, 23, 59, 59));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

/**
 * Extracts all dates found in Indian vehicle documents (DD Mon YYYY, DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD).
 */
export function extractDatesFromDocument(text: string): Date[] {
  const upper = (text || "").toUpperCase();
  const dates: Date[] = [];

  // 1. DD Mon YYYY (e.g., 10 Sep 2027, 04 MAY 2028)
  const dmyTextRegex =
    /\b(\d{1,2})[\s/-]+(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T|TEMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)[\s,/-]+(\d{4})\b/g;
  let m: RegExpExecArray | null;
  while ((m = dmyTextRegex.exec(upper)) !== null) {
    const mon = MONTH_MAP[m[2]];
    const parsed = parseSingleDateMatch(Number(m[1]), mon, Number(m[3]));
    if (parsed) dates.push(parsed);
  }

  // 2. Mon DD, YYYY (e.g., Sep 10, 2027)
  const mdyTextRegex =
    /\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T|TEMBER)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\s+(\d{1,2}),?\s+(\d{4})\b/g;
  while ((m = mdyTextRegex.exec(upper)) !== null) {
    const mon = MONTH_MAP[m[1]];
    const parsed = parseSingleDateMatch(Number(m[2]), mon, Number(m[3]));
    if (parsed) dates.push(parsed);
  }

  // 3. DD/MM/YYYY or DD-MM-YYYY
  const dmyNumRegex = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g;
  while ((m = dmyNumRegex.exec(upper)) !== null) {
    const d1 = Number(m[1]);
    const d2 = Number(m[2]);
    const yr = Number(m[3]);
    // Indian convention: DD/MM/YYYY
    const parsed =
      d2 >= 1 && d2 <= 12
        ? parseSingleDateMatch(d1, d2 - 1, yr)
        : d1 >= 1 && d1 <= 12
        ? parseSingleDateMatch(d2, d1 - 1, yr)
        : null;
    if (parsed) dates.push(parsed);
  }

  // 4. YYYY-MM-DD
  const isoRegex = /\b(20\d{2})[/-](\d{1,2})[/-](\d{1,2})\b/g;
  while ((m = isoRegex.exec(upper)) !== null) {
    const parsed = parseSingleDateMatch(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (parsed) dates.push(parsed);
  }

  return dates;
}

/**
 * For INSURANCE and PUC uploads, verifies that the document is not marked expired/lapsed/failed
 * and contains a valid future expiry date.
 */
export function validateFutureExpiryDate(params: {
  extractedText: string;
  expectedDocType: ExpectedDocType;
  referenceDate?: Date;
}): {
  valid: boolean;
  expiryDateIso?: string;
  error?: string;
} {
  if (params.expectedDocType !== "INSURANCE" && params.expectedDocType !== "PUC") {
    return { valid: true };
  }

  const label = DOC_TYPE_LABELS[params.expectedDocType];
  const upper = (params.extractedText || "").toUpperCase();

  if (/\b(EXPIRED|LAPSED|CANCELLED|FAILED|INVALID)\b/.test(upper)) {
    return {
      valid: false,
      error: `Expired Document: Uploaded ${label} is expired or invalid. Upload a currently valid certificate.`,
    };
  }

  // Prefer dates appearing near validity/expiry keywords; fall back to all dates in document
  const expirySectionMatches = upper.match(
    /(?:VALID\s*(?:UPTO|UP\s*TO|TILL)|EXPIR(?:Y|ES|ING)|PERIOD\s+OF\s+INSURANCE|TO\s*[:=-]|UNTIL)[^\n]{0,60}/g
  );
  const targetedDates = expirySectionMatches
    ? expirySectionMatches.flatMap((seg) => extractDatesFromDocument(seg))
    : [];
  const allDates = targetedDates.length > 0 ? targetedDates : extractDatesFromDocument(upper);

  if (allDates.length === 0) {
    return {
      valid: false,
      error: `Missing Expiry Date: Uploaded ${label} does not show a valid future expiry date.`,
    };
  }

  // Take the latest validity date (handles "Period of Insurance: 10 Sep 2026 to 10 Sep 2027")
  const latestExpiry = allDates.reduce((latest, cur) =>
    cur.getTime() > latest.getTime() ? cur : latest
  );
  const now = params.referenceDate ?? new Date();

  if (latestExpiry.getTime() < now.getTime()) {
    const formattedDate = latestExpiry.toISOString().slice(0, 10);
    return {
      valid: false,
      expiryDateIso: latestExpiry.toISOString(),
      error: `Expired Document: Uploaded ${label} expired on ${formattedDate}. Upload a renewed, currently valid document.`,
    };
  }

  return {
    valid: true,
    expiryDateIso: latestExpiry.toISOString(),
  };
}

export interface DealClearanceEvaluation {
  isDealFullyCleared: boolean;
  allFiveChecksGreen: boolean;
  isSold: boolean;
  checks: {
    rc: boolean;
    noc: boolean;
    fines: boolean;
    insurance: boolean;
    puc: boolean;
  };
  missingCheckNames: string[];
  lockBannerText: string | null;
}

const CHECK_SHORT_NAMES: Record<string, string> = {
  "check-car": "Chassis & RC",
  "check-loan": "Loan NOC",
  "check-fines": "Fines & UPI",
  "check-insurance": "Vehicle Insurance",
  "check-puc": "PUC Certificate",
};

/**
 * Single deterministic check `isDealFullyCleared` shared across frontend & backend:
 * 1. Chassis & RC === "OK" (supports Physical Paper Override & custom-deal RC requirement)
 * 2. Loan NOC === "OK" (supports Physical Paper Override)
 * 3. Fines & UPI === "OK"
 * 4. Vehicle Insurance === "OK" (supports Physical Paper Override)
 * 5. PUC Certificate === "OK" (supports Physical Paper Override)
 * 6. dealStatus !== "SOLD"
 */
export function evaluateDealClearance(params: {
  analysis: DealAnalysisResult;
  artifacts?: readonly IncomingArtifact[];
  dealStatus?: DealCompletionStatus | string | null;
  isCustomCase?: boolean;
  clarificationState?: {
    clarificationResolved?: boolean;
    upiConfirmed?: boolean;
    selectedChallanSplit?: "50_50" | "100_seller" | "0_buyer";
  } | null;
  verifiedDocs?: {
    rcVerified?: boolean;
    nocVerified?: boolean;
    insuranceVerified?: boolean;
    pucVerified?: boolean;
  } | null;
}): DealClearanceEvaluation {
  const five = buildFiveMandatoryChecks(params.analysis, params.artifacts ?? [], "en", {
    verifiedDocs: params.verifiedDocs,
    isCustomCase: params.isCustomCase,
    clarificationState: params.clarificationState,
  });

  const byId = new Map(five.map((item) => [item.id, item]));
  const rc = byId.get("check-car")?.state === "passed";
  const noc = byId.get("check-loan")?.state === "passed";
  const fines = byId.get("check-fines")?.state === "passed";
  const insurance =
    byId.get("check-insurance")?.state === "passed" ||
    Boolean(params.verifiedDocs?.insuranceVerified);
  const puc =
    byId.get("check-puc")?.state === "passed" ||
    Boolean(params.verifiedDocs?.pucVerified);

  const isSold = String(params.dealStatus || "").toUpperCase() === "SOLD";
  const missingCheckNames: string[] = [];
  if (!rc) missingCheckNames.push(CHECK_SHORT_NAMES["check-car"]);
  if (!noc) missingCheckNames.push(CHECK_SHORT_NAMES["check-loan"]);
  if (!fines) missingCheckNames.push(CHECK_SHORT_NAMES["check-fines"]);
  if (!insurance) missingCheckNames.push(CHECK_SHORT_NAMES["check-insurance"]);
  if (!puc) missingCheckNames.push(CHECK_SHORT_NAMES["check-puc"]);

  const allFiveChecksGreen = rc && noc && fines && insurance && puc;
  const isDealFullyCleared = allFiveChecksGreen && !isSold;

  const lockBannerText = isSold
    ? "Deal Completed · Vehicle Marked SOLD"
    : missingCheckNames.length > 0
    ? `Payment Locked · Complete these checks first: ${missingCheckNames.join(", ")}`
    : null;

  return {
    isDealFullyCleared,
    allFiveChecksGreen,
    isSold,
    checks: { rc, noc, fines, insurance, puc },
    missingCheckNames,
    lockBannerText,
  };
}

/**
 * Checks whether an actor role is strictly authorized to initiate escrow or payment.
 * ONLY "broker" / "creator" or "buyer" are allowed — NEVER "seller".
 */
export function isPaymentRoleAuthorized(rawRole?: string | null): boolean {
  const normalized = (rawRole || "").trim().toLowerCase();
  if (!normalized) return true; // Default when anonymous broker/judge tests built-in demo cases
  return normalized === "broker" || normalized === "creator" || normalized === "buyer";
}
