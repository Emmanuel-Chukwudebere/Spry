/**
 * app/quid-demo/quid-demo-client.tsx — the interactive demo surface.
 *
 * Composed entirely from the design system in `components/`, so what a reader sees is what ships.
 * Nothing here is a mock: the capture panel calls the real ingestion pipeline, the figures come from
 * the real insight services, the assistant is the real agent, and the exchange rate is live.
 *
 * ── THE ONE STRUCTURAL DECISION ──────────────────────────────────────────────
 * The page reads top to bottom as a single argument, and each section has to earn the next one:
 *
 *   1. the claim, in one paragraph
 *   2. CAPTURE — paste an alert, watch it become a typed transaction (the centrepiece)
 *   3. the ledger that just changed
 *   4. what can be said about it — including the things nobody declared
 *   5. the assistant, with its evidence shown
 *   6. where it fits, quoting the reader's own published constraints
 *   7. the guardrails, then the caveats
 *
 * Sections 2 and 5 are the only ones that prove anything. Everything else is framing, and is kept
 * short enough that a reader who scrolls straight to the textarea loses nothing.
 *
 * Money is formatted HERE and only here — minor units the whole way through the stack, an explicit
 * currency at the very last step. Never a default that silently means dollars.
 */
'use client'

import * as React from 'react'

import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Divider } from '@/components/ui/divider'
import { Icon, type IconName } from '@/components/ui/icon'
import { Logo } from '@/components/ui/logo'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { BalanceHero } from '@/components/money/balance-hero'
import { BudgetBar, type BudgetState } from '@/components/money/budget-bar'
import { GoalCard } from '@/components/money/goal-card'
import { StatCard } from '@/components/money/stat-card'
import { TxnRow } from '@/components/money/txn-row'
import { BarTrend } from '@/components/charts/bar-trend'
import { DonutSpend } from '@/components/charts/donut-spend'
import { MessageBubble } from '@/components/chat/message-bubble'
import { SuggestedPrompt } from '@/components/chat/suggested-prompt'
import { TypingIndicator } from '@/components/chat/typing-indicator'
import { ActivityLine } from '@/components/chat/activity-line'
import { AttachmentPreview } from '@/components/chat/attachment-preview'
import { ASK, GUARDRAILS, HONESTY, NOT_SHOWN, TARGET, THESIS, WEDGE } from '@/lib/demo/pitch'
import type { CoachArtifact } from '@/lib/coach/agent'
import type { DemoState } from '@/lib/demo/service'
import type { DemoCapturedTxn } from '@/lib/demo/store'
import { DEFAULT_HOME, type DemoHome, type DemoSample } from '@/lib/demo/dataset'

// ---------------------------------------------------------------------------
// Wire types (mirroring the demo routes' responses)
// ---------------------------------------------------------------------------

interface CaptureReport {
  elapsedMs: number
  model: string
  /** Which extractor ran — 'sms' for text, 'receipt' for the vision path. */
  channel: string
  sourceLabel: string
  confidence: number | null
  extracted: number
  autoSaved: number
  heldForReview: number
  duplicatesWithinCapture: number
  duplicatesAgainstLedger: number
  rows: DemoCapturedTxn[]
  duplicates: DemoCapturedTxn[]
}

interface ExecutedToolCall {
  name: string
  args: Record<string, unknown>
  result: unknown
}

interface ChatTurn {
  role: 'user' | 'coach'
  content: string
  toolCalls?: ExecutedToolCall[]
  /**
   * Rich content the assistant produced, rendered as a THREAD SIBLING rather than inside the bubble.
   * A card the assistant produced IS the answer, so it gets the full column width and its own tap
   * target instead of being squeezed into a speech bubble.
   *
   * Every figure in one is derived from a TOOL RESULT, never parsed back out of the prose — reading
   * numbers out of generated text would reintroduce exactly the invention the system prompt forbids.
   */
  artifacts?: CoachArtifact[]
  elapsedMs?: number
}

/**
 * What comes back when an encrypted statement is uploaded.
 *
 * A RESULT, not an error — a locked statement is a normal thing to be sent, and the product decision
 * is that Spry never asks for the password. So the reply is the routes that do work.
 */
interface LockedReport {
  filename: string
  message: string
  routes: readonly { id: string; title: string; detail: string; recommended?: boolean }[]
}

/** A file the user picked, held until it is sent. */
interface PickedFile {
  name: string
  mimeType: string
  sizeBytes: number
  base64: string
  /** Object URL for the thumbnail. Revoked when the pick is replaced or cleared. */
  previewUrl: string | null
}

type Home = DemoHome

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/**
 * Minor units → a formatted string.
 *
 * Currencies whose minor unit is not spent day to day drop their decimals; everything else keeps
 * them, because "£12" for £12.40 is a different number to a person buying lunch.
 */
const ZERO_DECIMAL = new Set(['NGN', 'JPY', 'KRW', 'VND', 'IDR'])

function money(minor: number, currency: string, locale = 'en-GB'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...(ZERO_DECIMAL.has(currency) ? { maximumFractionDigits: 0 } : {}),
  }).format(minor / 100)
}

/** Magnitude only. Direction is carried by the component's icon and label, never by a minus sign. */
function magnitude(minor: number, currency: string, locale = 'en-GB'): string {
  return money(Math.abs(minor), currency, locale)
}

