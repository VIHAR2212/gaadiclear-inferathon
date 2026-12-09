/**
 * Pure deterministic timing & state choreography engine for the 115-second
 * Google-Keynote-style GaadiClear Split-Screen Product Commercial (/commercial).
 *
 * Kept 100% pure (no DOM or React dependencies) so every act boundary, camera zoom,
 * cursor waypoint, hold window, and clean/bg URL mode is unit-tested directly.
 */

export const COMMERCIAL_TOTAL_SECONDS = 115;

export interface CommercialActDefinition {
  id: number;
  code: string;
  label: string;
  pillText: string;
  startSec: number;
  endSec: number;
  holdStartSec: number;
}

export const COMMERCIAL_ACTS: readonly CommercialActDefinition[] = [
  {
    id: 1,
    code: "01",
    label: "Brand Opening",
    pillText: "01 · BRAND OPENING",
    startSec: 0,
    endSec: 15,
    holdStartSec: 12.5,
  },
  {
    id: 2,
    code: "02",
    label: "Advance Escrow Lock",
    pillText: "02 · ADVANCE ESCROW LOCK",
    startSec: 15,
    endSec: 38,
    holdStartSec: 36,
  },
  {
    id: 3,
    code: "03",
    label: "Share Code Handoff",
    pillText: "03 · SHARE CODE HANDOFF",
    startSec: 38,
    endSec: 58,
    holdStartSec: 56,
  },
  {
    id: 4,
    code: "04",
    label: "Security Firewall",
    pillText: "04 · SECURITY FIREWALL",
    startSec: 58,
    endSec: 76,
    holdStartSec: 73.5,
  },
  {
    id: 5,
    code: "05",
    label: "9-Model SIE Audit",
    pillText: "05 · 9-MODEL SIE AUDIT",
    startSec: 76,
    endSec: 97,
    holdStartSec: 95,
  },
  {
    id: 6,
    code: "06",
    label: "Autonomous Settlement",
    pillText: "06 · AUTONOMOUS SETTLEMENT",
    startSec: 97,
    endSec: 115,
    holdStartSec: 112.5,
  },
] as const;

export const COMMERCIAL_DEAL = {
  plateDisplay: "MH 06 AK 4723",
  plateCompact: "MH06AK4723",
  vehicleName: "Kia Seltos HTX · 2021",
  chassisLast5: "73469",
  wrongChassisLast5: "99102",
  rtoOffice: "MH-06 Raigad RTO (Maharashtra)",
  financier: "HDFC Bank Auto Loans",
  agreedPriceInr: 700_000,
  tokenPaidInr: 50_000,
  finesInr: 500,
  netEscrowInr: 649_500,
  shareCode: "GCZGQQNT58",
  buyerName: "Aditya Joshi",
  buyerEmail: "aditya.joshi@gaadiclear.in",
  sellerName: "Rajesh Sharma",
  sellerEmail: "rajesh.sharma@gaadiclear.in",
  brokerLabel: "GaadiClear Escrow Desk",
  utrNumber: "UTRGC26094723S1",
  receiptId: "RCPT-GC4723-UTR",
  escrowOrderId: "order_rzp_GC4723",
  escrowPaymentId: "pay_rzp_649500HOLD",
  deployUrl: "gaadiclear-inferathon.vercel.app",
} as const;

export interface SieSpecialistModelItem {
  id: string;
  role: string;
  modelSlug: string;
  completeAtSec: number;
  verdict: string;
}

