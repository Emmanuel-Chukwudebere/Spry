/* CAPTURE, the motion. Run after build-capture.mjs.
 *
 * THE BEATS, and why each one is that long. Frequency tier is rare/first-time
 * (onboarding), which is the only tier where a beat over 300ms is defensible — but the
 * budget still applies inside each beat, so nothing here is slow for effect.
 *
 *   f0  → f14   (233ms)  ARRIVE. The alert drops in from 40px above and fades up.
 *                        ease-out: the user sees movement immediately.
 *   f14 → f54   (667ms)  READ. Dead still. This beat exists so the eye can register
 *                        "this is a text message" BEFORE it changes into something
 *                        else. Without it the morph is just a blur of rectangles.
 *   f54 → f96   (700ms)  BECOME. The card grows and drops into the row's position
 *                        while the two text bars travel to their row positions.
 *                        ease-in-out, because this is on-screen movement rather than
 *                        an entrance.
 *   f66 → f88            The category disc scales 60→100 and fades in — late, so it
 *                        reads as a CONSEQUENCE of the morph, not a co-arrival.
 *   f72 → f92            The amount slides 16px left and fades in. Last, because the
 *                        amount is the fact the whole animation is delivering.
 *   f96 → f108  (200ms)  SETTLE. Held, so the final frame is a still, readable row.
 *
 * NO BOUNCE ANYWHERE. Overshoot is earned when a gesture carried momentum into the
 * motion; nothing here was thrown by a user. A pop on the disc would be decoration on
 * a screen whose job is to explain, so the curves are the repo's own --ease-out
 * (0.23, 1, 0.32, 1) and --ease-in-out (0.77, 0, 0.175, 1) — the same values the CSS
 * uses, so the Rive piece and the app move alike.
 *
 * WIDTH/HEIGHT, NOT SCALE. The card morphs by animating its PATH's width and height,
 * never the shape's sx/sy. Scaling a rounded rect distorts the corner radius and
 * thickens the stroke; animating the path keeps the radius exact and the stroke at 3
 * the whole way. Same reason `translateY(100%)` beats a hardcoded pixel offset in CSS.
 *
 * FILL AND STROKE CROSS AT DIFFERENT TIMES. The fill fades in f54→f80, the stroke fades
 * out f66→f96. Overlapping them symmetrically would put the card at ~50% fill and ~50%
 * border simultaneously at the midpoint, which reads as muddy rather than as changing.
 * Staggered, the card always has one defined edge.
 */
import { handshake, call } from './rive.mjs';

const EASE_OUT = { interpolationType: 'cubic', cubicParams: { x1: 0.23, y1: 1, x2: 0.32, y2: 1 } };
const EASE_IN_OUT = { interpolationType: 'cubic', cubicParams: { x1: 0.77, y1: 0, x2: 0.175, y2: 1 } };
const LINEAR = { interpolationType: 'linear' };

/* Animatable property keys, read from query_property_keys — not guessed. Rive keys are
   stable per object type, but they are integers, so a wrong one writes silently to
   something else. Named here once so a mistake is visible. */
const K = {
  x: 13,
  y: 14,
  sx: 16,
  sy: 17,
  opacity: 18, //   0-100, per the editor's units
  width: 20, //     on the PATH, not the shape
  height: 21,
  radTL: 31,
  radTR: 161,
  radBL: 162,
  radBR: 163,
  color: 37, //     on a SolidColor
};

const C = {
  cardFillOff: '#00f7f7f8',
  cardFillOn: '#fff7f7f8',
  borderOn: '#ffe6e6e9',
  borderOff: '#00e6e6e9',
};

/* Resolve every id from the live hierarchy BY NAME. build-capture.mjs deletes and
   recreates its shapes, so ids change on every rebuild — a hardcoded id here would
   animate whatever happened to inherit the number. */
function resolve(objects) {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const out = {};
  for (const o of objects) {
    if (!o.types?.includes('Shape')) continue;
    const entry = { shape: o.id };
    for (const cid of o.children || []) {
      const c = byId.get(cid);
      if (!c) continue;
      if (c.types.includes('Rectangle') || c.types.includes('Ellipse')) entry.path = c.id;
      if (c.types.includes('Fill')) entry.fillColor = c.children?.[0];
      if (c.types.includes('Stroke')) entry.strokeColor = c.children?.[0];
    }
    out[o.name] = entry;
  }
  return out;
}

