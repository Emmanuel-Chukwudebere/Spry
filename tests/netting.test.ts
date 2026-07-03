/**
 * tests/netting.test.ts
 *
 * Unit tests for lib/intelligence/netting.ts
 *
 * Test matrix:
 * - detectSelfTransfer: positive/negative cases
 * - linkTransferLegs: correct pairing, time window, amount mismatch
 * - sumExcludingTransfers: nets to zero for paired legs
 * - Group id determinism
 * - Real ₦10,000 First Bank→Opay pair nets to zero
 * - Real ₦4,200 external credit counts as income
 */

import { describe, it, expect } from 'vitest'
import {
  detectSelfTransfer,
  linkTransferLegs,
  sumExcludingTransfers,
  type NettableTxn,
} from '@/lib/intelligence/netting'
import { deriveOwnerNameVariants, type OwnAccount } from '@/lib/intelligence/accounts'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const OWNER_NAMES = deriveOwnerNameVariants('CHUKWUDEBERE EMMANUEL ONYINYECHI')

const FIRSTBANK_ACCOUNT: OwnAccount = {
  id: 'acct-firstbank',
  institution: 'First Bank',
  accountRef: '3154061491',
  ownerNames: OWNER_NAMES,
}

const OPAY_ACCOUNT: OwnAccount = {
  id: 'acct-opay',
  institution: 'Opay',
  accountRef: null,
  ownerNames: OWNER_NAMES,
}

const REGISTRY: OwnAccount[] = [FIRSTBANK_ACCOUNT, OPAY_ACCOUNT]

// ---------------------------------------------------------------------------
// Real fixture: ₦10,000 First Bank → Opay self-transfer
//
// SMS 1 (First Bank debit):
//   "Debit: 315XXXX491 Amt: NGN10,000.00 Date: 30-JUN-2026 19:40:53
//    Desc: FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O."
//
// SMS 2 (Opay credit — representative; Opay would show an inward credit
//   matching the same amount and session)
// ---------------------------------------------------------------------------

/** First Bank debit leg — user moving ₦10,000 to their Opay */
const FB_DEBIT_10K: NettableTxn = {
  id: 'txn-fb-debit',
  direction: 'debit',
  amountCents: 1_000_000, // ₦10,000 in kobo
  counterparty: 'FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O',
  accountRef: '315XXXX491',
  occurredAt: '2026-06-30T19:40:53+01:00',
  accountId: 'acct-firstbank',
}

/** Opay credit leg — the same ₦10,000 arriving */
const OPAY_CREDIT_10K: NettableTxn = {
  id: 'txn-opay-credit',
  direction: 'credit',
  amountCents: 1_000_000,
  counterparty: 'EMMANUEL ONYINYECHI',
  accountRef: null,
  occurredAt: '2026-06-30T19:41:10+01:00', // ~17 seconds later
  accountId: 'acct-opay',
}

/** External ₦4,200 CPWInward credit (inbound from a third party via Interswitch) */
const EXTERNAL_CREDIT_4200: NettableTxn = {
  id: 'txn-external-credit',
  direction: 'credit',
  amountCents: 420_000, // ₦4,200 in kobo
  counterparty: 'CPWInward:100004260702102620164199087292',
  accountRef: null,
  occurredAt: '2026-07-02T11:26:21+01:00',
  accountId: 'acct-firstbank',
}

// ---------------------------------------------------------------------------
// detectSelfTransfer
// ---------------------------------------------------------------------------