export const SIE_SPECIALIST_MODELS: readonly SieSpecialistModelItem[] = [
  {
    id: "photo-ocr",
    role: "OCR Extractor (Photo / RC)",
    modelSlug: "zai-org/GLM-OCR",
    completeAtSec: 84.4,
    verdict: "Chassis ...73469 matched",
  },
  {
    id: "pdf-ocr",
    role: "PDF Document Extractor",
    modelSlug: "lightonai/LightOnOCR-2-1B",
    completeAtSec: 85.4,
    verdict: "4 PDFs parsed cleanly",
  },
  {
    id: "chassis-reranker",
    role: "Chassis & Vehicle Matcher",
    modelSlug: "Qwen/Qwen3-Reranker-4B",
    completeAtSec: 86.5,
    verdict: "0.99 cross-doc match",
  },
  {
    id: "json-reasoner",
    role: "Structured Ledger Reasoner",
    modelSlug: "Qwen/Qwen3.8-27B-FP8",
    completeAtSec: 87.6,
    verdict: "₹6,49,500 verified",
  },
  {
    id: "noc-auditor",
    role: "Hypothecation & Form 35 Auditor",
    modelSlug: "deberta-v3-large-zeroshot-v2.0",
    completeAtSec: 88.8,
    verdict: "HDFC loan closed (Rule 61)",
  },
  {
    id: "challan-ledger",
    role: "Parivahan Challan Ledger",
    modelSlug: "deberta-v3-large · e-Challan",
    completeAtSec: 89.9,
    verdict: "₹500 fine reconciled",
  },
  {
    id: "policy-puc",
    role: "Insurance & PUC Expiry Validator",
    modelSlug: "Qwen3.8-27B · Policy Guard",
    completeAtSec: 91.0,
    verdict: "Valid till 2027 · BS-VI OK",
  },
  {
    id: "pii-redactor",
    role: "Named Entity & PII Redactor",
    modelSlug: "numind/NuNER_Zero-span",
    completeAtSec: 92.1,
    verdict: "Owner PII masked",
  },
  {
    id: "safety-guard",
    role: "Outgoing Safety Guardrail",
    modelSlug: "Qwen/Qwen3Guard-Gen-4B",
    completeAtSec: 93.2,
    verdict: "All alerts policy-safe",
  },
] as const;

export interface CommercialAuditLogItem {
  id: string;
  timeLabel: string;
  actor: string;
  role: "BUYER" | "SELLER" | "SYSTEM" | "FIREWALL";
  action: string;
  detail: string;
  tone: "neutral" | "emerald" | "amber" | "crimson";
  appearAtSec: number;
}

export const COMMERCIAL_AUDIT_LOGS: readonly CommercialAuditLogItem[] = [
  {
    id: "log-1",
    timeLabel: "10:14:02",
    actor: "Aditya Joshi",
    role: "BUYER",
    action: "Deal Room Created · MH 06 AK 4723",
    detail: "Verified active email · Duplicate-plate lock enforced · Code GCZGQQNT58",
    tone: "neutral",
    appearAtSec: 21.5,
  },
  {
    id: "log-2",
    timeLabel: "10:14:19",
    actor: "Aditya Joshi",
    role: "BUYER",
    action: "Locked ₹6,49,500 in Escrow · HELD_IN_ESCROW",
    detail: "Agreed ₹7,00,000 − Token ₹50,000 − Fines ₹500 · Auto-releases on 5/5 checks",
    tone: "emerald",
    appearAtSec: 31.5,
  },
  {
    id: "log-3",
    timeLabel: "10:15:04",
    actor: "Rajesh Sharma",
    role: "SELLER",
    action: "Rajesh Sharma joined Deal Room GCZGQQNT58 as Seller",
    detail: "Seller View & Upload Mode active · Price & Payout controls locked",
    tone: "amber",
    appearAtSec: 47.0,
  },
  {
    id: "log-4",
    timeLabel: "10:16:11",
    actor: "Document Firewall",
    role: "FIREWALL",
    action: "REJECTED · wrong_chassis_RC.pdf",
    detail: "Chassis Mismatch (...99102 vs ...73469) & Metadata Tampering Detected · Funds frozen",
    tone: "crimson",
    appearAtSec: 64.5,
  },
  {
    id: "log-5",
    timeLabel: "10:18:22",
    actor: "Superlinked 9-Model SIE",
    role: "SYSTEM",
    action: "5/5 RTO & Physical Papers Verified Green",
    detail: "RC (...73469), HDFC Form 35 NOC, Comprehensive Insurance, BS-VI PUC, ₹500 Challan OK",
    tone: "emerald",
    appearAtSec: 93.4,
  },
  {
    id: "log-6",
    timeLabel: "10:18:24",
    actor: "GaadiClear Escrow Engine",
    role: "SYSTEM",
    action: "Auto-Released ₹6,49,500 to Seller · Vehicle Marked SOLD",
    detail: "Status RELEASED_TO_SELLER · UTRGC26094723S1 · Official receipt dispatched",
    tone: "emerald",
    appearAtSec: 98.2,
  },
] as const;

