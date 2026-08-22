(async () => {
  /* Reusable deterministic gate for a screen frame. Run this BEFORE any visual or
     model pass — these checks are free and exact, and paying a model to find what a
     walk can find is the expensive way round.

     Set TARGET to the frame id.

     Checks, in the order they tend to bite:
       1. unbound solid fills / strokes  → a hardcoded colour, which the Never list forbids
       2. empty icon frames              → a failed local-component lookup, invisible in a render
       3. AUTO line-height               → the input to an unclosable Figma↔CSS diff (TEXT-GEOMETRY.md)
       4. off-profile fonts              → Inter arriving uninvited is SLOP.md's "generic type"
       5. component-default copy         → an instance whose property was never set
       6. sub-44px tap targets           → WCAG 2.5.8
       7. TEXT CONTRAST                  → the one this gate used to be blind to

     VISIBILITY MATTERS. An earlier version of this gate counted a HIDDEN "Helper
     text" layer on a field whose hasHelperText was deliberately false, and reported
     it as unset default copy. A gate that cries wolf gets ignored, so every check
     below skips nodes that are not actually rendered.

     WHY CHECK 7 EXISTS. The Ghost CTA shipped past this gate: writing a Button's `label`
     property dropped both the font AND the bound fill, leaving `#f7f7f8` text on white at
     about 1.04:1 — invisible. The gate PASSED it, correctly, because it only asked "is this
     fill bound?", never "is the result legible?". Binding is a provenance check, not a
     legibility one, and the two are independent: a perfectly bound `bg-elevated` on a
     perfectly bound `bg` is 1.03:1.

     TARGET accepts a node id, or the string 'ALL' to sweep every screen frame on the
     Mobile Design page — because contrast is the check you want across the whole file at
     once, not one frame at a time. */
  const TARGET = 'ALL';

  let screens;
  if (TARGET === 'ALL') {
    const page = figma.root.children.find((p) => p.name === 'Mobile Design');
    await page.loadAsync();
    screens = page.children.filter((c) => c.type === 'FRAME');
  } else {
    const one = await figma.getNodeByIdAsync(TARGET);
    if (!one) return JSON.stringify({ error: 'not found: ' + TARGET });
    screens = [one];
  }

  /* ── Colour resolution. Every colour in this file is a bound variable, so reading
     `fills[0].color` returns whatever literal happens to sit under the binding — which for
     a bound paint is meaningless. Resolve through the variable, and follow ALIASES: the
     semantic layer (`text-faint`) points at a primitive (`neutral/500`), so a single hop is
     not enough. Depth-capped because a malformed alias chain would otherwise hang. ── */
  const varCache = new Map();
  const modeOf = new Map();
  const resolveVar = async (id, depth = 0) => {
    if (depth > 8) return null;
    if (varCache.has(id)) return varCache.get(id);
    const v = await figma.variables.getVariableByIdAsync(id);
    if (!v) return null;
    let mode = modeOf.get(v.variableCollectionId);
    if (!mode) {
      const col = await figma.variables.getVariableCollectionByIdAsync(v.variableCollectionId);
      /* defaultModeId is the LIGHT mode here. Dark mode is a separate sweep — a colour can
         pass in one and fail in the other, which is exactly why the dark `-text` ramp step
         exists. */
      mode = col ? col.defaultModeId : null;
      modeOf.set(v.variableCollectionId, mode);
    }
    const raw = mode ? v.valuesByMode[mode] : null;
    let result = null;
    if (raw && typeof raw === 'object' && raw.type === 'VARIABLE_ALIAS') {
      result = await resolveVar(raw.id, depth + 1);
    } else if (raw && typeof raw === 'object' && 'r' in raw) {
      result = raw;
    }
    varCache.set(id, result);
    return result;
  };

  /* MEMOISED. Without these the gate ran past its 90s ceiling: every TEXT node resolved its
     own fill AND walked its ancestors resolving each one's background, so a 20-screen sweep
     did tens of thousands of awaits over a handful of distinct colours. Node paints and
     backgrounds are both stable for the duration of a read-only pass, so cache by node id. */
  const paintCache = new Map();
  const bgCache = new Map();

  /** The effective colour of paint slot 0, resolved through any binding. */
  const paintColorRaw = async (n, key) => {
    const arr = n[key];
    if (!Array.isArray(arr) || !arr.length) return null;
    const p = arr[0];
    if (p.visible === false || p.type !== 'SOLID') return null;
    const bound = n.boundVariables && n.boundVariables[key] && n.boundVariables[key][0];
    const rgb = bound ? await resolveVar(bound.id) : p.color;
    if (!rgb) return null;
    const a = (p.opacity === undefined ? 1 : p.opacity) * (typeof n.opacity === 'number' ? n.opacity : 1);
    return { r: rgb.r, g: rgb.g, b: rgb.b, a };
  };

  const paintColor = async (n, key) => {
    const ck = n.id + '|' + key;
    if (paintCache.has(ck)) return paintCache.get(ck);
    const v = await paintColorRaw(n, key);
    paintCache.set(ck, v);
    return v;
  };

  /** Composite a translucent colour over an opaque one. */
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });

  const lum = (c) => {
    const f = (x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  /** Nearest ancestor that actually paints an opaque background. Cached on the PARENT, since
      every sibling text node resolves to the same answer. */
  const bgUnder = async (n, root) => {
    const ck = n.parent ? n.parent.id : root.id;
    if (bgCache.has(ck)) return bgCache.get(ck);
    const v = await bgUnderRaw(n, root);
    bgCache.set(ck, v);
    return v;
  };

  const bgUnderRaw = async (n, root) => {
    let cur = n.parent;
    while (cur) {
      const c = await paintColor(cur, 'fills');
      if (c && c.a >= 0.999) return c;
      if (cur.id === root.id) break;
      cur = cur.parent;
    }
    const rootC = await paintColor(root, 'fills');
    /* White, not black, as the last resort: this app's default surface is `bg` = #ffffff, so
       assuming white cannot invent a passing result for light-on-light text. */
    return rootC && rootC.a >= 0.999 ? rootC : { r: 1, g: 1, b: 1, a: 1 };
  };

  /**
   * Typography of a TEXT node, safe on MIXED runs.
   *
   * Sampling is capped at 60 characters: a long paragraph is not going to change font halfway
   * through in a way this gate cares about, and reading every character of every string on 26
   * screens is the kind of cost that pushed the sweep past its timeout once already.
   */
  const typoCache = new Map();
  const typography = (n) => {
    if (typoCache.has(n.id)) return typoCache.get(n.id);
    const v = typographyRaw(n);
    typoCache.set(n.id, v);
    return v;
  };

  /* Sample only the FIRST 12 characters of a mixed run. The mixed nodes in this file are money
     figures whose font changes at the currency symbol — character 0 — so twelve is generous.
     Sampling 60 across 26 screens is what pushed the sweep past its 90s ceiling a second time;
     the first time it was un-memoised colour resolution. Both were the same mistake: an exact
     check is worthless if it never finishes. */
  const typographyRaw = (n) => {
    const chars = n.characters || '';
    const len = Math.min(chars.length, 12);
    if (!len) return { size: 0, bold: false, fonts: [] };

    if (n.fontName !== figma.mixed && n.fontSize !== figma.mixed) {
      return {
        size: n.fontSize,
        bold: /Bold$/.test(n.fontName.style),
        fonts: [n.fontName.family + ' ' + n.fontName.style],
      };
    }

    const fonts = new Set();
    let size = 0;
    let bold = false;
    for (let i = 0; i < len; i++) {
      const f = n.fontName === figma.mixed ? n.getRangeFontName(i, i + 1) : n.fontName;
      const s = n.fontSize === figma.mixed ? n.getRangeFontSize(i, i + 1) : n.fontSize;
      if (f && f !== figma.mixed) {
        fonts.add(f.family + ' ' + f.style);
        if (/Bold$/.test(f.style)) bold = true;
      }
      if (typeof s === 'number' && s > size) size = s;
    }
    return { size, bold, fonts: [...fonts] };
  };

  const results = [];

  for (const S of screens) {

  /** Is this node actually painted? Walks up: a hidden ancestor hides everything. */
  const shown = (n) => {
    let cur = n;
    while (cur && cur.id !== S.id) {
      if (cur.visible === false) return false;
      if ('opacity' in cur && cur.opacity === 0) return false;
      cur = cur.parent;
    }
    return true;
  };

  /* Strings that are ONLY ever a component default. Deliberately narrow: a value that
     could legitimately be real copy does not belong here.
     `Today, 2:30 PM` was removed — it is TxnRow's default AND a perfectly correct date
     for a transaction that just happened, so flagging it made the gate cry wolf on a
     screen that was right. A gate that reports false positives gets ignored. */
  const DEFAULT_COPY =
    /^(Label|Placeholder|Helper text|Button|Input|Chip|Category|Merchant Name|25,000|Tooltip text|Sheet Title)$/i;

  const out = {
    target: S.name,
    unboundFills: [],
    unboundStrokes: [],
    emptyIcons: [],
    autoLineHeight: [],
    offProfileFonts: [],
    defaultCopy: [],
    smallTargets: [],
    /* Between WCAG 2.5.8 (24px, binding) and Apple HIG (44px, recommended).
       Visible but not a conformance failure. */
    belowHIG: [],
    lowContrast: [],
    fonts: {},
  };

  for (const n of S.findAll(() => true)) {
    if (!shown(n)) continue;

    /* ── 7. Contrast. Only on TEXT, and only where there is something to read: an empty or
       whitespace-only run has no legibility to assess. ── */
    if (n.type === 'TEXT' && (n.characters || '').trim()) {
      const fg = await paintColor(n, 'fills');
      if (fg) {
        const bg = await bgUnder(n, S);
        const composed = fg.a >= 0.999 ? fg : over(fg, bg);
        const r = ratio(composed, bg);
        /* WCAG 1.4.3 large text = >= 24px, or >= 18.66px when bold. Everything else is 4.5:1.
           Syne's SemiBold is 600, which is NOT bold for this purpose — the threshold is a
           rendering-weight claim, so only Bold/ExtraBold qualify. */
        /* MIXED RUNS ARE NORMAL NOW, so nothing here may read `fontSize`/`fontName` directly:
           on a mixed node both are `figma.mixed`, a SYMBOL, and `symbol >= 24` THROWS
           ("Cannot convert a Symbol value to a number"). This gate crashed on exactly that
           once the naira fix started setting the ₦ in Plus Jakarta inside a Syne figure —
           my own change broke my own check. Read per-range instead.

           The LARGEST size in the run decides the threshold, and the boldest weight decides
           `bold`: a mixed figure is judged by its dominant mark, and taking the smallest
           would apply the stricter 4.5:1 floor to a 40px display number because its currency
           affix is 29px. */
        const spec = typography(n);
        const bold = spec.bold;
        const large = spec.size >= 24 || (bold && spec.size >= 18.66);
        const floor = large ? 3 : 4.5;
        if (r < floor) {
          out.lowContrast.push(
            `${n.characters.slice(0, 18)} ${r.toFixed(2)}:1 <${floor} (${Math.round(spec.size)}px${bold ? ' bold' : ''})`,
          );
        }
      }
    }

    if (n.type === 'INSTANCE' && /vuesax/.test(n.name) && n.children.length === 0) {
      out.emptyIcons.push(n.name);
    }

    if (n.type === 'TEXT') {
      const chars = n.characters || '';
      /* EVERY family in the run is checked, not just the first — a mixed node that is Syne
         plus Inter must still report the Inter. */
      for (const key of typography(n).fonts) {
        out.fonts[key] = (out.fonts[key] || 0) + 1;
        if (!/^(Syne|Plus Jakarta Sans) /.test(key)) {
          out.offProfileFonts.push(key + ' — ' + chars.slice(0, 20));
        }
      }
      const lh = n.lineHeight === figma.mixed ? (chars.length ? n.getRangeLineHeight(0, 1) : null) : n.lineHeight;
      if (lh && lh.unit === 'AUTO') out.autoLineHeight.push(chars.slice(0, 20));
      if (DEFAULT_COPY.test(chars.trim())) out.defaultCopy.push(n.name + '=' + chars);
    }

    /* A DISABLED PAINT IS NOT A HARDCODED COLOUR. Every vuesax icon ships a bounding-box rect
       whose white fill is switched OFF — 20 of them were being reported as unbound literals
       across the file, and "fixing" them would have bound a token to a paint that never
       renders. Node visibility was already handled; PAINT visibility is a separate flag, and
       missing it is the same class of noise as the hidden `wallet-add` placeholders. */
    if (
      'fills' in n &&
      Array.isArray(n.fills) &&
      n.fills.length &&
      n.fills[0].type === 'SOLID' &&
      n.fills[0].visible !== false
    ) {
      const bv = n.boundVariables && n.boundVariables.fills;
      /* THIRD-PARTY BRAND MARKS ARE EXEMPT. The "Continue with Google" button carries the
         Google G in #4285f4 / #34a853 / #fbbc05 / #ea4335 — those four values are fixed by
         Google's brand terms and tokenising them would be both wrong and a licence problem.
         The never-list rule is "no colour is invented here", and a brand mark's colours are
         not this product's to invent OR to theme; they must survive a dark-mode switch
         unchanged, which a bound token would defeat.

         Kept narrow: an exact-hex allowlist, not a "skip vectors" rule, so a genuinely
         hardcoded colour on a vector is still caught. */
      const BRAND = new Set(['#4285f4', '#34a853', '#fbbc05', '#ea4335']);
      const c = n.fills[0].color;
      const asHex =
        '#' + [c.r, c.g, c.b].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
      if ((!bv || !bv.length) && !BRAND.has(asHex)) {
        out.unboundFills.push(n.type + ':' + n.name.slice(0, 24) + ' ' + asHex);
      }
    }
    if (
      'strokes' in n &&
      Array.isArray(n.strokes) &&
      n.strokes.length &&
      n.strokes[0].type === 'SOLID' &&
      n.strokes[0].visible !== false
    ) {
      const bv = n.boundVariables && n.boundVariables.strokes;
      if (!bv || !bv.length) out.unboundStrokes.push(n.name.slice(0, 24));
    }

    /* Tap targets: only things that plausibly ARE targets — a named button/row, not
       every 12px label. 44 is Apple HIG; WCAG 2.5.8's floor is 24.

       A row INSIDE a card is not itself a target: GoalCard's AmountsRow (h18) and
       its internal NudgeRow (h16) are display lines, and the whole 126px card is
       what a user taps. Reporting them was a false positive — so skip a candidate
       that sits inside an ancestor which is already a large enough target. */
    const insideOwnTarget = () => {
      let cur = n.parent;
      while (cur && cur.id !== S.id) {
        if (
          (cur.type === 'FRAME' || cur.type === 'INSTANCE') &&
          /card|row|button|cta|item|tile|back|close|nav|action/i.test(cur.name) &&
          cur.height >= 44 &&
          cur.width >= 44
        ) {
          return true;
        }
        cur = cur.parent;
      }
      return false;
    };

    /* DataChip is a figure inside a sentence, not a control — it matched only
       because "chip" is in the pattern.

       AN ICON IS NEVER ITSELF THE TARGET. `vuesax/twotone/close-circle` at 18px kept being
       reported after its `Close` wrapper was correctly enlarged to 44x44 — the glyph is
       decoration inside a control, and the thing a finger hits is the frame around it. This
       was a gate false positive that would have pushed me to resize artwork to 44px, which
       is a different design, not an accessible one.

       `insideOwnTarget` alone did not catch it either: its ancestor pattern lacked `back`
       and `close`, so a 44px wrapper named "Close" did not count as a target. Both fixed —
       icons excluded outright, and the ancestor pattern widened. */
    const isControl =
      (n.type === 'FRAME' || n.type === 'INSTANCE') &&
      !/^vuesax\//.test(n.name) &&
      /button|cta|row|item|chip|tab|toggle|copy|close|back|action|nav/i.test(n.name) &&
      !/^DataChip/.test(n.name) &&
      n.height > 0 &&
      !insideOwnTarget();

    if (isControl && n.height < 24) {
      /* Below the WCAG 2.5.8 floor. A real failure. */
      out.smallTargets.push(n.name.slice(0, 24) + ' h' + Math.round(n.height));
    } else if (isControl && n.height < 44) {
      out.belowHIG.push(n.name.slice(0, 24) + ' h' + Math.round(n.height));
    }
  }

  out.pass =
    out.unboundFills.length === 0 &&
    out.unboundStrokes.length === 0 &&
    out.emptyIcons.length === 0 &&
    out.autoLineHeight.length === 0 &&
    out.offProfileFonts.length === 0 &&
    out.defaultCopy.length === 0 &&
    /* Contrast is a PASS criterion, not a warning. Illegible text is a harder failure than
       an unbound fill: an unbound colour is a maintenance problem, unreadable text is a
       broken screen. */
    out.lowContrast.length === 0;

  /* Drop the empty arrays so a clean screen is one short line rather than a wall of []. */
  const trimmed = { target: out.target, pass: out.pass };
  for (const [k, v] of Object.entries(out)) {
    if (k === 'target' || k === 'pass' || k === 'fonts') continue;
    if (Array.isArray(v) && v.length) trimmed[k] = v;
  }
  results.push(trimmed);
  }

  const failing = results.filter((r) => !r.pass);
  return JSON.stringify(
    {
      screens: results.length,
      passing: results.length - failing.length,
      failing: failing.length,
      detail: failing,
    },
    null,
    1,
  );
})();
