/**
 * lib/intelligence/netting.ts
 *
 * Self-transfer detection and leg-linking — PURE, deterministic, no I/O.
 *
 * Money is always integer minor units (kobo).  Never use floats.
 *
 * SAFETY BIAS:
 *   A false-positive (wrongly marking a real income/expense as a self-transfer)
 *   hides real money from totals.  Bias toward NOT matching when unsure.
 *
 * Key concepts:
 *   - A "self-transfer leg" is a debit or credit whose counterparty/ref
 *     refers to ANOTHER of the user's own accounts.
 *   - Two legs form a transfer pair if:
 *       a) Both are self-transfer legs (or one directly references the other)
 *       b) Their amountCents are identical
 *       c) One is a debit and the other is a credit
 *       d) They fall within the time window (default 10 min)
 *   - Paired legs share a deterministic transferGroupId so downstream code can
 *     exclude them from income/expense totals.
 */

import { matchesOwnAccount, type OwnAccount } from './accounts'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NettableTxn {
  /** Optional stable id (uuid from DB, or any string).  May be undefined for in-flight txns. */
  id?: string
  direction: 'credit' | 'debit'
  /** Positive integer minor units (kobo for NGN). */
  amountCents: number
  counterparty: string | null
  /** Masked account ref, e.g. "...491" or "3154061491". */
  accountRef?: string | null
  /**
   * ISO 8601 timestamp string.  Used for time-window matching.
   * Must be parseable by Date.parse().
   */
  occurredAt: string
  /**
   * The id of the account this leg belongs to in the account registry.
   * Helps us know which "self" account this leg debits/credits.
   */
  accountId?: string | null
}

export interface DetectResult {
  isSelfTransfer: boolean
  matchedAccount: OwnAccount | null
}

export interface TransferGroup {
  transferGroupId: string
  legIds: (string | undefined)[]
}

export interface AnnotatedTxn extends NettableTxn {
  isTransfer: boolean
  transferGroupId: string | null
}

export interface LinkResult {
  groups: TransferGroup[]
  annotated: AnnotatedTxn[]
}

export interface Totals {
  incomeCents: number
  expenseCents: number
}

// ---------------------------------------------------------------------------
// Deterministic group id derivation
// ---------------------------------------------------------------------------

/**
 * Produce a deterministic, collision-resistant transfer group id from the
 * sorted identity of the two legs.
 *
 * We use a simple FNV-1a 32-bit hash over a canonical string so:
 *   - Same input always → same id (stable across runs, no crypto needed)
 *   - No dependency on external libs or crypto.subtle (pure TS)
 *   - Returned as a UUID-formatted string (zero-padded hex in 8-4-4-4-12)
 *
 * Canonical string = sorted([
 *   "<amountCents>",
 *   "<roundedMinute1>",           // floor(epochMs / 60000)
 *   "<roundedMinute2>",
 *   "<ref1-or-empty>",
 *   "<ref2-or-empty>"
 * ]).join("|")
 *
 * NOTE: This is NOT a cryptographic hash — it is a stable, deterministic
 * fingerprint for pairing.  Collision risk is negligible for transaction
 * volumes a single user would ever have.
 */
function fnv1a32(str: string): number {
  let hash = 0x811c9dc5 // FNV offset basis
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    // Multiply by FNV prime (32-bit) using unsigned arithmetic
    hash = (hash * 0x01000193) >>> 0
  }
  return hash
}

function padHex(n: number, len: number): string {
  return n.toString(16).toUpperCase().padStart(len, '0')
}

function deriveGroupId(leg1: NettableTxn, leg2: NettableTxn): string {
  const t1 = Math.floor(Date.parse(leg1.occurredAt) / 60000)
  const t2 = Math.floor(Date.parse(leg2.occurredAt) / 60000)
  const r1 = leg1.accountRef ?? leg1.id ?? ''
  const r2 = leg2.accountRef ?? leg2.id ?? ''

  const parts = [
    String(leg1.amountCents),
    String(t1),
    String(t2),
    r1,
    r2,
  ]
  parts.sort()
  const canonical = parts.join('|')

  // Produce two 32-bit hashes from two slightly different strings for UUID width
  const h1 = fnv1a32(canonical)
  const h2 = fnv1a32(canonical + '\x01')
  const h3 = fnv1a32(canonical + '\x02')
  const h4 = fnv1a32(canonical + '\x03')

  // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
  // We fill with our hash bits; version nibble = 4, variant nibble = 8..b
  const seg1 = padHex(h1, 8)
  const seg2 = padHex(h2 >>> 16, 4)
  const seg3 = '4' + padHex((h2 & 0x0fff), 3) // version 4
  const seg4 = padHex(0x8000 | (h3 >>> 18), 4) // variant 10xx
  const seg5 = padHex(h3 & 0xffff, 4) + padHex(h4, 8)

  return `${seg1}-${seg2}-${seg3}-${seg4}-${seg5}`
}

// ---------------------------------------------------------------------------
// Self-transfer detection (single transaction)
// ---------------------------------------------------------------------------

