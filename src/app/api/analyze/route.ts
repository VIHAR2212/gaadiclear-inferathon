import { NextRequest, NextResponse } from "next/server";
import { analyzeDealCase } from "@/lib/sie/pipeline";
import { getSieMode } from "@/lib/sie/client";
import {
  clearUploadedArtifactsForCase,
  getUploadedArtifactsForCase,
  saveVerifiedDealState,
} from "@/lib/audit/store";
import { getPresetOrDefault } from "@/lib/data/presets";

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

  try {
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
    const customMessage =
      typeof body?.customMessage === "string"
        ? body.customMessage.trim().slice(0, 1000) || undefined
        : undefined;
    const preserveUploads = body?.preserveUploads === true;

    const selected = getPresetOrDefault(caseId);
    if (!preserveUploads) {
      clearUploadedArtifactsForCase(selected.id);
    }

    const extraArtifacts = preserveUploads ? getUploadedArtifactsForCase(selected.id) : [];
    const result = await analyzeDealCase(selected, customMessage, extraArtifacts);
    const verified = saveVerifiedDealState(selected.id, result);

    return NextResponse.json({
      ok: true,
      sieMode: getSieMode(),
      result: verified,
    });
  } catch (error) {
    console.error("Analyze endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to run GaadiClear SIE pipeline" },
      { status: 500 }
    );
  }
}
