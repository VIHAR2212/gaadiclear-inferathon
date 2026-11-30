export type DealStatus =
  | "READY_FOR_APPROVAL"
  | "NEEDS_CLARIFICATION"
  | "HOLD_RULE_VIOLATION"
  | "GUARDRAIL_BLOCKED_REWRITTEN";

export type InputFormat = "whatsapp_text" | "voice_note" | "photo_ocr" | "pdf_doc" | "upi_screenshot";

export interface IncomingArtifact {
  id: string;
  format: InputFormat;
  language: "en-IN" | "hi-IN" | "mr-IN" | "hinglish";
  sender: "buyer" | "seller" | "third_party";
  label: string;
  rawContent: string;
  sieModelUsed: string;
}

export interface PendingChallan {
  challan_no: string;
  violation: string;
  amount_inr: number;
  status: "UNPAID" | "PAID";
}

export interface RuleEvaluation {
  rule_id: "RTO_NOC_MANDATORY" | "CHALLAN_RECONCILED" | "SENDER_IDENTITY_VERIFIED" | "CHASSIS_CROSS_MATCH";
  passed: boolean;
  confidence: number;
  model_used: string;
  reason: string;
}

export interface SieTraceStep {
  step: string;
  model: string;
  latency_ms: number;
  status: "ok" | "warning" | "blocked";
  summary: string;
}

export interface DealAnalysisResult {
  deal_id: string;
  case_title: string;
  status: DealStatus;
  requires_human_approval: boolean;
  vehicle_match: {
    matched_record_id: string | null;
    registration_number: string;
    model_name: string;
    chassis_last_5: string;
    chassis_cross_doc_match: boolean;
    match_confidence: number;
    source_reference: string;
  };
  extracted_records: {
    agreed_price_inr: number;
    token_paid_upi_inr: number;
    upi_utr: string;
    upi_sender_name: string;
    pending_echallans: PendingChallan[];
    hypothecation: {
      active_on_rc: boolean;
      financier: string | null;
      form_35_noc_verified: boolean;
    };
    pii_redacted_fields: string[];
  };
  rule_evaluations: RuleEvaluation[];
  escrow_calculation: {
    gross_balance_inr: number;
    deductions_inr: number;
    net_payable_on_clearance_inr: number;
    payout_unlocked: boolean;
  };
  outgoing_message: {
    language: "en-IN" | "hi-IN" | "mr-IN" | "hinglish";
    guardrail_model: string;
    guardrail_passed: boolean;
    blocked_original_draft?: string;
    text: string;
  };
  sie_trace: SieTraceStep[];
}

export interface DemoCasePreset {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  artifacts: IncomingArtifact[];
  customBuyerDraft?: string;
  expectedResult: DealAnalysisResult;
}
