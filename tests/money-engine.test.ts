/**
 * tests/money-engine.test.ts
 *
 * Unit tests for lib/money/engine.ts — the DETERMINISTIC MONEY ENGINE.
 *
 * Correctness is paramount: money is integer minor units (kobo/cents) and we
 * assert EXACT integer equality (toBe), never toBeCloseTo. The only floats in
 * the engine are display percentages (pct/pctUsed), which are exact at 1dp.
 *
 * Coverage:
 *   - rollupByCategory: expense-only, transfers/income excluded, pct sums 100,
 *     deterministic ordering (spentCents desc, then name asc, nulls last).
 *   - budgetStatus: under / exactly-at / over, transfers + wrong-month excluded.
 *   - projectMonthEnd: mid-month run-rate, documented rounding, day-1 and
 *     day-0 no divide-by-zero, last day == spentSoFar, transfers excluded.
 *   - convertCents: required $50 case, half-away-from-zero rounding, $10M with
 *     NO precision loss, product-overflow-but-representable (why BigInt exists),
 *     symmetric negatives, invalid-rate guards.
 *   - periodTotals: transfers excluded, exact income/expense/net, mixed-currency
 *     throws MixedCurrencyError, opts.currency filters.
 *   - fxPosition: groups by currency, converts each net to quote, sums exact,
 *     multi-currency, missing rate throws.
 */

import { describe, it, expect } from 'vitest'
import {
  rollupByCategory,
  budgetStatus,
  projectMonthEnd,
  convertCents,
  fxPosition,
  periodTotals,
  MixedCurrencyError,
  type EngineTxn,
  type Budget,
  type FxRate,
} from '@/lib/money'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build an EngineTxn with sane NGN defaults; override any field. */
function txn(over: Partial<EngineTxn> = {}): EngineTxn {
  return {
    amountCents: 0,
    currency: 'NGN',
    type: 'expense',
    categoryId: null,
    categoryName: null,
    isTransfer: false,
    occurredOn: '2026-06-15',
    ...over,
  }
}

// ---------------------------------------------------------------------------
// 1. rollupByCategory
// ---------------------------------------------------------------------------

