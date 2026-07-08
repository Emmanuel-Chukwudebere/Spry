/**
 * tests/insights.test.ts
 *
 * R10 — Analytics / insights API tests. NO network, NO DB, NO live server.
 *
 * Layers under test:
 *   1. PURE compute — spendOverTime bucketer, detectRecurring leak detector,
 *      goalProgress. Exact integer money assertions (toBe, never toBeCloseTo).
 *   2. SERVICE wiring — the fetch→compute services with a FAKE queries layer.
 *      Asserts rollup/summary exclude transfers, projection is sane, and that a
 *      mixed-currency ledger makes the engine throw (surfaced as 422 by route).
 *   3. ROUTE logic — handle* via injected createClient/getUser + fake queries.
 *      Asserts 401 unauth, 200 shapes, 400 bad params, 422 mixed-currency,
 *      500 on read failure (no secret leak), and goals POST/PATCH.
 */

import { describe, it, expect, vi } from 'vitest'
import type { EngineTxn } from '@/lib/money'
import { spendOverTime, bucketKey } from '@/lib/insights/buckets'
import { detectRecurring, totalRecurringByCurrency } from '@/lib/insights/recurring'
import { goalProgress } from '@/lib/insights/goals'
import * as service from '@/lib/insights/service'
import type { InsightQueries } from '@/lib/insights/service'
import type { QueriedTxn, GoalRow } from '@/lib/db/queries'
import type { Budget, FxRate } from '@/lib/money'
import {
  handleSummary,
  handleByCategory,
  handleOverTime,
  handleProjection,
  handleBudgets,
  handleFx,
  handleLeaks,
  handleGoalsGet,
  handleGoalsPost,
  handleGoalsPatch,
  type InsightsDeps,
  type InsightsSupabaseClient,
} from '@/lib/insights/http'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function txn(over: Partial<QueriedTxn> = {}): QueriedTxn {
  return {
    id: 'txn-' + Math.random().toString(36).slice(2, 8),
    amountCents: 0,
    currency: 'NGN',
    type: 'expense',
    categoryId: null,
    categoryName: null,
    isTransfer: false,
    occurredOn: '2026-06-15',
    merchant: null,
    counterparty: null,
    accountId: null,
    ...over,
  }
}

// ===========================================================================
// 1. PURE — spendOverTime bucketer
// ===========================================================================

describe('spendOverTime bucketer', () => {
  it('buckets by day, excluding transfers and income', () => {
    const txns: EngineTxn[] = [
      txn({ amountCents: 1000, occurredOn: '2026-06-01' }),
      txn({ amountCents: 500, occurredOn: '2026-06-01' }),
      txn({ amountCents: 999, occurredOn: '2026-06-02', isTransfer: true }), // excluded
      txn({ amountCents: 700, occurredOn: '2026-06-02', type: 'income' }), // excluded
      txn({ amountCents: 300, occurredOn: '2026-06-02' }),
    ]
    const buckets = spendOverTime(txns, 'day')
    expect(buckets).toEqual([
      { key: '2026-06-01', spentCents: 1500, count: 2 },
      { key: '2026-06-02', spentCents: 300, count: 1 },
    ])
  })

  it('buckets by month with YYYY-MM keys, chronological order', () => {
    const txns: EngineTxn[] = [
      txn({ amountCents: 200, occurredOn: '2026-07-10' }),
      txn({ amountCents: 800, occurredOn: '2026-05-31' }),
      txn({ amountCents: 100, occurredOn: '2026-07-01' }),
    ]
    const buckets = spendOverTime(txns, 'month')
    expect(buckets.map((b) => b.key)).toEqual(['2026-05', '2026-07'])
    expect(buckets[1]).toEqual({ key: '2026-07', spentCents: 300, count: 2 })
  })

  it('snaps weekly buckets to the Monday of the week', () => {
    // 2026-06-17 is a Wednesday; its week's Monday is 2026-06-15.
    expect(bucketKey('2026-06-17', 'week')).toBe('2026-06-15')
    // 2026-06-15 is a Monday → itself.
    expect(bucketKey('2026-06-15', 'week')).toBe('2026-06-15')
    // 2026-06-14 is a Sunday → previous Monday 2026-06-08.
    expect(bucketKey('2026-06-14', 'week')).toBe('2026-06-08')

    const txns: EngineTxn[] = [
      txn({ amountCents: 100, occurredOn: '2026-06-15' }), // Mon
      txn({ amountCents: 250, occurredOn: '2026-06-17' }), // Wed same week
      txn({ amountCents: 400, occurredOn: '2026-06-14' }), // Sun prev week
    ]
    const buckets = spendOverTime(txns, 'week')
    expect(buckets).toEqual([
      { key: '2026-06-08', spentCents: 400, count: 1 },
      { key: '2026-06-15', spentCents: 350, count: 2 },
    ])
  })

  it('returns [] when there is no spend', () => {
    expect(spendOverTime([], 'day')).toEqual([])
    expect(spendOverTime([txn({ type: 'income', amountCents: 5000 })], 'day')).toEqual([])
  })
})

