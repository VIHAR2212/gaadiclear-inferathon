import OpenAI from "openai";

export const SIE_MODELS = {
  AUDIO_STT: "openai/whisper-large-v3-turbo",
  PHOTO_OCR: "zai-org/GLM-OCR",
  PDF_OCR: "lightonai/LightOnOCR-3",
  EMBEDDING: "Qwen/Qwen3-Embedding-4B",
  RERANKER: "Qwen/Qwen3-Reranker-4B",
  STRUCTURED_JSON: "google/gemma-4-31b",
  RULE_DECIDER: "MoritzLaurer/DeBERTa-v3-large-zeroshot-v2.0",
  PII_REDACT: "superlinked/GLINER-PII-and-NuNER-Zero",
  TRANSLATE: "tencent/HY-MT2-1.8B",
  GUARDRAIL: "Qwen/Qwen3Guard-4B",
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
