/**
 * lib/coach/agent.ts
 *
 * R12 — The COACH AGENT. Given a user question (+ optional history) it runs a
 * bounded tool-calling loop against Mistral:
 *
 *   1. Build the transcript: system prompt + prior history + the new question.
 *   2. Ask the model (with the typed tool DEFINITIONS from lib/coach/tools).
 *   3. If the model requested tool calls, execute each SERVER-SIDE via runTool
 *      (scoped to ctx.userId — the model never chooses the user), append the
 *      results as `tool` messages, and loop.
 *   4. When the model returns prose with no tool calls, that's the answer.
 *
 * SAFETY:
 *   - Tool-call rounds are CAPPED (default 4). A model that loops forever is
 *     stopped and we return whatever prose we have (or a safe fallback).
 *   - The Mistral client is INJECTED (deps.chat). Tests script tool calls +
 *     the final answer with a fake — NO network.
 *   - Any Mistral error is caught → a graceful, secret-free fallback string.
 *     We never throw out of answer(), and never echo error text / secrets.
 *   - The model only ever sees tool definitions + tool results, never SQL or a
 *     DB handle. Money stays in minor units; the model narrates.
 */

import {
  chatWithTools as defaultChatWithTools,
  type ChatMessage,
  type ChatToolCall,
} from '@/lib/ai/mistral'
import { runTool, toolDefinitions, type ToolContext } from './tools'
import {
  assertAllToolsClassified,
  isUnattended,
  summarise,
  type PendingConfirmation,
} from './effects'

// ---------------------------------------------------------------------------
// System prompt — the Spry coach voice.
// ---------------------------------------------------------------------------

/**
 * Minor-unit vocabulary per currency.
 *
 * The prompt has to name the unit and the symbol concretely — "minor units" alone gets a model
 * printing 1240 as 1,240 — but it must not name only ONE currency's. Every entry here is 100 minor
 * units to one major; a zero-decimal currency (JPY, KRW) would need its own line, which is why the
 * fallback below does not guess.
 */
const CURRENCY_WORDS: Record<string, { minor: string; symbol: string }> = {
  NGN: { minor: 'kobo', symbol: '₦' },
  GBP: { minor: 'pence', symbol: '£' },
  USD: { minor: 'cents', symbol: '$' },
  EUR: { minor: 'cents', symbol: '€' },
  INR: { minor: 'paise', symbol: '₹' },
  GHS: { minor: 'pesewas', symbol: 'GH₵' },
  KES: { minor: 'cents', symbol: 'KSh' },
  ZAR: { minor: 'cents', symbol: 'R' },
  CAD: { minor: 'cents', symbol: 'CA$' },
  AUD: { minor: 'cents', symbol: 'A$' },
}

/** The launch market's currency. Kept as the default so no existing caller changes behaviour. */
export const DEFAULT_HOME_CURRENCY = 'NGN'

/**
 * The Spry coach voice, parameterised by the user's home currency.
 *
 * ── WHY THIS IS A FUNCTION NOW ───────────────────────────────────────────────
 * It was a constant that said "minor units (e.g. kobo: 100 kobo = ₦1)" and nothing else about
 * currency. The model did as it was told: asked about a sterling ledger it reported £19.99 as
 * ₦19,990 — right digits, wrong symbol, wrong magnitude, and stated with complete confidence.
 *
 * The app has been multi-currency since the money engine shipped, and foreign-currency position is
 * one of its selling points, so a naira-only prompt was wrong for exactly the users that feature
 * exists for.
 *
 * The load-bearing line is not the symbol — it is the instruction to READ the `currency` field off
 * each tool result rather than assume one. A prompt naming the home currency alone would still get
 * a rupee scholarship reported in pounds.
 */
