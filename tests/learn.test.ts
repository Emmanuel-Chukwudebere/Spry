/**
 * tests/learn.test.ts
 *
 * Unit tests for lib/intelligence/learn.ts — the learned-categorization moat.
 *
 * NO network, NO DB. `embed`, `upsertLearning`, and `vectorSearch` are all
 * injected fakes returning deterministic values.
 *
 * Test matrix:
 *   - normalizeMerchant: strips punctuation + trailing numeric ref tails;
 *     "OPay/EMMANUEL 12345" and "opay emmanuel" normalize the same; empty → null.
 *   - recordCorrection: new pattern → upsert with weight-1 semantics; the fake
 *     store receives the right shape (userId, normalized pattern, categoryId,
 *     embedding); a no-op when nothing learnable.
 *   - suggestCategory: exact match → high score; fuzzy neighbour above threshold
 *     → lower score; nothing above threshold → null; EXACT OUTRANKS vector;
 *     conservative null on ambiguous / no data.
 *   - embedText: mock fetch → returns the vector; non-ok → throws (no secret leak).
 */

import { describe, it, expect, vi } from 'vitest'
import {
  normalizeMerchant,
  recordCorrection,
  suggestCategory,
  embedText,
  EMBED_MODEL,
  EMBED_DIM,
  EXACT_MATCH_SCORE,
  DEFAULT_SIMILARITY_THRESHOLD,
  type LearningMatch,
  type LearningUpsert,
  type VectorSearchFn,
} from '@/lib/intelligence/learn'

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const USER = 'user-uuid-1'
const CAT_TRANSPORT = 'cat-transport'
const CAT_FOOD = 'cat-food'

/** Deterministic fake embedding: a fixed 1024-dim vector (content-independent). */
function makeEmbed(): (text: string) => Promise<number[]> {
  return vi.fn(async (_text: string) => new Array(EMBED_DIM).fill(0.1))
}

// ---------------------------------------------------------------------------
// normalizeMerchant
// ---------------------------------------------------------------------------

