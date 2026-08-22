/**
 * tests/ingest-routes.test.ts
 *
 * R8 — Capture API route + persistence tests. NO live server, NO DB, NO network.
 *
 * Two layers under test:
 *   1. persistIngest(fakeClient, userId, result) — asserts the append-only
 *      raw_captures write, the autoSaved→transactions mapping (correct user_id +
 *      snake_case columns), that pending txns are NOT persisted, and that a
 *      dedup UNIQUE conflict (23505) is swallowed gracefully.
 *   2. handleCapture(request, parser, deps) — the route logic with injected
 *      createClient/getUser, getIngestContext, ingest, persistIngest, and the
 *      rate-limit seam. Asserts 401 / 429 / 400 / 422 / 200 + no-secret-leak.
 */

import { describe, it, expect, vi } from 'vitest'
import {
  persistIngest,
  type PersistSupabaseClient,
} from '@/lib/ingest/persist'
import {
  handleCapture,
  parseTextInput,
  parseReceiptInput,
  parseVoiceInput,
  type CaptureDeps,
  type IngestSupabaseClient,
} from '@/lib/ingest/http'
import type {
  IngestResult,
  PreparedTxn,
  RawCaptureRecord,
} from '@/lib/ingest/pipeline'

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

interface RecordedInsert {
  table: string
  values: Record<string, unknown>
}
interface RecordedUpdate {
  table: string
  values: Record<string, unknown>
  eq: [string, unknown]
}

interface FakeClientOptions {
  /** id returned by raw_captures insert. */
  rawCaptureId?: string
  /** ids returned in order by successive transactions inserts. */
  txnIds?: string[]
  /**
   * If set, the Nth transactions insert (0-based) yields a 23505.
   * mode 'return' → resolves { error:{code} }; 'throw' → rejects with {code}.
   */
  conflictAt?: { index: number; mode: 'return' | 'throw' }
}

/**
 * A recording fake Supabase client implementing exactly the chain persist.ts
 * uses: from().insert().select('id').single() and from().update().eq().
 */
function makeFakeClient(opts: FakeClientOptions = {}) {
  const inserts: RecordedInsert[] = []
  const updates: RecordedUpdate[] = []
  const rawCaptureId = opts.rawCaptureId ?? 'raw-cap-1'
  const txnIds = [...(opts.txnIds ?? [])]
  let txnInsertCount = 0

  const client = {
    from(table: string) {
      return {
        insert(values: Record<string, unknown>) {
          inserts.push({ table, values })
          const thisTxnIndex = table === 'transactions' ? txnInsertCount++ : -1
          return {
            select(_columns?: string) {
              return {
                async single() {
                  if (table === 'raw_captures') {
                    return { data: { id: rawCaptureId }, error: null }
                  }
                  // transactions
                  if (
                    opts.conflictAt &&
                    opts.conflictAt.index === thisTxnIndex
                  ) {
                    if (opts.conflictAt.mode === 'throw') {
                      throw { code: '23505', message: 'duplicate key' }
                    }
                    return { data: null, error: { code: '23505', message: 'duplicate key' } }
                  }
                  const id = txnIds.shift() ?? `txn-${thisTxnIndex}`
                  return { data: { id }, error: null }
                },
              }
            },
          }
        },
        update(values: Record<string, unknown>) {
          return {
            async eq(column: string, value: unknown) {
              updates.push({ table, values, eq: [column, value] })
              return { data: null, error: null }
            },
          }
        },
      }
    },
  }

  return { client: client as unknown as PersistSupabaseClient, inserts, updates }
}

// ---------------------------------------------------------------------------
// IngestResult fixtures
// ---------------------------------------------------------------------------

function makePrepared(over: Partial<PreparedTxn> = {}): PreparedTxn {
  return {
    userId: 'user-1',
    accountId: null,
    amountCents: 500_000,
    currency: 'NGN',
    type: 'expense',
    categoryId: 'cat-food',
    counterparty: 'SHOPRITE',
    merchant: 'SHOPRITE',
    occurredOn: '2026-07-02',
    source: 'sms',
    isTransfer: false,
    transferGroupId: null,
    externalRef: 'ref-123',
    dedupHash: 'a'.repeat(64),
    confidence: 0.95,
    reviewStatus: 'auto',
    ...over,
  }
}

function makeRawCapture(over: Partial<RawCaptureRecord> = {}): RawCaptureRecord {
  return {
    userId: 'user-1',
    channel: 'sms',
    rawText: 'Debit NGN5000 at SHOPRITE',
    mediaPath: null,
    model: 'mistral-small-latest',
    confidence: 0.95,
    capturedAt: '2026-07-05T12:00:00.000Z',
    ...over,
  }
}

