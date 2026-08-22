(async () => {
  /* Onboarding intro — 2 screens, skippable, per docs/Email-Capture-and-Onboarding.md §2.2.
     Both are built from REAL component instances; the only raw geometry is the
     "raw alert" slab on screen 1, which has no DS component because nothing else in
     the app renders an unparsed bank SMS.

     Screen 1 IS the signature element from TASTE.md — "a raw bank alert becoming a
     sorted transaction". It is shown as a literal before/after so the claim ("you
     never log a thing") is demonstrated rather than asserted.
     Screen 2 shows the coach's read, which is the other half of the product. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const TXNROW = await figma.getNodeByIdAsync('225:2541');
  const BUBBLE = await figma.getNodeByIdAsync('251:3765');
  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const AVATAR = await figma.getNodeByIdAsync('200:2388');
  const CARD = await figma.getNodeByIdAsync('203:2398');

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

  const propKey = (set, prefix) =>
    Object.keys(set.componentPropertyDefinitions).find((k) => k.startsWith(prefix));

  const screen = (name, x) => {
    const S = figma.createFrame();
    S.name = name;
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
    S.x = x;
    S.y = 0;
    return S;
  };
  const spacer = (parent, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };
  const grow = (parent) => {
    const r = figma.createFrame();
    r.name = 'Grow';
    r.resize(10, 10);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    r.layoutGrow = 1;
    return r;
  };
  const txt = (parent, chars, size, family, style, colorVar, lh, align) => {
    const t = figma.createText();
    t.fontName = { family, style };
    t.characters = chars;
    t.fontSize = size;
    if (lh) t.lineHeight = { value: lh, unit: 'PIXELS' };
    bind(t, colorVar);
    parent.appendChild(t);
    t.layoutSizingHorizontal = 'FILL';
    t.textAutoResize = 'HEIGHT';
    if (align) t.textAlignHorizontal = align;
    return t;
  };
  const row = (parent, name, opts = {}) => {
    const f = figma.createFrame();
    f.name = name;
    f.layoutMode = opts.col ? 'VERTICAL' : 'HORIZONTAL';
    f.itemSpacing = opts.gap || 0;
    f.counterAxisAlignItems = opts.items || 'MIN';
    f.primaryAxisAlignItems = opts.justify || 'MIN';
    f.fills = [];
    if (opts.p) {
      f.paddingTop = f.paddingBottom = f.paddingLeft = f.paddingRight = opts.p;
    }
    if (opts.px !== undefined) { f.paddingLeft = f.paddingRight = opts.px; }
    if (opts.py !== undefined) { f.paddingTop = f.paddingBottom = opts.py; }
    if (opts.rounded) f.cornerRadius = opts.rounded;
    if (opts.bg) bind(f, opts.bg);
    parent.appendChild(f);
    f.layoutSizingHorizontal = opts.hug ? 'HUG' : 'FILL';
    f.layoutSizingVertical = 'HUG';
    return f;
  };

  /* Pager dots: 2 intro screens, so 2 dots. The setup screens use a written
     "1 of 3" instead, because they are a sequence the user cannot skip and a
     count is more honest there than a dot. */
  const dots = (parent, active) => {
    const d = row(parent, 'PagerDots', { gap: 6, items: 'CENTER', hug: true });
    for (let i = 0; i < 2; i++) {
      const e = figma.createEllipse();
      e.resize(i === active ? 20 : 7, 7);
      if (i === active) e.cornerRadius = 4;
      bind(e, i === active ? 'text' : 'border-strong');
      d.appendChild(e);
    }
    return d;
  };

  const topBar = (S, active) => {
    const bar = row(S, 'TopRow', { items: 'CENTER', justify: 'SPACE_BETWEEN' });
    dots(bar, active);
    const skip = figma.createText();
    skip.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    skip.characters = 'Skip';
    skip.fontSize = 14;
    bind(skip, 'text-faint');
    bar.appendChild(skip);
    return bar;
  };

  const kBtnLabel = propKey(BUTTON, 'label');
  /* Style=Primary (blue), not Ink. Primary IS the designated primary-action style —
     the reference uses a blue Primary button as the forward action on every screen,
     coexisting with blue selection states. Ink is for chrome: the bottom-nav
     background, the user's own chat bubble, avatar/settings icon-circles. */
  const primaryV = BUTTON.children.find(
    (c) =>
      /Style=Primary/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
  );
  const cta = (S, label) => {
    const b = primaryV.createInstance();
    b.name = 'CTA';
    S.appendChild(b);
    b.setProperties({ [kBtnLabel]: label });
    b.layoutSizingHorizontal = 'FILL';
    return b;
  };

  /* ══════════════════ INTRO 1 — the capture becomes a record ══════════════════ */
  const S1 = screen('Onboarding / Intro 1 · You never log a thing', 1800);
  topBar(S1, 0);
  spacer(S1, 36);

  /* The stage. A raw alert slab, the coach's turn, then the sorted row — the
     three beats of the signature element, stacked so the eye reads top to bottom. */
  const stage = row(S1, 'Stage / capture→sorted', { col: true, gap: 0 });

  const raw = row(stage, 'RawAlert', { col: true, gap: 6, p: 16, rounded: 16, bg: 'surface-2' });
  const from = txt(raw, 'GTBank  ·  now', 11, 'Plus Jakarta Sans', 'SemiBold', 'text-faint');
  from.textCase = 'UPPER';
  from.letterSpacing = { value: 6, unit: 'PERCENT' };
  txt(
    raw,
    'Debit Alert: NGN4,200.00 UBER BV AMSTERDAM NL. Bal: NGN482,050',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    19,
  );

  /* The turn. A short connector with the coach mark on it — this is the moment the
     product does its work, so it gets the one blue accent on the screen. */
  const turn = row(stage, 'TheTurn', { items: 'CENTER', gap: 10, py: 14 });
  const line1 = figma.createRectangle();
  line1.resize(1, 18);
  bind(line1, 'border-strong');
  turn.appendChild(line1);
  const avIconV =
    AVATAR.children.find((c) => /Type=Icon/.test(c.name) && /Size=Small/.test(c.name)) ||
    AVATAR.defaultVariant;
  const mark = avIconV.createInstance();
  mark.name = 'CoachMark';
  turn.appendChild(mark);
  txt(turn, 'Spry read it', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent');

  /* The result: a REAL TxnRow, which is the same component Home and the thread use. */
  const rowV = TXNROW.children.find((c) => c.name === 'State=Default');
  const sorted = rowV.createInstance();
  sorted.name = 'SortedTxn';
  stage.appendChild(sorted);
  sorted.setProperties({
    [propKey(TXNROW, 'merchant')]: 'Uber',
    [propKey(TXNROW, 'date')]: 'Today, 2:30 PM',
    [propKey(TXNROW, 'showCategory')]: true,
  });
  sorted.layoutSizingHorizontal = 'FILL';

  grow(S1);
  txt(
    S1,
    'You never log a thing.',
    34,
    'Syne',
    'ExtraBold',
    'text',
    38,
  ).letterSpacing = { value: -3, unit: 'PERCENT' };
  spacer(S1, 10);
  txt(
    S1,
    'Forward an alert, snap a receipt, or just say it. Spry reads it and files it.',
    16,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    24,
  );
  spacer(S1, 28);
  cta(S1, 'Next');

  /* ══════════════════ INTRO 2 — the coach has a read ══════════════════ */
  const S2 = screen('Onboarding / Intro 2 · A coach, not a spreadsheet', 2250);
  topBar(S2, 1);
  spacer(S2, 36);

  const stage2 = row(S2, 'Stage / the coach speaks', { col: true, gap: 14 });

  const head2 = row(stage2, 'CoachHeader', { items: 'CENTER', gap: 10 });
  head2.appendChild(avIconV.createInstance());
  const meta2 = row(head2, 'Meta', { col: true, gap: 1, hug: true });
  txt(meta2, 'Spry', 14, 'Plus Jakarta Sans', 'SemiBold', 'text');
  txt(meta2, 'just now', 12, 'Plus Jakarta Sans', 'Regular', 'text-faint');

  const coachV = BUBBLE.children.find((c) => /Role=Coach/.test(c.name));
  const kBody = propKey(BUBBLE, 'body');
  const kCite = propKey(BUBBLE, 'hasCitation');
  const said = coachV.createInstance();
  said.name = 'Bubble / insight';
  stage2.appendChild(said);
  /* The citation is ON here — this is exactly what it exists for, and it is the
     difference between a coach that asserts and one that shows its working. */
  said.setProperties({
    [kBody]:
      'Transport took ₦31,400 this month — most of it small Uber trips. Same spend as last month, but you kept ₦42,300 more.',
    [kCite]: true,
  });
  said.layoutSizingHorizontal = 'FIXED';
  said.resize(310, said.height);
  said.layoutSizingVertical = 'HUG';

  const said2 = coachV.createInstance();
  said2.name = 'Bubble / next move';
  stage2.appendChild(said2);
  said2.setProperties({
    [kBody]: 'Want me to move ₦20,000 of that to your goal?',
    [kCite]: false,
  });
  said2.layoutSizingHorizontal = 'FIXED';
  said2.resize(250, said2.height);
  said2.layoutSizingVertical = 'HUG';

  grow(S2);
  txt(
    S2,
    'A coach, not a spreadsheet.',
    34,
    'Syne',
    'ExtraBold',
    'text',
    38,
  ).letterSpacing = { value: -3, unit: 'PERCENT' };
  spacer(S2, 10);
  txt(
    S2,
    'Spry notices what you kept, spots what is leaking, and tells you the next move.',
    16,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    24,
  );
  spacer(S2, 28);
  cta(S2, 'Set up Spry');

  return JSON.stringify({
    intro1: { id: S1.id, instances: S1.findAll((n) => n.type === 'INSTANCE').length },
    intro2: { id: S2.id, instances: S2.findAll((n) => n.type === 'INSTANCE').length },
  });
})();
