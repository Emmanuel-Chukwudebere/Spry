/**
 * scripts/dump-component-css.js — Figma components → resolved CSS.
 *
 * Run against the live Figma file with the figma-ds-cli:
 *
 *     figma-cli eval -f scripts/dump-component-css.js > component-css.json
 *
 * Walks every COMPONENT / COMPONENT_SET on the Style Guide page and returns each
 * node's `getCSSAsync()` output, its text-style binding, and its icon instance's
 * main-component name — recursively, to `MAX_DEPTH`.
 *
 * This is the source of truth for porting a component to React. `getCSSAsync`
 * emits `var(--token, #fallback)` for anything bound to a variable, so the dump
 * shows exactly which semantic token each fill, stroke and label resolves to —
 * which is the only reliable way to know whether e.g. Ghost/Pressed darkens its
 * border or its fill. Do NOT port a component from a screenshot or from memory;
 * read its entry here.
 */
(async () => {
  // Declared INSIDE the IIFE: the figma-cli eval context is reused between
  // calls, so a top-level `const` collides with itself on a second run.
  const MAX_DEPTH = 4;

  const page = figma.root.children.find((p) => p.name === 'Style Guide');
  if (!page) return { error: 'no Style Guide page' };

  const describe = async (n, depth) => {
    const o = {
      name: n.name,
      type: n.type,
      w: Math.round(n.width || 0),
      h: Math.round(n.height || 0),
    };

    // Only the properties a port actually consumes. `getCSSAsync` returns
    // dozens of keys per node (every font metric, every flex default), and
    // keeping them all pushed a single Button set past 300 KB — big enough to
    // time out the CLI's bridge and kill the daemon.
    const KEEP = [
      'display', 'flex-direction', 'padding', 'gap', 'justify-content',
      'align-items', 'align-self', 'flex', 'width', 'height', 'min-height',
      'border-radius', 'background', 'border', 'box-shadow', 'opacity',
      'color', 'backdrop-filter', 'text-align', 'aspect-ratio',
    ];
    try {
      const full = await n.getCSSAsync();
      o.css = {};
      for (const k of KEEP) if (full[k] !== undefined) o.css[k] = full[k];
    } catch {
      o.css = {};
    }

    // Auto-layout facts `getCSSAsync` flattens away but a port needs.
    if ('layoutMode' in n && n.layoutMode && n.layoutMode !== 'NONE') {
      o.layout = {
        mode: n.layoutMode,
        gap: n.itemSpacing,
        pad: [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft],
        align: `${n.primaryAxisAlignItems}/${n.counterAxisAlignItems}`,
        sizing: `${n.primaryAxisSizingMode}/${n.counterAxisSizingMode}`,
      };
    }

    if (n.type === 'TEXT') {
      o.chars = n.characters;
      try {
        if (n.textStyleId && typeof n.textStyleId === 'string') {
          const st = await figma.getStyleByIdAsync(n.textStyleId);
          o.textStyle = st ? st.name : null;
        }
      } catch {
        o.textStyle = null;
      }
    }

    // Which Vuesax glyph (or nested DS component) an instance points at.
    let isIcon = false;
    if (n.type === 'INSTANCE') {
      try {
        const m = await n.getMainComponentAsync();
        o.main = m ? m.name : null;
        // An icon instance's internals are vector paths we never port — the
        // glyph NAME is the whole payload. Descending into them made a single
        // Button dump 316 KB and timed out the CLI bridge.
        isIcon = Boolean(o.main && o.main.startsWith('vuesax/'));
      } catch {
        o.main = null;
      }
    }
    // Same reasoning for a raw vector: record that it exists, not its geometry.
    if (n.type === 'VECTOR' || n.type === 'BOOLEAN_OPERATION') isIcon = true;

    if (!isIcon && depth > 0 && 'children' in n) {
      o.kids = [];
      for (const c of n.children) o.kids.push(await describe(c, depth - 1));
    }
    return o;
  };

  const out = [];
  for (const node of page.children) {
    if (node.type === 'COMPONENT_SET') {
      const variants = [];
      for (const v of node.children) variants.push(await describe(v, MAX_DEPTH));
      out.push({
        name: node.name,
        type: 'SET',
        props: node.componentPropertyDefinitions
          ? Object.entries(node.componentPropertyDefinitions).map(([k, d]) => ({
              key: k,
              type: d.type,
              options: d.variantOptions || null,
              default: d.type === 'VARIANT' ? null : d.defaultValue,
            }))
          : [],
        variants,
      });
    } else if (node.type === 'COMPONENT') {
      const entry = await describe(node, MAX_DEPTH);
      entry.type = 'COMPONENT';
      entry.props = node.componentPropertyDefinitions
        ? Object.entries(node.componentPropertyDefinitions).map(([k, d]) => ({
            key: k,
            type: d.type,
            default: d.defaultValue,
          }))
        : [];
      out.push(entry);
    }
  }
  return out;
})();