describe('rollupByCategory', () => {
  it('sums expense by category, excludes transfers and income, pct sums to 100', () => {
    const txns: EngineTxn[] = [
      // Food: 4000 + 3000 = 7000 across 2 txns
      txn({ categoryId: 'food', categoryName: 'Food', amountCents: 4000 }),
      txn({ categoryId: 'food', categoryName: 'Food', amountCents: 3000 }),
      // Transport: 3000
      txn({ categoryId: 'transport', categoryName: 'Transport', amountCents: 3000 }),
      // Transfer — MUST be excluded even though it is an expense in a category
      txn({ categoryId: 'food', categoryName: 'Food', amountCents: 9999, isTransfer: true }),
      // Income — MUST be excluded
      txn({ categoryId: 'food', categoryName: 'Food', amountCents: 8000, type: 'income' }),
    ]

    const rows = rollupByCategory(txns)

    expect(rows).toHaveLength(2)

    // Order: spentCents desc → Food (7000) before Transport (3000)
    expect(rows[0].categoryId).toBe('food')
    expect(rows[0].spentCents).toBe(7000)
    expect(rows[0].count).toBe(2)

    expect(rows[1].categoryId).toBe('transport')
    expect(rows[1].spentCents).toBe(3000)
    expect(rows[1].count).toBe(1)

    // Total expense = 10000. Transfer (9999) and income (8000) excluded.
    // pct exact at 1dp: 70.0 + 30.0 = 100.0
    expect(rows[0].pct).toBe(70)
    expect(rows[1].pct).toBe(30)
    expect(rows[0].pct + rows[1].pct).toBe(100)
  })

  it('pct rounds to 1dp and still sums ~100', () => {
    // 6667 + 3333 = 10000 → 66.7 + 33.3 = 100.0 exactly (1dp)
    const txns: EngineTxn[] = [
      txn({ categoryId: 'a', categoryName: 'A', amountCents: 6667 }),
      txn({ categoryId: 'b', categoryName: 'B', amountCents: 3333 }),
    ]
    const rows = rollupByCategory(txns)
    expect(rows[0].pct).toBe(66.7)
    expect(rows[1].pct).toBe(33.3)
    expect(rows[0].pct + rows[1].pct).toBeCloseTo(100, 10)
  })

  it('ties on spentCents break by categoryName ascending', () => {
    const txns: EngineTxn[] = [
      txn({ categoryId: 'z', categoryName: 'Banana', amountCents: 1000 }),
      txn({ categoryId: 'y', categoryName: 'Apple', amountCents: 1000 }),
    ]
    const rows = rollupByCategory(txns)
    expect(rows.map((r) => r.categoryName)).toEqual(['Apple', 'Banana'])
    expect(rows[0].pct).toBe(50)
    expect(rows[1].pct).toBe(50)
  })

  it('orders null category names LAST on a spentCents tie', () => {
    const txns: EngineTxn[] = [
      txn({ categoryId: null, categoryName: null, amountCents: 1000 }),
      txn({ categoryId: 'named', categoryName: 'Named', amountCents: 1000 }),
    ]
    const rows = rollupByCategory(txns)
    expect(rows[0].categoryName).toBe('Named')
    expect(rows[1].categoryName).toBe(null)
  })

  it('returns empty for no expenses', () => {
    expect(rollupByCategory([txn({ type: 'income', amountCents: 5000 })])).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// 2. budgetStatus
// ---------------------------------------------------------------------------

describe('budgetStatus', () => {
  const MONTH = '2026-06'
  const budgets: Budget[] = [
    { categoryId: 'food', monthYYYYMM: MONTH, limitCents: 10000 }, // under
    { categoryId: 'rent', monthYYYYMM: MONTH, limitCents: 5000 }, // exactly at
    { categoryId: 'fun', monthYYYYMM: MONTH, limitCents: 2000 }, // over
    { categoryId: 'food', monthYYYYMM: '2026-05', limitCents: 99999 }, // wrong month → filtered
  ]
  const txns: EngineTxn[] = [
    // Food: 4000 + 3000 = 7000 (under 10000)
    txn({ categoryId: 'food', amountCents: 4000, occurredOn: '2026-06-02' }),
    txn({ categoryId: 'food', amountCents: 3000, occurredOn: '2026-06-20' }),
    // Rent: exactly 5000
    txn({ categoryId: 'rent', amountCents: 5000, occurredOn: '2026-06-01' }),
    // Fun: 3000 (over 2000)
    txn({ categoryId: 'fun', amountCents: 3000, occurredOn: '2026-06-10' }),
    // Transfer in food — MUST be excluded
    txn({ categoryId: 'food', amountCents: 9999, isTransfer: true, occurredOn: '2026-06-05' }),
    // Income in food — MUST be excluded
    txn({ categoryId: 'food', amountCents: 8000, type: 'income', occurredOn: '2026-06-05' }),
    // Food expense in a DIFFERENT month — MUST be excluded
    txn({ categoryId: 'food', amountCents: 8000, occurredOn: '2026-05-31' }),
  ]

  it('returns one status per budget in the target month (wrong-month filtered)', () => {
    const rows = budgetStatus(budgets, txns, MONTH)
    expect(rows.map((r) => r.categoryId)).toEqual(['food', 'rent', 'fun'])
  })

  it('UNDER budget: remaining positive, over=false, pctUsed exact', () => {
    const food = budgetStatus(budgets, txns, MONTH)[0]
    expect(food.spentCents).toBe(7000) // transfer + income + wrong-month all excluded
    expect(food.limitCents).toBe(10000)
    expect(food.remainingCents).toBe(3000)
    expect(food.over).toBe(false)
    expect(food.pctUsed).toBe(70)
  })

  it('EXACTLY AT budget: remaining 0, over=false, pctUsed=100', () => {
    const rent = budgetStatus(budgets, txns, MONTH)[1]
    expect(rent.spentCents).toBe(5000)
    expect(rent.remainingCents).toBe(0)
    expect(rent.over).toBe(false)
    expect(rent.pctUsed).toBe(100)
  })

  it('OVER budget: remaining NEGATIVE, over=true, pctUsed>100', () => {
    const fun = budgetStatus(budgets, txns, MONTH)[2]
    expect(fun.spentCents).toBe(3000)
    expect(fun.remainingCents).toBe(-1000)
    expect(fun.over).toBe(true)
    expect(fun.pctUsed).toBe(150)
  })
})

// ---------------------------------------------------------------------------
// 3. projectMonthEnd
// ---------------------------------------------------------------------------

describe('projectMonthEnd', () => {
  it('mid-month run-rate is exact (spentSoFar/daysElapsed*daysInMonth)', () => {
    const txns: EngineTxn[] = [
      txn({ amountCents: 40000, occurredOn: '2026-06-03' }),
      txn({ amountCents: 60000, occurredOn: '2026-06-08' }), // total 100000 by day 10
      // after as-of date → excluded
      txn({ amountCents: 55555, occurredOn: '2026-06-15' }),
      // transfer → excluded
      txn({ amountCents: 99999, isTransfer: true, occurredOn: '2026-06-05' }),
    ]
    const p = projectMonthEnd(txns, '2026-06', '2026-06-10')
    expect(p.daysInMonth).toBe(30)
    expect(p.daysElapsed).toBe(10)
    expect(p.spentSoFarCents).toBe(100000) // future + transfer excluded
    expect(p.dailyRateCents).toBe(10000) // 100000 / 10
    expect(p.projectedTotalCents).toBe(300000) // 100000 / 10 * 30
  })

  it('applies documented half-away-from-zero rounding to rate and total', () => {
    // spent 10000 over 7 days in a 31-day month.
    // dailyRate = round(10000/7) = round(1428.571..) = 1429
    // projected = round(10000*31/7) = round(44285.71..) = 44286
    const txns: EngineTxn[] = [txn({ amountCents: 10000, occurredOn: '2026-07-01' })]
    const p = projectMonthEnd(txns, '2026-07', '2026-07-07')
    expect(p.daysInMonth).toBe(31)
    expect(p.daysElapsed).toBe(7)
    expect(p.spentSoFarCents).toBe(10000)
    expect(p.dailyRateCents).toBe(1429)
    expect(p.projectedTotalCents).toBe(44286)
  })

  it('DAY 1: no divide-by-zero, projects from a single elapsed day', () => {
    const txns: EngineTxn[] = [txn({ amountCents: 5000, occurredOn: '2026-06-01' })]
    const p = projectMonthEnd(txns, '2026-06', '2026-06-01')
    expect(p.daysElapsed).toBe(1)
    expect(p.spentSoFarCents).toBe(5000)
    expect(p.dailyRateCents).toBe(5000)
    expect(p.projectedTotalCents).toBe(150000) // 5000 * 30 / 1
  })

  it('as-of BEFORE the month: daysElapsed 0, no divide-by-zero, projected == spentSoFar (0)', () => {
    const txns: EngineTxn[] = [txn({ amountCents: 5000, occurredOn: '2026-06-05' })]
    const p = projectMonthEnd(txns, '2026-06', '2026-05-31')
    expect(p.daysElapsed).toBe(0)
    expect(p.spentSoFarCents).toBe(0) // June txn is after as-of date
    expect(p.dailyRateCents).toBe(0)
    expect(p.projectedTotalCents).toBe(0)
  })

  it('LAST day: projectedTotal == spentSoFar exactly (nothing left to extrapolate)', () => {
    const txns: EngineTxn[] = [
      txn({ amountCents: 12345, occurredOn: '2026-06-05' }),
      txn({ amountCents: 6789, occurredOn: '2026-06-28' }),
    ]
    const p = projectMonthEnd(txns, '2026-06', '2026-06-30')
    expect(p.daysElapsed).toBe(30)
    expect(p.daysInMonth).toBe(30)
    expect(p.spentSoFarCents).toBe(19134)
    expect(p.projectedTotalCents).toBe(19134) // == spentSoFar
  })

  it('as-of AFTER the month clamps to daysInMonth → projectedTotal == spentSoFar', () => {
    const txns: EngineTxn[] = [txn({ amountCents: 8000, occurredOn: '2026-06-10' })]
    const p = projectMonthEnd(txns, '2026-06', '2026-07-15')
    expect(p.daysElapsed).toBe(30)
    expect(p.spentSoFarCents).toBe(8000)
    expect(p.projectedTotalCents).toBe(8000)
  })
})

// ---------------------------------------------------------------------------
// 4. convertCents
// ---------------------------------------------------------------------------

describe('convertCents', () => {
  const usdToNgn: FxRate = { base: 'USD', quote: 'NGN', rateCents: 161200 }

  it('$50.00 (5000 cents) @ ₦1612.00 → EXACTLY 8_060_000 kobo', () => {
    expect(convertCents(5000, usdToNgn)).toBe(8_060_000)
  })

  it('rounds half away from zero (not banker\'s rounding)', () => {
    // 1 * 150 / 100 = 1.5 → 2 ; 3 * 150 / 100 = 4.5 → 5 (banker's would give 4)
    expect(convertCents(1, { base: 'X', quote: 'Y', rateCents: 150 })).toBe(2)
    expect(convertCents(3, { base: 'X', quote: 'Y', rateCents: 150 })).toBe(5)
  })

  it('negatives (refunds) round symmetrically', () => {
    expect(convertCents(-1, { base: 'X', quote: 'Y', rateCents: 150 })).toBe(-2)
    expect(convertCents(-3, { base: 'X', quote: 'Y', rateCents: 150 })).toBe(-5)
    expect(convertCents(-5000, usdToNgn)).toBe(-8_060_000)
  })

  it('$10,000,000 (1e9 cents) @ ₦1612 → NO precision loss', () => {
    // 1_000_000_000 * 161200 / 100 = 1_612_000_000_000 kobo, exact.
    expect(convertCents(1_000_000_000, usdToNgn)).toBe(1_612_000_000_000)
  })

  it('product overflows 2^53 but result stays exact — THIS is why BigInt is used', () => {
    // amount * rate = 5519824854096 * 161237 = 890,000,000,000_00 - 1232 → exceeds Number.MAX_SAFE_INTEGER
    // as an intermediate product, so a naive `amount * rate / 100` would give
    // 8899999999998767 (WRONG). BigInt gives the exact 8899999999998768.
    const result = convertCents(5519824854096, { base: 'USD', quote: 'NGN', rateCents: 161237 })
    expect(result).toBe(8899999999998768)
    // Guard: the naive float path really does diverge here.
    expect(Math.round((5519824854096 * 161237) / 100)).toBe(8899999999998767)
    expect(result).not.toBe(Math.round((5519824854096 * 161237) / 100))
  })

  it('rate identity (rateCents 100) is a no-op conversion', () => {
    expect(convertCents(300000, { base: 'NGN', quote: 'NGN', rateCents: 100 })).toBe(300000)
  })

  it('throws on negative rateCents', () => {
    expect(() => convertCents(5000, { base: 'USD', quote: 'NGN', rateCents: -1 })).toThrow()
  })

  it('throws on non-integer rateCents', () => {
    expect(() => convertCents(5000, { base: 'USD', quote: 'NGN', rateCents: 161200.5 })).toThrow()
  })

  it('throws on non-integer amountCents', () => {
    expect(() => convertCents(50.5, usdToNgn)).toThrow()
  })
})

// ---------------------------------------------------------------------------
// 5. periodTotals
// ---------------------------------------------------------------------------

describe('periodTotals', () => {
  it('excludes transfers; income/expense/net are exact', () => {
    const txns: EngineTxn[] = [
      txn({ type: 'income', amountCents: 100000, occurredOn: '2026-06-05' }),
      txn({ type: 'expense', amountCents: 30000, occurredOn: '2026-06-10' }),
      txn({ type: 'expense', amountCents: 20000, occurredOn: '2026-06-20' }),
      // transfers (both legs) — MUST be excluded from both sides
      txn({ type: 'income', amountCents: 77777, isTransfer: true, occurredOn: '2026-06-06' }),
      txn({ type: 'expense', amountCents: 77777, isTransfer: true, occurredOn: '2026-06-06' }),
    ]
    const t = periodTotals(txns)
    expect(t.incomeCents).toBe(100000)
    expect(t.expenseCents).toBe(50000)
    expect(t.netCents).toBe(50000)
  })

  it('respects an inclusive [from, to] window', () => {
    const txns: EngineTxn[] = [
      txn({ type: 'expense', amountCents: 1000, occurredOn: '2026-06-01' }),
      txn({ type: 'expense', amountCents: 2000, occurredOn: '2026-06-15' }),
      txn({ type: 'expense', amountCents: 4000, occurredOn: '2026-06-30' }),
    ]
    const t = periodTotals(txns, { from: '2026-06-15', to: '2026-06-30' })
    expect(t.expenseCents).toBe(6000) // 2000 + 4000, first excluded
  })

  it('throws MixedCurrencyError when contributing txns span >1 currency without opts.currency', () => {
    const txns: EngineTxn[] = [
      txn({ type: 'income', amountCents: 100000, currency: 'USD' }),
      txn({ type: 'income', amountCents: 500000, currency: 'NGN' }),
    ]
    expect(() => periodTotals(txns)).toThrow(MixedCurrencyError)
  })

  it('opts.currency filters a mixed-currency ledger to a single currency', () => {
    const txns: EngineTxn[] = [
      txn({ type: 'income', amountCents: 100000, currency: 'USD' }),
      txn({ type: 'expense', amountCents: 30000, currency: 'USD' }),
      txn({ type: 'income', amountCents: 500000, currency: 'NGN' }),
    ]
    const t = periodTotals(txns, { currency: 'USD' })
    expect(t.incomeCents).toBe(100000)
    expect(t.expenseCents).toBe(30000)
    expect(t.netCents).toBe(70000)
  })

  it('empty ledger yields zeroes (no currency conflict)', () => {
    expect(periodTotals([])).toEqual({ incomeCents: 0, expenseCents: 0, netCents: 0 })
  })
})

// ---------------------------------------------------------------------------
// 6. fxPosition
// ---------------------------------------------------------------------------

describe('fxPosition', () => {
  it('groups by original currency, converts each net to quote, sums exact', () => {
    const txns: EngineTxn[] = [
      // USD net = 100000 - 30000 = 70000 cents
      txn({ type: 'income', amountCents: 100000, currency: 'USD' }),
      txn({ type: 'expense', amountCents: 30000, currency: 'USD' }),
      // NGN net = 500000 - 200000 = 300000 kobo (identity conversion)
      txn({ type: 'income', amountCents: 500000, currency: 'NGN' }),
      txn({ type: 'expense', amountCents: 200000, currency: 'NGN' }),
      // transfer — excluded from both currencies
      txn({ type: 'expense', amountCents: 99999, currency: 'USD', isTransfer: true }),
    ]
    const rates: FxRate[] = [{ base: 'USD', quote: 'NGN', rateCents: 161200 }]
    const pos = fxPosition(txns, { quote: 'NGN', rates })

    expect(pos.quote).toBe('NGN')
    // byCurrency sorted alphabetically: NGN, then USD
    expect(pos.byCurrency.map((e) => e.currency)).toEqual(['NGN', 'USD'])

    const ngn = pos.byCurrency[0]
    expect(ngn.incomeCents).toBe(500000)
    expect(ngn.expenseCents).toBe(200000)
    expect(ngn.netCents).toBe(300000)
    expect(ngn.netQuoteCents).toBe(300000) // identity
    expect(ngn.count).toBe(2)

    const usd = pos.byCurrency[1]
    expect(usd.incomeCents).toBe(100000)
    expect(usd.expenseCents).toBe(30000)
    expect(usd.netCents).toBe(70000)
    // 70000 * 161200 / 100 = 112,840,000 kobo
    expect(usd.netQuoteCents).toBe(112_840_000)
    expect(usd.count).toBe(2) // transfer excluded

    // total = 300000 + 112,840,000
    expect(pos.totalNetQuoteCents).toBe(113_140_000)
  })

  it('handles a single currency equal to the quote (all identity)', () => {
    const txns: EngineTxn[] = [
      txn({ type: 'income', amountCents: 800000, currency: 'NGN' }),
      txn({ type: 'expense', amountCents: 300000, currency: 'NGN' }),
    ]
    const pos = fxPosition(txns, { quote: 'NGN', rates: [] })
    expect(pos.totalNetQuoteCents).toBe(500000)
    expect(pos.byCurrency).toHaveLength(1)
    expect(pos.byCurrency[0].netQuoteCents).toBe(500000)
  })

  it('throws when a currency has no rate to the quote (never silently drops money)', () => {
    const txns: EngineTxn[] = [
      txn({ type: 'income', amountCents: 100000, currency: 'EUR' }),
    ]
    expect(() => fxPosition(txns, { quote: 'NGN', rates: [] })).toThrow()
  })
})
