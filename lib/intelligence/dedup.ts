/**
 * lib/intelligence/dedup.ts
 *
 * Cross-source deduplication engine — PURE, deterministic, no I/O, no network,
 * no DB.
 *
 * Purpose: The SAME real-world transaction can arrive via SMS AND a receipt
 * photo AND WhatsApp.  It must be recognised as ONE transaction, never
 * double/triple-counted.
 *
 * Money is always integer minor units (kobo).  Never use floats.
 *
 * ---------------------------------------------------------------------------
 * CONSERVATIVE BIAS (read this before changing anything):
 *   - A FALSE merge (collapsing two DIFFERENT real transactions) HIDES a real
 *     distinct transaction from the user's totals — that is BAD and hard to
 *     recover from.
 *   - A MISSED merge merely double-counts one transaction — annoying, but the
 *     user can correct it, and it never hides money.
 *   - Therefore, when the heuristic is uncertain (e.g. NO counterparty on
 *     either side, only amount+time coincide), we PREFER NOT to merge unless
 *     the external_ref matches.
 * ---------------------------------------------------------------------------
 *
 * The real, validated case:
 *   An OPay receipt screenshot Session ID `100004260702102620164199087292`
 *   equals a First Bank SMS Desc `CPWInward:100004260702102620164199087292`.
 *   Same ₦4,200 credit → ONE transaction.  So external_ref (session id / bank
 *   ref) is the STRONGEST dedup signal.
 *
 * Signal hierarchy:
 *   1. PRIMARY  — normalized external_ref (uniquely identifies the txn).
 *   2. SECONDARY (fallback, no ref) — direction + amount + currency + close
 *      timestamp + COMPATIBLE counterparty.  Requires positive counterparty
 *      evidence from BOTH sides; absence is treated as uncertainty (no merge).
 */

import crypto from 'crypto'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DedupableTxn {
  /** Optional stable id (uuid from DB, or any string). May be undefined for in-flight txns. */
  id?: string
  direction: 'credit' | 'debit'
  /** Positive integer minor units (kobo for NGN). */
  amountCents: number
  /** ISO 4217 code, e.g. "NGN". */
  currency: string
  /**
   * ISO 8601 timestamp string. Used for time-window matching.
   * Must be parseable by Date.parse().
   */
  occurredAt: string
  counterparty: string | null
  /**
   * Bank/payment-system reference extracted from the source (session ID,
   * bank ref).  The PRIMARY dedup signal when present.
   */
  externalRef: string | null
  /** Ingestion channel (sms, receipt, whatsapp, voice, nl, manual, …). */
  channel: string
}

export type DedupBasis = 'external_ref' | 'heuristic'

export interface DedupHash {
  hash: string
  basis: DedupBasis
}

export interface DuplicateRecord {
  kept: DedupableTxn
  dropped: DedupableTxn
  /** Which signal caused the merge: 'external_ref' | 'heuristic'. */
  basis: string
}

export interface DedupeResult {
  unique: DedupableTxn[]
  duplicates: DuplicateRecord[]
}

// ---------------------------------------------------------------------------
// Internal normalisation helpers
// ---------------------------------------------------------------------------

/**
 * Normalise a counterparty string for fuzzy comparison.
 * Lower-case, replace non-alphanumeric with spaces, collapse whitespace.
 * Returns '' for null/empty input.
 */
