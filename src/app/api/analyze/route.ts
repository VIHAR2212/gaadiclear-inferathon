import { NextRequest, NextResponse } from "next/server";
import demoCases from "../../../../data/demo-cases.json";
import { analyzeDealCase } from "@/lib/sie/pipeline";
import { saveVerifiedDealState } from "@/lib/audit/store";
import { DemoCasePreset } from "@/types/deal";

const PRESETS = demoCases as DemoCasePreset[];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
    const customMessage =
      typeof body?.customMessage === "string" ? body.customMessage.slice(0, 1000) : undefined;

    const selected = PRESETS.find((c) => c.id === caseId) || PRESETS[0];
    const result = await analyzeDealCase(selected, customMessage);
    const verified = saveVerifiedDealState(selected.id, result);

    return NextResponse.json({ ok: true, result: verified });
  } catch (error) {
    console.error("Analyze endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to run GaadiClear SIE pipeline" },
      { status: 500 }
    );
  }
}
