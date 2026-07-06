/**
 * lib/db/queries.ts
 *
 * RLS-scoped read helpers. Every function takes an already-authenticated,
 * request-scoped Supabase client (the anon-key client with the user's session),
 * so RLS (`auth.uid() = user_id`) is the tenant boundary — these helpers never
 * use the service role and never trust a caller-supplied user_id for filtering
 * beyond the defensive `.eq('user_id', userId)` narrowing.
 *
 * R8 adds `getIngestContext`, which assembles the deterministic per-request
 * context the ingestion pipeline (R7) needs: the user's own-account registry,
 * their categories, today's date, and their timezone (derived from country).
 */

import type { OwnAccount } from '@/lib/intelligence/accounts'
import { deriveOwnerNameVariants } from '@/lib/intelligence/accounts'

// ---------------------------------------------------------------------------
// Minimal structural Supabase surface (kept local so tests pass a tiny fake).
// ---------------------------------------------------------------------------

export interface QueryResult<T> {
  data: T[] | null
  error: { message?: string; code?: string } | null
}
export interface SingleResult<T> {
  data: T | null
  error: { message?: string; code?: string } | null
}
export interface SelectChain {
  eq: (column: string, value: unknown) => SelectChain & PromiseLike<QueryResult<Record<string, unknown>>>
  single: () => Promise<SingleResult<Record<string, unknown>>>
  maybeSingle: () => Promise<SingleResult<Record<string, unknown>>>
}
export interface QueryTableBuilder {
  select: (columns?: string) => SelectChain & PromiseLike<QueryResult<Record<string, unknown>>>
}
export interface QuerySupabaseClient {
  from: (table: string) => QueryTableBuilder
}

// ---------------------------------------------------------------------------
// Country → IANA timezone. Data-driven (not `if country===`) so adding a
// country later is a map entry, not code. Falls back to UTC for unknowns —
// deliberately conservative: an unknown-country user gets UTC dates rather than
// a wrong local guess. NG (launch market) → Africa/Lagos.
// ---------------------------------------------------------------------------
const COUNTRY_TIMEZONE: Record<string, string> = {
  NG: 'Africa/Lagos',
  GH: 'Africa/Accra',
  KE: 'Africa/Nairobi',
  ZA: 'Africa/Johannesburg',
  GB: 'Europe/London',
  US: 'America/New_York',
}

/** Resolve an ISO country code to an IANA timezone; UTC when unknown/absent. */
export function timezoneForCountry(country: string | null | undefined): string {
  if (!country) return 'UTC'
  return COUNTRY_TIMEZONE[country.toUpperCase()] ?? 'UTC'
}

export interface IngestContextData {
  ownAccounts: OwnAccount[]
  categories: { id: string; name: string }[]
  timezone: string
}

/**
 * Assemble the pipeline's per-request context via RLS-scoped reads.
 *
 *   - own accounts → OwnAccount[] (only `is_own=true`; ownerNames derived from
 *     the account `name`, which the registry uses for self-transfer matching).
 *   - categories → id + name (the pipeline maps model category NAME → id).
 *   - timezone → from profiles.country (NG → Africa/Lagos; else UTC).
 *
 * Read errors on accounts/categories degrade to an empty list rather than
 * throwing — an empty registry just means "no self-transfer hints / no category
 * mapping", which the pipeline handles safely. A missing profile → UTC.
 */
export async function getIngestContext(
  supabase: QuerySupabaseClient,
  userId: string,
): Promise<IngestContextData> {
  // --- accounts (own only) ---
  const acctRes = await supabase
    .from('accounts')
    .select('id, name, institution, account_ref, is_own')
    .eq('user_id', userId)

  const ownAccounts: OwnAccount[] = (acctRes.data ?? [])
    .filter((a) => (a as { is_own?: boolean }).is_own !== false)
    .map((a) => {
      const row = a as {
        id: string
        name?: string | null
        institution?: string | null
        account_ref?: string | null
      }
      return {
        id: row.id,
        institution: row.institution ?? null,
        accountRef: row.account_ref ?? null,
        ownerNames: row.name ? deriveOwnerNameVariants(row.name) : [],
      }
    })

  // --- categories ---
  const catRes = await supabase
    .from('categories')
    .select('id, name')
    .eq('user_id', userId)

  const categories = (catRes.data ?? []).map((c) => {
    const row = c as { id: string; name: string }
    return { id: row.id, name: row.name }
  })

  // --- timezone from profile country ---
  const profRes = await supabase
    .from('profiles')
    .select('country')
    .eq('id', userId)
    .maybeSingle()

  const country = (profRes.data as { country?: string | null } | null)?.country
  const timezone = timezoneForCountry(country)

  return { ownAccounts, categories, timezone }
}