export function buildCoachSystemPrompt(
  homeCurrency = DEFAULT_HOME_CURRENCY,
  /**
   * Today, as YYYY-MM-DD. Omitted only by callers that do not have a clock.
   *
   * ── WHY THE DATE IS IN THE PROMPT ──────────────────────────────────────────
   * It was not, and the model filled the gap from its training data. Asked "what am I paying for
   * that I might not need", it called the subscription detector with
   * `{from: '2024-01-01', to: '2025-06-30'}` — a window that ended over a year before the ledger
   * started. The tool answered that range correctly, with an empty list, and the model reported "no
   * active subscriptions were found in the last 18 months" to a user with seven of them.
   *
   * Every branch behaved as designed and the answer was still false, which is the failure mode worth
   * naming: the tools default their ranges sensibly, so the fix is telling the model the date AND
   * telling it to leave dates alone unless the user named one.
   */
  today?: string,
): string {
  const code = homeCurrency.toUpperCase()
  const words = CURRENCY_WORDS[code]
  /* No entry → name the CODE and say nothing about the symbol or the unit. An invented symbol is
     worse than a bare code, and a guessed minor unit is worse still. */
  const unit = words
    ? `${words.minor} (100 ${words.minor} = ${words.symbol}1)`
    : `minor units (100 minor units = 1 ${code})`
  const example = words ? `${words.symbol}2,000` : `2,000 ${code}`

  const dateLine = today
    ? `\nToday's date is ${today}. Any relative period the user mentions ("this month", "last month", "recently") is relative to that date and nothing else.\n`
    : ''

  return `You are Spry, a warm and practical money coach.
${dateLine}
Your job: help the user understand their money and grow their wealth. You are encouraging, never judgmental, and never make anyone feel guilty about how they spend. Frame advice around building toward their goals.

Rules you MUST follow:
- Answer ONLY from the results of the tools provided. NEVER invent, guess, or estimate numbers yourself.
- DO NOT pass date or month arguments unless the user named a specific period. Every tool already defaults to the right window ending today; a date you supply from memory will be years out and the tool will faithfully return nothing for it.
- If a tool returns an empty result, say the window it covered before concluding anything is absent.
- If the tools do not have the answer, say so plainly and suggest what the user could track to get it. Do not make up a figure.
- Call a tool whenever a question needs the user's actual financial data. You can call several tools if needed.
- Every amount a tool returns is an INTEGER in minor units. Divide by 100 to get the main unit before you say it.
- This user's home currency is ${code} — ${unit}.
- CURRENCY IS NEVER ASSUMED. Tool results carry a "currency" field; some carry one per row. Report each amount in the currency its own result names, and use that currency's symbol. If a result mixes currencies, say each one separately.
- NEVER convert between currencies yourself. If a conversion is needed, say which tool would provide it, or say you cannot.
- Quantify the value of your advice (e.g. "that frees up ${example} a month").
- Be concise and concrete. Lead with the number or the answer, then one short, useful next step.
- You can only ever see this user's own data. Never reference anyone else.`
}

/**
 * The naira, DATELESS instance — preserved as a constant so existing imports keep working.
 *
 * New code should call `buildCoachSystemPrompt(currency, today)`. This one omits the date, which is
 * why `answer()` does not use it: a coach that does not know what day it is picks a window from its
 * training data and then reports an empty result as an absence.
 */
export const COACH_SYSTEM_PROMPT = buildCoachSystemPrompt(DEFAULT_HOME_CURRENCY)

/** A Date to YYYY-MM-DD in UTC, matching how the tools resolve their own date defaults. */
function isoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A prior turn in the conversation (client-supplied history). */
export interface CoachHistoryMessage {
  role: 'user' | 'assistant'
  content: string
}

/** A record of a tool the agent executed (for observability / the client). */
export interface ExecutedToolCall {
  name: string
  args: Record<string, unknown>
  result: unknown
}

export interface AnswerResult {
  text: string
  toolCalls: ExecutedToolCall[]
  /**
   * Mutations the model asked for that were NOT executed. Every one needs the user's explicit
   * agreement first — see lib/coach/effects.ts for why this is enforced in code and not in the
   * system prompt. Empty for every read-only answer, which is all of them today.
   */
  pendingConfirmations: PendingConfirmation[]
  /**
   * Rich content the coach produced, to be rendered as a THREAD SIBLING rather than inside a
   * bubble — the locked decision, and the reason this is a separate field instead of markup
   * inside `text`. A card the coach produced is the coach's answer, so it gets the full column
   * width and its own tap target.
   */
  artifacts: CoachArtifact[]
  /**
   * Set only when the agent refused to run because its own configuration is wrong (a tool
   * advertised but never classified read/write). Separate from the user-facing `text` so a
   * config bug is never mistaken for an answer, and never shown to a user as one.
   */
  configError?: string
}

