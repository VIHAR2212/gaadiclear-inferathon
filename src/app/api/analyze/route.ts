import { NextRequest, NextResponse } from "next/server";
import { buildAiTraceForDeal, ChallanSplitOption, ClarificationReply } from "@/lib/sie/pipeline";
import { getSieMode, isLiveSieEnabled } from "@/lib/sie/client";
import { clearUploadedArtifactsForCase } from "@/lib/audit/store";
import { getPresetById, getPresetOrDefault } from "@/lib/data/presets";
import { isCustomCaseId } from "@/lib/cases/custom-cases";
import { isBuiltInDemoCaseId } from "@/lib/cases/case-persistence";
import { resolveRequestActor } from "@/lib/db/supabase";
import {
  analyzeWithContext,
  persistContextState,
  resolveDealContext,
} from "@/lib/security/trusted-deal";
import { issueClarificationAttestation } from "@/lib/security/evidence";
import { rateLimitOrNull } from "@/lib/security/rate-limit";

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
  const limited = rateLimitOrNull(req, "analyze", 40, 60_000);
  if (limited) return limited;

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
    const rawCaseId = typeof body?.caseId === "string" ? body.caseId.trim() : "";
    const caseId =
      isCustomCaseId(rawCaseId) || isBuiltInDemoCaseId(rawCaseId)
        ? rawCaseId
        : getPresetOrDefault(rawCaseId).id;
    const customMessage =
      typeof body?.customMessage === "string"
        ? body.customMessage.trim().slice(0, 1000) || undefined
        : undefined;
    const preserveUploads = body?.preserveUploads === true;
    const clarificationReply = parseClarificationReply(body?.clarificationReply);

    const actor = await resolveRequestActor(req, body?.userId ?? body?.user_id);
    if (actor.rejectedUnsignedIdentity) {
      return NextResponse.json(
        { ok: false, error: "Valid authentication token required to analyze this private deal." },
        { status: 401 }
      );
    }

    // A fresh (non-preserving) run of a demo case starts from the clean fixture.
    const freshDemoRun = isBuiltInDemoCaseId(caseId) && !preserveUploads;
    const resolved = await resolveDealContext(req, {
      caseId,
      actor,
      clientCustomCase: body?.customCase,
      clientState: freshDemoRun ? undefined : body?.persistedState,
    });
    if (!resolved.ok) {
      return NextResponse.json({ ok: false, error: resolved.error }, { status: resolved.status });
    }
    const ctx = resolved.ctx;

    if (freshDemoRun) {
      clearUploadedArtifactsForCase(ctx.scope);
      ctx.trusted = {
        verifiedDocs: {
          rcVerified: false,
          nocVerified: false,
          insuranceVerified: false,
          pucVerified: false,
          uploadedItems: [],
        },
        uploadedArtifacts: [],
        clarification: null,
      };
      const base = getPresetById(caseId);
      if (base) ctx.preset = base;
    }

    if (clarificationReply?.confirmThirdPartySender) {
      if (ctx.isCustom && (ctx.serverRole === "seller" || ctx.serverRole === null)) {
        return NextResponse.json(
          { ok: false, error: "Only the Buyer or Broker can confirm the UPI sender and fine split." },
          { status: 403 }
        );
      }
      ctx.trusted = {
        ...ctx.trusted,
        clarification: issueClarificationAttestation(ctx.scope, clarificationReply.challanSplit),
      };
    }

    const { result, dealStateToken } = await analyzeWithContext(ctx, {
      customMessage,
      clarificationReply,
    });

    if (clarificationReply?.confirmThirdPartySender) {
      await persistContextState(ctx, { analysis: result });
    }

    return NextResponse.json({
      ok: true,
      sieMode: getSieMode(),
      result,
      ai_trace: buildAiTraceForDeal(result, isLiveSieEnabled()),
      dealStateToken,
      verifiedDocs: ctx.trusted.verifiedDocs,
      ...(ctx.trusted.clarification ? { clarificationState: ctx.trusted.clarification } : {}),
    });
  } catch (error) {
    console.error("Analyze endpoint failed:", error);
    return NextResponse.json(
      { ok: false, error: "Failed to run GaadiClear SIE pipeline" },
      { status: 500 }
    );
  }
}
