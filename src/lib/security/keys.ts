import crypto from "crypto";

/**
 * Server-only signing primitives.
 *
 * Every signed artifact (deal-state tokens, evidence attestations, receipts, demo escrow
 * orders, funding proofs, custom-case records) uses its own HMAC key derived from
 * APPROVAL_SECRET, so a signature minted for one purpose can never be replayed as another.
 */
export type SigningPurpose =
  | "deal-state"
  | "audit-receipt"
  | "evidence"
  | "demo-order"
  | "testcap-demo-order"
  | "escrow-funding"
  | "official-receipt"
  | "case-record"
  | "release-key";

const globalForKeys = globalThis as typeof globalThis & {
  __gaadiClearEphemeralSecret?: string;
  __gaadiClearMissingSecretWarned?: boolean;
};

function getMasterSecret(): string {
  const configured = process.env.APPROVAL_SECRET?.trim();
  if (configured) return configured;

  if (!globalForKeys.__gaadiClearEphemeralSecret) {
    globalForKeys.__gaadiClearEphemeralSecret = crypto.randomBytes(32).toString("hex");
  }
  if (process.env.NODE_ENV === "production" && !globalForKeys.__gaadiClearMissingSecretWarned) {
    globalForKeys.__gaadiClearMissingSecretWarned = true;
    console.error(
      "[GaadiClear] APPROVAL_SECRET is not set. Using a per-instance ephemeral key: signed tokens will not verify across serverless instances. Set APPROVAL_SECRET (32+ random bytes) in production."
    );
  }
  return globalForKeys.__gaadiClearEphemeralSecret;
}

function deriveKey(purpose: SigningPurpose): Buffer {
  return crypto.createHmac("sha256", getMasterSecret()).update(`gaadiclear/v2/${purpose}`).digest();
}

export function hmacHex(purpose: SigningPurpose, data: string): string {
  return crypto.createHmac("sha256", deriveKey(purpose)).update(data).digest("hex");
}

export function sha256Hex(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (!/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), "hex");
  const bufB = Buffer.from(b.toLowerCase(), "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Serializes `payload` as base64url JSON and appends an HMAC-SHA256 signature.
 */
export function signPayload(purpose: SigningPurpose, payload: unknown): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  return `${encoded}.${hmacHex(purpose, encoded)}`;
}

/**
 * Verifies a token produced by `signPayload` and returns the decoded payload, or null.
 */
export function verifyPayload<T>(
  purpose: SigningPurpose,
  token: unknown,
  maxLength = 65_536
): T | null {
  if (typeof token !== "string" || token.length < 16 || token.length > maxLength) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!/^[a-f0-9]{64}$/i.test(signature)) return null;
  if (!timingSafeHexEqual(hmacHex(purpose, encoded), signature)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as T;
  } catch {
    return null;
  }
}

export function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString("hex");
}
