/**
 * lib/coach/http.ts
 *
 * R12 — Coach chat ROUTE logic (framework-thin, injectable), mirroring the
 * R8/R10/R11 http split so it's unit-testable without a live server, DB, or
 * network.
 *
 * FLOW (POST /api/chat):
 *   1. getUser() gate            → 401 { error:'unauthorized' } when no user.
 *   2. parse + validate body     → 400 { error:'bad_request', message } on bad input.
 *      body = { message: string, history?: {role,content}[] }.
 *   3. run the coach agent       → tool-calls over R10/R11 under the RLS client,
 *                                  scoped to the session userId (NEVER the body).
 *   4. 200 { text, toolCalls }   → non-streaming JSON for now (streaming is a
 *                                  later nicety; assistant-ui can consume this).
 *   5. any throw                 → 500 { error:'server_error' } (no leak).
 *      (The agent itself never throws — it falls back gracefully — so a 500 here
 *      would only be a truly unexpected failure; still sanitized.)
 *
 * R-PRICE HOOK: per-day chat-cap gating (chatPerDay) slots in after the auth
 * gate → 402 upgrade_required. NOT implemented here.
 *
 * SECURITY: user_id comes ONLY from server-revalidated getUser(); the model
 * reaches data only through the typed tools under the request-scoped RLS client.
 * Errors are wrapped in static friendly messages — raw error text / secrets
 * (e.g. anything from the Mistral client) are NEVER echoed.
 */

import type { QuerySupabaseClient } from '@/lib/db/queries'
import {
  answer as defaultAnswer,
  type AgentDeps,
  type CoachHistoryMessage,
} from './agent'
import type { ToolContext } from './tools'
import {
  checkRateLimit as checkRateLimitImpl,
  type RateLimitResult,
} from '@/lib/ingest/ratelimit'
import {
  rateLimitDepsFor,
  type EnforceSupabaseClient,
} from '@/lib/billing/enforce'

// ---------------------------------------------------------------------------
// Types + injectable deps
// ---------------------------------------------------------------------------

export interface CoachSupabaseClient {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }
  from: (table: string) => unknown
}

export interface CoachDeps {
  createClient?: () => Promise<CoachSupabaseClient>
  /** The agent seam (defaults to the real coach agent). */
  answer?: typeof defaultAnswer
  /** Agent deps forwarded to answer() — e.g. an injected Mistral client in tests. */
  agentDeps?: AgentDeps
  /** ToolContext seams (queries / tax / clock) forwarded into the agent's ctx. */
  toolContext?: Partial<Pick<ToolContext, 'queries' | 'estimateTaxForUser' | 'getDeductibleTxnIds'>>
  /**
   * Per-day chat-cap seam (R-PRICE chatPerDay). Defaults to the real
   * entitlements + usage-counter check bound to the request's RLS client; tests
   * inject a fake. May be sync or async — the handler always `await`s it.
   */
  checkRateLimit?: (
    userId: string,
    metric: 'chat',
  ) => RateLimitResult | Promise<RateLimitResult>
  /** Injected clock for deterministic tool defaults. */
  now?: () => Date
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function loadRealCreateClient(): Promise<CoachSupabaseClient> {
  const mod = await import('@/lib/supabase/server')
  return (await mod.createClient()) as unknown as CoachSupabaseClient
}

/** Max question length — keeps the prompt + payload bounded. */
const MAX_MESSAGE_LEN = 4_000
/** Max history turns we accept (bounds prompt size / cost). */
const MAX_HISTORY = 20

class BadRequest extends Error {}

/** Parse + validate the request body into a question + history. */
function parseBody(body: unknown): { message: string; history: CoachHistoryMessage[] } {
  if (!body || typeof body !== 'object') {
    throw new BadRequest('Request body must be a JSON object.')
  }
  const b = body as Record<string, unknown>
  if (typeof b.message !== 'string' || b.message.trim() === '') {
    throw new BadRequest('A non-empty "message" field is required.')
  }
  if (b.message.length > MAX_MESSAGE_LEN) {
    throw new BadRequest('That message is too long.')
  }

  let history: CoachHistoryMessage[] = []
  if (b.history !== undefined && b.history !== null) {
    if (!Array.isArray(b.history)) {
      throw new BadRequest('"history" must be an array of messages.')
    }
    if (b.history.length > MAX_HISTORY) {
      throw new BadRequest('"history" is too long.')
    }
    history = b.history.map((raw, i) => {
      if (!raw || typeof raw !== 'object') {
        throw new BadRequest(`history[${i}] must be a message object.`)
      }
      const m = raw as Record<string, unknown>
      if (m.role !== 'user' && m.role !== 'assistant') {
        throw new BadRequest(`history[${i}].role must be "user" or "assistant".`)
      }
      if (typeof m.content !== 'string') {
        throw new BadRequest(`history[${i}].content must be a string.`)
      }
      return { role: m.role, content: m.content }
    })
  }

  return { message: b.message, history }
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function handleChat(request: Request, deps: CoachDeps = {}): Promise<Response> {
  const createClient = deps.createClient ?? loadRealCreateClient
  const runAgent = deps.answer ?? defaultAnswer
  const now = (deps.now ?? (() => new Date()))()

  // --- 1. Auth gate (server-revalidated; never trust client-supplied ids) ---
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) return json(401, { error: 'unauthorized' })

  // --- R-PRICE: per-day chat-cap (chatPerDay). Over the cap → 402 upgrade_required
  //     with the tier that lifts it, so the UI can render the right upsell. ---
  const checkRateLimit =
    deps.checkRateLimit ??
    ((userId: string, metric: 'chat') =>
      checkRateLimitImpl(
        userId,
        metric,
        rateLimitDepsFor(supabase as unknown as EnforceSupabaseClient),
      ))
  const rl = await checkRateLimit(user.id, 'chat')
  if (!rl.ok) {
    return json(402, {
      error: 'upgrade_required',
      feature: 'chatPerDay',
      currentPlan: rl.currentPlan,
      requiredPlan: rl.requiredPlan,
      ...(rl.retryAfter !== undefined ? { retryAfter: rl.retryAfter } : {}),
    })
  }

  // --- 2. Parse + validate body ---
  let parsed: { message: string; history: CoachHistoryMessage[] }
  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json(400, { error: 'bad_request', message: 'Request body must be valid JSON.' })
    }
    parsed = parseBody(body)
  } catch (err) {
    if (err instanceof BadRequest) {
      return json(400, { error: 'bad_request', message: err.message })
    }
    return json(400, { error: 'bad_request', message: 'Could not read the request body.' })
  }

  // --- 3. Run the coach agent, scoped to the AUTHED user (never the body) ---
  try {
    const ctx: ToolContext = {
      supabase: supabase as unknown as QuerySupabaseClient,
      userId: user.id,
      now,
      queries: deps.toolContext?.queries,
      estimateTaxForUser: deps.toolContext?.estimateTaxForUser,
      getDeductibleTxnIds: deps.toolContext?.getDeductibleTxnIds,
    }
    const result = await runAgent(parsed.message, parsed.history, ctx, deps.agentDeps)
    // --- 4. Success. Non-streaming JSON (streaming is a later nicety). ---
    return json(200, { text: result.text, toolCalls: result.toolCalls })
  } catch {
    // The agent is designed not to throw; a throw here is truly unexpected.
    // Generic message — never leak internal / secret detail.
    return json(500, {
      error: 'server_error',
      message: 'Something went wrong answering that. Please try again.',
    })
  }
}
