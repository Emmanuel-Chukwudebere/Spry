/**
 * lib/billing/entitlements.ts — R-PRICE
 *
 * The SINGLE source of truth for what each plan tier is entitled to. Pure and
 * data-driven (country-agnostic): the shape below encodes the LOCKED 4-tier
 * ladder from PRD §12.1. No I/O, no DB, no `if (country===)` — adding a tier or
 * tweaking a limit is a data edit here, and every enforcement site reads from
 * this one table via `can()` / `limitFor()`.
 *
 * `null` on a numeric limit means UNLIMITED (do not count / never block).
 *
 * Legacy note: the DB `plan` enum still carries the old `'paid'` value (from the
 * original free/paid ladder). It is NOT one of the four current tiers — it maps
 * to `'plus'` (the entry paid tier) via `normalizePlan`. Never index ENTITLEMENTS
 * with a raw DB value; normalize first.
 */

export type Plan = 'free' | 'plus' | 'pro' | 'premium'

/** Feature flags gated by tier. */
export type Feature =
  | 'tax'
  | 'fx'
  | 'leakDetection'
  | 'projections'
  | 'bulkUpload'
  | 'export'
  | 'autoCapture'

/** Numeric-limit keys (null = unlimited). */
export type LimitKey =
  | 'aiParsesPerMonth'
  | 'chatPerDay'
  | 'historyDays'
  | 'maxBudgets'
  | 'maxGoals'
  | 'maxAccounts'

export interface Entitlement {
  aiParsesPerMonth: number | null
  chatPerDay: number | null
  historyDays: number | null
  maxBudgets: number | null
  maxGoals: number | null
  maxAccounts: number | null
  features: Record<Feature, boolean>
}

/**
 * Tiers in ascending order. Used to compute the LOWEST tier that grants a
 * feature (the "requiredPlan" in an upgrade prompt) and to compare limits.
 */
export const PLAN_ORDER: readonly Plan[] = ['free', 'plus', 'pro', 'premium']

/**
 * The LOCKED entitlement matrix (PRD §12.1 / §12.2). Exact numbers documented:
 *
 *   free    — the self-limiting freemium floor: 30 AI parses/mo, 5 chats/day,
 *             90-day history, 1 budget / 1 goal / 2 accounts, no paid features.
 *   plus    — ₦500/$2.99 "find & grow": generous AI (300/mo, 50 chats/day),
 *             unlimited history/budgets/goals/accounts + tax, leak detection,
 *             projections, export. (No FX, no bulk upload, no auto-capture.)
 *   pro     — ₦1,500/$5.99 "power for the self-employed": UNLIMITED AI + chat,
 *             adds FX intelligence + bulk receipt upload on top of Plus.
 *   premium — ₦3,000/$9.99 "max automation": everything on + auto-capture
 *             listener (the P3 paywall perk), highest/unlimited limits.
 */
export const ENTITLEMENTS: Record<Plan, Entitlement> = {
  free: {
    aiParsesPerMonth: 30,
    chatPerDay: 5,
    historyDays: 90,
    maxBudgets: 1,
    maxGoals: 1,
    maxAccounts: 2,
    features: {
      tax: false,
      fx: false,
      leakDetection: false,
      projections: false,
      bulkUpload: false,
      export: false,
      autoCapture: false,
    },
  },
  plus: {
    aiParsesPerMonth: 300,
    chatPerDay: 50,
    historyDays: null,
    maxBudgets: null,
    maxGoals: null,
    maxAccounts: null,
    features: {
      tax: true,
      fx: false,
      leakDetection: true,
      projections: true,
      bulkUpload: false,
      export: true,
      autoCapture: false,
    },
  },
  pro: {
    aiParsesPerMonth: null,
    chatPerDay: null,
    historyDays: null,
    maxBudgets: null,
    maxGoals: null,
    maxAccounts: null,
    features: {
      tax: true,
      fx: true,
      leakDetection: true,
      projections: true,
      bulkUpload: true,
      export: true,
      autoCapture: false,
    },
  },
  premium: {
    aiParsesPerMonth: null,
    chatPerDay: null,
    historyDays: null,
    maxBudgets: null,
    maxGoals: null,
    maxAccounts: null,
    features: {
      tax: true,
      fx: true,
      leakDetection: true,
      projections: true,
      bulkUpload: true,
      export: true,
      autoCapture: true,
    },
  },
}

/**
 * Coerce an arbitrary raw plan value (DB column, request param, undefined) into
 * a valid current-ladder Plan. Legacy `'paid'` → `'plus'`; anything unknown or
 * absent → `'free'` (fail closed to the least-privileged tier).
 */
export function normalizePlan(raw: string | null | undefined): Plan {
  if (raw === 'paid') return 'plus'
  if (raw === 'free' || raw === 'plus' || raw === 'pro' || raw === 'premium') {
    return raw
  }
  return 'free'
}

/** Whether `plan` is entitled to `feature`. */
export function can(plan: Plan, feature: Feature): boolean {
  return ENTITLEMENTS[plan].features[feature]
}

/** The numeric limit for `plan`/`key` (null = unlimited). */
export function limitFor(plan: Plan, key: LimitKey): number | null {
  return ENTITLEMENTS[plan][key]
}

/** The lowest tier (in PLAN_ORDER) that grants `feature`, or undefined if none. */
export function lowestPlanWithFeature(feature: Feature): Plan | undefined {
  return PLAN_ORDER.find((p) => ENTITLEMENTS[p].features[feature])
}

/**
 * The lowest tier that RAISES the numeric limit for `key` above `current`'s
 * limit (a finite limit is beaten by any strictly-higher finite limit or by
 * unlimited/null). Returns undefined if no higher tier exists (already best).
 */
export function lowestPlanRaisingLimit(
  current: Plan,
  key: LimitKey,
): Plan | undefined {
  const cur = limitFor(current, key)
  if (cur === null) return undefined // already unlimited
  return PLAN_ORDER.find((p) => {
    const l = limitFor(p, key)
    return l === null || l > cur
  })
}