export interface CameraTransform {
  scale: number;
  translateXPercent: number;
  translateYPercent: number;
  focusSide: "full" | "left" | "right" | "both";
}

export interface CursorWaypoint {
  xPercent: number;
  yPercent: number;
  visible: boolean;
  clicking: boolean;
  label?: string;
}

export type EscrowCommercialStatus =
  | "UNFUNDED"
  | "HELD_IN_ESCROW"
  | "RELEASED_TO_SELLER";

export interface CommercialSnapshot {
  timeSec: number;
  progress: number;
  act: CommercialActDefinition;
  actProgress: number;
  isHolding: boolean;
  mode: "title_card" | "split_workspace" | "end_card";
  camera: CameraTransform;
  cursor: CursorWaypoint;
  // Left panel (Buyer / Broker POV) states
  leftTab: "deals" | "rto" | "pay" | "logs";
  showNewDealModal: boolean;
  emailVerifiedBadge: boolean;
  duplicateLockCallout: boolean;
  kundliLoaded: boolean;
  directPaySpotlight: boolean;
  escrowStatus: EscrowCommercialStatus;
  // Share code flight animation (0..1 during 39s..43.5s)
  shareCodeFlightProgress: number;
  // Right panel (Seller POV) states
  sellerJoined: boolean;
  sellerRestrictionSpotlight: boolean;
  sellerJoinLogToast: boolean;
  // Act 4 firewall rejection
  wrongFileUploading: boolean;
  firewallRejected: boolean;
  // Act 5 valid uploads + 9-model SIE telemetry
  uploadedValidDocCount: number; // 0..4
  showSieTelemetry: boolean;
  completedSieModelsCount: number; // 0..9
  checksGreenCount: number; // 1..5
  // Act 6 settlement, receipt & scrolling audit logs
  isSold: boolean;
  showUtrReceiptModal: boolean;
  showFullAuditScroll: boolean;
  auditScrollProgress: number; // 0..1
  visibleLogs: CommercialAuditLogItem[];
}

export interface CommercialQueryFlags {
  cleanMode: boolean;
  autoBgAudio: boolean;
}

/**
 * Parses URL query flags (`?clean=1`, `?bg=1`) deterministically for export modes.
 */
export function parseCommercialQueryParams(
  params: URLSearchParams | Record<string, string | string[] | undefined>
): CommercialQueryFlags {
  const read = (key: string): string => {
    if (params instanceof URLSearchParams) {
      return (params.get(key) || "").trim().toLowerCase();
    }
    const raw = params[key];
    const first = Array.isArray(raw) ? raw[0] : raw;
    return (first || "").trim().toLowerCase();
  };
  const cleanVal = read("clean");
  const bgVal = read("bg");
  return {
    cleanMode: cleanVal === "1" || cleanVal === "true",
    autoBgAudio: bgVal === "1" || bgVal === "true",
  };
}

