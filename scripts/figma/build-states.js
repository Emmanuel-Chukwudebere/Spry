(async () => {
  /* #56 — THE STATES BOARD. Loading, error, offline, toast, overlays, sheets.
     Six frames, because a state you have not drawn is a state you will ship wrong: every one of
     these is a real thing a user will see, and none of them appear on a happy-path screen.

     Ordered by how often a user actually hits them, not by how interesting they are:
       1 Loading   — every cold open
       2 Offline   — Nigerian mobile data; this is not an edge case
       3 Error     — a failed sync
       4 Toast     — confirmations after a capture
       5 Overlays  — tooltip + context menu, the two surfaces with no screen of their own
       6 Sheets    — record payment / add debt, on a scrim

     A note on LOADING: there is no Skeleton component in the Figma file (the DS has 60
     components and that is not one of them), so it is drawn from the illustration primitives —
     capsules on `surface-3`. That is the right call anyway: a skeleton IS the shape of the
     filled state, so it belongs to the screen it stands in for rather than being a generic
     component. Nothing moves when the data lands, which is the same argument as the empty ring
     on Insights. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['Bold', 'ExtraBold']) await figma.loadFontAsync({ family: 'Syne', style: s });

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^States \//.test(c.name)) c.remove();

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name, stroke) => {
    const v = V[name];
    if (!v) return;
    const k = stroke ? 'strokes' : 'fills';
    if (!(k in n)) return;
    const a = JSON.parse(JSON.stringify(n[k]));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n[k] = a;
  };
  const key = (c, p) =>
    Object.keys(c.componentPropertyDefinitions || {}).find((k) => k.startsWith(p + '#') || k === p);

  /* Capture-before/restore-after — the #70 helper, keyed by NAME + ordinal because
     setProperties replaces an instance's text children and an id-keyed snapshot restores
     nothing while reporting success. */
  const textKey = (t, seen) => {
    const n = t.name || 'TEXT';
    const i = seen.get(n) || 0;
    seen.set(n, i + 1);
    return n + '#' + i;
  };
  const capture = (inst) => {
    const snap = new Map();
    const seen = new Map();
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      snap.set(textKey(t, seen), { font: t.fontName, lh: t.lineHeight, fill: t.boundVariables?.fills?.[0]?.id || null });
    }
    return snap;
  };
  const restore = async (inst, snap) => {
    const seen = new Map();
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      const was = snap.get(textKey(t, seen));
      if (!was) continue;
      if (t.fontName.family === 'Inter' || t.hasMissingFont) {
        const fam = was.font.family === 'Inter' ? 'Plus Jakarta Sans' : was.font.family;
        await figma.loadFontAsync({ family: fam, style: was.font.style });
        t.fontName = { family: fam, style: was.font.style };
      }
      if (t.lineHeight.unit === 'AUTO' && was.lh.unit !== 'AUTO') t.lineHeight = was.lh;
      if (was.fill && !t.boundVariables?.fills?.[0]) {
        const v = await figma.variables.getVariableByIdAsync(was.fill);
        if (v) {
          const a = JSON.parse(JSON.stringify(t.fills));
          if (a.length) {
            a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
            t.fills = a;
          }
        }
      }
    }
  };

  const place = async (parent, id, props, w) => {
    const node = await figma.getNodeByIdAsync(id);
    if (!node) throw new Error('missing component ' + id);
    const comp = node.type === 'COMPONENT_SET' ? node.defaultVariant : node;
    const inst = comp.createInstance();
    parent.appendChild(inst);
    if (props) {
      const mapped = {};
      const missing = [];
      for (const [p, val] of Object.entries(props)) {
        const k = key(node, p);
        if (k) mapped[k] = val;
        else missing.push(p);
      }
      if (missing.length) inst.name += ' [NO SUCH PROP: ' + missing.join(',') + ']';
      if (Object.keys(mapped).length) {
        const snap = capture(inst);
        try {
          inst.setProperties(mapped);
        } catch (e) {
          inst.name += ' [PROPS FAILED: ' + e.message.slice(0, 40) + ']';
        }
        await restore(inst, snap);
      }
    }
    if (w === 'fill') inst.layoutSizingHorizontal = 'FILL';
    return inst;
  };

  const screen = (name, x) => {
    const f = figma.createFrame();
    f.name = name;
    f.x = x;
    f.y = 0;
    f.resize(390, 844);
    f.clipsContent = true;
    bind(f, 'bg');
    f.layoutMode = 'VERTICAL';
    f.primaryAxisSizingMode = 'FIXED';
    f.counterAxisSizingMode = 'FIXED';
    f.itemSpacing = 0;
    page.appendChild(f);
    return f;
  };
  const col = (parent, gap, pt, pad) => {
    const c = figma.createFrame();
    c.name = 'Column';
    c.fills = [];
    parent.appendChild(c);
    c.layoutMode = 'VERTICAL';
    c.itemSpacing = gap;
    c.paddingLeft = pad ?? 20;
    c.paddingRight = pad ?? 20;
    c.paddingTop = pt ?? 20;
    c.layoutSizingHorizontal = 'FILL';
    c.layoutSizingVertical = 'HUG';
    return c;
  };
  const grow = (parent) => {
    const r = figma.createFrame();
    r.name = 'Grow';
    r.resize(10, 8);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    r.layoutGrow = 1;
    return r;
  };
  const bar = (parent, w, h, token) => {
    const r = figma.createRectangle();
    r.name = 'Skeleton';
    r.resize(w, h);
    r.cornerRadius = Math.min(h / 2, 12);
    bind(r, token || 'surface-3');
    parent.appendChild(r);
    return r;
  };
  const txt = (parent, chars, size, style, tok, lh) => {
    const n = figma.createText();
    n.fontName = { family: 'Plus Jakarta Sans', style };
    n.characters = chars;
    n.fontSize = size;
    n.lineHeight = { value: lh, unit: 'PIXELS' };
    bind(n, tok);
    parent.appendChild(n);
    n.layoutSizingHorizontal = 'FILL';
    n.textAutoResize = 'HEIGHT';
    return n;
  };
  const chrome = async (S, tab) => {
    const b = figma.createFrame();
    b.name = 'BottomNav + Composer';
    b.fills = [];
    S.appendChild(b);
    b.layoutMode = 'VERTICAL';
    b.paddingLeft = 12;
    b.paddingRight = 12;
    b.paddingBottom = 12;
    b.layoutPositioning = 'ABSOLUTE';
    b.resize(390, 120);
    await place(b, '274:4721', { ActiveTab: tab }, 'fill');
    b.layoutSizingVertical = 'HUG';
    b.x = 0;
    b.y = 844 - b.height;
  };
  const scrim = (S) => {
    const r = figma.createRectangle();
    r.name = 'Scrim';
    r.resize(390, 844);
    bind(r, 'scrim');
    const a = JSON.parse(JSON.stringify(r.fills));
    a[0].opacity = 0.4;
    r.fills = a;
    S.appendChild(r);
    if (S.layoutMode && S.layoutMode !== 'NONE') r.layoutPositioning = 'ABSOLUTE';
    r.x = 0;
    r.y = 0;
    return r;
  };

  const log = [];
  const X = 9450;

  /* ══ 1 · LOADING ══ */
  {
    const S = screen('States / 1 · Loading', X);
    const c = col(S, 14, 24);
    /* The shape of Home, not a spinner. A spinner says "wait"; a skeleton says "here is what is
       coming, and where", so the layout is learned during the wait rather than after it. */
    bar(c, 120, 14);
    bar(c, 240, 44);
    const row = figma.createFrame();
    row.name = 'MetaRow';
    row.fills = [];
    c.appendChild(row);
    row.layoutMode = 'HORIZONTAL';
    row.itemSpacing = 20;
    row.layoutSizingHorizontal = 'FILL';
    row.layoutSizingVertical = 'HUG';
    bar(row, 110, 32);
    bar(row, 110, 32);
    bar(c, 90, 12);
    const cards = figma.createFrame();
    cards.name = 'GoalStrip';
    cards.fills = [];
    c.appendChild(cards);
    cards.layoutMode = 'HORIZONTAL';
    cards.itemSpacing = 12;
    cards.layoutSizingHorizontal = 'FILL';
    cards.layoutSizingVertical = 'HUG';
    bar(cards, 240, 126);
    bar(cards, 240, 126);
    bar(c, 70, 12);
    for (let i = 0; i < 3; i++) bar(c, 350, 72);
    grow(S);
    await chrome(S, 'Home');
    log.push('1 Loading');
  }

  /* ══ 2 · OFFLINE ══ */
  {
    const S = screen('States / 2 · Offline', X + 450);
    await place(S, '323:1663', null, 'fill');
    const c = col(S, 14, 16);
    /* Content stays VISIBLE behind the banner. Offline does not mean empty — the last-known
       figures are still the best answer available, and blanking them would lose information the
       user already had. The banner's job is to say "this may be stale", not "there is nothing". */
    txt(c, 'Total Balance', 12, 'Medium', 'text-muted', 16);
    bar(c, 240, 44);
    txt(c, 'Last synced 2 hours ago', 13, 'Regular', 'text-faint', 18);
    bar(c, 90, 12);
    for (let i = 0; i < 3; i++) bar(c, 350, 72);
    grow(S);
    await chrome(S, 'Home');
    log.push('2 Offline');
  }

  /* ══ 3 · ERROR ══ */
  {
    const S = screen('States / 3 · Error', X + 900);
    const head = col(S, 12, 20);
    await place(head, '290:4043', { title: 'Insights', 'Supporting Text': 'August', HasText2: 'true' }, 'fill');
    grow(S);
    const body = col(S, 0, 0);
    /* ErrorState exposes NO component properties — its copy is baked into the component, which
       the [NO SUCH PROP] report caught rather than letting it silently keep defaults. So the
       text nodes are set directly, and this is worth a DS follow-up: a state component whose
       copy cannot be set from an instance forces every caller to reach inside it. */
    const err = await place(body, '323:1651', null, 'fill');
    {
      const lines = err.findAll((n) => n.type === 'TEXT');
      const want = [
        "I couldn't load that",
        'Something went wrong on my side, not yours. Your data is safe — try again in a moment.',
      ];
      for (let i = 0; i < lines.length && i < want.length; i++) {
        const was = { f: lines[i].fontName, lh: lines[i].lineHeight };
        lines[i].characters = want[i];
        if (lines[i].fontName.family === 'Inter') lines[i].fontName = { family: 'Plus Jakarta Sans', style: was.f.style };
        if (lines[i].lineHeight.unit === 'AUTO' && was.lh.unit !== 'AUTO') lines[i].lineHeight = was.lh;
      }
    }
    grow(S);
    await chrome(S, 'Insights');
    log.push('3 Error');
  }

  /* ══ 4 · TOAST ══ */
  {
    const S = screen('States / 4 · Toast', X + 1350);
    const c = col(S, 14, 24);
    txt(c, 'Total Balance', 12, 'Medium', 'text-muted', 16);
    bar(c, 240, 44);
    bar(c, 90, 12);
    for (let i = 0; i < 4; i++) bar(c, 350, 72);
    grow(S);
    /* Toasts stack ABOVE the composer, not over it — the input has to stay reachable while a
       confirmation is on screen, since the commonest reason to see one is having just captured
       something and being about to capture another. */
    const stack = figma.createFrame();
    stack.name = 'ToastStack';
    stack.fills = [];
    S.appendChild(stack);
    stack.layoutMode = 'VERTICAL';
    stack.itemSpacing = 8;
    stack.paddingLeft = 16;
    stack.paddingRight = 16;
    stack.layoutPositioning = 'ABSOLUTE';
    stack.resize(390, 100);
    /* The variant is `Scale` with Title-cased values, not `ToastScale`/lowercase — the registry
       doc used the code component's prop name. Real copy too: a toast that says "Success" tells
       the user nothing they did not just do. */
    await place(stack, '295:4757', {
      Scale: 'Success',
      message: 'Saved — Uber, ₦4,200, Transport',
    }, 'fill');
    const warn = await place(stack, '295:4757', {
      Scale: 'Warning',
      message: "Dining is over budget for August",
    }, 'fill');
    /* The Scale variant does NOT drive the icon — it is an INSTANCE_SWAP with one default for
       the whole set (a tick-circle), so a Warning toast shipped showing a TICK. Same constraint
       proved on NudgeRow: an INSTANCE_SWAP has a single set-level default, so the glyph belongs
       to the caller. A tick on a warning is a wrong claim, not a generic icon. */
    {
      const wdefs = warn.mainComponent?.parent?.componentPropertyDefinitions || {};
      const ik = Object.keys(wdefs).find((k) => k.startsWith('icon'));
      if (ik) {
        try { warn.setProperties({ [ik]: '38:32104' }); } catch (e) { warn.name += ' [icon swap failed]'; }
      }
    }
    stack.layoutSizingVertical = 'HUG';
    stack.x = 0;
    /* Position from the chrome's MEASURED height, not the 120 it was resized to before hugging.
       A hardcoded offset is what left the Insights centre figure 23px off-axis. */
    await chrome(S, 'Home');
    const barNode = S.children.find((c) => c.name === 'BottomNav + Composer');
    stack.y = 844 - (barNode ? barNode.height : 120) - stack.height - 8;
    log.push('4 Toast');
  }

  /* ══ 5 · OVERLAYS — tooltip + context menu ══ */
  {
    const S = screen('States / 5 · Overlays', X + 1800);
    const c = col(S, 16, 24);
    txt(c, 'OVERLAYS', 10, 'SemiBold', 'text-muted', 14);
    /* These two are the only DS surfaces with no screen of their own, so without this frame they
       would never be reviewed in context at all. */
    txt(c, 'Tooltip — an explanation on demand, never load-bearing information.', 13, 'Regular', 'text-muted', 18);
    await place(c, '176:2100', { text: 'Projected from your last 3 months', Placement: 'Top' });
    txt(c, 'Context menu — a long-press on a transaction row.', 13, 'Regular', 'text-muted', 18);
    await place(c, '173:2087', null);
    txt(c, 'Menu — the ⋯ on a screen header.', 13, 'Regular', 'text-muted', 18);
    await place(c, '163:1899', null);
    grow(S);
    await chrome(S, 'Home');
    log.push('5 Overlays');
  }

  /* ══ 6 · SHEETS ══ */
  {
    const S = screen('States / 6 · Sheets', X + 2250);
    const c = col(S, 14, 24);
    txt(c, 'Money', 22, 'Bold', 'text', 28);
    for (let i = 0; i < 5; i++) bar(c, 350, 72);
    grow(S);
    scrim(S);
    /* Bottom-anchored: a sheet enters from an edge and must leave by the same one. */
    const sheet = await place(S, '247:3659', { outstanding: '₦25,000' });
    sheet.layoutPositioning = 'ABSOLUTE';
    try {
      sheet.resize(390, sheet.height);
    } catch (e) {
      /* fixed-size component — leave it */
    }
    sheet.x = 0;
    sheet.y = 844 - sheet.height;

    /* RecordPaymentSheet contains a nested Input whose copy is not reachable through the sheet's
       own properties, so without this the frame shows Label / Placeholder / Helper text. Set HERE
       in the builder, not on the instance afterwards — an instance-level fix is undone the next
       time this script runs, which is exactly how this regressed once already. */
    {
      const inputs = sheet.findAll((n) => n.type === 'INSTANCE');
      for (const i of inputs) {
        const mc = await i.getMainComponentAsync();
        const owner = mc?.parent?.type === 'COMPONENT_SET' ? mc.parent : mc;
        if (!owner || owner.name !== 'Input') continue;
        const defs = owner.componentPropertyDefinitions || {};
        const k = (p) => Object.keys(defs).find((x) => x.startsWith(p + '#'));
        const props = {};
        if (k('label')) props[k('label')] = 'Amount received';
        if (k('placeholder')) props[k('placeholder')] = '0';
        if (k('helperText')) props[k('helperText')] = 'Part payments are fine — I will track the rest.';
        if (!Object.keys(props).length) continue;
        const snap = capture(i);
        try { i.setProperties(props); } catch (e) { i.name += ' [PROPS FAILED]'; }
        await restore(i, snap);
      }
    }
    log.push(`6 Sheets (${Math.round(sheet.width)}x${Math.round(sheet.height)})`);
  }

  /* Report any instance still showing defaults or a failed write. */
  const bad = [];
  for (const c of page.children) {
    if (!/^States \//.test(c.name)) continue;
    for (const n of c.findAll((n) => /PROPS FAILED|NO SUCH PROP/.test(n.name))) bad.push(n.name.slice(0, 64));
    let flow = 0;
    for (const k of c.children) if (k.layoutPositioning !== 'ABSOLUTE') flow += k.height;
    log.push(`${c.name.slice(9)} flow ${Math.round(flow)}/844${flow > 844 ? ' OVERFLOW' : ''}`);
  }
  log.push(bad.length ? 'ISSUES: ' + bad.join(' | ') : 'all property writes OK');
  return JSON.stringify(log);
})();
