(async () => {
  /* `₦0` RENDERED AS OVERLAPPING GLYPHS — and it is a FONT defect, not tracking.

     Measured at 36px, letter-spacing 0, on a detached node:

       Syne ExtraBold     ₦ advance 21px · 0 advance 39px · "₦0" 59px
       Plus Jakarta Bold  ₦ advance 28px · 0 advance 26px · "₦0" 54px

     Syne gives the naira sign a 21px advance while its two crossbars DRAW wider
     than that, so the ink spills into whatever follows. Plus Jakarta Sans sizes the
     same glyph at 28px and has no collision. So the sign is simply broken in Syne
     at this weight.

     Tracking cannot fix it: stepping letter-spacing 0 → 6% moved the total width
     from 59px to 62px, about 1px per step — nowhere near the ~8px needed. My earlier
     "-3% tracking was too tight" diagnosis was wrong; slackening it changed nothing
     visible because the advance width, not the tracking, is what is short.

     THE FIX: split the currency symbol off into its own text node in Plus Jakarta
     Sans and keep the FIGURE in Syne. That is also the more honest typographic
     answer — the symbol is a unit, the digits are the data, and they do not need to
     share a face. Syne stays where it earns its place: on the number itself.

     WHY THE POPULATED SCREEN LOOKED FINE: `₦482,050` puts a 4 after the sign, and a
     4's left sidebearing happens to absorb the spill. A 0 is round and starts its
     ink immediately, so the collision only shows on the empty state. That is why the
     gate never caught it — no rule was broken, and the populated frame it was tuned
     against genuinely rendered correctly. Only a zoomed render of the actual glyph
     pair revealed it. */
  await figma.loadFontAsync({ family: 'Syne', style: 'ExtraBold' });
  for (const s of ['Bold', 'SemiBold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, token) => {
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', V[token]);
    n.fills = a;
  };

  const S = await figma.getNodeByIdAsync('445:11606');
  const zeroRow = S.findOne((n) => n.name === 'ZeroState');
  const old = zeroRow.findOne((n) => n.type === 'TEXT' && n.characters === '₦0');
  if (!old) return JSON.stringify({ error: 'zero text not found' });

  /* A horizontal pair: symbol then figure, baseline-aligned. */
  const pair = figma.createFrame();
  pair.name = 'ZeroFigure';
  pair.layoutMode = 'HORIZONTAL';
  pair.itemSpacing = 2;
  pair.counterAxisAlignItems = 'BASELINE';
  pair.fills = [];
  zeroRow.insertChild(zeroRow.children.indexOf(old), pair);
  pair.layoutSizingHorizontal = 'HUG';
  pair.layoutSizingVertical = 'HUG';

  const sym = figma.createText();
  sym.name = 'Currency';
  sym.fontName = { family: 'Plus Jakarta Sans', style: 'Bold' };
  sym.characters = '₦';
  sym.fontSize = 30;
  sym.lineHeight = { value: 42, unit: 'PIXELS' };
  bind(sym, 'text');
  pair.appendChild(sym);
  sym.textAutoResize = 'WIDTH_AND_HEIGHT';

  const fig = figma.createText();
  fig.name = 'Figure';
  fig.fontName = { family: 'Syne', style: 'ExtraBold' };
  fig.characters = '0';
  fig.fontSize = 36;
  fig.lineHeight = { value: 42, unit: 'PIXELS' };
  fig.letterSpacing = { value: -1, unit: 'PERCENT' };
  bind(fig, 'text');
  pair.appendChild(fig);
  fig.textAutoResize = 'WIDTH_AND_HEIGHT';

  old.remove();

  S.resize(390, 844);
  const nav = S.children.find((c) => /BottomNav/.test(c.name));
  if (nav) nav.y = 844 - nav.height;

  return JSON.stringify({
    pairW: Math.round(pair.width),
    pairH: Math.round(pair.height),
    symW: Math.round(sym.width),
    figW: Math.round(fig.width),
    frameH: S.height,
  });
})();
