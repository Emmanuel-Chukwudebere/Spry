import { describe, it, expect, vi } from 'vitest'
import {
  ENTITLEMENTS,
  can,
  limitFor,
  normalizePlan,
  lowestPlanWithFeature,
  lowestPlanRaisingLimit,
  type Plan,
} from '@/lib/billing/entitlements'
import {
  currencyForCountry,
  getPricing,
  PRICING,
} from '@/lib/billing/pricing'
import { requireFeature } from '@/lib/billing/gate'
import { checkRateLimit, type RateLimitDeps } from '@/lib/ingest/ratelimit'
import { mapChargeToPlan } from '@/app/api/billing/webhook/route'

// ===========================================================================
// Entitlement matrix
// ===========================================================================

describe('entitlements — the LOCKED matrix (PRD §12.1)', () => {
  it('free: paid features all off; documented free limits', () => {
    expect(can('free', 'tax')).toBe(false)
    expect(can('free', 'fx')).toBe(false)
    expect(can('free', 'leakDetection')).toBe(false)
    expect(can('free', 'projections')).toBe(false)
    expect(can('free', 'export')).toBe(false)
    expect(can('free', 'bulkUpload')).toBe(false)
    expect(can('free', 'autoCapture')).toBe(false)
    expect(limitFor('free', 'aiParsesPerMonth')).toBe(30)
    expect(limitFor('free', 'chatPerDay')).toBe(5)
    expect(limitFor('free', 'historyDays')).toBe(90)
    expect(limitFor('free', 'maxBudgets')).toBe(1)
    expect(limitFor('free', 'maxGoals')).toBe(1)
    expect(limitFor('free', 'maxAccounts')).toBe(2)
  })

  it('plus: tax + leak + projections + export ON; fx/bulk/autoCapture OFF; unlimited history', () => {
    expect(can('plus', 'tax')).toBe(true)
    expect(can('plus', 'leakDetection')).toBe(true)
    expect(can('plus', 'projections')).toBe(true)
    expect(can('plus', 'export')).toBe(true)
    expect(can('plus', 'fx')).toBe(false)
    expect(can('plus', 'bulkUpload')).toBe(false)
    expect(can('plus', 'autoCapture')).toBe(false)
    expect(limitFor('plus', 'historyDays')).toBeNull()
    expect(limitFor('plus', 'maxBudgets')).toBeNull()
  })

  it('pro: adds fx + bulkUpload; unlimited AI + chat; autoCapture still off', () => {
    expect(can('pro', 'fx')).toBe(true)
    expect(can('pro', 'bulkUpload')).toBe(true)
    expect(can('pro', 'autoCapture')).toBe(false)
    expect(limitFor('pro', 'aiParsesPerMonth')).toBeNull()
    expect(limitFor('pro', 'chatPerDay')).toBeNull()
  })

  it('premium: autoCapture ON and everything else true', () => {
    expect(can('premium', 'autoCapture')).toBe(true)
    for (const f of Object.keys(ENTITLEMENTS.premium.features) as (keyof typeof ENTITLEMENTS.premium.features)[]) {
      expect(can('premium', f)).toBe(true)
    }
  })

  it('normalizePlan: legacy "paid" → "plus"; unknown/absent → "free"', () => {
    expect(normalizePlan('paid')).toBe('plus')
    expect(normalizePlan('free')).toBe('free')
    expect(normalizePlan('plus')).toBe('plus')
    expect(normalizePlan('pro')).toBe('pro')
    expect(normalizePlan('premium')).toBe('premium')
    expect(normalizePlan('bogus')).toBe('free')
    expect(normalizePlan(null)).toBe('free')
    expect(normalizePlan(undefined)).toBe('free')
  })

  it('lowestPlanWithFeature returns the cheapest tier unlocking a feature', () => {
    expect(lowestPlanWithFeature('tax')).toBe('plus')
    expect(lowestPlanWithFeature('leakDetection')).toBe('plus')
    expect(lowestPlanWithFeature('fx')).toBe('pro')
    expect(lowestPlanWithFeature('autoCapture')).toBe('premium')
  })

  it('lowestPlanRaisingLimit: free ai-parse cap → plus; unlimited → undefined', () => {
    expect(lowestPlanRaisingLimit('free', 'aiParsesPerMonth')).toBe('plus')
    expect(lowestPlanRaisingLimit('free', 'chatPerDay')).toBe('plus')
    // pro is already unlimited → no higher tier lifts it
    expect(lowestPlanRaisingLimit('pro', 'aiParsesPerMonth')).toBeUndefined()
  })
})