// ===========================================================================
// 2. PURE — detectRecurring leak detector
// ===========================================================================

describe('detectRecurring', () => {
  it('finds a monthly-recurring same-merchant charge', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-04-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-05-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-06-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-07-05' }),
    ]
    const found = detectRecurring(txns)
    expect(found).toHaveLength(1)
    expect(found[0].merchantKey).toBe('netflix')
    expect(found[0].monthlyCents).toBe(440_000)
    expect(found[0].occurrences).toBe(4)
    expect(found[0].lastChargedOn).toBe('2026-07-05')
    expect(found[0].cadenceDays).toBeGreaterThanOrEqual(29)
    expect(found[0].cadenceDays).toBeLessThanOrEqual(31)
  })

  it('tolerates small amount drift within tolerance', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'Spotify', amountCents: 120_000, occurredOn: '2026-04-10' }),
      txn({ counterparty: 'Spotify', amountCents: 122_000, occurredOn: '2026-05-10' }),
      txn({ counterparty: 'Spotify', amountCents: 121_000, occurredOn: '2026-06-10' }),
    ]
    const found = detectRecurring(txns)
    expect(found).toHaveLength(1)
    expect(found[0].merchantKey).toBe('spotify')
  })

  it('ignores a one-off charge', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'ONE OFF SHOP', amountCents: 999_000, occurredOn: '2026-06-05' }),
    ]
    expect(detectRecurring(txns)).toEqual([])
  })

  it('ignores irregular (non-monthly) same-merchant spend like groceries', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'SHOPRITE', amountCents: 500_000, occurredOn: '2026-06-01' }),
      txn({ counterparty: 'SHOPRITE', amountCents: 320_000, occurredOn: '2026-06-04' }),
      txn({ counterparty: 'SHOPRITE', amountCents: 810_000, occurredOn: '2026-06-05' }),
      txn({ counterparty: 'SHOPRITE', amountCents: 250_000, occurredOn: '2026-06-09' }),
    ]
    // gaps ~3-4 days AND amounts vary wildly → not a subscription
    expect(detectRecurring(txns)).toEqual([])
  })

  it('excludes transfers and income from detection', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'SELF MOVE', amountCents: 100_000, occurredOn: '2026-04-05', isTransfer: true }),
      txn({ counterparty: 'SELF MOVE', amountCents: 100_000, occurredOn: '2026-05-05', isTransfer: true }),
      txn({ counterparty: 'SELF MOVE', amountCents: 100_000, occurredOn: '2026-06-05', isTransfer: true }),
    ]
    expect(detectRecurring(txns)).toEqual([])
  })

  it('keeps multi-word merchant keys intact (no split-on-space corruption)', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'OPay/EMMANUEL 111', amountCents: 500_000, occurredOn: '2026-04-05' }),
      txn({ counterparty: 'OPay/EMMANUEL 222', amountCents: 500_000, occurredOn: '2026-05-05' }),
      txn({ counterparty: 'OPay/EMMANUEL 333', amountCents: 500_000, occurredOn: '2026-06-05' }),
    ]
    const found = detectRecurring(txns)
    expect(found).toHaveLength(1)
    // normalizeMerchant lowercases, spaces the slash, strips the trailing ref.
    expect(found[0].merchantKey).toBe('opay emmanuel')
    expect(found[0].currency).toBe('NGN')
    expect(found[0].monthlyCents).toBe(500_000)
  })

  it('sums detected monthly recurring by currency', () => {
    const txns: EngineTxn[] = [
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-04-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-05-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-06-05' }),
      txn({ counterparty: 'GYM', amountCents: 200_000, occurredOn: '2026-04-06' }),
      txn({ counterparty: 'GYM', amountCents: 200_000, occurredOn: '2026-05-06' }),
      txn({ counterparty: 'GYM', amountCents: 200_000, occurredOn: '2026-06-06' }),
    ]
    const found = detectRecurring(txns)
    expect(found).toHaveLength(2)
    expect(totalRecurringByCurrency(found)).toEqual([{ currency: 'NGN', monthlyCents: 640_000 }])
  })
})

