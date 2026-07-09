/**
 * tests/jobs.test.ts
 *
 * R13 — Background jobs. NO network, NO DB, NO live server, deterministic clock.
 *
 * Layers under test:
 *   1. PURE planners (lib/jobs/plan) — planSubscriptions/planNudges/
 *      planMonthlySummary reuse the money engine + recurring detector; exact
 *      integer money assertions, deterministic dedup_keys, no money reimpl.
 *   2. SWEEP orchestration (lib/jobs/sweep) — with a FAKE store: per-user
 *      isolation (one user's error doesn't abort the sweep), idempotent nudge
 *      inserts, "new subscription" filtering vs already-known, deterministic
 *      period keys from the injected clock, FX validation.
 *   3. CRON auth gate (lib/jobs/http) — constant-time bearer check, FAIL CLOSED
 *      when CRON_SECRET unset, 401/200/500 shapes, no error-text leak on 500.
 *   4. FX fetcher (lib/jobs/fx) — whole-unit → minor-unit conversion, provider
 *      error propagation, bad-rate skipping, with an injected fetch fake.
 */

import { describe, it, expect, vi } from 'vitest'
import type { Budget, EngineTxn } from '@/lib/money'
import type { QueriedTxn } from '@/lib/db/queries'
import {
  planSubscriptions,
  planNudges,
  planMonthlySummary,
  monthlyRecapNudge,
  toSubscriptionRow,
} from '@/lib/jobs/plan'
import {
  runRecurringScan,
  runNudges,
  runMonthlySummary,
  runFxRefresh,
  type SweepStore,
} from '@/lib/jobs/sweep'
import { authorizeCron, handleCronJob } from '@/lib/jobs/http'
import { makeFxFetcher } from '@/lib/jobs/fx'
import type { JobsAdminClient } from '@/lib/jobs/store'

// ₦ → kobo
const naira = (n: number) => n * 100

// A minimal QueriedTxn factory.
function txn(p: Partial<QueriedTxn> & { amountCents: number; occurredOn: string }): QueriedTxn {
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    amountCents: p.amountCents,
    currency: p.currency ?? 'NGN',
    type: p.type ?? 'expense',
    categoryId: p.categoryId ?? null,
    categoryName: p.categoryName ?? null,
    isTransfer: p.isTransfer ?? false,
    occurredOn: p.occurredOn,
    merchant: p.merchant ?? null,
    counterparty: p.counterparty ?? null,
    accountId: p.accountId ?? null,
  }
}

// A recurring monthly charge series (same merchant, ~30-day cadence, tight amount).
function netflixSeries(): QueriedTxn[] {
  return [
    txn({ amountCents: naira(4400), occurredOn: '2026-04-02', counterparty: 'Netflix' }),
    txn({ amountCents: naira(4400), occurredOn: '2026-05-02', counterparty: 'Netflix' }),
    txn({ amountCents: naira(4400), occurredOn: '2026-06-02', counterparty: 'Netflix' }),
    txn({ amountCents: naira(4400), occurredOn: '2026-07-02', counterparty: 'Netflix' }),
  ]
}

// ===========================================================================
// 1. PURE planners
// ===========================================================================

describe('planSubscriptions', () => {
  it('maps detected recurring charges to persisted rows', () => {
    const rows = planSubscriptions(netflixSeries())
    expect(rows.length).toBe(1)
    expect(rows[0]).toMatchObject({
      merchant: 'Netflix',
      currency: 'NGN',
      monthly_cents: naira(4400),
      occurrences: 4,
    })
    expect(rows[0].last_charged_on).toBe('2026-07-02')
    expect(rows[0].cadence_days).toBeGreaterThanOrEqual(28)
    expect(rows[0].cadence_days).toBeLessThanOrEqual(32)
  })
  it('ignores one-off / irregular spend (no subscription)', () => {
    const rows = planSubscriptions([
      txn({ amountCents: naira(1000), occurredOn: '2026-07-01', counterparty: 'Market' }),
      txn({ amountCents: naira(5000), occurredOn: '2026-07-05', counterparty: 'Market' }),
    ])
    expect(rows).toEqual([])
  })
})

