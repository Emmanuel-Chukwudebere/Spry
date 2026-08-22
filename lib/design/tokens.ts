/**
 * lib/design/tokens.ts — the design-token contract, in TypeScript.
 *
 * Mirrors the Figma variable collections (`Semantic - Light` / `Semantic - Dark`)
 * and the 66 text styles that `app/globals.css` declares. Two reasons this file
 * exists alongside the CSS:
 *
 *   1. **Type safety** — component props that take a token (a Badge's status
 *      scale, a chart series' tone) are typed against these unions, so a typo
 *      is a compile error rather than a silently-missing colour.
 *   2. **Runtime access** — SVG charts need a real colour string, not a class.
 *      They read `cssVar('accent')`, which resolves through the same CSS custom
 *      property, so dark mode and any future theme still apply.
 *
 * Values live in ONE place: the CSS token block. Nothing here hardcodes a hex.
 */

/** Every semantic colour token, exactly as named in Figma. */
export type ColorToken =
  // surfaces + ink
  | 'bg'
  | 'bg-elevated'
  | 'surface'
  | 'surface-2'
  | 'surface-3'
  | 'border'
  | 'border-strong'
  | 'text'
  | 'text-muted'
  | 'text-faint'
  // the ONE general accent (blue)
  | 'accent'
  | 'accent-hover'
  | 'accent-press'
  /**
   * Accent for TEXT, and NOT the same colour as `accent`. Measured: `accent` clears exactly
   * 4.50:1 on white and only 4.21:1 on `bg-elevated`, so accent-coloured words fail AA on
   * every card, sheet and nav pill. Use `accent` for fills, icons and rules; `accent-text`
   * for words. Identical split to `cat-*` vs `cat-*-text`.
   */
  | 'accent-text'
  | 'on-accent'
  | 'focus-ring'
  /** The dimming layer under a modal. Colour only — opacity belongs to the usage. */
  | 'scrim'
  // Ink — near-black, a separate token from accent
  | 'primary'
  | 'primary-hover'
  | 'primary-press'
  | 'on-primary'
  // status, flat
  | 'success'
  | 'warning'
  | 'danger'
  // status, 5-part scales
  | 'success-surface'
  | 'success-text'
  | 'success-border'
  | 'success-fill'
  | 'success-on-fill'
  | 'warning-surface'
  | 'warning-text'
  | 'warning-border'
  | 'warning-fill'
  | 'warning-on-fill'
  | 'danger-surface'
  | 'danger-text'
  | 'danger-border'
  | 'danger-fill'
  | 'danger-on-fill'
  | 'info-surface'
  | 'info-text'
  | 'info-border'
  | 'info-fill'
  | 'info-on-fill'
  // derived
  | 'thumb'
  | 'overlay'

/**
 * The 5 status scales. `neutral` is not a Figma status scale — it's the plain
 * `bg-elevated`/`text` pair, handled per-component (see Badge).
 */
export type StatusScale = 'success' | 'warning' | 'danger' | 'info'

/** Text styles, matching the Figma `{Mobile|Tablet|Desktop}/…` triplets. */
export type TextStyle =
  | 'display-2xl'
  | 'display-xl'
  | 'display-l'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'body-lg'
  | 'body'
  | 'body-sm'
  | 'label-lg'
  | 'label'
  | 'label-sm'
  | 'amount-hero'
  | 'amount-lg'
  | 'amount'
  | 'amount-sm'
  | 'title'
  | 'caption'
  | 'overline'
  | 'link'
  | 'code'

/**
 * A token as a `var()` reference — for inline styles and SVG `fill`/`stroke`
 * where a Tailwind class can't reach. Still theme-aware.
 *
 *     <rect fill={cssVar('accent')} />
 */
export function cssVar(token: ColorToken): string {
  return `var(--${token})`
}

/** The text-style utility class for a given style name. */
export function textStyle(style: TextStyle): string {
  return `text-${style}`
}

/**
 * The brand gradient — Figma paint style `Gradient 1` (blue/300 → blue/500).
 * A `background-image` value, so it goes in a `style` prop rather than a class.
 */
export const GRADIENT_BRAND = 'var(--gradient-brand)'

/**
 * The 3-tone chart ranking system: blue for the highlighted series, Ink for second, muted
 * grey for the rest.
 *
 * ── SUPERSEDED FOR CATEGORY CHARTS, 2026-08-17 ──
 * The user overruled the monochrome rule: *"why don't we use colours? categories should be
 * colour coded"*. A category chart now takes its colours from the category palette — see
 * `resolveRingHues` in `lib/categories/chart-hues.ts`.
 *
 * This is NOT deprecated, because it is still right for the charts it was written for:
 * BarTrend, Sparkline and LineProjection show ONE series over time, where the only fact
 * colour can encode is which bar is "now". Ten hues on a time series would be noise.
 *
 * The rule that separates them: **colour encodes IDENTITY when the series are different
 * things, and RANK when they are the same thing at different times.**
 */
export const CHART_TONES = ['accent', 'primary', 'text-faint'] as const
export type ChartTone = (typeof CHART_TONES)[number]

/** Resolve a series index (0-based, rank order) to its chart tone. Time series only. */
export function chartTone(rank: number): ChartTone {
  return CHART_TONES[Math.min(rank, CHART_TONES.length - 1)]
}

/**
 * A category hue as a `var()` reference, for SVG `fill`/`stroke`.
 *
 * Separate from `cssVar` because the category ramp is not part of `ColorToken`: those are the
 * semantic tokens, and a category hue is data-driven identity rather than a role. Keeping the
 * unions apart means a component cannot accidentally paint a button in "teal".
 */
export function catVar(hue: string, step?: 'soft' | 'text'): string {
  return `var(--cat-${hue}${step ? `-${step}` : ''})`
}
