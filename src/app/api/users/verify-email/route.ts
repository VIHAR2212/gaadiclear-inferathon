import { NextRequest, NextResponse } from "next/server";
import { isValidEmailAddress } from "@/lib/auth/validation";
import { verifyRegisteredUserEmail } from "@/lib/auth/verify-registered-email";
import { isSupabaseConfigured, resolveRequestActor } from "@/lib/db/supabase";
import { rateLimitOrNull } from "@/lib/security/rate-limit";

/**
 * POST /api/users/verify-email
 * Checks whether an email belongs to an active, registered GaadiClear account.
 * Strictly requires an authenticated caller (HTTP 401 when unauthenticated) to prevent
 * anonymous email enumeration.
 */
export async function POST(req: NextRequest) {
  const limited = rateLimitOrNull(req, "verify-email", 40, 60_000);
  if (limited) return limited;

  let body: {
    email?: unknown;
    userId?: unknown;
    userEmail?: unknown;
    userName?: unknown;
  };
  try {
    body = (await req.json()) as {
      email?: unknown;
      userId?: unknown;
      userEmail?: unknown;
      userName?: unknown;
    };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const hasBearer = /^Bearer\s+\S+/i.test(authHeader.trim());

  const actor = await resolveRequestActor(req, body?.userId, body?.userEmail, body?.userName);
  if (actor.rejectedUnsignedIdentity || !actor.userId) {
    return NextResponse.json(
      { ok: false, error: "Authentication required to verify GaadiClear accounts." },
      { status: 401 }
    );
  }

  // When Supabase is configured and caller is not an explicitly signed-in demo session,
  // enforce a verified Supabase Bearer token.
  if (isSupabaseConfigured() && !hasBearer && !actor.isDemo) {
    return NextResponse.json(
      { ok: false, error: "Valid Authorization Bearer token required." },
      { status: 401 }
    );
  }

  const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!rawEmail || !isValidEmailAddress(rawEmail)) {
    return NextResponse.json(
      {
        ok: true,
        exists: false,
        email: rawEmail,
        error: "Enter a valid email address.",
      },
      { status: 200 }
    );
  }

  const result = await verifyRegisteredUserEmail(rawEmail, {
    callerEmail: actor.userEmail,
    callerDisplayName: actor.displayName,
  });

  return NextResponse.json({
    ok: true,
    exists: result.exists,
    email: result.email,
    ...(result.displayName ? { displayName: result.displayName } : {}),
  });
}
