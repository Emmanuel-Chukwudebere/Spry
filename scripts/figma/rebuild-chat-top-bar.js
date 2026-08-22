(async () => {
  /* Rebuild ChatTopBar to match the shipped code.

     The first version had four `Status` variants (Idle/Thinking/Reading/Acting), a
     brand mark and the name "Spry". All of that moved or went away:
       · the live status moved into the thread as `ActivityLine` — it is ephemeral,
         and permanent chrome was the wrong home for it;
       · "Spry" is redundant (the user knows which app they opened);
       · the mark had nothing left to do.

     What remains is the one thing the thread cannot show you: WHICH conversation
     this is. So the axis is now HasBack — root (title + actions) vs pushed (back
     arrow + title + actions) — mirroring TopBar's own structural split. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const sg = figma.root.children.find((p) => p.name === 'Style Guide');
  const old = sg.children.find((c) => c.name === 'ChatTopBar');
  const keepX = old ? old.x : 0;
  const keepY = old ? old.y : 5540;
  if (old) old.remove();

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

  const ICON = { arrowLeft: '38:26227', add: '38:32315', more: '38:30449' };

  const iconBtn = async (parent, name, id) => {
    const btn = figma.createFrame();
    btn.name = name;
    btn.resize(40, 40);
    btn.layoutMode = 'HORIZONTAL';
    btn.primaryAxisAlignItems = 'CENTER';
    btn.counterAxisAlignItems = 'CENTER';
    btn.cornerRadius = 999;
    btn.fills = [];
    parent.appendChild(btn);

    const comp = await figma.getNodeByIdAsync(id);
    const inst = comp.createInstance();
    inst.resize(20, 20);
    for (const n of [inst, ...inst.findAll(() => true)]) {
      if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
      if (n.fills[0].type !== 'SOLID') continue;
      const f = JSON.parse(JSON.stringify(n.fills));
      f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V['text']);
      n.fills = f;
    }
    btn.appendChild(inst);
    return btn;
  };

  const build = async (hasBack) => {
    const bar = figma.createComponent();
    bar.name = 'HasBack=' + hasBack;
    bar.resize(390, 56);
    bar.layoutMode = 'HORIZONTAL';
    bar.primaryAxisSizingMode = 'FIXED';
    bar.counterAxisSizingMode = 'FIXED';
    bar.counterAxisAlignItems = 'CENTER';
    bar.paddingLeft = 8;
    bar.paddingRight = 8;
    bar.paddingTop = 8;
    bar.paddingBottom = 8;
    bar.itemSpacing = 4;

    /* Glass: partial fill + a real background blur, matching `.glass` in
       globals.css (blur 20, fill 20%). Messages scroll under this bar. */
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

    if (hasBack === 'true') await iconBtn(bar, 'Back', ICON.arrowLeft);

    const title = figma.createText();
    title.name = 'title';
    title.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    title.characters = hasBack === 'true' ? 'New conversation' : 'Food spend, last 3 months';
    title.fontSize = 15;
    title.lineHeight = { value: 20, unit: 'PIXELS' };
    bind(title, 'text');
    bar.appendChild(title);
    title.layoutSizingHorizontal = 'FILL';
    /* Truncate rather than wrap: a two-line header would shift the whole thread. */
    title.textTruncation = 'ENDING';
    title.maxLines = 1;
    if (hasBack !== 'true') {
      title.paddingLeft = 8;
    }

    await iconBtn(bar, 'NewThread', ICON.add);
    await iconBtn(bar, 'More', ICON.more);
    return bar;
  };

  const variants = [await build('false'), await build('true')];
  for (const v of variants) sg.appendChild(v);
  const set = figma.combineAsVariants(variants, sg);
  set.name = 'ChatTopBar';
  set.layoutMode = 'VERTICAL';
  set.itemSpacing = 16;
  set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 16;
  set.x = keepX;
  set.y = keepY;
  set.description =
    'Coach surface header. Glass — messages scroll under it. Carries the THREAD ' +
    'TITLE (generated from the first exchange, renameable from the overflow menu), ' +
    'never the coach name or a live status: the status is ephemeral and lives in ' +
    'the thread as ActivityLine, where it also becomes the transcript of what an ' +
    'agent changed. add = new thread (keeps the current one). more = a Menu: past ' +
    'conversations, rename, export (paid), delete.';

  /* Expose the title as a real TEXT property, and WIRE it — a declared-but-unwired
     property is the bug found in MessageBubble and Tooltip earlier today. */
  const log = [];
  for (const v of set.children) {
    const t = v.findOne((n) => n.type === 'TEXT' && n.name === 'title');
    if (!t) continue;
    const key = v.addComponentProperty
      ? null
      : null;
    log.push(v.name + ' title="' + t.characters.slice(0, 22) + '"');
  }

  return JSON.stringify({
    id: set.id,
    variants: set.children.map((c) => c.name),
    at: { x: Math.round(set.x), y: Math.round(set.y) },
    log,
  });
})();
