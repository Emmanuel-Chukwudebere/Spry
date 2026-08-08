/**
 * scripts/export-logos.js — Figma `Logo` set → public/brand/*.svg
 *
 * Run against the live Figma file with the figma-ds-cli:
 *
 *     figma-cli eval -f scripts/export-logos.js > logos.json
 *
 * then write each entry's `svg` to `public/brand/<key>.svg`, rewriting the root
 * element's `width`/`height`/`viewBox` to the returned tight `box` (padded 1px)
 * so the mark scales to whatever box CSS gives it.
 *
 * Two things this handles that a plain `exportAsync` does not:
 *
 *   1. **The background plate.** Each variant's first child is a full-bleed rect
 *      ("Vector") painted #FDFDFD or near-black. Exported as-is, the SVG carries
 *      an opaque square that shows up as a light box on a dark page. Anything
 *      covering ≥95% of the frame is hidden for the export, then restored.
 *
 *   2. **The 500×500 canvas.** The art occupies ~280×80 of it, so an un-cropped
 *      export is mostly empty space and impossible to align. The tight bounding
 *      box of the remaining children is computed and returned.
 *
 * The exported art is multi-colour brand material with a fixed blue — it is NOT
 * token-bound and must not be recoloured.
 */
(async () => {
  const ids = {
    // Figma's ON_WHITE / ON_BLACK names the BACKGROUND; the art is the inverse.
    'spry-wordmark-light': '197:2328', // Variant=SPRY_ON_WHITE       (dark art)
    'spry-wordmark-dark': '197:2325', // Variant=SPRY_ON_BLACK       (light art)
    'spry-icon-light': '197:2326', // Variant=SPRY_ICON_ON_WHITE
    'spry-icon-dark': '197:2327', // Variant=SPRY_ICON_ON_BLACK
  };

  const out = {};
  for (const [name, id] of Object.entries(ids)) {
    const node = await figma.getNodeByIdAsync(id);
    if (!node) {
      out[name] = null;
      continue;
    }

    // --- 1. Hide the full-bleed background plate. ---
    const hidden = [];
    for (const child of node.children) {
      const covers =
        child.width >= node.width * 0.95 && child.height >= node.height * 0.95;
      if (covers && child.visible) {
        child.visible = false;
        hidden.push(child);
      }
    }

    // --- 2. Tight bbox of what remains, in frame-local coordinates. ---
    const frame = node.absoluteBoundingBox;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const child of node.children) {
      if (!child.visible) continue;
      const b = child.absoluteBoundingBox;
      if (!b) continue;
      minX = Math.min(minX, b.x - frame.x);
      minY = Math.min(minY, b.y - frame.y);
      maxX = Math.max(maxX, b.x - frame.x + b.width);
      maxY = Math.max(maxY, b.y - frame.y + b.height);
    }

    const bytes = await node.exportAsync({ format: 'SVG' });

    // Always restore visibility — this mutates the real document.
    for (const child of hidden) child.visible = true;

    out[name] = {
      svg: String.fromCharCode.apply(null, Array.from(bytes)),
      box: {
        x: Math.floor(minX),
        y: Math.floor(minY),
        w: Math.ceil(maxX - minX),
        h: Math.ceil(maxY - minY),
      },
    };
  }

  return out;
})();
