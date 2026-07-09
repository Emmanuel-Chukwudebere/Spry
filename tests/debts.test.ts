/**
 * tests/debts.test.ts
 *
 * R15 — Loan/debt tracking + reminders. NO network, NO DB, deterministic clock.
 *
 * Layers:
 *   1. PURE model — outstandingCents, deriveStatus (incl. written_off sticky),
 *      planDebtReminders (overdue vs due-soon vs settled/paid/no-date excluded).
 *      Exact integer money assertions.
 *   2. SERVICE — payment → status transition, paid clamped to [0, principal],
 *      not-found propagation, written_off preserved. Fake queries.
 *   3. ROUTES — handleDebtsGet/Post/Patch via injected client: 401, validation
 *      400s, 201/200 shapes, 404 on unknown id, money-integer guards.
 *   4. SWEEP — runDebtReminders emits idempotent nudges via the R13 infra;
 *      debtReminderNudge dedup_key stable per (kind, debtId, dueDate); copy
 *      carries no currency symbol.
 */

import { describe, it, expect, vi } from 'vitest'
import {
  outstandingCents,
  deriveStatus,
  isActive,
  planDebtReminders,
  type Debt,
} from '@/lib/debts/model'
import {
  createDebtForUser,
  updateDebtForUser,
  DebtNotFoundError,
  DebtValidationError,
} from '@/lib/debts/service'
import {
  handleDebtsGet,
  handleDebtsPost,
  handleDebtsPatch,
  type DebtsDeps,
} from '@/lib/debts/http'
import { runDebtReminders, debtReminderNudge, type SweepStore } from '@/lib/jobs/sweep'
import type { JobsAdminClient } from '@/lib/jobs/store'

const naira = (n: number) => n * 100

function debt(p: Partial<Debt> & { id: string }): Debt {
  return {
    id: p.id,
    direction: p.direction ?? 'owed_to_me',
    counterparty: p.counterparty ?? 'Chidi',
    principalCents: p.principalCents ?? naira(10_000),
    paidCents: p.paidCents ?? 0,
    currency: p.currency ?? 'NGN',
    status: p.status ?? 'open',
    dueDate: p.dueDate ?? null,
    note: p.note ?? null,
  }
}

// ===========================================================================
// 1. PURE model
// ===========================================================================

describe('outstandingCents', () => {
  it('principal − paid, floored at 0', () => {
    expect(outstandingCents({ principalCents: naira(10_000), paidCents: naira(3_000) })).toBe(naira(7_000))
    expect(outstandingCents({ principalCents: naira(10_000), paidCents: naira(10_000) })).toBe(0)
    expect(outstandingCents({ principalCents: naira(10_000), paidCents: naira(12_000) })).toBe(0)
  })
})

describe('deriveStatus', () => {
  it('open / partial / settled from payments', () => {
    expect(deriveStatus(naira(10_000), 0)).toBe('open')
    expect(deriveStatus(naira(10_000), naira(3_000))).toBe('partial')
    expect(deriveStatus(naira(10_000), naira(10_000))).toBe('settled')
    expect(deriveStatus(naira(10_000), naira(11_000))).toBe('settled')
  })
  it('written_off is sticky (never auto-overridden)', () => {
    expect(deriveStatus(naira(10_000), naira(3_000), 'written_off')).toBe('written_off')
    expect(deriveStatus(naira(10_000), 0, 'written_off')).toBe('written_off')
  })
  it('isActive: open/partial only', () => {
    expect(isActive('open')).toBe(true)
    expect(isActive('partial')).toBe(true)
    expect(isActive('settled')).toBe(false)
    expect(isActive('written_off')).toBe(false)
  })
})

