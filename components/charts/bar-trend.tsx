/**
 * BarTrend — Figma: `BarTrend` (COMPONENT)
 *
 * Spend over time. Follows the DS's 3-tone ranking rule: the highlighted period
 * is `accent` blue, and everything else is muted. Not a multicolour palette —
 * colour encodes rank only, and every bar is labelled directly rather than
 * through a legend the eye has to shuttle back to.
 */
import { cn } from "@/lib/utils"
import { cssVar } from "@/lib/design/tokens"

export type BarDatum = {
  /** Axis label, e.g. "Mon" or "Wk 3". */
  label: string
  value: number
  /** Marks the current / focal period. */
  highlighted?: boolean
}

export type BarTrendProps = {
  data: readonly BarDatum[]
  /** Accessible summary — a chart is meaningless to a screen reader without it. */
  caption: string
  className?: string
}

function BarTrend({ data, caption, className }: BarTrendProps) {
  const max = Math.max(...data.map((d) => d.value), 1)

  return (
    <figure
      data-slot="bar-trend"
      className={cn("flex flex-col gap-2", className)}
    >
      <div role="img" aria-label={caption} className="flex h-32 items-end gap-2">
        {data.map((datum) => (
          <div
            key={datum.label}
            // `h-full` + `justify-end` so each column is a full-height flex
            // context — a percentage height needs a definite parent to resolve
            // against, and `items-end` on the row alone doesn't give it one.
            className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5"
          >
            <span
              className="w-full shrink-0 rounded-t-md transition-[height]"
              style={{
                height: `${Math.max((datum.value / max) * 100, 2)}%`,
                backgroundColor: datum.highlighted
                  ? cssVar("accent")
                  : cssVar("surface-3"),
              }}
            />
            <span
              className={cn(
                "shrink-0 truncate text-center text-caption",
                datum.highlighted ? "text-text" : "text-text-faint",
              )}
            >
              {datum.label}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  )
}

export { BarTrend }
