/**
 * Logo — Figma: `Logo` (COMPONENT_SET, 4 variants)
 *
 *   Variant = SPRY_ON_WHITE | SPRY_ON_BLACK
 *           | SPRY_ICON_ON_WHITE | SPRY_ICON_ON_BLACK
 *
 * Two axes, mapped onto props:
 *   `variant` = wordmark | icon    (the full lockup, or the glyph alone)
 *   `tone`    = light | dark | auto
 *
 * The Figma "ON_WHITE" / "ON_BLACK" naming describes the BACKGROUND, so the art
 * is inverted relative to it: ON_WHITE is dark art. `tone` here names the
 * background too, matching Figma.
 *
 * `tone="auto"` renders both files and swaps at the `.dark` boundary via CSS.
 * That costs one extra request but means the mark is correct in either theme
 * without the caller threading theme state down — and the wrong-tone logo is one
 * of the more embarrassing things to ship.
 *
 * The SVGs are exported from the Figma set by scripts/export-logos.js. They are
 * multi-colour brand art with a fixed blue, so they are NOT token-bound and must
 * not be recoloured — that is what a brand mark means.
 */
import Image from "next/image"

import { cn } from "@/lib/utils"

/** Intrinsic aspect ratios of the exported SVG viewBoxes. */
const ART = {
  wordmark: { w: 284, h: 79 },
  icon: { w: 114, h: 95 },
} as const

export type LogoProps = {
  variant?: "wordmark" | "icon"
  /** Names the BACKGROUND the mark sits on, as in Figma. */
  tone?: "light" | "dark" | "auto"
  /** Rendered height in px; width follows the aspect ratio. */
  height?: number
  className?: string
}

function src(variant: "wordmark" | "icon", tone: "light" | "dark"): string {
  return `/brand/spry-${variant}-${tone}.svg`
}

function Logo({
  variant = "wordmark",
  tone = "auto",
  height = 38,
  className,
}: LogoProps) {
  const art = ART[variant]
  const width = Math.round((art.w / art.h) * height)
  const dimensions = { width, height }

  if (tone !== "auto") {
    return (
      <Image
        src={src(variant, tone)}
        alt="Spry"
        {...dimensions}
        priority
        className={className}
      />
    )
  }

  return (
    <span
      data-slot="logo"
      className={cn("inline-block shrink-0", className)}
      style={dimensions}
    >
      <Image
        src={src(variant, "light")}
        alt="Spry"
        {...dimensions}
        priority
        className="block dark:hidden"
      />
      <Image
        src={src(variant, "dark")}
        alt=""
        aria-hidden
        {...dimensions}
        priority
        className="hidden dark:block"
      />
    </span>
  )
}

export { Logo }
