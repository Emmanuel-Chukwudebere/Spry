/**
 * TopBar — Figma: `TopBar` (COMPONENT_SET, 2 variants)
 *
 *   HasText2 = true | false
 *
 * Per the Figma CSS the axis is a SUPPORTING-TEXT toggle, not a back toggle, and
 * the two variants are structurally different:
 *
 *   HasText2=true   360×66, 8px padding, 8px gap. A `Text` block (4px gap) with
 *                   a `Mobile/Heading/H3` title over a `Mobile/Body/Base`
 *                   supporting line, then a Ghost/Medium trailing IconButton.
 *                   NO back button — this is a root screen header.
 *   HasText2=false  360×56. Ghost/Medium back IconButton (arrow-left), a
 *                   single flex-1 H3 title, then the trailing IconButton.
 *
 * So `supportingText` and `onBack` are mutually exclusive in the design: a root
 * screen explains itself with a second line; a pushed screen gets a way back.
 * Passing both is accepted but the back button wins, matching HasText2=false.
 *
 * Fill is `bg` (opaque) — the translucent treatment belongs to BottomNav.
 */
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { IconButton } from "@/components/ui/icon-button"

export type TopBarProps = {
  title: string
  /** Second line under the title. Ignored when `onBack` is set. */
  supportingText?: string
  onBack?: () => void
  /** Trailing controls. Defaults to a `more` IconButton when `onMore` is given. */
  actions?: React.ReactNode
  onMore?: () => void
  className?: string
}

function TopBar({
  title,
  supportingText,
  onBack,
  actions,
  onMore,
  className,
}: TopBarProps) {
  return (
    <header
      data-slot="top-bar"
      className={cn(
        "flex items-center gap-2 bg-bg p-2 pt-[max(0.5rem,env(safe-area-inset-top))]",
        className,
      )}
    >
      {onBack && (
        <IconButton variant="ghost" size="md" label="Go back" onClick={onBack}>
          <Icon name="arrow-left" className="size-5" />
        </IconButton>
      )}

      {supportingText && !onBack ? (
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="truncate text-h3 text-text">{title}</h1>
          <p className="truncate text-body text-text-muted">{supportingText}</p>
        </div>
      ) : (
        <h1 className="min-w-0 flex-1 truncate text-h3 text-text">{title}</h1>
      )}

      {actions ??
        (onMore && (
          <IconButton
            variant="ghost"
            size="md"
            label="More options"
            onClick={onMore}
          >
            <Icon name="more" className="size-5" />
          </IconButton>
        ))}
    </header>
  )
}

export { TopBar }
