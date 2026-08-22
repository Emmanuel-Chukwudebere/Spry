/**
 * lib/coach/http.ts
 *
 * R12 — Coach chat ROUTE logic (framework-thin, injectable), mirroring the
 * R8/R10/R11 http split so it's unit-testable without a live server, DB, or
 * network.
 *
 * FLOW (POST /api/chat):
 *   1. getUser() gate            → 401 { error:'unauthorized' } when no user.
 *   2. per-day chat cap          → 402 upgrade_required when over.
 *   3. parse + validate body     → 400 { error:'bad_request', message } on bad input.
 *      body = { message: string, threadId?: string }.
 *   4. resolve the THREAD, read its history FROM THE DATABASE, append the user's turn.
 *   5. run the coach agent       → tool-calls over R10/R11 under the RLS client,
 *                                  scoped to the session userId (NEVER the body).
 *   6. persist the answer + any held confirmations.
 *   7. 200 { threadId, text, toolCalls, artifacts, pendingConfirmations }.
 *   8. any throw                 → 500 { error:'server_error' } (no leak).
 *
 * ── WHY HISTORY IS NO LONGER TAKEN FROM THE CLIENT ───────────────────────────
 * This route used to pass `body.history` straight into the agent. A client-supplied
 * transcript can be FABRICATED, which means the model can be told it previously
 * agreed to something it never said — and in a money app that is the difference
 * between an assistant and a liability. It also died on refresh and could not be
 * resumed on another device.
 *
 * So the transcript now comes from `chat_messages` under RLS. `history` in the body
 * is still VALIDATED (a malformed one is still a 400, so an old client gets a clear
 * error rather than silent truncation) but is never read into the prompt. See
 * lib/db/chat.ts and supabase/migrations/0013_chat_threads.sql.
 *
 * ── WHY TOOL ROWS ARE STORED BUT NOT REPLAYED ────────────────────────────────
 * `chat_messages.role` includes 'tool' so the transcript is auditable and
 * replayable later. They are deliberately EXCLUDED from the prompt today, because a
 * `tool` message is only valid immediately after the assistant turn whose
 * `tool_calls` produced it — replaying the results without reconstructing that
 * pairing produces a transcript the API rejects. The safe degradation is that the
 * model re-calls the tool it needs (costing one round) rather than reading a
 * dangling result, and re-calling a read-only tool returns the same numbers.
 *
 * SECURITY: user_id comes ONLY from server-revalidated getUser(); the model
 * reaches data only through the typed tools under the request-scoped RLS client.
 * Errors are wrapped in static friendly messages — raw error text / secrets
 * (e.g. anything from the Mistral client) are NEVER echoed.
 */

import type { QuerySupabaseClient } from '@/lib/db/queries'
import {
  answer as defaultAnswer,
  DEFAULT_HOME_CURRENCY,
  type AgentDeps,
  type CoachHistoryMessage,
} from './agent'
import { getProfileCurrency as defaultGetProfileCurrency } from '@/lib/db/queries'
import type { ToolContext } from './tools'
import {
  checkRateLimit as checkRateLimitImpl,
  type RateLimitResult,
} from '@/lib/ingest/ratelimit'
import {
  rateLimitDepsFor,
  type EnforceSupabaseClient,
} from '@/lib/billing/enforce'
import {
  appendMessage as defaultAppendMessage,
  createThread as defaultCreateThread,
  getThread as defaultGetThread,
  getThreadMessages as defaultGetThreadMessages,
  recordConfirmations as defaultRecordConfirmations,
  setThreadTitle as defaultSetThreadTitle,
} from '@/lib/db/chat'

// ---------------------------------------------------------------------------
// Types + injectable deps
// ---------------------------------------------------------------------------

export interface CoachSupabaseClient {
  auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }
  from: (table: string) => unknown
}

/**
 * The persistence seam. Grouped into one object rather than six separate deps so a test can
 * replace the whole store with an in-memory fake in one line, and so "does this route persist?"
 * is answerable by looking at one property.
 */
export interface CoachChatStore {
  getThread: typeof defaultGetThread
  getThreadMessages: typeof defaultGetThreadMessages
  createThread: typeof defaultCreateThread
  appendMessage: typeof defaultAppendMessage
  setThreadTitle: typeof defaultSetThreadTitle
  recordConfirmations: typeof defaultRecordConfirmations
}

