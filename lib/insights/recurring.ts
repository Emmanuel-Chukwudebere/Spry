/**
 * lib/insights/recurring.ts
 *
 * PURE subscription / "leak" detector. Finds charges that repeat from the same
 * merchant, at a similar amount, on a roughly-monthly cadence — the recurring
 * outflows (Netflix, gym, SaaS, ajo) a user often forgets they're paying.
 *
 * This is a PAID feature (gating is R-PRICE); here we only COMPUTE.
 *
 * INVARIANTS:
 *   - Money is integer minor units (kobo). No floats for money.
 *   - Self-transfers and income are NOT spend → excluded.
 *   - Deterministic + pure: no Date.now, no I/O. Dates compared as YYYY-MM-DD /
 *     via UTC epoch-days, so no timezone drift.
 *
 * SAFETY BIAS (same philosophy as netting/learn): prefer a FALSE NEGATIVE over
 * a false positive. A wrongly-flagged "subscription" erodes trust, so we only
 * report a candidate when the evidence is strong: enough occurrences, tight
 * amount spread, and monthly-ish gaps. One-offs and irregular spend (groceries)
 * are ignored.
 */

import type { EngineTxn } from '@/lib/money'
import { normalizeMerchant } from '@/lib/intelligence/learn'

/**
 * The detector needs a merchant identity to group by. EngineTxn carries
 * categoryName; QueriedTxn additionally carries counterparty/merchant. We accept
 * either — merchant identity is resolved from counterparty → merchant →
 * categoryName, in that order of specificity.
 */
export type RecurringTxn = EngineTxn & {
  counterparty?: string | null
  merchant?: string | null
}

export interface RecurringCandidate {
  /** Normalized merchant key (lowercased, ref-stripped) — stable group id. */
  merchantKey: string
  /** A human-readable merchant label (the most common raw counterparty/merchant). */
  merchant: string
  currency: string
  /** Representative (median) charge amount, integer minor units. */
  monthlyCents: number
  /** Number of matching charges observed. */
  occurrences: number
  /** Average gap between consecutive charges, in days (rounded). */
  cadenceDays: number
  /** Most recent charge date (YYYY-MM-DD). */
  lastChargedOn: string
}

export interface DetectRecurringOptions {
  /** Minimum charges required to call something recurring. Default 3. */
  minOccurrences?: number
  /** Max relative spread (max-min)/median of amounts to count as "similar". Default 0.15. */
  amountTolerance?: number
  /** Inclusive day-gap window that counts as "monthly". Default [24, 38]. */
  minGapDays?: number
  maxGapDays?: number
}

const DEFAULTS = {
  minOccurrences: 3,
  amountTolerance: 0.15,
  minGapDays: 24,
  maxGapDays: 38,
}

