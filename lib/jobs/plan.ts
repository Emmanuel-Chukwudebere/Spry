/**
 * lib/jobs/plan.ts — R13 PURE job planners.
 *
 * The scheduled sweeps (sweep.ts) read data via the service-role client, then
 * call these pure functions to decide WHAT to persist. Keeping the decision
 * logic pure (no I/O, no Date.now) means:
 *   - it reuses the already-tested money engine + recurring detector (no money
 *     math is reimplemented here — the not-a-wrapper rule), and
 *   - the sweeps are testable with fakes and these planners are testable alone.
 *
 * MONEY RULE (unchanged): integer minor units everywhere; we do NOT format
 * money server-side (the formatCents USD-default gotcha). Nudge title/body carry
 * NO currency symbols — every amount goes into the structured `data` payload as
 * integer minor units + a currency code, and the client formats it.
 */

import {
  budgetStatus,
  projectMonthEnd,
  periodTotals,
  rollupByCategory,
  type Budget,
  type EngineTxn,
} from '@/lib/money'
import {
  detectRecurring,
  type RecurringTxn,
  type RecurringCandidate,
} from '@/lib/insights/recurring'

// ---------------------------------------------------------------------------
// Recurring / subscriptions
// ---------------------------------------------------------------------------

/** A subscription row to UPSERT into detected_subscriptions (snake_case = DB). */
export interface SubscriptionRow {
  merchant_key: string
  merchant: string
  currency: string
  monthly_cents: number
  occurrences: number
  cadence_days: number
  last_charged_on: string
}

/** Map a detector candidate → the persisted row shape. */
export function toSubscriptionRow(c: RecurringCandidate): SubscriptionRow {
  return {
    merchant_key: c.merchantKey,
    merchant: c.merchant,
    currency: c.currency,
    monthly_cents: c.monthlyCents,
    occurrences: c.occurrences,
    cadence_days: c.cadenceDays,
    last_charged_on: c.lastChargedOn,
  }
}

/** Detect the user's recurring charges → persisted rows (pure; reuses R10). */
export function planSubscriptions(txns: RecurringTxn[]): SubscriptionRow[] {
  return detectRecurring(txns).map(toSubscriptionRow)
}

// ---------------------------------------------------------------------------
// Nudges (deterministic — NOT LLM-generated)
// ---------------------------------------------------------------------------

export type NudgeKind =
  | 'budget_over'
  | 'budget_projection'
  | 'new_subscription'
  | 'monthly_recap'

/** A nudge row to INSERT (idempotently — dedup_key is the conflict target). */
export interface NudgeRow {
  kind: NudgeKind
  title: string
  body: string
  dedup_key: string
  /** Structured payload; ALL money as integer minor units + a currency code. */
  data: Record<string, unknown>
}

export interface PlanNudgesInput {
  /** YYYY-MM the nudges are computed for. */
  month: string
  /** As-of date (YYYY-MM-DD) for the projection run-rate. */
  asOf: string
  currency: string
  budgets: Budget[]
  txns: EngineTxn[]
  /** Subscription keys detected THIS run (merchantKey) considered "new". */
  newSubscriptions?: RecurringCandidate[]
}

/**
 * Compute this run's nudges from budgets + this-month spend + newly-detected
 * subscriptions. All triggers are deterministic thresholds (no model):
 *
 *   - budget_over        — a budget already exceeded this month.
 *   - budget_projection  — a budget NOT yet over but the linear run-rate
 *                          projects it will exceed by month-end.
 *   - new_subscription   — a recurring charge detected this run.
 *
 * dedup_key is stable per (kind, subject, period) so the same nudge fires at
 * most once (the DB unique(user_id, dedup_key) + ON CONFLICT DO NOTHING makes
 * re-running the sweep a no-op).
 */
