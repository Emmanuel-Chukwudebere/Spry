(async () => {
  /* Auth, rebuilt on the BOTTOM-SHEET pattern from the 21 references
     (.claude/design/TASTE.md → "Auth + onboarding aesthetic").

     What changed from the first attempt, and why:
       · the first build was a top-aligned full-page form. That put the first field
         furthest from the thumb and left the bottom of the screen empty — the QA
         pass called it "floating rather than anchored" before the references
         explained why. Content now lives in the LOWER THIRD, in a sheet meeting the
         bottom edge, so everything interactive is in reach one-handed.
       · the top two-thirds is ATMOSPHERE: a soft gradient field with nothing to
         read. Built from Spry's own accent blue and neutrals — the reference
         gradients are those brands, not this one.
       · ONE filled pill per sheet; the secondary is a text link, never a second
         button competing for the same weight.
       · Check-your-inbox leads with "Open email app" — the user's next step is in
         another app, so hand them there. Resend drops to a link.

     Three frames: sign up, check inbox, sign in. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  /* Clear the previous top-aligned auth attempt — it is superseded, and leaving both
     would make the board ambiguous about which is current. */
  for (const c of [...page.children]) {
    if (/^Onboarding \/ 0/.test(c.name)) c.remove();
  }

  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const INPUT = await figma.getNodeByIdAsync('146:1279');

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
  const bk = (p) => Object.keys(BUTTON.componentPropertyDefinitions).find((k) => k.startsWith(p));
  const ik = (p) => Object.keys(INPUT.componentPropertyDefinitions).find((k) => k.startsWith(p));

  /* The atmospheric field. A gradient cannot be variable-bound in Figma, so the stops
     are the resolved token values — recorded here rather than invented:
       accent  #2e6bff   bg  #ffffff   surface-2 (light neutral) for the fade
     Soft, low-contrast, out of focus: it is a ground, not an image. */
  const ATMOSPHERE = {
    type: 'GRADIENT_LINEAR',
    gradientTransform: [
      [0.72, 0.62, -0.14],
      [-0.42, 0.86, 0.12],
    ],
    gradientStops: [
      { position: 0, color: { r: 0.18, g: 0.42, b: 1, a: 0.55 } },
      { position: 0.42, color: { r: 0.42, g: 0.58, b: 1, a: 0.28 } },
      { position: 0.78, color: { r: 0.97, g: 0.97, b: 0.98, a: 1 } },
      { position: 1, color: { r: 1, g: 1, b: 1, a: 1 } },
    ],
  };

  const screen = (name, x) => {
    const S = figma.createFrame();
    S.name = name;
    S.resize(390, 844);
    S.layoutMode = 'VERTICAL';
    S.primaryAxisSizingMode = 'FIXED';
    S.counterAxisSizingMode = 'FIXED';
    S.primaryAxisAlignItems = 'MAX'; /* push the sheet to the bottom edge */
    S.itemSpacing = 0;
    S.clipsContent = true;
    S.fills = [ATMOSPHERE];
    page.appendChild(S);
    S.x = x;
    S.y = 0;
    return S;
  };

  /* The sheet: rounded top corners only, meeting the bottom edge. */
  const sheet = (S) => {
    const sh = figma.createFrame();
    sh.name = 'Sheet';
    sh.layoutMode = 'VERTICAL';
    sh.itemSpacing = 0;
    sh.paddingLeft = 20;
    sh.paddingRight = 20;
    sh.paddingTop = 10;
    sh.paddingBottom = 28;
    sh.topLeftRadius = 28;
    sh.topRightRadius = 28;
    bind(sh, 'bg');
    S.appendChild(sh);
    sh.layoutSizingHorizontal = 'FILL';
    sh.layoutSizingVertical = 'HUG';

    /* Grab handle — says "draggable" before the user tries, and gives the sheet a
       top edge that is not a border. */
    const grip = figma.createFrame();
    grip.name = 'GrabHandle';
    grip.resize(36, 4);
    grip.cornerRadius = 999;
    bind(grip, 'border-strong');
    sh.appendChild(grip);
    grip.layoutAlign = 'CENTER';
    return sh;
  };

  const sp = (parent, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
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
  const btn = (parent, style, label, name) => {
    const v = BUTTON.children.find(
      (c) =>
        new RegExp('Style=' + style).test(c.name) &&
        /Size=Large/.test(c.name) &&
        /State=Default/.test(c.name),
    );
    const b = v.createInstance();
    b.name = name || 'CTA / ' + label;
    parent.appendChild(b);
    b.setProperties({ [bk('label')]: label });
    b.layoutSizingHorizontal = 'FILL';
    return b;
  };
  const field = (parent, label, valueText, helper) => {
    const iv =
      INPUT.children.find((c) => /Type=Text, State=Default/.test(c.name)) ||
      INPUT.defaultVariant;
    const inst = iv.createInstance();
    inst.name = 'Input / ' + label;
    parent.appendChild(inst);
    inst.layoutSizingHorizontal = 'FILL';
    const props = {
      [ik('label')]: label,
      /* `value`, not `placeholder`: Input's State=Default renders the value layer, so
         placeholder never shows at rest. See task #65 — this is the workaround, not
         the fix. */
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
  /* Secondary action as a LINK, not a button — the references are consistent that a
     second pill competes with the first. */
  const link = (parent, chars) => {
    const n = t(parent, chars, 14, 'Plus Jakarta Sans', 'SemiBold', 'accent', 20, 0, 'CENTER');
    n.name = 'Link / ' + chars.slice(0, 20);
    return n;
  };

  /* ══════════════ 1 · Sign up ══════════════ */
  const A = screen('Auth / 1 · Sign up', 0);
  const shA = sheet(A);
  sp(shA, 18);
  t(shA, 'Your money,\nfinally making sense.', 30, 'Syne', 'ExtraBold', 'text', 34, -3);
  sp(shA, 8);
  t(
    shA,
    'Forward an alert, snap a receipt, or just say it.',
    15,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    22,
  );
  sp(shA, 22);
  btn(shA, 'Ink', 'Continue with Google', 'CTA / Google');
  sp(shA, 10);
  btn(shA, 'Ghost', 'Continue with email', 'CTA / Email');
  sp(shA, 16);
  link(shA, 'I already have an account');

  /* ══════════════ 2 · Check your inbox ══════════════
     Exists because verification is ON. Primary hands the user to their email app —
     that is where the next step actually is. */
  const B = screen('Auth / 2 · Check your inbox', 450);
  const shB = sheet(B);
  sp(shB, 18);
  t(shB, 'Check your inbox.', 30, 'Syne', 'ExtraBold', 'text', 34, -3);
  sp(shB, 8);
  t(
    shB,
    'We sent a link to ada@example.com. Tap it and you’re in.',
    15,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    22,
  );
  sp(shB, 22);
  btn(shB, 'Primary', 'Open email app', 'CTA / Open email');
  sp(shB, 16);
  link(shB, 'Resend the link');
  sp(shB, 6);
  t(
    shB,
    'Wrong address? Use a different email.',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-faint',
    18,
    0,
    'CENTER',
  );

  /* ══════════════ 3 · Sign in ══════════════ */
  const C = screen('Auth / 3 · Sign in', 900);
  const shC = sheet(C);
  sp(shC, 18);
  t(shC, 'Welcome back.', 30, 'Syne', 'ExtraBold', 'text', 34, -3);
  sp(shC, 20);
  field(shC, 'Email', 'you@example.com');
  sp(shC, 14);
  field(shC, 'Password', 'Your password');
  sp(shC, 10);
  const forgot = t(
    shC,
    'Forgot your password?',
    13,
    'Plus Jakarta Sans',
    'SemiBold',
    'accent',
    18,
  );
  sp(shC, 20);
  btn(shC, 'Primary', 'Sign in');
  sp(shC, 16);
  link(shC, 'New here? Create an account');

  return JSON.stringify({
    signup: { id: A.id, sheetH: Math.round(shA.height) },
    inbox: { id: B.id, sheetH: Math.round(shB.height) },
    signin: { id: C.id, sheetH: Math.round(shC.height) },
  });
})();
