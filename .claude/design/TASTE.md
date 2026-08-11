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
| `text` | `#0a0a0b` | primary text, and the PRIMARY BUTTON fill | measured |
| `text-muted` | `#45454d` | secondary text | measured |
| `accent` | `#2e6bff` | the one accent — AI/coach, links, focus | measured |
| `border` | `#e6e6e9` | hairlines | measured |

Status scale (each with `surface`/`text`/`border`/`fill`/`on-fill`):
`success #1f9e6b` · `warning #e6a21f` · `danger #e5484d` · `info #2e6bff` — measured.

**Accent appears in at most two placements per screen.** The references break this
constantly (see Never list) and the DS's discipline is the reason Spry does not look
like the Finly/lime-green reference.

**Two conflicts, recorded rather than adopted:**

1. **AI.pdf's onboarding uses a periwinkle (~`#6b6ce8`, inferred) on a near-black
   canvas.** That is NOT the DS accent. Treat those frames as composition
   references only; the accent stays `#2e6bff`.
2. **AI.pdf renders naira as a plain `N` ("N4,500") in several frames.** That is a
   font-fallback artefact, not a decision. The correct glyph is `₦`.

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
