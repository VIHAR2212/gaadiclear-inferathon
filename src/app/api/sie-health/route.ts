import { NextRequest, NextResponse } from "next/server";
import { rateLimitOrNull } from "@/lib/security/rate-limit";
import { toFile } from "openai";
import {
  buildSieExtractUrl,
  callSiePdfOcrWithFailover,
  getSieApiKey,
  getSieBaseUrl,
  getSieClient,
  isLiveSieEnabled,
  PDF_OCR_COLD_START_RETRY_DELAY_MS,
  PDF_OCR_FAILOVER_HEALTH_DETAIL,
  SIE_MODELS,
  SieOperationType,
} from "@/lib/sie/client";

export interface SieModelHealthItem {
  id: string;
  label: string;
  operation: SieOperationType;
  model: string;
  endpoint: string;
  status: "OK" | "ERROR";
  latencyMs: number;
  reason: string;
}

export interface SieHealthResponse {
  ok: boolean;
  mode: "LIVE_SIE" | "FALLBACK_MOCK";
  baseUrl: string;
  checkedAt: string;
  latencyMs: number;
  summary: {
    okCount: number;
    total: number;
  };
  models: SieModelHealthItem[];
  embeddingProbe?: SieModelHealthItem;
}

const PROBE_TIMEOUT_MS = 8_000;
const LIVE_PROBE_CACHE_TTL_MS = 120_000;

let cachedLiveProbe: { baseUrl: string; expiresAt: number; payload: SieHealthResponse } | null =
  null;

// Tiny valid 1x1 white PNG (68 bytes) for lightweight OCR probe
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";

/**
 * Generates a valid 0.1s 8kHz mono 16-bit PCM silent WAV buffer for Whisper health probe.
 */
