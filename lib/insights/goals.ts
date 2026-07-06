/**
 * lib/insights/goals.ts
 *
 * PURE goal-progress computation. Given a goal's saved/target cents (and,
 * optionally, a known monthly contribution rate + an as-of date), compute
 * progress and — when possible — a projected completion date.
 *
 * INVARIANTS:
 *   - Money is integer minor units (kobo). No float money.
 *   - `pct` is a display-only float, 1 dp (like the engine's pct fields).
 *   - Deterministic: the as-of date is passed in (no Date.now).
 *
 * We keep this deliberately simple (the plan says "keep simple"): linear
 * projection from a caller-supplied contribution rate. When no rate is known we
 * return a null projectedDate rather than guessing.
 */

export interface GoalProgressInput {
  id: string
  name: string
  targetCents: number
  savedCents: number
  targetDate?: string | null
  /** Optional known monthly contribution in minor units (from R13/coach later). */
  monthlyContributionCents?: number | null
  /** As-of date (YYYY-MM-DD) for the projection origin. Required if a rate is given. */
  asOf?: string
}

export interface GoalProgress {
  id: string
  name: string
  targetCents: number
  savedCents: number
  remainingCents: number
  /** saved/target as 0..100 (capped at 100), 1 dp, display-only float. */
  pct: number
  complete: boolean
  targetDate: string | null
  /** Projected completion date (YYYY-MM-DD) if a monthly rate is known, else null. */
  projectedDate: string | null
}

/** saved/target as a 0..100 percentage (1 dp), capped at 100. */
function progressPct(saved: number, target: number): number {
  if (target <= 0) return saved > 0 ? 100 : 0
  const raw = Math.round((saved / target) * 1000) / 10
  return raw > 100 ? 100 : raw
}

/**
 * Add `months` whole months to a YYYY-MM-DD date, clamping the day to the end
 * of the target month (Jan 31 + 1mo → Feb 28/29). UTC, so no TZ drift.
 */
function addMonths(dateISO: string, months: number): string {
  const y = parseInt(dateISO.slice(0, 4), 10)
  const m = parseInt(dateISO.slice(5, 7), 10) - 1 // 0..11
  const d = parseInt(dateISO.slice(8, 10), 10)
  const target = new Date(Date.UTC(y, m + months, 1))
  const ty = target.getUTCFullYear()
  const tm = target.getUTCMonth()
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate()
  const day = Math.min(d, lastDay)
  const mm = String(tm + 1).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${ty}-${mm}-${dd}`
}

/** Compute progress for a single goal. */
export function goalProgress(input: GoalProgressInput): GoalProgress {
  const remainingCents = Math.max(0, input.targetCents - input.savedCents)
  const complete = input.savedCents >= input.targetCents

  let projectedDate: string | null = null
  const rate = input.monthlyContributionCents ?? null
  if (complete) {
    projectedDate = input.asOf ?? null
  } else if (rate != null && rate > 0 && input.asOf) {
    // whole months needed to cover the remainder at the given rate
    const monthsNeeded = Math.ceil(remainingCents / rate)
    projectedDate = addMonths(input.asOf, monthsNeeded)
  }

  return {
    id: input.id,
    name: input.name,
    targetCents: input.targetCents,
    savedCents: input.savedCents,
    remainingCents,
    pct: progressPct(input.savedCents, input.targetCents),
    complete,
    targetDate: input.targetDate ?? null,
    projectedDate,
  }
}

/** Progress for a list of goals (order preserved). */
export function goalsProgress(inputs: GoalProgressInput[]): GoalProgress[] {
  return inputs.map(goalProgress)
}
