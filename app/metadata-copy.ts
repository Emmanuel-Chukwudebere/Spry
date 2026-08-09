/**
 * app/metadata-copy.ts — the strings shared by the page's metadata and its social
 * card.
 *
 * Extracted from `layout.tsx` so `opengraph-image.tsx` can import them without
 * pulling in the layout (which imports `globals.css` and the font loaders — none
 * of which can run inside the Satori render, and one of which would drag the whole
 * stylesheet into the image route's bundle).
 *
 * The point of the shared module is that the <title>, the OG description and the
 * text baked into the share image cannot drift apart. Change the tagline here and
 * all three follow.
 *
 * Per docs/Brand-Language.md §2: lead with the MECHANISM and the OUTCOME, not a
 * mood. "A calmer way to see your money" described a feeling and could belong to
 * any finance app.
 */

/** The one-line positioning. Kept short enough to sit inside a 60-char <title>. */
export const TAGLINE = "Your money, finally making sense"

/** The meta description. Names the three capture paths, because that is the claim. */
export const PITCH =
  "Forward a bank alert, snap a receipt, or just say it — Spry sorts it and coaches you to keep more of what you earn. No spreadsheets, no logging."

/** Shorter, for social cards where the image carries most of the message. */
export const SOCIAL_PITCH =
  "Snap it, say it, or forward your bank alert. Spry sorts your money and shows you what you actually kept. Join the waitlist."

/** The brand promise, as set in the share image. */
export const PROMISE = "Keep more. Grow more."
