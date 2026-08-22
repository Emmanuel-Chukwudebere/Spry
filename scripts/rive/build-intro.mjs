/* INTRO — "order from noise". The first thing a new user ever sees.
 *
 * THE IDEA. Twenty-four scattered dots — every transaction of a month, arriving in no
 * order at all — travel into a perfect ring. That is the product in one move: Spry does
 * not add money, it makes the money you already spent make sense. Chaos becomes structure.
 *
 * WHY IT EARNS RIVE. Statically this is a ring of dots: pretty, and says nothing. The
 * claim lives entirely in the travel, so motion IS the content rather than the polish.
 * That is the test TASTE.md sets for reaching past SVG, and this is the clearest case of
 * it in the whole product.
 *
 * WHY A RING OF DOTS AND NOT SIX ARCS. An arc that draws on would need a trim-path effect,
 * and the MCP exposes stroke thickness and feather but no trim. Rather than fake it with
 * masks, the ring is built from the app's own legend dot — which is better anyway: the
 * end state is recognisably Spry's donut, in Spry's own primitive, so the intro is
 * teaching the mark the user will meet on Insights.
 *
 * COLOUR IS OFF-PALETTE ON PURPOSE — the user: "we can use real colours outside the
 * pallete, it is an illustration/graphics." So these six are vivid illustration hues, not
 * `cat-*` tokens. Deliberately NOT the UI palette: an intro graphic that used the semantic
 * colours would imply each dot means a category, which is a promise this animation is not
 * making. Being off-palette is the honest signal that this is a picture, not data.
 *
 * STILL FLAT, STILL NO GRADIENT. That constraint was never lifted, and the aesthetic
 * reason outlives the technical one — flat vivid colour reads as drawn; a gradient reads
 * as a stock illustration pack.
 *
 * DETERMINISTIC SCATTER. The "random" start positions come from a seeded LCG, not
 * Math.random, so re-running produces the identical composition. An illustration that
 * reshuffles every build cannot be iterated on.
 */
import { handshake, call, runBatch } from './rive.mjs';

const NAME = 'Intro';
const SIZE = 340;
const C = SIZE / 2;
const RADIUS = 120;
const N = 24;
const DOT = 16;

/* Six vivid illustration hues. #aarrggbb. */
const HUES = [
  '#ffff5a3c', //  vermilion
  '#ffffb020', //  marigold
  '#ff1fc77b', //  jade
  '#ff00b8d9', //  cyan
  '#ff6c4cff', //  violet
  '#ffff3d8b', //  rose
];

/* Seeded LCG — same numbers every run. */
let seed = 20260817;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

/* Scatter: anywhere in the artboard, but pushed away from the exact centre so the start
   reads as "spread out" rather than "a clump that expands". */
function scatter() {
  for (let tries = 0; tries < 40; tries++) {
    const x = 24 + rnd() * (SIZE - 48);
    const y = 24 + rnd() * (SIZE - 48);
    const d = Math.hypot(x - C, y - C);
    if (d > 40) return { x: Math.round(x), y: Math.round(y) };
  }
  return { x: 40, y: 40 };
}

const DOTS = Array.from({ length: N }, (_, i) => {
  const a = (i / N) * Math.PI * 2 - Math.PI / 2;
  return {
    i,
    hue: HUES[i % HUES.length],
    from: scatter(),
    to: { x: Math.round(C + RADIUS * Math.cos(a)), y: Math.round(C + RADIUS * Math.sin(a)) },
  };
});

async function main() {
  await handshake();

  const boards = JSON.parse((await call('list_artboards', {})).text);
  let board = (boards.artboards || []).find((a) => a.name === NAME);
  if (!board) {
    const made = JSON.parse(
      (
        await call('open_file_editor', {
          command: 'createArtboard',
          data: { createArtboard: [{ name: NAME, width: SIZE, height: SIZE, isComponent: true }] },
        })
      ).text,
    );
    board = made.artboards.find((a) => a.name === NAME) || made.artboards[0];
  }
  console.log(`artboard ${NAME} = ${board.id}`);

  /* Reset: delete existing Shapes only. Never the artboard's own Fill or LayoutStyle —
     removing those takes the background and layout with them. */
  const before = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 2 })).text);
  const stale = (before.objects || []).filter((o) => o.types?.includes('Shape')).map((o) => o.id);
  console.log(`reset: ${stale.length} shape(s)`);
  if (stale.length) {
    if (!(await call('delete_objects', { objectIds: stale })).ok) throw new Error('reset failed');
    const chk = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 2 })).text);
    const left = (chk.objects || []).filter((o) => o.types?.includes('Shape')).length;
    if (left) throw new Error(`reset incomplete: ${left} left`);
  }

  /* Dots are created AT THEIR SCATTERED POSITION, so frame 0 of the timeline matches the
     static artboard. A build whose resting state differs from its first frame is confusing
     to edit by hand afterwards. */
  await runBatch([
    {
      label: `create ${N} dots`,
      tool: 'path_editor',
      args: {
        command: 'createParametricShapes',
        data: {
          createParametricShapes: {
            shapes: DOTS.map((d) => ({
              primitive: 'ellipse',
              name: `Dot ${String(d.i).padStart(2, '0')}`,
              parentId: board.id,
              x: d.from.x,
              y: d.from.y,
              width: DOT,
              height: DOT,
              paints: [{ paintType: 'fill', color: d.hue }],
            })),
          },
        },
      },
    },
  ]);

  const after = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 3 })).text);
  const objects = after.objects || [];
  const byId = new Map(objects.map((o) => [o.id, o]));

  /* Clear the artboard's grey default plate. */
  const ab = objects.find((o) => o.id === board.id);
  const abFill = (ab?.children || []).map((c) => byId.get(c)).find((c) => c?.types?.includes('Fill'));
  if (abFill?.children?.[0]) {
    await call('set_property_values', { propertyValues: { [abFill.children[0]]: { 37: '#00000000' } } });
  }

  const shapeByName = {};
  for (const o of objects) if (o.types?.includes('Shape')) shapeByName[o.name] = o.id;
  const missing = DOTS.filter((d) => !shapeByName[`Dot ${String(d.i).padStart(2, '0')}`]);
  if (missing.length) throw new Error(`${missing.length} dot(s) not found after build`);

  console.log(`built ${Object.keys(shapeByName).length} dots`);
  console.log(JSON.stringify(DOTS.map((d) => ({ i: d.i, id: shapeByName[`Dot ${String(d.i).padStart(2, '0')}`], from: d.from, to: d.to }))));
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
