/**
 * tests/coach.test.ts — R12 coach / Q&A chat API.
 *
 * NO network, NO DB. The Mistral client is a scripted fake (tool calls, then a
 * final answer); the R10/R11 services are faked via injected query collaborators
 * and a fake RLS client. Asserts the security invariant that a userId in the
 * model's args is IGNORED (scope = ctx.userId only).
 */
import { describe, it, expect, vi } from 'vitest'
import {
  runTool,
  toolDefinitions,
  isToolError,
  COACH_TOOLS,
  type ToolContext,
} from '@/lib/coach/tools'
import { answer, COACH_SYSTEM_PROMPT } from '@/lib/coach/agent'
import type {
  ChatAssistantMessage,
  ChatToolCall,
  ChatWithToolsOpts,
} from '@/lib/ai/mistral'
import { handleChat } from '@/lib/coach/http'

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

const NOW = new Date('2026-06-15T12:00:00Z')

/** A fake RLS client — the tools never touch it directly when queries are faked. */
const fakeSupabase = { from: () => ({}) } as unknown as ToolContext['supabase']

/** Build a ToolContext with faked insight queries. */
function makeCtx(overrides: Partial<ToolContext> = {}): ToolContext {
  return {
    supabase: fakeSupabase,
    userId: 'user-real',
    now: NOW,
    ...overrides,
  }
}

/** A fake InsightQueries where getTransactionsInRange records its calls. */
function fakeQueries(txns: unknown[] = []) {
  return {
    getTransactionsInRange: vi.fn(async () => txns as never),
    getBudgets: vi.fn(async () => [] as never),
    getGoals: vi.fn(async () => [] as never),
    getFxRates: vi.fn(async () => [] as never),
    getProfileCurrency: vi.fn(async () => 'NGN'),
  }
}

/** Make a scripted fake Mistral chat that returns queued replies in order. */
function scriptChat(replies: ChatAssistantMessage[]) {
  const calls: ChatWithToolsOpts[] = []
  let i = 0
  const chat = vi.fn(async (opts: ChatWithToolsOpts): Promise<ChatAssistantMessage> => {
    calls.push(opts)
    const reply = replies[Math.min(i, replies.length - 1)]
    i++
    return reply
  })
  return { chat, calls }
}

/** Build a tool_calls entry for a scripted model reply. */
function toolCall(name: string, args: Record<string, unknown>, id = 'call-1'): ChatToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
}

// ---------------------------------------------------------------------------
// runTool — dispatch + scope
// ---------------------------------------------------------------------------

