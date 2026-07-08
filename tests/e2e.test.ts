/**
 * tests/e2e.test.ts
 *
 * R14 — END-TO-END (API level). NO live server, NO network, NO real DB.
 *
 * WHY API-level, not Playwright: this is a BACKEND-ONLY build (the UI is built
 * separately from the API contract). A browser E2E would test a UI that does not
 * exist here. The meaningful end-to-end for THIS repo is: drive the REAL route
 * handlers through a SHARED in-memory database so the CROSS-MODULE wiring —
 * which unit tests each mock in isolation — is exercised for real:
 *
 *   Flow A (happy path):  POST /api/ingest/text (SMS)  →  R7 pipeline (fake
 *     extractor, real netting/dedup/persist)  →  rows land in the shared DB  →
 *     GET /api/insights/summary reads them back  →  income/expense reconcile.
 *
 *   Flow B (entitlement): a FREE user hits the monthly parse limit  →  the next
 *     ingest returns 429 rate_limited with requiredPlan  →  and a paid-only
 *     insight (tax/leaks) returns 402 upgrade_required. Proves R-PRICE gating is
 *     wired into the live routes, not just the unit under test.
 *
 * The ONLY fakes are the two things a test genuinely cannot run: the Supabase
 * client (replaced by an in-memory store implementing the same query/write
 * surface) and the Mistral extractor (replaced by a deterministic stub). Every
 * other layer — pipeline, netting, dedup, persist, money engine, insights
 * services, entitlements, rate-limit RPC — is the REAL production code.
 */

import { describe, it, expect } from 'vitest'
import { handleCapture, parseTextInput } from '@/lib/ingest/http'
import { handleSummary, handleLeaks } from '@/lib/insights/http'
import type { ExtractedTransaction } from '@/lib/ai/schemas'
import type { RawCapture, IngestResult } from '@/lib/ingest/pipeline'
import { ingest as realIngest } from '@/lib/ingest/pipeline'

// ---------------------------------------------------------------------------
// In-memory database implementing the Supabase surfaces the routes touch.
// One store is shared across ingest (writes) and insights (reads) so a txn
// captured via the ingest route is visible to the summary route — the whole
// point of an E2E.
// ---------------------------------------------------------------------------

interface Row {
  [k: string]: unknown
}

class MemoryDB {
  tables: Record<string, Row[]> = {
    profiles: [],
    accounts: [],
    categories: [],
    transactions: [],
    raw_captures: [],
    budgets: [],
    goals: [],
    fx_rates: [],
    usage_counters: [],
  }
  private seq = 0
  private id() {
    this.seq += 1
    return `id-${this.seq}`
  }

  seedUser(userId: string, opts: { plan?: string; currency?: string; country?: string } = {}) {
    this.tables.profiles.push({
      id: userId,
      email: `${userId}@x.test`,
      plan: opts.plan ?? 'free',
      currency: opts.currency ?? 'NGN',
      country: opts.country ?? 'NG',
    })
  }