// ===========================================================================
// 3. PURE — goalProgress
// ===========================================================================

describe('goalProgress', () => {
  it('computes remaining + pct, capped at 100', () => {
    const g = goalProgress({ id: 'g1', name: 'Laptop', targetCents: 1_000_000, savedCents: 250_000 })
    expect(g.remainingCents).toBe(750_000)
    expect(g.pct).toBe(25)
    expect(g.complete).toBe(false)
    expect(g.projectedDate).toBeNull()
  })

  it('marks complete + caps pct when saved exceeds target', () => {
    const g = goalProgress({ id: 'g2', name: 'Fund', targetCents: 500_000, savedCents: 600_000, asOf: '2026-07-06' })
    expect(g.complete).toBe(true)
    expect(g.remainingCents).toBe(0)
    expect(g.pct).toBe(100)
    expect(g.projectedDate).toBe('2026-07-06')
  })

  it('projects a completion date from a known monthly rate', () => {
    const g = goalProgress({
      id: 'g3',
      name: 'Rent',
      targetCents: 1_000_000,
      savedCents: 400_000,
      monthlyContributionCents: 200_000,
      asOf: '2026-07-06',
    })
    // remaining 600k / 200k = 3 months → 2026-10-06
    expect(g.projectedDate).toBe('2026-10-06')
  })

  it('leaves projectedDate null without a rate', () => {
    const g = goalProgress({ id: 'g4', name: 'X', targetCents: 100, savedCents: 10, asOf: '2026-07-06' })
    expect(g.projectedDate).toBeNull()
  })
})

// ===========================================================================
// 4. SERVICE wiring — with a FAKE queries layer (no DB)
// ===========================================================================

function fakeQueries(over: Partial<InsightQueries> = {}): InsightQueries {
  return {
    getTransactionsInRange: async () => [],
    getBudgets: async () => [],
    getGoals: async () => [],
    getFxRates: async () => [],
    getProfileCurrency: async () => 'NGN',
    ...over,
  }
}

const FAKE_SB = {} as never // services never touch the client directly with a fake queries layer