/**
 * Decide if a single transaction leg is a self-transfer.
 *
 * A leg is a self-transfer when its counterparty or accountRef matches
 * one of the user's OWN accounts in the registry — specifically, an account
 * OTHER THAN the one this leg belongs to.
 *
 * Uses matchesOwnAccount() from accounts.ts, with the same conservative bias.
 */
export function detectSelfTransfer(
  txn: NettableTxn,
  registry: OwnAccount[],
): DetectResult {
  // Filter to accounts that are NOT the source account of this leg
  const otherAccounts = txn.accountId
    ? registry.filter((a) => a.id !== txn.accountId)
    : registry

  const matched = matchesOwnAccount(
    txn.counterparty,
    txn.accountRef ?? null,
    otherAccounts,
  )

  return {
    isSelfTransfer: matched !== null,
    matchedAccount: matched,
  }
}

// ---------------------------------------------------------------------------
// Leg linking (pair self-transfer legs)
// ---------------------------------------------------------------------------

/**
 * Pair self-transfer legs from a list of transactions.
 *
 * Algorithm:
 *   1. Identify which transactions are self-transfer legs (via detectSelfTransfer).
 *   2. Among those legs, find debit+credit pairs with:
 *        - Identical amountCents
 *        - Opposite directions
 *        - Within `windowMinutes` of each other (default 10)
 *   3. Assign a deterministic transferGroupId to each pair.
 *   4. Each leg is annotated with isTransfer=true and the groupId.
 *   5. Non-paired legs remain with isTransfer=false, transferGroupId=null.
 *
 * Pairing is greedy first-match: each leg is used at most once.
 * Within window+amount candidates, pick the temporally closest pair.
 *
 * @param txns — transaction legs to analyse
 * @param registry — the user's own account registry
 * @param opts.windowMinutes — default 10; maximum time gap between legs
 */
export function linkTransferLegs(
  txns: NettableTxn[],
  registry: OwnAccount[],
  opts: { windowMinutes?: number } = {},
): LinkResult {
  const windowMs = (opts.windowMinutes ?? 10) * 60 * 1000

  // Step 1: detect self-transfer candidates
  const candidates: Array<{ idx: number; txn: NettableTxn }> = []
  for (let i = 0; i < txns.length; i++) {
    const { isSelfTransfer } = detectSelfTransfer(txns[i], registry)
    if (isSelfTransfer) {
      candidates.push({ idx: i, txn: txns[i] })
    }
  }

  // Step 2: greedy pairing
  const used = new Set<number>()
  const groups: TransferGroup[] = []
  const pairMap = new Map<number, { groupId: string }>()

  for (let i = 0; i < candidates.length; i++) {
    const { idx: idxI, txn: a } = candidates[i]
    if (used.has(idxI)) continue

    const tA = Date.parse(a.occurredAt)
    if (Number.isNaN(tA)) continue

    // Find the closest opposite-direction leg within window with same amount
    let bestJ: number | null = null
    let bestDelta = Infinity

    for (let j = i + 1; j < candidates.length; j++) {
      const { idx: idxJ, txn: b } = candidates[j]
      if (used.has(idxJ)) continue
      if (b.direction === a.direction) continue
      if (b.amountCents !== a.amountCents) continue

      // Safety: a real self-transfer moves money between TWO DIFFERENT own accounts.
      // If both legs carry the same accountId, they cannot form a transfer pair
      // (that would be a circular A→A move which doesn't exist in reality).
      if (
        a.accountId != null &&
        b.accountId != null &&
        a.accountId === b.accountId
      ) {
        continue
      }

      const tB = Date.parse(b.occurredAt)
      if (Number.isNaN(tB)) continue

      const delta = Math.abs(tA - tB)
      if (delta > windowMs) continue

      if (delta < bestDelta) {
        bestDelta = delta
        bestJ = j
      }
    }

    if (bestJ !== null) {
      const { idx: idxJ, txn: b } = candidates[bestJ]
      used.add(idxI)
      used.add(idxJ)

      const groupId = deriveGroupId(a, b)
      groups.push({ transferGroupId: groupId, legIds: [a.id, b.id] })
      pairMap.set(idxI, { groupId })
      pairMap.set(idxJ, { groupId })
    }
  }

  // Step 3: annotate all transactions
  const annotated: AnnotatedTxn[] = txns.map((txn, idx) => {
    const pair = pairMap.get(idx)
    return {
      ...txn,
      isTransfer: pair !== undefined,
      transferGroupId: pair?.groupId ?? null,
    }
  })

  return { groups, annotated }
}

// ---------------------------------------------------------------------------
// Totals helper
// ---------------------------------------------------------------------------

/**
 * Compute income and expense totals from annotated transactions,
 * EXCLUDING any legs flagged as isTransfer=true.
 *
 * credit → income, debit → expense.
 * All values are positive integer minor units (kobo).
 */
export function sumExcludingTransfers(
  txns: AnnotatedTxn[],
): Totals {
  let incomeCents = 0
  let expenseCents = 0

  for (const txn of txns) {
    if (txn.isTransfer) continue
    if (txn.direction === 'credit') {
      incomeCents += txn.amountCents
    } else {
      expenseCents += txn.amountCents
    }
  }

  return { incomeCents, expenseCents }
}
