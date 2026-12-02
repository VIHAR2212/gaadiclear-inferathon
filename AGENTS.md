# AGENTS.md — Instructions for Google Antigravity & Coding Agents

## Project Context
**GaadiClear** is a Next.js 14 (TypeScript + Tailwind CSS) application built for **Infer-a-Thon Track 1 (Agentic Businesses in India)** using **Superlinked Inference Engine (SIE) Serverless**.

## Non-Negotiable Rules
1. **Protect the Shared Contract:** Never modify field names or union types in `src/types/deal.ts` unless explicitly asked. Both the frontend (`src/app/page.tsx`) and backend (`src/lib/sie/pipeline.ts`) depend on `DealAnalysisResult`.
2. **Use Verified SIE Serverless Model IDs Only:** All AI calls must route through `https://api.superlinked.com/v1` (OpenAI-compatible client in `src/lib/sie/client.ts`) using exact Serverless slugs from `console.superlinked.com`:
   - Photo / Receipt OCR: `zai-org/GLM-OCR`
   - PDF / Document OCR: `lightonai/LightOnOCR-2-1B`
   - Reranking: `Qwen/Qwen3-Reranker-4B`
   - Structured JSON & Reasoning: `Qwen/Qwen3.8-27B-FP8`
   - Deterministic Rule Checks: `MoritzLaurer/deberta-v3-large-zeroshot-v2.0`
   - Named Entities / PII: `numind/NuNER_Zero-span`
   - Outgoing Safety Guardrail: `Qwen/Qwen3Guard-Gen-4B`
3. **Preserve Fallback Mode:** If `SIE_API_KEY` is missing or `USE_MOCK_SIE="true"`, `/api/analyze` must gracefully return deterministic results from `data/demo-cases.json` so the demo never crashes.
4. **Enforce Human-in-the-Loop & Rule Gates:** Never unlock `payout_unlocked: true` when `form_35_noc_verified` is `false` on an active hypothecation, or when `match_confidence < 0.75`. Every outgoing message must pass `Qwen/Qwen3Guard-Gen-4B`.

## Verification Checklist Before Finishing Any Task
- Run `npx tsc --noEmit`, `npm test`, and `npm run build` to confirm zero TypeScript, test, or Next.js build errors.
- Verify in the browser (`http://localhost:3000`) that all **5 demo cases** (`case-1` through `case-5`) render cleanly and the custom guardrail input box works.
