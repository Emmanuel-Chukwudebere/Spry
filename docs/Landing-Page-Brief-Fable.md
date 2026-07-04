# Landing Page Brief — AI Money Coach
## For Fable 5 → Framer · Name: **Spry** · domain usespry.xyz

**Version 1.0 · 3 July 2026 · Separate from the app design brief.**
Goal: a **marketing landing site** that goes *crazy* on craft AND *converts* — it must make **anyone who earns
and spends** instantly get it, want it, install it (mobile) or get the link (desktop), and understand why the
paid tier is worth paying for. Universal human message (§2); launching first where coverage is fullest, but the
page speaks to everyone.

---

## 0. What you're building & the ONE hard technical thing

A **high-craft, interactive marketing landing page** in Framer. Mobile-first responsive (design mobile AND
desktop — unlike the app, the site has both). The primary CTA is **device-aware** (this is critical — get it right):

- **On mobile (Android Chrome/Edge):** CTA = **"Install app"** → triggers the PWA install prompt
  (`beforeinstallprompt`). One tap.
- **On mobile (iOS Safari):** CTA = **"Install app"** → opens an **"Add to Home Screen" instruction sheet**
  (tap Share → Add to Home Screen) — iOS has NO programmatic install, so this MUST be an instructional overlay
  with a little animated diagram. Design this sheet.
