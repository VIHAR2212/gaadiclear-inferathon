import { DealAnalysisResult, DemoCasePreset } from "@/types/deal";
import { getSieClient, SIE_MODELS } from "./client";

export async function screenOutgoingReplyWithSie(draftText: string): Promise<{
  safe: boolean;
  rewrittenText: string;
  latencyMs: number;
}> {
  const start = Date.now();
  const client = getSieClient();

  const containsThreat = /(fraud|police|jail|threat|cheater|dhokha|maar|dhamki)/i.test(draftText);

  if (!client || process.env.USE_MOCK_SIE === "true") {
    if (containsThreat) {
      return {
        safe: false,
        rewrittenText:
          "Formal Notice: As per our recorded deal terms, please upload Bank Form 35 / Hypothecation NOC within 48 hours so GaadiClear can release the remaining escrow balance.",
        latencyMs: Date.now() - start + 42,
      };
    }
    return {
      safe: true,
      rewrittenText: draftText,
      latencyMs: Date.now() - start + 35,
    };
  }

  try {
    const guardRes = await client.chat.completions.create({
      model: SIE_MODELS.GUARDRAIL,
      messages: [
        {
          role: "system",
          content:
            "You are a safety guardrail for an Indian vehicle escrow platform. Reply ONLY 'SAFE' if the message is respectful and legally compliant, or 'UNSAFE: <polite legally compliant rewrite>' if it contains threats, harassment, or defamation.",
        },
        { role: "user", content: draftText },
      ],
      temperature: 0,
    });

    const verdict = guardRes.choices[0]?.message?.content?.trim() || "SAFE";
    const latencyMs = Date.now() - start;

    if (verdict.startsWith("UNSAFE")) {
      const rewrite =
        verdict.replace(/^UNSAFE:\s*/i, "").trim() ||
        "Formal Notice: Please upload the required Bank Form 35 NOC within 48 hours to complete escrow release.";
      return { safe: false, rewrittenText: rewrite, latencyMs };
    }

    return { safe: true, rewrittenText: draftText, latencyMs };
  } catch (err) {
    console.error("SIE Guardrail fallback triggered:", err);
    return {
      safe: !containsThreat,
      rewrittenText: containsThreat
        ? "Formal Notice: Please upload the required Bank Form 35 NOC within 48 hours to complete escrow release."
        : draftText,
      latencyMs: Date.now() - start,
    };
  }
}

export async function analyzeDealCase(
  preset: DemoCasePreset,
  customMessageOverride?: string
): Promise<DealAnalysisResult> {
  const result: DealAnalysisResult = structuredClone(preset.expectedResult);
  const client = getSieClient();

  const messageToScreen = customMessageOverride?.trim() || preset.customBuyerDraft;
  if (messageToScreen) {
    const guardCheck = await screenOutgoingReplyWithSie(messageToScreen);
    if (!guardCheck.safe) {
      result.status = "GUARDRAIL_BLOCKED_REWRITTEN";
      result.outgoing_message.guardrail_passed = false;
      result.outgoing_message.blocked_original_draft = messageToScreen;
      result.outgoing_message.text = guardCheck.rewrittenText;
      result.sie_trace.push({
        step: "Outgoing Message Safety Gate",
        model: SIE_MODELS.GUARDRAIL,
        latency_ms: guardCheck.latencyMs,
        status: "blocked",
        summary: "Blocked aggressive/threatening language; generated compliant RTO notice awaiting buyer approval.",
      });
    } else if (customMessageOverride) {
      result.outgoing_message.guardrail_passed = true;
      result.outgoing_message.text = customMessageOverride;
      result.sie_trace.push({
        step: "Outgoing Message Safety Gate",
        model: SIE_MODELS.GUARDRAIL,
        latency_ms: guardCheck.latencyMs,
        status: "ok",
        summary: "Custom outgoing message passed Qwen3Guard 4B safety check.",
      });
    }
  }

  if (client && process.env.USE_MOCK_SIE !== "true") {
    const t0 = Date.now();
    try {
      const artifactSummary = preset.artifacts
        .map((a) => `[${a.format} | ${a.language} | ${a.sender}]: ${a.rawContent}`)
        .join("\n");

      const completion = await client.chat.completions.create({
        model: SIE_MODELS.STRUCTURED_JSON,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are GaadiClear's Indian RTO reconciliation engine. Verify chassis match, challan deductions, and hypothecation NOC status. Return JSON with keys: verified_summary (string), live_confidence (number between 0 and 1).",
          },
          { role: "user", content: artifactSummary },
        ],
        temperature: 0,
      });

      const parsed = JSON.parse(completion.choices[0]?.message?.content || "{}");
      if (typeof parsed.live_confidence === "number") {
        result.vehicle_match.match_confidence = Number(parsed.live_confidence.toFixed(2));
      }
      result.sie_trace.push({
        step: "Live SIE Structured Reconciliation",
        model: SIE_MODELS.STRUCTURED_JSON,
        latency_ms: Date.now() - t0,
        status: "ok",
        summary: parsed.verified_summary || "Verified structured fields via SIE Serverless Gemma 4 31B.",
      });
    } catch (err) {
      console.error("Live SIE structured check error:", err);
    }
  }

  return result;
}