describe('service.getSummary', () => {
  it('this-month income/expense EXCLUDE transfers; balance is lifetime net', async () => {
    const all: QueriedTxn[] = [
      txn({ type: 'income', amountCents: 5_000_000, occurredOn: '2026-07-01' }),
      txn({ type: 'expense', amountCents: 1_200_000, occurredOn: '2026-07-02' }),
      txn({ type: 'expense', amountCents: 999_000, occurredOn: '2026-07-03', isTransfer: true }), // excluded
      txn({ type: 'expense', amountCents: 300_000, occurredOn: '2026-06-15' }), // prior month
    ]
    const q = fakeQueries({ getTransactionsInRange: async () => all })
    const res = await service.getSummary(FAKE_SB, '2026-07', q)
    expect(res.currency).toBe('NGN')
    expect(res.incomeCents).toBe(5_000_000)
    expect(res.expenseCents).toBe(1_200_000) // transfer excluded, June excluded
    expect(res.netCents).toBe(3_800_000)
    // lifetime net = 5,000,000 income - (1,200,000 + 300,000) expense; transfer excluded
    expect(res.balanceCents).toBe(3_500_000)
  })
})

describe('service.getByCategory', () => {
  it('rolls up expense by category, excluding transfers', async () => {
    const rows: QueriedTxn[] = [
      txn({ categoryId: 'food', categoryName: 'Food', amountCents: 700_000, occurredOn: '2026-07-02' }),
      txn({ categoryId: 'food', categoryName: 'Food', amountCents: 300_000, occurredOn: '2026-07-05' }),
      txn({ categoryId: 'rent', categoryName: 'Rent', amountCents: 500_000, occurredOn: '2026-07-01' }),
      txn({ categoryId: 'x', categoryName: 'X', amountCents: 999_000, occurredOn: '2026-07-03', isTransfer: true }),
      txn({ type: 'income', amountCents: 111_000, occurredOn: '2026-07-03' }),
    ]
    const q = fakeQueries({ getTransactionsInRange: async () => rows })
    const res = await service.getByCategory(FAKE_SB, '2026-07', q)
    expect(res.rows.map((r) => [r.categoryName, r.spentCents])).toEqual([
      ['Food', 1_000_000],
      ['Rent', 500_000],
    ])
    // pct of 1.5M total
    expect(res.rows[0].pct).toBeCloseTo(66.7, 1)
  })

  it('passes the [from,to] month window to the query', async () => {
    const spy = vi.fn(async () => [] as QueriedTxn[])
    const q = fakeQueries({ getTransactionsInRange: spy })
    await service.getByCategory(FAKE_SB, '2026-02', q)
    expect(spy).toHaveBeenCalledWith(FAKE_SB, { from: '2026-02-01', to: '2026-02-28' })
  })
})

describe('service.getProjection', () => {
  it('produces a sane linear run-rate projection', async () => {
    // ₦10,000 spent over first 10 days of a 31-day month → ~₦31,000 projected.
    const rows: QueriedTxn[] = [
      txn({ amountCents: 1_000_000, occurredOn: '2026-07-10' }),
    ]
    const q = fakeQueries({ getTransactionsInRange: async () => rows })
    const res = await service.getProjection(FAKE_SB, '2026-07', '2026-07-10', q)
    expect(res.projection.spentSoFarCents).toBe(1_000_000)
    expect(res.projection.daysElapsed).toBe(10)
    expect(res.projection.daysInMonth).toBe(31)
    expect(res.projection.projectedTotalCents).toBe(3_100_000)
  })
})

describe('service.getBudgetStatus', () => {
  it('computes over/under budget for the month', async () => {
    const budgets: Budget[] = [{ categoryId: 'food', monthYYYYMM: '2026-07', limitCents: 800_000 }]
    const rows: QueriedTxn[] = [
      txn({ categoryId: 'food', amountCents: 900_000, occurredOn: '2026-07-10' }),
    ]
    const q = fakeQueries({ getBudgets: async () => budgets, getTransactionsInRange: async () => rows })
    const res = await service.getBudgetStatus(FAKE_SB, '2026-07', q)
    expect(res.rows).toHaveLength(1)
    expect(res.rows[0].spentCents).toBe(900_000)
    expect(res.rows[0].remainingCents).toBe(-100_000)
    expect(res.rows[0].over).toBe(true)
  })
})

