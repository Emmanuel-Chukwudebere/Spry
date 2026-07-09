# Product Requirements Document (PRD)
## Spry — AI Money Coach (domain: usespry.xyz)

**Version:** 1.1 · **Date:** 2 July 2026 (rev. 4 July) · **Owner:** Emmanuel · **Status:** Strategy validated, backend in build
**Audience:** Founding team, designers, engineers, prospective collaborators.

> **Name/audience note (4 July):** product is **Spry**. Audience is **universal** (anyone who earns & spends —
> freelancers, salary earners, students, everyday people), **launching first in Nigeria** where bank/tax coverage
> is fullest. Where this doc says "Nigerian," read it as *the launch market and the source of validated proof*,
> not the audience ceiling. Copy is governed by `Brand-Language.md`; design tokens by `Design-Tokens-and-Systems.md`.

> **How to read this doc:** Sections 1–6 are the *what & why* (product, market, strategy) — read for
> shared understanding. Sections 7–9 are the *how* (architecture, security). **Section 10 is the UI/UX
> & design requirements — designers start there.** Sections 11–13 cover roadmap, economics, and risks.

---

## 1. One-line summary

An **AI money coach** for Nigerian professionals and freelancers that passively captures their spending
(from bank SMS alerts, receipts, and voice), understands it in local context, and actively helps them
**keep more (tax + waste) and grow more (wealth)** — with almost zero manual effort.

## 2. The problem

Nigerian professionals and freelancers have almost no idea where their money goes, what tax they owe, or
how to grow wealth — and existing tools make it worse:

- **Manual tracking fails.** Budgeting apps demand constant logging and categorizing. Globally, **71% of
  daily users abandon within 30 days** and **67% call budgeting apps "not helpful / too much effort."**
- **Western apps don't fit.** They can't read Nigerian banks, ignore FX for USD-earning freelancers, and
  treat culturally essential spending (family support, savings groups) as "overspending."
- **Tax anxiety is now real.** The **Nigeria Tax Act 2025** mandates self-assessment filing; most
  freelancers don't file because they don't know what they owe or what's deductible.
- **The informal, lumpy-income reality** (irregular freelance pay, multiple wallets — Bank, Opay, PalmPay,
  Kuda) makes generic tools produce wrong numbers.

## 3. The solution & positioning

> **We are NOT building a budgeting app.** We are building an **AI money coach whose job is to grow the
> user's wealth.** Expense tracking is the *sensor*, not the product. We sell outcomes — *"you're building
> wealth," "here's money you're leaking," "here's your tax handled"* — never *"you overspent on food."*

Anti-churn is an existential design constraint: **eliminate cognitive load.** The app passively ingests
and auto-categorizes money movements and only asks the user for a decision when one is genuinely required.

## 4. Market context (evidence base)

- Global expense-management software: **~$7.5–8.3B (2025) → $12.9–17.3B (2030–34)**; Africa/MEA a
  fast-formalizing frontier (~$0.64B in 2025).
- Nigeria: ~**40M MSMEs**, ~$32.2B unmet credit demand; high mobile penetration; WhatsApp near-ubiquitous.
- **Cautionary tales:** heavily funded NG fintechs (e.g. Kippa, $14M) collapsed on macro shocks, currency
  devaluation, fraud, and regulatory action. Lesson: **win on trust, compliance, and frictionless
  integration — not reckless speed. Do not hold customer funds without a license.**

### 4.1 Validated findings (deep research, 2 July 2026 — adversarially verified)
> Full doc: `Market Research Findings (Deep Research).md`. Two findings **change our assumptions** — flagged ⚠️.

- **⚠️ Willingness-to-pay is far lower than assumed.** PiggyVest 2025 (26k respondents): **28% earn no
  income, 30% under ₦100k/mo; only 5% earn above ₦1m/mo.** In survival-first markets free-to-paid conversion
  is **~0.5–1.5% (5–10× below Western)**, and **₦1,000/mo (~$0.65) is already a barrier.** This collides with
  the old "$3–4/mo" floor → resolved by **freemium with the listener as paywall** (see §12): free tier is
  self-limiting/cheap, paid ~$1.5/mo unlocks auto-capture + tax estimator + FX info + exports. No FX margin.
