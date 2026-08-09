/**
 * scripts/fetch-og-fonts.mjs
 *
 * Downloads the two brand typefaces as TTF into `assets/fonts/`, for
 * `app/opengraph-image.tsx` to embed.
 *
 * WHY THIS EXISTS: the OG image is rendered by Satori (via `next/og`), which
 * needs raw font BUFFERS — it cannot use `next/font/google`, cannot read a
 * stylesheet, and has no access to the browser's font stack. Without the real
 * files it silently falls back to a default sans, which is exactly how an OG card
 * ends up in Helvetica while the site is in Syne.
 *
 * WHY NO USER-AGENT: Satori reads ttf/otf/woff, not woff2. The Google Fonts CSS
 * API content-negotiates on User-Agent, and only ONE of the obvious choices
 * yields usable truetype — measured against the live API:
 *
 *   (no UA)          → format: truetype, magic 00010000   ✓ what we want
 *   modern Chrome    → format: woff2,    magic wOF2       ✗ Satori can't read it
 *   old Chrome 30    → format: woff,     magic wOFF       ~ readable, but bigger
 *   legacy MSIE 6    → no format given,  magic 5ccf0000   ✗ corrupt stub, not a font
 *
 * The MSIE trick is the commonly-cited one and it is wrong: it returns an
 * extensionless `/l/font?kit=` URL whose bytes are not an sfnt at all. Sending no
 * UA header is what actually works, so that is what this does — and the magic
 * number is verified below rather than trusted.
 *
 * WHY STATIC WEIGHTS, NOT THE VARIABLE FILE: Satori's variable-font support does
 * not reliably honour a requested weight, so a variable Syne renders at its
 * default axis position rather than ExtraBold. Pinning one static instance per
 * weight is what guarantees the OG card matches the site.
 *
 * Run: node scripts/fetch-og-fonts.mjs
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'assets', 'fonts')
mkdirSync(outDir, { recursive: true })

// Node's fetch sends no User-Agent by default, which is exactly the case that
// returns truetype. Nothing to set — documented here so nobody "fixes" it by
// adding one.

/**
 * Exactly the weights the OG card uses:
 *   Syne 800             the headline (matches `.text-display-*`)
 *   Plus Jakarta 500/400 the supporting line and the "coming soon" label
 */
const FONTS = [
  { family: 'Syne', weight: 800, file: 'Syne-ExtraBold.ttf' },
  { family: 'Plus Jakarta Sans', weight: 400, file: 'PlusJakartaSans-Regular.ttf' },
  { family: 'Plus Jakarta Sans', weight: 500, file: 'PlusJakartaSans-Medium.ttf' },
  { family: 'Plus Jakarta Sans', weight: 700, file: 'PlusJakartaSans-Bold.ttf' },
]

for (const { family, weight, file } of FONTS) {
  const dest = join(outDir, file)
  if (existsSync(dest)) {
    console.log(`skip (exists): ${file}`)
    continue
  }

  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
    family,
  )}:wght@${weight}`

  const css = await fetch(cssUrl).then((r) => {
    if (!r.ok) throw new Error(`CSS ${cssUrl} -> ${r.status}`)
    return r.text()
  })

  /**
   * Any `url(...)` — NOT a `.ttf` suffix. With the legacy UA, Google serves the
   * font from an extensionless endpoint (`/l/font?kit=…&skey=…`), so matching on
   * the extension finds nothing even though the response IS truetype. The format
   * is verified from the bytes below instead of trusted from the URL.
   */
  const match = css.match(/url\((https:\/\/[^)]+)\)/)
  if (!match) {
    throw new Error(`No font url for ${family} ${weight}. CSS was:\n${css.slice(0, 400)}`)
  }

  const buf = await fetch(match[1]).then((r) => {
    if (!r.ok) throw new Error(`font ${match[1]} -> ${r.status}`)
    return r.arrayBuffer()
  })

  /**
   * Check the sfnt magic number, because a woff2 would load fine here and then
   * fail inside Satori with an opaque error. TrueType starts with 00 01 00 00 or
   * "true"/"ttcf"; OpenType with "OTTO"; woff/woff2 with "wOFF"/"wOF2".
   */
  const head = Buffer.from(buf.slice(0, 4))
  const tag = head.toString('latin1')
  const isTrueType =
    head.equals(Buffer.from([0x00, 0x01, 0x00, 0x00])) || tag === 'true' || tag === 'ttcf'
  const isOpenType = tag === 'OTTO'
  if (!isTrueType && !isOpenType) {
    throw new Error(
      `${family} ${weight} came back as "${tag}" (likely woff2), which Satori cannot read.`,
    )
  }

  writeFileSync(dest, Buffer.from(buf))
  console.log(`${file}: ${(buf.byteLength / 1024).toFixed(1)} KB (${isOpenType ? 'otf' : 'ttf'})`)
}

console.log('done')