export const defaultChatStore: CoachChatStore = {
  getThread: defaultGetThread,
  getThreadMessages: defaultGetThreadMessages,
  createThread: defaultCreateThread,
  appendMessage: defaultAppendMessage,
  setThreadTitle: defaultSetThreadTitle,
  recordConfirmations: defaultRecordConfirmations,
}

export interface CoachDeps {
  createClient?: () => Promise<CoachSupabaseClient>
  /** The agent seam (defaults to the real coach agent). */
  answer?: typeof defaultAnswer
  /** Agent deps forwarded to answer() — e.g. an injected Mistral client in tests. */
  agentDeps?: AgentDeps
  /** ToolContext seams (queries / tax / clock) forwarded into the agent's ctx. */
  toolContext?: Partial<Pick<ToolContext, 'queries' | 'estimateTaxForUser' | 'getDeductibleTxnIds'>>
  /** Thread/message persistence (defaults to the real lib/db/chat functions). */
  chatStore?: Partial<CoachChatStore>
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
/** Max stored turns replayed into the prompt. Same bound, applied to OUR data now. */
const MAX_REPLAYED_TURNS = 20
/** UUID shape for a thread id — rejected early rather than handed to the database. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

class BadRequest extends Error {}

interface ParsedBody {
  message: string
  /** Null means "start a new thread". */
  threadId: string | null
}

/** Parse + validate the request body. */
function parseBody(body: unknown): ParsedBody {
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

  let threadId: string | null = null
  if (b.threadId !== undefined && b.threadId !== null && b.threadId !== '') {
    if (typeof b.threadId !== 'string' || !UUID_RE.test(b.threadId)) {
      throw new BadRequest('"threadId" must be a thread id.')
    }
    threadId = b.threadId
  }

  /* `history` is still validated but NEVER used — see the file header. An older client that keeps
     sending it gets the same 400 it always did for a malformed array, instead of having its
     transcript silently ignored with no signal that the contract moved. */
  validateLegacyHistory(b.history)

  return { message: b.message, threadId }
}

/** Shape-check the deprecated client-supplied history. Throws BadRequest; returns nothing. */
function validateLegacyHistory(raw: unknown): void {
  if (raw === undefined || raw === null) return
  if (!Array.isArray(raw)) {
    throw new BadRequest('"history" must be an array of messages.')
  }
  if (raw.length > MAX_HISTORY) {
    throw new BadRequest('"history" is too long.')
  }
  raw.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') {
      throw new BadRequest(`history[${i}] must be a message object.`)
    }
    const m = entry as Record<string, unknown>
    if (m.role !== 'user' && m.role !== 'assistant') {
      throw new BadRequest(`history[${i}].role must be "user" or "assistant".`)
    }
    if (typeof m.content !== 'string') {
      throw new BadRequest(`history[${i}].content must be a string.`)
    }
  })
}

/**
 * Run a persistence call that must not be able to fail the request.
 *
 * The route's policy is that the ANSWER matters more than the record of it: migration 0013 may
 * not be applied on a given deploy, in which case every chat table read throws and a strict route
 * would 500 on every message. `lib/db/chat.ts` deliberately does NOT swallow its own errors — the
 * confirm endpoint needs them to propagate, because applying a mutation it could not record would
 * be worse than refusing — so the tolerance lives here, at the one caller that wants it, with the
 * fallback stated per call site.
 *
 * Logged, not silent: "history stopped persisting" must not look like "everything is fine".
 */
async function soft<T>(label: string, op: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await op()
  } catch (err) {
    console.error(
      `[coach] chat persistence unavailable (${label}):`,
      err instanceof Error ? err.message : 'unknown',
    )
    return fallback
  }
}

/**
 * A thread title derived from the first thing the user said.
 *
 * Derived rather than model-generated: naming the thread would cost an extra model round on the
 * very first message of every conversation, and a truncated first question is a better label than
 * a generated one is likely to be. The coach can rename it later; the ChatTopBar already supports
 * that, and falls back to its own "New conversation" until a title exists.
 */
