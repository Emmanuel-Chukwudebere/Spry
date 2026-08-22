/**
 * lib/demo/dataset.ts — the seeded ledger the /demo page reasons over.
 *
 * The persona is an INTERNATIONAL STUDENT IN THE UK, because that is who the demo is addressed to.
 * The shape of that person's money is the whole reason the fixture looks the way it does:
 *
 *   • Spending is in GBP; maintenance arrives from home in another currency. Their money exists in
 *     two currencies at once, so the ledger has to as well.
 *   • Income is lumpy and small — a term-time campus job capped by visa hours, plus family
 *     transfers. There is no payday to budget from.
 *   • Rent is the single dominant line, paid to a hall of residence or a letting agent.
 *   • A handful of small subscriptions that nobody remembers signing up for.
 *   • Money moved between their own accounts, which must not be counted as spending.
 *
 * DETERMINISTIC BY CONSTRUCTION. Every amount and date comes from a seeded linear-congruential
 * generator, so the same `(home, month)` always produces the same ledger. That matters more than it
 * looks: a pitch where the numbers move between two people opening the same link gets argued with
 * instead of watched, and a chart that changes on refresh reads as a bug in the product rather than
 * randomness in the fixture.
 *
 * WHY A FIXTURE AND NOT A DATABASE. Every service the demo calls already takes its reads through an
 * injected collaborator — `InsightQueries` for analytics, `PipelineDeps` for ingestion. That seam
 * exists so the unit tests can run with no network; this file uses the same seam so the demo can run
 * with no infrastructure. The consequence is the part worth saying out loud: the LOGIC on the demo
 * page is production code, unchanged. Only the storage is different.
 *
 * MONEY IS INTEGER MINOR UNITS THROUGHOUT — pence for GBP, paise for INR, kobo for NGN. Nothing
 * here is a float.
 */

import type { GoalRow, QueriedTxn } from '@/lib/db/queries'
import type { Budget } from '@/lib/money'
import type { OwnAccount } from '@/lib/intelligence/accounts'

// ---------------------------------------------------------------------------
// Personas
// ---------------------------------------------------------------------------

/** Where the student is from — which is what decides the second currency. */
export type DemoHome = 'IN' | 'NG'

/**
 * The persona the demo opens on.
 *
 * Lives HERE, in a module with no `'use client'` directive, because both the server page and the
 * client component need it. It was briefly exported from the client component instead, which
 * typechecked, passed every test, and worked in development — then crashed the production build with
 * `Cannot read properties of undefined (reading 'typicalMinor')`.
 *
 * The reason: Next replaces the exports of a `'use client'` module with client REFERENCES. A
 * component reference is usable — that is how the server renders it — but a plain constant is not
 * the value any more, so on the server `INITIAL_HOME` was `undefined`, `PERSONAS[undefined]` was
 * `undefined`, and the first property read after it threw. Nothing in the error named the real
 * cause, and only a production build reproduces it.
 */
export const DEFAULT_HOME: DemoHome = 'IN'

export interface DemoPersona {
  home: DemoHome
  /** Where they spend. Always GBP: they are in the UK. */
  currency: 'GBP'
  /** The currency maintenance arrives in, and the one they still think in. */
  homeCurrency: string
  homeCurrencyName: string
  /** BCP 47 tag for client-side formatting of the home amount. */
  homeLocale: string
  timezone: string
  country: 'GB'
  name: string
  university: string
  /** One line on the money SHAPE, which is what changes how the product helps. */
  shape: string
}

const PERSONAS: Record<DemoHome, DemoPersona> = {
  IN: {
    home: 'IN',
    currency: 'GBP',
    homeCurrency: 'INR',
    homeCurrencyName: 'Indian Rupee',
    homeLocale: 'en-IN',
    timezone: 'Europe/London',
    country: 'GB',
    name: 'Priya Raghavan',
    university: 'University of Manchester',
    shape:
      'First year of a taught master’s. Family sends maintenance from Chennai every few weeks; ' +
      'twelve hours a week at the library desk covers food. Rent takes more than half of it.',
  },
  NG: {
    home: 'NG',
    currency: 'GBP',
    homeCurrency: 'NGN',
    homeCurrencyName: 'Nigerian Naira',
    homeLocale: 'en-NG',
    timezone: 'Europe/London',
    country: 'GB',
    name: 'Tunde Bakare',
    university: "King's College London",
    shape:
      'Second term. Maintenance comes from Lagos in naira and lands in pounds after fees, so the ' +
      'amount that arrives is never the amount that was sent. Weekend shifts make up the rest.',
  },
}

