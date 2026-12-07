import { sanitizePersonName } from "@/lib/auth/pending-redirect";

export interface DisplayNameInput {
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  userMetadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
  email?: string | null;
}

/**
 * Formats an email's local part into a clean, readable display name fallback
 * (e.g., "pranav.kulkarni@gmail.com" -> "Pranav Kulkarni", "aarav_99@x.in" -> "Aarav 99").
 * Never returns a hardcoded name.
 */
export function formatEmailUsernameFallback(email?: string | null): string {
  if (typeof email !== "string") return "";
  const localPart = email.trim().split("@")[0] || "";
  if (!localPart) return "";
  const cleaned = localPart
    .replace(/[._+-]+/g, " ")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ")
    .slice(0, 80);
}

/**
 * Derives the logged-in user's full display name directly from their authenticated session:
 * 1) `user_metadata.full_name` / `fullName`
 * 2) `[first_name, last_name].filter(Boolean).join(" ")`
 * 3) Clean capitalized email username fallback
 */
export function resolveUserDisplayName(
  input: DisplayNameInput | null | undefined
): string {
  if (!input) return "";
  const rawMeta = input.userMetadata ?? input.user_metadata;
  const meta =
    rawMeta && typeof rawMeta === "object"
      ? rawMeta
      : null;

  const metaFull = sanitizePersonName(meta?.full_name ?? meta?.name, 80);
  if (metaFull) return metaFull;

  const directFull = sanitizePersonName(input.fullName, 80);
  if (directFull) return directFull;

  const first = sanitizePersonName(
    meta?.first_name ?? meta?.given_name ?? input.firstName,
    60
  );
  const last = sanitizePersonName(
    meta?.last_name ?? meta?.family_name ?? input.lastName,
    60
  );
  const combined = sanitizePersonName([first, last].filter(Boolean).join(" "), 80);
  if (combined) return combined;

  return formatEmailUsernameFallback(input.email);
}

const GENERIC_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^registered\s+owner(?:\s*\(rc\))?$/i,
  /^registered\s+seller$/i,
  /^verified\s+buyer$/i,
  /^verified\s+seller$/i,
  /^pending\s+(?:seller|buyer)(?:\s*\(.*\))?$/i,
  /^awaiting\s+(?:seller|buyer)(?:\s*\(.*\))?$/i,
  /^(?:seller|buyer|broker)$/i,
];

/**
 * Returns true if the stored party name is an unjoined placeholder (such as
 * "Registered Owner" or "Awaiting Seller (Share Code)") that should be replaced
 * once the real Seller or Buyer joins the deal room.
 */
export function isGenericPartyPlaceholder(name?: string | null): boolean {
  const trimmed = (name || "").trim();
  if (!trimmed) return true;
  return GENERIC_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}
