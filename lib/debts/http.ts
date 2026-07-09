/**
 * lib/debts/http.ts — R15 debt route logic (framework-thin, injectable).
 *
 * Mirrors the goals routes in lib/insights/http.ts: a tiny App Router wrapper
 * delegates here; every collaborator (client factory, auth gate, service) is
 * injected via `deps` so this is unit-testable with no server/DB.
 *
 * FLOW:
 *   GET   /api/debts        → list the caller's debts (+ outstanding).
 *   POST  /api/debts        → create a debt.
 *   PATCH /api/debts        → update a debt / record a payment (body carries id).
 *
 *   401 unauthorized (no session) · 400 bad_request (validation) ·
 *   404 not_found (unknown/foreign id) · 500 server_error (sanitized).
 *
 * SECURITY: user_id only from server-revalidated getUser(); all reads/writes go
 * through the request-scoped RLS client. Debts are UNGATED (free feature, like
 * goals) — no entitlement check. Errors wrapped in static messages, no leak.
 */
import type {
  QuerySupabaseClient,
  WriteSupabaseClient,
} from '@/lib/db/queries'
import { getDebts } from './queries'
import {
  createDebtForUser,
  updateDebtForUser,
  toView,
  DebtNotFoundError,
  DebtValidationError,
} from './service'
import { type Debt } from './model'

export interface DebtsSupabaseClient {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }
  from: (table: string) => unknown
}

export interface DebtsDeps {
  createClient?: () => Promise<DebtsSupabaseClient>
  getDebts?: (supabase: QuerySupabaseClient) => Promise<Debt[]>
  createDebt?: typeof createDebtForUser
  updateDebt?: typeof updateDebtForUser
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function loadRealCreateClient(): Promise<DebtsSupabaseClient> {
  const mod = await import('@/lib/supabase/server')
  return (await mod.createClient()) as unknown as DebtsSupabaseClient
}

class BadRequest extends Error {}

const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const CURRENCY_RE = /^[A-Za-z]{3}$/

/** The auth-gated runner: getUser → 401, run `fn`, map errors. */
async function withAuth(
  deps: DebtsDeps,
  fn: (supabase: DebtsSupabaseClient, userId: string) => Promise<Response>,
): Promise<Response> {
  const createClient = deps.createClient ?? loadRealCreateClient
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) return json(401, { error: 'unauthorized' })
  try {
    return await fn(supabase, user.id)
  } catch (err) {
    if (err instanceof BadRequest) return json(400, { error: 'bad_request', message: err.message })
    if (err instanceof DebtValidationError) return json(400, { error: 'bad_request', message: err.message })
    if (err instanceof DebtNotFoundError) {
      return json(404, { error: 'not_found', message: 'No debt with that id.' })
    }
    return json(500, {
      error: 'server_error',
      message: 'Something went wrong with that debt. Please try again.',
    })
  }
}

// --- GET: list -------------------------------------------------------------

export function handleDebtsGet(_request: Request, deps: DebtsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase) => {
    const list = deps.getDebts ?? getDebts
    const debts = await list(supabase as unknown as QuerySupabaseClient)
    return json(200, { debts: debts.map(toView) })
  })
}

// --- shared validators -----------------------------------------------------

function requireIntMinor(v: unknown, field: string, opts: { positive?: boolean } = {}): number {
  if (!Number.isInteger(v)) throw new BadRequest(`"${field}" must be an integer (minor units).`)
  const n = v as number
  if (opts.positive && n <= 0) throw new BadRequest(`"${field}" must be greater than 0.`)
  if (!opts.positive && n < 0) throw new BadRequest(`"${field}" must be zero or greater.`)
  return n
}

function optionalDate(v: unknown, field: string): string | null | undefined {
  if (v === undefined) return undefined
  if (v === null) return null
  if (typeof v !== 'string' || !DATE_RE.test(v)) {
    throw new BadRequest(`"${field}" must be a YYYY-MM-DD date or null.`)
  }
  return v
}

