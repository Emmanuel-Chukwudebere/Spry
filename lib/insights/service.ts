/**
 * lib/insights/service.ts
 *
 * The INSIGHT SERVICES: thin functions that FETCH (via the RLS-scoped query
 * layer) then COMPUTE (via the R6 money engine + the pure insight helpers),
 * returning clean, JSON-serializable results the API routes hand straight to
 * the client.
 *
 * DESIGN:
 *   - All compute is PURE and lives elsewhere (engine + buckets/recurring/goals),
 *     separately unit-tested. This module only wires fetch → compute, so it is
 *     testable with a fake queries layer (no DB, no network).
 *   - Money stays integer minor units; we NEVER format server-side (client
 *     formats — avoids the formatCents USD-default gotcha). Currency is returned
 *     alongside cents.
 *   - The query collaborators are INJECTED via `deps` (production wires the real
 *     lib/db/queries fns). MixedCurrencyError from the engine propagates so the
 *     route can map it → 422.
 */

import {
  rollupByCategory,
  budgetStatus,
  projectMonthEnd,
  fxPosition,
  periodTotals,
  type CategoryRollup,
  type BudgetStatus,
  type MonthEndProjection,
  type FxPosition,
  type PeriodTotals,
} from '@/lib/money'
import {
  spendOverTime,
  type BucketGranularity,
  type SpendBucket,
} from './buckets'
import {
  detectRecurring,
  totalRecurringByCurrency,
  type RecurringCandidate,
} from './recurring'
import { goalsProgress, type GoalProgress } from './goals'
import {
  getTransactionsInRange,
  getBudgets,
  getGoals,
  getFxRates,
  getProfileCurrency,
  type QueriedTxn,
  type GoalRow,
  type QuerySupabaseClient,
} from '@/lib/db/queries'
import type { Budget, FxRate } from '@/lib/money'

// ---------------------------------------------------------------------------
// Injectable query collaborators (production = the real lib/db/queries fns).
// ---------------------------------------------------------------------------

export interface InsightQueries {
  getTransactionsInRange: (
    supabase: QuerySupabaseClient,
    range: { from?: string; to?: string },
  ) => Promise<QueriedTxn[]>
  getBudgets: (supabase: QuerySupabaseClient, month: string) => Promise<Budget[]>
  getGoals: (supabase: QuerySupabaseClient) => Promise<GoalRow[]>
  getFxRates: (supabase: QuerySupabaseClient, quote: string) => Promise<FxRate[]>
  getProfileCurrency: (supabase: QuerySupabaseClient) => Promise<string>
}

export const defaultQueries: InsightQueries = {
  getTransactionsInRange,
  getBudgets,
  getGoals,
  getFxRates,
  getProfileCurrency,
}

// ---------------------------------------------------------------------------
// Month helpers (pure; work on YYYY-MM strings — no timezone drift).
// ---------------------------------------------------------------------------

/** First calendar day of a YYYY-MM month → YYYY-MM-01. */
export function monthStart(month: string): string {
  return `${month}-01`
}

