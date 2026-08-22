(async () => {
  /* THE ILLUSTRATION SYSTEM — "evidence, not mascots".

     The user: "i think we need an illustration style, don't we? we need graphic
     elements and i don't want gradients, or images."

     The two constraints settle the style rather than limiting it. No gradients and no
     images rules out every approach that would need an illustrator on retainer or a
     raster pipeline — and what's left is the one thing that costs nothing to keep
     consistent: DRAW THE PRODUCT'S OWN GEOMETRY.

     This was already the recorded direction, from the reference the user liked:
     "It shows a real artefact of the product rather than a mascot. Worth building an
     equivalent from Spry's own TxnRow." (TASTE.md → "The graphic worth reusing")

     ── THE FIVE PRIMITIVES. Nothing else is allowed. ──
       ARC      a stroked ellipse segment with ROUND caps — the donut's own language
       CAPSULE  a pill, filled or stroked — a row, a bar, a message
       CARD     a rounded rect at the app's radius, sometimes carrying a real row
       DOT      a filled circle — the legend dot
       GLYPH    an Iconsax twotone icon, oversized

     Each one already appears in the UI, which is the whole point: an empty state drawn
     from arcs and rows is recognisably the same object the user will see full. A
     mascot or a spot illustration would be a second visual language to maintain, and
     the first thing to look dated.

     ── THE RULES ──
       1. Flat fills and strokes only. No gradient, no raster, no texture, no shadow
          used as depth. (User's constraint, and it is also what keeps every graphic
          variable-bound and therefore dark-mode-correct for free.)
       2. Stroke weight from ONE scale: 3 / 6 / 12 / 16. The 16 matches the donut, so
          an illustrated ring and a real ring are the same object.
       3. Colour from the category palette + neutrals. `accent` ONLY when the graphic
          depicts an action the user can take.
       4. MAX THREE HUES per illustration. This is the "not a disco room" rule made
          checkable — ten hues available does not mean ten on screen.
       5. Geometry on the 4px grid; arcs on 15deg increments. Off-grid geometry is what
          makes flat art look hand-wobbled rather than drawn.
       6. No faces, no mascots, no hand-drawn line. Spry is a coach, not a character.
       7. Every illustration depicts a REAL ARTEFACT — a row, a ring, a thread, an
          alert — never a metaphor. A padlock for "secure" is a stock idea; a bank
          alert becoming a row is the actual product.

     ── WHY THIS ALSO SOLVES THE EMPTY-STATE PROBLEM ──
     An empty state drawn as the SHAPE OF THE FILLED STATE teaches the layout before
     there is data in it. Insights' empty ring is the same 196/16 ring the populated
     screen uses, so nothing moves when the first transaction lands. That is a
     structural argument for this style, not a taste one. */
  for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }
  for (const s of ['Bold', 'ExtraBold']) {
    await figma.loadFontAsync({ family: 'Syne', style: s });
  }

  const page = figma.root.children.find((p) => p.name === 'Style Guide');
  for (const c of [...page.children]) if (c.name === 'Illustration System') c.remove();

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;
  const bind = (n, token, stroke) => {
    const v = V[token];
    if (!v) return;
    const k = stroke ? 'strokes' : 'fills';
    if (!(k in n)) return;
    const a = JSON.parse(JSON.stringify(n[k]));
    if (!a.length) a.push({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } });
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n[k] = a;
  };

  /* ── PRIMITIVE 1: ARC. Stroked ellipse, innerRadius 1 collapses it to a path so the
     STROKE is the whole visible mark — that is what allows a round cap. A filled ring
     segment cannot have one. ── */
  const arc = (parent, size, weight, fromDeg, sweepDeg, token, cap) => {
    const e = figma.createEllipse();
    e.name = 'Arc';
    e.resize(size, size);
    e.fills = [];
    e.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
    bind(e, token, true);
    e.strokeWeight = weight;
    if (cap !== false) e.strokeCap = 'ROUND';
    const rad = (d) => (d * Math.PI) / 180;
    e.arcData = {
      startingAngle: rad(fromDeg - 90),
      endingAngle: rad(fromDeg - 90 + sweepDeg),
      innerRadius: 1,
    };
    parent.appendChild(e);
    return e;
  };

  /* ── PRIMITIVE 2: CAPSULE. ── */
  const capsule = (parent, w, h, token, stroke) => {
    const r = figma.createRectangle();
    r.name = 'Capsule';
    r.resize(w, h);
    r.cornerRadius = h / 2;
    if (stroke) {
      r.fills = [];
      r.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
      bind(r, token, true);
      r.strokeWeight = 3;
    } else {
      bind(r, token);
    }
    parent.appendChild(r);
    return r;
  };

  /* ── PRIMITIVE 3: CARD. The app's own 18px radius, so an illustrated card and a real
     one are the same object. ── */
  const card = (parent, w, h, token, stroke) => {
    const r = figma.createRectangle();
    r.name = 'Card';
    r.resize(w, h);
    r.cornerRadius = 14;
    if (stroke) {
      r.fills = [];
      r.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
      bind(r, token, true);
      r.strokeWeight = 3;
    } else {
      bind(r, token);
    }
    parent.appendChild(r);
    return r;
  };

  /* ── PRIMITIVE 4: DOT. ── */
  const dot = (parent, d, token) => {
    const e = figma.createEllipse();
    e.name = 'Dot';
    e.resize(d, d);
    bind(e, token);
    parent.appendChild(e);
    return e;
  };

  /* ── PRIMITIVE 5: GLYPH, oversized. ── */
  const glyph = async (parent, id, size, token) => {
    const comp = await figma.getNodeByIdAsync(id);
    if (!comp) return null;
    const inst = comp.createInstance();
    inst.resize(size, size);
    /* Twotone glyphs are STROKED — binding fills alone paints nothing. */
    for (const n of [inst, ...inst.findAll(() => true)]) {
      if ('strokes' in n && Array.isArray(n.strokes) && n.strokes.length) bind(n, token, true);
      else if ('fills' in n && Array.isArray(n.fills) && n.fills.length) bind(n, token);
    }
    parent.appendChild(inst);
    return inst;
  };

  /* A specimen cell: fixed stage so every illustration is judged at the same size. */
  const W = 240;
  const H = 180;
  const cell = (parent, title, note) => {
    const col = figma.createFrame();
    col.name = 'Spec / ' + title;
    col.layoutMode = 'VERTICAL';
    col.itemSpacing = 10;
    col.fills = [];
    parent.appendChild(col);
    col.layoutSizingHorizontal = 'HUG';
    col.layoutSizingVertical = 'HUG';

    const stage = figma.createFrame();
    stage.name = 'Art / ' + title;
    stage.resize(W, H);
    stage.cornerRadius = 18;
    bind(stage, 'surface-2');
    stage.clipsContent = true;
    col.appendChild(stage);

    const t = figma.createText();
    t.fontName = { family: 'Plus Jakarta Sans', style: 'SemiBold' };
    t.characters = title;
    t.fontSize = 13;
    t.lineHeight = { value: 18, unit: 'PIXELS' };
    bind(t, 'text');
    col.appendChild(t);
    t.textAutoResize = 'WIDTH_AND_HEIGHT';

    const n = figma.createText();
    n.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
    n.characters = note;
    n.fontSize = 11;
    n.lineHeight = { value: 16, unit: 'PIXELS' };
    bind(n, 'text-muted');
    col.appendChild(n);
    n.resize(W, 32);
    n.textAutoResize = 'HEIGHT';
    return stage;
  };

  const board = figma.createFrame();
  board.name = 'Illustration System';
  board.layoutMode = 'VERTICAL';
  board.itemSpacing = 28;
  board.paddingLeft = 36;
  board.paddingRight = 36;
  board.paddingTop = 36;
  board.paddingBottom = 36;
  board.cornerRadius = 24;
  bind(board, 'bg');
  page.appendChild(board);
  board.layoutSizingHorizontal = 'HUG';
  board.layoutSizingVertical = 'HUG';
  const others = page.children.filter((c) => c !== board);
  board.x = others.length ? Math.max(...others.map((c) => c.x + c.width)) + 140 : 0;
  board.y = 0;

  const h1 = figma.createText();
  h1.fontName = { family: 'Syne', style: 'ExtraBold' };
  h1.characters = 'Illustration system — evidence, not mascots';
  h1.fontSize = 24;
  h1.lineHeight = { value: 30, unit: 'PIXELS' };
  h1.letterSpacing = { value: -2, unit: 'PERCENT' };
  bind(h1, 'text');
  board.appendChild(h1);
  h1.textAutoResize = 'WIDTH_AND_HEIGHT';

  const sub = figma.createText();
  sub.fontName = { family: 'Plus Jakarta Sans', style: 'Regular' };
  sub.characters =
    'Five primitives, all already in the UI: arc · capsule · card · dot · glyph. Flat fills and strokes only — no gradient, no image. Stroke weights 3/6/12/16; the 16 matches the donut, so an illustrated ring IS the real ring. Max three hues each. Every graphic depicts a real product artefact, never a metaphor.';
  sub.fontSize = 13;
  sub.lineHeight = { value: 20, unit: 'PIXELS' };
  bind(sub, 'text-muted');
  board.appendChild(sub);
  sub.resize(800, 40);
  sub.textAutoResize = 'HEIGHT';

  const row1 = figma.createFrame();
  row1.name = 'Row 1';
  row1.layoutMode = 'HORIZONTAL';
  row1.itemSpacing = 24;
  row1.fills = [];
  board.appendChild(row1);
  row1.layoutSizingHorizontal = 'HUG';
  row1.layoutSizingVertical = 'HUG';

  const row2 = figma.createFrame();
  row2.name = 'Row 2';
  row2.layoutMode = 'HORIZONTAL';
  row2.itemSpacing = 24;
  row2.fills = [];
  board.appendChild(row2);
  row2.layoutSizingHorizontal = 'HUG';
  row2.layoutSizingVertical = 'HUG';

  /* ═══ 1 · NOTHING TRACKED YET ═══
     The ring at the SAME weight Insights uses, with one arc just begun. The empty
     state is the shape of the filled state, so nothing moves when data lands. */
  {
    const s = cell(row1, 'Nothing tracked yet', 'Insights / Home empty. The real ring at 16px, one arc begun. Teaches the layout before there is data in it.');
    const size = 116;
    const t = arc(s, size, 16, 0, 360, 'surface-3', false);
    t.x = (W - size) / 2;
    t.y = (H - size) / 2;
    const a = arc(s, size, 16, 0, 42, 'category/teal');
    a.x = (W - size) / 2;
    a.y = (H - size) / 2;
  }

  /* ═══ 2 · FORWARD YOUR FIRST ALERT ═══
     The stacked-cards graphic the user liked, built from Spry's own row: three cards
     tilted back into depth, the front one carrying a real capsule row. Depth by
     OFFSET AND SCALE, never by shadow or gradient. */
  {
    const s = cell(row1, 'Forward your first alert', 'Onboarding / first capture. Three TxnRow cards receding by offset, not shadow. The front one carries a real row.');
    const backs = [
      { w: 150, h: 44, x: 45, y: 44, tok: 'border' },
      { w: 166, h: 48, x: 37, y: 62, tok: 'border-strong' },
    ];
    for (const b of backs) {
      const c = card(s, b.w, b.h, b.tok, true);
      c.x = b.x;
      c.y = b.y;
    }
    const front = card(s, 182, 56, 'surface', false);
    front.x = 29;
    front.y = 84;
    const fr = card(s, 182, 56, 'border', true);
    fr.x = 29;
    fr.y = 84;
    /* A real row inside it: source dot, merchant capsule, amount capsule. */
    const d = dot(s, 8, 'category/teal');
    d.x = 45;
    d.y = 100;
    const m = capsule(s, 74, 8, 'text-faint');
    m.x = 61;
    m.y = 100;
    const am = capsule(s, 40, 8, 'text');
    am.x = 153;
    am.y = 100;
    const m2 = capsule(s, 46, 6, 'border-strong');
    m2.x = 61;
    m2.y = 118;
  }

  /* ═══ 3 · NO GOALS YET ═══
     Three concentric arcs at different completions — the goal ring, repeated. Reads as
     "these are your goals" before any exist. */
  {
    const s = cell(row1, 'No goals yet', 'Goals empty. Concentric rings at three completions — the artefact, not a trophy or a flag.');
    const rings = [
      { size: 116, w: 12, sweep: 255, tok: 'category/indigo' },
      { size: 84, w: 12, sweep: 165, tok: 'category/lime' },
      { size: 52, w: 12, sweep: 90, tok: 'category/magenta' },
    ];
    for (const r of rings) {
      const t = arc(s, r.size, r.w, 0, 360, 'surface-3', false);
      t.x = (W - r.size) / 2;
      t.y = (H - r.size) / 2;
      const a = arc(s, r.size, r.w, 0, r.sweep, r.tok);
      a.x = (W - r.size) / 2;
      a.y = (H - r.size) / 2;
    }
  }

  /* ═══ 4 · GOAL REACHED ═══
     A CLOSED ring plus a tick. The one place a success hue is right, and the only
     graphic that earns a filled disc. */
  {
    const s = cell(row2, 'Goal reached', 'Success moment. The ring CLOSES — the same object, completed. One hue, plus the tick.');
    const size = 116;
    const a = arc(s, size, 16, 0, 360, 'category/emerald', false);
    a.x = (W - size) / 2;
    a.y = (H - size) / 2;
    const disc = figma.createEllipse();
    disc.resize(48, 48);
    bind(disc, 'category/emerald');
    s.appendChild(disc);
    disc.x = (W - 48) / 2;
    disc.y = (H - 48) / 2;
    const g = await glyph(s, '38:26045', 26, 'on-accent'); /* tick */
    if (g) {
      g.x = (W - 26) / 2;
      g.y = (H - 26) / 2;
    }
  }

  /* ═══ 5 · OFFLINE ═══
     A capsule chain with one link missing. The gap IS the message — a broken plug or
     a sad cloud would be a metaphor; a broken row is the actual consequence. */
  {
    const s = cell(row2, 'Offline', 'Error / offline. A row chain with one link absent — the gap is the message. No plug, no cloud.');
    const y = H / 2 - 6;
    const xs = [30, 74, 118, 178];
    for (let i = 0; i < xs.length; i++) {
      const solid = i !== 2;
      const c = capsule(s, 36, 12, solid ? 'border-strong' : 'surface-3', false);
      c.x = xs[i];
      c.y = y;
      if (!solid) c.opacity = 0.5;
    }
    /* The missing link, drawn as an outline so its absence is deliberate. */
    const ghost = capsule(s, 36, 12, 'category/amber', true);
    ghost.x = 118;
    ghost.y = y;
    ghost.dashPattern = [4, 4];
  }

  /* ═══ 6 · NOTHING FOUND ═══
     Arc + capsule = a magnifier, built from the same two primitives as everything
     else. Allowed because a search glass is the interface's own control, not a
     metaphor for one. */
  {
    const s = cell(row2, 'Nothing found', 'No results. A magnifier assembled from arc + capsule — the control itself, at illustration scale.');
    const size = 84;
    const a = arc(s, size, 12, 0, 360, 'border-strong', false);
    a.x = (W - size) / 2 - 8;
    a.y = (H - size) / 2 - 10;
    const handle = capsule(s, 12, 40, 'border-strong', false);
    handle.x = (W - size) / 2 - 8 + size - 6;
    handle.y = (H - size) / 2 - 10 + size - 8;
    handle.rotation = -45;
    /* One coral dot: the thing that is not there. */
    const d = dot(s, 10, 'category/coral');
    d.x = W / 2 - 13;
    d.y = H / 2 - 15;
  }

  /* ── ROW 3: THE 2.5D OPTION ──
     The user clarified that "no images" meant no PHOTOGRAPHS — 2D or 3D illustration
     is in play, and they asked about animating with three.js.

     These two cells are the argument for getting the 3D LOOK without a 3D RUNTIME.
     Depth here comes from three things, all free:
       · ISOMETRIC PROJECTION — a 30deg skew, so faces read as planes in space
       · FLAT SHADING — each face is a different STEP of the same hue (500 top,
         700 side), which is exactly what the ramp already gives us. Two flat tones
         read as lit-and-shadowed; no gradient needed, and both stay variable-bound
         so dark mode is correct for free.
       · OVERLAP AND OFFSET — never a blur or a soft shadow

     A gradient is the usual way to fake this and it is the one thing the user ruled
     out; the ramp step does the same job better, because it is a token.

     WHY NOT three.js IN THE APP (my recommendation, and it is a cost argument, not a
     taste one):
       · ~150KB gzipped minimum for a trimmed build, realistically 400KB+ once you add
         a loader and a scene. Spry's users are on Nigerian mobile data and mid-range
         Android — and these graphics live on EMPTY STATES and ONBOARDING, the exact
         moments a first-time user decides whether to trust the app. Paying half a
         megabyte to decorate the screen that says "nothing here yet" inverts the
         priority.
       · It does not survive the planned PWA -> React Native move cleanly. These SVG
         primitives export straight to react-native-svg.
       · A WebGL canvas is not variable-bound, so every theme change becomes bespoke
         code instead of a token swap.

     WHERE three.js DOES EARN ITS PLACE: the marketing site hero. Desktop, unmetered,
     one page, and its job is to sell rather than to inform. That is the right home for
     it — and keeping it there means the app stays fast while the landing page gets to
     show off.

     IF WE WANT REAL ANIMATED ILLUSTRATION IN THE APP LATER: Rive, not Lottie and not
     three.js. ~100KB runtime, vector, state-machine driven, and it has a first-class
     React Native renderer. Worth revisiting only if these primitives prove too plain
     in use. */
  const row3 = figma.createFrame();
  row3.name = 'Row 3 — 2.5D';
  row3.layoutMode = 'HORIZONTAL';
  row3.itemSpacing = 24;
  row3.fills = [];
  board.appendChild(row3);
  row3.layoutSizingHorizontal = 'HUG';
  row3.layoutSizingVertical = 'HUG';

  /* An isometric plane: a rectangle skewed 30deg. Figma has no skew transform, so the
     face is built as a 4-point VECTOR — exact, and still a flat fill. */
  const isoFace = (parent, pts, token) => {
    const v = figma.createVector();
    v.name = 'Face';
    v.vectorPaths = [
      {
        windingRule: 'NONZERO',
        data:
          'M ' + pts.map((p) => p[0] + ' ' + p[1]).join(' L ') + ' Z',
      },
    ];
    bind(v, token);
    v.strokes = [];
    parent.appendChild(v);
    return v;
  };

  /* ═══ 7 · ISOMETRIC CARD STACK ═══ */
  {
    const s = cell(
      row3,
      '2.5D — isometric stack',
      'Depth from a 30° projection + two ramp steps per solid (500 top, 700 side). No gradient, no runtime, still tokenised.',
    );
    /* Three slabs receding upward. Each is a top face (500) plus one side face (700),
       which is all it takes to read as a solid. */
    const slabs = [
      { y: 118, tok: 'cat-indigo', h: 14 },
      { y: 92, tok: 'cat-teal', h: 14 },
      { y: 66, tok: 'cat-coral', h: 14 },
    ];
    const cx = W / 2;
    const halfW = 62;
    const halfD = 30;
    for (const sl of slabs) {
      /* Side face first, so the top overlaps it. */
      isoFace(
        s,
        [
          [cx - halfW, sl.y],
          [cx, sl.y + halfD / 2],
          [cx, sl.y + halfD / 2 + sl.h],
          [cx - halfW, sl.y + sl.h],
        ],
        sl.tok + '/700',
      );
      isoFace(
        s,
        [
          [cx, sl.y + halfD / 2],
          [cx + halfW, sl.y],
          [cx + halfW, sl.y + sl.h],
          [cx, sl.y + halfD / 2 + sl.h],
        ],
        sl.tok + '/700',
      );
      /* Top face. */
      isoFace(
        s,
        [
          [cx - halfW, sl.y],
          [cx, sl.y - halfD / 2],
          [cx + halfW, sl.y],
          [cx, sl.y + halfD / 2],
        ],
        sl.tok + '/500',
      );
    }
  }

  /* ═══ 8 · EXTRUDED RING ═══
     The donut, given thickness the same way — a second arc offset downward in the
     700 step. One object, two tones, reads as a solid ring standing up. */
  {
    const s = cell(
      row3,
      '2.5D — extruded ring',
      'The same donut with a 700-step arc offset 8px below it. Reads as a solid; costs two nodes and stays theme-correct.',
    );
    const size = 116;
    const x = (W - size) / 2;
    const y = (H - size) / 2 - 6;
    /* The "side wall" — the same sweep, offset down, in the darker step. */
    const wall = arc(s, size, 16, 0, 300, 'cat-emerald/700');
    wall.x = x;
    wall.y = y + 9;
    /* The lit top surface. */
    const top = arc(s, size, 16, 0, 300, 'cat-emerald/500');
    top.x = x;
    top.y = y;
  }

  return JSON.stringify({
    id: board.id,
    x: Math.round(board.x),
    w: Math.round(board.width),
    h: Math.round(board.height),
    cells: 8,
  });
})();
