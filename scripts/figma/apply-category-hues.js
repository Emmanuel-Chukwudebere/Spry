(async () => {
  /* Applies the category palette to the screens that already exist, and drops the
     pill — the two halves of the user's instruction:

       "hues even in the already created screens and other colours too"
       "you don't need to put them in a pill, you can change the colour"

     WHAT CHANGES IN A CategoryChip INSTANCE:
       · the pill's own fill is REMOVED (a container implies a control; on a row that
         is not tappable it drew a box around information for nothing)
       · the icon badge's disc fill is removed and the GLYPH takes the category hue
       · the name stays `text` — in the bare form the hue is carried by the glyph, so
         colouring the label too would double-encode one fact

     THE HUE COMES FROM THE CATEGORY NAME, via the same table the app uses
     (lib/categories/icons.ts). Hardcoding a hue per instance is how Figma and code
     drift, and the whole point of the table is that "Transport is teal" is true in
     both places.

     Deliberately NOT touched: the money figures (a credit is not green — the money
     rule stands), the nav, and any chrome. Colour is spent on identity and data, not
     on decoration. */
  for (const s of ['Regular', 'Medium', 'SemiBold']) {
    await figma.loadFontAsync({ family: 'Plus Jakarta Sans', style: s });
  }

  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;

  /* Mirrors lib/categories/icons.ts. Only the keywords that can actually appear on a
     built screen — the full table lives in code. */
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
    /* citron: an unclassified category should look like a real category, not a grey
       nothing — but takes the least loaded hue so it implies no meaning we did not
       determine. */
    return 'citron';
  };

  const bindFill = (n, token) => {
    if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) return false;
    if (n.fills[0].type !== 'SOLID') return false;
    const v = V[token];
    if (!v) return false;
    const a = JSON.parse(JSON.stringify(n.fills));
    a[0] = figma.variables.setBoundVariableForPaint(a[0], 'color', v);
    n.fills = a;
    return true;
  };

  const page = figma.root.children.find((p) => p.name === 'Mobile Design');
  const log = [];

  for (const S of page.children) {
    const chips = S.findAll((n) => n.type === 'INSTANCE' && /CategoryChip/.test(n.name));
    if (!chips.length) continue;

    for (const chip of chips) {
      /* The category NAME drives the hue, so read it off the chip rather than
         guessing from the row. */
      const label = chip.findAll((n) => n.type === 'TEXT')[0];
      const name = label ? label.characters : '';
      const hue = hueFor(name);
      const token = 'category/' + hue;

      /* 1. Drop the pill. The chip keeps its padding so the row's rhythm does not
            shift, but the ground goes. */
      chip.fills = [];

      /* 2. The badge disc loses its fill; the glyph takes the hue. */
      for (const d of chip.findAll((n) => /IconBadge/.test(n.name))) d.fills = [];
      let painted = 0;
      for (const g of chip.findAll((n) => /vuesax/.test(n.name))) {
        for (const n of [g, ...g.findAll(() => true)]) {
          if (bindFill(n, token)) painted++;
        }
      }

      /* 3. The name stays `text`: in the bare form the glyph already carries the
            hue, and colouring the label too would double-encode one fact. */
      if (label) bindFill(label, 'text');

      log.push(S.name.slice(0, 22) + ' | ' + name + ' -> ' + hue + ' (' + painted + ' paths)');
    }

    /* Auto-layout can grow a frame when a fill is removed and a hug recalculates. */
    if (S.height !== 844) {
      S.resize(390, 844);
      const nav = S.children.find((c) => /BottomNav/.test(c.name));
      if (nav && nav.layoutPositioning === 'ABSOLUTE') nav.y = 844 - nav.height;
    }
  }

  return JSON.stringify(log);
})();
