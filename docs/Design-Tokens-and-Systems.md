# Spry — Design Tokens & Systems
## Shared reference for BOTH design agents (Wonder = app · Framer = landing). Domain: usespry.xyz

**Version 1.0 · 4 July 2026.** This addendum is the **single source of truth for color, typography, glass, and
responsive scales.** It supersedes the token blocks in the app brief (§3) and landing brief (§3) where they
differ. Both agents must implement these exact values so the app and website are visibly one brand.

---

## 1. COLOR SYSTEM — primitives → semantics (with descriptions)

**Model:** a **primitive palette** (raw, named color ramps — never used directly in components) maps to
**semantic tokens** (role-named — what components actually reference). Design in semantics; only the theme
definition touches primitives. This lets dark/light and future theming swap by remapping, not rebuilding.

**Brand rule (unchanged, non-negotiable):** monochrome canvas + **ONE blue accent**. **Money direction is NEVER
color-coded** — income/expense are shown by sign (+ / − U+2212), font weight, and up/down icon, always in the
neutral text color. Blue = brand + interactivity only. Green/red are status-only, never on amounts.

### 1.1 Primitives (raw ramps — define once, don't reference in components)

```
/* NEUTRAL (the mono canvas) — cool near-black to white */
neutral-950  #0A0A0B   neutral-900  #141416   neutral-850  #1D1D20
neutral-800  #26262B   neutral-700  #2E2E34   neutral-600  #45454D
neutral-500  #6B6B72   neutral-400  #8E8E96   neutral-300  #A0A0A8
neutral-200  #C9C9CF   neutral-100  #E6E6E9   neutral-50   #F7F7F8   white #FFFFFF

/* BLUE (the single accent) — electric, confident */
blue-50   #EEF3FF   blue-100  #D9E3FF   blue-200  #B3C7FF   blue-300  #8AA8FF
blue-400  #5C86FF   blue-500  #2E6BFF   ← CORE   blue-600  #1F57E6
blue-700  #1743B8   blue-800  #12358F   blue-900  #0E2A70

/* STATUS (sparing — NOT money direction) */
green-500 #1F9E6B (success/verified/goal-hit)   amber-500 #E6A21F (gentle warning)
red-500   #E5484D (destructive/error only)
```

### 1.2 Semantic tokens (what components reference — dark + light)

```
TOKEN                 ROLE / DESCRIPTION                                   DARK          LIGHT
--bg                  app canvas / page background                        neutral-950   white
--bg-elevated         raised base behind cards (subtle lift)              neutral-900   neutral-50
--surface             cards, list rows, sheets                            neutral-900   white
--surface-2           nested surfaces, inputs, chips                      neutral-850   neutral-50
--surface-3           pressed/hover state of surface-2                    neutral-800   neutral-100
--border              hairline dividers, card borders                     neutral-700   neutral-100
--border-strong       emphasized borders, input focus outline base       neutral-600   neutral-200
--text                primary text + ALL money amounts                    neutral-50    neutral-950
--text-muted          secondary text, labels, meta                       neutral-300   neutral-500
--text-faint          tertiary, placeholders, disabled                   neutral-500   neutral-400
--accent              primary action, links, active nav, AI/coach moments blue-500      blue-500
--accent-hover        hover/pressed accent                                blue-400      blue-600
--accent-press        active-press accent                                 blue-600      blue-700
--accent-subtle       accent tint bg (AI bubbles, selected chips)         rgba(46,107,255,.16)  rgba(46,107,255,.10)
--accent-contrast     text/icon ON an accent fill                         white         white
[STATUS SCALES] each status = 5 roles: surface / text / border / fill / on-fill (built in Figma DS)
success/*   goal hit, verified, positive status   surface green-900|50 · text green-300|700 · border green-700|100 · fill green-500 · on-fill white
warning/*   gentle over-budget nudge               surface amber-900|50 · text amber-300|700 · border amber-700|100 · fill amber-500 · on-fill white
danger/*    destructive + errors                   surface red-900|50   · text red-300|700   · border red-700|100   · fill red-500   · on-fill white
info/*      informational (uses blue accent)       surface blue-900|50  · text blue-300|700  · border blue-700|100  · fill blue-500  · on-fill white
(pattern: "error on error" = danger/surface bg + danger/text + danger/border; solid = danger/fill + danger/on-fill)
--on-accent           same as accent-contrast (alias)                     white         white
--success             goal hit, verified, success tick (icon/badge only)  green-500     #17855A
--warning             gentle over-budget nudge (never alarm-red)          amber-500     #B37E12
--danger              destructive action + error states ONLY              red-500       #C93B40
--focus-ring          keyboard focus outline                              --accent      --accent
--overlay-scrim       modal/sheet backdrop                                rgba(0,0,0,.60) rgba(10,10,11,.40)
```