function optionalCurrency(v: unknown): string | undefined {
  if (v === undefined) return undefined
  if (typeof v !== 'string' || !CURRENCY_RE.test(v)) {
    throw new BadRequest('"currency" must be a 3-letter code.')
  }
  return v.toUpperCase()
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new BadRequest('Request body must be valid JSON.')
  }
  if (!body || typeof body !== 'object') throw new BadRequest('Request body must be a JSON object.')
  return body as Record<string, unknown>
}

// --- POST: create ----------------------------------------------------------

export function handleDebtsPost(request: Request, deps: DebtsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, userId) => {
    const create = deps.createDebt ?? createDebtForUser
    const b = await readJson(request)

    if (b.direction !== 'owed_to_me' && b.direction !== 'i_owe') {
      throw new BadRequest('"direction" must be "owed_to_me" or "i_owe".')
    }
    if (typeof b.counterparty !== 'string' || b.counterparty.trim() === '') {
      throw new BadRequest('A non-empty "counterparty" is required.')
    }
    const principalCents = requireIntMinor(b.principalCents, 'principalCents', { positive: true })
    const paidCents = b.paidCents === undefined ? 0 : requireIntMinor(b.paidCents, 'paidCents')
    if (paidCents > principalCents) {
      throw new BadRequest('"paidCents" cannot exceed "principalCents".')
    }

    const view = await create(
      supabase as unknown as WriteSupabaseClient,
      userId,
      {
        direction: b.direction,
        counterparty: b.counterparty.trim(),
        principalCents,
        paidCents,
        currency: optionalCurrency(b.currency),
        dueDate: optionalDate(b.dueDate, 'dueDate'),
        note: typeof b.note === 'string' ? b.note : null,
      },
    )
    return json(201, { debt: view })
  })
}

// --- PATCH: update / record payment ----------------------------------------

export function handleDebtsPatch(request: Request, deps: DebtsDeps = {}): Promise<Response> {
  return withAuth(deps, async (supabase, _userId) => {
    const update = deps.updateDebt ?? updateDebtForUser
    const b = await readJson(request)

    if (typeof b.id !== 'string' || b.id.trim() === '') {
      throw new BadRequest('A debt "id" is required.')
    }

    const input: Parameters<typeof updateDebtForUser>[3] = {}
    if (b.counterparty !== undefined) {
      if (typeof b.counterparty !== 'string' || b.counterparty.trim() === '') {
        throw new BadRequest('"counterparty" must be a non-empty string.')
      }
      input.counterparty = b.counterparty.trim()
    }
    if (b.principalCents !== undefined) {
      input.principalCents = requireIntMinor(b.principalCents, 'principalCents', { positive: true })
    }
    if (b.addPaymentCents !== undefined) {
      input.addPaymentCents = requireIntMinor(b.addPaymentCents, 'addPaymentCents', { positive: true })
    }
    const currency = optionalCurrency(b.currency)
    if (currency !== undefined) input.currency = currency
    const dueDate = optionalDate(b.dueDate, 'dueDate')
    if (dueDate !== undefined) input.dueDate = dueDate
    if (b.note !== undefined) input.note = typeof b.note === 'string' ? b.note : null
    if (b.status !== undefined) {
      if (b.status !== 'open' && b.status !== 'written_off' && b.status !== 'settled' && b.status !== 'partial') {
        throw new BadRequest('"status" must be one of open, partial, settled, written_off.')
      }
      input.status = b.status
    }

    if (Object.keys(input).length === 0) {
      throw new BadRequest('Provide at least one field to update.')
    }

    const view = await update(
      supabase as unknown as WriteSupabaseClient,
      supabase as unknown as QuerySupabaseClient,
      b.id,
      input,
    )
    return json(200, { debt: view })
  })
}