describe('service.getFxPosition', () => {
  it('converts per-currency net into the quote currency', async () => {
    const rows: QueriedTxn[] = [
      txn({ currency: 'USD', type: 'income', amountCents: 500_000, occurredOn: '2026-07-01' }), // $5,000
    ]
    const rates: FxRate[] = [{ base: 'USD', quote: 'NGN', rateCents: 161_200 }]
    const q = fakeQueries({ getTransactionsInRange: async () => rows, getFxRates: async () => rates })
    const res = await service.getFxPosition(FAKE_SB, 'NGN', { from: '2026-07-01', to: '2026-07-31' }, q)
    expect(res.position.quote).toBe('NGN')
    // $5,000 * 1612 = ₦8,060,000 = 806,000,000 kobo
    expect(res.position.totalNetQuoteCents).toBe(806_000_000)
  })
})

describe('service.getSummary — mixed currency', () => {
  it('does NOT throw for summary because it scopes to the profile currency', async () => {
    const all: QueriedTxn[] = [
      txn({ currency: 'NGN', type: 'income', amountCents: 1_000_000, occurredOn: '2026-07-01' }),
      txn({ currency: 'USD', type: 'expense', amountCents: 5_000, occurredOn: '2026-07-02' }),
    ]
    const q = fakeQueries({ getTransactionsInRange: async () => all, getProfileCurrency: async () => 'NGN' })
    const res = await service.getSummary(FAKE_SB, '2026-07', q)
    // Only the NGN income counts (USD scoped out).
    expect(res.incomeCents).toBe(1_000_000)
    expect(res.expenseCents).toBe(0)
  })
})

// ===========================================================================
// 5. ROUTE logic — handle* with injected auth + fake queries
// ===========================================================================

const USER = { id: 'user-1' }

function authedClient(): InsightsSupabaseClient {
  return { auth: { getUser: async () => ({ data: { user: USER } }) }, from: () => ({}) }
}
function anonClient(): InsightsSupabaseClient {
  return { auth: { getUser: async () => ({ data: { user: null } }) }, from: () => ({}) }
}

function deps(over: Partial<InsightsDeps> = {}): InsightsDeps {
  return {
    createClient: async () => authedClient(),
    queries: fakeQueries(),
    now: () => new Date('2026-07-06T09:00:00.000Z'),
    ...over,
  }
}

function req(url: string): Request {
  return new Request(url, { method: 'GET' })
}

describe('route auth gate', () => {
  it('every insight route returns 401 when unauthenticated', async () => {
    const d = deps({ createClient: async () => anonClient() })
    for (const handler of [
      handleSummary,
      handleByCategory,
      handleOverTime,
      handleProjection,
      handleBudgets,
      handleFx,
      handleLeaks,
      handleGoalsGet,
    ]) {
      const res = await handler(req('http://localhost/api/insights/x'), d)
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: 'unauthorized' })
    }
  })
})

describe('route: summary', () => {
  it('returns the summary shape with cents + currency', async () => {
    const all: QueriedTxn[] = [
      txn({ type: 'income', amountCents: 2_000_000, occurredOn: '2026-07-01' }),
      txn({ type: 'expense', amountCents: 500_000, occurredOn: '2026-07-02' }),
    ]
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: async () => all }) })
    const res = await handleSummary(req('http://localhost/api/insights/summary'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({
      month: '2026-07',
      currency: 'NGN',
      incomeCents: 2_000_000,
      expenseCents: 500_000,
      netCents: 1_500_000,
    })
  })

  it('defaults month to the current month from the injected clock', async () => {
    const spy = vi.fn(async () => [] as QueriedTxn[])
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: spy }) })
    const res = await handleSummary(req('http://localhost/api/insights/summary'), d)
    expect((await res.json()).month).toBe('2026-07')
  })

  it('rejects a malformed month with 400', async () => {
    const res = await handleSummary(req('http://localhost/api/insights/summary?month=2026-13'), deps())
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('bad_request')
  })
})

