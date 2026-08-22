(async () => {
  /* Two defects the RENDER caught that the gate could not.

     1. THE GHOST CTA LABELS ARE INVISIBLE. Both read #f7f7f8 — `surface-2`,
        near-white — on a white `bg`. Contrast is about 1.04:1, so the buttons look
        like empty outlines.

        Cause: setting the Button's `label` TEXT property through the API replaces
        the run, and the replacement takes the paint of whichever variant the
        property system last resolved — here the Primary variant's `on-accent`
        white. This is the same trap as the font reset (writing a TEXT property
        loses the component's binding), one step further: it loses the FILL too. My
        `refont` helper repaired fontName and lineHeight but not the paint, which is
        why every screen that sets a Button label needs the fill re-asserted as
        well.

        The gate could not see this: the fill was a valid SOLID paint, and the gate
        only checks whether a paint is BOUND, not whether the bound colour is
        legible against its parent. Contrast is a render-time question.

     2. `₦0` RENDERS AS OVERLAPPING GLYPHS. At 40px with -3% tracking the naira
        sign's crossbars collide with the 0. -3% was tuned for the long
        `₦482,050` on the populated screen, where the tightening reads as
        confident; on a two-character string there is nothing to tighten and the
        glyphs simply overlap. Tracking is size-AND-length specific — a single value
        is wrong somewhere (apple-design §15).

        Fixed at -1% for the short string. Also drops from 40px to 36px: a large ₦0
        shouts about the absence of data, and the empty state's job is to invite the
        first capture, not to dramatise the void. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bindText = (t, token) => {
    const a = JSON.parse(JSON.stringify(t.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', V[token]);
    t.fills = a;
  };

  const S = await figma.getNodeByIdAsync('445:11606');
  const log = [];

  /* 1. Ghost labels take `text`, the same token as the icon beside them — a label
        and its icon in different colours read as two unrelated elements. */
  for (const cta of S.findAll((n) => n.type === 'INSTANCE' && /^CTA \//.test(n.name))) {
    for (const t of cta.findAll((n) => n.type === 'TEXT')) {
      bindText(t, 'text');
      if (t.fontName.family === 'Inter') {
        t.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
      }
      if (t.lineHeight.unit === 'AUTO') t.lineHeight = { value: 20, unit: 'PIXELS' };
    }
    /* One CTA measured 64px tall against the other's 44 — the taller one wrapped
       its label. Both are the same control doing the same job, so an uneven pair
       reads as a mistake rather than a hierarchy. */
    cta.layoutSizingVertical = 'HUG';
    log.push(cta.name + ': label bound to text, h' + Math.round(cta.height));
  }

  /* 2. The zero figure. */
  const zero = S.findOne((n) => n.type === 'TEXT' && n.characters === '₦0');
  if (zero) {
    zero.fontSize = 36;
    zero.lineHeight = { value: 42, unit: 'PIXELS' };
    zero.letterSpacing = { value: -1, unit: 'PERCENT' };
    log.push('zero: 36px / -1% tracking');
  }

  /* Re-assert the frame height: any text reflow can grow an auto-layout frame. */
  S.resize(390, 844);
  const nav = S.children.find((c) => /BottomNav/.test(c.name));
  if (nav) nav.y = 844 - nav.height;
  let flow = S.paddingTop + S.paddingBottom;
  for (const c of S.children) if (c.layoutPositioning !== 'ABSOLUTE') flow += c.height;
  log.push('flow ' + Math.round(flow) + '/844');

  return JSON.stringify(log);
})();
