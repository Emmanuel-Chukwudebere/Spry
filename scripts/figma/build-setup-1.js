(async () => {
  /* Setup 1 — "How money reaches you". Composed from REAL DS components (Chip,
     Button, TopBar-free step bar), per the user: "you can use our components and add
     animation for the setup screen when used there."

     STRUCTURE, from the 25s wallet-setup recording:
       · a segmented STEP BAR at the very top of the screen, outside the content —
         four dashes, current one filled. It survives every step, which is what makes
         the set feel finite rather than endless.
       · the three setup steps listed as a STACK the whole time: the current one
         expanded, the others collapsed to a single line with a glyph. You always see
         where you are.
     Progress changes TINT DEPTH, never hue — Spry has one accent, and rotating hues
     (as the reference does: cyan → orange → violet) would break the palette.

     ── MOTION SPEC (Figma cannot express it; this is the contract for `ship`) ──
     Tokens from app/globals.css. Nothing here is invented.

     1. STEP ADVANCE — the collapsed row expanding.
        height + opacity, 300ms (--duration-slow), --motion-ease-in-out.
        Height because the row genuinely changes size; a cross-fade would make the
        list jump. The outgoing row collapses on the SAME curve so the pair reads as
        one exchange rather than two animations.

     2. CHIP SELECT — the tap.
        transform: scale(0.97) on pointer-DOWN, 100ms (--duration-press), ease-out;
        fill and border cross-fade 160ms (--duration-fast).
        Feedback on down, not release: waiting for touch-up feels dead (apple-design
        §1). Colour is separate from scale so the press reads instantly while the
        state change settles behind it.

     3. THE COUNT — "2 selected" appearing.
        opacity + translateY(4px→0), 160ms ease-out. It only exists once something is
        selected, so it ENTERS; entering elements use ease-out.

     4. CONTINUE ENABLING — disabled → enabled.
        background-color 200ms (--duration-base) ease. No scale, no bounce: the button
        did not move, it became available. A bounce here would claim a celebration
        that has not happened.

     REDUCED MOTION: heights and opacities still change (they carry meaning); the
     scale press becomes a fill-only change. Never zero feedback — a gentler
     equivalent, per apple-design §14. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const CHIP = await figma.getNodeByIdAsync('153:1364');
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
  const ck = (p) => Object.keys(CHIP.componentPropertyDefinitions).find((k) => k.startsWith(p));
  const bk = (p) => Object.keys(BUTTON.componentPropertyDefinitions).find((k) => k.startsWith(p));

  const S = figma.createFrame();
  S.name = 'Onboarding / 2 · Setup 1 — How money reaches you';
  S.resize(390, 844);
  S.layoutMode = 'VERTICAL';
  S.primaryAxisSizingMode = 'FIXED';
  S.counterAxisSizingMode = 'FIXED';
  S.paddingLeft = 20;
  S.paddingRight = 20;
  S.paddingTop = 20;
  S.paddingBottom = 24;
  S.itemSpacing = 0;
  S.clipsContent = true;
  bind(S, 'bg');
  page.appendChild(S);
  S.x = 450;
  S.y = 0;

  const sp = (parent, h, name) => {
    const r = figma.createFrame();
    r.name = name || 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };
  const t = (parent, chars, size, fam, style, col, lh, ls) => {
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
    return n;
  };

  /* ── Step bar: three dashes, current filled. Outside the content, top of screen. ── */
  const bar = figma.createFrame();
  bar.name = 'StepBar';
  bar.layoutMode = 'HORIZONTAL';
  bar.itemSpacing = 6;
  bar.fills = [];
  S.appendChild(bar);
  bar.layoutSizingHorizontal = 'FILL';
  bar.layoutSizingVertical = 'HUG';
  for (let i = 0; i < 3; i++) {
    const seg = figma.createFrame();
    seg.name = 'seg-' + (i + 1);
    seg.resize(10, 3);
    seg.cornerRadius = 999;
    bind(seg, i === 0 ? 'text' : 'border-strong');
    bar.appendChild(seg);
    seg.layoutSizingHorizontal = 'FILL';
  }

  sp(S, 26);
  t(S, 'How does money\nreach you?', 30, 'Syne', 'ExtraBold', 'text', 34, -3);
  sp(S, 8);
  t(
    S,
    'Tap all that fit. Most people have more than one.',
    15,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    22,
  );
  sp(S, 22);

  /* ── Real Chip instances, Style=Filter. Two pre-selected so the multi-select is
        legible at a glance. The clarifier after the middot is the borrowed insight
        from direction B: a market trader needs to know which option is theirs. ── */
  const field = figma.createFrame();
  field.name = 'AnswerField';
  field.layoutMode = 'HORIZONTAL';
  field.layoutWrap = 'WRAP';
  field.itemSpacing = 8;
  field.counterAxisSpacing = 8;
  field.fills = [];
  S.appendChild(field);
  field.layoutSizingHorizontal = 'FILL';
  field.layoutSizingVertical = 'HUG';

  const on = CHIP.children.find((c) => c.name === 'Style=Filter, Selected=true');
  const off = CHIP.children.find((c) => c.name === 'Style=Filter, Selected=false');
  const answers = [
    ['Salary · same date monthly', true, '38:24429'],
    ['Freelance · per project', true, '38:24083'],
    ['Trading · cash most days', false, '38:28556'],
    ['Self-employed', false, '38:28694'],
    ['Student', false, '38:26642'],
    ['Side hustle + salary', false, '38:24526'],
    ['Foreign currency', false, '38:32536'],
  ];
  for (const [label, sel, icon] of answers) {
    const inst = (sel ? on : off).createInstance();
    const props = { [ck('label')]: label };
    const kIcon = ck('icon');
    const kHas = ck('hasIcon');
    if (kHas) props[kHas] = true;
    if (kIcon) props[kIcon] = icon;
    try {
      inst.setProperties(props);
    } catch (e) {
      inst.setProperties({ [ck('label')]: label });
    }
    field.appendChild(inst);
  }

  sp(S, 18);

  /* The running count. Exists only once something is selected — hence it ENTERS,
     and entering elements use ease-out (see motion spec §3). */
  t(S, '2 selected', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent', 18);

  sp(S, 26);

  /* ── The other two steps, collapsed. Pattern from the wallet recording: you always
        see the whole set, current expanded, rest one line each. ── */
  t(S, 'NEXT', 11, 'Plus Jakarta Sans', 'SemiBold', 'text-faint', 14, 8).textCase = 'UPPER';
  sp(S, 8);
  for (const [label, sub] of [
    ['One goal', 'What you are working toward'],
    ['Turn on capture', 'The part where it starts working'],
  ]) {
    const row = figma.createFrame();
    row.name = 'CollapsedStep / ' + label;
    row.layoutMode = 'HORIZONTAL';
    row.itemSpacing = 10;
    row.counterAxisAlignItems = 'CENTER';
    row.paddingTop = 12;
    row.paddingBottom = 12;
    row.fills = [];
    S.appendChild(row);
    row.layoutSizingHorizontal = 'FILL';
    row.layoutSizingVertical = 'HUG';

    const dot = figma.createEllipse();
    dot.resize(8, 8);
    bind(dot, 'border-strong');
    row.appendChild(dot);

    const col = figma.createFrame();
    col.layoutMode = 'VERTICAL';
    col.itemSpacing = 1;
    col.fills = [];
    col.name = 'Copy';
    row.appendChild(col);
    col.layoutSizingHorizontal = 'FILL';
    col.layoutSizingVertical = 'HUG';
    t(col, label, 15, 'Plus Jakarta Sans', 'SemiBold', 'text-muted', 20);
    t(col, sub, 12, 'Plus Jakarta Sans', 'Regular', 'text-faint', 16);
  }

  const g = sp(S, 10, 'Grow');
  g.layoutGrow = 1;

  const cta = BUTTON.children
    .find(
      (c) =>
        /Style=Primary/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
    )
    .createInstance();
  cta.name = 'CTA / Continue';
  S.appendChild(cta);
  cta.setProperties({ [bk('label')]: 'Continue' });
  cta.layoutSizingHorizontal = 'FILL';

  return JSON.stringify({
    id: S.id,
    chips: field.children.length,
    instances: S.findAll((n) => n.type === 'INSTANCE').length,
  });
})();