describe('route: by-category', () => {
  it('returns rows sorted by spend desc', async () => {
    const rows: QueriedTxn[] = [
      txn({ categoryId: 'a', categoryName: 'A', amountCents: 100_000, occurredOn: '2026-07-01' }),
      txn({ categoryId: 'b', categoryName: 'B', amountCents: 300_000, occurredOn: '2026-07-01' }),
    ]
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: async () => rows }) })
    const res = await handleByCategory(req('http://localhost/api/insights/by-category?month=2026-07'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.rows.map((r: { categoryName: string }) => r.categoryName)).toEqual(['B', 'A'])
  })
})

describe('route: over-time', () => {
  it('validates granularity and returns buckets', async () => {
    const rows: QueriedTxn[] = [txn({ amountCents: 500_000, occurredOn: '2026-07-03' })]
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: async () => rows }) })
    const res = await handleOverTime(
      req('http://localhost/api/insights/over-time?from=2026-07-01&to=2026-07-31&granularity=day'),
      d,
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.granularity).toBe('day')
    expect(body.buckets).toEqual([{ key: '2026-07-03', spentCents: 500_000, count: 1 }])
  })

  it('rejects an unknown granularity with 400', async () => {
    const res = await handleOverTime(
      req('http://localhost/api/insights/over-time?granularity=hourly'),
      deps(),
    )
    expect(res.status).toBe(400)
  })

  it('rejects from > to with 400', async () => {
    const res = await handleOverTime(
      req('http://localhost/api/insights/over-time?from=2026-07-31&to=2026-07-01'),
      deps(),
    )
    expect(res.status).toBe(400)
  })
})

describe('route: projection', () => {
  it('returns a projection with asOf', async () => {
    const rows: QueriedTxn[] = [txn({ amountCents: 1_000_000, occurredOn: '2026-07-03' })]
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: async () => rows }) })
    const res = await handleProjection(req('http://localhost/api/insights/projection?month=2026-07&asOf=2026-07-10'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.asOf).toBe('2026-07-10')
    expect(body.projection.spentSoFarCents).toBe(1_000_000)
  })
})