function makeResult(over: Partial<IngestResult> = {}): IngestResult {
  const auto = over.autoSaved ?? [makePrepared()]
  const pending = over.pending ?? []
  return {
    prepared: over.prepared ?? [...auto, ...pending],
    autoSaved: auto,
    pending,
    duplicatesDropped: over.duplicatesDropped ?? 0,
    rawCapture: over.rawCapture ?? makeRawCapture(),
  }
}

// ===========================================================================
// persistIngest
// ===========================================================================

describe('persistIngest — audit + auto-save mapping', () => {
  it('writes the raw_captures audit row FIRST, before any transaction', async () => {
    const { client, inserts } = makeFakeClient()
    await persistIngest(client, 'user-1', makeResult())
    expect(inserts[0].table).toBe('raw_captures')
    const rawRow = inserts[0].values
    expect(rawRow.user_id).toBe('user-1')
    expect(rawRow.channel).toBe('sms')
    expect(rawRow.raw_text).toBe('Debit NGN5000 at SHOPRITE')
    expect(rawRow.model).toBe('mistral-small-latest')
    expect(rawRow.confidence).toBe(0.95)
  })

  it('inserts ONLY autoSaved txns with correct user_id + mapped columns', async () => {
    const auto = makePrepared({
      amountCents: 5_375,
      type: 'expense',
      categoryId: 'cat-bankfee',
      counterparty: 'CPY CHARGES',
      merchant: 'CPY CHARGES',
      occurredOn: '2026-07-02',
      source: 'sms',
      isTransfer: false,
      transferGroupId: null,
      externalRef: 'ext-9',
      dedupHash: 'b'.repeat(64),
      confidence: 0.9,
      reviewStatus: 'auto',
    })
    const { client, inserts } = makeFakeClient({ txnIds: ['txn-new'] })

    const res = await persistIngest(client, 'user-42', makeResult({ autoSaved: [auto] }))

    const txnInserts = inserts.filter((i) => i.table === 'transactions')
    expect(txnInserts).toHaveLength(1)
    const row = txnInserts[0].values
    // user_id comes from the trusted userId arg, not from the PreparedTxn.
    expect(row.user_id).toBe('user-42')
    expect(row.account_id).toBeNull()
    expect(row.amount_cents).toBe(5_375)
    expect(row.currency).toBe('NGN')
    expect(row.type).toBe('expense')
    expect(row.category_id).toBe('cat-bankfee')
    expect(row.merchant).toBe('CPY CHARGES')
    expect(row.counterparty).toBe('CPY CHARGES')
    expect(row.occurred_on).toBe('2026-07-02')
    expect(row.note).toBeNull()
    expect(row.source).toBe('sms')
    expect(row.is_transfer).toBe(false)
    expect(row.transfer_group_id).toBeNull()
    expect(row.external_ref).toBe('ext-9')
    expect(row.dedup_hash).toBe('b'.repeat(64))
    expect(row.confidence).toBe(0.9)
    expect(row.review_status).toBe('auto')
    expect(res.savedIds).toEqual(['txn-new'])
    expect(res.rawCaptureId).toBe('raw-cap-1')
  })

  it('does NOT persist pending txns (they await a confirm route)', async () => {
    const auto = makePrepared({ reviewStatus: 'auto' })
    const pending = makePrepared({
      reviewStatus: 'pending',
      counterparty: 'UNSURE',
      confidence: 0.4,
    })
    const { client, inserts } = makeFakeClient({ txnIds: ['txn-auto'] })

    const res = await persistIngest(
      client,
      'user-1',
      makeResult({ autoSaved: [auto], pending: [pending] }),
    )

    const txnInserts = inserts.filter((i) => i.table === 'transactions')
    expect(txnInserts).toHaveLength(1) // only the auto one
    expect(txnInserts[0].values.review_status).toBe('auto')
    expect(res.savedIds).toEqual(['txn-auto'])
  })

  it('always writes the audit row even when there are 0 autoSaved txns', async () => {
    const { client, inserts } = makeFakeClient()
    const res = await persistIngest(
      client,
      'user-1',
      makeResult({ autoSaved: [], pending: [makePrepared({ reviewStatus: 'pending' })] }),
    )
    expect(inserts.filter((i) => i.table === 'raw_captures')).toHaveLength(1)
    expect(inserts.filter((i) => i.table === 'transactions')).toHaveLength(0)
    expect(res.savedIds).toEqual([])
  })

  it('back-links parsed_transaction_id when exactly ONE txn was saved', async () => {
    const { client, updates } = makeFakeClient({ txnIds: ['txn-only'] })
    await persistIngest(client, 'user-1', makeResult({ autoSaved: [makePrepared()] }))
    expect(updates).toHaveLength(1)
    expect(updates[0].table).toBe('raw_captures')
    expect(updates[0].values.parsed_transaction_id).toBe('txn-only')
    expect(updates[0].eq).toEqual(['id', 'raw-cap-1'])
  })

  it('does NOT back-link when multiple txns were saved', async () => {
    const { client, updates } = makeFakeClient({ txnIds: ['t1', 't2'] })
    await persistIngest(
      client,
      'user-1',
      makeResult({ autoSaved: [makePrepared(), makePrepared()] }),
    )
    expect(updates).toHaveLength(0)
  })

  it('swallows a dedup UNIQUE conflict returned as error.code 23505 (no throw)', async () => {
    const { client, inserts } = makeFakeClient({
      conflictAt: { index: 0, mode: 'return' },
    })
    const res = await persistIngest(client, 'user-1', makeResult({ autoSaved: [makePrepared()] }))
    // insert was attempted, conflict → skipped, no id, no throw
    expect(inserts.filter((i) => i.table === 'transactions')).toHaveLength(1)
    expect(res.savedIds).toEqual([])
    expect(res.rawCaptureId).toBe('raw-cap-1')
  })

  it('swallows a dedup UNIQUE conflict THROWN with code 23505 (no throw)', async () => {
    const { client } = makeFakeClient({ conflictAt: { index: 0, mode: 'throw' } })
    const res = await persistIngest(client, 'user-1', makeResult({ autoSaved: [makePrepared()] }))
    expect(res.savedIds).toEqual([])
  })

  it('persists the non-conflicting txn when one of two conflicts', async () => {
    const { client } = makeFakeClient({
      txnIds: ['kept'],
      conflictAt: { index: 0, mode: 'return' },
    })
    const res = await persistIngest(
      client,
      'user-1',
      makeResult({ autoSaved: [makePrepared(), makePrepared()] }),
    )
    // first conflicts (skipped), second gets id 'kept'
    expect(res.savedIds).toEqual(['kept'])
  })
})