- **On desktop:** NO install. CTA = **"Get the link"** → opens an **email-capture popup** ("Enter your email —
  we'll send a link to open on your phone"). On submit → success state ("Check your phone 📱"). They open the
  emailed link on mobile → the mobile install flow above fires.

So the CTA component has **3 states driven by device/browser detection**: android-install · ios-instructions ·
desktop-email. Design all three (button label may stay "Install app" on mobile, "Get the app on your phone" on
desktop). This device logic is the site's job — build the UI for each path.

(Framer note: device detection + `beforeinstallprompt` may need a small custom code component / embed — design
the visuals; a developer wires the trigger. Provide the email-capture as a Framer form → it should POST to a
list; the actual email send is handled downstream.)

---

## 1. Positioning & the core promise

**One line:** *Your money, finally making sense — without the work.*

**The magic to sell (primary angle = EFFORTLESS):** other money apps die because they make you log everything.
This one **just knows** — forward a bank alert, snap a receipt, or say it out loud, and it's done. Then it coaches
you to **keep more and grow more.** Zero spreadsheets. Zero guilt. It feels like magic because the effort is gone.

**Why they pay (must be concrete on the page):** the free app tracks + coaches; the paid tier **finds you money**
— tax deductions, wasted subscriptions, FX smarts for dollar earners, and unlimited history/exports. Frame paid
as *"it pays for itself."*

---

## 2. Audience — UNIVERSAL human message, quiet on geography

**Lead with the universal pain everyone feels — "where does my money actually go?" — not with a country.**
This is for anyone who earns and spends: the **freelancer**, the **salary earner**, the **student**, the
**trader**, the **hustler**, the everyday person. Nobody should feel it's "not for me," and nobody outside one
country should feel excluded. Inclusive imagery (diverse, relatable people — not flags, not one-nationality-only)
and universal copy.

**Geography stance (important):** do NOT plaster "Built for Nigeria" across the page, and do NOT promise global
bank/tax coverage we don't have yet. Instead: the effortless-magic and coaching story is **universal**; the
country-specific bits (bank-alert parsing, local tax) appear as **proof that it works**, not as a scope limit.
Where real examples are needed (a bank SMS, a tax figure), they can be Nigerian — framed as "here's it working,"
not "only here." Architecture is global; messaging is human-first.

**Self-select moment** (keep it): a section/toggle routing higher-value stories WITHOUT geo-gating — *"Earn in
foreign currency?"* → FX value · *"On a salary?"* → spend clarity + save · *"Freelancing?"* → irregular-income +
tax · *"Just getting started / student?"* → small money still counts. Widens the net, still proves "why pay."

Tone: bold, warm, energetic, world-class, human. Confident not arrogant. A little swagger. Warmth that reads as
universal, not tied to one nationality.

---

## 3. Visual system (align with the app, but the site can be BOLDER)

> **AUTHORITATIVE TOKENS:** full color system (primitives -> semantics + descriptions), responsive typography (mobile/tablet/desktop), liquid-glass spec, spacing/motion live in **`Design-Tokens-and-Systems.md`** (aka "Spry — Design Tokens & Systems"). That doc is the SOURCE OF TRUTH and supersedes token values in this brief where they differ. Implement from it.

Use the app's DNA so the brand is coherent, but the landing page may be more expressive/maximal than the app UI.

- **Palette:** monochrome canvas (near-black `#0A0A0B` hero / white sections can alternate) + **one electric
  blue `#2E6BFF`** as the accent (CTAs, highlights, motion accents, AI moments). The site may use blue more
  expressively than the app — gradients, glows, a blue "energy" motif — but keep mono dominant so it stays
  premium, not busy. Money figures shown on-site use sign+weight, not green/red (brand consistency).
- **Typography (LOCKED, Google Fonts — same as app):** **Gabarito** for huge kinetic headlines & big numbers;
  **Plus Jakarta Sans** for body/UI. Go BIG on Gabarito in the hero — oversized, confident, kinetic. No Inter.
- **Numbers:** tabular; make money figures feel satisfying and alive (count-ups, tickers).
- **Imagery:** real, relatable, **diverse** people (varied ages/looks/settings — universal, not one nationality;
  no flags) + crisp app UI mockups (phones). Avoid generic stock. Show the product a lot — this is a novel
  product, seeing it is believing it.
- **Rounding & motion:** generous radii (match app), springy confident motion.
- Design **dark hero** as the signature; sections can alternate dark/light for rhythm.

---

## 4. Interactivity — go all-in (scroll-storytelling + playable demos + punchy motion)

The user wants it to *go crazy* — do all three, layered, but never at the cost of load speed or conversion:

- **Kinetic hero:** oversized animated headline (words/numbers animate in with confident spring); a phone that
  reacts. Bold statement + motion is the hero style.
- **Scroll-storytelling:** a **sticky phone** that "plays" through the product as you scroll — a bank SMS flies
  in → parses into a clean transaction → a coach insight appears → a goal fills up → a celebration pops. The
  visitor *watches the magic happen* down the page. Cinematic, high-craft.
- **Playable demos (at least one hero interaction):** a **"try it" widget** — visitor types/pastes a fake bank
  alert (e.g. "Debit ₦4,200 Uber") and watches it parse live into a categorized transaction on the page. This
  single interaction proves the whole product. Optionally a mini spending-donut that reacts, or an FX
  "what's my $500 worth?" mini-calculator in the freelancer section.
- **Punchy micro-motion:** section reveals, number count-ups, hover/tap delight, a celebratory confetti moment
  near the CTA.
- **Performance guardrail:** must load fast on mid-range Android + Nigerian networks. Lazy-load heavy scenes,
  keep it smooth at 60fps, respect `prefers-reduced-motion`. Crazy AND fast.

---

## 5. Page structure (sections, in order) — every section earns the scroll toward CTA

1. **Nav (sticky, minimal):** Spry wordmark + a single **Install app / Get the app**
   CTA (device-aware, §0). Transparent over hero, solidifies on scroll.

2. **HERO — bold statement + motion.** Oversized Gabarito headline: *"Your money, finally making sense."*
   Subhead: *"No spreadsheets. No stress. Snap it, say it, or forward your bank alert — Spry does the rest."*
   Primary CTA (device-aware). Animated phone/product moment. A trust nibble ("Your money, your data — always
   yours" — universal, not geo-specific).

3. **THE PROBLEM (relatable, quick):** *"Where does the money even go?"* — playful, universal pain (salary
   finishes, subscriptions you forgot, tax you dread). Kinetic text, everyday faces. Sets up the magic.

4. **THE MAGIC — effortless capture (the core sell + playable demo).** Show the 3 ways in: **forward a bank
   SMS · snap a receipt · say it out loud.** Include the **"try it" paste-to-parse widget** here. Headline:
   *"It just knows."* This is the section that converts skeptics.

5. **SCROLL-STORY: a day with `Spry`.** Sticky phone plays through: capture → auto-categorize → coach insight
   → "you're on track" → goal fills → celebration. Shows the product doing the work.

6. **KEEP MORE (why pay — concrete money).** Tax deductions found, wasted subscriptions killed, "it pays for
   itself." Real ₦ figures. This is the paid-tier justification — make it tangible and exciting.

7. **GROW MORE + SELF-SELECT.** The self-select moment (§2): *Earn in dollars? / On salary? / Freelancing? /
   Student?* → each reveals its tailored value (FX smarts, spend clarity, irregular-income, small-money-still-counts).
   Goals + wealth trajectory.

8. **THE COACH (differentiation, emotional):** *"A money coach that actually gets you."* Show the chat — talk to
   it, ask anything, it learns you over time. Warm, human, a little magical.

9. **TRUST & SECURITY:** your data is yours, bank-grade security, no moving your money. Calm, credible.
   (Important for fintech — people must feel safe.) Keep it universal, not geo-branded.

10. **PRICING (4 tiers, honest, grow-framed):** Free · **Plus** · **Pro** · **Premium** (see PRD §12.1).
    - Free = get your money clear (capture + coaching + basic insights, capped).
    - Plus = find & grow your money (tax, leak detection, projections, unlimited history/export).
    - Pro = power for the self-employed (unlimited AI, FX, proof-of-income, bulk upload).
    - Premium = max automation (highest limits, earliest access).
    Monthly⇄annual toggle (annual = **2 months free**, nudge it). Framing: "Starts free. Upgrade when it's
    already saving you money." Copy per Brand Language (grow-wealth, "unlock" not "denied").
    - **GEO-AWARE CURRENCY (build this):** detect visitor location → show **NGN in Nigeria, USD elsewhere.**
      NGN: ₦500 / ₦1,500 / ₦3,000 per mo. USD: $2.99 / $5.99 / $9.99 per mo. Fixed anchors per currency (NOT
      live FX conversion). Make the price component data-driven `{currency, tier→amount}` — the backend exposes
      `GET /api/pricing?country=`; use it (or mirror its values). Design the currency-swap gracefully.
    CTA under the table (device-aware, §0).

11. **SOCIAL PROOF slot:** testimonials / "join X people getting their money right" / screenshots. (Use honest
    placeholders — do NOT fabricate specific metrics or names; leave clearly-marked placeholder slots to fill
    post-launch. Keep phrasing geo-neutral.)

12. **FAQ:** "Is my data safe?" "Does it work with my bank?" "Do I need to type everything?" "How much?"
    "iPhone vs Android?" (answer the install question here too).

13. **FINAL CTA — big finish.** Full-width, kinetic, celebratory. *"Ready to finally get your money?"* Device-aware
    CTA. Confetti/energy moment.

14. **Footer:** links (privacy, terms, contact), socials, `Spry` mark. Privacy/data note.

---

## 6. Copy voice (same brand as app — reuse)

Bold, warm, direct, encouraging, universal, world-class. Second person. Short lines. Big number first. Quantify
value. Never guilt, never jargon, never fake urgency. Example CTA microcopy:
- Mobile: **"Install app"** / after tap (iOS): *"Add Spry to your home screen — tap Share, then Add to Home Screen."*
- Desktop: **"Get the app on your phone"** → *"Drop your email, we'll send the link. Open it on your phone to install."*
  → success: *"Sent! Check your phone 📱"*

---

## 7. Conversion & correctness guardrails
- Every section drives toward install/email. The device-aware CTA is repeated (nav, hero, mid-page, final).
- Desktop MUST have a working path (email capture) — never a dead "download" that does nothing on desktop.
- Fast on Nigerian networks; 60fps; reduced-motion fallback; accessible (contrast, alt text, keyboard).
- **No fabricated stats/testimonials/logos** — use clearly-marked placeholders.
- Consistent with the app brand (color, Gabarito + Plus Jakarta Sans, no green/red money, `Spry` placeholder).

---

## 8. Deliverable
A responsive Framer site (mobile + desktop), all sections above, the device-aware CTA in its 3 states
(android-install / ios-add-to-home / desktop-email-capture), scroll-storytelling + at least the paste-to-parse
playable demo, and all the motion — crafted to convert. Go crazy on craft; keep it fast and conversion-focused.
