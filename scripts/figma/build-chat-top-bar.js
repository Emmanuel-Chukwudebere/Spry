(async () => {
  /* ChatTopBar — user-requested component (task #47). The Coach surface is the heart
     of the app and had no top bar; the existing TopBar (290:4043) carries only
     title + supporting text and no coach identity or live state.

     Structure follows TopBar's own measured geometry so the two feel related:
     8px padding, 40x40 trailing action, 20px icons, itemSpacing 8.

     Variants on Status, because the whole point is that the coach's state is legible
     while it works:
       Idle      "Here to help with your money"   — the resting line
       Thinking  "Thinking…"                      — a question is being answered
       Reading   "Reading your receipt…"          — a capture is being parsed
       Acting    "Updating your goal…"            — an AGENT TOOL CALL is running
     Acting exists because of the locked decision that the coach can DO things, not
     just answer (task #62): the user must be able to tell "answering" from
     "changing my data".

     Glass, not opaque: it floats over a scrolling thread, and the Never list is
     explicit that chrome follows the liquid-glass treatment rather than a plain
     blur. In Figma that is a BACKGROUND_BLUR effect plus a partial fill, which is
     what `.glass` maps to in globals.css (blur 20px, fill 20%, edge 55%). */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const sg = figma.root.children.find((p) => p.name === 'Style Guide');
  const AVATAR = await figma.getNodeByIdAsync('200:2388');
  const ICON = {
    more: '38:30449',
    add: '38:32315',
  };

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

  const iconInstance = async (id, size, colorVar) => {
    const comp = await figma.getNodeByIdAsync(id);
    const inst = comp.createInstance();
    inst.resize(size, size);
    const v = V[colorVar];
    if (v) {
      for (const child of inst.findAll((n) => 'fills' in n)) {
        if (Array.isArray(child.fills) && child.fills.length) {
          const f = JSON.parse(JSON.stringify(child.fills));
          f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', v);
          child.fills = f;
        }
      }
    }
    return inst;
  };

  /* One variant. Each is a full 390-wide bar so it can be dropped onto a screen. */
  const buildVariant = async (statusLabel, isLive) => {
    const bar = figma.createComponent();
    bar.name = 'Status=' + statusLabel.key;
    bar.resize(390, 56);
    bar.layoutMode = 'HORIZONTAL';
    bar.primaryAxisSizingMode = 'FIXED';
    bar.counterAxisSizingMode = 'FIXED';
    bar.counterAxisAlignItems = 'CENTER';
    bar.paddingLeft = 8;
    bar.paddingRight = 8;
    bar.paddingTop = 8;
    bar.paddingBottom = 8;
    bar.itemSpacing = 8;

    /* Glass: a partial fill plus a real background blur. Bound to `bg` so it
       inverts with the theme; the 20% opacity is what makes it a pane rather
       than a slab. */
    bind(bar, 'bg');
    const f = JSON.parse(JSON.stringify(bar.fills));
    f[0].opacity = 0.2;
    bar.fills = f;
    bar.effects = [
      { type: 'BACKGROUND_BLUR', radius: 20, visible: true },
      {
        type: 'DROP_SHADOW',
        color: { r: 0, g: 0, b: 0, a: 0.06 },
        offset: { x: 0, y: 8 },
        radius: 32,
        spread: 0,
        visible: true,
        blendMode: 'NORMAL',
      },
    ];

    /* Coach identity. Avatar Type=Icon carries the mark; the name and status sit
       beside it because a status with no subject is ambiguous. */
    const avV =
      AVATAR.children.find((c) => /Type=Icon/.test(c.name) && /Size=Small/.test(c.name)) ||
      AVATAR.defaultVariant;
    const av = avV.createInstance();
    av.name = 'CoachAvatar';
    bar.appendChild(av);

    const meta = figma.createFrame();
    meta.name = 'Meta';
    meta.layoutMode = 'VERTICAL';
    meta.itemSpacing = 1;
    meta.fills = [];
    bar.appendChild(meta);
    meta.layoutSizingHorizontal = 'FILL';
    meta.layoutSizingVertical = 'HUG';

    const name = figma.createText();
    name.name = 'name';
    name.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    name.characters = 'Spry';
    name.fontSize = 15;
    name.lineHeight = { value: 20, unit: 'PIXELS' };
    bind(name, 'text');
    meta.appendChild(name);

    /* The status line. `accent` while live so the working state is visibly the
       coach's own signal; `text-muted` at rest. text-muted measures 9.5:1 and
       accent 4.5:1 on white — both clear AA. Deliberately NOT text-faint, which
       measures 3.43:1 and is the open conflict raised before this build. */
    const status = figma.createText();
    status.name = 'status';
    status.fontName = { family: 'Plus Jakarta Sans', style: isLive ? 'SemiBold' : 'Regular' };
    status.characters = statusLabel.text;
    status.fontSize = 12;
    status.lineHeight = { value: 16, unit: 'PIXELS' };
    bind(status, isLive ? 'accent' : 'text-muted');
    meta.appendChild(status);

    /* Trailing actions: new thread, then history/more. 40x40 each, clearing the
       24x24 WCAG 2.5.8 minimum with room to spare. */
    for (const [nm, iconId] of [
      ['NewThread', ICON.add],
      ['More', ICON.more],
    ]) {
      const btn = figma.createFrame();
      btn.name = nm;
      btn.resize(40, 40);
      btn.layoutMode = 'HORIZONTAL';
      btn.primaryAxisAlignItems = 'CENTER';
      btn.counterAxisAlignItems = 'CENTER';
      btn.cornerRadius = 999;
      btn.fills = [];
      bar.appendChild(btn);
      btn.appendChild(await iconInstance(iconId, 20, 'text'));
    }

    return bar;
  };

  const specs = [
    { key: 'Idle', text: 'Here to help with your money', live: false },
    { key: 'Thinking', text: 'Thinking…', live: true },
    { key: 'Reading', text: 'Reading your receipt…', live: true },
    { key: 'Acting', text: 'Updating your goal…', live: true },
  ];
  const variants = [];
  for (const s of specs) variants.push(await buildVariant(s, s.live));

  /* createComponent() lands the node on the CURRENT page, and combineAsVariants
     requires every node to already share the parent's page — so move them onto the
     Style Guide before combining, not after. */
  for (const v of variants) sg.appendChild(v);

  const set = figma.combineAsVariants(variants, sg);
  set.name = 'ChatTopBar';
  set.layoutMode = 'VERTICAL';
  set.itemSpacing = 16;
  set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 16;
  set.description =
    'Chat header for the Coach surface. Glass, floats over the thread. Status ' +
    'variants make the coach legible while it works: Idle at rest, Thinking for a ' +
    'question, Reading for a capture being parsed, Acting for an agent tool call ' +
    'that CHANGES data. Trailing: new thread, history. Status text is accent while ' +
    'live and text-muted at rest — never text-faint (3.43:1, below AA).';

  /* Park it below the existing library so it does not overlap. */
  const maxY = Math.max(...sg.children.filter((c) => c !== set).map((c) => c.y + c.height));
  set.x = 0;
  set.y = maxY + 120;

  const props = set.componentPropertyDefinitions;
  return JSON.stringify({
    id: set.id,
    variants: set.children.map((c) => c.name),
    props: Object.keys(props),
    w: Math.round(set.children[0].width),
    h: Math.round(set.children[0].height),
  });
})();
