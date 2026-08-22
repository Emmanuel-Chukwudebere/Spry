(async () => {
  /* Read-only. What the 2x render showed and what I need numbers for:
       1. The `₦186,400` centre block overflows the ring — measure it against the ring's
          INNER diameter, which is the real budget.
       2. Every money figure looks like it has a strikethrough. That is the Syne naira
          defect, but I need the actual font per text node to know which ones.
       3. Two arcs at the top of the ring read as the same colour. Read the BOUND
          variable on each arc and dot rather than eyeballing hues off a PNG. */
  const S = await figma.getNodeByIdAsync('468:12086');
  const out = { ring: null, centre: [], legend: [], arcs: [], prose: [] };

  const ring = S.findOne((n) => /^Donut|^Ring/.test(n.name));
  if (ring) out.ring = { name: ring.name, w: Math.round(ring.width), h: Math.round(ring.height) };

  const arc0 = S.findOne((n) => /^Arc/.test(n.name));
  if (arc0) out.ringStroke = arc0.strokeWeight;

  const varName = async (id) => {
    if (!id) return null;
    const v = await figma.variables.getVariableByIdAsync(id);
    return v ? v.name : null;
  };

  /* Arcs and legend dots: report the bound variable, not the resolved colour. A hue
     read off a screenshot is a guess; the binding is the fact. */
  for (const n of S.findAll((n) => /^Arc \/ /.test(n.name))) {
    const b = n.boundVariables?.strokes?.[0]?.id;
    out.arcs.push({ name: n.name, hue: await varName(b), weight: n.strokeWeight });
  }
  for (const row of S.findAll((n) => /^LegendRow/.test(n.name))) {
    const dot = row.findOne((n) => n.name === 'Dot');
    const texts = row.findAll((n) => n.type === 'TEXT');
    out.legend.push({
      row: row.name,
      w: Math.round(row.width),
      hue: dot ? await varName(dot.boundVariables?.fills?.[0]?.id) : null,
      texts: texts.map((t) => ({
        chars: t.characters,
        font: t.fontName.family + ' ' + t.fontName.style,
        size: t.fontSize,
        w: Math.round(t.width),
        x: Math.round(t.x),
      })),
    });
  }

  /* The centre block. Width against the ring's inner diameter is the only measurement
     that decides whether this fits. */
  const centre = S.findOne((n) => /Center|Centre|Total/.test(n.name));
  if (centre) {
    for (const t of centre.findAll((n) => n.type === 'TEXT')) {
      out.centre.push({
        chars: t.characters,
        font: t.fontName.family + ' ' + t.fontName.style,
        size: t.fontSize,
        w: Math.round(t.width),
        h: Math.round(t.height),
        x: Math.round(t.x),
        parent: t.parent.name,
      });
    }
    out.centreBox = { name: centre.name, w: Math.round(centre.width), x: Math.round(centre.x) };
  } else {
    /* Fall back to finding the big figure by its content. */
    for (const t of S.findAll((n) => n.type === 'TEXT' && /186,400/.test(n.characters))) {
      out.centre.push({
        chars: t.characters,
        font: t.fontName.family + ' ' + t.fontName.style,
        size: t.fontSize,
        w: Math.round(t.width),
        x: Math.round(t.x),
        parent: t.parent.name,
        parentW: Math.round(t.parent.width),
      });
    }
  }

  /* The prose, to find the stray space before the full stop. */
  for (const t of S.findAll((n) => n.type === 'TEXT' && /took|spent|fell/.test(n.characters))) {
    out.prose.push({ chars: t.characters, font: t.fontName.family + ' ' + t.fontName.style, w: Math.round(t.width) });
  }

  /* The bottom nav — the render shows only three tabs and no Money. */
  const nav = S.findOne((n) => /BottomNav/.test(n.name));
  if (nav) out.nav = nav.findAll((n) => n.type === 'TEXT').map((t) => t.characters);

  return JSON.stringify(out, null, 1);
})();
