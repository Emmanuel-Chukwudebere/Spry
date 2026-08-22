(async () => {
  /* User-flow board, part 2 — Lanes C (returning), D (capture), E (agent),
     F (unhappy paths). Appended into the existing FLOW frame.

     Also fixes two defects from part 1:
       · elbow arrowheads pointed the wrong way (createPolygon's default apex is UP,
         so a -90° rotation aims LEFT, not right)
       · Sign in was drawn but never connected to anything */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'User Flow');
  const board = page.children.find((c) => c.name === 'FLOW / Spry MVP');

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const paint = (name) => {
    const p = { type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } };
    return V[name] ? figma.variables.setBoundVariableForPaint(p, 'color', V[name]) : p;
  };

  const W = 190, H = 58;
  const KIND = {
    screen: { fill: 'bg', stroke: 'border-strong', text: 'text' },
    system: { fill: 'surface-2', stroke: null, text: 'text-muted' },
    choice: { fill: 'accent', stroke: null, text: 'on-accent' },
    fail: { fill: 'surface-3', stroke: 'warning', text: 'text' },
  };

  const node = (label, x, y, kind, w) => {
    const k = KIND[kind] || KIND.screen;
    const f = figma.createFrame();
    f.name = kind + ' / ' + label.split('\n')[0];
    f.resize(w || W, H);
    f.cornerRadius = 12;
    f.layoutMode = 'VERTICAL';
    f.primaryAxisAlignItems = 'CENTER';
    f.counterAxisAlignItems = 'CENTER';
    f.paddingLeft = 12; f.paddingRight = 12;
    f.primaryAxisSizingMode = 'FIXED';
    f.counterAxisSizingMode = 'FIXED';
    f.fills = [paint(k.fill)];
    if (k.stroke) { f.strokes = [paint(k.stroke)]; f.strokeWeight = kind === 'fail' ? 1.5 : 1; }
    const t = figma.createText();
    t.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    t.characters = label;
    t.fontSize = 12;
    t.lineHeight = { value: 16, unit: 'PIXELS' };
    t.textAlignHorizontal = 'CENTER';
    t.fills = [paint(k.text)];
    f.appendChild(t);
    t.layoutSizingHorizontal = 'FILL';
    t.textAutoResize = 'HEIGHT';
    board.appendChild(f);
    f.x = x; f.y = y;
    return f;
  };

  /* rotation = 90 aims the apex RIGHT. createPolygon's apex points UP by default, so
     part 1's -90 aimed it left — the arrows were backwards on every elbow. */
  const headRight = (x, y) => {
    const h = figma.createPolygon();
    h.resize(8, 8);
    h.rotation = -90;
    board.appendChild(h);
    h.x = x - 8; h.y = y - 4;
    h.fills = [paint('border-strong')];
    return h;
  };

  const arrow = (from, to, label, side) => {
    const fx = from.x + from.width, fy = from.y + from.height / 2;
    const tx = to.x, ty = to.y + to.height / 2;
    const put = (n, x, y) => { board.appendChild(n); n.x = x; n.y = y; n.fills = [paint('border-strong')]; };

    if (Math.abs(fy - ty) < 2) {
      const line = figma.createRectangle();
      line.resize(Math.max(1, tx - fx - 8), 1);
      put(line, fx, fy);
    } else {
      const midX = fx + Math.max(20, (tx - fx) / 2);
      const h1 = figma.createRectangle(); h1.resize(Math.max(1, midX - fx), 1); put(h1, fx, fy);
      const vs = figma.createRectangle(); vs.resize(1, Math.abs(ty - fy)); put(vs, midX, Math.min(fy, ty));
      const h2 = figma.createRectangle(); h2.resize(Math.max(1, tx - midX - 8), 1); put(h2, midX, ty);
    }
    headRight(tx, ty);

    if (label) {
      const t = figma.createText();
      t.fontName = { family: 'Plus Jakarta Sans', style: 'Medium' };
      t.characters = label;
      t.fontSize = 10;
      t.fills = [paint('text-faint')];
      board.appendChild(t);
      t.x = fx + 6;
      t.y = side === 'below' ? Math.max(fy, ty) + 4 : Math.min(fy, ty) - 16;
    }
  };

  const lane = (title, note, y) => {
    const t = figma.createText();
    t.fontName = { family: 'Syne', style: 'ExtraBold' };
    t.characters = title;
    t.fontSize = 26;
    t.letterSpacing = { value: -2, unit: 'PERCENT' };
    t.fills = [paint('text')];
    board.appendChild(t); t.x = 40; t.y = y;
    if (note) {
      const n = figma.createText();
      n.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
      n.characters = note;
      n.fontSize = 13;
      n.fills = [paint('text-muted')];
      board.appendChild(n); n.x = 40; n.y = y + 34;
    }
  };

  /* Reconnect Sign in, which part 1 orphaned. */
  const signin = board.findOne((n) => n.name === 'screen / Sign in');
  const homeB = board.findOne((n) => n.name === 'choice / HOME');
  if (signin && homeB) arrow(signin, homeB, 'returning user', 'below');

  /* ── Lane C · returning ──────────────────────────────────────────────────── */
  lane('C · Returning', 'Nudges arrive as coach messages in the thread; the bell is the catch-up list.', 1090);
  const yC = 1170;
  const open = node('Open app', 40, yC, 'system');
  const homeC = node('HOME', 270, yC, 'screen');
  const bell = node('Notifications\n(catch-up list)', 520, yC - 90, 'screen', 200);
  const composer = node('Composer\n→ Coach modal', 520, yC, 'choice', 200);
  const tabs = node('Money · Insights · Goals', 520, yC + 90, 'screen', 200);
  const nudge = node('Nudge waiting\n⇢ coach message', 270, yC + 110, 'system', 200);

  arrow(open, homeC);
  arrow(homeC, bell, 'bell');
  arrow(homeC, composer);
  arrow(homeC, tabs, 'tabs', 'below');
  arrow(nudge, homeC, 'cron', 'below');

  /* ── Lane D · capture (the core loop) ────────────────────────────────────── */
  lane('D · Capture', 'Starts from any tab — the Composer ships with the BottomNav as one unit.', 1400);
  const yD = 1480;
  const comp2 = node('Composer', 40, yD, 'screen', 150);
  const chans = node('type · paste · voice\ncamera · document · email', 230, yD, 'choice', 210);
  const act = node('ActivityLine\n“Reading your receipt…”', 480, yD, 'system', 210);
  const prop = node('ProposalCard\n(thread sibling)', 730, yD, 'screen', 200);
  const auto = node('AUTO-SAVED\nToast + [Undo]', 970, yD - 90, 'choice', 190);
  const confirm = node('“I think this was\nTransport — right?”', 970, yD, 'screen', 190);
  const saved = node('Saved\nHome + Money refresh', 1210, yD, 'system', 200);

  arrow(comp2, chans);
  arrow(chans, act);
  arrow(act, prop, 'parsed');
  arrow(prop, auto, '≥ 0.85');
  arrow(prop, confirm, '< 0.85', 'below');
  arrow(confirm, saved, '[Save]');
  arrow(auto, saved);

  const dupe = node('Duplicate / self-transfer\nnever double-counted', 730, yD + 120, 'fail', 210);
  arrow(prop, dupe, 'detected', 'below');

  /* ── Lane E · the coach as an agent ──────────────────────────────────────── */
  lane('E · Coach acts', 'The confirmation boundary is the safety design: destructive writes confirm BEFORE, not undo after.', 1720);
  const yE = 1800;
  const ask = node('Ask / instruct', 40, yE, 'screen', 170);
  const think = node('ActivityLine\n“Thinking…”', 250, yE - 80, 'system', 190);
  const acting = node('ActivityLine\n“Updating your goal…”', 250, yE + 80, 'system', 190);
  const gate = node('DESTRUCTIVE?\nconfirm first', 490, yE + 80, 'fail', 190);
  const artifact = node('Artifact in thread\n(GoalCard, TxnRow)', 740, yE, 'screen', 200);
  const refresh = node('Every surface refreshes', 980, yE, 'system', 200);

  arrow(ask, think, 'read only');
  arrow(ask, acting, 'writes', 'below');
  arrow(acting, gate);
  arrow(gate, artifact, '[Confirm]');
  arrow(think, artifact);
  arrow(artifact, refresh);

  /* ── Lane F · unhappy paths ──────────────────────────────────────────────── */
  lane('F · Unhappy paths', 'Where a flow earns its keep — a happy path can be inferred from a screen, a failure cannot.', 2040);
  const yF = 2120;
  const fails = [
    'Locked PDF\n4 routes out, no password',
    'Unparseable\n“Couldn’t read that”',
    'Held sender\nApprove / Block',
    'Offline\nqueue + will sync',
    'Free limit\n⇢ PaywallSheet',
    'Rate-limited\nretryable',
  ];
  fails.forEach((f, i) => node(f, 40 + (i % 3) * 250, yF + Math.floor(i / 3) * 90, 'fail', 210));

  return JSON.stringify({ nodes: board.children.length, h: Math.round(board.height) });
})();
