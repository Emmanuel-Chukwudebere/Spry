/**
 * lib/coach/tools.ts
 *
 * R12 — The coach's TYPED TOOL REGISTRY. Each tool wraps a read-only R10/R11
 * service. The LLM only ever sees these tool DEFINITIONS (name + JSON-schema
 * parameters) and their RESULTS — never raw SQL, never a DB handle, never
 * another user's data.
 *
 * SECURITY (the whole point of this file):
 *   - The calling user's id lives in `ctx.userId`, derived server-side from the
 *     session. Handlers scope every read to the request-scoped RLS client in
 *     `ctx.supabase`. A `userId` (or any tenant key) appearing in the model's
 *     `args` is IGNORED — the model cannot widen its own scope.
 *   - RLS on the anon client is the real backstop; these handlers are the typed,
 *     SQL-free surface on top of it.
 *   - Handlers return the SERVICE SHAPES (integer minor units); the model
 *     narrates. We never format money server-side.
 *
 * runTool() is the dispatcher: unknown tool or a handler throw → a STRUCTURED
 * error object (never a crash), so the agent can feed the error back to the
 * model or fall back gracefully.
 */

import type { QuerySupabaseClient } from '@/lib/db/queries'
import { getDeductibleTxnIds as defaultGetDeductibleTxnIds } from '@/lib/db/queries'
import * as insights from '@/lib/insights/service'
import type { InsightQueries } from '@/lib/insights/service'
import {
  estimateTaxForUser as defaultEstimateTaxForUser,
  UnsupportedCountryError,
} from '@/lib/tax/service'
import type { ChatTool } from '@/lib/ai/mistral'

// ---------------------------------------------------------------------------
// Context + tool types
// ---------------------------------------------------------------------------

/**
 * The request-scoped execution context every tool handler runs against. Built
 * once per request from the authenticated session — NEVER from model output.
 */
export interface ToolContext {
  /** RLS-enforcing, request-scoped client (anon key + user session). */
  supabase: QuerySupabaseClient
  /** The authed user's id (session-derived; the model never supplies this). */
  userId: string
  /** Injected clock so month/asOf defaults are deterministic in tests. */
  now: Date
  /** Insight query collaborators (defaults to the real DB reads). */
  queries?: InsightQueries
  /** Tax + deductible-id seams (defaults to the real ones). */
  estimateTaxForUser?: typeof defaultEstimateTaxForUser
  getDeductibleTxnIds?: typeof defaultGetDeductibleTxnIds
}

/** Arguments the model passes to a tool (untrusted; validated per-tool). */
export type ToolArgs = Record<string, unknown>

/** A registered coach tool. */
export interface CoachTool {
  name: string
  description: string
  /** JSON-schema for the tool's parameters (fed to the model verbatim). */
  parameters: Record<string, unknown>
  handler: (args: ToolArgs, ctx: ToolContext) => Promise<unknown>
}

/** A structured, never-throwing error result from runTool. */
export interface ToolError {
  error: string
  message: string
}

// ---------------------------------------------------------------------------
// Arg validation helpers (defensive — the model's args are untrusted input)
// ---------------------------------------------------------------------------

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const CURRENCY_RE = /^[A-Za-z]{3}$/

class ToolArgError extends Error {}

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

/** Read an optional YYYY-MM arg, defaulting to the current month. */
function argMonth(args: ToolArgs, now: Date): string {
  const raw = args.month
  if (raw === undefined || raw === null || raw === '') return monthOf(now)
  if (typeof raw !== 'string' || !MONTH_RE.test(raw)) {
    throw new ToolArgError('month must be in YYYY-MM format.')
  }
  return raw
}

/** Read an optional YYYY-MM-DD arg under `key`; null when absent. */
function argDate(args: ToolArgs, key: string): string | null {
  const raw = args[key]
  if (raw === undefined || raw === null || raw === '') return null
  if (typeof raw !== 'string' || !DATE_RE.test(raw)) {
    throw new ToolArgError(`${key} must be in YYYY-MM-DD format.`)
  }
  return raw
}

/** Read an optional 3-letter currency arg; falls back when absent. */
function argCurrency(args: ToolArgs, key: string, fallback: string): string {
  const raw = args[key]
  if (raw === undefined || raw === null || raw === '') return fallback
  if (typeof raw !== 'string' || !CURRENCY_RE.test(raw)) {
    throw new ToolArgError(`${key} must be a 3-letter currency code.`)
  }
  return raw.toUpperCase()
}

/**
 * Resolve a [from,to] range from optional args, defaulting to a lookback window
 * ending today. `lookbackMonths` controls the default start (leak detection
 * needs a wider window than a single month).
 */
