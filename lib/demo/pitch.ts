/**
 * lib/demo/pitch.ts — every word the /demo page says about WHO it is for.
 *
 * Isolated in one file on purpose. The demo itself is generic infrastructure: raw message in,
 * structured ledger out, an agent that can only speak from tool results. Which company it is
 * pointed at is a copy decision, not an engineering one, so retargeting is editing this file and
 * nothing else.
 *
 * ── SOURCING RULE FOR EVERY CLAIM BELOW ──────────────────────────────────────
 * Anything asserted about Quid is quoted or paraphrased from quidapp.co.uk as published, and
 * marked with `source: 'quidapp.co.uk'`. Anything asserted about this codebase points at the file
 * that does it. Nothing is asserted about their roadmap, their team, or their internals, because
 * none of that was verified — the wedge is a problem statement they can agree or disagree with,
 * not a claim about what they are doing wrong. A pitch that misdescribes the audience loses the
 * room in one line.
 */

/** The company this run of the demo is addressed to. */
export const TARGET = {
  name: 'Quid',
  site: 'quidapp.co.uk',
  /** Their own positioning, quoted. */
  positioning: 'the free budgeting and settling-in companion for international students in the UK',
  launch: 'September 2026',
} as const

/** The one-sentence version. If a reader takes away only this, it has to be the right thing. */
export const THESIS =
  'Quid promises never to connect to a bank. That promise is the product — and manual logging is ' +
  'its price. This is the layer that removes the logging without touching the promise: the ' +
  'student forwards the alert they already got, and it arrives as a categorised, deduplicated, ' +
  'multi-currency ledger entry. No credentials, no open banking, nothing to leak.'

/**
 * The four things that map onto Quid's stated constraints.
 *
 * Each one pairs something published on their site with something demonstrable on this page. The
 * `quote` is theirs; the `proof` is ours; the `where` is the code.
 */
export const WEDGE: {
  title: string
  quote: string
  body: string
  proof: string
  where: string
}[] = [
  {
    title: 'Self-reported, without the self-reporting',
    quote:
      '“Self-reported by design — Quid never connects to your bank.” · “No bank credentials, no ' +
      'open banking, and nothing for anyone to leak.”',
    body:
      'Manual entry is the right call for trust and the wrong one for retention: it decays after ' +
      'the second week, and a budget built on a half-logged month is worse than no budget. ' +
      'Forwarding a bank alert is not open banking — no credentials, no consent flow, no ' +
      'aggregator, nothing new to leak. The promise survives; the chore does not.',
    proof:
      'Paste any bank alert, receipt line, or spoken sentence below. It runs the same extraction ' +
      'path production uses and comes back as a typed transaction.',
    where: 'lib/ingest/pipeline.ts · lib/ai/extract.ts',
  },
  {
    title: 'Home-currency truth, not just a converter',
    quote: '“LIVE · 1 GBP = 109.52 INR” · “live currency conversion to home”',
    body:
      'A student’s money exists in two currencies at once: maintenance arrives from home, rent ' +
      'goes out in pounds. A rate widget converts a number; a multi-currency ledger tells them ' +
      'their actual position — what came in, in which currency, and what it is worth now. Every ' +
      'amount is an integer in minor units, so nothing drifts by a penny or a paisa.',
    proof:
      'The FX panel below uses a live rate fetched at page load, stamped with the time and the ' +
      'source. When the provider is unreachable it says so rather than showing a plausible number.',
    where: 'lib/money/engine.ts (fxPosition) · lib/jobs/fx.ts',
  },
  {
    title: 'Recurring bills found, not asked for',
    quote: '“Recurring bills logged automatically.” · “A daily allowance that recalculates.”',
    body:
      'With self-reported data, “automatic” usually means the student told you it repeats. ' +
      'Recurrence can be inferred instead — same merchant, near-identical amount, monthly cadence ' +
      '— which also catches the subscription they forgot they had. The daily allowance is the same ' +
      'run-rate maths, run against a ledger that is actually complete.',
    proof:
      'The subscriptions list below was detected from twelve months of transactions. Nobody ' +
      'declared any of it.',
    where: 'lib/insights/recurring.ts · lib/money/engine.ts (projectMonthEnd)',
  },
  {
    title: 'An AI assistant that cannot make numbers up',
    quote:
      '“The optional AI assistant only ever sends anything after you’ve read an in-app consent ' +
      'screen listing exactly what is shared.”',
    body:
      'The consent screen is the easy half. The hard half is that a model asked about money will ' +
      'invent a figure rather than admit it lacks one. Here the model never sees SQL or a database ' +
      'handle — only typed tools and their results — every figure it says is traceable to a tool ' +
      'call, and nothing it wants to CHANGE happens without an explicit yes.',
    proof:
      'Ask it anything below. The audit trail under each answer is the actual evidence it used, ' +
      'not a reconstruction.',
    where: 'lib/coach/tools.ts · lib/coach/effects.ts',
  },
]

