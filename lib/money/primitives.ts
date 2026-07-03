/**
 * lib/money/primitives.ts
 *
 * String-based cents parsing/formatting primitives — PURE, no I/O.
 * (Moved verbatim from the old lib/money.ts; existing imports of
 *  `@/lib/money` continue to work via the barrel index.ts.)
 *
 * Money is ALWAYS integer minor units (kobo for NGN, cents for USD).
 * NEVER use floats for money.
 */

export function parseAmountToCents(input: string): number | null {
  if (!input) return null
  const cleaned = input.replace(/[$,\s]/g, '')
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null
  if (!Number.isFinite(Number(cleaned))) return null

  const negative = cleaned.startsWith('-')
  const abs = negative ? cleaned.slice(1) : cleaned
  const [intStr, fracStr = ''] = abs.split('.')
  const frac2 = fracStr.slice(0, 2).padEnd(2, '0')
  const frac3Digit = parseInt(fracStr[2] ?? '0', 10)
  let cents = parseInt(intStr || '0', 10) * 100 + parseInt(frac2, 10)
  if (frac3Digit >= 5) cents++
  return negative ? -cents : cents
}

export function formatCents(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100)
}

export function signedFormatCents(
  cents: number,
  type: 'income' | 'expense',
  currency = 'USD',
): string {
  const sign = type === 'expense' ? '−' : '+'
  return sign + formatCents(Math.abs(cents), currency)
}