function argRange(
  args: ToolArgs,
  now: Date,
  lookbackMonths: number,
): { from: string; to: string } {
  const to = argDate(args, 'to') ?? dateOf(now)
  const from =
    argDate(args, 'from') ??
    dateOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - lookbackMonths, now.getUTCDate())))
  if (from > to) throw new ToolArgError('"from" must be on or before "to".')
  return { from, to }
}

/** Read an optional integer year; defaults to the prior year (self-assessment). */
function argYear(args: ToolArgs, now: Date): number {
  const raw = args.year
  if (raw === undefined || raw === null || raw === '') return now.getUTCFullYear() - 1
  const y = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    throw new ToolArgError('year must be an integer between 2000 and 2100.')
  }
  return y
}

/** Read an optional non-negative integer (minor units). */
function argNonNegInt(args: ToolArgs, key: string): number {
  const raw = args[key]
  if (raw === undefined || raw === null || raw === '') return 0
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isInteger(n) || n < 0) {
    throw new ToolArgError(`${key} must be a non-negative integer (minor units).`)
  }
  return n
}

// ---------------------------------------------------------------------------
// The registry
// ---------------------------------------------------------------------------

export const COACH_TOOLS: CoachTool[] = [
  {
    name: 'get_summary',
    description:
      "Lifetime balance plus this month's income, expense, and net for the user. Use for 'how am I doing this month' or balance questions.",
    parameters: {
      type: 'object',
      properties: {
        month: { type: 'string', description: 'Target month, YYYY-MM. Defaults to the current month.' },
      },
    },
    handler: (args, ctx) =>
      insights.getSummary(ctx.supabase, argMonth(args, ctx.now), ctx.queries),
  },
  {
    name: 'spend_by_category',
    description:
      "Breakdown of a month's spending by category (expense only, transfers excluded). Use for 'how much did I spend on X' or 'where is my money going'.",
    parameters: {
      type: 'object',
      properties: {
        month: { type: 'string', description: 'Target month, YYYY-MM. Defaults to the current month.' },
      },
    },
    handler: (args, ctx) =>
      insights.getByCategory(ctx.supabase, argMonth(args, ctx.now), ctx.queries),
  },
  {
    name: 'spend_over_time',
    description:
      'Spending bucketed over a date range (by day, week, or month). Use for trends and "am I spending more lately".',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date, YYYY-MM-DD. Defaults to ~1 month ago.' },
        to: { type: 'string', description: 'End date, YYYY-MM-DD. Defaults to today.' },
        granularity: { type: 'string', enum: ['day', 'week', 'month'], description: 'Bucket size. Defaults to day.' },
      },
    },
    handler: (args, ctx) => {
      const range = argRange(args, ctx.now, 1)
      const g = args.granularity
      let granularity: 'day' | 'week' | 'month' = 'day'
      if (g !== undefined && g !== null && g !== '') {
        if (g !== 'day' && g !== 'week' && g !== 'month') {
          throw new ToolArgError('granularity must be one of "day", "week", or "month".')
        }
        granularity = g
      }
      return insights.getOverTime(ctx.supabase, range, granularity, ctx.queries)
    },
  },
  {
    name: 'month_end_projection',
    description:
      "Projected month-end spend for the current month at a linear run-rate. Use for 'will I overspend this month'.",
    parameters: {
      type: 'object',
      properties: {
        month: { type: 'string', description: 'Target month, YYYY-MM. Defaults to the current month.' },
      },
    },
    handler: (args, ctx) => {
      const month = argMonth(args, ctx.now)
      const asOf = argDate(args, 'asOf') ?? dateOf(ctx.now)
      return insights.getProjection(ctx.supabase, month, asOf, ctx.queries)
    },
  },
  {
    name: 'budget_status',
    description:
      "Budget vs actual for each category this month. Use for 'am I on budget' or 'which budgets am I over'.",
    parameters: {
      type: 'object',
      properties: {
        month: { type: 'string', description: 'Target month, YYYY-MM. Defaults to the current month.' },
      },
    },
    handler: (args, ctx) =>
      insights.getBudgetStatus(ctx.supabase, argMonth(args, ctx.now), ctx.queries),
  },
  {
    name: 'fx_position',
    description:
      'Money held or moved in currencies OTHER than the home one: how much came in and went out per ' +
      'currency, and what the net is worth in a chosen currency. Use for any question about a ' +
      'foreign currency by name — money sent from family abroad, a transfer from home, earnings ' +
      'invoiced in another currency, a balance in an overseas account, or "what is that worth in X". ' +
      'Set `quote` to the currency the answer should be expressed in. ' +
      'READING THE RESULT: inside each entry of `byCurrency`, `incomeCents`, `expenseCents` and ' +
      '`netCents` are in THAT ENTRY\'S OWN `currency` — only `netQuoteCents` is in `quote`. Never ' +
      'describe one entry\'s figures using another entry\'s currency.',
    parameters: {
      type: 'object',
      properties: {
        quote: { type: 'string', description: 'Quote currency (3 letters). Defaults to NGN.' },
        from: { type: 'string', description: 'Start date, YYYY-MM-DD. Defaults to ~12 months ago.' },
        to: { type: 'string', description: 'End date, YYYY-MM-DD. Defaults to today.' },
      },
    },
    handler: (args, ctx) => {
      const quote = argCurrency(args, 'quote', 'NGN')
      /* Twelve months, not one. A foreign-currency position is built out of infrequent events — an
         invoice, a transfer from family, a quarterly award — so a 30-day default window routinely
         contained none of them, and the model then answered "how much have I had from home" from
         whatever the window DID hold, which was the home-currency spending. Same window as leak
         detection, and for the same reason: the signal is sparse. */
      const range = argRange(args, ctx.now, 12)
      return insights.getFxPosition(ctx.supabase, quote, range, ctx.queries)
    },
  },
  {
    name: 'detect_leaks',
    description:
      'Detect recurring subscriptions and money leaks over a window (defaults to the last 12 months). Use for "what subscriptions am I paying for" or "where can I cut back".',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date, YYYY-MM-DD. Defaults to ~12 months ago.' },
        to: { type: 'string', description: 'End date, YYYY-MM-DD. Defaults to today.' },
      },
    },
    handler: (args, ctx) =>
      insights.getLeaks(ctx.supabase, argRange(args, ctx.now, 12), ctx.queries),
  },
  {
    name: 'goals_progress',
    description:
      "Progress toward each savings/wealth goal (saved vs target, projected date). Use for 'how are my goals going'.",
    parameters: {
      type: 'object',
      properties: {
        asOf: { type: 'string', description: 'As-of date, YYYY-MM-DD. Defaults to today.' },
      },
    },
    handler: (args, ctx) => {
      const asOf = argDate(args, 'asOf') ?? dateOf(ctx.now)
      return insights.getGoalsProgress(ctx.supabase, asOf, ctx.queries)
    },
  },
  {
    name: 'estimate_tax',
    description:
      'Estimate personal income tax for a year from categorized income and deductible expenses (Nigeria Tax Act 2025). This is a paid feature and an estimate, not professional advice.',
    parameters: {
      type: 'object',
      properties: {
        year: { type: 'integer', description: 'Tax year. Defaults to the prior year.' },
        annualRent: { type: 'integer', description: 'Annual rent in minor units (kobo) for rent relief. Defaults to 0.' },
      },
    },
    handler: async (args, ctx) => {
      const estimate = ctx.estimateTaxForUser ?? defaultEstimateTaxForUser
      const getDeductible = ctx.getDeductibleTxnIds ?? defaultGetDeductibleTxnIds
      const year = argYear(args, ctx.now)
      const annualRentCents = argNonNegInt(args, 'annualRent')
      const from = `${year}-01-01`
      const to = `${year}-12-31`
      const deductibleIds = await getDeductible(ctx.supabase, { from, to })
      return estimate(ctx.supabase, { year, annualRentCents, deductibleIds })
    },
  },
]