export function personaFor(home: DemoHome): DemoPersona {
  return PERSONAS[home]
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export interface DemoCategory {
  id: string
  name: string
  kind: 'income' | 'expense'
}

/**
 * Mirrors the app's default category seed, with stable ids because the money engine groups by
 * `categoryId` and the budget layer keys on it.
 *
 * Rent and Subscriptions are added to the default set, and Tuition is separated out from Bills.
 * All three are what make the output legible for this persona: rent is the dominant line, tuition
 * is a lump that would otherwise distort every monthly comparison, and a leak report that can only
 * ever say "Bills" is not a leak report.
 */
export const DEMO_CATEGORIES: DemoCategory[] = [
  { id: 'cat-income-job', name: 'Salary', kind: 'income' },
  { id: 'cat-income-home', name: 'Other Income', kind: 'income' },
  { id: 'cat-rent', name: 'Rent', kind: 'expense' },
  { id: 'cat-tuition', name: 'Tuition', kind: 'expense' },
  { id: 'cat-groceries', name: 'Groceries', kind: 'expense' },
  { id: 'cat-dining', name: 'Dining', kind: 'expense' },
  { id: 'cat-transport', name: 'Transport', kind: 'expense' },
  { id: 'cat-bills', name: 'Bills', kind: 'expense' },
  { id: 'cat-subs', name: 'Subscriptions', kind: 'expense' },
  { id: 'cat-shopping', name: 'Shopping', kind: 'expense' },
  { id: 'cat-other', name: 'Other', kind: 'expense' },
]

const CATEGORY_BY_ID = new Map(DEMO_CATEGORIES.map((c) => [c.id, c]))

// ---------------------------------------------------------------------------
// Seeded PRNG
// ---------------------------------------------------------------------------

/**
 * A 32-bit LCG (glibc constants). Not cryptographic and not trying to be — the requirement is "the
 * same seed gives the same ledger on every machine", which `Math.random()` cannot promise and which
 * a hash-based generator would over-engineer.
 */
function lcg(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0
    return state / 0x100000000
  }
}

/** FNV-1a, so the seed is stable across runs and machines. */
function hashSeed(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Inclusive integer in [min, max]. */
function intBetween(rand: () => number, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1))
}

/** Pick one element, deterministically. */
function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)]
}

// ---------------------------------------------------------------------------
// Merchants — UK student life, amounts in pence
// ---------------------------------------------------------------------------

interface MerchantSpec {
  name: string
  categoryId: string
  /** Typical charge, minor units. */
  typicalMinor: number
  /** ± spread applied to `typicalMinor`. 0 = fixed price. */
  spreadMinor: number
}

/** Charged on a fixed day every month — what the recurring detector should find unaided. */
const RECURRING: (MerchantSpec & { dayOfMonth: number })[] = [
  { name: 'Unite Students', categoryId: 'cat-rent', typicalMinor: 68_400, spreadMinor: 0, dayOfMonth: 1 },
  { name: 'Spotify Premium Student', categoryId: 'cat-subs', typicalMinor: 599, spreadMinor: 0, dayOfMonth: 6 },
  { name: 'Giffgaff', categoryId: 'cat-bills', typicalMinor: 1_000, spreadMinor: 0, dayOfMonth: 8 },
  { name: 'Netflix', categoryId: 'cat-subs', typicalMinor: 1_099, spreadMinor: 0, dayOfMonth: 11 },
  { name: 'Apple iCloud 200GB', categoryId: 'cat-subs', typicalMinor: 299, spreadMinor: 0, dayOfMonth: 14 },
  { name: 'PureGym Student', categoryId: 'cat-subs', typicalMinor: 1_999, spreadMinor: 0, dayOfMonth: 17 },
  { name: 'Amazon Prime Student', categoryId: 'cat-subs', typicalMinor: 449, spreadMinor: 0, dayOfMonth: 22 },
]

