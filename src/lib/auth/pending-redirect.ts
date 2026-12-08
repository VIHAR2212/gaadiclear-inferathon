import { normalizeShareCode } from "@/lib/cases/custom-cases";

export type PendingJoinRole = "broker" | "buyer" | "seller";

export interface PendingDealRedirect {
  code?: string;
  caseId?: string;
  role?: PendingJoinRole;
}

const PENDING_REDIRECT_STORAGE_KEY = "gaadiclear.pendingDealRedirect.v1";
const VALID_CASE_ID_REGEX = /^(?:case-[1-5]|custom-[a-z0-9_-]{3,80})$/i;

export function sanitizePersonName(raw: unknown, maxLength = 60): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\r\n\t<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Safely parses `?code=`, `?case=`, and optional `?role=buyer|seller` from a URL query string.
 * Rejects malformed share codes or unsafe case IDs so untrusted query strings cannot inject routes.
 */
export function parsePendingDealRedirect(search: string): PendingDealRedirect | null {
  if (!search || typeof search !== "string") return null;
  const normalizedSearch = search.startsWith("?") ? search.slice(1) : search;
  if (!normalizedSearch) return null;

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(normalizedSearch);
  } catch {
    return null;
  }

  const rawCode = params.get("code");
  const cleanCode = rawCode ? normalizeShareCode(rawCode) : "";
  const validCode = cleanCode.length === 10 ? cleanCode : undefined;

  const rawCase = (params.get("case") || "").trim();
  const validCaseId = VALID_CASE_ID_REGEX.test(rawCase)
    ? rawCase.toLowerCase().startsWith("case-")
      ? rawCase.toLowerCase()
      : rawCase
    : undefined;

  const rawRole = (params.get("role") || "").trim().toLowerCase();
  const validRole: PendingJoinRole | undefined =
    rawRole === "seller"
      ? "seller"
      : rawRole === "broker"
      ? "broker"
      : rawRole === "buyer"
      ? "buyer"
      : undefined;

  if (!validCode && !validCaseId) {
    return null;
  }

  return {
    ...(validCode ? { code: validCode } : {}),
    ...(validCaseId ? { caseId: validCaseId } : {}),
    ...(validRole ? { role: validRole } : {}),
  };
}

/**
 * Constructs a strictly same-origin redirect URL for OAuth callbacks, preserving only
 * whitelisted `?code=`, `?case=`, and `?role=` parameters.
 */
export function buildSafeOAuthRedirectUrl(
  origin: string,
  pending?: PendingDealRedirect | null
): string {
  let base: URL;
  try {
    base = new URL(origin);
    if (base.protocol !== "https:" && base.protocol !== "http:") {
      return "/";
    }
  } catch {
    return "/";
  }

  const target = new URL("/", base.origin);
  if (pending?.code) {
    const cleanCode = normalizeShareCode(pending.code);
    if (cleanCode.length === 10) {
      target.searchParams.set("code", cleanCode);
    }
  }
  if (pending?.caseId && VALID_CASE_ID_REGEX.test(pending.caseId)) {
    target.searchParams.set("case", pending.caseId);
  }
  if (pending?.role === "broker" || pending?.role === "buyer" || pending?.role === "seller") {
    target.searchParams.set("role", pending.role);
  }
  return target.toString();
}

export function savePendingDealRedirect(pending: PendingDealRedirect | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!pending || (!pending.code && !pending.caseId)) {
      window.sessionStorage.removeItem(PENDING_REDIRECT_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(PENDING_REDIRECT_STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

export function loadPendingDealRedirect(): PendingDealRedirect | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_REDIRECT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingDealRedirect>;
    const params = new URLSearchParams();
    if (typeof parsed.code === "string") params.set("code", parsed.code);
    if (typeof parsed.caseId === "string") params.set("case", parsed.caseId);
    if (typeof parsed.role === "string") params.set("role", parsed.role);
    return parsePendingDealRedirect(params.toString());
  } catch {
    return null;
  }
}

export function clearPendingDealRedirect(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_REDIRECT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
