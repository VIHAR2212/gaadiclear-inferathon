import OpenAI, { toFile } from "openai";

export const SIE_MODELS = {
  AUDIO_STT: "openai/whisper-large-v3-turbo",
  PHOTO_OCR: "zai-org/GLM-OCR",
  PDF_OCR: "lightonai/LightOnOCR-2-1B",
  EMBEDDING: "Snowflake/snowflake-arctic-embed-l-v2.0",
  RERANKER: "Qwen/Qwen3-Reranker-4B",
  STRUCTURED_JSON: "Qwen/Qwen3.8-27B-FP8",
  RULE_DECIDER: "MoritzLaurer/deberta-v3-large-zeroshot-v2.0",
  PII_REDACT: "numind/NuNER_Zero-span",
  TRANSLATE: "Qwen/Qwen3.8-27B-FP8",
  GUARDRAIL: "Qwen/Qwen3Guard-Gen-4B",
} as const;

export const DEFAULT_SIE_BASE_URL = "https://api.superlinked.com/v1";
export const SIE_TIMEOUT_MS = 6_000;

let cachedClient: OpenAI | null = null;
let cachedConfigKey = "";

export function getSieApiKey(): string | null {
  const apiKey = process.env.SIE_API_KEY?.trim();
  if (!apiKey || apiKey === "your_superlinked_sie_api_key_here") {
    return null;
  }
  return apiKey;
}

export function getSieBaseUrl(): string {
  const configured = process.env.SIE_BASE_URL?.trim();
  return (configured || DEFAULT_SIE_BASE_URL).replace(/\/+$/, "");
}

export function isLiveSieEnabled(): boolean {
  return Boolean(getSieApiKey()) && process.env.USE_MOCK_SIE !== "true";
}

export function getSieMode(): "live" | "fallback" {
  return isLiveSieEnabled() ? "live" : "fallback";
}

/**
 * Returns a cached singleton OpenAI-compatible client pointed at SIE Serverless.
 * Re-initializes automatically if SIE_API_KEY or SIE_BASE_URL changes.
 */
export function getSieClient(): OpenAI | null {
  const apiKey = getSieApiKey();
  if (!apiKey) {
    cachedClient = null;
    cachedConfigKey = "";
    return null;
  }

  const baseURL = getSieBaseUrl();
  const configKey = `${baseURL}::${apiKey}`;
  if (cachedClient && cachedConfigKey === configKey) {
    return cachedClient;
  }

  cachedClient = new OpenAI({
    apiKey,
    baseURL,
    timeout: SIE_TIMEOUT_MS,
    maxRetries: 0,
  });
  cachedConfigKey = configKey;
  return cachedClient;
}

export interface SieExtractResponse {
  entities?: Array<{ text?: string; label?: string; score?: number }>;
  results?: Array<{
    text?: string;
    entities?: Array<{ text?: string; label?: string; score?: number }>;
    labels?: string[];
    scores?: number[];
  }>;
  text?: string;
}

/**
 * Builds the `/v1/extract/<org>/<model>` URL without encoding path slashes as `%2F`.
 */
export function buildSieExtractUrl(model: string, baseUrl: string = getSieBaseUrl()): string {
  const safePath = model
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${baseUrl.replace(/\/+$/, "")}/extract/${safePath}`;
}

/**
 * Invokes SIE native `/v1/extract/:model` endpoint for specialist models:
 * - zai-org/GLM-OCR (image OCR)
 * - lightonai/LightOnOCR-2-1B (PDF / table OCR)
 * - numind/NuNER_Zero-span (PII entity extraction)
 * - MoritzLaurer/deberta-v3-large-zeroshot-v2.0 (zero-shot rule verification)
 */
export async function callSieExtract(
  model: string,
  payload: Record<string, unknown>,
  timeoutMs = SIE_TIMEOUT_MS
): Promise<SieExtractResponse | null> {
  const apiKey = getSieApiKey();
  if (!apiKey || !isLiveSieEnabled()) return null;

  const url = buildSieExtractUrl(model);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, ...payload }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`SIE extract (${model}) HTTP ${res.status}`);
    }

    return (await res.json()) as SieExtractResponse;
  } catch (err) {
    console.warn(`SIE extract fallback for ${model}:`, err instanceof Error ? err.message : err);
    return null;
  }
}

export interface SieRerankItem {
  index: number;
  relevance_score: number;
}

/**
 * Invokes SIE `/v1/rerank` endpoint with Qwen/Qwen3-Reranker-4B.
 */
export async function callSieRerank(
  query: string,
  documents: string[],
  model: string = SIE_MODELS.RERANKER,
  timeoutMs = SIE_TIMEOUT_MS
): Promise<SieRerankItem[] | null> {
  const apiKey = getSieApiKey();
  if (!apiKey || !isLiveSieEnabled() || documents.length === 0) return null;

  try {
    const res = await fetch(`${getSieBaseUrl()}/rerank`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, query, documents }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`SIE rerank HTTP ${res.status}`);
    }

    const payload = (await res.json()) as { results?: SieRerankItem[] };
    return Array.isArray(payload.results) ? payload.results : null;
  } catch (err) {
    console.warn("SIE rerank fallback:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Invokes SIE OpenAI-compatible `/v1/audio/transcriptions` endpoint using Whisper Large v3 Turbo.
 */
export async function callSieTranscribe(
  buffer: Buffer,
  safeFilename: string,
  mimeType: string
): Promise<string | null> {
  const client = getSieClient();
  if (!client || !isLiveSieEnabled()) return null;

  try {
    const audioFile = await toFile(buffer, safeFilename, {
      type: mimeType || "audio/mpeg",
    });
    const transcript = await client.audio.transcriptions.create({
      model: SIE_MODELS.AUDIO_STT,
      file: audioFile,
    });
    return transcript.text?.trim() || null;
  } catch (err) {
    console.warn("SIE transcription fallback:", err instanceof Error ? err.message : err);
    return null;
  }
}
