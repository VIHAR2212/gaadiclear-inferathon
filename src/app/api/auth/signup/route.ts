import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient, isSupabaseConfigured } from "@/lib/db/supabase";
import {
  evaluatePasswordStrength,
  formatFriendlyAuthError,
  isDuplicateUserErrorMessage,
  isValidEmailAddress,
  normalizeEmail,
  STRONG_PASSWORD_HINT,
} from "@/lib/auth/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PASSWORD_LENGTH = 128;

export async function POST(req: NextRequest): Promise<NextResponse> {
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
      },
    });
  }

  try {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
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
