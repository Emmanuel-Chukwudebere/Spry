# Taste Profile: Spry

Source: combination — 22 reference screenshots + a 40-screen AI-generated flow (AI.pdf)
+ the project's own shipped design system (`app/globals.css`, `components/`, Figma "Spry")
Last updated: 2026-08-11

> **Precedence, when sources disagree:** the shipped DS wins over any reference.
> `app/globals.css` and the 68 components in `components/` are already built,
> token-bound and Figma-verified. References inform *composition and pattern*, never
> token values. Where a reference's colour or type conflicts with the DS, the DS
> value is authoritative and the divergence is noted below.

---

## Palette

Measured from `app/globals.css` (Light mode). These are the resolved semantic
tokens — the DS also ships a full Dark mode; both are authoritative.

| Name | Value | Role | Source |
|---|---|---|---|
| `bg` | `#ffffff` | dominant surface | measured |
| `bg-elevated` | `#f7f7f8` | raised surface / card | measured |
| `text` | `#0a0a0b` | primary text | measured |
| `text-muted` | `#45454d` | secondary text | measured |
| `accent` | `#2e6bff` | the general accent — see below | measured |
| `ink` | near-black | CHROME only — see below | measured |
| `border` | `#e6e6e9` | hairlines | measured |

Status scale (each with `surface`/`text`/`border`/`fill`/`on-fill`):
`success #1f9e6b` · `warning #e6a21f` · `danger #e5484d` · `info #2e6bff` — measured.

### Dark mode is not an inversion — fixed 2026-08-12

Dark mode reused light mode's grey values, and both secondary text tokens failed WCAG
AA against all three dark surfaces (`#0a0a0b` / `#141416` / `#1d1d20`):

```
BEFORE  text-muted #6b6b72 → 3.74 : 3.48 : 3.18   FAIL
        text-faint #45454d → 2.08 : 1.94 : 1.77   FAIL (badly)
AFTER   text-muted #9494a0 → 6.60 : 6.14 : 5.61   PASS
        text-faint #8a8a94 → 5.79 : 5.38 : 4.92   PASS
```

The trap: light `text-faint` is `#6b6b72` and measures **5.29:1 on white — it passes.**
The same value on a near-black ground is a different, failing colour. Six real
failures, on real content: `text-faint` carries the coach's source citation ("Based on
12 transactions"), which is the trust signal the brief is built on.

Fixed in `app/globals.css` **and** Figma's `Semantic - Dark` collection together, so
the two do not drift. **Measure every new token pair in BOTH modes** — a light-mode
pass says nothing about dark.

### `accent` vs `ink` — corrected 2026-08-12

An earlier revision of this file said *"accent appears in at most two placements per
screen"* and *"`text` is the PRIMARY BUTTON fill"*. **Both were wrong**, and the first
caused a real error: an onboarding CTA was built as `Style=Ink` on the reasoning that
the blue was already "spent" on two selected chips. The user corrected it.

Measured from `components/ui/button.tsx:54-56`:

```
primary → bg-accent text-on-accent      (BLUE — the designated primary action)
ink      → bg-ink    text-on-ink        (near-black)
```

- **`accent` is the general-purpose accent**, not a rationed one and not scoped to
  the coach: Primary buttons, the active nav tab, chart highlight series, selected
  chips, links, focus rings. Confirmed against the reference, which uses blue in all
  of those places on the same screen. (This is the 2026-07-13 revert — a
  briefly-adopted teal "coach-signal only" scoping was abandoned the same day.)
- **`ink` is chrome only**: the BottomNav background, the user's own chat bubble,
  avatar/settings icon-circles. Never the forward action.

Discipline still applies — accent marks *what matters*, not every surface — but it is
a judgement about hierarchy, not a hard count per screen.

### `on-accent` on `accent` has NO contrast margin — measured 2026-08-13

White `#ffffff` on accent `#2e6bff` computes to **4.503:1**. WCAG AA for normal text
is 4.5:1, so it passes by **0.003** — which is not a margin, it is a rounding
accident. It affects every Primary button label and every selected Chip.

It is not a failure and I am not changing the brand blue over it. But two things
follow:

1. **Treat accent-filled labels as UI text, not body text.** Button and chip labels
   are ≥14px semibold, which puts them in the 3:1 bucket where there is real room.
   The DS already does this; it just was not stated.
2. **Never put small or regular-weight copy on an accent fill.** A 12px regular label
   on `accent` inherits the same 4.503 with none of the size allowance. If a caption
   needs to sit on blue, darken the fill for that use rather than lightening the text.

Raised by the QA pass, verified by calculation rather than accepted on assertion.

### Provider buttons are Ink, and that is deliberate — not the Ink/Primary error

The QA pass flagged `Continue with Google` as Ink and cited the documented
accent-vs-ink correction. Worth separating the two cases, because they look identical
and are not:

- **The earlier error** was using Ink for *Spry's own* forward action (a Continue
  button), on the reasoning that blue was "spent" elsewhere. That was wrong: Primary
  is the designated primary action.
- **A PROVIDER button is different.** "Continue with Google" is not Spry acting, it is
  a handoff to someone else's identity system, and every reference in the set treats
  providers as neutral chrome — white on dark (`auth 0`, `Auth 1`, `Image #87`) or
  near-black on light (`auth 9`). Painting a third party's button in Spry's own accent
  claims the action is Spry's.

So: **provider = Ink. Spry's own action = Primary.** On the intro screen the pill is
Ink because the only action offered is a handoff; the email route is the text link
beneath it, and the first genuinely-Spry action (`Send the code`, `Create account`) is
Primary on the sheet steps that follow.

Recorded as an accepted exception so it is not re-raised each pass.

### Doc precedence

`docs/Design-Brief-All-Phases.md` **supersedes** `docs/MVP-Design-Requirements.md`
for design (stated in its own footer). So the older doc's **"strict black & white
monochrome, no accent color"** and **"one clean sans (Geist/Inter)"** are stale. The
locked direction is mono **+ blue**, with Syne + Plus Jakarta Sans and explicitly
**no Inter**. Where the two disagree, the all-phases brief wins.

**Two conflicts, recorded rather than adopted:**

1. **AI.pdf's onboarding uses a periwinkle (~`#6b6ce8`, inferred) on a near-black
   canvas.** That is NOT the DS accent. Treat those frames as composition
   references only; the accent stays `#2e6bff`.
2. **AI.pdf renders naira as a plain `N` ("N4,500") in several frames.** That is a
   font-fallback artefact, not a decision. The correct glyph is `₦`.

**Amounts are ALWAYS Syne, at every size — decided 2026-08-12, no exceptions.**
Verbatim from the user: *"always syne for amounts no matter the size, helps with
recognition too."* A number in Syne is instantly identifiable as money anywhere in
the app, and that consistency outweighs any per-size tuning.

So the measured `₦` finding below is a **rendering note, not a licence to switch
families**: at 15px in Syne SemiBold the naira's double crossbar closes up and reads
close to `Ħ`. The character is correct (U+20A6, verified by char code) — it is the
typeface's own glyph at small optical sizes. Mitigate with weight, tracking, or a
slightly larger size; **never by falling back to Plus Jakarta Sans.**

---

## Typography

| Role | Family | Weights | Source |
|---|---|---|---|
| Display | **Syne** | 600, 700, 800 | measured (`app/layout.tsx`) |
| Body | **Plus Jakarta Sans** | 400, 500, 600, 700 | measured |
| Utility | Plus Jakarta Sans | 500, 600 | measured |
| Amounts | **Syne**, tabular | 700, 800 | measured (`.text-amount-*`) |

Scale: 22 named text styles × 3 breakpoints, each stepping up at `md:` and `lg:` —
so one class is responsive by itself. Mobile → Desktop examples (measured):

```
display-2xl   40/44  →  56/60  →  76/80    letter-spacing -0.05em
display-l     30/36  →  38/44  →  52/58    -0.03em
h1            26/32  →  30/38  →  40/46    -0.03em
body-lg       17/26  →  18/28  →  18/28
amount-hero   36/40  →  44/48  →  56/60    tabular
```

