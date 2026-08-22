(async () => {
  /* Setup 1-3, in the CHAT STYLE the user approved (direction C + B's clarifiers).
     I regressed to a static form on the rebuild; this restores the approved shape.

     WHY CHAT, restated so it does not drift again: onboarding IS the first
     conversation. The coach asks, the answers appear as the user's own chips, and the
     coach reacts to what was picked. Setup doubles as a tutorial for the thread where
     the whole product lives — which a form cannot do.

     Composed from REAL components throughout:
       MessageBubble  251:3765  Role=Coach            the questions
       Chip           153:1364  Style=Filter          the answers
       Sheet          204:2433  + the user's Body SLOT   step 3's alias reveal
       Button         135:828   Style=Primary            the forward action
       TxnRow         225:2541  State=Default            step 3's live-parse result
       ActivityLine                                   (code-only; specced below)

     A SLOT accepts appendChild directly, even inside an instance — verified by probe.
     That is how the Sheet body is filled.

     ── MOTION SPEC (Figma cannot hold it; this is the contract for `ship`) ──
     All values from app/globals.css. Nothing invented.

     1. COACH QUESTION ARRIVING
        opacity 0→1 + translateY(6px→0), 200ms --duration-base, ease-out.
        Entering, so ease-out. 6px not 20px: a question sliding a long way reads as
        theatre, and this happens on every step.

     2. CHIP SELECT
        scale(0.97) on pointer-DOWN, 100ms --duration-press; fill/border cross-fade
        160ms --duration-fast. Feedback on down — waiting for touch-up feels dead.

     3. THE ANSWER SETTLING RIGHT
        Once picked, the chip row aligns right as the user's turn. 200ms
        --motion-ease-out on transform only; the chips do not re-fade, they MOVE,
        because they are the same objects taking their place in the thread.

     4. THE COACH REACTING
        A 400-700ms beat before the next bubble (ActivityLine 'thinking'), then §1.
        The pause is the point: an instant reply reads as a form validating, a short
        pause reads as being heard. Doherty's 400ms is the floor, not the target.

     5. STEP ADVANCE
        The thread scrolls; nothing is replaced. New content enters per §1, and the
        step bar's filled segment grows 200ms ease.

     Reduced motion: opacity changes stay, translate and scale go to 0. Never no
     feedback — a gentler equivalent. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  for (const c of [...page.children]) if (/^Onboarding \/ [23]/.test(c.name)) c.remove();

  const BUBBLE = await figma.getNodeByIdAsync('251:3765');
  const CHIP = await figma.getNodeByIdAsync('153:1364');
  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const AVATAR = await figma.getNodeByIdAsync('200:2388');
  const TXNROW = await figma.getNodeByIdAsync('225:2541');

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
  const sp = (parent, h, name) => {
    const r = figma.createFrame();
    r.name = name || 'space-' + h;
    r.resize(10, h);
    r.fills = [];
    parent.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };

  const screen = (name, x, step) => {
    const S = figma.createFrame();
    S.name = name;
    S.resize(390, 844);
    S.layoutMode = 'VERTICAL';
    S.primaryAxisSizingMode = 'FIXED';
    S.counterAxisSizingMode = 'FIXED';
    S.paddingLeft = 20;
    S.paddingRight = 20;
    S.paddingTop = 20;
    S.paddingBottom = 24;
    S.itemSpacing = 0;
    S.clipsContent = true;
    bind(S, 'bg');
    page.appendChild(S);
    S.x = x;
    S.y = 0;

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

    /* Coach identity, once at the top — the thread's authorship, not per bubble. */
    sp(S, 20);
    const head = figma.createFrame();
    head.name = 'CoachHeader';
    head.layoutMode = 'HORIZONTAL';
    head.itemSpacing = 10;
    head.counterAxisAlignItems = 'CENTER';
    head.fills = [];
    S.appendChild(head);
    head.layoutSizingHorizontal = 'FILL';
    head.layoutSizingVertical = 'HUG';
    const avV =
      AVATAR.children.find((c) => /Type=Icon/.test(c.name) && /Size=Small/.test(c.name)) ||
      AVATAR.defaultVariant;
    head.appendChild(avV.createInstance());
    const meta = figma.createFrame();
    meta.name = 'Meta';
    meta.layoutMode = 'VERTICAL';
    meta.itemSpacing = 1;
    meta.fills = [];
    head.appendChild(meta);
    meta.layoutSizingHorizontal = 'FILL';
    meta.layoutSizingVertical = 'HUG';
    t(meta, 'Spry', 14, 'Plus Jakarta Sans', 'SemiBold', 'text', 20);
    t(meta, 'setting up · ' + step + ' of 3', 12, 'Plus Jakarta Sans', 'Regular', 'text-muted', 16);
    sp(S, 20);
    return S;
  };

  const coachV = BUBBLE.children.find((c) => /Role=Coach/.test(c.name));
  const kBody = key(BUBBLE, 'body');
  const kCite = key(BUBBLE, 'hasCitation');
  const ask = (S, text, w) => {
    const b = coachV.createInstance();
    b.name = 'Bubble / coach';
    S.appendChild(b);
    const props = { [kBody]: text };
    if (kCite) props[kCite] = false;
    b.setProperties(props);
    b.layoutSizingHorizontal = 'FIXED';
    b.resize(w || 300, b.height);
    b.layoutSizingVertical = 'HUG';
    return b;
  };

  const kLabel = key(CHIP, 'label');
  const kHasIcon = key(CHIP, 'hasIcon');
  const kIcon = key(CHIP, 'icon');
  const chipOn = CHIP.children.find((c) => c.name === 'Style=Filter, Selected=true');
  const chipOff = CHIP.children.find((c) => c.name === 'Style=Filter, Selected=false');

  /* The answer field sits RIGHT — it is the user's turn in the thread. */
  const answerField = (S, name) => {
    const f = figma.createFrame();
    f.name = name;
    f.layoutMode = 'HORIZONTAL';
    f.layoutWrap = 'WRAP';
    f.itemSpacing = 8;
    f.counterAxisSpacing = 8;
    f.primaryAxisAlignItems = 'MAX';
    f.fills = [];
    S.appendChild(f);
    f.layoutSizingHorizontal = 'FILL';
    f.layoutSizingVertical = 'HUG';
    return f;
  };
  const chip = (parent, label, selected, iconId) => {
    const inst = (selected ? chipOn : chipOff).createInstance();
    const props = { [kLabel]: label };
    if (kHasIcon) props[kHasIcon] = Boolean(iconId);
    if (iconId && kIcon) props[kIcon] = iconId;
    try {
      inst.setProperties(props);
    } catch (e) {
      inst.setProperties({ [kLabel]: label });
    }
    parent.appendChild(inst);
    /* 44px minimum: the chip's label line-height is 16, so 14px padding = 44. */
    inst.paddingTop = 14;
    inst.paddingBottom = 14;
    return inst;
  };
  const cta = (S, label, style) => {
    const v = BUTTON.children.find(
      (c) =>
        new RegExp('Style=' + (style || 'Primary')).test(c.name) &&
        /Size=Large/.test(c.name) &&
        /State=Default/.test(c.name),
    );
    const b = v.createInstance();
    b.name = 'CTA / ' + label;
    S.appendChild(b);
    b.setProperties({ [key(BUTTON, 'label')]: label });
    b.layoutSizingHorizontal = 'FILL';
    return b;
  };
  const grow = (S) => {
    const g = sp(S, 10, 'Grow');
    g.layoutGrow = 1;
    return g;
  };

  /* ══════════ Setup 1 · How money reaches you ══════════ */
  const A = screen('Onboarding / 2 · Setup 1 — Income', 450, 1);
  ask(A, 'Before I can be useful — how does money reach you? Tap everything that fits.');
  sp(A, 16);
  const af = answerField(A, 'AnswerField');
  for (const [l, sel, ic] of [
    ['Salary · same date monthly', true, '38:24429'],
    ['Freelance · per project', true, '38:24083'],
    ['Trading · cash most days', false, '38:28556'],
    ['Self-employed · my own business', false, '38:28694'],
    ['Student · allowance', false, '38:26642'],
    ['Side hustle + salary', false, '38:24526'],
    ['Paid in foreign currency', false, '38:32536'],
  ])
    chip(af, l, sel, ic);

  sp(A, 20);
  /* The coach REACTS to what was picked — this is what a form cannot do. */
  ask(A, 'Two sources — I’ll smooth the uneven months. Roughly how much lands per month?', 290);
  sp(A, 14);
  const bands = answerField(A, 'BandField');
  for (const b of ['under ₦100k', '₦100k–300k', '₦300k+']) chip(bands, b, false);
  grow(A);
  cta(A, 'That’s right');

  /* ══════════ Setup 2 · One goal ══════════ */
  const B = screen('Onboarding / 3 · Setup 2 — Goal', 900, 2);
  ask(B, 'What are you working toward? Pick one to start — you can add more later.');
  sp(B, 16);
  const goals = answerField(B, 'GoalField');
  for (const [l, sel, ic] of [
    ['Rent', false, '38:24429'],
    ['A laptop', true, '38:24083'],
    ['Emergency fund', false, '38:32536'],
    ['Japa fund', false, '38:26285'],
    ['Something else', false, null],
  ])
    chip(goals, l, sel, ic);

  sp(B, 20);
  ask(B, 'A laptop. How much, and by when? A rough figure is fine — I’ll track it either way.', 300);
  sp(B, 14);
  const amounts = answerField(B, 'AmountField');
  for (const a of ['₦450k · Dec', '₦800k · Mar', 'Let me type it']) chip(amounts, a, false);
  grow(B);
  cta(B, 'Set the goal');

  /* ══════════ Setup 3 · The aha — a live parse ══════════ */
  const C = screen('Onboarding / 4 · Setup 3 — First capture', 1350, 3);
  ask(C, 'Last thing. Paste any bank alert you have — watch what I do with it.');
  sp(C, 14);

  /* The raw alert, as the user's own turn: right-aligned, ink-filled. */
  const userTurn = figma.createFrame();
  userTurn.name = 'UserTurn / pasted alert';
  userTurn.layoutMode = 'HORIZONTAL';
  userTurn.primaryAxisAlignItems = 'MAX';
  userTurn.fills = [];
  C.appendChild(userTurn);
  userTurn.layoutSizingHorizontal = 'FILL';
  userTurn.layoutSizingVertical = 'HUG';
  const userV = BUBBLE.children.find((c) => /Role=User/.test(c.name));
  const ub = userV.createInstance();
  ub.name = 'Bubble / user';
  userTurn.appendChild(ub);
  ub.setProperties({ [kBody]: 'Debit Alert: NGN4,200.00 UBER BV AMSTERDAM NL. Bal: NGN482,050' });
  ub.layoutSizingHorizontal = 'FIXED';
  ub.resize(300, ub.height);
  ub.layoutSizingVertical = 'HUG';

  sp(C, 16);
  /* THE AHA: the real TxnRow, as a thread SIBLING (never nested in a bubble). */
  const sorted = TXNROW.children.find((c) => c.name === 'State=Default').createInstance();
  sorted.name = 'SortedTxn';
  C.appendChild(sorted);
  sorted.setProperties({
    [key(TXNROW, 'merchant')]: 'Uber',
    [key(TXNROW, 'date')]: 'Today, 2:30 PM',
    [key(TXNROW, 'showCategory')]: true,
  });
  sorted.layoutSizingHorizontal = 'FILL';

  sp(C, 16);
  ask(C, 'That’s it. Every alert you forward gets the same treatment — no typing.', 300);
  sp(C, 14);

  /* The alias offered as the "never think about this again" option — secondary, not
     the headline, because it cannot produce a transaction in this session. */
  const alias = answerField(C, 'ChannelField');
  for (const [l, ic] of [
    ['Forward my bank mail here', '38:27630'],
    ['Snap receipts', '38:25532'],
    ['Just talk to me', '38:25650'],
  ])
    chip(alias, l, false, ic);

  grow(C);
  cta(C, 'Take me in');

  return JSON.stringify({
    setup1: A.id,
    setup2: B.id,
    setup3: C.id,
    instances: [A, B, C].map((s) => s.findAll((n) => n.type === 'INSTANCE').length),
  });
})();
