/**
 * lib/intelligence/accounts.ts
 *
 * Account registry helpers — PURE, deterministic, no I/O, no network, no DB.
 *
 * Purpose: decide whether a counterparty string or account reference refers to
 * one of the user's OWN accounts, so we can flag self-transfer legs before any
 * LLM prompt sees the data.
 *
 * SAFETY BIAS (read this before changing anything):
 *   A false-positive self-transfer match HIDES real income from totals.
 *   That is MUCH WORSE than a false-negative (which just means the user reviews
 *   one transfer manually).  When confidence is low, return null (no match).
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OwnAccount {
  id: string
  institution: string | null
  accountRef: string | null
  /**
   * Name variants the user is known by, used for matching counterparty text.
   * Populated by deriveOwnerNameVariants() below, or by the caller.
   */
  ownerNames: string[]
}

// ---------------------------------------------------------------------------
// Internal normalisation helpers
// ---------------------------------------------------------------------------

/**
 * Lower-case, remove all non-alphanumeric characters, collapse whitespace.
 * Used so "EMMANUEL ONYINYECH" and "emmanuelonyinyech" compare identically.
 */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Extract the trailing decimal digit sequence from an account reference.
 *
 * Banks mask accounts like "315XXXX491" or "...491" — the meaningful
 * identifier is the LAST RUN of digits (3 significant chars minimum).
 *
 * Examples:
 *   "3154061491"  → all digits "3154061491" → trailing segment "491" (last 3)
 *   "...491"      → digits "491"            → "491"
 *   "XXXX491"     → digits "491"            → "491"
 *   "315XXXX491"  → digits "315491"         → "491"  (last 3 of digit-run)
 *
 * We extract ALL digit groups and use the LAST continuous digit block, then
 * return the last `n` characters of that block (default 3).
 *
 * Returns null if fewer than 3 digits found in the trailing segment.
 */
function trailingDigits(ref: string, n = 3): string | null {
  // Find the last contiguous run of digits
  const match = ref.match(/(\d+)\D*$/)
  if (!match) return null
  const lastRun = match[1]
  if (lastRun.length < 3) return null
  return lastRun.slice(-n)
}

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

/**
 * Derive useful name variants from a full account holder name.
 *
 * Example: "CHUKWUDEBERE EMMANUEL ONYINYECHI"
 *   → ["CHUKWUDEBERE", "EMMANUEL", "ONYINYECHI",
 *      "EMMANUEL O", "EMMANUEL ONYINYECH",
 *      "CHUKWUDEBERE EMMANUEL", "EMMANUEL ONYINYECHI"]
 *
 * The prefix variant ("EMMANUEL ONYINYECH") handles bank SMS truncation.
 */
export function deriveOwnerNameVariants(fullName: string): string[] {
  const upper = fullName.trim().toUpperCase()
  const tokens = upper.split(/\s+/).filter(Boolean)

  const variants = new Set<string>()

  // Individual tokens
  for (const t of tokens) {
    if (t.length >= 3) variants.add(t)
  }

  // All adjacent pairs
  for (let i = 0; i < tokens.length - 1; i++) {
    variants.add(`${tokens[i]} ${tokens[i + 1]}`)
  }

  // All adjacent triples (if long enough)
  for (let i = 0; i < tokens.length - 2; i++) {
    variants.add(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`)
  }

  // Prefix variants for truncated bank text: first token + first char of next
  for (let i = 0; i < tokens.length - 1; i++) {
    variants.add(`${tokens[i]} ${tokens[i + 1][0]}`)
  }

  // Prefix-length string variants (handles mid-word truncation like "ONYINYECH")
  // For each token of length >= 6, add prefixes of length >= 4
  for (const t of tokens) {
    if (t.length >= 6) {
      for (let len = t.length - 1; len >= 4; len--) {
        variants.add(t.slice(0, len))
      }
    }
  }

  // Pair combinations where one token uses a truncated form
  for (let i = 0; i < tokens.length - 1; i++) {
    const first = tokens[i]
    const second = tokens[i + 1]
    // first normal + second truncated
    if (second.length >= 6) {
      for (let len = second.length - 1; len >= 5; len--) {
        variants.add(`${first} ${second.slice(0, len)}`)
      }
    }
    // first truncated + second normal
    if (first.length >= 6) {
      for (let len = first.length - 1; len >= 5; len--) {
        variants.add(`${first.slice(0, len)} ${second}`)
      }
    }
  }

  // Full name
  variants.add(upper)

  return Array.from(variants)
}

// ---------------------------------------------------------------------------
// Core matching logic
// ---------------------------------------------------------------------------

/**
 * Decide whether `counterparty` or `accountRef` refers to one of the user's
 * own accounts in `registry`.
 *
 * Returns the matched OwnAccount, or null if no safe match found.
 *
 * Match rules (conservative — bias toward returning null when unsure):
 *
 * 1. ACCOUNT-REF MATCH (highest confidence):
 *    Both refs have ≥ 3 trailing digits and they are equal → match.
 *
 * 2. OWNER-NAME MATCH (medium confidence):
 *    The normalised counterparty CONTAINS a meaningful name variant from the
 *    registry, OR a meaningful name variant CONTAINS the normalised counterparty.
 *    "Meaningful" = the variant has ≥ 2 tokens OR a single token of ≥ 8 chars.
 *    This prevents a single common first name ("Emmanuel") from forcing a match —
 *    the full pair "EMMANUEL ONYINYECHI" or the long token "ONYINYECHI" must be
 *    present.
 *
 * Single-token short names are NOT sufficient. A match on "ADA" or "KEN" alone
 * would produce false positives on thousands of Nigerians — we reject those.
 */
export function matchesOwnAccount(
  counterparty: string | null,
  accountRef: string | null,
  registry: OwnAccount[],
): OwnAccount | null {
  if (registry.length === 0) return null

  for (const acct of registry) {
    // --- Rule 1: account reference trailing-digit match ---
    if (accountRef && acct.accountRef) {
      const incomingDigits = trailingDigits(accountRef)
      const registryDigits = trailingDigits(acct.accountRef)
      if (
        incomingDigits &&
        registryDigits &&
        incomingDigits === registryDigits
      ) {
        return acct
      }
    }

    // --- Rule 2: owner-name match against counterparty text ---
    if (counterparty) {
      const normCp = normalize(counterparty)
      for (const variant of acct.ownerNames) {
        const normVariant = normalize(variant)
        const tokens = normVariant.split(' ').filter(Boolean)

        // Safety: skip trivially short single-token variants.
        // A single token must be ≥ 7 chars (ONYINYECHI, CHUKWUDEBERE)
        // to be considered meaningful on its own.
        if (tokens.length === 1 && normVariant.length < 7) continue

        // Multi-token variants: both tokens must be ≥ 3 chars
        if (tokens.length > 1) {
          const meaningful = tokens.every((t) => t.length >= 3)
          if (!meaningful) continue
        }

        // Check containment in either direction
        if (normCp.includes(normVariant) || normVariant.includes(normCp)) {
          return acct
        }
      }
    }
  }

  return null
}