describe('normalizeMerchant', () => {
  it('normalizes "OPay/EMMANUEL 12345" by lowercasing, spacing punctuation, dropping the numeric tail', () => {
    expect(normalizeMerchant('OPay/EMMANUEL 12345')).toBe('opay emmanuel')
  })

  it('normalizes "opay emmanuel" to the same stable pattern (idempotent-ish)', () => {
    expect(normalizeMerchant('opay emmanuel')).toBe('opay emmanuel')
  })

  it('"OPay/EMMANUEL 12345" and "opay emmanuel" collapse to the SAME pattern', () => {
    expect(normalizeMerchant('OPay/EMMANUEL 12345')).toBe(
      normalizeMerchant('opay emmanuel'),
    )
  })

  it('collapses repeated whitespace and trims', () => {
    expect(normalizeMerchant('  UBER   NIGERIA  ')).toBe('uber nigeria')
  })

  it('turns separators into word boundaries (does not merge tokens)', () => {
    expect(normalizeMerchant('FIP:MB:OPY/EMMANUEL')).toBe('fip mb opy emmanuel')
  })

  it('keeps internal alphanumerics but drops only TRAILING pure-numeric tokens', () => {
    // "shop 24 lagos 998877" → trailing "998877" dropped, internal "24" kept.
    expect(normalizeMerchant('Shop 24 Lagos 998877')).toBe('shop 24 lagos')
  })

  it('returns null for empty / whitespace / null input', () => {
    expect(normalizeMerchant('')).toBeNull()
    expect(normalizeMerchant('   ')).toBeNull()
    expect(normalizeMerchant(null)).toBeNull()
  })

  it('returns null for a bare numeric reference (no merchant identity)', () => {
    expect(normalizeMerchant('12345')).toBeNull()
    expect(normalizeMerchant('#!@$')).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// recordCorrection
// ---------------------------------------------------------------------------

describe('recordCorrection', () => {
  it('embeds the normalized pattern and upserts a new correction', async () => {
    const embed = makeEmbed()
    const upserts: LearningUpsert[] = []
    const upsertLearning = vi.fn(async (row: LearningUpsert) => {
      upserts.push(row)
    })

    await recordCorrection(
      { userId: USER, merchantPattern: 'OPay/EMMANUEL 12345', categoryId: CAT_TRANSPORT },
      { embed, upsertLearning },
    )

    // Embedded the NORMALIZED pattern, not the raw string.
    expect(embed).toHaveBeenCalledWith('opay emmanuel')
    expect(upsertLearning).toHaveBeenCalledTimes(1)
    expect(upserts[0]).toEqual({
      userId: USER,
      merchantPattern: 'opay emmanuel',
      categoryId: CAT_TRANSPORT,
      embedding: expect.any(Array),
    })
    expect(upserts[0].embedding).toHaveLength(EMBED_DIM)
  })

  it('a repeat correction re-upserts with the (possibly new) category — weight bump is the store’s job', async () => {
    // The core calls upsert idempotently; the store's ON CONFLICT bumps weight.
    // Simulate a stateful fake store to assert the upsert shape on repeat + change.
    const embed = makeEmbed()
    const store = new Map<string, { categoryId: string; weight: number }>()
    const upsertLearning = vi.fn(async (row: LearningUpsert) => {
      const key = `${row.userId}::${row.merchantPattern}`
      const existing = store.get(key)
      store.set(key, {
        categoryId: row.categoryId,
        weight: existing ? existing.weight + 1 : 1,
      })
    })

    // First correction → transport, weight 1.
    await recordCorrection(
      { userId: USER, merchantPattern: 'Uber', categoryId: CAT_TRANSPORT },
      { embed, upsertLearning },
    )
    expect(store.get(`${USER}::uber`)).toEqual({ categoryId: CAT_TRANSPORT, weight: 1 })

    // User corrects the SAME merchant again, changing the category → food, weight 2.
    await recordCorrection(
      { userId: USER, merchantPattern: 'UBER', categoryId: CAT_FOOD },
      { embed, upsertLearning },
    )
    expect(upsertLearning).toHaveBeenCalledTimes(2)
    expect(store.get(`${USER}::uber`)).toEqual({ categoryId: CAT_FOOD, weight: 2 })
  })

  it('is a no-op when the pattern normalizes to null (ref-only merchant)', async () => {
    const embed = makeEmbed()
    const upsertLearning = vi.fn(async () => {})
    await recordCorrection(
      { userId: USER, merchantPattern: '99887766', categoryId: CAT_TRANSPORT },
      { embed, upsertLearning },
    )
    expect(embed).not.toHaveBeenCalled()
    expect(upsertLearning).not.toHaveBeenCalled()
  })

  it('is a no-op when no categoryId is supplied', async () => {
    const embed = makeEmbed()
    const upsertLearning = vi.fn(async () => {})
    await recordCorrection(
      { userId: USER, merchantPattern: 'Uber', categoryId: '' },
      { embed, upsertLearning },
    )
    expect(upsertLearning).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// suggestCategory
// ---------------------------------------------------------------------------

describe('suggestCategory', () => {
  it('returns the exact normalized-pattern match with a high score', async () => {
    const embed = makeEmbed()
    const rows: LearningMatch[] = [
      { merchantPattern: 'uber', categoryId: CAT_TRANSPORT, weight: 3, similarity: 1 },
    ]
    const vectorSearch = vi.fn<VectorSearchFn>(async () => rows)

    const vote = await suggestCategory('Uber', USER, { embed, vectorSearch })
    expect(vote).toEqual({ categoryId: CAT_TRANSPORT, score: EXACT_MATCH_SCORE })
    // vectorSearch is scoped to the user (tenant safety).
    expect(vectorSearch.mock.calls[0][0]).toBe(USER)
  })

  it('returns a close vector neighbour above threshold with a LOWER score', async () => {
    const embed = makeEmbed()
    // No exact "bolt" row; a similar neighbour "uber" at similarity 0.9.
    const rows: LearningMatch[] = [
      { merchantPattern: 'uber', categoryId: CAT_TRANSPORT, weight: 2, similarity: 0.9 },
    ]
    const vectorSearch = vi.fn(async () => rows)

    const vote = await suggestCategory('Bolt', USER, { embed, vectorSearch })
    expect(vote).not.toBeNull()
    expect(vote!.categoryId).toBe(CAT_TRANSPORT)
    expect(vote!.score).toBeCloseTo(0.9)
    // A fuzzy match must score strictly below an exact match.
    expect(vote!.score).toBeLessThan(EXACT_MATCH_SCORE)
  })

  it('EXACT match OUTRANKS a higher-similarity fuzzy neighbour to a different category', async () => {
    const embed = makeEmbed()
    const rows: LearningMatch[] = [
      // Fuzzy neighbour, different category, even at similarity 0.99.
      { merchantPattern: 'ubereats', categoryId: CAT_FOOD, weight: 9, similarity: 0.99 },
      // Exact normalized match → must win despite lower similarity/weight.
      { merchantPattern: 'uber', categoryId: CAT_TRANSPORT, weight: 1, similarity: 0.8 },
    ]
    const vectorSearch = vi.fn(async () => rows)

    const vote = await suggestCategory('UBER', USER, { embed, vectorSearch })
    expect(vote).toEqual({ categoryId: CAT_TRANSPORT, score: EXACT_MATCH_SCORE })
  })

  it('returns null when the best neighbour is below the similarity threshold (conservative)', async () => {
    const embed = makeEmbed()
    const rows: LearningMatch[] = [
      { merchantPattern: 'uber', categoryId: CAT_TRANSPORT, weight: 2, similarity: 0.5 },
    ]
    const vectorSearch = vi.fn(async () => rows)

    const vote = await suggestCategory('Some Random Shop', USER, { embed, vectorSearch })
    expect(vote).toBeNull()
  })

  it('returns null when the user has no learned data at all', async () => {
    const embed = makeEmbed()
    const vectorSearch = vi.fn(async () => [] as LearningMatch[])
    const vote = await suggestCategory('Uber', USER, { embed, vectorSearch })
    expect(vote).toBeNull()
    expect(vectorSearch).toHaveBeenCalled()
  })

  it('returns null (without hitting embed/search) for an unnormalizable counterparty', async () => {
    const embed = makeEmbed()
    const vectorSearch = vi.fn(async () => [] as LearningMatch[])
    const vote = await suggestCategory('12345', USER, { embed, vectorSearch })
    expect(vote).toBeNull()
    expect(embed).not.toHaveBeenCalled()
    expect(vectorSearch).not.toHaveBeenCalled()
  })

  it('ignores rows with a null categoryId (a vote for “no category” is not a suggestion)', async () => {
    const embed = makeEmbed()
    const rows: LearningMatch[] = [
      { merchantPattern: 'uber', categoryId: null, weight: 5, similarity: 1 },
      { merchantPattern: 'uberx', categoryId: null, weight: 5, similarity: 0.95 },
    ]
    const vectorSearch = vi.fn(async () => rows)
    const vote = await suggestCategory('Uber', USER, { embed, vectorSearch })
    expect(vote).toBeNull()
  })

  it('picks the highest-similarity fuzzy neighbour when several are above threshold', async () => {
    const embed = makeEmbed()
    const rows: LearningMatch[] = [
      { merchantPattern: 'uber ng', categoryId: CAT_FOOD, weight: 1, similarity: 0.86 },
      { merchantPattern: 'uber lagos', categoryId: CAT_TRANSPORT, weight: 1, similarity: 0.97 },
    ]
    const vectorSearch = vi.fn(async () => rows)
    const vote = await suggestCategory('Uber Trip', USER, { embed, vectorSearch })
    expect(vote!.categoryId).toBe(CAT_TRANSPORT)
    expect(vote!.score).toBeCloseTo(0.97)
  })

  it('honours a custom threshold', async () => {
    const embed = makeEmbed()
    const rows: LearningMatch[] = [
      { merchantPattern: 'uber', categoryId: CAT_TRANSPORT, weight: 1, similarity: 0.7 },
    ]
    const vectorSearch = vi.fn(async () => rows)
    // Below the default (0.85) → null…
    expect(await suggestCategory('Bolt', USER, { embed, vectorSearch })).toBeNull()
    // …but above a relaxed 0.6 threshold → matched.
    const vote = await suggestCategory('Bolt', USER, { embed, vectorSearch, threshold: 0.6 })
    expect(vote!.categoryId).toBe(CAT_TRANSPORT)
  })

  it('exposes a sane default similarity threshold', () => {
    expect(DEFAULT_SIMILARITY_THRESHOLD).toBeGreaterThanOrEqual(0.8)
    expect(DEFAULT_SIMILARITY_THRESHOLD).toBeLessThanOrEqual(1)
  })
})

// ---------------------------------------------------------------------------
// embedText — thin Mistral embeddings call with injected fetch
// ---------------------------------------------------------------------------

describe('embedText', () => {
  const VEC = new Array(EMBED_DIM).fill(0.02)

  function okFetch(vec: number[] = VEC): typeof fetch {
    return vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ data: [{ embedding: vec }] }),
    })) as unknown as typeof fetch
  }

  it('POSTs to the embeddings endpoint and returns the vector', async () => {
    const fetchImpl = okFetch()
    const out = await embedText('opay emmanuel', { apiKey: 'test-key', fetchImpl })
    expect(out).toHaveLength(EMBED_DIM)
    expect(out[0]).toBe(0.02)

    // Sent the right model + input; used the embeddings URL.
    const call = (fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]
    expect(String(call[0])).toContain('/v1/embeddings')
    const body = JSON.parse((call[1] as { body: string }).body)
    expect(body.model).toBe(EMBED_MODEL)
    expect(body.input).toEqual(['opay emmanuel'])
  })

  it('throws a descriptive error on a non-ok response — and never leaks the API key', async () => {
    const SECRET = 'sk-super-secret-key'
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({ error: 'nope' }),
    })) as unknown as typeof fetch

    await expect(
      embedText('uber', { apiKey: SECRET, fetchImpl }),
    ).rejects.toThrow(/HTTP 401 Unauthorized/)

    // The thrown message must not contain the secret.
    try {
      await embedText('uber', { apiKey: SECRET, fetchImpl })
      throw new Error('should have thrown')
    } catch (err) {
      expect((err as Error).message).not.toContain(SECRET)
    }
  })

  it('throws when the API key is missing (no network call attempted)', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch
    await expect(
      embedText('uber', { apiKey: '', fetchImpl }),
    ).rejects.toThrow(/MISTRAL_API_KEY is not set/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('throws on an unexpected response shape', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ nope: true }),
    })) as unknown as typeof fetch
    await expect(
      embedText('uber', { apiKey: 'k', fetchImpl }),
    ).rejects.toThrow(/unexpected response shape/)
  })
})
