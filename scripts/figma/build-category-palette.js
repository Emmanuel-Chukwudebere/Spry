(async () => {
  /* THE CATEGORY PALETTE — 10 hues, plus tints and text-safe shades.

     WHY (user, 2026-08-14): "why don't we use colours? categories should be colour
     coded. also, we use the same hue for blue everywhere, that makes everything look
     like an action."

     That last clause is the real diagnosis, and it is the sharpest note in the file.
     `accent` #2e6bff was doing two incompatible jobs: it marked "this is tappable"
     AND it stood in for the top-ranked data series. When the same hue means both, a
     chart arc reads as a button and every screen flattens into one blue field. The
     three-tone rank system (accent / ink / text-faint) was a way of avoiding colour
     rather than a reason to.

     Also locked by the user, after I over-restricted twice:
       · Greens, reds and ambers ARE available to categories. Context disambiguates —
         a legend swatch next to "Groceries" is not a danger state, and a trend arrow
         is not a category. My first two passes reserved those hues and the user
         rejected it outright: "please, do not make this look bland, scrap that rule."
       · Colour replaces the pill, it does not decorate it: "you don't need to put
         them in a pill, you can change the colour."

     HOW THESE VALUES WERE CHOSEN — solved, not eyeballed:

     1. Hues evenly spread (14 42 70 98 152 182 252 284 314 342). Every ADJACENT pair
        is >=28 deg apart — 22 deg is roughly where two swatches stop being reliably
        tellable apart, so 28 leaves margin.
     2. Saturation held in a NARROW BAND, 0.62-0.76. This is what makes ten hues read
        as one family instead of a bag of crayons. An unconstrained solver produced
        #fa2eb6 neon magenta beside #b28708 mustard — both "passed" contrast and
        looked like they came from different products.
     3. Lightness then solved per hue so a WHITE 12px glyph on the swatch clears
        3:1 — the WCAG floor for non-text. Measured: 3.25-4.17.
     4. Verified in three contexts, since the same swatch appears in all of them:
        white glyph on colour, colour arc on #0a0a0b (dark bg), colour arc on
        #f7f7f8 (light surface-2). No failures.

     WHY TEN AND NOT FIFTEEN. Five solver passes found the ceiling. The wheel is 360
     deg minus a ~45 deg exclusion around accent blue, leaving ~315 deg; at 22 deg
     minimum separation that is ~14 in theory, but only ~10 once they must ALSO be
     evenly spread and consistently saturated. Every attempt at 12 and 15 collided:
     coral/tangerine 18 deg, pink/rose 16 deg, teal/cyan 16-18 deg however I nudged
     them. `green` and `cyan` were dropped for exactly this — green sat in a
     three-hue pile-up between lime and emerald, cyan could not fit between teal and
     the accent gap. Ten distinct hues beat twelve where two are arguable, and the
     seed category list only needs eight.

     WHAT EACH RAMP STEP IS FOR:
       500  the swatch itself — donut arc, legend dot, category badge fill
       100  a light tint for a row background or selected chip, LIGHT mode
       700  a text-safe shade, for when the category NAME itself takes the colour
            (a 500 at 3.25:1 is fine behind a glyph but fails 4.5:1 as small text)
       900  the DARK-mode counterpart of 100 — mixed toward the near-black bg, since
            a mix toward white is unusable there

     `accent` #2e6bff keeps ONE job: interactive. Nothing here sits within 20 deg of
     222 deg — the exclusion is functional (so no swatch reads as tappable), NOT the
     "reserve all the expressive hues" rule the user rightly rejected. */
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const prim = cols.find((c) => /Primitives/.test(c.name));
  const light = cols.find((c) => /Semantic - Light/.test(c.name));
  const dark = cols.find((c) => /Semantic - Dark/.test(c.name));
  if (!prim || !light || !dark) return JSON.stringify({ error: 'collections missing' });

  const rgb = (h) => ({
    r: parseInt(h.substr(1, 2), 16) / 255,
    g: parseInt(h.substr(3, 2), 16) / 255,
    b: parseInt(h.substr(5, 2), 16) / 255,
  });

  /* 500 = the solved swatch. 100 / 700 derived by mixing toward white / black in
     sRGB, then verified in the report at the end rather than assumed. */
  const CATS = {
    coral: '#e36b47',
    amber: '#b38822',
    citron: '#829818',
    lime: '#50a121',
    emerald: '#19a363',
    teal: '#199ea3',
    indigo: '#816add',
    purple: '#be6add',
    magenta: '#e655c4',
    pink: '#de688b',
  };
  const mix = (h, target, t) => {
    const a = rgb(h);
    const b = rgb(target);
    const c = { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t };
    return (
      '#' +
      [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
    );
  };

  const existing = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) existing[v.name] = v;

  const setVal = (v, collection, hex) => {
    v.setValueForMode(collection.defaultModeId, rgb(hex));
  };
  const prim500 = {};
  const created = [];

  for (const [name, hex] of Object.entries(CATS)) {
    const steps = {
      /* 100 — a light tint for a row background or selected chip in LIGHT mode. */
      100: mix(hex, '#ffffff', 0.82),
      /* 500 — the swatch: donut arc, legend dot, category badge fill. */
      500: hex,
      /* 700 — text-safe. A 500 clears 3:1 behind a glyph but FAILS 4.5:1 as small
         text, so a coloured category NAME must use this step. Measured 5.93-7.27. */
      700: mix(hex, '#000000', 0.3),
      /* 900 — the dark-mode equivalent of 100. An 82% mix toward white is unusable
         on a near-black bg, so the tint has to be mixed toward the dark bg instead.
         Without this, dark mode has no category surface colour at all. */
      900: mix(hex, '#0a0a0b', 0.8),
    };
    for (const [step, value] of Object.entries(steps)) {
      const key = 'cat-' + name + '/' + step;
      let v = existing[key];
      if (!v) {
        v = figma.variables.createVariable(key, prim, 'COLOR');
        created.push(key);
      }
      setVal(v, prim, value);
      if (step === '500') prim500[name] = v;
      existing[key] = v;
    }
  }

  /* Semantic aliases, so a component binds `category/coral` and never a raw ramp.
     Both modes point at the SAME primitive: a category's identity must not change
     between light and dark — "Transport is teal" has to stay true, or the colour
     stops being a label. Legibility is handled by the tint/shade steps instead. */
  const semAliases = [];
  for (const [name, primVar] of Object.entries(prim500)) {
    for (const coll of [light, dark]) {
      const key = 'category/' + name;
      let v = existing[key + '@' + coll.id];
      let target = null;
      for (const cand of await figma.variables.getLocalVariablesAsync()) {
        if (cand.name === key && cand.variableCollectionId === coll.id) target = cand;
      }
      if (!target) {
        target = figma.variables.createVariable(key, coll, 'COLOR');
        semAliases.push(key + ' (' + coll.name + ')');
      }
      target.setValueForMode(coll.defaultModeId, {
        type: 'VARIABLE_ALIAS',
        id: primVar.id,
      });
    }
  }

  /* Verify, rather than trust. Same maths as the offline solver, run against what
     actually landed in the file. */
  const lum = (h) => {
    const c = [1, 3, 5]
      .map((i) => parseInt(h.substr(i, 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const cr = (a, b) => {
    const l1 = lum(a);
    const l2 = lum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const report = {};
  for (const [name, hex] of Object.entries(CATS)) {
    const shade = mix(hex, '#000000', 0.3);
    report[name] = {
      glyphOnSwatch: Math.round(cr(hex, '#ffffff') * 100) / 100,
      arcOnDark: Math.round(cr(hex, '#0a0a0b') * 100) / 100,
      nameAsText: Math.round(cr(shade, '#ffffff') * 100) / 100,
    };
  }
  const failures = Object.entries(report)
    .filter(([, r]) => r.glyphOnSwatch < 3 || r.arcOnDark < 1.6 || r.nameAsText < 4.5)
    .map(([n]) => n);

  return JSON.stringify({
    createdPrimitives: created.length,
    semanticAliases: semAliases.length,
    report,
    failures: failures.length ? failures : 'none',
  });
})();
