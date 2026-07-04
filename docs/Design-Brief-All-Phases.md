# Design Brief — AI Money Coach · All Phases
<!-- Universal audience; launches first in Nigeria where bank/tax coverage is fullest. Voice is human-universal, not geo-branded. -->

## For AI design generation (Wonder.design → React + Tailwind)

**Version 1.0 · 3 July 2026 · Name: **Spry** · domain usespry.xyz**

---

## 0. How to use this brief (read first)

You are designing a **mobile-only Progressive Web App** (no desktop/tablet layouts — design at **390×844**,
iPhone-class; must also work down to **360px** width on mid-range Android). Output is **React + Tailwind**.

**Build order for the generator:** (1) install the **design tokens** (§3) as Tailwind theme values; (2) build
the **component library** (§4) as reusable components; (3) then generate **each screen** (§6) from those
components. Do not hand-style screens ad hoc — compose from tokens + components so the whole app is one system.

**Scope:** this brief covers **ALL phases**. Each screen/feature is tagged **[MVP]**, **[P2]**, or **[P3+]** so
you design the complete system but we build in order. Design every tagged screen — later phases inform layout now.

**Non-negotiables (do not deviate):** mobile-only · money shown by sign+weight+icon never color · integer-accurate
money display · Home is called "Home" (never "Dashboard") · capture is a **chat surface, not a FAB** · calm,
never-nagging tone.

---

## 1. Product in one line

An **AI money coach** for anyone who earns and spends — freelancers, salary earners, students, everyday people
(launching first where coverage is fullest): it passively understands your money (from bank
SMS, receipts, and voice), and actively helps you **keep more and grow more** — by talking to you like a smart
friend who's got your back. Expense tracking is the sensor; **wealth and confidence are the product.**

Reference the energy of **Cash App / Revolut**, the trust of **Coinbase**, the warmth of **Nubank / Cleo** — but
distinctive via a **monochrome + electric-blue** system and a **conversation-first** heart.

---

## 2. Brand soul & voice

