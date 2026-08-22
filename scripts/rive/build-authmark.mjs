/* AUTHMARK — one small mark, four states, for all three auth screens.
 *
 * WHY A MARK AND NOT AN ILLUSTRATION. Auth is not product-specific: signing in is the same
 * everywhere, so a picture on the form would be pure decoration, and the honest default on
 * a login screen is nothing at all. What auth DOES have that deserves motion is the WAIT —
 * after you submit an email you wait for a code; after you submit the code you wait for
 * the server. So this is feedback, not ornament, which is the only argument that gets
 * motion onto a screen a user is trying to get through quickly.
 *
 * That also rules out the obvious options: a padlock, a shield, an envelope. All three are
 * stock ideas any app could use — rejected as clichés, not as metaphors.
 *
 * WHY DOTS. Three dots continue the Intro's motif, so onboarding reads as one piece rather
 * than a sequence of unrelated art. They are also already the DS's TypingIndicator
 * language, so "the system is working" is a shape this product has established.
 *
 * FOUR TIMELINES, PLAYED BY NAME. Conditions in a Rive state machine compare VIEW-MODEL
 * properties, so automatic transitions need data binding wired first. Rather than ship a
 * state machine whose transitions fire immediately (a machine with no conditions is worse
 * than none), these are four clean named animations. The runtime plays them directly —
 * `rive.play('Working')` — which is the right integration for auth anyway: the app already
 * knows which state it is in, so it does not need Rive to infer it.
 *
 *   Idle     90f, LOOP     — breathing, staggered. "Ready", not "busy".
 *   Working  45f, LOOP     — the classic three-dot pulse, violet.
 *   Success  36f, oneShot  — the outer two travel into the centre and the centre swells.
 *                            Three things becoming one is resolution, and it is the exact
 *                            inverse of the Intro's one-becoming-many.
 *   Error    30f, oneShot  — a damped shake, vermilion. Amplitude decays 7 → 7 → 4 → 0 so
 *                            it settles rather than stopping dead; a constant-amplitude
 *                            shake reads as a broken loop.
 */
import { handshake, call, runBatch } from './rive.mjs';

const NAME = 'AuthMark';
const W = 120;
const H = 40;
const XS = [32, 60, 88];
const CY = H / 2;
const D = 14;

const COL = {
  idle: '#ff8a8a94', //     text-faint — resting, not asking for attention
  working: '#ff6c4cff', //  violet, same as the Intro's
  success: '#ff1fc77b', //  jade
  error: '#ffff5a3c', //    vermilion
};

const K = { x: 13, y: 14, sx: 16, sy: 17, opacity: 18, color: 37 };
const P = { fps: 56, duration: 57, loop: 59 };
const LOOP = { oneShot: 0, loop: 1, pingPong: 2 };

const EASE_OUT = { interpolationType: 'cubic', cubicParams: { x1: 0.23, y1: 1, x2: 0.32, y2: 1 } };
const EASE_IN_OUT = { interpolationType: 'cubic', cubicParams: { x1: 0.77, y1: 0, x2: 0.175, y2: 1 } };
const LINEAR = { interpolationType: 'linear' };
const HOLD = { interpolationType: 'hold' };

