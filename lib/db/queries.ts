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
import type { EngineTxn, Budget, FxRate } from '@/lib/money'

// ---------------------------------------------------------------------------
// Minimal structural Supabase surface (kept local so tests pass a tiny fake).
//
// `SelectChain` is itself a PromiseLike<QueryResult> so a chain can be awaited
// at any point (`await from(t).select().gte().lte()`), exactly like the real
// PostgREST filter builder. eq/gte/lte/order all return the same chain type so
// filters compose; single/maybeSingle terminate to a single row.
// ---------------------------------------------------------------------------

export interface QueryResult<T> {
  data: T[] | null
  error: { message?: string; code?: string } | null
}
export interface SingleResult<T> {
  data: T | null
  error: { message?: string; code?: string } | null
}
export interface SelectChain
  extends PromiseLike<QueryResult<Record<string, unknown>>> {
  eq: (column: string, value: unknown) => SelectChain
  gte: (column: string, value: unknown) => SelectChain
  lte: (column: string, value: unknown) => SelectChain
  order: (column: string, opts?: { ascending?: boolean }) => SelectChain
  single: () => Promise<SingleResult<Record<string, unknown>>>
  maybeSingle: () => Promise<SingleResult<Record<string, unknown>>>
}
export interface QueryTableBuilder {
  select: (columns?: string) => SelectChain
}
/** Write surface (goals create/update) — insert/update terminate to one row. */
export interface WriteSelectBuilder {
  single: () => Promise<SingleResult<Record<string, unknown>>>
}
export interface WriteInsertBuilder {
  select: (columns?: string) => WriteSelectBuilder
}
export interface WriteUpdateBuilder {
  eq: (column: string, value: unknown) => WriteUpdateBuilder & {
    select: (columns?: string) => WriteSelectBuilder
  }
}
export interface WriteTableBuilder extends QueryTableBuilder {
  insert: (values: Record<string, unknown>) => WriteInsertBuilder
  update: (values: Record<string, unknown>) => WriteUpdateBuilder
}
export interface QuerySupabaseClient {
  from: (table: string) => QueryTableBuilder
}
export interface WriteSupabaseClient {
  from: (table: string) => WriteTableBuilder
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
  /**
   * ISO country code from the profile, or null when unset.
   *
   * Returned as well as the timezone it derives, because the extraction prompt needs the COUNTRY —
   * it selects the rail-code glossary, the date convention, and the default currency for an amount
   * written without a symbol. It was previously resolved here, used to pick a timezone, and then
   * discarded, so the pipeline hardcoded 'NG' and read every capture as Nigerian.
   */
  country: string | null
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

  return { ownAccounts, categories, timezone, country: country ?? null }
}

// ===========================================================================
// R10 — Analytics / insights reads (RLS-scoped).
//
// Every read below goes through the request-scoped client, so RLS
// (`auth.uid() = user_id`) is the ONLY tenant boundary — we never pass a
// service role and never trust a caller-supplied user_id. On a read error we
// throw a generic Error (the route wraps it into a friendly 500) rather than
// silently returning wrong money.
// ===========================================================================

/**
 * An insight transaction: the EngineTxn shape the money engine consumes, plus
 * the identity fields (id/merchant/counterparty/accountId) that the recurring
 * detector and client rows need. It IS assignable to EngineTxn, so it can be
 * passed straight into rollupByCategory/periodTotals/etc.
 */
export interface QueriedTxn extends EngineTxn {
  id: string
  merchant: string | null
  counterparty: string | null
  accountId: string | null
}

/** Raise a generic error on a failed read (no leak of DB internals to callers). */
function throwOnError(
  table: string,
  error: { message?: string; code?: string } | null,
): void {
  if (error) {
    throw new Error(`query ${table} failed: ${error.code ?? error.message ?? 'unknown'}`)
  }
}

/** Fetch the user's categories as an id→name map (RLS-scoped). */
async function categoryNameMap(
  supabase: QuerySupabaseClient,
): Promise<Map<string, string>> {
  const res = await supabase.from('categories').select('id, name')
  throwOnError('categories', res.error)
  const map = new Map<string, string>()
  for (const row of res.data ?? []) {
    const r = row as { id?: string; name?: string }
    if (r.id) map.set(r.id, r.name ?? '')
  }
  return map
}

/**
 * Transactions whose `occurred_on` falls in the inclusive [from, to] window,
 * mapped to QueriedTxn (EngineTxn-shaped). Category NAME is resolved from the
 * user's categories (no FK/embedded join exists, so we map in code — same
 * approach as getIngestContext). RLS scopes rows to the caller.
 *
 * `from`/`to` are YYYY-MM-DD (inclusive). Omit either for an open bound.
 */
