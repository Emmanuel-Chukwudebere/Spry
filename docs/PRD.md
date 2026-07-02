# Product Requirements Document (PRD)
## AI Money Coach for Nigeria — working name: TBD

**Version:** 1.0 · **Date:** 2 July 2026 · **Owner:** Emmanuel · **Status:** Strategy validated, pre-build
**Audience:** Founding team, designers, engineers, prospective collaborators.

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
- **Unit economics reality:** B2C fintech CAC **$166–258**; must hit **LTV:CAC ≥ 3:1** → retention is
  make-or-break. Servicing COGS ≈ **$0.50–1.00/active user/month** → minimum price ≈ **$3–4/mo-equivalent**
  for healthy (70–80%) gross margin.
- **Cautionary tales:** heavily funded NG fintechs (e.g. Kippa, $14M) collapsed on macro shocks, currency
  devaluation, fraud, and regulatory action. Lesson: **win on trust, compliance, and frictionless
  integration — not reckless speed. Do not hold customer funds without a license.**

## 5. Target user (beachhead)

**Nigerian urban professionals + freelancers.** Chosen for the lowest CAC, native fit with the zero-friction
data wedge, and clear willingness-to-pay. Two core personas:

- **"Chidi" — the USD freelancer.** Earns on Upwork/Payoneer/Wise in USD, spends in Naira. Pains: FX
  timing/loss, proving income for visas/loans, no idea of tax owed, lumpy income. High willingness to pay.
- **"Amaka" — the salaried urban pro.** Steady salary, multiple wallets (Bank + Opay/PalmPay), supports
  family ("black tax"), wants to save/grow but "money just disappears." Wants clarity and painless saving.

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
- FX intelligence for USD earners. Tax estimate + deductions + filing guide. Subscription/leak detection.
- Savings coaching (advice + deep-link, no fund custody). Goals.
- Wealth-forward dashboard + AI chat ("how much on food last month?", "am I on track?").

### 7.2 Out of scope (now)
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
6. **Tax** — estimated tax owed (Tax Act 2025), deductible expenses with ₦ saved, filing guide steps,
   accountant handoff. Framed as "handled / protected," reduce anxiety.
7. **Grow / Savings & Goals** — goals with progress; savings suggestions that deep-link to
   PiggyVest/Cowrywise (we never hold funds); "black tax" and ajo/esusu tracking.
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

- **Phase 0 — Validation (in progress):** SMS + receipt parsing spikes ✅ passed. Next: more banks
  (GTB, Access, Zenith, Kuda, Moniepoint, PalmPay), voice test, deeper market/competitor/tax research.
- **Phase 1 — PWA MVP:** capture pipeline (SMS/receipt/voice/WhatsApp) → dedup + self-transfer detection →
  auto-categorize → wealth dashboard + insights + tax estimate + FX + leak detection + goals/coaching.
- **Phase 2 — Monetization & retention:** subscriptions (Paystack), proof-of-income, savings deep-links/
  referrals, accountant marketplace, nudges.
- **Phase 3 — React Native mobile:** automatic SMS capture (notification-listener), offline sync, push.
- **Phase 4 — Intelligence & scale:** NG-tuned models on proprietary data, recurring detection, powered-by
  savings, expansion to adjacent segments.

## 12. Unit-economics guardrails
- Target **LTV:CAC ≥ 3:1**; B2C CAC $166–258 → retention is existential (design + coaching serve this).
- COGS **$0.50–1.00/user/mo**; price floor **$3–4/mo-equivalent** (Naira) for 70–80% margin.
- Cheap models for extraction (proven ~$0.10/user/mo for SMS); reserve big models for reasoning.
- Payment-retry logic to cut involuntary churn (~+8.6% revenue yr 1).

## 13. Risks & open questions
- **Retention risk** (the category kills apps): mitigated by zero-friction capture + wealth framing +
  coaching. Must be validated with real users.
- **Bank-format drift:** alert formats vary/ change per bank → need a robust, tested parser + fallback
  confirm path + ongoing format library.
- **Regulatory:** confirm with a lawyer that advice-only/referral savings + SMS parsing keep us Tier-0
  (no license) before monetizing savings; ensure FCCPC-safe privacy posture.
- **Naming:** product name still **TBD** — decide before public launch (Igbo-language direction explored;
  several money-meaning `.com`s available).
- **Open validation:** WTP by lever; competitor pricing (Xara/POQT/KeepAm); Tax Act 2025 specifics;
  savings-partner API terms; voice-capture accuracy on NG accents/amounts.

---

*This document is the master reference. It will evolve as validation continues. Companion working docs live
in the project repo under `docs/superpowers/` (strategy map, design spec, implementation plan).*
