/**
 * lib/tax/estimate.ts — PURE, deterministic tax math. Integer kobo throughout.
 *
 * The ONLY floats are display-only ratios (effectiveRatePct). Band multiplies use
 * BigInt so large incomes never lose precision, then convert back to a safe int.
 * Rounding: tax per band = floor(taxedCents * ratePct / 100) — documented, exact.
 */
import type { TaxRules, TaxBand } from './rules'

export interface PerBandTax {
  ratePct: number
  /** Amount of chargeable income falling in this band (kobo). */
  taxedCents: number
  /** Tax charged on this band (kobo), floor-rounded. */
  taxCents: number
}

export interface TaxEstimate {
  grossIncomeCents: number
  totalDeductionsCents: number
  rentReliefCents: number
  chargeableCents: number
  totalTaxCents: number
  /** Display-only: totalTax / grossIncome as a percent, 1 dp. Not used in money math. */
  effectiveRatePct: number
  perBand: PerBandTax[]
  currency: string
  disclaimer: string
}

/** floor(value * pct / 100) in BigInt, returned as a safe integer. */
function pctOf(valueCents: number, ratePct: number): number {
  const r = (BigInt(valueCents) * BigInt(ratePct)) / 100n // integer floor division
  return Number(r)
}

/** Rent relief = min(rent * rate%, cap), integer kobo, never negative. */
export function rentRelief(annualRentCents: number, rules: TaxRules): number {
  if (annualRentCents <= 0) return 0
  const raw = pctOf(annualRentCents, rules.rentReliefRatePct)
  return Math.min(raw, rules.rentReliefCapCents)
}

/**
 * Progressive band tax on chargeable income. Walks bands, taxing the slice that
 * falls in each. Returns per-band breakdown + total. Integer kobo, floor per band.
 */
export function computeTaxOnChargeable(
  chargeableCents: number,
  rules: TaxRules,
): { totalTaxCents: number; perBand: PerBandTax[] } {
  const perBand: PerBandTax[] = []
  let total = 0
  const income = Math.max(0, chargeableCents)
  let lowerBound = 0 // cumulative lower bound of the current band (kobo)

  for (const band of rules.bands) {
    if (income <= lowerBound) break
    const upper: number = band.upToCents ?? income // top band: extends to income
    const bandTop = Math.min(income, upper)
    const taxedCents = bandTop - lowerBound
    if (taxedCents > 0) {
      const taxCents = pctOf(taxedCents, band.ratePct)
      perBand.push({ ratePct: band.ratePct, taxedCents, taxCents })
      total += taxCents
    }
    if (band.upToCents === null) break
    lowerBound = band.upToCents
  }

  return { totalTaxCents: total, perBand }
}

/** The marginal band rate a chargeable income sits in (highest band it reaches). */
export function marginalRatePct(chargeableCents: number, rules: TaxRules): number {
  const income = Math.max(0, chargeableCents)
  let lowerBound = 0
  let rate = 0
  for (const band of rules.bands) {
    if (income > lowerBound) rate = band.ratePct
    if (band.upToCents === null) break
    lowerBound = band.upToCents
  }
  return rate
}

export interface EstimateInput {
  grossIncomeCents: number
  deductibleExpensesCents: number
  annualRentCents: number
  rules: TaxRules
}

/** Full estimate: gross − (deductibles + rent relief) → chargeable → progressive tax. */
export function estimateTax(input: EstimateInput): TaxEstimate {
  const { grossIncomeCents, deductibleExpensesCents, annualRentCents, rules } = input
  const relief = rentRelief(annualRentCents, rules)
  const totalDeductions = Math.max(0, deductibleExpensesCents) + relief
  const chargeable = Math.max(0, grossIncomeCents - totalDeductions)
  const { totalTaxCents, perBand } = computeTaxOnChargeable(chargeable, rules)
  const effectiveRatePct =
    grossIncomeCents > 0
      ? Math.round((totalTaxCents / grossIncomeCents) * 1000) / 10
      : 0
  return {
    grossIncomeCents,
    totalDeductionsCents: totalDeductions,
    rentReliefCents: relief,
    chargeableCents: chargeable,
    totalTaxCents,
    effectiveRatePct,
    perBand,
    currency: rules.currency,
    disclaimer: rules.disclaimer,
  }
}