  /** A structural client scoped to `userId` (mimics RLS: reads/writes see only this user). */
  clientFor(userId: string) {
    const db = this
    // A tiny chainable select builder: filters applied in-memory, awaitable.
    function selectChain(table: string, filters: [string, unknown][]) {
      const run = () => {
        let rows = (db.tables[table] ?? []).filter((r) =>
          filters.every(([c, v]) => r[c] === v),
        )
        // RLS emulation: user-owned tables are auto-scoped to userId.
        if ('user_id' in (rows[0] ?? {}) || table === 'transactions' || table === 'categories' || table === 'budgets' || table === 'goals' || table === 'raw_captures' || table === 'usage_counters') {
          rows = rows.filter((r) => r.user_id === undefined || r.user_id === userId)
        }
        if (table === 'profiles') rows = rows.filter((r) => r.id === userId)
        return { data: rows, error: null as null }
      }
      const chain: Record<string, unknown> = {
        eq: (c: string, v: unknown) => selectChain(table, [...filters, [c, v]]),
        gte: (c: string, v: unknown) => {
          const sub = selectChain(table, filters) as unknown as { _post: ((r: Row[]) => Row[])[] }
          void sub
          return makeBounded(table, filters, [[c, '>=', v]])
        },
        lte: (c: string, v: unknown) => makeBounded(table, filters, [[c, '<=', v]]),
        order: () => selectChain(table, filters),
        single: async () => {
          const { data } = run()
          return { data: data[0] ?? null, error: null }
        },
        maybeSingle: async () => {
          const { data } = run()
          return { data: data[0] ?? null, error: null }
        },
        then: (resolve: (v: unknown) => unknown) => resolve(run()),
      }
      return chain
    }
    // Range-bounded variant (gte/lte on a comparable column, e.g. occurred_on).
    function makeBounded(table: string, eqFilters: [string, unknown][], bounds: [string, string, unknown][]) {
      const run = () => {
        let rows = (db.tables[table] ?? []).filter((r) => eqFilters.every(([c, v]) => r[c] === v))
        rows = rows.filter((r) => r.user_id === undefined || r.user_id === userId)
        for (const [c, op, v] of bounds) {
          rows = rows.filter((r) => (op === '>=' ? (r[c] as string) >= (v as string) : (r[c] as string) <= (v as string)))
        }
        return { data: rows, error: null as null }
      }
      const chain: Record<string, unknown> = {
        eq: (c: string, v: unknown) => makeBoundedEq(table, [...eqFilters, [c, v]], bounds),
        gte: (c: string, v: unknown) => makeBounded(table, eqFilters, [...bounds, [c, '>=', v]]),
        lte: (c: string, v: unknown) => makeBounded(table, eqFilters, [...bounds, [c, '<=', v]]),
        order: () => makeBounded(table, eqFilters, bounds),
        then: (resolve: (v: unknown) => unknown) => resolve(run()),
      }
      return chain
    }
    function makeBoundedEq(table: string, eqFilters: [string, unknown][], bounds: [string, string, unknown][]) {
      return makeBounded(table, eqFilters, bounds)
    }

    return {
      auth: {
        getUser: async () => ({ data: { user: { id: userId } } }),
      },
      from(table: string) {
        return {
          select: (_cols?: string) => selectChain(table, []),
          insert: (values: Row) => ({
            select: (_c?: string) => ({
              single: async () => {
                // dedup: (user_id, dedup_hash) unique when dedup_hash present
                if (
                  table === 'transactions' &&
                  values.dedup_hash != null &&
                  db.tables.transactions.some(
                    (r) => r.user_id === userId && r.dedup_hash === values.dedup_hash,
                  )
                ) {
                  return { data: null, error: { code: '23505', message: 'duplicate' } }
                }
                const row = { id: db.id(), user_id: userId, ...values }
                db.tables[table].push(row)
                return { data: { id: row.id as string }, error: null }
              },
            }),
          }),
          update: (values: Row) => ({
            eq: async (c: string, v: unknown) => {
              for (const r of db.tables[table]) {
                if (r[c] === v && (r.user_id === undefined || r.user_id === userId)) Object.assign(r, values)
              }
              return { data: null, error: null }
            },
          }),
        }
      },
      // increment_usage RPC (mirrors migration 0007: atomic upsert-and-return).
      rpc: async (fn: string, args: Record<string, unknown>) => {
        if (fn !== 'increment_usage') return { data: null, error: { message: 'unknown rpc' } }
        const { p_user_id, p_metric, p_period } = args as {
          p_user_id: string
          p_metric: string
          p_period: string
        }
        let row = db.tables.usage_counters.find(
          (r) => r.user_id === p_user_id && r.metric === p_metric && r.period === p_period,
        )
        if (!row) {
          row = { id: db.id(), user_id: p_user_id, metric: p_metric, period: p_period, count: 0 }
          db.tables.usage_counters.push(row)
        }
        row.count = (row.count as number) + 1
        return { data: row.count, error: null }
      },
    }
  }
}