/** Last calendar day of a YYYY-MM month → YYYY-MM-DD (UTC, leap-safe). */
export function monthEnd(month: string): string {
  const year = parseInt(month.slice(0, 4), 10)
  const m = parseInt(month.slice(5, 7), 10) // 1..12
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

export interface SummaryResult {
  month: string
  currency: string
  /** Net position across all history (income − expense, transfers excluded). */
  balanceCents: number
  /** This-month income / expense / net (transfers excluded). */
  incomeCents: number
  expenseCents: number
  netCents: number
}

/**
 * Home summary: lifetime balance (net across ALL txns) + this-month income vs
 * expense. Uses periodTotals for both (transfers excluded). Currency is the
 * profile currency; both aggregations are scoped to it so a stray foreign-
 * currency txn does not throw MixedCurrencyError on the Home screen.
 */
export async function getSummary(
  supabase: QuerySupabaseClient,
  month: string,
  deps: InsightQueries = defaultQueries,
): Promise<SummaryResult> {
  const [currency, all] = await Promise.all([
    deps.getProfileCurrency(supabase),
    deps.getTransactionsInRange(supabase, {}),
  ])

  const lifetime: PeriodTotals = periodTotals(all, { currency })
  const inMonth = all.filter((t) => t.occurredOn.slice(0, 7) === month)
  const monthTotals: PeriodTotals = periodTotals(inMonth, { currency })

  return {
    month,
    currency,
    balanceCents: lifetime.netCents,
    incomeCents: monthTotals.incomeCents,
    expenseCents: monthTotals.expenseCents,
    netCents: monthTotals.netCents,
  }
}

export interface ByCategoryResult {
  month: string
  currency: string
  rows: CategoryRollup[]
}

/** Spend-by-category for a month (expense only, transfers excluded). */
export async function getByCategory(
  supabase: QuerySupabaseClient,
  month: string,
  deps: InsightQueries = defaultQueries,
): Promise<ByCategoryResult> {
  const [currency, txns] = await Promise.all([
    deps.getProfileCurrency(supabase),
    deps.getTransactionsInRange(supabase, { from: monthStart(month), to: monthEnd(month) }),
  ])
  // Force the home currency when known; an empty currency means "don't force"
  // → the engine infers and throws MixedCurrencyError on a genuinely mixed set
  // (surfaced by the route as 422 "specify a currency").
  return { month, currency, rows: rollupByCategory(txns, { currency: currency || undefined }) }
}

export interface OverTimeResult {
  from: string
  to: string
  granularity: BucketGranularity
  buckets: SpendBucket[]
}

/** Spend-over-time buckets across a [from,to] window. */
export async function getOverTime(
  supabase: QuerySupabaseClient,
  range: { from: string; to: string },
  granularity: BucketGranularity,
  deps: InsightQueries = defaultQueries,
): Promise<OverTimeResult> {
  const txns = await deps.getTransactionsInRange(supabase, range)
  return { from: range.from, to: range.to, granularity, buckets: spendOverTime(txns, granularity) }
}

export interface ProjectionResult {
  month: string
  currency: string
  asOf: string
  projection: MonthEndProjection
}

/** Month-end spend projection (linear run-rate). */
export async function getProjection(
  supabase: QuerySupabaseClient,
  month: string,
  asOf: string,
  deps: InsightQueries = defaultQueries,
): Promise<ProjectionResult> {
  const [currency, txns] = await Promise.all([
    deps.getProfileCurrency(supabase),
    deps.getTransactionsInRange(supabase, { from: monthStart(month), to: monthEnd(month) }),
  ])
  return { month, currency, asOf, projection: projectMonthEnd(txns, month, asOf, { currency }) }
}

export interface BudgetsResult {
  month: string
  currency: string
  rows: BudgetStatus[]
}

/** Budget vs actual for a month. */
export async function getBudgetStatus(
  supabase: QuerySupabaseClient,
  month: string,
  deps: InsightQueries = defaultQueries,
): Promise<BudgetsResult> {
  const [currency, budgets, txns] = await Promise.all([
    deps.getProfileCurrency(supabase),
    deps.getBudgets(supabase, month),
    deps.getTransactionsInRange(supabase, { from: monthStart(month), to: monthEnd(month) }),
  ])
  return { month, currency, rows: budgetStatus(budgets, txns, month) }
}

export interface FxResult {
  quote: string
  from: string
  to: string
  position: FxPosition
}

/** FX position for USD earners: per-currency net + quote-currency value. */
export async function getFxPosition(
  supabase: QuerySupabaseClient,
  quote: string,
  range: { from: string; to: string },
  deps: InsightQueries = defaultQueries,
): Promise<FxResult> {
  const [rates, txns] = await Promise.all([
    deps.getFxRates(supabase, quote),
    deps.getTransactionsInRange(supabase, range),
  ])
  return { quote, from: range.from, to: range.to, position: fxPosition(txns, { quote, rates }) }
}

export interface LeaksResult {
  from: string
  to: string
  subscriptions: RecurringCandidate[]
  /** Total detected monthly recurring outflow, per currency. */
  monthlyByCurrency: { currency: string; monthlyCents: number }[]
}

/** Subscription / leak detection across a window (PAID feature — compute only). */
export async function getLeaks(
  supabase: QuerySupabaseClient,
  range: { from: string; to: string },
  deps: InsightQueries = defaultQueries,
): Promise<LeaksResult> {
  const txns = await deps.getTransactionsInRange(supabase, range)
  const subscriptions = detectRecurring(txns)
  return {
    from: range.from,
    to: range.to,
    subscriptions,
    monthlyByCurrency: totalRecurringByCurrency(subscriptions),
  }
}

export interface GoalsResult {
  goals: GoalProgress[]
}

/** Goals progress (savedCents/targetCents + optional projected date). */
export async function getGoalsProgress(
  supabase: QuerySupabaseClient,
  asOf: string,
  deps: InsightQueries = defaultQueries,
): Promise<GoalsResult> {
  const rows = await deps.getGoals(supabase)
  const goals = goalsProgress(
    rows.map((g) => ({
      id: g.id,
      name: g.name,
      targetCents: g.targetCents,
      savedCents: g.savedCents,
      targetDate: g.targetDate,
      asOf,
    })),
  )
  return { goals }
}
