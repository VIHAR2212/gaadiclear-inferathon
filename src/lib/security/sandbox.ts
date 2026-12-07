/**
 * Per-browser demo sandbox.
 *
 * Built-in demo cases (case-1..case-5) are shared fixtures. Without isolation, one visitor
 * uploading a NOC or resetting a case would change the demo for every other judge. The
 * middleware assigns each browser a random, httpOnly `gc_sbx` cookie and all server-side
 * demo state is keyed by it.
 */
export const SANDBOX_COOKIE_NAME = "gc_sbx";
export const SANDBOX_HEADER_NAME = "x-gc-sandbox";
export const PUBLIC_SANDBOX_ID = "public";

const SANDBOX_ID_PATTERN = /^[a-f0-9]{32}$/;

export function isValidSandboxId(raw: unknown): raw is string {
  return typeof raw === "string" && SANDBOX_ID_PATTERN.test(raw);
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.split("=");
    if (rawKey?.trim() === name) {
      return decodeURIComponent(rest.join("=").trim());
    }
  }
  return null;
}

export function getSandboxId(req?: Request | null): string {
  if (!req) return PUBLIC_SANDBOX_ID;
  const fromCookie = readCookie(req.headers.get("cookie"), SANDBOX_COOKIE_NAME);
  if (isValidSandboxId(fromCookie)) return fromCookie;
  const fromHeader = req.headers.get(SANDBOX_HEADER_NAME);
  if (isValidSandboxId(fromHeader)) return fromHeader;
  return PUBLIC_SANDBOX_ID;
}

/**
 * Evidence scope binds signed attestations to one deal (and, for demo cases, one sandbox)
 * so a NOC verified on one deal can never unlock another.
 */
export function buildEvidenceScope(params: {
  caseId: string;
  sandboxId: string;
  registrationNumber: string;
  isBuiltInDemo: boolean;
}): string {
  const reg = params.registrationNumber.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return params.isBuiltInDemo
    ? `demo:${params.sandboxId}:${params.caseId}:${reg}`
    : `deal:${params.caseId}:${reg}`;
}