- **⚠️ The regulatory position is a GAP, not a green light** (see §9.1). No source confirms the
  parse-and-advise model is legal without a CBN license/sponsor; it is merely *not prohibited* by the
  (non-binding) open-banking guidelines, and the binding CBN framework is evolving. **Lawyer sign-off required.**
- **Competitors** (see §4.2) are real but leave gaps.
- **Bank-alert capture confirmed** for First Bank (default) and UBA (opt-in); SMS is billed (GTB ₦6/msg) →
  favor email + notification-listener over paid SMS.
- **Tax Act 2025 specifics confirmed** (see §ax below / research doc): bands, ₦500k-capped rent relief,
  31 March filing, penalties.

### 4.2 Competitor landscape (verified)
- **Xara (usexara.ai)** — strongest direct rival: WhatsApp-native AI assistant for Nigeria that **moves money**
  (transfers, bills, airtime, recurring) via **partner licenses** (Rubies MFB, Kuda, 9PSB), no own CBN
  license. Proves lean entry works; also shows rivals compete on transactions, not just coaching. (Traction
  numbers unverified.)
- **KeepAm (keepam.ng)** — owns the **tax wedge** for our exact segment. ⚠️ We **cannot assume** it lacks
  WhatsApp/SMS/savings — that "gap" was refuted; verify its real features before positioning.
- **POQT (poqt.cloud)** — same capture UX (text/voice/receipt on WhatsApp) but **USD-only, not NG-localized**;
  no SMS parsing/tax/FX. Pricing $2.42–4/mo.
- **TallyPadi** — a shop POS, not a competitor; price benchmark ₦3,000–5,000/mo.
- **Our defensible wedge = the intersection none of them own:** NG-localized + passive multi-source capture
  (SMS/receipt/voice) + wealth coaching + tax + FX, tied together by the not-a-wrapper intelligence (§7.4).

## 5. Target user (beachhead)

**Nigerian urban professionals + freelancers.** Chosen for the lowest CAC and native fit with the
zero-friction data wedge. (Note: willingness-to-pay is income-constrained — see §4.1/§12 — so the
**USD-earning freelancer is the higher-WTP core**; salaried mass-market is a volume/retention play.) Personas:

- **"Chidi" — the USD freelancer (primary, higher WTP).** Earns on Upwork/Payoneer/Wise in USD, spends in
  Naira. Pains: FX timing/loss (platforms take up to 10% to receive), proving income for visas/loans, no idea
  of tax owed, lumpy income. Willing to pay $1.5/mo for FX intelligence + tax estimator + proof-of-income
  exports — the high-WTP paid segment.
- **"Amaka" — the salaried urban pro (volume/retention).** Steady salary, multiple wallets (Bank +
  Opay/PalmPay), supports family ("black tax"), wants to save/grow but "money just disappears." Price-
  sensitive → monetize via acute paid moments, not a high monthly fee.

Deferred (not now): diaspora, pan-African multi-market, Western consumers.

## 6. Strategy pillars

### 6.1 Data-in: the zero-friction wedge (make-or-break, VALIDATED)
Everything hinges on capturing money data with ~zero effort. Three channels feed **one** pipeline:
1. **Bank SMS/email alert parsing** — every NG bank texts every debit/credit. Parse into auto-categorized
   transactions **with no open-banking license**. (PWA: email-forward + paste; React Native: Android
   notification-listener reads alerts automatically.)
