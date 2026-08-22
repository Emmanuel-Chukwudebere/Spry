/* CAPTURE — "the alert becomes a row". The first Rive piece for Spry.
 *
 * WHY THIS SUBJECT. Spry's actual magic is that a GTBank SMS lands and turns into a
 * categorised transaction without the user typing anything. Every other candidate
 * illustration (an empty ring, a goal jar) is a still life that SVG draws for 0 KB.
 * This one is a TRANSFORMATION — told statically it is just two pictures side by side,
 * and the claim "it becomes" is the part that carries the product. That is the test
 * TASTE.md sets for reaching past SVG: motion has to be the content, not the polish.
 *
 * WHY ONE CARD AND NOT TWO. The card is a single shape that morphs: 240x64 outlined →
 * 320x72 filled. Two cards cross-fading would say "an alert, and also a row"; one card
 * changing says "the alert IS the row now". Same for the two text bars — they travel
 * from their positions in the message to their positions in the row rather than being
 * replaced, so the eye can follow the same object across the change.
 *
 * THE OUTLINE→FILL SWITCH IS THE ARGUMENT, NOT DECORATION. The alert starts as a
 * stroke-only card with a transparent fill: it is a stranger's message, not yet Spry's.
 * It ends filled with `bg-elevated` and no stroke: it is now the app's own record. The
 * DS already draws those two treatments that way, so the transition is legible without
 * a caption.
 *
 * FREQUENCY TIER. This runs in onboarding — rare / first-time, which per the motion
 * matrix is the one tier where a ~1.7s beat and a little overshoot are welcome. It must
 * never be reached for on a surface a user sees daily.
 *
 * HUE BUDGET: one hue (`cat-teal`, Transport — the same category the seeded Uber row
 * uses) plus neutrals. The rule allows three; using one is the point.
 *
 * THE COST, STATED PLAINLY: these hexes are BAKED. Rive is not variable-bound, so a
 * token change or dark mode does not reach this file — it has to be re-run. That is the
 * one property SVG keeps and Rive loses, and it is why this stays the exception rather
 * than the default.
 */
import { handshake, call, runBatch } from './rive.mjs';

/* Light-mode values, read from app/globals.css — never retyped from memory.
   Rive wants #aarrggbb, so alpha leads. */
const C = {
  cardFillOff: '#00f7f7f8', //  bg-elevated, transparent — the alert has no ground
  cardFillOn: '#fff7f7f8', //   bg-elevated, opaque — the row does
  borderOn: '#ffe6e6e9', //     border
  borderOff: '#00e6e6e9',
  text: '#ff0a0a0b',
  faint: '#ff6b6b72',
  teal: '#ff199ea3', //         cat-teal — Transport
};
/* Disc and Amount are painted OPAQUE even though they start invisible. They fade via
   the SHAPE's opacity, not via their fill's alpha — animating both would multiply into
   a double fade, and shape opacity is also what carries the disc's scale-in. Pick one
   channel per effect and leave the other alone. */

/* GEOMETRY. Derived, not eyeballed — every number below comes from the app's own
   spacing so the illustrated row is the real row's proportions.

   Artboard 350x220. 350 is a Spry screen's content width (390 - 2x20 padding), so the
   illustration drops into a screen at 1:1 with no scaling.

   ROW (end state): 320 wide centred at x=175 → edges 15..335. Card padding 16 →
   content 31..319. Disc 40 → centre x=51. Text block starts 31+40+12=83.
   AMOUNT right-aligned: right edge 319, 56 wide → centre x=291.

   ALERT (start state): 240 wide centred at x=175 → edges 55..295, content 71..279.
   Deliberately a different width and x so BOTH axes move during the morph — a bar that
   only changes length reads as a resize, not a relocation. */
const G = {
  alert: { x: 175, y: 62, w: 240, h: 64, r: 16 },
  row: { x: 175, y: 150, w: 320, h: 72, r: 20 },
  primary: { from: { x: 147, y: 54, w: 152, h: 6, r: 3 }, to: { x: 131, y: 141, w: 96, h: 8, r: 4 } },
  secondary: { from: { x: 119, y: 74, w: 96, h: 6, r: 3 }, to: { x: 115, y: 159, w: 64, h: 6, r: 3 } },
  disc: { x: 51, y: 150, d: 40 },
  amount: { x: 291, y: 150, w: 56, h: 10, r: 5 },
};

const rect = (name, g, paints) => ({
  primitive: 'rectangle',
  name,
  x: g.x,
  y: g.y,
  width: g.w,
  height: g.h,
  cornerRadius: g.r,
  paints,
});

