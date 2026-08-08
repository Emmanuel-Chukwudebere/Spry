import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/**
 * tailwind-merge, taught about the design system's custom scales.
 *
 * Without this it cannot tell `text-label-lg` (a text STYLE, from the
 * `@layer components` block in globals.css) from `text-on-accent` (a text
 * COLOUR). It classifies both as `text-*`, decides they conflict, and silently
 * keeps only the last one — which rendered the primary CTA's label near-black on
 * blue instead of white. Registering the two groups explicitly is what keeps a
 * style and a colour from cancelling each other out.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      // The 22 text-style utilities. These set font-size/line-height/family,
      // so they conflict with each other but NOT with a text colour.
      "font-size": [
        {
          text: [
            "display-2xl",
            "display-xl",
            "display-l",
            "h1",
            "h2",
            "h3",
            "h4",
            "body-lg",
            "body",
            "body-sm",
            "label-lg",
            "label",
            "label-sm",
            "amount-hero",
            "amount-lg",
            "amount",
            "amount-sm",
            "title",
            "caption",
            "overline",
            "link",
            "code",
          ],
        },
      ],
      // Semantic colour names that are multi-segment, so they'd otherwise be
      // mistaken for a size or dropped entirely.
      "text-color": [
        {
          text: [
            "text",
            "text-muted",
            "text-faint",
            "on-accent",
            "on-ink",
            "success-text",
            "warning-text",
            "danger-text",
            "info-text",
            "success-on-fill",
            "warning-on-fill",
            "danger-on-fill",
            "info-on-fill",
          ],
        },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
