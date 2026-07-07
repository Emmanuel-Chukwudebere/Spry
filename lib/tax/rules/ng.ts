/**
 * lib/tax/rules/ng.ts — Nigeria Tax Act 2025 ruleset as DATA (effective 1 Jan 2026).
 *
 * All money in integer kobo (₦1 = 100 kobo). Bands are progressive on ANNUAL
 * CHARGEABLE income (after allowable deductions + reliefs). `upToCents` is the
 * CUMULATIVE upper bound of the band in kobo (null = top, no upper bound).
 *
 * Confirmed bands (research 2026-07):
 *   First ₦800,000            → 0%    (cum 80_000_000 kobo)
 *   Next  ₦2,200,000          → 15%   (cum 300_000_000)
 *   Next  ₦9,000,000          → 18%   (cum 1_200_000_000)
 *   Next  ₦13,000,000         → 21%   (cum 2_500_000_000)
 *   Next  ₦25,000,000         → 23%   (cum 5_000_000_000)
 *   Above ₦50,000,000         → 25%   (cum null)
 * Rent relief: 20% of annual rent, capped at ₦500,000 (50_000_000 kobo).
 */

export interface TaxBand {
  /** Cumulative upper bound of this band, in kobo. null = no upper bound (top band). */
  upToCents: number | null
  /** Marginal rate for income in this band, as an integer percent (e.g. 15). */
  ratePct: number
}

export interface TaxRules {
  country: string
  currency: string
  bands: TaxBand[]
  rentReliefRatePct: number
  rentReliefCapCents: number
  filing: {
    regime: string
    deadline: string
    requiredEvenIfZero: boolean
    effectiveFrom: string
  }
  /** Human-readable, shown to users. NOT tax advice. */
  disclaimer: string
}

export const NG_TAX_RULES: TaxRules = {
  country: 'NG',
  currency: 'NGN',
  bands: [
    { upToCents: 80_000_000, ratePct: 0 }, // first ₦800,000
    { upToCents: 300_000_000, ratePct: 15 }, // next ₦2,200,000
    { upToCents: 1_200_000_000, ratePct: 18 }, // next ₦9,000,000
    { upToCents: 2_500_000_000, ratePct: 21 }, // next ₦13,000,000
    { upToCents: 5_000_000_000, ratePct: 23 }, // next ₦25,000,000
    { upToCents: null, ratePct: 25 }, // above ₦50,000,000
  ],
  rentReliefRatePct: 20,
  rentReliefCapCents: 50_000_000, // ₦500,000
  filing: {
    regime: 'Annual self-assessment (Personal Income Tax)',
    deadline: '31 March',
    requiredEvenIfZero: true,
    effectiveFrom: '2026-01-01',
  },
  disclaimer:
    'This is an estimate for guidance only, not professional tax advice. ' +
    'Figures are based on the Nigeria Tax Act 2025 and your categorized ' +
    'transactions; confirm with a qualified tax professional before filing.',
}