export async function getTransactionsInRange(
  supabase: QuerySupabaseClient,
  range: { from?: string; to?: string } = {},
): Promise<QueriedTxn[]> {
  const names = await categoryNameMap(supabase)

  let chain = supabase
    .from('transactions')
    .select(
      'id, amount_cents, currency, type, category_id, is_transfer, occurred_on, merchant, counterparty, account_id',
    )
  if (range.from !== undefined) chain = chain.gte('occurred_on', range.from)
  if (range.to !== undefined) chain = chain.lte('occurred_on', range.to)

  const res = await chain
  throwOnError('transactions', res.error)

  return (res.data ?? []).map((row) => {
    const r = row as {
      id: string
      amount_cents: number
      currency?: string | null
      type: 'income' | 'expense'
      category_id?: string | null
      is_transfer?: boolean | null
      occurred_on: string
      merchant?: string | null
      counterparty?: string | null
      account_id?: string | null
    }
    const categoryId = r.category_id ?? null
    return {
      id: r.id,
      amountCents: r.amount_cents,
      currency: r.currency ?? 'NGN',
      type: r.type,
      categoryId,
      categoryName: categoryId ? (names.get(categoryId) ?? null) : null,
      isTransfer: r.is_transfer === true,
      occurredOn: r.occurred_on,
      merchant: r.merchant ?? null,
      counterparty: r.counterparty ?? null,
      accountId: r.account_id ?? null,
    }
  })
}

/**
 * Budgets for a given YYYY-MM month, mapped to the engine's Budget shape
 * (categoryId, monthYYYYMM, limitCents). RLS-scoped.
 */
export async function getBudgets(
  supabase: QuerySupabaseClient,
  month: string,
): Promise<Budget[]> {
  const res = await supabase
    .from('budgets')
    .select('category_id, month, limit_cents')
    .eq('month', month)
  throwOnError('budgets', res.error)
  return (res.data ?? []).map((row) => {
    const r = row as { category_id: string; month: string; limit_cents: number }
    return {
      categoryId: r.category_id,
      monthYYYYMM: r.month,
      limitCents: r.limit_cents,
    }
  })
}

/** A goal as returned to the client (integer cents; client formats). */
export interface GoalRow {
  id: string
  name: string
  targetCents: number
  savedCents: number
  targetDate: string | null
  createdAt: string | null
}

/** All of the user's goals (RLS-scoped), newest first. */
export async function getGoals(
  supabase: QuerySupabaseClient,
): Promise<GoalRow[]> {
  const res = await supabase
    .from('goals')
    .select('id, name, target_cents, saved_cents, target_date, created_at')
    .order('created_at', { ascending: false })
  throwOnError('goals', res.error)
  return (res.data ?? []).map(mapGoalRow)
}

function mapGoalRow(row: Record<string, unknown>): GoalRow {
  const r = row as {
    id: string
    name: string
    target_cents: number
    saved_cents?: number | null
    target_date?: string | null
    created_at?: string | null
  }
  return {
    id: r.id,
    name: r.name,
    targetCents: r.target_cents,
    savedCents: r.saved_cents ?? 0,
    targetDate: r.target_date ?? null,
    createdAt: r.created_at ?? null,
  }
}

/**
 * FX rates whose `quote` currency matches the requested one, mapped to the
 * engine's FxRate shape. Shared reference data (no user_id); RLS lets any
 * authenticated user read.
 */
export async function getFxRates(
  supabase: QuerySupabaseClient,
  quote: string,
): Promise<FxRate[]> {
  const res = await supabase
    .from('fx_rates')
    .select('base, quote, rate_cents')
    .eq('quote', quote)
  throwOnError('fx_rates', res.error)
  return (res.data ?? []).map((row) => {
    const r = row as { base: string; quote: string; rate_cents: number }
    return { base: r.base, quote: r.quote, rateCents: r.rate_cents }
  })
}

/** The caller's profile currency (defaults to NGN when absent). */
export async function getProfileCurrency(
  supabase: QuerySupabaseClient,
): Promise<string> {
  const res = await supabase.from('profiles').select('currency').maybeSingle()
  const currency = (res.data as { currency?: string | null } | null)?.currency
  return currency ?? 'NGN'
}