> **⚠️ AUTHORITATIVE COPY/VOICE:** the full voice system — persona, the grow-wealth-not-budget-police language,
> lexicon (say/don't-say), tone-by-moment, and reusable copy patterns — lives in **`Spry — Brand Language.md`**
> (repo: `docs/Brand-Language.md`). That doc governs ALL copy across app + landing and supersedes the summary
> below. Every string you write must follow it. Summary retained here for quick orientation.

**Personality: bold, energetic, warm.** Confident and motivating, never clinical. A coach who celebrates wins,
softens hard truths, and always points forward. **Universal + world-class** — warm and human for anyone,
anywhere; not tied to one nationality in tone. (The product supports local specifics — currency, tax, culturally
familiar money habits — but the *voice* is human-universal, not geo-branded.)

**Copy voice (this MUST be consistent everywhere — it's part of the brand):**
- **Direct & human.** "You've got ₦42,300 left this month." Not "Your remaining monthly budget balance is…"
- **Encouraging, never scolding.** "Nice — you spent 12% less on transport 👏" NOT "You overspent on food."
- **Second person, active.** "Let's set your first goal." "Here's money you can keep."
- **Quantify value immediately.** "This AWS bill is a business expense — that's ₦8,400 off your tax."
- **Culturally fluent.** Family support and rotating-savings groups (ajo/esusu and their equivalents) are normal,
  respected money habits — never "wasteful spending." Model these as real features; keep the *labels* adaptable
  per market (don't hardcode one culture's slang into universal UI).
- **Short.** Mobile. One idea per line. Big number first, explanation second.
- **Warmth is universal, not geo-locked.** Encouraging, a little playful ("That's a big week 📈") — tasteful,
  never forced, never tied to one nationality's slang in the core UI.
- **Never:** guilt, jargon ("categorized transaction"), fake urgency, or exposing AI uncertainty as fact.

**Micro-copy examples (reuse these patterns):**
- Capture confirm: *"✅ ₦4,200 to Chukwudebere — logged. Not you? Tap to fix."*
- Low confidence: *"I think this was Transport — right?"* [Yes] [Change]
- Empty home: *"Let's see where your money goes. Paste your last bank alert to start."*
- Tax value: *"You've saved ₦12,000 in deductions so far this year. Keep going."*
- Celebration: *"🎉 Goal hit! You saved ₦100,000 for your laptop."*

---

## 2.5 DESIGN SYSTEM — summary (build this whole system BEFORE any screen)

This app must read as **one coherent system**, not a set of one-off screens. Establish, in order:
1. **Foundations** — color tokens (§3.1), typography (§3.2: **Gabarito + Plus Jakarta Sans**, no Inter),
   spacing/radius/elevation/motion (§3.3), iconography (below).
2. **Primitives** — Button, AmountText, Pill/Chip, Toggle, SegmentedControl, Input, Sheet, Card.
3. **Composite components** (§4) — TxnRow, StatCard/BalanceHero, InsightCard, GoalCard, chat components,
   chart primitives, NotificationRow, Paywall Sheet, EmptyState/Skeleton/ErrorState/OfflineBanner.
4. **Patterns** — capture→confirm, celebration moments, low-confidence confirm, soft paywall, empty/loading/error/offline.
5. **Screens** (§6) — composed only from the above.

**Iconography:** one consistent set — use a **rounded** icon family to match the type (e.g. **Iconsax** rounded,
or **Lucide** with rounded caps). Line weight consistent; interactive icons in `--text`, active/AI in `--blue`.
Money direction icons = up-caret (income) / down-caret (expense). Never rely on icon color alone for meaning.

**System rules that apply to every component:** mono canvas + one blue accent · money by sign+weight+icon (never
color) · generous rounding · tabular numerals on all amounts · 44×44 min targets · dark & light (auto) · calm,
encouraging copy · design empty/loading/error/offline for everything.

---

## 3. Design system — TOKENS (install as Tailwind theme)

> **AUTHORITATIVE TOKENS:** full color system (primitives -> semantics + descriptions), responsive typography (mobile/tablet/desktop), liquid-glass spec, spacing/motion live in **`Design-Tokens-and-Systems.md`** (aka "Spry — Design Tokens & Systems"). That doc is the SOURCE OF TRUTH and supersedes token values in this brief where they differ. Implement from it.

### 3.1 Color

**Philosophy:** monochrome canvas, **one electric blue** as the single functional accent (interactive elements,
primary CTAs, links, AI/coach moments, key data series). **Money direction is NEVER color-coded** — use sign
(+/−, U+2212 for minus), weight, and an up/down icon instead. This keeps the mono system pure and distinctive.

Design **both dark and light** (theme = auto/follows system). Dark is the hero — make it feel premium.

```
/* Neutrals (mono) */
--bg            dark: #0A0A0B   light: #FFFFFF
--surface       dark: #141416   light: #F7F7F8   (cards, sheets)
--surface-2     dark: #1D1D20   light: #EFEFF1   (nested, inputs)
--border        dark: #2A2A2E   light: #E6E6E9   (hairlines)
--text          dark: #FAFAFA   light: #0A0A0B
--text-muted    dark: #A0A0A8   light: #6B6B72
--text-faint    dark: #6B6B72   light: #A0A0A8

/* Functional blue (the ONE accent) */
--blue          #2E6BFF   (primary action, links, AI)
--blue-hover    #1F57E6
--blue-subtle   dark: rgba(46,107,255,0.14)  light: rgba(46,107,255,0.10)  (tints, AI bubbles)
--on-blue       #FFFFFF

/* Semantic (use SPARINGLY — status only, NOT money direction) */
--positive      #1F9E6B   (goal hit, verified, success ticks) — used as ICON/BADGE tint, never on amounts
--warning       #E6A21F   (over-budget nudge, gentle)
--danger        #E5484D   (destructive actions, errors only)
--focus-ring    --blue
```
**Money amounts:** income = `+₦X` in **semibold**, up-caret icon; expense = `−₦X` in **regular** weight,
down-caret icon. Both in `--text` (mono). Emphasis by weight, not hue.

### 3.2 Typography — LOCKED: Gabarito (display) + Plus Jakarta Sans (body). Both Google Fonts. NO Inter.

**Gabarito** = headlines, hero balances, big celebration numbers (rounded, warm, characterful — carries the
energy). **Plus Jakarta Sans** = all body, UI, labels, and **all money amounts** (modern, rounded, excellent
**tabular** numerals). Load both from Google Fonts. Do not substitute Inter or any other family.

```
--font-display: "Gabarito", ui-rounded, system-ui;      /* headlines + big numbers */
--font-sans:    "Plus Jakarta Sans", ui-rounded, system-ui;  /* body, UI, labels */
--font-num:     "Plus Jakarta Sans";  font-variant-numeric: tabular-nums;  /* ALL money is tabular */
/* Google Fonts import:
   Gabarito: wght 400–900 ; Plus Jakarta Sans: wght 400–800 */

Type scale (mobile). "font" column = which family:
name      size/line  weight  font        use
display   40/44      800     Gabarito     hero balances, celebration numbers
h1        30/36      800     Gabarito     screen titles, big values
h2        24/30      700     Gabarito     section headers
h3        20/26      700     Gabarito     card titles
body-lg   17/26      500     Jakarta      lead paragraphs, coach messages
body      15/22      500     Jakarta      default body/UI
label     13/18      600     Jakarta      nav, chips, meta
caption   12/16      600     Jakarta      eyebrows (uppercase +tracking)
amount    (varies)   —       Jakarta      ALWAYS tabular-nums; big balances use display size + Gabarito 800
```
Rule of thumb: **Gabarito for anything big/bold** (headlines + hero money), **Plus Jakarta Sans for everything
else**, and **tabular-nums on every amount** so digits align in columns. Headlines 700–800; body weight 500.

### 3.3 Spacing, radius, elevation, motion

```
Spacing scale (Tailwind): 4,8,12,16,20,24,32,40,48,64  (base unit 4)
Screen padding: 20px horizontal. Section gap: 24–32px.
Radius: --r-sm 10 · --r-md 16 · --r-lg 22 (cards) · --r-xl 28 (sheets/modals) · --r-full 999 (pills, avatars)
  → generous rounding everywhere (matches friendly personality).
Elevation (dark): use --surface lightening + subtle border, minimal shadow. (light): soft shadow
  0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06) for sheets/cards.
Touch targets: min 44×44. Bottom-safe-area aware.

Motion (rich & celebratory — see §7):
--ease-out: cubic-bezier(0.16,1,0.3,1)   /* springy, confident */
--dur-fast 120ms · --dur 220ms · --dur-slow 400ms
Number transitions: count-up on value change. Sheets: spring slide-up. Celebrations: confetti/scale pop (tasteful).
Respect prefers-reduced-motion (drop to fades).
```

---

## 4. Component library (build these first, reuse everywhere)

- **AppShell** — mobile viewport, safe areas, bottom nav host.
- **BottomNav** — 5 items; center item is the **Coach** (chat) with a distinct blue-ringed treatment (NOT a FAB —
  it's a real tab that opens the full chat surface). Items: Home · Money (transactions) · **Coach** · Insights · Profile.
- **AmountText** — renders money with sign+weight+icon per §3.1; props: cents, currency, direction, size.
- **StatCard / BalanceHero** — big tabular number, label, optional trend sparkline (blue), optional delta chip.
- **TxnRow** — merchant/counterparty, category chip, date, source badge (sms/receipt/voice/manual icons),
  AmountText; self-transfers/dupes visually de-emphasized (muted, "transfer" tag, never counted).
- **CategoryChip**, **Pill**, **SegmentedControl**, **Toggle**, **Slider**.
- **Button** — primary (blue), secondary (surface-2 + border), ghost, destructive; full-width mobile variant.
- **Sheet / BottomSheet** — the primary modal pattern (spring slide-up, drag-to-dismiss, --r-xl top corners).
- **Chip row / Filter bar.**
- **Chat components** (see §6.3) — MessageBubble (user vs coach), Composer (multi-modal input bar),
  ProposalCard (parsed transaction awaiting confirm), VoiceButton (in-composer), AttachmentPreview.
- **Chart primitives** (bold & simple): BarTrend, DonutSpend, LineProjection — mono + single blue key series,
  big labels, few gridlines. (Follow a clean data-viz system; large legible marks over dense charts.)
- **InsightCard** — coach insight: icon, one-line headline (big), supporting line, optional action.
- **GoalCard** — goal name, progress ring/bar (blue), amount saved / target, projected date.
- **Toast / ConfirmBanner** — the "✅ logged — not you? fix" pattern.
- **EmptyState**, **Skeleton**, **ErrorState**, **OfflineBanner** — see §8.
- **Paywall Sheet** — soft upgrade with blurred preview of the locked value.
- **NotificationRow** — icon, title, body, timestamp, unread dot.
- **FeedbackInline** — subtle 👍/👎 or "Was this helpful?" used in specific spots (§10).

---

## 5. Navigation & information architecture

**Bottom nav (5), Home is the anchor, Coach is the heart:**
```
[ Home ]  [ Money ]  [ ◎ Coach ]  [ Insights ]  [ Profile ]
```
- **Coach** (center) is visually elevated (blue ring, slightly larger) but is a **tab, not a FAB** — tapping it
  opens the full-screen conversational surface where ALL capture (voice/text/paste/image/doc) AND Q&A happen.
- No desktop layout. No hamburger. Everything reachable in ≤2 taps.
- A small **notifications bell** lives top-right of Home (and a Notifications screen, §6.9).

---

## 6. Screens (design every one; tags = build phase)

> **How to read §6:** the specific layouts, element orders, and component choices below are **strong
> suggestions / design intent** — a starting point so nothing is missed, not rigid law. Use your craft: improve
> layouts, propose better patterns, add delight. **What is NOT negotiable** (hold these firm): the *feature set*
> and what each screen must let the user *do*; the design-system foundations (§2.5, §3 — colors, **Gabarito +
> Plus Jakarta Sans**, mono+blue, money by sign+weight+icon never color); mobile-only; Home not "Dashboard";
> capture = chat surface not FAB; calm never-nagging voice; every state designed (empty/loading/error/offline).
> Everything else in §6 is a suggestion you may better.

### 6.1 Onboarding [MVP] — hybrid: quick core + optional deep
Goal: reach the "aha" (first transaction parsed **live**) in under a minute, while collecting just enough to
personalize the coach from message one. Feel: welcoming, momentum, a coach getting to know you (Cleo/Revolut-grade).

Flow:
1. **Welcome** — bold value line ("Your money, finally making sense."), [Get started]. Sign up (email/password;
   design social-auth slots for later).
2. **Quick core (3–4 must-answer, one per screen, big friendly options):**
   - Income type: Salary · Freelance/Self-employed · Both
   - Do you earn in USD/foreign currency? Yes/No (drives FX features)
   - Who depends on you? (family support context) — Just me · I support family · It varies
   - Your #1 money goal right now: Save more · Understand spending · Handle tax · Grow wealth
3. **Connect a capture channel (the aha):** "Paste your last bank alert" (textarea) OR snap a receipt OR skip.
   On paste → show it **parse live** into a clean transaction card → "That's it. I'll do this for every alert."
4. **Optional deep (skippable):** "Want your coach to understand you better?" expandable — rent (for tax relief),
   typical monthly income range, savings target, payday. Progress ring; "Finish later" always available.
5. **Land on Home**, now showing the first transaction + first coach insight.

Design all empty/skip paths. Never block on the optional step.

### 6.2 Home [MVP] — the calm anchor
NOT a dense dashboard — a calm, glanceable "am I okay / am I growing?" view. Order top→bottom:
- **Top bar:** greeting ("Morning, Emmanuel") + notifications bell (unread dot).
- **BalanceHero:** total position across wallets (big display number, tabular). Subtle trend sparkline.
- **This month:** compact income vs spend (two AmountTexts, sign+weight+icon; a slim BarTrend). Neutral framing,
  never a red alarm.
- **1–2 InsightCards** (coach's proactive voice): "You're on track", "₦X on transport, down 12%", a nudge.
- **Goals strip:** horizontal GoalCards (progress rings).
- **Quick capture prompt:** a slim entry that opens the Coach chat (e.g. "Log something…" with mic + camera icons)
  — this is the bridge to the chat heart, NOT a FAB.
- Pull-to-refresh; celebratory count-up on values.

### 6.3 Coach [MVP] — the heart: multi-modal chat (capture + Q&A in one)
This is the signature surface. It is a **full conversational space**, beautifully designed — NOT a utility popup,
NOT a FAB. Everything the AI does happens here.

Layout:
- **Header:** coach identity (name/avatar or a subtle blue AI mark), context ("Here to help with your money").
- **Message stream:** MessageBubbles — coach (surface, left, blue AI accent) vs user (blue-subtle, right).
  Rich content in bubbles: ProposalCards, InsightCards, mini-charts, celebration moments.
- **The Composer (multi-modal input bar) — pinned bottom, above nav.** This is critical and must feel premium:
  - Text field ("Ask anything, or log a spend…").
  - **Voice** — tap mic → live waveform/recording state → transcribes → becomes a message. (Prominent, not hidden.)
  - **Attach** — one control opening: 📷 snap receipt · 🖼️ upload image · 📄 upload document (PDF/statement) ·
    📋 paste text. Show **AttachmentPreview** chips before send.
  - Send button (blue).
- **Capture → confirm flow (inline in chat):** user sends a receipt/voice/paste → coach replies with a
  **ProposalCard(s)** (parsed transaction: amount, merchant, category, date, source badge, confidence). User
  taps [Save] or edits inline. Low-confidence items show the "I think this was Transport — right?" treatment.
  High-confidence can auto-save with an undo toast. Duplicates/self-transfers surfaced as "already logged / this
  is a transfer between your accounts."
- **Q&A:** "How much on food last month?" → coach answers with a number + tiny chart + source cite. Streaming.
- **Suggested prompts** (chips) when empty: "Log a spend", "How am I doing?", "What can I deduct?", "Am I on track?"
- Design the empty state, recording state, uploading/parsing state, error ("couldn't read that — try again or
  add manually"), and offline (queue + "will process when back online").

### 6.4 Money / Transactions [MVP]
- Header: month selector, search, filter (category, source, account).
- Grouped by day. **TxnRow** per item; running section subtotals.
- **Self-transfers & duplicates de-emphasized/merged** — muted style + "transfer" / "duplicate of…" tag, never
  double-counted in totals. (This visible correctness is a trust signal.)
- Tap row → **Detail sheet:** full info, **source provenance** (which SMS/receipt/voice produced it, viewable),
  edit fields, recategorize (framed as "teach your coach"), split, mark as transfer, delete.
- Empty state guides first capture.

### 6.5 Insights [MVP core; leak/FX = P2 paid]
"Understand + plan," bold & simple viz:
- **Spend by category** (DonutSpend + ranked list, pct, AmountText). [MVP]
- **Spend over time** (BarTrend daily/weekly/monthly). [MVP]
- **Month-end projection** (LineProjection: "At this rate, ₦X by the 30th"). [MVP]
- **Budgets** as gentle guides (progress bars; over-budget = calm warning tint, never red alarm). [MVP]
- **Subscription / leak detection** ⭐[P2 paid]: "₦X/mo on idle subscriptions" with a list + cancel guidance.
- **FX intelligence** ⭐[P2 paid]: for USD earners — ₦-value of your $, gain/loss, convert-now-vs-later insight
  (INFORMATION only, no money movement). Design a distinct "FX" card/section.

### 6.6 Tax ⭐ [P2 paid]
Reduce anxiety; frame as "handled/protected."
- **Tax estimate** hero: estimated tax owed under Nigeria Tax Act 2025 (big number) + "as of today."
- **Deductions found:** list of deductible expenses with **₦ saved** each, running total ("₦12,000 saved").
- **What you can still do:** guidance chips (log rent for relief, categorize business expenses).
- **Filing guide:** step-by-step "how to file on TaxPro Max" (educational).
- Prominent **"Estimate, not professional advice"** disclaimer (calm, not scary). No filing-as-agent.

### 6.7 Grow / Goals [MVP]
"Grow wealth" as tracking + behavior (NO money custody, NO savings deep-links — out of scope).
- Goals list (GoalCards, progress rings, projected date "you'll hit this by Oct").
- Create goal (name, target, optional date). Coach suggests contributions ("set aside ₦X/week to hit this").
- **Black-tax & ajo/esusu tracking:** dedicated, respectful UI — track family support as a planned commitment;
  track rotating-savings-group contributions + payout turn + net position. (Culturally specific; a differentiator.)
- Celebration moment on goal hit (§7).

### 6.8 Notifications [MVP]
A real screen (full app). NotificationRows grouped by time. Types: coach nudges ("spend spike"), capture confirms,
weekly/monthly summary ready, goal milestones, budget gentle-warnings, tax reminders, subscription alerts [P2].
Unread dots; tap → deep-link to the relevant screen. Design settings for which push notifications are on (§6.10).
Tone always calm/encouraging.

### 6.9 Profile / Settings [MVP]
- Profile header (name, plan badge free/paid).
- **Accounts / wallets:** the account registry — user labels which accounts are theirs (First Bank, Opay, Kuda…),
  masked refs; this powers self-transfer detection. Add/edit/remove.
- **Capture channels:** how alerts get in (paste, email-forward setup [MVP]; auto-listener [P3 native]); WhatsApp link [P2].
- **Plan & billing** (Paystack) [P2]: free vs paid, upgrade, manage.
- Currency/country, notifications prefs, privacy & data controls (export/delete), appearance (auto/dark/light),
  help, sign out.

### 6.10 Pricing, Paywall & Upgrade Points ⭐ [P2] — design the full set
**4-tier ladder** (see PRD §12.1): **Free · Plus ₦500/$2.99 · Pro ₦1,500/$5.99 · Premium ₦3,000/$9.99**
(annual = 2 months free). **Geo-aware currency:** show **NGN in Nigeria, USD elsewhere** — design the price
components so currency + amount are data-driven (a `PriceTag` component that takes {currency, amounts}), never
hardcoded. Copy follows Brand Language (grow-wealth, "unlock" not "denied", no guilt).

Design these surfaces:
1. **Pricing screen / comparison** — the 4 tiers, feature comparison, monthly⇄annual toggle (annual nudged,
   "2 months free"), geo currency. Clear "what you unlock" per tier, grow-wealth framing.
2. **Paywall Sheet (the reusable upgrade moment)** — blurred real preview of the locked value + one-line
   benefit + price + [Unlock] + subtle [Maybe later]. One component, reused at every upgrade point below.
3. **The upgrade points — design the limit-reached moment for EACH** (these are the revenue surface, not
   afterthoughts): AI-parse cap hit (free ~30/mo) · daily chat cap hit (~5/day) · tap Tax · tap FX · tap leak
   detection · tap projections · add 2nd budget / 2nd goal / 3rd account · scroll past 90-day history · tap
   export/proof-of-income · reach for unlimited AI / bulk upload / auto-capture listener. Each = a soft,
   value-first modal/sheet/inline upsell showing what they'd GAIN. Never a bare "limit reached" wall, never guilt.
4. **Post-upgrade success** + **manage-plan** states (upgrade, downgrade, annual/monthly switch).
Frame everything as "unlock / go further," never "denied." Value-first, no pressure, no dark patterns.

### 6.11 [P3+] Native-app surfaces (design hooks now)
- **Auto-capture (notification listener)** — the paid superpower; design the "turn on auto-capture" flow + its
  always-on quiet indicator. (Built in the React Native phase; leave the UI slot.)
- Push notification styles; app icon; splash.

---

## 7. Interactions & motion (rich & celebratory, tasteful)

- **Number count-ups** on balances/totals when they change or load.
- **Sheets** spring up (`--ease-out`), drag-to-dismiss.
- **Capture success:** satisfying check + toast; a subtle pop on the new transaction.
- **Celebrations** (goal hit, money saved milestone, tax deduction found, first capture): confetti/scale pop +
  a shareable moment card ("I saved ₦100k with Spry") — these drive word-of-mouth (our zero-CAC growth). Tasteful, brief.
- **AI/coach "thinking":** a calm blue shimmer/typing indicator (never a jarring spinner).
- **Haptics** on key confirmations (where PWA supports).
- **prefers-reduced-motion:** replace movement with fades; keep it fully usable.

---

## 8. States (design for EVERY screen)

- **Empty:** warm + guiding, never a sad blank ("Paste your first bank alert to begin"). Each list/insight/goal
  empty state points to the next action.
- **Loading:** skeletons; optimistic UI where possible (assume slow 3G).
- **Low-confidence / needs-confirm:** the "I think this was X — right?" treatment for confidence below threshold
  or pending review. Distinct but calm.
- **Error:** friendly, recoverable ("Couldn't read that — try again or add manually"). Never raw errors.
- **Offline:** cached data + subtle "offline, will sync" banner; queue captures.
- **Duplicate / self-transfer:** merged/de-emphasized so totals never double-count.

---

## 9. Invisible learning + feedback (the compounding moat)

**Invisible behavioral telemetry → private per-user model.** The app silently records implicit signals the user
never sees as "settings": which insights they tap/dwell on/dismiss, when they open the app, which nudges they act
on, categories they correct, capture channel preferences, time-to-confirm, goals they engage. This feeds a private
per-user model so coaching feels *uncannily* personal over time. **Design implication:** every InsightCard, nudge,
ProposalCard, and coach message is an implicit signal surface — build them so a tap/dismiss/dwell is meaningfully
distinct. Do NOT expose this as a visible dashboard. Disclosed generically in the privacy policy.

**Explicit feedback touchpoints (light, specific — for labeled data):** a subtle "Was this helpful? 👍/👎" on
coach Q&A answers and monthly summaries; a "good call / not quite" on categorization corrections. Keep rare and
unobtrusive — most learning is invisible.

---

## 10. Accessibility & performance

- WCAG AA contrast (mono system helps; verify blue-on-dark and text-muted pass). Don't rely on color alone
  (money uses sign+icon+weight — already compliant).
- Dynamic type friendly; min 44×44 targets; full keyboard/screen-reader labels.
- **Low-data, fast on mid-range Android:** lightweight assets, lazy-load charts, skeletons, optimistic UI,
  graceful offline. This is a hard requirement for the Nigerian market.

---

## 11. Phase map (design all; build in order)

- **[MVP] free-tier core:** Onboarding · Home · Coach (text/paste/voice/image capture + Q&A) · Money · Insights
  (category/time/projection/budgets) · Goals (incl. black-tax/ajo) · Notifications · Profile/Settings · all states.
- **[P2] paid tier + monetization:** Tax · FX intelligence · subscription/leak detection · unlimited history +
  export/proof-of-income · Paywall · Paystack billing · WhatsApp capture.
- **[P3+] native:** auto-capture notification listener (the paid superpower) · push · app icon/splash.

---

## 12. What NOT to do
- No desktop/tablet layouts. No "Dashboard" wording. No FAB for capture (it's the Coach tab/chat).
- No green/red for money direction. No nagging/guilt copy. No exposing AI uncertainty as fact.
- No money-movement/savings-custody UI (out of scope). No dense analytical dashboards — bold & simple.
- Brand name is **Spry** (domain usespry.xyz) — use it in the wordmark/logo slot + lockup rules.

---

*Companion docs: `PRD.md` (product/strategy), `MVP-Design-Requirements.md` (earlier MVP-only cut — this doc
supersedes it for design). Backend API shapes will be published in `docs/API.md` as routes land.*
