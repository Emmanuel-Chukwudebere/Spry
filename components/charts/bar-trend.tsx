/**
 * BarTrend — Figma: `BarTrend` (COMPONENT)
 *
 * Per the Figma CSS: 300×180, 16px padding, 12px gap, bars bottom-aligned. Each
 * bar is a `Fill` frame at radius 6 over a `Mobile/Caption` label.
 *
 * ── THE 3-TONE RANKING RULE (read straight off the Figma fills) ───────────────
 *   Jul (current, tallest)  fill `accent`      label `text`
 *   Jun (second-ranked)     fill `primary`     label `text-muted`
 *   everything else         fill `text-faint`  label `text-muted`
 *
 * Colour encodes RANK, nothing else — it is not a palette. With one blue, one
 * ink and one grey, the eye finds "what mattered" instantly instead of matching
 * a dozen hues to a legend. The active label also darkens, so the highlight
 * survives greyscale.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Bars are labelled directly; there is no legend by design.
 */
import { cn } from "@/lib/utils"
import { chartTone, cssVar, type ChartTone } from "@/lib/design/tokens"

export type BarDatum = {
  /** Axis label, e.g. "Jul". */
  label: string
  value: number
  /** Marks the current / focal period — takes the accent fill. */
  highlighted?: boolean
}

export type BarTrendProps = {
  data: readonly BarDatum[]
  /** Accessible summary — a chart is meaningless to a screen reader without it. */
  caption: string
  className?: string
}

/**
 * Assign each bar a tone by RANK, not by index: the highlighted bar is always
 * accent, the largest remaining bar is Ink, and the rest are muted.
 */
function tones(data: readonly BarDatum[]): ChartTone[] {
  const ranked = data
    .map((d, i) => ({ i, value: d.value, highlighted: d.highlighted }))
    .filter((d) => !d.highlighted)
    .sort((a, b) => b.value - a.value)

  const byIndex = new Map<number, ChartTone>()
  ranked.forEach((d, rank) => {
    // rank 0 among non-highlighted bars → `primary`; the rest → `text-faint`.
    byIndex.set(d.i, chartTone(rank + 1))
  })

  return data.map((d, i) =>
    d.highlighted ? chartTone(0) : (byIndex.get(i) ?? chartTone(2)),
  )
}

function BarTrend({ data, caption, className }: BarTrendProps) {
  const max = Math.max(...data.map((d) => d.value), 1)
  const tone = tones(data)

  return (
    <figure
      data-slot="bar-trend"
      className={cn("flex flex-col gap-2", className)}
    >
      <div role="img" aria-label={caption} className="flex h-32 items-end gap-3">
        {data.map((datum, index) => (
          <div
            key={datum.label}
            // `h-full` + `justify-end`: a percentage height needs a definite
            // parent to resolve against, which `items-end` alone doesn't give.
            className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5"
          >
            <span
              className="w-full shrink-0 rounded-t-md"
              style={{
                height: `${Math.max((datum.value / max) * 100, 2)}%`,
                backgroundColor: cssVar(tone[index]),
              }}
            />
            <span
              className={cn(
                "shrink-0 truncate text-center text-caption",
                datum.highlighted ? "text-text" : "text-text-muted",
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
