(async () => {
  /* The light/dark split in this file is TWO COLLECTIONS ("Semantic - Light", "Semantic -
     Dark"), each with a single mode — not one collection with two modes. So
     `setValueForMode` over `collection.modes` only ever writes the light value, and my
     `accent-text` landed in the light collection alone. A binding to a light-only variable
     does not switch with the theme, so dark mode would have shown nothing sensible.

     This is the same class of miss as the dark-token block that "landed" earlier and never
     did: the loop looked right and the structure was not what the loop assumed. Counting
     what actually exists is the only check that catches it — Light had 53 variables and Dark
     52, and that one-variable gap is the whole bug.

     Dark values, and why they differ rather than being copied:
       accent-text  #8fb0ff  — LIGHTER, not darker. On #141416 a darkened blue disappears;
                               the direction of a text-safe step depends on the surface it
                               sits on, which is exactly why `cat-*-text` also flips in dark.
       danger/fill  #d93036  — the SAME as light. White on it is 4.74:1 either way, because
                               the label is white in both themes, so the requirement does not
                               change with the background behind the button. */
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
  const colls = await figma.variables.getLocalVariableCollectionsAsync();
  const dark = colls.find((c) => c.name === 'Semantic - Dark');
  const light = colls.find((c) => c.name === 'Semantic - Light');
  if (!dark) return JSON.stringify(['no "Semantic - Dark" collection']);

  const all = await figma.variables.getLocalVariablesAsync();
  const inColl = (name, collId) => all.find((v) => v.name === name && v.variableCollectionId === collId);

  /* accent-text (dark) */
  let at = inColl('accent-text', dark.id);
  if (!at) {
    at = figma.variables.createVariable('accent-text', dark, 'COLOR');
    log.push('created accent-text in Semantic - Dark');
  } else {
    log.push('accent-text already in Semantic - Dark');
  }
  const AT_DARK = '#8fb0ff';
  for (const m of dark.modes) at.setValueForMode(m.modeId, hexToRgb(AT_DARK));

  /* Verify against the DARK elevated surface, read from the file rather than assumed. */
  const bgElevDark = inColl('bg-elevated', dark.id);
  let elevHex = '#141416';
  if (bgElevDark) {
    const raw = bgElevDark.valuesByMode[dark.modes[0].modeId];
    if (raw && 'r' in raw) {
      elevHex =
        '#' + [raw.r, raw.g, raw.b].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
    }
  }
  const r = ratio(lum(hexToRgb(AT_DARK)), lum(hexToRgb(elevHex)));
  log.push(`accent-text dark on bg-elevated(${elevHex}) = ${r.toFixed(2)}:1 ${r >= 4.5 ? 'OK' : 'FAILS'}`);

  /* danger/fill (dark) */
  const dfDark = inColl('danger/fill', dark.id);
  if (dfDark) {
    for (const m of dark.modes) dfDark.setValueForMode(m.modeId, hexToRgb('#d93036'));
    const rr = ratio(lum(hexToRgb('#d93036')), lum(hexToRgb('#ffffff')));
    log.push(`danger/fill dark -> #d93036, white on it = ${rr.toFixed(2)}:1`);
  } else {
    log.push('no danger/fill in Semantic - Dark');
  }

  /* Count both collections back. The gap is the bug; parity is the proof. */
  const after = await figma.variables.getLocalVariablesAsync();
  const nL = after.filter((v) => v.variableCollectionId === light.id).length;
  const nD = after.filter((v) => v.variableCollectionId === dark.id).length;
  log.push(`Light ${nL} vars / Dark ${nD} vars${nL === nD ? ' (parity)' : ' — STILL MISMATCHED'}`);
  if (nL !== nD) {
    const lNames = new Set(after.filter((v) => v.variableCollectionId === light.id).map((v) => v.name));
    const dNames = new Set(after.filter((v) => v.variableCollectionId === dark.id).map((v) => v.name));
    log.push('only in Light: ' + [...lNames].filter((n) => !dNames.has(n)).join(', '));
    log.push('only in Dark: ' + [...dNames].filter((n) => !lNames.has(n)).join(', '));
  }
  return JSON.stringify(log);
})();