**Usage rules for the agents:**
- Buttons/links/active-tab/AI = `--accent`. Never invent other accent hues.
- Amounts always `--text` + sign + weight + caret icon. Never `--success`/`--danger` on a number.
- `--success/--warning/--danger` are for *status* (a tick, a gentle budget nudge, a delete button/error) — used
  as small icon/badge/label tints, sparingly.
- Every component must resolve in BOTH dark and light. Dark is the hero — make it feel premium.
- Contrast: verify `--text` and `--text-muted` on `--bg`/`--surface` meet WCAG AA; `--accent` text on dark must
  pass — if `blue-500` on `neutral-950` is borderline for small text, use `blue-400` for text-on-dark links.

### 1.3 Data-viz palette (charts)
Mono + single-blue key series (bold & simple). Primary series = `--accent`; secondary = `--text-muted`;
gridlines = `--border`; category breakdowns = a **monochrome tint ramp of neutral + one blue highlight** for the
focused category (not a rainbow). Never encode +/− money as green/red in charts either — use labels + direction.

---

## 2. TYPOGRAPHY — responsive scale (mobile · tablet · desktop)

**Fonts (LOCKED, Google Fonts, NO Inter):** **Syne** (display: headlines, hero balances, big numbers) +
**Plus Jakarta Sans** (body, UI, labels, **all money** — tabular numerals). All amounts use
`font-variant-numeric: tabular-nums`.

**Responsive note:** the **app (Wonder)** is primarily mobile (design 390×844; support 360). But **tablet DOES
matter** — a tablet is a valid PWA-install target, so the app must **scale up gracefully to tablet** (don't
stretch phone layouts full-bleed; cap content width ~560–640px centered, larger touch targets, more breathing
room — NOT a desktop multi-column app). The **landing site (Framer)** uses all three breakpoints fully.

**Breakpoints:** mobile `<640px` · tablet `640–1024px` · desktop `>1024px`.

### 2.1 Type scale — comprehensive, breakpoint-aware (22 tokens × 3 breakpoints = 66 styles)

Columns are **size/line-height** in px. Weight & family fixed per token (rightmost). Letter-spacing (tracking)
in %; UPPER = uppercased. In Figma these exist as text styles named `Mobile/…`, `Tablet/…`, `Desktop/…`
(e.g. `Mobile/Heading/H1`). In Tailwind, implement per breakpoint (`text-[..]`/responsive variants) — never hardcode.

