/**
 * lib/design/colors.ts — every colour token in the Figma file, verbatim.
 *
 * Generated from the Figma variable collections via `scripts/dump-tokens.js`.
 * The shape mirrors Figma exactly: `PRIMITIVES` is the raw ramp collection, and
 * `SEMANTIC.light` / `SEMANTIC.dark` are the two `Semantic - *` collections with
 * their aliases already resolved to concrete hex.
 *
 * WHICH LAYER TO USE
 *   Components bind to the SEMANTIC layer — and in practice they do that through
 *   the Tailwind utilities in `app/globals.css` (`bg-accent`, `text-text-muted`),
 *   not by importing from here. This module exists for the cases a class can't
 *   reach: SVG `fill`/`stroke`, canvas, and anything handed to a third-party
 *   chart. For those, prefer `cssVar('accent')` from `./tokens` — it resolves
 *   through the CSS custom property, so dark mode still applies. Reach for the
 *   literal hex below ONLY where a computed value is impossible (email HTML, an
 *   OG image, a manifest colour).
 *
 *   Never bind a component to `PRIMITIVES`. The ramps exist so the semantic
 *   layer has something to point at; using one directly is how a control ends up
 *   the wrong colour in dark mode.
 *
 * To resync after a Figma change:
 *   figma-cli eval -f scripts/dump-tokens.js
 * then regenerate this file and the token block in `app/globals.css` together —
 * they must not drift apart.
 */

/** The raw ramps — Figma collection `Primitives` (single mode). */
export const PRIMITIVES = {
  'neutral/950': '#0a0a0b',
  'neutral/900': '#141416',
  'neutral/850': '#1d1d20',
  'neutral/800': '#26262b',
  'neutral/700': '#2e2e34',
  'neutral/600': '#45454d',
  'neutral/500': '#6b6b72',
  'neutral/400': '#8e8e96',
  'neutral/300': '#a0a0a8',
  'neutral/200': '#c9c9cf',
  'neutral/100': '#e6e6e9',
  'neutral/50': '#f7f7f8',
  'neutral/white': '#ffffff',

  'blue/50': '#eef3ff',
  'blue/100': '#d9e3ff',
  'blue/200': '#b3c7ff',
  'blue/300': '#8aa8ff',
  'blue/400': '#5c86ff',
  'blue/500': '#2e6bff',
  'blue/600': '#1f57e6',
  'blue/700': '#1743b8',
  'blue/800': '#12358f',
  'blue/900': '#0e2a70',

  'green/50': '#e7f6ef',
  'green/100': '#c3e9d7',
  'green/300': '#5fc79a',
  'green/500': '#1f9e6b',
  'green/700': '#14764f',
  'green/900': '#0c4a32',

  'amber/50': '#fbf2dd',
  'amber/100': '#f5e1b0',
  'amber/300': '#edbe57',
  'amber/500': '#e6a21f',
  'amber/700': '#b37e12',
  'amber/900': '#6e4d08',

  'red/50': '#fceaea',
  'red/100': '#f7c9cb',
  'red/300': '#ef868a',
  'red/500': '#e5484d',
  'red/700': '#c93b40',
  'red/900': '#7a2427',

  // Flat status aliases that exist in the Primitives collection alongside the
  // full ramps. Same values as the /500 steps.
  'status-green/500': '#1f9e6b',
  'status-amber/500': '#e6a21f',
  'status-red/500': '#e5484d',
} as const

export type PrimitiveToken = keyof typeof PRIMITIVES

/**
 * The semantic layer — Figma collections `Semantic - Light` and
 * `Semantic - Dark`. Identical key sets by design: a component references a
 * name, and the mode decides the value.
 *
 * Keys use Figma's own naming, including the `scale/slot` form for status
 * (`success/surface`). The CSS custom properties flatten the slash to a hyphen
 * (`--success-surface`); this object keeps the Figma spelling so a diff against
 * the file is direct.
 */
