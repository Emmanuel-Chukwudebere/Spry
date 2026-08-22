/**
 * lib/demo/store.ts — the read layer the demo's insight and assistant calls run against.
 *
 * ── WHERE THE DEMO'S STATE LIVES, AND WHY ────────────────────────────────────
 * The twelve months of history are REGENERATED on every request from `(home, today)`, which is
 * deterministic, so it never needs storing. Anything captured during the demo is held by the
 * BROWSER and posted back with each request.
 *
 * That is deliberately not how the real app works, and the difference is worth stating because it is
 * the opposite of a decision made elsewhere in this codebase: the coach route was changed to stop
 * trusting client-supplied history precisely because a client can fabricate it. The reasoning does
 * not transfer here. There is no tenant, no session and no real money on this page — the worst a
 * manipulated payload can do is show the person doing it a wrong chart. Meanwhile a server-side
 * session map would break the moment the demo ran on more than one instance, which for a link sent
 * to someone else is the failure that actually happens.
 *
 * What does transfer is the VALIDATION. An unvalidated array of "transactions" reaching the money
 * engine is a crash or a `MixedCurrencyError` on someone else's screen, so `parseCaptured` is as
 * strict here as it would be on a real endpoint.
 *
 * ── DEDUP IS THE REAL RULE, NOT A DEMO IMITATION ─────────────────────────────
 * Production enforces cross-source uniqueness with a partial unique index on `(user_id, dedup_hash)`
 * (migration 0005). There is no database here, so `mergeCaptured` applies the same rule in memory
 * over the same `dedupHash` the pipeline computed — including its refusal to persist a hash derived
 * on a heuristic basis, which is why two genuinely distinct £4.65 purchases in the same minute both
 * survive.
 */

import type { InsightQueries } from '@/lib/insights/service'
import type { QueriedTxn, GoalRow, QuerySupabaseClient } from '@/lib/db/queries'
import type { Budget, FxRate } from '@/lib/money'
import type { PreparedTxn } from '@/lib/ingest/pipeline'
import { buildDataset, type DemoDataset, type DemoHome } from './dataset'

// ---------------------------------------------------------------------------
// Wire shapes
// ---------------------------------------------------------------------------

/**
 * A transaction captured during the demo, as it travels to and from the browser.
 *
 * A narrowed subset of `QueriedTxn` plus the pipeline metadata the UI shows (confidence, review
 * status, dedup basis). Kept as its own type so the client cannot post fields the ledger has no
 * business accepting.
 */
export interface DemoCapturedTxn {
  id: string
  amountCents: number
  currency: string
  type: 'income' | 'expense'
  categoryId: string | null
  categoryName: string | null
  isTransfer: boolean
  occurredOn: string
  merchant: string | null
  counterparty: string | null
  confidence: number
  reviewStatus: 'auto' | 'pending'
  dedupHash: string | null
  source: string
}

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const CURRENCY_RE = /^[A-Z]{3}$/
/** A demo is a few captures long. The cap stops a pasted payload becoming a denial of service. */
export const MAX_CAPTURED = 60
/** Sanity bound on one amount, so a hostile payload cannot wreck every chart's scale. */
const MAX_MINOR = 100_000_000_000

/** Narrow an unknown home-country string, defaulting rather than failing — the demo has a house persona. */
export function parseHome(raw: unknown): DemoHome {
  return raw === 'NG' ? 'NG' : 'IN'
}

/**
 * Validate the client's captured rows. Anything malformed is DROPPED rather than rejected: one bad
 * row should not blank the whole page mid-demo, and every field it needs is required, so a dropped
 * row cannot become a half-populated one.
 */