/**
 * The guardrails panel — the part that separates infrastructure from a prototype.
 *
 * Each line names the MECHANISM rather than the intention, because "we take privacy seriously" is
 * not a mechanism and a student-facing app with a published privacy stance will be asked for
 * mechanisms.
 */
export const GUARDRAILS: { title: string; body: string; where: string }[] = [
  {
    title: 'Tenant isolation is the database, not the code',
    body:
      'Every read runs through a request-scoped client under row-level security. A user id in the ' +
      'model’s tool arguments is ignored — scope comes from the session, so the model cannot ' +
      'widen it even if it asks.',
    where: 'lib/coach/tools.ts · supabase/migrations/0001_rls.sql',
  },
  {
    title: 'Money is integer minor units, end to end',
    body:
      'No floats anywhere in the money path. Formatting happens at the last possible moment, in ' +
      'the client, with an explicit currency — never with a default that silently means dollars.',
    where: 'lib/money/primitives.ts · lib/money/engine.ts',
  },
  {
    title: 'The assistant cannot write unattended',
    body:
      'Tools are classified read or write in code, outside the prompt. An unclassified tool is ' +
      'treated as a write and refused, so forgetting to classify one fails closed. A write becomes ' +
      'a stored confirmation the user has to accept, and it applies at most once.',
    where: 'lib/coach/effects.ts · lib/coach/confirm.ts',
  },
  {
    title: 'Conversation history is server-owned',
    body:
      'The transcript comes from the database, never from the client. A client-supplied history can ' +
      'be fabricated, which is how you convince an assistant it already agreed to something.',
    where: 'lib/coach/http.ts · supabase/migrations/0013_chat_threads.sql',
  },
  {
    title: 'A locked statement is never a dead end',
    body:
      'The app never asks for a statement password. An encrypted PDF is detected, stored, and ' +
      'answered with the routes that do work — and the answer is delivered into the conversation, ' +
      'not returned to a webhook nobody reads.',
    where: 'lib/ingest/locked-pdf.ts · app/api/ingest/email/route.ts',
  },
  {
    title: 'Duplicates are refused, not guessed',
    body:
      'The same purchase arrives as an SMS and an email. A deterministic hash decides when two ' +
      'records are one, and is persisted only when the basis is a bank reference — on a heuristic ' +
      'basis it stays null, because a collision there would merge two real transactions and hide ' +
      'money.',
    where: 'lib/intelligence/dedup.ts · supabase/migrations/0005_dedup_index.sql',
  },
  {
    title: 'Money between your own accounts is not spending',
    body:
      'A transfer from a home account into a UK one is detected and excluded from both income and ' +
      'expense. Counting it as either is the fastest way to make a thin file look thinner than it ' +
      'is — and to tell a student they overspent when they moved their own money.',
    where: 'lib/intelligence/netting.ts',
  },
]

/**
 * Built, tested, and NOT on this page.
 *
 * The section this feeds exists because the demo shows the assistant's READ half — ask a question,
 * watch the tools run, check the evidence — and a reader could reasonably conclude that is all there
 * is. Most of what is missing is missing for a structural reason rather than because it does not
 * exist: it needs a database, a scheduler, a real inbox, or a second user, none of which a
 * link-and-a-fixture can honestly fake.
 *
 * `why` is the load-bearing field. "We also have X" is a claim; "X is not here because it needs a
 * cron job" is a reason someone can check.
 */