/**
 * The display symbol for a currency — "£", "₹", "₦".
 *
 * Read out of `formatToParts` rather than stripped out of a formatted string with a regular
 * expression, which is what this was first: that version worked for sterling and would have quietly
 * mangled any locale that puts the code after the number or uses a non-breaking space. Asking `Intl`
 * which part is the currency is both shorter and correct everywhere.
 */
function currencySymbol(currency: string, locale = 'en-GB'): string {
  const parts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0)
  return parts.find((p) => p.type === 'currency')?.value ?? currency
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'YYYY-MM' → 'Aug'. */
function monthLabel(key: string): string {
  return MONTHS[Number(key.slice(5, 7)) - 1] ?? key
}

/** 'YYYY-MM-DD' → '19 Aug'. */
function dayLabel(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${monthLabel(iso.slice(0, 7))}`
}

function relativeTime(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`
}

// ---------------------------------------------------------------------------
// Layout primitives
// ---------------------------------------------------------------------------

function Section({
  eyebrow,
  title,
  lede,
  children,
  id,
}: {
  eyebrow: string
  title: string
  lede?: React.ReactNode
  children: React.ReactNode
  id?: string
}) {
  return (
    <section id={id} className="flex w-full flex-col gap-6 border-t border-border py-14">
      <header className="flex max-w-[68ch] flex-col gap-3">
        <span className="text-overline text-accent-text">{eyebrow}</span>
        <h2 className="text-h2 text-text">{title}</h2>
        {lede && <div className="text-body text-text-muted">{lede}</div>}
      </header>
      {children}
    </section>
  )
}

function Panel({
  title,
  note,
  children,
  className,
}: {
  title?: string
  note?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={cn('flex flex-col gap-4 p-5', className)}>
      {title && (
        <div className="flex flex-col gap-1">
          <h3 className="text-label-lg text-text">{title}</h3>
          {note && <p className="text-caption text-text-muted">{note}</p>}
        </div>
      )}
      {children}
    </Card>
  )
}

