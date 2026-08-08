/**
 * Sparkline — Figma: `Sparkline` (COMPONENT)
 *
 * A bare trend line for inline use beside a number. Deliberately unlabelled and
 * unaxised — it conveys shape, not values, so the number it sits next to is what
 * a user actually reads. Marked as an image with a caption so it isn't silent.
 */
import { cn } from "@/lib/utils"
import { cssVar } from "@/lib/design/tokens"

export type SparklineProps = {
  values: readonly number[]
  /** Accessible summary, e.g. "Spending trending down over 7 days". */
  caption: string
  width?: number
  height?: number
  className?: string
}

function Sparkline({
  values,
  caption,
  width = 120,
  height = 40,
  className,
}: SparklineProps) {
  if (values.length < 2) return null

  const min = Math.min(...values)
  const max = Math.max(...values)
  // Guard a flat series: a zero range would divide by zero and NaN the path.
  const range = max - min || 1
  const step = width / (values.length - 1)
  const pad = 2

  const points = values.map((value, index) => {
    const x = index * step
    const y = height - pad - ((value - min) / range) * (height - pad * 2)
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })

  return (
    <svg
      data-slot="sparkline"
      role="img"
      aria-label={caption}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={cn("shrink-0 overflow-visible", className)}
    >
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke={cssVar("accent")}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export { Sparkline }
