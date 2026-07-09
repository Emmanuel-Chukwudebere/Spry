/**
 * lib/debts/queries.ts — R15 RLS-scoped debt reads/writes.
 *
 * Same tenant model as the goal helpers in lib/db/queries.ts: every function
 * takes an already-authenticated, request-scoped Supabase client so RLS
 * (auth.uid() = user_id) is the boundary. user_id is stamped from the trusted
 * getUser() id on create — never from client input. Money integer minor units.
 *
 * Row mapping is snake_case (DB) → camelCase (Debt). status/paid transitions are
 * decided by the pure model (deriveStatus) in the service layer, not here.
 */
import type {
  QuerySupabaseClient,
  WriteSupabaseClient,
} from '@/lib/db/queries'
import type { Debt, DebtDirection, DebtStatus } from './model'

/** Raise a generic error on a failed read/write (no DB-internal leak upward). */
function throwOnError(
  table: string,
  error: { message?: string; code?: string } | null,
): void {
  if (error) {
    throw new Error(`query ${table} failed: ${error.code ?? error.message ?? 'unknown'}`)
  }
}

const DEBT_COLS =
  'id, direction, counterparty, principal_cents, paid_cents, currency, status, due_date, note'

function mapDebtRow(row: Record<string, unknown>): Debt {
  const r = row as {
    id: string
    direction: DebtDirection
    counterparty: string
    principal_cents: number
    paid_cents?: number | null
    currency?: string | null
    status: DebtStatus
    due_date?: string | null
    note?: string | null
  }
  return {
    id: r.id,
    direction: r.direction,
    counterparty: r.counterparty,
    principalCents: r.principal_cents,
    paidCents: r.paid_cents ?? 0,
    currency: r.currency ?? 'NGN',
    status: r.status,
    dueDate: r.due_date ?? null,
    note: r.note ?? null,
  }
}

/** All of the caller's debts (RLS-scoped), newest first. */
export async function getDebts(supabase: QuerySupabaseClient): Promise<Debt[]> {
  const res = await supabase
    .from('debts')
    .select(DEBT_COLS)
    .order('created_at', { ascending: false })
  throwOnError('debts', res.error)
  return (res.data ?? []).map(mapDebtRow)
}

/** A single debt by id (RLS-scoped; null when not found / not owned). */
export async function getDebtById(
  supabase: QuerySupabaseClient,
  id: string,
): Promise<Debt | null> {
  const res = await supabase.from('debts').select(DEBT_COLS).eq('id', id).maybeSingle()
  if (res.error) {
    if (res.error.code === 'PGRST116') return null
    throwOnError('debts', res.error)
  }
  return res.data ? mapDebtRow(res.data) : null
}

/** Insert a debt and return the created row. user_id stamped from trusted id. */
export async function createDebt(
  supabase: WriteSupabaseClient,
  userId: string,
  input: {
    direction: DebtDirection
    counterparty: string
    principalCents: number
    paidCents?: number
    currency?: string
    status?: DebtStatus
    dueDate?: string | null
    note?: string | null
  },
): Promise<Debt> {
  const res = await supabase
    .from('debts')
    .insert({
      user_id: userId,
      direction: input.direction,
      counterparty: input.counterparty,
      principal_cents: input.principalCents,
      paid_cents: input.paidCents ?? 0,
      currency: input.currency ?? 'NGN',
      status: input.status ?? 'open',
      due_date: input.dueDate ?? null,
      note: input.note ?? null,
    })
    .select(DEBT_COLS)
    .single()
  throwOnError('debts', res.error)
  if (!res.data) throw new Error('createDebt: no row returned')
  return mapDebtRow(res.data)
}

/**
 * Update a debt by id (RLS ensures ownership — a non-owner id matches no row).
 * Only provided fields are written; the service computes paid/status first.
 */
export async function updateDebt(
  supabase: WriteSupabaseClient,
  id: string,
  patch: {
    counterparty?: string
    principalCents?: number
    paidCents?: number
    currency?: string
    status?: DebtStatus
    dueDate?: string | null
    note?: string | null
  },
): Promise<Debt | null> {
  const values: Record<string, unknown> = {}
  if (patch.counterparty !== undefined) values.counterparty = patch.counterparty
  if (patch.principalCents !== undefined) values.principal_cents = patch.principalCents
  if (patch.paidCents !== undefined) values.paid_cents = patch.paidCents
  if (patch.currency !== undefined) values.currency = patch.currency
  if (patch.status !== undefined) values.status = patch.status
  if (patch.dueDate !== undefined) values.due_date = patch.dueDate
  if (patch.note !== undefined) values.note = patch.note
  values.updated_at = new Date().toISOString()

  const res = await supabase
    .from('debts')
    .update(values)
    .eq('id', id)
    .select(DEBT_COLS)
    .single()
  if (res.error) {
    if (res.error.code === 'PGRST116') return null
    throwOnError('debts', res.error)
  }
  return res.data ? mapDebtRow(res.data) : null
}
