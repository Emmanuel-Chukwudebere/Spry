# User Flows — Spry MVP

**Version 1.0 · 13 August 2026**

Every path an MVP user can take, in the order they meet them. Written *before* the
remaining screens, because designing screens as isolated artefacts already produced
two flow errors in this project:

1. **Setup 3 was built around revealing the email alias.** Both briefs say the "aha"
   is a **live parse in under 60 seconds** (`Design-Brief-All-Phases.md` §6.1.3: *"On
   paste → show it parse live into a clean transaction card"*). The alias pays off
   hours later, when mail actually arrives — it is *activation*, not the aha.
2. **The sign-up screen was missing entirely**, and only surfaced when the next setup
   screen needed somewhere to come from.

Both were flow problems, invisible from inside a single frame.

---

## 0. How to read this

- `→` a transition the user causes. `⇢` a transition the system causes.
- **Bold** = a screen or surface. `code` = a component that already exists.
- ⭐ = paid-gated (P2).
- Every numbered flow ends at a **known state**, so the next flow can start there.
- **Unhappy paths are first-class.** §6 exists because that is where flows earn their
  keep: a happy path can be inferred from a screen, a failure path cannot.

---

## 1. Acquisition → first run

```
Landing page (usespry.xyz, shipped)
  → [Join the waitlist]  ⇢ confirmation email          ← shipped
  → [Install]            ⇢ PWA installed (standalone)  ← shipped

PWA first open
  → Sign up
```

**Sign up** — one screen, two routes:

```
Sign up
  ├─ [Continue with Google]  ⇢ OAuth ⇢ verified by definition ⇢ Intro 1
  └─ email + password (min 10 chars, LENGTH ONLY per lib/auth/actions.ts)
        ⇢ "Check your inbox" (verification is ON)
        → user opens link ⇢ Intro 1
        └─ never opens it → §6.1
```

Google leads. With verification on, the email route costs a trip to another app
before the user can continue, and that is the single most expensive moment in the
funnel.

**Already have an account?** → **Sign in** → §2 (Home), skipping onboarding.

---

## 2. Onboarding — 2 intro + 3 setup

Intro is skippable; setup is not. Setup writes real data the coach cannot work
without.

```
Intro 1  "You never log a thing."          [Skip →]  [Next]
   ⇢ shows the signature element: raw alert → coach's turn → sorted TxnRow
Intro 2  "A coach, not a spreadsheet."     [Skip →]  [Set up Spry]
   ⇢ shows a coach insight with a real figure + citation

Setup 1  How money reaches you             (multi-select + income band)
   → writes profiles.income_shapes / income_band / pay_rhythm
Setup 2  One goal                          (3-4 presets + custom)
   → writes a goals row
Setup 3  THE AHA — first capture, parsed live
```

### Setup 3 is the aha, not the alias

This is the correction. The screen's job is a **transaction on screen in under a
minute**, and the fastest route to that is text the user already has:

```
Setup 3
  ├─ [Paste your last bank alert]  ⇢ parses LIVE ⇢ TxnRow appears ⇢ "That's it."
  ├─ [Snap a receipt]              ⇢ camera ⇢ parse ⇢ TxnRow
  ├─ [Say it]                      ⇢ voice ⇢ parse ⇢ TxnRow
  ├─ [Set up email forwarding]     ⇢ reveals the alias + Copy   (activation, later payoff)
  └─ [Skip for now]                ⇢ Home, empty state
       ⇢ Home
```

The alias is *offered* here but is not the headline: it cannot produce a transaction
in this session, and the aha must be immediate. It is the one channel that keeps
working with zero effort afterwards, so it is presented as the "never think about
this again" option rather than the first thing to do.

**Every path lands on Home**, which now shows 1 transaction + 1 coach insight — or a
guiding empty state if skipped.

---

## 3. Returning user

```
Open app ⇢ Home
  ├─ nudge waiting?  ⇢ it is a COACH MESSAGE in the thread (locked decision),
  │                     and the bell carries the unread count
  ├─ [bell]          → Notifications  (the catch-up list)
  ├─ Composer        → Coach (expands as a modal, §4)
  ├─ [Money]         → Transactions
  ├─ [Insights]      → Insights
  └─ [Goals]         → Goals / Debts
```

`BottomNav` = Home · Money · Insights · Goals. **No Coach tab** — the Composer is the
bridge, and chat expands over whatever you were looking at.

---

## 4. Capture — the core loop, from anywhere

The Composer ships with the BottomNav as one unit, so this loop starts on any of the
four tab screens.

```
Composer
  ├─ type / paste          ⇢ send
  ├─ [mic]                 ⇢ recording ⇢ stop ⇢ transcribe
  └─ [+] AttachmentTray    ⇢ rises as a SHEET over the thread (glass — messages
       (the + PIVOTS -45°      stay visible behind it), grab handle + "Add to Spry"
        into an ×)             header with close. Two zones:

          zone 1 · 3-up tile grid:  Camera | Photos | Files
          zone 2 · grouped rows:    Transaction email → alias / "Set up"
                                    Bank statement    → alias / "Set up"

  ⇢ Coach thread expands from the bottom (--motion-ease-drawer, 400ms)
  ⇢ ActivityLine: "Reading your receipt…"        ← in the thread, joins the transcript
  ⇢ ProposalCard as a thread SIBLING (never nested in a bubble)

     ├─ confidence ≥ 0.85  ⇢ AUTO-SAVED + Toast with [Undo]
     ├─ confidence < 0.85  → "I think this was Transport — right?"  [Save] [Edit]
     ├─ duplicate detected ⇢ "Already logged" — de-emphasised, never double-counted
     ├─ self-transfer      ⇢ "This is between your accounts" — excluded from totals
     └─ unparseable        → §6.4

  ⇢ Home/Money reflect it immediately (optimistic), thread keeps the record
```

### The two email channels are separate on purpose

Forwarding a single **alert** and forwarding a **statement** are different jobs, and
the user thinks of them differently:

| | Transaction email | Bank statement |
|---|---|---|
| What arrives | one debit/credit alert | a period export, often PDF |
| What comes back | one transaction, instantly | a batch to review |
| Can be locked | no | **yes** → §6.3 |

Both land on the same alias. Naming them separately sets the expectation about what
returns — one row versus a batch — instead of making the user guess.

### Tapping an email row gates on plan

Email capture is a paid channel, so the destination depends on entitlement:

```
[Transaction email] / [Bank statement]
  ├─ NOT subscribed  ⇢ PaywallSheet — blurred preview of the real thing, one
  │                     benefit line, price. "Unlock", never "denied".
  │                     → upgrade ⇢ Paystack ⇢ returns HERE, unlocked
  └─ subscribed
        ⇢ Explainer: what to forward, and what comes back
        ⇢ Alias review: the alias + [Copy] + "mail it to me" fallback
             (29 characters of hex is never typed by hand on a phone)
```

The explainer is not decoration: a user who forwards the wrong thing gets nothing
back and concludes the feature is broken.

---

## 5. Coach as an agent (#62)

The coach can *do* anything the app can do, not just answer.

```
User asks / instructs
  ⇢ ActivityLine "Thinking…"                  (reads only)
  ⇢ ActivityLine "Updating your japa fund…"   (A WRITE IS HAPPENING — named differently
                                               so the user can tell answer from action)

  ├─ read or additive write  ⇢ act, then report + artifact
  └─ DESTRUCTIVE or bulk     → CONFIRM FIRST, never undo-after
        (delete a goal · recategorise 40 txns · settle a debt)
        → [Confirm] ⇢ act ⇢ ActivityLine kind="done" + artifact
        → [Cancel]  ⇢ nothing happened, said plainly

  ⇢ artifact = the real component (GoalCard, TxnRow, BudgetBar) as a thread sibling
  ⇢ every other surface refreshes — Money must never show stale data
```

The confirmation boundary is the safety design for an agent with write access to
someone's money records. It is a deliberate decision, not whatever the model happens
to do.

---

## 6. Unhappy paths

### 6.1 Email never verified
**Sign up** ⇢ unverified → app is unusable → **"Check your inbox"** with [Resend] and
[Use a different email]. Never a dead end, never silent.

### 6.2 Wrong password / no such account
One generic message for both (`classify()` in `lib/auth/actions.ts` maps every failure
to one code — distinguishing them is an account-enumeration oracle). → [Forgot
password] → always reports success, whether or not the address exists.

### 6.3 Locked PDF (#63) — propose, never decline silently
```
Forwarded statement is password-protected
  ⇢ detected WITHOUT opening it (the /Encrypt trailer entry is readable)
  ⇢ coach message naming the file, then the routes out:
      1. "Your bank can email it unlocked" — usually true, best outcome
      2. Screenshot the pages instead — the image path needs no password
      3. Forward the individual ALERTS — Spry reads those natively
      4. Type or say the figures
  ⇢ info: why Spry will not take the password (it is a banking credential)
```
Spry **never** asks for a statement password. The fix is offering routes that do not
need one.

### 6.4 Capture unparseable
"Couldn't read that — try again, or add it manually." Never raw model output. The
capture is still recorded in `raw_captures` with `status: 'failed'`, so
*"why didn't my alert show up?"* has something to point at.

### 6.5 Unrecognised sender on the inbound alias
Held, not trusted (the alias is a bearer secret). → **Settings → capture channels** →
[Approve] / [Block]. Needs a notification, or a held capture is invisible.

### 6.6 Offline
Cached data + a subtle "offline, will sync". Captures **queue** rather than fail. The
service worker deliberately never caches `/api/*` — a balance quietly three days old
is worse than no balance.

### 6.7 Free-tier limit reached
⇢ `PaywallSheet`: a **blurred preview of the real insight** + one benefit + price.
Framed as "unlock", never "denied". Metered via `usage_counters` / `increment_usage`.

### 6.8 Rate-limited / server error
Friendly, recoverable, retryable. Never a stack trace.

---

## 7. Screen inventory, with entry and exit

No screen should be designed without knowing what precedes and follows it.

| Screen | Entered from | Exits to |
|---|---|---|
| Sign up | PWA first open | Intro 1 · Check inbox · Sign in |
| Check inbox | Sign up (email route) | Intro 1 (after verify) |
| Sign in | Sign up | Home · Forgot password |
| Forgot / reset password | Sign in · Settings | Sign in |
| Intro 1–2 | Sign up ⇢ verified | Setup 1 (or skip → Setup 1) |
| Setup 1–3 | Intro / previous setup | Home |
| **Home** | everywhere | Coach · Money · Insights · Goals · Notifications |
| **Coach** (modal) | Composer, from any tab | back to where it opened |
| Money | BottomNav | txn detail · recategorise |
| Txn detail | Money · Coach artifact | Money |
| Insights | BottomNav · Home insight card | category detail · Paywall ⭐ |
| Tax ⭐ | Insights | Paywall |
| Goals / Debts | BottomNav | add/edit goal · record payment |
| Notifications | Home bell | the surface each nudge points at |
| Settings | Home · Profile | capture channels · accounts · plan · sign out |
| Paywall | any ⭐ touchpoint | Paystack ⇢ back to the unlocked feature |

---

## 8. Design order

Journey order, so each screen is designed knowing its neighbours:

1. Sign up · Check inbox · Sign in · Forgot password
2. Intro 1–2 *(built)* · Setup 1 *(built)* · Setup 2 · **Setup 3 — rebuild as the aha**
3. **Home** — the destination everything lands on
4. **Coach** — including `ProposalCard`'s missing properties
5. Money · Insights · Goals · Notifications · Settings
6. Paywall ⭐
7. Every state, modal, tooltip (§6 is the checklist)

---

*Companion docs: `Design-Brief-All-Phases.md` (supersedes `MVP-Design-Requirements.md`
for design), `Email-Capture-and-Onboarding.md` (§2 onboarding contract),
`.claude/design/TASTE.md` (locked interaction model).*
