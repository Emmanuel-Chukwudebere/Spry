/**
 * lib/insights/buckets.ts
 *
 * PURE spend-over-time bucketer. Groups expense transactions into daily,
 * weekly, or monthly buckets so the UI can draw a trend line.
 *
 * INVARIANTS (mirroring the money engine):
 *   - Money is integer minor units (kobo). No floats, ever.
 *   - Self-transfers (isTransfer=true) are EXCLUDED — they are not spend.
 *   - Only EXPENSE txns count toward spend buckets (income is separate).
 *   - Deterministic: buckets are sorted ascending by key; dates are compared as
 *     YYYY-MM-DD strings so there is no timezone drift (no Date.now / no TZ).
 *
 * A "week" key is the ISO date of that week's MONDAY (weeks start Monday, the
 * common Nigerian/European convention), computed purely from the calendar date.
 */

import type { EngineTxn } from '@/lib/money'

export type BucketGranularity = 'day' | 'week' | 'month'

export interface SpendBucket {
  /** Bucket key: 'YYYY-MM-DD' (day / week-start Monday) or 'YYYY-MM' (month). */
  key: string
  spentCents: number
  count: number
}

/** Parse a YYYY-MM-DD string into a UTC-midnight epoch-day count (integer). */
function epochDay(dateISO: string): number {
  const y = parseInt(dateISO.slice(0, 4), 10)
  const m = parseInt(dateISO.slice(5, 7), 10) // 1..12
  const d = parseInt(dateISO.slice(8, 10), 10)
  // Days since epoch — UTC so there is no timezone offset.
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

/** Format an epoch-day integer back to YYYY-MM-DD (UTC). */
function fromEpochDay(days: number): string {
  const dt = new Date(days * 86_400_000)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * The bucket key for a given date + granularity.
 *   - 'day'   → the date itself (YYYY-MM-DD)
 *   - 'week'  → the Monday of that date's week (YYYY-MM-DD)
 *   - 'month' → YYYY-MM
 */
export function bucketKey(dateISO: string, granularity: BucketGranularity): string {
  if (granularity === 'month') return dateISO.slice(0, 7)
  if (granularity === 'day') return dateISO.slice(0, 10)
  // week — snap back to Monday. JS getUTCDay(): 0=Sun..6=Sat. Monday=1.
  const days = epochDay(dateISO)
  const dow = new Date(days * 86_400_000).getUTCDay()
  const backToMonday = (dow + 6) % 7 // Sun(0)→6, Mon(1)→0, Tue(2)→1, ...
  return fromEpochDay(days - backToMonday)
}

/**
 * Bucket EXPENSE spend over time. Transfers and income are excluded. Buckets
 * are returned sorted ascending by key (lexicographic order is chronological
 * for both YYYY-MM-DD and YYYY-MM). Empty gaps are NOT filled — only buckets
 * that have at least one contributing txn appear (the client fills gaps if it
 * wants a continuous axis).
 */
export function spendOverTime(
  txns: EngineTxn[],
  granularity: BucketGranularity,
): SpendBucket[] {
  const groups = new Map<string, SpendBucket>()
  for (const t of txns) {
    if (t.isTransfer) continue
    if (t.type !== 'expense') continue
    const key = bucketKey(t.occurredOn, granularity)
    const existing = groups.get(key)
    if (existing) {
      existing.spentCents += t.amountCents
      existing.count += 1
    } else {
      groups.set(key, { key, spentCents: t.amountCents, count: 1 })
    }
  }
  return Array.from(groups.values()).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}
