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
import type { OfficialReceiptRecord } from "@/lib/receipts/email-receipts";
import {
  parseUploadedDocumentsList,
  UploadedDocumentMeta,
} from "@/lib/documents/types";
import {
  formatIndianPlate,
  hasVerifiedInsuranceArtifact,
  hasVerifiedPucArtifact,
} from "@/lib/ui/plain-labels";
import {
  DirectPaymentClaim,
  DirectPaymentStatus,
  parseDirectPaymentClaim,
  parseDirectPaymentStatus,
} from "@/lib/rules/deal-guardrails";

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

export type CreatorRole = "broker" | "buyer" | "seller";
export type JoinRole = "broker" | "buyer" | "seller";
export type ActiveDealRole = "broker" | "buyer" | "seller";
export type DealParticipantRole = "creator" | "broker" | "buyer" | "seller" | "viewer";
export type DealCompletionStatus = "ACTIVE" | "SOLD";
export type EscrowPaymentStatus =
  | "HELD_IN_ESCROW"
  | "RELEASED_TO_SELLER"
  | "REFUNDED_TO_BUYER";

/**
 * Normalizes any Indian vehicle registration plate by uppercasing and stripping all
 * spaces/punctuation so "MH 12 DE 1203" and "MH12DE1203" compare as identical.
 */
export function normalizeVehiclePlateKey(raw: string): string {
  return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Standard conflict message shown whenever a user tries to create a second Deal Room
 * for a vehicle registration number that already has an active case.
 */
export function buildDuplicateVehicleError(vehicleNumber: string): string {
  const formatted = formatIndianPlate(normalizeVehiclePlateKey(vehicleNumber) || vehicleNumber);
  return `Case already exists for car number ${formatted}. Each vehicle can only have one active Deal Room—ask the creator for the 10-character Share Code to join.`;
}

/**
 * Checks whether a normalized registration plate already exists in any built-in demo case
 * or any existing custom deal case across all users. Returns the matched normalized plate
 * if found, or null when the vehicle number is free.
 */
export function findExistingVehiclePlateMatch(
  vehicleNumber: string,
  existingCustomCases: readonly Pick<CustomCaseRecord, "vehicleNumber">[],
  includeBuiltInDemos = true
): string | null {
  const normalizedTarget = normalizeVehiclePlateKey(vehicleNumber);
  if (!normalizedTarget) return null;

  if (includeBuiltInDemos) {
    for (const demo of Object.values(DEMO_CASE_PARTIES)) {
      if (normalizeVehiclePlateKey(demo.vehicleNumber) === normalizedTarget) {
        return normalizedTarget;
      }
    }
  }

  for (const item of existingCustomCases) {
    if (normalizeVehiclePlateKey(item.vehicleNumber) === normalizedTarget) {
      return normalizedTarget;
    }
  }

  return null;
}

export interface VerifiedDocsSnapshot {
  rcVerified: boolean;
  nocVerified: boolean;
  insuranceVerified: boolean;
  pucVerified: boolean;
  uploadedItems: IncomingArtifact[];
  updatedAt?: string;
  /**
   * Server-signed evidence attestations (see lib/security/evidence.ts). Verification flags are
   * only honored server-side when backed by a valid attestation for this deal.
   */
  evidence?: string[];
}

export interface CustomCaseRecord {
  id: string;
  caseNumber: number;
  title: string;
  vehicleNumber: string;
  carName: string;
  sellerName: string;
  buyerName: string;
  brokerName?: string;
  sellerEmail?: string;
  buyerEmail?: string;
  brokerEmail?: string;
  agreedPriceInr: number;
  tokenPaidInr: number;
  sellerNote: string;
  createdAt: string;
  userId: string;
  userEmail: string;
  creatorRole: CreatorRole;
  shareCode: string;
  brokerUserId?: string | null;
  buyerUserId: string | null;
  sellerUserId: string | null;
  buyerCanEdit: boolean;
  sellerCanEdit: boolean;
  loanCleared?: boolean;
  dealStatus?: DealCompletionStatus;
  soldAt?: string | null;
  escrowStatus?: EscrowPaymentStatus;
  escrowLockedAmount?: number;
  directPaymentStatus?: DirectPaymentStatus;
  directPaymentClaim?: DirectPaymentClaim | null;
  verifiedDocs?: VerifiedDocsSnapshot;
  clarificationState?: {
    clarificationResolved: boolean;
    upiConfirmed: boolean;
    selectedChallanSplit: "50_50" | "100_seller" | "0_buyer";
    confirmedAt?: string;
    attestation?: string;
  };
  caseReceipts?: OfficialReceiptRecord[];
  analysisJson?: DealAnalysisResult | null;
  uploadedArtifacts?: IncomingArtifact[];
  uploadedFiles?: UploadedDocumentMeta[];
  /** Server HMAC over the record's core terms & participants (offline cross-instance sync). */
  serverSignature?: string;
}

export interface NewCustomCaseInput {
  vehicleNumber: string;
  carName: string;
  sellerName?: string;
  buyerName?: string;
  brokerName?: string;
  sellerEmail?: string;
  buyerEmail?: string;
  brokerEmail?: string;
  agreedPriceInr: number;
  tokenPaidInr: number;
  sellerNote?: string;
  creatorRole?: CreatorRole;
  userId?: string;
  userEmail?: string;
  userName?: string;
  buyerCanEdit?: boolean;
  sellerCanEdit?: boolean;
}

export const CUSTOM_CASES_STORAGE_KEY = "gaadiclear.customCases.v1";
export const JOINED_ROLES_STORAGE_KEY = "gaadiclear.joinedRoles.v1";

const CUSTOM_CASE_ID_PATTERN = /^custom-[a-z0-9_-]{1,32}$/i;
const SHARE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SHARE_CODE_PATTERN = /^[A-Z0-9]{10}$/;

const OPTIONAL_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

export function sanitizeOptionalEmail(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().toLowerCase().slice(0, 160);
  return OPTIONAL_EMAIL_PATTERN.test(cleaned) ? cleaned : "";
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

function deterministicShareCode(seed: string): string {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    state ^= seed.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  let code = "GC";
  for (let i = 0; i < 8; i++) {
    state = Math.imul(state ^ (i + 17), 16777619);
    const idx = (state >>> 0) % SHARE_CODE_ALPHABET.length;
    code += SHARE_CODE_ALPHABET[idx];
  }
  return code;
}

/**
 * Generates a unique 10-character uppercase alphanumeric share code (e.g., GC8492X7A9).
 * Uses Web Crypto / Node Crypto when available.
 */
export function generateShareCode(): string {
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = "";
  for (let i = 0; i < 8; i++) {
    suffix += SHARE_CODE_ALPHABET[bytes[i] % SHARE_CODE_ALPHABET.length];
  }
  return `GC${suffix}`;
}

export function normalizeShareCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10);
}

