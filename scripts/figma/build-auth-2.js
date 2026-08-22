(async () => {
  /* Auth screens 2 and 3, per docs/User-Flows.md §1 and §6.1-6.2:

       Check your inbox  — the dead-end risk of verification being ON. A user who
                           cannot find the email must have a way forward on THIS
                           screen, or they are simply stuck.
       Sign in           — the returning-user route. ONE generic failure message,
                           because lib/auth/actions.ts::classify() maps every auth
                           failure to a single code: distinguishing "wrong password"
                           from "no such account" is an enumeration oracle.

     Built from real instances (Button, Input). Frames sit left of Sign up so the
     board reads in journey order. */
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

  const screen = (name, x) => {
    const S = figma.createFrame();
    S.name = name;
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
    S.x = x;
    S.y = 0;
    return S;
  };
  const sp = (S, h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    S.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
  };
  const grow = (S) => {
    const r = figma.createFrame();
    r.name = 'Grow';
    r.resize(10, 10);
    r.fills = [];
    S.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    r.layoutGrow = 1;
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
  const btn = (S, style, label, name) => {
    const v = BUTTON.children.find(
      (c) =>
        new RegExp('Style=' + style).test(c.name) &&
        /Size=Large/.test(c.name) &&
        /State=Default/.test(c.name),
    );
    const b = v.createInstance();
    b.name = name || 'CTA / ' + label;
    S.appendChild(b);
    b.setProperties({ [bk('label')]: label });
    b.layoutSizingHorizontal = 'FILL';
    return b;
  };
  const field = (S, label, placeholder, helper) => {
    const iv =
      INPUT.children.find((c) => /Type=Text, State=Default/.test(c.name)) ||
      INPUT.defaultVariant;
    const inst = iv.createInstance();
    inst.name = 'Input / ' + label;
    S.appendChild(inst);
    inst.layoutSizingHorizontal = 'FILL';
    const props = {
      [ik('label')]: label,
      [ik('placeholder')]: placeholder,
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

  /* ══════════════ 1 · Check your inbox ══════════════
     The screen that exists because verification is ON. Its whole job is to stop
     this being a dead end: it names the address, offers a resend, and offers a
     correction — a typo'd address is the most common reason the mail never lands. */
  const A = screen('Onboarding / 0b · Check your inbox', -900);
  sp(A, 60);
  t(A, 'Check your inbox.', 34, 'Syne', 'ExtraBold', 'text', 38, -3);
  sp(A, 10);
  t(
    A,
    'We sent a link to ada@example.com. Tap it and you’re in — no password to remember on this device.',
    16,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    24,
  );
  sp(A, 28);

  /* The two ways out, in the order they are needed. Ghost, not Primary: the real
     action is in another app, and a loud button here would compete with it. */
  btn(A, 'Ghost', 'Resend the link', 'CTA / Resend');
  sp(A, 12);
  btn(A, 'Ghost', 'Use a different email', 'CTA / Change email');

  grow(A);
  const aFoot = t(
    A,
    'Check spam if it’s not there in a minute. Links expire after an hour.',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-faint',
    18,
    0,
    'CENTER',
  );

  /* ══════════════ 2 · Sign in ══════════════ */
  const B = screen('Onboarding / 0c · Sign in', -1350);
  sp(B, 60);
  t(B, 'Welcome back.', 34, 'Syne', 'ExtraBold', 'text', 38, -3);
  sp(B, 28);

  btn(B, 'Ink', 'Continue with Google', 'CTA / Google');
  sp(B, 20);

  const div = figma.createFrame();
  div.name = 'Divider';
  div.layoutMode = 'HORIZONTAL';
  div.itemSpacing = 12;
  div.counterAxisAlignItems = 'CENTER';
  div.fills = [];
  B.appendChild(div);
  div.layoutSizingHorizontal = 'FILL';
  div.layoutSizingVertical = 'HUG';
  const ruleL = figma.createFrame();
  ruleL.name = 'rule-L';
  ruleL.resize(10, 1);
  bind(ruleL, 'border');
  div.appendChild(ruleL);
  ruleL.layoutSizingHorizontal = 'FILL';
  const or = t(div, 'or', 13, 'Plus Jakarta Sans', 'Regular', 'text-faint', 18);
  or.layoutSizingHorizontal = 'HUG';
  const ruleR = figma.createFrame();
  ruleR.name = 'rule-R';
  ruleR.resize(10, 1);
  bind(ruleR, 'border');
  div.appendChild(ruleR);
  ruleR.layoutSizingHorizontal = 'FILL';

  sp(B, 20);
  field(B, 'Email', 'you@example.com');
  sp(B, 16);
  field(B, 'Password', 'Your password');
  sp(B, 10);

  /* Forgot sits UNDER the password field, where the user realises they need it. */
  const forgot = t(B, 'Forgot your password?', 13, 'Plus Jakarta Sans', 'SemiBold', 'accent', 18);

  sp(B, 24);
  btn(B, 'Primary', 'Sign in');

  grow(B);
  t(
    B,
    'New here? Create an account.',
    13,
    'Plus Jakarta Sans',
    'Regular',
    'text-muted',
    18,
    0,
    'CENTER',
  );

  return JSON.stringify({
    inbox: { id: A.id, instances: A.findAll((n) => n.type === 'INSTANCE').length },
    signin: { id: B.id, instances: B.findAll((n) => n.type === 'INSTANCE').length },
  });
})();
