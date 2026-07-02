# Strategy Map — AI Money Coach for Nigeria (working name TBD)

**Date:** 2026-07-02
**Status:** Strategy under active stress-test. **Build is paused** pending this map's approval.
**Inputs:** `AI Expense Tracker Market Research.md` (owner-provided) + owner decisions in session.
**Companion docs:** product design spec `2026-07-02-dabere-design.md` (name now TBD), Phase-1 plan `2026-07-02-dabere-phase1.md` (partially built: backend T1–T3 done).

---

## 1. The reframe (why we are NOT building a budgeting app)

Market research is unambiguous: consumer expense/budgeting apps are fintech's worst-retaining
category — **71% of daily users gone by day 30; 67% call budgeting "not helpful / too much effort."**
Budgeting = restriction + cognitive labor = churn. Near-zero willingness-to-pay.

**What survives the day-30 cliff (per research):** tying flexible goal tracking to long-term
**wealth growth**, not policing monthly budgets. That is the owner's own phrase.

> **Positioning:** Not a budgeting app. An **AI money coach whose job is to grow the user's wealth.**
> Expense tracking is the *sensor*. Wealth growth is the *product*. We sell "you're building wealth"
> and "here's money you're leaking," never "you overspent."

Anti-churn is therefore an existential design constraint, not a feature: **eliminate cognitive load.**
The app must passively ingest and auto-categorize; it asks the user for a decision only when one is
genuinely required.

---

## 2. Beachhead (narrow first, expand later)

**Nigeria urban professionals + freelancers.** Chosen because: lowest CAC segment (B2C fintech
$166–258 vs. B2B $1,450+), research-backed, and the zero-friction data wedge (bank SMS alerts)
works natively. Diaspora / pan-African / Western-consumer are explicitly deferred — the research
calls broad multi-market and Western-consumer entry "mathematically unviable" for a lean entrant.

Implications locked by this choice:
- **Payments:** Paystack / Flutterwave. Naira pricing. Floor ≈ ₦-equivalent of $3–4/mo to clear COGS.
- **FX matters:** many freelancers earn USD (Upwork/Payoneer/Wise), spend Naira.
- **Regulation:** stay Tier-0 (unlicensed) as long as possible — do NOT hold/move funds, do NOT
  connect open banking without a Tier 2/3 bank sponsor.

---

## 3. The friction wall & the data-in strategy (make-or-break)

Research's harshest, most-repeated lesson: **any app requiring manual logging/categorizing dies.**
The whole business lives or dies on how money data gets in with ~zero user effort.

**Chosen data-in paths (owner-approved):**
1. **AI capture (Path 2):** snap a receipt / send a voice note / paste text → Mistral parses to
   structured, Zod-validated transactions. No license. Fits existing stack.
2. **Bank SMS/email alert parsing (Path 3) — the wedge:** every Nigerian bank texts/emails on every
   debit + credit. Parse those into auto-categorized transactions with **no open-banking license.**
   - PWA phase: email-forwarding + paste-to-parse.
   - React Native phase: Android notification-listener reads bank alerts automatically.
3. **WhatsApp (capture + nudge channel):** the research's #1 emerging-market recommendation. Forward
   a receipt / voice note / question to a WhatsApp number; it feeds the SAME pipeline and sends
   confirmations + nudges back. Not a separate product — a low-friction front door.

**Deferred:** open banking (Mono/Okra) until a bank sponsor exists and COGS is justified. This
sidesteps the single biggest regulatory + friction wall simultaneously.

---

## 4. Monetization — WTP levers ("keep more, grow more")

**Paid-wedge framing (owner-approved, hybrid):** tax urgency (Nigeria Tax Act 2025 — mandatory
self-assessment now in effect) drives the **first payment**; wealth-growth drives **retention**.
Single promise: *the AI finds money you're leaking (tax + waste) AND grows what's left.*

**Levers, sequenced (owner-selected in bold):**

| Lever | WTP strength | Notes |
|---|---|---|
| **FX intelligence (USD earners)** | Very high, daily | Real Naira value of USD income; conversion timing/route savings; FX gain/loss. Possibly the strongest day-one hook for freelancers. |
| **Tax-compliance shield + filing guide** | High, urgent | Tax Act 2025. From categorized data: estimated tax owed, deductible expenses + ₦ saved, step-by-step TaxPro Max filing guide, accountant handoff. |
| **Subscription & leak detection** | High | "You waste ₦X/mo on idle subscriptions." The "app pays for itself" proof. Strong retention + conversion. |
| **Auto-save + yield routing** | High (proven in NG) | PiggyVest/Cowrywise behavior. See license note below — ships as advice → referral → powered-by. |
| Proof-of-income statements | High, urgent (add later) | One-tap certified income/expense statement for visas/loans/landlords. People pay accountants for this today. |
| **Black tax + ajo/esusu** | Retention + moat | See §5. Culturally essential; unserved by any app. |
| Accountant marketplace | Revenue line | KeepAm-style; one-off filing fees (~₦50k). Later. |
| Runway / income smoothing | Retention | Lumpy freelance income; "2.4 months runway; set aside ₦X." Later. |