// ---------------------------------------------------------------------------
// A deterministic extractor stub standing in for Mistral. Returns a single
// income OR expense from a marker in the text, so the pipeline (netting, dedup,
// confidence gate, persist) runs for real over a known input.
// ---------------------------------------------------------------------------

function fakeExtractor(txn: Partial<ExtractedTransaction>) {
  // TextExtractor returns ExtractedTransaction[] (the pipeline maps over it).
  return async (): Promise<ExtractedTransaction[]> => [
    {
      direction: txn.direction ?? 'debit',
      amount_cents: txn.amount_cents ?? 0,
      currency: txn.currency ?? 'NGN',
      occurred_at: txn.occurred_at ?? '2026-07-03T10:00:00+01:00',
      balance_after_cents: txn.balance_after_cents ?? null,
      rail_or_code: txn.rail_or_code ?? null,
      counterparty: txn.counterparty ?? null,
      channel: txn.channel ?? 'sms',
      external_ref: txn.external_ref ?? null,
      category: txn.category ?? null,
      is_self_transfer: txn.is_self_transfer ?? false,
      confidence: txn.confidence ?? 0.95, // high → auto-saved
      notes: txn.notes ?? '', // schema: notes is a required string
    },
  ]
}

/** Fire an ingest through the REAL handler + REAL pipeline, fake extractor+DB. */
async function ingestText(
  db: MemoryDB,
  userId: string,
  text: string,
  extracted: Partial<ExtractedTransaction>,
) {
  const client = db.clientFor(userId)
  return handleCapture(
    new Request('http://x/api/ingest/text', {
      method: 'POST',
      body: JSON.stringify({ text, channel: 'sms' }),
      headers: { 'content-type': 'application/json' },
    }),
    parseTextInput,
    {
      createClient: async () => client as never,
      // real pipeline, but inject the fake extractor into it
      ingest: (raw: RawCapture, ctx, _deps) =>
        realIngest(raw, ctx, { extractText: fakeExtractor(extracted) }) as Promise<IngestResult>,
      now: () => new Date('2026-07-03T10:00:00Z'),
    },
  )
}

// ===========================================================================
// Flow A — happy path: SMS ingest → persisted → visible in insights
// ===========================================================================

describe('E2E Flow A — capture an SMS, see it in insights', () => {
  it('ingests income + expense and the summary reconciles', async () => {
    const db = new MemoryDB()
    const user = 'user-A'
    db.seedUser(user, { plan: 'free', currency: 'NGN' })

    // 1. Salary credit ₦500,000
    const r1 = await ingestText(db, user, 'Credit alert: NGN500,000.00 salary', {
      direction: 'credit',
      amount_cents: 500_000_00,
      external_ref: 'REF-SAL-1',
      occurred_at: '2026-07-01T09:00:00+01:00',
    })
    expect(r1.status).toBe(200)
    const b1 = await r1.json()
    expect(b1.savedIds.length).toBe(1) // auto-saved (confidence 0.95)

    // 2. Groceries debit ₦12,500
    const r2 = await ingestText(db, user, 'Debit: NGN12,500.00 at Market', {
      direction: 'debit',
      amount_cents: 12_500_00,
      external_ref: 'REF-EXP-1',
      occurred_at: '2026-07-02T18:00:00+01:00',
    })
    expect(r2.status).toBe(200)
    expect((await r2.json()).savedIds.length).toBe(1)

    // 3. Insights summary reads the SAME shared DB back.
    const sres = await handleSummary(
      new Request('http://x/api/insights/summary?month=2026-07'),
      { createClient: async () => db.clientFor(user) as never, now: () => new Date('2026-07-03T10:00:00Z') },
    )
    expect(sres.status).toBe(200)
    const summary = await sres.json()
    expect(summary.currency).toBe('NGN')
    expect(summary.incomeCents).toBe(500_000_00)
    expect(summary.expenseCents).toBe(12_500_00)
    expect(summary.netCents).toBe(487_500_00)
    expect(summary.balanceCents).toBe(487_500_00)
  })

  it('cross-source dedup: the same external_ref captured twice persists once', async () => {
    const db = new MemoryDB()
    const user = 'user-dedup'
    db.seedUser(user)

    const first = await ingestText(db, user, 'Debit NGN3,000 ref X', {
      direction: 'debit',
      amount_cents: 3_000_00,
      external_ref: 'DUP-REF-9',
    })
    expect((await first.json()).savedIds.length).toBe(1)

    // Same external_ref again (e.g. arrives via a second channel) → dedup 23505.
    const second = await ingestText(db, user, 'Debit NGN3,000 ref X', {
      direction: 'debit',
      amount_cents: 3_000_00,
      external_ref: 'DUP-REF-9',
    })
    const b2 = await second.json()
    expect(second.status).toBe(200)
    expect(b2.savedIds.length).toBe(0) // duplicate not re-persisted

    // Exactly ONE transaction row in the DB for this user.
    expect(db.tables.transactions.filter((t) => t.user_id === user).length).toBe(1)
  })
})

