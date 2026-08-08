/**
 * scripts/check-icons.js — which Iconsax glyphs does the Figma file use?
 *
 * Run against the live Figma file with the figma-ds-cli:
 *
 *     figma-cli eval -f scripts/check-icons.js
 *
 * Walks every COMPONENT / COMPONENT_SET on the Style Guide page and returns each
 * distinct `vuesax/<weight>/<slug>` glyph it finds, with a usage count and the
 * components that reference it.
 *
 * WHY THIS EXISTS
 * `components/ui/icon.tsx` keeps a hand-curated `ICONS` map — a typed allowlist,
 * so `<Icon name="…" />` is a compile error for anything not in it. That's the
 * behaviour we want, but it means a component added to Figma LATER can reference
 * a glyph the map doesn't have yet, and nothing in the codebase would say so.
 *
 * This closes that gap: run it after any Figma change and diff the output
 * against the map. `scripts/icon-drift.cjs` does that comparison for you.
 *
 * Icon instances are not descended into — the glyph NAME is the whole payload,
 * and walking their vector internals is what made an earlier full-page dump big
 * enough to time out the CLI bridge.
 */
(async () => {
  const page = figma.root.children.find((p) => p.name === 'Style Guide');
  if (!page) return { error: 'no Style Guide page' };

  /** slug -> { count, weights, usedBy } */
  const seen = {};

  const walk = async (node, owner, depth) => {
    if (node.type === 'INSTANCE') {
      let main = null;
      try {
        const m = await node.getMainComponentAsync();
        main = m ? m.name : null;
      } catch {
        main = null;
      }
      if (main && main.indexOf('vuesax/') === 0) {
        // "vuesax/twotone/send-2" -> weight "twotone", slug "send-2"
        const parts = main.split('/');
        const weight = parts[1];
        const slug = parts.slice(2).join('/');
        const entry = (seen[slug] = seen[slug] || {
          count: 0,
          weights: [],
          usedBy: [],
        });
        entry.count += 1;
        if (entry.weights.indexOf(weight) === -1) entry.weights.push(weight);
        if (entry.usedBy.indexOf(owner) === -1) entry.usedBy.push(owner);
        return; // don't descend into glyph internals
      }
    }
    if (depth > 0 && 'children' in node) {
      for (const child of node.children) await walk(child, owner, depth - 1);
    }
  };

  for (const node of page.children) {
    if (node.type !== 'COMPONENT' && node.type !== 'COMPONENT_SET') continue;
    // Logo is brand artwork, not an icon.
    if (node.name === 'Logo') continue;
    await walk(node, node.name, 6);
  }

  // Emitted as compact "slug|weights|count|usedBy" lines rather than nested
  // objects: the CLI bridge drops responses past a few tens of KB, and the JSON
  // punctuation alone was enough to cross it.
  return Object.keys(seen)
    .sort()
    .map(
      (slug) =>
        slug +
        '|' +
        seen[slug].weights.sort().join('+') +
        '|' +
        seen[slug].count +
        '|' +
        seen[slug].usedBy.sort().join(','),
    );
})();
