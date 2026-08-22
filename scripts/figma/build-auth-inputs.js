(async () => {
  /* AUTH INPUT STEPS — the screens that were missing. `Intro + auth` is only the
     entry point; tapping "Continue with email" has to land somewhere.

     PERSISTENT SHEET pattern, read from the 39s recording (see TASTE.md → "The
     sheet-auth flow, end to end"): ONE sheet whose CONTENT swaps per step, not four
     modals. The container stays put and its height animates to fit, so the whole
     thing reads as one continuous conversation.

     Three frames here are the three CONTENT STATES of that one sheet:
       2a  Email       one field, its own hint, Next
       2b  Code        four boxes, inline validation
       2c  Password    one field, the length rule stated plainly

     Shared chrome on every step:
       · segmented step bar at the very top of the SCREEN, outside the sheet — it
         survives every step, which is what makes the set feel finite
       · back + close in the sheet header, left and right of a centred title. Back
         moves within the flow; close abandons it. Two different escapes.

     ── OTP MOTION (from the 3.4s recording, minus two things) ──
     The active box carries an ACCENT BORDER that TRAVELS as digits land — it moves,
     it is not redrawn per box. On the fourth digit the row lifts as one object and
     MERGES into a single circle carrying a tick.

     NO GLOW. The reference blooms orange into a full-screen haze; that is decoration,
     it lands in SLOP.md's "near-black with one acid accent", and on a money app a
     spreading glow reads as an alarm.
     ROUND, NOT SQUARE. House rule: tick-circle, never tick-square.
     NO GREEN. The reference fills the boxes green on success; Spry never colours
     state green — the merge-to-circle IS the success signal.

     Timings, all from app/globals.css:
       ring travel      160ms  --duration-fast    ease-out
       digit land       100ms  --duration-press   ease-out   (opacity + scale 0.9→1)
       row lift + merge 300ms  --duration-slow    --motion-ease-in-out
       title cross-fade 200ms  --duration-base    ease
     Reduced motion: the merge becomes a cross-fade; the ring still moves. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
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
  const bk = (p) => Object.keys(BUTTON.componentPropertyDefinitions).find((k) => k.startsWith(p));
  const ik = (p) => Object.keys(INPUT.componentPropertyDefinitions).find((k) => k.startsWith(p));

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
  const sp = (parent, h, name) => {
    const r = figma.createFrame();
    r.name = name || 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };

  /* One screen = the sheet at one step. */
  const screen = async (name, x, step, title) => {
    const S = figma.createFrame();
    S.name = name;
    S.resize(390, 844);
    S.layoutMode = 'VERTICAL';
    S.primaryAxisSizingMode = 'FIXED';
    S.counterAxisSizingMode = 'FIXED';
    S.primaryAxisAlignItems = 'MAX'; /* sheet meets the bottom edge */
    S.itemSpacing = 0;
    S.paddingTop = 20;
    S.paddingLeft = 20;
    S.paddingRight = 20;
    S.clipsContent = true;
    bind(S, 'bg');
    page.appendChild(S);
    S.x = x;
    S.y = 0;

    /* Step bar — OUTSIDE the sheet, at the top of the screen. */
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
      bind(seg, i < step ? 'text' : 'border-strong');
      bar.appendChild(seg);
      seg.layoutSizingHorizontal = 'FILL';
    }

    /* The art region above the sheet — user-supplied, so a labelled placeholder. */
    const art = figma.createFrame();
    art.name = 'Art / placeholder';
    art.resize(350, 100);
    art.fills = [];
    S.appendChild(art);
    art.layoutSizingHorizontal = 'FILL';
    art.layoutGrow = 1;

    /* The sheet. Negative margins so it spans the full width despite the screen's
       own 20px padding — it must meet both edges. */
    const sheet = figma.createFrame();
    sheet.name = 'Sheet';
    sheet.layoutMode = 'VERTICAL';
    sheet.itemSpacing = 0;
    sheet.paddingLeft = 20;
    sheet.paddingRight = 20;
    sheet.paddingTop = 10;
    sheet.paddingBottom = 24;
    sheet.topLeftRadius = 28;
    sheet.topRightRadius = 28;
    bind(sheet, 'bg-elevated');
    S.appendChild(sheet);
    sheet.layoutSizingHorizontal = 'FILL';
    sheet.layoutSizingVertical = 'HUG';

    const grip = figma.createFrame();
    grip.name = 'GrabHandle';
    grip.resize(36, 4);
    grip.cornerRadius = 999;
    bind(grip, 'border-strong');
    sheet.appendChild(grip);
    grip.layoutAlign = 'CENTER';

    sp(sheet, 12);

    /* Header: back · title · close. */
    const head = figma.createFrame();
    head.name = 'SheetHeader';
    head.layoutMode = 'HORIZONTAL';
    head.itemSpacing = 8;
    head.counterAxisAlignItems = 'CENTER';
    head.fills = [];
    sheet.appendChild(head);
    head.layoutSizingHorizontal = 'FILL';
    head.layoutSizingVertical = 'HUG';

    const backBtn = figma.createFrame();
    backBtn.name = 'Back';
    backBtn.resize(32, 32);
    backBtn.layoutMode = 'HORIZONTAL';
    backBtn.primaryAxisAlignItems = 'CENTER';
    backBtn.counterAxisAlignItems = 'CENTER';
    backBtn.cornerRadius = 999;
    bind(backBtn, 'surface-2');
    head.appendChild(backBtn);
    await icon(backBtn, '38:26227', 16, 'text'); /* arrow-left */

    const ht = t(head, title, 15, 'Plus Jakarta Sans', 'SemiBold', 'text', 20, 0, 'CENTER');

    const closeBtn = figma.createFrame();
    closeBtn.name = 'Close';
    closeBtn.resize(32, 32);
    closeBtn.layoutMode = 'HORIZONTAL';
    closeBtn.primaryAxisAlignItems = 'CENTER';
    closeBtn.counterAxisAlignItems = 'CENTER';
    closeBtn.cornerRadius = 999;
    bind(closeBtn, 'surface-2');
    head.appendChild(closeBtn);
    await icon(closeBtn, '38:32285', 16, 'text'); /* close-circle */

    sp(sheet, 18);
    return { S, sheet };
  };

  const field = (parent, label, valueText, helper) => {
    const iv =
      INPUT.children.find((c) => /Type=Text, State=Default/.test(c.name)) || INPUT.defaultVariant;
    const inst = iv.createInstance();
    inst.name = 'Input / ' + label;
    parent.appendChild(inst);
    inst.layoutSizingHorizontal = 'FILL';
    const props = {
      [ik('label')]: label,
      /* `value`, not `placeholder` — Input's State=Default renders the value layer,
         so placeholder never shows at rest. Task #65 tracks the component fix. */
      [ik('value')]: valueText,
      [ik('hasLeadingIcon')]: false,
      [ik('hasTrailingIcon')]: false,
      [ik('hasHelperText')]: Boolean(helper),
    };
    if (helper) props[ik('helperText')] = helper;
    try {
      inst.setProperties(props);
    } catch (e) {
      inst.setProperties({ [ik('label')]: label });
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
    b.setProperties({ [bk('label')]: label });
    b.layoutSizingHorizontal = 'FILL';
    return b;
  };

  /* ══════════════ 2a · Email ══════════════ */
  const A = await screen('Auth / 2a · Email', 900, 1, 'Your email');
  field(A.sheet, 'Email', 'ada@example.com', 'We’ll send a 6-digit code to confirm it’s you.');
  sp(A.sheet, 20);
  cta(A.sheet, 'Primary', 'Send the code');

  /* ══════════════ 2b · Code — the OTP row ══════════════ */
  const B = await screen('Auth / 2b · Code', 1350, 2, 'Confirmation code');

  const boxes = figma.createFrame();
  boxes.name = 'OTPRow';
  boxes.layoutMode = 'HORIZONTAL';
  boxes.itemSpacing = 10;
  boxes.fills = [];
  B.sheet.appendChild(boxes);
  boxes.layoutSizingHorizontal = 'FILL';
  boxes.layoutSizingVertical = 'HUG';

  /* Three filled, the fourth ACTIVE — the state that shows the travelling ring.
     Border only, no glow. */
  const digits = ['6', '9', '8', ''];
  digits.forEach((d, i) => {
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

  sp(B.sheet, 12);
  t(
    B.sheet,
    'Sent to ada@example.com. It expires in 10 minutes.',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    18,
  );
  sp(B.sheet, 8);
  const resend = t(B.sheet, 'Resend the code', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent', 18);
  sp(B.sheet, 20);
  cta(B.sheet, 'Primary', 'Verify');

  /* ══════════════ 2c · Password ══════════════ */
  const C = await screen('Auth / 2c · Password', 1800, 3, 'Set a password');
  field(
    C.sheet,
    'Password',
    'At least 10 characters',
    'Length is all we ask. No symbols required.',
  );
  sp(C.sheet, 20);
  cta(C.sheet, 'Primary', 'Create account');

  return JSON.stringify({
    email: { id: A.S.id },
    code: { id: B.S.id },
    password: { id: C.S.id },
  });
})();
