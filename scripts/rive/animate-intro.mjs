/* INTRO, the motion. Run after build-intro.mjs.
 *
 * THE NOISE IS THERE FROM FRAME 0. An earlier plan faded the 24 dots in one by one first.
 * Cut, because it spends the opening second on an entrance rather than on the idea: the
 * user should meet the mess immediately and watch it resolve. The scatter is the premise,
 * not a reveal.
 *
 * THE STAGGER IS THE POINT. Dot i leaves 2 frames after dot i−1, and the dots are indexed
 * around the ring, so the ring assembles as a sweep rather than a simultaneous snap. A
 * simultaneous arrival reads as a cut; a sweep reads as sorting, which is what Spry does.
 *
 *   f0  → f8    HOLD. The mess, still. Long enough to register as disorder.
 *   f8  → f88   TRAVEL. Each dot flies to its place on the ring, 34 frames (567ms) each,
 *               staggered 2 frames apart. ease-in-out, because this is on-screen movement
 *               rather than an entrance.
 *   on arrival  RIPPLE. Each dot swells 100 → 116 → 100 over 14 frames the moment it
 *               lands. This one IS momentum-earned: the dot travelled, so a small
 *               overshoot at the end is the motion settling, not decoration.
 *   → f120      SETTLE. A complete ring, held, so the last frame is a still mark.
 *
 * 2 seconds total. Rare/first-time is the one frequency tier where that is affordable, and
 * an intro that resolves too fast doesn't read as resolving at all.
 */
import { handshake, call } from './rive.mjs';

const EASE_OUT = { interpolationType: 'cubic', cubicParams: { x1: 0.23, y1: 1, x2: 0.32, y2: 1 } };
const EASE_IN_OUT = { interpolationType: 'cubic', cubicParams: { x1: 0.77, y1: 0, x2: 0.175, y2: 1 } };
const LINEAR = { interpolationType: 'linear' };
const HOLD = { interpolationType: 'hold' };

const K = { x: 13, y: 14, sx: 16, sy: 17, opacity: 18 };
const P = { fps: 56, duration: 57, loop: 59 };

const LAST = 120;
const HOLD_UNTIL = 8;
const TRAVEL = 34;
const STAGGER = 2;

