/**
 * lib/categories/chart-hues.ts — resolve a chart's series colours.
 *
 * ── THE PROBLEM THIS EXISTS TO SOLVE ──
 * Two demands on category colour cannot both be met by a static map:
 *
 *   IDENTITY   Transport is teal on Home, on Money, and in the Insights ring. That is the
 *              whole point of colour-coding categories — a hue you learn once.
 *   DISTINCTNESS  Every series in ONE chart must be told apart from its neighbours.
 *
 * With ten hues and thirty-odd category rules, some pair will always collide. Worse, the
 * `bills` family deliberately shares `indigo` across rent, electricity, data, internet and
 * generic bills — five categories that co-occur constantly, so any two of them in one ring
 * are the same colour.
 *
 * Proof it is not hypothetical: the Insights ring shipped with Rent and Data both indigo. The
 * first fix moved Data to `purple`, which sits between its two ring neighbours (magenta and
 * indigo) — removing one collision and creating two. The chart, not the map, is the thing
 * that has to adapt.
 *
 * ── THE RULE ──
 * The map keeps identity. The chart resolves collisions LOCALLY: a series keeps its category
 * hue unless it clashes with an adjacent series, and only then moves to the nearest free hue.
 *
 * This is safe **because a legend pairs every swatch with its name.** A locally-reassigned hue
 * is never ambiguous in the chart where it happens, and every other surface still shows the
 * category's real colour. Without a legend this trade would not be available.
 */
import { CATEGORY_HUES, categoryGlyph, type CategoryHue } from '@/lib/categories/icons'

/**
 * `CATEGORY_HUES` is declared in hue-angle order (coral → amber → citron → lime → emerald →
 * teal → indigo → purple → magenta → pink), so INDEX DISTANCE in that array is a usable proxy
 * for perceived difference — and it wraps, because pink is next to coral.
 *
 * Relying on the declared order is a real coupling, so it is asserted rather than assumed: if
 * someone reorders the array for another reason, `MIN_SEPARATION` silently stops meaning
 * anything. The test is in the export below.
 */
const N = CATEGORY_HUES.length

/** Two hues fewer than this many steps apart read as the same family side by side. */
const MIN_SEPARATION = 2

function distance(a: CategoryHue, b: CategoryHue): number {
  const ia = CATEGORY_HUES.indexOf(a)
  const ib = CATEGORY_HUES.indexOf(b)
  if (ia < 0 || ib < 0) return N
  const raw = Math.abs(ia - ib)
  return Math.min(raw, N - raw)
}

export type RingSeries = {
  /** The category name, exactly as it appears in the legend. */
  label: string
  value: number
}

export type ResolvedSeries = RingSeries & {
  /**
   * `null` is a real, meaningful value — not a missing one. The fallback category ("Other", or
   * anything no rule matched) is deliberately UNCOLOURED: any hue given to it would collide
   * with a genuine category in the same ring, and "Other" is the *absence* of a category
   * rather than one more of them. A neutral arc says that; a teal one lies about it.
   *
   * Same rule `CategoryChip` follows for `tone === null`.
   */
  hue: CategoryHue | null
  /** True when this series had to move off its category hue for this chart. */
  reassigned: boolean
}

/**
 * Assign a distinct hue to every series, preserving category identity wherever possible.
 *
 * Input order is the DRAW order — callers sort by value first, because the ring is read
 * largest-first and neighbours in the ring are what actually need to differ. The last series
 * is treated as adjacent to the first, since a ring wraps.
 *
 * Deterministic: no randomness, so the same data always produces the same chart. A chart whose
 * colours shift between renders is unreadable even if every individual frame is legible.
 */
export function resolveRingHues(series: readonly RingSeries[]): ResolvedSeries[] {
  const wanted = series.map((s) => categoryGlyph(s.label).hue)
  const out: ResolvedSeries[] = []
  const taken = new Set<CategoryHue>()

  for (let i = 0; i < series.length; i++) {
    /* An uncoloured series stays uncoloured and takes part in nothing: it claims no hue, so it
       cannot cause a collision and cannot be pushed off a colour it never had. */
    if (wanted[i] === null) {
      out.push({ ...series[i], hue: null, reassigned: false })
      continue
    }

    /* Neighbours are the nearest COLOURED slices — a neutral arc between two hues does not
       separate them, because grey is not a hue and the eye still compares across it. */
    const coloured = out.filter((s) => s.hue !== null)
    const first = coloured.length ? coloured[0].hue : null
    const prev = coloured.length ? coloured[coloured.length - 1].hue : null
    /* The wrap only binds the LAST series, and only when there is more than one. */
    const isLast = i === series.length - 1 && series.length > 1

    const clashes = (h: CategoryHue | null): boolean => {
      if (h === null) return true
      if (taken.has(h)) return true
      if (prev && distance(h, prev) < MIN_SEPARATION) return true
      if (isLast && first && distance(h, first) < MIN_SEPARATION) return true
      return false
    }

    /* Non-null from here: the null case returned above. */
    let hue: CategoryHue = wanted[i] as CategoryHue
    let reassigned = false

    if (clashes(hue)) {
      /* Pick the free hue that is FURTHEST from the constrained neighbours, not merely the
         first that fits. "First that fits" tends to bunch every reassignment into the same
         corner of the wheel, so a chart with two collisions ends up with two near-identical
         substitutes. */
      let best: CategoryHue | null = null
      let bestScore = -1
      for (const cand of CATEGORY_HUES) {
        if (clashes(cand)) continue
        const score = Math.min(
          prev ? distance(cand, prev) : N,
          isLast && first ? distance(cand, first) : N,
        )
        if (score > bestScore) {
          bestScore = score
          best = cand
        }
      }
      /* If nothing is free — more than ten series — fall back to the category hue and accept
         the repeat. Ten distinct categories in one ring is already past the point where a
         reader can hold them, so the honest answer upstream is to group a tail into "Other",
         not to invent an eleventh colour. */
      const fallback: CategoryHue = (wanted[i] as CategoryHue) ?? CATEGORY_HUES[i % N]
      hue = best ?? fallback
      reassigned = best !== null && best !== wanted[i]
    }

    taken.add(hue)
    out.push({ ...series[i], hue, reassigned })
  }

  return out
}

/**
 * Guard for the coupling this file rests on: index distance only means anything while
 * `CATEGORY_HUES` stays in hue-angle order. Exported so a unit test can assert it, and cheap
 * enough to call from a dev build.
 *
 * Returns the offending pair rather than a boolean — a failing assertion that does not say
 * WHICH pair broke costs more time than it saves.
 */
export function assertHueOrder(): { ok: true } | { ok: false; problem: string } {
  const expected = [
    'coral',
    'amber',
    'citron',
    'lime',
    'emerald',
    'teal',
    'indigo',
    'purple',
    'magenta',
    'pink',
  ]
  for (let i = 0; i < expected.length; i++) {
    if (CATEGORY_HUES[i] !== expected[i]) {
      return {
        ok: false,
        problem: `CATEGORY_HUES[${i}] is "${CATEGORY_HUES[i]}", expected "${expected[i]}". resolveRingHues treats index distance as hue distance, so reordering this array breaks collision detection. Reorder back, or replace distance() with a real hue-angle lookup.`,
      }
    }
  }
  return { ok: true }
}