export function deriveThreadTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, ' ').trim()
  if (oneLine.length <= 48) return oneLine
  /* Cut on a word boundary when there is one reasonably close to the limit, so a title does not
     end mid-word. Falls back to a hard cut for input with no spaces. */
  const cut = oneLine.slice(0, 48)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function handleChat(request: Request, deps: CoachDeps = {}): Promise<Response> {
  const createClient = deps.createClient ?? loadRealCreateClient
  const runAgent = deps.answer ?? defaultAnswer
  const store: CoachChatStore = { ...defaultChatStore, ...deps.chatStore }
  const now = (deps.now ?? (() => new Date()))()

  // --- 1. Auth gate (server-revalidated; never trust client-supplied ids) ---
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) return json(401, { error: 'unauthorized' })

  // --- 2. R-PRICE: per-day chat-cap (chatPerDay). Over the cap → 402 upgrade_required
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

  // --- 3. Parse + validate body ---
  let parsed: ParsedBody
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

  const dbClient = supabase as unknown as Parameters<typeof defaultGetThreadMessages>[0]

  try {
    /* --- 4. Resolve the thread and read ITS history, not the client's. ---
       A threadId that is not this user's resolves to null and is refused with 404 rather than
       quietly starting a new conversation: silently redirecting the write would mean the user's
       message lands somewhere they did not ask for. */
    let threadId: string | null = null
    let isNewThread = false

    if (parsed.threadId) {
      const thread = await soft(
        'getThread',
        () => store.getThread(dbClient, user.id, parsed.threadId as string),
        null,
      )
      /* A caller who NAMED a thread gets a hard 404 when it is not theirs — including when the
         lookup itself failed. Falling back to a new thread here would put their message somewhere
         they did not ask for, which is the one degradation that is worse than an error. */
      if (!thread) return json(404, { error: 'thread_not_found' })
      threadId = thread.id
    } else {
      threadId = await soft('createThread', () => store.createThread(dbClient, user.id), null)
      isNewThread = threadId !== null
    }

    /* PERSISTENCE IS BEST-EFFORT, ON PURPOSE. `createThread` returns null and the reads return []
       when the chat tables are missing — which is the state of any deploy where migration 0013
       has not been applied yet. That degrades to a stateless single-turn coach (the answer still
       works, it just is not remembered) instead of a 500 on every message. The one thing it must
       never do is fall back to the CLIENT's history, because that is the hole this replaced. */
    const history: CoachHistoryMessage[] = threadId
      ? await soft('getThreadMessages', () => loadHistory(store, dbClient, user.id, threadId!), [])
      : []

    /* The user's turn is stored BEFORE the model runs. If the model call fails, what the user
       typed is still in the thread — losing their question because the answer failed is the more
       annoying of the two failures. */
    if (threadId) {
      const tid = threadId
      await soft(
        'appendMessage(user)',
        () =>
          store.appendMessage(dbClient, user.id, {
            threadId: tid,
            role: 'user',
            content: parsed.message,
            source: 'chat',
          }),
        null,
      )
      if (isNewThread) {
        await soft(
          'setThreadTitle',
          () => store.setThreadTitle(dbClient, user.id, tid, deriveThreadTitle(parsed.message)),
          false,
        )
      }
    }

    // --- 5. Run the coach agent, scoped to the AUTHED user (never the body) ---
    const ctx: ToolContext = {
      supabase: supabase as unknown as QuerySupabaseClient,
      userId: user.id,
      now,
      queries: deps.toolContext?.queries,
      estimateTaxForUser: deps.toolContext?.estimateTaxForUser,
      getDeductibleTxnIds: deps.toolContext?.getDeductibleTxnIds,
    }
    /* THE PROMPT HAS TO KNOW THE CURRENCY. The coach prompt names the minor unit and the symbol
       concretely, and it used to name naira unconditionally — so a sterling user was told £19.99 was
       ₦19,990: right digits, wrong symbol, wrong magnitude, full confidence. Read through the same
       queries seam the tools use, so a test that injects fake queries gets this for free, and falls
       back to the launch market rather than failing the answer. */
    const homeCurrency = await soft(
      'getProfileCurrency',
      async () => {
        const read = deps.toolContext?.queries?.getProfileCurrency ?? defaultGetProfileCurrency
        const code = await read(supabase as unknown as QuerySupabaseClient)
        return typeof code === 'string' && /^[A-Za-z]{3}$/.test(code)
          ? code.toUpperCase()
          : DEFAULT_HOME_CURRENCY
      },
      DEFAULT_HOME_CURRENCY,
    )

    const result = await runAgent(parsed.message, history, ctx, {
      ...deps.agentDeps,
      /* An explicit override in agentDeps still wins — that is the seam a test uses to pin the
         prompt without also faking a profile read. */
      homeCurrency: deps.agentDeps?.homeCurrency ?? homeCurrency,
    })

    /* A CONFIG ERROR IS NOT AN ANSWER. The agent refuses to run when a tool is advertised but
       never classified read/write; returning that as 200 + friendly prose would hide a
       deployment bug behind a message that reads like a normal reply. 500 with a generic
       body, and the detail stays server-side. */
    if (result.configError) {
      console.error('[coach] refusing to answer:', result.configError)
      return json(500, {
        error: 'server_error',
        message: 'Something went wrong answering that. Please try again.',
      })
    }

    // --- 6. Persist the answer, its artifacts, and anything held for confirmation ---
    const confirmationIds = await soft(
      'persistAnswer',
      () => persistAnswer(store, dbClient, user.id, threadId, result),
      [] as string[],
    )

    /* --- 7. Success. Non-streaming JSON (streaming is a later nicety). ---
       `artifacts` and `pendingConfirmations` are returned, and that is the whole point of them
       existing. An earlier version of this line returned only `{ text, toolCalls }`, which meant
       the agent could hold a mutation for confirmation and the client would never learn there was
       anything to confirm — the write would simply never happen and nobody would be told. Same
       for artifacts: the coach would compute a chart and drop it.

       Each pending confirmation carries the id the client must POST to /api/coach/confirm. A
       confirmation with a null id was HELD but not persisted (chat tables missing) — the client
       can still show it, but it cannot be applied, and saying so is better than offering a button
       that fails. */
    return json(200, {
      threadId,
      text: result.text,
      toolCalls: result.toolCalls,
      artifacts: result.artifacts,
      pendingConfirmations: result.pendingConfirmations.map((p, i) => ({
        ...p,
        id: confirmationIds[i] ?? null,
      })),
    })
  } catch {
    // The agent is designed not to throw; a throw here is truly unexpected.
    // Generic message — never leak internal / secret detail.
    return json(500, {
      error: 'server_error',
      message: 'Something went wrong answering that. Please try again.',
    })
  }
}

