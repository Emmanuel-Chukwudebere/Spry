/**
 * scripts/dump-tokens.js — Figma → design-token dump.
 *
 * Run against the live Figma file with the figma-ds-cli:
 *
 *     figma-cli eval -f scripts/dump-tokens.js > tokens.json
 *
 * Emits every local variable in every collection with its ALIAS CHAIN RESOLVED
 * to a concrete value, plus all local text styles. The built-in
 * `figma-cli export css` cannot do this — semantic variables in this file are
 * aliases onto the `Primitives` ramp, and the exporter emits `#NaNNaNNaN` for
 * them, and flattens the Light and Dark collections into one block (same
 * variable names → later wins). Hence this script.
 *
 * The output feeds the token block at the top of `app/globals.css`. Anything
 * that block declares must come from here — never hand-picked hex.
 */
(async () => {
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const vars = await figma.variables.getLocalVariablesAsync();
  const byId = {};
  for (const v of vars) byId[v.id] = v;

  const toHex = (c) => {
    const h = (n) => Math.round(n * 255).toString(16).padStart(2, '0');
    const base = '#' + h(c.r) + h(c.g) + h(c.b);
    // Only append the alpha byte when the paint is actually translucent.
    if (c.a !== undefined && c.a < 0.999) return base + h(c.a);
    return base;
  };

  /** Follow a VARIABLE_ALIAS chain down to a concrete value. */
  const resolve = (v, modeId, depth) => {
    if (depth > 10) return null;
    let val = v.valuesByMode[modeId];
    if (val === undefined) {
      const c = cols.find((c) => c.id === v.variableCollectionId);
      val = v.valuesByMode[c.defaultModeId];
    }
    if (val && val.type === 'VARIABLE_ALIAS') {
      const target = byId[val.id];
      if (!target) return null;
      const tc = cols.find((c) => c.id === target.variableCollectionId);
      return resolve(target, tc.defaultModeId, depth + 1);
    }
    return val;
  };

  const out = {};
  for (const c of cols) {
    const entry = { name: c.name, modes: c.modes.map((m) => m.name), vars: {} };
    for (const v of vars.filter((v) => v.variableCollectionId === c.id)) {
      const perMode = {};
      for (const m of c.modes) {
        const r = resolve(v, m.modeId, 0);
        if (r === null || r === undefined) {
          perMode[m.name] = null;
          continue;
        }
        perMode[m.name] =
          typeof r === 'object' && r.r !== undefined ? toHex(r) : r;
      }
      entry.vars[v.name] = { type: v.resolvedType, values: perMode };
    }
    out[c.name] = entry;
  }

  const styles = await figma.getLocalTextStylesAsync();
  const textStyles = styles.map((s) => ({
    name: s.name,
    family: s.fontName.family,
    style: s.fontName.style,
    size: s.fontSize,
    lineHeight: s.lineHeight,
    letterSpacing: s.letterSpacing,
    case: s.textCase,
    decoration: s.textDecoration,
  }));

  return { collections: out, textStyles };
})();
