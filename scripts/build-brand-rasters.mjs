/**
 * scripts/build-brand-rasters.mjs
 *
 * Rasterises the brand SVGs into the two things SVG cannot do:
 *
 *   1. public/brand/spry-wordmark-light.png — for EMAIL. No major mail client
 *      renders SVG (Gmail, Outlook and Yahoo all drop it), so the confirmation
 *      email needs a PNG at 2× for retina.
 *   2. app/favicon.ico + app/apple-icon.png — for the TAB. Written through the
 *      App Router file conventions so Next serves them itself; `metadata.icons`
 *      with a `media` attribute does not work (see app/layout.tsx).
 *
 * The favicon art is the DARK variant (white mark + blue) on a near-black plate,
 * because an .ico is a single file with no theme awareness: the light art's
 * near-black glyph vanishes against a dark tab strip, while a dark plate reads
 * on both. app/icon.svg carries the theme-aware version for browsers that
 * support it.
 *
 * Run: node scripts/build-brand-rasters.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const p = (...parts) => join(root, ...parts)

// ---------------------------------------------------------------------------
// 1. Email wordmark
// ---------------------------------------------------------------------------

// 28px tall in the email, at 2× for retina. Width follows the 284×79 viewBox.
const MAIL_H = 56
const MAIL_W = Math.round((284 / 79) * MAIL_H)

await sharp(p('public/brand/spry-wordmark-light.svg'))
  .resize({ width: MAIL_W, height: MAIL_H, fit: 'contain', background: '#ffffff' })
  .flatten({ background: '#ffffff' }) // the email card is white; no alpha needed
  .png()
  .toFile(p('public/brand/spry-wordmark-light.png'))

console.log(`wordmark png: ${MAIL_W}x${MAIL_H}`)

// ---------------------------------------------------------------------------
// 2. Favicon art — the icon mark, squared and padded, on a plate
// ---------------------------------------------------------------------------

/**
 * The icon SVG's viewBox is `193 202 114 95` — the art's own tight bounds, and
 * not square. Centring it in a square box with padding, rather than letting
 * `fit: contain` do it, keeps the optical centre right: the mark is wider than
 * it is tall, so a naive fit leaves it hugging the top and bottom edges.
 */
const ART = { x: 193, y: 202, w: 114, h: 95 }
const PAD = 0.18 // share of the side left as breathing room around the mark

function squareIconSvg(markFill) {
  const side = Math.max(ART.w, ART.h) / (1 - PAD * 2)
  const cx = ART.x + ART.w / 2
  const cy = ART.y + ART.h / 2
  const box = `${cx - side / 2} ${cy - side / 2} ${side} ${side}`

  const source = readFileSync(p('public/brand/spry-icon-light.svg'), 'utf8')
  // Keep the paths, drop the original <svg> wrapper, restate the viewBox.
  const paths = source
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .trim()
    // The light art's dark glyph is #090C10; recolour just that one.
    .replace(/#090C10/gi, markFill)

  return { paths, box, side }
}

/** Plate colour: the DS `text` token (#0a0a0b), i.e. the brand's near-black. */
const PLATE = '#0a0a0b'
const { paths, box } = squareIconSvg('#FDFDFD')

const platedSvg = `<svg viewBox="${box}" xmlns="http://www.w3.org/2000/svg">
<rect x="${box.split(' ')[0]}" y="${box.split(' ')[1]}" width="${box.split(' ')[2]}" height="${box.split(' ')[3]}" fill="${PLATE}"/>
${paths}
</svg>`

async function platedPng(size) {
  return sharp(Buffer.from(platedSvg)).resize(size, size).png().toBuffer()
}

// --- apple-icon: 180×180, no transparency (iOS composites onto white). ---
writeFileSync(p('app/apple-icon.png'), await platedPng(180))
console.log('apple-icon.png: 180x180')

// --- favicon.ico: 16/32/48, the sizes browsers actually pick from. ---
const ICO_SIZES = [16, 32, 48]
const pngs = await Promise.all(ICO_SIZES.map(platedPng))

/**
 * Minimal ICO container. An .ico is a 6-byte ICONDIR, then one 16-byte
 * ICONDIRENTRY per image, then the payloads. PNG payloads are valid inside an
 * ICO and supported everywhere current — no BMP encoding needed.
 */
function buildIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: 1 = icon
  header.writeUInt16LE(images.length, 4)

  let offset = 6 + images.length * 16
  const entries = []

  for (const { size, data } of images) {
    const e = Buffer.alloc(16)
    e.writeUInt8(size >= 256 ? 0 : size, 0) // width  (0 means 256)
    e.writeUInt8(size >= 256 ? 0 : size, 1) // height
    e.writeUInt8(0, 2) // palette count
    e.writeUInt8(0, 3) // reserved
    e.writeUInt16LE(1, 4) // colour planes
    e.writeUInt16LE(32, 6) // bits per pixel
    e.writeUInt32LE(data.length, 8)
    e.writeUInt32LE(offset, 12)
    entries.push(e)
    offset += data.length
  }

  return Buffer.concat([
    header,
    ...entries,
    ...images.map((i) => i.data),
  ])
}