export const NOT_SHOWN: { title: string; body: string; why: string; where: string }[] = [
  {
    title: 'An assistant that acts, not just answers',
    body:
      'Answering is the easy half. The hard half is letting a model CHANGE someone’s money records ' +
      'without ever letting it do so unsupervised. Tools are classified read or write in code, outside ' +
      'the prompt; an unclassified tool is refused; a write becomes a confirmation the user accepts, ' +
      'and the row is claimed before the tool runs so a double-tap cannot apply it twice.',
    why: 'This is the part every AI money feature gets wrong once, publicly. It is already built and tested.',
    where: 'lib/coach/effects.ts · lib/coach/confirm.ts',
  },
  {
    title: 'Conversations you can audit a year later',
    body:
      'Threads, messages, and the tool results each answer was built from — server-owned, under ' +
      'row-level security. So "what did the assistant tell this student, and which numbers was it ' +
      'looking at" has an answer months after the fact.',
    why: 'The difference between an AI feature you can ship to students and one your lawyers stop.',
    where: 'supabase/migrations/0013_chat_threads.sql · lib/db/chat.ts',
  },
  {
    title: 'It speaks first — which is what retention actually is',
    body:
      'Scheduled sweeps spot the rent about to land, the subscription that just went up, the month ' +
      'running hot, and the money a friend still owes — and say so while there is time to act. An app ' +
      'that waits to be opened is an app that gets deleted in November.',
    why: 'Cron-driven, so it needs a real account rather than a page load. The sweeps exist.',
    where: 'app/api/cron/nudges · lib/jobs/sweep.ts',
  },
  {
    title: 'Every student gets their own capture address',
    body:
      'A private forwarding alias per user. Alerts sent to it are authenticated, matched to the user by ' +
      'the RECIPIENT rather than the spoofable From, held for review on a first message from an unknown ' +
      'sender, and deduplicated against everything already captured.',
    why: 'This is the zero-effort logging path at scale — no app open, no typing, no bank connection.',
    where: 'workers/email-inbound · lib/ingest/email.ts',
  },
  {
    title: 'Voice capture',
    body:
      'Say what you spent; it is transcribed and run through the same extractor as everything else. ' +
      'Useful exactly when typing is not, which for spending is most of the time — walking out of a ' +
      'shop, on a bus, mid-conversation.',
    why: 'Transcription path built and tested; simply not wired into this page.',
    where: 'lib/ai/extract.ts (extractFromAudio) · app/api/ingest/voice',
  },
  {
    title: 'It gets better the more it is corrected',
    body:
      'Recategorise a merchant once and it is remembered, so the next alert lands right without being ' +
      'asked. Corrections are the cheapest training signal a money app will ever get, and almost every ' +
      'one throws them away.',
    why: 'Compounding accuracy per user, with no model training and no data leaving the tenant.',
    where: 'lib/intelligence/learn.ts · migration 0006',
  },
  {
    title: 'Money owed between friends — the flatmate ledger',
    body:
      'Who fronted the deposit, who owes for the shop, who has paid half back. Informal lending is a ' +
      'huge share of a student’s real cash flow and no bank feed will ever see a penny of it. Tracked ' +
      'both directions, with reminders that go out without anyone having to ask twice.',
    why: 'A category a self-reported app is uniquely placed to own, and an obvious social loop.',
    where: 'lib/debts/* · migration 0010',
  },
  {
    title: 'Plans and limits, enforced server-side',
    body:
      'Entitlements, per-day and per-month caps checked on the server, and the upgrade path wired to the ' +
      'paywall — so whenever free stops being free, the switch is already there.',
    why: 'Free today does not have to mean unmonetisable later. This is the seam that keeps that option open.',
    where: 'lib/billing/* · migration 0007',
  },
]

/**
 * Load-bearing caveats, stated ON the page.
 *
 * A demo that hides its seams gets found out in the first technical question, and the person who
 * finds the seam stops believing the rest. Naming them costs one panel and buys the whole pitch.
 */
export const HONESTY: string[] = [
  'This page runs the real ingestion pipeline and the real assistant, including live model calls ' +
    'and a live exchange rate. The ledger underneath is a deterministic in-memory fixture rather ' +
    'than a database, injected through the same dependency seams the test suite uses — so the ' +
    'logic is production code and only the storage is not.',
  'The student is invented, and so is every transaction. No real customer data appears anywhere on ' +
    'this page.',
  'Extraction quality depends on the model and on how the alert is worded. Low-confidence results ' +
    'are routed to review rather than saved, and the page shows you which is which.',
  'Everything quoted from quidapp.co.uk is public marketing copy as published. Nothing here ' +
    'assumes anything about what is already built behind it.',
]

/** What is being proposed. Deliberately one ask. */
export const ASK =
  'Quid launches next month. The capture layer, the intelligence layer, and the assistant already ' +
  'exist, are tested, and are running on this page — roughly a year of engineering that is not on ' +
  'anyone’s roadmap because it is already finished. The proposal is to bring it in as ' +
  'infrastructure, and for me to come with it as a founding stakeholder rather than a supplier: ' +
  'the person who built this is worth more inside the company than invoicing it.'