export const SEMANTIC = {
  light: {
    // surfaces
    bg: '#ffffff',
    'bg-elevated': '#f7f7f8',
    surface: '#ffffff',
    'surface-2': '#f7f7f8',
    'surface-3': '#e6e6e9',
    border: '#e6e6e9',
    'border-strong': '#a0a0a8',
    // ink
    text: '#0a0a0b',
    'text-muted': '#45454d',
    'text-faint': '#6b6b72',
    // accent — blue, the ONE general accent
    accent: '#2e6bff',
    'accent-hover': '#1f57e6',
    'accent-press': '#1743b8',
    'on-accent': '#ffffff',
    'focus-ring': '#2e6bff',
    // primary — near-black "Ink", a separate token from accent
    primary: '#0a0a0b',
    'primary-hover': '#141416',
    'primary-press': '#0a0a0b',
    'on-primary': '#ffffff',
    // status, flat
    success: '#1f9e6b',
    warning: '#e6a21f',
    danger: '#e5484d',
    // status, 5-part scales
    'success/surface': '#e7f6ef',
    'success/text': '#14764f',
    'success/border': '#c3e9d7',
    'success/fill': '#1f9e6b',
    'success/on-fill': '#ffffff',
    'warning/surface': '#fbf2dd',
    'warning/text': '#b37e12',
    'warning/border': '#f5e1b0',
    'warning/fill': '#e6a21f',
    'warning/on-fill': '#ffffff',
    'danger/surface': '#fceaea',
    'danger/text': '#c93b40',
    'danger/border': '#f7c9cb',
    'danger/fill': '#e5484d',
    'danger/on-fill': '#ffffff',
    'info/surface': '#eef3ff',
    'info/text': '#1743b8',
    'info/border': '#d9e3ff',
    'info/fill': '#2e6bff',
    'info/on-fill': '#ffffff',
  },
  dark: {
    bg: '#0a0a0b',
    'bg-elevated': '#141416',
    surface: '#0a0a0b',
    'surface-2': '#141416',
    'surface-3': '#1d1d20',
    border: '#1d1d20',
    'border-strong': '#2e2e34',
    text: '#f7f7f8',
    'text-muted': '#6b6b72',
    'text-faint': '#45454d',
    accent: '#2e6bff',
    // Dark mode brightens on interaction rather than darkening.
    'accent-hover': '#5c86ff',
    'accent-press': '#8aa8ff',
    'on-accent': '#ffffff',
    'focus-ring': '#2e6bff',
    // primary inverts to white in dark mode, so "Ink" reads as light-on-dark.
    primary: '#ffffff',
    'primary-hover': '#f7f7f8',
    'primary-press': '#e6e6e9',
    'on-primary': '#0a0a0b',
    success: '#1f9e6b',
    warning: '#e6a21f',
    danger: '#e5484d',
    'success/surface': '#0c4a32',
    'success/text': '#5fc79a',
    'success/border': '#14764f',
    'success/fill': '#1f9e6b',
    'success/on-fill': '#ffffff',
    'warning/surface': '#6e4d08',
    'warning/text': '#edbe57',
    'warning/border': '#b37e12',
    'warning/fill': '#e6a21f',
    'warning/on-fill': '#ffffff',
    'danger/surface': '#7a2427',
    'danger/text': '#ef868a',
    'danger/border': '#c93b40',
    'danger/fill': '#e5484d',
    'danger/on-fill': '#ffffff',
    'info/surface': '#0e2a70',
    'info/text': '#8aa8ff',
    'info/border': '#1743b8',
    'info/fill': '#2e6bff',
    'info/on-fill': '#ffffff',
  },
} as const

/** A semantic colour name, exactly as Figma spells it. */
export type SemanticToken = keyof typeof SEMANTIC.light

export type ThemeMode = keyof typeof SEMANTIC

/**
 * Gradient paint styles. Figma has one: `Gradient 1`, a linear blue/300 →
 * blue/500 — the only gradient in the system. Both stops are variable-bound in
 * Figma, so this stays on the primitive ramp rather than freezing hex.
 */
export const GRADIENTS = {
  'Gradient 1': 'linear-gradient(135deg, var(--blue-300), var(--blue-500))',
} as const

/**
 * Resolve a semantic token to its literal hex for a given mode.
 *
 * Prefer `cssVar()` from `./tokens` in anything rendered in the browser — it
 * follows the live theme. Use this only where no CSS variable can be read
 * (email HTML, OG image generation, a static manifest).
 */
export function hex(token: SemanticToken, mode: ThemeMode = 'light'): string {
  return SEMANTIC[mode][token]
}

/** The flattened CSS custom-property name for a semantic token. */
export function cssVarName(token: SemanticToken): string {
  return `--${token.replace('/', '-')}`
}