export function isValidShareCode(raw: string): boolean {
  return SHARE_CODE_PATTERN.test(normalizeShareCode(raw));
}

export function isCustomCaseId(caseId?: string | null): boolean {
  if (!caseId) return false;
  return CUSTOM_CASE_ID_PATTERN.test(caseId.trim());
}

export function resolveUserDealRole(
  record: Pick<CustomCaseRecord, "userId" | "brokerUserId" | "buyerUserId" | "sellerUserId">,
  userId?: string | null
): DealParticipantRole {
  const uid = userId?.trim();
  if (!uid) {
    return record.userId ? "viewer" : "creator";
  }
  if (record.userId && record.userId === uid) return "creator";
  if (record.brokerUserId && record.brokerUserId === uid) return "broker";
  if (record.buyerUserId && record.buyerUserId === uid) return "buyer";
  if (record.sellerUserId && record.sellerUserId === uid) return "seller";
  if (!record.userId) return "creator";
  return "viewer";
}

export function canUserAccessDeal(
  record: Pick<CustomCaseRecord, "userId" | "brokerUserId" | "buyerUserId" | "sellerUserId">,
  userId?: string | null
): boolean {
  const uid = userId?.trim();
  if (!uid) return !record.userId;
  return (
    record.userId === uid ||
    record.brokerUserId === uid ||
    record.buyerUserId === uid ||
    record.sellerUserId === uid
  );
}

export function canUserEditDealTerms(
  record: Pick<
    CustomCaseRecord,
    | "userId"
    | "brokerUserId"
    | "buyerUserId"
    | "sellerUserId"
    | "buyerCanEdit"
    | "sellerCanEdit"
    | "dealStatus"
  >,
  userId?: string | null
): boolean {
  if (record.dealStatus === "SOLD") return false;
  const role = resolveUserDealRole(record, userId);
  if (role === "creator" || role === "broker") return true;
  if (role === "buyer") return record.buyerCanEdit;
  if (role === "seller") return record.sellerCanEdit;
  return false;
}

export function mergeArtifactsById(
  ...lists: Array<readonly IncomingArtifact[] | undefined | null>
): IncomingArtifact[] {
  const byId = new Map<string, IncomingArtifact>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.rawContent === "string"
      ) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values());
}