const ico = buildIco(ICO_SIZES.map((size, i) => ({ size, data: pngs[i] })))
writeFileSync(p('app/favicon.ico'), ico)
console.log(`favicon.ico: ${ICO_SIZES.join('/')} — ${ico.length} bytes`)

// ---------------------------------------------------------------------------
// 3. app/icon.svg — theme-aware, for browsers that honour it
// ---------------------------------------------------------------------------

/**
 * An SVG favicon may carry its own `prefers-color-scheme` query, which Chrome
 * and Firefox both honour — so ONE file reads correctly on a light and a dark
 * tab strip. This is the mechanism that `metadata.icons`'s `media` attribute is
 * usually mistaken for; that attribute is ignored by every current browser.
 *
 * No plate here: on a tab strip the mark should sit on the browser's own
 * surface, and the fill flips instead.
 */
const { paths: bare, box: bareBox } = squareIconSvg('#090C10')
const themedSvg = `<svg viewBox="${bareBox}" xmlns="http://www.w3.org/2000/svg">
  <style>
    .mark { fill: #090C10 }
    @media (prefers-color-scheme: dark) { .mark { fill: #FDFDFD } }
  </style>
${bare.replace('fill="#090C10"', 'class="mark"')}
</svg>
`
writeFileSync(p('app/icon.svg'), themedSvg)
console.log('icon.svg: theme-aware')

// ---------------------------------------------------------------------------
// 4. PWA install icons — public/icons/*.png
// ---------------------------------------------------------------------------

/**
 * The manifest needs raster icons at 192 and 512; Chrome will refuse to treat the
 * app as installable without them, which is why the landing page's "Install app"
 * CTA currently has nothing to install.
 *
 * TWO VARIANTS PER SIZE, and the difference matters:
 *
 *   `any`       the plated square, used as-is. Same art as the favicon.
 *   `maskable`  the same mark inside a much larger safe area.
 *
 * Android crops a maskable icon to whatever shape the launcher uses — circle,
 * squircle, teardrop, rounded square — and it guarantees only the middle ~80% of
 * the canvas (a circle of diameter 0.8 × side) survives. Handing it the `any`
 * icon means the mark's edges get shaved off on a circular launcher. So the
 * maskable variant re-renders with much heavier padding rather than resizing the
 * finished PNG: padding added around an existing raster would scale the mark's
 * own pixels, whereas re-rendering from the SVG keeps it sharp at every size.
 */
const MASKABLE_PAD = 0.32 // vs PAD 0.18 for `any` — clears Android's safe zone

function maskableSvg() {
  const side = Math.max(ART.w, ART.h) / (1 - MASKABLE_PAD * 2)
  const cx = ART.x + ART.w / 2
  const cy = ART.y + ART.h / 2
  const box = `${cx - side / 2} ${cy - side / 2} ${side} ${side}`
  const [x, y, w, h] = box.split(' ')

  // Reuse the white-on-near-black art from the plated variant.
  return `<svg viewBox="${box}" xmlns="http://www.w3.org/2000/svg">
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PLATE}"/>
${paths}
</svg>`
}

const maskableMarkup = maskableSvg()
mkdirSync(p('public/icons'), { recursive: true })

for (const size of [192, 512]) {
  writeFileSync(p(`public/icons/icon-${size}.png`), await platedPng(size))
  writeFileSync(
    p(`public/icons/maskable-${size}.png`),
    await sharp(Buffer.from(maskableMarkup)).resize(size, size).png().toBuffer(),
  )
  console.log(`icons: icon-${size}.png + maskable-${size}.png`)
}