/** Everyday spend, sampled through the month. */
const EVERYDAY: MerchantSpec[] = [
  /* Deliberately NOT Tesco. The first sample alert is a Tesco purchase, and having the same
     merchant in the twelve-month fixture made a capture result impossible to tell apart from history
     — on a page arguing that every figure is traceable, that ambiguity is the whole problem. A name
     that appears in a capture panel can now only have come from the capture. */
  { name: 'Co-op Food', categoryId: 'cat-groceries', typicalMinor: 1_240, spreadMinor: 780 },
  { name: 'Aldi', categoryId: 'cat-groceries', typicalMinor: 2_680, spreadMinor: 1_100 },
  { name: 'Sainsbury’s Local', categoryId: 'cat-groceries', typicalMinor: 940, spreadMinor: 520 },
  { name: 'Wing Yip', categoryId: 'cat-groceries', typicalMinor: 3_180, spreadMinor: 1_400 },
  { name: 'Too Good To Go', categoryId: 'cat-groceries', typicalMinor: 395, spreadMinor: 120 },
  { name: 'Greggs', categoryId: 'cat-dining', typicalMinor: 465, spreadMinor: 220 },
  { name: 'Students’ Union Bar', categoryId: 'cat-dining', typicalMinor: 1_150, spreadMinor: 700 },
  { name: 'Bundobust', categoryId: 'cat-dining', typicalMinor: 1_890, spreadMinor: 800 },
  { name: 'Stagecoach Manchester', categoryId: 'cat-transport', typicalMinor: 240, spreadMinor: 80 },
  { name: 'Uber', categoryId: 'cat-transport', typicalMinor: 890, spreadMinor: 520 },
  { name: 'Trainline', categoryId: 'cat-transport', typicalMinor: 2_640, spreadMinor: 1_900 },
  { name: 'Amazon', categoryId: 'cat-shopping', typicalMinor: 1_690, spreadMinor: 1_200 },
  { name: 'Boots', categoryId: 'cat-shopping', typicalMinor: 890, spreadMinor: 520 },
  { name: 'Blackwell’s', categoryId: 'cat-shopping', typicalMinor: 2_950, spreadMinor: 1_600 },
  { name: 'Ryman', categoryId: 'cat-other', typicalMinor: 640, spreadMinor: 380 },
]

/** The campus job. Paid fortnightly, capped by the twenty-hour visa limit in term time. */
const CAMPUS_JOB: MerchantSpec = {
  name: 'University payroll',
  categoryId: 'cat-income-job',
  typicalMinor: 21_600,
  spreadMinor: 5_400,
}

/**
 * Maintenance from family, six times a year, ARRIVING IN GBP.
 *
 * In pounds because that is what actually happens: the family sends rupees or naira, a remittance
 * service converts, and pounds land in the UK account. An earlier version of this fixture recorded
 * the transfer in the home currency, which made the ledger's GBP position read −£27,384 — the
 * tuition and rent were in pounds while the money that paid for them was not. The figure was
 * arithmetically correct and completely misleading, which is the worst kind of wrong number to put
 * on a demo page.
 *
 * Sized so income roughly meets outgoings across the year and the student ends slightly behind,
 * because that is the state worth showing: a ledger that balances perfectly has nothing to say.
 */
const MAINTENANCE: MerchantSpec = {
  name: 'Wise — family maintenance',
  categoryId: 'cat-income-home',
  typicalMinor: 430_000,
  spreadMinor: 55_000,
}

/**
 * The genuine second-currency stream: a quarterly award paid into the account back home.
 *
 * This is what makes the FX panel a real position rather than a converter widget. It is deliberately
 * a MINOR share of income — a fixture where most of the money is in the foreign currency would
 * overstate how much of a student's life is denominated abroad.
 */
const HOME_AWARD: Record<DemoHome, MerchantSpec> = {
  IN: {
    name: 'Scholarship — Chennai trust',
    categoryId: 'cat-income-home',
    typicalMinor: 6_000_000,
    spreadMinor: 900_000,
  },
  NG: {
    name: 'Scholarship — Lagos alumni fund',
    categoryId: 'cat-income-home',
    typicalMinor: 130_000_000,
    spreadMinor: 20_000_000,
  },
}

/** Tuition, paid in three instalments across the year. */
const TUITION_INSTALMENT = 620_000

// ---------------------------------------------------------------------------
// Raw samples — the actual demo input
// ---------------------------------------------------------------------------

export interface DemoSample {
  label: string
  /** What this sample is meant to prove. Shown next to the button. */
  proves: string
  text: string
}

/**
 * These are the point of the page, so each one exercises a different part of the pipeline rather
 * than merely looking varied:
 *
 *   1. an ordinary card alert          → extraction, category mapping, high confidence, auto-save
 *   2. the SAME alert twice            → deterministic dedup on the bank reference
 *   3. maintenance arriving from home  → foreign currency preserved, not silently converted
 *   4. a transfer between own accounts → detected, excluded from income AND expense
 *   5. a vague sentence                → low confidence, held for review instead of saved
 *   6. two purchases in one message    → batch extraction from a single capture
 */
