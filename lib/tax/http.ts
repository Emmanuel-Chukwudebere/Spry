/**
 * lib/tax/http.ts — R11 tax route logic (framework-thin, injectable), mirroring
 * R8/R10's http split so it's unit-testable without a live server/DB/network.
 *
 * FLOW (GET /api/tax/estimate):
 *   1. getUser() gate               → 401 { error:'unauthorized' }.
 *   2. parse ?year & ?annualRent    → 400 { error:'bad_request' } on bad input.
 *   3. estimateTaxForUser (RLS reads) → 200 estimate JSON.
 *   4. UnsupportedCountryError      → 422 { error:'tax_unsupported_country' }.
 *      any other throw              → 500 { error:'server_error' } (no leak).
 *
 * PAID GATING: the tax estimator is a paid-tier feature. Entitlement enforcement
 * is R-PRICE's job (via the rate-limit/entitlement seam) — a hook comment marks
 * where that check will slot in. This route does NOT implement entitlements.
 *
 * SECURITY: user_id only from server-revalidated getUser(); all reads via the
 * request-scoped RLS-enforcing client. Errors wrapped in static messages.
 */
import {
  getTransactionsInRange,
  getProfileCountry,
  getDeductibleTxnIds,
  type QuerySupabaseClient,
} from '@/lib/db/queries'
import { estimateTaxForUser, UnsupportedCountryError } from './service'
import { readPlan, type EnforceSupabaseClient } from '@/lib/billing/enforce'
import { requireFeature } from '@/lib/billing/gate'
import type { Plan } from '@/lib/billing/entitlements'

export interface TaxSupabaseClient {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }
  from: (table: string) => unknown
}

export interface TaxDeps {
  createClient?: () => Promise<TaxSupabaseClient>
  getDeductibleTxnIds?: typeof getDeductibleTxnIds
  now?: () => Date
  // Injected service seam (defaults to the real one); lets tests avoid the query layer.
  estimate?: typeof estimateTaxForUser
  /** Plan reader seam (R-PRICE). Defaults to reading the profile via the RLS client. */
  readPlan?: (supabase: TaxSupabaseClient) => Promise<Plan>
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function defaultCreateClient(): Promise<TaxSupabaseClient> {
  const mod = await import('@/lib/supabase/server')
  return (await mod.createClient()) as unknown as TaxSupabaseClient
}

/** Parse ?year (defaults to prior year — self-assessment is filed on prior-year
 *  income) and ?annualRent (kobo, integer ≥ 0). */
function parseParams(
  url: URL,
  now: Date,
): { year: number; annualRentCents: number } | { error: string } {
  const yearParam = url.searchParams.get('year')
  let year = now.getUTCFullYear() - 1
  if (yearParam !== null) {
    const y = Number(yearParam)
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return { error: 'invalid year' }
    year = y
  }
  const rentParam = url.searchParams.get('annualRent')
  let annualRentCents = 0
  if (rentParam !== null) {
    const r = Number(rentParam)
    if (!Number.isInteger(r) || r < 0) return { error: 'annualRent must be a non-negative integer (kobo)' }
    annualRentCents = r
  }
  return { year, annualRentCents }
}

export async function handleTaxEstimate(
  request: Request,
  deps: TaxDeps = {},
): Promise<Response> {
  const createClient = deps.createClient ?? defaultCreateClient
  const getDeductible = deps.getDeductibleTxnIds ?? getDeductibleTxnIds
  const estimate = deps.estimate ?? estimateTaxForUser
  const now = deps.now ? deps.now() : new Date()

  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) return json(401, { error: 'unauthorized' })

  // --- R-PRICE: tax is a paid feature (Plus+). Free → 402 upgrade_required. ---
  const readUserPlan =
    deps.readPlan ??
    ((sb: TaxSupabaseClient) => readPlan(sb as unknown as EnforceSupabaseClient))
  const plan = await readUserPlan(supabase)
  const gate = requireFeature(plan, 'tax')
  if (!gate.ok) {
    return json(402, {
      error: 'upgrade_required',
      feature: gate.upgrade.feature,
      currentPlan: gate.upgrade.currentPlan,
      requiredPlan: gate.upgrade.requiredPlan,
    })
  }

  const parsed = parseParams(new URL(request.url), now)
  if ('error' in parsed) return json(400, { error: 'bad_request', message: parsed.error })

  try {
    const from = `${parsed.year}-01-01`
    const to = `${parsed.year}-12-31`
    const client = supabase as unknown as QuerySupabaseClient
    const deductibleIds = await getDeductible(client, { from, to })
    const result = await estimate(client, {
      year: parsed.year,
      annualRentCents: parsed.annualRentCents,
      deductibleIds,
    })
    return json(200, result)
  } catch (err) {
    if (err instanceof UnsupportedCountryError) {
      return json(422, {
        error: 'tax_unsupported_country',
        message: 'Tax estimation is not available for your country yet.',
      })
    }
    return json(500, { error: 'server_error', message: 'Could not estimate tax. Please retry.' })
  }
}

// re-export so the estimate service can be swapped in tests via deps
export { getTransactionsInRange, getProfileCountry }
