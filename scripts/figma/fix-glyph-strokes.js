(async () => {
  /* THE GLYPHS WENT BLANK because I painted the wrong property.

     A twotone vuesax glyph is drawn with STROKES, not fills — every VECTOR inside it
     reports `fills.length === 0` and carries its colour on `strokes`. The previous
     pass bound fills only, so it painted nothing and reported "1 paths" per chip
     (it had found the wrapper INSTANCE, which does have a fill array, not the
     drawing). The chips rendered as faint outlines.

     Two things that only show up once you look at the real node tree:

     1. `stroke` is where the colour lives. It also means the twotone SECOND TONE is
        an OPACITY on a group (0.4) rather than a second colour — so binding one
        stroke colour to every path preserves the weight relationship automatically.
        Nothing needs a second token.

     2. Some paths sit at `opacity: 0`. Those are the glyph's hidden bounding paths;
        painting them is harmless but pointless, and they must NOT be made visible.

     Belt and braces: bind BOTH strokes and fills where each exists, since a few
     glyphs in the set mix the two. Cheap, and removes a whole class of "why is this
     one glyph grey" question later. */
  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;

  const HUE_RULES = [
    [['uber eats', 'eats'], 'coral'],
    [['japa', 'relocat'], 'lime'],
    [['fund', 'saving', 'emergency'], 'lime'],
    [['fuel', 'petrol'], 'amber'],
    [['flight', 'travel'], 'teal'],
    [['transport', 'uber', 'bolt', 'taxi', 'ride', 'car'], 'teal'],
    [['coffee', 'cafe'], 'coral'],
    [['dining', 'restaurant', 'food', 'lunch'], 'coral'],
    [['grocer', 'market', 'shoprite'], 'citron'],
    [['rent', 'housing', 'home'], 'indigo'],
    [['electric', 'nepa', 'power'], 'indigo'],
    [['data', 'airtime', 'mobile'], 'indigo'],
    [['bill', 'utility', 'subscription'], 'indigo'],
    [['health', 'medical', 'pharmacy'], 'pink'],
    [['school', 'tuition', 'education'], 'purple'],
    [['gift', 'donation', 'tithe'], 'magenta'],
    [['entertainment', 'movie', 'game'], 'purple'],
    [['grooming', 'salon'], 'magenta'],
    [['clothes', 'fashion'], 'magenta'],
    [['shopping', 'shop'], 'magenta'],
    [['salary', 'wage', 'payroll'], 'emerald'],
    [['freelance', 'client', 'invoice'], 'emerald'],
    [['business', 'sales', 'trading'], 'emerald'],
    [['investment', 'interest'], 'lime'],
    [['income', 'refund'], 'emerald'],
    [['transfer', 'bank'], 'amber'],
    [['loan', 'debt'], 'coral'],
    [['fee', 'charge', 'tax'], 'coral'],
  ];
  const hueFor = (name) => {
    const n = (name || '').toLowerCase();
    for (const [kws, hue] of HUE_RULES) if (kws.some((k) => n.indexOf(k) !== -1)) return hue;
    return 'citron';
  };

  /* Paint whichever property actually carries the drawing. Returns how many real
     paths were touched, so the log cannot claim success on a wrapper again. */
  const paint = (node, token) => {
    const v = V[token];
    if (!v) return 0;
    let n = 0;
    for (const key of ['strokes', 'fills']) {
      if (!(key in node)) continue;
      const arr = node[key];
      if (!Array.isArray(arr) || !arr.length) continue;
      if (arr[0].type !== 'SOLID') continue;
      const copy = JSON.parse(JSON.stringify(arr));
      copy[0] = figma.variables.setBoundVariableForPaint(copy[0], 'color', v);
      node[key] = copy;
      n++;
    }
    return n;
  };

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const log = [];

  for (const S of page.children) {
    for (const chip of S.findAll((n) => n.type === 'INSTANCE' && /CategoryChip/.test(n.name))) {
      const label = chip.findAll((n) => n.type === 'TEXT')[0];
      const name = label ? label.characters : '';
      const token = 'category/' + hueFor(name);

      let strokes = 0;
      let fills = 0;
      for (const g of chip.findAll((n) => /vuesax/.test(n.name))) {
        for (const node of [g, ...g.findAll(() => true)]) {
          if ('strokes' in node && Array.isArray(node.strokes) && node.strokes.length) {
            if (paint(node, token)) strokes++;
          } else if ('fills' in node && Array.isArray(node.fills) && node.fills.length) {
            if (paint(node, token)) fills++;
          }
        }
      }
      log.push(
        S.name.slice(0, 20) + ' | ' + name + ' -> ' + hueFor(name) +
          ' (strokes ' + strokes + ', fills ' + fills + ')',
      );
    }
    if (S.height !== 844) {
      S.resize(390, 844);
      const nav = S.children.find((c) => /BottomNav/.test(c.name));
      if (nav && nav.layoutPositioning === 'ABSOLUTE') nav.y = 844 - nav.height;
    }
  }

  return JSON.stringify(log);
})();
