import { NextRequest, NextResponse } from "next/server";
import demoCases from "../../../../data/demo-cases.json";
import { analyzeDealCase } from "@/lib/sie/pipeline";
import { DemoCasePreset } from "@/types/deal";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const caseId = body.caseId as string;
    const customMessage = body.customMessage as string | undefined;

    const presets = demoCases as DemoCasePreset[];
    const selected = presets.find((c) => c.id === caseId) || presets[0];

    const result = await analyzeDealCase(selected, customMessage);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("Analyze endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to run GaadiClear SIE pipeline" },
      { status: 500 }
    );
  }
}
