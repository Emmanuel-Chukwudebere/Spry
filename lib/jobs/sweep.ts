/**
 * lib/jobs/sweep.ts — R13 sweep orchestrators.
 *
 * Each sweep = "for every user, read → plan (pure) → write". The service-role
 * store + planners are INJECTED via `deps` so the sweeps unit-test with fakes
 * (no DB, no network, deterministic clock). Production wires the real
 * service-role client (lib/supabase/admin.ts) + lib/jobs/store fns.
 *
 * PER-USER ISOLATION: one user's read/write error MUST NOT abort the whole
 * sweep (a cron that dies on user #3 never reaches user #4). Each user is run in
 * a try/catch; failures are counted + collected, the sweep continues, and the
 * summary reports {processed, failed}. The route surfaces a non-2xx only if the
 * WHOLE sweep fails (e.g. listUserIds throws), so Vercel Cron retries sensibly.
 *
 * TIME: the clock is injected (`now`). No Date.now in the pure planners; the
 * sweep computes the period keys (this month, prior month, as-of date) once from
 * the injected clock so a run is deterministic and testable.
 */

import type { JobsAdminClient, FxRateUpsert } from './store'
import * as store from './store'
import {
  planNudges,
  planMonthlySummary,
  monthlyRecapNudge,
  toSubscriptionRow,
  type NudgeRow,
} from './plan'
import { detectRecurring } from '@/lib/insights/recurring'
import { planDebtReminders, type DebtReminder } from '@/lib/debts/model'

// ---------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------

export interface SweepSummary {
  job: string
  processed: number
  failed: number
  /** User ids that errored (bounded — first 50 — so a huge failure can't bloat the response). */
  failures: string[]
}

/** The store surface each sweep needs (injected; defaults to the real fns). */
export interface SweepStore {
  listUserIds: typeof store.listUserIds
  getUserCurrency: typeof store.getUserCurrency
  getUserTransactionsInRange: typeof store.getUserTransactionsInRange
  getUserBudgets: typeof store.getUserBudgets
  getExistingSubscriptionKeys: typeof store.getExistingSubscriptionKeys
  getRemindableDebts: typeof store.getRemindableDebts
  upsertSubscriptions: typeof store.upsertSubscriptions
  insertNudges: typeof store.insertNudges
  upsertMonthlySummary: typeof store.upsertMonthlySummary
  upsertFxRates: typeof store.upsertFxRates
}

export const defaultStore: SweepStore = { ...store }

export interface SweepDeps {
  client: JobsAdminClient
  store?: SweepStore
  now?: () => Date
}

const MAX_FAILURE_IDS = 50

/** Run `fn` for each user id with per-user isolation; collect a summary. */
async function forEachUser(
  job: string,
  client: JobsAdminClient,
  store: SweepStore,
  fn: (userId: string) => Promise<void>,
): Promise<SweepSummary> {
  const ids = await store.listUserIds(client) // NOT caught: a total-list failure fails the sweep
  let processed = 0
  let failed = 0
  const failures: string[] = []
  for (const id of ids) {
    try {
      await fn(id)
      processed += 1
    } catch {
      failed += 1
      if (failures.length < MAX_FAILURE_IDS) failures.push(id)
    }
  }
  return { job, processed, failed, failures }
}

// ---------------------------------------------------------------------------
// Date helpers (UTC; pure given the injected clock)
// ---------------------------------------------------------------------------

/** YYYY-MM for a Date in UTC. */
function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
/** YYYY-MM-DD for a Date in UTC. */
function dateKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`
}
/** The prior calendar month (YYYY-MM) relative to a UTC date. */
function priorMonthKey(d: Date): string {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() // 0..11
  const prior = new Date(Date.UTC(y, m - 1, 1))
  return monthKey(prior)
}
/** First / last day of a YYYY-MM month (UTC, leap-safe). */
function monthBounds(month: string): { from: string; to: string } {
  const y = parseInt(month.slice(0, 4), 10)
  const m = parseInt(month.slice(5, 7), 10)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` }
}