describe('planNudges', () => {
  const cat = 'cat-food'
  const budgets: Budget[] = [{ categoryId: cat, monthYYYYMM: '2026-07', limitCents: naira(50_000) }]

  it('emits budget_over when a category is already over budget', () => {
    const txns: EngineTxn[] = [
      { amountCents: naira(60_000), currency: 'NGN', type: 'expense', categoryId: cat, isTransfer: false, occurredOn: '2026-07-10' },
    ]
    const nudges = planNudges({ month: '2026-07', asOf: '2026-07-10', currency: 'NGN', budgets, txns })
    expect(nudges.length).toBe(1)
    expect(nudges[0].kind).toBe('budget_over')
    expect(nudges[0].dedup_key).toBe(`budget_over:${cat}:2026-07`)
    expect(nudges[0].data.overByCents).toBe(naira(10_000))
    // NO currency symbol in the copy (client formats).
    expect(nudges[0].title + nudges[0].body).not.toMatch(/[₦$]/)
  })

  it('emits budget_projection when run-rate projects an overspend (not yet over)', () => {
    // ₦25,000 spent by day 10 of a 31-day month → projected ~₦77,500 > ₦50,000.
    const txns: EngineTxn[] = [
      { amountCents: naira(25_000), currency: 'NGN', type: 'expense', categoryId: cat, isTransfer: false, occurredOn: '2026-07-10' },
    ]
    const nudges = planNudges({ month: '2026-07', asOf: '2026-07-10', currency: 'NGN', budgets, txns })
    expect(nudges.length).toBe(1)
    expect(nudges[0].kind).toBe('budget_projection')
    expect(nudges[0].dedup_key).toBe(`budget_projection:${cat}:2026-07`)
    expect((nudges[0].data.projectedTotalCents as number)).toBeGreaterThan(naira(50_000))
  })

  it('does not double-nudge: an over budget yields budget_over only (no projection)', () => {
    const txns: EngineTxn[] = [
      { amountCents: naira(80_000), currency: 'NGN', type: 'expense', categoryId: cat, isTransfer: false, occurredOn: '2026-07-05' },
    ]
    const nudges = planNudges({ month: '2026-07', asOf: '2026-07-05', currency: 'NGN', budgets, txns })
    expect(nudges.map((n) => n.kind)).toEqual(['budget_over'])
  })

  it('no nudge when spend is comfortably under budget and on-pace', () => {
    const txns: EngineTxn[] = [
      { amountCents: naira(5_000), currency: 'NGN', type: 'expense', categoryId: cat, isTransfer: false, occurredOn: '2026-07-20' },
    ]
    const nudges = planNudges({ month: '2026-07', asOf: '2026-07-20', currency: 'NGN', budgets, txns })
    expect(nudges).toEqual([])
  })

  it('emits new_subscription nudges from newSubscriptions', () => {
    const subs = planSubscriptions(netflixSeries())
    // planSubscriptions returns rows, but planNudges wants candidates — use the
    // detector output shape directly via the sweep in integration; here we craft one.
    const nudges = planNudges({
      month: '2026-07',
      asOf: '2026-07-02',
      currency: 'NGN',
      budgets: [],
      txns: [],
      newSubscriptions: [
        { merchantKey: 'netflix', merchant: 'Netflix', currency: 'NGN', monthlyCents: naira(4400), occurrences: 4, cadenceDays: 30, lastChargedOn: '2026-07-02' },
      ],
    })
    expect(nudges.length).toBe(1)
    expect(nudges[0].kind).toBe('new_subscription')
    expect(nudges[0].dedup_key).toBe('new_subscription:netflix:NGN')
    expect(nudges[0].data.monthlyCents).toBe(naira(4400))
    void subs
  })
})