// ===========================================================================
// handleCapture — route logic
// ===========================================================================

const USER = { id: 'user-1' }

/** Build injected deps with an authed user + fakes for everything downstream. */
function baseDeps(over: Partial<CaptureDeps> = {}): CaptureDeps {
  const fakeClient: IngestSupabaseClient = {
    auth: { getUser: async () => ({ data: { user: USER } }) },
    from: () => ({}),
  }
  return {
    createClient: async () => fakeClient,
    getIngestContext: vi.fn(async () => ({
      ownAccounts: [],
      categories: [{ id: 'cat-food', name: 'food' }],
      timezone: 'Africa/Lagos',
      country: 'NG',
    })),
    ingest: vi.fn(async () => makeResult()),
    persistIngest: vi.fn(async () => ({ savedIds: ['txn-new'], rawCaptureId: 'raw-1' })),
    checkRateLimit: vi.fn(() => ({ ok: true })),
    now: () => new Date('2026-07-05T12:00:00.000Z'),
    ...over,
  }
}

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/ingest/text', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('handleCapture — auth gate', () => {
  it('returns 401 { error: unauthorized } when there is no user', async () => {
    const deps = baseDeps({
      createClient: async () =>
        ({
          auth: { getUser: async () => ({ data: { user: null } }) },
          from: () => ({}),
        }) as IngestSupabaseClient,
    })
    const res = await handleCapture(jsonRequest({ text: 'hi' }), parseTextInput, deps)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
    // never ran the pipeline
    expect(deps.ingest).not.toHaveBeenCalled()
  })
})

describe('handleCapture — rate-limit seam', () => {
  it('returns 429 when checkRateLimit says !ok, before parsing/persisting', async () => {
    const deps = baseDeps({ checkRateLimit: vi.fn(() => ({ ok: false, retryAfter: 60 })) })
    const res = await handleCapture(jsonRequest({ text: 'hi' }), parseTextInput, deps)
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.error).toBe('rate_limited')
    expect(body.retryAfter).toBe(60)
    expect(deps.ingest).not.toHaveBeenCalled()
    expect(deps.persistIngest).not.toHaveBeenCalled()
  })
})

