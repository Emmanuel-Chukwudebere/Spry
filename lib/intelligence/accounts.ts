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
 * Lower-case, replace all non-alphanumeric characters with spaces, collapse
 * whitespace.  We replace (not remove) so that separators like "/" and ":"
 * become word boundaries — "FIP:MB:OPY/EMMANUEL" → "fip mb opy emmanuel".
 * Removing them would merge adjacent tokens into a single long token, breaking
 * the ≥2-token overlap check.
 */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Extract the trailing decimal digit sequence from an account reference.
 *
 * Banks mask accounts like "315XXXX491" or "...491" — the meaningful
 * identifier is the LAST RUN of digits (4 significant chars minimum).
 *
 * Examples:
 *   "3154061491"  → all digits "3154061491" → trailing segment "1491" (last 4)
 *   "...491"      → digits "491"            → null  (only 3 digits — insufficient)
 *   "XXXX491"     → digits "491"            → null  (only 3 digits — insufficient)
 *   "315XXXX491"  → last digit-run "491"    → null  (only 3 digits — insufficient)
 *
 * SAFETY: A 3-digit suffix like "491" is shared by ~1-in-1000 10-digit account
 * numbers — too common to be used alone as a match signal.  We require the last
 * run to have ≥ 4 digits before treating it as meaningful.  This means masked
 * refs that expose only 3 digits (e.g. "…491") return null and fall through to
 * name-matching instead.
 *
 * We extract ALL digit groups and use the LAST continuous digit block, then
 * return the last `n` characters of that block (default 4).
 *
 * Returns null if fewer than 4 digits found in the trailing segment.
 */
function trailingDigits(ref: string, n = 4): string | null {
  // Find the last contiguous run of digits
  const match = ref.match(/(\d+)\D*$/)
  if (!match) return null
  const lastRun = match[1]
  if (lastRun.length < 4) return null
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
 *    Both refs supply ≥ 4 trailing digits and those 4+ digits are equal → match.
 *    3-digit suffixes (e.g. "…491") are too common (~1-in-1000 collision rate) and
 *    are treated as insufficient on their own — return null for 3-digit-only refs.
 *
 * 2. OWNER-NAME MATCH (medium confidence):
 *    The normalised counterparty must share ≥ 2 meaningful tokens with a name
 *    variant in the registry (e.g. "EMMANUEL" AND "ONYINYECHI" must both appear).
 *    A single token — regardless of length — is NOT sufficient.
 *    Rationale: the code cannot tell a long first name from a surname; requiring
 *    2+ shared tokens is the safe minimum.  A missed self-transfer merely
 *    double-counts and is user-correctable; a false match silently hides income.
 *
 * Single-token variants (including long tokens like "ONYINYECHI") are NOT
 * sufficient for a name match. A match on "ADA", "KEN", or even "EMMANUEL" alone
 * would produce false positives — we reject all single-token matches.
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
    // Requires ≥ 2 meaningful tokens shared between the counterparty and a
    // name variant.  A lone single token — regardless of length — is NOT
    // sufficient because first names and surnames are interchangeable in
    // Nigerian naming conventions, and the code cannot tell them apart.
    if (counterparty) {
      const normCp = normalize(counterparty)
      const cpTokens = normCp.split(' ').filter((t) => t.length >= 3)

      // Build the set of all multi-token variants from this account's ownerNames,
      // then check how many of their tokens appear in the counterparty.
      for (const variant of acct.ownerNames) {
        const normVariant = normalize(variant)
        const variantTokens = normVariant.split(' ').filter((t) => t.length >= 3)

        // Single-token variants (regardless of length) are not safe to match alone.
        if (variantTokens.length < 2) continue

        // All tokens in the variant must be ≥ 3 chars (already filtered above).
        // Count how many variant tokens appear in the counterparty tokens.
        const sharedCount = variantTokens.filter((vt) => cpTokens.includes(vt)).length

        // Require ALL variant tokens to appear in the counterparty (i.e. the full
        // multi-token variant is present), AND there must be ≥ 2 shared tokens.
        if (sharedCount >= 2 && sharedCount === variantTokens.length) {
          return acct
        }
      }
    }
  }

  return null
}