export function buildVerifiedDocsSnapshot(
  analysis: DealAnalysisResult | null | undefined,
  artifacts: readonly IncomingArtifact[],
  existing?: VerifiedDocsSnapshot | null
): VerifiedDocsSnapshot {
  const mergedItems = mergeArtifactsById(existing?.uploadedItems, artifacts).slice(-16);
  const ins = hasVerifiedInsuranceArtifact(mergedItems);
  const puc = hasVerifiedPucArtifact(mergedItems);
  const nocFromArtifact = mergedItems.some((art) => {
    const combined = `${art.label} ${art.rawContent}`;
    return (
      (/FORM\s*35|\bNOC\b|HYPOTHECATION\s+TERMINATED/i.test(combined) &&
        /\b(CLOSED|SETTLED|TERMINATED|NO\s+DUES|VERIFIED)\b/i.test(combined) &&
        !/\b(NOT\s+CLOSED|NOT\s+SETTLED|PENDING|REJECTED|DENIED)\b/i.test(combined)) ||
      art.id.startsWith("demo-noc-")
    );
  });

  const rcFromUploadedArtifact = mergedItems.some((art) => {
    const isUploaded =
      art.id.startsWith("upload-") ||
      art.id.endsWith("-synced-rc") ||
      art.id.startsWith("demo-rc-");
    if (!isUploaded) return false;
    const combined = `${art.label} ${art.rawContent}`;
    return /REG\s*NO\s*:|CHASSIS\s*:|FORM\s*23A?|CERTIFICATE\s+OF\s+REGISTRATION|RC\s+SMART\s+CARD|RC\s+CARD/i.test(
      combined
    );
  });

  const rcVerified = Boolean(existing?.rcVerified || rcFromUploadedArtifact);
  const nocVerified = Boolean(
    existing?.nocVerified ||
      nocFromArtifact ||
      analysis?.extracted_records?.hypothecation?.form_35_noc_verified
  );
  const insuranceVerified = Boolean(
    existing?.insuranceVerified || (ins.present && !ins.expired)
  );
  const pucVerified = Boolean(existing?.pucVerified || (puc.present && !puc.expired));

  return {
    rcVerified,
    nocVerified,
    insuranceVerified,
    pucVerified,
    uploadedItems: mergedItems,
    updatedAt: new Date().toISOString(),
    ...(existing?.evidence ? { evidence: existing.evidence } : {}),
  };
}

export function parseVerifiedDocsSnapshot(raw: unknown): VerifiedDocsSnapshot | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const rawItems = obj.uploadedItems ?? obj.uploaded_items;
  const uploadedItems = Array.isArray(rawItems)
    ? (rawItems as IncomingArtifact[])
        .filter(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.rawContent === "string"
        )
        .slice(-16)
    : [];

  return {
    rcVerified: Boolean(obj.rcVerified ?? obj.rc_verified),
    nocVerified: Boolean(obj.nocVerified ?? obj.noc_verified),
    insuranceVerified: Boolean(obj.insuranceVerified ?? obj.insurance_verified),
    pucVerified: Boolean(obj.pucVerified ?? obj.puc_verified),
    uploadedItems,
    ...(typeof obj.updatedAt === "string" && obj.updatedAt.trim()
      ? { updatedAt: obj.updatedAt.trim().slice(0, 40) }
      : {}),
    ...(parseEvidenceList(obj.evidence) ? { evidence: parseEvidenceList(obj.evidence) } : {}),
  };
}

/**
 * Keeps only well-formed signed evidence strings (signature checks happen server-side).
 */
export function parseEvidenceList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = Array.from(
    new Set(
      raw.filter(
        (item): item is string =>
          typeof item === "string" && item.length > 16 && item.length < 4096
      )
    )
  ).slice(-32);
  return items.length > 0 ? items : undefined;
}

export function mergeEvidenceLists(
  ...lists: Array<readonly string[] | undefined | null>
): string[] | undefined {
  const merged: string[] = [];
  for (const list of lists) {
    if (Array.isArray(list)) merged.push(...list);
  }
  return parseEvidenceList(merged);
}

export function parseCaseReceiptsList(raw: unknown): OfficialReceiptRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const byId = new Map<string, OfficialReceiptRecord>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    if (
      typeof obj.receiptId !== "string" ||
      typeof obj.caseId !== "string" ||
      typeof obj.regNumber !== "string" ||
      typeof obj.flowType !== "string" ||
      typeof obj.amountInr !== "number"
    ) {
      continue;
    }
    byId.set(obj.receiptId, entry as OfficialReceiptRecord);
  }
  const items = Array.from(byId.values()).slice(-20);
  return items.length > 0 ? items : undefined;
}

