/**
 * tests/demo-dataset.test.ts — the demo fixture, and the ledger built from it.
 *
 * The demo page is the one surface with no database behind it, so the fixture IS its data layer. A
 * fixture that throws takes the whole page down with a 500, and it does so in front of exactly the
 * audience the page exists for — which makes "does this build at all" worth asserting rather than
 * assuming.
 *
 * These also pin the two properties the page's credibility rests on: the ledger is DETERMINISTIC for
 * a given (home, today), and money never leaves integer minor units.
 */
import { describe, it, expect } from 'vitest'
import { buildDataset, DEMO_CATEGORIES, HISTORY_MONTHS, type DemoHome } from '@/lib/demo/dataset'
import {
  buildLedger,
  mergeCaptured,
  parseCaptured,
  parseHome,
  type DemoCapturedTxn,
} from '@/lib/demo/store'
import { demoState } from '@/lib/demo/service'

const TODAY = '2026-08-19'
const HOMES: DemoHome[] = ['IN', 'NG']

describe('buildDataset', () => {
  it.each(HOMES)('builds a complete ledger for %s without throwing', (home) => {
    const d = buildDataset(home, TODAY)
    expect(d.txns.length).toBeGreaterThan(200)
    expect(d.samples.length).toBeGreaterThan(3)
    expect(d.accounts).toHaveLength(2)
    expect(d.goals.length).toBeGreaterThan(0)
    expect(d.budgets.length).toBeGreaterThan(0)
  })

  it.each(HOMES)('is deterministic for %s — same inputs, same ledger', (home) => {
    const a = buildDataset(home, TODAY)
    const b = buildDataset(home, TODAY)
    expect(JSON.stringify(a.txns)).toBe(JSON.stringify(b.txns))
  })

  it('every amount is a positive integer in minor units', () => {
    for (const home of HOMES) {
      for (const t of buildDataset(home, TODAY).txns) {
        expect(Number.isInteger(t.amountCents)).toBe(true)
        expect(t.amountCents).toBeGreaterThan(0)
      }
    }
  })

  it('never invents a category id outside the seeded set', () => {
    const known = new Set(DEMO_CATEGORIES.map((c) => c.id))
    for (const home of HOMES) {
      for (const t of buildDataset(home, TODAY).txns) {
        if (t.categoryId !== null) expect(known.has(t.categoryId)).toBe(true)
      }
    }
  })

  it('stops at today, so the month-end projection has something left to project', () => {
    const d = buildDataset('IN', TODAY)
    const latest = d.txns[d.txns.length - 1].occurredOn
    expect(latest <= TODAY).toBe(true)
    // And it genuinely covers the full window rather than only the tail.
    expect(d.txns[0].occurredOn < '2026-01-01').toBe(true)
    expect(HISTORY_MONTHS).toBe(12)
  })

  it('spends in GBP and holds the second currency on the income side', () => {
    const d = buildDataset('IN', TODAY)
    const expenseCurrencies = new Set(
      d.txns.filter((t) => t.type === 'expense').map((t) => t.currency),
    )
    expect([...expenseCurrencies]).toEqual(['GBP'])
    /* The foreign-currency exposure is what the FX panel reads. If this set ever collapsed to GBP
       alone, the panel would silently become a converter with nothing to convert. */
    const incomeCurrencies = new Set(
      d.txns.filter((t) => t.type === 'income').map((t) => t.currency),
    )
    expect(incomeCurrencies.has('GBP')).toBe(true)
    expect(incomeCurrencies.has('INR')).toBe(true)
  })

  it('marks own-account movements as transfers so they leave income and expense alone', () => {
    const transfers = buildDataset('IN', TODAY).txns.filter((t) => t.isTransfer)
    expect(transfers.length).toBeGreaterThan(0)
    for (const t of transfers) expect(t.categoryId).toBeNull()
  })
})

