import { isValidEmailAddress } from "@/lib/auth/validation";
import { getSupabaseAdminClient } from "@/lib/db/supabase";
import { resolveUserDisplayName } from "@/lib/auth/display-name";

export interface VerifyRegisteredEmailResult {
  exists: boolean;
  email: string;
  displayName?: string;
  userId?: string;
}

export interface VerifyRegisteredEmailOptions {
  /** Verified email of the signed-in caller (always considered active). */
  callerEmail?: string | null;
  /** Verified display name of the signed-in caller. */
  callerDisplayName?: string | null;
  /** Optional override for unit tests simulating Supabase Auth admin pagination. */
  listUsersPage?: (
    page: number,
    perPage: number
  ) => Promise<{
    users: Array<{ id?: string | null; email?: string | null; user_metadata?: Record<string, unknown> | null }>;
    nextPage?: number | null;
    error?: unknown;
  }>;
}

const DEMO_ALLOWED_EMAIL_DOMAINS = new Set(["gaadiclear.demo", "gaadiclear.in", "example.in"]);

const DEMO_DIRECTORY_NAMES: Record<string, string> = {
  "judge@gaadiclear.demo": "Demo Buyer / Broker",
  "broker@gaadiclear.in": "GaadiClear Desk Broker",
  "rohan.deshmukh@gaadiclear.in": "Rohan Deshmukh",
  "aditya.joshi@gaadiclear.in": "Aditya Joshi",
  "santosh.shinde@gaadiclear.in": "Santosh Shinde",
  "pratik.kulkarni@gaadiclear.in": "Pratik Kulkarni",
  "imran.shaikh@gaadiclear.in": "Imran Shaikh",
  "ramesh.kulkarni@gaadiclear.in": "Ramesh Kulkarni",
  "vivek.nair@gaadiclear.in": "Vivek Nair",
  "rohit.sharma@gaadiclear.in": "Rohit Sharma",
};

const localRegisteredUsers = new Map<string, string>();

/**
 * Registers a local/offline signup account in memory so fallback mode recognizes it
 * immediately during email verification.
 */
export function registerLocalVerifiedEmail(rawEmail: string, displayName?: string): void {
  const email = (rawEmail || "").trim().toLowerCase();
  if (!email || !isValidEmailAddress(email)) return;
  localRegisteredUsers.set(email, resolveUserDisplayName({ fullName: displayName, email }));
}

function extractUserDisplayName(
  user: { email?: string | null; user_metadata?: Record<string, unknown> | null },
  fallbackEmail: string
): string {
  const meta = user.user_metadata || {};
  const fullName =
    typeof meta.full_name === "string" && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === "string" && meta.name.trim()
      ? meta.name.trim()
      : "";
  return resolveUserDisplayName({ fullName, email: fallbackEmail });
}

/**
 * Checks whether an email address belongs to an active, registered GaadiClear user.
 * - Uses Supabase Auth Admin (`SUPABASE_SERVICE_ROLE_KEY`) when configured.
 * - Always permits the signed-in caller's own verified email.
 * - Falls back safely to built-in demo accounts when Supabase is unavailable in local/test mode.
 */
export async function verifyRegisteredUserEmail(
  rawEmail: string,
  options: VerifyRegisteredEmailOptions = {}
): Promise<VerifyRegisteredEmailResult> {
  const email = (rawEmail || "").trim().toLowerCase();
  if (!email || !isValidEmailAddress(email)) {
    return { exists: false, email };
  }

  const normalizedCaller = (options.callerEmail || "").trim().toLowerCase();
  if (normalizedCaller && normalizedCaller === email) {
    return {
      exists: true,
      email,
      displayName: resolveUserDisplayName({
        fullName: options.callerDisplayName,
        email,
      }),
    };
  }

  // 1. Live Supabase Auth Admin lookup (or injected test paginator)
  const supabase = options.listUsersPage ? null : getSupabaseAdminClient();
  const listPage =
    options.listUsersPage ??
    (supabase
      ? async (page: number, perPage: number) => {
          const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
          return {
            users: (data?.users ?? []) as Array<{
              id?: string | null;
              email?: string | null;
              user_metadata?: Record<string, unknown> | null;
            }>,
            nextPage: (data as { nextPage?: number | null } | null)?.nextPage,
            error,
          };
        }
      : null);

  if (listPage) {
    const perPage = 200;
    const maxPages = 10;
    try {
      for (let page = 1; page <= maxPages; page++) {
        const { users, nextPage, error } = await listPage(page, perPage);
        if (error) break;
        const match = users.find((u) => (u.email || "").trim().toLowerCase() === email);
        if (match) {
          return {
            exists: true,
            email,
            displayName: extractUserDisplayName(match, email),
            ...(typeof match.id === "string" && match.id.trim()
              ? { userId: match.id.trim() }
              : {}),
          };
        }
        if (nextPage === null) {
          break;
        }
        if (nextPage === undefined && users.length < perPage) {
          break;
        }
      }
      return { exists: false, email };
    } catch {
      return { exists: false, email };
    }
  }

  // 2. Local/test fallback when SUPABASE_SERVICE_ROLE_KEY is not configured
  if (localRegisteredUsers.has(email)) {
    return {
      exists: true,
      email,
      displayName: localRegisteredUsers.get(email),
    };
  }

  if (DEMO_DIRECTORY_NAMES[email]) {
    return {
      exists: true,
      email,
      displayName: DEMO_DIRECTORY_NAMES[email],
    };
  }

  const domain = email.split("@")[1] || "";
  if (DEMO_ALLOWED_EMAIL_DOMAINS.has(domain)) {
    return {
      exists: true,
      email,
      displayName: resolveUserDisplayName({ email }),
    };
  }

  return { exists: false, email };
}

export function buildUnregisteredEmailError(email: string): string {
  const clean = (email || "").trim().toLowerCase();
  return `Email ${clean} is not a registered GaadiClear user. Only active GaadiClear accounts can be added to a deal.`;
}
