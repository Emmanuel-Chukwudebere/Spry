/**
 * lib/ingest/ratelimit.ts
 *
 * R8 — Rate-limit SEAM (stub).
 *
 * This is intentionally a thin no-op that always allows. The REAL implementation
 * lives in R-PRICE (plan entitlements + a `usage_counters` table): parse routes
 * count against `aiParsesPerMonth`, chat against `chatPerDay`, etc. Wiring the
 * call site NOW means R-PRICE only has to fill in this one function — every
 * capture route already returns 429 when `ok` is false.
 *
 * Kept synchronous-friendly but typed to allow an async impl later (a DB read),
 * so callers `await` the result without a breaking change.
 */

/** A capability metric a request is counted against. */
export type RateLimitMetric = 'ingest' | 'chat' | 'export'

export interface RateLimitResult {
  ok: boolean
  /** Seconds until the caller may retry (advisory; set by the real impl). */
  retryAfter?: number
}

/**
 * Check whether `userId` may perform an action counted against `metric`.
 *
 * STUB: always allows. R-PRICE will replace the body with an entitlements +
 * usage-counter check. Do NOT add entitlement logic here in R8 — this is only
 * the seam so the routes have a place to enforce it.
 */
export function checkRateLimit(
  _userId: string,
  _metric: RateLimitMetric,
): RateLimitResult {
  return { ok: true }
}
