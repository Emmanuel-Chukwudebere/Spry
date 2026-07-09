/**
 * lib/debts/model.ts — R15 PURE debt domain logic.
 *
 * Money the user is OWED (direction 'owed_to_me') and money they OWE
 * ('i_owe'). All money is integer minor units (kobo/cents) — never floats.
 * Everything here is pure + deterministic (no I/O, no Date.now): the outstanding
 * balance, the status a debt should be in given its payments, and the reminder
 * decision. The service/route/sweep layers wire these to the DB + clock.
 */

export type DebtDirection = 'owed_to_me' | 'i_owe'
export type DebtStatus = 'open' | 'partial' | 'settled' | 'written_off'

/** A debt as tracked (integer minor units; camelCase app shape). */
export interface Debt {
  id: string
  direction: DebtDirection
  counterparty: string
  principalCents: number
  paidCents: number
  currency: string
  status: DebtStatus
  /** YYYY-MM-DD or null (not all informal loans have a due date). */
  dueDate: string | null
  note: string | null
}

/** Outstanding = principal − paid, floored at 0. Integer minor units. */
export function outstandingCents(d: Pick<Debt, 'principalCents' | 'paidCents'>): number {
  return Math.max(0, d.principalCents - d.paidCents)
}

/**
 * Derive the status a debt SHOULD carry from its payments. 'written_off' is a
 * user decision and is never auto-derived — if the caller passes it as the
 * current status we preserve it (an explicit "given up" is sticky). Otherwise:
 *   paid >= principal → settled
 *   paid  > 0         → partial
 *   else              → open
 */
export function deriveStatus(
  principalCents: number,
  paidCents: number,
  current?: DebtStatus,
): DebtStatus {
  if (current === 'written_off') return 'written_off'
  if (paidCents >= principalCents) return 'settled'
  if (paidCents > 0) return 'partial'
  return 'open'
}

/** Whether a debt is still "live" (money movement expected). */
export function isActive(status: DebtStatus): boolean {
  return status === 'open' || status === 'partial'
}

// ---------------------------------------------------------------------------
// Reminder planning (deterministic — reused by the R13 sweep)
// ---------------------------------------------------------------------------

/** A debt reminder to emit as an R13 nudge. */
export interface DebtReminder {
  /** 'debt_due' (due soon) or 'debt_overdue' (past due). Free-text on nudges.kind. */
  kind: 'debt_due' | 'debt_overdue'
  debtId: string
  direction: DebtDirection
  counterparty: string
  currency: string
  outstandingCents: number
  dueDate: string
  /** Negative = overdue by N days; >= 0 = due in N days. */
  daysUntilDue: number
}

export interface DebtReminderOptions {
  /** Emit a "due soon" reminder when a debt is due within this many days. Default 3. */
  dueSoonDays?: number
}

const DEFAULT_DUE_SOON_DAYS = 3

/** YYYY-MM-DD → UTC epoch-day integer (timezone-independent, same as recurring.ts). */
function epochDay(dateISO: string): number {
  const y = parseInt(dateISO.slice(0, 4), 10)
  const m = parseInt(dateISO.slice(5, 7), 10)
  const d = parseInt(dateISO.slice(8, 10), 10)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

/**
 * Decide which debts warrant a reminder as of `todayISO` (YYYY-MM-DD). A debt
 * qualifies when it is ACTIVE (open/partial), has a due date, still has an
 * outstanding balance, and is either overdue (past due) or due within
 * `dueSoonDays`. Settled / written-off / no-due-date / fully-paid debts never
 * remind. Pure — the sweep supplies `todayISO` from the injected clock.
 *
 * The dedup_key the sweep builds from (kind, debtId, dueDate) makes a given
 * reminder fire at most once per due date (idempotent across daily runs).
 */
export function planDebtReminders(
  debts: Debt[],
  todayISO: string,
  opts: DebtReminderOptions = {},
): DebtReminder[] {
  const dueSoonDays = opts.dueSoonDays ?? DEFAULT_DUE_SOON_DAYS
  const today = epochDay(todayISO)
  const reminders: DebtReminder[] = []

  for (const d of debts) {
    if (!isActive(d.status)) continue
    if (!d.dueDate) continue
    const outstanding = outstandingCents(d)
    if (outstanding <= 0) continue

    const daysUntilDue = epochDay(d.dueDate) - today
    const overdue = daysUntilDue < 0
    const dueSoon = daysUntilDue >= 0 && daysUntilDue <= dueSoonDays
    if (!overdue && !dueSoon) continue

    reminders.push({
      kind: overdue ? 'debt_overdue' : 'debt_due',
      debtId: d.id,
      direction: d.direction,
      counterparty: d.counterparty,
      currency: d.currency,
      outstandingCents: outstanding,
      dueDate: d.dueDate,
      daysUntilDue,
    })
  }

  // Deterministic order: most overdue first, then by debtId for stability.
  reminders.sort((a, b) =>
    a.daysUntilDue !== b.daysUntilDue
      ? a.daysUntilDue - b.daysUntilDue
      : a.debtId < b.debtId
        ? -1
        : a.debtId > b.debtId
          ? 1
          : 0,
  )
  return reminders
}