describe('route: budgets', () => {
  it('returns budget status rows', async () => {
    const budgets: Budget[] = [{ categoryId: 'food', monthYYYYMM: '2026-07', limitCents: 800_000 }]
    const rows: QueriedTxn[] = [txn({ categoryId: 'food', amountCents: 200_000, occurredOn: '2026-07-04' })]
    const d = deps({
      queries: fakeQueries({ getBudgets: async () => budgets, getTransactionsInRange: async () => rows }),
    })
    const res = await handleBudgets(req('http://localhost/api/insights/budgets?month=2026-07'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.rows[0].remainingCents).toBe(600_000)
    expect(body.rows[0].over).toBe(false)
  })
})

describe('route: fx', () => {
  // R-PRICE: FX intelligence is a Pro+ feature. Success/400 cases inject a Pro
  // plan via the readPlan seam; the free-user 402 gate has its own test.
  const proPlan = async () => 'pro' as const

  it('returns positions converted to the quote currency', async () => {
    const rows: QueriedTxn[] = [txn({ currency: 'USD', type: 'income', amountCents: 100_000, occurredOn: '2026-07-01' })]
    const rates: FxRate[] = [{ base: 'USD', quote: 'NGN', rateCents: 161_200 }]
    const d = deps({
      queries: fakeQueries({ getTransactionsInRange: async () => rows, getFxRates: async () => rates }),
      readPlan: proPlan,
    })
    const res = await handleFx(req('http://localhost/api/insights/fx?quote=NGN&from=2026-07-01&to=2026-07-31'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.quote).toBe('NGN')
    expect(body.position.totalNetQuoteCents).toBe(161_200_000)
  })

  it('rejects a malformed quote currency with 400', async () => {
    const res = await handleFx(req('http://localhost/api/insights/fx?quote=NAIRA'), deps({ readPlan: proPlan }))
    expect(res.status).toBe(400)
  })

  it('402 upgrade_required for a free user (fx → requiredPlan pro; no query run)', async () => {
    const spy = vi.fn(async () => [] as QueriedTxn[])
    const d = deps({
      queries: fakeQueries({ getTransactionsInRange: spy }),
      readPlan: async () => 'free',
    })
    const res = await handleFx(req('http://localhost/api/insights/fx?quote=NGN'), d)
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body).toMatchObject({
      error: 'upgrade_required',
      feature: 'fx',
      currentPlan: 'free',
      requiredPlan: 'pro',
    })
    expect(spy).not.toHaveBeenCalled()
  })
})

describe('route: MixedCurrencyError → 422', () => {
  it('by-category with two currencies + no scoping throws → surfaced as 422', async () => {
    // Force a mixed-currency rollup: profile currency is blank so the engine
    // must infer, and the two expense currencies disagree → MixedCurrencyError.
    const rows: QueriedTxn[] = [
      txn({ categoryId: 'a', amountCents: 100_000, currency: 'NGN', occurredOn: '2026-07-01' }),
      txn({ categoryId: 'b', amountCents: 5_000, currency: 'USD', occurredOn: '2026-07-02' }),
    ]
    const d = deps({
      queries: fakeQueries({
        getTransactionsInRange: async () => rows,
        // Empty string → engine cannot filter to one currency → mixed set throws.
        getProfileCurrency: async () => '',
      }),
    })
    const res = await handleByCategory(req('http://localhost/api/insights/by-category?month=2026-07'), d)
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error).toBe('mixed_currency')
  })
})

describe('route: server error → 500 with no leak', () => {
  it('wraps a query throw in a generic 500', async () => {
    const SECRET = 'postgres://user:PASSWORD@db'
    const d = deps({
      queries: fakeQueries({
        getTransactionsInRange: async () => {
          throw new Error(`connection failed ${SECRET}`)
        },
      }),
    })
    const res = await handleSummary(req('http://localhost/api/insights/summary'), d)
    expect(res.status).toBe(500)
    const raw = JSON.stringify(await res.json())
    expect(raw).toContain('server_error')
    expect(raw).not.toContain(SECRET)
  })
})

describe('route: leaks', () => {
  // R-PRICE: leak detection is a Plus+ feature. Success case injects a Plus plan;
  // the free-user 402 gate has its own test.
  const plusPlan = async () => 'plus' as const

  it('detects a monthly subscription over the default look-back', async () => {
    const rows: QueriedTxn[] = [
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-04-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-05-05' }),
      txn({ counterparty: 'NETFLIX', amountCents: 440_000, occurredOn: '2026-06-05' }),
    ]
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: async () => rows }), readPlan: plusPlan })
    const res = await handleLeaks(req('http://localhost/api/insights/leaks'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.subscriptions).toHaveLength(1)
    expect(body.subscriptions[0].merchantKey).toBe('netflix')
    expect(body.monthlyByCurrency).toEqual([{ currency: 'NGN', monthlyCents: 440_000 }])
  })

  it('402 upgrade_required for a free user (leakDetection → requiredPlan plus; no query run)', async () => {
    const spy = vi.fn(async () => [] as QueriedTxn[])
    const d = deps({ queries: fakeQueries({ getTransactionsInRange: spy }), readPlan: async () => 'free' })
    const res = await handleLeaks(req('http://localhost/api/insights/leaks'), d)
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body).toMatchObject({
      error: 'upgrade_required',
      feature: 'leakDetection',
      currentPlan: 'free',
      requiredPlan: 'plus',
    })
    expect(spy).not.toHaveBeenCalled()
  })
})

