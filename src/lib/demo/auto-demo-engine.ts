import type {
  DealAnalysisResult,
  DemoCasePreset,
  IncomingArtifact,
  RuleEvaluation,
  SieTraceStep,
} from "@/types/deal";
import type {
  ActiveDealRole,
  CustomCaseRecord,
  EscrowPaymentStatus,
  VerifiedDocsSnapshot,
} from "@/lib/cases/custom-cases";
import type { CaseAuditLogEntry } from "@/lib/logs/case-logs";
import type { OfficialReceiptRecord } from "@/lib/receipts/email-receipts";
import type { ClientAuditReceipt, EscrowFundingState } from "@/components/ApprovalGate";
import type { UploadedDocumentMeta } from "@/lib/documents/types";
import { SIE_MODELS } from "@/lib/sie/client";

export const AUTO_DEMO_CASE_ID = "demo-auto-mh06ak4723";
export const AUTO_DEMO_DEAL_ID = "GC-DEMO-MH06-4723";
export const AUTO_DEMO_SHARE_CODE = "GC4723KIAX";
export const AUTO_DEMO_VEHICLE_PLATE = "MH06AK4723";
export const AUTO_DEMO_VEHICLE_PLATE_FORMATTED = "MH 06 AK 4723";
export const AUTO_DEMO_CAR_NAME = "Kia Seltos HTX · 2021";
export const AUTO_DEMO_CHASSIS_FULL = "MZBEP812LMN273469";
export const AUTO_DEMO_CHASSIS_LAST_5 = "73469";
export const AUTO_DEMO_SELLER_NAME = "Rajesh Sharma";
export const AUTO_DEMO_SELLER_EMAIL = "rajesh.sharma@gaadiclear.in";
export const AUTO_DEMO_BUYER_NAME = "Ramesh Shekhar Parmar";
export const AUTO_DEMO_BUYER_EMAIL = "ramesh.parmar@gaadiclear.in";
export const AUTO_DEMO_BROKER_NAME = "GaadiClear Escrow Desk";
export const AUTO_DEMO_BROKER_EMAIL = "escrow@gaadiclear.in";
export const AUTO_DEMO_DEAL_PRICE_INR = 700_000;
export const AUTO_DEMO_TOKEN_PAID_INR = 50_000;
export const AUTO_DEMO_FINES_INR = 500;
export const AUTO_DEMO_NET_PAYABLE_INR = 649_500;
export const AUTO_DEMO_ESCROW_ORDER_ID = "order_gc_demo_4723";
export const AUTO_DEMO_ESCROW_PAYMENT_ID = "pay_gc_demo_649500";
export const AUTO_DEMO_UTR = "HDFCR520261209884723";
export const AUTO_DEMO_BUYER_USER_ID = "demo-auto-buyer-ramesh";
export const AUTO_DEMO_SELLER_USER_ID = "demo-auto-seller-rajesh";

export type AutoDemoStageNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type AutoDemoSpeed = 1 | 1.5;
export type AutoDemoWorkflowTab = "rto" | "papers" | "whatsapp" | "payment" | "receipt";

export type AutoDemoSpotlightTarget =
  | "deal-access-bar"
  | "direct-pay-btn"
  | "lock-escrow-btn"
  | "escrow-held-banner"
  | "case-logs-panel"
  | "seller-portal-banner"
  | "papers-stream"
  | "mandatory-checks"
  | "receipt-panel";

export interface AutoDemoBeatDefinition {
  id: string;
  stage: AutoDemoStageNumber;
  stageTitle: string;
  stageTimeRange: string;
  durationMs: number;
  activeTab: AutoDemoWorkflowTab;
  showCaseLogs: boolean;
  activeRole: ActiveDealRole;
  escrowPhase: "none" | "held" | "released";
  sellerJoined: boolean;
  verifiedPapersCount: 0 | 1 | 2 | 3 | 4;
  scanningPaperLabel: string | null;
  spotlightTarget: AutoDemoSpotlightTarget;
  spotlightCaption: string;
  talkingCueLine1: string;
  talkingCueLine2: string;
  toastBanner?: { title: string; detail: string };
}

export interface AutoDemoSnapshot {
  beatIndex: number;
  beat: AutoDemoBeatDefinition;
  preset: DemoCasePreset;
  customCase: CustomCaseRecord;
  analysis: DealAnalysisResult;
  artifacts: IncomingArtifact[];
  uploadedFiles: UploadedDocumentMeta[];
  verifiedDocs: VerifiedDocsSnapshot;
  escrowFunding: EscrowFundingState | null;
  escrowOfficialReceipt: OfficialReceiptRecord | null;
  payoutOfficialReceipt: OfficialReceiptRecord | null;
  payoutReceipt: ClientAuditReceipt | null;
  receipts: OfficialReceiptRecord[];
  logs: CaseAuditLogEntry[];
  isSold: boolean;
  soldAt: string | null;
  activeRole: ActiveDealRole;
  activeUserId: string;
  greenChecksCount: number;
}

/**
 * 6-stage, 12-beat guided walkthrough choreography.
 * Total runtime at 1x is ~120s (2:00) with crisp ~3.5s per-paper AI verification beats
 * and smooth transitions across every spotlight target.
 */
