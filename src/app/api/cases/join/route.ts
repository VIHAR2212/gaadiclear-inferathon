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
  resolveRequestActor,
  setFallbackCasesStore,
} from "@/lib/db/supabase";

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

  const rawCode = String(body?.shareCode ?? body?.share_code ?? "");
  const shareCode = normalizeShareCode(rawCode);
  if (!isValidShareCode(shareCode)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please enter a valid 10-character alphanumeric Deal Share Code (e.g. GC8492X7A9).",
      },
      { status: 400 }
    );
  }

  const roleRaw = String(body?.role ?? "").toLowerCase();
  if (roleRaw !== "buyer" && roleRaw !== "seller") {
    return NextResponse.json(
      { ok: false, error: "Please select whether you are joining as the Buyer or Seller." },
      { status: 400 }
    );
  }
  const role: JoinRole = roleRaw;

  const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
  const actorId = actor.userId;
  if (!actorId || actor.rejectedUnsignedIdentity) {
    return NextResponse.json(
      { ok: false, error: "Please sign in with a valid account before joining a shared deal." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdminClient();
  let matchedCase: CustomCaseRecord | null = null;
  let fromSupabase = false;

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("deal_cases")
        .select("*")
        .eq("share_code", shareCode)
        .maybeSingle();

      if (!error && data) {
        matchedCase = mapDbRowToCustomCase(data);
        fromSupabase = true;
      }
    } catch (err) {
      console.error("Supabase lookup in POST /api/cases/join failed:", err);
    }
  }

  if (!matchedCase) {
    matchedCase =
      getFallbackCasesStore().find((item) => item.shareCode === shareCode) ?? null;
  }

  if (!matchedCase) {
    return NextResponse.json(
      {
        ok: false,
        error: `No active deal found for share code ${shareCode}. Double-check the 10-character code with the deal creator.`,
      },
      { status: 404 }
    );
  }

  // Prevent hijacking a role already claimed by a different user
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
