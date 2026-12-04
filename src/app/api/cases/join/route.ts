import { NextRequest, NextResponse } from "next/server";
import {
  CustomCaseRecord,
  isValidShareCode,
  JoinRole,
  normalizeShareCode,
} from "@/lib/cases/custom-cases";
import {
  getFallbackCasesStore,
  getSupabaseAdminClient,
  mapDbRowToCustomCase,
  sanitizeUserId,
  setFallbackCasesStore,
  verifySupabaseBearerUser,
} from "@/lib/db/supabase";

function cleanShareCodeParam(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function findCaseByShareCode(cleanCode: string): Promise<{
  matchedCase: CustomCaseRecord | null;
  fromSupabase: boolean;
  supabaseError: string | null;
}> {
  const supabase = getSupabaseAdminClient();

  if (supabase) {
    try {
      // Query public.deal_cases by share_code case-insensitively WITHOUT filtering by user_id
      // so a Seller or Buyer on another device (different account or guest) can join immediately.
      const { data, error } = await supabase
        .from("deal_cases")
        .select("*")
        .ilike("share_code", cleanCode)
        .maybeSingle();

      if (error) {
        console.error("Supabase lookup in /api/cases/join failed:", error.message);
        const fallbackHit =
          getFallbackCasesStore().find(
            (item) => normalizeShareCode(item.shareCode) === cleanCode
          ) ?? null;
        return {
          matchedCase: fallbackHit,
          fromSupabase: false,
          supabaseError: error.message,
        };
      }

      if (data) {
        return {
          matchedCase: mapDbRowToCustomCase(data),
          fromSupabase: true,
          supabaseError: null,
        };
      }
    } catch (err) {
      console.error("Unexpected Supabase error in /api/cases/join:", err);
    }
  }

  const fallbackMatch =
    getFallbackCasesStore().find(
      (item) => normalizeShareCode(item.shareCode) === cleanCode
    ) ?? null;

  return {
    matchedCase: fallbackMatch,
    fromSupabase: false,
    supabaseError: null,
  };
}

/**
 * GET /api/cases/join?code=GCJCKB3UWZ&role=seller|buyer
 * Allows any Seller or Buyer on another device (logged in or guest) to open a deal room
 * immediately using a valid 10-character share code.
 */
export async function GET(req: NextRequest) {
  const rawCode = req.nextUrl.searchParams.get("code") || "";
  const cleanCode = cleanShareCodeParam(rawCode);

  if (!isValidShareCode(cleanCode)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Please enter a valid 10-character alphanumeric Deal Share Code (e.g. GC8492X7A9).",
      },
      { status: 400 }
    );
  }

  const roleRaw = (req.nextUrl.searchParams.get("role") || "buyer").trim().toLowerCase();
  const role: JoinRole = roleRaw === "seller" ? "seller" : "buyer";

  const { matchedCase, fromSupabase, supabaseError } = await findCaseByShareCode(cleanCode);

  if (!matchedCase) {
    return NextResponse.json(
      {
        ok: false,
        supabaseConnected: !supabaseError && Boolean(getSupabaseAdminClient()),
        error: supabaseError
          ? `Could not verify share code ${cleanCode} due to a database error (${supabaseError}).`
          : `No active deal found for share code ${cleanCode}. Make sure the deal was saved to the cloud and double-check the 10-character code.`,
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    supabaseConnected: fromSupabase,
    role,
    joinedAs: role,
    case: matchedCase,
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const rawCode = String(body?.shareCode ?? body?.share_code ?? body?.code ?? "");
  const cleanCode = cleanShareCodeParam(rawCode);
  if (!isValidShareCode(cleanCode)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Please enter a valid 10-character alphanumeric Deal Share Code (e.g. GC8492X7A9).",
      },
      { status: 400 }
    );
  }

  const roleRaw = String(body?.role ?? "").trim().toLowerCase();
  if (roleRaw !== "buyer" && roleRaw !== "seller") {
    return NextResponse.json(
      { ok: false, error: "Please select whether you are joining as the Buyer or Seller." },
      { status: 400 }
    );
  }
  const role: JoinRole = roleRaw;

  const verified = await verifySupabaseBearerUser(req);
  const actorId = verified?.id || sanitizeUserId(body?.userId ?? body?.user_id);

  const { matchedCase, fromSupabase, supabaseError } = await findCaseByShareCode(cleanCode);

  if (!matchedCase) {
    return NextResponse.json(
      {
        ok: false,
        error: supabaseError
          ? `Could not verify share code ${cleanCode} due to a database error (${supabaseError}).`
          : `No active deal found for share code ${cleanCode}. Double-check the 10-character code with the deal creator.`,
      },
      { status: 404 }
    );
  }

  // Allow unsigned-in phone users with a valid 10-char share code to join immediately as Seller or Buyer
  if (!actorId) {
    return NextResponse.json({
      ok: true,
      supabaseConnected: fromSupabase,
      role,
      joinedAs: role,
      guestAccess: true,
      case: matchedCase,
    });
  }

  // Prevent hijacking a role already claimed by a different signed-in user
  if (
    role === "buyer" &&
    matchedCase.buyerUserId &&
    matchedCase.buyerUserId !== actorId
  ) {
    return NextResponse.json(
      { ok: false, error: "A Buyer account is already linked to this deal." },
      { status: 409 }
    );
  }
  if (
    role === "seller" &&
    matchedCase.sellerUserId &&
    matchedCase.sellerUserId !== actorId
  ) {
    return NextResponse.json(
      { ok: false, error: "A Seller account is already linked to this deal." },
      { status: 409 }
    );
  }

  const updated: CustomCaseRecord = {
    ...matchedCase,
    buyerUserId: role === "buyer" ? actorId : matchedCase.buyerUserId,
    sellerUserId: role === "seller" ? actorId : matchedCase.sellerUserId,
  };

  // Sync in fallback store
  setFallbackCasesStore([
    ...getFallbackCasesStore().filter((item) => item.id !== updated.id),
    updated,
  ]);

  const supabase = getSupabaseAdminClient();
  if (supabase && fromSupabase) {
    try {
      const patchColumn =
        role === "buyer" ? { buyer_user_id: actorId } : { seller_user_id: actorId };
      const { data, error } = await supabase
        .from("deal_cases")
        .update(patchColumn)
        .eq("id", updated.id)
        .select("*")
        .single();

      if (!error && data) {
        const persisted = mapDbRowToCustomCase(data) ?? updated;
        return NextResponse.json({
          ok: true,
          supabaseConnected: true,
          role,
          joinedAs: role,
          case: persisted,
        });
      }
    } catch (err) {
      console.error("Supabase update in POST /api/cases/join failed:", err);
    }
  }

  return NextResponse.json({
    ok: true,
    supabaseConnected: Boolean(supabase && fromSupabase),
    role,
    joinedAs: role,
    case: updated,
  });
}
