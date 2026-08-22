(async () => {
  /* Three SYSTEMIC contrast failures, found by the new contrast check in gate-screen.js and
     confirmed by resolving the tokens and computing the ratios rather than eyeballing.

       accent          on bg-elevated / surface-2  4.21:1   FAILS  (active nav label, ghost links)
       text-faint      on surface-3                4.24:1   FAILS  (inactive segment labels)
       danger/on-fill  on danger/fill              3.91:1   FAILS  (every filled destructive label)
       accent          on bg (white)               4.50:1   passes by EXACTLY nothing

     That last row is the tell: `accent` was chosen against white and lands precisely on the
     AA line, so the moment the same colour sits on `bg-elevated` — which is most cards, the
     nav pill, and every sheet — it drops under. A token tuned to the boundary has no margin
     for the surface it will actually be used on.

     ── FIX 1: an `accent-text` ramp step ──
     Exactly the move already made for categories, where a swatch clears 3:1 as a GLYPH and
     fails 4.5:1 as TEXT, so `--cat-*-text` exists. `accent` has the same split personality:
     fine as a fill, marginal as text. Measured: #1f57e6 on bg-elevated = 5.50:1, comfortable.

     Not simply reusing `accent-hover` (which happens to be that value): a hover token means
     "the pointer is over this", and borrowing it for resting text would make every link look
     hovered and would break the moment hover is retuned.

     ── FIX 2: inactive segment labels use `text-muted`, not `text-faint` ──
     `text-faint` is correct on `bg` (5.29:1) and fails on `surface-3` (4.24:1) — the darker
     track the SegmentedControl actually uses. `text-muted` there is 7.62:1, and the
     active/inactive hierarchy survives because active is `text` (18.5:1) on a white pill:
     ink-on-white against grey-on-grey is still an obvious difference.

     ── FIX 3: darken `danger/fill` ──
     White on #e5484d is 3.91:1. For white to clear 4.5 the fill's relative luminance has to
     drop to <= 0.1833 (from 0.2183). One value changes; `danger/text`, `danger/surface` and
     `danger/border` are left alone so the quiet destructive treatment is undisturbed.

     Note `danger/text` on `danger/surface` measures 4.33:1 and also fails — but that is a
     RAMP derivation problem, not a single value, so it is raised as its own task rather than
     nudged here. */
  const hexToRgb = (h) => ({
    r: parseInt(h.slice(1, 3), 16) / 255,
    g: parseInt(h.slice(3, 5), 16) / 255,
    b: parseInt(h.slice(5, 7), 16) / 255,
  });
  const lum = (c) => {
    const f = (x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  const log = [];
  const all = await figma.variables.getLocalVariablesAsync();
  const byName = {};
  for (const v of all) if (!byName[v.name]) byName[v.name] = v;

  /* ── FIX 1: create `accent-text` in the same collection and mode structure as `accent`, so
     it participates in the light/dark switch instead of being a one-mode orphan. ── */
  const accent = byName['accent'];
  if (!accent) return JSON.stringify(['no `accent` variable — aborting']);
  const coll = await figma.variables.getVariableCollectionByIdAsync(accent.variableCollectionId);
  log.push(`collection "${coll.name}" modes: ${coll.modes.map((m) => m.name).join(', ')}`);

  let accentText = byName['accent-text'];
  if (!accentText) {
    accentText = figma.variables.createVariable('accent-text', coll, 'COLOR');
    log.push('created accent-text');
  } else {
    log.push('accent-text already existed');
  }
  /* Light: darker blue for legibility on light surfaces. Dark: LIGHTER, because on a #0a0a0b
     background the same darkening would make the link vanish — the identical reasoning that
     put a dark-mode step on every `cat-*-text`. */
  const LIGHT = '#1f57e6';
  const DARK = '#8fb0ff';
  for (const m of coll.modes) {
    const isDark = /dark/i.test(m.name);
    accentText.setValueForMode(m.modeId, hexToRgb(isDark ? DARK : LIGHT));
  }
  {
    const onElev = ratio(lum(hexToRgb(LIGHT)), lum(hexToRgb('#f7f7f8')));
    const onDarkElev = ratio(lum(hexToRgb(DARK)), lum(hexToRgb('#141416')));
    log.push(`accent-text light on bg-elevated ${onElev.toFixed(2)}:1 · dark on #141416 ${onDarkElev.toFixed(2)}:1`);
    if (onElev < 4.5 || onDarkElev < 4.5) log.push('WARNING: accent-text still under 4.5 somewhere');
  }

  /* ── FIX 3: darken danger/fill until white clears 4.5, and PROVE it before writing. ── */
  const dfill = byName['danger/fill'];
  if (dfill) {
    const CANDIDATES = ['#d93036', '#d1272d', '#c81f26'];
    let chosen = null;
    for (const c of CANDIDATES) {
      const r = ratio(lum(hexToRgb(c)), lum(hexToRgb('#ffffff')));
      log.push(`  danger/fill candidate ${c}: white on it = ${r.toFixed(2)}:1`);
      if (r >= 4.5) {
        chosen = c;
        break;
      }
    }
    if (chosen) {
      const dcoll = await figma.variables.getVariableCollectionByIdAsync(dfill.variableCollectionId);
      for (const m of dcoll.modes) dfill.setValueForMode(m.modeId, hexToRgb(chosen));
      log.push(`danger/fill -> ${chosen}`);
    } else {
      log.push('no danger/fill candidate cleared 4.5 — left unchanged');
    }
  }

  /* ── Rebind the affected TEXT nodes across every screen. ── */
  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  await page.loadAsync();

  const rebind = (n, v) => {
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) return false;
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
    return true;
  };

  let accentFixed = 0;
  let faintFixed = 0;
  for (const S of page.children) {
    if (S.type !== 'FRAME') continue;
    for (const t of S.findAll((n) => n.type === 'TEXT')) {
      const id = t.boundVariables?.fills?.[0]?.id;
      if (!id) continue;
      const v = await figma.variables.getVariableByIdAsync(id);
      if (!v) continue;

      /* Only rebind where the node actually SITS on an elevated surface — `accent` on plain
         white still passes, and rebinding it would darken links for no reason. */
      let bg = null;
      let cur = t.parent;
      while (cur && cur.id !== S.id) {
        if ('fills' in cur && Array.isArray(cur.fills) && cur.fills.length && cur.fills[0].visible !== false) {
          const bid = cur.boundVariables?.fills?.[0]?.id;
          bg = bid ? (await figma.variables.getVariableByIdAsync(bid))?.name : null;
          break;
        }
        cur = cur.parent;
      }

      if (v.name === 'accent' && /bg-elevated|surface-2|surface-3/.test(bg || '')) {
        if (rebind(t, accentText)) accentFixed++;
      } else if (v.name === 'text-faint' && /surface-3/.test(bg || '')) {
        if (rebind(t, byName['text-muted'])) faintFixed++;
      }
    }
  }
  log.push(`rebound: ${accentFixed} accent -> accent-text, ${faintFixed} text-faint -> text-muted`);

  return JSON.stringify(log);
})();
