/**
 * NudgeRow — Figma: `NudgeRow` (COMPONENT_SET, 12 variants)
 *
 *   Kind  = budget_over | budget_projection | new_subscription | monthly_recap
 *         | debt_due | debt_overdue      (the 6 shipped nudge kinds)
 *   State = Unread | Read
 *
 * `Kind` is not cosmetic — it must match the backend's nudge kind exactly, since
 * these rows render whatever the cron jobs produced.
 *
 * Copy contains NO currency symbol: amounts come from data, formatted by the
 * caller, so a NGN user never sees a stray "$".
 */
import * as React from "react"
import {
  BellRing,
  CalendarClock,
  FileText,
  Repeat,
  TrendingUp,
  TriangleAlert,
} from "lucide-react"

import { cn } from "@/lib/utils"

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
  onClick?: () => void
  className?: string
}

/**
 * Icon + tint per kind. Overdue and over-budget get the danger/warning scales;
 * the rest stay neutral, so alarm is reserved for things that are actually wrong.
 */
const KIND: Record<
  NudgeKind,
  { icon: React.ReactNode; tint: string }
> = {
  budget_over: {
    icon: <TriangleAlert />,
    tint: "bg-danger-surface text-danger-text",
  },
  budget_projection: {
    icon: <TrendingUp />,
    tint: "bg-warning-surface text-warning-text",
  },
  new_subscription: {
    icon: <Repeat />,
    tint: "bg-info-surface text-info-text",
  },
  monthly_recap: {
    icon: <FileText />,
    tint: "bg-bg-elevated text-text-muted",
  },
  debt_due: {
    icon: <CalendarClock />,
    tint: "bg-info-surface text-info-text",
  },
  debt_overdue: {
    icon: <BellRing />,
    tint: "bg-danger-surface text-danger-text",
  },
}

function NudgeRow({
  kind,
  title,
  body,
  timestamp,
  unread = false,
  onClick,
  className,
}: NudgeRowProps) {
  const meta = KIND[kind]
  const Wrapper = onClick ? "button" : "div"

  return (
    <Wrapper
      data-slot="nudge-row"
      data-kind={kind}
      data-unread={unread || undefined}
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={cn(
        "flex w-full items-start gap-3 rounded-2xl p-3 text-left",
        onClick &&
          "transition-colors hover:bg-bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4",
          meta.tint,
        )}
      >
        {meta.icon}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 text-label",
              unread ? "text-text" : "text-text-muted",
            )}
          >
            {title}
          </span>
          {timestamp && (
            <span className="shrink-0 text-caption text-text-faint">
              {timestamp}
            </span>
          )}
          {unread && (
            <>
              <span
                aria-hidden
                className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
              />
              <span className="sr-only">Unread</span>
            </>
          )}
        </div>
        <p className="text-body-sm text-text-muted">{body}</p>
      </div>
    </Wrapper>
  )
}

export { NudgeRow }