describe('planDebtReminders', () => {
  const today = '2026-07-08'
  it('flags overdue and due-soon; excludes far-future, settled, paid, no-date', () => {
    const debts: Debt[] = [
      debt({ id: 'overdue', dueDate: '2026-07-01' }),                 // 7 days overdue
      debt({ id: 'soon', dueDate: '2026-07-10' }),                    // in 2 days (<=3)
      debt({ id: 'far', dueDate: '2026-08-01' }),                     // 24 days → excluded
      debt({ id: 'settled', dueDate: '2026-07-01', status: 'settled' }), // inactive
      debt({ id: 'nodate', dueDate: null }),                          // no due date
      debt({ id: 'paid', dueDate: '2026-07-01', paidCents: naira(10_000) }), // outstanding 0
    ]
    const rem = planDebtReminders(debts, today)
    const ids = rem.map((r) => r.debtId)
    expect(ids).toContain('overdue')
    expect(ids).toContain('soon')
    expect(ids).not.toContain('far')
    expect(ids).not.toContain('settled')
    expect(ids).not.toContain('nodate')
    expect(ids).not.toContain('paid')
  })
  it('classifies kind + daysUntilDue; most overdue first', () => {
    const rem = planDebtReminders(
      [
        debt({ id: 'a', dueDate: '2026-07-10' }), // +2 due
        debt({ id: 'b', dueDate: '2026-06-28' }), // -10 overdue
      ],
      today,
    )
    expect(rem[0].debtId).toBe('b') // most overdue first
    expect(rem[0].kind).toBe('debt_overdue')
    expect(rem[0].daysUntilDue).toBe(-10)
    expect(rem[1].kind).toBe('debt_due')
    expect(rem[1].daysUntilDue).toBe(2)
  })
  it('outstanding on a partial debt reflects remaining balance', () => {
    const rem = planDebtReminders(
      [debt({ id: 'p', dueDate: '2026-07-01', status: 'partial', paidCents: naira(4_000) })],
      today,
    )
    expect(rem[0].outstandingCents).toBe(naira(6_000))
  })
})

// ===========================================================================
// 2. SERVICE
// ===========================================================================

describe('createDebtForUser', () => {
  it('derives status from paid vs principal on create', async () => {
    const createDebt = vi.fn(async (_c, _u, input) => debt({ id: 'new', ...input, status: input.status }))
    const view = await createDebtForUser({} as never, 'u1', {
      direction: 'i_owe',
      counterparty: 'Landlord',
      principalCents: naira(50_000),
      paidCents: naira(20_000),
    }, { createDebt: createDebt as never })
    // service computed status = partial before calling the writer
    expect(createDebt.mock.calls[0][2].status).toBe('partial')
    expect(view.outstandingCents).toBe(naira(30_000))
  })
})

