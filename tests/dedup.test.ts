/**
 * tests/dedup.test.ts
 *
 * Unit tests for lib/intelligence/dedup.ts — the cross-source dedup engine.
 *
 * Test matrix:
 * - computeDedupHash: determinism, external_ref vs heuristic basis, ref
 *   normalization (CPWInward / FIP prefixes), distinct txns → distinct hashes.
 * - areDuplicates: external_ref match (PRIMARY), heuristic match, window
 *   boundary (inclusive), conservative guards (different merchants; no cp).
 * - dedupeTransactions: collapse cross-source dupes, keep richer record,
 *   record what was dropped, conservative NON-merge, deterministic ordering.
 *
 * REAL fixture: ₦4,200 OPay receipt + First Bank SMS — SAME transaction, proven
 * by the receipt Session ID equalling the SMS Desc with "CPWInward:" stripped.
 */

import { describe, it, expect } from 'vitest'
import {
  computeDedupHash,
  areDuplicates,
  dedupeTransactions,
  type DedupableTxn,
} from '@/lib/intelligence/dedup'

// ---------------------------------------------------------------------------
// Real fixture: ₦4,200 OPay receipt + First Bank SMS (SAME transaction)
//
// OPay receipt screenshot:  Session ID 100004260702102620164199087292
//                           ₦4,200 · 02-JUL-2026 11:26:21 · channel receipt
// First Bank SMS:           Desc CPWInward:100004260702102620164199087292
//                           ₦4,200 · 02-JUL-2026 11:26:21 · channel sms
//
// The receipt Session ID equals the SMS Desc once "CPWInward:" is stripped, so
// external_ref is the strongest dedup signal and these collapse to ONE txn.
// ---------------------------------------------------------------------------

const SESSION_ID = '100004260702102620164199087292'

const OPAY_RECEIPT_4200: DedupableTxn = {
  id: 'txn-opay-receipt',
  direction: 'credit',
  amountCents: 420_000, // ₦4,200 in kobo
  currency: 'NGN',
  occurredAt: '2026-07-02T11:26:21+01:00',
  counterparty: 'Transfer from external',
  externalRef: SESSION_ID,
  channel: 'receipt',
}

const FIRSTBANK_SMS_4200: DedupableTxn = {
  id: 'txn-firstbank-sms',
  direction: 'credit',
  amountCents: 420_000,
  currency: 'NGN',
  occurredAt: '2026-07-02T11:26:21+01:00',
  counterparty: 'CPWInward',
  externalRef: `CPWInward:${SESSION_ID}`,
  channel: 'sms',
}

// ---------------------------------------------------------------------------
// computeDedupHash
// ---------------------------------------------------------------------------

