/**
 * lib/billing/enforce.ts — R-PRICE server-side enforcement wiring.
 *
 * Binds a request-scoped, RLS-enforcing Supabase client to the PURE billing
 * primitives (entitlements / rate-limit). This is the ONLY place the DB touches
 * the billing layer, so routes stay thin and unit tests inject fakes instead.
 *
 *   - `readPlan(supabase)`        → the caller's normalized current tier.
 *   - `rateLimitDepsFor(supabase)`→ RateLimitDeps (plan reader + atomic
 *                                    increment_usage RPC) for checkRateLimit.
 *
 * SECURITY: getProfilePlan reads the caller's OWN profile row under RLS (no
 * caller-supplied id trusted); increment_usage is SECURITY INVOKER so the
 * owner-only usage_counters policy applies. Never uses the service role.
 */

import { getProfilePlan, type QuerySupabaseClient } from '@/lib/db/queries'
import { normalizePlan, type Plan } from './entitlements'
import type { RateLimitDeps, RateLimitMetric } from '@/lib/ingest/ratelimit'

/** The subset of the Supabase client this module calls (auth-scoped reads + RPC). */
export interface EnforceSupabaseClient {
  from: (table: string) => unknown
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>
}

/** The caller's normalized plan (legacy 'paid' → 'plus'; absent → 'free'). */
export async function readPlan(supabase: EnforceSupabaseClient): Promise<Plan> {
  const raw = await getProfilePlan(supabase as unknown as QuerySupabaseClient)
  return normalizePlan(raw)
}

/** Build the production RateLimitDeps bound to a request-scoped RLS client. */
export function rateLimitDepsFor(supabase: EnforceSupabaseClient): RateLimitDeps {
  return {
    getPlan: () => getProfilePlan(supabase as unknown as QuerySupabaseClient),
    incrementUsage: async ({
      userId,
      metric,
      period,
      limit,
    }: {
      userId: string
      metric: RateLimitMetric
      period: string
      limit: number
    }) => {
      const res = await supabase.rpc('increment_usage', {
        p_user_id: userId,
        p_metric: metric,
        p_period: period,
        p_limit: limit,
      })
      if (res.error) {
        // Never leak DB error text to the caller; surface a generic failure the
        // route wraps into a 500 (a metering outage must not silently allow).
        throw new Error('increment_usage failed')
      }
      return Number(res.data)
    },
  }
}
