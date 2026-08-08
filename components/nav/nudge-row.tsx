/**
 * NudgeRow — Figma: `NudgeRow` (COMPONENT_SET, 12 variants)
 *
 *   Kind  = budget_over | budget_projection | new_subscription | monthly_recap
 *         | debt_due | debt_overdue      (the 6 shipped nudge kinds)
 *   State = Unread | Read
 *
 * Per the Figma CSS: 12px padding, 12px gap, no fill and no border.
 *   Icon     36×36 circle, always plain `bg-elevated` — the glyph changes per
 *            kind but the badge is NOT tinted per kind. Colour is reserved for
 *            genuine status; a notification list of six tinted circles would
 *            make none of them mean anything.
 *   Content  4px gap: `Mobile/Label/Base` title (`text`) over a `Mobile/Caption`
 *            body (`text-muted`)
 *   Meta     6px gap column: `Mobile/Caption` timestamp (`text-faint`) over an
 *            8px unread dot
 *
 * `Kind` is not cosmetic — it must match the backend's nudge kind exactly, since
 * these rows render whatever the cron jobs produced.
 *
 * Copy contains NO currency symbol: amounts come from data, formatted by the
 * caller, so an NGN user never sees a stray "$".
 */
import * as React from "react"

import { cn } from "@/lib/utils"
import { Icon, type IconName } from "@/components/ui/icon"

export type NudgeKind =
  | "budget_over"
  | "budget_projection"
  | "new_subscription"
  | "monthly_recap"
  | "debt_due"
  | "debt_overdue"

export type NudgeRowProps = {
  kind: NudgeKind
  title: string
  body: string
  /** Relative, pre-formatted, e.g. "2h". */
  timestamp?: string
  unread?: boolean
  /** Overrides the kind's default glyph (the INSTANCE_SWAP equivalent). */
  icon?: IconName
  onClick?: () => void
  className?: string
}

/**
 * Default glyph per kind.
 *
 * All twelve Figma variants show `twotone/warning-2`, because the icon is an
 * INSTANCE_SWAP property there — the placeholder, not a per-kind decision. These
 * defaults pick the glyph that actually fits each kind (all drawn from the set
 * the file already uses elsewhere), and the `icon` prop overrides them, which is
 * the React equivalent of the swap.
 */
const KIND_ICON: Record<NudgeKind, IconName> = {
  budget_over: "warning-2",
  budget_projection: "chart",
  new_subscription: "wallet-3",
  monthly_recap: "document-text",
  debt_due: "calendar",
  debt_overdue: "warning-2",
}

function NudgeRow({
  kind,
  title,
  body,
  timestamp,
  unread = false,
  icon,
  onClick,
  className,
}: NudgeRowProps) {
  const Wrapper = onClick ? "button" : "div"

  return (
    <Wrapper
      data-slot="nudge-row"
      data-kind={kind}
      data-unread={unread || undefined}
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "flex w-full items-start gap-3 p-3 text-left",
        onClick && [
          "rounded-2xl transition-colors duration-(--duration-fast) ease-out",
          "hover:bg-bg-elevated",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        ],
        className,
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-bg-elevated text-text">
        <Icon name={icon ?? KIND_ICON[kind]} className="size-[1.125rem]" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span
          className={cn("text-label", unread ? "text-text" : "text-text-muted")}
        >
          {title}
        </span>
        <p className="text-caption text-text-muted">{body}</p>
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1.5">
        {timestamp && (
          <span className="text-caption text-text-faint">{timestamp}</span>
        )}
        {unread && (
          <>
            <span aria-hidden className="size-2 rounded-full bg-accent" />
            <span className="sr-only">Unread</span>
          </>
        )}
      </div>
    </Wrapper>
  )
}

export { NudgeRow }