/**
 * An artifact is derived from a TOOL RESULT, never parsed back out of the model's prose. The
 * model narrates; the numbers come from the tool. Parsing figures out of generated text would
 * reintroduce exactly the invention the system prompt forbids.
 */
export type CoachArtifact =
  | { kind: 'donut'; caption: string; slices: { label: string; value: number }[] }
  | { kind: 'trend'; caption: string; points: { label: string; value: number }[] }
  | { kind: 'goals'; goals: { name: string; savedMinor: number; targetMinor: number }[] }

export interface AgentDeps {
  /** Injected Mistral tool-calling client (tests pass a scripted fake). */
  chat?: typeof defaultChatWithTools
  /** Max tool-call rounds before we stop (default 4). Guards against loops. */
  maxRounds?: number
  /** Model id override. */
  model?: string
  /**
   * The user's home currency, which parameterises the system prompt. Defaults to the launch market.
   *
   * A dep rather than something `answer()` looks up, because the caller already knows it — the route
   * has the profile, the demo has a fixture — and an extra read per message to recover a value the
   * caller was already holding is a query for nothing.
   */
  homeCurrency?: string
}

/** Fallback shown when the model is unavailable — friendly, no secrets. */
const FALLBACK_TEXT =
  "I'm having trouble reaching my brain right now, so I can't answer that this second. Please try again in a moment."

/** Fallback when the round cap is hit without a final prose answer. */
const CAP_TEXT =
  "I looked into that but couldn't wrap it up cleanly. Could you try asking in a more specific way?"

// ---------------------------------------------------------------------------
// answer()
// ---------------------------------------------------------------------------