/** name → tool lookup, built once. */
const TOOL_BY_NAME: Map<string, CoachTool> = new Map(
  COACH_TOOLS.map((t) => [t.name, t]),
)

/** The tool DEFINITIONS in the shape Mistral's tool-calling API expects. */
export function toolDefinitions(): ChatTool[] {
  return COACH_TOOLS.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }))
}

/** True if the value is a structured ToolError (vs a real result). */
export function isToolError(v: unknown): v is ToolError {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as ToolError).error === 'string' &&
    typeof (v as ToolError).message === 'string'
  )
}

/**
 * Dispatch a tool call. NEVER throws: an unknown tool, bad args, or a handler
 * failure all resolve to a structured ToolError the agent can feed back to the
 * model. The user's scope is ALWAYS ctx.userId — any userId/tenant key in
 * `args` is ignored (handlers read only from ctx).
 */
export async function runTool(
  name: string,
  args: ToolArgs,
  ctx: ToolContext,
): Promise<unknown> {
  const tool = TOOL_BY_NAME.get(name)
  if (!tool) {
    return {
      error: 'unknown_tool',
      message: `No such tool: ${name}.`,
    } satisfies ToolError
  }
  const safeArgs = args ?? {}
  try {
    return await tool.handler(safeArgs, ctx)
  } catch (err) {
    if (err instanceof ToolArgError) {
      return { error: 'bad_args', message: err.message } satisfies ToolError
    }
    if (err instanceof UnsupportedCountryError) {
      return {
        error: 'tax_unsupported_country',
        message: 'Tax estimation is not available for your country yet.',
      } satisfies ToolError
    }
    // Any other failure → generic, secret-free structured error.
    return {
      error: 'tool_failed',
      message: `The "${name}" tool could not complete. Please try again.`,
    } satisfies ToolError
  }
}