describe('runTool — dispatch, scope, and structured errors', () => {
  it('spend_by_category calls the insight service with ctx month + queries', async () => {
    const queries = fakeQueries()
    const ctx = makeCtx({ queries })
    const result = await runTool('spend_by_category', { month: '2026-05' }, ctx)
    expect(isToolError(result)).toBe(false)
    // getByCategory queries the [monthStart, monthEnd] window for that month.
    expect(queries.getTransactionsInRange).toHaveBeenCalledWith(fakeSupabase, {
      from: '2026-05-01',
      to: '2026-05-31',
    })
    expect((result as { month: string }).month).toBe('2026-05')
  })

  it('defaults month to ctx.now when the arg is absent', async () => {
    const queries = fakeQueries()
    const result = await runTool('spend_by_category', {}, makeCtx({ queries }))
    expect((result as { month: string }).month).toBe('2026-06') // NOW = 2026-06
  })

  it('IGNORES a userId injected in args — scope is ctx.userId only', async () => {
    // The estimate_tax handler passes ctx.supabase (RLS-scoped to ctx.userId)
    // to the service. It must NEVER pass or honor a userId from the model args.
    const estimateTaxForUser = vi.fn(async (_client: unknown, _opts: unknown) => ({ year: 2025, totalTaxCents: 0 }) as never)
    const getDeductibleTxnIds = vi.fn(async () => new Set<string>())
    const ctx = makeCtx({ estimateTaxForUser, getDeductibleTxnIds })

    await runTool(
      'estimate_tax',
      { year: 2025, userId: 'attacker-victim-id', user_id: 'attacker-victim-id' },
      ctx,
    )

    // Service was called with the RLS client only; no user id was threaded from args.
    expect(estimateTaxForUser).toHaveBeenCalledTimes(1)
    const [passedClient, passedOpts] = estimateTaxForUser.mock.calls[0]
    expect(passedClient).toBe(fakeSupabase)
    expect(JSON.stringify(passedOpts)).not.toContain('attacker-victim-id')
    expect((passedOpts as { year: number }).year).toBe(2025)
  })

  it('unknown tool → structured error (no throw)', async () => {
    const result = await runTool('drop_table', {}, makeCtx({ queries: fakeQueries() }))
    expect(isToolError(result)).toBe(true)
    expect((result as { error: string }).error).toBe('unknown_tool')
  })

  it('bad args → structured bad_args error (no throw)', async () => {
    const result = await runTool('spend_by_category', { month: 'not-a-month' }, makeCtx({ queries: fakeQueries() }))
    expect(isToolError(result)).toBe(true)
    expect((result as { error: string }).error).toBe('bad_args')
  })

  it('a handler failure → structured tool_failed error (no throw)', async () => {
    const queries = fakeQueries()
    queries.getTransactionsInRange = vi.fn(async () => {
      throw new Error('DB_SECRET_BOOM')
    })
    const result = await runTool('get_summary', {}, makeCtx({ queries }))
    expect(isToolError(result)).toBe(true)
    expect((result as { error: string }).error).toBe('tool_failed')
    // secret-free
    expect(JSON.stringify(result)).not.toContain('DB_SECRET_BOOM')
  })

  it('toolDefinitions exposes every registered tool in Mistral shape', () => {
    const defs = toolDefinitions()
    expect(defs.length).toBe(COACH_TOOLS.length)
    for (const d of defs) {
      expect(d.type).toBe('function')
      expect(typeof d.function.name).toBe('string')
      expect(typeof d.function.description).toBe('string')
      expect(d.function.parameters).toBeTruthy()
    }
    expect(defs.map((d) => d.function.name)).toContain('spend_by_category')
  })
})

// ---------------------------------------------------------------------------
// agent.answer — tool-calling loop
// ---------------------------------------------------------------------------