```
TOKEN            MOBILE     TABLET     DESKTOP    WT   TRACK  FAMILY · USE
Display/2XL       40/44      56/60      76/80     800  -2%    Syne · landing MEGA hero only
Display/XL        36/40      48/52      64/68     800  -2%    Syne · landing hero / big marketing #
Display/L         30/36      38/44      52/58     800  -1%    Syne · APP hero balance, celebration #
Heading/H1        26/32      30/38      40/46     800  -1%    Syne · screen titles, section heroes
Heading/H2        22/28      26/32      32/40     700  -0.5%  Syne · section headers
Heading/H3        18/24      20/28      24/32     700   0     Syne · card titles
Heading/H4        16/22      17/24      20/28     600   0     Syne · sub-card / group titles
Title             16/22      16/22      18/26     700   0     Plus Jakarta · list/section titles (body-family)
Body/Large        17/26      18/28      18/28     500   0     Plus Jakarta · coach messages, lead paragraphs
Body/Base         15/22      16/24      16/24     400   0     Plus Jakarta · default UI/body
Body/Small        13/18      14/20      14/20     400   0     Plus Jakarta · secondary/dense body
Label/Large       15/20      15/20      16/22     600   0     Plus Jakarta · large buttons
Label/Base        13/18      13/18      14/20     600   0     Plus Jakarta · buttons, nav, chips
Label/Small       12/16      12/16      12/16     600  +0.5%  Plus Jakarta · small chips/tags
Caption           12/16      12/16      12/16     500   0     Plus Jakarta · meta, timestamps, helper
Overline          11/14      11/14      12/16     600  +8%    Plus Jakarta · eyebrows (UPPER)
Link              15/22      16/24      16/24     600   0     Plus Jakarta · inline links (color = --accent)
Amount/Hero       36/40      44/48      56/60     800  -1%    Syne · big balance (tabular-nums)
Amount/Large      22/28      24/30      28/34     700   0     Syne · stat cards (tabular-nums)
Amount/Base       15/22      16/24      16/24     600   0     Plus Jakarta · txn rows (tabular-nums)
Amount/Small      13/18      13/18      14/20     600   0     Plus Jakarta · dense/meta amounts (tabular-nums)
Code/Mono         13/20      13/20      13/20     500   0     Plus Jakarta* · refs/session-ids (*swap to a mono if one is added)
```
Rules: **Syne** for display/headings/hero+large amounts; **Plus Jakarta Sans** for everything else. **tabular-nums
on EVERY amount** (all `Amount/*`) so digits align in columns. Scale UP at tablet/desktop per table; keep body
line-length ≤ ~65ch. Weights: Syne ExtraBold(800)/Bold(700)/SemiBold(600); Jakarta Bold/SemiBold(600)/Medium(500)/Regular(400).
**Bind to the text styles / responsive tokens — never hardcode sizes.**

---

## 3. GLASSMORPHISM / APPLE "LIQUID GLASS" (tab bar + sheets)

**Scope (owner decision): liquid glass on the floating TAB BAR + bottom SHEETS + key overlays.** Everything else
stays solid (`--surface`). This gives the signature iOS-26 "liquid glass" moment without over-frosting the app.

### 3.1 The liquid-glass recipe (tab bar, sheets, sheet headers, notification/toast overlays)
```
background:        color-mix(in srgb, var(--surface) 55%, transparent)   /* translucent surface */
backdrop-filter:   blur(24px) saturate(180%);
-webkit-backdrop-filter: blur(24px) saturate(180%);
border:            1px solid color-mix(in srgb, var(--text) 8%, transparent)   /* hairline */
box-shadow:        0 8px 32px rgba(0,0,0,.24)   (dark) / 0 8px 32px rgba(10,10,11,.10) (light)
/* specular highlight — the "liquid" sheen: a subtle 1px top inner light */
inset highlight:   inset 0 1px 0 rgba(255,255,255,.12) (dark) / inset 0 1px 0 rgba(255,255,255,.6) (light)
radius:            tab bar --r-full or --r-xl (28) ; sheets --r-xl top corners
```
- **Floating tab bar:** detached from screen edges (margin ~12–16px), rounded, liquid-glass, sitting above
  content; the active tab (Coach center) gets the blue accent treatment on the glass. Content scrolls *under* it.
- **Bottom sheets / modals:** liquid-glass surface, spring slide-up, drag handle, scrim behind (`--overlay-scrim`).
- Optional subtle glass on sticky headers when content scrolls beneath.

### 3.2 PERFORMANCE fallback (REQUIRED — Nigerian market, low-end Android)
`backdrop-filter` is GPU-costly and unsupported on some older Android WebViews. Both agents MUST provide a
graceful fallback:
```
@supports not (backdrop-filter: blur(1px)) {  /* or a low-power/reduced-transparency check */
  .glass { background: var(--surface); }      /* solid opaque fallback, drop the blur */
}
```
Also honor `prefers-reduced-transparency` and low-end devices → solid `--surface`, no blur. The layout/spacing
must look intentional either way (never rely on the blur to convey structure). Test on mid-range Android.

