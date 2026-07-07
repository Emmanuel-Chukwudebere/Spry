/**
 * lib/tax/rules/index.ts — country-keyed tax ruleset lookup.
 * NG implemented; other countries return null so callers degrade gracefully
 * (the API surfaces 422 "tax estimation not available for your country yet").
 */
import { NG_TAX_RULES, type TaxRules } from './ng'

export type { TaxRules, TaxBand } from './ng'
export { NG_TAX_RULES } from './ng'

const RULES_BY_COUNTRY: Record<string, TaxRules> = {
  NG: NG_TAX_RULES,
}

/** Return the tax ruleset for an ISO country code, or null if unimplemented. */
export function getTaxRules(country: string | null | undefined): TaxRules | null {
  if (!country) return null
  return RULES_BY_COUNTRY[country.toUpperCase()] ?? null
}
