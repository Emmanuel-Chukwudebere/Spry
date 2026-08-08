/**
 * UpgradePrompt — Figma: `UpgradePrompt` (COMPONENT)
 *
 * The inline nudge shown when a 402/429 comes back from the API. Binds directly
 * to that payload's `{ currentPlan, requiredPlan }`, so the copy always names
 * the tier the user actually needs rather than a generic "upgrade".
 */
import * as React from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"

export type UpgradePromptProps = {
  /** From the API's upgrade payload. */
  currentPlan: string
  requiredPlan: string
  title?: string
  onUpgrade?: () => void
  className?: string
}

function UpgradePrompt({
  currentPlan,
  requiredPlan,
  title = "Upgrade to unlock",
  onUpgrade,
  className,
}: UpgradePromptProps) {
  return (
    <div
      data-slot="upgrade-prompt"
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-border bg-bg-elevated p-3.5",
        className,
      )}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
        {/* bulk/lock, per the PaywallSheet + UpgradePrompt variants. */}
        <Icon name="lock" weight="bulk" className="size-4" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-label text-text">{title}</p>
        <p className="text-caption text-text-muted">
          {currentPlan} → {requiredPlan}
        </p>
      </div>

      <Button variant="primary" size="sm" onClick={onUpgrade} className="shrink-0">
        Upgrade
      </Button>
    </div>
  )
}

export { UpgradePrompt }
