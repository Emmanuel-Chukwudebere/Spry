/* Shared helpers for the onboarding screen builders.

   NOT a module — figma-cli `eval` has no require/import, so each builder inlines
   this by having its own copy of `H()`. Kept here as the canonical version so a
   change lands in one place when the builders are next edited.

   Reason for splitting the builders at all: a ~10.7KB script passed to `eval -f`
   timed out where a 7.5KB one succeeded, so each screen is now its own file. */
const H = async () => {
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }
  const varByName = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) {
    if (!varByName[v.name]) varByName[v.name] = v;
  }
  const bind = (node, name, prop) => {
    const v = varByName[name];
    if (!v) return false;
    const key = prop === 'stroke' ? 'strokes' : 'fills';
    if (!(key in node)) return false;
    const arr = JSON.parse(JSON.stringify(node[key]));
    if (!arr.length) arr.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    arr[0] = figma.variables.setBoundVariableForPaint(arr[0], 'color', v);
    node[key] = arr;
    return true;
  };
  return { bind };
};
