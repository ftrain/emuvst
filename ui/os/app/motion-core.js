// STELLATE 88 core: MOTION's pure part (roadmap 2.2; docs/STELLATE88.md 43.21): a scene is shapes on a stage of
// 320 x 200, each with keys on a timeline counted in sixteenths (a beat is 4, a bar 16); a key is a whole pose (where,
// how big, turned how far, how far along its path) and the tween that leaves it. MO.poseAt works a shape's pose out
// at a time, the notes of the track that drives it given as plain data (a key that waits for a note, a velocity that
// scales a move, a pitch that picks a position); MO.render draws the scene at a time into a frame of palette indexes,
// counting what it draws (the pixels and edges the chip's budget is priced in). Nothing here reads the song, the
// screen or the chip, so tests/motion.test.mjs runs it in node. SOLID's shapes (solid-core.js) are drawn through
// MO.solid when that file is loaded. Defines window.S88Motion (and module.exports in node).
(function (root) {
'use strict';
const R = root.S88Raster || require('./raster.js'), DV = root.S88Dve || require('./dve.js');
const MO = /** @type {S88MotionApi} */ ({});
MO.W = 320; MO.H = 200;
MO.MAX_SCENES = 4; MO.MAX_SHAPES = 16; MO.MAX_KEYS = 32; MO.MAX_PTS = 64; MO.MAX_PATH = 128; MO.MAX_BARS = 16;
MO.KINDS = ['LINE', 'BOX', 'OVAL', 'POLY', 'TEXT', 'SPRITE'];
MO.SOLIDS = ['CUBE', 'BALL', 'TUBE', 'CONE', 'RING', 'LATHE', 'LETTER', 'TEAPOT'];
MO.isSolid = k => MO.SOLIDS.indexOf(k) >= 0;
// the tweens: the four eases of PAINT's MOVE, then the lanes' five shapes (spec 11) as a move between two keys
MO.EASES = ['LINEAR', 'EASE IN', 'EASE OUT', 'BOTH', 'STEP', 'GLIDE', 'CURVE', 'RISE', 'FALL'];
MO.PITCHES = ['OFF', 'X', 'Y', 'PATH'];
MO.SHADES = ['FLAT', 'GOURAUD', 'WIRE'];
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v < lo ? lo : v > hi ? hi : v;
// how far a tween is at u (0..1) of the way from its key to the next: LINEAR; EASE IN (u^2), EASE OUT, BOTH (3u^2 -
// 2u^3); STEP (holds, the next key snaps in); GLIDE (holds, then slides over the last half); CURVE (even in time: the
// place curves through the keys, MO.poseAt); RISE (straight, half way, the next key snaps in); FALL (fast, then
// slowing, as a pluck: 1 - e^-4u, made to arrive)
MO.ease = (name, u) => {
  u = clamp(u, 0, 1);
  switch (name) {
    case 'EASE IN': return u * u;
    case 'EASE OUT': return 1 - (1 - u) * (1 - u);
    case 'BOTH': return u * u * (3 - 2 * u);
    case 'STEP': return 0;
    case 'GLIDE': return Math.max(0, 2 * u - 1);
    case 'RISE': return u / 2;
    case 'FALL': return (1 - Math.exp(-4 * u)) / (1 - Math.exp(-4));
    default: return u;
  }
};
// ======================================================================= a scene's data, as the song keeps it
const NUMS = ['x', 'y', 'z', 's', 'r', 'rx', 'ry', 'p'];
MO.POSE = NUMS;
MO.defKey = (t = 0) => ({ t, x: 160, y: 100, z: 0, s: 100, r: 0, rx: 0, ry: 0, p: 0, ease: 'LINEAR', wait: 0 });
MO.defShape = (kind, o = {}) => Object.assign({ kind, col: MO.isSolid(kind) ? 120 : 1, fill: 1, w: MO.isSolid(kind) ? 80 : kind === 'LINE' ? 120 : 80, h: kind === 'LINE' ? 2 : kind === 'TEXT' ? 28 : 60, n: MO.isSolid(kind) ? 12 : 5,
  pts: [], text: kind === 'TEXT' ? 'STELLATE' : kind === 'LETTER' ? 'S' : '', clip: 0, path: [], follow: 0, vel: 0, pitch: 'OFF', shade: 'FLAT', dither: 1, keys: [MO.defKey(0)] }, o);
MO.defScene = () => ({ name: 'SCENE', slot: 7, bars: 2, loop: 1, bg: 0, track: -1, shapes: [], cam: { yaw: 0, pitch: 0, eye: 400 }, lights: [{ az: -40, el: 40, level: 80 }, { az: 120, el: 10, level: 0 }], amb: 20 });
MO.len = sc => clamp((sc.bars | 0) || 1, 1, MO.MAX_BARS) * 16;
// ======================================================================= the timeline
// the notes of a pattern (len steps long) laid along a scene of n steps: [{ s, n, v }] in time order
MO.unroll = (notes, len, n) => {
  const out = []; len = Math.max(1, len | 0);
  for (const q of notes || []) { if (!q || q.n == null || q.n < 0) continue; for (let s = (q.s | 0) % len; s < n; s += len) out.push({ s, n: q.n | 0, v: (q.v | 0) || 100 }); }
  return out.sort((a, b) => a.s - b.s || a.n - b.n);
};
// the last note at or before t (null: none yet)
MO.noteAt = (notes, t) => { let hit = null; for (const q of notes || []) { if (q.s <= t) hit = q; else break; } return hit; };
// when each key is reached: its own time, moved on by every wait before it. A key that waits holds its pose until the
// first note at or after it (none: for ever), and the keys after it come that much later
MO.times = (shape, notes) => {
  let shift = 0; const out = [];
  for (const k of shape.keys) {
    let t = k.t + shift;
    if (k.wait) { const q = (notes || []).find(n => n.s >= t); if (q) { shift += q.s - t; t = q.s; } else { shift = Infinity; t = Infinity; } }
    out.push(t);
  }
  return out;
};
const lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ w) => a + (b - a) * w;
// Catmull-Rom through b and c at w, a before and d after
const crom = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c, /** @type {number} */ d, /** @type {number} */ w) => 0.5 * (2 * b + (c - a) * w + (2 * a - 5 * b + 4 * c - d) * w * w + (3 * b - a - 3 * c + d) * w * w * w);
// a shape's pose at t (sixteenths, a fraction allowed): { x, y, z, s, r, rx, ry, p }, numbers
MO.poseAt = (shape, t, notes) => {
  const ks = shape.keys, at = MO.times(shape, notes), pose = /** @type {any} */ ({});
  let i = 0; while (i + 1 < ks.length && at[i + 1] <= t) i++;
  const a = ks[i], b = ks[i + 1];
  if (!b || t <= at[i] || at[i + 1] === Infinity) { for (const k of NUMS) pose[k] = a[k] || 0; if (a.s == null) pose.s = 100; }
  else {
    const u = (t - at[i]) / Math.max(1e-9, at[i + 1] - at[i]);
    let w = MO.ease(a.ease, u);
    // a velocity scales the move: the note that was sounding as the move began
    if (shape.vel) { const q = MO.noteAt(notes, at[i]); w *= 1 - shape.vel / 100 + (shape.vel / 100) * (q ? q.v : 127) / 127; }
    for (const k of NUMS) pose[k] = lerp(a[k] || 0, b[k] || 0, w);
    if (a.ease === 'CURVE') { const z = ks[i - 1] || a, d = ks[i + 2] || b; for (const k of ['x', 'y', 'z']) pose[k] = crom(z[k] || 0, a[k] || 0, b[k] || 0, d[k] || 0, w); }
  }
  // a pitch picks a position: the newest note's, from C1 (36) to C5 (84), across the stage, up it, or along the path
  if (shape.pitch && shape.pitch !== 'OFF') {
    const q = MO.noteAt(notes, t);
    if (q) { const f = clamp((q.n - 36) / 48, 0, 1); if (shape.pitch === 'X') pose.x = 16 + f * 288; else if (shape.pitch === 'Y') pose.y = 184 - f * 168; else pose.p = f * 1000; }
  }
  return pose;
};
// a place f (0..1) along a drawn path, by its length: { x, y, a } (a: the way it heads there, in degrees, 0 to the right)
MO.pathAt = (path, f) => {
  if (!path || !path.length) return null;
  if (path.length === 1) return { x: path[0][0], y: path[0][1], a: 0 };
  let total = 0; const seg = [];
  for (let i = 1; i < path.length; ++i) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(d); total += d; }
  let want = clamp(f, 0, 1) * total, i = 0;
  while (i < seg.length - 1 && want > seg[i]) { want -= seg[i]; i++; }
  const u = seg[i] > 0 ? Math.min(1, want / seg[i]) : 0, p = path[i], q = path[i + 1];
  let j = i; while (j < seg.length - 1 && seg[j] === 0) j++;
  return { x: lerp(p[0], q[0], u), y: lerp(p[1], q[1], u), a: Math.atan2(path[j + 1][1] - path[j][1], path[j + 1][0] - path[j][0]) * 180 / Math.PI };
};
// where the shape is drawn: its pose, or on its path (p thousandths along it), turned to follow it if asked
MO.place = (shape, pose) => {
  const out = Object.assign({}, pose), at = shape.path && shape.path.length ? MO.pathAt(shape.path, pose.p / 1000) : null;
  if (at) { out.x = at.x; out.y = at.y; if (shape.follow) out.r = pose.r + at.a; }
  return out;
};
// ======================================================================= the letters: strokes on a grid of 4 by 6
// (the machine's own drawing letters: each a few straight strokes, so they scale, turn, and SOLID can extrude them)
const GL = {
  A: '06 02 20 42 46,04 44', B: '06 00 30 41 42 33 03,33 44 45 36 06', C: '41 30 10 01 05 16 36 45', D: '06 00 30 41 45 36 06', E: '40 00 06 46,03 33', F: '40 00 06,03 33',
  G: '41 30 10 01 05 16 36 45 43 23', H: '00 06,40 46,03 43', I: '10 30,20 26,16 36', J: '40 45 36 16 05', K: '00 06,40 03 46', L: '00 06 46', M: '06 00 23 40 46', N: '06 00 46 40',
  O: '10 30 41 45 36 16 05 01 10', P: '06 00 30 41 42 33 03', Q: '10 30 41 45 36 16 05 01 10,24 46', R: '06 00 30 41 42 33 03,23 46', S: '41 30 10 01 02 13 33 44 45 36 16 05', T: '00 40,20 26',
  U: '00 05 16 36 45 40', V: '00 26 40', W: '00 16 23 36 40', X: '00 46,40 06', Y: '00 23 40,23 26', Z: '00 40 06 46',
  0: '10 30 41 45 36 16 05 01 10,05 41', 1: '11 20 26,16 36', 2: '01 10 30 41 42 06 46', 3: '01 10 30 41 42 33 44 45 36 16 05,23 33', 4: '36 30 04 44', 5: '40 00 03 33 44 45 36 16 05',
  6: '40 20 02 05 16 36 45 44 33 03', 7: '00 40 16', 8: '13 02 01 10 30 41 42 33 13 04 05 16 36 45 44 33', 9: '06 26 44 41 30 10 01 02 13 43',
  '.': '26 26', ',': '25 16', '!': '20 24,26 26', '?': '01 10 30 41 42 23 24,26 26', '-': '13 33', '+': '03 43,21 25', ':': '22 22,25 25', '\'': '20 21', '/': '40 06',
};
MO.GLYPHS = Object.keys(GL).join('');
// a line of text as strokes [x0, y0, x1, y1] in grid units (a letter 4 wide and 6 tall, 6 from one to the next), its
// middle at 0, 0
MO.strokes = text => {
  const s = String(text || '').toUpperCase().slice(0, 24), out = [], ox = -(s.length * 6 - 2) / 2;
  for (let i = 0; i < s.length; ++i) {
    const g = /** @type {Record<string, string>} */ (GL)[s[i]]; if (!g) continue;
    for (const line of g.split(',')) { const p = line.split(' ').map(q => [+q[0] + ox + i * 6, +q[1] - 3]); for (let k = 1; k < p.length; ++k) out.push([p[k - 1][0], p[k - 1][1], p[k][0], p[k][1]]); }
  }
  return out;
};
// a stroke as a four-cornered shape wt thick, its ends carried half of that past its points (a point is a square)
MO.strokeQuad = (q, wt) => {
  let dx = q[2] - q[0], dy = q[3] - q[1]; const d = Math.hypot(dx, dy), h = wt / 2;
  if (d < 1e-9) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
  const ax = q[0] - dx * h, ay = q[1] - dy * h, bx = q[2] + dx * h, by = q[3] + dy * h, nx = -dy * h, ny = dx * h;
  return [[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]];
};
// ======================================================================= drawing
// a shape's outlines in its own pixels, its middle at 0, 0, before its pose: [{ pts, each }] (each: every outline is
// filled on its own: a letter's strokes; else one outline, filled even-odd)
MO.local = shape => {
  const w = shape.w / 2, h = shape.h / 2;
  switch (shape.kind) {
    case 'LINE': return shape.h < 2 ? [[[-w, 0], [w - 1, 0]]] : [[[-w, -h], [w, -h], [w, h], [-w, h]]]; // (a pixel thick: its two ends, walked)
    case 'BOX': return [[[-w, -h], [w, -h], [w, h], [-w, h]]];
    case 'OVAL': { const n = 40, p = []; for (let i = 0; i < n; ++i) p.push([w * DV.cos(Math.round(i * 1024 / n)) / 4096, h * DV.sin(Math.round(i * 1024 / n)) / 4096]); return [p]; }
    case 'POLY': {
      if (shape.pts && shape.pts.length >= 3) return [shape.pts.map((/** @type {number[]} */ q) => [q[0], q[1]])];
      const n = clamp(shape.n | 0, 3, 12), p = []; for (let i = 0; i < n; ++i) { const a = Math.round(i * 1024 / n) - 256; p.push([w * DV.cos(a) / 4096, h * DV.sin(a) / 4096]); } return [p];
    }
    case 'TEXT': { const u = shape.h / 6; return MO.strokes(shape.text).map((/** @type {number[]} */ q) => MO.strokeQuad(q.map(v => v * u), Math.max(1, u * 0.9))); }
    default: return [];
  }
};
const turnOf = (/** @type {number} */ deg) => Math.round(deg * 1024 / 360);
// outlines put on the stage by a pose: scaled, turned about the middle (r degrees, clockwise on the screen), moved
MO.posed = (polys, pose) => {
  const a = turnOf(pose.r || 0), c = DV.cos(a) / 4096, s = DV.sin(a) / 4096, k = (pose.s == null ? 100 : pose.s) / 100;
  return polys.map((/** @type {number[][]} */ p) => p.map(q => [pose.x + (q[0] * c - q[1] * s) * k, pose.y + (q[0] * s + q[1] * c) * k]));
};
// an outline filled, even-odd, a pixel in when its centre is; the pixels written
MO.fillPoly = (bm, pts, c) => {
  let y0 = Infinity, y1 = -Infinity, n = 0;
  for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const ya = Math.max(0, Math.ceil(y0 - 0.5)), yb = Math.min(bm.h - 1, Math.floor(y1 - 0.5));
  for (let y = ya; y <= yb; ++y) {
    const cy = y + 0.5, xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const p = pts[i], q = pts[j];
      if ((p[1] <= cy) !== (q[1] <= cy)) xs.push(p[0] + (cy - p[1]) * (q[0] - p[0]) / (q[1] - p[1]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(bm.w - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
      if (xb >= xa) { bm.px.fill(c, y * bm.w + xa, y * bm.w + xb + 1); n += xb - xa + 1; }
    }
  }
  return n;
};
// an outline's edge, a pixel wide; the pixels walked
MO.strokePoly = (bm, pts, c) => {
  let n = 0;
  for (let i = pts.length === 2 ? 1 : 0, j = pts.length === 2 ? 0 : pts.length - 1; i < pts.length; j = i++) R.walk(Math.floor(pts[j][0]), Math.floor(pts[j][1]), Math.floor(pts[i][0]), Math.floor(pts[i][1]), (/** @type {number} */ x, /** @type {number} */ y) => { R.plot(bm, x, y, c); n++; });
  return n;
};
// a picture's part that is not its key (index 0), found once a picture: { x, y, w, h } (null: all key)
/** @type {WeakMap<Uint8Array, { x: number, y: number, w: number, h: number } | null>} */
const boxes = new WeakMap();
MO.spriteBox = (px, w, h) => {
  if (boxes.has(px)) return boxes.get(px) || null;
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) if (px[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const b = x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; boxes.set(px, b); return b;
};
// a sprite: the picture's part that is not key, its middle at the pose, scaled and turned (each stage pixel traced
// back to the picture's, the nearest); the pixels written
MO.sprite = (bm, src, pose) => {
  const box = MO.spriteBox(src.px, src.w, src.h); if (!box) return 0;
  const k = Math.max(0.01, (pose.s == null ? 100 : pose.s) / 100), a = turnOf(pose.r || 0), c = DV.cos(a) / 4096, s = DV.sin(a) / 4096;
  const hw = box.w / 2, hh = box.h / 2, rad = Math.hypot(hw, hh) * k + 1;
  const xa = Math.max(0, Math.floor(pose.x - rad)), xb = Math.min(bm.w - 1, Math.ceil(pose.x + rad)), ya = Math.max(0, Math.floor(pose.y - rad)), yb = Math.min(bm.h - 1, Math.ceil(pose.y + rad));
  let n = 0;
  for (let y = ya; y <= yb; ++y) for (let x = xa; x <= xb; ++x) {
    const dx = (x + 0.5 - pose.x) / k, dy = (y + 0.5 - pose.y) / k, u = Math.floor(dx * c + dy * s + hw), v = Math.floor(-dx * s + dy * c + hh);
    if (u < 0 || v < 0 || u >= box.w || v >= box.h) continue;
    const q = src.px[(box.y + v) * src.w + box.x + u]; if (q) { bm.px[y * bm.w + x] = q; n++; }
  }
  return n;
};
// what the chip is charged (cycles; a frame has 512,000 at 30 a second): a pixel filled 1, an edge's pixel 2, a corner
// 32, a sprite's pixel 2 (3 scaled or turned); SOLID's are its own (solid-core.js)
MO.COST = { fill: 1, edge: 2, corner: 32, sprite: 2, spriteMoved: 3, shape: 64 };
// a shape drawn at its pose; what it cost: { px, cost, tris }
MO.draw = (bm, shape, pose, o = {}) => {
  const P = MO.COST;
  if (MO.isSolid(shape.kind)) return MO.solid ? MO.solid.draw(bm, shape, pose, o) : { px: 0, cost: 0, tris: 0 };
  const at = MO.place(shape, pose);
  if (shape.kind === 'SPRITE') {
    const src = o.sprite ? o.sprite(shape.clip | 0) : null; if (!src) return { px: 0, cost: P.shape, tris: 0 };
    const n = MO.sprite(bm, src, at); return { px: n, cost: P.shape + n * (Math.round(at.s) === 100 && !turnOf(at.r || 0) ? P.sprite : P.spriteMoved), tris: 0 };
  }
  const polys = MO.posed(MO.local(shape), at), c = shape.col & 255;
  let px = 0, cost = P.shape;
  for (const p of polys) {
    cost += p.length * P.corner;
    if (p.length > 2 && (shape.fill || shape.kind === 'TEXT' || shape.kind === 'LINE')) { const n = MO.fillPoly(bm, p, c); px += n; cost += n * P.fill; }
    else { const n = MO.strokePoly(bm, p, c); px += n; cost += n * P.edge; }
  }
  return { px, cost, tris: 0 };
};
// the scene at t (sixteenths; looped, or held on its last pose): a frame of palette indexes, and what it cost.
// o: notes (MO.unroll's), sprite(slot) -> { w, h, px } | null, base (a picture under it: copied), only (one shape)
MO.timeIn = (sc, t) => { const n = MO.len(sc); return sc.loop && t !== n ? ((t % n) + n) % n : clamp(t, 0, n); }; // (its very end is its last pose, looped or not: the cursor there shows the last key)
MO.render = (sc, t, o = {}) => {
  const bm = { w: MO.W, h: MO.H, px: o.base && o.base.length === MO.W * MO.H ? o.base.slice() : new Uint8Array(MO.W * MO.H).fill(sc.bg & 255) };
  const tt = MO.timeIn(sc, t), ctx = Object.assign({}, o, { scene: sc, z: null });
  let px = 0, cost = 0, tris = 0;
  (sc.shapes || []).forEach((/** @type {MotionShape} */ sh) => { if (!sh || !sh.keys || !sh.keys.length) return; const r = MO.draw(bm, sh, MO.poseAt(sh, tt, o.notes), ctx); px += r.px; cost += r.cost; tris += r.tris; });
  return { px: bm.px, pixels: px, cost, tris };
};
// what a scene takes of the clip memory: the frame it is drawn into, and its own data (a shape 24 bytes, a point 4,
// a key 20, a letter 1; a solid's mesh as solid-core.js counts it)
MO.bytes = sc => MO.W * MO.H + 32 + (sc.shapes || []).reduce((/** @type {number} */ n, /** @type {MotionShape} */ sh) => n + 24 + ((sh.pts || []).length + (sh.path || []).length) * 4 + (sh.keys || []).length * 20 + String(sh.text || '').length
  + (MO.isSolid(sh.kind) && MO.solid ? MO.solid.bytes(sh) : 0), 0);
// the frames a second a frame's cost leaves (the chip drops the rate, never the frame: 30, 15, 10 ...)
MO.rate = (cost, budget, fps) => fps / Math.max(1, Math.ceil(cost / Math.max(1, budget)));
root.S88Motion = MO;
if (typeof module !== 'undefined' && module.exports) module.exports = MO;
})(typeof window !== 'undefined' ? window : globalThis);
