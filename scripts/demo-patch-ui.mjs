/**
 * scripts/demo-patch-ui.mjs — one-off surgical edits to app/quid-demo/quid-demo-client.tsx.
 *
 * Adds the receipt/camera/PDF input path and the locked-statement result panel, and replaces the live
 * assistant section with a description of it. Written as a script rather than done by hand because it
 * is a dozen exact replacements in one 1,300-line file, and a missed anchor should fail loudly rather
 * than half-apply.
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

// ---------------------------------------------------------------------------
// 1. Input panel — upload + camera
// ---------------------------------------------------------------------------

sub(
  `            <Textarea
              label="Raw capture"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder="Paste a bank alert, or type what you spent…"
              className="font-mono text-body-sm"
            />

            <div className="flex items-center gap-3">
              <Button onClick={() => void capture(text)} disabled={capturing || !text.trim()}>
                {capturing ? 'Reading…' : 'Capture'}
              </Button>`,
  `            <Textarea
              label="Raw capture"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              placeholder="Paste a bank alert, or type what you spent…"
              className="font-mono text-body-sm"
              disabled={Boolean(picked)}
              helperText={picked ? 'A file is attached — clear it to type instead.' : undefined}
            />

            <Divider />

            {/* Two inputs, not one. \`capture="environment"\` opens the rear camera on a phone; on a
                desktop the same attribute degrades silently to an ordinary picker, which is why the
                file button exists separately rather than relying on it. */}
            <input
              ref={fileInput}
              type="file"
              accept="image/*,application/pdf"
              className="sr-only"
              onChange={(e) => void pickFile(e.target.files?.[0])}
            />
            <input
              ref={cameraInput}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => void pickFile(e.target.files?.[0])}
            />

            <div className="flex flex-col gap-2">
              <span className="text-label text-text">Or send a file</span>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => fileInput.current?.click()}>
                  <Icon name="gallery" className="size-4" />
                  Receipt or statement
                </Button>
                <Button variant="secondary" onClick={() => cameraInput.current?.click()}>
                  <Icon name="camera" className="size-4" />
                  Use camera
                </Button>
              </div>
              <span className="text-caption text-text-muted">
                A photo or screenshot goes to the vision extractor. A PDF is checked for a password
                first — Spry never asks for one.
              </span>
            </div>

            {picked && (
              <div className="flex items-center gap-3 rounded-xl border border-border bg-bg-elevated p-3">
                <AttachmentPreview
                  type={picked.mimeType === 'application/pdf' ? 'document' : 'image'}
                  src={picked.previewUrl ?? undefined}
                  name={picked.name}
                  onRemove={clearPick}
                />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-label text-text">{picked.name}</span>
                  <span className="text-caption text-text-muted">
                    {(picked.sizeBytes / 1024).toFixed(0)} KB · {picked.mimeType}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              <Button
                onClick={() => void capture()}
                disabled={capturing || (!text.trim() && !picked)}
              >
                {capturing ? 'Reading…' : picked ? 'Read this file' : 'Capture'}
              </Button>`,
  'input panel',
)

// ---------------------------------------------------------------------------
// 2. CapturePanel — the locked-statement outcome
// ---------------------------------------------------------------------------

sub(
  `          <CapturePanel report={report} capturing={capturing} currency={currency} />`,
  `          <CapturePanel
            report={report}
            locked={locked}
            capturing={capturing}
            currency={currency}
          />`,
  'CapturePanel call',
)

sub(
  `function CapturePanel({
  report,
  capturing,
  currency,
}: {
  report: CaptureReport | null
  capturing: boolean
  currency: string
}) {`,
  `function CapturePanel({
  report,
  locked,
  capturing,
  currency,
}: {
  report: CaptureReport | null
  locked: LockedReport | null
  capturing: boolean
  currency: string
}) {`,
  'CapturePanel signature',
)

sub(
  `  if (!report) {
    return (
      <Panel title="What the pipeline did" note="Capture something and this fills in.">`,
  `  /**
   * A LOCKED STATEMENT — the strongest thing on this panel, because it is the case every other
   * product handles by failing.
   *
   * Nothing was sent to a model: the check runs on the file's own bytes, before any spend. And the
   * reply is not "could not read file", it is the routes that DO work, in the app's own words, from
   * the same module the email path uses.
   */
  if (locked) {
    return (
      <Panel title="What the pipeline did">
        <div className="flex items-start gap-2 rounded-xl border border-info-border bg-info-surface p-3">
          <Icon name="lock" className="mt-0.5 size-4 shrink-0 text-info-text" />
          <div className="flex flex-col gap-1">
            <span className="text-label text-info-text">
              {locked.filename} is password-protected
            </span>
            <span className="text-body-sm text-info-text">
              Detected from the file&rsquo;s own bytes, before anything was sent to a model. Spry never
              asks for a statement password — so instead of failing, it answers.
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-bg-elevated p-3">
          <p className="whitespace-pre-line text-body-sm text-text">{locked.message}</p>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-label text-text">The routes it offers</span>
          {locked.routes.map((r) => (
            <div key={r.id} className="flex items-start gap-2">
              <Icon
                name={r.recommended ? 'tick-circle' : 'arrow-right'}
                className={cn(
                  'mt-0.5 size-4 shrink-0',
                  r.recommended ? 'text-success-text' : 'text-text-faint',
                )}
              />
              <div className="flex min-w-0 flex-col">
                <span className="text-label text-text">
                  {r.title}
                  {r.recommended && (
                    <span className="text-caption text-success-text"> · recommended</span>
                  )}
                </span>
                <span className="text-caption text-text-muted">{r.detail}</span>
              </div>
            </div>
          ))}
        </div>

        <p className="text-caption text-text-faint">
          In the live app this copy is delivered INTO the conversation, not returned to the webhook
          that received the email. Producing the guidance and delivering it are two different things,
          and only the second one is a feature.
        </p>
      </Panel>
    )
  }

  if (!report) {
    return (
      <Panel title="What the pipeline did" note="Capture something and this fills in.">`,
  'locked branch',
)

sub(
  `          <p className="text-body-sm text-text-muted">
            You will see the extracted transaction, the category it was mapped to, the confidence
            score, whether it was saved or held for review, and the deduplication verdict — the same
            fields the append-only capture log stores in production.
          </p>`,
  `          <p className="text-body-sm text-text-muted">
            You will see the extracted transaction, the category it was mapped to, the confidence
            score, whether it was saved or held for review, and the deduplication verdict — the same
            fields the append-only capture log stores in production.
          </p>
          <p className="text-body-sm text-text-muted">
            Text runs the alert-decoding extractor. A photo runs the vision one. A PDF is checked for
            a password before anything is spent on reading it.
          </p>`,
  'empty-state copy',
)

sub(
  `        <Metric label="Round trip" value={\`\${(report.elapsedMs / 1000).toFixed(1)}s\`} hint={report.model} />`,
  `        <Metric
          label="Round trip"
          value={\`\${(report.elapsedMs / 1000).toFixed(1)}s\`}
          hint={\`\${report.model} · \${report.channel === 'receipt' ? 'vision' : 'text'}\`}
        />`,
  'round-trip metric',
)

writeFileSync(path, src, 'utf8')
console.log(ok ? 'ui patch applied' : 'ui patch had misses')
process.exit(ok ? 0 : 1)
