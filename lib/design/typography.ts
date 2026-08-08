/**
 * lib/design/typography.ts — all 66 Figma text styles, verbatim.
 *
 * Generated from the Figma text styles via `scripts/dump-tokens.js`. Figma names
 * them `{Mobile|Tablet|Desktop}/{Role}`; that breakpoint prefix is the same style
 * at three sizes, so this module keys by ROLE and stores the three sizes
 * together. The `.text-*` utilities in `app/globals.css` then implement each role
 * as one responsive class that steps up at `md:` (Tablet) and `lg:` (Desktop).
 *
 * WHAT TO USE
 *   In components, always use the utility class — `text-h2`, `text-amount`. One
 *   class is responsive by itself, which is why no component should ever set a
 *   raw `font-size`. `ROLE_TO_CLASS` maps a Figma role name onto its class for
 *   the cases where the style name arrives as data.
 *
 *   The numbers below are for tooling that can't use a class: an OG image, a
 *   canvas measurement, a PDF export.
 *
 * FAMILIES
 *   Syne              — Display, Heading, and the two largest Amount steps.
 *   Plus Jakarta Sans — Body, Label, Title, Caption, Overline, Link, Code, and
 *                       the two smallest Amount steps.
 *
 * Amount styles carry `tabular: true`: money must use tabular figures so digits
 * align in a column and a changing balance doesn't shift its own layout.
 */

/** One breakpoint's metrics for a style. Sizes in px, matching Figma. */
export interface TextMetrics {
  size: number
  lineHeight: number
  /** In px, as Figma stores it. Omitted when zero. */
  letterSpacing?: number
}

export interface TextStyleDef {
  /** Figma role name — the part after the breakpoint prefix. */
  figma: string
  family: 'Syne' | 'Plus Jakarta Sans'
  /** CSS numeric weight. Figma names these ExtraBold/Bold/SemiBold/Medium/Regular. */
  weight: 400 | 500 | 600 | 700 | 800
  uppercase?: boolean
  /** Tabular figures — required for every money style. */
  tabular?: boolean
  mobile: TextMetrics
  tablet: TextMetrics
  desktop: TextMetrics
}

/**
 * Every style, keyed by the utility-class suffix. The `figma` field is the
 * round-trip key back to the file.
 */
