import { DealAnalysisResult, DealStatus, InputFormat, SieTraceStep } from "@/types/deal";
import { MIN_MATCH_CONFIDENCE } from "@/lib/rules/rto-engine";

export interface PlainScenarioMeta {
  caseNumber: string;
  plainTitle: string;
}

const SCENARIO_LABELS: Record<string, PlainScenarioMeta> = {
  "case-1": {
    caseNumber: "Case 1",
    plainTitle: "All Papers Clear (Ready to Pay)",
  },
  "case-2": {
    caseNumber: "Case 2",
    plainTitle: "Marathi Voice + Handwritten Slip",
  },
  "case-3": {
    caseNumber: "Case 3",
    plainTitle: "Unknown UPI + Blurry Note (Asks First)",
  },
  "case-4": {
    caseNumber: "Case 4",
    plainTitle: "Active Bank Loan (Payout Locked)",
  },
  "case-5": {
    caseNumber: "Case 5",
    plainTitle: "Rude Message Blocked & Rewritten",
  },
};

export function getPlainScenarioMeta(caseId: string, fallbackTitle: string, index: number): PlainScenarioMeta {
  return (
    SCENARIO_LABELS[caseId] || {
      caseNumber: `Case ${index + 1}`,
      plainTitle: fallbackTitle,
    }
  );
}

export function getPlainLanguageLabel(lang: string): string {
  switch (lang) {
    case "mr-IN":
      return "Marathi";
    case "hi-IN":
      return "Hindi";
    case "hinglish":
      return "Hinglish";
    case "en-IN":
      return "English";
    default:
      return lang;
  }
}

export function getPlainFormatLabel(format: InputFormat): string {
  switch (format) {
    case "photo_ocr":
      return "Photo";
    case "upi_screenshot":
      return "UPI Screenshot";
    case "pdf_doc":
      return "PDF";
    case "voice_note":
      return "Voice Note";
    case "whatsapp_text":
      return "WhatsApp Text";
    default:
      return "Document";
  }
}

export function getPlainSenderLabel(sender: "buyer" | "seller" | "third_party"): string {
  switch (sender) {
    case "buyer":
      return "Buyer";
    case "seller":
      return "Seller";
    case "third_party":
      return "Unknown Sender";
  }
}

export function getPlainStatusMeta(status: DealStatus): {
  label: string;
  tone: "emerald" | "amber" | "rose";
} {
  switch (status) {
    case "READY_FOR_APPROVAL":
      return { label: "Ready to Pay", tone: "emerald" };
    case "NEEDS_CLARIFICATION":
      return { label: "Needs Your Confirmation", tone: "amber" };
    case "HOLD_RULE_VIOLATION":
      return { label: "Payout Locked", tone: "rose" };
    case "GUARDRAIL_BLOCKED_REWRITTEN":
      return { label: "Rude Draft Rewritten", tone: "amber" };
  }
}

export interface MandatoryCheckItem {
  id: string;
  title: string;
  state: "passed" | "warning" | "blocked";
  stateLabel: string;
  explanation: string;
}

/**
 * Builds the 3 mandatory plain-English checks displayed before releasing money,
 * derived directly from the server-verified DealAnalysisResult.
 */
