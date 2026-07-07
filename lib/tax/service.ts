/**
 * lib/tax/service.ts — wires DB reads (RLS-scoped) → the pure estimator.
 *
 * Aggregates, for a tax year: gross income (sum of income txns, transfers
 * excluded) and deductible expenses (tax_deductible=true, transfers excluded),
 * then runs estimateTax with the country's ruleset. Rent is a user-supplied
 * input (no rent txn category yet), defaulting to 0. All money integer kobo.
 */
import {
  getTransactionsInRange,
  getProfileCountry,
  type QuerySupabaseClient,
  type QueriedTxn,
} from '@/lib/db/queries'
import { getTaxRules, type TaxRules } from './rules'
import {
  estimateTax,
  marginalRatePct,
  type TaxEstimate,
} from './estimate'

export class UnsupportedCountryError extends Error {
  constructor(public country: string) {
    super(`Tax estimation is not available for country: ${country}`)
    this.name = 'UnsupportedCountryError'
  }
}

export interface TaxServiceDeps {
  getTransactionsInRange?: typeof getTransactionsInRange
  getProfileCountry?: typeof getProfileCountry
  getRules?: (country: string) => TaxRules | null
}

/** A queried expense flagged tax_deductible — QueriedTxn doesn't carry the flag,
 *  so the service reads it via an extended row. We re-select minimal shape. */
export interface DeductionInfo {
  totalDeductibleCents: number
  savedCents: number // marginal-rate estimate of tax those deductions avoided
  marginalRatePct: number
}

/** Sum tax_deductible expenses (transfers/income excluded) + ₦ saved at the
 *  marginal rate. `deductibleFlags` maps txn id → tax_deductible boolean. */
export function deductionsSummary(
  txns: QueriedTxn[],
  deductibleIds: Set<string>,
  chargeableForMarginalCents: number,
  rules: TaxRules,
): DeductionInfo {
  let total = 0
  for (const t of txns) {
    if (t.isTransfer) continue
    if (t.type !== 'expense') continue
    if (!deductibleIds.has(t.id)) continue
    total += t.amountCents
  }
  const rate = marginalRatePct(chargeableForMarginalCents, rules)
  // ₦ saved ≈ deductions × marginal rate (the top-band tax those deductions removed).
  const saved = Math.floor((total * rate) / 100)
  return { totalDeductibleCents: total, savedCents: saved, marginalRatePct: rate }
}

export interface TaxResult extends TaxEstimate {
  year: number
  deductions: DeductionInfo
  filing: TaxRules['filing']
}

/**
 * Estimate tax for `year` (calendar). `deductibleIds` identifies which expense
 * txns are tax-deductible (from the transactions.tax_deductible column, read by
 * the route/query layer). annualRentCents is user-supplied (default 0).
 */
export async function estimateTaxForUser(
  supabase: QuerySupabaseClient,
  opts: {
    year: number
    annualRentCents?: number
    deductibleIds: Set<string>
  },
  deps: TaxServiceDeps = {},
): Promise<TaxResult> {
  const getTxns = deps.getTransactionsInRange ?? getTransactionsInRange
  const getCountry = deps.getProfileCountry ?? getProfileCountry
  const rulesFor = deps.getRules ?? getTaxRules

  const country = await getCountry(supabase)
  const rules = rulesFor(country)
  if (!rules) throw new UnsupportedCountryError(country)

  const from = `${opts.year}-01-01`
  const to = `${opts.year}-12-31`
  const txns = await getTxns(supabase, { from, to })

  let grossIncomeCents = 0
  let deductibleExpensesCents = 0
  for (const t of txns) {
    if (t.isTransfer) continue
    if (t.type === 'income') grossIncomeCents += t.amountCents
    else if (t.type === 'expense' && opts.deductibleIds.has(t.id)) {
      deductibleExpensesCents += t.amountCents
    }
  }

  const annualRentCents = Math.max(0, opts.annualRentCents ?? 0)
  const estimate = estimateTax({
    grossIncomeCents,
    deductibleExpensesCents,
    annualRentCents,
    rules,
  })
  const deductions = deductionsSummary(
    txns,
    opts.deductibleIds,
    estimate.chargeableCents,
    rules,
  )

  return { ...estimate, year: opts.year, deductions, filing: rules.filing }
}