### Auto-save without a license (owner question, resolved)
Never hold or move customer funds (that wall killed startups in the research). Deliver savings as:
1. **Advice-only (day one):** compute "move ₦X to savings now," one-tap **deep-link** to the user's
   PiggyVest/Cowrywise. We never touch money.
2. **Referral-integrated:** route into licensed partners' APIs; partner custodies funds; we earn
   commission and own the intelligence layer.
3. **Powered-by (later, with traction):** a licensed partner white-labels custody; we own UX + data.

### Black tax — what it does (owner asked to expand)
Black tax = the cultural reality that NG earners support family/dependents. Western apps treat these
as random overspend and nag — tone-deaf, a churn driver. Instead we:
- **Recognize & name** family-support transfers as a legitimate category (not "miscellaneous").
- **Budget it as a committed obligation**, like a bill ("you typically send ₦Y/mo — reserved").
- **Protect the user:** flag when support threatens their runway/goals; help set sustainable limits
  ("this delays your emergency fund by 4 months").
- **Track ajo/esusu/adashe** rotating savings groups — contributions, payout turns, net position.
  No app models this; it is both a WTP lever and a moat.

---

## 5. The moat — a compounding flywheel (owner-approved: 1→2→3, "data & intelligence are the real moat")

Features (FX, tax, leak detection, savings) get copied by Xara/POQT/TallyPadi/KeepAm in a sprint.
The durable moat is **not** any feature — in the AI era it is **proprietary data and the intelligence
trained on it.** The four elements below are not a list of separate moats; they are one self-reinforcing
flywheel, entered at stage 1 and compounding thereafter:

1. **Cultural / local depth (entry point, day one).** The only moat available without scale. Black tax,
   ajo/esusu, NG tax law, FX-for-freelancers, local merchants modeled so deeply a thin clone or Western
   app feels alien. This attracts the *right* users doing the *right* behaviors → which generates →
2. **Proprietary NG financial data.** Parsing millions of NG bank SMS / receipts / voice notes builds
   the best NG-specific merchant / category / FX-rate / subscription-price dataset that exists. No
   competitor and no global model has it → which trains →
3. **Superior intelligence.** Categorization, FX-timing advice, tax estimation, and coaching that are
   measurably better *for Nigerians* than any global model or clone can produce. A better product →
   attracts and retains more users → which deepens →
4. **Switching costs.** Years of financial history + 5-yr tax/audit records + an AI coach that knows
   *you* = leaving means losing your financial memory and your context. Longer retention → generates
   **more proprietary data** → back to stage 2. The loop tightens over time.

**Why it holds:** a competitor can copy a *feature* in a sprint; they cannot copy a two-year NG-specific
dataset or a coaching model tuned on it. **Data → intelligence → better product → more users → more
data.** Trust/brand is the *outcome* of running this loop well (research: capital now favors trust over
speed), a north star — not a standalone pillar.

> **One line:** cultural depth wins the right first users; their data trains an intelligence no one can
> copy; that intelligence + financial memory locks them in and feeds the next turn of the wheel.

---

## 6. Unit-economics guardrails (from research)

- B2C fintech CAC $166–258; target **LTV:CAC ≥ 3:1** → retention is existential (loops back to §1).
- COGS ≈ **$0.50–1.00/active user/mo** (LLM tokens + WhatsApp Utility msgs + any API). Use cheap/fast
  models for routing/extraction, reserve flagship models for reasoning exceptions.
- Minimum viable price ≈ **$3–4/mo-equivalent** for 70–80% gross margin.
- Repairing involuntary churn (payment-retry logic) alone can lift revenue up to ~8.6% yr 1.

---

## 6b. Stack decision — Supabase (locked 2026-07-02, Claude's call at owner's request)

Owner leaned Firebase (familiarity, offline, push, RN, GCP); asked Claude to decide. **Decision: Supabase.**

Rationale: the product's core value AND moat are the reporting/coaching/wealth intelligence — native to
Postgres (SQL aggregation, pgvector), a bolt-on for Firestore (needs BigQuery for analytics). Tie-breaker:
Claude writes the backend, so Firebase's familiarity/speed edge (which is a client/UI concern) largely
doesn't apply; owner's Firebase fluency still pays off on the UI, where Supabase's client SDKs are also
clean. Firebase's real wins (offline, realtime, push) are additive at the RN phase; the analytics,
multi-tenant RLS isolation, AML retention, and vector search are core-now and hard to retrofit. No rework:
Tasks 1–4 already stand on Supabase; "Cove MVP" project is live.

Offline/push added at the RN phase (PowerSync or WatermelonDB for sync; FCM/Expo for push) — not coupled
to the database choice.

## 7. Platform path