function buildSilentWavBuffer(): Buffer {
  const sampleRate = 8000;
  const numSamples = 800; // 0.1s
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

const EIGHT_SIE_MODELS = [
  {
    id: "photo-ocr",
    label: "Photo & Receipt OCR",
    operation: "EXTRACT" as const,
    model: SIE_MODELS.PHOTO_OCR,
    endpoint: "/v1/extract/zai-org/GLM-OCR",
  },
  {
    id: "pdf-ocr",
    label: "PDF Document OCR",
    operation: "EXTRACT" as const,
    model: SIE_MODELS.PDF_OCR,
    endpoint: "/v1/extract/lightonai/LightOnOCR-2-1B",
  },
  {
    id: "audio-stt",
    label: "Vernacular Speech-to-Text",
    operation: "EXTRACT" as const,
    model: SIE_MODELS.AUDIO_STT,
    endpoint: "/v1/audio/transcriptions",
  },
  {
    id: "reranker",
    label: "Fuzzy Match Reranker",
    operation: "SCORE" as const,
    model: SIE_MODELS.RERANKER,
    endpoint: "/v1/score/Qwen/Qwen3-Reranker-4B",
  },
  {
    id: "reasoning-json",
    label: "Reasoning & JSON Engine",
    operation: "EXTRACT" as const,
    model: SIE_MODELS.STRUCTURED_JSON,
    endpoint: "/v1/chat/completions",
  },
  {
    id: "rule-gate",
    label: "RTO Rule Zero-Shot Gate",
    operation: "SCORE" as const,
    model: SIE_MODELS.RULE_DECIDER,
    endpoint: "/v1/extract/MoritzLaurer/deberta-v3-large-zeroshot-v2.0",
  },
  {
    id: "pii-ner",
    label: "PII Redaction NER",
    operation: "EXTRACT" as const,
    model: SIE_MODELS.PII_REDACT,
    endpoint: "/v1/extract/numind/NuNER_Zero-span",
  },
  {
    id: "guardrail",
    label: "Safety Guardrail",
    operation: "GUARD" as const,
    model: SIE_MODELS.GUARDRAIL,
    endpoint: "/v1/chat/completions",
  },
] as const;

const EMBEDDING_PROBE_SPEC = {
  id: "semantic-embed",
  label: "Vehicle Semantic Embeddings",
  operation: "ENCODE" as const,
  model: SIE_MODELS.EMBEDDING,
  endpoint: "/v1/embeddings",
} as const;

async function probeEmbeddingModel(
  apiKey: string,
  baseUrl: string
): Promise<SieModelHealthItem> {
  const started = Date.now();
  try {
    const res = await fetch(`${baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: EMBEDDING_PROBE_SPEC.model,
        input: ["MH12AB4589 Hyundai i20 Asta 2021 Form 35 NOC verified"],
      }),
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        ...EMBEDDING_PROBE_SPEC,
        status: "ERROR",
        latencyMs,
        reason: await extractHttpReason(res),
      };
    }
    return {
      ...EMBEDDING_PROBE_SPEC,
      status: "OK",
      latencyMs,
      reason: "Live SIE 200 OK",
    };
  } catch (err) {
    return {
      ...EMBEDDING_PROBE_SPEC,
      status: "ERROR",
      latencyMs: Date.now() - started,
      reason: shortErrorReason(err),
    };
  }
}

function shortErrorReason(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || /abort|timeout/i.test(err.message)) {
      return `Timed out after ${PROBE_TIMEOUT_MS}ms`;
    }
    return err.message.replace(/\s+/g, " ").trim().slice(0, 90);
  }
  return "Request failed";
}

async function extractHttpReason(res: Response): Promise<string> {
  try {
    const raw = (await res.text()).replace(/\s+/g, " ").trim();
    if (!raw) return `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(raw) as {
        detail?: string | { message?: string };
        error?: string | { message?: string };
        message?: string;
      };
      const msg =
        (typeof parsed.detail === "string"
          ? parsed.detail
          : parsed.detail?.message) ||
        (typeof parsed.error === "string" ? parsed.error : parsed.error?.message) ||
        parsed.message;
      if (msg) return `HTTP ${res.status}: ${msg.slice(0, 80)}`;
    } catch {
      // Non-JSON error body
    }
    return `HTTP ${res.status}: ${raw.slice(0, 80)}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

async function probeSingleModel(
  spec: (typeof EIGHT_SIE_MODELS)[number],
  apiKey: string,
  baseUrl: string
): Promise<SieModelHealthItem> {
  const started = Date.now();
  try {
    if (spec.id === "photo-ocr") {
      const res = await fetch(buildSieExtractUrl(spec.model, baseUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: spec.model,
          items: [
            {
              images: [
                {
                  data: TINY_PNG_BASE64,
                  format: "png",
                },
              ],
            },
          ],
        }),
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        return {
          ...spec,
          status: "ERROR",
          latencyMs,
          reason: await extractHttpReason(res),
        };
      }
      return { ...spec, status: "OK", latencyMs, reason: "Live SIE 200 OK" };
    }

    if (spec.id === "pdf-ocr") {
      const pdfResult = await callSiePdfOcrWithFailover(
        {
          items: [
            {
              images: [
                {
                  data: TINY_PNG_BASE64,
                  format: "png",
                },
              ],
            },
          ],
        },
        {
          timeoutMs: PROBE_TIMEOUT_MS,
          retryDelayMs: PDF_OCR_COLD_START_RETRY_DELAY_MS,
          baseUrl,
          apiKey,
        }
      );
      const latencyMs = Date.now() - started;
      if (pdfResult.ok) {
        return {
          ...spec,
          status: "OK",
          latencyMs,
          reason: pdfResult.usedFailover
            ? PDF_OCR_FAILOVER_HEALTH_DETAIL
            : "Live SIE 200 OK",
        };
      }
      const reason = pdfResult.errorResponse
        ? await extractHttpReason(pdfResult.errorResponse)
        : pdfResult.errorMessage || `HTTP ${pdfResult.status || "Error"}`;
      return {
        ...spec,
        status: "ERROR",
        latencyMs,
        reason,
      };
    }

    if (spec.id === "audio-stt") {
      const client = getSieClient();
      if (!client) {
        return {
          ...spec,
          status: "ERROR",
          latencyMs: Date.now() - started,
          reason: "SIE client unavailable",
        };
      }
      const audioFile = await toFile(buildSilentWavBuffer(), "ping.wav", {
        type: "audio/wav",
      });
      await client.audio.transcriptions.create(
        {
          model: spec.model,
          file: audioFile,
        },
        { timeout: PROBE_TIMEOUT_MS }
      );
      return {
        ...spec,
        status: "OK",
        latencyMs: Date.now() - started,
        reason: "Live SIE 200 OK",
      };
    }

    if (spec.id === "reranker") {
      const scorePath = spec.model
        .split("/")
        .filter((segment) => segment.length > 0)
        .map((segment) => encodeURIComponent(segment))
        .join("/");
      const res = await fetch(`${baseUrl}/score/${scorePath}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          query: { text: "MH12AB4589 Hyundai i20" },
          items: [
            { text: "MH12AB4589 Hyundai i20 Asta 2021" },
            { text: "MH02EX9012 Tata Nexon" },
          ],
        }),
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        return {
          ...spec,
          status: "ERROR",
          latencyMs,
          reason: await extractHttpReason(res),
        };
      }
      return { ...spec, status: "OK", latencyMs, reason: "Live SIE 200 OK" };
    }

    if (spec.id === "reasoning-json" || spec.id === "guardrail") {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: spec.model,
          temperature: 0,
          max_tokens: 8,
          messages: [
            {
              role: "user",
              content:
                spec.id === "guardrail"
                  ? "Reply with SAFE: Namaste, please share Form 35 NOC."
                  : 'Reply with JSON {"ok":true}',
            },
          ],
        }),
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        return {
          ...spec,
          status: "ERROR",
          latencyMs,
          reason: await extractHttpReason(res),
        };
      }
      return { ...spec, status: "OK", latencyMs, reason: "Live SIE 200 OK" };
    }

    if (spec.id === "rule-gate") {
      const res = await fetch(buildSieExtractUrl(spec.model, baseUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          items: [{ text: "HDFC Bank Form 35 NOC verified, loan terminated." }],
          params: {
            labels: [
              "verified Form 35 hypothecation closure",
              "active bank loan without Form 35 NOC",
            ],
          },
        }),
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });
      const latencyMs = Date.now() - started;
      if (!res.ok) {
        return {
          ...spec,
          status: "ERROR",
          latencyMs,
          reason: await extractHttpReason(res),
        };
      }
      return { ...spec, status: "OK", latencyMs, reason: "Live SIE 200 OK" };
    }

    // pii-ner
    const res = await fetch(buildSieExtractUrl(spec.model, baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        items: [{ text: "Owner Rohan Deshmukh phone +91-9820112233" }],
        params: {
          labels: ["person", "phone_number"],
          threshold: 0.5,
        },
      }),
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        ...spec,
        status: "ERROR",
        latencyMs,
        reason: await extractHttpReason(res),
      };
    }
    return { ...spec, status: "OK", latencyMs, reason: "Live SIE 200 OK" };
  } catch (err) {
    return {
      ...spec,
      status: "ERROR",
      latencyMs: Date.now() - started,
      reason: shortErrorReason(err),
    };
  }
}