export function normalizeActiveDealRole(raw?: string | null): ActiveDealRole | null {
  const val = (raw || "").trim().toLowerCase();
  if (val === "broker" || val === "buyer" || val === "seller") {
    return val;
  }
  return null;
}

/**
 * Strictly resolves the active user's lowercase role ("broker" | "buyer" | "seller")
 * for a deal. Honors an explicit joined role override (e.g. joining via 10-char share
 * code as "seller") so a Seller NEVER defaults back to "broker" or "buyer".
 */
export function resolveActiveDealRole(
  record: Pick<
    CustomCaseRecord,
    "userId" | "creatorRole" | "brokerUserId" | "buyerUserId" | "sellerUserId"
  > | null,
  userId?: string | null,
  joinedRoleOverride?: ActiveDealRole | null
): ActiveDealRole {
  const normalizedOverride = normalizeActiveDealRole(joinedRoleOverride);
  if (normalizedOverride) {
    return normalizedOverride;
  }
  if (!record) return "broker";
  const uid = userId?.trim();
  if (!uid) return "broker";
  // Check explicit seller/buyer/broker assignment before creator when user joined
  if (record.sellerUserId && record.sellerUserId === uid && record.userId !== uid) {
    return "seller";
  }
  if (record.buyerUserId && record.buyerUserId === uid && record.userId !== uid) {
    return "buyer";
  }
  if (record.brokerUserId && record.brokerUserId === uid && record.userId !== uid) {
    return "broker";
  }
  if (record.userId && record.userId === uid) {
    return record.creatorRole === "buyer"
      ? "buyer"
      : record.creatorRole === "seller"
      ? "seller"
      : "broker";
  }
  if (record.brokerUserId && record.brokerUserId === uid) return "broker";
  if (record.sellerUserId && record.sellerUserId === uid) return "seller";
  if (record.buyerUserId && record.buyerUserId === uid) return "buyer";
  return "broker";
}

/**
 * Server-side role resolution used for every authorization decision. Unlike
 * resolveActiveDealRole (a UI helper), it never defaults strangers to "broker" and ignores
 * any client-declared role. Returns null when the caller is not a participant.
 */
export function resolveServerDealRole(
  record: Pick<
    CustomCaseRecord,
    "userId" | "creatorRole" | "brokerUserId" | "buyerUserId" | "sellerUserId"
  >,
  userId?: string | null
): ActiveDealRole | null {
  const uid = userId?.trim() || "";
  if (!record.userId) return "broker";
  if (!uid) return null;
  if (record.userId === uid) {
    return record.creatorRole === "buyer"
      ? "buyer"
      : record.creatorRole === "seller"
      ? "seller"
      : "broker";
  }
  if (record.brokerUserId === uid) return "broker";
  if (record.buyerUserId === uid) return "buyer";
  if (record.sellerUserId === uid) return "seller";
  return null;
}

export interface StoredJoinedRoleEntry {
  userId: string;
  role: ActiveDealRole;
}

