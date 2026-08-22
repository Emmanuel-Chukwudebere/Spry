(async () => {
  /* Auth input steps, rebuilt on the REAL Sheet component (204:2433).

     I hand-built the grabber, the header, the title and the close button three times
     before checking. Sheet already ships all of them:
       Grabber  a 40x4 pill in a 28px band
       Header   Sheet Title + a 24px Close with twotone/close-circle
       Body     the slot content goes into
     with `title` as a real TEXT property and Type=Sheet | Modal.

     What Sheet does NOT have, and what therefore stays local:
       · a BACK control. The header is title + close only, because a Sheet is a
         single surface — back belongs to a multi-step flow, which is this screen's
         business, not the component's. Added into the Body's first row.
       · the step bar, which sits OUTSIDE the sheet at the top of the screen.

     Everything else — persistent sheet whose content swaps per step, inline
     validation, OTP motion — is as read from the recordings. See TASTE.md. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  /* Drop the hand-rolled attempt. */
  for (const c of [...page.children]) if (/^Auth \/ 2/.test(c.name)) c.remove();

  const SHEET = await figma.getNodeByIdAsync('204:2433');
  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const INPUT = await figma.getNodeByIdAsync('146:1279');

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
  const key = (set, p) =>
    Object.keys(set.componentPropertyDefinitions || {}).find((k) => k.startsWith(p));

  const icon = async (parent, id, size, colorVar) => {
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
  const t = (parent, chars, size, fam, style, col, lh) => {
    const n = figma.createText();
    n.fontName = { family: fam, style };
    n.characters = chars;
    n.fontSize = size;
    n.lineHeight = { value: lh, unit: 'PIXELS' };
    bind(n, col);
    parent.appendChild(n);
    n.layoutSizingHorizontal = 'FILL';
    n.textAutoResize = 'HEIGHT';
    return n;
  };
  const sp = (parent, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };

  const screen = async (name, x, step, title) => {
    const S = figma.createFrame();
    S.name = name;
    S.resize(390, 844);
    S.layoutMode = 'VERTICAL';
    S.primaryAxisSizingMode = 'FIXED';
    S.counterAxisSizingMode = 'FIXED';
    S.primaryAxisAlignItems = 'MAX';
    S.itemSpacing = 0;
    S.paddingTop = 20;
    S.clipsContent = true;
    bind(S, 'bg');
    page.appendChild(S);
    S.x = x;
    S.y = 0;

    /* Step bar — outside the sheet, top of screen, survives every step. */
    const barWrap = figma.createFrame();
    barWrap.name = 'StepBarWrap';
    barWrap.layoutMode = 'HORIZONTAL';
    barWrap.itemSpacing = 6;
    barWrap.paddingLeft = 20;
    barWrap.paddingRight = 20;
    barWrap.fills = [];
    S.appendChild(barWrap);
    barWrap.layoutSizingHorizontal = 'FILL';
    barWrap.layoutSizingVertical = 'HUG';
    for (let i = 0; i < 3; i++) {
      const seg = figma.createFrame();
      seg.name = 'seg-' + (i + 1);
      seg.resize(10, 3);
      seg.cornerRadius = 999;
      bind(seg, i < step ? 'text' : 'border-strong');
      barWrap.appendChild(seg);
      seg.layoutSizingHorizontal = 'FILL';
    }

    /* Art region above the sheet — user-supplied. */
    const art = figma.createFrame();
    art.name = 'Art / placeholder';
    art.resize(390, 100);
    art.fills = [];
    S.appendChild(art);
    art.layoutSizingHorizontal = 'FILL';
    art.layoutGrow = 1;

    /* THE REAL SHEET. Type=Sheet, title via its own property. */
    const sv = SHEET.children.find((c) => /Type=Sheet/.test(c.name)) || SHEET.defaultVariant;
    const sheet = sv.createInstance();
    sheet.name = 'Sheet';
    S.appendChild(sheet);
    sheet.layoutSizingHorizontal = 'FILL';
    const kTitle = key(SHEET, 'title');
    if (kTitle) sheet.setProperties({ [kTitle]: title });

    /* The user added a real SLOT (`Body#440:3`), and a SLOT node ACCEPTS CHILDREN
       directly — verified by probe: appendChild into it returns OK even though the
       slot lives inside an instance. That is the whole point of a slot, and it is why
       the earlier "Cannot move node" error disappeared.

       So content goes straight in. No stacking beneath, no setProperties with a node
       (which the API rejects: it takes values, not nodes). */
    const body = sheet.findOne((n) => n.name === 'Body');
    if (body) {
      body.layoutMode = 'VERTICAL';
      body.itemSpacing = 0;
      body.paddingTop = 4;
      body.paddingBottom = 8;
      body.layoutSizingHorizontal = 'FILL';
      body.layoutSizingVertical = 'HUG';
    }
    return { S, sheet, body };
  };

  const field = (parent, label, valueText, helper) => {
    const iv =
      INPUT.children.find((c) => /Type=Text, State=Default/.test(c.name)) || INPUT.defaultVariant;
    const inst = iv.createInstance();
    inst.name = 'Input / ' + label;
    parent.appendChild(inst);
    inst.layoutSizingHorizontal = 'FILL';
    const props = {
      [key(INPUT, 'label')]: label,
      /* `value`, not `placeholder` — State=Default renders the value layer. Task #65. */
      [key(INPUT, 'value')]: valueText,
      [key(INPUT, 'hasLeadingIcon')]: false,
      [key(INPUT, 'hasTrailingIcon')]: false,
      [key(INPUT, 'hasHelperText')]: Boolean(helper),
    };
    if (helper) props[key(INPUT, 'helperText')] = helper;
    try {
      inst.setProperties(props);
    } catch (e) {
      inst.setProperties({ [key(INPUT, 'label')]: label });
    }
    return inst;
  };
  const cta = (parent, style, label) => {
    const v = BUTTON.children.find(
      (c) =>
        new RegExp('Style=' + style).test(c.name) &&
        /Size=Large/.test(c.name) &&
        /State=Default/.test(c.name),
    );
    const b = v.createInstance();
    b.name = 'CTA / ' + label;
    parent.appendChild(b);
    b.setProperties({ [key(BUTTON, 'label')]: label });
    b.layoutSizingHorizontal = 'FILL';
    return b;
  };
  /* Back lives in the BODY, not the header — Sheet's header is title + close, and a
     Sheet is one surface: back belongs to the multi-step flow around it. */
  const backRow = async (parent) => {
    const row = figma.createFrame();
    row.name = 'BackRow';
    row.layoutMode = 'HORIZONTAL';
    row.itemSpacing = 6;
    row.counterAxisAlignItems = 'CENTER';
    row.paddingTop = 2;
    row.paddingBottom = 10;
    row.fills = [];
    parent.appendChild(row);
    row.layoutSizingHorizontal = 'HUG';
    row.layoutSizingVertical = 'HUG';
    await icon(row, '38:26227', 16, 'text-muted');
    const l = t(row, 'Back', 13, 'Plus Jakarta Sans', 'SemiBold', 'text-muted', 18);
    l.layoutSizingHorizontal = 'HUG';
    return row;
  };

  /* ══════ 2a · Email ══════ */
  const A = await screen('Auth / 2a · Email', 900, 1, 'Your email');
  field(A.body, 'Email', 'ada@example.com', 'We’ll send a 6-digit code to confirm it’s you.');
  sp(A.body, 20);
  cta(A.body, 'Primary', 'Send the code');

  /* ══════ 2b · Code ══════ */
  const B = await screen('Auth / 2b · Code', 1350, 2, 'Confirmation code');
  await backRow(B.body);

  const boxes = figma.createFrame();
  boxes.name = 'OTPRow';
  boxes.layoutMode = 'HORIZONTAL';
  boxes.itemSpacing = 10;
  boxes.fills = [];
  B.body.appendChild(boxes);
  boxes.layoutSizingHorizontal = 'FILL';
  boxes.layoutSizingVertical = 'HUG';

  /* Three filled, the fourth ACTIVE — the state that shows the travelling ring.
     Border only: NO glow (the reference's orange bloom is decoration and reads as an
     alarm on a money app). */
  ['6', '9', '8', ''].forEach((d, i) => {
    const box = figma.createFrame();
    box.name = i === 3 ? 'OTPBox / active' : 'OTPBox / filled';
    box.resize(10, 56);
    box.cornerRadius = 14;
    box.layoutMode = 'HORIZONTAL';
    box.primaryAxisAlignItems = 'CENTER';
    box.counterAxisAlignItems = 'CENTER';
    bind(box, 'bg');
    box.strokes = [];
    bind(box, i === 3 ? 'accent' : 'border', true);
    box.strokeWeight = i === 3 ? 2 : 1;
    boxes.appendChild(box);
    box.layoutSizingHorizontal = 'FILL';
    if (d) {
      const n = figma.createText();
      n.fontName = { family: 'Syne', style: 'Bold' };
      n.characters = d;
      n.fontSize = 22;
      n.lineHeight = { value: 26, unit: 'PIXELS' };
      bind(n, 'text');
      box.appendChild(n);
    }
  });

  sp(B.body, 12);
  t(
    B.body,
    'Sent to ada@example.com. It expires in 10 minutes.',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    18,
  );
  sp(B.body, 8);
  t(B.body, 'Resend the code', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent', 18);
  sp(B.body, 20);
  cta(B.body, 'Primary', 'Verify');

  /* ══════ 2c · Password ══════ */
  const C = await screen('Auth / 2c · Password', 1800, 3, 'Set a password');
  await backRow(C.body);
  field(C.body, 'Password', 'At least 10 characters', 'Length is all we ask. No symbols required.');
  sp(C.body, 20);
  cta(C.body, 'Primary', 'Create account');

  return JSON.stringify({
    email: A.S.id,
    code: B.S.id,
    password: C.S.id,
    usedSheetComponent: true,
    sheetTitleProp: key(SHEET, 'title'),
  });
})();
