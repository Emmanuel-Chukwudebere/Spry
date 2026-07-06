/**
 * tests/ingest-pipeline.test.ts
 *
 * R7 — Ingestion pipeline integration tests.
 *
 * NO network, NO DB. The R3 extractors and the persist sink are injected fakes;
 * `now` is injected for determinism. We compose real R4 (netting) + R5 (dedup)
 * behind the pipeline and assert the two load-bearing contracts:
 *   1. credit→income / debit→expense mapping (transfers keep type, isTransfer=true).
 *   2. dedup_hash persisted ONLY for external_ref basis (heuristic → null).
 */

import { describe, it, expect, vi } from 'vitest'
import {
  ingest,
  DEFAULT_AUTO_SAVE_THRESHOLD,
  type RawCapture,
  type IngestContext,
  type PipelineDeps,
  type PreparedTxn,
  type RawCaptureRecord,
} from '@/lib/ingest/pipeline'
import type { ExtractedTransaction } from '@/lib/ai/schemas'
import { deriveOwnerNameVariants, type OwnAccount } from '@/lib/intelligence/accounts'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const NOW = '2026-07-05T12:00:00.000Z'
const nowFn = () => NOW

const OWNER_NAMES = deriveOwnerNameVariants('CHUKWUDEBERE EMMANUEL ONYINYECHI')

const FIRSTBANK: OwnAccount = {
  id: 'acct-firstbank',
  institution: 'First Bank',
  accountRef: '3154061491',
  ownerNames: OWNER_NAMES,
}
const OPAY: OwnAccount = {
  id: 'acct-opay',
  institution: 'Opay',
  accountRef: null,
  ownerNames: OWNER_NAMES,
}

const CATEGORIES = [
  { id: 'cat-transport', name: 'transport' },
  { id: 'cat-bankfee', name: 'bank_fee' },
  { id: 'cat-food', name: 'food' },
]

const BASE_CTX: IngestContext = {
  ownAccounts: [FIRSTBANK, OPAY],
  categories: CATEGORIES,
  today: '2026-07-05',
}

/** Build a valid ExtractedTransaction with sensible defaults. */
function makeExtracted(
  over: Partial<ExtractedTransaction> = {},
): ExtractedTransaction {
  return {
    direction: 'debit',
    amount_cents: 500_000,
    currency: 'NGN',
    occurred_at: '2026-07-02T11:26:21+01:00',
    balance_after_cents: null,
    counterparty: null,
    channel: 'sms',
    external_ref: null,
    rail_or_code: null,
    category: null,
    is_self_transfer: false,
    confidence: 0.92,
    notes: '',
    ...over,
  }
}

/** Deps whose text extractor returns a fixed batch. */
function textDeps(
  batch: ExtractedTransaction[],
  extra: Partial<PipelineDeps> = {},
): PipelineDeps {
  return { extractText: vi.fn().mockResolvedValue(batch), now: nowFn, ...extra }
}

// ---------------------------------------------------------------------------
// 1. SMS text → one expense prepared, debit→expense, source='sms'
// ---------------------------------------------------------------------------

describe('ingest — SMS text single expense', () => {
  it('maps a debit to an expense and stamps source=sms', async () => {
    const extracted = makeExtracted({
      direction: 'debit',
      amount_cents: 5_375,
      counterparty: 'CPY CHARGES',
      category: 'bank_fee',
      confidence: 0.9,
    })
    const raw: RawCapture = {
      userId: 'user-1',
      channel: 'sms',
      rawText:
        'Debit: 315XXXX491 Amt: NGN53.75 Date: 02-JUL-2026 08:34:56 Desc: CPY CHARGES.',
    }
    const deps = textDeps([extracted])

    const result = await ingest(raw, BASE_CTX, deps)

    expect(result.prepared).toHaveLength(1)
    const p = result.prepared[0]
    expect(p.type).toBe('expense')
    expect(p.amountCents).toBe(5_375)
    expect(p.source).toBe('sms')
    expect(p.userId).toBe('user-1')
    expect(p.occurredOn).toBe('2026-07-02')
    expect(p.categoryId).toBe('cat-bankfee')
    expect(p.isTransfer).toBe(false)
    expect(deps.extractText).toHaveBeenCalledOnce()
  })
})

// ---------------------------------------------------------------------------
// 2. Real ₦10,000 First Bank → Opay pair → both legs isTransfer, linked, excluded
// ---------------------------------------------------------------------------

