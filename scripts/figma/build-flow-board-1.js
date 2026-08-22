(async () => {
  /* User-flow board, part 1 of 3 — page setup, legend, Lane A (acquisition + auth),
     Lane B (onboarding). Mirrors docs/User-Flows.md; that file is the source of
     truth for the paths, this is the version you can look at.

     WHY eval RATHER THAN render: the house rule is "never use eval to create visual
     nodes", because eval has no smart positioning. A flow DIAGRAM is the exception —
     explicit x/y IS the content, and auto-layout would fight it. Every node here is
     positioned deliberately on a grid. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['SemiBold', 'Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  let page = figma.root.children.find((p) => p.name === 'User Flow');
  if (page) {
    for (const c of [...page.children]) c.remove();
  } else {
    page = figma.createPage();
    page.name = 'User Flow';
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const paint = (name) => {
    const p = { type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } };
    return V[name] ? figma.variables.setBoundVariableForPaint(p, 'color', V[name]) : p;
  };

  const W = 190;
  const H = 58;

  /* Node kinds carry meaning, so a reader can tell a screen from a system step
     without reading every label:
       screen  white + border      a thing the user looks at
       system  surface-2, no border  something the app does unprompted (⇢)
       choice  accent-tinted       a branch the user causes
       fail    warning-tinted      an unhappy path (§6 of the doc) */
  const KIND = {
    screen: { fill: 'bg', stroke: 'border-strong', text: 'text' },
    system: { fill: 'surface-2', stroke: null, text: 'text-muted' },
    choice: { fill: 'accent', stroke: null, text: 'on-accent' },
    fail: { fill: 'surface-3', stroke: 'warning', text: 'text' },
  };

  const node = (label, x, y, kind, w) => {
    const k = KIND[kind] || KIND.screen;
    const f = figma.createFrame();
    f.name = kind + ' / ' + label.split('\n')[0];
    f.resize(w || W, H);
    f.x = x;
    f.y = y;
    f.cornerRadius = 12;
    f.layoutMode = 'VERTICAL';
    f.primaryAxisAlignItems = 'CENTER';
    f.counterAxisAlignItems = 'CENTER';
    f.paddingLeft = 12;
    f.paddingRight = 12;
    f.primaryAxisSizingMode = 'FIXED';
    f.counterAxisSizingMode = 'FIXED';
    f.fills = [paint(k.fill)];
    if (k.stroke) {
      f.strokes = [paint(k.stroke)];
      f.strokeWeight = kind === 'fail' ? 1.5 : 1;
    }
    const t = figma.createText();
    t.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    t.characters = label;
    t.fontSize = 12;
    t.lineHeight = { value: 16, unit: 'PIXELS' };
    t.textAlignHorizontal = 'CENTER';
    t.fills = [paint(k.text)];
    f.appendChild(t);
    t.layoutSizingHorizontal = 'FILL';
    t.textAutoResize = 'HEIGHT';
    page.appendChild(f);
    return f;
  };

  /* A connector: a hairline plus a triangle head, optionally labelled. Drawn rather
     than using a Figma CONNECTOR, which only exists in FigJam. */
  const arrow = (from, to, label, side) => {
    const g = [];
    const fx = from.x + from.width;
    const fy = from.y + from.height / 2;
    const tx = to.x;
    const ty = to.y + to.height / 2;

    if (Math.abs(fy - ty) < 2) {
      const line = figma.createRectangle();
      line.resize(Math.max(1, tx - fx - 8), 1);
      line.x = fx;
      line.y = fy;
      line.fills = [paint('border-strong')];
      page.appendChild(line);
      g.push(line);
    } else {
      /* Elbow: out, across, in. Three rects, because a single diagonal reads as a
         relationship rather than a step. */
      const midX = fx + Math.max(20, (tx - fx) / 2);
      const h1 = figma.createRectangle();
      h1.resize(Math.max(1, midX - fx), 1);
      h1.x = fx; h1.y = fy;
      h1.fills = [paint('border-strong')];
      const vseg = figma.createRectangle();
      vseg.resize(1, Math.abs(ty - fy));
      vseg.x = midX; vseg.y = Math.min(fy, ty);
      vseg.fills = [paint('border-strong')];
      const h2 = figma.createRectangle();
      h2.resize(Math.max(1, tx - midX - 8), 1);
      h2.x = midX; h2.y = ty;
      h2.fills = [paint('border-strong')];
      for (const n of [h1, vseg, h2]) { page.appendChild(n); g.push(n); }
    }

    const head = figma.createPolygon();
    head.resize(8, 8);
    head.rotation = -90;
    head.x = tx - 8;
    head.y = ty - 4;
    head.fills = [paint('border-strong')];
    page.appendChild(head);
    g.push(head);

    if (label) {
      const t = figma.createText();
      t.fontName = { family: 'Plus Jakarta Sans', style: 'Medium' };
      t.characters = label;
      t.fontSize = 10;
      t.fills = [paint('text-faint')];
      t.x = fx + 6;
      t.y = (side === 'below' ? Math.max(fy, ty) + 4 : Math.min(fy, ty) - 16);
      page.appendChild(t);
      g.push(t);
    }
    return g;
  };

  const lane = (title, note, y) => {
    const t = figma.createText();
    t.fontName = { family: 'Syne', style: 'ExtraBold' };
    t.characters = title;
    t.fontSize = 26;
    t.letterSpacing = { value: -2, unit: 'PERCENT' };
    t.fills = [paint('text')];
    t.x = 0;
    t.y = y;
    page.appendChild(t);
    if (note) {
      const n = figma.createText();
      n.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
      n.characters = note;
      n.fontSize = 13;
      n.fills = [paint('text-muted')];
      n.x = 0;
      n.y = y + 34;
      page.appendChild(n);
    }
  };

  /* ── Legend ──────────────────────────────────────────────────────────────── */
  lane('Spry — user flow', 'Source of truth: docs/User-Flows.md. Journey order, unhappy paths included.', 0);
  const legend = [
    ['Screen', 'screen'],
    ['System does it', 'system'],
    ['User branches', 'choice'],
    ['Unhappy path', 'fail'],
  ];
  legend.forEach(([l, k], i) => node(l, i * 210, 80, k, 190));

  /* ── Lane A · acquisition and auth ───────────────────────────────────────── */
  lane('A · Get in', 'Google leads: with email verification ON, the email route costs a trip to another app.', 210);
  const yA = 290;
  const landing = node('Landing page\nusespry.xyz', 0, yA, 'screen');
  const install = node('Install PWA\nstandalone', 250, yA, 'system');
  const signup = node('Sign up', 500, yA, 'screen');
  const google = node('Continue with\nGoogle', 750, yA - 80, 'choice');
  const emailpw = node('Email + password\nmin 10 chars', 750, yA + 80, 'choice');
  const inbox = node('Check your inbox\nverification ON', 1000, yA + 80, 'screen');
  const verified = node('Verified', 1250, yA, 'system');
  const intro1 = node('Intro 1', 1500, yA, 'screen');
  const signin = node('Sign in\n(returning)', 500, yA + 180, 'screen');

  arrow(landing, install, 'install');
  arrow(install, signup, 'first open');
  arrow(signup, google);
  arrow(signup, emailpw);
  arrow(google, verified, 'by definition');
  arrow(emailpw, inbox, 'link sent');
  arrow(inbox, verified, 'opens link');
  arrow(verified, intro1);

  /* The unhappy path off this lane. §6.1 — never a dead end. */
  const unverified = node('Never verifies\n[Resend] [Change email]', 1000, yA + 260, 'fail', 210);
  arrow(inbox, unverified, 'abandons', 'below');

  /* ── Lane B · onboarding ─────────────────────────────────────────────────── */
  lane('B · Onboarding', 'Intro is skippable. Setup is not — it writes the context the coach cannot work without.', 660);
  const yB = 740;
  const i1 = node('Intro 1\n“You never log a thing”', 0, yB, 'screen', 210);
  const i2 = node('Intro 2\n“A coach, not a spreadsheet”', 270, yB, 'screen', 210);
  const s1 = node('Setup 1\nHow money reaches you', 540, yB, 'screen', 210);
  const s2 = node('Setup 2\nOne goal', 810, yB, 'screen', 210);
  const s3 = node('Setup 3\nTHE AHA — parse live', 1080, yB, 'screen', 210);
  const home = node('HOME\n1 txn + 1 insight', 1350, yB, 'choice', 210);

  arrow(i1, i2);
  arrow(i2, s1, 'or Skip');
  arrow(s1, s2);
  arrow(s2, s3);
  arrow(s3, home);

  const skip = node('Skip capture\nHome, empty state', 1080, yB + 150, 'fail', 210);
  arrow(s3, skip, 'skip', 'below');

  return JSON.stringify({ page: page.name, nodes: page.children.length });
})();