export const AUTO_DEMO_BEATS: readonly AutoDemoBeatDefinition[] = [
  // Stage 1 (0:00–0:20) — Deal Room & Anti-Fraud Guardrails
  {
    id: "stage-1-guardrails",
    stage: 1,
    stageTitle: "Deal Room & Anti-Fraud Guardrails",
    stageTimeRange: "0:00–0:20",
    durationMs: 14_000,
    activeTab: "rto",
    showCaseLogs: false,
    activeRole: "buyer",
    escrowPhase: "none",
    sellerJoined: false,
    verifiedPapersCount: 0,
    scanningPaperLabel: null,
    spotlightTarget: "deal-access-bar",
    spotlightCaption: "10-Char Share Code · Identity Lock · Verified Emails · Duplicate-Plate Guard",
    talkingCueLine1:
      "Every vehicle gets one tamper-proof Deal Room (MH 06 AK 4723) with duplicate-plate blocking and a private 10-character Share Code.",
    talkingCueLine2:
      "Notice signed-in identity lock and database-verified participant emails before a single rupee moves.",
  },

  // Stage 2 (0:20–0:45) — Advance Escrow Lock (Before Papers Are Verified)
  {
    id: "stage-2-direct-pay-locked",
    stage: 2,
    stageTitle: "Advance Escrow Lock (Before Papers)",
    stageTimeRange: "0:20–0:45",
    durationMs: 7_500,
    activeTab: "payment",
    showCaseLogs: false,
    activeRole: "buyer",
    escrowPhase: "none",
    sellerJoined: false,
    verifiedPapersCount: 0,
    scanningPaperLabel: null,
    spotlightTarget: "direct-pay-btn",
    spotlightCaption: "Direct Instant Payout stays disabled until all 5/5 RTO checks pass",
    talkingCueLine1:
      "In Step 4 Pay, Direct Instant Payout stays hard-locked while papers are still pending — preventing premature cash scams.",
    talkingCueLine2:
      "However, the buyer can safely lock the full net balance (₹6,49,500 after token & ₹500 fine) in advance escrow.",
  },
  {
    id: "stage-2-lock-escrow-cta",
    stage: 2,
    stageTitle: "Advance Escrow Lock (Before Papers)",
    stageTimeRange: "0:20–0:45",
    durationMs: 4_500,
    activeTab: "payment",
    showCaseLogs: false,
    activeRole: "buyer",
    escrowPhase: "none",
    sellerJoined: false,
    verifiedPapersCount: 0,
    scanningPaperLabel: null,
    spotlightTarget: "lock-escrow-btn",
    spotlightCaption: "Locking full net payable ₹6,49,500 into protected GaadiClear Escrow",
    talkingCueLine1:
      "Buyer Ramesh Parmar locks ₹6,49,500 (₹7,00,000 deal − ₹50,000 token − ₹500 fine) into GaadiClear Escrow right now.",
    talkingCueLine2:
      "Funds are held safely off the seller's hands until every RTO document clears AI verification.",
  },
  {
    id: "stage-2-escrow-held",
    stage: 2,
    stageTitle: "Advance Escrow Lock (Before Papers)",
    stageTimeRange: "0:20–0:45",
    durationMs: 9_000,
    activeTab: "payment",
    showCaseLogs: false,
    activeRole: "buyer",
    escrowPhase: "held",
    sellerJoined: false,
    verifiedPapersCount: 0,
    scanningPaperLabel: null,
    spotlightTarget: "escrow-held-banner",
    spotlightCaption: "HELD_IN_ESCROW · ₹6,49,500 locked · Cancel & Refund Buyer active",
    talkingCueLine1:
      "Status flips immediately to HELD_IN_ESCROW for ₹6,49,500 — giving the seller proof of funds while protecting the buyer.",
    talkingCueLine2:
      "Because papers aren't verified yet, Cancel & Refund Buyer stays available if anything fails inspection.",
    toastBanner: {
      title: "₹6,49,500 Locked in Escrow",
      detail: "Status: HELD_IN_ESCROW · Auto-releases upon 5/5 green checks",
    },
  },

  // Stage 3 (0:45–1:05) — Seller Joins via Share Code
  {
    id: "stage-3-seller-join-log",
    stage: 3,
    stageTitle: "Seller Joins via Share Code",
    stageTimeRange: "0:45–1:05",
    durationMs: 8_500,
    activeTab: "rto",
    showCaseLogs: true,
    activeRole: "seller",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 0,
    scanningPaperLabel: null,
    spotlightTarget: "case-logs-panel",
    spotlightCaption: "Tamper-proof Activity Log records Seller Rajesh Sharma joining via Share Code",
    talkingCueLine1:
      "Seller Rajesh Sharma joins using Share Code GC4723KIAX — the append-only Activity Log stamps Participant Joined as Seller.",
    talkingCueLine2:
      "Every role claim is identity-locked to the verified user account so nobody can spoof seller or buyer slots.",
    toastBanner: {
      title: "Seller Joined Deal Room",
      detail: "Rajesh Sharma joined via Share Code GC4723KIAX",
    },
  },
  {
    id: "stage-3-seller-banner",
    stage: 3,
    stageTitle: "Seller Joins via Share Code",
    stageTimeRange: "0:45–1:05",
    durationMs: 7_500,
    activeTab: "rto",
    showCaseLogs: false,
    activeRole: "seller",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 0,
    scanningPaperLabel: null,
    spotlightTarget: "seller-portal-banner",
    spotlightCaption: "Strict Seller Role Separation · Seller can upload papers, never control payouts",
    talkingCueLine1:
      "Switching to Rajesh's Seller Portal: notice the Payment tab disappears completely and deal terms stay read-only.",
    talkingCueLine2:
      "Sellers can inspect checks and upload RTO documents, while only the buyer or verified escrow gate can move funds.",
  },

  // Stage 4 (1:05–1:45) — AI Document Verification (4 Papers → 5/5 Green Checks)
  {
    id: "stage-4-paper-1-rc",
    stage: 4,
    stageTitle: "AI Document Verification (4 Papers → 5/5 OK)",
    stageTimeRange: "1:05–1:45",
    durationMs: 3_800,
    activeTab: "papers",
    showCaseLogs: false,
    activeRole: "seller",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 1,
    scanningPaperLabel: "Form 35 Bank NOC",
    spotlightTarget: "papers-stream",
    spotlightCaption: "Paper 1 of 4 Verified · RC Smart Card (Chassis …73469 matched → OK)",
    talkingCueLine1:
      "Paper 1 of 4: RC Smart Card scanned by GLM-OCR — Chassis …73469 cross-matches Vahan Car Kundli and flips green.",
    talkingCueLine2:
      "Next up: verifying the bank's Form 35 Hypothecation Termination NOC to clear the active loan lock.",
    toastBanner: {
      title: "1/4 Verified · RC Smart Card",
      detail: "Chassis …73469 matched MH 06 AK 4723 → OK",
    },
  },
  {
    id: "stage-4-paper-2-noc",
    stage: 4,
    stageTitle: "AI Document Verification (4 Papers → 5/5 OK)",
    stageTimeRange: "1:05–1:45",
    durationMs: 3_800,
    activeTab: "papers",
    showCaseLogs: false,
    activeRole: "seller",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 2,
    scanningPaperLabel: "Insurance Policy",
    spotlightTarget: "papers-stream",
    spotlightCaption: "Paper 2 of 4 Verified · Form 35 Bank NOC (Hypothecation cleared → OK)",
    talkingCueLine1:
      "Paper 2 of 4: Form 35 Bank NOC parsed by LightOnOCR — HDFC Bank loan closure confirmed and hypothecation cleared.",
    talkingCueLine2:
      "Our zero-trust firewall rejects fake or mismatched PDFs before they can ever unlock escrow.",
    toastBanner: {
      title: "2/4 Verified · Form 35 Bank NOC",
      detail: "HDFC Bank hypothecation cleared → OK",
    },
  },
  {
    id: "stage-4-paper-3-insurance",
    stage: 4,
    stageTitle: "AI Document Verification (4 Papers → 5/5 OK)",
    stageTimeRange: "1:05–1:45",
    durationMs: 3_800,
    activeTab: "papers",
    showCaseLogs: false,
    activeRole: "seller",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 3,
    scanningPaperLabel: "PUC Certificate",
    spotlightTarget: "papers-stream",
    spotlightCaption: "Paper 3 of 4 Verified · Insurance Policy (Active comprehensive policy → OK)",
    talkingCueLine1:
      "Paper 3 of 4: Comprehensive Insurance Policy verified active for MH 06 AK 4723 with zero coverage gap.",
    talkingCueLine2:
      "One final document remaining — scanning the valid PUC emission certificate now.",
    toastBanner: {
      title: "3/4 Verified · Insurance Policy",
      detail: "Active comprehensive policy confirmed → OK",
    },
  },
  {
    id: "stage-4-paper-4-puc",
    stage: 4,
    stageTitle: "AI Document Verification (4 Papers → 5/5 OK)",
    stageTimeRange: "1:05–1:45",
    durationMs: 3_800,
    activeTab: "papers",
    showCaseLogs: false,
    activeRole: "seller",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 4,
    scanningPaperLabel: null,
    spotlightTarget: "papers-stream",
    spotlightCaption: "Paper 4 of 4 Verified · PUC Certificate (Valid emission certificate → OK)",
    talkingCueLine1:
      "Paper 4 of 4: Valid PUC emission certificate verified — all 4 uploaded papers pass AI & deterministic rule checks.",
    talkingCueLine2:
      "Watch all 5 mandatory RTO checks flip to 5/5 OK right now.",
    toastBanner: {
      title: "4/4 Verified · PUC Certificate",
      detail: "All 4 documents verified · 5/5 RTO Checks Green",
    },
  },
  {
    id: "stage-4-five-of-five",
    stage: 4,
    stageTitle: "AI Document Verification (4 Papers → 5/5 OK)",
    stageTimeRange: "1:05–1:45",
    durationMs: 6_500,
    activeTab: "rto",
    showCaseLogs: false,
    activeRole: "buyer",
    escrowPhase: "held",
    sellerJoined: true,
    verifiedPapersCount: 4,
    scanningPaperLabel: null,
    spotlightTarget: "mandatory-checks",
    spotlightCaption: "5/5 Green Checks OK · Escrow auto-release rule gate is now satisfied",
    talkingCueLine1:
      "All 5 mandatory checks — RC & Chassis, Loan NOC, Fines & UPI, Insurance, and PUC — are now 5/5 Green OK.",
    talkingCueLine2:
      "Because ₹6,49,500 is already locked in escrow, GaadiClear immediately triggers autonomous payout to the seller.",
  },

  // Stage 5 (1:45–2:10) — Autonomous Escrow Payout & UTR Receipt
  {
    id: "stage-5-autonomous-payout",
    stage: 5,
    stageTitle: "Autonomous Escrow Payout & UTR Receipt",
    stageTimeRange: "1:45–2:10",
    durationMs: 16_000,
    activeTab: "receipt",
    showCaseLogs: false,
    activeRole: "buyer",
    escrowPhase: "released",
    sellerJoined: true,
    verifiedPapersCount: 4,
    scanningPaperLabel: null,
    spotlightTarget: "receipt-panel",
    spotlightCaption: "RELEASED_TO_SELLER · Vehicle SOLD · UTR HDFCR520261209884723 · ₹6,49,500",
    talkingCueLine1:
      "Escrow auto-releases ₹6,49,500 to Seller Rajesh Sharma (RELEASED_TO_SELLER), stamps the car SOLD, and issues UTR HDFCR520261209884723.",
    talkingCueLine2:
      "Both buyer and seller immediately receive this downloadable Official Settlement Receipt showing the exact ₹7,00,000 breakdown.",
    toastBanner: {
      title: "Auto-Released ₹6,49,500 to Seller",
      detail: `Vehicle SOLD · UTR ${AUTO_DEMO_UTR}`,
    },
  },

  // Stage 6 (2:10–2:30) — Tamper-Proof Audit Trail
  {
    id: "stage-6-audit-trail",
    stage: 6,
    stageTitle: "Tamper-Proof Audit Trail",
    stageTimeRange: "2:10–2:30",
    durationMs: 14_000,
    activeTab: "receipt",
    showCaseLogs: true,
    activeRole: "buyer",
    escrowPhase: "released",
    sellerJoined: true,
    verifiedPapersCount: 4,
    scanningPaperLabel: null,
    spotlightTarget: "case-logs-panel",
    spotlightCaption: "Complete Chronological Audit Trail · Deal Created → Escrow → 4 Papers → Auto-Payout",
    talkingCueLine1:
      "Finally, the append-only Activity Log records every single milestone: Deal Created, ₹6,49,500 Locked, Seller Joined, 4 Papers Verified, and Auto-Release.",
    talkingCueLine2:
      "Zero manual chasing, zero fraud risk — that is GaadiClear's autonomous used-car escrow clearance end to end.",
  },
];

