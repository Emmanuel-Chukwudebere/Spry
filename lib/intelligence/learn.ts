/**
 * lib/intelligence/learn.ts
 *
 * R9 — LEARNING CATEGORIZATION (the pgvector-backed moat).
 *
 * When a user CORRECTS a transaction's category, we remember it (per user), so
 * future similar transactions auto-categorize the way THAT user prefers. Over
 * time the system feels uncannily personal — a durable, data-compounding moat
 * that a thin LLM wrapper cannot replicate.
 *
 * DESIGN (matches accounts.ts / dedup.ts / pipeline.ts conventions):
 *   - PURE core logic. Every source of nondeterminism is INJECTED via `deps`:
 *       * `embed(text) => number[1024]`  (the Mistral embedding call)
 *       * `upsertLearning(row)`          (the DB write, RLS-scoped)
 *       * `vectorSearch(userId, emb, k)` (the pgvector cosine kNN read)
 *     so unit tests never touch the network or the DB.
 *   - CONSERVATIVE BIAS (read before changing anything): a WRONG learned
 *     category silently mis-buckets money — worse than no suggestion, because
 *     the user may never notice. So `suggestCategory` returns NULL rather than a
 *     weak guess, and an EXACT (normalized) merchant match always outranks a
 *     fuzzy vector neighbour.
 *   - TENANT SAFETY: everything is scoped to a single userId. A user must NEVER
 *     receive another user's learned categories — the RLS-scoped store + the
 *     `p_user_id` filter in the RPC are the boundary (see learn-store.ts).
 *
 * This module is the clean HOOK the R7 pipeline consults; the pipeline is NOT
 * rewritten here. A pipeline can call `suggestCategory(counterparty, userId,
 * deps)` after its own category-name→id mapping to fill a null categoryId, and
 * call `recordCorrection(signal, deps)` from the confirm/edit route when a user
 * changes a category.
 */

import type { FetchLike } from '@/lib/ai/mistral'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Mistral embeddings model. Output dimension 1024 — MUST match the
 * `category_learning.embedding` column type `vector(1024)` (see
 * 0002_intelligence_core.sql / lib/db/schema.ts).
 */
export const EMBED_MODEL = 'mistral-embed'

/** Embedding vector dimension. Kept in sync with the vector(1024) column. */
export const EMBED_DIM = 1024

const EMBED_URL = 'https://api.mistral.ai/v1/embeddings'

/**
 * Minimum cosine similarity (0..1, 1 = identical) for a FUZZY vector neighbour
 * to be trusted as a suggestion. Deliberately high: below this we return null
 * rather than risk mis-bucketing money. Overridable per-call via deps.threshold.
 */
export const DEFAULT_SIMILARITY_THRESHOLD = 0.85

/** How many nearest neighbours to fetch from the vector index by default. */
export const DEFAULT_MATCH_COUNT = 5

/**
 * Confidence assigned to an EXACT normalized-merchant match. The user has
 * explicitly corrected THIS exact merchant before, so this is authoritative and
 * always outranks any fuzzy vector neighbour (whose score is its similarity).
 */
export const EXACT_MATCH_SCORE = 1

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A user correcting a transaction's category → a learning signal to persist. */
export interface LearningSignal {
  userId: string
  /** Raw or already-normalized merchant/counterparty; normalized again here. */
  merchantPattern: string
  categoryId: string
}

/** A category suggestion with a 0..1 confidence score. */
export interface CategoryVote {
  categoryId: string
  score: number
}

/** A row returned by the vector nearest-neighbour search (from learn-store). */
export interface LearningMatch {
  merchantPattern: string
  categoryId: string | null
  weight: number
  /** Cosine similarity 0..1 (1 = identical). = 1 - cosine_distance. */
  similarity: number
}

/** The shape passed to the injected upsert op (keyed on user_id+merchant_pattern). */
export interface LearningUpsert {
  userId: string
  merchantPattern: string
  categoryId: string
  embedding: number[]
}

/** Injected embedding function: text → 1024-dim vector. */
export type EmbedFn = (text: string) => Promise<number[]>

/** Injected upsert op: bumps weight + updates category on conflict, else insert weight 1. */
export type UpsertLearningFn = (row: LearningUpsert) => Promise<void>

