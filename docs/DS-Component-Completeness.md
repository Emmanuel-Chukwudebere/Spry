# Spry DS — What Makes a Component "Complete" (research + build method)

Answers three questions for OUR use case (Spry, an AI money-coach PWA): what a complete
Figma component is, how to build it with figma-ds-cli, and the per-component spec.
Grounded in Figma's variants/properties best practices + our shipped backend + [[spry-figma-ds-component-rules]].

---

## 1. The four property types (and when we use each)

Figma components express variation through **four** property kinds. A "complete" component
uses the RIGHT one for each axis — not a variant for everything (that explodes permutations).

| Type | Use for | Spry examples |
|------|---------|---------------|
| **VARIANT** | Mutually-exclusive visual forms; maps to a React prop | Button `Style` (primary/secondary/ghost/destructive), `Size` (sm/md/lg), `State` (default/hover/pressed/disabled) |
| **BOOLEAN** | Show/hide an optional element (toggles layer visibility) | Button `hasLeadingIcon`, `hasTrailingIcon`; TxnRow `showCategory`; Card `showFooter` |
| **INSTANCE_SWAP** | Swap a nested instance for another component | Button `leadingIcon` / `trailingIcon` → any Vuesax icon; NudgeRow `icon`; DebtRow `directionIcon` |
| **TEXT** | Editable text content without detaching | Button `label`; TxnRow `merchant`/`amount`; Badge `text` |

**The rule that keeps the set small:** icons are NEVER variants — they're one INSTANCE_SWAP
prop pointing at our icon library. Colors/themes are NEVER variants — they're variable modes
(Light/Dark already exist). So a Button is `Style × Size × State` variants + boolean icon
toggles + instance-swap icons + text label — not hundreds of frozen combinations.

## 2. What "complete" means (the checklist every Spry component must pass)

A component is DONE only when ALL hold (this is the review gate):

1. **Auto-layout**, not fixed positions — resizes with content (HUG/FILL, not absolute x/y).
2. **All fills bound to color variables**, all text using **text styles** — ZERO hardcoded hex
   or raw font sizes (owner rule; even in docs). Verify: no literal colors in `node bindings`.
3. **Every layer named** meaningfully (`Label`, `Leading Icon`, `Container`) — no "Frame 47".
4. **Right property type per axis** (§1) — variants only for true visual forms; icons = instance-swap;
   optional bits = boolean; copy = text.
5. **All meaningful states** present as a `State` variant: at minimum default + disabled; for
   interactive controls also hover + pressed (+ focus where relevant). A control without a
   disabled state is incomplete.
6. **Multi-variant → a COMPONENT_SET** (not loose components); variant property names match the spec.
7. **Icons are instances of the existing Vuesax library** (instance-swap), never redrawn.
8. **Description** on the set (what it is + when to use) — shows in Figma's inspect panel.
9. **Responsive**: our tokens have Mobile/Tablet/Desktop text styles — money-critical text uses
   the responsive style, and layouts HUG so they adapt.
10. **Money rule honored**: money direction shown by **sign + weight + icon, NEVER color alone**
    (AmountText); status by the 5-part scale (surface/text/border/fill/on-fill), not ad-hoc color.

## 3. How to build it with figma-ds-cli (the working method, Safe Mode, Windows)

Connection + gotchas: see [[figma-cli-how-to]] (use Safe Mode here; `--save` real Windows path
for verify; name every frame; `node bindings`/`eval` are flaky → verify visually).

Per-component recipe:
1. `render-batch '[...]'` — render each variant as a NAMED frame, fills bound with `var:accent`
   etc., text with `size`/`weight` (or apply a text style after). Pill buttons = `rounded={999}`.
2. `node to-component "<id>"` on each frame.
3. `variants from "<id1,id2,...>" --property <Axis> --values <A,B,..> --name <Component>` → COMPONENT_SET.
   For multiple axes, combine again or use `combos`.
4. **Add non-variant properties** on the set/component:
   - `component prop add <id> leadingIcon instance-swap "<iconComponentId>"`
   - `component prop add <id> hasLeadingIcon boolean true`
   - `component prop add <id> label text "Button"`
