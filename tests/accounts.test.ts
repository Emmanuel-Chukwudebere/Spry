/**
 * tests/accounts.test.ts
 *
 * Unit tests for lib/intelligence/accounts.ts
 *
 * Test matrix:
 * - matchesOwnAccount: positive matches (name, ref, truncated name)
 * - matchesOwnAccount: negative matches (external party, null inputs, short tokens)
 * - deriveOwnerNameVariants: produces expected variants
 */

import { describe, it, expect } from 'vitest'
import {
  matchesOwnAccount,
  deriveOwnerNameVariants,
  type OwnAccount,
} from '@/lib/intelligence/accounts'

// ---------------------------------------------------------------------------
// Fixtures — mirror the real user data from the validated SMS samples
// ---------------------------------------------------------------------------

/**
 * First Bank account: 3154061491
 * Masked in SMS as: "315XXXX491"
 */
const FIRSTBANK_ACCOUNT: OwnAccount = {
  id: 'acct-firstbank-001',
  institution: 'First Bank',
  accountRef: '3154061491',
  ownerNames: deriveOwnerNameVariants('CHUKWUDEBERE EMMANUEL ONYINYECHI'),
}

/**
 * Opay account for the same user
 */
const OPAY_ACCOUNT: OwnAccount = {
  id: 'acct-opay-001',
  institution: 'Opay',
  accountRef: null,
  ownerNames: deriveOwnerNameVariants('CHUKWUDEBERE EMMANUEL ONYINYECHI'),
}

const REGISTRY: OwnAccount[] = [FIRSTBANK_ACCOUNT, OPAY_ACCOUNT]

// ---------------------------------------------------------------------------
// deriveOwnerNameVariants
// ---------------------------------------------------------------------------

describe('deriveOwnerNameVariants', () => {
  const variants = deriveOwnerNameVariants('CHUKWUDEBERE EMMANUEL ONYINYECHI')

  it('includes individual meaningful tokens', () => {
    expect(variants).toContain('CHUKWUDEBERE')
    expect(variants).toContain('EMMANUEL')
    expect(variants).toContain('ONYINYECHI')
  })

  it('includes adjacent pair "EMMANUEL ONYINYECHI"', () => {
    expect(variants).toContain('EMMANUEL ONYINYECHI')
  })

  it('includes prefix-initial pair "EMMANUEL O"', () => {
    expect(variants).toContain('EMMANUEL O')
  })

  it('includes truncated prefix "EMMANUEL ONYINYECH" (bank SMS truncation)', () => {
    // Bank SMS shows "EMMANUEL ONYINYECH" — must be in variants
    const found = variants.some(
      (v) => v === 'EMMANUEL ONYINYECH' || 'EMMANUEL ONYINYECHI'.startsWith(v) && v.length >= 15,
    )
    expect(variants).toContain('EMMANUEL ONYINYECH')
  })

  it('includes full name', () => {
    expect(variants).toContain('CHUKWUDEBERE EMMANUEL ONYINYECHI')
  })

  it('produces at least 8 variants', () => {
    expect(variants.length).toBeGreaterThanOrEqual(8)
  })
})

// ---------------------------------------------------------------------------
// matchesOwnAccount — positive cases
// ---------------------------------------------------------------------------