describe('ingest — ₦10,000 First Bank → Opay self-transfer', () => {
  it('flags both legs isTransfer=true, links them in one group', async () => {
    const debitLeg = makeExtracted({
      direction: 'debit',
      amount_cents: 1_000_000,
      counterparty: 'FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O',
      occurred_at: '2026-06-30T19:40:53+01:00',
      confidence: 0.9,
    })
    const creditLeg = makeExtracted({
      direction: 'credit',
      amount_cents: 1_000_000,
      counterparty: 'CHUKWUDEBERE EMMANUEL ONYINYECHI',
      occurred_at: '2026-06-30T19:41:10+01:00',
      confidence: 0.9,
    })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 'batch' }

    const result = await ingest(raw, BASE_CTX, textDeps([debitLeg, creditLeg]))

    expect(result.prepared).toHaveLength(2)
    const debit = result.prepared.find((p) => p.type === 'expense')!
    const credit = result.prepared.find((p) => p.type === 'income')!

    expect(debit.isTransfer).toBe(true)
    expect(credit.isTransfer).toBe(true)
    expect(debit.transferGroupId).not.toBeNull()
    expect(debit.transferGroupId).toBe(credit.transferGroupId)

    // Both legs carry isTransfer=true, the flag R4/R6 use to exclude them from
    // income/expense totals — so the pair nets out of spend.
    const nonTransferIncome = result.prepared
      .filter((p) => !p.isTransfer && p.type === 'income')
      .reduce((s, p) => s + p.amountCents, 0)
    const nonTransferExpense = result.prepared
      .filter((p) => !p.isTransfer && p.type === 'expense')
      .reduce((s, p) => s + p.amountCents, 0)
    expect(nonTransferIncome).toBe(0)
    expect(nonTransferExpense).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// 3. ₦4,200 receipt + matching SMS (same external_ref) → deduped to ONE; hash SET
// ---------------------------------------------------------------------------

describe('ingest — cross-source dedup by external_ref', () => {
  it('collapses two same-ref legs to one and SETS dedup_hash', async () => {
    const sessionId = '100004260702102620164199087292'
    const receiptLeg = makeExtracted({
      direction: 'credit',
      amount_cents: 420_000,
      counterparty: 'CHUKWUDEBERE EMMANUEL ONYINYECHI',
      external_ref: sessionId,
      occurred_at: '2026-07-02T11:26:14+01:00',
      category: null,
      confidence: 0.95,
    })
    const smsLeg = makeExtracted({
      direction: 'credit',
      amount_cents: 420_000,
      counterparty: null,
      external_ref: `CPWInward:${sessionId}`,
      occurred_at: '2026-07-02T11:26:21+01:00',
      category: null,
      confidence: 0.9,
    })
    const raw: RawCapture = { userId: 'u', channel: 'receipt', imageBase64: 'x' }
    const deps: PipelineDeps = {
      extractImage: vi.fn().mockResolvedValue([receiptLeg, smsLeg]),
      now: nowFn,
    }

    const result = await ingest(raw, BASE_CTX, deps)

    expect(result.prepared).toHaveLength(1)
    expect(result.duplicatesDropped).toBe(1)
    // external_ref basis → dedup_hash MUST be set (the DB unique-index backstop).
    expect(result.prepared[0].dedupHash).not.toBeNull()
    expect(typeof result.prepared[0].dedupHash).toBe('string')
    expect(result.prepared[0].dedupHash).toHaveLength(64)
  })
})

// ---------------------------------------------------------------------------
// 4. Heuristic-only match → dedup_hash NULL
// ---------------------------------------------------------------------------

describe('ingest — heuristic dedup leaves dedup_hash NULL', () => {
  it('dedupes by amount+time+counterparty but persists NO hash', async () => {
    const legA = makeExtracted({
      direction: 'debit',
      amount_cents: 300_000,
      counterparty: 'UBER',
      external_ref: null,
      occurred_at: '2026-07-02T09:00:10+01:00',
      confidence: 0.9,
    })
    const legB = makeExtracted({
      direction: 'debit',
      amount_cents: 300_000,
      counterparty: 'UBER',
      external_ref: null,
      occurred_at: '2026-07-02T09:00:40+01:00', // same minute bucket, compatible
      confidence: 0.9,
    })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 'batch' }

    const result = await ingest(raw, BASE_CTX, textDeps([legA, legB]))

    expect(result.prepared).toHaveLength(1)
    expect(result.duplicatesDropped).toBe(1)
    // heuristic basis → dedup_hash NULL so the DB index can't force-merge distinct txns.
    expect(result.prepared[0].dedupHash).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 5. High-confidence → 'auto'; low → 'pending'
// ---------------------------------------------------------------------------

describe('ingest — confidence gate', () => {
  it('auto-saves a high-confidence txn (>= threshold)', async () => {
    const hi = makeExtracted({ confidence: 0.95, counterparty: 'MERCHANT X' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([hi]))
    expect(result.prepared[0].reviewStatus).toBe('auto')
    expect(result.autoSaved).toHaveLength(1)
    expect(result.pending).toHaveLength(0)
  })

  it('routes a low-confidence txn to pending review', async () => {
    const lo = makeExtracted({ confidence: 0.5, counterparty: 'MERCHANT Y' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([lo]))
    expect(result.prepared[0].reviewStatus).toBe('pending')
    expect(result.pending).toHaveLength(1)
    expect(result.autoSaved).toHaveLength(0)
  })

  it('respects a custom autoSaveThreshold in ctx', async () => {
    const mid = makeExtracted({ confidence: 0.7, counterparty: 'MERCHANT Z' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const ctx: IngestContext = { ...BASE_CTX, autoSaveThreshold: 0.6 }
    const result = await ingest(raw, ctx, textDeps([mid]))
    expect(result.prepared[0].reviewStatus).toBe('auto')
  })

  it('default threshold is 0.85', () => {
    expect(DEFAULT_AUTO_SAVE_THRESHOLD).toBe(0.85)
  })
})

// ---------------------------------------------------------------------------
// 6. category name→id; unknown → null
// ---------------------------------------------------------------------------

describe('ingest — category name→id mapping', () => {
  it('maps a known category name to its id (case-insensitive)', async () => {
    const t = makeExtracted({ category: 'Transport', counterparty: 'BOLT' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([t]))
    expect(result.prepared[0].categoryId).toBe('cat-transport')
  })

  it('returns null for an unknown category (never invents one)', async () => {
    const t = makeExtracted({ category: 'crypto_gambling', counterparty: 'X' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([t]))
    expect(result.prepared[0].categoryId).toBeNull()
  })

  it('returns null when the model supplies no category', async () => {
    const t = makeExtracted({ category: null, counterparty: 'X' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([t]))
    expect(result.prepared[0].categoryId).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 7. inbound non-transfer credit → income
// ---------------------------------------------------------------------------

describe('ingest — inbound external credit → income', () => {
  it('maps a credit from a third party to income, not a transfer', async () => {
    const t = makeExtracted({
      direction: 'credit',
      amount_cents: 420_000,
      counterparty: 'ECART INTERNET SERVICES', // unrelated third party
      external_ref: '100004260702102620164199087292',
      occurred_at: '2026-07-02T11:26:21+01:00',
      confidence: 0.9,
    })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([t]))

    expect(result.prepared).toHaveLength(1)
    expect(result.prepared[0].type).toBe('income')
    expect(result.prepared[0].isTransfer).toBe(false)
    expect(result.prepared[0].transferGroupId).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 8. deps.persist is called with prepared rows + raw-capture audit record
// ---------------------------------------------------------------------------

describe('ingest — persistence delegation', () => {
  it('calls deps.persist with the prepared rows and the raw-capture record', async () => {
    const persist = vi.fn().mockResolvedValue(undefined)
    const t = makeExtracted({ confidence: 0.9, counterparty: 'X', category: 'food' })
    const raw: RawCapture = { userId: 'user-42', channel: 'sms', rawText: 'hello' }
    const deps = textDeps([t], { persist })

    const result = await ingest(raw, BASE_CTX, deps)

    expect(persist).toHaveBeenCalledOnce()
    const [rowsArg, rawArg] = persist.mock.calls[0] as [
      PreparedTxn[],
      RawCaptureRecord,
    ]
    expect(rowsArg).toBe(result.prepared)
    expect(rowsArg).toHaveLength(1)
    expect(rawArg.userId).toBe('user-42')
    expect(rawArg.channel).toBe('sms')
    expect(rawArg.rawText).toBe('hello')
    expect(rawArg.model).toBe('mistral-small-latest')
    expect(rawArg.confidence).toBe(0.9)
    expect(rawArg.capturedAt).toBe(NOW)
  })

  it('does not throw when persist is omitted (prepare-only mode)', async () => {
    const t = makeExtracted({ confidence: 0.9, counterparty: 'X' })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([t]))
    expect(result.prepared).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// 9. Self-transfer-uncertain routing: unpaired single leg → review even at high confidence
// ---------------------------------------------------------------------------

describe('ingest — self-transfer-uncertain routing', () => {
  it('routes a single high-conf leg with self-transfer signal to pending when unpaired', async () => {
    // A single leg, high confidence, counterparty matches own account → self-transfer signal
    // but NO opposite leg in batch → no pairing → uncertain. Must route to review.
    const leg = makeExtracted({
      direction: 'debit',
      amount_cents: 500_000,
      counterparty: 'CHUKWUDEBERE EMMANUEL ONYINYECHI', // matches OWNER_NAMES
      confidence: 0.95, // above threshold
      occurred_at: '2026-07-02T14:00:00+01:00',
    })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([leg]))

    expect(result.prepared).toHaveLength(1)
    expect(result.prepared[0].confidence).toBe(0.95)
    expect(result.prepared[0].isTransfer).toBe(false) // NOT paired
    expect(result.prepared[0].reviewStatus).toBe('pending') // conservative: force review
    expect(result.autoSaved).toHaveLength(0)
    expect(result.pending).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// 10. occurredOn timezone conversion — near-midnight cross-tz case
// ---------------------------------------------------------------------------

describe('ingest — occurredOn timezone conversion', () => {
  it('converts occurred_at to the user timezone for occurredOn extraction', async () => {
    // 2026-07-02T23:30:00-05:00 (CDT) → Africa/Lagos (WAT, +01:00) → 2026-07-03 (next day)
    const t = makeExtracted({
      direction: 'debit',
      amount_cents: 10_000,
      counterparty: 'MERCHANT',
      occurred_at: '2026-07-02T23:30:00-05:00', // 23:30 in CDT → 05:30 next day in WAT
      confidence: 0.9,
    })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const ctx: IngestContext = { ...BASE_CTX, timezone: 'Africa/Lagos' }
    const result = await ingest(raw, ctx, textDeps([t]))

    expect(result.prepared).toHaveLength(1)
    expect(result.prepared[0].occurredOn).toBe('2026-07-03') // next day in WAT
  })

  it('returns a bare YYYY-MM-DD occurred_at as-is', async () => {
    const t = makeExtracted({
      occurred_at: '2026-07-05', // bare date, no time/tz
      confidence: 0.9,
    })
    const raw: RawCapture = { userId: 'u', channel: 'sms', rawText: 't' }
    const result = await ingest(raw, BASE_CTX, textDeps([t]))

    expect(result.prepared[0].occurredOn).toBe('2026-07-05')
  })
})

// ---------------------------------------------------------------------------
// 11. Channel routing + input validation (guards)
// ---------------------------------------------------------------------------

describe('ingest — channel routing', () => {
  it('routes receipt channel to the image extractor', async () => {
    const t = makeExtracted({ channel: 'receipt', counterparty: 'SHOP' })
    const extractImage = vi.fn().mockResolvedValue([t])
    const raw: RawCapture = { userId: 'u', channel: 'receipt', imageBase64: 'b64' }
    await ingest(raw, BASE_CTX, { extractImage, now: nowFn })
    expect(extractImage).toHaveBeenCalledOnce()
    expect(extractImage.mock.calls[0][0]).toBe('b64')
  })

  it('routes voice channel to the audio extractor', async () => {
    const t = makeExtracted({ channel: 'voice', counterparty: 'MOM' })
    const extractAudio = vi.fn().mockResolvedValue([t])
    const blob = new Blob(['a'], { type: 'audio/webm' })
    const raw: RawCapture = { userId: 'u', channel: 'voice', audio: blob }
    await ingest(raw, BASE_CTX, { extractAudio, now: nowFn })
    expect(extractAudio).toHaveBeenCalledOnce()
  })

  it('throws when a receipt capture has no imageBase64', async () => {
    const raw: RawCapture = { userId: 'u', channel: 'receipt' }
    await expect(ingest(raw, BASE_CTX, { now: nowFn })).rejects.toThrow(
      /requires imageBase64/,
    )
  })

  it('throws when a text capture has no rawText', async () => {
    const raw: RawCapture = { userId: 'u', channel: 'sms' }
    await expect(ingest(raw, BASE_CTX, { now: nowFn })).rejects.toThrow(
      /requires rawText/,
    )
  })
})
