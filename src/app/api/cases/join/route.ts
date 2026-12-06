import { NextRequest, NextResponse } from "next/server";
import {
  CustomCaseRecord,
  isValidShareCode,
  JoinRole,
  normalizeShareCode,
} from "@/lib/cases/custom-cases";
import {
  buildAdaptiveDealCaseDbRow,
  getDealCasesTableColumns,
  getFallbackCasesStore,
  getSupabaseAdminClient,
  mapDbRowToCustomCase,
  resolveRequestActor,
  setFallbackCasesStore,
} from "@/lib/db/supabase";

async function findCaseByShareCode(
  normalizedCode: string
): Promise<{ record: CustomCaseRecord | null; source: "supabase" | "memory" }> {
  const supabase = getSupabaseAdminClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("deal_cases")
        .select("*")
        .ilike("share_code", normalizedCode)
        .limit(1);

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped = mapDbRowToCustomCase(data[0]);
        if (mapped) {
          return { record: mapped, source: "supabase" };
        }
      }

      if (error || !data || data.length === 0) {
        const { data: allRows, error: scanErr } = await supabase
          .from("deal_cases")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(250);

        if (!scanErr && Array.isArray(allRows)) {
          for (const row of allRows) {
            const mapped = mapDbRowToCustomCase(row);
            if (mapped && normalizeShareCode(mapped.shareCode) === normalizedCode) {
              return { record: mapped, source: "supabase" };
            }
          }
        }
      }
    } catch {
      // Fall through to memory fallback
    }
  }

  const memMatch =
    getFallbackCasesStore().find(
      (item) => normalizeShareCode(item.shareCode) === normalizedCode
    ) ?? null;

  return { record: memMatch, source: "memory" };
}

function normalizeJoinRole(raw: unknown): JoinRole {
  return typeof raw === "string" && raw.trim().toLowerCase() === "seller"
    ? "seller"
    : "buyer";
}

function unauthenticatedResponse() {
  return NextResponse.json(
    {
      ok: false,
      requiresAuth: true,
      error: "Please sign in to join a shared deal room.",
    },
    { status: 401 }
  );
}

/**
 * GET /api/cases/join?code=<10-char-code>&role=buyer|seller
 * Requires an authenticated user (verified Supabase Bearer token or active signed-in actor).
 * Unauthenticated / guest requests are strictly rejected with HTTP 401.
 */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const actor = await resolveRequestActor(req, url.searchParams.get("userId"));
    if (actor.rejectedUnsignedIdentity || !actor.userId) {
      return unauthenticatedResponse();
    }

    const rawCode =
      url.searchParams.get("code") ?? url.searchParams.get("shareCode") ?? "";
    const shareCode = normalizeShareCode(rawCode);
    const role = normalizeJoinRole(url.searchParams.get("role"));

    if (!isValidShareCode(shareCode)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Enter a valid 10-character Deal Share Code (letters & numbers).",
        },
        { status: 400 }
      );
    }

    const { record, source } = await findCaseByShareCode(shareCode);
    if (!record) {
      return NextResponse.json(
        {
          ok: false,
          error: `Deal code ${shareCode} not found. Check the 10-character code and try again.`,
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      case: record,
      role,
      joinedAs: role,
      persisted: source,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to look up Deal Share Code right now." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/cases/join
 * Joins a private deal room using a 10-character Share Code as Buyer or Seller.
 * Strictly requires a signed-in user (HTTP 401 if unauthenticated/guest).
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as {
      shareCode?: string;
      code?: string;
      role?: string;
      userId?: string;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const actor = await resolveRequestActor(req, body.userId);
    if (actor.rejectedUnsignedIdentity || !actor.userId) {
      return unauthenticatedResponse();
    }

    const shareCode = normalizeShareCode(body.shareCode ?? body.code ?? "");
    const role = normalizeJoinRole(body.role);

    if (!isValidShareCode(shareCode)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Enter a valid 10-character Deal Share Code (letters & numbers).",
        },
        { status: 400 }
      );
    }

    const { record } = await findCaseByShareCode(shareCode);
    if (!record) {
      return NextResponse.json(
        {
          ok: false,
          error: `Deal code ${shareCode} not found. Check the 10-character code and try again.`,
        },
        { status: 404 }
      );
    }

    const actorId = actor.userId;
    const isCreator = Boolean(record.userId && record.userId === actorId);

    if (!isCreator) {
      if (role === "buyer" && record.buyerUserId && record.buyerUserId !== actorId) {
        return NextResponse.json(
          {
            ok: false,
            error: "This deal's Buyer slot is already claimed by another verified user.",
          },
          { status: 409 }
        );
      }
      if (role === "seller" && record.sellerUserId && record.sellerUserId !== actorId) {
        return NextResponse.json(
          {
            ok: false,
            error: "This deal's Seller slot is already claimed by another verified user.",
          },
          { status: 409 }
        );
      }
    }

    const updated: CustomCaseRecord = isCreator
      ? record
      : {
          ...record,
          buyerUserId: role === "buyer" ? actorId : record.buyerUserId,
          sellerUserId: role === "seller" ? actorId : record.sellerUserId,
        };

    const supabase = getSupabaseAdminClient();
    if (supabase && !isCreator) {
      try {
        const availableCols = await getDealCasesTableColumns();
        const adaptiveRow = buildAdaptiveDealCaseDbRow(updated, availableCols);
        const { data: saved, error: updateErr } = await supabase
          .from("deal_cases")
          .update(adaptiveRow)
          .eq("id", updated.id)
          .select("*")
          .single();

        if (!updateErr && saved) {
          const parsed = mapDbRowToCustomCase(saved) ?? updated;
          return NextResponse.json({
            ok: true,
            case: parsed,
            role,
            joinedAs: role,
            persisted: "supabase",
          });
        }
      } catch {
        // Return matched record cleanly even if participant column update isn't present in custom schema
      }
    }

    // Also update in-memory fallback store
    const store = getFallbackCasesStore();
    const idx = store.findIndex((item) => item.id === updated.id);
    if (idx >= 0) {
      const next = [...store];
      next[idx] = updated;
      setFallbackCasesStore(next);
    }

    return NextResponse.json({
      ok: true,
      case: updated,
      role,
      joinedAs: role,
      persisted: supabase ? "supabase" : "memory",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to join deal room right now." },
      { status: 500 }
    );
  }
}