function clamp01(n: number): number {
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function getActForTime(timeSec: number): CommercialActDefinition {
  const clamped = Math.max(0, Math.min(COMMERCIAL_TOTAL_SECONDS, timeSec));
  for (let i = COMMERCIAL_ACTS.length - 1; i >= 0; i--) {
    if (clamped >= COMMERCIAL_ACTS[i].startSec) {
      return COMMERCIAL_ACTS[i];
    }
  }
  return COMMERCIAL_ACTS[0];
}

function computeCameraTransform(t: number): CameraTransform {
  // Act 1 & End Card: full neutral frame
  if (t < 15 || t >= 108.5) {
    return { scale: 1, translateXPercent: 0, translateYPercent: 0, focusSide: "full" };
  }

  // Act 2 (15–38s): gentle zoom into Left Panel (Buyer/Broker POV) without clipping left border
  if (t < 38) {
    const zoomIn = smoothstep(15.2, 17.0, t);
    const zoomOut = smoothstep(36.2, 38.0, t);
    const k = zoomIn * (1 - zoomOut * 0.85);
    return {
      scale: lerp(1, 1.045, k),
      translateXPercent: lerp(0, 1.9, k),
      translateYPercent: lerp(0, 0.35, k),
      focusSide: k > 0.25 ? "left" : "both",
    };
  }

  // Act 3 (38–58s): 38–44s wide split for share code transfer, 44–56s gentle focus into Right Panel
  if (t < 58) {
    const zoomRight = smoothstep(43.8, 46.2, t);
    const relax = smoothstep(56.2, 58.0, t);
    const k = zoomRight * (1 - relax * 0.45);
    return {
      scale: lerp(1, 1.04, k),
      translateXPercent: lerp(0, -1.7, k),
      translateYPercent: lerp(0, 0.25, k),
      focusSide: k > 0.25 ? "right" : "both",
    };
  }

  // Act 4 (58–76s): focus Right on upload, then pull cleanly back to 1.0x full dual-POV proof
  if (t < 76) {
    const focusRight = smoothstep(58.5, 60.5, t);
    const pullWideForDualProof = smoothstep(65.0, 67.5, t);
    const k = focusRight * (1 - pullWideForDualProof);
    return {
      scale: lerp(1.0, 1.04, k),
      translateXPercent: lerp(0, -1.6, k),
      translateYPercent: lerp(0, 0.25, k),
      focusSide: k > 0.45 ? "right" : "both",
    };
  }

  // Act 5 (76–97s): subtle focus right during 4 PDF uploads, then clean 1.0x wide for 9-Model SIE telemetry
  if (t < 97) {
    const uploadFocus = smoothstep(76.2, 78.0, t) * (1 - smoothstep(82.0, 84.0, t));
    return {
      scale: 1 + uploadFocus * 0.035,
      translateXPercent: uploadFocus * -1.4,
      translateYPercent: uploadFocus * 0.2,
      focusSide: uploadFocus > 0.3 ? "right" : "both",
    };
  }

  // Act 6 (97–108.5s): synchronized dual-POV full composition
  return {
    scale: 1.0,
    translateXPercent: 0,
    translateYPercent: 0,
    focusSide: "both",
  };
}

interface Keyframe {
  t: number;
  x: number;
  y: number;
  click?: boolean;
  visible?: boolean;
  label?: string;
}

const CURSOR_KEYFRAMES: readonly Keyframe[] = [
  { t: 0, x: 50, y: 50, visible: false },
  { t: 15.6, x: 40, y: 24, visible: true },
  // Click "+ New Deal" in Left Panel
  { t: 16.6, x: 43, y: 21, click: true, visible: true, label: "+ New Deal" },
  // Select "Buyer" role inside New Deal modal
  { t: 18.2, x: 28, y: 40, click: true, visible: true, label: "Buyer" },
  // Hover verified email & duplicate lock
  { t: 20.5, x: 30, y: 55, visible: true },
  // Click Create & Run RTO Lookup
  { t: 22.6, x: 37, y: 74, click: true, visible: true, label: "Run RTO Check" },
  // Inspect Vahan Kundli card
  { t: 25.0, x: 26, y: 48, visible: true },
  // Click "4 Pay" tab BEFORE documents are uploaded
  { t: 26.8, x: 36, y: 31, click: true, visible: true, label: "4 Pay" },
  // Hover locked Direct Pay button briefly
  { t: 28.4, x: 36, y: 77, visible: true },
  // Move up and click "Lock ₹6,49,500 in Escrow"
  { t: 30.8, x: 38, y: 63, click: true, visible: true, label: "Lock ₹6,49,500" },
  // Hold steady after lock
  { t: 35.5, x: 38, y: 63, visible: true },
  // Act 3: Move to Share Code on Left Panel, then glide to Right Panel Join button
  { t: 38.8, x: 26, y: 26, click: true, visible: true, label: "Copy GCZGQQNT58" },
  { t: 43.2, x: 74, y: 44, visible: true },
  { t: 44.8, x: 75, y: 56, click: true, visible: true, label: "Join as Seller" },
  { t: 50.0, x: 74, y: 31, visible: true },
  { t: 56.0, x: 74, y: 31, visible: false },
  // Act 4: Seller uploads wrong_chassis_RC.pdf on Right Panel
  { t: 59.2, x: 64, y: 48, visible: true },
  { t: 61.5, x: 66, y: 50, click: true, visible: true, label: "Upload RC" },
  { t: 65.5, x: 66, y: 56, visible: true },
  { t: 73.0, x: 66, y: 56, visible: false },
  // Act 5: Seller uploads 4 authentic PDFs
  { t: 76.8, x: 63, y: 47, click: true, visible: true, label: "RC Smart Card" },
  { t: 78.4, x: 83, y: 47, click: true, visible: true, label: "Form 35 NOC" },
  { t: 80.0, x: 63, y: 61, click: true, visible: true, label: "Insurance PDF" },
  { t: 81.6, x: 83, y: 61, click: true, visible: true, label: "PUC Certificate" },
  { t: 84.0, x: 72, y: 72, visible: false },
  // Act 6: Hide cursor for cinematic settlement & end card
  { t: 115, x: 50, y: 50, visible: false },
];

function computeCursorWaypoint(t: number): CursorWaypoint {
  if (t < 15.5 || t >= 84.2) {
    return { xPercent: 50, yPercent: 50, visible: false, clicking: false };
  }
  let prev = CURSOR_KEYFRAMES[0];
  let next = CURSOR_KEYFRAMES[CURSOR_KEYFRAMES.length - 1];
  for (let i = 0; i < CURSOR_KEYFRAMES.length - 1; i++) {
    if (t >= CURSOR_KEYFRAMES[i].t && t <= CURSOR_KEYFRAMES[i + 1].t) {
      prev = CURSOR_KEYFRAMES[i];
      next = CURSOR_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, next.t - prev.t);
  const progress = smoothstep(0, 1, (t - prev.t) / span);
  const clicking =
    (Boolean(prev.click) && Math.abs(t - prev.t) < 0.45) ||
    (Boolean(next.click) && Math.abs(t - next.t) < 0.35);

  return {
    xPercent: lerp(prev.x, next.x, progress),
    yPercent: lerp(prev.y, next.y, progress),
    visible: prev.visible !== false,
    clicking,
    label: clicking ? (Math.abs(t - prev.t) < 0.45 ? prev.label : next.label) : undefined,
  };
}

/**
 * Computes the complete deterministic UI snapshot for any timestamp `timeSec` in [0, 115].
 */
export function getCommercialSnapshot(rawTimeSec: number): CommercialSnapshot {
  const t = Math.max(0, Math.min(COMMERCIAL_TOTAL_SECONDS, rawTimeSec));
  const act = getActForTime(t);
  const actDuration = Math.max(0.001, act.endSec - act.startSec);
  const actProgress = clamp01((t - act.startSec) / actDuration);
  const isHolding = t >= act.holdStartSec && t <= act.endSec;

  const mode: CommercialSnapshot["mode"] =
    t < 15 ? "title_card" : t >= 108.5 ? "end_card" : "split_workspace";

  // Left panel choreography (Buyer / Broker POV)
  const showNewDealModal = t >= 16.7 && t < 22.8;
  const emailVerifiedBadge = t >= 19.0;
  const duplicateLockCallout = t >= 20.4 && t < 22.8;
  const kundliLoaded = t >= 22.8;
  const leftTab: CommercialSnapshot["leftTab"] =
    t >= 103.5 && t < 108.5
      ? "logs"
      : t >= 26.8
      ? "pay"
      : kundliLoaded
      ? "rto"
      : "deals";
  const directPaySpotlight = t >= 27.2 && t < 30.8;

  const escrowStatus: EscrowCommercialStatus =
    t >= 97.6 ? "RELEASED_TO_SELLER" : t >= 31.1 ? "HELD_IN_ESCROW" : "UNFUNDED";

  // Act 3 share code flight from Left -> Right (39.0s .. 43.4s)
  const shareCodeFlightProgress =
    t >= 39.0 && t <= 43.6 ? smoothstep(39.0, 43.4, t) : 0;

  const sellerJoined = t >= 45.0;
  const sellerRestrictionSpotlight = t >= 47.0 && t < 58.0;
  const sellerJoinLogToast = t >= 49.0 && t < 57.5;

  // Act 4 document firewall rejection
  const wrongFileUploading = t >= 61.4 && t < 64.0;
  const firewallRejected = t >= 64.0 && t < 76.5;

  // Act 5 valid PDF uploads (1..4) and 9-model SIE telemetry
  let uploadedValidDocCount = 0;
  if (t >= 77.0) uploadedValidDocCount = 1;
  if (t >= 78.6) uploadedValidDocCount = 2;
  if (t >= 80.2) uploadedValidDocCount = 3;
  if (t >= 81.8) uploadedValidDocCount = 4;

  const showSieTelemetry = t >= 82.8 && t < 97.4;
  const completedSieModelsCount = SIE_SPECIALIST_MODELS.filter(
    (m) => t >= m.completeAtSec
  ).length;

  let checksGreenCount = 1; // Fines / UPI reconciled once Kundli loads
  if (t >= 85.4) checksGreenCount = 2; // RC verified
  if (t >= 88.8) checksGreenCount = 3; // Form 35 NOC verified
  if (t >= 91.0) checksGreenCount = 4; // Insurance verified
  if (t >= 93.2) checksGreenCount = 5; // PUC verified -> 5/5 OK!

  // Act 6 autonomous settlement, UTR receipt & audit log timeline
  const isSold = t >= 97.6;
  const showUtrReceiptModal = t >= 98.4 && t < 103.6;
  const showFullAuditScroll = t >= 103.6 && t < 108.5;
  const auditScrollProgress = showFullAuditScroll
    ? smoothstep(103.8, 107.8, t)
    : 0;

  const visibleLogs = COMMERCIAL_AUDIT_LOGS.filter((log) => t >= log.appearAtSec);

  return {
    timeSec: t,
    progress: clamp01(t / COMMERCIAL_TOTAL_SECONDS),
    act,
    actProgress,
    isHolding,
    mode,
    camera: computeCameraTransform(t),
    cursor: computeCursorWaypoint(t),
    leftTab,
    showNewDealModal,
    emailVerifiedBadge,
    duplicateLockCallout,
    kundliLoaded,
    directPaySpotlight,
    escrowStatus,
    shareCodeFlightProgress,
    sellerJoined,
    sellerRestrictionSpotlight,
    sellerJoinLogToast,
    wrongFileUploading,
    firewallRejected,
    uploadedValidDocCount,
    showSieTelemetry,
    completedSieModelsCount,
    checksGreenCount,
    isSold,
    showUtrReceiptModal,
    showFullAuditScroll,
    auditScrollProgress,
    visibleLogs,
  };
}

export function formatCommercialTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