// ===========================================================================
// Flow B — entitlements: free-tier limits enforced on the live routes
// ===========================================================================

describe('E2E Flow B — free-tier gating on live routes', () => {
  it('hits the monthly parse limit → 429 rate_limited with requiredPlan', async () => {
    const db = new MemoryDB()
    const user = 'user-limit'
    db.seedUser(user, { plan: 'free' })

    // free = 30 aiParsesPerMonth. Pre-fill the counter to the limit so the next
    // parse is the one that trips it. The REAL checkRateLimit derives its period
    // key from the real UTC clock (it's not the handler's injected `now`), so we
    // seed with the actual current UTC month to stay robust across run dates.
    const now = new Date()
    const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
    db.tables.usage_counters.push({
      id: 'uc1',
      user_id: user,
      metric: 'ingest',
      period,
      count: 30,
    })

    const res = await ingestText(db, user, 'Debit NGN1,000', {
      direction: 'debit',
      amount_cents: 1_000_00,
      external_ref: 'OVER-1',
    })
    expect(res.status).toBe(429)
    const body = await res.json()
    expect(body.error).toBe('rate_limited')
    expect(body.currentPlan).toBe('free')
    expect(body.requiredPlan).toBe('plus') // lowest tier raising aiParsesPerMonth
    // and NOTHING was persisted (gate short-circuits before the pipeline).
    expect(db.tables.transactions.filter((t) => t.user_id === user).length).toBe(0)
  })

  it('a free user requesting leak detection → 402 upgrade_required (feature gate)', async () => {
    const db = new MemoryDB()
    const user = 'user-free2'
    db.seedUser(user, { plan: 'free' })

    const res = await handleLeaks(
      new Request('http://x/api/insights/leaks'),
      { createClient: async () => db.clientFor(user) as never, now: () => new Date('2026-07-03T10:00:00Z') },
    )
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body).toMatchObject({
      error: 'upgrade_required',
      feature: 'leakDetection',
      currentPlan: 'free',
      requiredPlan: 'plus',
    })
  })

  it('a PLUS user CAN use leak detection (gate opens with plan)', async () => {
    const db = new MemoryDB()
    const user = 'user-plus'
    db.seedUser(user, { plan: 'plus' })

    const res = await handleLeaks(
      new Request('http://x/api/insights/leaks'),
      { createClient: async () => db.clientFor(user) as never, now: () => new Date('2026-07-03T10:00:00Z') },
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toHaveProperty('subscriptions')
  })
})
