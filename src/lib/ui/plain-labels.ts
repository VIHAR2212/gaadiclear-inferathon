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
 * Builds the 3 mandatory plain-language checks displayed before releasing money,
 * localized in English, Hindi, or Marathi and derived directly from the server-verified DealAnalysisResult.
 */
export function buildThreeMandatoryChecks(
  analysis: DealAnalysisResult,
  language: "en" | "hi" | "mr" = "en"
): MandatoryCheckItem[] {
  const { vehicle_match, extracted_records, rule_evaluations } = analysis;
  const { hypothecation, pending_echallans } = extracted_records;

  // 1. Car & Chassis Match
  const chassisRule = rule_evaluations.find((r) => r.rule_id === "CHASSIS_CROSS_MATCH");
  const senderRule = rule_evaluations.find((r) => r.rule_id === "SENDER_IDENTITY_VERIFIED");
  const confidencePct = Math.round(vehicle_match.match_confidence * 100);
  const chassisMismatch =
    !vehicle_match.chassis_cross_doc_match || (chassisRule ? !chassisRule.passed : false);
  const carCheckPassed =
    !chassisMismatch && vehicle_match.match_confidence >= MIN_MATCH_CONFIDENCE;

  const carState: "passed" | "warning" | "blocked" = carCheckPassed
    ? "passed"
    : chassisMismatch
    ? "blocked"
    : "warning";

  const stateLabels = {
    en: { passed: "OK", warning: "Check", blocked: "Blocked" },
    hi: { passed: "सही", warning: "जांचें", blocked: "रोका" },
    mr: { passed: "बरोबर", warning: "तपासा", blocked: "थांबवले" },
  }[language];

  const titles = {
    en: {
      car: "1. Car & Chassis Match",
      loan: "2. Bank Loan NOC",
      fines: "3. Fines & UPI",
    },
    hi: {
      car: "1. गाड़ी और चेसिस मिलान",
      loan: "2. बैंक लोन NOC",
      fines: "3. चालान और UPI",
    },
    mr: {
      car: "1. गाडी व चेसिस जुळणी",
      loan: "2. बँक कर्ज NOC",
      fines: "3. चलन व UPI",
    },
  }[language];

  const reg = vehicle_match.registration_number;
  const chassis5 = vehicle_match.chassis_last_5;
  const bankName =
    hypothecation.financier ||
    (language === "hi" ? "बैंक" : language === "mr" ? "बँक" : "bank");

  let carExplanation: string;
  if (carCheckPassed) {
    carExplanation =
      language === "hi"
        ? `${reg} (चेसिस ...${chassis5}) का मिलान सही है (${confidencePct}%)।`
        : language === "mr"
        ? `${reg} (चेसिस ...${chassis5}) जुळणी बरोबर आहे (${confidencePct}%).`
        : `${reg} (chassis ...${chassis5}) matched (${confidencePct}%).`;
  } else if (chassisMismatch) {
    carExplanation =
      language === "hi"
        ? `अपलोड किए गए कागज़ का गाड़ी नंबर या चेसिस ${reg} (...${chassis5}) से मेल नहीं खाता। पेमेंट लॉक है।`
        : language === "mr"
        ? `अपलोड केलेल्या कागदातील गाडी क्रमांक किंवा चेसिस ${reg} (...${chassis5}) शी जुळत नाही. पेमेंट लॉक आहे.`
        : `Uploaded document vehicle number or chassis conflicts with ${reg} (...${chassis5}). Payout locked.`;
  } else {
    carExplanation =
      language === "hi"
        ? `${reg} का मिलान कम (${confidencePct}%) है। पहले विवरण की पुष्टि करें।`
        : language === "mr"
        ? `${reg} ची जुळणी कमी (${confidencePct}%) आहे. आधी तपशील निश्चित करा.`
        : `Low match (${confidencePct}%) for ${reg}. Confirm details first.`;
  }

  const carCheck: MandatoryCheckItem = {
    id: "check-car",
    title: titles.car,
    state: carState,
    stateLabel: stateLabels[carState],
    explanation: carExplanation,
  };

  // 2. Bank Loan & Form 35 NOC Check
  const loanBlocked = hypothecation.active_on_rc && !hypothecation.form_35_noc_verified;
  const loanState: "passed" | "blocked" = loanBlocked ? "blocked" : "passed";
  let loanExplanation: string;
  if (loanBlocked) {
    loanExplanation =
      language === "hi"
        ? `RC पर ${bankName} का लोन चालू है। विक्रेता को Form 35 NOC भेजना होगा।`
        : language === "mr"
        ? `RC वर ${bankName} चे कर्ज सुरू आहे. विक्रेत्याने Form 35 NOC पाठवणे गरजेचे आहे.`
        : `Active ${bankName} loan on RC. Seller must send Form 35 NOC.`;
  } else if (hypothecation.active_on_rc) {
    loanExplanation =
      language === "hi"
        ? `${bankName} का लोन बंद है और Form 35 NOC सत्यापित हो गया है।`
        : language === "mr"
        ? `${bankName} चे कर्ज बंद असून Form 35 NOC तपासले गेले आहे.`
        : `${bankName} loan closed with verified Form 35 NOC.`;
  } else {
    loanExplanation =
      language === "hi"
        ? "RC पर कोई बैंक लोन नहीं है।"
        : language === "mr"
        ? "RC वर कोणतेही बँक कर्ज नाही."
        : "No active bank loan on RC.";
  }

  const loanCheck: MandatoryCheckItem = {
    id: "check-loan",
    title: titles.loan,
    state: loanState,
    stateLabel: stateLabels[loanState],
    explanation: loanExplanation,
  };

  // 3. Traffic Fines & Payment Sender Check
  const challanRule = rule_evaluations.find((r) => r.rule_id === "CHALLAN_RECONCILED");
  const senderFailed = senderRule ? !senderRule.passed : false;
  const unpaidCount = pending_echallans.filter((c) => c.status === "UNPAID").length;
  const deductions = analysis.escrow_calculation.deductions_inr;
  const formattedDeduction = `₹${Math.max(0, Math.round(deductions)).toLocaleString("en-IN")}`;

  let finesState: "passed" | "warning" | "blocked" = "passed";
  let finesExplanation =
    language === "hi"
      ? "कोई बकाया चालान नहीं। UPI टोकन सत्यापित है।"
      : language === "mr"
      ? "कोणतेही थकीत चलन नाही. UPI टोकन तपासले आहे."
      : "No unpaid fines. UPI token verified.";

  if (senderFailed) {
    finesState = "warning";
    finesExplanation =
      language === "hi"
        ? `UPI भेजने वाला (${extracted_records.upi_sender_name}) अंजान है और चालान का हिस्सा स्पष्ट नहीं है।`
        : language === "mr"
        ? `UPI पाठवणारा (${extracted_records.upi_sender_name}) अनोळखी आहे आणि चलनाची वाटणी स्पष्ट नाही.`
        : `UPI sender (${extracted_records.upi_sender_name}) is unknown and fine split is unclear.`;
  } else if (challanRule && !challanRule.passed) {
    finesState = "blocked";
    finesExplanation =
      language === "hi"
        ? "बकाया ट्रैफिक चालान की कटौती पर अभी सहमति नहीं हुई है।"
        : language === "mr"
        ? "थकीत ट्रॅफिक चलन वजा करण्यावर अजून सहमती झालेली नाही."
        : challanRule.reason;
  } else if (unpaidCount > 0 && deductions > 0) {
    finesExplanation =
      language === "hi"
        ? `अंतिम पेमेंट में से ${formattedDeduction} बकाया चालान घटाया गया है।`
        : language === "mr"
        ? `अंतिम रकमेतून ${formattedDeduction} थकीत चलन वजा केले आहे.`
        : `${formattedDeduction} unpaid fine cut from final payment.`;
  }

  const finesCheck: MandatoryCheckItem = {
    id: "check-fines",
    title: titles.fines,
    state: finesState,
    stateLabel: stateLabels[finesState],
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