describe('answer — tool-calling orchestration', () => {
  it('question → model calls spend_by_category → final text includes the number', async () => {
    const queries = fakeQueries()
    // Make the service return our fixture by faking the underlying query so the
    // real getByCategory runs (food total = ₦42,000 = 4_200_000 kobo).
    queries.getTransactionsInRange = vi.fn(async () => [
      { id: 't1', amountCents: 4200000, currency: 'NGN', type: 'expense', categoryId: 'c1', categoryName: 'food', isTransfer: false, occurredOn: '2026-05-10', merchant: null, counterparty: null, accountId: null },
    ] as never)

    const { chat, calls } = scriptChat([
      // round 1: model asks for spend_by_category for May
      { content: null, tool_calls: [toolCall('spend_by_category', { month: '2026-05' })] },
      // round 2: model narrates using the tool result
      { content: 'You spent ₦42,000 on food in May.', tool_calls: [] },
    ])

    const res = await answer('How much did I spend on food last month?', [], makeCtx({ queries }), { chat })

    expect(res.text).toContain('42,000')
    expect(res.toolCalls).toHaveLength(1)
    expect(res.toolCalls[0].name).toBe('spend_by_category')
    expect(res.toolCalls[0].args).toEqual({ month: '2026-05' })
    // The tool result actually contains the food total (₦42,000 = 4_200_000 kobo).
    expect(JSON.stringify(res.toolCalls[0].result)).toContain('4200000')

    // First chat call included the system prompt + tool defs.
    expect(calls[0].messages[0].role).toBe('system')
    /* The prompt now carries the DATE, so it is no longer the dateless exported constant. Asserting
       the constant is what let the missing-date bug through: the model was picking windows from its
       training data and the test agreed with it. */
    const system = calls[0].messages[0].content as string
    expect(system).toContain("Today's date is 2026-06-15")
    expect(system).toContain('DO NOT pass date or month arguments unless the user named')
    expect(calls[0].tools && calls[0].tools.length).toBeGreaterThan(0)
    // Second chat call received the tool result as a `tool` message.
    const toolMsgs = calls[1].messages.filter((m) => m.role === 'tool')
    expect(toolMsgs).toHaveLength(1)
  })

  it('passes prior history into the transcript before the new question', async () => {
    const { chat, calls } = scriptChat([{ content: 'Sure!', tool_calls: [] }])
    await answer(
      'And this month?',
      [
        { role: 'user', content: 'How was last month?' },
        { role: 'assistant', content: 'You did great.' },
      ],
      makeCtx({ queries: fakeQueries() }),
      { chat },
    )
    const roles = calls[0].messages.map((m) => m.role)
    expect(roles).toEqual(['system', 'user', 'assistant', 'user'])
    expect(calls[0].messages[3].content).toBe('And this month?')
  })

  it('respects the tool-call round cap for a looping model (no infinite loop)', async () => {
    const queries = fakeQueries()
    // A model that ALWAYS asks for another tool call, never producing prose.
    const chat = vi.fn(async (): Promise<ChatAssistantMessage> => ({
      content: null,
      tool_calls: [toolCall('get_summary', {})],
    }))
    const res = await answer('loop please', [], makeCtx({ queries }), { chat, maxRounds: 3 })
    // maxRounds tool rounds + 1 final tool-less call = 4 chat invocations, then stop.
    expect(chat).toHaveBeenCalledTimes(4)
    // Executed a bounded number of tool calls (one per round), not infinite.
    expect(res.toolCalls).toHaveLength(3)
    expect(typeof res.text).toBe('string')
  })

  it('Mistral error → graceful fallback text, no throw, no secret leak', async () => {
    const chat = vi.fn(async (): Promise<ChatAssistantMessage> => {
      throw new Error('MISTRAL_API_KEY=sk-SECRET-LEAK-123 failed')
    })
    const res = await answer('anything', [], makeCtx({ queries: fakeQueries() }), { chat })
    expect(typeof res.text).toBe('string')
    expect(res.text.length).toBeGreaterThan(0)
    expect(res.text).not.toContain('sk-SECRET-LEAK-123')
    expect(res.text).not.toContain('MISTRAL_API_KEY')
  })
})

// ---------------------------------------------------------------------------
// route — handleChat
// ---------------------------------------------------------------------------

