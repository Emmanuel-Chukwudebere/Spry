export function parseAmountToCents(input: string): number | null {
  if (!input) return null
  const cleaned = input.replace(/[$,\s]/g, '')
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 100 + 1e-9)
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