// ---------------------------------------------------------------------------
// 1. Recurring-scan sweep
// ---------------------------------------------------------------------------

/**
 * Detect each user's recurring charges over a trailing window (default 400 days
 * → enough to see >=3 monthly cycles even with gaps) and UPSERT them. Also emits
 * a `new_subscription` nudge for each merchant not previously stored.
 */
export async function runRecurringScan(
  deps: SweepDeps,
  opts: { lookbackDays?: number } = {},
): Promise<SweepSummary> {
  const st = deps.store ?? defaultStore
  const now = (deps.now ?? (() => new Date()))()
  const lookbackDays = opts.lookbackDays ?? 400
  const to = dateKey(now)
  const from = dateKey(new Date(now.getTime() - lookbackDays * 86_400_000))

  return forEachUser('recurring-scan', deps.client, st, async (userId) => {
    const txns = await st.getUserTransactionsInRange(deps.client, userId, { from, to })
    const candidates = detectRecurring(txns)
    if (candidates.length > 0) {
      await st.upsertSubscriptions(deps.client, userId, candidates.map(toSubscriptionRow))
    }
    // New-subscription nudges: only for merchants we hadn't stored before.
    const existing = await st.getExistingSubscriptionKeys(deps.client, userId)
    const fresh = candidates.filter((c) => !existing.has(`${c.merchantKey} ${c.currency}`))
    if (fresh.length > 0) {
      const currency = await st.getUserCurrency(deps.client, userId)
      const nudges = planNudges({
        month: monthKey(now),
        asOf: to,
        currency,
        budgets: [],
        txns: [],
        newSubscriptions: fresh,
      })
      await st.insertNudges(deps.client, userId, nudges)
    }
  })
}

// ---------------------------------------------------------------------------
// 2. Nudges sweep (budget over / projected overspend)
// ---------------------------------------------------------------------------

/**
 * For each user, compute this-month budget nudges (already-over + projected-to-
 * overspend) from their budgets + this-month spend, and insert idempotently.
 */
export async function runNudges(deps: SweepDeps): Promise<SweepSummary> {
  const st = deps.store ?? defaultStore
  const now = (deps.now ?? (() => new Date()))()
  const month = monthKey(now)
  const asOf = dateKey(now)
  const { from, to } = monthBounds(month)

  return forEachUser('nudges', deps.client, st, async (userId) => {
    const [currency, budgets, txns] = await Promise.all([
      st.getUserCurrency(deps.client, userId),
      st.getUserBudgets(deps.client, userId, month),
      st.getUserTransactionsInRange(deps.client, userId, { from, to }),
    ])
    if (budgets.length === 0) return // nothing to nudge on
    const nudges = planNudges({ month, asOf, currency, budgets, txns })
    if (nudges.length > 0) await st.insertNudges(deps.client, userId, nudges)
  })
}

// ---------------------------------------------------------------------------
// 3. Monthly-summary sweep (prior month recap + recap nudge)
// ---------------------------------------------------------------------------

/**
 * For each user, write a prior-month recap (income/expense/net + top categories)
 * and a `monthly_recap` nudge pointing at it. Runs on the 1st of the month.
 * `overrideMonth` (YYYY-MM) lets a manual re-run target a specific month.
 */
export async function runMonthlySummary(
  deps: SweepDeps,
  opts: { overrideMonth?: string } = {},
): Promise<SweepSummary> {
  const st = deps.store ?? defaultStore
  const now = (deps.now ?? (() => new Date()))()
  const month = opts.overrideMonth ?? priorMonthKey(now)
  const { from, to } = monthBounds(month)

  return forEachUser('monthly-summary', deps.client, st, async (userId) => {
    const [currency, txns] = await Promise.all([
      st.getUserCurrency(deps.client, userId),
      st.getUserTransactionsInRange(deps.client, userId, { from, to }),
    ])
    const summary = planMonthlySummary({ month, currency, txns })
    await st.upsertMonthlySummary(deps.client, userId, summary)
    // Only nudge users who actually had activity (avoid empty-recap noise).
    if (summary.income_cents > 0 || summary.expense_cents > 0) {
      await st.insertNudges(deps.client, userId, [monthlyRecapNudge(summary)])
    }
  })
}

