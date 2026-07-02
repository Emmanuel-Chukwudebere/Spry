import { describe, it, expect } from 'vitest'
import { parseAmountToCents, formatCents, signedFormatCents } from '@/lib/money'

describe('parseAmountToCents', () => {
  it('parses whole dollars', () => expect(parseAmountToCents('24')).toBe(2400))
  it('parses decimals', () => expect(parseAmountToCents('24.50')).toBe(2450))
  it('strips $ and commas', () => expect(parseAmountToCents('$1,024.99')).toBe(102499))
  it('rounds to nearest cent', () => expect(parseAmountToCents('1.005')).toBe(101))
  it('rejects garbage', () => expect(parseAmountToCents('abc')).toBeNull())
  it('rejects empty', () => expect(parseAmountToCents('')).toBeNull())
  it('rounds high-precision values down correctly', () =>
    expect(parseAmountToCents('1.004999999999')).toBe(100))
  it('parses negative amounts', () =>
    expect(parseAmountToCents('-24.50')).toBe(-2450))
})

describe('formatCents', () => {
  it('formats USD', () => expect(formatCents(2450)).toBe('$24.50'))
  it('formats zero', () => expect(formatCents(0)).toBe('$0.00'))
})

describe('signedFormatCents', () => {
  it('prefixes expense with minus', () => expect(signedFormatCents(2450, 'expense')).toBe('−$24.50'))
  it('prefixes income with plus', () => expect(signedFormatCents(2450, 'income')).toBe('+$24.50'))
})
