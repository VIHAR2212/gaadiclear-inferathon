import { NextResponse } from "next/server";

/**
 * Lightweight fixed-window rate limiter (per instance). It blunts credential stuffing,
 * receipt-email spam, and paid SIE inference abuse. For multi-instance production traffic,
 * back this with a shared store such as Upstash Redis.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __gaadiClearRateLimits?: Map<string, Bucket>;
};

function getStore(): Map<string, Bucket> {
  if (!globalForRateLimit.__gaadiClearRateLimits) {
    globalForRateLimit.__gaadiClearRateLimits = new Map();
  }
  return globalForRateLimit.__gaadiClearRateLimits;
}

export function getClientIp(req?: Request | null): string {
  if (!req) return "unknown";
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (req.headers.get("x-real-ip") || "unknown").slice(0, 64);
}

export function checkRateLimit(
  req: Request | null | undefined,
  bucket: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  if (process.env.GAADICLEAR_DISABLE_RATE_LIMIT === "true") {
    return { allowed: true, retryAfterSec: 0 };
  }
  const store = getStore();
  const key = `${bucket}:${getClientIp(req)}`;
  const now = Date.now();
  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    if (store.size > 5000) {
      for (const [k, v] of Array.from(store.entries())) {
        if (v.resetAt <= now) store.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
  current.count += 1;
  if (current.count > limit) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Returns a 429 response when the caller exceeded the limit, otherwise null.
 */
export function rateLimitOrNull(
  req: Request | null | undefined,
  bucket: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const result = checkRateLimit(req, bucket, limit, windowMs);
  if (result.allowed) return null;
  return NextResponse.json(
    { ok: false, error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSec) } }
  );
}
