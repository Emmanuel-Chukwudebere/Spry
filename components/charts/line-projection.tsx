/**
 * LineProjection — Figma: `LineProjection` (COMPONENT)
 *
 * Month-to-date actuals continuing into a projected tail. The projection is
 * DASHED and labelled, because presenting a forecast in the same weight as
 * recorded fact is the one thing this chart must never do.
 */
import { cn } from "@/lib/utils"
import { cssVar } from "@/lib/design/tokens"

export type LineProjectionProps = {
  /** Recorded values, oldest first. */
  actual: readonly number[]
  /** Forecast tail. Drawn dashed, continuing from the last actual point. */
  projected: readonly number[]
  caption: string
  width?: number
  height?: number
  className?: string
}

function LineProjection({
  actual,
  projected,
  caption,
  width = 300,
  height = 160,
  className,
}: LineProjectionProps) {
  const all = [...actual, ...projected]
  if (all.length < 2) return null

  const min = Math.min(...all, 0)
  const max = Math.max(...all)
  const range = max - min || 1
  const pad = 8
  const step = (width - pad * 2) / (all.length - 1)

  const point = (value: number, index: number) => {
    const x = pad + index * step
    const y = height - pad - ((value - min) / range) * (height - pad * 2)
    return `${x.toFixed(2)},${y.toFixed(2)}`
  }

  const actualPoints = actual.map(point)
  // The projected line starts at the last actual point so the two connect
  // rather than leaving a visual gap the eye reads as missing data.
  const projectedPoints = projected.map((value, index) =>
    point(value, actual.length + index),
  )
  const bridge =
    actual.length > 0 && projected.length > 0
      ? [actualPoints[actualPoints.length - 1], ...projectedPoints]
      : projectedPoints

  return (
    <figure
      data-slot="line-projection"
      className={cn("flex flex-col gap-2", className)}
    >
      <svg
        role="img"
        aria-label={caption}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
      >
        {/* Baseline, so a rising line reads as rising from something. */}
        <line
          x1={pad}
          y1={height - pad}
          x2={width - pad}
          y2={height - pad}
          stroke={cssVar("border")}
          strokeWidth={1}
        />
        <polyline
          points={actualPoints.join(" ")}
          fill="none"
          stroke={cssVar("accent")}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {bridge.length > 1 && (
          <polyline
            points={bridge.join(" ")}
            fill="none"
            stroke={cssVar("text-faint")}
            strokeWidth={2}
            strokeDasharray="5 4"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Legend is two words, so it costs nothing and prevents the forecast
          being mistaken for recorded spend. */}
      <div className="flex items-center gap-4 text-caption text-text-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-0.5 w-4 rounded-full bg-accent" />
          Actual
        </span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-0.5 w-4 rounded-full bg-text-faint opacity-70"
          />
          Projected
        </span>
      </div>

      <figcaption className="sr-only">{caption}</figcaption>
    </figure>
  )
}

export { LineProjection }