function samplesFor(persona: DemoPersona, today: string): DemoSample[] {
  const homeBank = persona.home === 'IN' ? 'HDFC Bank' : 'GTBank'
  const homeCode = persona.home === 'IN' ? 'INR' : 'NGN'
  const homeAmount = persona.home === 'IN' ? '60,000.00' : '1,300,000.00'
  const homeBalance = persona.home === 'IN' ? '1,24,308.55' : '2,415,880.14'

  return [
    {
      label: 'A card alert',
      proves: 'Extraction, category mapping, confidence gate',
      text: `Monzo\nYou spent £12.40 at TESCO EXPRESS 4471 MANCHESTER on ${today} at 18:42.\nCard ending 4821. Reference MZ-7719F02C.\nBalance £284.16.`,
    },
    {
      label: 'The same purchase, from a second source',
      proves: 'Capture the card alert first — this one is refused as a duplicate',
      /* Deliberately WORDED DIFFERENTLY from the SMS above while carrying the same reference. The
         dedup hash on an external-reference basis is `direction|reference|currency`, so the merchant
         string is irrelevant — which is the point: the same purchase reaching us as a text and as an
         email is one transaction, not two, even though the two messages share almost no wording. */
      text: `From: Monzo <no-reply@monzo.com>\nSubject: Your receipt from Tesco\n\nHi Priya,\n\nHere's the receipt for your payment of GBP 12.40 to Tesco Stores on ${today}.\n\nPayment reference: MZ-7719F02C\nAccount: Current account (••4821)\n\nThanks,\nMonzo`,
    },
    {
      label: 'A credit to the account back home',
      proves: `Foreign currency preserved — stays ${homeCode}, never silently converted`,
      text: `${homeBank}: Your a/c XX4471 has been credited by ${homeCode} ${homeAmount} on ${today}. Ref SCHOLARSHIP-Q3. Avl Bal ${homeCode} ${homeBalance}.`,
    },
    {
      label: 'Moving my own money (both legs)',
      proves: 'Paired and marked a transfer — excluded from income and spending',
      /* BOTH LEGS, because one leg alone is only a SIGNAL. The detector recognises a payment
         addressed to the account holder's own name and routes it to review rather than auto-saving
         it — the safe answer when it cannot prove the money did not leave. Given the matching credit
         it links the pair, marks both as a transfer, and the money engine drops them from income and
         expense. Forwarding both alerts is what a student actually does. */
      text: `Monzo: Faster Payment of £150.00 sent to ${persona.name.toUpperCase()} (Starling ••9930) from your account ••4821 on ${today} at 09:14. Reference SAVINGS.\n\nStarling: You received £150.00 from ${persona.name.toUpperCase()} into your account ••9930 on ${today} at 09:14. Reference SAVINGS.`,
    },
    {
      label: 'A vague sentence',
      proves: 'Low confidence → held for review, never auto-saved',
      text: 'I think I topped up my travel card yesterday, maybe a fiver?',
    },
    {
      label: 'Two purchases in one message',
      proves: 'Batch extraction from a single capture',
      text: `Bought a Trainline ticket for £26.40 this morning and lunch at Greggs was £4.65 on ${today}.`,
    },
  ]
}

// ---------------------------------------------------------------------------
// Dataset
// ---------------------------------------------------------------------------

export interface DemoDataset {
  persona: DemoPersona
  categories: DemoCategory[]
  /** The own-account registry the pipeline uses for self-transfer detection. */
  accounts: OwnAccount[]
  txns: QueriedTxn[]
  budgets: Budget[]
  goals: GoalRow[]
  samples: DemoSample[]
  /** First and last date covered, for the "N months of history" line. */
  from: string
  to: string
}

