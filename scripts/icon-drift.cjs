/**
 * scripts/icon-drift.cjs — does the icon map still cover the Figma file?
 *
 *     figma-cli eval -f scripts/check-icons.js > icons.json
 *     node scripts/icon-drift.cjs icons.json
 *
 * Compares the glyphs the Figma file actually uses against the `ICONS` allowlist
 * in `components/ui/icon.tsx`, and reports both directions:
 *
 *   MISSING  a glyph Figma uses that the map lacks. This is the one that bites:
 *            add a component in Figma with a new glyph and the map silently
 *            can't express it, so whoever ports it reaches for a near-miss.
 *   UNUSED   a mapped glyph nothing in Figma references any more. Harmless, but
 *            worth pruning so the allowlist keeps describing the real system.
 *
 * Exits 1 on MISSING so this can gate CI. UNUSED is reported, never fatal.
 */
const fs = require('fs')
const path = require('path')

const dumpPath = process.argv[2]
if (!dumpPath) {
  console.error('usage: node scripts/icon-drift.cjs <check-icons output.json>')
  process.exit(2)
}

const dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'))
if (dump.error) {
  console.error(`figma dump failed: ${dump.error}`)
  process.exit(2)
}

const iconSrc = fs.readFileSync(
  path.join(__dirname, '..', 'components', 'ui', 'icon.tsx'),
  'utf8',
)

// Pull the keys out of the ICONS object literal. Quoted ("send-2") and bare
// (add, calendar) keys both appear, so match either form.
const mapBody = iconSrc.slice(
  iconSrc.indexOf('export const ICONS = {'),
  iconSrc.indexOf('} as const satisfies'),
)
const mapped = new Set()
for (const m of mapBody.matchAll(/^\s*(?:"([^"]+)"|([A-Za-z][\w-]*)):/gm)) {
  mapped.add(m[1] ?? m[2])
}

// Figma has a typo'd slug (`send-sqaure-2`); icon.tsx maps the corrected spelling.
const SLUG_FIXUPS = { 'send-sqaure-2': 'send-square-2' }
const used = new Map()
for (const g of dump.glyphs) {
  used.set(SLUG_FIXUPS[g.slug] ?? g.slug, g)
}

const missing = [...used.keys()].filter((s) => !mapped.has(s)).sort()
// Glyphs the app needs but the static design has no frame for (spinners etc.)
// are marked APP-ONLY in icon.tsx; don't report those as unused.
const appOnly = new Set(
  [...mapBody.matchAll(/APP-ONLY[\s\S]{0,120}?\n\s*(?:"([^"]+)"|([A-Za-z][\w-]*)):/g)].map(
    (m) => m[1] ?? m[2],
  ),
)
const unused = [...mapped]
  .filter((s) => !used.has(s) && !appOnly.has(s))
  .sort()

console.log(`figma glyphs: ${used.size}   mapped: ${mapped.size}`)

if (missing.length) {
  console.log(`\nMISSING from ICONS (${missing.length}):`)
  for (const slug of missing) {
    const g = used.get(slug)
    console.log(
      `  ${slug}  [${g.weights.join('/')}]  x${g.count}  <- ${g.usedBy.join(', ')}`,
    )
  }
}

if (unused.length) {
  console.log(`\nUNUSED in Figma (${unused.length}): ${unused.join(', ')}`)
}

if (!missing.length && !unused.length) console.log('\nIn sync.')

process.exit(missing.length ? 1 : 0)