/** Returns the first beat index for a given 1-based stage number (1..6). */
export function getFirstBeatIndexForStage(stage: AutoDemoStageNumber): number {
  const idx = AUTO_DEMO_BEATS.findIndex((beat) => beat.stage === stage);
  return idx >= 0 ? idx : 0;
}

/** Returns the previous stage's starting beat index, or 0 if already on Stage 1. */
export function getPrevStageBeatIndex(currentBeatIndex: number): number {
  const currentBeat = AUTO_DEMO_BEATS[currentBeatIndex] ?? AUTO_DEMO_BEATS[0];
  const prevStage = Math.max(1, currentBeat.stage - 1) as AutoDemoStageNumber;
  return getFirstBeatIndexForStage(prevStage);
}

/** Returns the next stage's starting beat index, or null if already on Stage 6. */
export function getNextStageBeatIndex(currentBeatIndex: number): number | null {
  const currentBeat = AUTO_DEMO_BEATS[currentBeatIndex] ?? AUTO_DEMO_BEATS[0];
  if (currentBeat.stage >= 6) return null;
  const nextStage = (currentBeat.stage + 1) as AutoDemoStageNumber;
  return getFirstBeatIndexForStage(nextStage);
}

/** Computes scaled beat duration based on active speed multiplier (1x or 1.5x). */
export function getScaledBeatDurationMs(beat: AutoDemoBeatDefinition, speed: AutoDemoSpeed): number {
  return Math.max(1500, Math.round(beat.durationMs / speed));
}