async function main() {
  await handshake();

  const boards = JSON.parse((await call('list_artboards', {})).text);
  const board = (boards.artboards || []).find((a) => a.name === 'Capture');
  if (!board) throw new Error('No artboard named "Capture".');

  const tree = JSON.parse((await call('get_artboard_hierarchy', { artboardId: board.id, depth: 4 })).text);
  const N = resolve(tree.objects || []);
  for (const want of ['Card', 'Line Primary', 'Line Secondary', 'Disc', 'Amount']) {
    if (!N[want]?.path) throw new Error(`missing shape "${want}" — run build-capture.mjs first`);
  }

  /* Reuse the default timeline rather than adding a second one — Rive's own guidance,
     and a stray "Timeline 1" beside a named animation is the tell of a script that
     created instead of reusing. */
  const anims = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text);
  let anim = anims.linearAnimations.find((a) => a.name === 'Capture');
  if (!anim) {
    const pristine = anims.linearAnimations.find((a) => /^Timeline/.test(a.name));
    if (!pristine) throw new Error('no timeline to use');
    /* `renameAnimations` takes { animations: [...] }, NOT the array directly. The first
       version passed the bare array; the call came back without complaint and the
       timeline kept its default name. Verified below instead of assumed. */
    await call('animation_editor', {
      command: 'renameAnimations',
      data: { renameAnimations: { animations: [{ animationId: pristine.id, name: 'Capture' }] } },
    });
    anim = { ...pristine, name: 'Capture' };
  }

  /* A new Rive timeline is 60 frames long. Keyframes past the end still exist but never
     play, so the last 48 frames of this animation — the entire arrival of the amount and
     the settle — would simply not happen. Duration is a property, so set it, and assert
     fps first because every frame number in this file assumes 60. */
  const P = { fps: 56, duration: 57, loop: 59 };
  const vals = JSON.parse(
    (await call('query_property_values', { objectIds: [anim.id], propertyKeys: { [anim.id]: Object.values(P) } }))
      .text,
  ).values[anim.id];
  if (Number(vals[P.fps]) !== 60) {
    throw new Error(`timeline is ${vals[P.fps]}fps; every frame in this script assumes 60`);
  }
  const LAST = 108;
  await call('set_property_values', { propertyValues: { [anim.id]: { [P.duration]: LAST, [P.loop]: 0 } } });

  const check = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text);
  const live = check.linearAnimations.find((a) => a.id === anim.id);
  console.log(`timeline: ${anim.id} "${live.name}" ${live.duration}s @ ${vals[P.fps]}fps`);
  if (live.name !== 'Capture') console.log('  WARNING: rename did not take');

  /* Clear any keys from a previous run so re-running does not leave two conflicting
     curves on the same property. `animationIds` is plural and required — the singular
     `animationId` this first used is rejected outright, which at least fails loudly
     rather than silently reporting nothing to clear. */
  const rawQ = await call('animation_editor', {
    command: 'queryKeyFrames',
    data: { queryKeyFrames: { animationIds: [anim.id] } },
  });
  let collected = [];
  if (rawQ.ok) {
    /* The field is `keyframeId`, and the list is nested under keyframes[animationId].
       An earlier version scraped `"id"`, matched nothing, and reported "no existing
       keyframes" every time. That looked harmless because Rive REPLACES a key at the
       same frame — but it is not harmless the moment a frame number changes: the key at
       the old frame survives and the curve gains a step nobody wrote. */
    const parsed = JSON.parse(rawQ.text);
    const list = parsed.keyframes?.[anim.id] || [];
    collected = [...new Set(list.map((k) => k.keyframeId).filter(Boolean))];
  }
  if (collected.length) {
    console.log(`clearing ${collected.length} existing keyframe(s)`);
    /* `delete` is an array of bare id STRINGS. Passing {keyframeId} objects — the shape
       `add` uses — fails the schema outright. */
    const del = await call('animation_editor', {
      command: 'modifyKeyFrames',
      data: { modifyKeyFrames: { animationId: anim.id, delete: collected } },
    });
    if (!del.ok) throw new Error('clearing keyframes failed: ' + JSON.stringify(del.error ?? del.text));
    console.log('   cleared');
  } else {
    console.log('no existing keyframes');
  }

  const kf = [];
  const key = (objectId, propertyKey, frame, value, ease = LINEAR) =>
    kf.push({ objectId, propertyKey, frame, value, ...ease });

  const card = N['Card'];
  const pri = N['Line Primary'];
  const sec = N['Line Secondary'];
  const disc = N['Disc'];
  const amt = N['Amount'];

  /* ── ARRIVE: the alert drops in. All three parts of the message move together, so
     they share the same 40px offset and the same curve — a message is one object. ── */
  for (const [n, restY] of [
    [card, 62],
    [pri, 54],
    [sec, 74],
  ]) {
    key(n.shape, K.y, 0, restY - 40, EASE_OUT);
    key(n.shape, K.y, 14, restY, LINEAR);
    key(n.shape, K.opacity, 0, 0, EASE_OUT);
    key(n.shape, K.opacity, 14, 100, LINEAR);
  }

  /* ── READ: hold. These keys carry the same values as f14 so the morph has a defined
     starting point at f54 and the 667ms between them is genuinely still. ── */
  key(card.shape, K.y, 54, 62, EASE_IN_OUT);
  key(card.path, K.width, 54, 240, EASE_IN_OUT);
  key(card.path, K.height, 54, 64, EASE_IN_OUT);
  for (const r of [K.radTL, K.radTR, K.radBL, K.radBR]) key(card.path, r, 54, 16, EASE_IN_OUT);
  key(card.fillColor, K.color, 54, C.cardFillOff, EASE_OUT);

  key(pri.shape, K.x, 54, 147, EASE_IN_OUT);
  key(pri.shape, K.y, 54, 54, EASE_IN_OUT);
  key(pri.path, K.width, 54, 152, EASE_IN_OUT);
  key(pri.path, K.height, 54, 6, EASE_IN_OUT);

  key(sec.shape, K.x, 54, 119, EASE_IN_OUT);
  key(sec.shape, K.y, 54, 74, EASE_IN_OUT);
  key(sec.path, K.width, 54, 96, EASE_IN_OUT);

  key(card.strokeColor, K.color, 66, C.borderOn, EASE_OUT);

  /* ── BECOME ── */
  key(card.shape, K.y, 96, 150, LINEAR);
  key(card.path, K.width, 96, 320, LINEAR);
  key(card.path, K.height, 96, 72, LINEAR);
  for (const r of [K.radTL, K.radTR, K.radBL, K.radBR]) key(card.path, r, 96, 20, LINEAR);
  key(card.fillColor, K.color, 80, C.cardFillOn, LINEAR);
  key(card.strokeColor, K.color, 96, C.borderOff, LINEAR);

  key(pri.shape, K.x, 96, 131, LINEAR);
  key(pri.shape, K.y, 96, 141, LINEAR);
  key(pri.path, K.width, 96, 96, LINEAR);
  key(pri.path, K.height, 96, 8, LINEAR);

  key(sec.shape, K.x, 96, 115, LINEAR);
  key(sec.shape, K.y, 96, 159, LINEAR);
  key(sec.path, K.width, 96, 64, LINEAR);

  /* ── ABSENT UNTIL SUMMONED. Disc and Amount are the only two shapes whose first
     keyframe is not at f0, and a property with no key before its first one falls back to
     the object's STATIC value — which is opacity 100. Without these holds the row's disc
     and amount sit fully visible on screen through the entire alert phase, spoiling the
     reveal and contradicting the story. Caught by reading the keyframe table back rather
     than by watching it: on the timeline it looks like a deliberate late entrance.
     `hold` keeps the value flat until the real animation starts. ── */
  key(disc.shape, K.opacity, 0, 0, { interpolationType: 'hold' });
  key(disc.shape, K.sx, 0, 60, { interpolationType: 'hold' });
  key(disc.shape, K.sy, 0, 60, { interpolationType: 'hold' });
  key(amt.shape, K.opacity, 0, 0, { interpolationType: 'hold' });
  key(amt.shape, K.x, 0, 307, { interpolationType: 'hold' });

  /* The disc arrives late and scales 60→100, never from 0 — nothing in the world
     appears out of nothing, and 60% already reads as "a disc that is arriving". */
  key(disc.shape, K.opacity, 66, 0, EASE_OUT);
  key(disc.shape, K.sx, 66, 60, EASE_OUT);
  key(disc.shape, K.sy, 66, 60, EASE_OUT);
  key(disc.shape, K.opacity, 88, 100, LINEAR);
  key(disc.shape, K.sx, 88, 100, LINEAR);
  key(disc.shape, K.sy, 88, 100, LINEAR);

  /* The amount comes in from the right — the direction it will always live in. */
  key(amt.shape, K.opacity, 72, 0, EASE_OUT);
  key(amt.shape, K.x, 72, 307, EASE_OUT);
  key(amt.shape, K.opacity, 92, 100, LINEAR);
  key(amt.shape, K.x, 92, 291, LINEAR);

  /* ── SETTLE: hold the finished row for 200ms so the last frame is a still row and
     not a moving one. ── */
  key(card.shape, K.y, 108, 150, LINEAR);

  console.log(`writing ${kf.length} keyframes`);
  const res = await call('animation_editor', {
    command: 'modifyKeyFrames',
    data: { modifyKeyFrames: { animationId: anim.id, add: kf } },
  });
  console.log(res.ok ? 'OK' : 'FAILED');
  console.log(res.text?.slice(0, 1500));

  const now = JSON.parse((await call('animation_editor', { command: 'listLinearAnimations', data: {} })).text);
  console.log('\ntimelines now:', JSON.stringify(now.linearAnimations));
}

main().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