5. **Instance-swap icons**: reference the Vuesax components (§ icon library below) as the default.
6. `verify "<id>" --save "C:/Users/imman/AppData/Local/Temp/figverify/<n>.png" --measure` → Read PNG.
7. (When a DESIGN.md exists) `spec <name> --check <id>` to enforce axes/height.

## 4. Our token + icon vocabulary (confirmed live in the file)
- **Semantic colors:** `accent` `accent-hover` `accent-press` `on-accent`; `bg` `bg-elevated`;
  `text` `text-muted` `text-faint`; `border` `border-strong`; `focus-ring`; status scales
  `success|warning|danger|info` each × `/surface /text /border /fill /on-fill`. (Light+Dark modes.)
- **Primitives:** `neutral/*` `blue/*` `green/*` `amber/*` `red/*` ramps.
- **Text styles (66):** `{Mobile|Tablet|Desktop}/{Display/2XL..L, Heading/H1..H4, Body/Large.., Title, Caption, Overline, Link}`.
- **No radius/spacing FLOAT vars** → use px (pill = 999; card = 16–20; input = 12).
- **Icon library:** FULL Vuesax set in-file (~6005 comps; ~875 unique glyphs × 6 weights:
  linear/bold/outline/twotone/bulk/broken). Default weight = **twotone** (brand: monochrome via
  opacity, inverts in dark mode); use **bulk** for active/emphasis. Reference `vuesax/twotone/<name>`
  as instance-swap defaults. (An earlier "only 10 icons" note was a `find`-truncation error — corrected.)

## 5. Build order (for our use case — highest product value first)
Per the refreshed [[Component-List]] tiers, sequence by what the app can't ship without:
1. **Button** (Style×Size×State + icon slots) ← in progress
2. **Input / AmountText** (money entry + the sign+weight+icon money rule)
3. **TxnRow, BalanceHero, Card** (the Home/Transactions surface)
4. **DebtRow + status Badge** (R15 — direction icon-swap, status scale)
5. **BottomNav, NotificationRow** (chrome + the 6 nudge kinds)
6. **PaywallSheet / UpgradePrompt** (the 402/429 upgrade moments)
7. Chat (MessageBubble/Composer), Charts, EmptyState/ErrorState.

Each component ships only when it passes the §2 checklist. Bind everything; name everything;
icons via instance-swap; never color-as-sole-meaning for money.

## 6. Build status (2026-07-09)
- **Button** — first COMPLETE reference component built + verified in the DS file:
  - Pill shape (`rounded={999}` → true pill, verified 122×42), fills bound `var:accent`/`var:on-accent`.
  - Nested REAL icon instance (`vuesax/linear/wallet-add`, node 38:101) in a named "Leading Icon" frame
    (not a placeholder rect — replaced via native-API eval), + "Label" text.
  - Properties registered (confirmed via `component prop list`): `label` TEXT, `leadingIcon`
    INSTANCE_SWAP (default wallet-add), `hasLeadingIcon` BOOLEAN.
  - A `Button` variant SET (50:22) with `Style` axis (Primary/Secondary/Ghost/Destructive) also exists
    from the first pass — NEXT: merge the icon+props pattern into the set and add `Size` + `State` axes.
- **KNOWN TOOLING LIMIT (Safe Mode, Windows):** raw `eval` returns are NOT echoed and `fs` writes from
  eval don't land — so DEEP introspection (layer-level `componentPropertyReferences` wiring) can't be
  confirmed by eval. RELIABLE reads that DO work: `component prop list`, `verify --save <winpath>
  --measure` (screenshot+dims), `find`, `var list`, `node tree`. Mutating evals (append instance, set
  props) DO execute (verified by screenshot) even though they return nothing. Verify VISUALLY + via CLI
  native reads, never via eval return. See [[figma-cli-how-to]].
- Icon library CORRECTED: the FULL Vuesax set is present (~875 unique glyphs ×6 weights, twotone default).
  No import needed — search/close/chevron/mic/camera/home/chart/message/magicpen etc. all exist. The
  earlier "~10 icons" was a `find`-command truncation; count via `figma.root.findAllWithCriteria`.