// ---------------------------------------------------------------------------
// 3b. Debt-reminder sweep (R15 — rides on the R13 nudge infra)
// ---------------------------------------------------------------------------

/**
 * Map a pure DebtReminder → an R13 NudgeRow. dedup_key = (kind, debtId, dueDate)
 * so a reminder for a given debt + due date fires at most once (idempotent
 * across daily runs via ON CONFLICT DO NOTHING). Copy carries NO currency
 * symbol (client formats); amounts + direction go in `data`.
 */
export function debtReminderNudge(r: DebtReminder): NudgeRow {
  const owedToMe = r.direction === 'owed_to_me'
  const overdue = r.kind === 'debt_overdue'
  const title = owedToMe
    ? overdue
      ? 'Someone owes you (overdue)'
      : 'Money owed to you is due soon'
    : overdue
      ? 'A debt you owe is overdue'
      : 'A debt you owe is due soon'
  const body = owedToMe
    ? 'A loan you gave is due for repayment. Nudge them?'
    : 'A loan you owe is coming due. Plan to settle it?'
  return {
    // NudgeRow.kind is typed to the budget/subscription kinds; debt kinds are a
    // superset carried through as the free-text nudges.kind DB column.
    kind: r.kind as unknown as NudgeRow['kind'],
    title,
    body,
    dedup_key: `${r.kind}:${r.debtId}:${r.dueDate}`,
    data: {
      debtId: r.debtId,
      direction: r.direction,
      counterparty: r.counterparty,
      currency: r.currency,
      outstandingCents: r.outstandingCents,
      dueDate: r.dueDate,
      daysUntilDue: r.daysUntilDue,
    },
  }
}

/**
 * For each user, emit reminders for active, dated debts that are overdue or due
 * within `dueSoonDays` (default 3). Deterministic (planDebtReminders is pure) +
 * idempotent (dedup_key per debt+dueDate). Runs daily.
 */
export async function runDebtReminders(
  deps: SweepDeps,
  opts: { dueSoonDays?: number } = {},
): Promise<SweepSummary> {
  const st = deps.store ?? defaultStore
  const now = (deps.now ?? (() => new Date()))()
  const today = dateKey(now)

  return forEachUser('debt-reminders', deps.client, st, async (userId) => {
    const debts = await st.getRemindableDebts(deps.client, userId)
    if (debts.length === 0) return
    const reminders = planDebtReminders(debts, today, { dueSoonDays: opts.dueSoonDays })
    if (reminders.length > 0) {
      await st.insertNudges(deps.client, userId, reminders.map(debtReminderNudge))
    }
  })
}

// ---------------------------------------------------------------------------
// 4. FX-refresh sweep (shared reference data — NOT per-user)
// ---------------------------------------------------------------------------

/** Fetches current FX rates → FxRateUpsert rows. Injected (test = fake, prod = HTTP). */
export type FxFetcher = () => Promise<FxRateUpsert[]>

/**
 * Refresh the shared fx_rates cache. Unlike the other sweeps this is NOT
 * per-user — it fetches current rates once (via the injected fetcher) and
 * upserts the shared table. Returns processed = number of rate rows written.
 * A fetch/upsert failure fails the whole job (Vercel Cron retries).
 */
export async function runFxRefresh(
  deps: { client: JobsAdminClient; store?: SweepStore; fetchRates: FxFetcher },
): Promise<SweepSummary> {
  const st = deps.store ?? defaultStore
  const rows = await deps.fetchRates()
  const valid = rows.filter(
    (r) =>
      /^[A-Za-z]{3}$/.test(r.base) &&
      /^[A-Za-z]{3}$/.test(r.quote) &&
      Number.isInteger(r.rate_cents) &&
      r.rate_cents >= 0,
  )
  await st.upsertFxRates(deps.client, valid)
  return { job: 'fx-refresh', processed: valid.length, failed: rows.length - valid.length, failures: [] }
}
