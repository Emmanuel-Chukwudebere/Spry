/**
 * lib/insights/http.ts
 *
 * R10 — Shared insights/goals ROUTE logic (framework-thin), mirroring R8's
 * lib/ingest/http.ts split so the logic is unit-testable WITHOUT a live server,
 * DB, or network. The App Router route files are tiny wrappers that delegate
 * here; every collaborator (client factory, auth gate, query layer) is injected
 * via `deps`.
 *
 * COMMON FLOW per GET request:
 *   1. getUser() gate            → 401 { error:'unauthorized' } when no user.
 *   2. parse + validate params   → 400 { error:'bad_request', message } on bad input.
 *   3. run the insight service   → reads through the RLS-scoped client.
 *   4. 200 { ...result }.
 *   5. MixedCurrencyError        → 422 { error:'mixed_currency', message }.
 *      any other throw           → 500 { error:'server_error', message } (no leak).
 *
 * SECURITY: user_id comes ONLY from the server-revalidated getUser(); reads go
 * through the request-scoped, RLS-enforcing anon client. Errors are wrapped in
 * static friendly messages — raw error text / secrets are NEVER echoed.
 */

import { MixedCurrencyError } from '@/lib/money'
import * as service from './service'
import type { InsightQueries } from './service'
import {
  createGoal as defaultCreateGoal,
  updateGoal as defaultUpdateGoal,
  type QuerySupabaseClient,
  type WriteSupabaseClient,
  type GoalRow,
} from '@/lib/db/queries'
import { readPlan, type EnforceSupabaseClient } from '@/lib/billing/enforce'
import { requireFeature } from '@/lib/billing/gate'
import type { Feature, Plan } from '@/lib/billing/entitlements'

// ---------------------------------------------------------------------------
// Types + injectable deps
// ---------------------------------------------------------------------------

export interface InsightsSupabaseClient {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }
  from: (table: string) => unknown
}

