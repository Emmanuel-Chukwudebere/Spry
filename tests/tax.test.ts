import { describe, it, expect, vi } from 'vitest'
import {
  computeTaxOnChargeable,
  rentRelief,
  estimateTax,
  marginalRatePct,
} from '@/lib/tax/estimate'
import { getTaxRules, NG_TAX_RULES } from '@/lib/tax/rules'
import { estimateTaxForUser, deductionsSummary, UnsupportedCountryError } from '@/lib/tax/service'
import { handleTaxEstimate } from '@/lib/tax/http'

const R = NG_TAX_RULES

// helper: ₦ → kobo
const naira = (n: number) => n * 100

describe('getTaxRules', () => {
  it('returns NG rules for NG (any case)', () => {
    expect(getTaxRules('NG')).toBe(R)
    expect(getTaxRules('ng')).toBe(R)
  })
  it('returns null for unimplemented / empty', () => {
    expect(getTaxRules('US')).toBeNull()
    expect(getTaxRules(null)).toBeNull()
    expect(getTaxRules(undefined)).toBeNull()
  })
})

describe('computeTaxOnChargeable — band boundaries (integer kobo, floor)', () => {
  it('₦0 income → ₦0 tax', () => {
    expect(computeTaxOnChargeable(0, R).totalTaxCents).toBe(0)
  })
  it('exactly ₦800,000 → ₦0 (top of 0% band)', () => {
    expect(computeTaxOnChargeable(naira(800_000), R).totalTaxCents).toBe(0)
  })
  it('₦3,000,000 → ₦330,000 (0% on 800k + 15% on 2,200,000)', () => {
    // 15% of 2,200,000 = 330,000 → 33_000_000 kobo
    expect(computeTaxOnChargeable(naira(3_000_000), R).totalTaxCents).toBe(naira(330_000))
  })
  it('₦12,000,000 → ₦1,950,000 (330,000 + 18% on 9,000,000=1,620,000)', () => {
    expect(computeTaxOnChargeable(naira(12_000_000), R).totalTaxCents).toBe(naira(1_950_000))
  })
  it('₦25,000,000 → 330,000 + 1,620,000 + 21% on 13,000,000 (2,730,000) = ₦4,680,000', () => {
    expect(computeTaxOnChargeable(naira(25_000_000), R).totalTaxCents).toBe(naira(4_680_000))
  })
  it('₦50,000,000 → prev 4,680,000 + 23% on 25,000,000 (5,750,000) = ₦10,430,000', () => {
    expect(computeTaxOnChargeable(naira(50_000_000), R).totalTaxCents).toBe(naira(10_430_000))
  })
  it('₦60,000,000 → 10,430,000 + 25% on 10,000,000 (2,500,000) = ₦12,930,000; all bands present', () => {
    const res = computeTaxOnChargeable(naira(60_000_000), R)
    expect(res.totalTaxCents).toBe(naira(12_930_000))
    // 6 bands, but the 0% band contributes a perBand entry with 0 tax
    expect(res.perBand.length).toBe(6)
    expect(res.perBand[0]).toEqual({ ratePct: 0, taxedCents: naira(800_000), taxCents: 0 })
    expect(res.perBand[5]).toEqual({ ratePct: 25, taxedCents: naira(10_000_000), taxCents: naira(2_500_000) })
  })
  it('large income ₦500,000,000 — no precision loss (BigInt path)', () => {
    // top band slice = 500,000,000 - 50,000,000 = 450,000,000 @25% = 112,500,000
    // + 10,430,000 (up to 50m) = 122,930,000
    expect(computeTaxOnChargeable(naira(500_000_000), R).totalTaxCents).toBe(naira(122_930_000))
  })
})

describe('rentRelief', () => {
  it('20% of ₦1,000,000 = ₦200,000', () => {
    expect(rentRelief(naira(1_000_000), R)).toBe(naira(200_000))
  })
  it('caps at ₦500,000 for ₦5,000,000 rent', () => {
    expect(rentRelief(naira(5_000_000), R)).toBe(naira(500_000))
  })
  it('zero/negative rent → 0', () => {
    expect(rentRelief(0, R)).toBe(0)
    expect(rentRelief(-100, R)).toBe(0)
  })
})

describe('marginalRatePct', () => {
  it('₦800,000 → 0%, ₦3,000,000 → 15%, ₦60,000,000 → 25%', () => {
    expect(marginalRatePct(naira(800_000), R)).toBe(0)
    expect(marginalRatePct(naira(3_000_000), R)).toBe(15)
    expect(marginalRatePct(naira(60_000_000), R)).toBe(25)
  })
})