describe('computeDedupHash', () => {
  it('uses external_ref basis when externalRef is present, 64-char SHA-256 hex', () => {
    const result = computeDedupHash(OPAY_RECEIPT_4200)
    expect(result.basis).toBe('external_ref')
    expect(result.hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('uses heuristic basis when externalRef is absent', () => {
    const txn: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const result = computeDedupHash(txn)
    expect(result.basis).toBe('heuristic')
    expect(result.hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('is deterministic: same input → same hash and basis across runs', () => {
    const h1 = computeDedupHash(OPAY_RECEIPT_4200)
    const h2 = computeDedupHash(OPAY_RECEIPT_4200)
    expect(h1.hash).toBe(h2.hash)
    expect(h1.basis).toBe(h2.basis)
  })

  it('OPay receipt and First Bank SMS produce the SAME hash (same external_ref)', () => {
    const hashReceipt = computeDedupHash(OPAY_RECEIPT_4200)
    const hashSMS = computeDedupHash(FIRSTBANK_SMS_4200)
    expect(hashReceipt.hash).toBe(hashSMS.hash)
    expect(hashReceipt.basis).toBe('external_ref')
    expect(hashSMS.basis).toBe('external_ref')
  })

  it('two genuinely different txns get different hashes (external_ref path)', () => {
    const txnA: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: 'REF123456789',
      channel: 'sms',
    }
    const txnB: DedupableTxn = {
      ...txnA,
      counterparty: 'BOLT LAGOS',
      externalRef: 'REF987654321',
    }
    expect(computeDedupHash(txnA).hash).not.toBe(computeDedupHash(txnB).hash)
  })

  it('heuristic path: different amounts → different hashes', () => {
    const txnA: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER',
      externalRef: null,
      channel: 'manual',
    }
    const txnB: DedupableTxn = { ...txnA, amountCents: 600_000 }
    expect(computeDedupHash(txnA).hash).not.toBe(computeDedupHash(txnB).hash)
  })

  it('heuristic path: same amount+direction+counterparty+minute → same hash', () => {
    const txnA: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:15+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const txnB: DedupableTxn = {
      ...txnA,
      occurredAt: '2026-07-01T10:00:45+01:00', // same minute bucket
      channel: 'sms', // different channel must not affect the hash
    }
    expect(computeDedupHash(txnA).hash).toBe(computeDedupHash(txnB).hash)
  })

  it('external_ref normalization: CPWInward:100...292 == bare 100...292', () => {
    const withPrefix: DedupableTxn = {
      direction: 'credit',
      amountCents: 420_000,
      currency: 'NGN',
      occurredAt: '2026-07-02T11:26:21+01:00',
      counterparty: null,
      externalRef: `CPWInward:${SESSION_ID}`,
      channel: 'sms',
    }
    const bare: DedupableTxn = { ...withPrefix, externalRef: SESSION_ID }
    const a = computeDedupHash(withPrefix)
    const b = computeDedupHash(bare)
    expect(a.basis).toBe('external_ref')
    expect(a.hash).toBe(b.hash)
  })

  it('external_ref normalization: FIP:MB:OPY:999888777666 == bare 999888777666', () => {
    const withPrefix: DedupableTxn = {
      direction: 'debit',
      amountCents: 1_000_000,
      currency: 'NGN',
      occurredAt: '2026-06-30T19:40:53+01:00',
      counterparty: null,
      externalRef: 'FIP:MB:OPY:999888777666',
      channel: 'sms',
    }
    const bare: DedupableTxn = { ...withPrefix, externalRef: '999888777666' }
    expect(computeDedupHash(withPrefix).hash).toBe(computeDedupHash(bare).hash)
  })
})

// ---------------------------------------------------------------------------
// areDuplicates
// ---------------------------------------------------------------------------

describe('areDuplicates', () => {
  it('TRUE for OPay receipt and First Bank SMS (same external_ref)', () => {
    expect(areDuplicates(OPAY_RECEIPT_4200, FIRSTBANK_SMS_4200)).toBe(true)
  })

  it('external_ref match overrides a counterparty mismatch', () => {
    // SMS truncation / different display text must not defeat a ref match.
    const a: DedupableTxn = {
      direction: 'credit',
      amountCents: 420_000,
      currency: 'NGN',
      occurredAt: '2026-07-02T11:26:21+01:00',
      counterparty: 'Transfer from external',
      externalRef: SESSION_ID,
      channel: 'receipt',
    }
    const b: DedupableTxn = {
      ...a,
      counterparty: 'CPWInward', // completely different text
      externalRef: `CPWInward:${SESSION_ID}`,
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(true)
  })

  it('FALSE for different directions', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = { ...a, direction: 'credit' }
    expect(areDuplicates(a, b)).toBe(false)
  })

  it('FALSE for different amounts (heuristic path)', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = { ...a, amountCents: 600_000 }
    expect(areDuplicates(a, b)).toBe(false)
  })

  it('FALSE for different currencies', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = { ...a, currency: 'USD' }
    expect(areDuplicates(a, b)).toBe(false)
  })

  // --- Heuristic window boundary (default 5 min, matching amount+dir+cp) ---

  it('TRUE within the default 5-minute window (matching amount+dir+cp)', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: '2026-07-01T10:04:59+01:00', // 4:59 later
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(true)
  })

  it('FALSE outside the default 5-minute window', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: '2026-07-01T10:06:00+01:00', // 6 min later
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(false)
  })

  it('window boundary is INCLUSIVE: exactly 5:00 apart → TRUE', () => {
    const base = new Date('2026-07-01T10:00:00+01:00').getTime()
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: new Date(base + 5 * 60 * 1000).toISOString(),
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(true)
  })

  it('window boundary just over: 5:00 + 1 ms → FALSE', () => {
    const base = new Date('2026-07-01T10:00:00+01:00').getTime()
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: new Date(base + 5 * 60 * 1000 + 1).toISOString(),
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(false)
  })

  it('custom window: 25 min apart merges at 30 but not at 5', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: '2026-07-01T10:25:00+01:00',
      channel: 'sms',
    }
    expect(areDuplicates(a, b, { windowMinutes: 30 })).toBe(true)
    expect(areDuplicates(a, b, { windowMinutes: 5 })).toBe(false)
  })

  // --- Counterparty compatibility (conservative) ---

  it('TRUE when counterparties share ≥ 2 tokens', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA LTD',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      counterparty: 'UBER NIGERIA',
      occurredAt: '2026-07-01T10:01:00+01:00',
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(true)
  })

  it('TRUE for a shared single-token merchant (UBER == UBER)', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: '2026-07-01T10:01:00+01:00',
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(true)
  })

  it('FALSE when counterparties clearly differ — CONSERVATIVE', () => {
    // Two different ₦5,000 lunches 2 min apart, different merchants → NOT dups.
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'MAMA NGOZI RESTAURANT',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      counterparty: 'SWEET SENSATION LAGOS',
      occurredAt: '2026-07-01T10:02:00+01:00',
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(false)
  })

  it('FALSE when both counterparties are null and there is no external_ref — CONSERVATIVE', () => {
    // Absence of counterparty is uncertainty, not evidence of sameness.
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: null,
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      occurredAt: '2026-07-01T10:01:00+01:00',
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(false)
  })

  it('FALSE when only one side has a counterparty (no ref) — CONSERVATIVE', () => {
    const a: DedupableTxn = {
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      ...a,
      counterparty: null,
      occurredAt: '2026-07-01T10:01:00+01:00',
      channel: 'sms',
    }
    expect(areDuplicates(a, b)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// dedupeTransactions
// ---------------------------------------------------------------------------

describe('dedupeTransactions', () => {
  it('collapses OPay receipt + First Bank SMS into ONE transaction', () => {
    const result = dedupeTransactions([OPAY_RECEIPT_4200, FIRSTBANK_SMS_4200])
    expect(result.unique).toHaveLength(1)
    expect(result.duplicates).toHaveLength(1)
  })

  it('keeps the richer record (receipt over SMS)', () => {
    const result = dedupeTransactions([OPAY_RECEIPT_4200, FIRSTBANK_SMS_4200])
    expect(result.unique[0].channel).toBe('receipt')
    expect(result.unique[0].id).toBe('txn-opay-receipt')
  })

  it('keeps the receipt even when the SMS is listed first (order-independent)', () => {
    const result = dedupeTransactions([FIRSTBANK_SMS_4200, OPAY_RECEIPT_4200])
    expect(result.unique).toHaveLength(1)
    expect(result.unique[0].channel).toBe('receipt')
    expect(result.unique[0].id).toBe('txn-opay-receipt')
  })

  it('records what was dropped and the basis', () => {
    const result = dedupeTransactions([OPAY_RECEIPT_4200, FIRSTBANK_SMS_4200])
    const dup = result.duplicates[0]
    expect(dup.kept.id).toBe('txn-opay-receipt')
    expect(dup.dropped.id).toBe('txn-firstbank-sms')
    expect(dup.basis).toBe('external_ref')
  })

  it('does NOT merge two different ₦5,000 debits with different merchants', () => {
    const a: DedupableTxn = {
      id: 'txn-lunch-ngozi',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'MAMA NGOZI RESTAURANT',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      id: 'txn-lunch-sweet',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:02:00+01:00',
      counterparty: 'SWEET SENSATION',
      externalRef: null,
      channel: 'sms',
    }
    const result = dedupeTransactions([a, b])
    expect(result.unique).toHaveLength(2)
    expect(result.duplicates).toHaveLength(0)
  })

  it('does NOT merge when no counterparties and no external_ref (CONSERVATIVE)', () => {
    // Same amount+direction+minute, but no identifying info → NOT merged.
    // A false merge would hide a real distinct transaction.
    const a: DedupableTxn = {
      id: 'txn-no-cp-a',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: null,
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      id: 'txn-no-cp-b',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:30+01:00', // same minute
      counterparty: null,
      externalRef: null,
      channel: 'sms',
    }
    const result = dedupeTransactions([a, b])
    expect(result.unique).toHaveLength(2)
    expect(result.duplicates).toHaveLength(0)
  })

  it('merges when heuristic signals match (amount+time+counterparty, no ref)', () => {
    const a: DedupableTxn = {
      id: 'txn-uber-manual',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      id: 'txn-uber-sms',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:01:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'sms',
    }
    const result = dedupeTransactions([a, b])
    expect(result.unique).toHaveLength(1)
    expect(result.duplicates).toHaveLength(1)
    expect(result.duplicates[0].basis).toBe('heuristic')
    // Richer channel (sms > manual) is kept.
    expect(result.unique[0].id).toBe('txn-uber-sms')
  })

  it('merges heuristic near-misses across minute buckets (within 5 min)', () => {
    // Different minute buckets → different hashes, but within 5 min with the
    // same amount+dir+counterparty → still ONE transaction.
    const a: DedupableTxn = {
      id: 'txn-minute-59',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:59+01:00', // bucket 10:00
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'manual',
    }
    const b: DedupableTxn = {
      id: 'txn-minute-01',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:01:01+01:00', // bucket 10:01
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'sms',
    }
    // Confirm the hashes differ (different minute buckets) yet they are dups.
    expect(computeDedupHash(a).hash).not.toBe(computeDedupHash(b).hash)
    expect(areDuplicates(a, b)).toBe(true)

    const result = dedupeTransactions([a, b])
    expect(result.unique).toHaveLength(1)
    expect(result.duplicates).toHaveLength(1)
    expect(result.duplicates[0].basis).toBe('heuristic')
  })

  it('deterministic ordering: earliest occurredAt kept when all else equal', () => {
    const later: DedupableTxn = {
      id: 'txn-later',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:01:00+01:00',
      counterparty: 'UBER',
      externalRef: 'REF123456789',
      channel: 'sms',
    }
    const earlier: DedupableTxn = {
      ...later,
      id: 'txn-earlier',
      occurredAt: '2026-07-01T10:00:00+01:00',
    }
    // Same ref/channel/fields → tie broken by earliest occurredAt.
    const result = dedupeTransactions([later, earlier])
    expect(result.unique).toHaveLength(1)
    expect(result.unique[0].id).toBe('txn-earlier')
  })

  it('three duplicates across channels → keeps one (receipt), drops two', () => {
    const receipt: DedupableTxn = {
      id: 'txn-1',
      direction: 'credit',
      amountCents: 420_000,
      currency: 'NGN',
      occurredAt: '2026-07-02T11:26:21+01:00',
      counterparty: 'Transfer',
      externalRef: SESSION_ID,
      channel: 'receipt',
    }
    const sms: DedupableTxn = {
      ...receipt,
      id: 'txn-2',
      externalRef: `CPWInward:${SESSION_ID}`,
      channel: 'sms',
    }
    const whatsapp: DedupableTxn = {
      ...receipt,
      id: 'txn-3',
      channel: 'whatsapp',
    }
    const result = dedupeTransactions([sms, whatsapp, receipt])
    expect(result.unique).toHaveLength(1)
    expect(result.duplicates).toHaveLength(2)
    expect(result.unique[0].channel).toBe('receipt')
    // Every dropped record points at the SAME kept record.
    expect(result.duplicates.every((d) => d.kept.id === 'txn-1')).toBe(true)
  })

  it('prefers the record with more populated fields when channel ties', () => {
    const sparse: DedupableTxn = {
      id: undefined, // no id
      direction: 'credit',
      amountCents: 420_000,
      currency: 'NGN',
      occurredAt: '2026-07-02T11:26:21+01:00',
      counterparty: null, // no counterparty
      externalRef: SESSION_ID,
      channel: 'sms',
    }
    const rich: DedupableTxn = {
      id: 'txn-rich',
      direction: 'credit',
      amountCents: 420_000,
      currency: 'NGN',
      occurredAt: '2026-07-02T11:26:21+01:00',
      counterparty: 'Transfer from external',
      externalRef: SESSION_ID,
      channel: 'sms', // same channel → field count breaks the tie
    }
    const result = dedupeTransactions([sparse, rich])
    expect(result.unique).toHaveLength(1)
    expect(result.unique[0].id).toBe('txn-rich')
  })

  it('empty input → empty result', () => {
    const result = dedupeTransactions([])
    expect(result.unique).toHaveLength(0)
    expect(result.duplicates).toHaveLength(0)
  })

  it('single txn → no duplicates', () => {
    const result = dedupeTransactions([OPAY_RECEIPT_4200])
    expect(result.unique).toHaveLength(1)
    expect(result.duplicates).toHaveLength(0)
  })

  it('preserves distinct transactions that merely share an amount', () => {
    const uber: DedupableTxn = {
      id: 'txn-uber',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:00+01:00',
      counterparty: 'UBER NIGERIA',
      externalRef: null,
      channel: 'sms',
    }
    const bolt: DedupableTxn = {
      id: 'txn-bolt',
      direction: 'debit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:01:00+01:00',
      counterparty: 'BOLT LAGOS',
      externalRef: null,
      channel: 'sms',
    }
    const income: DedupableTxn = {
      id: 'txn-income',
      direction: 'credit',
      amountCents: 500_000,
      currency: 'NGN',
      occurredAt: '2026-07-01T10:00:30+01:00',
      counterparty: 'UBER NIGERIA', // same name, but a CREDIT — different txn
      externalRef: null,
      channel: 'sms',
    }
    const result = dedupeTransactions([uber, bolt, income])
    expect(result.unique).toHaveLength(3)
    expect(result.duplicates).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// REGRESSION — the two legs of one transfer share a reference.
//
// Found by running the real pipeline over a forwarded pair of alerts: a £150 move
// between the user's own accounts arrived as a debit and a credit carrying the same
// bank reference, and one leg was silently dropped as a duplicate.
//
// The damage was not "one row missing". The netting layer needs BOTH legs to confirm
// a self-transfer; with one gone the survivor was an unpaired debit, which is held
// for review as a possible transfer rather than excluded from spending. The same
// shape hides money in the refund case: a credit that reverses a charge routinely
// carries the charge's own reference, so the reversal would vanish and the original
// charge would stand alone.
//
// `computeDedupHash` already keyed its external-ref basis on
// `direction|reference|currency`. `areDuplicates` did not check direction at all, so
// the hash and the predicate disagreed about what a duplicate was.
// ---------------------------------------------------------------------------

describe('areDuplicates — external_ref does NOT override direction', () => {
  const TRANSFER_REF = 'SAVINGS-77192'

  const debitLeg: DedupableTxn = {
    id: 'txn-out',
    direction: 'debit',
    amountCents: 15_000,
    currency: 'GBP',
    occurredAt: '2026-08-19T09:14:00+01:00',
    counterparty: 'PRIYA RAGHAVAN',
    externalRef: TRANSFER_REF,
    channel: 'sms',
  }

  const creditLeg: DedupableTxn = {
    ...debitLeg,
    id: 'txn-in',
    direction: 'credit',
  }

  it('a debit and a credit sharing a reference are NOT duplicates', () => {
    expect(areDuplicates(debitLeg, creditLeg)).toBe(false)
    // Symmetric — the argument order must not decide it.
    expect(areDuplicates(creditLeg, debitLeg)).toBe(false)
  })

  it('both legs survive dedup, so netting can still pair them', () => {
    const result = dedupeTransactions([debitLeg, creditLeg])
    expect(result.unique).toHaveLength(2)
    expect(result.duplicates).toHaveLength(0)
    expect(result.unique.map((t) => t.direction).sort()).toEqual(['credit', 'debit'])
  })

  it('the hash agrees: same reference, opposite direction → different keys', () => {
    const out = computeDedupHash(debitLeg)
    const back = computeDedupHash(creditLeg)
    expect(out.basis).toBe('external_ref')
    expect(back.basis).toBe('external_ref')
    expect(out.hash).not.toBe(back.hash)
  })

  it('a refund carrying the original charge reference is kept, not swallowed', () => {
    const charge: DedupableTxn = {
      id: 'txn-charge',
      direction: 'debit',
      amountCents: 4_299,
      currency: 'GBP',
      occurredAt: '2026-08-10T14:02:00+01:00',
      counterparty: 'ASOS.COM',
      externalRef: 'MZ-4471902',
      channel: 'sms',
    }
    const refund: DedupableTxn = { ...charge, id: 'txn-refund', direction: 'credit', occurredAt: '2026-08-14T11:20:00+01:00' }
    const result = dedupeTransactions([charge, refund])
    expect(result.unique).toHaveLength(2)
  })

  it('same reference AND same direction still collapses — the case this test does not weaken', () => {
    const fromSms: DedupableTxn = { ...debitLeg, id: 'txn-sms', channel: 'sms' }
    const fromEmail: DedupableTxn = {
      ...debitLeg,
      id: 'txn-email',
      channel: 'whatsapp',
      counterparty: 'Priya Raghavan (savings)',
    }
    expect(areDuplicates(fromSms, fromEmail)).toBe(true)
    expect(dedupeTransactions([fromSms, fromEmail]).unique).toHaveLength(1)
  })
})