async function main() {
  await handshake();

  const boards = JSON.parse((await call('list_artboards', {})).text);
  const board = (boards.artboards || []).find((a) => a.name === 'Intro');
  if (!board) throw new Error('no "Intro" artboard — run build-intro.mjs first');
  /* The animation tools act on the ACTIVE artboard, so make Intro active before touching
     timelines. Without this the keyframes land on whichever artboard the editor happens to
     have selected — which would silently animate Capture instead. */
  await call('open_file_editor', { command: 'focusArtboard', data: { focusArtboard: { artboardId: board.id } } });

  const tree = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 3 })).text);
  const dots = (tree.objects || [])
    .filter((o) => o.types?.includes('Shape') && /^Dot \d\d$/.test(o.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (dots.length !== 24) throw new Error(`expected 24 dots, found ${dots.length}`);

  /* Read each dot's CURRENT position as its "from". The build already placed them at the
     scattered coordinates, so re-deriving the scatter here would risk the two scripts
     disagreeing — read the file instead of recomputing. */
  const pos = JSON.parse(
    (
      await call('query_property_values', {
        objectIds: dots.map((d) => d.id),
        propertyKeys: Object.fromEntries(dots.map((d) => [d.id, [K.x, K.y]])),
      })
    ).text,
  ).values;

  const SIZE = 340;
  const C = SIZE / 2;
  const RADIUS = 120;
  const target = (i) => {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.round(C + RADIUS * Math.cos(a)), y: Math.round(C + RADIUS * Math.sin(a)) };
  };

  /* Reuse the default timeline; do not create a second. */
  const anims = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text);
  const mine = anims.linearAnimations.filter((a) => a.name === 'Intro' || /^Timeline/.test(a.name));
  let anim = mine.find((a) => a.name === 'Intro');
  if (!anim) {
    const pristine = mine.find((a) => /^Timeline/.test(a.name));
    if (!pristine) throw new Error('no timeline available on this artboard');
    await call('animation_editor', {
      command: 'renameAnimations',
      data: { renameAnimations: { animations: [{ animationId: pristine.id, name: 'Intro' }] } },
    });
    anim = { ...pristine, name: 'Intro' };
  }

  const vals = JSON.parse(
    (await call('query_property_values', { objectIds: [anim.id], propertyKeys: { [anim.id]: Object.values(P) } })).text,
  ).values[anim.id];
  if (Number(vals[P.fps]) !== 60) throw new Error(`timeline is ${vals[P.fps]}fps; every frame here assumes 60`);
  await call('set_property_values', { propertyValues: { [anim.id]: { [P.duration]: LAST, [P.loop]: 0 } } });
  console.log(`timeline ${anim.id} -> "Intro" ${LAST}f @60fps oneShot`);

  /* Clear prior keys. The field is `keyframeId` and the list nests under
     keyframes[animationId]; `delete` takes bare id strings. */
  const q = await call('animation_editor', {
    command: 'queryKeyFrames',
    data: { queryKeyFrames: { animationIds: [anim.id] } },
  });
  if (q.ok) {
    const old = (JSON.parse(q.text).keyframes?.[anim.id] || []).map((k) => k.keyframeId).filter(Boolean);
    if (old.length) {
      const del = await call('animation_editor', {
        command: 'modifyKeyFrames',
        data: { modifyKeyFrames: { animationId: anim.id, delete: [...new Set(old)] } },
      });
      if (!del.ok) throw new Error('clear failed: ' + JSON.stringify(del.error ?? del.text));
      console.log(`cleared ${old.length}`);
    }
  }

  const kf = [];
  const key = (objectId, propertyKey, frame, value, ease = LINEAR) =>
    kf.push({ objectId, propertyKey, frame, value, ...ease });

  dots.forEach((d, i) => {
    const from = { x: Number(pos[d.id][K.x]), y: Number(pos[d.id][K.y]) };
    const to = target(i);
    const start = HOLD_UNTIL + i * STAGGER;
    const arrive = start + TRAVEL;

    key(d.id, K.x, start, from.x, EASE_IN_OUT);
    key(d.id, K.y, start, from.y, EASE_IN_OUT);
    key(d.id, K.x, arrive, to.x, LINEAR);
    key(d.id, K.y, arrive, to.y, LINEAR);

    /* Explicit f0 holds. A property whose first keyframe is later falls back to the
       object's STATIC value before it — the trap that left Capture's disc visible through
       its whole alert phase. Here the static values happen to match, but stating them
       makes the timeline readable and immune to someone nudging a dot in the editor. */
    key(d.id, K.x, 0, from.x, HOLD);
    key(d.id, K.y, 0, from.y, HOLD);
    key(d.id, K.sx, 0, 100, HOLD);
    key(d.id, K.sy, 0, 100, HOLD);

    for (const p of [K.sx, K.sy]) {
      key(d.id, p, arrive, 100, EASE_OUT);
      key(d.id, p, arrive + 7, 116, EASE_OUT);
      key(d.id, p, arrive + 14, 100, LINEAR);
    }
  });

  /* Chunked. One 288-keyframe call is a lot to push through a single MCP request; split so
     a failure names a bounded range instead of losing the whole batch. */
  const CHUNK = 120;
  let written = 0;
  for (let i = 0; i < kf.length; i += CHUNK) {
    const slice = kf.slice(i, i + CHUNK);
    const r = await call('animation_editor', {
      command: 'modifyKeyFrames',
      data: { modifyKeyFrames: { animationId: anim.id, add: slice } },
    });
    if (!r.ok) throw new Error(`chunk ${i}-${i + slice.length} failed: ${JSON.stringify(r.error ?? r.text).slice(0, 300)}`);
    written += slice.length;
    console.log(`  wrote ${written}/${kf.length}`);
  }

  const chk = await call('animation_editor', {
    command: 'queryKeyFrames',
    data: { queryKeyFrames: { animationIds: [anim.id] } },
  });
  const live = (JSON.parse(chk.text).keyframes?.[anim.id] || []).length;
  console.log(`keyframes on timeline: ${live} (wrote ${kf.length})`);
  const props = [...new Set((JSON.parse(chk.text).keyframes?.[anim.id] || []).map((k) => k.propertyName))];
  console.log('properties keyed:', props.join(', '));
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
