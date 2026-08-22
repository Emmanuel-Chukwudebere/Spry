(async () => {
  /* Onboarding Intro 1 — "You never log a thing." (docs §2.2)

     This screen IS the signature element from TASTE.md: "a raw bank alert becoming
     a sorted transaction". Shown as a literal before → turn → after so the claim is
     demonstrated rather than asserted.

     Composed from real component instances (TxnRow, Avatar, Button). The only raw
     geometry is the unparsed-SMS slab: nothing in the DS renders a raw bank alert,
     because nowhere else in the app does. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const TXNROW = await figma.getNodeByIdAsync('225:2541');
  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const AVATAR = await figma.getNodeByIdAsync('200:2388');

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name, isStroke) => {
    const v = V[name];
    if (!v) return;
    const k = isStroke ? 'strokes' : 'fills';
    if (!(k in n)) return;
    const a = JSON.parse(JSON.stringify(n[k]));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n[k] = a;
  };
  const pk = (set, p) =>
    Object.keys(set.componentPropertyDefinitions).find((k) => k.startsWith(p));

  const S = figma.createFrame();
  S.name = 'Onboarding / Intro 1 · You never log a thing';
  S.resize(390, 844);
  S.layoutMode = 'VERTICAL';
  S.primaryAxisSizingMode = 'FIXED';
  S.counterAxisSizingMode = 'FIXED';
  S.paddingLeft = 20;
  S.paddingRight = 20;
  S.paddingTop = 60;
  S.paddingBottom = 24;
  S.itemSpacing = 0;
  S.clipsContent = true;
  bind(S, 'bg');
  page.appendChild(S);
  S.x = 1800;
  S.y = 0;

  const sp = (parent, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
  };
  const box = (parent, name, o) => {
    o = o || {};
    const f = figma.createFrame();
    f.name = name;
    f.layoutMode = o.col ? 'VERTICAL' : 'HORIZONTAL';
    f.itemSpacing = o.gap || 0;
    f.counterAxisAlignItems = o.items || 'MIN';
    f.primaryAxisAlignItems = o.justify || 'MIN';
    f.fills = [];
    if (o.p) f.paddingTop = f.paddingBottom = f.paddingLeft = f.paddingRight = o.p;
    if (o.py !== undefined) { f.paddingTop = o.py; f.paddingBottom = o.py; }
    if (o.rounded) f.cornerRadius = o.rounded;
    if (o.bg) bind(f, o.bg);
    parent.appendChild(f);
    f.layoutSizingHorizontal = o.hug ? 'HUG' : 'FILL';
    f.layoutSizingVertical = 'HUG';
    return f;
  };
  const t = (parent, chars, size, fam, style, col, lh, ls) => {
    const n = figma.createText();
    n.fontName = { family: fam, style };
    n.characters = chars;
    n.fontSize = size;
    if (lh) n.lineHeight = { value: lh, unit: 'PIXELS' };
    if (ls) n.letterSpacing = { value: ls, unit: 'PERCENT' };
    bind(n, col);
    parent.appendChild(n);
    n.layoutSizingHorizontal = 'FILL';
    n.textAutoResize = 'HEIGHT';
    return n;
  };

  /* --- pager + skip. Two dots because the intro is 2 screens; the setup screens
         use a written "1 of 3" instead, which is more honest for a sequence the
         user cannot skip. --- */
  const bar = box(S, 'TopRow', { items: 'CENTER', justify: 'SPACE_BETWEEN' });
  const dd = box(bar, 'PagerDots', { gap: 6, items: 'CENTER', hug: true });
  for (let i = 0; i < 2; i++) {
    const e = figma.createEllipse();
    e.resize(i === 0 ? 20 : 7, 7);
    if (i === 0) e.cornerRadius = 4;
    bind(e, i === 0 ? 'text' : 'border-strong');
    dd.appendChild(e);
  }
  const skip = figma.createText();
  skip.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
  skip.characters = 'Skip';
  skip.fontSize = 14;
  bind(skip, 'text-faint');
  bar.appendChild(skip);

  sp(S, 40);

  /* --- beat 1: the raw alert, as it actually arrives --- */
  const stage = box(S, 'Stage / capture→sorted', { col: true, gap: 0 });
  const raw = box(stage, 'RawAlert', { col: true, gap: 6, p: 16, rounded: 16, bg: 'surface-2' });
  const from = t(raw, 'GTBank · now', 11, 'Plus Jakarta Sans', 'SemiBold', 'text-faint', 0, 6);
  from.textCase = 'UPPER';
  t(
    raw,
    'Debit Alert: NGN4,200.00 UBER BV AMSTERDAM NL. Bal: NGN482,050',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    19,
  );

  /* --- beat 2: the turn. The one moment the product does its work, so this is
         where the blue accent goes. --- */
  const turn = box(stage, 'TheTurn', { items: 'CENTER', gap: 10, py: 14 });
  const ln = figma.createRectangle();
  ln.resize(1, 18);
  bind(ln, 'border-strong');
  turn.appendChild(ln);
  const avV =
    AVATAR.children.find((c) => /Type=Icon/.test(c.name) && /Size=Small/.test(c.name)) ||
    AVATAR.defaultVariant;
  const mark = avV.createInstance();
  mark.name = 'CoachMark';
  turn.appendChild(mark);
  const lbl = t(turn, 'Spry read it', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent');
  lbl.layoutSizingHorizontal = 'HUG';

  /* --- beat 3: the result, as the SAME TxnRow that Home and the thread use --- */
  const sorted = TXNROW.children.find((c) => c.name === 'State=Default').createInstance();
  sorted.name = 'SortedTxn';
  stage.appendChild(sorted);
  sorted.setProperties({
    [pk(TXNROW, 'merchant')]: 'Uber',
    [pk(TXNROW, 'date')]: 'Today, 2:30 PM',
    [pk(TXNROW, 'showCategory')]: true,
  });
  sorted.layoutSizingHorizontal = 'FILL';

  const grow = figma.createFrame();
  grow.name = 'Grow';
  grow.resize(10, 10);
  grow.fills = [];
  S.appendChild(grow);
  grow.layoutSizingHorizontal = 'FILL';
  grow.layoutGrow = 1;

  t(S, 'You never log a thing.', 34, 'Syne', 'ExtraBold', 'text', 38, -3);
  sp(S, 10);
  t(
    S,
    'Forward an alert, snap a receipt, or just say it. Spry reads it and files it.',
    16,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    24,
  );
  sp(S, 28);

  /* Style=Primary (blue) — the designated primary action. Ink is chrome only. */
  const cta = BUTTON.children
    .find(
      (c) =>
        /Style=Primary/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
    )
    .createInstance();
  cta.name = 'CTA';
  S.appendChild(cta);
  cta.setProperties({ [pk(BUTTON, 'label')]: 'Next' });
  cta.layoutSizingHorizontal = 'FILL';

  return JSON.stringify({ id: S.id, instances: S.findAll((n) => n.type === 'INSTANCE').length });
})();