/** Injected vector search op: RLS-scoped cosine kNN for one user. */
export type VectorSearchFn = (
  userId: string,
  embedding: number[],
  k: number,
) => Promise<LearningMatch[]>

export interface RecordCorrectionDeps {
  /** Defaults to the real Mistral `embedText`. */
  embed?: EmbedFn
  upsertLearning: UpsertLearningFn
}

export interface SuggestCategoryDeps {
  /** Defaults to the real Mistral `embedText`. */
  embed?: EmbedFn
  vectorSearch: VectorSearchFn
  /** Cosine similarity gate for fuzzy matches; default DEFAULT_SIMILARITY_THRESHOLD. */
  threshold?: number
  /** Neighbours to fetch; default DEFAULT_MATCH_COUNT. */
  k?: number
}

// ---------------------------------------------------------------------------
// normalizeMerchant
// ---------------------------------------------------------------------------

/**
 * Normalize a counterparty/merchant string into a stable learning pattern.
 *
 * Consistent with the normalization philosophy in accounts.ts / dedup.ts:
 *   1. lower-case
 *   2. replace every non-alphanumeric char with a space (so "/" and ":" become
 *      word boundaries — "OPay/EMMANUEL" → "opay emmanuel", not "opayemmanuel")
 *   3. collapse whitespace + trim
 *   4. drop trailing PURE-NUMERIC ref tails (bank refs / txn ids appended to a
 *      name, e.g. "OPay/EMMANUEL 12345" → "opay emmanuel"). Only TRAILING numeric
 *      tokens are dropped; an internal numeric token (part of a real name) stays.
 *
 * Returns null for empty input or when nothing meaningful survives (e.g. a bare
 * numeric reference "12345" → null — a pure ref has no merchant identity, and
 * we would rather learn nothing than key on a one-off reference number).
 *
 * Examples:
 *   "OPay/EMMANUEL 12345" → "opay emmanuel"
 *   "opay emmanuel"       → "opay emmanuel"
 *   "  "                  → null
 *   "12345"               → null
 */
export function normalizeMerchant(counterparty: string | null): string | null {
  if (!counterparty) return null

  const base = counterparty
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (base === '') return null

  const tokens = base.split(' ')
  // Drop trailing pure-numeric ref tails (session ids / bank refs after a name).
  while (tokens.length > 0 && /^\d+$/.test(tokens[tokens.length - 1])) {
    tokens.pop()
  }

  const result = tokens.join(' ')
  return result === '' ? null : result
}

// ---------------------------------------------------------------------------
// recordCorrection
// ---------------------------------------------------------------------------

/**
 * Record a user's category correction so future similar transactions learn it.
 *
 * Steps (deterministic given the injected embed):
 *   1. Normalize the merchant pattern to the canonical form (same normalization
 *      `suggestCategory` applies to incoming counterparties — so keys + vectors
 *      line up). No-op (returns) when the pattern normalizes to null or the
 *      correction carries no target category.
 *   2. Embed the normalized pattern (injected `embed`).
 *   3. UPSERT into category_learning keyed on (user_id, merchant_pattern):
 *      the injected `upsertLearning` bumps weight + updates category_id +
 *      embedding + updated_at when the pattern already exists, else inserts
 *      weight 1. Keeping the weight logic in the store mirrors the SQL
 *      ON CONFLICT / read-modify-write and keeps this core pure.
 */
export async function recordCorrection(
  signal: LearningSignal,
  deps: RecordCorrectionDeps,
): Promise<void> {
  const { embed = embedText, upsertLearning } = deps

  const pattern = normalizeMerchant(signal.merchantPattern)
  // Nothing learnable: empty/ref-only pattern, or no category chosen.
  if (!pattern || !signal.categoryId) return

  const embedding = await embed(pattern)

  await upsertLearning({
    userId: signal.userId,
    merchantPattern: pattern,
    categoryId: signal.categoryId,
    embedding,
  })
}

// ---------------------------------------------------------------------------
// suggestCategory
// ---------------------------------------------------------------------------

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0
  if (n < 0) return 0
  if (n > 1) return 1
  return n
}

