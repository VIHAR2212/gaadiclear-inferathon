import { NextRequest, NextResponse } from "next/server";
import {
  createCustomCaseRecord,
  CustomCaseRecord,
  getNextCustomCaseNumber,
  isCustomCaseId,
  parseCustomCaseRecord,
} from "@/lib/cases/custom-cases";
import {
  getSupabaseAdminClient,
  isSupabaseConfigured,
  mapCustomCaseToDbRow,
  mapDbRowToCustomCase,
} from "@/lib/db/supabase";

const BUILTIN_CASE_ID_PATTERN = /^case-[1-5]$/i;

const globalForCasesFallback = globalThis as typeof globalThis & {
  __gaadiClearFallbackCases?: CustomCaseRecord[];
};

function getFallbackCases(): CustomCaseRecord[] {
  if (!globalForCasesFallback.__gaadiClearFallbackCases) {
    globalForCasesFallback.__gaadiClearFallbackCases = [];
  }
  return globalForCasesFallback.__gaadiClearFallbackCases;
}

function setFallbackCases(next: CustomCaseRecord[]): void {
  globalForCasesFallback.__gaadiClearFallbackCases = next;
}

export async function GET() {
  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({
      ok: true,
      supabaseConnected: false,
      cases: getFallbackCases(),
    });
  }

  try {
    const { data, error } = await supabase
      .from("deal_cases")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Supabase GET /api/cases failed:", error.message);
      return NextResponse.json({
        ok: true,
        supabaseConnected: false,
        cases: getFallbackCases(),
      });
    }

    const cases: CustomCaseRecord[] = [];
    const seen = new Set<string>();
    for (const row of data || []) {
      const parsed = mapDbRowToCustomCase(row);
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        cases.push(parsed);
      }
    }

    return NextResponse.json({
      ok: true,
      supabaseConnected: true,
      cases,
    });
  } catch (err) {
    console.error("Unexpected error in GET /api/cases:", err);
    return NextResponse.json({
      ok: true,
      supabaseConnected: false,
      cases: getFallbackCases(),
    });
  }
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

  // Never allow creating or overwriting built-in Cases 1 to 5
  const rawId = typeof body?.id === "string" ? body.id.trim() : "";
  if (rawId && BUILTIN_CASE_ID_PATTERN.test(rawId)) {
    return NextResponse.json(
      { ok: false, error: "Built-in demo cases 1 to 5 cannot be modified." },
      { status: 403 }
    );
  }

  const supabase = getSupabaseAdminClient();
  let existingCases: CustomCaseRecord[] = getFallbackCases();

  if (supabase) {
    try {
      const { data } = await supabase
        .from("deal_cases")
        .select("id, case_number")
        .order("created_at", { ascending: true });
      if (Array.isArray(data)) {
        existingCases = data
          .map((row) => ({
            id: String(row.id || ""),
            caseNumber: Number(row.case_number || 0),
          }))
          .filter((item) => isCustomCaseId(item.id) && Number.isInteger(item.caseNumber))
          .map(
            (item) =>
              ({
                id: item.id,
                caseNumber: item.caseNumber,
              }) as CustomCaseRecord
          );
      }
    } catch {
      // Keep fallback list for case numbering
    }
  }

  // Validate either a pre-formed CustomCaseRecord or raw NewCustomCaseInput
  let candidate: CustomCaseRecord | null = null;
  if (rawId) {
    candidate = parseCustomCaseRecord(body);
  }

  if (!candidate) {
    candidate = createCustomCaseRecord(
      {
        vehicleNumber: String(body?.vehicleNumber ?? ""),
        carName: String(body?.carName ?? ""),
        sellerName: String(body?.sellerName ?? ""),
        buyerName: String(body?.buyerName ?? ""),
        agreedPriceInr: Number(body?.agreedPriceInr),
        tokenPaidInr: Number(body?.tokenPaidInr ?? 0),
        sellerNote: typeof body?.sellerNote === "string" ? body.sellerNote : "",
      },
      existingCases
    );
  }

  if (!candidate) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Invalid deal case fields. Provide a valid Indian vehicle number, car model, seller, buyer, and positive INR price.",
      },
      { status: 400 }
    );
  }

  // Prevent ID collisions if multiple tabs/devices create a case simultaneously
  const existingIds = new Set(existingCases.map((c) => c.id));
  if (existingIds.has(candidate.id)) {
    const nextNum = getNextCustomCaseNumber(existingCases);
    candidate = {
      ...candidate,
      id: `custom-${nextNum}`,
      caseNumber: nextNum,
    };
  }

  if (!supabase) {
    const nextFallback = [
      ...getFallbackCases().filter((c) => c.id !== candidate!.id),
      candidate,
    ];
    setFallbackCases(nextFallback);
    return NextResponse.json(
      {
        ok: true,
        persisted: "local",
        supabaseConnected: false,
        case: candidate,
      },
      { status: 201 }
    );
  }

  try {
    const dbRow = mapCustomCaseToDbRow(candidate);
    const { data, error } = await supabase
      .from("deal_cases")
      .insert(dbRow)
      .select("*")
      .single();

    if (error) {
      console.error("Supabase POST /api/cases failed:", error.message);
      const nextFallback = [
        ...getFallbackCases().filter((c) => c.id !== candidate!.id),
        candidate,
      ];
      setFallbackCases(nextFallback);
      return NextResponse.json(
        {
          ok: true,
          persisted: "local",
          supabaseConnected: false,
          case: candidate,
        },
        { status: 201 }
      );
    }

    const saved = mapDbRowToCustomCase(data) ?? candidate;
    return NextResponse.json(
      {
        ok: true,
        persisted: "supabase",
        supabaseConnected: isSupabaseConfigured(),
        case: saved,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Unexpected error in POST /api/cases:", err);
    const nextFallback = [
      ...getFallbackCases().filter((c) => c.id !== candidate!.id),
      candidate,
    ];
    setFallbackCases(nextFallback);
    return NextResponse.json(
      {
        ok: true,
        persisted: "local",
        supabaseConnected: false,
        case: candidate,
      },
      { status: 201 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "A custom case id query parameter is required." },
      { status: 400 }
    );
  }

  if (BUILTIN_CASE_ID_PATTERN.test(id)) {
    return NextResponse.json(
      { ok: false, error: "Built-in demo cases 1 to 5 are protected and cannot be deleted." },
      { status: 403 }
    );
  }

  if (!isCustomCaseId(id)) {
    return NextResponse.json(
      { ok: false, error: "Invalid custom case id." },
      { status: 400 }
    );
  }

  // Always clean in-memory fallback
  setFallbackCases(getFallbackCases().filter((item) => item.id !== id));

  const supabase = getSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json({
      ok: true,
      deletedId: id,
      supabaseConnected: false,
    });
  }

  try {
    const { error } = await supabase.from("deal_cases").delete().eq("id", id);
    if (error) {
      console.error("Supabase DELETE /api/cases failed:", error.message);
      return NextResponse.json(
        { ok: false, error: "Failed to delete case from database." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      deletedId: id,
      supabaseConnected: true,
    });
  } catch (err) {
    console.error("Unexpected error in DELETE /api/cases:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to delete case from database." },
      { status: 500 }
    );
  }
}
