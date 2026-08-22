/**
 * lib/coach/effects.ts — which coach tools are allowed to run unattended.
 *
 * ── THE PROBLEM, STATED BEFORE IT EXISTS ──
 * All nine coach tools are read-only today, so `runTool` executing everything inline is
 * currently harmless. The first WRITE tool ("log this expense", "record that payment") changes
 * that completely: an agent that executes a mutation inline is an agent that edits a user's
 * money records on the strength of a language model's guess about what they meant.
 *
 * Building the seam now, while nothing needs it, is the whole point. If it is added later it has
 * to be retrofitted onto a call site that already writes — and the first write tool will ship
 * before the guard does, because it will work.
 *
 * ── FAIL CLOSED ──
 * There is no default. A tool absent from `TOOL_EFFECTS` is treated as a WRITE and refused, so
 * the failure mode of forgetting to classify a new tool is "it does not run", never "it runs
 * unsupervised". `assertAllToolsClassified()` turns that latent refusal into a loud one at
 * startup, because a silently-refusing tool is its own kind of bug.
 *
 * ── WHY NOT JUST TRUST THE MODEL TO ASK ──
 * The system prompt could say "always ask before changing anything". Prompts are not a security
 * boundary: they are advisory text in the same channel as the user's input, so anything that can
 * put words in the transcript can also argue its way past them. Classification lives in code,
 * outside the model's reach — the same reasoning that already keeps `userId` out of the tool
 * arguments so the model can never choose whose data it reads.
 */

/**
 * `read`  — safe to run unattended. Answers a question; changes nothing.
 * `write` — must be confirmed by the user before it is applied.
 */
export type ToolEffect = 'read' | 'write'

/**
 * Every tool, classified explicitly. Adding a tool WITHOUT adding it here means it cannot run —
 * see `effectOf`. Keep this list in the same order as `lib/coach/tools.ts` so a missing entry is
 * visible on sight rather than only at runtime.
 */
export const TOOL_EFFECTS: Record<string, ToolEffect> = {
  get_summary: 'read',
  spend_by_category: 'read',
  spend_over_time: 'read',
  month_end_projection: 'read',
  budget_status: 'read',
  fx_position: 'read',
  detect_leaks: 'read',
  goals_progress: 'read',
  estimate_tax: 'read',
}

/** Unknown → 'write'. The refusal is the safe answer, not an error to be worked around. */
export function effectOf(toolName: string): ToolEffect {
  return TOOL_EFFECTS[toolName] ?? 'write'
}

export function isUnattended(toolName: string): boolean {
  return effectOf(toolName) === 'read'
}

/**
 * A mutation the coach wants to perform, held for the user's decision. Shaped to match the
 * `chat_confirmations` row exactly, so nothing is re-derived between showing it and applying it
 * — re-deriving the payload at confirm time is how a dialog ends up agreeing to one action and
 * performing another.
 */
export interface PendingConfirmation {
  toolName: string
  args: Record<string, unknown>
  /**
   * What the user is being asked to agree to, in their words. Generated here rather than by the
   * model: a confirmation prompt written by the thing being confirmed is not a control.
   */
  summary: string
}

/**
 * Human-readable summary for a proposed mutation.
 *
 * Deliberately a lookup with an explicit fallback rather than a template over the args: a
 * generic "run log_expense with {...}" is not a confirmation, because a user cannot consent to
 * something they cannot read. An unclassified tool gets the honest version — it names the tool
 * and says the shape is unrecognised, which is a prompt a careful user will decline.
 */
export function summarise(toolName: string, args: Record<string, unknown>): string {
  const money = (v: unknown) =>
    typeof v === 'number' ? `₦${Math.round(v / 100).toLocaleString('en-NG')}` : String(v ?? '—')

  switch (toolName) {
    case 'log_expense':
      return `Log ${money(args.amountMinor)} to ${String(args.category ?? 'Other')}${
        args.merchant ? ` at ${String(args.merchant)}` : ''
      }?`
    case 'record_payment':
      return `Record a ${money(args.amountMinor)} payment${
        args.counterparty ? ` from ${String(args.counterparty)}` : ''
      }?`
    case 'set_budget':
      return `Set the ${String(args.category ?? '')} budget to ${money(args.amountMinor)} a month?`
    case 'create_goal':
      return `Start a goal for ${String(args.name ?? 'this')} at ${money(args.targetMinor)}?`
    default:
      return `Run "${toolName}" with values I don't recognise? I'd decline this one.`
  }
}

/**
 * Startup assertion: every tool the agent advertises is classified. Returns the offenders rather
 * than a boolean, because "some tool is unclassified" is not actionable.
 *
 * Called from the agent so the check runs wherever the agent does, instead of relying on a test
 * that a future contributor may not run.
 */
export function assertAllToolsClassified(advertised: readonly string[]): {
  ok: boolean
  unclassified: string[]
} {
  const unclassified = advertised.filter((n) => !(n in TOOL_EFFECTS))
  return { ok: unclassified.length === 0, unclassified }
}
