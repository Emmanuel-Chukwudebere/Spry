/**
 * tests/ai-extract.test.ts
 *
 * Vitest unit tests for the Mistral extraction service.
 * NO network calls — chatJSON and transcribeAudio are fully injected fakes.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  extractFromText,
  extractFromImage,
  extractFromAudio,
  EXTRACTION_MODEL,
} from '@/lib/ai/extract'
import type { ExtractContext, ExtractDeps } from '@/lib/ai/extract'
import type { ContentPart } from '@/lib/ai/mistral'
import { SAMPLE_CAPTURES } from './fixtures/samples'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TODAY = '2026-07-03'

const BASE_CTX: ExtractContext = {
  today: TODAY,
  country: 'NG',
  categories: ['transport', 'bank_fee', 'transfer', 'food'],
  ownAccounts: ['315XXXX491'],
}

/** A valid single ExtractedTransaction matching SAMPLE_CAPTURES[0] */
const VALID_SINGLE = {
  direction: 'credit',
  amount_cents: 420000,
  currency: 'NGN',
  occurred_at: '2026-07-02T11:26:21+01:00',
  balance_after_cents: 434639,
  counterparty: null,
  channel: 'sms',
  external_ref: '100004260702102620164199087292',
  rail_or_code: 'CPWInward',
  category: 'transfer',
  is_self_transfer: false,
  confidence: 0.92,
  notes: '',
}

/** A valid batch response with two transactions (voice fixture) */
const VALID_BATCH = {
  transactions: [
    {
      direction: 'debit',
      amount_cents: 500000,
      currency: 'NGN',
      occurred_at: '2026-07-03T00:00:00+01:00',
      balance_after_cents: null,
      counterparty: null,
      channel: 'voice',
      external_ref: null,
      rail_or_code: null,
      category: 'transport',
      is_self_transfer: false,
      confidence: 0.85,
      notes: 'Amount from voice: 5000 Naira',
    },
    {
      direction: 'debit',
      amount_cents: 1000000,
      currency: 'NGN',
      occurred_at: '2026-07-03T00:00:00+01:00',
      balance_after_cents: null,
      counterparty: 'mom',
      channel: 'voice',
      external_ref: null,
      rail_or_code: null,
      category: 'transfer',
      is_self_transfer: false,
      confidence: 0.8,
      notes: 'Sent 10K to mom',
    },
  ],
}

/** Schema-invalid response: negative amount */
const INVALID_NEGATIVE_AMOUNT = {
  direction: 'debit',
  amount_cents: -5000,
  currency: 'NGN',
  occurred_at: '2026-07-03',
  balance_after_cents: null,
  counterparty: null,
  channel: 'sms',
  external_ref: null,
  rail_or_code: null,
  category: null,
  is_self_transfer: false,
  confidence: 0.5,
  notes: '',
}

/** Schema-invalid response: bad direction value */
const INVALID_BAD_DIRECTION = {
  direction: 'incoming', // invalid — must be 'credit' | 'debit'
  amount_cents: 5000,
  currency: 'NGN',
  occurred_at: '2026-07-03',
  balance_after_cents: null,
  counterparty: null,
  channel: 'sms',
  external_ref: null,
  rail_or_code: null,
  category: null,
  is_self_transfer: false,
  confidence: 0.5,
  notes: '',
}

// ---------------------------------------------------------------------------
// Tests: extractFromText
// ---------------------------------------------------------------------------

describe('extractFromText', () => {
  it('returns validated ExtractedTransaction[] from a single-object model response', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_SINGLE)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    const result = await extractFromText(SAMPLE_CAPTURES[0].raw, BASE_CTX, deps)

    expect(result).toHaveLength(1)
    expect(result[0].direction).toBe('credit')
    expect(result[0].amount_cents).toBe(420000)
    expect(result[0].currency).toBe('NGN')
    expect(result[0].external_ref).toBe('100004260702102620164199087292')
    expect(result[0].rail_or_code).toBe('CPWInward')
  })

  it('returns validated ExtractedTransaction[] from a {transactions:[]} batch response', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_BATCH)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    const result = await extractFromText(SAMPLE_CAPTURES[5].raw, BASE_CTX, deps)

    expect(result).toHaveLength(2)
    expect(result[0].direction).toBe('debit')
    expect(result[0].amount_cents).toBe(500000)
    expect(result[1].counterparty).toBe('mom')
  })

  it('throws when model returns a negative amount_cents (schema-invalid)', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(INVALID_NEGATIVE_AMOUNT)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    await expect(
      extractFromText(SAMPLE_CAPTURES[0].raw, BASE_CTX, deps),
    ).rejects.toThrow(/schema validation failed/i)
  })

  it('throws when model returns a bad direction value (schema-invalid)', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(INVALID_BAD_DIRECTION)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    await expect(
      extractFromText(SAMPLE_CAPTURES[0].raw, BASE_CTX, deps),
    ).rejects.toThrow(/schema validation failed/i)
  })

  it('calls chatJSON with the correct system prompt (contains today date)', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_SINGLE)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    await extractFromText(SAMPLE_CAPTURES[0].raw, BASE_CTX, deps)

    expect(fakeChatJSON).toHaveBeenCalledOnce()
    const callArg = fakeChatJSON.mock.calls[0][0]
    expect(callArg.system).toContain(TODAY)
    expect(callArg.user).toBe(SAMPLE_CAPTURES[0].raw)
  })

  it('wraps a single-object batch edge case: {transactions:[item]} also works', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue({ transactions: [VALID_SINGLE] })
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    const result = await extractFromText(SAMPLE_CAPTURES[0].raw, BASE_CTX, deps)
    expect(result).toHaveLength(1)
    expect(result[0].amount_cents).toBe(420000)
  })
})

