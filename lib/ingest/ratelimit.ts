/**
 * lib/ingest/ratelimit.ts
 *
 * R-PRICE — the REAL rate-limit / usage-metering enforcement (fills the R8 seam).
 *
 * Given a userId + a capability metric, this:
 *   1. loads the user's plan (injected reader → normalized to a current tier),
 *   2. looks up the entitlement limit for that metric:
 *        - 'ingest' → aiParsesPerMonth (MONTHLY period key, e.g. '2026-07')
 *        - 'chat'   → chatPerDay       (DAILY period key,  e.g. '2026-07-08')
 *        - 'export' → the `export` FEATURE flag (boolean, not a count)
 *   3. if the metric is UNLIMITED (limit === null) → ok WITHOUT counting,
 *   4. otherwise atomically increments the usage counter (increment_usage RPC,
 *      which upserts + returns the NEW count) and compares to the limit —
 *      count > limit → blocked. Doing the compare on the RPC's returned value
 *      avoids a read-then-write race.
 *
 * Everything external is INJECTED via `deps` (plan reader, RPC caller, clock) so
 * unit tests need no DB. Kept async; callers already `await` the result. The
 * result gains `currentPlan` + (when blocked) `requiredPlan` so routes can build
 * the PRD §12.1 upgrade payload.
 */

import {
  normalizePlan,
  limitFor,
  can,
  lowestPlanRaisingLimit,
  lowestPlanWithFeature,
  type Plan,
  type LimitKey,
} from '@/lib/billing/entitlements'

/** A capability metric a request is counted against. */
export type RateLimitMetric = 'ingest' | 'chat' | 'export'

export interface RateLimitResult {
  ok: boolean
  /** Seconds until the caller may retry (advisory; set for count-limited metrics). */
  retryAfter?: number
  /** The caller's normalized current tier (present on every result). */
  currentPlan?: Plan
  /** When blocked: the lowest tier that would lift the limit / unlock the feature. */
  requiredPlan?: Plan
}

/** Minimal RLS client surface the plan reader needs. */
export interface RateLimitSupabaseClient {
  from: (table: string) => unknown
}

/**
 * Atomically upsert the (user, metric, period) counter and return the NEW count.
 * Backed by the `increment_usage` RPC in migration 0007. Injected in tests.
 */
export type IncrementUsage = (args: {
  userId: string
  metric: RateLimitMetric
  period: string
  limit: number
}) => Promise<number>

export interface RateLimitDeps {
  /** Reads the user's RAW plan value (DB enum, maybe legacy 'paid'). */
  getPlan: (userId: string) => Promise<string | null>
  /** Atomic usage-counter increment (returns the post-increment count). */
  incrementUsage: IncrementUsage
  /** Injected clock (deterministic tests). Defaults to real now. */
  now?: () => Date
}

/** Metric → the numeric entitlement key it counts against (export has none). */
const METRIC_LIMIT_KEY: Record<'ingest' | 'chat', LimitKey> = {
  ingest: 'aiParsesPerMonth',
  chat: 'chatPerDay',
}

/** Monthly period key 'YYYY-MM' in UTC. */
function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
/** Daily period key 'YYYY-MM-DD' in UTC. */
function dayKey(d: Date): string {
  return `${monthKey(d)}-${String(d.getUTCDate()).padStart(2, '0')}`
}

/** Seconds remaining until the start of the next UTC month. */
function secondsUntilNextMonth(d: Date): number {
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
  return Math.max(1, Math.ceil((next - d.getTime()) / 1000))
}
/** Seconds remaining until the next UTC midnight. */
function secondsUntilNextDay(d: Date): number {
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)
  return Math.max(1, Math.ceil((next - d.getTime()) / 1000))
}

/**
 * Check whether `userId` may perform an action counted against `metric`.
 *
 * Requires injected deps (a plan reader + an atomic increment RPC). The default
 * production wiring is assembled by the caller (see lib/ingest/http.ts), which
 * binds the request-scoped RLS client to these functions.
 */
export async function checkRateLimit(
  userId: string,
  metric: RateLimitMetric,
  deps: RateLimitDeps,
): Promise<RateLimitResult> {
  const now = (deps.now ?? (() => new Date()))()
  const plan = normalizePlan(await deps.getPlan(userId))

  // --- Feature-flag metric (export): boolean gate, no counting. ---
  if (metric === 'export') {
    if (can(plan, 'export')) return { ok: true, currentPlan: plan }
    return {
      ok: false,
      currentPlan: plan,
      requiredPlan: lowestPlanWithFeature('export'),
    }
  }

  // --- Count-limited metrics (ingest / chat). ---
  const key = METRIC_LIMIT_KEY[metric]
  const limit = limitFor(plan, key)

  // Unlimited → allow without touching the counter (keeps paid tiers cheap).
  if (limit === null) return { ok: true, currentPlan: plan }

  const period = metric === 'chat' ? dayKey(now) : monthKey(now)
  const count = await deps.incrementUsage({ userId, metric, period, limit })

  if (count <= limit) return { ok: true, currentPlan: plan }

  const retryAfter =
    metric === 'chat' ? secondsUntilNextDay(now) : secondsUntilNextMonth(now)
  return {
    ok: false,
    retryAfter,
    currentPlan: plan,
    requiredPlan: lowestPlanRaisingLimit(plan, key),
  }
}
