import { describe, it, expect } from 'vitest'
import {
  ExtractedTransactionSchema,
  ExtractedBatchSchema,
} from '@/lib/ai/schemas'

// ---------------------------------------------------------------------------
// Minimal valid extraction fixture
// ---------------------------------------------------------------------------
const validExtraction = {
  direction: 'credit' as const,
  amount_cents: 420000,
  currency: 'NGN',
  occurred_at: '2026-07-02T11:26:21+01:00',
  balance_after_cents: 434639,
  counterparty: 'CHUKWUDEBERE EMMANUEL',
  channel: 'sms' as const,
  external_ref: '100004260702102620164199087292',
  rail_or_code: 'CPWInward',
  category: 'income',
  is_self_transfer: false,
  confidence: 0.95,
  notes: '',
}

describe('ExtractedTransactionSchema', () => {
  it('accepts a fully valid extraction', () => {
    const result = ExtractedTransactionSchema.safeParse(validExtraction)
    expect(result.success).toBe(true)
  })

  it('defaults currency to NGN when omitted', () => {
    const { currency: _omit, ...withoutCurrency } = validExtraction
    const result = ExtractedTransactionSchema.safeParse(withoutCurrency)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.currency).toBe('NGN')
    }
  })

  it('rejects negative amount_cents', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      amount_cents: -420000,
    })
    expect(result.success).toBe(false)
  })

  it('rejects zero amount_cents', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      amount_cents: 0,
    })
    expect(result.success).toBe(false)
  })

  it('rejects float amount_cents', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      amount_cents: 4200.5,
    })
    expect(result.success).toBe(false)
  })

  it('rejects an invalid direction enum value', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      direction: 'incoming',
    })
    expect(result.success).toBe(false)
  })

  it('rejects a non-ISO occurred_at', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      occurred_at: '02-JUL-2026 11:26:21',
    })
    expect(result.success).toBe(false)
  })

  it('rejects a completely invalid date string', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      occurred_at: 'not-a-date',
    })
    expect(result.success).toBe(false)
  })

  it('accepts nullable fields as null', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      balance_after_cents: null,
      counterparty: null,
      external_ref: null,
      rail_or_code: null,
      category: null,
    })
    expect(result.success).toBe(true)
  })

  it('rejects confidence below 0', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      confidence: -0.1,
    })
    expect(result.success).toBe(false)
  })

  it('rejects confidence above 1', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      confidence: 1.01,
    })
    expect(result.success).toBe(false)
  })

  it('accepts confidence of exactly 0', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      confidence: 0,
    })
    expect(result.success).toBe(true)
  })

  it('accepts confidence of exactly 1', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      confidence: 1,
    })
    expect(result.success).toBe(true)
  })

  it('rejects invalid channel enum value', () => {
    const result = ExtractedTransactionSchema.safeParse({
      ...validExtraction,
      channel: 'email',
    })
    expect(result.success).toBe(false)
  })

  it('accepts all valid channel values', () => {
    const channels = ['sms', 'receipt', 'voice', 'whatsapp', 'manual'] as const
    for (const channel of channels) {
      const result = ExtractedTransactionSchema.safeParse({
        ...validExtraction,
        channel,
      })
      expect(result.success, `channel "${channel}" should be valid`).toBe(true)
    }
  })

  it('rejects currency that is not 3 uppercase letters', () => {
    const bad = ['ng', 'NAIRA', 'ngn', 'US', '123']
    for (const currency of bad) {
      const result = ExtractedTransactionSchema.safeParse({
        ...validExtraction,
        currency,
      })
      expect(result.success, `currency "${currency}" should be invalid`).toBe(false)
    }
  })
})

describe('ExtractedBatchSchema', () => {
  it('parses a batch with a single transaction', () => {
    const result = ExtractedBatchSchema.safeParse({
      transactions: [validExtraction],
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.transactions).toHaveLength(1)
    }
  })

  it('parses a batch with multiple transactions', () => {
    const debit = {
      ...validExtraction,
      direction: 'debit' as const,
      amount_cents: 500000,
      channel: 'voice' as const,
      notes: 'transport to client meeting',
    }
    const result = ExtractedBatchSchema.safeParse({
      transactions: [validExtraction, debit],
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.transactions).toHaveLength(2)
    }
  })

  it('parses an empty batch', () => {
    const result = ExtractedBatchSchema.safeParse({ transactions: [] })
    expect(result.success).toBe(true)
  })

  it('fails when a transaction in the batch is invalid', () => {
    const result = ExtractedBatchSchema.safeParse({
      transactions: [{ ...validExtraction, amount_cents: -1 }],
    })
    expect(result.success).toBe(false)
  })
})
