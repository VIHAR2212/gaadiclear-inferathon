/**
 * SSR-safe client-side in-memory Map + sessionStorage cache for Vahan RTO lookups
 * and /api/analyze deal reconciliation payloads.
 */
import type { DealAnalysisResult, IncomingArtifact } from "@/types/deal";
import type { SieAiTraceStep } from "@/lib/sie/client";
import type { VahanCarKundli } from "@/lib/rto/kundli";
import type { ClarificationState } from "@/lib/cases/case-persistence";
import { normalizeVehiclePlateKey } from "@/lib/cases/custom-cases";

export const RTO_LOOKUP_SESSION_STORAGE_KEY = "gaadiclear.rtoLookupCache.v1";
const MAX_RTO_CACHE_ENTRIES = 60;
const MAX_ANALYZE_CACHE_ENTRIES = 40;

const rtoMemoryCache = new Map<string, VahanCarKundli>();

export interface CachedAnalyzePayload {
  result: DealAnalysisResult;
  dealStateToken: string | null;
  aiTrace: SieAiTraceStep[];
  sieMode: "live" | "fallback" | null;
  clarificationState: ClarificationState | null;
  cachedAt: number;
}

const analyzeMemoryCache = new Map<string, CachedAnalyzePayload>();

function loadSessionRtoMap(): Record<string, VahanCarKundli> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(RTO_LOOKUP_SESSION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, VahanCarKundli>)
      : {};
  } catch {
    return {};
  }
}

function saveSessionRtoEntry(normalizedPlate: string, kundli: VahanCarKundli): void {
  if (typeof window === "undefined") return;
  try {
    const map = loadSessionRtoMap();
    map[normalizedPlate] = kundli;
    const keys = Object.keys(map);
    if (keys.length > MAX_RTO_CACHE_ENTRIES) {
      for (const oldKey of keys.slice(0, keys.length - MAX_RTO_CACHE_ENTRIES)) {
        delete map[oldKey];
      }
    }
    window.sessionStorage.setItem(RTO_LOOKUP_SESSION_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore private-mode / quota errors safely
  }
}

/**
 * Returns a cached Vahan Car Kundli for the normalized plate in 0ms from memory or sessionStorage.
 */
export function getCachedRtoLookup(rawPlate: string): VahanCarKundli | null {
  const key = normalizeVehiclePlateKey(rawPlate);
  if (!key) return null;

  const fromMem = rtoMemoryCache.get(key);
  if (fromMem) return fromMem;

  const fromSession = loadSessionRtoMap()[key];
  if (fromSession && fromSession.registrationNumber) {
    rtoMemoryCache.set(key, fromSession);
    return fromSession;
  }
  return null;
}

export function setCachedRtoLookup(rawPlate: string, kundli: VahanCarKundli): void {
  const key = normalizeVehiclePlateKey(kundli.registrationNumber || rawPlate);
  if (!key) return;
  if (rtoMemoryCache.size >= MAX_RTO_CACHE_ENTRIES) {
    const oldest = rtoMemoryCache.keys().next().value;
    if (oldest) rtoMemoryCache.delete(oldest);
  }
  rtoMemoryCache.set(key, kundli);
  saveSessionRtoEntry(key, kundli);
}

export function clearRtoLookupCache(): void {
  rtoMemoryCache.clear();
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(RTO_LOOKUP_SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

/**
 * Deterministic signature over the artifacts list so any added/removed document invalidates
 * the cached /api/analyze reconciliation immediately.
 */
export function buildArtifactsSignature(artifacts: readonly IncomingArtifact[]): string {
  if (!artifacts || artifacts.length === 0) return "none";
  return artifacts
    .map((item) => `${item.id}:${item.format}:${item.rawContent.length}`)
    .sort()
    .join("|");
}

export interface AnalyzeCacheKeyParams {
  caseId: string;
  artifacts: readonly IncomingArtifact[];
  dealPrice: number;
  tokenAmount: number;
  challanAmount: number;
  clarificationFlag?: string;
}

/**
 * Builds the cache key: `${caseId}:${artifactsSignature}:${dealPrice}:${tokenAmount}:${challanAmount}`
 * (plus optional clarification suffix when resolved).
 */
export function buildAnalyzeCacheKey(params: AnalyzeCacheKeyParams): string {
  const artifactsSignature = buildArtifactsSignature(params.artifacts);
  const base = `${params.caseId}:${artifactsSignature}:${Math.round(params.dealPrice)}:${Math.round(
    params.tokenAmount
  )}:${Math.round(params.challanAmount)}`;
  return params.clarificationFlag ? `${base}:${params.clarificationFlag}` : base;
}

export function getCachedAnalyzeResult(cacheKey: string): CachedAnalyzePayload | null {
  return analyzeMemoryCache.get(cacheKey) ?? null;
}

export function setCachedAnalyzeResult(
  cacheKey: string,
  payload: Omit<CachedAnalyzePayload, "cachedAt">
): void {
  if (!cacheKey) return;
  if (analyzeMemoryCache.size >= MAX_ANALYZE_CACHE_ENTRIES && !analyzeMemoryCache.has(cacheKey)) {
    const oldest = analyzeMemoryCache.keys().next().value;
    if (oldest) analyzeMemoryCache.delete(oldest);
  }
  analyzeMemoryCache.set(cacheKey, {
    ...payload,
    cachedAt: Date.now(),
  });
}

/**
 * Invalidates all cached /api/analyze entries for a specific caseId whenever a document
 * is uploaded, deal price/token changes, or demo state resets.
 */
export function invalidateAnalyzeCacheForCase(caseId: string): void {
  if (!caseId) return;
  const prefix = `${caseId}:`;
  for (const key of Array.from(analyzeMemoryCache.keys())) {
    if (key.startsWith(prefix)) {
      analyzeMemoryCache.delete(key);
    }
  }
}

export function clearAllAnalyzeCache(): void {
  analyzeMemoryCache.clear();
}