describe('estimateTax — end to end', () => {
  it('gross − deductions − rent relief → chargeable → tax', () => {
    // gross 5,000,000; deductibles 500,000; rent 1,000,000 → relief 200,000
    // chargeable = 5,000,000 - 500,000 - 200,000 = 4,300,000
    // tax = 15% on (3,000,000-800,000=2,200,000)=330,000 + 18% on (4,300,000-3,000,000=1,300,000)=234,000 = 564,000
    const e = estimateTax({
      grossIncomeCents: naira(5_000_000),
      deductibleExpensesCents: naira(500_000),
      annualRentCents: naira(1_000_000),
      rules: R,
    })
    expect(e.rentReliefCents).toBe(naira(200_000))
    expect(e.totalDeductionsCents).toBe(naira(700_000))
    expect(e.chargeableCents).toBe(naira(4_300_000))
    expect(e.totalTaxCents).toBe(naira(564_000))
    expect(e.currency).toBe('NGN')
    expect(e.disclaimer).toMatch(/estimate/i)
  })
  it('chargeable floored at 0 when deductions exceed gross', () => {
    const e = estimateTax({
      grossIncomeCents: naira(500_000),
      deductibleExpensesCents: naira(900_000),
      annualRentCents: 0,
      rules: R,
    })
    expect(e.chargeableCents).toBe(0)
    expect(e.totalTaxCents).toBe(0)
    expect(e.effectiveRatePct).toBe(0)
  })
})