describe('planMonthlySummary', () => {
  it('computes income/expense/net (transfers excluded) + top categories', () => {
    const txns: QueriedTxn[] = [
      txn({ amountCents: naira(500_000), type: 'income', occurredOn: '2026-06-01' }),
      txn({ amountCents: naira(30_000), type: 'expense', categoryId: 'food', categoryName: 'Food', occurredOn: '2026-06-05' }),
      txn({ amountCents: naira(20_000), type: 'expense', categoryId: 'transport', categoryName: 'Transport', occurredOn: '2026-06-06' }),
      // a self-transfer must NOT count as expense or income
      txn({ amountCents: naira(100_000), type: 'expense', isTransfer: true, occurredOn: '2026-06-07' }),
    ]
    const s = planMonthlySummary({ month: '2026-06', currency: 'NGN', txns })
    expect(s.income_cents).toBe(naira(500_000))
    expect(s.expense_cents).toBe(naira(50_000))
    expect(s.net_cents).toBe(naira(450_000))
    expect(s.top_categories[0]).toMatchObject({ categoryName: 'Food', spentCents: naira(30_000) })
    expect(s.month).toBe('2026-06')
  })

  it('recap nudge references the summary with a stable dedup_key', () => {
    const s = planMonthlySummary({ month: '2026-06', currency: 'NGN', txns: [] })
    const nudge = monthlyRecapNudge(s)
    expect(nudge.kind).toBe('monthly_recap')
    expect(nudge.dedup_key).toBe('monthly_recap:2026-06')
    expect(nudge.data.month).toBe('2026-06')
  })
})

// ===========================================================================
// 2. SWEEP orchestration (fake store)
// ===========================================================================

/** A recording fake store. Captures writes; lets a test force per-user errors. */
function makeFakeStore(over: Partial<SweepStore> = {}): {
  store: SweepStore
  inserted: { userId: string; rows: unknown[] }[]
  subs: { userId: string; rows: unknown[] }[]
  summaries: { userId: string; row: unknown }[]
  fx: unknown[][]
} {
  const inserted: { userId: string; rows: unknown[] }[] = []
  const subs: { userId: string; rows: unknown[] }[] = []
  const summaries: { userId: string; row: unknown }[] = []
  const fx: unknown[][] = []
  const store: SweepStore = {
    listUserIds: async () => ['u1', 'u2'],
    getUserCurrency: async () => 'NGN',
    getUserTransactionsInRange: async () => [],
    getUserBudgets: async () => [],
    getExistingSubscriptionKeys: async () => new Set<string>(),
    getRemindableDebts: async () => [],
    upsertSubscriptions: async (_c, userId, rows) => { subs.push({ userId, rows }) },
    insertNudges: async (_c, userId, rows) => { inserted.push({ userId, rows }) },
    upsertMonthlySummary: async (_c, userId, row) => { summaries.push({ userId, row }) },
    upsertFxRates: async (_c, rows) => { fx.push(rows) },
    ...over,
  }
  return { store, inserted, subs, summaries, fx }
}

const client = {} as unknown as JobsAdminClient
const at = (iso: string) => () => new Date(iso)

describe('runNudges — sweep', () => {
  it('processes every user; per-user error is isolated, not fatal', async () => {
    const { store } = makeFakeStore({
      listUserIds: async () => ['u1', 'u2', 'u3'],
      getUserBudgets: async (_c, userId) =>
        userId === 'u2'
          ? Promise.reject(new Error('boom'))
          : [{ categoryId: 'c', monthYYYYMM: '2026-07', limitCents: naira(50_000) }],
      getUserTransactionsInRange: async () => [
        txn({ amountCents: naira(60_000), type: 'expense', categoryId: 'c', occurredOn: '2026-07-10' }),
      ],
    })
    const summary = await runNudges({ client, store, now: at('2026-07-10T00:00:00Z') })
    expect(summary.processed).toBe(2) // u1, u3
    expect(summary.failed).toBe(1) // u2
    expect(summary.failures).toEqual(['u2'])
  })

  it('skips users with no budgets (no nudges inserted)', async () => {
    const { store, inserted } = makeFakeStore({ getUserBudgets: async () => [] })
    const summary = await runNudges({ client, store, now: at('2026-07-10T00:00:00Z') })
    expect(summary.processed).toBe(2)
    expect(inserted).toEqual([])
  })

  it('a total listUserIds failure fails the whole sweep (Cron retries)', async () => {
    const { store } = makeFakeStore({ listUserIds: async () => Promise.reject(new Error('db down')) })
    await expect(runNudges({ client, store, now: at('2026-07-10T00:00:00Z') })).rejects.toThrow()
  })
})

