(async () => {
  /* THE STATUS RAMPS FAIL AA ON THEIR OWN SURFACES.
     The states board surfaced it: the OfflineBanner and the Warning toast both put
     `warning-text` on `warning-surface` and measure 3.19:1. Checking the rest found the same
     shape — `danger-text` on `danger-surface` is 4.33:1.

     THE CAUSE IS THE SAME ONE AS `accent`: each `-text` step was tuned against WHITE, where it
     passes, and then used on its own tinted `-surface`, which is where it actually lives. A
     status message is never on plain white — the whole point of the pair is that the text sits
     on the tint. So the ramp was verified against a background it never meets.

     THE FIX: darken each `-text` toward black until it clears 4.5:1 on its OWN surface, in 2%
     steps, and stop at the first value that passes. Stepping rather than jumping keeps the hue
     recognisable — `danger-text` has to still read as red, not maroon — and taking the FIRST
     passing value means no ramp is darkened more than the requirement demands.

     Applied to BOTH semantic collections. They are separate collections with one mode each, so
     iterating one collection's modes only ever writes the light value — the trap that left
     `accent-text` missing from Dark until the variable counts were compared. */
  const hexToRgb = (h) => ({
    r: parseInt(h.slice(1, 3), 16) / 255,
    g: parseInt(h.slice(3, 5), 16) / 255,
    b: parseInt(h.slice(5, 7), 16) / 255,
  });
  const toHex = (c) =>
    '#' + [c.r, c.g, c.b].map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('');
  const lum = (c) => {
    const f = (x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  const resolve = async (v, depth = 0) => {
    if (!v || depth > 8) return null;
    const coll = await figma.variables.getVariableCollectionByIdAsync(v.variableCollectionId);
    const raw = v.valuesByMode[coll.modes[0].modeId];
    if (raw && raw.type === 'VARIABLE_ALIAS') {
      return resolve(await figma.variables.getVariableByIdAsync(raw.id), depth + 1);
    }
    return raw && 'r' in raw ? raw : null;
  };

  const log = [];
  const colls = await figma.variables.getLocalVariableCollectionsAsync();
  const all = await figma.variables.getLocalVariablesAsync();

  for (const cname of ['Semantic - Light', 'Semantic - Dark']) {
    const coll = colls.find((c) => c.name === cname);
    if (!coll) continue;
    const pick = (n) => all.find((v) => v.name === n && v.variableCollectionId === coll.id);

    for (const scale of ['success', 'warning', 'danger', 'info']) {
      /* The file uses BOTH naming shapes — `danger/text` (slash) on some and `danger-text`
         (hyphen) on others. Try both rather than assuming; a silent miss here would "fix"
         nothing and report success. */
      const textVar = pick(`${scale}-text`) || pick(`${scale}/text`);
      const surfVar = pick(`${scale}-surface`) || pick(`${scale}/surface`);
      if (!textVar || !surfVar) {
        log.push(`${cname} ${scale}: variables not found`);
        continue;
      }

      const surf = await resolve(surfVar);
      const start = await resolve(textVar);
      if (!surf || !start) {
        log.push(`${cname} ${scale}: could not resolve`);
        continue;
      }

      const before = ratio(lum(start), lum(surf));
      if (before >= 4.5) {
        log.push(`${cname} ${scale}: ${before.toFixed(2)}:1 already OK`);
        continue;
      }

      /* Walk toward black. In dark mode walk toward WHITE instead: the surface is dark, so
         darkening the text is the wrong direction and would make it vanish — the same flip that
         `accent-text` and every `cat-*-text` needed. Direction is decided by the surface's own
         luminance rather than by the collection's name, so a retheme cannot invert it. */
      const towardWhite = lum(surf) < 0.35;
      let best = null;
      for (let step = 1; step <= 45; step++) {
        const t = step * 0.02;
        const c = towardWhite
          ? { r: start.r + (1 - start.r) * t, g: start.g + (1 - start.g) * t, b: start.b + (1 - start.b) * t }
          : { r: start.r * (1 - t), g: start.g * (1 - t), b: start.b * (1 - t) };
        if (ratio(lum(c), lum(surf)) >= 4.5) {
          best = c;
          break;
        }
      }
      if (!best) {
        log.push(`${cname} ${scale}: NO value cleared 4.5 within range — left unchanged`);
        continue;
      }

      for (const m of coll.modes) textVar.setValueForMode(m.modeId, best);
      log.push(
        `${cname} ${scale}: ${toHex(start)} -> ${toHex(best)} on ${toHex(surf)} · ${before.toFixed(2)} -> ${ratio(lum(best), lum(surf)).toFixed(2)}:1`,
      );
    }
  }

  return JSON.stringify(log, null, 1);
})();
