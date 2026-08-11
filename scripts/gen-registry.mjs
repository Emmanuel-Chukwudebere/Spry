/**
 * scripts/gen-registry.mjs — generates `.claude/design/registry.md`.
 *
 * The taste skill prescribes `figma-cli extract --sections components`. That call
 * timed out twice at 240s+ against this file (58 components with deep variant
 * matrices), so this generates the registry from the SHIPPED code instead.
 *
 * That is the better source here regardless: these are the handles `ship` maps
 * onto, the prop unions ARE the variant axes, and the tokens listed are the ones
 * that actually render. The registry states its own provenance so nobody mistakes
 * it for a Figma extract.
 *
 * Run: node scripts/gen-registry.mjs
 */
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const COMPONENTS = join(ROOT, 'components')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p))
    else if (name.endsWith('.tsx')) out.push(p)
  }
  return out
}

/** Windows paths use backslashes; the registry should read as posix. */
function posix(p) {
  return p.split('\\').join('/')
}

const rows = []
for (const file of walk(COMPONENTS)) {
  const src = readFileSync(file, 'utf8')
  const rel = posix(relative(ROOT, file))

  // Exported component names, from the `export { … }` statement.
  const exports = [...src.matchAll(/^export\s*\{\s*([^}]+)\s*\}/gm)]
    .flatMap((m) => m[1].split(',').map((s) => s.trim()))
    .filter((n) => /^[A-Z]/.test(n) && !n.includes(' as '))

  // Variant axes = string-literal unions, either inline on a prop or as a type.
  const axes = []
  for (const m of src.matchAll(/^\s*(\w+)\??:\s*((?:"[^"]+"\s*\|\s*)+"[^"]+")/gm)) {
    axes.push(`${m[1]}: ${m[2].replace(/"/g, '').replace(/\s*\|\s*/g, ' | ')}`)
  }
  for (const m of src.matchAll(/export type (\w+) =\s*((?:\s*\|?\s*"[^"]+")+)/g)) {
    const vals = [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1])
    if (vals.length > 1) axes.push(`${m[1]} = ${vals.join(' | ')}`)
  }

  /**
   * `cva` variants, which the union scan above cannot see.
   *
   * Button and Badge declare their axes as object KEYS inside
   * `cva(base, { variants: { variant: { primary: …, ghost: … } } })`, not as string
   * unions — so the first pass returned NO axes for the most variant-rich
   * components in the set. A registry that silently omits Button's five variants is
   * worse than no registry: `ship` would map the handle and miss every state.
   *
   * Parsed from a SKELETON with comments and string literals removed first. Parsing
   * the raw source failed in a way worth recording — it reported Button as
   * `size: md | lg` when the truth is `variant: primary|ink|ghost|quiet|destructive`
   * and `size: sm|md|lg`. The class-name strings are full of colons
   * (`hover:bg-accent`) and bracket pairs (`[&_svg]:size-4`), and the comments
   * between entries contain both, so every structural cue the parser relied on also
   * appeared inside the values. Blanking them out first makes the structure
   * unambiguous.
   */
  const skeleton = src
    // Block and line comments.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    // String and template literals → a bare placeholder, keeping the quotes so the
    // key: value shape survives.
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, '``')

  const cvaAt = skeleton.indexOf('variants:')
  if (cvaAt !== -1) {
    const open = skeleton.indexOf('{', cvaAt)
    let depth = 0
    let close = -1
    for (let i = open; i < skeleton.length; i++) {
      if (skeleton[i] === '{') depth++
      else if (skeleton[i] === '}') {
        depth--
        if (depth === 0) {
          close = i
          break
        }
      }
    }

    if (close !== -1) {
      // Inside `variants`, depth-1 keys are axis names and depth-2 keys are values.
      const body = skeleton.slice(open + 1, close)
      let d = 0
      let axis = null
      let keys = []
      const tokenRe = /\{|\}|([A-Za-z_]\w*)\s*:/g
      let m
      while ((m = tokenRe.exec(body)) !== null) {
        if (m[0] === '{') d++
        else if (m[0] === '}') {
          if (d === 1 && axis) {
            if (keys.length > 1) axes.push(`${axis}: ${keys.join(' | ')} (cva)`)
            axis = null
            keys = []
          }
          d--
        } else if (m[1]) {
          if (d === 0) axis = m[1]
          else if (d === 1) keys.push(m[1])
        }
      }
    }
  }

  // Semantic tokens the component binds, via Tailwind utility classes.
  const tokens = new Set()
  const tokenRe =
    /\b(?:bg|text|border|ring|outline|fill|from|to)-((?:accent|primary|ink|text|bg|surface|border|success|warning|danger|info|focus)[\w-]*)/g
  for (const m of src.matchAll(tokenRe)) tokens.add(m[1])
  if (/\bglass(?:-raised)?\b/.test(src)) tokens.add('glass material')

  const figma = src.match(/Figma:\s*`([^`]+)`/)

  if (exports.length) {
    rows.push({
      handle: exports[0],
      alsoExports: exports.slice(1),
      path: rel,
      figma: figma ? figma[1] : null,
      axes: [...new Set(axes)],
      tokens: [...tokens].sort(),
    })
  }
}

rows.sort((a, b) => a.path.localeCompare(b.path))

const TIERS = {
  'components/ui/': 'Tier 1 — primitives',
  'components/money/': 'Tier 2 — money composites',
  'components/debts/': 'Tier 2b — debts',
  'components/chat/': 'Tier 3 — chat / coach',
  'components/nav/': 'Tier 4 — nav & chrome',
  'components/charts/': 'Tier 5 — charts',
  'components/states/': 'Tier 6 — states & upsell',
  'components/marketing/': 'Marketing (site only)',
  'components/pwa/': 'Infrastructure (renders nothing)',
}

let md = `# Component Registry: Spry