2. **AI capture** — snap a receipt, send a voice note, or paste text → AI parses.
3. **WhatsApp** — forward a receipt/voice/question to a WhatsApp number; it feeds the same pipeline and
   replies with confirmations + nudges. (The research's #1 emerging-market channel.)

**Deferred:** open banking (Mono/Okra) until a licensed bank sponsor exists — avoids the Tier-0 regulatory
wall that consumes pre-seed rounds.

### 6.2 Monetization — WTP levers ("keep more, grow more")
Tax urgency drives the **first payment**; wealth-growth drives **retention**.

| Lever | Role |
|---|---|
| **FX intelligence** (USD earners) | Real Naira value of USD income; conversion timing/route savings; FX gain/loss. Possibly the strongest day-one hook. |
| **Tax shield + filing guide** | From categorized data: estimated tax owed (Tax Act 2025), deductible expenses + ₦ saved, step-by-step TaxPro Max guide, accountant handoff. |
| **Subscription & leak detection** | "You waste ₦X/mo on idle subscriptions." The "app pays for itself" proof. |
| **Auto-save + yield routing** | Advice → deep-link to PiggyVest/Cowrywise → referral → powered-by. **Never hold funds** (no license). |
| **Black tax + ajo/esusu** | Recognize family support as a legitimate committed category; track rotating savings groups. Unserved by any app. |
| Proof-of-income statements | One-tap certified income/expense statement for visas/loans/landlords (later). |
| Accountant marketplace | KeepAm-style filing handoff, one-off fees (later). |

### 6.3 The moat — a compounding flywheel
Features get copied in a sprint. The durable moat is **proprietary data + intelligence**:

1. **Cultural/local depth** (day-one entry) attracts the right users doing the right behaviors →
2. **Proprietary NG financial data** (millions of parsed bank alerts/receipts) no competitor has → trains →
3. **Superior NG-tuned intelligence** (categorization, FX timing, tax, coaching) → better product → more
   users → deepens →
4. **Switching costs** (financial memory + audit trail + a coach that knows you) → more retention → more
   data → loop tightens.

> Cultural depth wins the right first users; their data trains an intelligence no one can copy; that
> intelligence + financial memory locks them in and feeds the next turn of the wheel.

## 6.4 Feasibility — what we have already PROVEN (2 July 2026)

Live tests against **real** data using Mistral confirm the core is viable:

- **Bank SMS parsing (3/3 real First Bank alerts):** correct direction, amount, timestamp, balance; decoded
  cryptic codes (`FIP:MB:OPY` → "Opay mobile transfer"). **Detected self-transfers** (Bank↔Opay, same
  owner) — the #1 double-counting trap — as `is_self_transfer`. Cost **~$0.10/user/month** at ~600 parses.
- **Receipt-image parsing (OPay screenshot):** extracted app, amount, recipient, bank, session ID, status
  in one shot (~$0.00045).
- **Cross-source dedup discovered:** the OPay receipt and one SMS alert were the **same transaction** (same
  session ID + amount). → The product **must deduplicate across channels** (SMS + receipt + WhatsApp).
  Handling this well is itself part of the moat.
- **Honest uncertainty:** low-info alerts were marked low-confidence rather than hallucinated → the product
  needs a lightweight **"confirm this one?"** path for sub-threshold items.

## 7. Product scope

### 7.1 In scope (first release, PWA)
- Multi-channel capture → one ingestion pipeline (SMS paste/forward, receipt image, voice, WhatsApp).
- AI parsing → structured transactions with **self-transfer detection** and **cross-source dedup**.
- **Review-before-save** for low-confidence items; auto-save high-confidence.
- Local-context auto-categorization (incl. black tax, ajo/esusu, transfers, FX).
- Spending breakdowns (by category, over time), budgets, month-end projection.
- **FX intelligence** for USD earners — **information only** (₦-value of your $, convert-now-vs-later insight).
  NO FX margin / no money movement (that would need BDC/payment licensing).
- **Tax estimator** — a calculator (estimated tax owed + deductible expenses + ₦ saved) with a plain
  disclaimer ("estimate, not professional advice"). Software feature, NOT regulated tax advice/filing.
- Subscription/leak detection.
- **Goal tracking** (non-money targets/progress — the "grow wealth" story as insight + behavior, NOT custody).
- **Loan/debt tracking** — money the user is OWED and money they OWE (informal lending: family/friends,
  ajo/esusu, "who owes me"), with due-date + overdue reminders. An EXPLICIT ledger the user creates
  (or, later, confirms from an AI suggestion) — NEVER auto-inferred from a transfer (a gift ≠ a loan;
  mislabeling would nag the wrong person). Direction (owed-to-me / I-owe), partial repayments, settle /
  write-off. "Keep more" leverage: recovering owed money. Free feature (like goals). NO custody / money movement.
- Wealth-forward dashboard + AI chat ("how much on food last month?", "am I on track?").

### 7.1a Free vs Paid tiers (freemium — NOT free trial)
Freemium, not a time-limited trial: a permanent free tier maximizes users → maximizes the proprietary-data
moat. The **notification-listener (automatic capture) is the paywall** — this is the key design move (see §12):
it makes the free tier cheap to serve AND gives the paid tier a killer perk, in one stroke.

| | **Free** | **Paid (~$1.5/mo-equivalent, Naira)** |
|---|---|---|
| Capture | **Manual** — paste / photo / voice (self-limiting → near-zero COGS) | **+ Automatic notification-listener** (RN phase) — "it just knows your money" |
| Insight | Basic breakdowns + dashboard | Full insights, FX intelligence, subscription/leak detection |
| Tax | — | **Tax estimator** + deductible tracking + ₦-saved |
| History/export | Limited | **Unlimited history + exports / proof-of-income statement** |
| AI chat | Limited | Full |

Every paid perk is a **software feature** — no advice, no money movement, no grey area.

### 7.1b Grey-area avoidance (no-lawyer-budget strategy)
We cannot fund legal navigation, so we **design to never enter regulated territory** — sell software, never
"advice" or money-flow:
- **Tax:** calculator + disclaimer, never professional advice or filing-as-agent.
- **FX:** information only — **FX margin DROPPED** (a margin = being in the money-flow = BDC/payment license).
  May return LATER only via a licensed powered-by partner, post-traction.
- **Bank data:** only **user-forwarded, consented** SMS/receipts — no bank↔us connection (the least-grey path).
  The listener is a Play Store *policy* matter (disclosed permission), not a Nigerian-law licensing one.
- **Data protection:** **self-register with NDPC** (DIY registration + fee, not a lawyer task) before scale.
Net: unambiguously "personal-finance software" → no CBN license, no paid legal engagement required for v1.

### 7.2 Out of scope (now)
- **Savings features** (auto-save, yield routing, deep-links, savings-partner integrations) — DROPPED for
  now: regulatorily riskiest, operationally unverified (PiggyVest/Cowrywise APIs unconfirmed), and would
  compete head-on with entrenched savings apps. "Grow wealth" is delivered as insight/behavior + goal
  tracking, not custody. May revisit post-traction with a licensed partner.
- Holding/moving customer funds; issuing cards; open-banking direct connections; native mobile apps
  (React Native is a later phase); multi-country; Western-market launch.

### 7.3 Core principles (non-negotiable)
- **AI proposes, user confirms** — no AI output writes money data without user confirmation (high-confidence
  auto-save still surfaces an easy undo).
- **Money is always integer minor units (kobo/cents)** — never floats.
- **A user can only ever access their own data** — enforced at the database (RLS).
- **Never hold funds without a license.**
- **Not a wrapper — intelligence lives in the SYSTEM, not the prompt** (see §8.1).

### 7.4 This is NOT a thin AI wrapper (§8.1 architecture)

A validation test exposed why this matters: an AI given a single OPay receipt marked a ₦4,200 transfer as
"not a self-transfer" — because a stateless prompt cannot know the destination First Bank account belongs
to the same user (it was OPay → the user's own First Bank account). A wrapper stops there and produces wrong
numbers. Real intelligence requires **stateful context and logic around the model**:

1. **Stateful per-user account registry.** We know the user's own accounts (OPay, First Bank, Kuda,
   PalmPay…). Both legs of an inter-account move net to zero — never counted as income + expense.
2. **Cross-source deduplication.** The same transaction arriving via SMS *and* receipt *and* WhatsApp is
   merged (session ID + amount + timestamp), never double/triple-counted.
3. **Learning categorization.** Per-user corrections persist (pgvector embeddings of merchants/descriptions)
   so the system gets smarter about *this* user's money over time. This accumulation IS the moat — a
   wrapper cannot build it.
4. **Deterministic money math in our code, never the LLM.** The model *extracts*; our code *computes* (cents,
   budgets, tax, FX). LLMs are unreliable at arithmetic; we never trust them with it.

Prompt engineering must be top-notch *within* this frame (strict schemas, confidence scoring, honest
uncertainty, NG-context system prompts) — but the durable intelligence is the system, not the prompt.

## 8. Technical architecture

- **Frontend:** Progressive Web App (PWA) first → **React Native** mobile later (unlocks Android
  notification-listener for automatic SMS capture; offline sync via PowerSync/WatermelonDB; FCM/Expo push).
- **Backend/Data:** **Supabase** — Postgres + Auth + Storage + **Row-Level Security** + **pgvector**
  (for NG-tuned intelligence/embeddings). Chosen over Firebase because the core value + moat is
  analytics/coaching (native to SQL) and free data ownership; Firebase's offline/push strengths are added
  at the RN phase and aren't coupled to the DB choice.
- **AI:** **Mistral** — `mistral-small-latest` (fast/cheap) for high-volume SMS/receipt parsing and
  routing; larger models reserved for complex reasoning/coaching. Voice via **Voxtral** transcription.
  Vision (receipts) via Mistral's vision-capable models. API key server-side only.
- **Background jobs:** Supabase Edge Functions + `pg_cron` (insights, nudges, recurring detection).
- **Payments:** Paystack / Flutterwave (Naira).
- **Channels:** WhatsApp Business API (capture + Utility nudges).
- **Analytics/warehouse (later):** optional export for heavy reporting at scale.

**Cost control:** cheap models for extraction, batch/webhook patterns, strict caching — keep COGS within
$0.50–1.00/user/mo. Repair involuntary churn with payment-retry logic (can lift revenue ~8.6% yr 1).

## 9. Security, privacy & compliance (fintech-grade, first-class)

- **Tenant isolation:** Postgres RLS on every table (`auth.uid() = user_id`); verified by the DB, not app
  code. Auth checks use `getUser()` (server-revalidated), never spoofable session cookies.
- **Secrets:** all API keys server-side only; never shipped to the browser or committed to git.
- **AML/records (CBN):** financial records immutable, retained **5 years**, producible within **72 hours**
  → append-only transaction store + audit archive + point-in-time recovery.
- **Data privacy:** the FCCPC has shut down NG fintechs for privacy violations — minimal-permission data
  handling, clear consent, no predatory practices. Encrypt sensitive data at rest and in transit.
- **AI safety:** validate all AI output against a strict schema before it is shown; the model proposes,
  the user confirms; log confidence and never auto-commit low-confidence financial writes silently.
- **No fund custody** → stays out of licensed-institution regulatory scope until a sponsor exists.

### 9.1 ⚠️ Regulatory read — a GAP, not a green light (verified)
Deep research found **no source affirmatively confirms** that a parse-SMS-and-advise, deep-link-only app can
operate legally in Nigeria without a CBN license or open-banking sponsor. Nigeria's open-banking guidelines
(run by a non-profit, explicitly "not legally binding") govern **API data flows between regulated entities** —
they neither authorize nor prohibit user-forwarded SMS parsing. The lean-launch thesis rests on *absence of
prohibition*, and the binding CBN framework is **actively evolving** (open banking launched Aug 2025). Full
custody/payment licenses are prohibitively capital-intensive (CBN Switching & MMO each ≈ ₦2bn capital + ₦2bn
escrow) — reinforcing **never hold funds**. The Xara precedent shows even transactional apps launch on
**partner licenses**. **Strategy (no legal budget): design to avoid regulated territory entirely** (§7.1b),
so no paid lawyer is needed for v1:
- **No money movement, no custody, no FX margin** → outside CBN payment/BDC/MMO licensing.
- **Tax = calculator + disclaimer**, never advice/filing-as-agent.
- **Bank data = user-forwarded + consented** only → no bank-connection / open-banking scope.
- **NDPC: self-register** as a data controller (DIY registration + fee) before scale — the one concrete
  compliance action, and it is not a lawyer task.
Revisit paid legal review only IF we later add money-flow (e.g. a powered-by FX/savings partner). Until then,
we are "personal-finance software." Treat "not prohibited" as our operating basis, kept true by staying
strictly non-custodial and advice-free.

---

## 10. UI / UX & DESIGN REQUIREMENTS  ⭐ (designers start here)

The interface must feel like a **calm, trustworthy coach**, not a spreadsheet or a nagging budget cop.
Every screen should answer "am I okay / am I growing?" before "what did I spend?".

### 10.1 Design principles
1. **Wealth-forward, not budget-policing.** Lead with balance, trend, and progress toward goals. Never
   open on red overspending warnings.
2. **Zero cognitive load.** The default state is "nothing to do." Surface an action only when a decision is
   genuinely needed (low-confidence item, a nudge, a goal choice).
3. **Trust through clarity.** This is people's money — show sources, let users verify, make every number
   traceable to its origin (which SMS/receipt produced it). Honest uncertainty over false confidence.
4. **Mobile-first, thumb-first.** Designed for a phone on a Lagos bus with one hand and spotty signal.
   Primary actions bottom-anchored and reachable; works offline-friendly (optimistic UI).
5. **Local & human.** Naira-native formatting; culturally aware language (family support, ajo/esusu are
   respected, not scolded). Fast, low-data, works on mid-range Android.

### 10.2 Visual language
- **Strict black & white monochrome.** Near-black `#0A0A0A` on white; no accent color; hairline borders;
  generous whitespace; one gray for muted text. Full dark mode via inversion. (This is a deliberate,
  distinctive editorial aesthetic — not a default theme.)
- **Money direction by sign + weight + icon, NOT color.** Income `+` / expense `−` (U+2212), differentiated
  by weight and an up/down icon — never green/red. This keeps the palette coherent and is more elegant.
- **Icons:** Iconsax, `twotone` + `bulk` variants (both derive their second tone from *opacity*, not hue —
  so they stay monochrome and invert cleanly in dark mode). One variant per context.
- **Component base:** shadcn/ui (owned in-repo, restyled to monochrome). **assistant-ui** for the AI chat
  surfaces. Typography: clean, legible, one sans family; large, confident numerals for money.

### 10.3 Key screens (initial map — designers to expand)
1. **Onboarding** — dead-simple: sign up, connect a capture channel (forward first bank SMS / paste one /
   snap a receipt), see the first transaction parsed *live* as the "aha" moment. Minimal fields; no long
   forms (long onboarding is a top drop-off cause).
2. **Home / Coach dashboard** — the heart. Shows: current position (balance across wallets), this-month
   trend (income vs spend, as neutral shapes not red alarms), progress toward goals, and **1–2 coach
   insights** ("You've spent ₦X on transport, 12% less than last month — on track"). A single prominent
   **capture affordance** (mic + camera + paste).
3. **Quick capture** — one surface for text/voice/photo; shows the AI's proposed transaction(s); user
   confirms/edits. Voice: tap-to-speak. Low-confidence items clearly flagged for confirmation.
4. **Transactions** — clean list, grouped by day; each row traceable to its source (SMS/receipt/voice);
   self-transfers and duplicates visibly de-emphasized/merged (never double-counted). Filter/search.
5. **Insights / Coach** — breakdowns (by category, over time), leak detection ("idle subscriptions"),
   FX intelligence panel (USD earners), month-end projection, budgets as *gentle* guides not policing.
6. **Tax** — **estimator** (estimated tax owed under Tax Act 2025, deductible expenses with ₦ saved) with a
   clear "estimate, not professional advice" disclaimer. Framed as "handled / protected," reduce anxiety.
   No filing-as-agent. (Paid feature.)
7. **Grow / Goals** — goal targets with progress (NON-money tracking — no custody, no deep-links);
   "black tax" and ajo/esusu tracking. The "grow wealth" story delivered as insight + behavior change,
   not savings custody. (Savings features are out of scope — §7.2.)
7a. **Debts / "Who owes me"** — two lists (owed to me / I owe), each row showing counterparty, outstanding
   balance (large numeral), due date, and status (open / partial / settled / overdue). Add-debt is an
   explicit form (direction, who, amount, optional due date); a row supports "record a payment" (partial or
   full) and "write off". Due/overdue items surface as coach nudges. Direction shown by icon + label, never
   by color-as-meaning (money direction = sign+weight+icon per the design system). No money movement.
8. **AI Chat** — conversational Q&A over the user's own money ("how much on food last month?", "am I on
   track for my goal?"). assistant-ui thread; answers cite the underlying data.
9. **Settings** — capture channels, WhatsApp link, wallets/accounts, currency, privacy/data controls,
   subscription.

### 10.4 Interaction & content rules
- **Confirmations, not interrogations.** "✅ ₦4,200 to Chukwudebere — logged. Not you? Fix it." One tap.
- **Never nag.** No streak-shaming, no red "over budget" alarms. Frame as progress and protection.
- **Show the money you saved/kept.** "This AWS bill is a business expense — saved you ₦X on tax." Quantify
  value immediately; that's what justifies the subscription.
- **Respect culture in copy.** Family support and savings groups are normal and planned-for, never
  "wasteful spending."
- **Accessibility & performance:** high contrast (monochrome helps), legible type sizes, low-data payloads,
  fast on mid-range Android, graceful offline states.

### 10.5 What the UI must NOT do
- Must not require manual categorization as the primary flow (kills retention).
- Must not use green/red for money direction.
- Must not open on warnings or guilt.
- Must not expose raw AI errors or low-confidence guesses as if they were facts.

---

## 11. Roadmap (phased)

- **Phase 0 — Validation:** SMS + receipt + **voice** parsing spikes ✅ all passed. Deep market/competitor/
  tax/regulatory research ✅ done (see §4.1). Still open: more bank formats (GTB, Access, Zenith, Kuda,
  Moniepoint, PalmPay); in-market price testing; NDPC self-registration before scale.
- **Phase 1 — PWA MVP (free tier):** manual capture pipeline (paste/photo/voice/WhatsApp) → dedup +
  self-transfer detection → auto-categorize → wealth dashboard + basic insights + goal tracking.
- **Phase 2 — Paid tier + monetization:** Paystack subscriptions; unlock tax estimator, FX intelligence
  (info-only), subscription/leak detection, unlimited history + exports/proof-of-income.
- **Phase 3 — React Native mobile:** **automatic notification-listener capture (the paid paywall perk)**,
  offline sync, push nudges.
- **Phase 4 — Intelligence & scale:** NG-tuned models on proprietary data, recurring detection, expansion to
  adjacent segments. (FX margin / savings only if/when a licensed powered-by partner is added — needs legal review then.)

## 12. Unit-economics & monetization (LOCKED)

**Model:** **Freemium** (permanent free tier, NOT a trial) + **~$1.5/mo-equivalent paid tier**. No FX margin.

**The key move — the notification-listener is the paywall — solves the economics.** We found earlier that
free-tier COGS, not price, was the bottleneck (at ~1% conversion, ~990 free users/1k cost COGS and pay
nothing). Putting **automatic capture (the listener) behind the paywall** fixes it two ways at once:
1. **Free tier = manual capture only** (paste/photo/voice). Manual is **self-limiting** → free-tier COGS
   stays naturally near-zero without artificial caps. The bleed disappears.
2. **Paid tier = the listener** ("it just knows your money") — a killer, non-grey perk that alone justifies
   $1.5/mo. Paid revenue covers the paid tier's higher COGS; a paid user contributes ~$0.50–1.00/mo.

### 12.1 Pricing ladder (LOCKED 2026-07-04) — Free + 3 paid, usage/AI-power axis, pure software (no legal surface)

Four levels, differentiated primarily by **AI power + limits** (not user-type, not human/accountant services —
those were dropped to avoid legal/partner surface). All paid tiers: **annual = 2 months free.**
**Geo-aware currency:** show **NGN in Nigeria**, **USD elsewhere** (detect via geo/profile country; USD points
are clean price anchors, NOT raw FX conversion since ₦500≈$0.31 isn't viable through international rails).

| Tier | NGN/mo | USD/mo | The promise | Key unlocks |
|---|---|---|---|---|
| **Free** | ₦0 | $0 | "Get your money clear" | manual/voice/paste capture **~30 AI parses/mo**, coach chat **~5/day**, **90-day** history, **1 budget / 1 goal / 2 accounts**, basic breakdowns |
| **Plus** | ₦500 | $2.99 | "Find & grow your money" | generous AI caps, **tax estimator**, **leak detection**, **projections**, unlimited budgets/goals/accounts, unlimited history + export |
| **Pro** | ₦1,500 | $5.99 | "Power for the self-employed" | **unlimited** AI + chat, faster/smarter coaching, **FX intelligence**, **proof-of-income**, bulk receipt upload |
| **Premium** | ₦3,000 | $9.99 | "Max automation" | most proactive/automated coaching, highest limits, earliest access (incl. auto-capture listener when it ships) |

Honest note: research says WTP is low, so **most revenue = Free→Plus**; Pro/Premium exist to capture the few
higher-WTP users (esp. USD-earning freelancers via FX/proof-of-income), not as the main line. **Every Free limit
is a designed UPGRADE POINT** (see §12.2). Payment fees: ₦500/mo loses ~20% to Paystack's flat fee → **push
annual** to amortize it.

### 12.2 Upgrade points (Wonder must design the limit-reached moments)

Each of these is a **soft, value-first upgrade moment** (modal / bottom-sheet / inline upsell — blurred preview
of the locked value + one-line benefit + price, never a hard wall, never guilt; brand-language §"soft paywall"):
- Hit the **AI-parse cap** (free ~30/mo) · hit the **daily chat cap** (free ~5/day)
- Tap **Tax** · tap **FX** · tap **leak detection** · tap **projections** (Plus+)
- Add a **2nd budget / 2nd goal / 3rd account** (free limits)
- Scroll past **90-day history** · tap **export / proof-of-income**
- (Pro/Premium) reach for **unlimited AI**, **bulk upload**, or the **auto-capture listener**
These are designed screens/interactions, not afterthoughts — they are the revenue surface.

**Paid perks (all software features, no grey areas):** tax estimator · FX intelligence (info-only) ·
subscription/leak detection · projections · unlimited history + exports/proof-of-income · unlimited AI/chat ·
(P3) auto-capture listener.

**Freemium over free-trial:** a trial caps top-of-funnel and starves the data moat, which needs volume.
Permanent free tier maximizes users → data → the intelligence flywheel.

**CAC must be ~zero — organic/WhatsApp/referral only.** Paid B2C CAC ($166–258) is impossible here; paid LTV
is only ~$8 (~$1/mo × ~8 mo). Growth is viral/organic or the math never closes. **Scale reality:** absolute
profit needs 100k+ free users → **venture-scale path**; free-tier cost-discipline + zero-CAC growth are
existential. **Open:** real in-market price-elasticity testing.

## 13. Risks & open questions

**Top risks (ranked after research):**
1. **⚠️ Zero-CAC growth is the whole game.** Model only closes with viral/organic/referral acquisition
   (paid CAC $166–258 impossible; paid LTV ~$8). If we can't grow organically, nothing else matters.
   Mitigation: WhatsApp-native sharing, referral loops, the "aha" onboarding moment. Must be designed + tested.
2. **Retention** (category kills apps): mitigated by zero-friction capture + wealth framing + coaching.
   Validate with real users.
3. **Free-tier COGS discipline** — the listener-paywall keeps free cheap, but insights/AI on free must stay
   near-$0.01/user/mo. An engineering constraint, not a maybe.
4. **Competitive** — Xara (transactional) and KeepAm (tax) are moving; don't assume feature gaps (KeepAm's
   were refuted). Win on the localized capture + coaching + intelligence intersection none fully own.
5. **Regulatory** (§9.1) — mitigated by design (no custody, no FX margin, tax-as-calculator, consented
   user-forwarded data, NDPC self-registration). Stays low-risk *as long as we never add money-flow*; revisit
   with legal review only if a powered-by FX/savings partner is added later.

**Resolved (2 Jul 2026):** Tax Act 2025 bands/relief/penalties ✓; First Bank/UBA alert coverage ✓; competitor
positioning ✓; SMS is billed → favor email/listener ✓; monetization model (freemium + listener paywall) ✓;
savings dropped ✓; no-lawyer grey-area strategy ✓.

**Still open (need direct validation):**
- **Zero-CAC growth motion** — concrete plan to reach the first 10k users organically (biggest unknown).
- **Bank format library** — GTB, Access, Zenith, Opay, Kuda, PalmPay, Moniepoint alert formats.
- **Real price-elasticity/conversion** in-market (not list prices).
- **NDPC self-registration** process/fee; voice-capture accuracy on NG accents.
- **Naming** — still **TBD**; decide before public launch.

---

*This document is the master reference. It will evolve as validation continues. Companion working docs live
in the project repo under `docs/superpowers/` (strategy map, design spec, implementation plan).*
