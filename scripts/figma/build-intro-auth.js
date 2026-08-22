(async () => {
  /* Intro + auth as ONE screen, per the user's reference and confirmation.
     See .claude/design/TASTE.md → "Intro is ONE screen with auth on it".

     Anatomy, top to bottom:
       Art / placeholder   the user supplies this; a named empty frame marks the region
       PagerDots           the ART rotates 2-3 panels; the auth buttons do NOT
       headline            short, Syne, low on the screen
       body                two lines maximum
       CTA pill            one filled button
       link + chevron      the secondary route, never a second pill

     Everything below the art sits in the bottom third, in thumb reach — the pattern
     the user called out ("I like the lower modal which is very reachable").

     NO GRADIENT. The user is supplying the art, so inventing one would only be
     deleted, and a gradient cannot be variable-bound anyway. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const BUTTON = await figma.getNodeByIdAsync('135:828');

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
  const bk = (p) => Object.keys(BUTTON.componentPropertyDefinitions).find((k) => k.startsWith(p));

  const S = figma.createFrame();
  S.name = 'Onboarding / 1 · Intro + auth';
  S.resize(390, 844);
  S.layoutMode = 'VERTICAL';
  S.primaryAxisSizingMode = 'FIXED';
  S.counterAxisSizingMode = 'FIXED';
  S.itemSpacing = 0;
  S.clipsContent = true;
  bind(S, 'bg');
  page.appendChild(S);
  S.x = 0;
  S.y = 0;

  const sp = (parent, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };
  const t = (parent, chars, size, fam, style, col, lh, ls, align) => {
    const n = figma.createText();
    n.fontName = { family: fam, style };
    n.characters = chars;
    n.fontSize = size;
    n.lineHeight = { value: lh, unit: 'PIXELS' };
    if (ls) n.letterSpacing = { value: ls, unit: 'PERCENT' };
    bind(n, col);
    parent.appendChild(n);
    n.layoutSizingHorizontal = 'FILL';
    n.textAutoResize = 'HEIGHT';
    if (align) n.textAlignHorizontal = align;
    return n;
  };

  /* ── The art region. A NAMED PLACEHOLDER, not a guess at the artwork.
        Dashed stroke + a centred label so it is unmistakably a slot to fill rather
        than something I designed and left grey. Sized to the reference's proportion:
        art takes the top ~58%, content the bottom third. ── */
  const art = figma.createFrame();
  art.name = 'Art / placeholder — supplied by user';
  art.resize(390, 470);
  art.layoutMode = 'VERTICAL';
  art.primaryAxisAlignItems = 'CENTER';
  art.counterAxisAlignItems = 'CENTER';
  art.itemSpacing = 6;
  bind(art, 'surface-2');
  art.strokes = [];
  bind(art, 'border-strong', true);
  art.strokeWeight = 1;
  art.dashPattern = [6, 6];
  S.appendChild(art);
  art.layoutSizingHorizontal = 'FILL';

  const al = t(art, 'ART', 11, 'Plus Jakarta Sans', 'SemiBold', 'text-faint', 14, 8, 'CENTER');
  al.textCase = 'UPPER';
  al.layoutSizingHorizontal = 'HUG';
  const al2 = t(
    art,
    '390 × 470 · rotates 2–3 panels',
    12,
    'Plus Jakarta Sans',
    'Regular',
    'text-faint',
    16,
    0,
    'CENTER',
  );
  al2.layoutSizingHorizontal = 'HUG';

  /* ── Content block: bottom third, in thumb reach ── */
  const body = figma.createFrame();
  body.name = 'Content';
  body.layoutMode = 'VERTICAL';
  body.itemSpacing = 0;
  body.paddingLeft = 20;
  body.paddingRight = 20;
  body.paddingTop = 20;
  body.paddingBottom = 28;
  body.fills = [];
  S.appendChild(body);
  body.layoutSizingHorizontal = 'FILL';
  body.layoutGrow = 1;

  /* Pager dots — the ART rotates, the buttons below do not. Left-aligned per
     Onboarding 2's dots-left convention, which is tighter than a centred pager. */
  const dots = figma.createFrame();
  dots.name = 'PagerDots';
  dots.layoutMode = 'HORIZONTAL';
  dots.itemSpacing = 6;
  dots.counterAxisAlignItems = 'CENTER';
  dots.fills = [];
  body.appendChild(dots);
  dots.layoutSizingHorizontal = 'HUG';
  dots.layoutSizingVertical = 'HUG';
  for (let i = 0; i < 3; i++) {
    const d = figma.createEllipse();
    d.resize(i === 0 ? 18 : 6, 6);
    if (i === 0) d.cornerRadius = 3;
    bind(d, i === 0 ? 'text' : 'border-strong');
    dots.appendChild(d);
  }

  sp(body, 18);
  t(S === null ? body : body, 'Your money,\nfinally making sense.', 30, 'Syne', 'ExtraBold', 'text', 34, -3);
  sp(body, 8);
  t(
    body,
    'Forward an alert, snap a receipt, or just say it. Spry sorts it and tells you what it means.',
    15,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    22,
  );

  /* Grow pushes the actions to the bottom edge of the content block. */
  const g = sp(body, 10);
  g.name = 'Grow';
  g.layoutGrow = 1;

  /* ONE filled pill. Ink for the provider button — the blue Primary is Spry's own
     action, and a provider is not Spry. */
  const gv = BUTTON.children.find(
    (c) =>
      /Style=Ink/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
  );
  const gbtn = gv.createInstance();
  gbtn.name = 'CTA / Google';
  body.appendChild(gbtn);
  gbtn.setProperties({ [bk('label')]: 'Continue with Google' });
  gbtn.layoutSizingHorizontal = 'FILL';

  sp(body, 14);

  /* The secondary route as a LINK with a chevron, matching the reference's
     "Sign up ›" — never a second pill competing with the first. */
  const linkRow = figma.createFrame();
  linkRow.name = 'Link / Continue with email';
  linkRow.layoutMode = 'HORIZONTAL';
  linkRow.itemSpacing = 4;
  linkRow.counterAxisAlignItems = 'CENTER';
  linkRow.primaryAxisAlignItems = 'CENTER';
  linkRow.paddingTop = 8;
  linkRow.paddingBottom = 8;
  linkRow.fills = [];
  body.appendChild(linkRow);
  linkRow.layoutSizingHorizontal = 'FILL';
  linkRow.layoutSizingVertical = 'HUG';

  const lt = t(linkRow, 'Continue with email', 15, 'Plus Jakarta Sans', 'SemiBold', 'text', 20);
  lt.layoutSizingHorizontal = 'HUG';

  const chev = await figma.getNodeByIdAsync('38:26285'); /* twotone/arrow-right */
  const ci = chev.createInstance();
  ci.resize(16, 16);
  for (const n of [ci, ...ci.findAll(() => true)]) {
    if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
    if (n.fills[0].type !== 'SOLID') continue;
    const f = JSON.parse(JSON.stringify(n.fills));
    f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V['text']);
    n.fills = f;
  }
  linkRow.appendChild(ci);

  return JSON.stringify({
    id: S.id,
    artH: Math.round(art.height),
    contentH: Math.round(body.height),
    instances: S.findAll((n) => n.type === 'INSTANCE').length,
  });
})();