/** YYYY-MM-DD → UTC epoch-day integer (timezone-independent). */
function epochDay(dateISO: string): number {
  const y = parseInt(dateISO.slice(0, 4), 10)
  const m = parseInt(dateISO.slice(5, 7), 10)
  const d = parseInt(dateISO.slice(8, 10), 10)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** Median of a non-empty integer list (lower-middle for even length → integer, no float money). */
function medianInt(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]
  // even: average the two middles, rounded to an integer minor unit
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

interface Occurrence {
  amountCents: number
  occurredOn: string
  label: string
}

interface MerchantGroup {
  merchantKey: string
  currency: string
  occs: Occurrence[]
}

/**
 * Detect recurring (monthly-ish) charges. Returns one candidate per
 * (merchant, currency) group that meets ALL of:
 *   - >= minOccurrences charges
 *   - amount spread within amountTolerance of the median
 *   - the majority of consecutive gaps fall in the monthly window, and the
 *     average gap is itself monthly
 *
 * Candidates are sorted by monthlyCents desc, then merchantKey asc.
 */
export function detectRecurring(
  txns: RecurringTxn[],
  opts: DetectRecurringOptions = {},
): RecurringCandidate[] {
  const minOccurrences = opts.minOccurrences ?? DEFAULTS.minOccurrences
  const amountTolerance = opts.amountTolerance ?? DEFAULTS.amountTolerance
  const minGapDays = opts.minGapDays ?? DEFAULTS.minGapDays
  const maxGapDays = opts.maxGapDays ?? DEFAULTS.maxGapDays

  // Group expenses (non-transfer) by normalized-merchant + currency.
  const groups = new Map<string, MerchantGroup>()
  for (const t of txns) {
    if (t.isTransfer) continue
    if (t.type !== 'expense') continue
    const label = t.counterparty ?? t.merchant ?? t.categoryName ?? null
    const key = normalizeMerchant(label)
    if (!key) continue // no merchant identity → cannot attribute a subscription
    const groupKey = `${key} ${t.currency}`
    const occ: Occurrence = {
      amountCents: t.amountCents,
      occurredOn: t.occurredOn.slice(0, 10),
      label: label ?? key,
    }
    const group = groups.get(groupKey)
    if (group) group.occs.push(occ)
    else groups.set(groupKey, { merchantKey: key, currency: t.currency, occs: [occ] })
  }

  const candidates: RecurringCandidate[] = []
  for (const { merchantKey, currency, occs: occsRaw } of groups.values()) {
    if (occsRaw.length < minOccurrences) continue

    const occs = [...occsRaw].sort((a, b) => (a.occurredOn < b.occurredOn ? -1 : a.occurredOn > b.occurredOn ? 1 : 0))

    // --- amount similarity ---
    const amounts = occs.map((o) => o.amountCents)
    const median = medianInt(amounts)
    if (median <= 0) continue
    const min = Math.min(...amounts)
    const max = Math.max(...amounts)
    if ((max - min) / median > amountTolerance) continue // amounts too varied → not a fixed sub

    // --- monthly cadence ---
    const gaps: number[] = []
    for (let i = 1; i < occs.length; i++) {
      gaps.push(epochDay(occs[i].occurredOn) - epochDay(occs[i - 1].occurredOn))
    }
    const monthlyGaps = gaps.filter((g) => g >= minGapDays && g <= maxGapDays)
    // Require the MAJORITY of gaps to be monthly and the average to be monthly.
    if (monthlyGaps.length < Math.ceil(gaps.length / 2)) continue
    const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length
    if (avgGap < minGapDays || avgGap > maxGapDays) continue

    candidates.push({
      merchantKey,
      merchant: mostCommonLabel(occs),
      currency,
      monthlyCents: median,
      occurrences: occs.length,
      cadenceDays: Math.round(avgGap),
      lastChargedOn: occs[occs.length - 1].occurredOn,
    })
  }

  candidates.sort((a, b) =>
    b.monthlyCents !== a.monthlyCents
      ? b.monthlyCents - a.monthlyCents
      : a.merchantKey < b.merchantKey
        ? -1
        : a.merchantKey > b.merchantKey
          ? 1
          : 0,
  )
  return candidates
}

/** Pick the most frequent raw label in a group (ties → first seen). */
function mostCommonLabel(occs: Occurrence[]): string {
  const counts = new Map<string, number>()
  for (const o of occs) counts.set(o.label, (counts.get(o.label) ?? 0) + 1)
  let best = occs[0].label
  let bestN = 0
  for (const [label, n] of counts) {
    if (n > bestN) {
      bestN = n
      best = label
    }
  }
  return best
}

/** Total monthly recurring outflow across candidates, per currency. */
export function totalRecurringByCurrency(
  candidates: RecurringCandidate[],
): { currency: string; monthlyCents: number }[] {
  const totals = new Map<string, number>()
  for (const c of candidates) {
    totals.set(c.currency, (totals.get(c.currency) ?? 0) + c.monthlyCents)
  }
  return Array.from(totals, ([currency, monthlyCents]) => ({ currency, monthlyCents })).sort((a, b) =>
    a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0,
  )
}
