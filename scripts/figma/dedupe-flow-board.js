(async () => {
  /* Lanes C-F were created 4x: each `eval` timed out on the CLIENT while completing
     on the server, so every retry appended another copy. Same trap that produced 6
     duplicate onboarding frames earlier — a timeout is not a rollback.

     Dedupe by keeping the FIRST node at each distinct (name, x, y) and removing the
     rest. Position is part of the key because a flow board legitimately reuses names
     across lanes (two "HOME" nodes are correct if they sit in different lanes); an
     exact position collision is what proves a duplicate. */
  const page = figma.root.children.find((p) => p.name === 'User Flow');
  const board = page.children.find((c) => c.name === 'FLOW / Spry MVP');

  const seen = new Set();
  const doomed = [];
  for (const c of board.children) {
    const key = [
      c.type,
      c.name,
      Math.round(c.x),
      Math.round(c.y),
      Math.round(c.width),
      Math.round(c.height),
      c.type === 'TEXT' ? c.characters.slice(0, 24) : '',
    ].join('|');
    if (seen.has(key)) doomed.push(c);
    else seen.add(key);
  }
  const removed = doomed.length;
  for (const d of doomed) d.remove();

  /* Re-tighten the frame around what is left. */
  const kids = board.children;
  const b = kids.reduce(
    (a, c) => ({
      x0: Math.min(a.x0, c.x),
      y0: Math.min(a.y0, c.y),
      x1: Math.max(a.x1, c.x + c.width),
      y1: Math.max(a.y1, c.y + c.height),
    }),
    { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 },
  );
  const PAD = 40;
  const dx = b.x0 - PAD, dy = b.y0 - PAD;
  for (const k of kids) { k.x -= dx; k.y -= dy; }
  board.resize(b.x1 - b.x0 + PAD * 2, b.y1 - b.y0 + PAD * 2);

  const lanes = board.children
    .filter((c) => c.type === 'TEXT' && c.fontSize === 26)
    .map((c) => c.characters);

  return JSON.stringify({
    removed,
    remaining: board.children.length,
    lanes,
    size: Math.round(board.width) + 'x' + Math.round(board.height),
  });
})();
