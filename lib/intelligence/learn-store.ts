/**
 * lib/intelligence/learn-store.ts
 *
 * R9 — PERSISTENCE ADAPTER for learned categorization (lib/intelligence/learn.ts).
 *
 * The ONE place R9 talks to the database. Like lib/ingest/persist.ts it takes an
 * already-constructed, RLS-scoped Supabase client (NEVER the service role), so
 * RLS (`auth.uid() = user_id`, policy "own category_learning") is the tenant
 * boundary and this stays unit-testable with a tiny fake.
 *
 * Exposes the two injected ops `learn.ts` needs:
 *   - `upsertLearning(row)`  — UPSERT keyed on (user_id, merchant_pattern):
 *       bump weight + update category_id/embedding/updated_at on conflict, else
 *       insert weight 1. Implemented via the `upsert_category_learning` RPC so
 *       the read-modify-write is atomic in Postgres (no lost weight increments
 *       under concurrent corrections).
 *   - `vectorSearch(userId, embedding, k)` — pgvector cosine kNN via the
 *       `match_category_learning` RPC (see supabase/migrations/0006_*.sql). The
 *       RPC is SECURITY INVOKER and filters by `p_user_id`, so it can NEVER leak
 *       another user's learned categories.
 *
 * TENANT SAFETY: `p_user_id` is always passed from the trusted caller (getUser()),
 * never from client input. The RPC additionally runs under the caller's RLS.
 */

import type { LearningMatch, LearningUpsert } from './learn'

// ---------------------------------------------------------------------------
// Minimal structural Supabase surface (kept local so tests pass a tiny fake).
// Mirrors the approach in lib/ingest/persist.ts + lib/db/queries.ts.
// ---------------------------------------------------------------------------

export interface StoreError {
  code?: string
  message?: string
}
export interface RpcResult<T> {
  data: T | null
  error: StoreError | null
}
export interface LearnStoreClient {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult<unknown>>
}

/** Raw row shape returned by the match_category_learning RPC (snake_case). */
interface MatchRow {
  merchant_pattern: string
  category_id: string | null
  weight: number | string
  /** cosine similarity 0..1 (1 - cosine distance), computed in SQL. */
  similarity: number | string
}

export interface LearnStore {
  upsertLearning: (row: LearningUpsert) => Promise<void>
  vectorSearch: (
    userId: string,
    embedding: number[],
    k: number,
  ) => Promise<LearningMatch[]>
}

/**
 * Serialize a JS number[] into the pgvector text literal "[a,b,c]". pgvector
 * accepts this cast to vector; matches the toDriver() encoding in schema.ts.
 */
function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`
}

/**
 * Build a LearnStore bound to an RLS-scoped Supabase client.
 *
 * The client must be the request-scoped anon client carrying the user's session
 * (as returned by lib/supabase/server.ts), NOT the service role — RLS is the
 * tenant boundary.
 */
export function makeLearnStore(supabase: LearnStoreClient): LearnStore {
  return {
    async upsertLearning(row: LearningUpsert): Promise<void> {
      const res = await supabase.rpc('upsert_category_learning', {
        p_user_id: row.userId,
        p_merchant_pattern: row.merchantPattern,
        p_category_id: row.categoryId,
        p_embedding: toVectorLiteral(row.embedding),
      })
      if (res.error) {
        throw new Error(
          `learn-store.upsertLearning failed: ${res.error.message ?? res.error.code ?? 'unknown error'}`,
        )
      }
    },

    async vectorSearch(
      userId: string,
      embedding: number[],
      k: number,
    ): Promise<LearningMatch[]> {
      const res = await supabase.rpc('match_category_learning', {
        p_user_id: userId,
        query_embedding: toVectorLiteral(embedding),
        match_count: k,
      })
      if (res.error) {
        throw new Error(
          `learn-store.vectorSearch failed: ${res.error.message ?? res.error.code ?? 'unknown error'}`,
        )
      }
      const rows = (res.data ?? []) as MatchRow[]
      return rows.map((r) => ({
        merchantPattern: r.merchant_pattern,
        categoryId: r.category_id,
        weight: Number(r.weight),
        similarity: Number(r.similarity),
      }))
    },
  }
}