describe('runRecurringScan — sweep', () => {
  it('upserts detected subscriptions and nudges only NEW merchants', async () => {
    const { store, inserted, subs } = makeFakeStore({
      getUserTransactionsInRange: async () => netflixSeries(),
      // u already knows netflix → no new_subscription nudge, but still upserts.
      getExistingSubscriptionKeys: async () => new Set<string>(['netflix NGN']),
      listUserIds: async () => ['u1'],
    })
    const summary = await runRecurringScan({ client, store, now: at('2026-07-03T00:00:00Z') })
    expect(summary.processed).toBe(1)
    expect(subs[0].rows.length).toBe(1) // subscription upserted
    expect(inserted).toEqual([]) // nothing new → no nudge
  })

  it('emits a new_subscription nudge when the merchant was unknown', async () => {
    const { store, inserted } = makeFakeStore({
      getUserTransactionsInRange: async () => netflixSeries(),
      getExistingSubscriptionKeys: async () => new Set<string>(), // nothing known
      listUserIds: async () => ['u1'],
    })
    await runRecurringScan({ client, store, now: at('2026-07-03T00:00:00Z') })
    expect(inserted.length).toBe(1)
    const rows = inserted[0].rows as { kind: string }[]
    expect(rows[0].kind).toBe('new_subscription')
  })
})

describe('runMonthlySummary — sweep', () => {
  it('summarizes the PRIOR calendar month and nudges only active users', async () => {
    const calls: string[] = []
    const { store, summaries, inserted } = makeFakeStore({
      listUserIds: async () => ['active', 'idle'],
      getUserTransactionsInRange: async (_c, userId, range) => {
        calls.push(`${userId}:${range?.from}..${range?.to}`)
        return userId === 'active'
          ? [txn({ amountCents: naira(100_000), type: 'income', occurredOn: '2026-06-15' })]
          : []
      },
    })
    // run on 2026-07-01 → prior month = 2026-06
    const summary = await runMonthlySummary({ client, store, now: at('2026-07-01T05:00:00Z') })
    expect(summary.processed).toBe(2)
    expect(calls).toContain('active:2026-06-01..2026-06-30')
    expect(summaries.length).toBe(2) // both users get a summary row
    // only the active user gets a recap nudge
    expect(inserted.length).toBe(1)
    expect(inserted[0].userId).toBe('active')
  })

  it('overrideMonth targets a specific month', async () => {
    const calls: string[] = []
    const { store } = makeFakeStore({
      listUserIds: async () => ['u1'],
      getUserTransactionsInRange: async (_c, _u, range) => {
        calls.push(`${range?.from}..${range?.to}`)
        return []
      },
    })
    await runMonthlySummary({ client, store, now: at('2026-07-15T00:00:00Z') }, { overrideMonth: '2026-02' })
    expect(calls).toEqual(['2026-02-01..2026-02-28']) // 2026 not leap → Feb 28
  })
})

describe('runFxRefresh — sweep', () => {
  it('upserts only well-formed rates; counts skipped as failed', async () => {
    const { store, fx } = makeFakeStore()
    const summary = await runFxRefresh({
      client,
      store,
      fetchRates: async () => [
        { base: 'USD', quote: 'NGN', rate_cents: 161_200, source: 't' },
        { base: 'BAD', quote: 'NG', rate_cents: -5 }, // invalid → skipped
      ],
    })
    expect(summary.processed).toBe(1)
    expect(summary.failed).toBe(1)
    expect((fx[0] as unknown[]).length).toBe(1)
  })
})