describe('handleChat — route (fakes)', () => {
  const authed = (userId: string | null) => ({
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
    from: () => ({}),
  })

  const req = (body: unknown) =>
    new Request('http://x/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  // R-PRICE: chat is a per-day rate-limit (chatPerDay), NOT a feature gate. The
  // route now calls checkRateLimit before parsing; inject an ok seam so the
  // existing behavioral tests exercise auth/parse/agent as before. Dedicated
  // cap tests below assert the 429/402-style path.
  const okChat = async () => ({ ok: true as const, currentPlan: 'free' as const })

  it('401 when unauthenticated', async () => {
    const res = await handleChat(req({ message: 'hi' }), {
      createClient: async () => authed(null) as never,
      checkRateLimit: okChat,
    })
    expect(res.status).toBe(401)
  })

  it('400 on missing / empty message', async () => {
    const res = await handleChat(req({ message: '   ' }), {
      createClient: async () => authed('u1') as never,
      answer: vi.fn(),
      checkRateLimit: okChat,
    })
    expect(res.status).toBe(400)
  })

  it('400 on non-JSON body', async () => {
    const badReq = new Request('http://x/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not json{',
    })
    const res = await handleChat(badReq, {
      createClient: async () => authed('u1') as never,
      answer: vi.fn(),
      checkRateLimit: okChat,
    })
    expect(res.status).toBe(400)
  })

  it('400 on malformed history', async () => {
    const res = await handleChat(req({ message: 'hi', history: [{ role: 'bogus', content: 'x' }] }), {
      createClient: async () => authed('u1') as never,
      answer: vi.fn(),
      checkRateLimit: okChat,
    })
    expect(res.status).toBe(400)
  })

  it('200 with { text, toolCalls } on success; scopes to session userId', async () => {
    const fakeAnswer = vi.fn(async (_q: string, _h: unknown, _ctx: ToolContext) => ({
      text: 'You are on track.',
      toolCalls: [],
      pendingConfirmations: [],
      artifacts: [],
    }))
    const res = await handleChat(req({ message: 'How am I doing?' }), {
      createClient: async () => authed('session-user') as never,
      answer: fakeAnswer as never,
      checkRateLimit: okChat,
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.text).toBe('You are on track.')
    expect(Array.isArray(body.toolCalls)).toBe(true)
    // The agent was invoked with a ctx whose userId is the SESSION user.
    const ctxArg = fakeAnswer.mock.calls[0][2] as ToolContext
    expect(ctxArg.userId).toBe('session-user')
  })

  it('ignores a userId in the body — ctx.userId is the session user', async () => {
    const fakeAnswer = vi.fn(async (_q: string, _h: unknown, _ctx: ToolContext) => ({
      text: 'ok',
      toolCalls: [],
      pendingConfirmations: [],
      artifacts: [],
    }))
    await handleChat(req({ message: 'hi', userId: 'attacker' }), {
      createClient: async () => authed('session-user') as never,
      answer: fakeAnswer as never,
      checkRateLimit: okChat,
    })
    const ctxArg = fakeAnswer.mock.calls[0][2] as ToolContext
    expect(ctxArg.userId).toBe('session-user')
  })

  it('500 sanitized when the agent unexpectedly throws (secret NOT in response)', async () => {
    const boom = vi.fn(async () => {
      throw new Error('SECRET_INTERNAL_DETAIL_xyz')
    })
    const res = await handleChat(req({ message: 'hi' }), {
      createClient: async () => authed('u1') as never,
      answer: boom as never,
      checkRateLimit: okChat,
    })
    expect(res.status).toBe(500)
    const text = await res.text()
    expect(text).not.toContain('SECRET_INTERNAL_DETAIL_xyz')
  })

  it('402 upgrade_required when a free user is over the daily chat cap (agent NOT run)', async () => {
    const fakeAnswer = vi.fn()
    const res = await handleChat(req({ message: 'hi' }), {
      createClient: async () => authed('u1') as never,
      answer: fakeAnswer as never,
      // over the free chatPerDay cap → blocked with the tier that lifts it
      checkRateLimit: async () => ({
        ok: false as const,
        currentPlan: 'free' as const,
        requiredPlan: 'plus' as const,
        retryAfter: 3600,
      }),
    })
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body).toMatchObject({
      error: 'upgrade_required',
      feature: 'chatPerDay',
      currentPlan: 'free',
      requiredPlan: 'plus',
    })
    expect(fakeAnswer).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// REGRESSION — artifacts must be derived from the REAL service output shape.
//
// `artifactFor` was written against field names the insight services do not emit
// (`categories[].totalMinor`, `points[].label`, `goals[].targetMinor`; the services
// return `rows[].spentCents`, `buckets[].key`, `goals[].targetCents`). Every branch
// fails closed by design — an unrecognised shape returns null rather than drawing a
// chart from a misread payload — so the mismatch threw nothing and logged nothing. It
// just meant the coach never produced an artifact, and the feature looked finished
// from every angle except the one that mattered.
//
// So these tests run the ACTUAL tools through `answer()` and assert on what comes
// out. A test built from a hand-written result literal would have agreed with the bug.
// ---------------------------------------------------------------------------

describe('answer — artifacts come from real tool results', () => {
  const LEDGER = [
    { id: 't1', amountCents: 1_800_000, currency: 'NGN', type: 'expense', categoryId: 'c1', categoryName: 'Groceries', isTransfer: false, occurredOn: '2026-06-04', merchant: 'Shoprite', counterparty: 'Shoprite', accountId: null },
    { id: 't2', amountCents: 700_000, currency: 'NGN', type: 'expense', categoryId: 'c2', categoryName: 'Transport', isTransfer: false, occurredOn: '2026-06-11', merchant: 'Bolt', counterparty: 'Bolt', accountId: null },
    // A null category — the real "Other", which must be labelled rather than dropped.
    { id: 't3', amountCents: 250_000, currency: 'NGN', type: 'expense', categoryId: null, categoryName: null, isTransfer: false, occurredOn: '2026-06-12', merchant: null, counterparty: null, accountId: null },
  ]

  function ledgerQueries() {
    const q = fakeQueries()
    q.getTransactionsInRange = vi.fn(async () => LEDGER as never)
    return q
  }

  it('spend_by_category yields a donut whose slices match the tool result', async () => {
    const { chat } = scriptChat([
      { content: null, tool_calls: [toolCall('spend_by_category', { month: '2026-06' })] },
      { content: 'Groceries led the month.', tool_calls: [] },
    ])
    const res = await answer('where did it go?', [], makeCtx({ queries: ledgerQueries() }), { chat })

    expect(res.artifacts).toHaveLength(1)
    const donut = res.artifacts[0]
    expect(donut.kind).toBe('donut')
    if (donut.kind !== 'donut') throw new Error('expected a donut')

    // Every slice's value is a figure the TOOL returned, not one invented here.
    const rows = (res.toolCalls[0].result as { rows: { categoryName: string | null; spentCents: number }[] }).rows
    expect(donut.slices.map((s) => s.value).sort()).toEqual(rows.map((r) => r.spentCents).sort())
    expect(donut.slices.map((s) => s.label)).toContain('Groceries')
    // The uncategorised row survives, labelled — silently dropping it would understate the total.
    expect(donut.slices.map((s) => s.label)).toContain('Other')
  })

  it('spend_over_time yields a trend keyed on the service’s own bucket keys', async () => {
    const { chat } = scriptChat([
      { content: null, tool_calls: [toolCall('spend_over_time', { from: '2026-06-01', to: '2026-06-30', granularity: 'month' })] },
      { content: 'Steady.', tool_calls: [] },
    ])
    const res = await answer('trend?', [], makeCtx({ queries: ledgerQueries() }), { chat })

    const trend = res.artifacts[0]
    expect(trend?.kind).toBe('trend')
    if (trend?.kind !== 'trend') throw new Error('expected a trend')
    expect(trend.points).toHaveLength(1)
    expect(trend.points[0].label).toBe('2026-06')
    expect(trend.points[0].value).toBe(2_750_000)
  })

  it('goals_progress yields goals with the service’s saved/target amounts', async () => {
    const queries = fakeQueries()
    queries.getGoals = vi.fn(async () => [
      { id: 'g1', name: 'Rent buffer', targetCents: 6_840_000, savedCents: 2_100_000, targetDate: null, createdAt: null },
    ] as never)

    const { chat } = scriptChat([
      { content: null, tool_calls: [toolCall('goals_progress', {})] },
      { content: 'A third of the way.', tool_calls: [] },
    ])
    const res = await answer('goals?', [], makeCtx({ queries }), { chat })

    const goals = res.artifacts[0]
    expect(goals?.kind).toBe('goals')
    if (goals?.kind !== 'goals') throw new Error('expected goals')
    expect(goals.goals).toEqual([
      { name: 'Rent buffer', savedMinor: 2_100_000, targetMinor: 6_840_000 },
    ])
  })

  it('a tool with no artifact mapping produces none, and does not throw', async () => {
    const { chat } = scriptChat([
      { content: null, tool_calls: [toolCall('get_summary', {})] },
      { content: 'You are fine.', tool_calls: [] },
    ])
    const res = await answer('how am I?', [], makeCtx({ queries: ledgerQueries() }), { chat })
    expect(res.toolCalls).toHaveLength(1)
    expect(res.artifacts).toEqual([])
  })
})
