/**
 * lib/ingest/persist.ts
 *
 * R8 — PERSISTENCE ADAPTER for the ingestion pipeline (R7).
 *
 * This is the ONE place R8 turns an in-memory `IngestResult` into real DB rows.
 * It is deliberately small and injectable: it takes an already-constructed,
 * RLS-scoped Supabase client (NEVER the service role) so RLS is the tenant
 * boundary and the function is unit-testable with a fake client.
 *
 * CONTRACTS (load-bearing — see R8 task + prior reviews):
 *
 *   1. APPEND-ONLY AUDIT FIRST. The `raw_captures` row is inserted before any
 *      transaction so the original input is retained even if a txn insert fails
 *      (AML: raw captures are immutable + retained, producible in 72h).
 *
 *   2. ONLY `autoSaved` (review_status='auto') txns are persisted here. `pending`
 *      txns are returned to the client for user confirmation and inserted by a
 *      LATER confirm route — never written speculatively.
 *
 *   3. DEDUP UNIQUE CONFLICT IS NOT AN ERROR. The (user_id, dedup_hash) partial
 *      unique index (migration 0005) can reject an insert with Postgres code
 *      23505 when the same external-ref txn was already captured via another
 *      channel. That means "already captured" — we swallow it, do not persist a
 *      duplicate, and do not error. Handled both for the PostgREST error shape
 *      (`{ error: { code: '23505' } }`) and a thrown error carrying `.code`.
 *
 *   4. RLS enforces user_id. We still set user_id explicitly from the trusted
 *      `userId` (from getUser()), never from client input.
 */

import type { PreparedTxn, IngestResult } from './pipeline'

/**
 * Minimal structural type for the Supabase client surface we use. The real
 * `@supabase/supabase-js` client satisfies this; tests pass a fake. We avoid
 * importing the concrete `SupabaseClient` type so this module has no runtime
 * coupling and the fake stays tiny.
 */
export interface PostgrestError {
  code?: string
  message?: string
  details?: string | null
}
export interface PostgrestResult<T> {
  data: T | null
  error: PostgrestError | null
}
/** Terminal builder returned by `.insert(...).select(...)`. */
export interface SelectBuilder {
  single: () => Promise<PostgrestResult<{ id: string }>>
}
export interface InsertBuilder {
  select: (columns?: string) => SelectBuilder
}
/** Terminal builder returned by `.update(...)` — resolves when awaited. */
export interface UpdateBuilder {
  eq: (
    column: string,
    value: unknown,
  ) => PromiseLike<PostgrestResult<unknown>>
}
export interface TableBuilder {
  insert: (values: Record<string, unknown>) => InsertBuilder
  update: (values: Record<string, unknown>) => UpdateBuilder
}
export interface PersistSupabaseClient {
  from: (table: string) => TableBuilder
}

export interface PersistResult {
  /** ids of transactions actually written (excludes dedup-conflict skips). */
  savedIds: string[]
  /** id of the append-only raw_captures audit row. */
  rawCaptureId: string
}

/** Postgres unique-violation SQLSTATE. Treated as "already captured". */
const UNIQUE_VIOLATION = '23505'

/** True when an error (thrown or returned) is a unique-violation. */
function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const code = (err as { code?: unknown }).code
  return code === UNIQUE_VIOLATION
}

/**
 * Map a PreparedTxn (R7 camelCase, table-shaped) → a `transactions` INSERT row
 * (snake_case columns). Money stays integer minor units; sign is carried by
 * `type`. `confidence` goes in as a number (the numeric column accepts it).
 * `note` is null (the pipeline has no free-text note; `counterparty` + audit
 * carry provenance). `account_id` is null at ingest — account linking is later.
 */
function toTransactionRow(
  p: PreparedTxn,
  userId: string,
): Record<string, unknown> {
  return {
    user_id: userId,
    account_id: p.accountId,
    amount_cents: p.amountCents,
    currency: p.currency,
    type: p.type,
    category_id: p.categoryId,
    merchant: p.merchant,
    counterparty: p.counterparty,
    occurred_on: p.occurredOn,
    note: null,
    source: p.source,
    is_transfer: p.isTransfer,
    transfer_group_id: p.transferGroupId,
    external_ref: p.externalRef,
    dedup_hash: p.dedupHash,
    confidence: p.confidence,
    review_status: p.reviewStatus,
  }
}

/**
 * Insert one transaction and return its id, or null when the row was rejected
 * as a duplicate (23505). Any OTHER error is re-thrown.
 */
async function insertTransaction(
  supabase: PersistSupabaseClient,
  row: Record<string, unknown>,
): Promise<string | null> {
  try {
    const res = await supabase
      .from('transactions')
      .insert(row)
      .select('id')
      .single()

    if (res.error) {
      if (isUniqueViolation(res.error)) return null // already captured — not an error
      throw new Error(
        `persistIngest: failed to insert transaction: ${res.error.message ?? res.error.code ?? 'unknown error'}`,
      )
    }
    return res.data?.id ?? null
  } catch (err) {
    if (isUniqueViolation(err)) return null // thrown 23505 (some clients throw) — swallow
    throw err
  }
}

/**
 * Persist an IngestResult through an RLS-scoped Supabase client.
 *
 * Order:
 *   1. Insert the append-only `raw_captures` audit row (always, even if 0 txns).
 *   2. Insert ONLY the autoSaved txns; skip dedup-conflict (23505) rows.
 *   3. If exactly one txn was written, back-link raw_captures.parsed_transaction_id.
 *
 * Returns the written transaction ids + the raw_capture id. `pending` txns are
 * NOT persisted (a later confirm route does that).
 */
export async function persistIngest(
  supabase: PersistSupabaseClient,
  userId: string,
  result: IngestResult,
): Promise<PersistResult> {
  const raw = result.rawCapture

  // --- 1. Append-only audit row FIRST ---
  const rawRes = await supabase
    .from('raw_captures')
    .insert({
      user_id: userId,
      channel: raw.channel,
      raw_text: raw.rawText,
      media_path: raw.mediaPath,
      model: raw.model,
      confidence: raw.confidence,
      // parsed_transaction_id back-linked below if exactly one txn resulted.
    })
    .select('id')
    .single()

  if (rawRes.error || !rawRes.data) {
    throw new Error(
      `persistIngest: failed to insert raw_capture: ${rawRes.error?.message ?? 'no id returned'}`,
    )
  }
  const rawCaptureId = rawRes.data.id

  // --- 2. Persist ONLY autoSaved txns (pending → later confirm route) ---
  const savedIds: string[] = []
  for (const txn of result.autoSaved) {
    const id = await insertTransaction(supabase, toTransactionRow(txn, userId))
    if (id) savedIds.push(id)
  }

  // --- 3. Back-link parsed_transaction_id when exactly one txn resulted ---
  if (savedIds.length === 1) {
    await supabase
      .from('raw_captures')
      .update({ parsed_transaction_id: savedIds[0] })
      .eq('id', rawCaptureId)
  }

  return { savedIds, rawCaptureId }
}