export async function GET(req: NextRequest) {
  const startedAll = Date.now();
  const baseUrl = getSieBaseUrl();
  const apiKey = getSieApiKey();
  const live = isLiveSieEnabled() && Boolean(apiKey);
  const checkedAt = new Date().toISOString();
  const quick = req.nextUrl.searchParams.get("quick") === "1";

  if (quick) {
    const payload: SieHealthResponse = {
      ok: true,
      mode: live ? "LIVE_SIE" : "FALLBACK_MOCK",
      baseUrl,
      checkedAt,
      latencyMs: Date.now() - startedAll,
      summary: { okCount: 0, total: EIGHT_SIE_MODELS.length },
      models: [],
    };
    return NextResponse.json(payload);
  }

  if (!live || !apiKey) {
    const reason =
      process.env.USE_MOCK_SIE === "true"
        ? "USE_MOCK_SIE=true (Fallback Mock active)"
        : "SIE_API_KEY not configured (Fallback Mock active)";
    const models: SieModelHealthItem[] = EIGHT_SIE_MODELS.map((spec) => ({
      ...spec,
      status: "ERROR",
      latencyMs: 0,
      reason,
    }));

    const embeddingProbe: SieModelHealthItem = {
      ...EMBEDDING_PROBE_SPEC,
      status: "ERROR",
      latencyMs: 0,
      reason,
    };

    const payload: SieHealthResponse = {
      ok: true,
      mode: "FALLBACK_MOCK",
      baseUrl,
      checkedAt,
      latencyMs: Date.now() - startedAll,
      summary: { okCount: 0, total: models.length },
      models,
      embeddingProbe,
    };
    return NextResponse.json(payload);
  }

  if (
    cachedLiveProbe &&
    cachedLiveProbe.baseUrl === baseUrl &&
    Date.now() < cachedLiveProbe.expiresAt
  ) {
    return NextResponse.json(cachedLiveProbe.payload);
  }

  // Each uncached probe fires 9 paid SIE inference calls: cap how often a caller can trigger it
  const limited = rateLimitOrNull(req, "sie-health-probe", 3, 5 * 60_000);
  if (limited) return limited;

  const [models, embeddingProbe] = await Promise.all([
    Promise.all(EIGHT_SIE_MODELS.map((spec) => probeSingleModel(spec, apiKey, baseUrl))),
    probeEmbeddingModel(apiKey, baseUrl),
  ]);
  const okCount = models.filter((m) => m.status === "OK").length;

  const payload: SieHealthResponse = {
    ok: true,
    mode: "LIVE_SIE",
    baseUrl,
    checkedAt,
    latencyMs: Date.now() - startedAll,
    summary: { okCount, total: models.length },
    models,
    embeddingProbe,
  };

  cachedLiveProbe = {
    baseUrl,
    expiresAt: Date.now() + LIVE_PROBE_CACHE_TTL_MS,
    payload,
  };

  return NextResponse.json(payload);
}
