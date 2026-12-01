import OpenAI from "openai";

export const SIE_MODELS = {
  AUDIO_STT: "openai/whisper-large-v3-turbo",
  PHOTO_OCR: "zai-org/GLM-OCR",
  PDF_OCR: "lightonai/LightOnOCR-2-1B",
  EMBEDDING: "Snowflake/snowflake-arctic-embed-l-v2.0",
  RERANKER: "Qwen/Qwen3-Reranker-4B",
  STRUCTURED_JSON: "Qwen/Qwen3.8-27B-FP8",
  RULE_DECIDER: "MoritzLaurer/deberta-v3-large-zeroshot-v2.0",
  PII_REDACT: "numind/NuNER_Zero-span",
  TRANSLATE: "tencent/HY-MT2-1.8B",
  GUARDRAIL: "Qwen/Qwen3Guard-Gen-4B",
} as const;

export function getSieClient(): OpenAI | null {
  const apiKey = process.env.SIE_API_KEY;
  if (!apiKey || apiKey === "your_superlinked_sie_api_key_here") {
    return null;
  }

  return new OpenAI({
    apiKey,
    baseURL: process.env.SIE_BASE_URL || "https://api.superlinked.com/v1",
  });
}

export function isLiveSieEnabled(): boolean {
  return Boolean(getSieClient()) && process.env.USE_MOCK_SIE !== "true";
}
