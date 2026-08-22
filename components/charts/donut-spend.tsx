/**
 * DonutSpend — Figma: `DonutSpend` (COMPONENT), as rebuilt on the Insights screen.
 *
 * ── COLOUR-CODED BY CATEGORY, rewritten 2026-08-17 ──
 * The previous version used the 3-tone ranking rule (`chartTone`): top slice `accent`, second
 * Ink, rest muted. Its own comment argued that "matching twenty hues to a legend" was worse
 * than ranking. The user overruled it — *"why don't we use colours? categories should be
 * colour coded"* — and the argument was wrong on its facts anyway: the palette is TEN hues,
 * and the ring carries a legend, so nobody is matching anything from memory.
 *
 * Ranking is still right for a TIME series (BarTrend, Sparkline), where the only fact colour
 * can carry is which bar is "now". The rule: **colour encodes IDENTITY when the series are
 * different things, RANK when they are the same thing at different times.**
 *
 * Hues come from `resolveRingHues`, which keeps each category's real colour unless it would
 * clash with an adjacent slice — see that file for why the map alone cannot do this.
 *
 * ── GEOMETRY MATCHES THE FIGMA RING ──
 *   stroke        16% of the diameter, as in Figma
 *   round caps    a category is a discrete thing; a butt cap makes two slices look welded
 *   real gaps     one stroke-width of space, so the caps read as separate marks rather than
 *                 a continuous band that happens to change colour
 *
 * The gap is subtracted from each arc rather than added between them, so the shares stay
 * proportional — a chart that distorts its own values to make room for styling is worse than
 * one with no gaps at all.
 */
import { cn } from "@/lib/utils"
import { catVar, cssVar } from "@/lib/design/tokens"
import { resolveRingHues, type RingSeries } from "@/lib/categories/chart-hues"

export type DonutSlice = RingSeries

export type DonutSpendProps = {
  /** Any order — sorted by value internally, because the ring is read largest-first. */
  slices: readonly DonutSlice[]
  caption: string
  size?: number
  /** Show the ranked category list under the ring. */
  showLegend?: boolean
  /** Pre-formatted centre figure, e.g. "₦186,400". Omit for a bare ring. */
  total?: React.ReactNode
  className?: string
}

function DonutSpend({
  slices,
  caption,
  size = 196,
  showLegend = true,
  total,
  className,
}: DonutSpendProps) {
  /* Zero-value categories keep their legend row (the honest treatment — "nothing here" is a
     fact) but get NO arc: a 0% arc would still occupy angle and misstate the split. */
  const ranked = [...slices].sort((a, b) => b.value - a.value)
  const drawn = ranked.filter((s) => s.value > 0)
  const sum = drawn.reduce((acc, s) => acc + s.value, 0)
  if (sum <= 0) return null

  const resolved = resolveRingHues(ranked)
  const resolvedDrawn = resolved.filter((s) => s.value > 0)

  const stroke = size * 0.16
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  /* One stroke-width of gap, but never more than a third of the smallest arc — otherwise a
     small category disappears into its own padding. */
  const smallest = Math.min(...resolvedDrawn.map((s) => (s.value / sum) * circumference))
  const gap = Math.min(stroke, smallest / 3)

  /* Offsets are a prefix sum over the shares, computed as one — not accumulated into a mutable
     cursor inside the map. A `let` reassigned from a callback that runs during render is exactly
     what the React Compiler refuses to compile, and the prefix-sum form says the same thing without
     the mutation. The arrays here are at most a handful of slices, so the quadratic read costs
     nothing measurable. */
  const shares = resolvedDrawn.map((s) => s.value / sum)
  const segments = resolvedDrawn.map((slice, i) => {
    const share = shares[i]
    const full = share * circumference
    const precedingShare = shares.slice(0, i).reduce((total, s) => total + s, 0)
    return {
      ...slice,
      share,
      length: Math.max(0.5, full - gap),
      offset: precedingShare * circumference,
    }
  })

  return (
    <figure
      data-slot="donut-spend"
      className={cn("flex flex-col items-center gap-4", className)}
    >
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          role="img"
          aria-label={caption}
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          /* Start at 12 o'clock rather than 3. */
          className="-rotate-90"
        >
          {/* The track is the shape of the FILLED state, so nothing moves when the first
              transaction lands — the same argument as the empty-state ring. `border`, not
              `bg-elevated`: at 1.03:1 the latter is invisible rather than quiet. */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={cssVar("border")}
            strokeWidth={stroke}
          />
          {segments.map((segment) => (
            <circle
              key={segment.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              /* A null hue is the uncategorised remainder — a neutral arc, never a borrowed
                 colour. See the note on ResolvedSeries.hue. */
              stroke={segment.hue ? catVar(segment.hue) : cssVar("text-faint")}
              strokeWidth={stroke}
              strokeDasharray={`${segment.length} ${circumference - segment.length}`}
              strokeDashoffset={-segment.offset}
              strokeLinecap="round"
            />
          ))}
        </svg>
        {total && (
          /* Centred by layout, never by a hardcoded offset. The Figma version shipped with
             `x: 2` — correct for one figure width and 23px off-axis after the type shrank. */
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-0.5">
              <span className="text-overline text-text-muted">SPENT</span>
              <span className="text-amount-lg text-text">{total}</span>
            </div>
          </div>
        )}
      </div>

      {showLegend && (
        <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-2">
          {resolved.map((slice) => (
            <li
              key={slice.label}
              className="flex items-center gap-2 text-label-sm"
              /* Surfaced, not hidden: when a hue was moved for this chart the legend swatch
                 is the only thing tying it back to the name, so it is worth being able to
                 assert on in a test or spot in the DOM. */
              data-hue={slice.hue ?? "none"}
              data-reassigned={slice.reassigned || undefined}
            >
              {(() => {
                const paint = slice.hue ? catVar(slice.hue) : cssVar("text-faint")
                return (
                  <span
                    aria-hidden
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      /* A zero category reads as an OUTLINE, not a filled dot — the mark has
                         to agree with the ring, and there is no arc for it. */
                      slice.value === 0 && "border-2 bg-transparent",
                    )}
                    style={
                      slice.value === 0 ? { borderColor: paint } : { backgroundColor: paint }
                    }
                  />
                )
              })()}
              <span className="min-w-0 flex-1 truncate text-text">{slice.label}</span>
              <span className="shrink-0 text-text-muted tabular-nums">
                {slice.value === 0 ? "—" : `${Math.round((slice.value / sum) * 100)}%`}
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