describe('matchesOwnAccount — positive matches', () => {
  it('matches truncated bank counterparty "EMMANUEL ONYINYECH" to user account', () => {
    // Real SMS text: FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O
    const result = matchesOwnAccount(
      'FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O',
      null,
      REGISTRY,
    )
    expect(result).not.toBeNull()
    expect(result?.id).toBe('acct-firstbank-001')
  })

  it('matches full name counterparty to user account', () => {
    const result = matchesOwnAccount(
      'CHUKWUDEBERE EMMANUEL ONYINYECHI',
      null,
      REGISTRY,
    )
    expect(result).not.toBeNull()
  })

  it('matches "EMMANUEL ONYINYECHI" to user account', () => {
    const result = matchesOwnAccount('EMMANUEL ONYINYECHI', null, REGISTRY)
    expect(result).not.toBeNull()
  })

  it('does NOT match "…491" alone (only 3 trailing digits — insufficient)', () => {
    // 3-digit suffix matches ~1-in-1000 accounts — too ambiguous to use alone.
    // A masked ref like "...491" must NOT auto-classify as self-transfer.
    const result = matchesOwnAccount(null, '...491', REGISTRY)
    expect(result).toBeNull()
  })

  it('does NOT match "315XXXX491" alone (last digit run is "491", only 3 digits)', () => {
    // The last contiguous digit block in "315XXXX491" is "491" (3 digits — XXXX breaks it).
    // This is insufficient for a digit match on its own.
    const result = matchesOwnAccount(null, '315XXXX491', REGISTRY)
    expect(result).toBeNull()
  })

  it('matches trailing digits: full account number "3154061491" (10 digits → last 4 = "1491")', () => {
    const result = matchesOwnAccount(null, '3154061491', REGISTRY)
    expect(result).not.toBeNull()
  })

  it('matches CEVA SMS format "CEVA:TRF/ /CHUKWUDEBERE EMMANUEL ONYINYE"', () => {
    // Real CEVA SMS: credit from self (self-sent from another bank)
    const result = matchesOwnAccount(
      'CEVA:TRF/ /CHUKWUDEBERE EMMANUEL ONYINYE',
      null,
      REGISTRY,
    )
    expect(result).not.toBeNull()
  })
})

// ---------------------------------------------------------------------------
// matchesOwnAccount — negative cases (must NOT match)
// ---------------------------------------------------------------------------