const DEMO_TIMESTAMPS = {
  dealCreated: "2026-12-09T04:30:00.000Z",
  escrowLocked: "2026-12-09T04:32:10.000Z",
  sellerJoined: "2026-12-09T04:34:25.000Z",
  rcVerified: "2026-12-09T04:36:05.000Z",
  nocVerified: "2026-12-09T04:37:12.000Z",
  insuranceVerified: "2026-12-09T04:38:20.000Z",
  pucVerified: "2026-12-09T04:39:28.000Z",
  autoReleased: "2026-12-09T04:39:32.000Z",
} as const;

function buildDemoArtifacts(verifiedPapersCount: 0 | 1 | 2 | 3 | 4): IncomingArtifact[] {
  const baseChat: IncomingArtifact = {
    id: "demo-art-chat-1",
    format: "whatsapp_text",
    language: "en-IN",
    sender: "buyer",
    label: "Buyer Deal Confirmation (WhatsApp)",
    rawContent:
      `Agreed price ₹7,00,000 for ${AUTO_DEMO_CAR_NAME} (${AUTO_DEMO_VEHICLE_PLATE_FORMATTED}). ` +
      `Token ₹50,000 paid via UPI by ${AUTO_DEMO_BUYER_NAME}. Pending ₹500 traffic fine deducted cleanly; net escrow payable ₹6,49,500.`,
    sieModelUsed: SIE_MODELS.STRUCTURED_JSON,
  };

  const rcArtifact: IncomingArtifact = {
    id: "demo-rc-4723",
    format: "photo_ocr",
    language: "en-IN",
    sender: "seller",
    label: "RC Smart Card · MH 06 AK 4723 (OK)",
    rawContent:
      `FORM 23A CERTIFICATE OF REGISTRATION · REG NO: ${AUTO_DEMO_VEHICLE_PLATE} · ` +
      `MODEL: ${AUTO_DEMO_CAR_NAME} · CHASSIS: ${AUTO_DEMO_CHASSIS_FULL} (Last 5: ${AUTO_DEMO_CHASSIS_LAST_5}) · ` +
      `OWNER: ${AUTO_DEMO_SELLER_NAME} · HYPOTHECATION: HDFC BANK LTD · VERIFIED OK`,
    sieModelUsed: SIE_MODELS.PHOTO_OCR,
  };

  const nocArtifact: IncomingArtifact = {
    id: "demo-noc-4723",
    format: "pdf_doc",
    language: "en-IN",
    sender: "seller",
    label: "Form 35 Bank NOC · HDFC Bank (OK)",
    rawContent:
      `FORM 35 NOTICE OF TERMINATION OF HYPOTHECATION · BANK NOC · REG NO: ${AUTO_DEMO_VEHICLE_PLATE} · ` +
      `CHASSIS: ${AUTO_DEMO_CHASSIS_FULL} · FINANCIER: HDFC BANK LTD · AUTO LOAN CLOSED · ZERO DUES · VERIFIED OK`,
    sieModelUsed: SIE_MODELS.PDF_OCR,
  };

  const insuranceArtifact: IncomingArtifact = {
    id: "demo-ins-4723",
    format: "pdf_doc",
    language: "en-IN",
    sender: "seller",
    label: "Comprehensive Insurance Policy · Valid (OK)",
    rawContent:
      `MOTOR INSURANCE POLICY · COMPREHENSIVE COVER · REG NO: ${AUTO_DEMO_VEHICLE_PLATE} · ` +
      `INSURER: ICICI LOMBARD GENERAL INSURANCE · POLICY NO: IL-3001-472399 · Valid till: 18 Nov 2027 · ACTIVE OK`,
    sieModelUsed: SIE_MODELS.PDF_OCR,
  };

  const pucArtifact: IncomingArtifact = {
    id: "demo-puc-4723",
    format: "pdf_doc",
    language: "en-IN",
    sender: "seller",
    label: "PUC Emission Certificate · Valid (OK)",
    rawContent:
      `POLLUTION UNDER CONTROL (PUC) CERTIFICATE · REG NO: ${AUTO_DEMO_VEHICLE_PLATE} · ` +
      `EMISSION NORM: BHARAT STAGE VI · TEST RESULT: PASS · Valid till: 24 May 2027 · VERIFIED OK`,
    sieModelUsed: SIE_MODELS.PDF_OCR,
  };

  const list: IncomingArtifact[] = [baseChat];
  if (verifiedPapersCount >= 1) list.push(rcArtifact);
  if (verifiedPapersCount >= 2) list.push(nocArtifact);
  if (verifiedPapersCount >= 3) list.push(insuranceArtifact);
  if (verifiedPapersCount >= 4) list.push(pucArtifact);
  return list;
}

function buildDemoUploadedFiles(verifiedPapersCount: 0 | 1 | 2 | 3 | 4): UploadedDocumentMeta[] {
  const all: UploadedDocumentMeta[] = [
    {
      artifactId: "demo-rc-4723",
      filename: "RC_Smart_Card_MH06AK4723.pdf",
      mimeType: "application/pdf",
      sizeBytes: 248_320,
      uploadedByRole: "seller",
      uploadedAt: DEMO_TIMESTAMPS.rcVerified,
      storageBackend: "local",
    },
    {
      artifactId: "demo-noc-4723",
      filename: "Form35_HDFC_Bank_NOC_MH06AK4723.pdf",
      mimeType: "application/pdf",
      sizeBytes: 312_640,
      uploadedByRole: "seller",
      uploadedAt: DEMO_TIMESTAMPS.nocVerified,
      storageBackend: "local",
    },
    {
      artifactId: "demo-ins-4723",
      filename: "ICICI_Lombard_Insurance_MH06AK4723.pdf",
      mimeType: "application/pdf",
      sizeBytes: 418_910,
      uploadedByRole: "seller",
      uploadedAt: DEMO_TIMESTAMPS.insuranceVerified,
      storageBackend: "local",
    },
    {
      artifactId: "demo-puc-4723",
      filename: "PUC_Certificate_MH06AK4723.pdf",
      mimeType: "application/pdf",
      sizeBytes: 164_180,
      uploadedByRole: "seller",
      uploadedAt: DEMO_TIMESTAMPS.pucVerified,
      storageBackend: "local",
    },
  ];
  return all.slice(0, verifiedPapersCount);
}