/**
 * Suggest a category for a new transaction's counterparty from the user's own
 * prior corrections. Returns a CategoryVote (categoryId + 0..1 score) or null.
 *
 * Signal hierarchy (conservative; null over a weak guess):
 *   1. EXACT normalized merchant_pattern match → highest confidence
 *      (EXACT_MATCH_SCORE). The user explicitly corrected THIS exact merchant.
 *      Always OUTRANKS any fuzzy neighbour, regardless of the neighbour's
 *      similarity or weight.
 *   2. Otherwise, the nearest FUZZY vector neighbour whose cosine similarity is
 *      >= threshold → score = that similarity (strictly lower than an exact
 *      match). Below threshold → nothing confident.
 *   3. Rows with a null category_id are ignored (a vote for "no category" is not
 *      a suggestion). If nothing qualifies → null.
 *
 * TENANT SAFETY: `vectorSearch` MUST be scoped to `userId` (RLS + p_user_id).
 */
export async function suggestCategory(
  counterparty: string | null,
  userId: string,
  deps: SuggestCategoryDeps,
): Promise<CategoryVote | null> {
  const {
    embed = embedText,
    vectorSearch,
    threshold = DEFAULT_SIMILARITY_THRESHOLD,
    k = DEFAULT_MATCH_COUNT,
  } = deps

  const pattern = normalizeMerchant(counterparty)
  if (!pattern) return null

  const embedding = await embed(pattern)
  const rows = await vectorSearch(userId, embedding, k)
  if (!rows || rows.length === 0) return null

  // 1. EXACT normalized pattern match — authoritative, outranks any neighbour.
  const exact = rows
    .filter((r) => r.categoryId && r.merchantPattern === pattern)
    .sort((a, b) => b.weight - a.weight)[0]
  if (exact && exact.categoryId) {
    return { categoryId: exact.categoryId, score: EXACT_MATCH_SCORE }
  }

  // 2. Best FUZZY neighbour at/above the similarity threshold.
  const fuzzy = rows
    .filter((r) => r.categoryId && r.similarity >= threshold)
    .sort((a, b) => b.similarity - a.similarity)[0]
  if (fuzzy && fuzzy.categoryId) {
    return { categoryId: fuzzy.categoryId, score: clamp01(fuzzy.similarity) }
  }

  // 3. Nothing confident — conservative null (never a weak guess).
  return null
}

// ---------------------------------------------------------------------------
// embedText — thin, injectable Mistral embeddings call (default `embed`)
// ---------------------------------------------------------------------------

export interface EmbedTextOpts {
  model?: string
  apiKey?: string
  fetchImpl?: FetchLike
}

/**
 * POST to Mistral's embeddings endpoint and return the embedding vector.
 *
 * Isolated + injectable exactly like lib/ai/mistral.ts:
 *   - `fetchImpl` defaults to global fetch; tests inject a fake (no network).
 *   - `apiKey` defaults to process.env.MISTRAL_API_KEY (server-side only) and is
 *     NEVER logged or included in any thrown error message.
 *   - Throws a descriptive error on a non-2xx response (status + statusText
 *     only — no secret leak) and on an unexpected response shape.
 *
 * Returns number[] of length EMBED_DIM (1024) for `mistral-embed`.
 */
export async function embedText(
  text: string,
  opts: EmbedTextOpts = {},
): Promise<number[]> {
  const {
    model = EMBED_MODEL,
    apiKey = process.env.MISTRAL_API_KEY,
    fetchImpl = fetch,
  } = opts

  if (!apiKey) {
    throw new Error('MISTRAL_API_KEY is not set')
  }

  const response = await fetchImpl(EMBED_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, input: [text] }),
  })

  if (!response.ok) {
    // Status + statusText only — never the key or request body.
    throw new Error(
      `Mistral embeddings API error: HTTP ${response.status} ${response.statusText}`,
    )
  }

  const data = (await response.json()) as {
    data?: Array<{ embedding?: number[] }>
  }

  const embedding = data.data?.[0]?.embedding
  if (!Array.isArray(embedding)) {
    throw new Error('Mistral embeddings API returned unexpected response shape')
  }

  return embedding
}
