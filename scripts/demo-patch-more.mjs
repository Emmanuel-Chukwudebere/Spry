/**
 * scripts/demo-patch-more.mjs — add the "more than this" section, and fix the Button variant.
 *
 * The assistant section stays: it IS the agent, and the page shows its read half honestly. What it
 * cannot show is everything that needs a database, a scheduler, a real inbox, or a second user — so
 * that gets named rather than implied.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'app/quid-demo/quid-demo-client.tsx'
let src = readFileSync(path, 'utf8')
let ok = true

function sub(from, to, label) {
  if (!src.includes(from)) {
    console.error('MISS:', label)
    ok = false
    return
  }
  src = src.replace(from, to)
}

// `secondary` is not a Button variant in this DS — the quiet one is `quiet`.
src = src.split(`<Button variant="secondary" onClick={() => fileInput.current?.click()}>`).join(
  `<Button variant="quiet" onClick={() => fileInput.current?.click()}>`,
)
src = src.split(`<Button variant="secondary" onClick={() => cameraInput.current?.click()}>`).join(
  `<Button variant="quiet" onClick={() => cameraInput.current?.click()}>`,
)

// Widen the assistant section's lede: say plainly that this is the read half.
sub(
  `        lede={
          <>
            The model never sees SQL or a database handle — only typed tools and the results it is
            handed. Under every answer is the audit trail: which tools ran, with what arguments, and
            exactly what came back. That is the evidence, not a reconstruction of it.
          </>
        }`,
  `        lede={
          <>
            The model never sees SQL or a database handle — only typed tools and the results it is
            handed. Under every answer is the audit trail: which tools ran, with what arguments, and
            exactly what came back. That is the evidence, not a reconstruction of it.
            <br />
            <br />
            This is the assistant&rsquo;s <strong className="text-text">read half</strong> — nine tools
            that answer questions. It can also be given tools that change things, and that half is
            built with a gate in front of it. What is missing from this page, and why, is listed below.
          </>
        }`,
  'assistant lede',
)

// The new section, dropped in immediately before "Where it fits".
sub(
  `      {/* ── 6. Where it fits ──────────────────────────────────────────────── */}`,
  `      {/* ── 6. What is not on this page ───────────────────────────────────── */}
      <Section
        eyebrow="There is more to this"
        title="Built, tested, and not shown above."
        lede={
          <>
            Most of what is missing needs something a link and a fixture cannot honestly fake — a
            database, a scheduler, a real inbox, or a second person. So each one says why it is absent
            and where to read it, rather than asking to be taken on trust.
          </>
        }
      >
        <div className="grid gap-3 md:grid-cols-2">
          {NOT_SHOWN.map((item) => (
            <Card key={item.title} className="flex flex-col gap-2.5 p-4">
              <h3 className="text-label-lg text-text">{item.title}</h3>
              <p className="text-body-sm text-text-muted">{item.body}</p>
              <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-2.5">
                <span className="text-caption text-text-muted italic">{item.why}</span>
                <code className="text-caption text-text-faint">{item.where}</code>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      {/* ── 7. Where it fits ──────────────────────────────────────────────── */}`,
  'not-shown section',
)

writeFileSync(path, src, 'utf8')
console.log(ok ? 'more-section patch applied' : 'more-section patch had misses')
process.exit(ok ? 0 : 1)
