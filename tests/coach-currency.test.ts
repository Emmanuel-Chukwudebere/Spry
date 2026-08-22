/**
 * tests/coach-currency.test.ts — the coach prompt must not assume a currency.
 *
 * REGRESSION. `COACH_SYSTEM_PROMPT` was a constant that said "minor units (e.g. kobo: 100 kobo = ₦1)"
 * and nothing else about currency. Asked about a sterling ledger, the model did exactly as it was
 * told and reported £19.99 as ₦19,990 — the right digits with the wrong symbol AND the wrong
 * magnitude, stated with complete confidence.
 *
 * The app has been multi-currency since the money engine shipped and foreign-currency position is one
 * of its selling points, so a naira-only prompt was wrong for precisely the users that feature exists
 * for. Caught by running the real agent over a GBP fixture, not by reading the prompt.
 */
import { describe, it, expect, vi } from 'vitest'
import {
  answer,
  buildCoachSystemPrompt,
  COACH_SYSTEM_PROMPT,
  DEFAULT_HOME_CURRENCY,
} from '@/lib/coach/agent'
import type { ToolContext } from '@/lib/coach/tools'
import type { ChatAssistantMessage, ChatWithToolsOpts } from '@/lib/ai/mistral'
import { handleChat } from '@/lib/coach/http'

const NOW = new Date('2026-08-19T12:00:00Z')

function fakeQueries(currency: string) {
  return {
    getTransactionsInRange: vi.fn(async () => [] as never),
    getBudgets: vi.fn(async () => [] as never),
    getGoals: vi.fn(async () => [] as never),
    getFxRates: vi.fn(async () => [] as never),
    getProfileCurrency: vi.fn(async () => currency),
  }
}

function captureChat() {
  const calls: ChatWithToolsOpts[] = []
  const chat = vi.fn(async (opts: ChatWithToolsOpts): Promise<ChatAssistantMessage> => {
    calls.push(opts)
    return { content: 'ok', tool_calls: [] }
  })
  return { chat, calls }
}

describe('buildCoachSystemPrompt', () => {
  it('names the right minor unit and symbol per currency', () => {
    expect(buildCoachSystemPrompt('GBP')).toContain('pence (100 pence = £1)')
    expect(buildCoachSystemPrompt('NGN')).toContain('kobo (100 kobo = ₦1)')
    expect(buildCoachSystemPrompt('INR')).toContain('paise (100 paise = ₹1)')
    expect(buildCoachSystemPrompt('USD')).toContain('cents (100 cents = $1)')
  })

  it('a GBP prompt does not mention naira anywhere', () => {
    const prompt = buildCoachSystemPrompt('GBP')
    expect(prompt).not.toContain('₦')
    expect(prompt).not.toContain('kobo')
  })

  it('an unknown currency names the CODE and invents no symbol', () => {
    /* A guessed symbol is worse than a bare code, and a guessed minor unit is worse still — some
       currencies have none at all. */
    const prompt = buildCoachSystemPrompt('XYZ')
    expect(prompt).toContain('XYZ')
    expect(prompt).toContain('minor units (100 minor units = 1 XYZ)')
    expect(prompt).not.toContain('kobo')
  })

  it('is case-insensitive about the code', () => {
    expect(buildCoachSystemPrompt('gbp')).toBe(buildCoachSystemPrompt('GBP'))
  })

  it('always forbids assuming a currency, whatever the home currency is', () => {
    /* The load-bearing instruction. Naming the home currency is not enough on its own: a rupee
       scholarship on a sterling ledger still has to be reported in rupees, which only happens if the
       model is told to read the per-result `currency` field. */
    for (const code of ['GBP', 'NGN', 'USD', 'XYZ']) {
      const prompt = buildCoachSystemPrompt(code)
      expect(prompt).toContain('CURRENCY IS NEVER ASSUMED')
      expect(prompt).toContain('NEVER convert between currencies yourself')
    }
  })

  it('the exported constant is still the launch market, so existing callers are unchanged', () => {
    expect(COACH_SYSTEM_PROMPT).toBe(buildCoachSystemPrompt(DEFAULT_HOME_CURRENCY))
    expect(DEFAULT_HOME_CURRENCY).toBe('NGN')
  })
})

