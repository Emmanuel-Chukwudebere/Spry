(async () => {
  /* BottomNav's remaining unbound fills, and why they are NOT all the same bug.

     Measured: #f7f7f8 at opacity 0.2 (Main, Tab=*, Composer) and 0.4
     (VoiceButton), plus #ffffff at opacity 1 on the `gps` icon instances.

     THE GLASS FILLS ARE DELIBERATE MATERIAL. globals.css documents Figma's GLASS
     verbatim: `frost 0.1` maps to a 20% fill opacity, and the comment is explicit
     that this is CLEAR glass, not frosted — a heavy blur would be wrong. So the
     0.2/0.4 opacity is the material and must survive.

     What is wrong is the COLOUR being hardcoded. #f7f7f8 is exactly the
     `surface-2` token in Light mode, so at present the bar happens to look right
     in Light and is wrong in Dark: the pane would stay near-white over a
     near-black background, which is the inverse of the intended material. Binding
     the colour while preserving opacity fixes dark mode and satisfies the gate,
     without touching the glass recipe.

     THE `gps` ICONS ARE A DIFFERENT BUG. #ffffff at full opacity is an unbound
     glyph paint — pure white on a white surface, invisible in Light mode. The
     other tab glyphs were bound in the earlier library pass; these were missed
     because they sit one level deeper (an instance inside the tab, not a direct
     child). They take the same role treatment as their siblings: the ACTIVE tab's
     glyph inverts on the ink pill, an inactive one is text-muted. */
  const V = {};
  for (const v of await figma.variables.getLocalVariablesAsync()) if (!V[v.name]) V[v.name] = v;

  const NAV = await figma.getNodeByIdAsync('274:4721');
  const log = [];

  for (const variant of NAV.children) {
    let glass = 0;
    let glyphs = 0;

    for (const n of variant.findAll(() => true)) {
      if (!('fills' in n) || !Array.isArray(n.fills) || !n.fills.length) continue;
      if (n.fills[0].type !== 'SOLID') continue;
      const bv = n.boundVariables && n.boundVariables.fills;
      if (bv && bv.length) continue;

      const op = n.fills[0].opacity === undefined ? 1 : n.fills[0].opacity;
      const f = JSON.parse(JSON.stringify(n.fills));

      if (op < 1) {
        /* Glass. Bind the colour, keep the opacity — the opacity IS the frost. */
        f[0] = figma.variables.setBoundVariableForPaint(f[0], 'color', V['surface-2']);
        f[0].opacity = op;
        n.fills = f;
        glass++;
        continue;
      }

      /* An opaque unbound paint at this depth is a glyph. Decide its role by
         whether it sits inside the ACTIVE tab. */
      let onActive = false;
      let p = n.parent;
      while (p && p.id !== variant.id) {
        if (/Tab=/.test(p.name || '') && variant.name.indexOf(p.name.replace('Tab=', '')) !== -1) {
          onActive = true;
          break;
        }
        p = p.parent;
      }
      f[0] = figma.variables.setBoundVariableForPaint(
        f[0],
        'color',
        V[onActive ? 'on-primary' : 'text-muted'],
      );
      n.fills = f;
      glyphs++;
    }

    log.push(variant.name + ': glass ' + glass + ', glyphs ' + glyphs);
  }

  return JSON.stringify(log);
})();
