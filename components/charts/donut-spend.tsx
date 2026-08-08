/**
 * DonutSpend — Figma: `DonutSpend` (COMPONENT)
 *
 * Spend by category. Uses the 3-tone ranking rule: top category `accent`, second
 * Ink, everything else muted — so the chart answers "what dominated?" rather
 * than asking the user to match twenty hues to a legend. Categories are listed
 * directly beneath with their shares.
 */
import { cn } from "@/lib/utils"
import { chartTone, cssVar } from "@/lib/design/tokens"

export type DonutSlice = {
  label: string
  value: number
}

export type DonutSpendProps = {
  /** Any order — sorted by value internally, since rank drives the tone. */
  slices: readonly DonutSlice[]
  caption: string
  size?: number
  /** Show the ranked category list under the ring. */
  showLegend?: boolean
  className?: string
}

function DonutSpend({
  slices,
  caption,
  size = 160,
  showLegend = true,
  className,
}: DonutSpendProps) {
  const ranked = [...slices].sort((a, b) => b.value - a.value)
  const total = ranked.reduce((sum, slice) => sum + slice.value, 0)
  if (total <= 0) return null

  const stroke = size * 0.16
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius

  // Walk the ring, converting each share into a dash segment + offset.
  let offset = 0
  const segments = ranked.map((slice, index) => {
    const share = slice.value / total
    const length = share * circumference
    const segment = {
      label: slice.label,
      share,
      length,
      offset,
      tone: chartTone(index),
    }
    offset += length
    return segment
  })

  return (
    <figure
      data-slot="donut-spend"
      className={cn("flex flex-col items-center gap-3", className)}
    >
      <svg
        role="img"
        aria-label={caption}
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        // Start the ring at 12 o'clock rather than 3.
        className="-rotate-90"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={cssVar("bg-elevated")}
          strokeWidth={stroke}
        />
        {segments.map((segment) => (
          <circle
            key={segment.label}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={cssVar(segment.tone)}
            strokeWidth={stroke}
            strokeDasharray={`${segment.length} ${circumference - segment.length}`}
            strokeDashoffset={-segment.offset}
            strokeLinecap="butt"
          />
        ))}
      </svg>

      {showLegend && (
        <ul className="flex w-full flex-col gap-1.5">
          {segments.map((segment) => (
            <li
              key={segment.label}
              className="flex items-center gap-2 text-caption"
            >
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: cssVar(segment.tone) }}
              />
              <span className="min-w-0 flex-1 truncate text-text">
                {segment.label}
              </span>
              <span className="shrink-0 text-text-muted tabular-nums">
                {Math.round(segment.share * 100)}%
              </span>
            </li>
          ))}
        </ul>
      )}

      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  )
}

export { DonutSpend }