export const TEXT_STYLES = {
  // ── Display — Syne ExtraBold ──────────────────────────────────────────────
  'display-2xl': {
    figma: 'Display/2XL',
    family: 'Syne',
    weight: 800,
    mobile: { size: 40, lineHeight: 44, letterSpacing: -0.8 },
    tablet: { size: 56, lineHeight: 60, letterSpacing: -1.12 },
    desktop: { size: 76, lineHeight: 80, letterSpacing: -1.52 },
  },
  'display-xl': {
    figma: 'Display/XL',
    family: 'Syne',
    weight: 800,
    mobile: { size: 36, lineHeight: 40, letterSpacing: -0.72 },
    tablet: { size: 48, lineHeight: 52, letterSpacing: -0.96 },
    desktop: { size: 64, lineHeight: 68, letterSpacing: -1.28 },
  },
  'display-l': {
    figma: 'Display/L',
    family: 'Syne',
    weight: 800,
    mobile: { size: 30, lineHeight: 36, letterSpacing: -0.3 },
    tablet: { size: 38, lineHeight: 44, letterSpacing: -0.38 },
    desktop: { size: 52, lineHeight: 58, letterSpacing: -0.52 },
  },

  // ── Heading — Syne ───────────────────────────────────────────────────────
  h1: {
    figma: 'Heading/H1',
    family: 'Syne',
    weight: 800,
    mobile: { size: 26, lineHeight: 32, letterSpacing: -0.26 },
    tablet: { size: 30, lineHeight: 38, letterSpacing: -0.3 },
    desktop: { size: 40, lineHeight: 46, letterSpacing: -0.4 },
  },
  h2: {
    figma: 'Heading/H2',
    family: 'Syne',
    weight: 700,
    mobile: { size: 22, lineHeight: 28, letterSpacing: -0.11 },
    tablet: { size: 26, lineHeight: 32, letterSpacing: -0.13 },
    desktop: { size: 32, lineHeight: 40, letterSpacing: -0.16 },
  },
  h3: {
    figma: 'Heading/H3',
    family: 'Syne',
    weight: 700,
    mobile: { size: 18, lineHeight: 24 },
    tablet: { size: 20, lineHeight: 28 },
    desktop: { size: 24, lineHeight: 32 },
  },
  h4: {
    figma: 'Heading/H4',
    family: 'Syne',
    weight: 600,
    mobile: { size: 16, lineHeight: 22 },
    tablet: { size: 17, lineHeight: 24 },
    desktop: { size: 20, lineHeight: 28 },
  },

  // ── Body — Plus Jakarta Sans ─────────────────────────────────────────────
  'body-lg': {
    figma: 'Body/Large',
    family: 'Plus Jakarta Sans',
    weight: 500,
    mobile: { size: 17, lineHeight: 26 },
    tablet: { size: 18, lineHeight: 28 },
    desktop: { size: 18, lineHeight: 28 },
  },
  body: {
    figma: 'Body/Base',
    family: 'Plus Jakarta Sans',
    weight: 400,
    mobile: { size: 15, lineHeight: 22 },
    tablet: { size: 16, lineHeight: 24 },
    desktop: { size: 16, lineHeight: 24 },
  },
  'body-sm': {
    figma: 'Body/Small',
    family: 'Plus Jakarta Sans',
    weight: 400,
    mobile: { size: 13, lineHeight: 18 },
    tablet: { size: 14, lineHeight: 20 },
    desktop: { size: 14, lineHeight: 20 },
  },

  // ── Label — Plus Jakarta Sans SemiBold ───────────────────────────────────
  'label-lg': {
    figma: 'Label/Large',
    family: 'Plus Jakarta Sans',
    weight: 600,
    mobile: { size: 15, lineHeight: 20 },
    tablet: { size: 15, lineHeight: 20 },
    desktop: { size: 16, lineHeight: 22 },
  },
  label: {
    figma: 'Label/Base',
    family: 'Plus Jakarta Sans',
    weight: 600,
    mobile: { size: 13, lineHeight: 18 },
    tablet: { size: 13, lineHeight: 18 },
    desktop: { size: 14, lineHeight: 20 },
  },
  'label-sm': {
    figma: 'Label/Small',
    family: 'Plus Jakarta Sans',
    weight: 600,
    mobile: { size: 12, lineHeight: 16, letterSpacing: 0.06 },
    tablet: { size: 12, lineHeight: 16, letterSpacing: 0.06 },
    desktop: { size: 12, lineHeight: 16, letterSpacing: 0.06 },
  },

  // ── Amount — tabular. Direction is NEVER carried by colour. ─────────────
  'amount-hero': {
    figma: 'Amount/Hero',
    family: 'Syne',
    weight: 800,
    tabular: true,
    mobile: { size: 36, lineHeight: 40, letterSpacing: -0.36 },
    tablet: { size: 44, lineHeight: 48, letterSpacing: -0.44 },
    desktop: { size: 56, lineHeight: 60, letterSpacing: -0.56 },
  },
  'amount-lg': {
    figma: 'Amount/Large',
    family: 'Syne',
    weight: 700,
    tabular: true,
    mobile: { size: 22, lineHeight: 28 },
    tablet: { size: 24, lineHeight: 30 },
    desktop: { size: 28, lineHeight: 34 },
  },
  amount: {
    figma: 'Amount/Base',
    family: 'Plus Jakarta Sans',
    weight: 600,
    tabular: true,
    mobile: { size: 15, lineHeight: 22 },
    tablet: { size: 16, lineHeight: 24 },
    desktop: { size: 16, lineHeight: 24 },
  },
  'amount-sm': {
    figma: 'Amount/Small',
    family: 'Plus Jakarta Sans',
    weight: 600,
    tabular: true,
    mobile: { size: 13, lineHeight: 18 },
    tablet: { size: 13, lineHeight: 18 },
    desktop: { size: 14, lineHeight: 20 },
  },

  // ── Utility ─────────────────────────────────────────────────────────────
  title: {
    figma: 'Title',
    family: 'Plus Jakarta Sans',
    weight: 700,
    mobile: { size: 16, lineHeight: 22 },
    tablet: { size: 16, lineHeight: 22 },
    desktop: { size: 18, lineHeight: 26 },
  },
  caption: {
    figma: 'Caption',
    family: 'Plus Jakarta Sans',
    weight: 500,
    mobile: { size: 12, lineHeight: 16 },
    tablet: { size: 12, lineHeight: 16 },
    desktop: { size: 12, lineHeight: 16 },
  },
  overline: {
    figma: 'Overline',
    family: 'Plus Jakarta Sans',
    weight: 600,
    uppercase: true,
    mobile: { size: 11, lineHeight: 14, letterSpacing: 0.88 },
    tablet: { size: 11, lineHeight: 14, letterSpacing: 0.88 },
    desktop: { size: 12, lineHeight: 16, letterSpacing: 0.96 },
  },
  link: {
    figma: 'Link',
    family: 'Plus Jakarta Sans',
    weight: 600,
    mobile: { size: 15, lineHeight: 22 },
    tablet: { size: 16, lineHeight: 24 },
    desktop: { size: 16, lineHeight: 24 },
  },
  code: {
    figma: 'Code/Mono',
    family: 'Plus Jakarta Sans',
    weight: 500,
    mobile: { size: 13, lineHeight: 20 },
    tablet: { size: 13, lineHeight: 20 },
    desktop: { size: 13, lineHeight: 20 },
  },
} as const satisfies Record<string, TextStyleDef>

/** The utility-class suffix for a text style, e.g. `'h2'` → `.text-h2`. */
export type TextStyleName = keyof typeof TEXT_STYLES

export type Breakpoint = 'mobile' | 'tablet' | 'desktop'

/** Figma role name → utility-class suffix, for when the style arrives as data. */
export const ROLE_TO_CLASS: Record<string, TextStyleName> = Object.fromEntries(
  Object.entries(TEXT_STYLES).map(([name, def]) => [def.figma, name]),
) as Record<string, TextStyleName>

/** The utility class for a style name. */
export function textClass(name: TextStyleName): string {
  return `text-${name}`
}

/**
 * Resolve a full Figma style path (`'Mobile/Heading/H2'`) to its utility class.
 * Returns null for an unknown path rather than guessing — a silently-wrong text
 * style is harder to spot than a missing one.
 */
export function classForFigmaStyle(path: string): TextStyleName | null {
  const role = path.replace(/^(Mobile|Tablet|Desktop)\//, '')
  return ROLE_TO_CLASS[role] ?? null
}

/** Metrics for a style at a breakpoint — for canvas, OG images, PDF. */
export function metrics(
  name: TextStyleName,
  breakpoint: Breakpoint = 'mobile',
): TextMetrics {
  return TEXT_STYLES[name][breakpoint]
}