---

## 4. SPACING / RADIUS / ELEVATION / MOTION (shared)
```
Spacing (4-base): 4 8 12 16 20 24 32 40 48 64 80(desktop sections)
Screen padding: 20 (mobile) · 32 (tablet) · up to 80 (desktop landing)
Radius: --r-sm 10 · --r-md 16 · --r-lg 22 (cards) · --r-xl 28 (sheets, tab bar) · --r-full 999 (pills/avatars)
Elevation dark: lift via --surface lightening + hairline border + soft shadow (0 8px 24px rgba(0,0,0,.28))
Elevation light: 0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06)
Motion: --ease-out cubic-bezier(0.16,1,0.3,1) (springy) · --dur-fast 120 · --dur 220 · --dur-slow 400
  Number count-ups on value change · spring sheets · tasteful celebration (confetti/scale) on wins ·
  calm blue shimmer for AI "thinking". Respect prefers-reduced-motion (→ fades).
Touch targets: min 44×44 (mobile), comfortably larger on tablet.
```

---

## 5. RESPONSIVE / DEVICE RULES

### 5.1 App (Wonder) — mobile-first, tablet-graceful
- Design canonical at **390×844**; must work at **360** width.
- **Tablet (640–1024px):** the PWA installs on tablets too, so DO support it — center content (max ~560–640px
  column), scale type up per §2.1, more spacing, keep the SAME single-column mobile IA + floating tab bar
  (do NOT turn it into a desktop multi-pane layout). It should feel like a beautifully-scaled phone app.
- No desktop app layout (the app is PWA mobile/tablet). Desktop users are routed to install via the landing site.

### 5.2 Landing (Framer) — full responsive + tablet install
- Full mobile/tablet/desktop responsive.
- **Device-aware install CTA (from landing brief §0), now including TABLET:**
  - Android phone/tablet (Chrome/Edge) → fire PWA `beforeinstallprompt` ("Install app").
  - iPad/iOS Safari → "Add to Home Screen" instruction sheet (no programmatic install on iOS).
  - Desktop → email-capture → send link → open on phone/tablet → install fires.
  - (Tablet = treat like mobile for install: it's a valid install target, not the desktop email path.)

---

## 6. FOR FRAMER — animating the real app inside the website (IMPORTANT)

The landing page shows the app "in motion" (scroll-storytelling sticky phone, playable paste-to-parse demo,
hero product moment). **These need real Spry app UI, not invented screens.** So:

> **Framer agent: whenever a section needs actual app screens/UI to animate (hero phone, scroll-story frames,
> the parse demo, feature mockups), STOP and TELL ME exactly which screens/states/frames you need — list each
> one specifically (e.g. "Home with 1 transaction + insight card", "Coach chat mid-parse showing a ProposalCard",
> "goal-hit celebration state", "the transaction row that appears after a parse"). Describe the exact content,
> state, and moment. I (Emmanuel) will provide those designs from the Wonder app so the website shows the REAL
> product, consistently branded.** Do NOT fabricate app UI that diverges from the app's design system. Use
> placeholders clearly labeled "NEEDS APP DESIGN: <description>" wherever real app UI is required, and give me
> the full list so I can supply them in one batch.

This keeps the marketing site and the app pixel-consistent and avoids two diverging design languages.

---

## 7. HANDOFF CHECKLIST (both agents)
- [ ] Install primitives + semantic tokens (§1) as theme values; components reference SEMANTICS only.
- [ ] Load Syne + Plus Jakarta Sans (Google Fonts); apply the responsive scale (§2); tabular-nums on money.
- [ ] Money direction = sign+weight+icon, never color. Blue = brand/interactive only.
- [ ] Liquid glass on tab bar + sheets (§3) WITH the opaque performance fallback.
- [ ] Dark + light both resolve from semantics; dark is the hero.
- [ ] (Wonder) mobile-first, tablet-graceful centered column; floating glass tab bar.
- [ ] (Framer) full responsive; device-aware install CTA incl. tablet; flag every real-app-UI need per §6.
