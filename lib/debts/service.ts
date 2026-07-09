/**
 * lib/debts/service.ts — R15 debt service: wires validated input + the pure
 * model (deriveStatus/outstanding) to the RLS-scoped query layer.
 *
 * The one piece of real logic here: when a debt's payments change (create with a
 * paid amount, or a payment recorded on update), the STATUS is re-derived from
 * principal vs paid via the pure model — the client never sets status directly
 * for a payment (it can still explicitly write_off). This keeps status honest
 * and testable. Money is integer minor units throughout.
 */
import type { WriteSupabaseClient } from '@/lib/db/queries'
import {
  createDebt as defaultCreateDebt,
  updateDebt as defaultUpdateDebt,
  getDebtById as defaultGetDebtById,
} from './queries'
import { deriveStatus, outstandingCents, type Debt, type DebtStatus } from './model'
import type { QuerySupabaseClient } from '@/lib/db/queries'

export interface DebtServiceDeps {
  createDebt?: typeof defaultCreateDebt
  updateDebt?: typeof defaultUpdateDebt
  getDebtById?: typeof defaultGetDebtById
}

/** A debt enriched with its computed outstanding balance (what the UI shows). */
export interface DebtView extends Debt {
  outstandingCents: number
}

export function toView(d: Debt): DebtView {
  return { ...d, outstandingCents: outstandingCents(d) }
}

export interface CreateDebtInput {
  direction: 'owed_to_me' | 'i_owe'
  counterparty: string
  principalCents: number
  paidCents?: number
  currency?: string
  dueDate?: string | null
  note?: string | null
}

/** Create a debt; status derived from paid vs principal (no client-set status). */
export async function createDebtForUser(
  supabase: WriteSupabaseClient,
  userId: string,
  input: CreateDebtInput,
  deps: DebtServiceDeps = {},
): Promise<DebtView> {
  const create = deps.createDebt ?? defaultCreateDebt
  const paidCents = input.paidCents ?? 0
  const status = deriveStatus(input.principalCents, paidCents)
  const debt = await create(supabase, userId, {
    direction: input.direction,
    counterparty: input.counterparty,
    principalCents: input.principalCents,
    paidCents,
    currency: input.currency,
    status,
    dueDate: input.dueDate ?? null,
    note: input.note ?? null,
  })
  return toView(debt)
}

export class DebtNotFoundError extends Error {
  constructor() {
    super('debt not found')
    this.name = 'DebtNotFoundError'
  }
}

/** A semantic (not schema) validation failure the route maps to 400. */
export class DebtValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DebtValidationError'
  }
}

export interface UpdateDebtInput {
  counterparty?: string
  principalCents?: number
  currency?: string
  dueDate?: string | null
  note?: string | null
  /** Record a payment of this many minor units (added to paid_cents). */
  addPaymentCents?: number
  /** Explicit status write (only 'written_off' or 'open' are meaningful to set). */
  status?: DebtStatus
}

/**
 * Update a debt. If a payment is recorded (or principal changes), paid/status
 * are recomputed from the pure model. An explicit `status` (e.g. 'written_off')
 * is honored and, being sticky in deriveStatus, survives the re-derivation.
 * Reads the current row first (RLS-scoped) so payment math starts from truth.
 */
export async function updateDebtForUser(
  writeClient: WriteSupabaseClient,
  readClient: QuerySupabaseClient,
  id: string,
  input: UpdateDebtInput,
  deps: DebtServiceDeps = {},
): Promise<DebtView> {
  const getById = deps.getDebtById ?? defaultGetDebtById
  const update = deps.updateDebt ?? defaultUpdateDebt

  const current = await getById(readClient, id)
  if (!current) throw new DebtNotFoundError()

  const principalCents = input.principalCents ?? current.principalCents

  // Reducing the principal below what's ALREADY been paid would force us to
  // silently drop recorded payments (the clamp below would erase them). That is
  // exactly the "never silently mislabel money" rule — reject it loudly instead
  // of quietly losing ₦ the user recorded. (An intentional write-down should be
  // a settle/write-off action, not a principal cut.)
  if (input.principalCents !== undefined && input.principalCents < current.paidCents) {
    throw new DebtValidationError(
      'Cannot reduce the amount below what has already been paid. Settle or write off the debt instead.',
    )
  }

  // Payments are additive only (no reversals). The route validates
  // addPaymentCents as a positive integer; the model has no concept of undoing a
  // payment, so a negative would corrupt the paid total. Guard here too (defense
  // in depth: the service must be safe even if a future caller skips the route).
  if (input.addPaymentCents !== undefined && input.addPaymentCents < 0) {
    throw new DebtValidationError('A payment amount cannot be negative.')
  }
  const paidCents =
    input.addPaymentCents !== undefined
      ? current.paidCents + input.addPaymentCents
      : current.paidCents

  // Clamp paid into [0, principal] so an over-payment cannot violate the DB
  // check constraints or the outstanding math. (principal < paid is already
  // rejected above, so this clamp now only ever caps a genuine over-payment.)
  const clampedPaid = Math.max(0, Math.min(paidCents, principalCents))

  // Re-derive status from the new numbers; an explicit written_off/reopen wins.
  const status = deriveStatus(principalCents, clampedPaid, input.status ?? current.status)

  const patch: Parameters<typeof update>[2] = {
    principalCents,
    paidCents: clampedPaid,
    status,
  }
  if (input.counterparty !== undefined) patch.counterparty = input.counterparty
  if (input.currency !== undefined) patch.currency = input.currency
  if (input.dueDate !== undefined) patch.dueDate = input.dueDate
  if (input.note !== undefined) patch.note = input.note

  const updated = await update(writeClient, id, patch)
  if (!updated) throw new DebtNotFoundError()
  return toView(updated)
}