describe('updateDebtForUser', () => {
  const current = debt({ id: 'd1', principalCents: naira(10_000), paidCents: naira(2_000), status: 'partial' })

  it('records a payment → recomputes paid + status; returns outstanding', async () => {
    const getDebtById = vi.fn(async () => current)
    const updateDebt = vi.fn(async (_c, _id, patch) => debt({ id: 'd1', ...patch }))
    const view = await updateDebtForUser({} as never, {} as never, 'd1', { addPaymentCents: naira(8_000) }, {
      getDebtById: getDebtById as never,
      updateDebt: updateDebt as never,
    })
    // 2,000 + 8,000 = 10,000 = principal → settled, outstanding 0
    expect(updateDebt.mock.calls[0][2].paidCents).toBe(naira(10_000))
    expect(updateDebt.mock.calls[0][2].status).toBe('settled')
    expect(view.outstandingCents).toBe(0)
  })

  it('clamps an over-payment to principal (no constraint violation)', async () => {
    const getDebtById = vi.fn(async () => current)
    const updateDebt = vi.fn(async (_c, _id, patch) => debt({ id: 'd1', ...patch }))
    await updateDebtForUser({} as never, {} as never, 'd1', { addPaymentCents: naira(999_999) }, {
      getDebtById: getDebtById as never,
      updateDebt: updateDebt as never,
    })
    expect(updateDebt.mock.calls[0][2].paidCents).toBe(naira(10_000)) // clamped
  })

  it('explicit written_off is preserved through re-derivation', async () => {
    const getDebtById = vi.fn(async () => current)
    const updateDebt = vi.fn(async (_c, _id, patch) => debt({ id: 'd1', ...patch }))
    await updateDebtForUser({} as never, {} as never, 'd1', { status: 'written_off' }, {
      getDebtById: getDebtById as never,
      updateDebt: updateDebt as never,
    })
    expect(updateDebt.mock.calls[0][2].status).toBe('written_off')
  })

  it('unknown id → DebtNotFoundError', async () => {
    await expect(
      updateDebtForUser({} as never, {} as never, 'missing', { addPaymentCents: 100 }, {
        getDebtById: vi.fn(async () => null) as never,
      }),
    ).rejects.toBeInstanceOf(DebtNotFoundError)
  })

  it('reducing principal below amount already paid → DebtValidationError (no silent ₦ loss)', async () => {
    const getDebtById = vi.fn(async () => current) // principal 10,000, paid 2,000
    await expect(
      updateDebtForUser({} as never, {} as never, 'd1', { principalCents: naira(1_000) }, {
        getDebtById: getDebtById as never,
        updateDebt: vi.fn() as never,
      }),
    ).rejects.toBeInstanceOf(DebtValidationError)
  })

  it('a negative payment is rejected at the service (defense in depth)', async () => {
    const getDebtById = vi.fn(async () => current)
    await expect(
      updateDebtForUser({} as never, {} as never, 'd1', { addPaymentCents: -500 }, {
        getDebtById: getDebtById as never,
        updateDebt: vi.fn() as never,
      }),
    ).rejects.toBeInstanceOf(DebtValidationError)
  })
})

// ===========================================================================
// 3. ROUTES
// ===========================================================================

const authed = (userId: string | null) => ({
  auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
  from: () => ({}),
})

describe('handleDebtsPost — route', () => {
  const req = (body: unknown) =>
    new Request('http://x/api/debts', { method: 'POST', body: JSON.stringify(body) })

  it('401 when unauthenticated', async () => {
    const res = await handleDebtsPost(req({}), { createClient: async () => authed(null) as never })
    expect(res.status).toBe(401)
  })
  it('400 on bad direction / missing counterparty / non-integer money', async () => {
    const deps: DebtsDeps = { createClient: async () => authed('u1') as never }
    expect((await handleDebtsPost(req({ direction: 'x', counterparty: 'A', principalCents: 100 }), deps)).status).toBe(400)
    expect((await handleDebtsPost(req({ direction: 'i_owe', counterparty: '', principalCents: 100 }), deps)).status).toBe(400)
    expect((await handleDebtsPost(req({ direction: 'i_owe', counterparty: 'A', principalCents: 1.5 }), deps)).status).toBe(400)
    expect((await handleDebtsPost(req({ direction: 'i_owe', counterparty: 'A', principalCents: 100, paidCents: 200 }), deps)).status).toBe(400)
  })
  it('201 with the created debt + outstanding on success', async () => {
    const createDebt = vi.fn(async () => ({ ...debt({ id: 'new', principalCents: naira(5_000) }), outstandingCents: naira(5_000) }))
    const res = await handleDebtsPost(
      req({ direction: 'owed_to_me', counterparty: 'Ada', principalCents: naira(5_000), dueDate: '2026-08-01' }),
      { createClient: async () => authed('u1') as never, createDebt: createDebt as never },
    )
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.debt.outstandingCents).toBe(naira(5_000))
  })
})

