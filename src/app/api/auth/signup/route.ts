import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/db/supabase";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import {
  evaluatePasswordStrength,
  formatFriendlyAuthError,
  isDuplicateUserErrorMessage,
  isValidEmailAddress,
  normalizeEmail,
  STRONG_PASSWORD_HINT,
} from "@/lib/auth/validation";
import { sanitizePersonName } from "@/lib/auth/pending-redirect";
import {
  buildEmailCallbackUrl,
  resolveRequestPublicOrigin,
} from "@/lib/auth/callback-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PASSWORD_LENGTH = 128;

/**
 * Email confirmation is ON by default so nobody can register someone else's address and
 * appear as that broker on receipts. Set SIGNUP_AUTO_CONFIRM_EMAIL="true" only for a
 * closed demo environment.
 */
function autoConfirmEnabled(): boolean {
  return process.env.SIGNUP_AUTO_CONFIRM_EMAIL?.trim().toLowerCase() === "true";
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const limited = rateLimitOrNull(req, "signup", 5, 10 * 60_000);
  if (limited) return limited as NextResponse;

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { ok: false, error: "Invalid request payload." },
        { status: 400 }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const firstName = sanitizePersonName(body.firstName ?? body.first_name, 60);
  const lastName = sanitizePersonName(body.lastName ?? body.last_name, 60);
  const fullName = sanitizePersonName(
    body.fullName ?? body.full_name ?? [firstName, lastName].filter(Boolean).join(" "),
    120
  );
  const emailReceiptsOptIn =
    typeof body.emailReceiptsOptIn === "boolean" ? body.emailReceiptsOptIn : true;
  const userMetadata = {
    ...(fullName ? { full_name: fullName } : {}),
    ...(firstName ? { first_name: firstName } : {}),
    ...(lastName ? { last_name: lastName } : {}),
    email_receipts_opt_in: emailReceiptsOptIn,
  };

  if (!isValidEmailAddress(email)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please enter a valid email address (must include @ and a valid domain).",
      },
      { status: 400 }
    );
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json(
      { ok: false, error: "Password is too long. Please use 128 characters or fewer." },
      { status: 400 }
    );
  }

  const strength = evaluatePasswordStrength(password);
  if (!strength.isStrong) {
    return NextResponse.json(
      {
        ok: false,
        error: STRONG_PASSWORD_HINT,
      },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      ok: true,
      fallbackLocal: true,
      user: {
        id: `local-${Date.now()}`,
        email,
        ...(fullName ? { fullName } : {}),
        ...(firstName ? { firstName } : {}),
        ...(lastName ? { lastName } : {}),
      },
    });
  }

  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({
      ok: true,
      fallbackLocal: true,
      user: {
        id: `local-${Date.now()}`,
        email,
        ...(fullName ? { fullName } : {}),
        ...(firstName ? { firstName } : {}),
        ...(lastName ? { lastName } : {}),
      },
    });
  }

  if (!autoConfirmEnabled()) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
    if (!url || !anonKey) {
      return NextResponse.json(
        { ok: false, error: "Sign up is not configured on this server." },
        { status: 503 }
      );
    }
    try {
      const anonClient = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const publicOrigin = resolveRequestPublicOrigin(req.headers, req.nextUrl?.origin);
      const emailRedirectTo = publicOrigin ? buildEmailCallbackUrl(publicOrigin) : undefined;
      const { data, error } = await anonClient.auth.signUp({
        email,
        password,
        options: {
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
          data: userMetadata,
        },
      });
      if (error) {
        if (isDuplicateUserErrorMessage(error.message)) {
          return NextResponse.json(
            { ok: false, error: "An account with this email already exists. Please switch to Sign In." },
            { status: 409 }
          );
        }
        return NextResponse.json(
          {
            ok: false,
            error: formatFriendlyAuthError(
              error.message,
              "Could not create your account right now. Please try again."
            ),
          },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        fallbackLocal: false,
        needsEmailConfirmation: !data.session,
        user: { id: data.user?.id || "", email: data.user?.email || email },
      });
    } catch {
      return NextResponse.json(
        { ok: false, error: "Unable to create account right now. Please try again." },
        { status: 500 }
      );
    }
  }

  try {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: userMetadata,
    });

    if (error) {
      const errorCode =
        typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : "";
      const errorStatus =
        typeof (error as { status?: unknown }).status === "number"
          ? (error as { status: number }).status
          : 400;

      if (
        errorStatus === 422 ||
        errorStatus === 409 ||
        isDuplicateUserErrorMessage(error.message) ||
        isDuplicateUserErrorMessage(errorCode)
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "An account with this email already exists. Please switch to Sign In.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          ok: false,
          error: formatFriendlyAuthError(
            error.message,
            "Could not create your account right now. Please try again."
          ),
        },
        { status: errorStatus >= 400 && errorStatus < 500 ? errorStatus : 400 }
      );
    }

    if (!data?.user?.id) {
      return NextResponse.json(
        { ok: false, error: "Account creation did not return a user record. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      fallbackLocal: false,
      user: {
        id: data.user.id,
        email: data.user.email || email,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to create account right now. Please try again." },
      { status: 500 }
    );
  }
}