export function buildThreeMandatoryChecks(analysis: DealAnalysisResult): MandatoryCheckItem[] {
  const { vehicle_match, extracted_records, rule_evaluations } = analysis;
  const { hypothecation, pending_echallans } = extracted_records;

  // 1. Car & Chassis Match
  const chassisRule = rule_evaluations.find((r) => r.rule_id === "CHASSIS_CROSS_MATCH");
  const senderRule = rule_evaluations.find((r) => r.rule_id === "SENDER_IDENTITY_VERIFIED");
  const confidencePct = Math.round(vehicle_match.match_confidence * 100);
  const carCheckPassed =
    vehicle_match.chassis_cross_doc_match &&
    vehicle_match.match_confidence >= MIN_MATCH_CONFIDENCE &&
    (chassisRule ? chassisRule.passed : true);

  const carCheck: MandatoryCheckItem = {
    id: "check-car",
    title: "1. Car & Chassis Number Match",
    state: carCheckPassed ? "passed" : vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE ? "warning" : "blocked",
    stateLabel: carCheckPassed ? "Passed" : vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE ? "Confirm First" : "Blocked",
    explanation: carCheckPassed
      ? `${vehicle_match.registration_number} (chassis ...${vehicle_match.chassis_last_5}) matched across all files with ${confidencePct}% confidence.`
      : `Only ${confidencePct}% match confidence for ${vehicle_match.registration_number} — confirm unclear details before paying.`,
  };

  // 2. Bank Loan & Form 35 NOC Check
  const loanBlocked = hypothecation.active_on_rc && !hypothecation.form_35_noc_verified;
  const loanCheck: MandatoryCheckItem = {
    id: "check-loan",
    title: "2. Bank Loan Clearance (Form 35 NOC)",
    state: loanBlocked ? "blocked" : "passed",
    stateLabel: loanBlocked ? "Blocked" : "Passed",
    explanation: loanBlocked
      ? `RC card still shows an active ${hypothecation.financier || "bank"} loan — seller must upload a verified Form 35 NOC first.`
      : hypothecation.active_on_rc
      ? `${hypothecation.financier || "Bank"} loan closure is confirmed by a verified Form 35 NOC.`
      : "No active bank loan on this car's RC card, so ownership transfer is clear.",
  };

  // 3. Traffic Fines & Payment Sender Check
  const challanRule = rule_evaluations.find((r) => r.rule_id === "CHALLAN_RECONCILED");
  const senderFailed = senderRule ? !senderRule.passed : false;
  const unpaidCount = pending_echallans.filter((c) => c.status === "UNPAID").length;
  const deductions = analysis.escrow_calculation.deductions_inr;

  let finesState: "passed" | "warning" | "blocked" = "passed";
  let finesStateLabel = "Passed";
  let finesExplanation = "No unpaid traffic fines found on Parivahan, and buyer UPI token is verified.";

  if (senderFailed) {
    finesState = "warning";
    finesStateLabel = "Confirm First";
    finesExplanation = `UPI sender (${extracted_records.upi_sender_name}) does not match the buyer, and the handwritten fine split is blurry.`;
  } else if (challanRule && !challanRule.passed) {
    finesState = "blocked";
    finesStateLabel = "Blocked";
    finesExplanation = challanRule.reason;
  } else if (unpaidCount > 0 && deductions > 0) {
    finesExplanation = `${unpaidCount} unpaid traffic fine (₹${deductions.toLocaleString("en-IN")}) is automatically deducted from the seller's payout.`;
  }

  const finesCheck: MandatoryCheckItem = {
    id: "check-fines",
    title: "3. Traffic Fines & UPI Payment Check",
    state: finesState,
    stateLabel: finesStateLabel,
    explanation: finesExplanation,
  };

  return [carCheck, loanCheck, finesCheck];
}

/**
 * Maps internal SIE trace step names/models into simple everyday English labels.
 */
export function getPlainTraceLabel(trace: SieTraceStep): string {
  const combined = `${trace.step} ${trace.model}`.toLowerCase();
  if (combined.includes("guard") || combined.includes("safety") || combined.includes("rewrite")) {
    return "Safety Check";
  }
  if (combined.includes("pii") || combined.includes("nuner") || combined.includes("gliner") || combined.includes("redact")) {
    return "Hide Private Info";
  }
  if (combined.includes("pdf") || combined.includes("lighton")) {
    return "Read PDF";
  }
  if (combined.includes("whisper") || combined.includes("audio") || combined.includes("voice")) {
    return "Listen to Voice";
  }
  if (combined.includes("ocr") || combined.includes("glm") || combined.includes("photo") || combined.includes("receipt") || combined.includes("slip")) {
    return "Read Photo";
  }
  if (combined.includes("rerank") || combined.includes("embed") || combined.includes("match") || combined.includes("catalogue")) {
    return "Match Car";
  }
  return "Check Rules";
}

export function formatInr(amount: number): string {
  return `₹${Math.max(0, Math.round(amount)).toLocaleString("en-IN")}`;
}
