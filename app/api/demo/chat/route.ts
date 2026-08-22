/**
 * app/api/demo/chat/route.ts — POST /api/demo/chat
 *
 * The assistant, running for real, over the demo ledger.
 *
 * This calls `answer()` from `lib/coach/agent.ts` unchanged: the same system prompt, the same typed
 * tool registry, the same bounded tool-calling loop, the same read/write classification that refuses
 * to execute a mutation unattended. The tools reach the fixture instead of Postgres through the
 * `queries` seam that already exists on `ToolContext`.
 *
 * WHAT THE PAGE SHOWS, AND WHY IT MATTERS: the response carries `toolCalls` — every tool the model
 * asked for, its arguments, and the result it was handed. That is the actual evidence behind each
 * figure, not a reconstruction of it. An assistant that talks about money is only as trustworthy as
 * its ability to show where a number came from.
 *
 * ── HISTORY IS TAKEN FROM THE CLIENT HERE, AND THAT IS NOT A CONTRADICTION ───
 * `/api/chat` was deliberately changed to stop trusting client-supplied history, because a fabricated
 * transcript can tell a money agent it already agreed to something. That threat needs a victim: a
 * tenant whose data or money is at stake. This route has no tenant, no session, no persistence and no
 * write tools, so the worst a doctored transcript achieves is a wrong answer for the person who
 * doctored it. The trade is deliberate, and it buys a demo with no database.
 *
 * Node runtime: server-only MISTRAL_API_KEY.
 */
export const runtime = 'nodejs'

import { answer, type CoachHistoryMessage } from '@/lib/coach/agent'
import type { ToolContext } from '@/lib/coach/tools'
import { UnsupportedCountryError } from '@/lib/tax/service'
import { buildLedger, parseCaptured, parseHome, queriesFor, DEMO_NO_DB } from '@/lib/demo/store'
import { getLiveFx } from '@/lib/demo/fx'
import { clientKey, demoEnabled, rateLimit, todayInLondon } from '@/lib/demo/guard'

const MAX_MESSAGE = 1_000
const MAX_HISTORY = 12

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

/** Shape-check the transcript. Bounded, and text only — no tool rows are accepted from a client. */
function parseHistory(raw: unknown): CoachHistoryMessage[] {
  if (!Array.isArray(raw)) return []
  const out: CoachHistoryMessage[] = []
  for (const entry of raw.slice(-MAX_HISTORY)) {
    if (!entry || typeof entry !== 'object') continue
    const m = entry as Record<string, unknown>
    if (m.role !== 'user' && m.role !== 'assistant') continue
    if (typeof m.content !== 'string' || m.content === '') continue
    out.push({ role: m.role, content: m.content.slice(0, MAX_MESSAGE) })
  }
  return out
}

export async function POST(request: Request): Promise<Response> {
  if (!demoEnabled()) return json(404, { error: 'not_found' })

  const rl = rateLimit(clientKey(request))
  if (!rl.ok) {
    return json(429, { error: 'rate_limited' }, { 'retry-after': String(rl.retryAfter) })
  }

  if (!process.env.MISTRAL_API_KEY) {
    return json(503, {
      error: 'not_configured',
      message: 'MISTRAL_API_KEY is not set on this deployment, so the assistant cannot run.',
    })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'bad_request', message: 'Body must be valid JSON.' })
  }

  const b = (body ?? {}) as Record<string, unknown>
  if (typeof b.message !== 'string' || b.message.trim() === '') {
    return json(400, { error: 'bad_request', message: 'A non-empty "message" field is required.' })
  }
  if (b.message.length > MAX_MESSAGE) {
    return json(400, { error: 'bad_request', message: 'That question is too long.' })
  }

  const home = parseHome(b.home)
  const today = todayInLondon()
  const captured = parseCaptured(b.captured)
  const live = await getLiveFx()
  const ledger = buildLedger(home, today, captured, live?.rates ?? [])

  const ctx: ToolContext = {
    supabase: DEMO_NO_DB,
    /* A constant, and never read for scoping: the tools scope through the injected queries, and the
       fixture is not multi-tenant. Present because the type requires it. */
    userId: 'demo',
    /* Noon UTC on the fixture's own date, so the tools' month/asOf defaults line up with the ledger
       instead of with the server's wall clock. */
    now: new Date(`${today}T12:00:00Z`),
    queries: queriesFor(ledger),
    /* Tax estimation is Nigeria-only and the persona is in the UK. Injected to raise the error the
       registry already knows how to translate, so the audit trail reads "not available for your
       country" instead of an unexplained tool failure. */
    estimateTaxForUser: async () => {
      throw new UnsupportedCountryError('demo persona is in GB; tax rules are NG-only')
    },
    getDeductibleTxnIds: async () => new Set<string>(),
  }

  const startedAt = Date.now()
  /* The persona spends in sterling, so the prompt must say so. Without this the assistant reports
     £19.99 as ₦19,990 — the right digits with the wrong symbol and the wrong magnitude, stated with
     total confidence. It reads the per-result `currency` field for everything else, which is what
     keeps the rupee scholarship from being reported in pounds. */
  const result = await answer(b.message, parseHistory(b.history), ctx, {
    homeCurrency: ledger.dataset.persona.currency,
  })
  const elapsedMs = Date.now() - startedAt

  if (result.configError) {
    /* Same policy as the real route: a configuration fault is not an answer, and dressing it as one
       hides a deployment bug behind friendly prose. */
    console.error('[demo/chat] refusing to answer:', result.configError)
    return json(500, { error: 'server_error', message: 'The assistant is misconfigured.' })
  }

  return json(200, {
    text: result.text,
    /* The evidence. Shown on the page under every answer — this is the point. */
    toolCalls: result.toolCalls,
    artifacts: result.artifacts,
    pendingConfirmations: result.pendingConfirmations,
    elapsedMs,
  })
}
