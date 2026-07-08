/**
 * lib/billing/gate.ts — R-PRICE
 *
 * Feature-gate helper. Given a user's plan and a feature flag, either allows the
 * action or returns a structured "upgrade required" descriptor naming the LOWEST
 * tier that grants the feature. Routes turn `!ok` into the PRD §12.1 402 payload
 * `{ error:'upgrade_required', feature, currentPlan, requiredPlan }` so the UI
 * can render the right upgrade point (NOT a generic 403).
 *
 * Pure — reads only the entitlement matrix. Reading the user's plan from the
 * profile (RLS client) is the caller's job.
 */

import {
  can,
  lowestPlanWithFeature,
  type Feature,
  type Plan,
} from './entitlements'

export interface UpgradeInfo {
  feature: Feature
  currentPlan: Plan
  /** Lowest tier that grants the feature (undefined only if no tier ever does). */
  requiredPlan: Plan | undefined
}

export type GateResult =
  | { ok: true }
  | { ok: false; upgrade: UpgradeInfo }

/**
 * Allow the action if `plan` is entitled to `feature`; otherwise return the
 * upgrade descriptor with the lowest tier that unlocks it.
 */
export function requireFeature(plan: Plan, feature: Feature): GateResult {
  if (can(plan, feature)) return { ok: true }
  return {
    ok: false,
    upgrade: {
      feature,
      currentPlan: plan,
      requiredPlan: lowestPlanWithFeature(feature),
    },
  }
}
