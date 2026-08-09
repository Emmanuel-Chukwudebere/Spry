/**
 * app/opengraph-image.tsx — the social share card (1200×630).
 *
 * ── WHY THIS IS GENERATED, NOT A STATIC PNG ──────────────────────────────────
 * The supplied "Spry OG.png" had the right layout but the wrong typefaces: the
 * headline and supporting line were set in a system sans (Helvetica-like), not
 * Syne and Plus Jakarta Sans. A PNG cannot be re-fonted, and hand-exporting a new
 * one every time the tagline changes is how a share card ends up saying something
 * the site no longer says.
 *
 * So the card is rendered from the same tokens and the same strings the page uses.
 * `TAGLINE` is imported from the layout, which means the OG card and the <title>
 * can never disagree.
 *
 * ── FONTS ────────────────────────────────────────────────────────────────────
 * Satori (what `next/og` uses) needs raw font BUFFERS — it cannot use
 * `next/font/google`, cannot read a stylesheet, and has no browser font stack. If
 * you hand it nothing, it silently falls back to a default sans, which is exactly
 * the defect being fixed here. The TTFs come from scripts/fetch-og-fonts.mjs.
 *
 *   Syne ExtraBold (800)      the headline — matches `.text-display-*`
 *   Plus Jakarta Sans 500/700 the supporting line and the COMING SOON label
 *
 * ── COLOURS ──────────────────────────────────────────────────────────────────
 * Hardcoded hex, deliberately and by necessity: this renders outside the browser,
 * so there are no CSS custom properties to resolve. The values are the resolved
 * LIGHT-mode tokens from app/globals.css, cited per line so a token change here
 * is a visible diff rather than a silent drift.
 */
import { ImageResponse } from "next/og"
import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { TAGLINE } from "@/app/metadata-copy"

export const alt = "Spry — Keep more. Grow more."
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/** Resolved Light-mode values from app/globals.css. */
const COLOR = {
  bg: "#f7f7f8", // --bg-elevated: the plate, as in the supplied design
  text: "#0a0a0b", // --text
  muted: "#45454d", // --text-muted
  accent: "#0160fc", // the brand blue in the logo art (NOT --accent #2e6bff)
}

/** Read a font once per render; Next caches the route output anyway. */
async function font(file: string) {
  return readFile(join(process.cwd(), "assets", "fonts", file))
}

/**
 * The wordmark, as a data URI.
 *
 * Satori will not fetch a local path from an `<img src>`, but it WILL rasterise a
 * base64 data URI — so the real exported SVG is read off disk and inlined at
 * render time. That keeps one source of truth: the file the site uses.
 *
 * The alternative was pasting the path data inline, which I tried first and got
 * wrong — I used the ICON's two paths with the WORDMARK's viewBox, and the card
 * rendered a clipped glyph with no "Spry" in it. The wordmark is five paths on a
 * different viewBox (`108 210 284 79`); reading the file cannot make that mistake.
 */
async function wordmarkDataUri() {
  const svg = await readFile(
    join(process.cwd(), "public", "brand", "spry-wordmark-light.svg"),
    "utf8",
  )
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`
}

export default async function OpengraphImage() {
  const [syne800, jakarta500, jakarta700, wordmark] = await Promise.all([
    font("Syne-ExtraBold.ttf"),
    font("PlusJakartaSans-Medium.ttf"),
    font("PlusJakartaSans-Bold.ttf"),
    wordmarkDataUri(),
  ])

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: COLOR.bg,
          // 72px, scaled from the page's own 64px desktop gutter.
          padding: "68px 76px",
          fontFamily: "Plus Jakarta Sans",
        }}
      >
        {/* The real exported wordmark. 284×79 intrinsic, so 176×49 at this scale
            keeps its aspect ratio exactly. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={wordmark} width={176} height={49} alt="Spry" />

        <div style={{ display: "flex", flexDirection: "column" }}>
          {/*
            The promise, per docs/Brand-Language.md §2. Two lines, each its own
            block — the same structural break the page's SplitHeading uses, and
            for the same reason: a break that is layout cannot be undone by a
            longer string.

            Syne at -0.05em tracking, matching `.text-display-2xl`: large display
            type reads too loose at its natural spacing.
          */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: "Syne",
              fontWeight: 800,
              fontSize: 116,
              lineHeight: 1.02,
              letterSpacing: "-0.05em",
              color: COLOR.text,
            }}
          >
            <span>Keep more.</span>
            <span>Grow more.</span>
          </div>

          <span
            style={{
              marginTop: 30,
              fontFamily: "Plus Jakarta Sans",
              fontWeight: 500,
              fontSize: 34,
              color: COLOR.muted,
            }}
          >
            {TAGLINE}.
          </span>
        </div>

        {/* Bottom-right, per the design. Tracked out generously — small caps at
            this size need the extra space to stay readable in a feed thumbnail. */}
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <span
            style={{
              fontFamily: "Plus Jakarta Sans",
              fontWeight: 700,
              fontSize: 21,
              letterSpacing: "0.22em",
              color: COLOR.text,
            }}
          >
            COMING SOON.
          </span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Syne", data: syne800, weight: 800, style: "normal" },
        { name: "Plus Jakarta Sans", data: jakarta500, weight: 500, style: "normal" },
        { name: "Plus Jakarta Sans", data: jakarta700, weight: 700, style: "normal" },
      ],
    },
  )
}