describe('detectSelfTransfer', () => {
  it('detects First Bank debit to Opay as self-transfer', () => {
    const result = detectSelfTransfer(FB_DEBIT_10K, REGISTRY)
    expect(result.isSelfTransfer).toBe(true)
    expect(result.matchedAccount).not.toBeNull()
  })

  it('detects Opay credit from First Bank as self-transfer', () => {
    const result = detectSelfTransfer(OPAY_CREDIT_10K, REGISTRY)
    expect(result.isSelfTransfer).toBe(true)
    expect(result.matchedAccount).not.toBeNull()
  })

  it('does NOT detect external CPWInward credit as self-transfer', () => {
    const result = detectSelfTransfer(EXTERNAL_CREDIT_4200, REGISTRY)
    expect(result.isSelfTransfer).toBe(false)
    expect(result.matchedAccount).toBeNull()
  })

  it('does NOT match when counterparty is a random external party', () => {
    const externalTxn: NettableTxn = {
      id: 'txn-ext',
      direction: 'credit',
      amountCents: 500_000,
      counterparty: 'MAMA NGOZI EMEKA',
      accountRef: null,
      occurredAt: '2026-07-01T10:00:00+01:00',
      accountId: 'acct-firstbank',
    }
    const result = detectSelfTransfer(externalTxn, REGISTRY)
    expect(result.isSelfTransfer).toBe(false)
  })

  it('does NOT self-match: accountId exclusion prevents matching own account', () => {
    // If a txn's accountId == an account in registry, we should NOT match it
    // against itself — only "other" accounts trigger self-transfer
    const selfCreditTxn: NettableTxn = {
      id: 'txn-self',
      direction: 'credit',
      amountCents: 100_000,
      // counterparty mentions the SAME account (First Bank 3154061491)
      counterparty: 'CHUKWUDEBERE EMMANUEL ONYINYECHI',
      accountRef: '3154061491',
      occurredAt: '2026-07-01T10:00:00+01:00',
      accountId: 'acct-firstbank', // same account
    }
    // Registry only has this one account; the other accounts (Opay) would
    // match on name, so this should still detect as self-transfer
    // (the counterparty text is the user themselves, seen from Opay's side)
    const result = detectSelfTransfer(selfCreditTxn, REGISTRY)
    // Opay account has owner names; CHUKWUDEBERE EMMANUEL ONYINYECHI should match Opay
    expect(result.isSelfTransfer).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// linkTransferLegs — real ₦10,000 First Bank→Opay pair
// ---------------------------------------------------------------------------

describe('linkTransferLegs — ₦10,000 First Bank → Opay transfer', () => {
  const txns: NettableTxn[] = [FB_DEBIT_10K, OPAY_CREDIT_10K, EXTERNAL_CREDIT_4200]
  const { groups, annotated } = linkTransferLegs(txns, REGISTRY)

  it('produces exactly one transfer group', () => {
    expect(groups).toHaveLength(1)
  })

  it('the transfer group contains both self-transfer legs', () => {
    const group = groups[0]
    expect(group.legIds).toContain('txn-fb-debit')
    expect(group.legIds).toContain('txn-opay-credit')
  })

  it('the ₦10,000 debit leg is annotated isTransfer=true', () => {
    const debit = annotated.find((t) => t.id === 'txn-fb-debit')!
    expect(debit.isTransfer).toBe(true)
    expect(debit.transferGroupId).not.toBeNull()
  })

  it('the ₦10,000 credit leg is annotated isTransfer=true', () => {
    const credit = annotated.find((t) => t.id === 'txn-opay-credit')!
    expect(credit.isTransfer).toBe(true)
    expect(credit.transferGroupId).not.toBeNull()
  })

  it('both legs share the SAME transferGroupId', () => {
    const debit = annotated.find((t) => t.id === 'txn-fb-debit')!
    const credit = annotated.find((t) => t.id === 'txn-opay-credit')!
    expect(debit.transferGroupId).toBe(credit.transferGroupId)
  })

  it('the external ₦4,200 credit is NOT a transfer', () => {
    const external = annotated.find((t) => t.id === 'txn-external-credit')!
    expect(external.isTransfer).toBe(false)
    expect(external.transferGroupId).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// sumExcludingTransfers — netting to zero
// ---------------------------------------------------------------------------

describe('sumExcludingTransfers — ₦10,000 transfer nets to zero', () => {
  it('income and expense are both 0 for the self-transfer pair alone', () => {
    const txns: NettableTxn[] = [FB_DEBIT_10K, OPAY_CREDIT_10K]
    const { annotated } = linkTransferLegs(txns, REGISTRY)
    const totals = sumExcludingTransfers(annotated)
    expect(totals.incomeCents).toBe(0)
    expect(totals.expenseCents).toBe(0)
  })

  it('₦4,200 external credit counts as income (not zeroed)', () => {
    const txns: NettableTxn[] = [FB_DEBIT_10K, OPAY_CREDIT_10K, EXTERNAL_CREDIT_4200]
    const { annotated } = linkTransferLegs(txns, REGISTRY)
    const totals = sumExcludingTransfers(annotated)
    // Only the ₦4,200 external credit remains; transfer pair nets to zero
    expect(totals.incomeCents).toBe(420_000)
    expect(totals.expenseCents).toBe(0)
  })

  it('genuine expense from a third party is NOT zeroed', () => {
    const externalExpense: NettableTxn = {
      id: 'txn-transport',
      direction: 'debit',
      amountCents: 500_000, // ₦5,000 transport
      counterparty: 'UBER NIGERIA',
      accountRef: null,
      occurredAt: '2026-07-01T09:00:00+01:00',
      accountId: 'acct-firstbank',
    }
    const txns: NettableTxn[] = [FB_DEBIT_10K, OPAY_CREDIT_10K, EXTERNAL_CREDIT_4200, externalExpense]
    const { annotated } = linkTransferLegs(txns, REGISTRY)
    const totals = sumExcludingTransfers(annotated)
    expect(totals.incomeCents).toBe(420_000)
    expect(totals.expenseCents).toBe(500_000)
  })
})

// ---------------------------------------------------------------------------
// linkTransferLegs — time window enforcement
// ---------------------------------------------------------------------------

describe('linkTransferLegs — time window', () => {
  it('does NOT pair legs more than 10 minutes apart (default window)', () => {
    const late: NettableTxn = {
      ...OPAY_CREDIT_10K,
      id: 'txn-late-credit',
      occurredAt: '2026-06-30T20:00:00+01:00', // 19 minutes after debit
    }
    const { groups } = linkTransferLegs([FB_DEBIT_10K, late], REGISTRY)
    expect(groups).toHaveLength(0)
  })

  it('pairs legs within custom window (30 min)', () => {
    const late: NettableTxn = {
      ...OPAY_CREDIT_10K,
      id: 'txn-late-credit',
      occurredAt: '2026-06-30T20:00:00+01:00', // 19 min after — within 30 min window
    }
    const { groups } = linkTransferLegs([FB_DEBIT_10K, late], REGISTRY, { windowMinutes: 30 })
    expect(groups).toHaveLength(1)
  })

  it('pairs legs within 1-minute window (very close)', () => {
    // Legs are 17 seconds apart — within any reasonable window
    const { groups } = linkTransferLegs([FB_DEBIT_10K, OPAY_CREDIT_10K], REGISTRY, {
      windowMinutes: 1,
    })
    expect(groups).toHaveLength(1)
  })

  it('window boundary is INCLUSIVE: legs exactly 10:00 min apart ARE paired', () => {
    // Rule: delta <= windowMs (i.e. `delta > windowMs` is the exclusion condition).
    // Exactly 10 minutes = exactly at boundary → should be paired (inclusive).
    const base = new Date('2026-06-30T19:40:53+01:00').getTime()
    const exactlyTenMin = new Date(base + 10 * 60 * 1000).toISOString()
    const boundaryCredit: NettableTxn = {
      ...OPAY_CREDIT_10K,
      id: 'txn-boundary-credit',
      occurredAt: exactlyTenMin,
    }
    const { groups } = linkTransferLegs([FB_DEBIT_10K, boundaryCredit], REGISTRY)
    expect(groups).toHaveLength(1)
  })

  it('window boundary just over: 10:00 min + 1 ms is NOT paired', () => {
    const base = new Date('2026-06-30T19:40:53+01:00').getTime()
    const justOver = new Date(base + 10 * 60 * 1000 + 1).toISOString()
    const overCredit: NettableTxn = {
      ...OPAY_CREDIT_10K,
      id: 'txn-over-boundary-credit',
      occurredAt: justOver,
    }
    const { groups } = linkTransferLegs([FB_DEBIT_10K, overCredit], REGISTRY)
    expect(groups).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// linkTransferLegs — amount mismatch does NOT pair
// ---------------------------------------------------------------------------

describe('linkTransferLegs — amount mismatch', () => {
  it('does NOT pair legs with different amounts even if both are self-transfers', () => {
    const differentAmount: NettableTxn = {
      ...OPAY_CREDIT_10K,
      id: 'txn-diff-amount',
      amountCents: 500_000, // ₦5,000, not ₦10,000
    }
    const { groups } = linkTransferLegs([FB_DEBIT_10K, differentAmount], REGISTRY)
    expect(groups).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// linkTransferLegs — direction mismatch does NOT pair
// ---------------------------------------------------------------------------

describe('linkTransferLegs — direction mismatch', () => {
  it('does NOT pair two debit legs', () => {
    const anotherDebit: NettableTxn = {
      ...FB_DEBIT_10K,
      id: 'txn-another-debit',
      accountId: 'acct-opay',
    }
    const { groups } = linkTransferLegs([FB_DEBIT_10K, anotherDebit], REGISTRY)
    expect(groups).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Deterministic group id
// ---------------------------------------------------------------------------

describe('linkTransferLegs — deterministic group id', () => {
  it('same inputs produce identical transferGroupId across runs', () => {
    const run1 = linkTransferLegs([FB_DEBIT_10K, OPAY_CREDIT_10K], REGISTRY)
    const run2 = linkTransferLegs([FB_DEBIT_10K, OPAY_CREDIT_10K], REGISTRY)

    const id1 = run1.groups[0]?.transferGroupId
    const id2 = run2.groups[0]?.transferGroupId

    expect(id1).toBeDefined()
    expect(id1).toBe(id2)
  })

  it('group id is a UUID-formatted string', () => {
    const { groups } = linkTransferLegs([FB_DEBIT_10K, OPAY_CREDIT_10K], REGISTRY)
    const id = groups[0]?.transferGroupId
    expect(id).toMatch(
      /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-4[0-9A-Fa-f]{3}-[89ABab][0-9A-Fa-f]{3}-[0-9A-Fa-f]{12}$/,
    )
  })

  it('different input amounts produce different group ids', () => {
    const smallDebit: NettableTxn = {
      id: 'txn-small-debit',
      direction: 'debit',
      amountCents: 500_000,
      counterparty: 'FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O',
      accountRef: null,
      occurredAt: '2026-06-30T19:40:53+01:00',
      accountId: 'acct-firstbank',
    }
    const smallCredit: NettableTxn = {
      id: 'txn-small-credit',
      direction: 'credit',
      amountCents: 500_000,
      counterparty: 'EMMANUEL ONYINYECHI',
      accountRef: null,
      occurredAt: '2026-06-30T19:41:10+01:00',
      accountId: 'acct-opay',
    }

    const r1 = linkTransferLegs([FB_DEBIT_10K, OPAY_CREDIT_10K], REGISTRY)
    const r2 = linkTransferLegs([smallDebit, smallCredit], REGISTRY)

    expect(r1.groups[0]?.transferGroupId).not.toBe(r2.groups[0]?.transferGroupId)
  })
})

// ---------------------------------------------------------------------------
// CRITICAL #2: unrelated "EMMANUEL" parties must NOT be netted
// ---------------------------------------------------------------------------

describe('linkTransferLegs — no false-match netting on shared first name', () => {
  it('debit "EMMANUEL TAILOR" and credit "EMMANUEL ADEWALE" are NOT netted (unrelated parties)', () => {
    // Both share the first name "EMMANUEL" with the account owner, but they are
    // different third parties — neither should self-match, so they must not be netted.
    // Income (credit) and expense (debit) must both be preserved in totals.
    const debitToTailor: NettableTxn = {
      id: 'txn-tailor-debit',
      direction: 'debit',
      amountCents: 200_000, // ₦2,000
      counterparty: 'EMMANUEL TAILOR',
      accountRef: null,
      occurredAt: '2026-07-01T10:00:00+01:00',
      accountId: 'acct-firstbank',
    }
    const creditFromAdewale: NettableTxn = {
      id: 'txn-adewale-credit',
      direction: 'credit',
      amountCents: 200_000,
      counterparty: 'EMMANUEL ADEWALE',
      accountRef: null,
      occurredAt: '2026-07-01T10:01:00+01:00',
      accountId: 'acct-firstbank',
    }
    const { groups, annotated } = linkTransferLegs([debitToTailor, creditFromAdewale], REGISTRY)
    // No transfer group — these are external parties sharing only one token with owner
    expect(groups).toHaveLength(0)
    // Both legs remain as non-transfer
    const debit = annotated.find((t) => t.id === 'txn-tailor-debit')!
    const credit = annotated.find((t) => t.id === 'txn-adewale-credit')!
    expect(debit.isTransfer).toBe(false)
    expect(credit.isTransfer).toBe(false)
    // Totals: both income and expense are preserved
    const totals = sumExcludingTransfers(annotated)
    expect(totals.expenseCents).toBe(200_000)
    expect(totals.incomeCents).toBe(200_000)
  })
})

// ---------------------------------------------------------------------------
// CRITICAL #2 (guard): same-account legs must NOT be paired as a transfer
// ---------------------------------------------------------------------------

describe('linkTransferLegs — different-account guard', () => {
  it('two legs on the SAME accountId are NOT paired even if amounts/directions match', () => {
    // A→A transfer cannot exist in reality; pairing same-account legs would hide income.
    const sameAccountDebit: NettableTxn = {
      id: 'txn-same-acct-debit',
      direction: 'debit',
      amountCents: 500_000,
      counterparty: 'EMMANUEL ONYINYECHI', // would match as self-transfer by name
      accountRef: null,
      occurredAt: '2026-07-01T10:00:00+01:00',
      accountId: 'acct-firstbank',
    }
    const sameAccountCredit: NettableTxn = {
      id: 'txn-same-acct-credit',
      direction: 'credit',
      amountCents: 500_000,
      counterparty: 'CHUKWUDEBERE EMMANUEL ONYINYECHI',
      accountRef: null,
      occurredAt: '2026-07-01T10:01:00+01:00',
      accountId: 'acct-firstbank', // SAME account — must NOT pair
    }
    const { groups } = linkTransferLegs([sameAccountDebit, sameAccountCredit], REGISTRY)
    expect(groups).toHaveLength(0)
  })

  it('real ₦10,000 First Bank → Opay (different accountIds) still pairs correctly', () => {
    // Regression: the different-account guard must not break legitimate transfers
    const { groups } = linkTransferLegs([FB_DEBIT_10K, OPAY_CREDIT_10K], REGISTRY)
    expect(groups).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// Edge cases: empty input, single leg
// ---------------------------------------------------------------------------

describe('linkTransferLegs — edge cases', () => {
  it('returns no groups for empty input', () => {
    const { groups, annotated } = linkTransferLegs([], REGISTRY)
    expect(groups).toHaveLength(0)
    expect(annotated).toHaveLength(0)
  })

  it('returns no groups for a single self-transfer leg (no counterpart)', () => {
    const { groups } = linkTransferLegs([FB_DEBIT_10K], REGISTRY)
    expect(groups).toHaveLength(0)
  })

  it('annotated length equals input length', () => {
    const txns = [FB_DEBIT_10K, OPAY_CREDIT_10K, EXTERNAL_CREDIT_4200]
    const { annotated } = linkTransferLegs(txns, REGISTRY)
    expect(annotated).toHaveLength(txns.length)
  })
})