// ---------------------------------------------------------------------------
// Tests: extractFromImage
// ---------------------------------------------------------------------------

describe('extractFromImage', () => {
  it('calls chatJSON with vision content array containing an image_url part', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_SINGLE)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }
    const fakeBase64 = 'aGVsbG8=' // "hello" in base64

    await extractFromImage(fakeBase64, BASE_CTX, deps)

    expect(fakeChatJSON).toHaveBeenCalledOnce()
    const callArg = fakeChatJSON.mock.calls[0][0]

    // user should be an array (ContentPart[])
    expect(Array.isArray(callArg.user)).toBe(true)
    const parts = callArg.user as ContentPart[]

    // First part is text
    expect(parts[0].type).toBe('text')

    // Second part is image_url
    expect(parts[1].type).toBe('image_url')
    expect((parts[1] as { type: 'image_url'; image_url: string }).image_url).toContain(
      'data:image/png;base64,',
    )
    expect((parts[1] as { type: 'image_url'; image_url: string }).image_url).toContain(
      fakeBase64,
    )
  })

  it('returns validated ExtractedTransaction[] from image extraction', async () => {
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_SINGLE)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    const result = await extractFromImage('aGVsbG8=', BASE_CTX, deps)

    expect(result).toHaveLength(1)
    expect(result[0].direction).toBe('credit')
  })

  it('uses the receipt sample fixture label correctly (smoke test)', async () => {
    const receiptSample = SAMPLE_CAPTURES.find((s) => s.channel === 'receipt')
    expect(receiptSample).toBeDefined()

    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_SINGLE)
    const deps: ExtractDeps = { chatJSON: fakeChatJSON }

    // receipt sample raw is text description — pass as base64 for this test
    const result = await extractFromImage(
      Buffer.from(receiptSample!.raw).toString('base64'),
      BASE_CTX,
      deps,
    )

    expect(result).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// Tests: extractFromAudio
// ---------------------------------------------------------------------------

describe('extractFromAudio', () => {
  it('calls transcribeAudio then chatJSON in that order', async () => {
    const callOrder: string[] = []

    const fakeTranscribeAudio = vi.fn().mockImplementation(async () => {
      callOrder.push('transcribeAudio')
      return 'I spent 5,000 Naira on transport'
    })

    const fakeChatJSON = vi.fn().mockImplementation(async () => {
      callOrder.push('chatJSON')
      return VALID_SINGLE
    })

    const deps: ExtractDeps = { chatJSON: fakeChatJSON, transcribeAudio: fakeTranscribeAudio }
    const fakeBlob = new Blob(['audio data'], { type: 'audio/webm' })

    await extractFromAudio(fakeBlob, BASE_CTX, deps)

    expect(fakeTranscribeAudio).toHaveBeenCalledOnce()
    expect(fakeChatJSON).toHaveBeenCalledOnce()
    expect(callOrder).toEqual(['transcribeAudio', 'chatJSON'])
  })

  it('passes the transcript text to chatJSON as a string (not array)', async () => {
    const transcript = 'I spent 5,000 Naira on transport'

    const fakeTranscribeAudio = vi.fn().mockResolvedValue(transcript)
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_SINGLE)

    const deps: ExtractDeps = { chatJSON: fakeChatJSON, transcribeAudio: fakeTranscribeAudio }
    const fakeBlob = new Blob(['audio data'], { type: 'audio/webm' })

    await extractFromAudio(fakeBlob, BASE_CTX, deps)

    const callArg = fakeChatJSON.mock.calls[0][0]
    expect(callArg.user).toBe(transcript)
  })

  it('returns validated ExtractedTransaction[] from audio pipeline', async () => {
    const fakeTranscribeAudio = vi.fn().mockResolvedValue('audio transcript')
    const fakeChatJSON = vi.fn().mockResolvedValue(VALID_BATCH)

    const deps: ExtractDeps = { chatJSON: fakeChatJSON, transcribeAudio: fakeTranscribeAudio }
    const fakeBlob = new Blob(['audio data'], { type: 'audio/webm' })

    const result = await extractFromAudio(fakeBlob, BASE_CTX, deps)

    expect(result).toHaveLength(2)
    expect(result[0].channel).toBe('voice')
  })
})

// ---------------------------------------------------------------------------
// Tests: EXTRACTION_MODEL constant
// ---------------------------------------------------------------------------

describe('EXTRACTION_MODEL', () => {
  it('equals mistral-small-latest', () => {
    expect(EXTRACTION_MODEL).toBe('mistral-small-latest')
  })
})
