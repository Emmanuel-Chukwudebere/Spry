(async () => {
  /* NOTIFICATIONS, SETTINGS, PAYWALL — wireframes, same builder.

     Notifications is the BELL'S CATCH-UP LIST, not a second inbox. The locked decision is
     that nudges arrive in the coach thread; this screen is where you see what you missed.
     So the rows are the same nudges, with Unread/Read as the only distinction, and tapping
     one should open the thread at that message rather than a detail page. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['Bold', 'ExtraBold']) await figma.loadFontAsync({ family: 'Syne', style: s });

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^(Notifications|Settings|Paywall) /.test(c.name)) c.remove();

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, name) => {
    const v = V[name];
    if (!v || !('fills' in n)) return;
    const a = JSON.parse(JSON.stringify(n.fills));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
  };
  const key = (c, p) =>
    Object.keys(c.componentPropertyDefinitions || {}).find((k) => k.startsWith(p + '#') || k === p);
  const rescueFonts = (inst) => {
    for (const t of inst.findAll((n) => n.type === 'TEXT')) {
      if (t.fontName.family === 'Inter' || t.hasMissingFont) {
        const style = ['Regular', 'Medium', 'SemiBold', 'Bold'].includes(t.fontName.style) ? t.fontName.style : 'Medium';
        t.fontName = { family: 'Plus Jakarta Sans', style };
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
        try {
          inst.setProperties(mapped);
        } catch (e) {
          inst.name += ' [PROPS FAILED: ' + e.message.slice(0, 40) + ']';
        }
      }
      rescueFonts(inst);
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
  const col = (parent, gap, pt, pb, pad) => {
    const c = figma.createFrame();
    c.name = 'Column';
    c.fills = [];
    parent.appendChild(c);
    c.layoutMode = 'VERTICAL';
    c.itemSpacing = gap;
    c.paddingLeft = pad ?? 20;
    c.paddingRight = pad ?? 20;
    c.paddingTop = pt ?? 0;
    c.paddingBottom = pb ?? 0;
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
  const txt = (parent, chars, size, style, col_, lh) => {
    const n = figma.createText();
    n.fontName = { family: 'Plus Jakarta Sans', style };
    n.characters = chars;
    n.fontSize = size;
    n.lineHeight = { value: lh, unit: 'PIXELS' };
    bind(n, col_);
    parent.appendChild(n);
    n.layoutSizingHorizontal = 'FILL';
    n.textAutoResize = 'HEIGHT';
    return n;
  };
  /* BottomNav already contains the Composer — never add a second one. */
  const chrome = async (S, activeTab) => {
    const bar = figma.createFrame();
    bar.name = 'BottomNav + Composer';
    bar.fills = [];
    S.appendChild(bar);
    bar.layoutMode = 'VERTICAL';
    bar.paddingLeft = 12;
    bar.paddingRight = 12;
    bar.paddingBottom = 12;
    bar.layoutPositioning = 'ABSOLUTE';
    bar.resize(390, 120);
    await place(bar, '274:4721', { ActiveTab: activeTab }, 'fill');
    bar.layoutSizingVertical = 'HUG';
    bar.x = 0;
    bar.y = 844 - bar.height;
  };

  const log = [];

  /* ══ NOTIFICATIONS ══ */
  {
    const S = screen('Notifications · Catch-up', 8100);
    const head = col(S, 4, 20, 12);
    await place(head, '290:4043', { title: 'Catch-up', 'Supporting Text': '3 unread', HasText2: 'true' }, 'fill');

    const list = col(S, 0, 0, 0, 0);
    list.name = 'Nudges';
    /* THE GLYPH IS SET BY THE CALLER, not by Kind — and that is a constraint of Figma, not
       a choice. `icon` is an INSTANCE_SWAP property, and an INSTANCE_SWAP property has ONE
       default for the WHOLE component set: swapping the bound instance inside a variant
       rewrites that shared default, so all 12 variants change together. (Learned the hard
       way: a first attempt swapped per variant and left every Kind showing `calendar`,
       because the last swap won. Reverted.)

       So Kind cannot drive the glyph in Figma while the icon stays a swap property — and
       keeping it a swap property is right, since it is what lets a designer change one
       instance. `components/nav/nudge-row.tsx` resolves the same map in code via KIND_ICON;
       this is the Figma-side equivalent, applied where the row is placed.

       Ids resolved live via getMainComponentAsync, never inferred from id arithmetic. */
    const GLYPH = {
      budget_over: '38:32104', //       warning-2
      budget_projection: '38:32536', // chart
      new_subscription: '38:24429', //  wallet-3
      monthly_recap: '38:29881', //     document-text
      debt_due: '38:30638', //          calendar
      debt_overdue: '38:32104', //      warning-2 — an overdue debt IS a warning; inventing a
      //                                distinct glyph just to avoid a repeat is decoration.
      //                                Two kinds may share a glyph; none may carry a false one.
    };
    const NUDGES = [
      { Kind: 'budget_over', State: 'Unread', title: 'Dining is over for August', body: 'You have spent ₦21,500 of ₦18,000. Two weeks left.', timestamp: '2h' },
      { Kind: 'new_subscription', State: 'Unread', title: 'A new subscription started', body: 'Spotify, ₦1,300 a month, first charge Aug 5.', timestamp: '5h' },
      { Kind: 'debt_due', State: 'Unread', title: 'Tunde owes you ₦25,000', body: 'Due tomorrow. Want me to draft a reminder?', timestamp: '1d' },
      { Kind: 'budget_projection', State: 'Read', title: 'Transport is trending down', body: 'On pace for ₦26,000 — ₦9,000 less than July.', timestamp: '3d' },
      { Kind: 'monthly_recap', State: 'Read', title: 'July, in one line', body: 'You spent ₦195,400 and saved ₦40,000.', timestamp: 'Aug 1' },
    ];
    for (let i = 0; i < NUDGES.length; i++) {
      const row = await place(list, '292:4254', NUDGES[i], 'fill');
      /* Swap on the INSTANCE, which is per-instance and does not touch the shared default. */
      const g = GLYPH[NUDGES[i].Kind];
      if (g) {
        const rdefs = row.mainComponent?.parent?.componentPropertyDefinitions
          || row.mainComponent?.componentPropertyDefinitions || {};
        const k = Object.keys(rdefs).find((x) => x.startsWith('icon#'));
        if (k) {
          try { row.setProperties({ [k]: g }); } catch (e) { row.name += ' [icon swap failed]'; }
        } else {
          row.name += ' [no icon prop]';
        }
      }
      if (i < NUDGES.length - 1) await place(list, '173:2039', null, 'fill');
    }
    grow(S);
    await chrome(S, 'Home');
    log.push(`${S.name} nudges=${NUDGES.length}`);
  }

  /* ══ SETTINGS ══ */
  {
    const S = screen('Settings · Profile', 8550);
    const head = col(S, 4, 20, 16);
    await place(head, '290:4043', { title: 'You', 'Supporting Text': 'emmanuel@spry.app', HasText2: 'true' }, 'fill');

    /* Toggles first, and only four of them. A settings screen for a coach app should be
       about what the coach is allowed to do — not a dumping ground of switches. */
    const rows = col(S, 0, 0, 0);
    rows.name = 'Toggles';
    const TOGGLES = [
      ['Read my bank alerts', 'On'],
      ['Nudge me when I am off track', 'On'],
      ['Weekly recap', 'On'],
      ['Let the coach act without asking', 'Off'],
    ];
    for (let i = 0; i < TOGGLES.length; i++) {
      const r = figma.createFrame();
      r.name = 'SettingRow';
      r.fills = [];
      rows.appendChild(r);
      r.layoutMode = 'HORIZONTAL';
      r.counterAxisAlignItems = 'CENTER';
      r.itemSpacing = 12;
      r.paddingTop = 14;
      r.paddingBottom = 14;
      r.layoutSizingHorizontal = 'FILL';
      r.layoutSizingVertical = 'HUG';
      txt(r, TOGGLES[i][0], 15, 'Medium', 'text', 22);
      const tg = await place(r, '150:1289', { State: TOGGLES[i][1] });
      tg.layoutSizingHorizontal = 'HUG';
      if (i < TOGGLES.length - 1) await place(rows, '173:2039', null, 'fill');
    }

    const more = col(S, 0, 8, 0);
    more.name = 'Links';
    for (const label of ['Manage subscription', 'Export my data', 'Sign out']) {
      const r = figma.createFrame();
      r.name = 'LinkRow';
      r.fills = [];
      more.appendChild(r);
      r.layoutMode = 'HORIZONTAL';
      r.counterAxisAlignItems = 'CENTER';
      r.paddingTop = 14;
      r.paddingBottom = 14;
      r.layoutSizingHorizontal = 'FILL';
      r.layoutSizingVertical = 'HUG';
      txt(r, label, 15, 'Medium', label === 'Sign out' ? 'danger/text' : 'text', 22);
    }

    grow(S);
    await chrome(S, 'Home');
    log.push(`${S.name} toggles=${TOGGLES.length}`);
  }

  /* ══ PAYWALL ══
     A sheet over a dimmed screen, not a full page — the upgrade prompt interrupts a task,
     so the task has to stay visible behind it. */
  {
    const S = screen('Paywall · Upgrade sheet', 9000);
    S.layoutMode = 'NONE';

    const dim = figma.createRectangle();
    dim.name = 'Scrim';
    dim.resize(390, 844);
    dim.x = 0;
    dim.y = 0;
    /* BIND the scrim, do not hardcode black. Binding it once here rather than patching the
       instance afterwards is the point: an earlier pass bound the four existing scrims and
       this builder promptly recreated its own as raw #000000 the next time it ran. The fix
       has to live where the node is AUTHORED. Opacity stays on the paint — a scrim's colour
       and its strength are separate decisions, so 40% is not baked into the token. */
    const scrimVar = V['scrim'];
    dim.fills = [{ type: 'SOLID', color: { r: 0.04, g: 0.04, b: 0.043 }, opacity: 0.4 }];
    if (scrimVar) {
      const a = JSON.parse(JSON.stringify(dim.fills));
      a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', scrimVar);
      a[0].opacity = 0.4;
      dim.fills = a;
    } else {
      dim.name += ' [NO scrim TOKEN]';
    }
    S.appendChild(dim);

    const sheet = await place(S, '323:3925', null);
    /* PaywallSheet's own width is 320 — it was drawn as a component, not as a screen. A
       bottom sheet spans the full viewport width, so widen it before anchoring. */
    sheet.resize(390, sheet.height);
    sheet.x = 0;
    /* Bottom-anchored: a sheet enters from the bottom edge and must exit the same way. */
    sheet.y = 844 - sheet.height;
    log.push(`${S.name} sheet ${Math.round(sheet.width)}x${Math.round(sheet.height)} at y=${Math.round(sheet.y)}`);
  }

  const bad = [];
  for (const c of page.children) {
    if (!/^(Notifications|Settings|Paywall) /.test(c.name)) continue;
    for (const n of c.findAll((n) => /PROPS FAILED|NO SUCH PROP/.test(n.name))) bad.push(n.name.slice(0, 70));
    if (c.layoutMode === 'VERTICAL') {
      let flow = 0;
      for (const k of c.children) if (k.layoutPositioning !== 'ABSOLUTE') flow += k.height;
      log.push(`${c.name} flow ${Math.round(flow)}/844${flow > 844 ? ' OVERFLOW' : ''}`);
    }
  }
  log.push(bad.length ? 'ISSUES: ' + bad.join(' | ') : 'all property writes OK');
  return JSON.stringify(log);
})();
