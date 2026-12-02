import { DealAnalysisResult, RuleEvaluation } from "@/types/deal";
import { SIE_MODELS } from "@/lib/sie/client";

export const MIN_MATCH_CONFIDENCE = 0.75;

/**
 * S-5: Standalone 10-character Indian PAN pattern with alphanumeric boundaries.
 * Matches e.g. "ABCDE1234F" without matching substrings inside 17-character
 * vehicle chassis/VIN numbers such as "MALBB51BLKM901244".
 */
export const INDIAN_PAN_REGEX = /(?<![A-Z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Z0-9])/g;

/**
 * Standalone 12-digit Indian Aadhaar pattern (optionally space/hyphen grouped).
 * Valid UIDAI Aadhaar numbers always start with digits 2-9 and must NOT match
 * 12-digit UPI UTR / transaction references (e.g., "UTR: 633489102944").
 */
export const INDIAN_AADHAAR_REGEX =
  /(?<!(?:UTR|REF|TXN|TXNID|CHALLAN)[\s:#-]{0,4})(?<![A-Z0-9])[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}(?![A-Z0-9])/gi;

/**
 * Indian 10-digit mobile number pattern (+91 optional, supports spaced 5-5 format
 * such as "+91 98765 43210"), avoiding 12+ digit UTRs.
 */
export const INDIAN_PHONE_REGEX =
  /(?<![A-Z0-9])(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![A-Z0-9])/g;

export interface RedactionResult {
  redactedText: string;
  detectedFields: string[];
}

/**
 * Masks Indian PII (PAN, Aadhaar, mobile numbers) without corrupting
 * 17-character vehicle chassis numbers or 12-digit UPI UTR transaction IDs.
 */
export function redactPiiInText(text: string): RedactionResult {
  const detectedFields: string[] = [];

  let redactedText = text.replace(INDIAN_PAN_REGEX, (match) => {
    const masked = `PAN: XXXXX${match.slice(5, 9)}X`;
    detectedFields.push(masked);
    return "[REDACTED_PAN]";
  });

  redactedText = redactedText.replace(INDIAN_AADHAAR_REGEX, (match, offset: number, full: string) => {
    // Double-guard against UPI/bank reference prefixes immediately preceding the number
    const prefix = full.slice(Math.max(0, offset - 16), offset);
    if (/(?:utr|ref|txn|order|account|a\/c)\s*(?:no\.?|id)?\s*[:#-]?\s*$/i.test(prefix)) {
      return match;
    }
    const digits = match.replace(/\D/g, "");
    const masked = `Aadhaar: XXXX-XXXX-${digits.slice(-4)}`;
    detectedFields.push(masked);
    return `XXXX-XXXX-${digits.slice(-4)}`;
  });

  redactedText = redactedText.replace(INDIAN_PHONE_REGEX, (match) => {
    const digits = match.replace(/\D/g, "");
    const last2 = digits.slice(-2);
    const first2 = digits.slice(-10, -8);
    const masked = `Phone: +91-${first2}XXXXXX${last2}`;
    detectedFields.push(masked);
    return `+91-${first2}XXXXXX${last2}`;
  });

  return { redactedText, detectedFields };
}

/**
 * Applies PII redaction across outgoing messages and source references while
 * keeping vehicle chassis numbers, registration numbers, and UPI UTRs intact.
 */
export function redactPiiInDeal(deal: DealAnalysisResult): DealAnalysisResult {
  const next: DealAnalysisResult = structuredClone(deal);
  const existing = new Set(next.extracted_records.pii_redacted_fields);

  const msgRedaction = redactPiiInText(next.outgoing_message.text);
  next.outgoing_message.text = msgRedaction.redactedText;
  for (const field of msgRedaction.detectedFields) {
    existing.add(field);
  }

  if (next.outgoing_message.blocked_original_draft) {
    const blockedRedaction = redactPiiInText(next.outgoing_message.blocked_original_draft);
    next.outgoing_message.blocked_original_draft = blockedRedaction.redactedText;
    for (const field of blockedRedaction.detectedFields) {
      existing.add(field);
    }
  }

  const refRedaction = redactPiiInText(next.vehicle_match.source_reference);
  next.vehicle_match.source_reference = refRedaction.redactedText;
  for (const field of refRedaction.detectedFields) {
    existing.add(field);
  }

  next.extracted_records.pii_redacted_fields = Array.from(existing);
  return next;
}

export interface EscrowEligibility {
  eligible: boolean;
  reasons: string[];
  lockReason: string | null;
}

/**
 * S-1: Deterministic server-side evaluation of whether escrow payout may be unlocked.
 * Evaluates structural deal state rather than trusting any caller-supplied boolean flags.
 */
export function evaluateEscrowEligibility(deal: DealAnalysisResult): EscrowEligibility {
  const reasons: string[] = [];
  const { active_on_rc, financier, form_35_noc_verified } = deal.extracted_records.hypothecation;

  if (active_on_rc && !form_35_noc_verified) {
    const bankLabel = financier ? financier : "a bank";
    reasons.push(
      `Locked: Active ${bankLabel} loan is on the RC card with no verified Form 35 NOC.`
    );
  }

  if (deal.vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE) {
    const pct = Math.round(deal.vehicle_match.match_confidence * 100);
    reasons.push(
      `Locked: Match confidence is ${pct}% (minimum 75% required) — confirm sender and blurry details first.`
    );
  }

  if (!deal.vehicle_match.chassis_cross_doc_match) {
    reasons.push(
      "Locked: Vehicle chassis number does not match across all submitted documents."
    );
  }

  const failedRules = deal.rule_evaluations.filter((rule) => !rule.passed);
  for (const rule of failedRules) {
    if (rule.rule_id === "RTO_NOC_MANDATORY" && active_on_rc && !form_35_noc_verified) {
      continue;
    }
    if (
      rule.rule_id === "SENDER_IDENTITY_VERIFIED" &&
      deal.vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE
    ) {
      continue;
    }
    if (rule.rule_id === "CHASSIS_CROSS_MATCH" && !deal.vehicle_match.chassis_cross_doc_match) {
      continue;
    }
    reasons.push(`Locked: ${rule.reason}`);
  }

  if (deal.status === "NEEDS_CLARIFICATION" && reasons.length === 0) {
    reasons.push(
      "Locked: Waiting for buyer confirmation on unclear details before releasing money."
    );
  }

  if (deal.status === "HOLD_RULE_VIOLATION" && reasons.length === 0) {
    reasons.push("Locked: Mandatory RTO transfer rule check did not pass.");
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    lockReason: reasons[0] ?? null,
  };
}

/**
 * S-1: Re-runs and enforces every non-negotiable GaadiClear invariant server-side.
 * Never allows payout_unlocked === true when hypothecation is active without Form 35 NOC,
 * when match_confidence < 0.75, when chassis cross-match fails, when unpaid challans are
 * unreconciled, or when any mandatory rule failed.
 */
export function enforceDealInvariants(deal: DealAnalysisResult): DealAnalysisResult {
  const next: DealAnalysisResult = structuredClone(deal);
  const { active_on_rc, financier, form_35_noc_verified } = next.extracted_records.hypothecation;
  const hasUnverifiedActiveLoan = active_on_rc && !form_35_noc_verified;
  const hasLowConfidence = next.vehicle_match.match_confidence < MIN_MATCH_CONFIDENCE;
  const hasChassisMismatch = !next.vehicle_match.chassis_cross_doc_match;

  // Ensure RTO_NOC_MANDATORY rule reflects structural hypothecation state
  const nocRuleIndex = next.rule_evaluations.findIndex((r) => r.rule_id === "RTO_NOC_MANDATORY");
  if (hasUnverifiedActiveLoan) {
    const failedNocRule: RuleEvaluation = {
      rule_id: "RTO_NOC_MANDATORY",
      passed: false,
      confidence: 0.99,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: `Active ${financier || "bank"} loan on RC card without a verified Form 35 NOC. Payout cannot be released under Motor Vehicles Rule 61.`,
    };
    if (nocRuleIndex >= 0) {
      next.rule_evaluations[nocRuleIndex] = failedNocRule;
    } else {
      next.rule_evaluations.push(failedNocRule);
    }
  }

  // Ensure SENDER_IDENTITY_VERIFIED reflects low confidence structural check
  if (hasLowConfidence) {
    const senderRuleIndex = next.rule_evaluations.findIndex(
      (r) => r.rule_id === "SENDER_IDENTITY_VERIFIED"
    );
    if (senderRuleIndex >= 0) {
      next.rule_evaluations[senderRuleIndex].passed = false;
      next.rule_evaluations[senderRuleIndex].confidence = Math.min(
        next.rule_evaluations[senderRuleIndex].confidence,
        next.vehicle_match.match_confidence
      );
    }
  }

  // Ensure CHASSIS_CROSS_MATCH reflects structural chassis flag
  if (hasChassisMismatch) {
    const chassisIdx = next.rule_evaluations.findIndex((r) => r.rule_id === "CHASSIS_CROSS_MATCH");
    const failedChassisRule: RuleEvaluation = {
      rule_id: "CHASSIS_CROSS_MATCH",
      passed: false,
      confidence: next.vehicle_match.match_confidence,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: "Chassis digits do not match across RC card and supporting documents.",
    };
    if (chassisIdx >= 0) {
      next.rule_evaluations[chassisIdx] = failedChassisRule;
    } else {
      next.rule_evaluations.push(failedChassisRule);
    }
  }

  // Recompute escrow math deterministically
  const agreedPrice = Math.max(0, Number(next.extracted_records.agreed_price_inr) || 0);
  const rawTokenPaid = Math.max(0, Number(next.extracted_records.token_paid_upi_inr) || 0);
  const tokenPaid = Math.min(agreedPrice, rawTokenPaid);
  const grossBalance = Math.max(0, agreedPrice - tokenPaid);

  const unpaidChallanTotal = next.extracted_records.pending_echallans
    .filter((c) => c.status === "UNPAID")
    .reduce((sum, c) => sum + Math.max(0, Number(c.amount_inr) || 0), 0);

  let challanRule = next.rule_evaluations.find((r) => r.rule_id === "CHALLAN_RECONCILED");

  // Loophole guard: Never allow unpaid traffic challans to slip through unreconciled
  if (unpaidChallanTotal > 0 && !challanRule && !hasLowConfidence) {
    const unreconciledRule: RuleEvaluation = {
      rule_id: "CHALLAN_RECONCILED",
      passed: false,
      confidence: 0.96,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: `Unpaid Parivahan e-challan of ₹${unpaidChallanTotal.toLocaleString("en-IN")} has no verified deduction agreement yet.`,
    };
    next.rule_evaluations.push(unreconciledRule);
    challanRule = unreconciledRule;
  }

  // Deduct unpaid challans automatically only when challan responsibility is reconciled
  const deductions =
    challanRule && challanRule.passed && !hasLowConfidence
      ? Math.min(grossBalance, unpaidChallanTotal)
      : 0;

  next.escrow_calculation.gross_balance_inr = grossBalance;
  next.escrow_calculation.deductions_inr = deductions;
  next.escrow_calculation.net_payable_on_clearance_inr = Math.max(0, grossBalance - deductions);

  // Enforce status precedence (structural checks only, zero case-ID magic strings)
  const anyRuleFailed = next.rule_evaluations.some((r) => !r.passed);
  const isGuardrailRewrite =
    !next.outgoing_message.guardrail_passed ||
    Boolean(next.outgoing_message.blocked_original_draft);

  if (isGuardrailRewrite) {
    next.status = "GUARDRAIL_BLOCKED_REWRITTEN";
  } else if (hasUnverifiedActiveLoan || hasChassisMismatch) {
    next.status = "HOLD_RULE_VIOLATION";
  } else if (hasLowConfidence || next.status === "NEEDS_CLARIFICATION") {
    next.status = "NEEDS_CLARIFICATION";
  } else if (anyRuleFailed) {
    next.status = "HOLD_RULE_VIOLATION";
  } else {
    next.status = "READY_FOR_APPROVAL";
  }

  // Strict human-in-the-loop & payout gate
  next.requires_human_approval = true;
  const eligibility = evaluateEscrowEligibility(next);
  next.escrow_calculation.payout_unlocked =
    eligibility.eligible &&
    next.status !== "NEEDS_CLARIFICATION" &&
    next.status !== "HOLD_RULE_VIOLATION";

  return redactPiiInDeal(next);
}
