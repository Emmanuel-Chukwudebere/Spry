/**
 * scripts/fix-image-mime.mjs — thread the real image MIME type through the receipt path.
 *
 * THE BUG. `imageContent(text, base64, mime = 'image/png')` and nothing ever passed the third
 * argument, so every uploaded photo was sent to the vision model as `data:image/png;base64,…`
 * regardless of what it actually was. A JPEG from a phone camera — which is what a receipt photo
 * always is — arrived mislabelled.
 *
 * WHY IT WAS WORSE THAN A FAILED READ. The model could not decode the image, but the text half of the
 * prompt still said "Extract transaction data from this receipt image" and the system prompt still
 * listed the user's categories. So instead of refusing, it INVENTED a plausible UK grocery
 * transaction and returned it with high confidence. On a page whose entire argument is that every
 * figure is traceable, a fabricated row presented as an extraction is the worst possible defect.
 *
 * Also removes the fixture merchant that collided with the demo's own sample text, so a name
 * appearing in a capture result can only have come from the capture.
 */
import { readFileSync, writeFileSync } from 'node:fs'

let ok = true

function patch(path, edits) {
  let src = readFileSync(path, 'utf8')
  for (const [from, to, label] of edits) {
    if (!src.includes(from)) {
      console.error('MISS:', path, label)
      ok = false
      continue
    }
    src = src.replace(from, to)
  }
  writeFileSync(path, src, 'utf8')
}

// ---------------------------------------------------------------------------
// 1. extractFromImage takes the mime type
// ---------------------------------------------------------------------------
patch('lib/ai/extract.ts', [
  [
    `export async function extractFromImage(
  base64: string,
  ctx: ExtractContext,
  deps: ExtractDeps = {},
): Promise<ExtractedTransaction[]> {`,
    `export async function extractFromImage(
  base64: string,
  ctx: ExtractContext,
  deps: ExtractDeps = {},
  /**
   * The image's ACTUAL media type.
   *
   * Defaulted to PNG for backwards compatibility, but callers must pass it. Every receipt photo is a
   * JPEG, and \`imageContent\` builds a data URL from this string — so leaving it at the default sent
   * every phone photo to the vision model mislabelled. The model then could not decode it, and
   * instead of failing it answered the text half of the prompt alone and INVENTED a plausible
   * transaction. A fabricated row returned as an extraction is worse than an error.
   */
  mimeType = 'image/png',
): Promise<ExtractedTransaction[]> {`,
    'extractFromImage signature',
  ],
  [
    `  const visionParts: ContentPart[] = imageContent(
    'Extract transaction data from this receipt image.',
    base64,
  )`,
    `  const visionParts: ContentPart[] = imageContent(
    'Extract transaction data from this receipt image.',
    base64,
    mimeType,
  )`,
    'imageContent call',
  ],
])

// ---------------------------------------------------------------------------
// 2. The pipeline carries it on the raw capture
// ---------------------------------------------------------------------------
patch('lib/ingest/pipeline.ts', [
  [
    `  /** Base64-encoded image for the receipt channel. */
  imageBase64?: string`,
    `  /** Base64-encoded image for the receipt channel. */
  imageBase64?: string
  /**
   * The image's media type, e.g. 'image/jpeg'. Required in practice for the receipt channel: the
   * vision request embeds it in a data URL, and a wrong one makes the image undecodable — after
   * which the model answers the prompt's text half alone and invents a transaction rather than
   * failing.
   */
  imageMimeType?: string`,
    'RawCapture.imageMimeType',
  ],
  [
    `type ImageExtractor = (
  base64: string,
  ctx: ExtractContext,
) => Promise<ExtractedTransaction[]>`,
    `type ImageExtractor = (
  base64: string,
  ctx: ExtractContext,
  deps?: Record<string, unknown>,
  mimeType?: string,
) => Promise<ExtractedTransaction[]>`,
    'ImageExtractor type',
  ],
  [
    `      extracted = await extractImage(raw.imageBase64, extractCtx)`,
    `      extracted = await extractImage(
        raw.imageBase64,
        extractCtx,
        undefined,
        raw.imageMimeType ?? 'image/jpeg',
      )`,
    'extractImage call',
  ],
])

// ---------------------------------------------------------------------------
// 3. The demo route passes what the browser reported
// ---------------------------------------------------------------------------
patch('app/api/demo/capture/route.ts', [
  [
    `    return runPipeline(
      { userId: 'demo', channel: 'receipt', imageBase64: fileBase64 },`,
    `    return runPipeline(
      { userId: 'demo', channel: 'receipt', imageBase64: fileBase64, imageMimeType: mimeType },`,
    'demo receipt capture',
  ],
])

// ---------------------------------------------------------------------------
// 4. Remove the fixture merchant that collides with the sample text
// ---------------------------------------------------------------------------
patch('lib/demo/dataset.ts', [
  [
    `  { name: 'Tesco Express', categoryId: 'cat-groceries', typicalMinor: 1_240, spreadMinor: 780 },`,
    `  /* Deliberately NOT Tesco. The first sample alert is a Tesco purchase, and having the same
     merchant in the twelve-month fixture made a capture result impossible to tell apart from history
     — on a page arguing that every figure is traceable, that ambiguity is the whole problem. A name
     that appears in a capture panel can now only have come from the capture. */
  { name: 'Co-op Food', categoryId: 'cat-groceries', typicalMinor: 1_240, spreadMinor: 780 },`,
    'fixture merchant collision',
  ],
])

console.log(ok ? 'image-mime fix applied' : 'image-mime fix had misses')
process.exit(ok ? 0 : 1)
