/**
 * lib/demo/service.ts — everything the /demo page renders, computed by the REAL insight services.
 *
 * There is no demo-specific analytics code here. Every figure below comes from
 * `lib/insights/service.ts` — the same functions the live `/api/insights/*` routes call and the same
 * ones the assistant's tools call — with the fixture supplied through the `InsightQueries` parameter
 * those services already take. If a number on the demo page is wrong, it is wrong in production too,
 * which is the only property that makes a demo worth showing.
 *
 * The one thing this module adds is the HOME-CURRENCY view, because that is the part of the persona a
 * generic insight service has no opinion about: a student thinks in the currency they came from, and
 * the conversion has to use a live rate or not appear at all.
 */

import * as insights from '@/lib/insights/service'
import type { BudgetsResult, ByCategoryResult, GoalsResult, LeaksResult, ProjectionResult, SummaryResult } from '@/lib/insights/service'
import { convertCents } from '@/lib/money'
import type { FxPosition } from '@/lib/money'
import { DEMO_NO_DB, queriesFor, type DemoCapturedTxn, type DemoLedger } from './store'
import { HISTORY_MONTHS } from './dataset'
import type { LiveFx } from './fx'

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

/** One row in the demo's ledger list. Display-shaped: formatting still happens in the client. */
export interface DemoLedgerRow {
  id: string
  merchant: string
  categoryName: string | null
  amountCents: number
  currency: string
  type: 'income' | 'expense'
  occurredOn: string
  isTransfer: boolean
  /** Only set for rows captured during this demo — fixture history has no review state. */
  reviewStatus: 'auto' | 'pending' | null
  /** True for rows captured during this demo, so the UI can mark them as new. */
  justCaptured: boolean
}

export interface DemoFxView {
  /** The currency the position is expressed in — the student's home currency. */
  quote: string
  position: FxPosition
  /** Home-currency minor units per one whole GBP, e.g. 10952 for ₹109.52. */
  rateCents: number
  /** This month's GBP spend, expressed in the home currency. */
  spentThisMonthHomeCents: number
  fetchedAt: string
  source: string
}

export interface DemoState {
  today: string
  historyMonths: number
  persona: {
    name: string
    university: string
    shape: string
    currency: string
    homeCurrency: string
    homeCurrencyName: string
    homeLocale: string
  }
  /** Total rows in the ledger, fixture plus captures. */
  txnCount: number
  capturedCount: number
  summary: SummaryResult
  byCategory: ByCategoryResult
  /** Monthly spend, oldest first. */
  trend: { key: string; spentCents: number }[]
  projection: ProjectionResult
  budgets: BudgetsResult
  goals: GoalsResult
  leaks: LeaksResult
  /** Null when the live rate provider could not be reached. Never a substituted number. */
  fx: DemoFxView | null
  /** Why FX is missing, when it is. Shown on the page rather than swallowed. */
  fxUnavailable: string | null
  ledger: DemoLedgerRow[]
}

/** How many ledger rows the page shows. Enough to see a month's rhythm, few enough to scan. */
const LEDGER_ROWS = 14

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/**
 * Compute the whole page in one pass.
 *
 * Every call is issued concurrently: they share no state, each one re-reads the same in-memory
 * fixture, and doing them in sequence would make the page's latency the sum of nine independent
 * reads for no reason.
 */
export async function demoState(ledger: DemoLedger, today: string, live: LiveFx | null): Promise<DemoState> {
  const month = today.slice(0, 7)
  const queries = queriesFor(ledger)
  const db = DEMO_NO_DB
  const { persona } = ledger.dataset

  const from = ledger.dataset.from
  const [summary, byCategory, overTime, projection, budgets, goals, leaks] = await Promise.all([
    insights.getSummary(db, month, queries),
    insights.getByCategory(db, month, queries),
    insights.getOverTime(db, { from, to: today }, 'month', queries),
    insights.getProjection(db, month, today, queries),
    insights.getBudgetStatus(db, month, queries),
    insights.getGoalsProgress(db, today, queries),
    insights.getLeaks(db, { from, to: today }, queries),
  ])

  const { fx, fxUnavailable } = await fxView(ledger, today, live, summary)

  return {
    today,
    historyMonths: HISTORY_MONTHS,
    persona: {
      name: persona.name,
      university: persona.university,
      shape: persona.shape,
      currency: persona.currency,
      homeCurrency: persona.homeCurrency,
      homeCurrencyName: persona.homeCurrencyName,
      homeLocale: persona.homeLocale,
    },
    txnCount: ledger.txns.length,
    capturedCount: ledger.captured.length,
    summary,
    byCategory,
    trend: overTime.buckets.map((b) => ({ key: b.key, spentCents: b.spentCents })),
    projection,
    budgets,
    goals,
    leaks,
    fx,
    fxUnavailable,
    ledger: ledgerRows(ledger),
  }
}

/**
 * The FX view, or an explicit reason it is missing.
 *
 * `fxPosition` THROWS when it has no rate for a currency it found in the ledger, and that is the
 * correct behaviour — silently dropping foreign money is how a ledger ends up quietly wrong. So the
 * throw is caught here and turned into a message on the page, never into a zero and never into a
 * plausible substitute rate.
 */
async function fxView(
  ledger: DemoLedger,
  today: string,
  live: LiveFx | null,
  summary: SummaryResult,
): Promise<{ fx: DemoFxView | null; fxUnavailable: string | null }> {
  const { persona } = ledger.dataset
  const quote = persona.homeCurrency

  if (!live) {
    return {
      fx: null,
      fxUnavailable:
        'The live rate provider could not be reached, so no conversion is shown. A stand-in rate ' +
        'would be the one number on this page nobody could trust.',
    }
  }

  const rate = live.rates.find((r) => r.base === persona.currency && r.quote === quote)
  if (!rate) {
    return {
      fx: null,
      fxUnavailable: `No live ${persona.currency}→${quote} rate was returned by the provider.`,
    }
  }

  try {
    const position = await insights.getFxPosition(
      DEMO_NO_DB,
      quote,
      { from: ledger.dataset.from, to: today },
      queriesFor(ledger),
    )
    return {
      fx: {
        quote,
        position: position.position,
        rateCents: rate.rateCents,
        spentThisMonthHomeCents: convertCents(summary.expenseCents, rate),
        fetchedAt: live.fetchedAt,
        source: live.source,
      },
      fxUnavailable: null,
    }
  } catch (err) {
    /* The engine refused to convert something. Report the currency it choked on rather than a
       generic failure — "no rate for X" is actionable; "FX failed" is not. */
    return {
      fx: null,
      fxUnavailable: err instanceof Error ? err.message : 'FX position could not be computed.',
    }
  }
}

/** The most recent rows, newest first, with captures marked. */
function ledgerRows(ledger: DemoLedger): DemoLedgerRow[] {
  const capturedById = new Map(ledger.captured.map((c) => [c.id, c]))
  return [...ledger.txns]
    .reverse()
    .slice(0, LEDGER_ROWS)
    .map((t) => {
      const captured: DemoCapturedTxn | undefined = capturedById.get(t.id)
      return {
        id: t.id,
        merchant: t.merchant ?? t.counterparty ?? 'Unknown',
        categoryName: t.categoryName ?? null,
        amountCents: t.amountCents,
        currency: t.currency,
        type: t.type,
        occurredOn: t.occurredOn,
        isTransfer: t.isTransfer,
        reviewStatus: captured?.reviewStatus ?? null,
        justCaptured: Boolean(captured),
      }
    })
}
