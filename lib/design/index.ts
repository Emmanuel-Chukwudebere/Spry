/**
 * lib/design/index.ts — the design-token surface.
 *
 * Three modules, one entry point:
 *   colors      — every colour in the Figma variable collections, verbatim.
 *   typography  — all 66 Figma text styles, verbatim.
 *   tokens      — the types + helpers components actually reach for.
 *
 * Reminder on precedence: components should bind through the Tailwind utilities
 * in `app/globals.css` (`bg-accent`, `text-h2`). Import from here only when a
 * class can't reach — SVG attributes, canvas, OG images, email HTML.
 */

export {
  PRIMITIVES,
  SEMANTIC,
  GRADIENTS,
  hex,
  cssVarName,
  type PrimitiveToken,
  type SemanticToken,
  type ThemeMode,
} from './colors'

export {
  TEXT_STYLES,
  ROLE_TO_CLASS,
  textClass,
  classForFigmaStyle,
  metrics,
  type TextStyleName,
  type TextStyleDef,
  type TextMetrics,
  type Breakpoint,
} from './typography'

export {
  cssVar,
  textStyle,
  chartTone,
  CHART_TONES,
  GRADIENT_BRAND,
  type ColorToken,
  type StatusScale,
  type TextStyle,
  type ChartTone,
} from './tokens'