async function main() {
  await handshake();

  /* ── artboard ── */
  const boards = JSON.parse((await call('list_artboards', {})).text);
  let board = (boards.artboards || []).find((a) => a.name === NAME);
  if (!board) {
    const made = JSON.parse(
      (
        await call('open_file_editor', {
          command: 'createArtboard',
          data: { createArtboard: [{ name: NAME, width: W, height: H, isComponent: true }] },
        })
      ).text,
    );
    board = made.artboards.find((a) => a.name === NAME) || made.artboards[0];
  }
  /* The animation tools act on the ACTIVE artboard. Without focusing, keyframes land on
     whichever artboard the editor has selected — which would silently overwrite Intro. */
  await call('open_file_editor', { command: 'focusArtboard', data: { focusArtboard: { artboardId: board.id } } });
  console.log(`artboard ${NAME} = ${board.id}`);

  /* ── reset shapes only ── */
  const before = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 2 })).text);
  const stale = (before.objects || []).filter((o) => o.types?.includes('Shape')).map((o) => o.id);
  console.log(`reset: ${stale.length} shape(s)`);
  if (stale.length) {
    if (!(await call('delete_objects', { objectIds: stale })).ok) throw new Error('reset failed');
    const chk = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 2 })).text);
    if ((chk.objects || []).filter((o) => o.types?.includes('Shape')).length) throw new Error('reset incomplete');
  }

  await runBatch([
    {
      label: 'create 3 dots',
      tool: 'path_editor',
      args: {
        command: 'createParametricShapes',
        data: {
          createParametricShapes: {
            shapes: XS.map((x, i) => ({
              primitive: 'ellipse',
              name: `Dot ${i}`,
              parentId: board.id,
              x,
              y: CY,
              width: D,
              height: D,
              paints: [{ paintType: 'fill', color: COL.idle }],
            })),
          },
        },
      },
    },
  ]);

  /* ── resolve ids: shape + its fill's SolidColor (colour lives on the SolidColor, not the
     Fill, and not the Shape) ── */
  const tree = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 4 })).text);
  const objects = tree.objects || [];
  const byId = new Map(objects.map((o) => [o.id, o]));
  const dots = objects
    .filter((o) => o.types?.includes('Shape') && /^Dot \d$/.test(o.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((o) => {
      const fill = (o.children || []).map((c) => byId.get(c)).find((c) => c?.types?.includes('Fill'));
      return { id: o.id, name: o.name, color: fill?.children?.[0] };
    });
  if (dots.length !== 3 || dots.some((d) => !d.color)) throw new Error('could not resolve all 3 dots + colours');

  /* transparent artboard */
  const ab = objects.find((o) => o.id === board.id);
  const abFill = (ab?.children || []).map((c) => byId.get(c)).find((c) => c?.types?.includes('Fill'));
  if (abFill?.children?.[0]) {
    await call('set_property_values', { propertyValues: { [abFill.children[0]]: { [K.color]: '#00000000' } } });
  }

  /* ── timelines: reuse the default for the first, create the rest. A stray "Timeline 1"
     left beside named animations is the tell of a script that created instead of reused. ── */
  const existing = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text)
    .linearAnimations;
  const want = [
    { name: 'Idle', duration: 90, loop: LOOP.loop },
    { name: 'Working', duration: 45, loop: LOOP.loop },
    { name: 'Success', duration: 36, loop: LOOP.oneShot },
    { name: 'Error', duration: 30, loop: LOOP.oneShot },
  ];

  const anims = {};
  for (const a of existing) anims[a.name] = a.id;

  if (!anims['Idle']) {
    const pristine = existing.find((a) => /^Timeline/.test(a.name));
    if (!pristine) throw new Error('no timeline to reuse');
    await call('animation_editor', {
      command: 'renameAnimations',
      data: { renameAnimations: { animations: [{ animationId: pristine.id, name: 'Idle' }] } },
    });
    anims['Idle'] = pristine.id;
  }
  const toCreate = want.filter((w) => !anims[w.name]).map((w) => ({ name: w.name, duration: w.duration / 60 }));
  if (toCreate.length) {
    await call('animation_editor', {
      command: 'createLinearAnimations',
      data: { createLinearAnimations: { linearAnimations: toCreate } },
    });
    const now = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text)
      .linearAnimations;
    for (const a of now) anims[a.name] = a.id;
  }
  for (const w of want) if (!anims[w.name]) throw new Error(`timeline "${w.name}" missing after create`);

  /* fps assertion + duration/loop, per timeline */
  for (const w of want) {
    const v = JSON.parse(
      (await call('query_property_values', { objectIds: [anims[w.name]], propertyKeys: { [anims[w.name]]: [P.fps] } }))
        .text,
    ).values[anims[w.name]];
    if (Number(v[P.fps]) !== 60) throw new Error(`"${w.name}" is ${v[P.fps]}fps; frames here assume 60`);
    await call('set_property_values', {
      propertyValues: { [anims[w.name]]: { [P.duration]: w.duration, [P.loop]: w.loop } },
    });
  }

  const clear = async (id) => {
    const q = await call('animation_editor', {
      command: 'queryKeyFrames',
      data: { queryKeyFrames: { animationIds: [id] } },
    });
    if (!q.ok) return 0;
    const old = [...new Set((JSON.parse(q.text).keyframes?.[id] || []).map((k) => k.keyframeId).filter(Boolean))];
    if (!old.length) return 0;
    const d = await call('animation_editor', {
      command: 'modifyKeyFrames',
      data: { modifyKeyFrames: { animationId: id, delete: old } },
    });
    if (!d.ok) throw new Error('clear failed: ' + JSON.stringify(d.error ?? d.text));
    return old.length;
  };

  const write = async (id, kf) => {
    for (let i = 0; i < kf.length; i += 120) {
      const r = await call('animation_editor', {
        command: 'modifyKeyFrames',
        data: { modifyKeyFrames: { animationId: id, add: kf.slice(i, i + 120) } },
      });
      if (!r.ok) throw new Error('write failed: ' + JSON.stringify(r.error ?? r.text).slice(0, 250));
    }
    const q = await call('animation_editor', {
      command: 'queryKeyFrames',
      data: { queryKeyFrames: { animationIds: [id] } },
    });
    return (JSON.parse(q.text).keyframes?.[id] || []).length;
  };

  const log = [];

  /* ══ IDLE — breathing, staggered so it reads as alive rather than as a pulse ══ */
  {
    const id = anims['Idle'];
    await clear(id);
    const kf = [];
    dots.forEach((d, i) => {
      const off = i * 12;
      kf.push({ objectId: d.id, propertyKey: K.opacity, frame: 0, value: 55, ...HOLD });
      kf.push({ objectId: d.id, propertyKey: K.opacity, frame: off, value: 55, ...EASE_IN_OUT });
      kf.push({ objectId: d.id, propertyKey: K.opacity, frame: off + 30, value: 100, ...EASE_IN_OUT });
      kf.push({ objectId: d.id, propertyKey: K.opacity, frame: off + 60, value: 55, ...LINEAR });
      kf.push({ objectId: d.color, propertyKey: K.color, frame: 0, value: COL.idle, ...HOLD });
    });
    log.push(`Idle ${await write(id, kf)} keys`);
  }

  /* ══ WORKING — three-dot pulse. Scale, not opacity: a scaling dot reads as effort. ══ */
  {
    const id = anims['Working'];
    await clear(id);
    const kf = [];
    dots.forEach((d, i) => {
      const off = i * 8;
      for (const p of [K.sx, K.sy]) {
        kf.push({ objectId: d.id, propertyKey: p, frame: 0, value: 100, ...HOLD });
        kf.push({ objectId: d.id, propertyKey: p, frame: off, value: 100, ...EASE_IN_OUT });
        kf.push({ objectId: d.id, propertyKey: p, frame: off + 10, value: 150, ...EASE_IN_OUT });
        kf.push({ objectId: d.id, propertyKey: p, frame: off + 20, value: 100, ...LINEAR });
      }
      kf.push({ objectId: d.color, propertyKey: K.color, frame: 0, value: COL.working, ...HOLD });
    });
    log.push(`Working ${await write(id, kf)} keys`);
  }

  /* ══ SUCCESS — three become one. The exact inverse of the Intro, on purpose. ══ */
  {
    const id = anims['Success'];
    await clear(id);
    const kf = [];
    dots.forEach((d, i) => {
      kf.push({ objectId: d.color, propertyKey: K.color, frame: 0, value: COL.working, ...LINEAR });
      kf.push({ objectId: d.color, propertyKey: K.color, frame: 20, value: COL.success, ...LINEAR });
      kf.push({ objectId: d.id, propertyKey: K.x, frame: 0, value: XS[i], ...EASE_IN_OUT });
      kf.push({ objectId: d.id, propertyKey: K.x, frame: 22, value: XS[1], ...LINEAR });
      if (i === 1) {
        /* the survivor swells */
        for (const p of [K.sx, K.sy]) {
          kf.push({ objectId: d.id, propertyKey: p, frame: 0, value: 100, ...HOLD });
          kf.push({ objectId: d.id, propertyKey: p, frame: 22, value: 100, ...EASE_OUT });
          kf.push({ objectId: d.id, propertyKey: p, frame: 36, value: 170, ...LINEAR });
        }
        kf.push({ objectId: d.id, propertyKey: K.opacity, frame: 0, value: 100, ...HOLD });
      } else {
        /* the outer two are absorbed, not deleted — they fade only as they merge */
        kf.push({ objectId: d.id, propertyKey: K.opacity, frame: 0, value: 100, ...HOLD });
        kf.push({ objectId: d.id, propertyKey: K.opacity, frame: 12, value: 100, ...EASE_OUT });
        kf.push({ objectId: d.id, propertyKey: K.opacity, frame: 24, value: 0, ...LINEAR });
      }
    });
    log.push(`Success ${await write(id, kf)} keys`);
  }

  /* ══ ERROR — a DAMPED shake. Amplitude decays so it settles instead of stopping dead. ══ */
  {
    const id = anims['Error'];
    await clear(id);
    const kf = [];
    const shake = [
      [0, 0],
      [5, -7],
      [10, 7],
      [15, -4],
      [20, 2],
      [24, 0],
    ];
    dots.forEach((d, i) => {
      kf.push({ objectId: d.color, propertyKey: K.color, frame: 0, value: COL.error, ...HOLD });
      for (const [f, dx] of shake) {
        kf.push({
          objectId: d.id,
          propertyKey: K.x,
          frame: f,
          value: XS[i] + dx,
          ...(f === 0 ? HOLD : f === 24 ? LINEAR : EASE_IN_OUT),
        });
      }
    });
    log.push(`Error ${await write(id, kf)} keys`);
  }

  const final = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text);
  console.log(log.join(' · '));
  console.log('timelines:', JSON.stringify(final.linearAnimations));
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
