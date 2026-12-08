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
  isDemoActorId,
  mapDbRowToCustomCase,
  ResolvedRequestActor,
  resolveRequestActor,
  setFallbackCasesStore,
} from "@/lib/db/supabase";
import { signCaseRecord } from "@/lib/security/case-record-signature";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import { isGenericPartyPlaceholder } from "@/lib/auth/display-name";
import { stripInternalStorageKeys } from "@/lib/documents/types";

function sanitizeCaseForClient(record: CustomCaseRecord): CustomCaseRecord {
  if (!record.uploadedFiles || record.uploadedFiles.length === 0) {
    return record;
  }
  return {
    ...record,
    uploadedFiles: stripInternalStorageKeys(record.uploadedFiles),
  };
}

/**
 * Unsigned demo actors may only join deals created by other demo actors, never a deal
 * owned by a real (Supabase-verified) account.
 */
function demoActorBlocked(actor: ResolvedRequestActor, record: CustomCaseRecord): boolean {
  return Boolean(actor.isDemo && record.userId && !isDemoActorId(record.userId));
}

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

      return { record: null, source: "supabase" };
    } catch {
      return { record: null, source: "supabase" };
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
  const limited = rateLimitOrNull(req, "cases-join", 30, 60_000);
  if (limited) return limited;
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
    if (!record || demoActorBlocked(actor, record)) {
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
      case: sanitizeCaseForClient(signCaseRecord(record)),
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
  const limited = rateLimitOrNull(req, "cases-join", 30, 60_000);
  if (limited) return limited;
  try {
    const body = (await req.json().catch(() => null)) as {
      shareCode?: string;
      code?: string;
      role?: string;
      userId?: string;
      userEmail?: string;
      userName?: string;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const actor = await resolveRequestActor(req, body.userId, body.userEmail, body.userName);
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
    if (!record || demoActorBlocked(actor, record)) {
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

    const joiningDisplayName = actor.displayName.trim();
    const shouldUpdateBuyerName =
      !isCreator &&
      role === "buyer" &&
      Boolean(joiningDisplayName) &&
      (record.buyerUserId !== actorId ||
        isGenericPartyPlaceholder(record.buyerName) ||
        record.buyerName !== joiningDisplayName);
    const shouldUpdateSellerName =
      !isCreator &&
      role === "seller" &&
      Boolean(joiningDisplayName) &&
      (record.sellerUserId !== actorId ||
        isGenericPartyPlaceholder(record.sellerName) ||
        record.sellerName !== joiningDisplayName);

    const updated: CustomCaseRecord = isCreator
      ? record
      : {
          ...record,
          buyerUserId: role === "buyer" ? actorId : record.buyerUserId,
          sellerUserId: role === "seller" ? actorId : record.sellerUserId,
          buyerName: shouldUpdateBuyerName ? joiningDisplayName : record.buyerName,
          sellerName: shouldUpdateSellerName ? joiningDisplayName : record.sellerName,
          ...(role === "buyer" && actor.userEmail && !record.buyerEmail
            ? { buyerEmail: actor.userEmail }
            : {}),
          ...(role === "seller" && actor.userEmail && !record.sellerEmail
            ? { sellerEmail: actor.userEmail }
            : {}),
        };

    const supabase = getSupabaseAdminClient();
    if (supabase && !isCreator) {
      try {
        const availableCols = await getDealCasesTableColumns();
        const slotColumn = role === "buyer" ? "buyer_user_id" : "seller_user_id";
        const nameColumn =
          role === "buyer"
            ? availableCols?.has("buyer_name")
              ? "buyer_name"
              : availableCols?.has("buyer")
              ? "buyer"
              : null
            : availableCols?.has("seller_name")
            ? "seller_name"
            : availableCols?.has("seller")
            ? "seller"
            : null;
        const emailColumn =
          role === "buyer"
            ? availableCols?.has("buyer_email")
              ? "buyer_email"
              : null
            : availableCols?.has("seller_email")
            ? "seller_email"
            : null;
        const alreadyMine =
          role === "buyer" ? record.buyerUserId === actorId : record.sellerUserId === actorId;

        const patchPayload: Record<string, unknown> = { [slotColumn]: actorId };
        if (nameColumn && joiningDisplayName) {
          patchPayload[nameColumn] = joiningDisplayName;
        }
        if (emailColumn && actor.userEmail) {
          const existingEmail = role === "buyer" ? record.buyerEmail : record.sellerEmail;
          if (!existingEmail) {
            patchPayload[emailColumn] = actor.userEmail;
          }
        }
        for (const jsonCol of ["payload", "deal_data", "case_data", "metadata", "data"]) {
          if (availableCols?.has(jsonCol)) {
            patchPayload[jsonCol] = updated;
            break;
          }
        }

        if (availableCols?.has(slotColumn) && !alreadyMine) {
          // Atomic claim: only succeeds while the slot is still empty
          const { data: claimed, error: claimErr } = await supabase
            .from("deal_cases")
            .update(patchPayload)
            .eq("id", record.id)
            .is(slotColumn, null)
            .select("*");
          if (claimErr) {
            return NextResponse.json(
              { ok: false, error: "Unable to join deal room right now." },
              { status: 502 }
            );
          }
          if (!Array.isArray(claimed) || claimed.length === 0) {
            return NextResponse.json(
              {
                ok: false,
                error: `This deal's ${role === "buyer" ? "Buyer" : "Seller"} slot is already claimed by another verified user.`,
              },
              { status: 409 }
            );
          }
          const parsed = mapDbRowToCustomCase(claimed[0]) ?? updated;
          return NextResponse.json({
            ok: true,
            case: sanitizeCaseForClient(parsed),
            role,
            joinedAs: role,
            persisted: "supabase",
          });
        }

        if (alreadyMine && (shouldUpdateBuyerName || shouldUpdateSellerName)) {
          const nameUpdatePayload: Record<string, unknown> = {};
          if (nameColumn && joiningDisplayName) {
            nameUpdatePayload[nameColumn] = joiningDisplayName;
          }
          if (emailColumn && actor.userEmail) {
            const existingEmail = role === "buyer" ? record.buyerEmail : record.sellerEmail;
            if (!existingEmail) {
              nameUpdatePayload[emailColumn] = actor.userEmail;
            }
          }
          for (const jsonCol of ["payload", "deal_data", "case_data", "metadata", "data"]) {
            if (availableCols?.has(jsonCol)) {
              nameUpdatePayload[jsonCol] = updated;
              break;
            }
          }
          if (Object.keys(nameUpdatePayload).length > 0) {
            const { data: synced } = await supabase
              .from("deal_cases")
              .update(nameUpdatePayload)
              .eq("id", record.id)
              .eq(slotColumn, actorId)
              .select("*")
              .maybeSingle();
            if (synced) {
              return NextResponse.json({
                ok: true,
                case: sanitizeCaseForClient(mapDbRowToCustomCase(synced) ?? updated),
                role,
                joinedAs: role,
                persisted: "supabase",
              });
            }
          }
        }

        if (!alreadyMine) {
          // Schema without participant columns: fall back to a full-row update
          const adaptiveRow = buildAdaptiveDealCaseDbRow(updated, availableCols);
          delete adaptiveRow.id;
          delete adaptiveRow.created_at;
          const { data: saved, error: updateErr } = await supabase
            .from("deal_cases")
            .update(adaptiveRow)
            .eq("id", updated.id)
            .select("*")
            .single();
          if (updateErr || !saved) {
            return NextResponse.json(
              { ok: false, error: "Unable to join deal room right now." },
              { status: 502 }
            );
          }
          return NextResponse.json({
            ok: true,
            case: sanitizeCaseForClient(mapDbRowToCustomCase(saved) ?? updated),
            role,
            joinedAs: role,
            persisted: "supabase",
          });
        }
      } catch {
        return NextResponse.json(
          { ok: false, error: "Unable to join deal room right now." },
          { status: 502 }
        );
      }
    }

    // In-memory fallback store (offline mode)
    const store = getFallbackCasesStore();
    const idx = store.findIndex((item) => item.id === updated.id);
    const signed = signCaseRecord(updated);
    if (idx >= 0) {
      const next = [...store];
      next[idx] = signed;
      setFallbackCasesStore(next);
    } else if (!supabase) {
      setFallbackCasesStore([...store, signed]);
    }

    return NextResponse.json({
      ok: true,
      case: sanitizeCaseForClient(signed),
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
