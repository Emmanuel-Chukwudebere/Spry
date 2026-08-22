(async () => {
  /* Onboarding — Sign up. Design-Brief §6.1.1: "Welcome — bold value line, [Get
     started]. Sign up (email/password; design social-auth slots for later)."

     Google is NOT a "slot for later" here: email verification is ON (user decision),
     which means an email/password signup costs the user a trip to their inbox before
     they can continue. Google skips that entirely, so it leads. The brief's own §6
     preamble says its layouts are suggestions that may be bettered; the feature set
     is what is fixed, and both methods ship.

     Password rules per lib/auth/actions.ts: MIN_PASSWORD = 10, LENGTH ONLY, no
     composition rules. So the hint says one true thing instead of a list of
     character classes nobody reads. */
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
  const pk = (set, p) =>
    Object.keys(set.componentPropertyDefinitions).find((k) => k.startsWith(p));

  const S = figma.createFrame();
  S.name = 'Onboarding / 0 · Sign up';
  S.resize(390, 844);
  S.layoutMode = 'VERTICAL';
  S.primaryAxisSizingMode = 'FIXED';
  S.counterAxisSizingMode = 'FIXED';
  S.paddingLeft = 20;
  S.paddingRight = 20;
  S.paddingTop = 20;
  S.paddingBottom = 16;
  S.itemSpacing = 0;
  S.clipsContent = true;
  bind(S, 'bg');
  page.appendChild(S);
  S.x = -450;
  S.y = 0;

  const sp = (h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    S.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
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

  /* --- the value line. Straight from the landing page, so the site and the app
         tell one story rather than two. --- */
  sp(28);
  t(S, 'Your money, finally making sense.', 34, 'Syne', 'ExtraBold', 'text', 38, -3);
  sp(10);
  t(
    S,
    'Forward an alert, snap a receipt, or just say it. Spry does the rest.',
    16,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    24,
  );
  sp(36);

  /* --- Google first: with email verification ON, an email signup costs a trip to
         the inbox before the user can continue. Ink, not Primary — this is a
         provider button, and the blue Primary belongs to Spry's own action below. --- */
  const gBtn = BUTTON.children
    .find(
      (c) =>
        /Style=Ink/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
    )
    .createInstance();
  gBtn.name = 'CTA / Google';
  S.appendChild(gBtn);
  gBtn.setProperties({ [pk(BUTTON, 'label')]: 'Continue with Google' });
  gBtn.layoutSizingHorizontal = 'FILL';

  sp(20);

  /* --- the divider. A hairline with a word, so the two routes read as equal
         alternatives rather than a primary and a fallback. --- */
  const div = figma.createFrame();
  div.name = 'Divider';
  div.layoutMode = 'HORIZONTAL';
  div.itemSpacing = 12;
  div.counterAxisAlignItems = 'CENTER';
  div.fills = [];
  S.appendChild(div);
  div.layoutSizingHorizontal = 'FILL';
  div.layoutSizingVertical = 'HUG';
  for (const side of ['L', 'R']) {
    const line = figma.createFrame();
    line.name = 'rule-' + side;
    line.resize(10, 1);
    bind(line, 'border');
    div.appendChild(line);
    line.layoutSizingHorizontal = 'FILL';
  }
  const or = t(div, 'or', 13, 'Plus Jakarta Sans', 'Regular', 'text-faint', 18);
  or.layoutSizingHorizontal = 'HUG';
  /* Reorder so the label sits between the rules. */
  div.insertChild(1, or);

  sp(20);

  /* --- email + password --- */
  const field = async (label, placeholder, hint) => {
    const wrap = figma.createFrame();
    wrap.name = 'Field / ' + label;
    wrap.layoutMode = 'VERTICAL';
    wrap.itemSpacing = 6;
    wrap.fills = [];
    S.appendChild(wrap);
    wrap.layoutSizingHorizontal = 'FILL';
    wrap.layoutSizingVertical = 'HUG';

    /* Input owns its own label, placeholder AND helperText as real properties — no
       hand-drawn label or hint beside it, which would duplicate the component and
       drift from it the moment either changes. */
    const iv =
      INPUT.children.find((c) => /Type=Text, State=Default/.test(c.name)) ||
      INPUT.defaultVariant;
    const inst = iv.createInstance();
    inst.name = 'Input / ' + label;
    wrap.appendChild(inst);
    inst.layoutSizingHorizontal = 'FILL';

    const props = {};
    const kLabel = pk(INPUT, 'label');
    const kPh = pk(INPUT, 'placeholder');
    const kHelp = pk(INPUT, 'helperText');
    const kHasHelp = pk(INPUT, 'hasHelperText');
    if (kLabel) props[kLabel] = label;
    if (kPh) props[kPh] = placeholder;
    if (hint && kHelp) props[kHelp] = hint;
    if (kHasHelp) props[kHasHelp] = Boolean(hint);
    try {
      inst.setProperties(props);
    } catch (e) {
      /* Fall back to just the label, so a property-name change degrades rather
         than throwing mid-build. */
      if (kLabel) inst.setProperties({ [kLabel]: label });
    }
    return wrap;
  };

  await field('Email', 'you@example.com', null);
  sp(16);
  /* MIN_PASSWORD is 10 and length is the ONLY rule (lib/auth/actions.ts). Saying so
     plainly beats a list of character classes the code does not enforce. */
  await field('Password', 'At least 10 characters', 'Length is all we ask. No symbols required.');

  sp(24);

  const cta = BUTTON.children
    .find(
      (c) =>
        /Style=Primary/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
    )
    .createInstance();
  cta.name = 'CTA / Create account';
  S.appendChild(cta);
  cta.setProperties({ [pk(BUTTON, 'label')]: 'Create account' });
  cta.layoutSizingHorizontal = 'FILL';

  const grow = figma.createFrame();
  grow.name = 'Grow';
  grow.resize(10, 10);
  grow.fills = [];
  S.appendChild(grow);
  grow.layoutSizingHorizontal = 'FILL';
  grow.layoutGrow = 1;

  /* --- the verification promise, stated up front. A user who knows the email is
         coming does not read the inbox trip as a dead end. --- */
  const foot = t(
    S,
    'We’ll send a link to confirm it’s you. Already have an account? Sign in.',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    18,
  );
  foot.textAlignHorizontal = 'CENTER';

  return JSON.stringify({
    id: S.id,
    instances: S.findAll((n) => n.type === 'INSTANCE').length,
    h: Math.round(S.height),
  });
})();
