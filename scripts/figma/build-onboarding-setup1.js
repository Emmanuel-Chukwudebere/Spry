(async () => {
  /* Onboarding setup screen 1 — "How money reaches you".
     Direction C (the coach asks) with B's clarifier lines borrowed.

     Built from REAL component instances, not hand-rolled geometry, so every node
     stays linked to the DS and inherits future changes:
       Chip           153:1364  Style=Filter / Selected=true|false
       MessageBubble  251:3765  Role=Coach
       Button         135:828   Style=Primary, Size=Large
       Avatar         200:2388  Type=Icon, Size=Small
     Icons come from the local Vuesax set BY ID — <Icon> resolves through Iconify
     only, and Iconsax is not published there, so a JSX icon renders an invisible
     empty frame. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const CHIP = await figma.getNodeByIdAsync('153:1364');
  const BUBBLE = await figma.getNodeByIdAsync('251:3765');
  const BUTTON = await figma.getNodeByIdAsync('135:828');
  const AVATAR = await figma.getNodeByIdAsync('200:2388');

  const varByName = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) {
    if (!varByName[v.name]) varByName[v.name] = v;
  }
  const bindFill = (node, name) => {
    const v = varByName[name];
    if (!v || !('fills' in node)) return false;
    const f = JSON.parse(JSON.stringify(node.fills));
    if (!f.length) f.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', v);
    node.fills = f;
    return true;
  };

  const S = figma.createFrame();
  S.name = 'Onboarding / Setup 1 · How money reaches you';
  S.resize(390, 844);
  S.layoutMode = 'VERTICAL';
  S.primaryAxisSizingMode = 'FIXED';
  S.counterAxisSizingMode = 'FIXED';
  S.paddingLeft = 20;
  S.paddingRight = 20;
  S.paddingTop = 60;
  S.paddingBottom = 24;
  S.itemSpacing = 0;
  bindFill(S, 'bg');
  page.appendChild(S);
  S.x = 1350;
  S.y = 0;

  const spacer = (h) => {
    const r = figma.createFrame();
    r.name = 'space-' + h;
    r.resize(350, h);
    r.fills = [];
    S.appendChild(r);
    r.layoutSizingHorizontal = 'FILL';
    return r;
  };
  const text = (chars, size, style, colorVar) => {
    const t = figma.createText();
    t.fontName = { family: 'Plus Jakarta Sans', style };
    t.characters = chars;
    t.fontSize = size;
    bindFill(t, colorVar);
    return t;
  };

  /* --- coach header --- */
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
    AVATAR.children.find((c) => /Type=Icon/.test(c.name)) ||
    AVATAR.defaultVariant;
  head.appendChild(avV.createInstance());

  const meta = figma.createFrame();
  meta.name = 'Meta';
  meta.layoutMode = 'VERTICAL';
  meta.itemSpacing = 1;
  meta.fills = [];
  head.appendChild(meta);
  meta.layoutSizingHorizontal = 'HUG';
  meta.layoutSizingVertical = 'HUG';
  meta.appendChild(text('Spry', 14, 'SemiBold', 'text'));
  meta.appendChild(text('setting up · 1 of 3', 12, 'Regular', 'text-faint'));

  spacer(22);

  /* --- question, as a real coach bubble --- */
  const coachV = BUBBLE.children.find((c) => /Role=Coach/.test(c.name));
  const bodyKey = Object.keys(BUBBLE.componentPropertyDefinitions).find((k) =>
    k.startsWith('body'),
  );
  const bubble = (body, name) => {
    const b = coachV.createInstance();
    b.name = name;
    S.appendChild(b);
    b.setProperties({ [bodyKey]: body });
    b.layoutSizingHorizontal = 'FIXED';
    b.resize(300, b.height);
    b.layoutSizingVertical = 'HUG';
    return b;
  };

  const q1 = bubble(
    'Before I can be useful — how does money reach you? Tap everything that fits.',
    'Bubble / question',
  );

  spacer(18);

  /* --- answers: real Chip instances, Style=Filter ---
     B's borrowed insight is the clarifier after the middot: a market trader needs
     to know "Trading / selling" is theirs. Chip has no second line, so the
     clarifier rides inside the label — one control, two pieces of information. */
  const P = CHIP.componentPropertyDefinitions;
  const kLabel = Object.keys(P).find((k) => k.startsWith('label'));
  const kHasIcon = Object.keys(P).find((k) => k.startsWith('hasIcon'));
  const kIcon = Object.keys(P).find((k) => k.startsWith('icon'));
  const chipOn = CHIP.children.find((c) => c.name === 'Style=Filter, Selected=true');
  const chipOff = CHIP.children.find((c) => c.name === 'Style=Filter, Selected=false');

  const wrapField = (name) => {
    const f = figma.createFrame();
    f.name = name;
    f.layoutMode = 'HORIZONTAL';
    f.layoutWrap = 'WRAP';
    f.itemSpacing = 9;
    f.counterAxisSpacing = 9;
    f.primaryAxisAlignItems = 'MAX';
    f.fills = [];
    S.appendChild(f);
    f.layoutSizingHorizontal = 'FILL';
    f.layoutSizingVertical = 'HUG';
    return f;
  };

  const field = wrapField('AnswerField');
  const answers = [
    ['Salary · same date monthly', true, '38:24429'],
    ['Freelance · per project', true, '38:24083'],
    ['Trading / selling · cash most days', false, '38:28556'],
    ['Self-employed · I run it', false, '38:28694'],
    ['Student · allowance', false, '38:26642'],
    ['Side hustle + salary', false, '38:24526'],
    ['Foreign currency', false, '38:32536'],
  ];
  for (const [label, on, iconId] of answers) {
    const inst = (on ? chipOn : chipOff).createInstance();
    const props = { [kLabel]: label };
    if (kHasIcon) props[kHasIcon] = true;
    if (kIcon) props[kIcon] = iconId;
    try {
      inst.setProperties(props);
    } catch (e) {
      inst.setProperties({ [kLabel]: label });
    }
    field.appendChild(inst);
  }

  spacer(22);

  /* --- the coach reacts to what was picked: this is the whole point of C --- */
  bubble(
    "Two sources — I'll smooth the uneven months. Roughly how much lands per month?",
    'Bubble / response',
  );

  spacer(16);

  const bands = wrapField('BandField');
  for (const b of ['under ₦100k', '₦100k–300k', '₦300k+']) {
    const inst = chipOff.createInstance();
    inst.setProperties({ [kLabel]: b });
    bands.appendChild(inst);
  }

  const grow = figma.createFrame();
  grow.name = 'Grow';
  grow.fills = [];
  grow.resize(350, 10);
  S.appendChild(grow);
  grow.layoutSizingHorizontal = 'FILL';
  grow.layoutGrow = 1;

  /* --- CTA: real Button instance --- */
  const btnV = BUTTON.children.find(
    (c) =>
      /Style=Primary/.test(c.name) && /Size=Large/.test(c.name) && /State=Default/.test(c.name),
  );
  const cta = btnV.createInstance();
  cta.name = 'CTA';
  S.appendChild(cta);
  const kBtnLabel = Object.keys(BUTTON.componentPropertyDefinitions).find((k) =>
    k.startsWith('label'),
  );
  cta.setProperties({ [kBtnLabel]: "That's right" });
  cta.layoutSizingHorizontal = 'FILL';

  return JSON.stringify({
    id: S.id,
    chips: field.children.length,
    bands: bands.children.length,
    bubbleW: Math.round(q1.width),
    ctaH: Math.round(cta.height),
    instances: S.findAll((n) => n.type === 'INSTANCE').length,
  });
})();