function buildDemoAnalysis(beat: AutoDemoBeatDefinition): DealAnalysisResult {
  const rcOk = beat.verifiedPapersCount >= 1;
  const nocOk = beat.verifiedPapersCount >= 2;
  const insOk = beat.verifiedPapersCount >= 3;
  const pucOk = beat.verifiedPapersCount >= 4;
  const allCleared = rcOk && nocOk && insOk && pucOk;

  const ruleEvaluations: RuleEvaluation[] = [
    {
      rule_id: "CHASSIS_CROSS_MATCH",
      passed: true,
      confidence: rcOk ? 0.99 : 0.91,
      model_used: SIE_MODELS.PHOTO_OCR,
      reason: rcOk
        ? `RC Smart Card verified: Chassis …${AUTO_DEMO_CHASSIS_LAST_5} matches Vahan record for ${AUTO_DEMO_VEHICLE_PLATE_FORMATTED}.`
        : `Vahan record active for ${AUTO_DEMO_VEHICLE_PLATE_FORMATTED} (Chassis …${AUTO_DEMO_CHASSIS_LAST_5}); awaiting physical RC upload.`,
    },
    {
      rule_id: "RTO_NOC_MANDATORY",
      passed: nocOk,
      confidence: nocOk ? 0.98 : 0.96,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: nocOk
        ? "HDFC Bank Form 35 NOC verified via LightOnOCR. Hypothecation termination cleared."
        : "HDFC Bank hypothecation active on RC. Form 35 Bank NOC required before direct release.",
    },
    {
      rule_id: "CHALLAN_RECONCILED",
      passed: true,
      confidence: 0.97,
      model_used: SIE_MODELS.STRUCTURED_JSON,
      reason:
        "₹500 pending Panvel RTO traffic fine reconciled and auto-deducted from settlement.",
    },
    {
      rule_id: "SENDER_IDENTITY_VERIFIED",
      passed: true,
      confidence: 0.98,
      model_used: SIE_MODELS.RULE_DECIDER,
      reason: `₹50,000 token paid directly via UPI by verified buyer ${AUTO_DEMO_BUYER_NAME}.`,
    },
  ];

  const sieTrace: SieTraceStep[] = [
    {
      step: "Photo OCR (RC Smart Card)",
      model: SIE_MODELS.PHOTO_OCR,
      latency_ms: 412,
      status: rcOk ? "ok" : "warning",
      summary: rcOk
        ? `Matched RC Smart Card for ${AUTO_DEMO_VEHICLE_PLATE_FORMATTED} (Chassis …${AUTO_DEMO_CHASSIS_LAST_5}).`
        : "Standby — awaiting physical RC Smart Card image/PDF.",
    },
    {
      step: "PDF OCR (NOC, Insurance & PUC)",
      model: SIE_MODELS.PDF_OCR,
      latency_ms: 528,
      status: nocOk && insOk && pucOk ? "ok" : "warning",
      summary:
        nocOk && insOk && pucOk
          ? "Verified HDFC Bank Form 35 NOC, ICICI Lombard Insurance & BS-VI PUC Certificate."
          : "Standby — awaiting Form 35 NOC, Insurance & PUC PDFs.",
    },
    {
      step: "Deterministic RTO Rule Engine",
      model: SIE_MODELS.RULE_DECIDER,
      latency_ms: 184,
      status: allCleared ? "ok" : "blocked",
      summary: allCleared
        ? "All 5/5 RTO & escrow clearance gates passed (payout_unlocked = true)."
        : `${1 + beat.verifiedPapersCount}/5 checks passed — direct payout remains locked.`,
    },
    {
      step: "Outgoing Safety Guardrail",
      model: SIE_MODELS.GUARDRAIL,
      latency_ms: 146,
      status: "ok",
      summary: "All outgoing messages & receipt notifications verified SAFE.",
    },
  ];

  return {
    deal_id: AUTO_DEMO_DEAL_ID,
    case_title: `${AUTO_DEMO_CAR_NAME} (${AUTO_DEMO_VEHICLE_PLATE_FORMATTED})`,
    status: allCleared ? "READY_FOR_APPROVAL" : "HOLD_RULE_VIOLATION",
    requires_human_approval: true,
    vehicle_match: {
      matched_record_id: "VAHAN-MH06-4723",
      registration_number: AUTO_DEMO_VEHICLE_PLATE,
      model_name: AUTO_DEMO_CAR_NAME,
      chassis_last_5: AUTO_DEMO_CHASSIS_LAST_5,
      chassis_cross_doc_match: true,
      match_confidence: allCleared ? 0.99 : rcOk ? 0.96 : 0.88,
      source_reference: `Vahan Parivahan Registry · Panvel RTO (MH-06) · Chassis ${AUTO_DEMO_CHASSIS_FULL}`,
    },
    extracted_records: {
      agreed_price_inr: AUTO_DEMO_DEAL_PRICE_INR,
      token_paid_upi_inr: AUTO_DEMO_TOKEN_PAID_INR,
      upi_utr: "UPI432198765001",
      upi_sender_name: AUTO_DEMO_BUYER_NAME,
      pending_echallans: [
        {
          challan_no: "MH06EC20264723",
          violation: "No-Parking Challan (Panvel RTO)",
          amount_inr: AUTO_DEMO_FINES_INR,
          status: "UNPAID",
        },
      ],
      hypothecation: {
        active_on_rc: true,
        financier: "HDFC Bank Ltd",
        form_35_noc_verified: nocOk,
      },
      pii_redacted_fields: [
        "Address: Panvel, Navi Mumbai",
        "Phone: +91-98XXXXXX23",
        "Aadhaar: XXXX-XXXX-4723",
      ],
    },
    rule_evaluations: ruleEvaluations,
    escrow_calculation: {
      gross_balance_inr: AUTO_DEMO_DEAL_PRICE_INR - AUTO_DEMO_TOKEN_PAID_INR,
      deductions_inr: AUTO_DEMO_FINES_INR,
      net_payable_on_clearance_inr: AUTO_DEMO_NET_PAYABLE_INR,
      payout_unlocked: allCleared,
    },
    outgoing_message: {
      language: "en-IN",
      guardrail_model: SIE_MODELS.GUARDRAIL,
      guardrail_passed: true,
      text: allCleared
        ? `All 5 RTO checks for ${AUTO_DEMO_CAR_NAME} (${AUTO_DEMO_VEHICLE_PLATE_FORMATTED}) are green. Escrow payout of ₹6,49,500 is ready for instant release to ${AUTO_DEMO_SELLER_NAME}.`
        : `Deal Room ${AUTO_DEMO_SHARE_CODE} for ${AUTO_DEMO_CAR_NAME} (${AUTO_DEMO_VEHICLE_PLATE_FORMATTED}) has ₹6,49,500 protected in escrow. Please upload RC, Form 35 NOC, Insurance & PUC to release payout.`,
    },
    sie_trace: sieTrace,
  };
}