describe('handleCapture — valid text', () => {
  it('runs the pipeline, persists autoSaved, returns pending (not persisted)', async () => {
    const auto = makePrepared({ reviewStatus: 'auto' })
    const pending = makePrepared({ reviewStatus: 'pending', counterparty: 'MAYBE', confidence: 0.4 })
    const result = makeResult({ autoSaved: [auto], pending: [pending], duplicatesDropped: 2 })
    const deps = baseDeps({
      ingest: vi.fn(async () => result),
      persistIngest: vi.fn(async () => ({ savedIds: ['txn-1'], rawCaptureId: 'raw-1' })),
    })

    const res = await handleCapture(
      jsonRequest({ text: 'Debit NGN5000 at SHOPRITE' }),
      parseTextInput,
      deps,
    )

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.autoSaved).toHaveLength(1)
    expect(body.pending).toHaveLength(1)
    expect(body.pending[0].reviewStatus).toBe('pending')
    expect(body.duplicates).toBe(2)
    expect(body.savedIds).toEqual(['txn-1'])
    expect(body.rawCaptureId).toBe('raw-1')

    // persistIngest received the WHOLE result (it decides what to write).
    expect(deps.persistIngest).toHaveBeenCalledOnce()
    const persistArgs = (
      deps.persistIngest as ReturnType<
        typeof vi.fn<NonNullable<CaptureDeps['persistIngest']>>
      >
    ).mock.calls[0]
    expect(persistArgs[1]).toBe('user-1') // trusted userId
    expect(persistArgs[2]).toBe(result)
  })

  it('stamps the trusted userId + parsed channel onto the RawCapture', async () => {
    const ingestFn = vi.fn<NonNullable<CaptureDeps['ingest']>>(async () => makeResult())
    const deps = baseDeps({ ingest: ingestFn })
    await handleCapture(jsonRequest({ text: 'coffee 500' }), parseTextInput, deps)
    const rawArg = ingestFn.mock.calls[0][0]
    expect(rawArg.userId).toBe('user-1')
    expect(rawArg.channel).toBe('nl') // default channel
    expect(rawArg.rawText).toBe('coffee 500')
  })

  it('defaults channel to nl, accepts sms, and passes today in the user timezone', async () => {
    const ingestFn = vi.fn<NonNullable<CaptureDeps['ingest']>>(async () => makeResult())
    const deps = baseDeps({ ingest: ingestFn })
    await handleCapture(
      jsonRequest({ text: 'Debit alert', channel: 'sms' }),
      parseTextInput,
      deps,
    )
    expect(ingestFn.mock.calls[0][0].channel).toBe('sms')
    // 2026-07-05T12:00Z in Africa/Lagos (+01:00) is still 2026-07-05
    expect(ingestFn.mock.calls[0][1].today).toBe('2026-07-05')
    expect(ingestFn.mock.calls[0][1].timezone).toBe('Africa/Lagos')
  })
})

describe('handleCapture — persistence audit always runs', () => {
  it('calls persistIngest (which writes the append-only raw_capture) on success', async () => {
    const deps = baseDeps()
    await handleCapture(jsonRequest({ text: 'coffee 500' }), parseTextInput, deps)
    expect(deps.persistIngest).toHaveBeenCalledOnce()
  })
})

describe('handleCapture — dedup conflict handled end-to-end', () => {
  it('does NOT 500 when persistIngest swallows a 23505 (returns fewer savedIds)', async () => {
    // Simulate the real persist adapter having swallowed a dup: 0 saved ids.
    const deps = baseDeps({
      persistIngest: vi.fn(async () => ({ savedIds: [], rawCaptureId: 'raw-1' })),
    })
    const res = await handleCapture(jsonRequest({ text: 'dup' }), parseTextInput, deps)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.savedIds).toEqual([])
  })
})

describe('handleCapture — bad input → 400', () => {
  it('rejects missing text', async () => {
    const res = await handleCapture(jsonRequest({}), parseTextInput, baseDeps())
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('bad_request')
    expect(typeof body.message).toBe('string')
  })

  it('rejects empty text', async () => {
    const res = await handleCapture(jsonRequest({ text: '   ' }), parseTextInput, baseDeps())
    expect(res.status).toBe(400)
  })

  it('rejects an unknown channel', async () => {
    const res = await handleCapture(
      jsonRequest({ text: 'hi', channel: 'telepathy' }),
      parseTextInput,
      baseDeps(),
    )
    expect(res.status).toBe(400)
  })

  it('rejects a non-JSON body', async () => {
    const req = new Request('http://localhost/api/ingest/text', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not json{',
    })
    const res = await handleCapture(req, parseTextInput, baseDeps())
    expect(res.status).toBe(400)
  })
})