async function main() {
  await handshake();

  /* Locate the artboard by NAME, never by a remembered id — an id that drifted is how
     a build silently paints into the wrong place. */
  const boards = JSON.parse((await call('list_artboards', {})).text);
  const board = (boards.artboards || []).find((a) => a.name === 'Capture');
  if (!board) throw new Error('No artboard named "Capture". Create it first.');
  console.log(`artboard Capture = ${board.id} (${board.width}x${board.height})`);

  /* Make the script re-runnable. Iterating on an illustration means running this many
     times, and without a reset each run stacks another five shapes on top of the last —
     which looks like a rendering bug rather than a duplicate.
     The first version of this read `before.children`, which does not exist — the
     response is `{objects:[...]}` and the artboard is one entry inside it. It found
     nothing, deleted nothing, reported nothing wrong, and the next run left TWO full
     sets of shapes stacked on the artboard. Same failure shape as every other bug in
     this project: a routine says OK while doing nothing. So this now counts what it
     actually matched and says so.

     Only Shapes are removed. The artboard's own children also include its Fill and its
     LayoutComponentStyle, and deleting those takes the artboard's background and layout
     with them. */
  const before = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 2 })).text);
  const objectsBefore = before.objects || [];
  const stale = objectsBefore.filter((o) => o.types?.includes('Shape')).map((o) => o.id);
  console.log(`reset: ${stale.length} existing shape(s) found`);
  if (stale.length) {
    const del = await call('delete_objects', { objectIds: stale });
    if (!del.ok) throw new Error('reset failed: ' + del.text);
    const check = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 2 })).text);
    const left = (check.objects || []).filter((o) => o.types?.includes('Shape')).length;
    if (left) throw new Error(`reset incomplete: ${left} shape(s) still present`);
    console.log('reset: verified empty');
  }

  /* Draw order: Card first so it sits behind the marks it carries. */
  await runBatch([
    {
      label: 'create 5 shapes',
      tool: 'path_editor',
      args: {
        command: 'createParametricShapes',
        data: {
          createParametricShapes: {
            shapes: [
              rect('Card', G.alert, [
                { paintType: 'fill', color: C.cardFillOff },
                { paintType: 'stroke', color: C.borderOn },
              ]),
              rect('Line Primary', G.primary.from, [{ paintType: 'fill', color: C.faint }]),
              rect('Line Secondary', G.secondary.from, [{ paintType: 'fill', color: C.faint }]),
              {
                primitive: 'ellipse',
                name: 'Disc',
                x: G.disc.x,
                y: G.disc.y,
                width: G.disc.d,
                height: G.disc.d,
                paints: [{ paintType: 'fill', color: C.teal }],
              },
              rect('Amount', G.amount, [{ paintType: 'fill', color: C.text }]),
            ].map((s) => ({ ...s, parentId: board.id })),
          },
        },
      },
    },
  ]);

  /* Read the result back. The ids Rive assigns are what everything downstream keys
     against, and guessing them is not an option. */
  const after = await call('get_artboard_hierarchy', { artboardId: board.id, depth: 4 });
  const objects = JSON.parse(after.text).objects || [];
  const byId = new Map(objects.map((o) => [o.id, o]));
  const find = (pred) => objects.find(pred);

  /* Three finishing touches that createParametricShapes cannot express. Kept here
     rather than run by hand, so `node build-capture.mjs` alone is the whole build. */
  const artboard = find((o) => o.id === board.id);
  const abFill = (artboard?.children || []).map((c) => byId.get(c)).find((c) => c?.types?.includes('Fill'));
  const cardShape = find((o) => o.name === 'Card' && o.types.includes('Shape'));
  const cardStroke = (cardShape?.children || []).map((c) => byId.get(c)).find((c) => c?.types?.includes('Stroke'));

  const writes = {};
  /* A new Rive artboard is painted #ff282828. An illustration has to sit on whatever
     screen background it lands on, so the artboard's own fill goes fully transparent —
     otherwise the graphic ships with a dark grey plate behind it. */
  if (abFill?.children?.[0]) writes[abFill.children[0]] = { 37: '#00000000' };
  /* Stroke weight 3 — the smallest step on the illustration scale (3/6/12/16). Rive
     defaults to 1, which would not match anything else drawn in this system. */
  if (cardStroke) writes[cardStroke.id] = { 47: 3 };
  if (Object.keys(writes).length) {
    const r = await call('set_property_values', { propertyValues: writes });
    console.log('finishing writes:', r.ok ? 'OK' : r.text);
  }

  /* Draw order explicitly, not by luck. The card must sit BEHIND the marks it carries,
     and creation order deciding that is the kind of thing that silently flips. */
  if (cardShape) {
    const r = await call('reorder_objects', { operations: [{ objectId: cardShape.id, order: 'sendToBack' }] });
    console.log('card sendToBack:', r.ok ? 'OK' : r.text);
  }

  console.log('\n--- shapes ---');
  for (const o of objects.filter((x) => x.types?.includes('Shape'))) console.log(`  ${o.name} = ${o.id}`);
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