function buildDemoEscrowReceipt(): OfficialReceiptRecord {
  return {
    receiptId: "GC-RCPT-ESCROW-4723",
    caseId: AUTO_DEMO_CASE_ID,
    dealId: AUTO_DEMO_DEAL_ID,
    regNumber: AUTO_DEMO_VEHICLE_PLATE,
    carModel: AUTO_DEMO_CAR_NAME,
    chassisLast5: AUTO_DEMO_CHASSIS_LAST_5,
    shareCode: AUTO_DEMO_SHARE_CODE,
    flowType: "BUYER_TO_ESCROW",
    amountInr: AUTO_DEMO_NET_PAYABLE_INR,
    fullDealBalanceInr: AUTO_DEMO_NET_PAYABLE_INR,
    agreedPriceInr: AUTO_DEMO_DEAL_PRICE_INR,
    tokenPaidInr: AUTO_DEMO_TOKEN_PAID_INR,
    challanFinesInr: AUTO_DEMO_FINES_INR,
    transactionRef: AUTO_DEMO_ESCROW_PAYMENT_ID,
    orderId: AUTO_DEMO_ESCROW_ORDER_ID,
    sellerName: AUTO_DEMO_SELLER_NAME,
    buyerName: AUTO_DEMO_BUYER_NAME,
    brokerName: AUTO_DEMO_BROKER_NAME,
    sellerEmail: AUTO_DEMO_SELLER_EMAIL,
    buyerEmail: AUTO_DEMO_BUYER_EMAIL,
    brokerEmail: AUTO_DEMO_BROKER_EMAIL,
    dealSold: false,
    recipients: [
      { role: "Buyer", email: AUTO_DEMO_BUYER_EMAIL, bucket: "to" },
      { role: "Seller", email: AUTO_DEMO_SELLER_EMAIL, bucket: "cc" },
      { role: "Broker", email: AUTO_DEMO_BROKER_EMAIL, bucket: "cc" },
    ],
    to: [AUTO_DEMO_BUYER_EMAIL],
    cc: [AUTO_DEMO_SELLER_EMAIL, AUTO_DEMO_BROKER_EMAIL],
    signatureHash: "sha256:9f84c2a17b3e0d6f4a8120c7e51b934d8e2c7a4723",
    timestamp: DEMO_TIMESTAMPS.escrowLocked,
    deliveryMode: "LOGGED_AND_READY",
    deliveryNote: "Advance Escrow Hold receipt generated for ₹6,49,500.",
  };
}

function buildDemoSettlementReceipt(): OfficialReceiptRecord {
  return {
    receiptId: "GC-RCPT-UTR-4723",
    caseId: AUTO_DEMO_CASE_ID,
    dealId: AUTO_DEMO_DEAL_ID,
    regNumber: AUTO_DEMO_VEHICLE_PLATE,
    carModel: AUTO_DEMO_CAR_NAME,
    chassisLast5: AUTO_DEMO_CHASSIS_LAST_5,
    shareCode: AUTO_DEMO_SHARE_CODE,
    flowType: "ESCROW_TO_SELLER",
    amountInr: AUTO_DEMO_NET_PAYABLE_INR,
    fullDealBalanceInr: AUTO_DEMO_NET_PAYABLE_INR,
    agreedPriceInr: AUTO_DEMO_DEAL_PRICE_INR,
    tokenPaidInr: AUTO_DEMO_TOKEN_PAID_INR,
    challanFinesInr: AUTO_DEMO_FINES_INR,
    transactionRef: AUTO_DEMO_UTR,
    orderId: AUTO_DEMO_ESCROW_ORDER_ID,
    sellerName: AUTO_DEMO_SELLER_NAME,
    buyerName: AUTO_DEMO_BUYER_NAME,
    brokerName: AUTO_DEMO_BROKER_NAME,
    sellerEmail: AUTO_DEMO_SELLER_EMAIL,
    buyerEmail: AUTO_DEMO_BUYER_EMAIL,
    brokerEmail: AUTO_DEMO_BROKER_EMAIL,
    dealSold: true,
    recipients: [
      { role: "Seller", email: AUTO_DEMO_SELLER_EMAIL, bucket: "to" },
      { role: "Buyer", email: AUTO_DEMO_BUYER_EMAIL, bucket: "cc" },
      { role: "Broker", email: AUTO_DEMO_BROKER_EMAIL, bucket: "cc" },
    ],
    to: [AUTO_DEMO_SELLER_EMAIL],
    cc: [AUTO_DEMO_BUYER_EMAIL, AUTO_DEMO_BROKER_EMAIL],
    signatureHash: "sha256:4a7c89f2e10b6d3c55f1a8e094723b12c9e7d64950",
    timestamp: DEMO_TIMESTAMPS.autoReleased,
    deliveryMode: "SENT_VIA_RESEND",
    deliveryNote: `Autonomous escrow payout settled via UTR ${AUTO_DEMO_UTR}. Vehicle stamped SOLD.`,
  };
}