/** The caller's profile country (ISO code, defaults to NG when absent). RLS-scoped. */
export async function getProfileCountry(
  supabase: QuerySupabaseClient,
): Promise<string> {
  const res = await supabase.from('profiles').select('country').maybeSingle()
  const country = (res.data as { country?: string | null } | null)?.country
  return country ?? 'NG'
}

/**
 * The caller's RAW profile plan value (the DB enum string, may be legacy 'paid').
 * Returns null when absent — callers normalize via billing/entitlements. RLS-scoped.
 */
export async function getProfilePlan(
  supabase: QuerySupabaseClient,
): Promise<string | null> {
  const res = await supabase.from('profiles').select('plan').maybeSingle()
  const plan = (res.data as { plan?: string | null } | null)?.plan
  return plan ?? null
}

/**
 * Set a user's plan (+ optional billing period / renewal). R-PRICE billing writer.
 *
 * SECURITY: a Paystack webhook has NO user session, so it cannot use the normal
 * RLS anon client — the owner-only `profiles` policy (auth.uid() = id) would
 * reject the write. In production this MUST run under the SERVICE ROLE (or a
 * signed, verified mapping), and the caller MUST have verified the Paystack
 * signature first. This helper only performs the update; wiring a real
 * service-role client is a deliberate TODO in the webhook stub, NOT done here.
 */
export async function setPlan(
  supabase: WriteSupabaseClient,
  userId: string,
  plan: string,
  period: 'monthly' | 'annual' | null = null,
  renewsAt: string | null = null,
): Promise<void> {
  const res = await supabase
    .from('profiles')
    .update({ plan, plan_period: period, plan_renews_at: renewsAt })
    .eq('id', userId)
    .select('id')
    .single()
  if (res.error && res.error.code !== 'PGRST116') {
    throwOnError('profiles', res.error)
  }
}

/** Ids of the caller's tax-deductible transactions in [from,to]. RLS-scoped.
 *  Used by the R11 tax estimator to know which expenses reduce chargeable income. */
export async function getDeductibleTxnIds(
  supabase: QuerySupabaseClient,
  range: { from?: string; to?: string } = {},
): Promise<Set<string>> {
  let chain = supabase
    .from('transactions')
    .select('id, tax_deductible, occurred_on')
  if (range.from !== undefined) chain = chain.gte('occurred_on', range.from)
  if (range.to !== undefined) chain = chain.lte('occurred_on', range.to)
  const res = await chain
  throwOnError('transactions', res.error)
  const ids = new Set<string>()
  for (const row of res.data ?? []) {
    const r = row as { id?: string; tax_deductible?: boolean | null }
    if (r.id && r.tax_deductible === true) ids.add(r.id)
  }
  return ids
}

// --- Goal writes (RLS-scoped; user_id stamped by the caller) -----------------

/** Insert a goal and return the created row. */
export async function createGoal(
  supabase: WriteSupabaseClient,
  userId: string,
  input: { name: string; targetCents: number; savedCents?: number; targetDate?: string | null },
): Promise<GoalRow> {
  const res = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      name: input.name,
      target_cents: input.targetCents,
      saved_cents: input.savedCents ?? 0,
      target_date: input.targetDate ?? null,
    })
    .select('id, name, target_cents, saved_cents, target_date, created_at')
    .single()
  throwOnError('goals', res.error)
  if (!res.data) throw new Error('createGoal: no row returned')
  return mapGoalRow(res.data)
}

/**
 * Update a goal by id (RLS ensures the row belongs to the caller — a non-owner
 * id simply matches no row). Only provided fields are written.
 */
export async function updateGoal(
  supabase: WriteSupabaseClient,
  id: string,
  patch: { name?: string; targetCents?: number; savedCents?: number; targetDate?: string | null },
): Promise<GoalRow | null> {
  const values: Record<string, unknown> = {}
  if (patch.name !== undefined) values.name = patch.name
  if (patch.targetCents !== undefined) values.target_cents = patch.targetCents
  if (patch.savedCents !== undefined) values.saved_cents = patch.savedCents
  if (patch.targetDate !== undefined) values.target_date = patch.targetDate

  const res = await supabase
    .from('goals')
    .update(values)
    .eq('id', id)
    .select('id, name, target_cents, saved_cents, target_date, created_at')
    .single()
  if (res.error) {
    // PGRST116 = "no rows" from .single() when the id matched nothing (RLS or
    // wrong id). That's a not-found, not a server error.
    if (res.error.code === 'PGRST116') return null
    throwOnError('goals', res.error)
  }
  return res.data ? mapGoalRow(res.data) : null
}