export function planNudges(input: PlanNudgesInput): NudgeRow[] {
  const { month, asOf, currency, budgets, txns } = input
  const nudges: NudgeRow[] = []

  const statuses = budgetStatus(budgets, txns, month)
  for (const s of statuses) {
    if (s.over) {
      nudges.push({
        kind: 'budget_over',
        title: 'Over budget',
        body: 'You have gone over your budget for a category this month.',
        dedup_key: `budget_over:${s.categoryId}:${month}`,
        data: {
          categoryId: s.categoryId,
          month,
          currency,
          limitCents: s.limitCents,
          spentCents: s.spentCents,
          overByCents: -s.remainingCents, // remaining is negative when over
        },
      })
      continue // don't ALSO project a category that is already over
    }
    // Not over yet — project this category's month-end spend from its run-rate.
    // Reuse projectMonthEnd on just this category's txns (no money reimpl).
    const catTxns = txns.filter((t) => t.categoryId === s.categoryId)
    const proj = projectMonthEnd(catTxns, month, asOf, { currency })
    if (proj.projectedTotalCents > s.limitCents) {
      nudges.push({
        kind: 'budget_projection',
        title: 'On track to overspend',
        body: 'At your current pace you are on track to exceed this budget by month-end.',
        dedup_key: `budget_projection:${s.categoryId}:${month}`,
        data: {
          categoryId: s.categoryId,
          month,
          asOf,
          currency,
          limitCents: s.limitCents,
          spentSoFarCents: proj.spentSoFarCents,
          projectedTotalCents: proj.projectedTotalCents,
        },
      })
    }
  }

  for (const sub of input.newSubscriptions ?? []) {
    nudges.push({
      kind: 'new_subscription',
      title: 'New recurring charge',
      body: 'We spotted a charge that repeats on a monthly cadence. Still using it?',
      dedup_key: `new_subscription:${sub.merchantKey}:${sub.currency}`,
      data: {
        merchant: sub.merchant,
        merchantKey: sub.merchantKey,
        currency: sub.currency,
        monthlyCents: sub.monthlyCents,
        occurrences: sub.occurrences,
        cadenceDays: sub.cadenceDays,
        lastChargedOn: sub.lastChargedOn,
      },
    })
  }

  return nudges
}

// ---------------------------------------------------------------------------
// Monthly summary
// ---------------------------------------------------------------------------

export interface MonthlySummaryRow {
  month: string
  currency: string
  income_cents: number
  expense_cents: number
  net_cents: number
  top_categories: {
    categoryId: string | null
    categoryName: string | null
    spentCents: number
    pct: number
  }[]
}

/** The recap nudge that points at a freshly-written monthly summary. */
export function monthlyRecapNudge(summary: MonthlySummaryRow): NudgeRow {
  return {
    kind: 'monthly_recap',
    title: 'Your month in review',
    body: 'Here is how last month went — income, spending, and where it went.',
    dedup_key: `monthly_recap:${summary.month}`,
    data: {
      month: summary.month,
      currency: summary.currency,
      incomeCents: summary.income_cents,
      expenseCents: summary.expense_cents,
      netCents: summary.net_cents,
      topCategories: summary.top_categories,
    },
  }
}

/**
 * Build a prior-month recap: income/expense/net (transfers excluded) + top
 * spending categories. Reuses periodTotals + rollupByCategory (no money reimpl).
 * `month` is YYYY-MM; `txns` should already be scoped to that month (the caller
 * queries the window), but periodTotals is re-filtered defensively by from/to.
 */
export function planMonthlySummary(input: {
  month: string
  currency: string
  txns: EngineTxn[]
  topN?: number
}): MonthlySummaryRow {
  const { month, currency, txns } = input
  const topN = input.topN ?? 5
  const from = `${month}-01`
  const to = monthEndOf(month)

  const totals = periodTotals(txns, { from, to, currency })
  const rows = rollupByCategory(
    txns.filter((t) => t.occurredOn >= from && t.occurredOn <= to),
    { currency },
  )
  const top = rows.slice(0, topN).map((r) => ({
    categoryId: r.categoryId,
    categoryName: r.categoryName,
    spentCents: r.spentCents,
    pct: r.pct,
  }))

  return {
    month,
    currency,
    income_cents: totals.incomeCents,
    expense_cents: totals.expenseCents,
    net_cents: totals.netCents,
    top_categories: top,
  }
}

/** Last calendar day of a YYYY-MM month → YYYY-MM-DD (UTC, leap-safe). */
function monthEndOf(month: string): string {
  const year = parseInt(month.slice(0, 4), 10)
  const m = parseInt(month.slice(5, 7), 10)
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}