Measure: ~65 characters. **Never set a raw font-size** — always a text-style class.

**Tracking is size-specific and already encoded**: display steps carry `-0.05em`,
headings `-0.03em`, body `0`. Large type reads too loose at natural spacing.

---

## Spacing

Scale: `4, 8, 12, 16, 20, 24, 32, 48, 64` (measured — Tailwind's default 4px base).
Screen padding: **20px horizontal** on mobile (per `Design-Brief-All-Phases.md` §3.3).
Section gap: 24–32px.

Density stance: **balanced, tending airy on Home.** Home answers one question and
should breathe; Money/Transactions is a list and may be denser.

Radius: `sm 8 · md 12 · lg 16 · xl 20 · 2xl 24 · full 999`. Generous — measured
across the DS; cards are `2xl`, pills and the composer are `full`.

---

## Breakpoint behaviour

Spry is **mobile-first and PWA-installed**. The app is a phone surface; only the
marketing site is genuinely responsive.

| Width | Layout | Notes |
|---|---|---|
| 390 | single column, 20px gutters | the real target. BottomNav + Composer float bottom |
| 834 | single column, centred, max ~480px | do NOT reflow the app into two columns — it is a phone UI on a bigger screen |
| 1440 | marketing site only: 64px gutters, `max-w-[90rem]` | measured on the landing page |

---

## Icon set

Primary: **Iconsax** (a.k.a. Vuesax) — 40 glyphs enumerated from the Figma file.
Path: `components/ui/icon.tsx` → `iconsax-react`, an allowlist map (`ICONS`).
Variant: **twotone** at rest, **bulk** to mark a control active/live.

**Iconsax is not on Iconify** (verified — neither `iconsax` nor `vuesax` is among its
collections). Do not substitute a lookalike. New glyphs are added to the `ICONS`
allowlist, and `scripts/icon-drift.cjs` fails the build if a Figma glyph is missing.

Icons render at `strokeWidth 1.5` on a 24×24 viewBox, with
`vector-effect: non-scaling-stroke` so twotone survives below 16px (measured fix).

**The references use multicolour icon sets** (the `add-expense-options` sheet gives
each row its own saturated circle). That is explicitly rejected — see Never list.

---

## Motion

Appetite: **considered.** Motion earns its place; it is never decoration.

Measured tokens (`app/globals.css`):

```
--motion-ease-out:     cubic-bezier(0.23, 1, 0.32, 1)
--motion-ease-in-out:  cubic-bezier(0.77, 0, 0.175, 1)
--motion-ease-drawer:  cubic-bezier(0.32, 0.72, 0, 1)
--duration-press: 100ms   --duration-fast: 160ms   --duration-base: 200ms
--duration-slow:  300ms   --duration-sheet: 400ms
```

Shipped and measured: the BottomNav's single travelling pill (200ms, no overshoot —
tab switching is not a momentum gesture); press feedback on pointer-DOWN via
`active:scale-[0.97]`; the Checkbox's drawn tick (`pathLength` + stroke-dashoffset);
the Stepper's directional slide.

Reference motion is **inferred, not measured** — the references are static images and
video frames, so no durations or curves could be extracted.

Celebratory moments (goal hit, first capture) are the one place bounce is allowed —
they are rare and emotional. Everything at Home/nav frequency stays fast and subtle.

---

## Auth + onboarding aesthetic — 21 references, 2026-08-13

The user supplied 21 auth/onboarding references and asked for the **look**, not the
flow. What they consistently share, and what Spry's auth screens should take:

### A bottom-anchored modal over an atmospheric field

The dominant pattern, and the one the user called out directly: *"I like the lower
modal which is very reachable."*

- The **top two-thirds is atmosphere** — a large, soft, out-of-focus gradient. No
  content, no controls, nothing to read.
- **All content sits in the lower third**, inside a rounded sheet (radius ~28) that
  meets the bottom edge. Everything interactive is inside thumb reach on a phone
  held one-handed, which is the Lagos-bus case in the product's own principles.
- The sheet carries a **grab handle**, and its header is a centred title with the
  close on one side — the same shape as `AttachmentTray`.
- Seen in: `Auth 1`, `auth 7`, `auth 8`, `auth 11`, `auth 22`, `auth 32`, `auth 35`,
  `auth 36`.

**This replaces the top-aligned full-page form** the first auth build used. A form
that starts at the top edge puts its first field furthest from the thumb and leaves
the bottom empty — which the QA pass had already flagged as "floating rather than
anchored".

### One question per sheet, not a stacked form

`auth 11`, `auth 22`, `auth 32` each show a **single field** with its own hint and its
own Next, plus a thin **segmented step indicator** at the very top of the screen.
Email, then password, then code — never all three at once. It makes each step feel
like one decision instead of a form to fill.

### Button treatment

- **One filled pill** per screen, full-width, generous height. On a dark sheet the
  fill is white; on light, it is the accent.
- **Secondary is a text link**, often underlined — never a second button competing
  for the same weight (`auth 5`: "Get started" pill over an underlined "I already
  have an account"; `Auth 1`: white "Open email app" over a plain "Resend email").
- Provider buttons stack as **equal-weight rows** when there are several
  (`auth 8`, `auth 9`), with icon + label centred.

### Type and space

Display headline is **large and low**, sitting directly above the action rather than
at the top of the screen (`auth 5`, `auth 9`, `Onboarding 2`). Body copy is two lines
at most. Empty space is used generously and is not filled.

### Intro/carousel layout

`Onboarding 2` is the closest reference to Spry's own intro screens and matches what
is already built: **visual above, headline + body below, pager dots bottom-LEFT,
"Next →" bottom-RIGHT.** Worth adopting the dots-left/next-right split, which is
tighter than a centred pager.

### What NOT to take

- The **coloured gradients** in these references (orange, teal, periwinkle) are the
  reference brands, not Spry's. The atmosphere should be built from Spry's own
  `accent` blue and neutrals — the palette does not change.
- The **illustrated/mascot styles** (`ONboarding 1`'s crypto characters, `auth 9`'s
  doodles) are off-brand: the Never list rules out multicolour icon sets, and Spry's
  signature is the coach's turn, not a mascot.
- `auth 35`'s success screen is a **full-colour tick on an accent circle** — Spry
  does not colour money moments, and a celebration is one of the few places bounce is
  allowed, so this needs the DS's own restraint rather than a copy.

---

## Home — from 9 references, 2026-08-13

The user's own `Spry Home V2 Dark` is the strongest of the set and settles the
question I had asked: **the balance dominates by ISOLATION, not by size.**

### The headline IS the insight, and it is the coach talking

```
You kept  ₦42,300  this week —  12% more  than last.
          ↑ accent pill          ↑ neutral pill
```

One sentence doing three jobs: the greeting, the answer to *"am I okay?"*, and the
coach's voice — all before any card. The **inline data chips** (accent pill on the
figure, neutral pill on the comparison) come from the Nutrie reference and were
already recorded here as the *supporting* signature. They are now the **primary** one
for Home.

The headline is deliberately LARGER than the balance. That sounds wrong and is right:
the headline answers *"am I growing?"* and the number answers *"how much?"* —
wealth-forward before ledger-forward, which is what the brief demands.

### One voice: the Home headline and the thread's latest coach message are the SAME content

Locked by the user. Home's headline is not a summary *of* the thread — it is the
thread's most recent coach message, rendered in a second place. So tapping into the
Coach does not start a conversation, it **continues** one; the greeting was turn one.