/** A labelled figure. Used where StatCard's card chrome would be too heavy. */
function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-caption text-text-muted">{label}</span>
      <span className="text-amount-sm tabular-nums text-text">{value}</span>
      {hint && <span className="text-caption text-text-faint">{hint}</span>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const SUGGESTED = [
  'Where did my money go this month?',
  'What am I paying for that I might not need?',
  'Am I going to overspend before the month ends?',
  'How much have I had from home, in rupees?',
]

export interface QuidDemoProps {
  /** Computed on the server, so the first paint is the finished page rather than skeletons. */
  initialState: DemoState
  initialSamples: DemoSample[]
}

export function QuidDemo({ initialState, initialSamples }: QuidDemoProps) {
  const [home, setHome] = React.useState<Home>(DEFAULT_HOME)
  const [captured, setCaptured] = React.useState<DemoCapturedTxn[]>([])
  /* Seeded, never null on first render. The nullable version existed only to describe the gap before
     a mount fetch resolved, and that gap no longer exists. */
  const [state, setState] = React.useState<DemoState>(initialState)
  const [samples, setSamples] = React.useState<DemoSample[]>(initialSamples)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const [text, setText] = React.useState('')
  const [capturing, setCapturing] = React.useState(false)
  const [report, setReport] = React.useState<CaptureReport | null>(null)
  const [captureError, setCaptureError] = React.useState<string | null>(null)

  const [turns, setTurns] = React.useState<ChatTurn[]>([])
  const [question, setQuestion] = React.useState('')
  const [asking, setAsking] = React.useState(false)

  const [picked, setPicked] = React.useState<PickedFile | null>(null)
  const [locked, setLocked] = React.useState<LockedReport | null>(null)
  const fileInput = React.useRef<HTMLInputElement>(null)
  const cameraInput = React.useRef<HTMLInputElement>(null)

  /* Held in state rather than read inline so the "fetched 2 minutes ago" line does not change
     identity on every render — and so the whole page has exactly one clock. */
  const [now, setNow] = React.useState<number>(() => Date.now())
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  /**
   * Fetch the page state.
   *
   * Nothing sets state before the first `await`, deliberately: this is called from a mount effect,
   * and a synchronous `setState` in an effect body triggers the cascading re-render that
   * `react-hooks/set-state-in-effect` exists to stop. `loadError` is therefore cleared on SUCCESS
   * rather than optimistically on entry — which is also the more honest ordering, since an error
   * should survive until something has actually replaced it.
   */
  const load = React.useCallback(async (nextHome: Home, rows: DemoCapturedTxn[]) => {
    try {
      const res = await fetch('/api/demo/state', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ home: nextHome, captured: rows }),
      })
      if (!res.ok) {
        setLoadError(
          res.status === 404
            ? 'This demo is switched off on this deployment (set DEMO_ENABLED).'
            : `The demo could not load (${res.status}).`,
        )
        return
      }
      const body = await res.json()
      setLoadError(null)
      setState(body.state as DemoState)
      setSamples(body.samples as DemoSample[])
      setCaptured(body.captured as DemoCapturedTxn[])
    } catch {
      setLoadError('The demo could not reach its own API. Is the server running?')
    }
  }, [])

  /**
   * Switching persona CLEARS the captures, and that is not tidiness.
   *
   * Rows captured for the other student were extracted against that persona's categories and own
   * accounts, so carrying them over would show transactions mapped to categories the new ledger does
   * not contain — and the assistant would then answer questions about a ledger that could not exist.
   */
  const changeHome = React.useCallback(
    (next: Home) => {
      setHome(next)
      setCaptured([])
      setReport(null)
      setCaptureError(null)
      setLocked(null)
      setTurns([])
      void load(next, [])
    },
    [load],
  )

  /**
   * Read a picked file into base64 for the request.
   *
   * `FileReader` rather than `arrayBuffer()` + a manual encode: the data-URL result is already
   * base64, and the server strips the prefix. Hand-rolling the encode over a 6 MB buffer with
   * `String.fromCharCode(...bytes)` blows the argument limit on exactly the phone photos this is for.
   */
  const readFile = React.useCallback((file: File): Promise<PickedFile> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('read failed'))
      reader.onload = () => {
        const url = String(reader.result ?? '')
        const comma = url.indexOf(',')
        resolve({
          name: file.name || 'photo.jpg',
          /* Some browsers report an empty type for a camera capture. Fall back to the extension, so
             the server's image/pdf routing still has something to go on. */
          mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
          sizeBytes: file.size,
          base64: comma > 0 ? url.slice(comma + 1) : url,
          previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
        })
      }
      reader.readAsDataURL(file)
    })
  }, [])

  const pickFile = React.useCallback(
    async (file: File | undefined | null) => {
      if (!file) return
      setCaptureError(null)
      try {
        const next = await readFile(file)
        /* Revoke the OLD url before replacing it. An object URL pins the whole blob in memory until
           it is revoked, so picking six photos without this keeps six of them alive. */
        setPicked((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl)
          return next
        })
      } catch {
        setCaptureError('That file could not be read.')
      }
    },
    [readFile],
  )

  const clearPick = React.useCallback(() => {
    setPicked((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl)
      return null
    })
    /* Reset the inputs' values too, or picking the SAME file again fires no change event and the
       button appears dead. */
    if (fileInput.current) fileInput.current.value = ''
    if (cameraInput.current) cameraInput.current.value = ''
  }, [])

  async function capture() {
    if (capturing) return
    const value = text.trim()
    if (!picked && !value) return

    setCapturing(true)
    setCaptureError(null)
    setLocked(null)
    try {
      const res = await fetch('/api/demo/capture', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        /* A picked file WINS over typed text. Sending both would make the outcome depend on server
           precedence the person clicking cannot see. */
        body: JSON.stringify(
          picked
            ? { home, captured, fileBase64: picked.base64, filename: picked.name, mimeType: picked.mimeType }
            : { home, captured, text: value },
        ),
      })
      const body = await res.json()

      if (!res.ok) {
        setCaptureError(body?.message ?? `Capture failed (${res.status}).`)
        setReport(null)
        return
      }

      /* An encrypted statement: nothing was extracted and nothing should have been. Report it as its
         own outcome rather than an empty capture, which would read as a failure. */
      if (body.locked) {
        setLocked(body.locked as LockedReport)
        setReport(null)
        clearPick()
        return
      }

      setCaptured(body.captured as DemoCapturedTxn[])
      setState(body.state as DemoState)
      setReport(body.capture as CaptureReport)
      setText('')
      clearPick()
    } catch {
      setCaptureError('The capture request did not complete.')
    } finally {
      setCapturing(false)
    }
  }

  async function ask(raw: string) {
    const value = raw.trim()
    if (!value || asking) return
    const history = turns.map((t) => ({
      role: t.role === 'coach' ? ('assistant' as const) : ('user' as const),
      content: t.content,
    }))
    setTurns((prev) => [...prev, { role: 'user', content: value }])
    setQuestion('')
    setAsking(true)
    try {
      const res = await fetch('/api/demo/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ home, captured, message: value, history }),
      })
      const body = await res.json()
      if (!res.ok) {
        setTurns((prev) => [
          ...prev,
          { role: 'coach', content: body?.message ?? `The assistant could not answer (${res.status}).` },
        ])
        return
      }
      setTurns((prev) => [
        ...prev,
        {
          role: 'coach',
          content: body.text as string,
          toolCalls: body.toolCalls as ExecutedToolCall[],
          artifacts: body.artifacts as CoachArtifact[],
          elapsedMs: body.elapsedMs as number,
        },
      ])
    } catch {
      setTurns((prev) => [...prev, { role: 'coach', content: 'The request did not complete.' }])
    } finally {
      setAsking(false)
    }
  }

  const currency = state.persona.currency

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col px-5 pb-24 sm:px-8">
      <Header />

      {loadError && (
        <Card className="mt-8 flex items-start gap-3 border-danger-border bg-danger-surface p-4">
          <Icon name="warning-2" className="mt-0.5 size-4 text-danger-text" />
          <p className="text-body-sm text-danger-text">{loadError}</p>
        </Card>
      )}

      <Hero />

      <PersonaBar home={home} onHome={changeHome} state={state} />

      {/* ── 2. Capture ─────────────────────────────────────────────────────── */}
      <Section
        id="capture"
        eyebrow="The part that matters"
        title="Paste anything a student would actually receive."
        lede={
          <>
            A card alert, a transfer notification, a sentence typed from memory. This runs the
            same pipeline production runs — extraction, category mapping, self-transfer detection,
            deduplication, and the confidence gate that decides whether a row is saved or held for
            a look. No bank connection is involved at any point.
          </>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel title="Input" note="Pick one, or write your own.">
            <div className="flex flex-col gap-2">
              {samples.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setText(s.text)}
                  className="group flex w-full flex-col items-start gap-0.5 rounded-xl border border-border bg-surface px-3 py-2.5 text-left transition-colors hover:border-accent hover:bg-bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                >
                  <span className="text-label text-text">{s.label}</span>
                  <span className="text-caption text-text-muted">{s.proves}</span>
                </button>
              ))}
            </div>

            <Textarea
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

            {/* Two inputs, not one. `capture="environment"` opens the rear camera on a phone; on a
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
                <Button variant="quiet" onClick={() => fileInput.current?.click()}>
                  <Icon name="gallery" className="size-4" />
                  Receipt or statement
                </Button>
                <Button variant="quiet" onClick={() => cameraInput.current?.click()}>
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
              </Button>
              {captured.length > 0 && (
                <span className="text-caption text-text-muted">
                  {captured.length} captured this session
                </span>
              )}
            </div>

            {captureError && (
              <div className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-surface p-3">
                <Icon name="warning-2" className="mt-0.5 size-4 text-warning-text" />
                <p className="text-body-sm text-warning-text">{captureError}</p>
              </div>
            )}
          </Panel>

          <CapturePanel
            report={report}
            locked={locked}
            capturing={capturing}
            currency={currency}
          />
        </div>
      </Section>

      {/* ── 3. The ledger ──────────────────────────────────────────────────── */}
      <Section
        eyebrow="What it produced"
        title="A ledger, not a list of messages."
        lede={
          <>
            {state.historyMonths} months of history and {state.txnCount.toLocaleString('en-GB')}{' '}
            transactions, every amount an integer in minor units. Money moved between the student’s
            own accounts is marked as a transfer and excluded from both income and spending —
            counting it as either is the quickest way to tell someone they overspent when they saved.
          </>
        }
      >
        <LedgerSection state={state} />
      </Section>

      {/* ── 4. Intelligence ───────────────────────────────────────────────── */}
      <Section
        eyebrow="What it can say"
        title="Including the things nobody declared."
        lede={
          <>
            Categories, run-rate, budget position, goals, foreign-currency exposure — and a
            subscriptions list inferred from twelve months of transactions rather than asked for.
            Every figure below is computed by the same functions the live API and the assistant use.
          </>
        }
      >
        <IntelligenceSection state={state} now={now} />
      </Section>

      {/* ── 5. The assistant ──────────────────────────────────────────────── */}
      <Section
        id="assistant"
        eyebrow="The assistant"
        title="Ask it something. Then check its working."
        lede={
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
        }
      >
        <ChatSection
          turns={turns}
          asking={asking}
          question={question}
          currency={currency}
          onQuestion={setQuestion}
          onAsk={ask}
        />
      </Section>

      {/* ── 6. What is not on this page ───────────────────────────────────── */}
      <Section
        eyebrow="There is more to this"
        title="Roughly a year of engineering that is already finished."
        lede={
          <>
            Everything above is what fits in a page you can click. This is what does not — each of
            these is built and tested, and each needs a database, a scheduler, a real inbox, or a
            second person, which is why it is described rather than demonstrated. Every line points at
            the file that does it.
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

      {/* ── 7. Where it fits ──────────────────────────────────────────────── */}
      <Section
        eyebrow={`Where this fits ${TARGET.name}`}
        title="Four constraints you have already published."
        lede={
          <>
            Quoted from {TARGET.site} as it stands today. Nothing below assumes anything about what
            is already built behind it — each one is a problem statement, and each one is
            demonstrable on this page.
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          {WEDGE.map((w, i) => (
            <Card key={w.title} className="flex flex-col gap-3 p-5">
              <div className="flex items-baseline gap-2">
                <span className="text-overline text-text-faint">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="text-h4 text-text">{w.title}</h3>
              </div>
              <blockquote className="border-l-2 border-accent pl-3 text-body-sm text-text-muted italic">
                {w.quote}
              </blockquote>
              <p className="text-body-sm text-text">{w.body}</p>
              <div className="mt-auto flex flex-col gap-1.5 border-t border-border pt-3">
                <span className="text-caption text-accent-text">{w.proof}</span>
                <code className="text-caption text-text-faint">{w.where}</code>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      {/* ── 7. Guardrails + honesty ───────────────────────────────────────── */}
      <Section
        eyebrow="Why this is infrastructure"
        title="Seven mechanisms, not seven intentions."
        lede="Each line names the thing that enforces it, and where to read it."
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {GUARDRAILS.map((g) => (
            <Card key={g.title} className="flex flex-col gap-2 p-4">
              <div className="flex items-start gap-2">
                <Icon name="tick-circle" className="mt-0.5 size-4 shrink-0 text-success-text" />
                <h3 className="text-label-lg text-text">{g.title}</h3>
              </div>
              <p className="text-body-sm text-text-muted">{g.body}</p>
              <code className="mt-auto text-caption text-text-faint">{g.where}</code>
            </Card>
          ))}
        </div>
      </Section>

      <Section eyebrow="What this page is not" title="The seams, named." >
        <ul className="flex max-w-[76ch] flex-col gap-3">
          {HONESTY.map((line) => (
            <li key={line.slice(0, 24)} className="flex gap-2.5">
              <Icon name="flag" className="mt-1 size-3.5 shrink-0 text-text-faint" />
              <span className="text-body-sm text-text-muted">{line}</span>
            </li>
          ))}
        </ul>

        <Card className="mt-4 flex flex-col gap-3 border-accent bg-info-surface p-5">
          <h3 className="text-h4 text-text">The ask</h3>
          <p className="max-w-[68ch] text-body text-text">{ASK}</p>
        </Card>
      </Section>

      <footer className="flex flex-col gap-2 border-t border-border py-10">
        <p className="text-caption text-text-faint">
          Spry — capture and intelligence layer. This page is unlisted and marked noindex.
        </p>
      </footer>
    </main>
  )
}

// ---------------------------------------------------------------------------
// Header + hero
// ---------------------------------------------------------------------------

function Header() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-8">
      <Logo />
      <div className="flex items-center gap-2">
        <Badge>Unlisted</Badge>
        <Badge>Live model calls</Badge>
        <Badge>Live FX</Badge>
      </div>
    </div>
  )
}

function Hero() {
  return (
    <div className="flex flex-col gap-6 pb-14">
      <span className="text-overline text-accent-text">
        Built for Spry · shown to {TARGET.name}
      </span>
      <h1 className="max-w-[26ch] text-balance text-display-l text-text">
        The logging problem, solved without a bank connection.
      </h1>
      <p className="max-w-[70ch] text-body-lg text-text-muted">{THESIS}</p>
      <div className="flex flex-wrap gap-2">
        {[
          'Forwarded alert, receipt, or spoken sentence',
          'Multi-currency, integer minor units',
          'Deduplicated across sources',
          'An assistant that shows its evidence',
        ].map((claim) => (
          <Chip key={claim}>{claim}</Chip>
        ))}
      </div>
    </div>
  )
}

function PersonaBar({
  home,
  onHome,
  state,
}: {
  home: Home
  onHome: (h: Home) => void
  state: DemoState | null
}) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-overline text-text-faint">The student</span>
          {state ? (
            <>
              <p className="text-label-lg text-text">
                {state.persona.name} · {state.persona.university}
              </p>
              <p className="max-w-[62ch] text-body-sm text-text-muted">{state.persona.shape}</p>
            </>
          ) : (
            <Skeleton shape="line" className="w-64" />
          )}
        </div>
        <SegmentedControl
          label="Home country"
          value={home}
          onValueChange={onHome}
          segments={[
            { value: 'IN' as Home, label: 'From India' },
            { value: 'NG' as Home, label: 'From Nigeria' },
          ]}
        />
      </div>
      <p className="text-caption text-text-faint">
        Invented persona, deterministic fixture. Switching home country changes the second currency —
        which is the whole point of the FX panel below.
      </p>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Capture result
// ---------------------------------------------------------------------------

function CapturePanel({
  report,
  locked,
  capturing,
  currency,
}: {
  report: CaptureReport | null
  locked: LockedReport | null
  capturing: boolean
  currency: string
}) {
  if (capturing) {
    return (
      <Panel title="What the pipeline did">
        <ActivityLine kind="reading">Reading the capture…</ActivityLine>
        <Skeleton shape="row" />
        <Skeleton shape="line" className="w-2/3" />
      </Panel>
    )
  }

  /**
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
      <Panel title="What the pipeline did" note="Capture something and this fills in.">
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-5">
          <p className="text-body-sm text-text-muted">
            You will see the extracted transaction, the category it was mapped to, the confidence
            score, whether it was saved or held for review, and the deduplication verdict — the same
            fields the append-only capture log stores in production.
          </p>
          <p className="text-body-sm text-text-muted">
            Text runs the alert-decoding extractor. A photo runs the vision one. A PDF is checked for
            a password before anything is spent on reading it.
          </p>
        </div>
      </Panel>
    )
  }

  const confidence = report.confidence === null ? '—' : `${Math.round(report.confidence * 100)}%`

  return (
    <Panel title="What the pipeline did">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Metric label="Extracted" value={String(report.extracted)} />
        <Metric label="Saved" value={String(report.autoSaved)} hint="confidence ≥ 85%" />
        <Metric label="Held for review" value={String(report.heldForReview)} hint="below the gate" />
        <Metric
          label="Round trip"
          value={`${(report.elapsedMs / 1000).toFixed(1)}s`}
          hint={`${report.model} · ${report.channel === 'receipt' ? 'vision' : 'text'}`}
        />
      </div>

      <Divider />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-label text-text">Rows created</span>
          <span className="text-caption text-text-muted">lowest confidence {confidence}</span>
        </div>
        {report.rows.length === 0 ? (
          <p className="text-body-sm text-text-muted">
            Nothing was created — every row in that capture was a duplicate.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-border">
            {report.rows.map((row) => (
              <TxnRow
                key={row.id}
                merchant={row.merchant ?? 'Unknown'}
                date={dayLabel(row.occurredOn)}
                amount={magnitude(row.amountCents, row.currency)}
                currency=""
                direction={row.type === 'income' ? 'in' : 'out'}
                state={row.isTransfer ? 'transfer' : row.reviewStatus === 'pending' ? 'pending' : 'default'}
                category={row.categoryName ? { name: row.categoryName } : undefined}
                source="sms"
              />
            ))}
          </div>
        )}
      </div>

      {(report.duplicatesWithinCapture > 0 || report.duplicatesAgainstLedger > 0) && (
        <>
          <Divider />
          <div className="flex items-start gap-2 rounded-xl border border-info-border bg-info-surface p-3">
            <Icon name="copy" className="mt-0.5 size-4 shrink-0 text-info-text" />
            <div className="flex flex-col gap-1">
              <span className="text-label text-info-text">Duplicates refused</span>
              <p className="text-body-sm text-info-text">
                {report.duplicatesWithinCapture > 0 && (
                  <>
                    {report.duplicatesWithinCapture} inside this capture.{' '}
                  </>
                )}
                {report.duplicatesAgainstLedger > 0 && (
                  <>
                    {report.duplicatesAgainstLedger} already in the ledger.{' '}
                  </>
                )}
                Matched on the bank reference, which is the only basis safe to persist — on a
                heuristic match the hash is left null so two genuinely separate purchases of the same
                amount in the same minute both survive.
              </p>
            </div>
          </div>
        </>
      )}

      <details className="rounded-xl border border-border bg-bg-elevated p-3">
        <summary className="cursor-pointer text-label text-text">
          The typed row, as stored
        </summary>
        <pre className="mt-3 overflow-x-auto text-caption text-text-muted">
          {JSON.stringify(report.rows.length ? report.rows : report.duplicates, null, 2)}
        </pre>
        <p className="mt-2 text-caption text-text-faint">
          Amounts are integer minor units of {currency === 'GBP' ? 'sterling (pence)' : currency}.
          Nothing in the money path is a float.
        </p>
      </details>
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// Ledger
// ---------------------------------------------------------------------------

function LedgerSection({ state }: { state: DemoState }) {
  const { summary, persona } = state
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        <Panel>
          <BalanceHero
            balanceKobo={summary.balanceCents}
            currencyCode={summary.currency}
            currency={currencySymbol(summary.currency)}
            locale="en-GB"
            /* Scoped to sterling, and SAID so. The insight service scopes the balance to the profile
               currency, which is right — adding pence to paise would be a lie — but a figure labelled
               just "net position" beside a ledger that also holds rupees invites the reader to think
               the rupees are in it. The all-currency view is the FX panel's job. */
            label={`UK account · net over ${state.historyMonths} months`}
            income={magnitude(summary.incomeCents, summary.currency)}
            expense={magnitude(summary.expenseCents, summary.currency)}
            scale="compact"
          />
        </Panel>

        <div className="grid grid-cols-2 gap-3">
          <StatCard
            title="Projected month end"
            value={money(state.projection.projection.projectedTotalCents, summary.currency)}
            caption={`from ${state.projection.projection.daysElapsed} of ${state.projection.projection.daysInMonth} days`}
          />
          <StatCard
            title="Daily run rate"
            value={money(state.projection.projection.dailyRateCents, summary.currency)}
            caption="spend, this month so far"
          />
        </div>

        <Panel title="Goals" note="Progress derived from the amounts, never a separate ratio.">
          <div className="flex flex-col gap-4">
            {state.goals.goals.map((g) => (
              <GoalCard
                key={g.id}
                name={g.name}
                savedKobo={g.savedCents}
                targetKobo={g.targetCents}
                currency={summary.currency}
                locale="en-GB"
                projectedDate={g.targetDate ? `Target ${dayLabel(g.targetDate)}` : undefined}
              />
            ))}
          </div>
        </Panel>
      </div>

      <Panel
        title="Most recent transactions"
        note={`Rows captured during this demo are marked. Income arrives in ${persona.homeCurrency} and is kept in ${persona.homeCurrency}.`}
      >
        <div className="flex flex-col divide-y divide-border">
          {state.ledger.map((row) => (
            <div key={row.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <TxnRow
                  merchant={row.merchant}
                  date={dayLabel(row.occurredOn)}
                  amount={magnitude(row.amountCents, row.currency)}
                  currency=""
                  direction={row.type === 'income' ? 'in' : 'out'}
                  state={
                    row.isTransfer
                      ? 'transfer'
                      : row.reviewStatus === 'pending'
                        ? 'pending'
                        : 'default'
                  }
                  category={row.categoryName ? { name: row.categoryName } : undefined}
                />
              </div>
              {row.justCaptured && <Badge className="shrink-0">new</Badge>}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Intelligence
// ---------------------------------------------------------------------------

/** Where "near budget" starts. A product decision, so the caller owns it, not the component. */
function budgetState(pctUsed: number, over: boolean): BudgetState {
  if (over) return 'over'
  return pctUsed >= 85 ? 'near' : 'under'
}

function IntelligenceSection({ state, now }: { state: DemoState; now: number }) {
  const currency = state.summary.currency
  const categoryName = new Map(
    state.byCategory.rows.map((r) => [r.categoryId ?? '', r.categoryName ?? 'Other']),
  )

  /* Top slices only, with the tail folded into one arc. A donut with eleven segments is a colour
     puzzle, not a chart — and the fold has to be explicit or the total stops adding up. */
  const ranked = [...state.byCategory.rows].sort((a, b) => b.spentCents - a.spentCents)
  const head = ranked.slice(0, 6)
  const tail = ranked.slice(6)
  const slices = [
    ...head.map((r) => ({ label: r.categoryName ?? 'Other', value: r.spentCents })),
    ...(tail.length
      ? [{ label: 'Other', value: tail.reduce((sum, r) => sum + r.spentCents, 0) }]
      : []),
  ]

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="This month by category" note="Expenses only. Transfers excluded.">
        <DonutSpend
          slices={slices}
          caption={`Spending by category, ${monthLabel(state.summary.month)}`}
          total={
            <span className="text-amount tabular-nums text-text">
              {money(state.summary.expenseCents, currency)}
            </span>
          }
        />
      </Panel>

      <Panel title="Twelve months of spend" note="Monthly buckets, oldest first.">
        <BarTrend
          caption="Monthly spend"
          data={state.trend.map((b, i) => ({
            label: monthLabel(b.key),
            value: b.spentCents,
            highlighted: i === state.trend.length - 1,
          }))}
        />
      </Panel>

      <Panel title="Budgets" note="Rent and tuition are deliberately not budgeted — a limit on a fixed cost is noise.">
        <div className="flex flex-col gap-4">
          {state.budgets.rows.map((b) => (
            <BudgetBar
              key={b.categoryId}
              category={categoryName.get(b.categoryId) ?? b.categoryId}
              spentKobo={b.spentCents}
              limitKobo={b.limitCents}
              state={budgetState(b.pctUsed, b.over)}
              currency={currency}
              locale="en-GB"
            />
          ))}
        </div>
      </Panel>

      <Panel
        title="Recurring commitments nobody declared"
        note="Inferred from twelve months of transactions: same merchant, near-identical amount, monthly cadence. Rent appears here too — that is the detector working, not a miscategorisation."
      >
        {state.leaks.subscriptions.length === 0 ? (
          <p className="text-body-sm text-text-muted">Nothing recurring detected in this window.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col divide-y divide-border">
              {state.leaks.subscriptions.slice(0, 8).map((s) => (
                <div
                  key={s.merchantKey}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-label text-text">{s.merchant}</span>
                    <span className="text-caption text-text-muted">
                      {s.occurrences} charges · every {s.cadenceDays} days · last{' '}
                      {dayLabel(s.lastChargedOn)}
                    </span>
                  </div>
                  <span className="shrink-0 text-amount-sm tabular-nums text-text">
                    {money(s.monthlyCents, s.currency)}
                  </span>
                </div>
              ))}
            </div>
            {state.leaks.monthlyByCurrency.map((total) => (
              <div
                key={total.currency}
                className="flex items-center justify-between gap-3 rounded-xl bg-bg-elevated px-3 py-2.5"
              >
                <span className="text-label text-text">Detected monthly commitment</span>
                <span className="text-amount-sm tabular-nums text-text">
                  {money(total.monthlyCents, total.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <FxPanel state={state} now={now} />
    </div>
  )
}

function FxPanel({ state, now }: { state: DemoState; now: number }) {
  const { fx, fxUnavailable, persona } = state

  if (!fx) {
    return (
      <Panel title="Home-currency position" className="lg:col-span-2">
        <div className="flex items-start gap-2 rounded-xl border border-warning-border bg-warning-surface p-3">
          <Icon name="warning-2" className="mt-0.5 size-4 shrink-0 text-warning-text" />
          <p className="text-body-sm text-warning-text">
            {fxUnavailable ?? 'No live rate available.'}
          </p>
        </div>
      </Panel>
    )
  }

  const rateWhole = fx.rateCents / 100

  return (
    <Panel
      title="Home-currency position"
      note={`Live rate, fetched ${relativeTime(fx.fetchedAt, now)} from ${fx.source}.`}
      className="lg:col-span-2"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Badge>Live</Badge>
        <span className="text-amount tabular-nums text-text">
          1 {persona.currency} ={' '}
          {new Intl.NumberFormat(persona.homeLocale, {
            style: 'currency',
            currency: fx.quote,
            maximumFractionDigits: 2,
          }).format(rateWhole)}
        </span>
        <span className="text-caption text-text-muted">{persona.homeCurrencyName}</span>
      </div>

      <Divider />

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric
          label={`Spent this month, in ${fx.quote}`}
          value={money(fx.spentThisMonthHomeCents, fx.quote, persona.homeLocale)}
          hint={`${money(state.summary.expenseCents, persona.currency)} converted at the live rate`}
        />
        <Metric
          label={`Net position, in ${fx.quote}`}
          value={money(fx.position.totalNetQuoteCents, fx.quote, persona.homeLocale)}
          hint="income minus spending, transfers excluded"
        />
        <Metric
          label="Currencies held"
          value={String(fx.position.byCurrency.length)}
          hint={fx.position.byCurrency.map((c) => c.currency).join(' · ')}
        />
      </div>

      <div className="flex flex-col divide-y divide-border">
        {fx.position.byCurrency.map((c) => (
          <div key={c.currency} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex min-w-0 flex-col">
              <span className="text-label text-text">{c.currency}</span>
              <span className="text-caption text-text-muted">
                {c.count} transactions · in {money(c.incomeCents, c.currency)} · out{' '}
                {money(c.expenseCents, c.currency)}
              </span>
            </div>
            <span className="shrink-0 text-amount-sm tabular-nums text-text">
              {money(c.netQuoteCents, fx.quote, persona.homeLocale)}
            </span>
          </div>
        ))}
      </div>

      <p className="text-caption text-text-faint">
        Money in the account back home is stored in {fx.quote}, not converted on the way in.
        Converting at capture would collapse the position into a single number and freeze it at
        whatever the rate was that day — so the student could never see what their money back home is
        worth now, which is the only version of the question they ever ask.
      </p>
    </Panel>
  )
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

const TOOL_ICON: Record<string, IconName> = {
  get_summary: 'wallet-3',
  spend_by_category: 'chart',
  spend_over_time: 'chart-bars',
  month_end_projection: 'calendar',
  budget_status: 'tick-square',
  fx_position: 'refresh',
  detect_leaks: 'search-normal',
  goals_progress: 'flag',
  estimate_tax: 'document-text',
}

function ChatSection({
  turns,
  asking,
  question,
  currency,
  onQuestion,
  onAsk,
}: {
  turns: ChatTurn[]
  asking: boolean
  question: string
  currency: string
  onQuestion: (v: string) => void
  onAsk: (v: string) => void
}) {
  return (
    <div className="flex flex-col gap-5">
      <Panel>
        <div className="flex flex-col gap-5">
          {turns.length === 0 && !asking && (
            <p className="text-body-sm text-text-muted">
              Nothing asked yet. The assistant can only answer from the tools it has, and it will say
              so plainly when a question is outside them — which is the behaviour worth testing.
            </p>
          )}

          {turns.map((turn, i) => (
            <div key={i} className="flex flex-col gap-3">
              <MessageBubble role={turn.role}>{turn.content}</MessageBubble>
              {turn.artifacts?.map((artifact, j) => (
                <Artifact key={j} artifact={artifact} currency={currency} />
              ))}
              {turn.role === 'coach' && <AuditTrail turn={turn} />}
            </div>
          ))}

          {asking && (
            <div className="flex flex-col gap-2">
              <TypingIndicator />
              <ActivityLine kind="searching">Calling tools over the ledger…</ActivityLine>
            </div>
          )}
        </div>

        <Divider />

        <div className="flex flex-wrap gap-2">
          {SUGGESTED.map((prompt) => (
            <SuggestedPrompt key={prompt} onSelect={onAsk}>
              {prompt}
            </SuggestedPrompt>
          ))}
        </div>

        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onAsk(question)
          }}
        >
          <div className="min-w-0 flex-1">
            <Textarea
              label="Your question"
              value={question}
              onChange={(e) => onQuestion(e.target.value)}
              rows={2}
              placeholder="Ask about this student's money…"
              onKeyDown={(e) => {
                /* Enter sends, Shift+Enter breaks the line. The opposite mapping makes a chat box
                   feel like a form field, and people notice immediately. */
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  onAsk(question)
                }
              }}
            />
          </div>
          <Button type="submit" disabled={asking || !question.trim()}>
            {asking ? 'Thinking…' : 'Ask'}
          </Button>
        </form>
      </Panel>
    </div>
  )
}

function AuditTrail({ turn }: { turn: ChatTurn }) {
  const calls = turn.toolCalls ?? []

  if (calls.length === 0) {
    return (
      <p className="pl-1 text-caption text-text-faint">
        No tools were called for that answer{turn.elapsedMs ? ` · ${(turn.elapsedMs / 1000).toFixed(1)}s` : ''}.
        {' '}Which means it contains no figures — and if it claimed one, that would be the bug this
        panel exists to expose.
      </p>
    )
  }

  return (
    <div className="ml-1 flex flex-col gap-2 rounded-xl border border-border bg-bg-elevated p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-overline text-text-faint">Evidence</span>
        {turn.elapsedMs !== undefined && (
          <span className="text-caption text-text-faint">
            {(turn.elapsedMs / 1000).toFixed(1)}s · {calls.length}{' '}
            {calls.length === 1 ? 'tool call' : 'tool calls'}
          </span>
        )}
      </div>
      {calls.map((call, i) => (
        <details key={i} className="rounded-lg border border-border bg-surface p-2.5">
          <summary className="flex cursor-pointer items-center gap-2">
            <Icon name={TOOL_ICON[call.name] ?? 'magicpen'} className="size-4 text-accent-text" />
            <code className="text-label text-text">{call.name}</code>
            <span className="truncate text-caption text-text-muted">
              {Object.keys(call.args).length ? JSON.stringify(call.args) : 'no arguments'}
            </span>
          </summary>
          <pre className="mt-2 max-h-64 overflow-auto text-caption text-text-muted">
            {JSON.stringify(call.result, null, 2)}
          </pre>
        </details>
      ))}
    </div>
  )
}

/**
 * An artifact, rendered as a peer of the messages.
 *
 * Deliberately NOT inside the bubble. A chart squeezed into a speech bubble is unreadable at phone
 * width, and the bubble's own padding fights the chart's. Giving it the column is also the honest
 * layout: the assistant produced this, so it is the answer rather than a decoration on one.
 */
function Artifact({ artifact, currency }: { artifact: CoachArtifact; currency: string }) {
  if (artifact.kind === 'donut') {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <DonutSpend
          slices={artifact.slices}
          caption={artifact.caption}
          size={148}
          total={
            <span className="text-amount-sm tabular-nums text-text">
              {money(
                artifact.slices.reduce((sum, s) => sum + s.value, 0),
                currency,
              )}
            </span>
          }
        />
      </Card>
    )
  }

  if (artifact.kind === 'trend') {
    return (
      <Card className="flex flex-col gap-3 p-4">
        <BarTrend
          caption={artifact.caption}
          data={artifact.points.map((p, i) => ({
            /* The service's bucket keys are 'YYYY-MM' or 'YYYY-MM-DD'; neither is a chart label.
               Length decides which, because that is what the granularity is encoded in. */
            label: p.label.length === 7 ? monthLabel(p.label) : dayLabel(p.label),
            value: p.value,
            highlighted: i === artifact.points.length - 1,
          }))}
        />
      </Card>
    )
  }

  return (
    <Card className="flex flex-col gap-4 p-4">
      {artifact.goals.map((g) => (
        <GoalCard
          key={g.name}
          name={g.name}
          savedKobo={g.savedMinor}
          targetKobo={g.targetMinor}
          currency={currency}
          locale="en-GB"
        />
      ))}
    </Card>
  )
}
