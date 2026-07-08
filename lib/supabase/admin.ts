/**
 * lib/supabase/admin.ts — the SERVICE-ROLE Supabase client.
 *
 * !!! DANGER — THIS CLIENT BYPASSES ROW-LEVEL SECURITY. !!!
 *
 * Every OTHER path in this backend goes through the request-scoped anon client
 * (lib/supabase/server.ts), where RLS (`auth.uid() = user_id`) is the tenant
 * boundary. This client uses the SERVICE ROLE key and therefore sees/writes
 * EVERY user's rows with no RLS filtering. It exists for exactly two callers:
 *
 *   1. the R13 background-job sweeps (no user session → must read across all
 *      users and write shared/owned rows the anon client's RLS would reject),
 *   2. the (future) Paystack webhook writer (also session-less; see the
 *      billing/webhook stub's security TODO #2).
 *
 * RULES (enforced by convention + review, since TS can't enforce them):
 *   - NEVER import this from a user-facing request route. If a request carries a
 *     user session, use lib/supabase/server.ts so RLS applies.
 *   - Callers MUST scope every query by an explicit `user_id` themselves — the
 *     service role gives no automatic tenant isolation. Treat that filter as
 *     load-bearing, not defense-in-depth.
 *   - The key is SERVER-ONLY. It is read from a non-`NEXT_PUBLIC_` env var so it
 *     can never be bundled into client JS. Missing key → throw immediately
 *     (fail closed) rather than silently falling back to a weaker client.
 *
 * The client is created with autoRefreshToken/persistSession OFF (there is no
 * session to persist — it authenticates purely via the service-role JWT).
 */
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'

let cached: SupabaseClient | null = null

/**
 * Return a memoized service-role client. Throws if the required server-only env
 * vars are absent — a background job must NOT run with a weaker client.
 */
export function createAdminClient(): SupabaseClient {
  if (cached) return cached

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  // Intentionally NOT a NEXT_PUBLIC_ var — must never reach the browser bundle.
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url) throw new Error('createAdminClient: NEXT_PUBLIC_SUPABASE_URL is not set')
  if (!serviceRoleKey) {
    throw new Error(
      'createAdminClient: SUPABASE_SERVICE_ROLE_KEY is not set (service-role required for background jobs)',
    )
  }

  cached = createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
  return cached
}