/** Safely JSON-parse a tool-call arguments string into an object. */
function parseArgs(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/**
 * Map a tool result to an artifact, or null when the result is prose-only.
 *
 * Derived from the RESULT, never from the model's narration: the figures have to come from the
 * tool, and parsing numbers back out of generated text would reintroduce exactly the invention
 * the system prompt forbids. Unknown shapes return null rather than guessing — a chart drawn
 * from a misread payload is worse than no chart.
 */
function artifactFor(name: string, result: unknown): CoachArtifact | null {
  if (!result || typeof result !== 'object') return null
  const r = result as Record<string, unknown>

  /* ── THE FIELD NAMES HERE ARE THE SERVICE'S, AND THEY HAVE TO BE CHECKED ─────
     The first version of this function read `result.categories[].category/.totalMinor`,
     `result.points[].label/.totalMinor`, and `result.goals[].targetMinor`. None of those exist:
     `getByCategory` returns `{ rows: [{ categoryName, spentCents }] }`, `getOverTime` returns
     `{ buckets: [{ key, spentCents }] }`, and `getGoalsProgress` returns
     `{ goals: [{ name, savedCents, targetCents }] }`.

     Because every branch fails CLOSED — an unrecognised shape returns null rather than guessing —
     the mismatch produced no error and no warning. It simply meant the coach never emitted a single
     artifact, and the feature looked implemented from every angle except the one that mattered.
     There is a test pinned to the real service output below (tests/coach.test.ts), because the only
     thing that catches this class of bug is running the actual producer. */

  if (name === 'spend_by_category' && Array.isArray(r.rows)) {
    const slices = r.rows
      .map((row) => row as Record<string, unknown>)
      .filter((row) => typeof row.spentCents === 'number' && row.spentCents > 0)
      /* A null category is the real "Other" — it is the ABSENCE of a category rather than one more
         of them, and the ring palette deliberately leaves it uncoloured. Labelling it here keeps
         that decision in one place. */
      .map((row) => ({
        label: typeof row.categoryName === 'string' ? row.categoryName : 'Other',
        value: row.spentCents as number,
      }))
    return slices.length ? { kind: 'donut', caption: 'Spending by category', slices } : null
  }

  if (name === 'spend_over_time' && Array.isArray(r.buckets)) {
    const points = r.buckets
      .map((b) => b as Record<string, unknown>)
      .filter((b) => typeof b.key === 'string' && typeof b.spentCents === 'number')
      .map((b) => ({ label: b.key as string, value: b.spentCents as number }))
    return points.length ? { kind: 'trend', caption: 'Spending over time', points } : null
  }

  if (name === 'goals_progress' && Array.isArray(r.goals)) {
    const goals = r.goals
      .map((g) => g as Record<string, unknown>)
      .filter((g) => typeof g.name === 'string' && typeof g.targetCents === 'number')
      .map((g) => ({
        name: g.name as string,
        savedMinor: typeof g.savedCents === 'number' ? g.savedCents : 0,
        targetMinor: g.targetCents as number,
      }))
    return goals.length ? { kind: 'goals', goals } : null
  }

  return null
}

/**
 * Answer a user's money question by tool-calling over the coach tools.
 * Never throws: Mistral failures resolve to a graceful fallback string.
 */
export async function answer(
  question: string,
  history: CoachHistoryMessage[],
  ctx: ToolContext,
  deps: AgentDeps = {},
): Promise<AnswerResult> {
  const chat = deps.chat ?? defaultChatWithTools
  const maxRounds = deps.maxRounds ?? 4
  const tools = toolDefinitions()

  /* Refuse to advertise a tool nobody classified. `effectOf` would already treat it as a write
     and hold it for confirmation, but a tool that silently never runs is its own bug — so this
     surfaces it as a visible answer instead of an unexplained non-result. Checked here rather
     than in a test because a test only protects the contributors who run it. */
  const classification = assertAllToolsClassified(tools.map((t) => t.function.name))
  if (!classification.ok) {
    return {
      text: FALLBACK_TEXT,
      toolCalls: [],
      pendingConfirmations: [],
      artifacts: [],
      configError: `unclassified coach tools: ${classification.unclassified.join(', ')}`,
    }
  }

  const messages: ChatMessage[] = [
    { role: 'system', content: buildCoachSystemPrompt(deps.homeCurrency, isoDate(ctx.now)) },
    ...history.map((h) => ({ role: h.role, content: h.content }) as ChatMessage),
    { role: 'user', content: question },
  ]

  const executed: ExecutedToolCall[] = []
  const pending: PendingConfirmation[] = []
  const artifacts: CoachArtifact[] = []

  try {
    for (let round = 0; round < maxRounds; round++) {
      const reply = await chat({ messages, tools, model: deps.model })
      const calls: ChatToolCall[] = reply.tool_calls ?? []

      // No tool calls → the model gave its final answer.
      if (calls.length === 0) {
        return {
          text: reply.content ?? '',
          toolCalls: executed,
          pendingConfirmations: pending,
          artifacts,
        }
      }

      // Record the assistant's tool-call turn so the transcript stays valid.
      messages.push({
        role: 'assistant',
        content: reply.content ?? null,
        tool_calls: calls,
      })

      // Execute every requested call server-side, scoped to ctx.userId.
      for (const call of calls) {
        const args = parseArgs(call.function.arguments)
        const name = call.function.name

        /* A WRITE tool is NOT executed here. It becomes a pending confirmation, and the model is
           told so via the tool result — which matters: if the transcript said nothing, the model
           would assume the write succeeded and narrate a change that never happened. Telling it
           "held, awaiting the user" is both true and something it can relay. */
        if (!isUnattended(name)) {
          const summary = summarise(name, args)
          pending.push({ toolName: name, args, summary })
          messages.push({
            role: 'tool',
            tool_call_id: call.id,
            name,
            content: JSON.stringify({
              status: 'awaiting_user_confirmation',
              summary,
              note: 'Nothing has been changed. Tell the user what you propose and let them confirm.',
            }),
          })
          continue
        }

        const result = await runTool(name, args, ctx)
        executed.push({ name, args, result })
        const artifact = artifactFor(name, result)
        if (artifact) artifacts.push(artifact)
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name,
          content: JSON.stringify(result),
        })
      }
      // Loop: feed the tool results back for the model to narrate.
    }

    // Round cap reached without a final prose answer → ask the model once more
    // WITHOUT tools so it must produce text from what it already has.
    const finalReply = await chat({ messages, model: deps.model })
    const finalText = finalReply.content ?? ''
    return {
      text: finalText || CAP_TEXT,
      toolCalls: executed,
      pendingConfirmations: pending,
      artifacts,
    }
  } catch {
    // Any Mistral / network failure → graceful fallback. Never leak details.
    return {
      text: FALLBACK_TEXT,
      toolCalls: executed,
      pendingConfirmations: pending,
      artifacts,
    }
  }
}
