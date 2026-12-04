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

export const PDF_OCR_COLD_START_RETRY_DELAY_MS = 1_500;
export const PDF_OCR_FAILOVER_HEALTH_DETAIL =
  "Live SIE 200 OK (GLM-OCR failover active while LightOnOCR warms)";

export function isColdStartHttpStatus(status: number): boolean {
  return status === 503 || status === 429;
}

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface PdfOcrFailoverOptions {
  timeoutMs?: number;
  retryDelayMs?: number;
  baseUrl?: string;
  apiKey?: string;
  fetchFn?: typeof fetch;
}

export interface PdfOcrFailoverResult {
  ok: boolean;
  data: SieExtractResponse | null;
  modelUsed: string;
  retried: boolean;
  usedFailover: boolean;
  status: number;
  errorResponse?: Response;
  errorMessage?: string;
}

async function postSieExtractRaw(
  model: string,
  payload: Record<string, unknown>,
  apiKey: string,
  baseUrl: string,
  timeoutMs: number,
  fetchFn: typeof fetch
): Promise<Response> {
  return fetchFn(buildSieExtractUrl(model, baseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, ...payload }),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

async function safeParseExtractJson(res: Response): Promise<SieExtractResponse | null> {
  try {
    return (await res.json()) as SieExtractResponse;
  } catch {
    return {};
  }
}

/**
 * Calls `lightonai/LightOnOCR-2-1B` with automatic cold-start recovery:
 * 1. If SIE returns HTTP 503 or 429 (GPU container warming up), waits 1.5s and retries LightOnOCR once.
 * 2. If LightOnOCR still returns 503/429, seamlessly fails over to `zai-org/GLM-OCR`.
 */
export async function callSiePdfOcrWithFailover(
  payload: Record<string, unknown>,
  options: PdfOcrFailoverOptions = {}
): Promise<PdfOcrFailoverResult> {
  const apiKey = options.apiKey ?? getSieApiKey();
  const baseUrl = options.baseUrl ?? getSieBaseUrl();
  const timeoutMs = options.timeoutMs ?? SIE_TIMEOUT_MS;
  const retryDelayMs = options.retryDelayMs ?? PDF_OCR_COLD_START_RETRY_DELAY_MS;
  const fetchFn = options.fetchFn ?? fetch;

  if (!apiKey || (!options.apiKey && !isLiveSieEnabled())) {
    return {
      ok: false,
      data: null,
      modelUsed: SIE_MODELS.PDF_OCR,
      retried: false,
      usedFailover: false,
      status: 0,
      errorMessage: "Live SIE is not configured",
    };
  }

  try {
    const firstRes = await postSieExtractRaw(
      SIE_MODELS.PDF_OCR,
      payload,
      apiKey,
      baseUrl,
      timeoutMs,
      fetchFn
    );

    if (firstRes.ok) {
      return {
        ok: true,
        data: await safeParseExtractJson(firstRes),
        modelUsed: SIE_MODELS.PDF_OCR,
        retried: false,
        usedFailover: false,
        status: firstRes.status,
      };
    }

    if (!isColdStartHttpStatus(firstRes.status)) {
      return {
        ok: false,
        data: null,
        modelUsed: SIE_MODELS.PDF_OCR,
        retried: false,
        usedFailover: false,
        status: firstRes.status,
        errorResponse: firstRes,
      };
    }

    // Cold-start detected (HTTP 503 / 429): wait 1.5s and retry LightOnOCR once
    await sleepMs(retryDelayMs);

    const retryRes = await postSieExtractRaw(
      SIE_MODELS.PDF_OCR,
      payload,
      apiKey,
      baseUrl,
      timeoutMs,
      fetchFn
    );

    if (retryRes.ok) {
      return {
        ok: true,
        data: await safeParseExtractJson(retryRes),
        modelUsed: SIE_MODELS.PDF_OCR,
        retried: true,
        usedFailover: false,
        status: retryRes.status,
      };
    }

    if (!isColdStartHttpStatus(retryRes.status)) {
      return {
        ok: false,
        data: null,
        modelUsed: SIE_MODELS.PDF_OCR,
        retried: true,
        usedFailover: false,
        status: retryRes.status,
        errorResponse: retryRes,
      };
    }

    // Still warming up: seamlessly fail over to zai-org/GLM-OCR
    const failoverRes = await postSieExtractRaw(
      SIE_MODELS.PHOTO_OCR,
      payload,
      apiKey,
      baseUrl,
      timeoutMs,
      fetchFn
    );

    if (failoverRes.ok) {
      return {
        ok: true,
        data: await safeParseExtractJson(failoverRes),
        modelUsed: SIE_MODELS.PHOTO_OCR,
        retried: true,
        usedFailover: true,
        status: failoverRes.status,
      };
    }

    return {
      ok: false,
      data: null,
      modelUsed: SIE_MODELS.PDF_OCR,
      retried: true,
      usedFailover: true,
      status: failoverRes.status,
      errorResponse: failoverRes,
    };
  } catch (err) {
    return {
      ok: false,
      data: null,
      modelUsed: SIE_MODELS.PDF_OCR,
      retried: false,
      usedFailover: false,
      status: 0,
      errorMessage: err instanceof Error ? err.message : "Request failed",
    };
  }
}

/**
 * Invokes SIE native `/v1/extract/:model` endpoint for specialist models:
 * - zai-org/GLM-OCR (image OCR)
 * - lightonai/LightOnOCR-2-1B (PDF / table OCR — with automatic 1.5s retry & GLM-OCR failover)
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

  if (model === SIE_MODELS.PDF_OCR) {
    const pdfRes = await callSiePdfOcrWithFailover(payload, { timeoutMs });
    if (pdfRes.ok) {
      return pdfRes.data;
    }
    console.warn(
      `SIE extract fallback for ${model}:`,
      pdfRes.errorMessage || `HTTP ${pdfRes.status}`
    );
    return null;
  }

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