// ===========================================================================
// 3. CRON auth gate
// ===========================================================================

describe('authorizeCron — constant-time, fail closed', () => {
  it('rejects when the secret is UNSET (fail closed)', () => {
    expect(authorizeCron('anything', undefined)).toBe(false)
    expect(authorizeCron('anything', '')).toBe(false)
  })
  it('rejects a missing / wrong / length-mismatched token', () => {
    expect(authorizeCron(null, 'secret')).toBe(false)
    expect(authorizeCron('nope', 'secret')).toBe(false)
    expect(authorizeCron('secre', 'secret')).toBe(false) // shorter
    expect(authorizeCron('secrets', 'secret')).toBe(false) // longer
  })
  it('accepts the exact secret', () => {
    expect(authorizeCron('s3cr3t-value', 's3cr3t-value')).toBe(true)
  })
})

describe('handleCronJob — route', () => {
  const bearer = (t: string) => new Request('http://x/api/cron/nudges', { headers: { authorization: `Bearer ${t}` } })

  it('401 when unauthorized (no run)', async () => {
    const runJob = vi.fn(async () => ({ job: 'nudges', processed: 0, failed: 0, failures: [] }))
    const res = await handleCronJob(new Request('http://x/api/cron/nudges'), {
      cronSecret: 'secret',
      runJob,
    })
    expect(res.status).toBe(401)
    expect(runJob).not.toHaveBeenCalled()
  })

  it('200 with the sweep summary when authorized', async () => {
    const res = await handleCronJob(bearer('secret'), {
      cronSecret: 'secret',
      runJob: async () => ({ job: 'nudges', processed: 5, failed: 1, failures: ['u9'] }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ ok: true, summary: { job: 'nudges', processed: 5, failed: 1 } })
  })

  it('500 without leaking the underlying error text', async () => {
    const res = await handleCronJob(bearer('secret'), {
      cronSecret: 'secret',
      runJob: async () => { throw new Error('SECRET_DB_DETAIL') },
    })
    expect(res.status).toBe(500)
    const text = await res.text()
    expect(text).not.toContain('SECRET_DB_DETAIL')
  })

  it('fail-closed: no configured secret → 401 even with a bearer', async () => {
    const res = await handleCronJob(bearer('whatever'), {
      cronSecret: undefined,
      runJob: async () => ({ job: 'x', processed: 0, failed: 0, failures: [] }),
    })
    expect(res.status).toBe(401)
  })
})

// ===========================================================================
// 4. FX fetcher
// ===========================================================================

describe('makeFxFetcher', () => {
  it('converts whole-unit rates to integer minor units of the quote', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      // one call per base; return that base's rates map
      const base = url.split('/').pop()
      const rates: Record<string, Record<string, number>> = {
        USD: { NGN: 1612.34 },
        EUR: { NGN: 1750.5 },
        GBP: { NGN: 2050 },
      }
      return { ok: true, json: async () => ({ rates: rates[base ?? ''] ?? {} }) } as unknown as Response
    })
    const rows = await makeFxFetcher({ fetchImpl, baseUrl: 'http://fx' })()
    const usd = rows.find((r) => r.base === 'USD')!
    expect(usd.rate_cents).toBe(161_234) // 1612.34 × 100
    expect(rows.find((r) => r.base === 'GBP')!.rate_cents).toBe(205_000)
  })

  it('propagates a provider error (fails the job → Cron retries)', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }) as unknown as Response)
    await expect(makeFxFetcher({ fetchImpl, baseUrl: 'http://fx' })()).rejects.toThrow(/503/)
  })

  it('skips missing / non-positive quote rates', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ rates: { NGN: 0 } }) }) as unknown as Response)
    const rows = await makeFxFetcher({ fetchImpl, baseUrl: 'http://fx' })()
    expect(rows).toEqual([])
  })
})