function buildDemoLogs(beat: AutoDemoBeatDefinition): CaseAuditLogEntry[] {
  const entries: CaseAuditLogEntry[] = [
    {
      id: "demo-log-1-created",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.dealCreated,
      role: "buyer",
      actorRole: "BUYER",
      actorEmail: AUTO_DEMO_BUYER_EMAIL,
      actorName: AUTO_DEMO_BUYER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "Deal Room Created · Duplicate-Plate Guard Passed",
      details: `${AUTO_DEMO_VEHICLE_PLATE_FORMATTED} (${AUTO_DEMO_CAR_NAME}) opened at ₹7,00,000 (Token ₹50,000 · Fines ₹500 · Net Escrow ₹6,49,500). Share Code ${AUTO_DEMO_SHARE_CODE} issued with verified emails.`,
      verdict: "VERIFIED_MATCH",
      verdictReason: "Unique registration plate verified; signed-in buyer identity & emails locked.",
    },
  ];

  if (beat.escrowPhase === "held" || beat.escrowPhase === "released") {
    entries.push({
      id: "demo-log-2-escrow-locked",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.escrowLocked,
      role: "buyer",
      actorRole: "BUYER",
      actorEmail: AUTO_DEMO_BUYER_EMAIL,
      actorName: AUTO_DEMO_BUYER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "₹6,49,500 Locked in Escrow (HELD_IN_ESCROW)",
      details: `Buyer ${AUTO_DEMO_BUYER_NAME} locked full net balance ₹6,49,500 into protected GaadiClear Escrow (Ref #${AUTO_DEMO_ESCROW_PAYMENT_ID}) prior to paper verification.`,
      verdict: "VERIFIED_MATCH",
      verdictReason: "Full net escrow balance confirmed; direct release remains locked until 5/5 checks pass.",
    });
  }

  if (beat.sellerJoined) {
    entries.push({
      id: "demo-log-3-seller-joined",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.sellerJoined,
      role: "seller",
      actorRole: "SELLER",
      actorEmail: AUTO_DEMO_SELLER_EMAIL,
      actorName: AUTO_DEMO_SELLER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "Participant Joined as Seller",
      details: `${AUTO_DEMO_SELLER_NAME} (${AUTO_DEMO_SELLER_EMAIL}) joined Deal Room ${AUTO_DEMO_SHARE_CODE} as Seller.`,
      verdict: "VERIFIED_MATCH",
      verdictReason: `Authenticated Seller identity verified via 10-character Share Code ${AUTO_DEMO_SHARE_CODE}.`,
    });
  }

  if (beat.verifiedPapersCount >= 1) {
    entries.push({
      id: "demo-log-4-rc",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.rcVerified,
      role: "seller",
      actorRole: "SELLER",
      actorEmail: AUTO_DEMO_SELLER_EMAIL,
      actorName: AUTO_DEMO_SELLER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "Paper Verified · RC Smart Card (OK)",
      details: `GLM-OCR matched RC Smart Card for ${AUTO_DEMO_VEHICLE_PLATE_FORMATTED} — Chassis …${AUTO_DEMO_CHASSIS_LAST_5} verified against Vahan Car Kundli.`,
      verdict: "VERIFIED_MATCH",
      verdictReason: "Chassis & registration cross-check passed zero-trust firewall.",
    });
  }

  if (beat.verifiedPapersCount >= 2) {
    entries.push({
      id: "demo-log-5-noc",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.nocVerified,
      role: "seller",
      actorRole: "SELLER",
      actorEmail: AUTO_DEMO_SELLER_EMAIL,
      actorName: AUTO_DEMO_SELLER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "Paper Verified · Form 35 Bank NOC (OK)",
      details: "LightOnOCR verified HDFC Bank Form 35 NOC — active hypothecation terminated with zero dues.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Mandatory Form 35 hypothecation termination gate cleared.",
    });
  }

  if (beat.verifiedPapersCount >= 3) {
    entries.push({
      id: "demo-log-6-insurance",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.insuranceVerified,
      role: "seller",
      actorRole: "SELLER",
      actorEmail: AUTO_DEMO_SELLER_EMAIL,
      actorName: AUTO_DEMO_SELLER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "Paper Verified · Insurance Policy (OK)",
      details: "ICICI Lombard comprehensive vehicle insurance confirmed active until 18 Nov 2027.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "Active comprehensive policy matches MH 06 AK 4723.",
    });
  }

  if (beat.verifiedPapersCount >= 4) {
    entries.push({
      id: "demo-log-7-puc",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.pucVerified,
      role: "seller",
      actorRole: "SELLER",
      actorEmail: AUTO_DEMO_SELLER_EMAIL,
      actorName: AUTO_DEMO_SELLER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "Paper Verified · PUC Certificate (OK) → 5/5 Checks Green",
      details: "Valid BS-VI PUC emission certificate verified until 24 May 2027. All 5/5 RTO checks are now green.",
      verdict: "VERIFIED_MATCH",
      verdictReason: "All 5 mandatory vehicle clearance gates passed.",
    });
  }

  if (beat.escrowPhase === "released") {
    entries.push({
      id: "demo-log-8-auto-release",
      caseId: AUTO_DEMO_CASE_ID,
      createdAt: DEMO_TIMESTAMPS.autoReleased,
      role: "buyer",
      actorRole: "BUYER",
      actorEmail: AUTO_DEMO_BUYER_EMAIL,
      actorName: AUTO_DEMO_BUYER_NAME,
      shareCode: AUTO_DEMO_SHARE_CODE,
      action: "₹6,49,500 Auto-Released to Seller · Vehicle SOLD",
      details: `Autonomous escrow payout of ₹6,49,500 settled to ${AUTO_DEMO_SELLER_NAME} (RELEASED_TO_SELLER) · UTR ${AUTO_DEMO_UTR} · Deal permanently locked SOLD.`,
      verdict: "VERIFIED_MATCH",
      verdictReason: "5/5 verified checks triggered autonomous escrow release & signed UTR receipt.",
    });
  }

  return entries;
}

/**
 * Pure deterministic snapshot generator for any beat index in AUTO_DEMO_BEATS.
 * Zero network calls, zero localStorage mutations, zero Supabase side effects.
 */
