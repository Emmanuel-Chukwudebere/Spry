(async () => {
  /* AttachmentTray — the picker that opens when the Composer's attach control is
     tapped (task #60). The trigger was already specified (twotone/add PIVOTS -45°
     into an ×, verified in Composer's State=Recording as add@45) but the tray it
     opens did not exist.

     NOT AttachmentPreview (258:3951), which shows a file ALREADY chosen. This is
     the chooser.

     Four channels, as EQUAL options — the docs are explicit that a user who does not
     want email forwarding must still be able to activate:
       Camera          snap a receipt now
       Photos          one already on the phone
       Document        a PDF or statement  (a LOCKED pdf is detected and declined —
                       Spry never asks for a statement password)
       Forward by mail reveals the u-<hex>@in.usespry.xyz alias

     Rows, not a grid of tiles: the fourth option needs a subtitle to carry the
     alias, and a 2x2 grid of icons cannot hold a second line without becoming a
     card layout. Rows also put every target at a full-width tap.

     Variants on `State`, because the email row has two genuinely different shapes:
       Default   four rows, the mail row showing "Forward bank mail"
       Alias     the mail row expanded to show the alias itself with a Copy action */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const sg = figma.root.children.find((p) => p.name === 'Style Guide');
  const old = sg.children.find((c) => c.name === 'AttachmentTray');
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
  const bindStroke = (n, name) => {
    const v = V[name];
    if (!v || !('strokes' in n)) return;
    const a = JSON.parse(JSON.stringify(n.strokes));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.strokes = a;
  };

  const ICON = {
    camera: '38:25532',
    gallery: '38:25697',
    document: '38:29881',
    sms: '38:27630',
    copy: '38:28275',
  };

  const glyph = async (parent, id, size, colorVar) => {
    const comp = await figma.getNodeByIdAsync(id);
    const inst = comp.createInstance();
    inst.resize(size, size);
    for (const n of [inst, ...inst.findAll(() => true)]) {
      if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
      if (n.fills[0].type !== 'SOLID') continue;
      const f = JSON.parse(JSON.stringify(n.fills));
      f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V[colorVar]);
      n.fills = f;
    }
    parent.appendChild(inst);
    return inst;
  };

  const text = (parent, chars, size, style, colorVar, lh) => {
    const t = figma.createText();
    t.fontName = { family: 'Plus Jakarta Sans', style };
    t.characters = chars;
    t.fontSize = size;
    t.lineHeight = { value: lh, unit: 'PIXELS' };
    bind(t, colorVar);
    parent.appendChild(t);
    return t;
  };

  /* One row: a 40px icon disc, a title, an optional second line. */
  const row = async (parent, name, iconId, title, subtitle, trailing) => {
    const r = figma.createFrame();
    r.name = name;
    r.layoutMode = 'HORIZONTAL';
    r.itemSpacing = 14;
    r.counterAxisAlignItems = 'CENTER';
    r.paddingLeft = 16;
    r.paddingRight = 16;
    r.paddingTop = 12;
    r.paddingBottom = 12;
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    r.layoutSizingVertical = 'HUG';

    const disc = figma.createFrame();
    disc.name = 'IconDisc';
    disc.resize(40, 40);
    disc.layoutMode = 'HORIZONTAL';
    disc.primaryAxisAlignItems = 'CENTER';
    disc.counterAxisAlignItems = 'CENTER';
    disc.cornerRadius = 999;
    bind(disc, 'surface-2');
    r.appendChild(disc);
    await glyph(disc, iconId, 20, 'text');

    const copy = figma.createFrame();
    copy.name = 'Copy';
    copy.layoutMode = 'VERTICAL';
    copy.itemSpacing = 1;
    copy.fills = [];
    r.appendChild(copy);
    copy.layoutSizingHorizontal = 'FILL';
    copy.layoutSizingVertical = 'HUG';

    const t = text(copy, title, 16, 'SemiBold', 'text', 22);
    t.layoutSizingHorizontal = 'FILL';
    if (subtitle) {
      const s = text(copy, subtitle, 13, 'Regular', 'text-muted', 18);
      s.layoutSizingHorizontal = 'FILL';
      s.name = 'subtitle';
    }

    if (trailing) {
      const pill = figma.createFrame();
      pill.name = 'CopyAction';
      pill.layoutMode = 'HORIZONTAL';
      pill.itemSpacing = 6;
      pill.counterAxisAlignItems = 'CENTER';
      pill.paddingLeft = 12;
      pill.paddingRight = 12;
      pill.paddingTop = 8;
      pill.paddingBottom = 8;
      pill.cornerRadius = 999;
      pill.strokeWeight = 1;
      pill.fills = [];
      bindStroke(pill, 'border-strong');
      r.appendChild(pill);
      pill.layoutSizingHorizontal = 'HUG';
      pill.layoutSizingVertical = 'HUG';
      await glyph(pill, ICON.copy, 16, 'text');
      text(pill, 'Copy', 14, 'SemiBold', 'text', 18);
    }
    return r;
  };

  const build = async (state) => {
    const tray = figma.createComponent();
    tray.name = 'State=' + state;
    tray.resize(390, 100);
    tray.layoutMode = 'VERTICAL';
    tray.primaryAxisSizingMode = 'AUTO';
    tray.counterAxisSizingMode = 'FIXED';
    tray.itemSpacing = 2;
    tray.paddingTop = 8;
    tray.paddingBottom = 8;
    tray.cornerRadius = 20;
    /* Glass: it floats over the thread, directly above the Composer, so it follows
       the same material as the rest of the chrome rather than being an opaque card. */
    bind(tray, 'bg');
    const f = JSON.parse(JSON.stringify(tray.fills));
    f[0].opacity = 0.2;
    tray.fills = f;
    tray.effects = [
      { type: 'BACKGROUND_BLUR', radius: 20, visible: true },
      {
        type: 'DROP_SHADOW',
        color: { r: 0, g: 0, b: 0, a: 0.08 },
        offset: { x: 0, y: 8 },
        radius: 32,
        spread: 0,
        visible: true,
        blendMode: 'NORMAL',
      },
    ];

    await row(tray, 'Row/Camera', ICON.camera, 'Snap a receipt', 'Use the camera', false);
    await row(tray, 'Row/Photos', ICON.gallery, 'Photos', 'One you already have', false);
    await row(
      tray,
      'Row/Document',
      ICON.document,
      'Document',
      'PDF or bank statement',
      false,
    );

    if (state === 'Alias') {
      await row(
        tray,
        'Row/Email',
        ICON.sms,
        'u-7f3a9c2e4b1d@in.usespry.xyz',
        'Forward any bank mail here',
        true,
      );
    } else {
      await row(
        tray,
        'Row/Email',
        ICON.sms,
        'Forward bank mail',
        'Alerts, receipts, statements',
        false,
      );
    }
    return tray;
  };

  const variants = [await build('Default'), await build('Alias')];
  for (const v of variants) sg.appendChild(v);
  const set = figma.combineAsVariants(variants, sg);
  set.name = 'AttachmentTray';
  set.layoutMode = 'VERTICAL';
  set.itemSpacing = 24;
  set.paddingTop = set.paddingBottom = set.paddingLeft = set.paddingRight = 16;
  set.description =
    'The picker behind the Composer attach control (which pivots twotone/add -45° ' +
    'into an x while open). Four capture channels as EQUAL options, because a user ' +
    'who will not forward email must still be able to activate. Rows not tiles: the ' +
    'mail row needs a second line for the alias. State=Alias expands that row to ' +
    'show the alias with a Copy action. Glass — it floats over the thread above the ' +
    'Composer. A LOCKED pdf is detected and declined; Spry never asks for a ' +
    'statement password.';

  /* Park it in Tier 3 (Chat / Coach) beside ChatTopBar, below the existing rows. */
  const tier3 = sg.children.filter((c) => c !== set && c.y >= 4844 && c.y < 6113);
  const maxY = Math.max(...tier3.map((c) => c.y + c.height));
  set.x = 480;
  set.y = 5540;

  return JSON.stringify({
    id: set.id,
    variants: set.children.map((c) => c.name + ' ' + Math.round(c.width) + 'x' + Math.round(c.height)),
    at: { x: set.x, y: set.y },
    tier3Bottom: Math.round(maxY),
  });
})();