describe('matchesOwnAccount — negative matches (external parties)', () => {
  it('does NOT match random third party "MAMA NGOZI"', () => {
    const result = matchesOwnAccount('MAMA NGOZI', null, REGISTRY)
    expect(result).toBeNull()
  })

  it('does NOT match "CPWInward:100004260702102620164199087292" (bank code)', () => {
    const result = matchesOwnAccount(
      'CPWInward:100004260702102620164199087292',
      null,
      REGISTRY,
    )
    expect(result).toBeNull()
  })

  it('does NOT match null counterparty with null accountRef', () => {
    const result = matchesOwnAccount(null, null, REGISTRY)
    expect(result).toBeNull()
  })

  it('does NOT match with empty registry', () => {
    const result = matchesOwnAccount('EMMANUEL ONYINYECHI', null, [])
    expect(result).toBeNull()
  })

  it('does NOT match on a single short common token "ADA"', () => {
    const adaAccount: OwnAccount = {
      id: 'acct-ada-001',
      institution: 'Kuda',
      accountRef: null,
      ownerNames: ['ADA'],
    }
    const result = matchesOwnAccount('ADA TRANSFERS LTD', null, [adaAccount])
    expect(result).toBeNull()
  })

  it('does NOT match single token "KEN" — too short and common', () => {
    const kenAccount: OwnAccount = {
      id: 'acct-ken',
      institution: 'GTB',
      accountRef: null,
      ownerNames: ['KEN'],
    }
    const result = matchesOwnAccount('BANK OF KENYA', null, [kenAccount])
    expect(result).toBeNull()
  })

  it('does NOT match "ECART INTERNET SERVI" (Citi fixture external merchant)', () => {
    const result = matchesOwnAccount('NEFT/CITI/ECART INTERNET SERVI', null, REGISTRY)
    expect(result).toBeNull()
  })

  it('does NOT match on unrelated account ref digits', () => {
    // Registry has ref ending in "1491"; incoming ends in "9999"
    const result = matchesOwnAccount(null, 'XXXX9999', REGISTRY)
    expect(result).toBeNull()
  })

  it('near-miss: "EMMANUEL ADEWALE" does NOT match owner "CHUKWUDEBERE EMMANUEL ONYINYECHI"', () => {
    // CRITICAL #1 scenario: two parties share first name "EMMANUEL" but are different people.
    // Only 1 token ("emmanuel") overlaps — the second token ("adewale" vs "onyinyechi") differs.
    // Requires ≥2 shared tokens → must return null (NOT a self-transfer match).
    const result = matchesOwnAccount('EMMANUEL ADEWALE', null, REGISTRY)
    expect(result).toBeNull()
  })

  it('genuine: "EMMANUEL ONYINYECHI" DOES match owner "CHUKWUDEBERE EMMANUEL ONYINYECHI"', () => {
    // 2 shared tokens ("emmanuel", "onyinyechi") → safe to match.
    const result = matchesOwnAccount('EMMANUEL ONYINYECHI', null, REGISTRY)
    expect(result).not.toBeNull()
  })

  it('trailing-digit collision proof: "0000000491" does NOT match registry ref "3154061491"', () => {
    // CRITICAL #3 scenario: different accounts sharing last 3 digits.
    // "0000000491" → last 4 = "0491"; "3154061491" → last 4 = "1491". Different → null.
    const result = matchesOwnAccount(null, '0000000491', REGISTRY)
    expect(result).toBeNull()
  })

  it('conservative: single token "ADE"/"OBI"/"EME" does NOT match', () => {
    const shortAccount: OwnAccount = {
      id: 'acct-short',
      institution: 'Zenith',
      accountRef: null,
      ownerNames: ['ADE', 'OBI', 'EME'],
    }
    // Single-token variants — all rejected regardless of length.
    expect(matchesOwnAccount('ADE MERCHANT CO', null, [shortAccount])).toBeNull()
    expect(matchesOwnAccount('OBI STORAGE LTD', null, [shortAccount])).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// accountRef edge cases
// ---------------------------------------------------------------------------

describe('matchesOwnAccount — accountRef digit matching edge cases', () => {
  // Registry with a fully-masked account (only 3-digit suffix known).
  // With ≥4 digit requirement, "...491" exposes insufficient digits — no digit match.
  const registryWithMasked: OwnAccount[] = [
    {
      id: 'acct-masked',
      institution: 'Access',
      accountRef: '...491',
      ownerNames: [],
    },
  ]

  it('masked "...491" registry ref (3 digits) does NOT match full incoming "3154061491"', () => {
    // registryDigits = trailingDigits("...491") = null (only 3 digits < 4 threshold).
    // Digit match skipped entirely → null (no name variants either).
    const result = matchesOwnAccount(null, '3154061491', registryWithMasked)
    expect(result).toBeNull()
  })

  it('masked "...491" registry ref does NOT match incoming "XXXX491" (both only 3 digits)', () => {
    const result = matchesOwnAccount(null, 'XXXX491', registryWithMasked)
    expect(result).toBeNull()
  })

  it('registry with full 10-digit ref matches incoming full ref (4 shared trailing digits)', () => {
    // Both sides have ≥4 digits; last 4 of "3154061491" = "1491" on both sides → match.
    const fullRefRegistry: OwnAccount[] = [
      { id: 'acct-full', institution: 'First Bank', accountRef: '3154061491', ownerNames: [] },
    ]
    const result = matchesOwnAccount(null, '3154061491', fullRefRegistry)
    expect(result).not.toBeNull()
  })

  it('trailing-digit collision: "0000000491" does NOT match "3154061491" (last 4 differ)', () => {
    // "0000000491" → last 4 = "0491"; "3154061491" → last 4 = "1491".  Different → null.
    const fullRefRegistry: OwnAccount[] = [
      { id: 'acct-full', institution: 'First Bank', accountRef: '3154061491', ownerNames: [] },
    ]
    const result = matchesOwnAccount(null, '0000000491', fullRefRegistry)
    expect(result).toBeNull()
  })

  it('ref with fewer than 4 digit chars does NOT trigger digit match', () => {
    const sparseRef: OwnAccount[] = [
      { id: 'acct-sparse', institution: 'GTB', accountRef: '123', ownerNames: [] },
    ]
    const result = matchesOwnAccount(null, '123', sparseRef)
    expect(result).toBeNull()
  })
})