That is what stops the app reading as a dashboard with a chatbot bolted on. It depends
on nudges/insights being first-class records (task #61), which is already planned.

### Reading order, and why nothing is a grid

`greeting/insight → balance (+ neutral month) → goals strip → history → composer`

Each element defers to the one above it. No grid of equal-weight cards (Never list).
Specifics worth keeping from the dark variant:

- **Money in / Money out are NEUTRAL** — labels plus Syne figures, no green, no red.
  Most finance apps break this; the reference holds it. `BalanceHero` already carries
  both INSIDE it (`IncomeCol` / `ExpenseCol`), so Home needs no separate StatCards —
  two cards restating what the hero says is the duplication that makes a screen read
  as a dashboard.
- **The donut lives on Insights, not Home** (user, 2026-08-13). It is analysis, and
  analysis belongs on the analysis screen. It was also the single element that made
  Home read as a dashboard. When it is drawn there, it uses **a hue per category**
  from the palette below — the old three-tone rank system (accent / ink / text-faint)
  is dead, see the next section.
- **No coach nudge row on Home** — see the one-voice rule below. The headline already
  *is* the coach's latest line; a second one means two voices at once.

## Colour — the palette pivot, 2026-08-14

### The diagnosis (user's, and it was right)

*"why don't we use colours? categories should be colour coded. also, we use the same
hue for blue everywhere, that makes everything look like an action."*

That second clause names a real structural fault. `accent` `#2e6bff` was doing two
incompatible jobs at once: marking **"this is tappable"** and standing in for the
**top-ranked data series**. When one hue means both, a chart arc reads as a button and
every screen flattens into a single blue field. The three-tone rank system was a way of
*avoiding* colour dressed up as a reason for it — and it encoded the least useful fact,
since rank is already legible from the amounts, while *which category* is exactly what
a glance needs.

Three further corrections, each after I over-restricted:

- *"we can still use greens and reds in ups and downs and yellows too."* — status hues
  are not withdrawn from trends.
- *"we can still use danger, warning too. please, do not make this look bland, scrap
  that rule."* — my first two passes reserved red/amber/green for status only. Wrong.
  **Context disambiguates**: a legend swatch beside "Groceries" is not a danger state.
- *"not only for categories, you know, right? but not to make it a disco room"* —
  colour belongs on other surfaces too, disciplined by the rules below.

### The palette: 10 hues, solved not picked

`coral 14° · amber 42° · citron 70° · lime 98° · emerald 152° · teal 182° · indigo 252°
· purple 284° · magenta 314° · pink 342°`

Derivation, in `scripts/figma/build-category-palette.js`:

1. **Adjacent hues ≥28° apart.** ~22° is where two swatches stop being reliably
   tellable apart, so 28 leaves margin.
2. **Saturation held in ONE narrow band, 0.62–0.76.** This is what makes ten hues read
   as one family rather than a bag of crayons. An unconstrained solver produced
   `#fa2eb6` neon magenta beside `#b28708` mustard — both passed contrast and looked
   like different products.
3. **Lightness solved per hue** so a white 12px glyph clears **3:1**, the WCAG floor
   for non-text. Measured 3.25–4.17.
4. **Verified in all three contexts** the same swatch appears in: white glyph on
   colour, arc on `#0a0a0b`, arc on `#f7f7f8`. No failures.

**Why ten and not fifteen.** Five solver passes found the ceiling. 360° minus a ~45°
exclusion around accent leaves ~315°; at 22° minimum separation that is ~14 in theory
but only ~10 once they must *also* be evenly spread and consistently saturated. Every
attempt at 12 and 15 collided — coral/tangerine 18°, pink/rose 16°, teal/cyan 16–18°
however I nudged them. `green` and `cyan` were cut for exactly this. **Ten distinct
hues beat twelve where two are arguable**, and the seed category list needs eight.

### Ramp steps, and which to use where

| Step | Use |
|---|---|
| `--cat-<hue>` | the swatch: donut arc, legend dot, glyph, filled disc |
| `--cat-<hue>-soft` | a tinted ground — `variant="pill"`, a selected row |
| `--cat-<hue>-text` | the category NAME in colour |

**`-text` exists because the swatch fails as text.** A 500 clears 3:1 (the glyph
floor) and misses 4.5:1 at small sizes. Never set a category name to the raw swatch.

**Dark mode keeps the same swatch** — a category's hue is its *identity*, and an
identity that shifts with the theme is not one. Only the derived steps move: `-soft`
mixes toward the near-black bg (a mix toward white is invisible there), and `-text`
lightens 30% toward white, because the light-mode shade measures only ~3.3:1 on
`#0a0a0b` and fails AA.

### `accent` keeps exactly one job

Interactive. Nothing in the palette sits within 20° of 222°. That exclusion is
**functional** — so no swatch reads as tappable — not a ban on expressive colour.

### Colour replaces the container, it does not decorate it

*"you don't need to put them in a pill, you can change the colour."*

`CategoryChip`'s default is now **bare**: glyph in the category hue, name in `text`, no
pill. A pill is a container, and a container implies a control — on a row that is not
tappable it drew a box around information for no reason. `variant="pill"` remains for a
chip on a busy surface that needs its own ground.

### Hue is declared per rule, never hashed

In `lib/categories/icons.ts` each rule carries its `hue`. Not derived from a hash of
the name, because a category's colour is a **label**: "Transport is teal" must hold
every time, and a hash reshuffles the moment the rule list changes.

Related categories deliberately **share a family**, so the palette carries meaning
rather than noise: food is warm (coral/citron), money-in is green (emerald/lime), fixed
obligations are indigo (rent, power, data, bills). A glance at the donut separates
eating out from stocking up before you read a word.

### Tailwind cannot build a class name at runtime

`text-cat-${hue}` is **never emitted** — the scanner only sees complete literals in
source. So `CategoryChip` writes out all four maps in full (`GLYPH`, `DISC`, `SOFT`,
`LABEL`). Verbose on purpose: the alternative is a safelist that silently drops a
colour the first time someone forgets it. Verified in the compiled CSS — all 40
utilities present.

Compounding trap: **tailwind-merge parses any `text-*` class as a colour utility**, so
these must be real registered colours or `cn()` strips them. They are —
`--color-cat-*` in the `@theme` block.

### In Figma, a twotone glyph is STROKES, not fills

Recolouring the chips painted nothing the first time: every `VECTOR` inside a
`vuesax/twotone/*` glyph reports `fills.length === 0` and carries its colour on
`strokes`. The script bound fills only, found the wrapper `INSTANCE` (which *does* have
a fill array), and logged "1 paths" per chip — a success report about a node that isn't
the drawing. The chips rendered as faint outlines.

So: **bind `strokes` and `fills`, and count only real paths** so the log cannot claim
success on a wrapper. The correct pass reported 16 and 10 strokes.

Two things that follow from the same tree:

- The twotone **second tone is an `opacity: 0.4` on a group**, not a second colour — so
  binding one stroke colour to every path preserves the weight relationship for free.
  Nothing needs a second token.
- Some paths sit at `opacity: 0`; those are hidden bounding paths. Painting them is
  harmless, but they must never be made visible.

Every existing screen's chips were migrated with `scripts/figma/apply-category-hues.js`
+ `fix-glyph-strokes.js`, and the hue is read from the **category name** via the same
table the app uses — hardcoding a hue per instance is exactly how Figma and code drift.

### Not a disco room

Colour is expressive here, but it is spent on **identity and data**, not decoration:

- A category's hue, wherever that category appears — arc, dot, glyph, chip.
- Trend direction may use green/red/amber; that is a *different* channel from category
  identity, and context separates them.
- Chrome, surfaces and body text stay neutral. Money figures stay `text` in both
  directions — a credit is not green (the money rule stands).
- One hue per meaning per screen. Ten available does not mean ten on screen.

---

### Row icons must be DYNAMIC — user, 2026-08-13

*"these icons, can we make them aware based on category? we need to load certain icons
so they can be dynamic, and not always the same"*

Every `TxnRow` was drawing the same two glyphs regardless of content, which puts a
constant shape in the row's most scannable position and **teaches the eye to skip
it**. A 20px badge that never changes is decoration occupying prime space. There are
**two independent dynamic dimensions** per row, and they answer different questions:

| | Question | Source of truth |
|---|---|---|
| **Category badge** | *what kind of spend is this?* | the category NAME, keyword-matched |
| **Source glyph** | *how do you know this?* | `tx_source` in the schema |

`lib/categories/icons.ts` holds both maps, and each entry carries **the code icon key
AND the Figma node id side by side** — the two libraries drift independently, so
keeping them adjacent makes a one-sided glyph a visible mismatch in that file instead
of a silent placeholder on a screen. All 52 glyphs were verified present in both
`iconsax-react` and the Figma twotone set.

**Categories are user data, not an enum.** `DEFAULT_CATEGORIES` is a seed set only —
users rename and add — so this is a keyword matcher, ordered most-specific-first
("coffee" before "food", or every café gets the generic dining glyph), with a `tag`
fallback. `tag` and not `wallet-add`: an unmatched category is a label whose meaning
we do not know, and a tag says exactly that; a wallet would imply we classified it
when we did not.

**Callers pass the FACT, never the icon.** `CategoryChip` derives from `name`,
`TxnRow` derives from `source`. An `icon` prop still exists as an escape hatch, but
using it routinely is how the glyphs froze in the first place.

**But the source glyph is NOT DRAWN — removed by the user, 2026-08-13.**

*"remove that mail icon from code, there is no need, i will remove it from figma too."*

Its journey is worth keeping, because it shows two separate mistakes:

1. It first sat in `Top` **before the merchant**, where an envelope read as a property
   *of Uber* — like an email address — and put a channel icon in front of the name
   users actually scan for.
2. Moving it to the `Meta` line after the CategoryChip fixed the rank but created a
   new problem: **two small marks on one line compete.** With a category badge already
   there, a second glyph added a shape without adding a fact anyone reads at a glance.

So the icon is gone from all four TxnRow variants and from the code component.
**Provenance survives as the row's `title` / `aria-description`** — answerable when
asked for, absent from the visual field. The `source` prop and `SOURCE_GLYPH` map stay
(other surfaces may want them), but `TxnRow` draws nothing.

The lesson generalises: *deriving* an icon correctly does not establish that the icon
should exist. Ask what a mark adds at a glance before earning it a place.

**A glyph is a claim, so it must be true.** Salary briefly carried `receipt` — a
photographed receipt — when a GTBank salary credit arrives as a bank alert. Nobody
photographs a receipt for their own salary; the glyph asserted a provenance that could
not have happened. A wrong icon is worse than a generic one.

### `AmountText` defaults to `Direction=Out` — a credit MUST set `In`

Caught by a QA pass: Home's `₦310,000` salary row rendered as a **debit**. I set
`amount`, `currency` and `showSign` but never `Direction`, so the credit inherited the
variant default. In a money app that is the worst class of defect — the row asserts
the opposite of the fact, and it looks entirely deliberate.

Two properties must move together: `Direction=In` **and**
`directionIcon=money-recive` (`Out` → `money-send`). Setting one without the other
gives a row that contradicts itself twice over. Recorded in the component description
so the next caller sees it at the point of use.

Money figures stay `text` in both directions — a credit is not green (the money rule).

### Nav: 4 tabs, no Coach tab — confirmed again

Three of the nine references show a `Coach` tab; the dark variant instead shows an
elevated ringed sparkle. The user confirmed the **locked model**: Home · Money ·
Insights · Goals, with the Composer expanding into chat. The ringed sparkle becomes
the Composer's own affordance, never a tab.

### `₦`, not `N`

Four of the references render naira as a plain `N` (`N4,500`, and `NO` where `₦0` was
meant). Font fallback, not a decision — already recorded from AI.pdf, and the dark
variant gets it right.

#### Syne's `₦` is broken next to a digit — measured 2026-08-13

The reference's `NO` was not only fallback. **Syne ExtraBold gives `₦` a 21px advance
at 36px while its two crossbars draw wider than that**, so the ink spills into
whatever follows. Measured on a detached node, letter-spacing 0:

| Font | `₦` advance | `0` advance | `₦0` total |
|---|---|---|---|
| Syne ExtraBold | 21px | 39px | 59px |
| Plus Jakarta Sans Bold | 28px | 26px | 54px |

Plus Jakarta Sans sizes the same glyph at 28px with no collision.

**Tracking cannot fix it.** Stepping letter-spacing 0 → 6% moved the total from 59px
to 62px — about 1px per step, against the ~8px needed. An earlier diagnosis of "-3%
tracking is too tight" was wrong: the advance width is short, not the tracking.

**The rule: never set `₦` in Syne immediately before a digit.** Split the symbol into
its own text node in Plus Jakarta Sans and keep the FIGURE in Syne. That is the more
honest typography anyway — the symbol is a unit, the digits are the data, and they do
not need to share a face. Syne stays where it earns its place: on the number.

Why this hid for so long: `₦482,050` puts a **4** after the sign, and a 4's left
sidebearing absorbs the spill. A `0` is round and starts its ink immediately, so only
`₦0` shows it — which means the EMPTY state is where it surfaces, and the populated
screen the type was tuned against renders correctly. No gate rule was broken. Only a
zoomed render of the actual glyph pair caught it.

### A gate cannot see contrast — 2026-08-13

Both ghost CTAs on Home's empty state rendered as empty outlines: their labels were
`#f7f7f8` (`surface-2`) on a white `bg`, about **1.04:1**. The gate passed the frame,
correctly — the paint was a valid SOLID and it *was* bound to a variable. The gate
asks "is this bound?", never "is the bound colour legible against its parent?".

The cause is one step beyond the known font trap: **writing a Button's `label` TEXT
property through the API loses the component's font binding AND its fill**, taking
the paint of whichever variant the property system last resolved. A `refont` helper
that repairs `fontName` and `lineHeight` is not enough — re-assert the fill too.

So: after setting any TEXT property on an instance, re-assert **font, line-height and
fill**, and then LOOK at the render. Legibility is a render-time question.

---

## Motion, read from video — 2026-08-13

Three screen recordings, extracted to frames with `scripts/video-frames.sh` (a model
cannot watch video; frames at known millisecond offsets are the evidence). **None of
these is to be copied 1:1** — user instruction, and correct on copyright.

### OTP entry — the sequential-fill pattern (adopt, minus the glow)

Measured at 12fps over ~3.4s:

```
~0ms      four empty rounded boxes, all inert
~250ms    box 1 takes a tinted ACTIVE ring; the others stay flat
~500ms    digit 1 lands, ring moves to box 2 — the ring travels, it is not redrawn
~1600ms   all four filled
~2000ms   the row lifts as ONE object and brightens
~2200ms   the four boxes MERGE into a single square
~2500ms   the square becomes a tick, sitting where the row was
~2800ms   the title cross-fades to "Verified successfully"
```

What to take:
- **A travelling active ring**, one box at a time — it says "here, now" without a
  caret, and reads as progress rather than four independent fields.
- **The row resolving into one mark.** The four boxes becoming a single success glyph
  is the good idea: the thing you filled *becomes* the confirmation, so the change is
  causal rather than a new screen arriving.
- Use it for **every OTP entry in Spry**, not just one screen.

Two corrections the user called out, both right:
- **NO GLOW.** The reference wraps each box in an orange bloom that intensifies to a
  full-screen haze. That is decoration, it fights `SLOP.md`'s "near-black with one
  acid accent", and on a money app it reads as an alarm. Spry marks the active box
  with a **border in `accent`** and nothing else.
- **The success mark is ROUND, not a square checkbox.** House rule already says
  `tick-circle`, never `tick-square` — the reference's square tick is exactly the
  thing that rule forbids. So the row merges into a **circle**.

### The wallet-setup flow — a coloured field per step

The second recording (~25s) steps through Device Key → 2FA Key → Recovery Key →
"Your wallet is ready", and the structural idea is strong:

- **Each step owns a full-bleed colour field** that occupies the top ~40% and fades to
  white. The hue CHANGES per step (cyan → orange → violet), so progress is felt as a
  change of environment rather than a bar filling.
- **The steps are listed as a stack** the whole time, with the current one expanded
  and the others collapsed to a single line with a small glyph. You always see where
  you are in the set.
- A **spinner-to-tick** on the field marks each step completing, in place.
- Ends on a plain white screen with the list all ticked — the atmosphere drains away
  as the work finishes, which is a nice inversion.

For Spry: the **collapsed-list-with-one-expanded-step** pattern is directly useful for
setup 1-3. The per-step hue change is not — Spry has one accent, and rotating hues
would break the palette. Progress can change **value** (tint depth) instead of hue.

### The sheet-auth flow, end to end (third recording, 39s)

Extracted at 1fps. This is the same app as the `auth 11/22/32/33/35/36` stills, but
the video shows what stills could not:

- **One sheet, resized per step.** It does not dismiss and re-present between email →
  code → password → complete. The sheet stays put and its CONTENT swaps, so the
  container reads as one continuous conversation rather than four modals. The height
  animates to fit each step.
- **The step indicator is a segmented bar** at the very top of the SCREEN, outside the
  sheet — four short dashes, the current one filled. It survives every step, which is
  what makes the set feel finite.
- **Back and close both live in the sheet header**, left and right of a centred title.
  Back moves within the flow; close abandons it. Two different escapes, correctly
  distinguished.
- **Code entry validates inline.** A wrong code turns the boxes' borders to the danger
  scale with an "Invalid code. Please try again." line, and the boxes go GREEN on
  success before the sheet advances. So the field itself reports the verdict — there
  is no separate error screen.
- **The Next button is disabled until the step is satisfiable**, and it is a full-width
  filled pill inside the sheet.

For Spry: adopt the **persistent sheet with swapping content**, the **top segmented
step bar**, and **inline validation on the code field**. Do not adopt the green
success fill — Spry does not colour state green (money is never coloured by
good/bad, and a green field here would set the wrong precedent); the merge-to-circle
from the OTP recording is the success signal instead.

### Intro is ONE screen with auth on it

The user's own reference (`Image #87`/`#89`) and instruction: *"intro is one with sign
up or sign in option and a little text about the app."*

So there is **no separate intro carousel**. The structure is:

```
Intro + auth  →  Setup 1  →  Setup 2  →  Setup 3  →  Home
```

The reference's anatomy, top to bottom: a large graphic region showing a real product
artefact (stacked cards floating over a phone silhouette) · pager dots · a short
headline · two lines of body · two tiny feature tags · ONE filled pill · a text link
with a chevron. Everything below the graphic sits in the bottom third.

The pager dots imply the graphic region can carry 2-3 swipeable panels while the auth
buttons stay fixed — the pitch rotates, the way in does not. That keeps it one screen
while still allowing more than one claim.

### Placeholder, not a gradient

The user will supply the background art themselves. So the atmospheric field is a
**named placeholder frame** (`Art / placeholder`), not a hand-built gradient — a
gradient I invent would only have to be deleted, and it cannot be variable-bound
anyway.

### The graphic worth reusing

The floating stacked cards over a phone silhouette (`Image #86` — three translucent
cards, the front one legible, tilted back into depth) is the kind of graphic Spry
needs for a setup or intro screen. It shows a real artefact of the product rather than
a mascot. Worth building an equivalent from Spry's own `TxnRow`.

---

## Interaction model — locked 2026-08-12

Two decisions the briefs left ambiguous, settled by the user. Both bind every screen.

### Chat is a modal that expands from the Composer, not a tab

The Composer is **persistent chrome** — it ships as one glass unit with the BottomNav
on Home, Money, Insights and Goals. Tapping it does **not navigate**: the thread
expands upward from the bottom over the current screen, the Composer riding up with
it and staying under the thumb. Dismiss collapses it back. You never lose your place,
so capturing costs nothing.

Enter and exit travel the **same path** (up from the bottom, back down) —
`--motion-ease-drawer` at `--duration-sheet` (400ms), the curve already in
`globals.css`. `Sheet` ships `Type=Sheet | Modal` for exactly this.

**`Design-Brief-All-Phases.md` §5/§6.3 is superseded here.** It specifies a 5-tab nav
with Coach as an elevated centre tab. The shipped `BottomNav` has four
(`ActiveTab=Home | Goals | Insights | Back`) and no Coach tab, because the composer
*is* the bridge to chat. Do not add a Coach tab — it would overlap with the Composer
and create two answers to "how do I talk to Spry?". The brief's own §6 preamble says
layout suggestions may be bettered; the feature set is what is fixed, and it is
preserved.

### The attach control pivots, it does not swap

Already specified in `components/chat/composer.tsx:204` and verified in Figma's
`State=Recording` variant (`add@45`): the attach affordance is **one glyph doing two
jobs** — `twotone/add` rotated -45° so the plus *becomes* an ×. Never swap it for a
different close icon. The user understands what closing does because it is visibly
the same object they opened.

The **attachment tray** that opens on tap does not exist yet and is a real gap
(camera · photo library · document/statement · forward-by-email alias). Same pivot,
same drawer curve.

### Rich content sits BESIDE the bubbles, not inside them

`ProposalCard`, mini-charts and celebration moments render as **siblings in the
thread**, left-aligned like a coach message, at full thread width. They are not
nested inside `MessageBubble`.

Why: `MessageBubble` is a 141px text container with a single `body` layer. Nesting a
300px card inside it fights auto-layout and caps the card at bubble width, and the
reference screens show cards running wider than speech. The bubble stays a speech
bubble; the card is the coach handing you something.

### Streaming is token-by-token into the bubble

The bubble grows as text arrives. I recommended landing the answer whole (a
half-streamed figure — `₦3…` `₦31…` `₦31,4…` — is briefly *wrong* on screen, and this
is money); the user chose token-by-token for responsiveness. Their call, applied.

**Required mitigation, since the concern is real:** a figure must never render
partially. Stream at word boundaries, and hold any amount until its full token is
available so `₦31,400` appears complete or not at all. Prose may stream freely.

### The thread's first run: coach greets, then prompts

One short coach message built from the user's own onboarding answers — *"You said
salary + freelance — ask me anything, or just forward an alert"* — then the
`SuggestedPrompt` chips. This proves the setup screens mattered and demonstrates that
the coach speaks first, which the nudge model depends on.

### Nudges arrive in the thread; the bell is the catch-up list

Five cron jobs already write to a `nudges` table (`vercel.json` + migration `0008_jobs`):
`fx-refresh` 06:00 · `nudges` 07:00 · `debt-reminders` 08:00 · `recurring-scan` Mon
03:00 · `monthly-summary` 1st 05:00. Each row carries `kind`, `status`
(`unread|read|dismissed`) and a `dedup_key` stable per (kind, subject, period) — that
key is the anti-nagging guarantee, enforced in the schema rather than in copy.

**A nudge surfaces as a coach message in the thread.** That is what "a coach that
talks" means, and it makes the thread a living surface rather than a Q&A box. The
bell on Home and the Notifications screen are the **catch-up list** of what arrived
while away — not a separate voice.

---

## Signature element

**The coach's turn: a raw bank alert becoming a sorted transaction, in the thread.**

Not the balance, not a chart — those exist in every finance app. Spry's memorable
moment is watching an ugly SMS ("Debit Alert: NGN4,200.00 UBER BV AMSTERDAM NL")
become a clean categorised record with a figure attached, then the coach's unprompted
read on it. Both the hero mock and AI.pdf's strongest frames are built on this.

Supporting signature: **narrative sentences with inline data chips** — "You saved one
expense today", "₦42,300 kept" — where figures sit *inside* prose rather than in a
stat grid. Seen in the Nutrie, Google Wallet and AI.pdf references, and it fits a
coach that talks rather than a dashboard that reports.

---

## Illustration — "evidence, not mascots", 2026-08-14

*"i think we need an illustration style, don't we? we need graphic elements and i don't
want gradients, or images."* → then clarified: *"when i said images, i meant real
pictures, so we can still have 2d or 3d illustrations."*

### The style

Illustrations are drawn from **the product's own geometry** — never a mascot, never a
stock metaphor. This was already the recorded direction from the reference the user
liked: *"It shows a real artefact of the product rather than a mascot."*

**Five primitives, all of which already appear in the UI:**

| Primitive | Is also |
|---|---|
| `ARC` — stroked ellipse, round caps | the donut's segments |
| `CAPSULE` — pill, filled or stroked | a row, a bar |
| `CARD` — rounded rect at the app radius | a TxnRow, a StatCard |
| `DOT` — filled circle | the legend dot |
| `GLYPH` — Iconsax twotone, oversized | any icon |

**Rules:**
1. Flat fills and strokes only. No gradient, no raster, no texture, no shadow-as-depth.
2. Stroke weights from one scale: **3 / 6 / 12 / 16**. The 16 matches the donut, so an
   illustrated ring *is* the real ring.
3. Colour from the category palette + neutrals. `accent` only when the graphic depicts
   an action.
4. **Max three hues** per illustration — the "not a disco room" rule, made checkable.
5. Geometry on the 4px grid, arcs on 15° increments. Off-grid is what makes flat art
   look hand-wobbled.
6. No faces, no mascots, no hand-drawn wobble. Spry is a coach, not a character.

**Metaphor IS allowed** — corrected by the user, 2026-08-14: *"it does not have to be of
the product, it can be a metaphor."* An earlier rule here said every graphic must depict
a real artefact and never a metaphor. That was too strict: it would have banned the
Insights empty ring's own best ideas, and it confused *"no stock clichés"* with *"no
figurative language"*. The real test is whether the image is **earned and specific**, not
whether it is literal. A padlock for "secure" is rejected because it is a stock idea any
app could use — not because it is a metaphor. A jar filling, a road ahead, a seed: all
fine if they are drawn in Spry's own geometry and say something true.

What remains banned: mascots, faces, generic stock symbolism, and anything that needs a
second visual language to maintain.

### Why this also fixes empty states

An empty state drawn as **the shape of the filled state** teaches the layout before
there is data in it. Insights' empty ring is the same 196/16 ring the populated screen
uses, so **nothing moves when the first transaction lands**. That is a structural
argument for this style, not a taste one.

### Depth without gradients — the 2.5D option

Since 2D/3D illustration is in play, depth comes from three things, all free:

- **Isometric projection** — a 30° face, built as a 4-point vector (Figma has no skew).
- **Flat shading from the ramp** — `500` for the lit top face, `700` for the side. Two
  flat tones read as lit-and-shadowed. This is the key move: a gradient is the usual
  way to fake this and it is the one thing ruled out, but **the ramp step does it
  better, because it is a token** and therefore dark-mode-correct for free.
- **Overlap and offset** — never a blur or soft shadow.

### Renderer decision

| Option | Cost | Verdict |
|---|---|---|
| Figma vector → SVG → CSS/Reanimated | 0 KB, tokenised, ports to `react-native-svg` | Default for static/simple motion |
| **Rive (via its MCP)** | ~100 KB runtime | **Viable — authorable end to end** |
| three.js | 150 KB gzipped trimmed, 400 KB+ realistic | **Marketing site only** |

**Why not three.js in the app** — a cost argument, not a taste one. These graphics live
on **empty states and onboarding**, the exact moments a first-time user decides whether
to trust the app, and Spry's users are on Nigerian mobile data and mid-range Android.
Paying half a megabyte to decorate the screen that says *"nothing here yet"* inverts the
priority. It also does not survive the planned PWA → React Native move cleanly, and a
WebGL canvas is not variable-bound, so every theme change becomes bespoke code instead
of a token swap.

**Where three.js does earn its place:** the marketing site hero. Desktop, unmetered, one
page, and its job is to sell rather than to inform. Keeping it there means the app stays
fast while the landing page gets to show off.

**On Rive — I was wrong, corrected 2026-08-14.** I claimed `.riv` could not be authored
programmatically and that the artwork would have to be hand-rigged in the editor. Rive
ships an **official MCP** and it is full authoring, not inspection:

- create / rename / resize / arrange artboards
- build shapes, paths, layouts, component instances, asset-based elements
- **edit linear animations, state machines, states, transitions, conditions, keyframes
  and interpolation**
- data binding with view models, and Luau / WGSL scripting

It is explicitly aimed at "State Machines with hundreds of states/layers". Setup is a
local HTTP server against the Rive **desktop app** (must be running):

```
claude mcp add --transport http rive http://127.0.0.1:9791/mcp
```

No auth — `127.0.0.1:9791/mcp` only. Docs: `rive.app/docs/editor/ai/mcp`.

So the pipeline can be authored end to end, and the earlier "only if the vectors prove
too plain" caveat no longer rests on a tooling limit. It now rests only on the ~100 KB
runtime, which is a real but modest cost — and unlike three.js, Rive is vector, has a
first-class React Native renderer, and survives the PWA → RN move.

**Choose per surface, not once:** static empty states stay SVG (0 KB, tokenised,
gate-checkable). Reach for Rive where motion is the point and a state machine earns its
keep — a coach presence, a celebration, an onboarding sequence that responds to input.
The one property SVG keeps that Rive loses: `.riv` is opaque to the deterministic gate
and not variable-bound, so dark mode and token changes become manual inside the editor.

---

## Rive is real, and here is what it costs — 2026-08-17

Built the first piece: `Capture`, an artboard where **a bank alert becomes a transaction
row**. 5 shapes, 60 keyframes, 1.8s, oneShot. Scripts:
`scripts/rive/build-capture.mjs` (geometry) and `animate-capture.mjs` (motion), driven by
`scripts/rive/rive.mjs` — a ~90-line MCP client, because the protocol is plain JSON-RPC
over `127.0.0.1:9791` and a mid-session MCP registration does not load tool schemas until
the CLI restarts.

**Why this subject and not an empty ring.** Every other candidate is a still life that SVG
draws for 0 KB. This one is a *transformation*: told statically it is two pictures side by
side, and "it becomes" is the entire claim. That is the test for reaching past SVG —
**motion has to be the content, not the polish.**

**One card, not two.** A single shape morphs 240×64 outlined → 320×72 filled. Two cards
cross-fading say "an alert, and also a row"; one card changing says "the alert *is* the row
now". The two text bars travel rather than being replaced, so the eye follows one object
across the change.

**The outline→fill switch is the argument.** The alert starts stroke-only on a transparent
fill — a stranger's message, not yet Spry's. It ends filled with `bg-elevated`, no stroke —
the app's own record. The DS already draws those two treatments that way, so no caption is
needed. Fill fades in f54→f80 and stroke fades out f66→f96, deliberately **staggered**:
crossing them symmetrically leaves the card at ~50% fill and ~50% border at the midpoint,
which reads muddy instead of changing.

**Width/height, never scale.** The card morphs by animating its *path's* width and height.
Scaling a rounded rect distorts the corner radius and thickens the stroke; animating the
path keeps the radius exact and the stroke at 3 throughout. Same instinct as preferring
`translateY(100%)` to a pixel offset in CSS.

**No bounce anywhere.** Overshoot is earned when a gesture carried momentum in; nothing
here was thrown by a user. Curves are the repo's own `--ease-out` (0.23, 1, 0.32, 1) and
`--ease-in-out` (0.77, 0, 0.175, 1), so the Rive piece and the app move alike.

### Four Rive traps, all of which reported success while doing nothing

1. **A new artboard is painted `#ff282828`.** Ship it and the illustration carries a dark
   grey plate. Set the artboard fill's `SolidColor` to `#00000000`.
2. **A new timeline is 60 frames.** Keyframes past the end still exist and simply never
   play — the last 48 frames of this animation, the entire arrival of the amount, silently
   did not happen. `duration` is a property (key 57); set it.
3. **A property with no keyframe before its first one falls back to the object's STATIC
   value.** The disc and the amount had their first keys at f66/f72, so they sat at
   opacity 100 through the whole alert phase — the row's parts visible before the row
   existed. Fixed with explicit `hold` keys at f0. **Found by reading the keyframe table
   back, not by watching**: on a timeline a late first key looks like a deliberate
   entrance.
4. **`get_artboard_hierarchy` returns `{objects:[...]}`, not `{children:[...]}`.** The
   reset step read the wrong path, matched nothing, deleted nothing, said nothing, and the
   next run left **two full sets of shapes stacked**. Now it counts what it matched and
   re-reads to confirm the artboard is empty.

Payload shapes that differ between neighbouring commands and fail loudly or quietly:
`renameAnimations` needs `{animations:[…]}` not a bare array; `queryKeyFrames` needs
`animationIds` **plural**; `modifyKeyFrames.delete` takes bare id **strings** while `add`
takes objects; the keyframe id field is `keyframeId`, not `id`.

**The cost, stated plainly:** the hexes are **baked**. Rive is not variable-bound, so a
token change or dark mode does not reach the file — it has to be re-run. And **the MCP has
no screenshot tool**, so a Rive build cannot be self-verified the way a Figma frame can;
correctness is established numerically and a human still has to look. That is the whole
argument for keeping Rive the exception and SVG the default.

---

## Insights, round two — what only rendering could find, 2026-08-17

Round one fixed four defects found by reading the build script. Round two found worse ones,
and both were **arithmetic the gate cannot see**.

### A centred child is centred for exactly one width

`CentreTotal` sat at a hardcoded `x = 2` inside the 196px `DonutSpend` — correct when the
block was 192 wide, because `(196 − 192) / 2 = 2`. Shrinking the type to 145 left that `2`
behind, so the figure sat 23px left of the ring's axis and ran straight into the coral arc.

The first pass **logged "FITS"** — because it measured the only thing it thought was wrong.
Resizing the type was necessary and not sufficient. Compute the offset from the parent
(`(p.width − c.width) / 2`) instead of writing a number, so the next size change cannot
silently decentre it.

Also worth keeping: **the real budget inside a ring is a chord, not the diameter.** A 34px
line centred in a 164px inner circle can only use `2·√(82² − 17²) ≈ 160`, not 164.

### A hue family is identity; a chart needs distinctness. They cannot both be static.

Round one moved Data from indigo to purple because Rent owned indigo. Right about the
collision, wrong about the replacement — the arcs are drawn in **descending amount order**:

```
Rent indigo → Groceries citron → Transport teal → Dining coral
  → Shopping magenta → Data ??? → (wraps back to Rent indigo)
```

Data's neighbours are therefore **magenta and indigo**, and purple sits between them. I
removed one collision and created two. Data → `amber`.

The general rule: with ten hues and thirty-odd categories, **identity across screens and
distinctness within a chart cannot both come from a static map.** So the map keeps identity
and the *chart* resolves collisions locally, nudging only the colliding series to a free
hue. Safe because the legend pairs each swatch with its name, so a locally-reassigned hue
is never ambiguous. Data stays `indigo` as a category everywhere else; only this ring
differs.

Known crowding to fix deliberately, not as a side effect: the **bills family** puts rent,
electricity, data, internet and generic bills all on `indigo` — five categories that
co-occur constantly, so any two of them in one chart collide.

### A low-resolution render manufactures defects

At 2× every money figure looked struck through, and I diagnosed a broken `₦` glyph. At 10×
on a single legend row the naira sign is **correct** — an N with two bars confined to the
N. The bars had merely anti-aliased into a continuous line across the numerals.
`textDecoration` was `NONE` and `hasMissingFont` false on all nine figures, which should
have stopped the theory earlier.

**So: verify a glyph-level suspicion at glyph scale.** `verify --scale 10` on the single
node, not `--scale 2` on the screen. A screen-scale render is for layout; it is actively
misleading about typography.

---

## Design-system defects fixed, and the pattern they share — 2026-08-17

Four component-level defects, closed. They are worth reading together because **three of
the four are the same shape: a property that reports success and changes nothing.**

### `Input` — `placeholder` was a dead property

The Field contains exactly **one** text layer, and in all 15 variants it was bound to
`value` (default `"Value"`). `placeholder` was referenced by nothing. So the reported
symptom ("renders 'Value' at rest") was the visible half; the real defect was that anyone
setting `placeholder` got a successful write and no change.

**The fix needed no new layers**, because each variant is its own component and the same
layer can carry a different property reference per variant:

| Variant | reference | fill |
|---|---|---|
| `State=Filled` (×3) | `value` | `text` |
| every other state (×12) | `placeholder` | `text-faint` |

That is what an input actually does. A second text layer would have meant keeping two
layers in sync forever *and* getting per-variant visibility right.

### `BalanceHero` — expose the nested instance, don't proxy it

`income` / `expense` targeted text inside a nested `AmountText` **instance**, and a Figma
component property cannot cross an instance boundary. Figma's own mechanism for this is
`isExposedInstance = true`, which publishes the nested instance's properties up through the
parent — callers reach them via `parentInstance.exposedInstances`, and they appear in the
properties panel.

Rejected: detaching `AmountText` into plain text would make the props work and throw away
the component, so every figure in the hero would stop inheriting the Syne/tabular treatment
and the Direction logic. **Trading a real component for a convenience property is
backwards.** The dead props stay, renamed `*_DEAD_setNestedAmount` — inert, self-documenting,
and deleting DS properties should be a deliberate act rather than a side effect.

### `GoalCard` — a component must not be able to contradict itself

It took pre-formatted `saved` / `target` strings **plus** a separate `ratio`. Nothing
stopped `"₦150,000 saved"`, `"of ₦250,000"`, `ratio={0.9}` — a bar overstating the figures
printed directly beneath it. In a money app that is not cosmetic; it is the component
asserting something false, and it looks deliberate.

Now `savedKobo` / `targetKobo` and the ratio is **derived**. The general rule: **give a
component the real value, not a rendering of it plus a summary of it.** Two inputs
describing one fact is a bug waiting for a careless caller. Zero target guards to 0%, not
`NaN` — naming a goal before deciding the amount is a real state.

### The `₦` needed a shared primitive, and a correction

**I was wrong that the naira sign is broken in Plus Jakarta Sans.** At 2× every amount
looked struck through; at 10× on one legend row the glyph is correct. Anti-aliasing had
smeared its bars across the numerals. `textDecoration` was `NONE` and `hasMissingFont`
false on all nine figures, which should have killed the theory sooner.

The defect is **Syne only**, and there it is real and measured: at 28px the ₦ claims 21px of
advance while needing ~29px of ink. Tracking cannot fix it (0→6% moved the run 59→62px
against the ~8px needed). Since every `text-amount-*` utility sets
`font-family: var(--font-display)`, the symbol must leave Syne while the figure stays.

`components/money/money-figure.tsx` takes **kobo** and splits at the **first digit** —
searched, not a fixed prefix, so a negative sign or an `"NGN "` prefix still works.

**The lesson that generalises across all four: verify at the scale of the thing you are
claiming about.** Layout claims need a screen render; glyph claims need `--scale 10` on a
single node. A screen-scale render is actively misleading about typography.

### An `INSTANCE_SWAP` property has ONE default for the whole component set

`NudgeRow` has six `Kind` variants and all twelve components showed `twotone/warning-2`, so
a "new subscription" rendered a warning triangle — a **wrong claim**, not a generic icon.

I tried to fix it by swapping the icon inside each variant. **That does not work, and it
made things worse:** the icon instance is bound to the `icon#293:42` swap property, and
swapping a bound instance rewrites the property's *set-level* default. Each swap overwrote
the last, so all twelve variants ended up on `calendar` — including the two I had
deliberately skipped. Caught by reading every variant's `getMainComponentAsync()` back;
reverted, verified (`propDefault: 38:32104`, one distinct glyph across twelve).

So: **`Kind` cannot drive the glyph while the icon is a swap property** — and it should stay
one, because that is what lets a designer change a single instance. The glyph belongs to the
**caller**, which is exactly what `nudge-row.tsx` already does with `KIND_ICON`. The Figma
wireframe now sets it per placed instance, matching the code.

Two smaller rules fell out:
- **Resolve icon component ids with `getMainComponentAsync()`, never by id arithmetic.**
  `find` returns *instances*, and the inner group id happens to sit one above the component
  id — a coincidence, not a rule.
- **Two kinds may share a glyph; none may carry a false one.** `debt_overdue` keeps
  `warning-2` alongside `budget_over` because an overdue debt genuinely is a warning.
  Inventing a distinct glyph purely to avoid a repeat is decoration.

---

## Auditing defaults: two ways the audit itself lied — 2026-08-17

`scripts/figma/audit-defaults.js` sweeps all 20 screens for content that is still a
component default. **A census, not a look** — a default is bound, correctly coloured and
correctly styled, so the gate passes it and on one screen it reads as plausible copy. It is
only obviously wrong as a *count*: "Category ×5".

Defaults are harvested **from the components**, never a hand-written list — a hardcoded list
goes stale the first time someone edits a default, and then reports clean forever.

Both of the audit's first two answers were wrong, in opposite directions:

**It flagged ~30 icons nobody can see.** `Button`'s `hasLeadingIcon` / `hasTrailingIcon`
default to `false`, so the placeholder instance exists in the tree and is hidden. And
`node.visible` alone is not the test — the boolean property hides the icon's *wrapper*, so
the icon itself still reports `visible === true`. **Effective visibility means walking the
ancestors to the screen root.** With that: 41 hidden defaults skipped, icon leaks 30+ → 0.
Every one of those "fixes" would have been churn that buried the two real defects.

**It flagged correct content.** Insights' Data row legitimately reads `₦12,500`, which
happens to equal the `Input` component's Filled default. **A string match is not a leak.**
The test that means something: is this text node *bound* to a component TEXT property, and is
it still showing **that property's own** default? A plain text node in a legend can never be a
default leak, however familiar its string looks.

Final: **0 text leaks, 0 icon leaks, 2 real defects fixed** (Auth 2a/2c showed the literal
"Placeholder" — *exposed* by the `Input` fix, not caused by it, since those screens never set
copy). Real placeholders show the **shape of the expected input** — `you@example.com` — rather
than echoing the label already sitting above the field.

**The generalisable rule: before acting on an audit, check what it would have you change.**
A finding count that drops from 33 to 2 once visibility and attribution are correct means the
first version was measuring the file's structure, not its defects.

### Check the parent's layout before reaching for a layout technique

Twice now: an auto-layout spacer inserted into Insights' empty frame (`layoutMode: NONE`), and
`layoutPositioning = ABSOLUTE` on the Auth scrims (also `NONE`, which throws outright). Both
frames position children by x/y. **Read `layoutMode` first** — the fix is usually simpler in a
non-auto-layout frame, not harder.

Also worth stating because it reads backwards: **`insertChild(0)` puts a node at the BACK of
the z-order**, the opposite of the layers panel's top-of-list-is-front convention.

---

## The gate can see contrast now — and it found a token tuned to the line, 2026-08-17

`gate-screen.js` grew a seventh check and a sweep mode (`TARGET = 'ALL'`). It had passed the
Ghost CTA because it only ever asked *"is this fill bound?"*, never *"is the result
legible?"* — **binding is provenance, not legibility**, and the two are independent: a
perfectly bound `bg-elevated` on a perfectly bound `bg` is 1.03:1.

Result across 20 screens: **2 passing → 20 passing.**

### `accent` was chosen against white and landed exactly on 4.50:1

| pair | ratio |
|---|---|
| `accent` on `bg` (white) | **4.50** — passes by nothing at all |
| `accent` on `bg-elevated` / `surface-2` | **4.21** — fails |
| `text-faint` on `surface-3` | **4.24** — fails |
| white on `danger/fill` | **3.91** — fails |

That first row is the whole diagnosis. A colour tuned to the AA boundary against the
lightest possible surface **must** fail on every card, sheet and nav pill — which is where
most UI text actually lives. Fixes: a new **`accent-text`** ramp step (#1f57e6 light /
#8fb0ff dark, 5.50:1 and 8.61:1), inactive segment labels moved `text-faint` → `text-muted`
(4.24 → 7.62), and `danger/fill` darkened to #d93036 so white clears 4.5 (3.91 → 4.74).

Exactly the move already made for categories, where a swatch clears 3:1 as a **glyph** and
fails 4.5:1 as **text**. `accent` has the same split personality. Not reusing
`accent-hover` (which happens to be that value): a hover token means "the pointer is over
this", so borrowing it would make every link look hovered and break when hover is retuned.

The dark value goes **lighter**, not darker — the direction of a text-safe step depends on
the surface, and the file keeps light/dark in **two separate collections** with one mode
each, so `setValueForMode` over one collection's modes writes only half the pair. Light had
53 variables and Dark 52; that one-variable gap *was* the bug. **Count both sides.**

### A token defect belongs to the component, not the instance

The first round of contrast fixes was instance-level. Every screen rebuilt afterwards
recreated its nav and segmented control from the components, and `accent on surface-2 = 4.21`
came straight back. Third time this shape has bitten (NudgeRow's glyphs, the composer
placeholder, now these): **fix where the value is authored, not where it is displayed.**

### Four false-positive families, all fixed

A gate that cries wolf gets ignored, so each of these mattered as much as the real findings:

1. **Hidden nodes** — `hasLeadingIcon: false` leaves the placeholder in the tree.
2. **Hidden PAINTS** — every vuesax icon ships a bounding-box rect whose white fill is switched
   *off*. 20 reported as hardcoded literals; binding them would have bound a token to a paint
   that never renders. Node visibility and paint visibility are separate flags.
3. **Icons as tap targets** — `close-circle` at 18px kept failing after its wrapper was
   correctly enlarged to 44×44. An icon is never the target; the frame around it is. Chasing
   this would have meant resizing *artwork* to 44px, which is a different design, not an
   accessible one.
4. **Third-party brand marks** — the Google G's #4285f4/#34a853/#fbbc05/#ea4335 are fixed by
   brand terms and must survive a theme switch unchanged. Exempted by exact-hex allowlist, not
   by a blanket "skip vectors", so a genuinely hardcoded vector is still caught.

### Capture-before/restore-after, keyed by name — not by id

`setProperties` **replaces** an instance's text children, so a snapshot keyed on `node.id` is
stale before the restore runs and every lookup misses. My first version repaired nothing while
reporting success: all three Coach bubbles stayed Inter with AUTO line-height. Layer names come
from the component and survive the write, so **name + ordinal** is the stable key. It now also
appends `[RESTORE MATCHED 0]` to the instance name when a snapshot matches nothing — a restore
that quietly no-ops is precisely the failure the helper exists to prevent.

Restore **only what actually changed**: re-asserting unconditionally would overwrite the value
the property write was supposed to change.

### Memoise, or the sweep exceeds the timeout

Resolving each text node's fill *and* walking its ancestors for a background meant tens of
thousands of awaits over a handful of distinct colours. The sweep blew the 90s ceiling.
Caching paints by node id and backgrounds by *parent* id (every sibling resolves the same
answer): **90s+ timeout → 29.6s.**

---

## Never list

Recorded verbatim from the user, plus constraints already enforced in code.

- **"do not build blindly. make sure to get every detail"** — read the real source
  (Figma CSS, live DOM, measured values), never infer what can be measured.
- **"the icons used is iconsax, not lucid"** — one icon set, Iconsax twotone/bulk.
- **"use check circle, never square check anywhere"** — `tick-circle`, not
  `tick-square`. The Checkbox is the sole exception (it is the one square control).
- **"make sure not to hardcode comonents or tokens"** — every colour and size comes
  from the token layer; compose real components, never re-implement.
- **"the botom nav is not just traslucent, same with the comoser, the follow the
  appl new liquid glass styel"** — `.glass` / `.glass-raised`, mapped from Figma's
  GLASS effect. A plain `backdrop-blur` is not the same thing.
- **"seems like syne is better for amounts"** — amounts are Syne, tabular.
- **Never colour money by good/bad.** Direction is icon glyph + icon colour +
  weight; the numerals are always `text`. Enforced in `AmountText`.
- **Never a red alarm for over-budget.** Calm warning tint. Money is neutral.
- **No password field anywhere in the product** — decided 2026-08-11. A bank
  statement password is PII and a banking credential; asking for it trains users to
  hand credentials to whatever asks.
- **No multicolour icon or category palette.** The DS encodes rank with three tones
  (accent / ink / faint), deliberately not a hue per category: with 20+ categories a
  colour each degrades into noise.
- **No FAB.** The bridge to capture is the Composer, which ships as one unit with
  the BottomNav. Several references use a centre-FAB; Spry does not.
- **No dashboard grid of equal-weight cards.** Home answers "am I okay / am I
  growing?" — the balance dominates and everything else defers.
- **`text-overflow: ellipsis` does not work on a `<textarea>`** — measured. There is
  no CSS fix; shorten the copy instead.