export function buildAutoDemoSnapshot(beatIndex: number): AutoDemoSnapshot {
  const safeIndex = Math.max(0, Math.min(AUTO_DEMO_BEATS.length - 1, beatIndex));
  const beat = AUTO_DEMO_BEATS[safeIndex];
  const artifacts = buildDemoArtifacts(beat.verifiedPapersCount);
  const uploadedFiles = buildDemoUploadedFiles(beat.verifiedPapersCount);
  const analysis = buildDemoAnalysis(beat);
  const isSold = beat.escrowPhase === "released";
  const soldAt = isSold ? DEMO_TIMESTAMPS.autoReleased : null;

  const verifiedDocs: VerifiedDocsSnapshot = {
    rcVerified: beat.verifiedPapersCount >= 1,
    nocVerified: beat.verifiedPapersCount >= 2,
    insuranceVerified: beat.verifiedPapersCount >= 3,
    pucVerified: beat.verifiedPapersCount >= 4,
    uploadedItems: artifacts.slice(1),
    updatedAt: DEMO_TIMESTAMPS.pucVerified,
  };

  const escrowStatus: EscrowPaymentStatus | undefined =
    beat.escrowPhase === "released"
      ? "RELEASED_TO_SELLER"
      : beat.escrowPhase === "held"
      ? "HELD_IN_ESCROW"
      : undefined;

  const escrowOfficialReceipt =
    beat.escrowPhase === "held" || beat.escrowPhase === "released"
      ? buildDemoEscrowReceipt()
      : null;

  const payoutOfficialReceipt =
    beat.escrowPhase === "released" ? buildDemoSettlementReceipt() : null;

  const receipts: OfficialReceiptRecord[] = [];
  if (payoutOfficialReceipt) receipts.push(payoutOfficialReceipt);
  if (escrowOfficialReceipt) receipts.push(escrowOfficialReceipt);

  const escrowFunding: EscrowFundingState | null =
    beat.escrowPhase === "held" || beat.escrowPhase === "released"
      ? {
          paymentId: AUTO_DEMO_ESCROW_PAYMENT_ID,
          orderId: AUTO_DEMO_ESCROW_ORDER_ID,
          verifiedAt: DEMO_TIMESTAMPS.escrowLocked,
          mockMode: true,
          gatewayAmountInr: AUTO_DEMO_NET_PAYABLE_INR,
          fullDealBalanceInr: AUTO_DEMO_NET_PAYABLE_INR,
          escrowLockedAmount: AUTO_DEMO_NET_PAYABLE_INR,
          escrowStatus,
        }
      : null;

  const payoutReceipt: ClientAuditReceipt | null =
    beat.escrowPhase === "released"
      ? {
          receipt_id: AUTO_DEMO_UTR,
          action: "RELEASE_ESCROW",
          approved_at: DEMO_TIMESTAMPS.autoReleased,
          hash_algorithm: "SHA-256",
          snapshot_hash: "4a7c89f2e10b6d3c55f1a8e094723b12c9e7d64950",
          net_payable_inr: AUTO_DEMO_NET_PAYABLE_INR,
        }
      : null;

  const customCase: CustomCaseRecord = {
    id: AUTO_DEMO_CASE_ID,
    caseNumber: 99,
    title: `${AUTO_DEMO_CAR_NAME} · Auto Demo`,
    vehicleNumber: AUTO_DEMO_VEHICLE_PLATE,
    carName: AUTO_DEMO_CAR_NAME,
    sellerName: AUTO_DEMO_SELLER_NAME,
    buyerName: AUTO_DEMO_BUYER_NAME,
    brokerName: AUTO_DEMO_BROKER_NAME,
    sellerEmail: AUTO_DEMO_SELLER_EMAIL,
    buyerEmail: AUTO_DEMO_BUYER_EMAIL,
    brokerEmail: AUTO_DEMO_BROKER_EMAIL,
    agreedPriceInr: AUTO_DEMO_DEAL_PRICE_INR,
    tokenPaidInr: AUTO_DEMO_TOKEN_PAID_INR,
    sellerNote:
      "Isolated Auto Demo Walkthrough — zero Supabase writes. HDFC Bank loan closed; RC, Form 35 NOC, Insurance & PUC verified.",
    createdAt: DEMO_TIMESTAMPS.dealCreated,
    userId: AUTO_DEMO_BUYER_USER_ID,
    userEmail: AUTO_DEMO_BUYER_EMAIL,
    creatorRole: "buyer",
    shareCode: AUTO_DEMO_SHARE_CODE,
    buyerUserId: AUTO_DEMO_BUYER_USER_ID,
    sellerUserId: beat.sellerJoined ? AUTO_DEMO_SELLER_USER_ID : null,
    buyerCanEdit: true,
    sellerCanEdit: false,
    loanCleared: beat.verifiedPapersCount >= 2,
    dealStatus: isSold ? "SOLD" : "ACTIVE",
    soldAt,
    escrowStatus,
    escrowLockedAmount:
      beat.escrowPhase === "held" || beat.escrowPhase === "released"
        ? AUTO_DEMO_NET_PAYABLE_INR
        : undefined,
    verifiedDocs,
    uploadedArtifacts: artifacts.slice(1),
    uploadedFiles,
    caseReceipts: receipts,
  };

  const preset: DemoCasePreset = {
    id: AUTO_DEMO_CASE_ID,
    badge: "Auto Demo",
    title: `${AUTO_DEMO_CAR_NAME} (${AUTO_DEMO_VEHICLE_PLATE_FORMATTED})`,
    subtitle: `Guided 6-Stage Escrow Walkthrough · ${AUTO_DEMO_BUYER_NAME} ↔ ${AUTO_DEMO_SELLER_NAME}`,
    artifacts,
    expectedResult: analysis,
  };

  const logs = buildDemoLogs(beat);
  const greenChecksCount = 1 + beat.verifiedPapersCount;

  return {
    beatIndex: safeIndex,
    beat,
    preset,
    customCase,
    analysis,
    artifacts,
    uploadedFiles,
    verifiedDocs,
    escrowFunding,
    escrowOfficialReceipt,
    payoutOfficialReceipt,
    payoutReceipt,
    receipts,
    logs,
    isSold,
    soldAt,
    activeRole: beat.activeRole,
    activeUserId:
      beat.activeRole === "seller" ? AUTO_DEMO_SELLER_USER_ID : AUTO_DEMO_BUYER_USER_ID,
    greenChecksCount,
  };
}