describe('answer — the prompt it actually sends', () => {
  const ctx = (currency: string): ToolContext => ({
    supabase: { from: () => ({}) } as unknown as ToolContext['supabase'],
    userId: 'u1',
    now: NOW,
    queries: fakeQueries(currency),
  })

  it('sends the GBP prompt when told the home currency is GBP', async () => {
    const { chat, calls } = captureChat()
    await answer('hi', [], ctx('GBP'), { chat, homeCurrency: 'GBP' })
    const system = calls[0].messages[0].content as string
    expect(system).toContain('pence')
    expect(system).not.toContain('kobo')
  })

  it('defaults to the launch market when nothing is passed', async () => {
    const { chat, calls } = captureChat()
    await answer('hi', [], ctx('NGN'), { chat })
    const system = calls[0].messages[0].content as string
    expect(system).toContain('kobo')
    expect(system).not.toContain('pence')
  })

  it('always tells the model today, taken from ctx.now', async () => {
    const { chat, calls } = captureChat()
    await answer('hi', [], ctx('GBP'), { chat, homeCurrency: 'GBP' })
    expect(calls[0].messages[0].content).toContain("Today's date is 2026-08-19")
  })
})

describe('handleChat — resolves the currency from the profile', () => {
  const authed = {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: () => ({}),
  }
  const okChat = async () => ({ ok: true as const, currentPlan: 'free' as const })
  const req = (body: unknown) =>
    new Request('http://x/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  it('reads getProfileCurrency and forwards it to the agent', async () => {
    const spy = vi.fn(async (_q: string, _h: unknown, _c: unknown, deps?: { homeCurrency?: string }) => ({
      text: 'ok',
      toolCalls: [],
      pendingConfirmations: [],
      artifacts: [],
      seen: deps?.homeCurrency,
    }))
    const queries = fakeQueries('GBP')

    await handleChat(req({ message: 'hi' }), {
      createClient: async () => authed as never,
      answer: spy as never,
      checkRateLimit: okChat,
      toolContext: { queries },
      now: () => NOW,
    })

    expect(queries.getProfileCurrency).toHaveBeenCalled()
    expect(spy.mock.calls[0][3]?.homeCurrency).toBe('GBP')
  })

  it('falls back to the launch market rather than failing when the profile read throws', async () => {
    const spy = vi.fn(async (_q: string, _h: unknown, _c: unknown, _d?: { homeCurrency?: string }) => ({
      text: 'ok',
      toolCalls: [],
      pendingConfirmations: [],
      artifacts: [],
    }))
    const queries = fakeQueries('GBP')
    queries.getProfileCurrency = vi.fn(async () => {
      throw new Error('profiles table is unreachable')
    })
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await handleChat(req({ message: 'hi' }), {
      createClient: async () => authed as never,
      answer: spy as never,
      checkRateLimit: okChat,
      toolContext: { queries },
      now: () => NOW,
    })

    expect(res.status).toBe(200)
    expect(spy.mock.calls[0][3]?.homeCurrency).toBe(DEFAULT_HOME_CURRENCY)
    errorLog.mockRestore()
  })

  it('ignores a nonsense currency code from the profile', async () => {
    const spy = vi.fn(async (_q: string, _h: unknown, _c: unknown, _d?: { homeCurrency?: string }) => ({
      text: 'ok',
      toolCalls: [],
      pendingConfirmations: [],
      artifacts: [],
    }))
    const queries = fakeQueries('pounds sterling')

    await handleChat(req({ message: 'hi' }), {
      createClient: async () => authed as never,
      answer: spy as never,
      checkRateLimit: okChat,
      toolContext: { queries },
      now: () => NOW,
    })
    expect(spy.mock.calls[0][3]?.homeCurrency).toBe(DEFAULT_HOME_CURRENCY)
  })
})