describe('handleDebtsPatch — route', () => {
  const req = (body: unknown) =>
    new Request('http://x/api/debts', { method: 'PATCH', body: JSON.stringify(body) })

  it('400 when id missing / no fields', async () => {
    const deps: DebtsDeps = { createClient: async () => authed('u1') as never }
    expect((await handleDebtsPatch(req({}), deps)).status).toBe(400)
    expect((await handleDebtsPatch(req({ id: 'd1' }), deps)).status).toBe(400)
  })
  it('404 when the id matches no owned row', async () => {
    const update = vi.fn(async () => { throw new DebtNotFoundError() })
    const res = await handleDebtsPatch(req({ id: 'nope', addPaymentCents: 100 }), {
      createClient: async () => authed('u1') as never,
      updateDebt: update as never,
    })
    expect(res.status).toBe(404)
  })
  it('200 on a recorded payment', async () => {
    const update = vi.fn(async () => ({ ...debt({ id: 'd1' }), outstandingCents: naira(2_000) }))
    const res = await handleDebtsPatch(req({ id: 'd1', addPaymentCents: naira(8_000) }), {
      createClient: async () => authed('u1') as never,
      updateDebt: update as never,
    })
    expect(res.status).toBe(200)
    expect((await res.json()).debt.outstandingCents).toBe(naira(2_000))
  })
})

describe('handleDebtsGet — route', () => {
  it('401 unauth; 200 list with outstanding otherwise', async () => {
    const un = await handleDebtsGet(new Request('http://x/api/debts'), { createClient: async () => authed(null) as never })
    expect(un.status).toBe(401)

    const getDebts = vi.fn(async () => [debt({ id: 'd1', principalCents: naira(10_000), paidCents: naira(4_000) })])
    const res = await handleDebtsGet(new Request('http://x/api/debts'), {
      createClient: async () => authed('u1') as never,
      getDebts: getDebts as never,
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.debts[0].outstandingCents).toBe(naira(6_000))
  })
})

// ===========================================================================
// 4. SWEEP + nudge mapping
// ===========================================================================

describe('debtReminderNudge', () => {
  it('stable dedup_key per (kind, debtId, dueDate); no currency symbol in copy', () => {
    const n = debtReminderNudge({
      kind: 'debt_overdue',
      debtId: 'd1',
      direction: 'owed_to_me',
      counterparty: 'Chidi',
      currency: 'NGN',
      outstandingCents: naira(6_000),
      dueDate: '2026-07-01',
      daysUntilDue: -7,
    })
    expect(n.dedup_key).toBe('debt_overdue:d1:2026-07-01')
    expect(n.title + n.body).not.toMatch(/[₦$]/)
    expect(n.data.outstandingCents).toBe(naira(6_000))
  })
})

describe('runDebtReminders — sweep', () => {
  const client = {} as unknown as JobsAdminClient
  function fakeStore(over: Partial<SweepStore>): SweepStore {
    return {
      listUserIds: async () => ['u1'],
      getUserCurrency: async () => 'NGN',
      getUserTransactionsInRange: async () => [],
      getUserBudgets: async () => [],
      getExistingSubscriptionKeys: async () => new Set<string>(),
      getRemindableDebts: async () => [],
      upsertSubscriptions: async () => {},
      insertNudges: async () => {},
      upsertMonthlySummary: async () => {},
      upsertFxRates: async () => {},
      ...over,
    }
  }

  it('inserts reminder nudges for due/overdue debts', async () => {
    const inserted: { userId: string; rows: unknown[] }[] = []
    const store = fakeStore({
      getRemindableDebts: async () => [
        debt({ id: 'd1', dueDate: '2026-07-01' }), // overdue at 2026-07-08
      ],
      insertNudges: async (_c, userId, rows) => { inserted.push({ userId, rows }) },
    })
    const summary = await runDebtReminders({ client, store, now: () => new Date('2026-07-08T09:00:00Z') })
    expect(summary.processed).toBe(1)
    expect(inserted.length).toBe(1)
    const rows = inserted[0].rows as { kind: string; dedup_key: string }[]
    expect(rows[0].dedup_key).toBe('debt_overdue:d1:2026-07-01')
  })

  it('no debts → no nudges inserted', async () => {
    const inserted: unknown[] = []
    const store = fakeStore({
      getRemindableDebts: async () => [],
      insertNudges: async (_c, _u, rows) => { inserted.push(rows) },
    })
    await runDebtReminders({ client, store, now: () => new Date('2026-07-08T09:00:00Z') })
    expect(inserted).toEqual([])
  })
})