function normalizeCounterparty(s: string | null): string {
  if (!s) return ''
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Split a normalised counterparty into meaningful tokens (≥ 3 chars).
 */
function counterpartyTokens(norm: string): string[] {
  return norm.split(' ').filter((t) => t.length >= 3)
}

/**
 * Normalise an external_ref for matching so that a bank SMS ref and a receipt
 * session id collapse to the same canonical value.
 *
 * Strategy:
 *   1. Lower-case + trim.
 *   2. If the ref contains a long contiguous digit run (≥ 6 digits), the
 *      LONGEST such run IS the identifier (bank session ids are long numeric
 *      strings).  Rail-code prefixes like "CPWInward:", "FIP:MB:OPY:" fall
 *      away automatically because they contain no long digit run.
 *   3. Otherwise (no long digit run), strip any leading known rail-code prefix
 *      and keep the remaining alphanumerics.
 *
 * Examples:
 *   "CPWInward:100004260702102620164199087292" → "100004260702102620164199087292"
 *   "100004260702102620164199087292"           → "100004260702102620164199087292"
 *   "FIP:MB:OPY:999888777666"                  → "999888777666"
 *   "REF123"                                    → "ref123"  (no long digit run)
 *
 * Returns '' when the ref is null/empty or normalises to nothing meaningful,
 * which routes the caller to the heuristic path.
 */
const RAIL_PREFIX_RE =
  /^(cpwinward|cpwoutward|fip|nip|neft|trf|nibss|ceva|opy|cpy|mb)[\s:/\-]*/

function normalizeExternalRef(ref: string | null): string {
  if (!ref) return ''
  const lower = ref.toLowerCase().trim()
  if (!lower) return ''

  // 1. Prefer the longest contiguous digit run of ≥ 6 digits (the session id).
  const digitRuns = lower.match(/\d{6,}/g)
  if (digitRuns && digitRuns.length > 0) {
    return digitRuns.reduce((longest, run) =>
      run.length > longest.length ? run : longest,
    )
  }

  // 2. Fallback: strip a leading rail-code prefix, keep alphanumerics only.
  const stripped = lower.replace(RAIL_PREFIX_RE, '')
  const alnum = stripped.replace(/[^a-z0-9]/g, '')
  return alnum
}

/**
 * Round a timestamp DOWN to its minute bucket, returned as Unix seconds.
 * Used only for the heuristic hash so txns in the same minute share a hash.
 * Returns 0 for unparseable timestamps.
 */
function minuteBucket(occurredAt: string): number {
  const ms = Date.parse(occurredAt)
  if (Number.isNaN(ms)) return 0
  return Math.floor(ms / 60_000) * 60
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

/**
 * Are two counterparty strings COMPATIBLE for a heuristic (no-ref) merge?
 *
 * CONSERVATIVE: a heuristic merge needs POSITIVE evidence that the parties are
 * the same, from BOTH sides.  Therefore:
 *   - Both present + share ≥ 2 meaningful tokens          → compatible (true)
 *   - Both present, single-token each, that token shared  → compatible (true)
 *     (handles one-word merchants like "UBER" ↔ "UBER")
 *   - Both present but clearly different (< threshold)     → NOT compatible
 *   - EITHER side absent (null/empty)                      → NOT compatible
 *     (absence is uncertainty; we do not merge on amount+time alone)
 *
 * The absent-side rule is the crux of the conservative bias: two same-amount
 * txns in the same minute with NO counterparties are NOT merged here — only an
 * external_ref match can merge those.
 */
function counterpartiesCompatible(a: string | null, b: string | null): boolean {
  const na = normalizeCounterparty(a)
  const nb = normalizeCounterparty(b)

  // Absence on either side → cannot confirm sameness → not compatible.
  if (!na || !nb) return false

  const ta = counterpartyTokens(na)
  const tb = counterpartyTokens(nb)
  if (ta.length === 0 || tb.length === 0) return false

  const shared = ta.filter((t) => tb.includes(t))

  // Two or more shared tokens is strong compatibility evidence.
  if (shared.length >= 2) return true

  // Single-token merchant on at least one side, and that token is shared.
  if ((ta.length === 1 || tb.length === 1) && shared.length >= 1) return true

  return false
}

/**
 * Do two txns share the same normalised, non-empty external_ref AND the same direction?
 *
 * ── WHY DIRECTION IS PART OF THE PRIMARY TEST ────────────────────────────────
 * It was not, and that dropped real money. Banks put the SAME reference on BOTH SIDES of a movement,
 * so the two legs of a transfer between a person's own accounts — the debit leaving one account and
 * the credit arriving in the other — shared a reference and one was silently discarded as a
 * duplicate. Refunds and reversals behave the same way: the credit that reverses a charge commonly
 * carries the charge's own reference.
 *
 * The consequences ran in both directions. Losing the credit leg left an unpaired debit, which the
 * netting layer then could not confirm as a transfer, so it was held for review as a possible one
 * instead of being excluded from spending. Losing a refund leg would have left the original charge
 * standing with nothing to offset it — money spent that had come back.
 *
 * `computeDedupHash` already had this right: its external-ref canonical string is
 * `direction|reference|currency`. So the hash and this predicate disagreed about what a duplicate
 * was, and the hash was the one that was correct.
 *
 * Two SOURCES reporting one real transaction always agree on its direction, which is the case this
 * test exists to catch — so requiring a match costs nothing it was meant to find.
 */
function sameExternalRef(a: DedupableTxn, b: DedupableTxn): boolean {
  if (a.direction !== b.direction) return false
  const ra = normalizeExternalRef(a.externalRef)
  const rb = normalizeExternalRef(b.externalRef)
  return ra !== '' && rb !== '' && ra === rb
}

// ---------------------------------------------------------------------------
// Public API — computeDedupHash
// ---------------------------------------------------------------------------

/**
 * Compute a deterministic dedup hash for a single transaction.
 *
 * PRIMARY path (externalRef normalises to a non-empty value):
 *   hash(direction + normalizedRef + currency)
 *   Amount is intentionally EXCLUDED — the ref uniquely identifies the txn, and
 *   display vs settled amounts can differ trivially across sources.
 *
 * SECONDARY path (no usable externalRef):
 *   hash(direction + amountCents + currency + minuteBucket + normalizedCounterparty)
 *
 * Returns { hash, basis } so callers know the confidence of the hash.  The
 * SHA-256 hex output is 64 chars.
 *
 * NOTE for the persistence layer (R7): only a basis==='external_ref' hash is a
 * high-confidence unique key.  A heuristic hash can collide for two genuinely
 * distinct txns (same amount+minute, no counterparties); do NOT persist a
 * heuristic hash into the (user_id, dedup_hash) unique index without an
 * areDuplicates() confirmation, or leave dedup_hash NULL for those.
 */
export function computeDedupHash(txn: DedupableTxn): DedupHash {
  const normalizedRef = normalizeExternalRef(txn.externalRef)

  if (normalizedRef !== '') {
    const canonical = `${txn.direction}|${normalizedRef}|${txn.currency}`
    return { hash: sha256Hex(canonical), basis: 'external_ref' }
  }

  const bucket = minuteBucket(txn.occurredAt)
  const normCp = normalizeCounterparty(txn.counterparty)
  const canonical = `${txn.direction}|${txn.amountCents}|${txn.currency}|${bucket}|${normCp}`
  return { hash: sha256Hex(canonical), basis: 'heuristic' }
}

// ---------------------------------------------------------------------------
// Public API — areDuplicates
// ---------------------------------------------------------------------------

/**
 * Decide whether two transactions are the SAME real-world transaction.
 *
 * TRUE when:
 *   1. Same normalised external_ref (PRIMARY — overrides everything, including
 *      counterparty differences from SMS truncation), OR
 *   2. Heuristic match — ALL of:
 *        - same direction
 *        - same amountCents
 *        - same currency
 *        - within windowMinutes (default 5, INCLUSIVE of the boundary)
 *        - COMPATIBLE counterparties (see counterpartiesCompatible)
 *
 * CONSERVATIVE: on the heuristic path, if counterparties clearly differ, or if
 * either side has no counterparty, this returns FALSE.  Two different ₦5,000
 * debits 2 min apart with different merchants are NOT duplicates.
 */
export function areDuplicates(
  a: DedupableTxn,
  b: DedupableTxn,
  opts: { windowMinutes?: number } = {},
): boolean {
  // 1. PRIMARY — external_ref.
  if (sameExternalRef(a, b)) return true

  // 2. SECONDARY — heuristic.
  if (a.direction !== b.direction) return false
  if (a.amountCents !== b.amountCents) return false
  if (a.currency !== b.currency) return false

  const tA = Date.parse(a.occurredAt)
  const tB = Date.parse(b.occurredAt)
  if (Number.isNaN(tA) || Number.isNaN(tB)) return false

  const windowMs = (opts.windowMinutes ?? 5) * 60 * 1000
  if (Math.abs(tA - tB) > windowMs) return false

  // Require positive counterparty compatibility (conservative bias).
  return counterpartiesCompatible(a.counterparty, b.counterparty)
}

// ---------------------------------------------------------------------------
// Public API — dedupeTransactions
// ---------------------------------------------------------------------------

/**
 * Channel richness score — higher = richer source, preferred when collapsing.
 * A receipt (structured, full data) beats a bare SMS.
 */
function channelScore(channel: string): number {
  switch (channel) {
    case 'receipt':
      return 5
    case 'whatsapp':
      return 4
    case 'voice':
      return 3
    case 'sms':
      return 2
    case 'nl':
    case 'manual':
      return 1
    default:
      return 0
  }
}

/**
 * Count populated identifying fields on a txn (richer = more populated).
 */
function fieldCount(t: DedupableTxn): number {
  let n = 0
  if (t.counterparty && t.counterparty.trim() !== '') n++
  if (t.externalRef && t.externalRef.trim() !== '') n++
  if (t.id) n++
  return n
}

/**
 * Preference comparator for choosing which txn to KEEP within a duplicate
 * cluster.  Returns < 0 if `a` should be kept over `b` (a is "better").
 *
 * Priority order (deterministic):
 *   1. Has a usable external_ref (present > absent).
 *   2. Richer channel (receipt > whatsapp > voice > sms > nl/manual > other).
 *   3. More populated fields (counterparty, externalRef, id).
 *   4. Earliest occurredAt.
 *   5. Stable tiebreak by id (lexicographic).
 */
function compareKeep(a: DedupableTxn, b: DedupableTxn): number {
  const refA = normalizeExternalRef(a.externalRef) !== '' ? 1 : 0
  const refB = normalizeExternalRef(b.externalRef) !== '' ? 1 : 0
  if (refA !== refB) return refB - refA // prefer the one WITH a ref

  const chA = channelScore(a.channel)
  const chB = channelScore(b.channel)
  if (chA !== chB) return chB - chA // prefer richer channel

  const fA = fieldCount(a)
  const fB = fieldCount(b)
  if (fA !== fB) return fB - fA // prefer more fields

  const tA = Date.parse(a.occurredAt)
  const tB = Date.parse(b.occurredAt)
  if (!Number.isNaN(tA) && !Number.isNaN(tB) && tA !== tB) {
    return tA - tB // prefer earliest
  }

  return (a.id ?? '').localeCompare(b.id ?? '') // stable
}

/**
 * Collapse a batch of transactions, merging cross-source duplicates.
 *
 * Algorithm (single-pass clustering, deterministic in input order):
 *   1. Walk txns in input order.  For each txn, compare it (via areDuplicates)
 *      against the REPRESENTATIVE (first-seen member) of each existing cluster.
 *      - Matching against the representative — not "any member" — avoids
 *        transitive chaining (A~B, B~C, A≁C) that could over-merge.
 *   2. First match → join that cluster; otherwise → start a new cluster.
 *   3. Per cluster, KEEP the single richest member (compareKeep) and record the
 *      rest as duplicates against that final kept record — so the audit trail
 *      never references a record that was itself later dropped.
 *
 * A cluster's basis is 'external_ref' if any join was by external_ref, else
 * 'heuristic'.
 *
 * CONSERVATIVE: because areDuplicates requires an external_ref match OR positive
 * counterparty compatibility, txns with no counterparty and no ref are NEVER
 * merged here even when amount+minute coincide.
 */
export function dedupeTransactions(txns: DedupableTxn[]): DedupeResult {
  const clusters: Array<{ members: DedupableTxn[]; basis: DedupBasis }> = []

  for (const txn of txns) {
    let placed = false
    for (const cluster of clusters) {
      const rep = cluster.members[0]
      if (areDuplicates(txn, rep)) {
        cluster.members.push(txn)
        if (sameExternalRef(txn, rep)) cluster.basis = 'external_ref'
        placed = true
        break
      }
    }
    if (!placed) {
      // Seed a new cluster; basis reflects whether this txn even has a ref.
      const basis: DedupBasis =
        normalizeExternalRef(txn.externalRef) !== '' ? 'external_ref' : 'heuristic'
      clusters.push({ members: [txn], basis })
    }
  }

  const unique: DedupableTxn[] = []
  const duplicates: DuplicateRecord[] = []

  for (const cluster of clusters) {
    if (cluster.members.length === 1) {
      unique.push(cluster.members[0])
      continue
    }

    // Pick the richest member to keep.
    let kept = cluster.members[0]
    for (let i = 1; i < cluster.members.length; i++) {
      if (compareKeep(cluster.members[i], kept) < 0) kept = cluster.members[i]
    }
    unique.push(kept)

    for (const member of cluster.members) {
      if (member === kept) continue
      duplicates.push({ kept, dropped: member, basis: cluster.basis })
    }
  }

  return { unique, duplicates }
}