// ===========================================================================
// Pricing — geo-currency anchors
// ===========================================================================

describe('pricing — geo-currency (fixed anchors, minor units)', () => {
  it('currencyForCountry: NG → NGN; else / absent → USD', () => {
    expect(currencyForCountry('NG')).toBe('NGN')
    expect(currencyForCountry('ng')).toBe('NGN')
    expect(currencyForCountry('US')).toBe('USD')
    expect(currencyForCountry('GB')).toBe('USD')
    expect(currencyForCountry(null)).toBe('USD')
    expect(currencyForCountry(undefined)).toBe('USD')
  })

  it('getPricing("NG") → NGN kobo anchors (Free 0, Plus 50000, Pro 150000, Premium 300000)', () => {
    const p = getPricing('NG')
    expect(p.currency).toBe('NGN')
    const byPlan = Object.fromEntries(p.tiers.map((t) => [t.plan, t.monthly]))
    expect(byPlan).toEqual({ free: 0, plus: 50_000, pro: 150_000, premium: 300_000 })
  })

  it('getPricing("US") → USD cents anchors (Free 0, Plus 299, Pro 599, Premium 999)', () => {
    const p = getPricing('US')
    expect(p.currency).toBe('USD')
    const byPlan = Object.fromEntries(p.tiers.map((t) => [t.plan, t.monthly]))
    expect(byPlan).toEqual({ free: 0, plus: 299, pro: 599, premium: 999 })
  })

  it('annual = 10× monthly for every tier + currency (2 months free)', () => {
    for (const currency of ['NGN', 'USD'] as const) {
      for (const plan of Object.keys(PRICING[currency]) as Plan[]) {
        const { monthly, annual } = PRICING[currency][plan]
        expect(annual).toBe(monthly * 10)
      }
    }
  })

  it('getPricing(null) defaults to USD and echoes country null', () => {
    const p = getPricing(null)
    expect(p.currency).toBe('USD')
    expect(p.country).toBeNull()
  })
})

// ===========================================================================
// Feature gate
// ===========================================================================

describe('requireFeature', () => {
  it('free + tax → not ok, requiredPlan plus', () => {
    const r = requireFeature('free', 'tax')
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.upgrade).toEqual({ feature: 'tax', currentPlan: 'free', requiredPlan: 'plus' })
    }
  })

  it('free + fx → not ok, requiredPlan pro', () => {
    const r = requireFeature('free', 'fx')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.upgrade.requiredPlan).toBe('pro')
  })

  it('pro + fx → ok', () => {
    expect(requireFeature('pro', 'fx')).toEqual({ ok: true })
  })

  it('plus + tax → ok', () => {
    expect(requireFeature('plus', 'tax')).toEqual({ ok: true })
  })
})

// ===========================================================================
// checkRateLimit — usage metering (fakes, no DB)
// ===========================================================================

const NOW = () => new Date('2026-07-08T09:00:00.000Z')

function fakeDeps(
  over: {
    plan?: string | null
    count?: number
    onIncrement?: RateLimitDeps['incrementUsage']
  } = {},
): { deps: RateLimitDeps; increment: ReturnType<typeof vi.fn> } {
  const increment = vi.fn<RateLimitDeps['incrementUsage']>(
    over.onIncrement ?? (async () => over.count ?? 1),
  )
  return {
    deps: {
      getPlan: async () => over.plan ?? 'free',
      incrementUsage: increment,
      now: NOW,
    },
    increment,
  }
}