export interface InsightsDeps {
  createClient?: () => Promise<InsightsSupabaseClient>
  queries?: InsightQueries
  createGoal?: typeof defaultCreateGoal
  updateGoal?: typeof defaultUpdateGoal
  /**
   * Plan reader seam (R-PRICE). Defaults to reading the profile via the RLS
   * client. Only used by feature-gated insights (fx, leaks). Tests inject a fake.
   */
  readPlan?: (supabase: InsightsSupabaseClient) => Promise<Plan>
  /** Injected clock for deterministic month/asOf defaults. */
  now?: () => Date
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** JSON response helper — runtime-agnostic (no NextResponse dependency). */
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** Lazily load the real request-scoped client (imports next/headers). */
async function loadRealCreateClient(): Promise<InsightsSupabaseClient> {
  const mod = await import('@/lib/supabase/server')
  return (await mod.createClient()) as unknown as InsightsSupabaseClient
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const CURRENCY_RE = /^[A-Za-z]{3}$/

/** YYYY-MM for a Date in UTC. */
function monthOf(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
/** YYYY-MM-DD for a Date in UTC. */
function dateOf(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`
}

class BadRequest extends Error {}

/** Validate a YYYY-MM param, defaulting to the current month when absent. */
function paramMonth(url: URL, now: Date): string {
  const raw = url.searchParams.get('month')
  if (raw === null || raw === '') return monthOf(now)
  if (!MONTH_RE.test(raw)) throw new BadRequest('month must be in YYYY-MM format.')
  return raw
}

/** Validate a YYYY-MM-DD param (or throw). */
function paramDate(url: URL, key: string): string | null {
  const raw = url.searchParams.get(key)
  if (raw === null || raw === '') return null
  if (!DATE_RE.test(raw)) throw new BadRequest(`${key} must be in YYYY-MM-DD format.`)
  return raw
}

/** Validate a 3-letter currency param, defaulting when absent. */
function paramCurrency(url: URL, key: string, fallback: string): string {
  const raw = url.searchParams.get(key)
  if (raw === null || raw === '') return fallback
  if (!CURRENCY_RE.test(raw)) throw new BadRequest(`${key} must be a 3-letter currency code.`)
  return raw.toUpperCase()
}

/**
 * Resolve a [from,to] range from params, defaulting to the current month and
 * enforcing from <= to. Used by over-time / fx / leaks.
 */
function paramRange(url: URL, now: Date): { from: string; to: string } {
  const from = paramDate(url, 'from') ?? `${monthOf(now)}-01`
  const to = paramDate(url, 'to') ?? dateOf(now)
  if (from > to) throw new BadRequest('"from" must be on or before "to".')
  return { from, to }
}

/** The auth-gated runner: getUser → 401, then run `fn`, mapping errors. */
async function withAuth(
  deps: InsightsDeps,
  fn: (
    supabase: QuerySupabaseClient,
    userId: string,
    queries: InsightQueries,
    now: Date,
  ) => Promise<Response>,
): Promise<Response> {
  const createClient = deps.createClient ?? loadRealCreateClient
  const queries = deps.queries ?? service.defaultQueries
  const now = (deps.now ?? (() => new Date()))()

  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) return json(401, { error: 'unauthorized' })

  try {
    return await fn(supabase as unknown as QuerySupabaseClient, user.id, queries, now)
  } catch (err) {
    if (err instanceof BadRequest) {
      return json(400, { error: 'bad_request', message: err.message })
    }
    if (err instanceof MixedCurrencyError) {
      return json(422, {
        error: 'mixed_currency',
        message:
          'This view spans more than one currency. Specify a single currency to aggregate.',
      })
    }
    return json(500, {
      error: 'server_error',
      message: 'Something went wrong computing that insight. Please try again.',
    })
  }
}

/**
 * R-PRICE feature gate for a paid insight. Reads the caller's plan and, when the
 * feature is not entitled, returns a 402 upgrade_required Response; otherwise
 * null (caller proceeds). Runs INSIDE withAuth so it's already past the 401 gate.
 */
async function gateInsightFeature(
  deps: InsightsDeps,
  supabase: QuerySupabaseClient,
  feature: Feature,
): Promise<Response | null> {
  const read =
    deps.readPlan ??
    ((sb: InsightsSupabaseClient) => readPlan(sb as unknown as EnforceSupabaseClient))
  const plan = await read(supabase as unknown as InsightsSupabaseClient)
  const gate = requireFeature(plan, feature)
  if (gate.ok) return null
  return json(402, {
    error: 'upgrade_required',
    feature: gate.upgrade.feature,
    currentPlan: gate.upgrade.currentPlan,
    requiredPlan: gate.upgrade.requiredPlan,
  })
}

// ---------------------------------------------------------------------------
// Insight GET handlers
// ---------------------------------------------------------------------------

export function handleSummary(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    const url = new URL(request.url)
    const month = paramMonth(url, now)
    return json(200, await service.getSummary(supabase, month, queries))
  })
}

export function handleByCategory(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    const url = new URL(request.url)
    const month = paramMonth(url, now)
    return json(200, await service.getByCategory(supabase, month, queries))
  })
}

export function handleOverTime(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    const url = new URL(request.url)
    const range = paramRange(url, now)
    const g = url.searchParams.get('granularity') ?? 'day'
    if (g !== 'day' && g !== 'week' && g !== 'month') {
      throw new BadRequest('granularity must be one of "day", "week", or "month".')
    }
    return json(200, await service.getOverTime(supabase, range, g, queries))
  })
}

export function handleProjection(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    const url = new URL(request.url)
    const month = paramMonth(url, now)
    const asOf = paramDate(url, 'asOf') ?? dateOf(now)
    return json(200, await service.getProjection(supabase, month, asOf, queries))
  })
}

export function handleBudgets(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    const url = new URL(request.url)
    const month = paramMonth(url, now)
    return json(200, await service.getBudgetStatus(supabase, month, queries))
  })
}

export function handleFx(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    // R-PRICE: FX intelligence is a Pro+ feature. Free/Plus → 402 upgrade_required.
    const gated = await gateInsightFeature(deps, supabase, 'fx')
    if (gated) return gated
    const url = new URL(request.url)
    const quote = paramCurrency(url, 'quote', 'NGN')
    const range = paramRange(url, now)
    return json(200, await service.getFxPosition(supabase, quote, range, queries))
  })
}

export function handleLeaks(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    // R-PRICE: leak detection is a Plus+ feature. Free → 402 upgrade_required.
    const gated = await gateInsightFeature(deps, supabase, 'leakDetection')
    if (gated) return gated
    const url = new URL(request.url)
    // Leaks look back further than a month by default (need >=3 cycles to detect).
    const to = paramDate(url, 'to') ?? dateOf(now)
    const from = paramDate(url, 'from') ?? dateOf(new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), now.getUTCDate())))
    if (from > to) throw new BadRequest('"from" must be on or before "to".')
    return json(200, await service.getLeaks(supabase, { from, to }, queries))
  })
}

// ---------------------------------------------------------------------------
// Goals: GET (progress) / POST (create) / PATCH (update)
// ---------------------------------------------------------------------------

export function handleGoalsGet(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId, queries, now) => {
    const url = new URL(request.url)
    const asOf = paramDate(url, 'asOf') ?? dateOf(now)
    return json(200, await service.getGoalsProgress(supabase, asOf, queries))
  })
}

/** Parse + validate a goal create body. */
function parseGoalCreate(body: unknown): {
  name: string
  targetCents: number
  savedCents?: number
  targetDate?: string | null
} {
  if (!body || typeof body !== 'object') throw new BadRequest('Request body must be a JSON object.')
  const b = body as Record<string, unknown>
  if (typeof b.name !== 'string' || b.name.trim() === '') {
    throw new BadRequest('A non-empty "name" is required.')
  }
  if (!Number.isInteger(b.targetCents) || (b.targetCents as number) <= 0) {
    throw new BadRequest('"targetCents" must be a positive integer (minor units).')
  }
  if (b.savedCents !== undefined && (!Number.isInteger(b.savedCents) || (b.savedCents as number) < 0)) {
    throw new BadRequest('"savedCents" must be a non-negative integer (minor units).')
  }
  if (b.targetDate !== undefined && b.targetDate !== null && (typeof b.targetDate !== 'string' || !DATE_RE.test(b.targetDate))) {
    throw new BadRequest('"targetDate" must be a YYYY-MM-DD date.')
  }
  return {
    name: b.name.trim(),
    targetCents: b.targetCents as number,
    savedCents: b.savedCents as number | undefined,
    targetDate: (b.targetDate ?? null) as string | null,
  }
}

export function handleGoalsPost(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, userId) => {
    const createGoal = deps.createGoal ?? defaultCreateGoal
    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new BadRequest('Request body must be valid JSON.')
    }
    const input = parseGoalCreate(body)
    const goal: GoalRow = await createGoal(
      supabase as unknown as WriteSupabaseClient,
      userId,
      input,
    )
    return json(201, { goal })
  })
}

/** Parse + validate a goal patch body. Requires id + >=1 mutable field. */
function parseGoalPatch(body: unknown): {
  id: string
  patch: { name?: string; targetCents?: number; savedCents?: number; targetDate?: string | null }
} {
  if (!body || typeof body !== 'object') throw new BadRequest('Request body must be a JSON object.')
  const b = body as Record<string, unknown>
  if (typeof b.id !== 'string' || b.id.trim() === '') {
    throw new BadRequest('A goal "id" is required.')
  }
  const patch: { name?: string; targetCents?: number; savedCents?: number; targetDate?: string | null } = {}
  if (b.name !== undefined) {
    if (typeof b.name !== 'string' || b.name.trim() === '') throw new BadRequest('"name" must be a non-empty string.')
    patch.name = b.name.trim()
  }
  if (b.targetCents !== undefined) {
    if (!Number.isInteger(b.targetCents) || (b.targetCents as number) <= 0) {
      throw new BadRequest('"targetCents" must be a positive integer (minor units).')
    }
    patch.targetCents = b.targetCents as number
  }
  if (b.savedCents !== undefined) {
    if (!Number.isInteger(b.savedCents) || (b.savedCents as number) < 0) {
      throw new BadRequest('"savedCents" must be a non-negative integer (minor units).')
    }
    patch.savedCents = b.savedCents as number
  }
  if (b.targetDate !== undefined) {
    if (b.targetDate !== null && (typeof b.targetDate !== 'string' || !DATE_RE.test(b.targetDate))) {
      throw new BadRequest('"targetDate" must be a YYYY-MM-DD date or null.')
    }
    patch.targetDate = (b.targetDate ?? null) as string | null
  }
  if (Object.keys(patch).length === 0) {
    throw new BadRequest('Provide at least one field to update.')
  }
  return { id: b.id, patch }
}

export function handleGoalsPatch(request: Request, deps: InsightsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase) => {
    const updateGoal = deps.updateGoal ?? defaultUpdateGoal
    let body: unknown
    try {
      body = await request.json()
    } catch {
      throw new BadRequest('Request body must be valid JSON.')
    }
    const { id, patch } = parseGoalPatch(body)
    const goal = await updateGoal(supabase as unknown as WriteSupabaseClient, id, patch)
    if (!goal) return json(404, { error: 'not_found', message: 'No goal with that id.' })
    return json(200, { goal })
  })
}