**PWA first → React Native mobile later.** PWA validates the wedge cheaply (installable, no app-store
friction, email/paste + WhatsApp capture). RN unlocks the Android notification-listener that makes
bank-SMS capture fully automatic — the friction endgame. Existing stack decisions (Supabase, Mistral,
monochrome, integer cents, AI-proposes-user-confirms, RLS) carry into the PWA build.

---

## 8. Open questions / to validate before heavy build

1. ~~Moat sequence~~ — **RESOLVED** (§5): owner approved the 1→2→3 flywheel; data + intelligence are the core moat.
2. ~~SMS-parsing feasibility spike~~ — **DONE 2026-07-02, PASSED.** Ran real First Bank alerts through
   `mistral-small-latest` (JSON mode, temp 0). 3/3 parsed correctly: direction, amount (kobo), timestamp
   (+01:00 WAT), balance-after, and — critically — decoded cryptic Desc codes (CPWInward, CEVA:TRF,
   FIP:MB:OPY→"Opay mobile transfer"). **Key win:** correctly detected SELF-TRANSFERS (First Bank↔Opay,
   same owner) as `is_self_transfer:true` / `transfer_self` — the #1 double-counting trap in NG money apps.
   Low-info alerts (inward credit, no counterparty) were honestly marked low-confidence rather than
   hallucinated → product needs a lightweight "confirm this one?" path for sub-threshold items.
   Cost ~$0.00017/parse ≈ **$0.10/user/mo** at ~600 parses — well inside the $0.50–1.00 COGS envelope.
   Self-transfer detection is itself part of the moat.
   **Receipt-image spike DONE 2026-07-02, PASSED:** OPay/OWealth screenshot → `mistral-small-latest`
   (vision) extracted app, ₦4,200 debit, recipient, bank, session ID, "Successful" status in one shot
   (~$0.00045). **Cross-source dedup discovered:** the receipt's session ID + amount MATCH SMS Sample 1 —
   same transaction seen twice (SMS + app). → Product MUST dedup across channels (SMS/receipt/WhatsApp)
   via session ID + amount + timestamp; handling it well is moat. STILL TO TEST: voice (Voxtral); more
   banks (GTB, Access, Zenith, Kuda, Moniepoint, PalmPay).

**Voice spike DONE 2026-07-02, PASSED (full round-trip):** TTS (`voxtral-mini-tts-latest`, voice
`en_paul_neutral`) generated speech → Voxtral transcription (`voxtral-mini-2602`) returned clean text
("5,000 Naira", "10K" normalized) → `mistral-small-latest` parsed into 2 transactions, correctly tagging
"sent 10k to my mum" as `family_support` @0.99. All 3 capture paths now proven: SMS, receipt-image, voice.
(Gotcha for build: Mistral TTS returns JSON `{audio_data: base64, format}`, NOT raw audio bytes.)

**ANTI-WRAPPER ARCHITECTURE (core principle, owner-emphasized 2x — "must not be a wrapper"):**
The vision spike marked the ₦4,200 as NOT a self-transfer because a stateless prompt can't know First Bank
3154061491 is the user's own account (it was Opay→own First Bank = cross-account self-move). Fixing this =
the whole difference between a product and a wrapper. Intelligence lives in the SYSTEM around the model:
  1. **Stateful per-user account registry** — know the user's own accounts (Opay/First Bank/Kuda/PalmPay);
     net both legs of an inter-account move to zero instead of counting income+expense.
  2. **Cross-source dedup engine** — same txn via SMS + receipt + WhatsApp merged via session-id/amount/time.
  3. **Learning categorization** — per-user corrections persist via pgvector embeddings of merchant/desc;
     gets smarter about THIS user's money. This is the moat; a wrapper can't accumulate it.
  4. **Deterministic money math in our code, never the LLM** — model EXTRACTS, our code COMPUTES (cents,
     budgets, tax, FX). Prompt engineering is top-notch WITHIN this frame (schemas, confidence, honest
     uncertainty, NG-context prompts) but intelligence = system, not prompt.

**Master PRD written 2026-07-02:** full shareable idea+design doc at `C:\Users\imman\Downloads\Product
Requirements Document.md` (also copied into this repo) — includes team-facing UI/UX & design requirements.
3. **Deeper research pass** (optional) — WTP by lever, competitor pricing (Xara/POQT/KeepAm), Tax Act
   2025 specifics, savings-partner API terms.
4. **Name** — still TBD; decide before public launch, not before code.
5. **Regulatory read** — confirm the advice-only/referral savings model and SMS-parsing keep us
   Tier-0 (no license) with a lawyer before monetizing savings.

---

## 9. What this changes for the existing build

The backend already built (money utils, Supabase auth, schema-in-progress) is still valid — money
math, multi-tenant RLS, and AI-proposes-confirms are stack-agnostic foundations. What changes is
**scope and priority**: the SMS/receipt/voice ingestion pipeline and the WTP-lever engines (FX, tax,
leak detection) become the core, and the generic "budget CRUD" recedes. The Phase-1 plan will be
revised to match this strategy once the map is approved.