describe('checkRateLimit — ingest (aiParsesPerMonth)', () => {
  it('free under the limit → ok, counter incremented on the MONTHLY period key', async () => {
    const { deps, increment } = fakeDeps({ plan: 'free', count: 10 })
    const r = await checkRateLimit('u1', 'ingest', deps)
    expect(r.ok).toBe(true)
    expect(r.currentPlan).toBe('free')
    expect(increment).toHaveBeenCalledOnce()
    expect(increment.mock.calls[0][0]).toMatchObject({
      userId: 'u1',
      metric: 'ingest',
      period: '2026-07',
      limit: 30,
    })
  })

  it('free AT the limit (count === limit) → still ok', async () => {
    const { deps } = fakeDeps({ plan: 'free', count: 30 })
    const r = await checkRateLimit('u1', 'ingest', deps)
    expect(r.ok).toBe(true)
  })

  it('free OVER the limit (count > limit) → blocked with requiredPlan + retryAfter', async () => {
    const { deps } = fakeDeps({ plan: 'free', count: 31 })
    const r = await checkRateLimit('u1', 'ingest', deps)
    expect(r.ok).toBe(false)
    expect(r.currentPlan).toBe('free')
    expect(r.requiredPlan).toBe('plus')
    expect(r.retryAfter).toBeGreaterThan(0)
  })

  it('unlimited plan (pro) → ok WITHOUT calling the increment RPC', async () => {
    const { deps, increment } = fakeDeps({ plan: 'pro' })
    const r = await checkRateLimit('u1', 'ingest', deps)
    expect(r.ok).toBe(true)
    expect(r.currentPlan).toBe('pro')
    expect(increment).not.toHaveBeenCalled()
  })

  it('legacy "paid" normalizes to plus (limit 300)', async () => {
    const { deps, increment } = fakeDeps({ plan: 'paid', count: 100 })
    const r = await checkRateLimit('u1', 'ingest', deps)
    expect(r.ok).toBe(true)
    expect(r.currentPlan).toBe('plus')
    expect(increment.mock.calls[0][0]).toMatchObject({ limit: 300 })
  })
})

describe('checkRateLimit — chat (chatPerDay, DAILY period key)', () => {
  it('free chat uses a DAILY period key (YYYY-MM-DD)', async () => {
    const { deps, increment } = fakeDeps({ plan: 'free', count: 3 })
    const r = await checkRateLimit('u1', 'chat', deps)
    expect(r.ok).toBe(true)
    expect(increment.mock.calls[0][0]).toMatchObject({
      metric: 'chat',
      period: '2026-07-08',
      limit: 5,
    })
  })

  it('free over the daily cap → blocked, requiredPlan plus', async () => {
    const { deps } = fakeDeps({ plan: 'free', count: 6 })
    const r = await checkRateLimit('u1', 'chat', deps)
    expect(r.ok).toBe(false)
    expect(r.requiredPlan).toBe('plus')
  })
})

describe('checkRateLimit — export (feature flag, no counting)', () => {
  it('free → blocked with requiredPlan plus, no RPC call', async () => {
    const { deps, increment } = fakeDeps({ plan: 'free' })
    const r = await checkRateLimit('u1', 'export', deps)
    expect(r.ok).toBe(false)
    expect(r.requiredPlan).toBe('plus')
    expect(increment).not.toHaveBeenCalled()
  })

  it('plus → ok (export unlocked), no RPC call', async () => {
    const { deps, increment } = fakeDeps({ plan: 'plus' })
    const r = await checkRateLimit('u1', 'export', deps)
    expect(r.ok).toBe(true)
    expect(increment).not.toHaveBeenCalled()
  })
})

// ===========================================================================
// Paystack webhook — plan mapping (pure)
// ===========================================================================

describe('mapChargeToPlan (webhook stub)', () => {
  it('reads plan + interval from metadata', () => {
    expect(
      mapChargeToPlan({ event: 'charge.success', data: { metadata: { plan: 'pro', period: 'annually' } } }),
    ).toEqual({ plan: 'pro', period: 'annual' })
  })

  it('falls back to the nested plan object; unknown plan → free', () => {
    expect(
      mapChargeToPlan({ data: { plan: { name: 'premium', interval: 'monthly' } } }),
    ).toEqual({ plan: 'premium', period: 'monthly' })
    expect(mapChargeToPlan({ data: { metadata: { plan: 'nonsense' } } })).toEqual({
      plan: 'free',
      period: null,
    })
  })
})
