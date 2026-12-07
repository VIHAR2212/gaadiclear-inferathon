export type AllowedEmailOtpType =
  | "signup"
  | "email"
  | "magiclink"
  | "recovery"
  | "invite"
  | "email_change";

const ALLOWED_OTP_TYPES = new Set<string>([
  "signup",
  "email",
  "magiclink",
  "recovery",
  "invite",
  "email_change",
]);

export interface ParsedAuthCallbackParams {
  code?: string;
  tokenHash?: string;
  type?: AllowedEmailOtpType;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
  errorCode?: string;
  errorDescription?: string;
}

export type CallbackErrorKind = "expired" | "cross_browser" | "generic";

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]"
  );
}

function sanitizeHostHeader(raw: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim() || "";
  if (!first || first.length > 253) return null;
  // Block CRLF, whitespace, path/query/userinfo injection
  if (/[\r\n\s/@?\\#]/.test(first)) return null;
  return first;
}

function normalizeOriginUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Builds `${origin}/auth/callback` using only validated http/https origins.
 * Never hardcodes `http://localhost:3000`.
 */
export function buildEmailCallbackUrl(origin: string | null | undefined): string {
  const safeOrigin = normalizeOriginUrl(origin);
  if (!safeOrigin) {
    return "/auth/callback";
  }
  return `${safeOrigin}/auth/callback`;
}

/**
 * Resolves the live public origin from incoming request headers behind reverse proxies
 * (Vercel, Cloud Run, AI Studio) so server-triggered signup emails never default to
 * `http://localhost:3000` in production.
 */
export function resolveRequestPublicOrigin(
  headers: Headers,
  fallbackOrigin?: string | null,
  configuredAppUrl?: string | null
): string | null {
  const forwardedHost = sanitizeHostHeader(headers.get("x-forwarded-host"));
  const rawForwardedProto = (headers.get("x-forwarded-proto") || "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  const hostHeader = sanitizeHostHeader(headers.get("host"));

  const candidateHost = forwardedHost || hostHeader;
  const originHeader = normalizeOriginUrl(headers.get("origin"));

  // Prefer forwarded/host header when it points to a live non-local domain
  if (candidateHost) {
    const hostWithoutPort = candidateHost.replace(/:\d+$/, "");
    if (!isLocalHostname(hostWithoutPort)) {
      const proto =
        rawForwardedProto === "http" || rawForwardedProto === "https"
          ? rawForwardedProto
          : "https";
      const constructed = normalizeOriginUrl(`${proto}://${candidateHost}`);
      if (constructed) return constructed;
    }
  }

  // Allow Origin header only when it matches the host or configured app URL (blocks open-redirect poisoning)
  const configuredOrigin = normalizeOriginUrl(
    configuredAppUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? null
  );
  if (originHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      if (
        (candidateHost && parsedOrigin.host.toLowerCase() === candidateHost.toLowerCase()) ||
        (configuredOrigin && parsedOrigin.origin === configuredOrigin)
      ) {
        return parsedOrigin.origin;
      }
    } catch {
      // ignore invalid origin
    }
  }

  if (configuredOrigin) {
    return configuredOrigin;
  }

  if (candidateHost) {
    const proto =
      rawForwardedProto === "https"
        ? "https"
        : rawForwardedProto === "http"
        ? "http"
        : "http";
    const constructed = normalizeOriginUrl(`${proto}://${candidateHost}`);
    if (constructed) return constructed;
  }

  return normalizeOriginUrl(fallbackOrigin);
}

/**
 * Parses Supabase auth confirmation parameters from both query string (`?code=...`,
 * `?token_hash=...&type=signup`, `?error_description=...`) and URL hash (`#access_token=...`).
 */
export function parseAuthCallbackParams(
  search: string,
  hash: string
): ParsedAuthCallbackParams {
  const cleanSearch = search.startsWith("?") ? search.slice(1) : search;
  const cleanHash = hash.startsWith("#") ? hash.slice(1) : hash;

  const queryParams = new URLSearchParams(cleanSearch);
  const hashParams = new URLSearchParams(cleanHash);

  const pick = (key: string): string | undefined => {
    const val = (queryParams.get(key) || hashParams.get(key) || "").trim();
    return val.length > 0 ? val : undefined;
  };

  const rawType = pick("type")?.toLowerCase();
  const validType: AllowedEmailOtpType | undefined =
    rawType && ALLOWED_OTP_TYPES.has(rawType)
      ? (rawType as AllowedEmailOtpType)
      : undefined;

  return {
    ...(pick("code") ? { code: pick("code") } : {}),
    ...(pick("token_hash") ? { tokenHash: pick("token_hash") } : {}),
    ...(validType ? { type: validType } : {}),
    ...(pick("access_token") ? { accessToken: pick("access_token") } : {}),
    ...(pick("refresh_token") ? { refreshToken: pick("refresh_token") } : {}),
    ...(pick("error") ? { error: pick("error") } : {}),
    ...(pick("error_code") ? { errorCode: pick("error_code") } : {}),
    ...(pick("error_description") ? { errorDescription: pick("error_description") } : {}),
  };
}

/**
 * Classifies Supabase confirmation errors so users opening email links in a different
 * mobile browser (PKCE code verifier missing) or tapping an expired link get a helpful screen.
 */
export function classifyCallbackError(input: {
  error?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
  message?: string | null;
}): CallbackErrorKind {
  const combined = [
    input.error || "",
    input.errorCode || "",
    input.errorDescription || "",
    input.message || "",
  ]
    .join(" ")
    .toLowerCase();

  if (
    combined.includes("code verifier") ||
    combined.includes("pkce") ||
    combined.includes("flow_state") ||
    combined.includes("flow state")
  ) {
    return "cross_browser";
  }

  if (
    combined.includes("otp_expired") ||
    combined.includes("expired") ||
    combined.includes("already used") ||
    combined.includes("access_denied") ||
    combined.includes("invalid") ||
    combined.includes("token_not_found")
  ) {
    return "expired";
  }

  return "generic";
}
