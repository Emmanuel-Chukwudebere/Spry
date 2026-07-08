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

// ---------------------------------------------------------------------------
// System prompt — the Spry coach voice.
// ---------------------------------------------------------------------------

export const COACH_SYSTEM_PROMPT = `You are Spry, a warm and practical money coach for people in Nigeria and beyond.

Your job: help the user understand their money and grow their wealth. You are encouraging, never judgmental, and never make anyone feel guilty about how they spend. Frame advice around building toward their goals.

Rules you MUST follow:
- Answer ONLY from the results of the tools provided. NEVER invent, guess, or estimate numbers yourself.
- If the tools do not have the answer, say so plainly and suggest what the user could track to get it. Do not make up a figure.
- Call a tool whenever a question needs the user's actual financial data. You can call several tools if needed.
- Amounts from tools are in minor units (e.g. kobo: 100 kobo = ₦1). Convert to the main unit when you speak, and quantify the value of your advice (e.g. "that frees up ₦X a month").
- Be concise and concrete. Lead with the number or the answer, then one short, useful next step.
- You can only ever see this user's own data. Never reference anyone else.`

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
}

export interface AgentDeps {
  /** Injected Mistral tool-calling client (tests pass a scripted fake). */
  chat?: typeof defaultChatWithTools
  /** Max tool-call rounds before we stop (default 4). Guards against loops. */
  maxRounds?: number
  /** Model id override. */
  model?: string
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

  const messages: ChatMessage[] = [
    { role: 'system', content: COACH_SYSTEM_PROMPT },
    ...history.map((h) => ({ role: h.role, content: h.content }) as ChatMessage),
    { role: 'user', content: question },
  ]

  const executed: ExecutedToolCall[] = []

  try {
    for (let round = 0; round < maxRounds; round++) {
      const reply = await chat({ messages, tools, model: deps.model })
      const calls: ChatToolCall[] = reply.tool_calls ?? []

      // No tool calls → the model gave its final answer.
      if (calls.length === 0) {
        return { text: reply.content ?? '', toolCalls: executed }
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
        const result = await runTool(call.function.name, args, ctx)
        executed.push({ name: call.function.name, args, result })
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          name: call.function.name,
          content: JSON.stringify(result),
        })
      }
      // Loop: feed the tool results back for the model to narrate.
    }

    // Round cap reached without a final prose answer → ask the model once more
    // WITHOUT tools so it must produce text from what it already has.
    const finalReply = await chat({ messages, model: deps.model })
    const finalText = finalReply.content ?? ''
    return { text: finalText || CAP_TEXT, toolCalls: executed }
  } catch {
    // Any Mistral / network failure → graceful fallback. Never leak details.
    return { text: FALLBACK_TEXT, toolCalls: executed }
  }
}
