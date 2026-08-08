# Liquid Glass

How Spry's translucent chrome is built, and why it is a `.glass` class rather
than a `backdrop-blur` you write per component.

**TL;DR — use `.glass` on a floating surface, `.glass-raised` on a control that
sits on top of one. Never hand-write a blur or an `rgba()`.**

```tsx
// A floating bar, sheet, or card that content passes under
<nav className="glass rounded-full p-1">…</nav>

// A control sitting ON that bar
<button className="glass-raised rounded-full">…</button>
```

---

## Where it comes from

Four Figma components carry Figma's `GLASS` effect over a 20%-opacity fill:
`BottomNav` (the bar **and** its active tab), `Composer`, `VoiceButton`, and
`Card`'s Glass variant. These are the effect's real values, read off the nodes
with `figma-cli`, not eyeballed from the panel:

| Figma parameter | Value |
| --- | --- |
| Radius | `10` |
| Refraction | `0.8` |
| Depth | `70` |
| Light angle | `-45°` |
| Light intensity | `0.8` |
| Dispersion | `0.3` |
| Frost | `0.1` |
| Splay | `0.3` |

They live as `--glass-*` custom properties at the top of `app/globals.css`. A
Figma change is a one-line edit there — never a change inside a component.

To re-read them after a Figma edit:

```bash
figma-cli eval -f scripts/dump-component-css.js
```

The `GLASS` effect object exposes `refraction`, `depth`, `lightAngle`,
`lightIntensity`, `dispersion`, `splay` and `radius` directly.

---

## Why it is composed, not one property

The web has no glass primitive. `backdrop-filter: blur()` on its own gives you
*frosted* glass — and Figma's Frost here is `0.1`, i.e. almost none. So a heavy
blur is the wrong translation, and it is the mistake that makes web "glass" look
like a grey card. The material is four things at once:

### 1. Blur + saturation — `radius`, `refraction`

```css
backdrop-filter: blur(20px) saturate(180%) hue-rotate(4deg);
```

Figma's `radius: 10` is a Gaussian **sigma**; the CSS `blur()` radius is roughly
2× that, hence `20px`.

Blur alone desaturates whatever is behind it into grey mush. The `saturate()`
boost is how `refraction: 0.8` reads at UI scale: colour behind the pane stays
vivid, which is what makes the surface look *transparent* rather than *frosted*.
`hue-rotate(4deg)` stands in for `dispersion: 0.3` — real dispersion splits light
into colour fringes, kept deliberately subtle because at this size anything more
reads as a rainbow bug.

> **True refraction** would need an SVG `feDisplacementMap` fed by an
> `feTurbulence` or gradient map, distorting the backdrop rather than blurring
> it. That is real and documented on MDN, but it is a per-element SVG filter with
> a real GPU cost, and on a bar a few pixels thick the visible difference from
> `saturate()` is nil. Revisit only for a large glass surface.

### 2. A bright top edge — `lightAngle`, `lightIntensity`

```css
box-shadow: inset 0 1px 0 0 color-mix(in srgb, var(--surface) 55%, transparent);
```

This is the single strongest cue, and its absence is exactly why a plain blur
reads flat. Light catches the upper rim of a real pane. `lightAngle: -45°` means
light from the upper-left, so the bright edge sits top-left and the shadow falls
bottom-right. `lightIntensity: 0.8` sets how bright (55% mix).

### 3. A specular sheen — `depth`, `splay`

```css
box-shadow: inset 0 12px 24px -12px color-mix(in srgb, var(--surface) 30%, transparent);
```

A soft inset highlight across the top third, so the surface has curvature instead
of being a flat decal. `depth: 70` drives the spread; `splay: 0.3` is how far it
bleeds inward from the rim.

### 4. Depth — `depth`

```css
box-shadow: 0 8px 32px -8px color-mix(in srgb, var(--neutral-950) 18%, transparent);
```

Glass floats. Content scrolls **under** these surfaces rather than stopping at
them, and the shadow is what says so.

---

## Two densities, and why you can't stack them

- **`.glass`** — a floating surface: the nav bar, the composer, a glass card.
  20% fill.
- **`.glass-raised`** — a control **on** a glass surface: the VoiceButton, the
  active nav pill. 40% fill, 60% of the blur.

Figma fills the raised ones denser for a reason worth stating: **never stack two
translucent panes at the same density.** Two 20% layers multiply into a muddy
wash and legibility collapses. If something sits on glass, it needs to be more
opaque than what it sits on.

---

## Gotchas that will waste your afternoon

**Backdrop roots.** `backdrop-filter` only blurs content between the element and
its nearest *backdrop root* — not the page behind it. An ancestor creates one if
it has any of: `filter` other than `none`, `opacity < 1`, `mask`/`clip-path`,
`mix-blend-mode` other than `normal`, its own `backdrop-filter`, or
`will-change` naming any of those. This is the number-one reason glass "does
nothing" despite correct CSS. If a glass surface looks flat, walk up the tree
looking for an `opacity` or a `transform` on a wrapper.

**It needs something behind it.** Glass over a blank white page is invisible. To
judge it, put it over dense, colourful content — which is what `/ds` does with
the colour strips under the pinned bar.

**Only `transform` and `opacity` animate.** Never transition `backdrop-filter`;
it re-rasterises the backdrop every frame and drops frames on mobile.

---

## Accessibility

Both classes handle two cases, so a component never has to:

```css
@supports not (backdrop-filter: blur(1px)) { /* opaque bg-elevated */ }
@media (prefers-reduced-transparency: reduce) { /* opaque bg-elevated */ }
```

Translucency is a documented burden for some users, and `prefers-reduced-transparency`
is how the OS says so. Both fallbacks keep the shape, radius and depth and drop
only the see-through — so the layout never shifts, it just becomes solid.

---

## Files

| File | Role |
| --- | --- |
| `app/globals.css` | `--glass-*` tokens + the `.glass` / `.glass-raised` classes |
| `components/nav/bottom-nav.tsx` | bar + active pill |
| `components/chat/composer.tsx` | the coach input |
| `components/chat/voice-button.tsx` | `.glass-raised` |
| `components/ui/card.tsx` | the Glass variant |
| `app/ds/page.tsx` | `/ds` — the proof sheet, glass over real content |
