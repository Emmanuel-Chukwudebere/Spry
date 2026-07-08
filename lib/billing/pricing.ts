/**
 * lib/billing/pricing.ts — R-PRICE
 *
 * Geo-currency pricing metadata for the 4-tier ladder (PRD §12.1). PURE +
 * data-driven: prices are FIXED anchors per currency (NGN in Nigeria, USD
 * elsewhere) — NOT FX-converted (₦500 ≈ $0.31 isn't viable through
 * international rails, so USD points are clean marketing anchors).
 *
 * All amounts are INTEGER MINOR UNITS (kobo for NGN, cents for USD). Annual =
 * 10× monthly (2 months free). Free tier is 0/0.
 *
 * This is display/marketing metadata only — the ENFORCEMENT lives in
 * entitlements.ts. Country-agnostic shape: adding a currency is a data edit.
 */

import { PLAN_ORDER, type Plan } from './entitlements'

export type Currency = 'NGN' | 'USD'

export interface TierPrice {
  /** Monthly price in minor units (kobo/cents). */
  monthly: number
  /** Annual price in minor units — 10× monthly (2 months free). */
  annual: number
}

/**
 * Monthly anchors in MINOR units.
 *   NGN (kobo): Free 0, Plus ₦500=50 000, Pro ₦1 500=150 000, Premium ₦3 000=300 000
 *   USD (cents): Free 0, Plus $2.99=299, Pro $5.99=599, Premium $9.99=999
 */
const MONTHLY_MINOR: Record<Currency, Record<Plan, number>> = {
  NGN: {
    free: 0,
    plus: 50_000,
    pro: 150_000,
    premium: 300_000,
  },
  USD: {
    free: 0,
    plus: 299,
    pro: 599,
    premium: 999,
  },
}

/** Build the full price table (monthly + annual=10×) from the monthly anchors. */
function buildPricing(): Record<Currency, Record<Plan, TierPrice>> {
  const out = {} as Record<Currency, Record<Plan, TierPrice>>
  for (const currency of Object.keys(MONTHLY_MINOR) as Currency[]) {
    const tiers = {} as Record<Plan, TierPrice>
    for (const plan of PLAN_ORDER) {
      const monthly = MONTHLY_MINOR[currency][plan]
      tiers[plan] = { monthly, annual: monthly * 10 }
    }
    out[currency] = tiers
  }
  return out
}

/** The full price matrix, keyed by currency then plan. Frozen data. */
export const PRICING: Record<Currency, Record<Plan, TierPrice>> = buildPricing()

/** NG → NGN; every other (or absent) country → USD. Case-insensitive. */
export function currencyForCountry(country: string | null | undefined): Currency {
  return country && country.toUpperCase() === 'NG' ? 'NGN' : 'USD'
}

export interface PricingTier {
  plan: Plan
  monthly: number
  annual: number
}

export interface PricingResponse {
  currency: Currency
  country: string | null
  tiers: PricingTier[]
}

/**
 * Resolve the pricing table for a country: pick the currency (geo), then return
 * every tier with its monthly + annual price in that currency's minor units.
 */
export function getPricing(country: string | null | undefined): PricingResponse {
  const currency = currencyForCountry(country)
  const tiers: PricingTier[] = PLAN_ORDER.map((plan) => ({
    plan,
    monthly: PRICING[currency][plan].monthly,
    annual: PRICING[currency][plan].annual,
  }))
  return { currency, country: country ?? null, tiers }
}