// ===========================================================================
// 6. Goals routes (GET/POST/PATCH)
// ===========================================================================

const GOAL: GoalRow = {
  id: 'g-1',
  name: 'Laptop',
  targetCents: 1_000_000,
  savedCents: 250_000,
  targetDate: null,
  createdAt: '2026-07-01T00:00:00.000Z',
}

describe('route: goals GET', () => {
  it('returns goal progress', async () => {
    const d = deps({ queries: fakeQueries({ getGoals: async () => [GOAL] }) })
    const res = await handleGoalsGet(req('http://localhost/api/goals'), d)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.goals).toHaveLength(1)
    expect(body.goals[0]).toMatchObject({ id: 'g-1', remainingCents: 750_000, pct: 25, complete: false })
  })

  it('returns 401 when unauthenticated', async () => {
    const d = deps({ createClient: async () => anonClient() })
    const res = await handleGoalsGet(req('http://localhost/api/goals'), d)
    expect(res.status).toBe(401)
  })
})

describe('route: goals POST', () => {
  function jsonReq(body: unknown): Request {
    return new Request('http://localhost/api/goals', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }

  it('creates a goal, stamping the trusted userId', async () => {
    const createGoal = vi.fn<NonNullable<InsightsDeps['createGoal']>>(async () => GOAL)
    const d = deps({ createGoal })
    const res = await handleGoalsPost(jsonReq({ name: 'Laptop', targetCents: 1_000_000 }), d)
    expect(res.status).toBe(201)
    expect((await res.json()).goal.id).toBe('g-1')
    expect(createGoal).toHaveBeenCalledOnce()
    const args = createGoal.mock.calls[0]
    expect(args[1]).toBe('user-1') // trusted userId
    expect(args[2]).toMatchObject({ name: 'Laptop', targetCents: 1_000_000 })
  })

  it('rejects a non-positive targetCents with 400', async () => {
    const res = await handleGoalsPost(jsonReq({ name: 'x', targetCents: 0 }), deps())
    expect(res.status).toBe(400)
  })

  it('rejects a float targetCents (money must be integer minor units)', async () => {
    const res = await handleGoalsPost(jsonReq({ name: 'x', targetCents: 100.5 }), deps())
    expect(res.status).toBe(400)
  })

  it('rejects a missing name with 400', async () => {
    const res = await handleGoalsPost(jsonReq({ targetCents: 1000 }), deps())
    expect(res.status).toBe(400)
  })
})

describe('route: goals PATCH', () => {
  function patchReq(body: unknown): Request {
    return new Request('http://localhost/api/goals', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }

  it('updates a goal and returns it', async () => {
    const updateGoal = vi.fn<NonNullable<InsightsDeps['updateGoal']>>(async () => ({ ...GOAL, savedCents: 500_000 }))
    const d = deps({ updateGoal })
    const res = await handleGoalsPatch(patchReq({ id: 'g-1', savedCents: 500_000 }), d)
    expect(res.status).toBe(200)
    expect((await res.json()).goal.savedCents).toBe(500_000)
    expect(updateGoal.mock.calls[0][1]).toBe('g-1')
    expect(updateGoal.mock.calls[0][2]).toEqual({ savedCents: 500_000 })
  })

  it('returns 404 when the goal does not exist / is not owned', async () => {
    const d = deps({ updateGoal: vi.fn(async () => null) })
    const res = await handleGoalsPatch(patchReq({ id: 'nope', savedCents: 1 }), d)
    expect(res.status).toBe(404)
  })

  it('rejects a patch with no fields with 400', async () => {
    const res = await handleGoalsPatch(patchReq({ id: 'g-1' }), deps())
    expect(res.status).toBe(400)
  })

  it('rejects a missing id with 400', async () => {
    const res = await handleGoalsPatch(patchReq({ savedCents: 1 }), deps())
    expect(res.status).toBe(400)
  })
})
