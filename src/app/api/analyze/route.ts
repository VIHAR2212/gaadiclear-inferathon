import { NextRequest, NextResponse } from "next/server";
import {
  analyzeDealCase,
  ChallanSplitOption,
  ClarificationReply,
} from "@/lib/sie/pipeline";
import { getSieMode } from "@/lib/sie/client";
import {
  clearUploadedArtifactsForCase,
  getUploadedArtifactsForCase,
  issueDealStateToken,
  saveVerifiedDealState,
} from "@/lib/audit/store";
import { getPresetOrDefault } from "@/lib/data/presets";
import {
  buildCustomCasePreset,
  isCustomCaseId,
  parseCustomCaseRecord,
} from "@/lib/cases/custom-cases";

export const maxDuration = 60;

const VALID_CHALLAN_SPLITS = new Set<ChallanSplitOption>([
  "50_50",
  "100_seller",
  "0_buyer",
]);

function parseClarificationReply(raw: unknown): ClarificationReply | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.confirmThirdPartySender !== "boolean") return undefined;
  const split = obj.challanSplit as ChallanSplitOption;
  if (!VALID_CHALLAN_SPLITS.has(split)) return undefined;
  return {
    confirmThirdPartySender: obj.confirmThirdPartySender,
    challanSplit: split,
  };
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

  try {
    const caseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
    const customMessage =
      typeof body?.customMessage === "string"
        ? body.customMessage.trim().slice(0, 1000) || undefined
        : undefined;
    const preserveUploads = body?.preserveUploads === true;
    const clarificationReply = parseClarificationReply(body?.clarificationReply);

    let selected = getPresetOrDefault(caseId);
    if (isCustomCaseId(caseId)) {
      const parsedCustom = parseCustomCaseRecord(body?.customCase);
      if (!parsedCustom || parsedCustom.id !== caseId) {
        return NextResponse.json(
          { ok: false, error: "Invalid custom case details." },
          { status: 400 }
        );
      }
      selected = buildCustomCasePreset(parsedCustom);
    }

    if (!preserveUploads) {
      clearUploadedArtifactsForCase(selected.id);
    }

    const extraArtifacts = preserveUploads ? getUploadedArtifactsForCase(selected.id) : [];
    const result = await analyzeDealCase(
      selected,
      customMessage,
      extraArtifacts,
      clarificationReply
    );
    const verified = saveVerifiedDealState(selected.id, result);
    const dealStateToken = issueDealStateToken(selected.id, verified);

    return NextResponse.json({
      ok: true,
      sieMode: getSieMode(),
      result: verified,
      dealStateToken,
    });
  } catch (error) {
    console.error("Analyze endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to run GaadiClear SIE pipeline" },
      { status: 500 }
    );
  }
}