describe('handleCapture — pipeline throw → 422 with NO secret leak', () => {
  it('wraps an extractor error in a friendly 422 and never echoes the raw error', async () => {
    const SECRET = 'sk-mistral-SUPERSECRET-key-42'
    const deps = baseDeps({
      ingest: vi.fn(async () => {
        throw new Error(`Mistral 401: invalid api key ${SECRET}`)
      }),
    })
    const res = await handleCapture(jsonRequest({ text: 'garbled' }), parseTextInput, deps)
    expect(res.status).toBe(422)
    const raw = JSON.stringify(await res.json())
    expect(raw).toContain('could_not_parse')
    expect(raw).not.toContain(SECRET)
    expect(raw).not.toContain('Mistral')
    // persistence never ran because the pipeline threw first
    expect(deps.persistIngest).not.toHaveBeenCalled()
  })
})

describe('handleCapture — persistence failure → 500 (generic, no leak)', () => {
  it('returns a generic 500 when persistIngest throws a non-dup error', async () => {
    const SECRET = 'postgres://user:PASSWORD@db'
    const deps = baseDeps({
      persistIngest: vi.fn(async () => {
        throw new Error(`connection failed ${SECRET}`)
      }),
    })
    const res = await handleCapture(jsonRequest({ text: 'x' }), parseTextInput, deps)
    expect(res.status).toBe(500)
    const raw = JSON.stringify(await res.json())
    expect(raw).toContain('server_error')
    expect(raw).not.toContain(SECRET)
  })
})

// ---------------------------------------------------------------------------
// Per-channel parsers (receipt + voice) via a fake request exposing the
// multipart methods directly — jsdom's Request.formData() reconstruction is
// unreliable, so we bypass the network round-trip.
// ---------------------------------------------------------------------------

/** Fake multipart request: overrides formData()/headers for the parser. */
function fakeMultipart(fields: Record<string, Blob | string>): Request {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v as never)
  return {
    headers: { get: () => 'multipart/form-data; boundary=x' },
    formData: async () => form,
    json: async () => {
      throw new Error('not json')
    },
  } as unknown as Request
}

describe('handleCapture — receipt channel', () => {
  it('accepts JSON { imageBase64 } and runs the pipeline on channel receipt', async () => {
    const ingestFn = vi.fn<NonNullable<CaptureDeps['ingest']>>(async () => makeResult({ rawCapture: makeRawCapture({ channel: 'receipt', rawText: null }) }))
    const deps = baseDeps({ ingest: ingestFn })
    const req = new Request('http://localhost/api/ingest/receipt', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'aGVsbG8=' }),
    })
    const res = await handleCapture(req, parseReceiptInput, deps)
    expect(res.status).toBe(200)
    expect(ingestFn.mock.calls[0][0].channel).toBe('receipt')
    expect(ingestFn.mock.calls[0][0].imageBase64).toBe('aGVsbG8=')
  })

  it('accepts a multipart image file and base64-encodes it', async () => {
    const ingestFn = vi.fn<NonNullable<CaptureDeps['ingest']>>(async () => makeResult())
    const deps = baseDeps({ ingest: ingestFn })
    const file = new File([Buffer.from('PNGDATA')], 'receipt.png', { type: 'image/png' })
    const res = await handleCapture(fakeMultipart({ image: file }), parseReceiptInput, deps)
    expect(res.status).toBe(200)
    expect(ingestFn.mock.calls[0][0].channel).toBe('receipt')
    expect(ingestFn.mock.calls[0][0].imageBase64).toBe(Buffer.from('PNGDATA').toString('base64'))
  })

  it('returns 400 when neither multipart file nor imageBase64 is present', async () => {
    const req = new Request('http://localhost/api/ingest/receipt', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    const res = await handleCapture(req, parseReceiptInput, baseDeps())
    expect(res.status).toBe(400)
  })
})

describe('handleCapture — voice channel', () => {
  it('accepts a multipart audio file on channel voice', async () => {
    const ingestFn = vi.fn<NonNullable<CaptureDeps['ingest']>>(async () => makeResult())
    const deps = baseDeps({ ingest: ingestFn })
    const audio = new File([Buffer.from('AUDIO')], 'note.webm', { type: 'audio/webm' })
    const res = await handleCapture(fakeMultipart({ audio }), parseVoiceInput, deps)
    expect(res.status).toBe(200)
    expect(ingestFn.mock.calls[0][0].channel).toBe('voice')
    expect(ingestFn.mock.calls[0][0].audio).toBeTruthy()
  })

  it('returns 400 when no audio file is present', async () => {
    const res = await handleCapture(fakeMultipart({ notaudio: 'x' }), parseVoiceInput, baseDeps())
    expect(res.status).toBe(400)
  })
})