export function loadJoinedRolesFromStorage(
  userId?: string | null
): Record<string, ActiveDealRole> {
  if (typeof window === "undefined") return {};
  const uid = userId?.trim();
  if (!uid) return {};
  try {
    const raw = window.localStorage.getItem(JOINED_ROLES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredJoinedRoleEntry | string>;
    if (!parsed || typeof parsed !== "object") return {};
    const result: Record<string, ActiveDealRole> = {};
    for (const [caseId, entry] of Object.entries(parsed)) {
      if (typeof entry === "string") {
        const normalized = normalizeActiveDealRole(entry);
        if (normalized) result[caseId] = normalized;
      } else if (entry && typeof entry === "object" && entry.userId === uid) {
        const normalized = normalizeActiveDealRole(entry.role);
        if (normalized) result[caseId] = normalized;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveJoinedRoleToStorage(
  caseId: string,
  userId: string,
  role: ActiveDealRole
): void {
  if (typeof window === "undefined") return;
  const uid = userId.trim();
  const normalizedRole = normalizeActiveDealRole(role);
  if (!uid || !normalizedRole) return;
  try {
    const raw = window.localStorage.getItem(JOINED_ROLES_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, StoredJoinedRoleEntry>) : {};
    const next: Record<string, StoredJoinedRoleEntry> =
      parsed && typeof parsed === "object" ? { ...parsed } : {};
    next[caseId] = { userId: uid, role: normalizedRole };
    window.localStorage.setItem(JOINED_ROLES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors safely
  }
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
  const brokerName = sanitizeShortText(obj.brokerName ?? obj.broker_name, 80);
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

  const userId = sanitizeShortText(obj.userId ?? obj.user_id, 120);
  const userEmail = sanitizeShortText(obj.userEmail ?? obj.user_email, 160).toLowerCase();
  const rawRole = String(obj.creatorRole ?? obj.creator_role ?? "broker").toLowerCase();
  const creatorRole: CreatorRole =
    rawRole === "buyer" ? "buyer" : rawRole === "seller" ? "seller" : "broker";

  const rawShareCode =
    typeof obj.shareCode === "string"
      ? obj.shareCode
      : typeof obj.share_code === "string"
      ? obj.share_code
      : "";
  const normalizedCode = normalizeShareCode(rawShareCode);
  const shareCode = SHARE_CODE_PATTERN.test(normalizedCode)
    ? normalizedCode
    : deterministicShareCode(`${id}#${vehicleNumber}#${createdAt}`);

  const rawBrokerUserId = sanitizeShortText(obj.brokerUserId ?? obj.broker_user_id, 120);
  const rawBuyerUserId = sanitizeShortText(obj.buyerUserId ?? obj.buyer_user_id, 120);
  const rawSellerUserId = sanitizeShortText(obj.sellerUserId ?? obj.seller_user_id, 120);
  const brokerUserId = rawBrokerUserId || (creatorRole === "broker" && userId ? userId : null);
  const buyerUserId = rawBuyerUserId || (creatorRole === "buyer" && userId ? userId : null);
  const sellerUserId = rawSellerUserId || (creatorRole === "seller" && userId ? userId : null);

  const rawBuyerCanEdit = obj.buyerCanEdit ?? obj.buyer_can_edit;
  const rawSellerCanEdit = obj.sellerCanEdit ?? obj.seller_can_edit;
  const buyerCanEdit = typeof rawBuyerCanEdit === "boolean" ? rawBuyerCanEdit : true;
  const sellerCanEdit = typeof rawSellerCanEdit === "boolean" ? rawSellerCanEdit : false;

  const hasExplicitSellerEmail = obj.sellerEmail !== undefined || obj.seller_email !== undefined;
  const hasExplicitBuyerEmail = obj.buyerEmail !== undefined || obj.buyer_email !== undefined;
  const hasExplicitBrokerEmail = obj.brokerEmail !== undefined || obj.broker_email !== undefined;

  const sellerEmail = sanitizeOptionalEmail(
    hasExplicitSellerEmail
      ? obj.sellerEmail ?? obj.seller_email ?? ""
      : creatorRole === "seller"
      ? userEmail
      : ""
  );
  const buyerEmail = sanitizeOptionalEmail(
    hasExplicitBuyerEmail
      ? obj.buyerEmail ?? obj.buyer_email ?? ""
      : creatorRole === "buyer"
      ? userEmail
      : ""
  );
  const brokerEmail = sanitizeOptionalEmail(
    hasExplicitBrokerEmail
      ? obj.brokerEmail ?? obj.broker_email ?? ""
      : creatorRole === "broker"
      ? userEmail
      : ""
  );

  const loanCleared =
    typeof obj.loanCleared === "boolean"
      ? obj.loanCleared
      : typeof obj.loan_cleared === "boolean"
      ? obj.loan_cleared
      : undefined;

  const rawAnalysis = obj.analysisJson ?? obj.analysis_json;
  const analysisJson =
    rawAnalysis &&
    typeof rawAnalysis === "object" &&
    typeof (rawAnalysis as DealAnalysisResult).deal_id === "string" &&
    (rawAnalysis as DealAnalysisResult).vehicle_match &&
    (rawAnalysis as DealAnalysisResult).extracted_records
      ? (rawAnalysis as DealAnalysisResult)
      : undefined;

  const rawUploaded = obj.uploadedArtifacts ?? obj.uploaded_artifacts;
  const uploadedArtifacts = Array.isArray(rawUploaded)
    ? (rawUploaded as IncomingArtifact[])
        .filter(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.rawContent === "string"
        )
        .slice(-16)
    : undefined;

  const verifiedDocs = parseVerifiedDocsSnapshot(obj.verifiedDocs ?? obj.verified_docs);

  const rawClarif = obj.clarificationState ?? obj.clarification_state;
  const clarificationState =
    rawClarif && typeof rawClarif === "object"
      ? (() => {
          const cObj = rawClarif as Record<string, unknown>;
          const resolved = Boolean(cObj.clarificationResolved ?? cObj.clarification_resolved);
          const upiConfirmed = Boolean(cObj.upiConfirmed ?? cObj.upi_confirmed ?? resolved);
          const rawSplit = String(
            cObj.selectedChallanSplit ?? cObj.selected_challan_split ?? "50_50"
          );
          const selectedChallanSplit: "50_50" | "100_seller" | "0_buyer" =
            rawSplit === "100_seller" || rawSplit === "0_buyer" ? rawSplit : "50_50";
          const confirmedAt =
            typeof (cObj.confirmedAt ?? cObj.confirmed_at) === "string"
              ? String(cObj.confirmedAt ?? cObj.confirmed_at).trim().slice(0, 40)
              : undefined;
          const attestation =
            typeof cObj.attestation === "string" && cObj.attestation.length < 4096
              ? cObj.attestation
              : undefined;
          return resolved || upiConfirmed
            ? {
                clarificationResolved: resolved,
                upiConfirmed,
                selectedChallanSplit,
                ...(confirmedAt ? { confirmedAt } : {}),
                ...(attestation ? { attestation } : {}),
              }
            : undefined;
        })()
      : undefined;

  const rawDealStatus = String(obj.dealStatus ?? obj.deal_status ?? "ACTIVE")
    .trim()
    .toUpperCase();
  const dealStatus: DealCompletionStatus = rawDealStatus === "SOLD" ? "SOLD" : "ACTIVE";

  const rawSoldAt = obj.soldAt ?? obj.sold_at;
  const soldAt =
    typeof rawSoldAt === "string" && rawSoldAt.trim()
      ? rawSoldAt.trim().slice(0, 40)
      : dealStatus === "SOLD"
      ? createdAt
      : null;

  const rawEscrowStatus = String(obj.escrowStatus ?? obj.escrow_status ?? "")
    .trim()
    .toUpperCase();
  const escrowStatus: EscrowPaymentStatus | undefined =
    rawEscrowStatus === "HELD_IN_ESCROW" ||
    rawEscrowStatus === "RELEASED_TO_SELLER" ||
    rawEscrowStatus === "REFUNDED_TO_BUYER"
      ? rawEscrowStatus
      : undefined;

  const rawEscrowLockedAmount = Number(
    obj.escrowLockedAmount ?? obj.escrow_locked_amount
  );
  const escrowLockedAmount =
    Number.isFinite(rawEscrowLockedAmount) && rawEscrowLockedAmount > 0
      ? Math.round(rawEscrowLockedAmount)
      : undefined;

  const directPaymentStatus = parseDirectPaymentStatus(
    obj.directPaymentStatus ?? obj.direct_payment_status
  );
  const directPaymentClaim = parseDirectPaymentClaim(
    obj.directPaymentClaim ?? obj.direct_payment_claim
  );

  const caseReceipts = parseCaseReceiptsList(obj.caseReceipts ?? obj.case_receipts);
  const uploadedFiles = parseUploadedDocumentsList(obj.uploadedFiles ?? obj.uploaded_files);

  return {
    id,
    caseNumber,
    title,
    vehicleNumber,
    carName,
    sellerName,
    buyerName,
    ...(brokerName ? { brokerName } : {}),
    ...(sellerEmail ? { sellerEmail } : {}),
    ...(buyerEmail ? { buyerEmail } : {}),
    ...(brokerEmail ? { brokerEmail } : {}),
    agreedPriceInr: Math.round(agreedPriceInr),
    tokenPaidInr: Math.round(tokenPaidInr),
    sellerNote,
    createdAt,
    userId,
    userEmail,
    creatorRole,
    shareCode,
    brokerUserId,
    buyerUserId,
    sellerUserId,
    buyerCanEdit,
    sellerCanEdit,
    ...(loanCleared !== undefined ? { loanCleared } : {}),
    dealStatus,
    ...(soldAt ? { soldAt } : { soldAt: null }),
    ...(escrowStatus ? { escrowStatus } : {}),
    ...(escrowLockedAmount !== undefined ? { escrowLockedAmount } : {}),
    ...(directPaymentStatus ? { directPaymentStatus } : {}),
    ...(directPaymentClaim ? { directPaymentClaim } : {}),
    ...(verifiedDocs ? { verifiedDocs } : {}),
    ...(clarificationState ? { clarificationState } : {}),
    ...(caseReceipts ? { caseReceipts } : {}),
    ...(analysisJson ? { analysisJson } : {}),
    ...(uploadedArtifacts && uploadedArtifacts.length > 0 ? { uploadedArtifacts } : {}),
    ...(uploadedFiles && uploadedFiles.length > 0 ? { uploadedFiles } : {}),
    ...(typeof obj.serverSignature === "string" && /^[a-f0-9]{64}$/i.test(obj.serverSignature)
      ? { serverSignature: obj.serverSignature.toLowerCase() }
      : {}),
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
  const creatorRole: CreatorRole =
    input.creatorRole === "buyer"
      ? "buyer"
      : input.creatorRole === "seller"
      ? "seller"
      : "broker";
  const userId = (input.userId || "").trim();
  const userEmail = (input.userEmail || "").trim().toLowerCase();
  const creatorDisplayName = sanitizeShortText(input.userName, 80);

  const sellerName =
    creatorRole === "seller" && creatorDisplayName
      ? creatorDisplayName
      : sanitizeShortText(input.sellerName, 80) ||
        (creatorRole === "seller" ? creatorDisplayName : "") ||
        "Pending Seller (Share Code)";
  const buyerName =
    creatorRole === "buyer" && creatorDisplayName
      ? creatorDisplayName
      : sanitizeShortText(input.buyerName, 80) ||
        (creatorRole === "buyer" ? creatorDisplayName : "") ||
        "Pending Buyer (Share Code)";
  const brokerName =
    creatorRole === "broker" && creatorDisplayName
      ? creatorDisplayName
      : sanitizeShortText(input.brokerName, 80);

  const sellerEmail = sanitizeOptionalEmail(
    input.sellerEmail !== undefined
      ? input.sellerEmail
      : creatorRole === "seller"
      ? userEmail
      : ""
  );
  const buyerEmail = sanitizeOptionalEmail(
    input.buyerEmail !== undefined
      ? input.buyerEmail
      : creatorRole === "buyer"
      ? userEmail
      : ""
  );
  const brokerEmail = sanitizeOptionalEmail(
    input.brokerEmail !== undefined
      ? input.brokerEmail
      : creatorRole === "broker"
      ? userEmail
      : ""
  );
  const existingCodes = new Set(existing.map((c) => c.shareCode));
  let shareCode = generateShareCode();
  for (let i = 0; i < 6 && existingCodes.has(shareCode); i++) {
    shareCode = generateShareCode();
  }

  const candidate: CustomCaseRecord = {
    id: `custom-${nextNumber}`,
    caseNumber: nextNumber,
    title: "Custom Escrow Deal",
    vehicleNumber: input.vehicleNumber,
    carName: input.carName,
    sellerName,
    buyerName,
    ...(brokerName ? { brokerName } : {}),
    sellerEmail,
    buyerEmail,
    brokerEmail,
    agreedPriceInr: input.agreedPriceInr,
    tokenPaidInr: input.tokenPaidInr,
    sellerNote: input.sellerNote?.trim() || "",
    createdAt: new Date().toISOString(),
    userId,
    userEmail,
    creatorRole,
    shareCode,
    brokerUserId: creatorRole === "broker" && userId ? userId : null,
    buyerUserId: creatorRole === "buyer" && userId ? userId : null,
    sellerUserId: creatorRole === "seller" && userId ? userId : null,
    buyerCanEdit: input.buyerCanEdit ?? true,
    sellerCanEdit: input.sellerCanEdit ?? false,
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
  const kundliLoanActive = kundli ? kundli.loanActive : false;
  // Server routes pass a record whose verifiedDocs/loanCleared were rebuilt from signed
  // evidence (lib/security/trusted-deal.ts); client-supplied analysisJson is never trusted.
  const savedNocVerified = Boolean(record.loanCleared || record.verifiedDocs?.nocVerified);
  const loanActive = savedNocVerified ? false : kundliLoanActive;
  const financier = kundliLoanActive && kundli ? kundli.hypothecationBank : null;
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
      rawContent: `Paid ₹${record.tokenPaidInr.toLocaleString("en-IN")} to ${record.sellerName} | UTR: ${utrCode} | Sender: ${record.buyerName} | Agreed Price: ₹${record.agreedPriceInr.toLocaleString("en-IN")}`,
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
      reason: record.verifiedDocs?.rcVerified
        ? `Uploaded RC for ${regNo} verified against deal registration and chassis ending ${chassisLast5}.`
        : `Registration ${regNo} entered by deal creator (simulated Vahan record). Physical RC upload still required before payment.`,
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
      reason: `Buyer ${record.buyerName} and Seller ${record.sellerName} names were entered by the deal creator (not identity-verified).`,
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
      summary: `Deal terms entered by creator for ${regNo} (${record.carName}). Vahan data shown is simulated for this demo.`,
    },
    {
      step: "2. Vehicle & RTO Cross-Match",
      model: SIE_MODELS.RERANKER,
      latency_ms: 92,
      status: "ok",
      summary: record.verifiedDocs?.rcVerified
        ? `Uploaded RC matched ${regNo} and chassis ending ${chassisLast5}.`
        : `Awaiting physical RC upload to cross-match ${regNo}.`,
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
      pii_redacted_fields: ["Verified via Vahan", "Escrow Protected"],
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

  let mergedArtifacts = mergeArtifactsById(
    artifacts,
    record.verifiedDocs?.uploadedItems,
    record.uploadedArtifacts
  );

  // Hydrate synthesized verified paper artifacts when verified_docs boolean flags are set across devices
  if (record.verifiedDocs?.nocVerified) {
    const hasNocArt = mergedArtifacts.some((art) =>
      /FORM\s*35|\bNOC\b|HYPOTHECATION\s+TERMINATED/i.test(`${art.label} ${art.rawContent}`)
    );
    if (!hasNocArt) {
      mergedArtifacts = mergeArtifactsById(mergedArtifacts, [
        {
          id: `${record.id}-synced-noc`,
          format: "pdf_doc",
          language: "en-IN",
          sender: "seller",
          label: "Bank Form 35 NOC (Verified)",
          rawContent: `FORM 35 — TERMINATION OF HYPOTHECATION | STATUS: VERIFIED — HYPOTHECATION TERMINATED | Financier: ${
            financier || "Bank Loan Closed"
          } | REG NO: ${regNo} | CHASSIS: MA3EW${chassisLast5} | LOAN CLOSED & NO DUES VERIFIED`,
          sieModelUsed: SIE_MODELS.PDF_OCR,
        },
      ]);
    }
  }

  if (record.verifiedDocs?.insuranceVerified) {
    const insCheck = hasVerifiedInsuranceArtifact(mergedArtifacts);
    if (!insCheck.present || insCheck.expired) {
      mergedArtifacts = mergeArtifactsById(mergedArtifacts, [
        {
          id: `${record.id}-synced-insurance`,
          format: "pdf_doc",
          language: "en-IN",
          sender: "seller",
          label: "Vehicle Insurance Policy (Verified)",
          rawContent: `MOTOR INSURANCE POLICY | Vehicle: ${regNo} | Coverage: Comprehensive | ${
            kundli?.insuranceValidTill || "Valid till 10 Sep 2027"
          } | STATUS: ACTIVE & VERIFIED`,
          sieModelUsed: SIE_MODELS.PDF_OCR,
        },
      ]);
    }
  }

  if (record.verifiedDocs?.pucVerified) {
    const pucCheck = hasVerifiedPucArtifact(mergedArtifacts);
    if (!pucCheck.present || pucCheck.expired) {
      mergedArtifacts = mergeArtifactsById(mergedArtifacts, [
        {
          id: `${record.id}-synced-puc`,
          format: "pdf_doc",
          language: "en-IN",
          sender: "seller",
          label: "PUC Certificate (Verified)",
          rawContent: `POLLUTION UNDER CONTROL — PUC CERTIFICATE | Vehicle: ${regNo} | Emission Norm: BS-VI Clear | ${
            kundli?.pucValidTill || "Valid till 04 May 2027"
          } | STATUS: VALID & VERIFIED`,
          sieModelUsed: SIE_MODELS.PDF_OCR,
        },
      ]);
    }
  }

  const finalExpected =
    record.analysisJson &&
    record.analysisJson.vehicle_match?.registration_number?.toUpperCase() === regNo
      ? enforceDealInvariants({
          ...record.analysisJson,
          extracted_records: {
            ...record.analysisJson.extracted_records,
            agreed_price_inr: record.agreedPriceInr,
            token_paid_upi_inr: record.tokenPaidInr,
            hypothecation: savedNocVerified
              ? {
                  ...record.analysisJson.extracted_records.hypothecation,
                  active_on_rc: false,
                  form_35_noc_verified: true,
                }
              : record.analysisJson.extracted_records.hypothecation,
          },
        })
      : enforceDealInvariants(baseAnalysis);

  return {
    id: record.id,
    badge: `Case ${record.caseNumber}`,
    title: record.title,
    subtitle: `${regNo} · ${record.carName}`,
    artifacts: mergedArtifacts,
    expectedResult: finalExpected,
  };
}