/** Days in a month, from a YYYY-MM string. Leap-safe. */
function daysInMonth(month: string): number {
  const y = Number(month.slice(0, 4))
  const m = Number(month.slice(5, 7))
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** Step a YYYY-MM string by `n` months. */
function shiftMonth(month: string, n: number): string {
  const y = Number(month.slice(0, 4))
  const m = Number(month.slice(5, 7))
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

function iso(month: string, day: number): string {
  return `${month}-${String(Math.min(Math.max(day, 1), daysInMonth(month))).padStart(2, '0')}`
}

/** Twelve months, so the recurring detector has a full window to work in. */
export const HISTORY_MONTHS = 12

/**
 * Build the ledger.
 *
 * `today` is passed in rather than read from the clock, so the whole surface is reproducible and the
 * caller — a route handler — owns the only nondeterminism there is.
 */
export function buildDataset(home: DemoHome, today: string): DemoDataset {
  const persona = PERSONAS[home]
  const thisMonth = today.slice(0, 7)
  /* Seeded from the home country and the MONTH, not the day: the ledger is stable for a whole
     month, so two people opening the link on different days still see the same story. */
  const rand = lcg(hashSeed(`${home}:${thisMonth}`))

  const txns: QueriedTxn[] = []
  let n = 0
  const add = (t: Omit<QueriedTxn, 'id'>) => {
    n += 1
    txns.push({ ...t, id: `demo-${String(n).padStart(4, '0')}` })
  }

  const firstMonth = shiftMonth(thisMonth, -(HISTORY_MONTHS - 1))
  const todayDay = Number(today.slice(8, 10))

  for (let i = 0; i < HISTORY_MONTHS; i++) {
    const month = shiftMonth(firstMonth, i)
    const isCurrentMonth = month === thisMonth
    /* The current month is only partly elapsed. Filling it to the end would make the month-end
       projection meaningless — it projects from a run-rate, and a run-rate over a month that
       already contains its own future is just the total. */
    const lastDay = isCurrentMonth ? todayDay : daysInMonth(month)

    // --- Recurring charges, on their fixed day ---
    for (const spec of RECURRING) {
      if (spec.dayOfMonth > lastDay) continue
      add(expense(spec, spec.typicalMinor, iso(month, spec.dayOfMonth), 'GBP'))
    }

    // --- Everyday spend ---
    for (let day = 1; day <= lastDay; day++) {
      const purchases = intBetween(rand, 0, 2)
      for (let p = 0; p < purchases; p++) {
        const spec = pick(rand, EVERYDAY)
        const amount = Math.max(
          100,
          spec.typicalMinor + intBetween(rand, -spec.spreadMinor, spec.spreadMinor),
        )
        add(expense(spec, amount, iso(month, day), 'GBP'))
      }
    }

    // --- The campus job, paid fortnightly ---
    for (const day of [13, 27]) {
      if (day > lastDay) continue
      const amount =
        CAMPUS_JOB.typicalMinor + intBetween(rand, -CAMPUS_JOB.spreadMinor, CAMPUS_JOB.spreadMinor)
      add(income(CAMPUS_JOB, amount, iso(month, day), 'GBP'))
    }

    // --- Maintenance from family, every second month, arriving in pounds ---
    if (i % 2 === 0) {
      const day = intBetween(rand, 4, 20)
      if (day <= lastDay) {
        const amount =
          MAINTENANCE.typicalMinor +
          intBetween(rand, -MAINTENANCE.spreadMinor, MAINTENANCE.spreadMinor)
        add(income(MAINTENANCE, amount, iso(month, day), 'GBP'))
      }
    }

    /* --- The quarterly award, IN THE HOME CURRENCY and left unconverted. ---
       Converting at ingest would destroy the exposure `fx_position` exists to report, and would hide
       the thing a student most wants to know: what the money back home is worth today, not what it
       was worth when it was awarded. */
    if (i % 3 === 0) {
      const spec = HOME_AWARD[home]
      const day = intBetween(rand, 6, 22)
      if (day <= lastDay) {
        const amount = spec.typicalMinor + intBetween(rand, -spec.spreadMinor, spec.spreadMinor)
        add(income(spec, amount, iso(month, day), persona.homeCurrency))
      }
    }

    /* --- Tuition, three instalments across the academic year. A lump this size in a monthly chart
       is the difference between "you are fine" and "you are £6,200 down", so it has to be in the
       ledger and it has to be its own category. --- */
    if (i === 1 || i === 5 || i === 9) {
      const day = Math.min(15, lastDay)
      add(
        expense(
          { name: `${persona.university} — tuition`, categoryId: 'cat-tuition', typicalMinor: TUITION_INSTALMENT, spreadMinor: 0 },
          TUITION_INSTALMENT,
          iso(month, day),
          'GBP',
        ),
      )
    }

    /* --- Money moved into their own savings, most months. Flagged isTransfer so the engine
       excludes it from income AND expense. Counting a move between your own accounts as spending is
       how you tell a student they overspent when they did the responsible thing. --- */
    if (i % 3 !== 2) {
      const day = Math.min(28, lastDay)
      add({
        amountCents: 15_000,
        currency: 'GBP',
        type: 'expense',
        categoryId: null,
        categoryName: null,
        isTransfer: true,
        occurredOn: iso(month, day),
        merchant: 'Starling Savings',
        counterparty: persona.name,
        accountId: 'acct-current',
      })
    }
  }

  txns.sort((a, b) => (a.occurredOn < b.occurredOn ? -1 : a.occurredOn > b.occurredOn ? 1 : 0))

  return {
    persona,
    categories: DEMO_CATEGORIES,
    accounts: accountsFor(persona),
    txns,
    budgets: budgetsFor(thisMonth),
    goals: goalsFor(persona, thisMonth),
    samples: samplesFor(persona, today),
    from: iso(firstMonth, 1),
    to: today,
  }
}

function expense(
  spec: MerchantSpec,
  amountCents: number,
  occurredOn: string,
  currency: string,
): Omit<QueriedTxn, 'id'> {
  return {
    amountCents,
    currency,
    type: 'expense',
    categoryId: spec.categoryId,
    categoryName: CATEGORY_BY_ID.get(spec.categoryId)?.name ?? null,
    isTransfer: false,
    occurredOn,
    merchant: spec.name,
    counterparty: spec.name,
    accountId: 'acct-current',
  }
}

function income(
  spec: MerchantSpec,
  amountCents: number,
  occurredOn: string,
  currency: string,
): Omit<QueriedTxn, 'id'> {
  return {
    amountCents,
    currency,
    type: 'income',
    categoryId: spec.categoryId,
    categoryName: CATEGORY_BY_ID.get(spec.categoryId)?.name ?? null,
    isTransfer: false,
    occurredOn,
    merchant: spec.name,
    counterparty: spec.name,
    accountId: 'acct-current',
  }
}

/**
 * The own-account registry. `ownerNames` is what the self-transfer detector matches against, so a
 * transfer addressed to the account holder's own name is recognised even when the destination
 * account reference has never been seen before — which is the normal case for a student who has
 * just opened a second account.
 */
function accountsFor(persona: DemoPersona): OwnAccount[] {
  const surname = persona.name.split(' ').slice(-1)[0].toLowerCase()
  const initial = persona.name.charAt(0).toLowerCase()
  const names = [persona.name.toLowerCase(), `${initial} ${surname}`]
  return [
    { id: 'acct-current', institution: 'Monzo', accountRef: '4821', ownerNames: names },
    { id: 'acct-savings', institution: 'Starling', accountRef: '9930', ownerNames: names },
  ]
}

/**
 * Budgets for the current month only — the budget tool reads one month at a time.
 *
 * Rent and tuition are deliberately NOT budgeted. A limit on a fixed cost you cannot change is
 * noise: it is either met or it is a crisis, and neither is a thing to nudge someone about.
 */
function budgetsFor(month: string): Budget[] {
  return [
    { categoryId: 'cat-groceries', monthYYYYMM: month, limitCents: 18_000 },
    { categoryId: 'cat-dining', monthYYYYMM: month, limitCents: 7_000 },
    { categoryId: 'cat-transport', monthYYYYMM: month, limitCents: 9_000 },
    { categoryId: 'cat-subs', monthYYYYMM: month, limitCents: 4_500 },
    /* Set where the fixture's own spread lands it slightly OVER, on purpose: a page where every
       budget is comfortably under never shows the over state, and the over state is the one a
       product like this exists to handle well. */
    { categoryId: 'cat-shopping', monthYYYYMM: month, limitCents: 12_000 },
  ]
}

function goalsFor(persona: DemoPersona, month: string): GoalRow[] {
  return [
    {
      id: 'goal-deposit',
      name: 'Deposit for next year’s flat',
      targetCents: 90_000,
      savedCents: 52_500,
      targetDate: `${shiftMonth(month, 5)}-01`,
      createdAt: `${shiftMonth(month, -8)}-01`,
    },
    {
      id: 'goal-flight',
      name: 'Flight home for the winter break',
      targetCents: 62_000,
      savedCents: 18_400,
      targetDate: `${shiftMonth(month, 3)}-15`,
      createdAt: `${shiftMonth(month, -3)}-01`,
    },
    {
      id: 'goal-buffer',
      name: `One month of rent, banked${persona.home === 'NG' ? ' (naira is moving)' : ''}`,
      targetCents: 68_400,
      savedCents: 21_000,
      targetDate: null,
      createdAt: `${shiftMonth(month, -6)}-01`,
    },
  ]
}