export function parseCaptured(raw: unknown): DemoCapturedTxn[] {
  if (!Array.isArray(raw)) return []
  const out: DemoCapturedTxn[] = []
  for (const entry of raw.slice(0, MAX_CAPTURED)) {
    if (!entry || typeof entry !== 'object') continue
    const t = entry as Record<string, unknown>
    if (typeof t.id !== 'string' || t.id.length === 0 || t.id.length > 64) continue
    if (!Number.isInteger(t.amountCents)) continue
    const amountCents = t.amountCents as number
    if (amountCents <= 0 || amountCents > MAX_MINOR) continue
    if (typeof t.currency !== 'string' || !CURRENCY_RE.test(t.currency)) continue
    if (t.type !== 'income' && t.type !== 'expense') continue
    if (typeof t.occurredOn !== 'string' || !DATE_RE.test(t.occurredOn)) continue
    if (t.reviewStatus !== 'auto' && t.reviewStatus !== 'pending') continue

    out.push({
      id: t.id,
      amountCents,
      currency: t.currency,
      type: t.type,
      categoryId: typeof t.categoryId === 'string' ? t.categoryId : null,
      categoryName: typeof t.categoryName === 'string' ? t.categoryName : null,
      isTransfer: t.isTransfer === true,
      occurredOn: t.occurredOn,
      merchant: typeof t.merchant === 'string' ? t.merchant.slice(0, 120) : null,
      counterparty: typeof t.counterparty === 'string' ? t.counterparty.slice(0, 120) : null,
      confidence:
        typeof t.confidence === 'number' && t.confidence >= 0 && t.confidence <= 1 ? t.confidence : 0,
      reviewStatus: t.reviewStatus,
      dedupHash: typeof t.dedupHash === 'string' ? t.dedupHash.slice(0, 128) : null,
      source: typeof t.source === 'string' ? t.source.slice(0, 24) : 'manual',
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// Pipeline output → captured rows
// ---------------------------------------------------------------------------

/**
 * Turn the pipeline's prepared rows into captured rows the browser can hold.
 *
 * `categoryName` is resolved from the ID here rather than taken from the model's output. The pipeline
 * already mapped the model's category NAME onto one of the user's ids, or onto null when it
 * recognised nothing; re-reading the model's string would let an invented category appear in the UI
 * as though it had been accepted.
 */
export function toCaptured(
  prepared: PreparedTxn[],
  dataset: DemoDataset,
  idPrefix: string,
): DemoCapturedTxn[] {
  const nameById = new Map(dataset.categories.map((c) => [c.id, c.name]))
  return prepared.map((p, i) => ({
    id: `${idPrefix}-${i}`,
    amountCents: p.amountCents,
    currency: p.currency,
    type: p.type,
    categoryId: p.categoryId,
    categoryName: p.categoryId ? nameById.get(p.categoryId) ?? null : null,
    isTransfer: p.isTransfer,
    occurredOn: p.occurredOn,
    merchant: p.merchant,
    counterparty: p.counterparty,
    confidence: p.confidence,
    reviewStatus: p.reviewStatus,
    dedupHash: p.dedupHash,
    source: p.source,
  }))
}

export interface MergeResult {
  kept: DemoCapturedTxn[]
  /** Rows refused because an identical bank reference was already in the ledger. */
  duplicatesDropped: DemoCapturedTxn[]
}

/**
 * Add new captures to the existing ones, applying the same uniqueness rule the production index
 * enforces: refuse a row whose `dedupHash` is already present.
 *
 * A NULL hash is never a collision, and that is the load-bearing half. The pipeline leaves the hash
 * null when the only evidence was "same amount, same minute, no reference", because treating that as
 * a duplicate would merge two real transactions and hide money.
 */
export function mergeCaptured(
  existing: DemoCapturedTxn[],
  incoming: DemoCapturedTxn[],
): MergeResult {
  const seen = new Set(existing.map((t) => t.dedupHash).filter((h): h is string => h !== null))
  const kept: DemoCapturedTxn[] = []
  const duplicatesDropped: DemoCapturedTxn[] = []
  for (const t of incoming) {
    if (t.dedupHash !== null && seen.has(t.dedupHash)) {
      duplicatesDropped.push(t)
      continue
    }
    if (t.dedupHash !== null) seen.add(t.dedupHash)
    kept.push(t)
  }
  return { kept, duplicatesDropped }
}

// ---------------------------------------------------------------------------
// The ledger the services read
// ---------------------------------------------------------------------------

export interface DemoLedger {
  dataset: DemoDataset
  /** Fixture history plus everything captured this session, date-ordered. */
  txns: QueriedTxn[]
  /** Only the captures, newest first — what the demo's "just now" list shows. */
  captured: DemoCapturedTxn[]
  /**
   * LIVE rates, injected by the route that fetched them. Empty when the provider was unreachable,
   * in which case `fxPosition` will refuse to convert and the page reports FX as unavailable rather
   * than inventing a number.
   */
  fxRates: FxRate[]
}

/**
 * Assemble the ledger for one request.
 *
 * `pending` captures are INCLUDED, matching production: a low-confidence extraction is stored with
 * `review_status = 'pending'` and is real money that happened, not a draft. What `pending` changes is
 * that the app asks the user to check the details — it does not pretend the transaction is absent
 * until they do.
 */
export function buildLedger(
  home: DemoHome,
  today: string,
  captured: DemoCapturedTxn[],
  fxRates: FxRate[],
): DemoLedger {
  const dataset = buildDataset(home, today)
  const asQueried: QueriedTxn[] = captured.map((t) => ({
    id: t.id,
    amountCents: t.amountCents,
    currency: t.currency,
    type: t.type,
    categoryId: t.categoryId,
    categoryName: t.categoryName,
    isTransfer: t.isTransfer,
    occurredOn: t.occurredOn,
    merchant: t.merchant,
    counterparty: t.counterparty,
    accountId: 'acct-current',
  }))

  const txns = [...dataset.txns, ...asQueried].sort((a, b) =>
    a.occurredOn < b.occurredOn ? -1 : a.occurredOn > b.occurredOn ? 1 : 0,
  )

  return { dataset, txns, captured: [...captured].reverse(), fxRates }
}

/**
 * A stub client. The insight services thread `supabase` through to their injected query
 * collaborators and never touch it themselves when those are supplied, so this exists only to satisfy
 * the parameter — and it THROWS rather than returning an empty result, so a code path that genuinely
 * tries to reach a database on the demo surface fails loudly instead of quietly reporting zero.
 */
export const DEMO_NO_DB: QuerySupabaseClient = {
  from: () => {
    throw new Error('demo: no database — every read must come through the injected queries')
  },
}

/**
 * The `InsightQueries` implementation. This is the whole trick: every analytics service, and
 * therefore every assistant tool, already takes its reads through this interface, so pointing them at
 * a fixture is a parameter change rather than a fork of the logic.
 */
export function queriesFor(ledger: DemoLedger): InsightQueries {
  return {
    getTransactionsInRange: async (_client, range) => inRange(ledger.txns, range),
    getBudgets: async (_client, month): Promise<Budget[]> =>
      ledger.dataset.budgets.filter((b) => b.monthYYYYMM === month),
    getGoals: async (): Promise<GoalRow[]> => ledger.dataset.goals,
    getFxRates: async (_client, quote): Promise<FxRate[]> =>
      ledger.fxRates.filter((r) => r.quote === quote),
    getProfileCurrency: async () => ledger.dataset.persona.currency,
  }
}

/**
 * Range filter with the same INCLUSIVE bounds the real query uses (`gte`/`lte` on a date column). An
 * off-by-one here would quietly drop the first or last day of every month and make every
 * month-to-month comparison on the page slightly wrong.
 */
function inRange(txns: QueriedTxn[], range: { from?: string; to?: string }): QueriedTxn[] {
  const { from, to } = range
  if (!from && !to) return txns
  return txns.filter((t) => (!from || t.occurredOn >= from) && (!to || t.occurredOn <= to))
}