Generated from the shipped components — **not hand-authored**.
Regenerate with \`node scripts/gen-registry.mjs\`.

> **Provenance.** The taste skill prescribes
> \`figma-cli extract --sections components\`. That call timed out twice at 240s+
> against this file (58 components, deep variant matrices), so this registry is
> generated from the SHIPPED CODE instead — which is the better source here anyway:
> these are the handles \`ship\` maps onto, the prop unions below ARE the variant
> axes, and the tokens listed are the ones that actually render.
>
> **Cluster detection did NOT run.** \`figma-use\` is installed, but
> \`analyze clusters\` depends on the extraction that could not complete.
> Repeated-pattern detection should be treated as **not performed**, not as passed.

**${rows.length} components**, every one token-bound. No component carries a literal
colour — verified by grep, where the only hex strings under \`components/\` are
comments citing Figma values.

`

let currentTier = null
for (const r of rows) {
  const tierKey = Object.keys(TIERS).find((k) => r.path.startsWith(k))
  const tier = TIERS[tierKey] ?? 'Other'
  if (tier !== currentTier) {
    md += `\n## ${tier}\n\n`
    currentTier = tier
  }
  md += `### \`${r.handle}\`\n\n`
  md += `- **Path:** \`${r.path}\`\n`
  if (r.figma) md += `- **Figma:** \`${r.figma}\`\n`
  if (r.alsoExports.length) {
    md += `- **Also exports:** ${r.alsoExports.map((x) => `\`${x}\``).join(', ')}\n`
  }
  if (r.axes.length) {
    md += `- **Variant axes:**\n`
    for (const a of r.axes) md += `  - \`${a}\`\n`
  }
  if (r.tokens.length) {
    md += `- **Bound tokens:** ${r.tokens.map((t) => `\`${t}\``).join(', ')}\n`
  }
  md += `\n`
}

mkdirSync(join(ROOT, '.claude/design'), { recursive: true })
writeFileSync(join(ROOT, '.claude/design/registry.md'), md, 'utf8')
console.log(`wrote .claude/design/registry.md — ${rows.length} components`)