describe('deductionsSummary', () => {
  const txns = [
    { id: 'a', amountCents: naira(100_000), currency: 'NGN', type: 'expense', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-03-01', merchant: null, counterparty: null, accountId: null },
    { id: 'b', amountCents: naira(50_000), currency: 'NGN', type: 'expense', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-03-02', merchant: null, counterparty: null, accountId: null },
    { id: 'x', amountCents: naira(999_000), currency: 'NGN', type: 'expense', categoryId: null, categoryName: null, isTransfer: true, occurredOn: '2026-03-03', merchant: null, counterparty: null, accountId: null }, // transfer, excluded
    { id: 'i', amountCents: naira(999_000), currency: 'NGN', type: 'income', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-03-04', merchant: null, counterparty: null, accountId: null }, // income, excluded
  ] as const
  it('sums only deductible expenses; ₦ saved = deductions × marginal rate', () => {
    const d = deductionsSummary(txns as never, new Set(['a', 'b', 'x', 'i']), naira(10_000_000), R)
    // deductible expenses a+b = 150,000; transfer x + income i excluded
    expect(d.totalDeductibleCents).toBe(naira(150_000))
    // marginal at ₦10,000,000 chargeable = 18%; saved = floor(150,000_naira_kobo *18/100)
    expect(d.marginalRatePct).toBe(18)
    expect(d.savedCents).toBe(Math.floor((naira(150_000) * 18) / 100))
  })
  it('ignores non-deductible expenses', () => {
    const d = deductionsSummary(txns as never, new Set(['a']), naira(3_000_000), R)
    expect(d.totalDeductibleCents).toBe(naira(100_000))
  })
})

describe('estimateTaxForUser — service wiring (fakes, no DB)', () => {
  const txns = [
    { id: 'inc1', amountCents: naira(4_000_000), currency: 'NGN', type: 'income', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-06-01', merchant: null, counterparty: null, accountId: null },
    { id: 'inc2', amountCents: naira(1_000_000), currency: 'NGN', type: 'income', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-06-02', merchant: null, counterparty: null, accountId: null },
    { id: 'ded1', amountCents: naira(300_000), currency: 'NGN', type: 'expense', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-06-03', merchant: null, counterparty: null, accountId: null },
    { id: 'xfer', amountCents: naira(500_000), currency: 'NGN', type: 'income', categoryId: null, categoryName: null, isTransfer: true, occurredOn: '2026-06-04', merchant: null, counterparty: null, accountId: null }, // excluded
  ]
  it('aggregates income (excludes transfers), applies deductibles, returns estimate', async () => {
    const deps = {
      getTransactionsInRange: vi.fn(async () => txns as never),
      getProfileCountry: vi.fn(async () => 'NG'),
    }
    const res = await estimateTaxForUser({} as never, { year: 2026, deductibleIds: new Set(['ded1']) }, deps)
    // gross = 4,000,000 + 1,000,000 = 5,000,000 (xfer excluded); deductible = 300,000; rent 0
    // chargeable = 4,700,000 → 330,000 + 18%*(1,700,000)=306,000 = 636,000
    expect(res.grossIncomeCents).toBe(naira(5_000_000))
    expect(res.chargeableCents).toBe(naira(4_700_000))
    expect(res.totalTaxCents).toBe(naira(636_000))
    expect(res.year).toBe(2026)
    expect(res.deductions.totalDeductibleCents).toBe(naira(300_000))
    // queried the right window
    expect(deps.getTransactionsInRange).toHaveBeenCalledWith({}, { from: '2026-01-01', to: '2026-12-31' })
  })
  it('unsupported country → UnsupportedCountryError', async () => {
    const deps = {
      getTransactionsInRange: vi.fn(async () => [] as never),
      getProfileCountry: vi.fn(async () => 'US'),
    }
    await expect(
      estimateTaxForUser({} as never, { year: 2026, deductibleIds: new Set() }, deps),
    ).rejects.toBeInstanceOf(UnsupportedCountryError)
  })
})

describe('handleTaxEstimate — route (fakes)', () => {
  const authed = (userId: string | null) => ({
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
    from: () => ({}),
  })
  // R-PRICE: tax is a paid feature (Plus+). The route reads the plan and returns
  // 402 for free BEFORE doing any work. Success/400/422/500 cases inject a paid
  // plan via the readPlan seam so they exercise the tax logic as before; the
  // free-user 402 gate has its own test.
  const paid = async () => 'plus' as const

  it('401 when unauthenticated', async () => {
    const res = await handleTaxEstimate(new Request('http://x/api/tax/estimate'), {
      createClient: async () => authed(null) as never,
      readPlan: paid,
    })
    expect(res.status).toBe(401)
  })
  it('402 upgrade_required for a free user (before parsing/estimating)', async () => {
    const estimate = vi.fn()
    const res = await handleTaxEstimate(new Request('http://x/api/tax/estimate?year=abc'), {
      createClient: async () => authed('u1') as never,
      readPlan: async () => 'free',
      estimate: estimate as never,
      getDeductibleTxnIds: vi.fn(async () => new Set<string>()),
    })
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body).toMatchObject({
      error: 'upgrade_required',
      feature: 'tax',
      currentPlan: 'free',
      requiredPlan: 'plus',
    })
    // gate short-circuits before validation/estimation
    expect(estimate).not.toHaveBeenCalled()
  })
  it('400 on invalid year', async () => {
    const res = await handleTaxEstimate(new Request('http://x/api/tax/estimate?year=abc'), {
      createClient: async () => authed('u1') as never,
      readPlan: paid,
      estimate: vi.fn(),
      getDeductibleTxnIds: vi.fn(async () => new Set<string>()),
    })
    expect(res.status).toBe(400)
  })
  it('200 with estimate on success (defaults to prior year)', async () => {
    const estimate = vi.fn(async () => ({ year: 2025, grossIncomeCents: 0, totalTaxCents: 0, currency: 'NGN' }))
    const res = await handleTaxEstimate(new Request('http://x/api/tax/estimate'), {
      createClient: async () => authed('u1') as never,
      readPlan: paid,
      getDeductibleTxnIds: vi.fn(async () => new Set<string>()),
      estimate: estimate as never,
      now: () => new Date('2026-05-01T00:00:00Z'),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.year).toBe(2025) // prior year default
  })
  it('422 on unsupported country', async () => {
    const estimate = vi.fn(async () => { throw new UnsupportedCountryError('US') })
    const res = await handleTaxEstimate(new Request('http://x/api/tax/estimate'), {
      createClient: async () => authed('u1') as never,
      readPlan: paid,
      getDeductibleTxnIds: vi.fn(async () => new Set<string>()),
      estimate: estimate as never,
    })
    expect(res.status).toBe(422)
  })
  it('500 without leaking error text', async () => {
    const estimate = vi.fn(async () => { throw new Error('SECRET_DB_DETAIL') })
    const res = await handleTaxEstimate(new Request('http://x/api/tax/estimate'), {
      createClient: async () => authed('u1') as never,
      readPlan: paid,
      getDeductibleTxnIds: vi.fn(async () => new Set<string>()),
      estimate: estimate as never,
    })
    expect(res.status).toBe(500)
    const text = await res.text()
    expect(text).not.toContain('SECRET_DB_DETAIL')
  })
})