describe('demo store', () => {
  it('parseHome defaults rather than throwing on junk', () => {
    expect(parseHome('NG')).toBe('NG')
    expect(parseHome('IN')).toBe('IN')
    expect(parseHome('../../etc/passwd')).toBe('IN')
    expect(parseHome(undefined)).toBe('IN')
  })

  it('parseCaptured drops malformed rows instead of failing the request', () => {
    const rows = parseCaptured([
      { id: 'ok', amountCents: 1240, currency: 'GBP', type: 'expense', occurredOn: TODAY, reviewStatus: 'auto' },
      { id: 'float', amountCents: 12.4, currency: 'GBP', type: 'expense', occurredOn: TODAY, reviewStatus: 'auto' },
      { id: 'negative', amountCents: -500, currency: 'GBP', type: 'expense', occurredOn: TODAY, reviewStatus: 'auto' },
      { id: 'bad-date', amountCents: 500, currency: 'GBP', type: 'expense', occurredOn: '19/08/2026', reviewStatus: 'auto' },
      { id: 'bad-currency', amountCents: 500, currency: 'pounds', type: 'expense', occurredOn: TODAY, reviewStatus: 'auto' },
      { id: 'bad-type', amountCents: 500, currency: 'GBP', type: 'refund', occurredOn: TODAY, reviewStatus: 'auto' },
      'not an object',
      null,
    ])
    expect(rows.map((r) => r.id)).toEqual(['ok'])
  })

  it('parseCaptured caps how much a client can post', () => {
    const many = Array.from({ length: 500 }, (_, i) => ({
      id: `r${i}`,
      amountCents: 100,
      currency: 'GBP',
      type: 'expense',
      occurredOn: TODAY,
      reviewStatus: 'auto',
    }))
    expect(parseCaptured(many).length).toBeLessThanOrEqual(60)
  })

  it('mergeCaptured refuses a repeat hash but never treats a null hash as one', () => {
    const row = (id: string, dedupHash: string | null): DemoCapturedTxn => ({
      id,
      amountCents: 465,
      currency: 'GBP',
      type: 'expense',
      categoryId: null,
      categoryName: null,
      isTransfer: false,
      occurredOn: TODAY,
      merchant: 'Greggs',
      counterparty: 'Greggs',
      confidence: 0.9,
      reviewStatus: 'auto',
      dedupHash,
      source: 'sms',
    })

    const withRef = mergeCaptured([row('a', 'hash-1')], [row('b', 'hash-1')])
    expect(withRef.kept).toHaveLength(0)
    expect(withRef.duplicatesDropped).toHaveLength(1)

    /* Two genuinely separate purchases with no bank reference. Merging these would hide money, which
       is exactly why the pipeline leaves a heuristic hash null in the first place. */
    const withoutRef = mergeCaptured([row('a', null)], [row('b', null)])
    expect(withoutRef.kept).toHaveLength(1)
    expect(withoutRef.duplicatesDropped).toHaveLength(0)
  })
})

describe('demoState', () => {
  it('computes the whole page from the real insight services, with no FX rate available', async () => {
    const ledger = buildLedger('IN', TODAY, [], [])
    const state = await demoState(ledger, TODAY, null)

    expect(state.summary.currency).toBe('GBP')
    expect(state.byCategory.rows.length).toBeGreaterThan(3)
    expect(state.trend).toHaveLength(HISTORY_MONTHS)
    expect(state.projection.projection.daysInMonth).toBe(31)
    expect(state.leaks.subscriptions.length).toBeGreaterThan(3)
    expect(state.ledger.length).toBeGreaterThan(5)

    /* No live rate → the page SAYS so. It must never substitute a plausible number, and it must not
       throw either: `fxPosition` refuses to convert a currency it has no rate for, and that refusal
       has to surface as a message rather than a 500. */
    expect(state.fx).toBeNull()
    expect(state.fxUnavailable).toBeTruthy()
  })

  it('converts into the home currency when a live rate is present', async () => {
    const rates = [{ base: 'GBP', quote: 'INR', rateCents: 12_951 }]
    const ledger = buildLedger('IN', TODAY, [], rates)
    const state = await demoState(ledger, TODAY, {
      rates,
      fetchedAt: '2026-08-19T10:00:00.000Z',
      source: 'test',
    })

    expect(state.fxUnavailable).toBeNull()
    expect(state.fx?.quote).toBe('INR')
    expect(state.fx?.rateCents).toBe(12_951)
    // The arithmetic, not a rounded display value.
    expect(state.fx?.spentThisMonthHomeCents).toBe(
      Math.round((state.summary.expenseCents * 12_951) / 100),
    )
    expect(state.fx?.position.byCurrency.map((c) => c.currency).sort()).toEqual(['GBP', 'INR'])
  })

  it('a captured row reaches the totals and is marked as new', async () => {
    const captured: DemoCapturedTxn[] = [
      {
        id: 'cap-1',
        amountCents: 1240,
        currency: 'GBP',
        type: 'expense',
        categoryId: 'cat-groceries',
        categoryName: 'Groceries',
        isTransfer: false,
        occurredOn: TODAY,
        merchant: 'Tesco Express',
        counterparty: 'Tesco Express',
        confidence: 0.95,
        reviewStatus: 'auto',
        dedupHash: 'h1',
        source: 'sms',
      },
    ]
    const before = await demoState(buildLedger('IN', TODAY, [], []), TODAY, null)
    const after = await demoState(buildLedger('IN', TODAY, captured, []), TODAY, null)

    expect(after.summary.expenseCents).toBe(before.summary.expenseCents + 1240)
    expect(after.txnCount).toBe(before.txnCount + 1)
    expect(after.ledger[0]).toMatchObject({ merchant: 'Tesco Express', justCaptured: true })
  })
})