/**
 * Read the thread's prior turns as an agent transcript.
 *
 * `includeTools: false` — see the file header for why tool rows are stored but not replayed. The
 * tail is taken rather than the head: the most recent turns are the ones the next answer depends
 * on, and dropping the oldest is what a person does when they remember a long conversation.
 */
async function loadHistory(
  store: CoachChatStore,
  dbClient: Parameters<typeof defaultGetThreadMessages>[0],
  userId: string,
  threadId: string,
): Promise<CoachHistoryMessage[]> {
  const rows = await store.getThreadMessages(dbClient, userId, threadId, {
    includeTools: false,
  })
  return rows
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && (m.content ?? '') !== '')
    .slice(-MAX_REPLAYED_TURNS)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content as string }))
}

/**
 * Store the assistant turn and any held mutations. Returns the confirmation ids, positionally
 * matched to `result.pendingConfirmations`, or an empty array when nothing could be stored.
 */
async function persistAnswer(
  store: CoachChatStore,
  dbClient: Parameters<typeof defaultAppendMessage>[0],
  userId: string,
  threadId: string | null,
  result: Awaited<ReturnType<typeof defaultAnswer>>,
): Promise<string[]> {
  if (!threadId) return []

  const messageId = await store.appendMessage(dbClient, userId, {
    threadId,
    role: 'assistant',
    content: result.text,
    toolCalls: result.toolCalls.length ? result.toolCalls : null,
    artifacts: result.artifacts,
    source: 'chat',
  })

  /* Tool results get their own rows so the transcript is auditable — "which numbers was this
     answer built from" has to be answerable after the fact, and an answer whose evidence was
     never stored is an answer nobody can check. */
  for (const call of result.toolCalls) {
    await store.appendMessage(dbClient, userId, {
      threadId,
      role: 'tool',
      toolName: call.name,
      content: JSON.stringify(call.result),
      source: 'chat',
    })
  }

  if (!result.pendingConfirmations.length) return []
  return store.recordConfirmations(
    dbClient,
    userId,
    threadId,
    messageId,
    result.pendingConfirmations,
  )
}
