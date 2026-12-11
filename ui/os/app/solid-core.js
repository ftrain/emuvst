// STELLATE 88 core: SOLID's pure part (roadmap 2.3; docs/STELLATE88.md 43.22): low-poly solids on MOTION's stage and
// timeline (motion-core.js). A solid is a mesh (the primitives, a lathe turned from a drawn profile, letters extruded
// from the machine's drawing strokes, the teapot), sized, turned by its pose (r about Z, then rx about X, then ry
// about Y, as the DVE turns a picture: R = Ry Rx Rz), placed on the stage (z behind its plane), seen by a camera that
// goes round the stage's middle, lit by two lights and the room. Drawn with a depth buffer into the frame's palette
// indexes: FLAT (a shade a face), GOURAUD (a shade a corner, run across the face) or WIRE (its edges); a shade is a
// step of the colour's row of the palette (sixteen, dark to light), dithered between two steps if asked. Sines are
// the DVE's table, so a pose makes the same pixels everywhere. What it draws is counted for the chip's budget:
// triangles and pixels. Defines window.S88Solid (and module.exports in node), and MO.solid.
(function (root) {
'use strict';
const MO = root.S88Motion || require('./motion-core.js'), DV = root.S88Dve || require('./dve.js'), R = root.S88Raster || require('./raster.js');
const SO = /** @type {S88SolidApi} */ ({});
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v < lo ? lo : v > hi ? hi : v;
const turn = (/** @type {number} */ deg) => Math.round(deg * 1024 / 360), sin = (/** @type {number} */ a) => DV.sin(a) / 4096, cos = (/** @type {number} */ a) => DV.cos(a) / 4096;
// ======================================================================= meshes: { v: [[x, y, z]], f: [[i, j, k ...]] }
// (y up, a face's corners anticlockwise seen from outside; made to fit a ball of radius 1)
/** @param {number[][]} v @param {number[][]} f */
const mesh = (v, f) => ({ v, f });
SO.cube = () => mesh([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(p => p.map(q => q * 0.577)),
  [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]);
// a profile [[radius, height]] (top first) turned about Y in n steps: a ring of corners a point, a point on the axis
// one corner; the faces between two rings
SO.turned = (prof, n) => {
  const v = [], f = [], at = /** @type {number[]} */ ([]);
  prof.forEach((/** @type {number[]} */ p) => { at.push(v.length); if (Math.abs(p[0]) < 1e-6) v.push([0, p[1], 0]); else for (let i = 0; i < n; ++i) { const a = Math.round(i * 1024 / n); v.push([p[0] * cos(a), p[1], p[0] * sin(a)]); } });
  for (let k = 0; k + 1 < prof.length; ++k) {
    const a = Math.abs(prof[k][0]) < 1e-6, b = Math.abs(prof[k + 1][0]) < 1e-6; if (a && b) continue;
    for (let i = 0; i < n; ++i) { const j = (i + 1) % n;
      if (a) f.push([at[k], at[k + 1] + j, at[k + 1] + i]); else if (b) f.push([at[k] + i, at[k] + j, at[k + 1]]); else f.push([at[k] + i, at[k] + j, at[k + 1] + j, at[k + 1] + i]); }
  }
  return mesh(v, f);
};
SO.ball = n => { const m = Math.max(2, n >> 1), p = []; for (let k = 0; k <= m; ++k) { const a = Math.round(k * 512 / m); p.push([k === 0 || k === m ? 0 : sin(a), cos(a)]); } return SO.turned(p, n); };
SO.tube = n => SO.turned([[0, 0.8], [0.6, 0.8], [0.6, -0.8], [0, -0.8]], n);
SO.cone = n => SO.turned([[0, 0.85], [0.7, -0.7], [0, -0.7]], n);
SO.ring = n => { const m = Math.max(3, n >> 1), v = [], f = [];
  for (let i = 0; i < n; ++i) for (let k = 0; k < m; ++k) { const a = Math.round(i * 1024 / n), b = Math.round(k * 1024 / m), r = 0.7 + 0.28 * cos(b); v.push([r * cos(a), 0.28 * sin(b), r * sin(a)]); }
  for (let i = 0; i < n; ++i) for (let k = 0; k < m; ++k) { const i2 = (i + 1) % n, k2 = (k + 1) % m; f.push([i * m + k, i * m + k2, i2 * m + k2, i2 * m + k]); }
  return mesh(v, f); };
// a tube along a curve (points [x, y] in the XY plane, a radius at each), m sides: the teapot's handle and spout
/** @param {number[][]} line @param {number[]} rad @param {number} m */
const swept = (line, rad, m) => {
  const v = [], f = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
    for (let k = 0; k < m; ++k) { const q = Math.round(k * 1024 / m), c = cos(q) * rad[i], s = sin(q) * rad[i]; v.push([p[0] - ty * c, p[1] + tx * c, s]); }
  });
  for (let i = 0; i + 1 < line.length; ++i) for (let k = 0; k < m; ++k) { const k2 = (k + 1) % m; f.push([i * m + k, i * m + k2, (i + 1) * m + k2, (i + 1) * m + k]); }
  return mesh(v, f);
};
/** @param {number[][]} c four control points @param {number} n */
const bezier = (c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u * u * u * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[2][k] + t * t * t * c[3][k]); });
/** @param {{ v: number[][], f: number[][] }[]} list */
const joined = list => { const v = /** @type {number[][]} */ ([]), f = /** @type {number[][]} */ ([]); for (const m of list) { const o = v.length; v.push(...m.v); f.push(...m.f.map(q => q.map(i => i + o))); } return mesh(v, f); };
/** @param {{ v: number[][], f: number[][] }} m fitted to a ball of radius 1 about its middle */
const fitted = m => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of m.v) for (let k = 0; k < 3; ++k) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  const c = lo.map((q, k) => (q + hi[k]) / 2); let r = 1e-9;
  for (const p of m.v) r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
  return mesh(m.v.map(p => p.map((q, k) => (q - c[k]) / r)), m.f);
};
// Newell's teapot, low-poly: its body and lid turned from the profile curves of his drawing (the rim, the body, the
// bottom; the lid and its knob), its handle and spout tubes along curves near his
SO.teapot = n => {
  const seg = Math.max(2, Math.round(n / 4));
  const body = bezier([[1.4, 2.4], [1.3375, 2.53], [1.4375, 2.53], [1.5, 2.4]], 2).concat(bezier([[1.5, 2.4], [1.75, 1.875], [2, 1.35], [2, 0.9]], seg).slice(1), bezier([[2, 0.9], [2, 0.45], [1.5, 0.225], [1.5, 0.15]], seg).slice(1), [[0, 0.15]]);
  const lid = [[0, 3.15]].concat(bezier([[0, 3.15], [0.8, 3.15], [0, 2.7], [0.2, 2.55]], seg).slice(1), bezier([[0.2, 2.55], [0.4, 2.4], [1.3, 2.4], [1.3, 2.4]], seg).slice(1));
  const m = Math.max(4, n >> 1), hl = bezier([[-1.55, 2.0], [-3.0, 2.0], [-3.0, 0.85], [-1.9, 0.6]], seg * 2), sl = bezier([[1.7, 0.75], [2.7, 0.85], [2.3, 2.05], [3.2, 2.4]], seg * 2);
  return fitted(joined([SO.turned(lid, n), SO.turned(body, n), swept(hl, hl.map(() => 0.13), m), swept(sl, sl.map((_, i) => 0.36 - 0.2 * i / (sl.length - 1)), m)]));
};
// letters extruded: each stroke of the line a box (the strokes MO.strokes draws with), half a letter's stroke deep
SO.letters = text => {
  const list = MO.strokes(String(text || 'S').slice(0, 8)).map((/** @type {number[]} */ q) => { const p = MO.strokeQuad(q, 0.95), d = 0.9;
    return mesh(p.map((/** @type {number[]} */ c) => [c[0], -c[1], -d]).concat(p.map((/** @type {number[]} */ c) => [c[0], -c[1], d])), [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]); });
  return list.length ? fitted(joined(list)) : SO.cube();
};
// a lathe: the profile drawn ([[x, y]] on the stage: how far from the axis, how far down), top first
SO.lathe = (pts, n) => {
  const p = (pts && pts.length >= 2 ? pts : [[0, -40], [30, -30], [12, 0], [26, 30], [0, 40]]).map((/** @type {number[]} */ q) => [Math.abs(q[0]), -q[1]]);
  return fitted(SO.turned(p, n));
};
/** @type {Map<string, any>} */
const cache = new Map();
// a shape's mesh, with what drawing needs made once: each face's normal, each corner's (its faces', averaged), the
// edges (each once)
SO.mesh = shape => {
  const n = clamp(shape.n | 0, 3, 24), key = shape.kind + ':' + n + ':' + (shape.kind === 'LETTER' ? shape.text : shape.kind === 'LATHE' ? JSON.stringify(shape.pts || []) : '');
  let m = cache.get(key); if (m) return m;
  m = shape.kind === 'BALL' ? SO.ball(n) : shape.kind === 'TUBE' ? SO.tube(n) : shape.kind === 'CONE' ? SO.cone(n) : shape.kind === 'RING' ? SO.ring(n) : shape.kind === 'LATHE' ? SO.lathe(shape.pts, n)
    : shape.kind === 'LETTER' ? SO.letters(shape.text) : shape.kind === 'TEAPOT' ? SO.teapot(n) : SO.cube();
  m.fn = m.f.map((/** @type {number[]} */ f) => { // (Newell's own way to a face's normal: good for any flat face)
    let x = 0, y = 0, z = 0; for (let i = 0; i < f.length; ++i) { const a = m.v[f[i]], b = m.v[f[(i + 1) % f.length]]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
    const d = Math.hypot(x, y, z) || 1; return [x / d, y / d, z / d]; });
  m.vn = m.v.map(() => [0, 0, 0]);
  m.f.forEach((/** @type {number[]} */ f, /** @type {number} */ k) => { for (const i of f) for (let q = 0; q < 3; ++q) m.vn[i][q] += m.fn[k][q]; });
  m.vn = m.vn.map((/** @type {number[]} */ p) => { const d = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / d, p[1] / d, p[2] / d]; });
  const seen = new Set(); m.e = [];
  for (const f of m.f) for (let i = 0; i < f.length; ++i) { const a = f[i], b = f[(i + 1) % f.length], id = a < b ? a + ':' + b : b + ':' + a; if (a !== b && !seen.has(id)) { seen.add(id); m.e.push([a, b]); } }
  m.tris = m.f.reduce((/** @type {number} */ s, /** @type {number[]} */ f) => s + f.length - 2, 0);
  if (cache.size > 64) cache.delete(/** @type {string} */ (cache.keys().next().value));
  cache.set(key, m); return m;
};
// a mesh in the chip's memory: a corner 6 bytes, a face 4
SO.bytes = shape => { const m = SO.mesh(shape); return m.v.length * 6 + m.f.length * 4; };
// ======================================================================= turning and seeing
/** rows of R = Ry Rx Rz (degrees): r about Z first, then rx about X, then ry about Y */
SO.turnOf = (r, rx, ry) => {
  const a = turn(r), b = turn(rx), c = turn(ry), cz = cos(a), sz = sin(a), cx = cos(b), sx = sin(b), cy = cos(c), sy = sin(c);
  return [[cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx], [cx * sz, cx * cz, -sx], [-sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]];
};
/** @param {number[][]} m @param {number[]} p */
const mul = (m, p) => [m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2], m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2], m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2]];
// the palette's row a colour is in, as sixteen steps dark to light: 32 up, its hue's sixteen; below, the greys' (16..31)
SO.ramp = col => (col >= 32 ? 32 + (((col - 32) >> 4) << 4) : 16);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
// what the chip is charged: a corner turned and seen 48, a triangle set up 160, a pixel 2 (FLAT) or 4 (GOURAUD), one
// more dithered, an edge's pixel 3
SO.COST = { corner: 48, tri: 160, flat: 2, gouraud: 4, dither: 1, wire: 3, shape: 64 };
// a light's way (to it), from where it is round the stage (az, degrees from in front toward the right) and above (el)
/** @param {{ az: number, el: number }} l */
const lightDir = l => { const a = turn(l.az), e = turn(l.el); return [sin(a) * cos(e), sin(e), -cos(a) * cos(e)]; };
// a solid drawn at its pose into the frame, behind what the depth buffer (o.z, made here, the scene's) already holds:
// { px, cost, tris }. o.scene: its camera, lights and room
SO.draw = (bm, shape, pose, o = {}) => {
  const P = SO.COST, sc = o.scene || MO.defScene(), cam = Object.assign({ yaw: 0, pitch: 0, eye: 400 }, sc.cam), m = SO.mesh(shape), at = MO.place(shape, pose);
  if (!o.z || o.z.length !== bm.w * bm.h) o.z = new Float32Array(bm.w * bm.h).fill(Infinity);
  const zb = o.z, W = bm.w, H = bm.h, eye = clamp(cam.eye || 400, 64, 4000), size = (shape.w / 2) * (at.s == null ? 100 : at.s) / 100;
  const T = SO.turnOf(-(at.r || 0), -(at.rx || 0), at.ry || 0), V = SO.turnOf(0, cam.pitch || 0, -(cam.yaw || 0)); // (r is clockwise on the screen, as MOTION's shapes turn; rx tips its top toward the eye; the camera's pitch lifts it to look down)
  const ox = at.x - W / 2, oy = H / 2 - at.y, oz = at.z || 0;
  // each corner: turned, placed, seen: [screen x, screen y, depth], and its place in the world for the lights
  const sv = m.v.map((/** @type {number[]} */ p) => { const q = mul(T, p), w = mul(V, [q[0] * size + ox, q[1] * size + oy, q[2] * size + oz]), zc = eye + w[2]; return zc < 8 ? null : [W / 2 + w[0] * eye / zc, H / 2 - w[1] * eye / zc, zc]; });
  const lights = (sc.lights || []).filter((/** @type {any} */ l) => l && l.level > 0).map((/** @type {any} */ l) => ({ d: lightDir(l), k: l.level / 100 })), amb = clamp((sc.amb == null ? 20 : sc.amb) / 100, 0, 1);
  /** @param {number[]} nrm the brightness of a face that looks this way, 0..1 */
  const lit = nrm => { let v = amb; for (const l of lights) v += l.k * Math.max(0, nrm[0] * l.d[0] + nrm[1] * l.d[1] + nrm[2] * l.d[2]); return clamp(v, 0, 1); };
  let px = 0, cost = P.shape + m.v.length * P.corner, tris = 0;
  const col = shape.col & 255;
  if (shape.shade === 'WIRE') {
    for (const e of m.e) { const a = sv[e[0]], b = sv[e[1]]; if (!a || !b) continue;
      if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) >= W || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) >= H) continue;
      const n = Math.max(Math.abs(Math.floor(b[0]) - Math.floor(a[0])), Math.abs(Math.floor(b[1]) - Math.floor(a[1]))) || 1; let k = 0;
      R.walk(Math.floor(a[0]), Math.floor(a[1]), Math.floor(b[0]), Math.floor(b[1]), (/** @type {number} */ x, /** @type {number} */ y) => { const z = a[2] + (b[2] - a[2]) * (k++ / n) - 1; if (x >= 0 && y >= 0 && x < W && y < H && z <= zb[y * W + x]) { zb[y * W + x] = z; bm.px[y * W + x] = col; px++; } }); }
    return { px, cost: cost + m.e.length * 16 + px * P.wire, tris: 0 };
  }
  const ramp = SO.ramp(col), gour = shape.shade === 'GOURAUD', dith = !!shape.dither, per = (gour ? P.gouraud : P.flat) + (dith ? P.dither : 0);
  const vi = gour ? m.vn.map((/** @type {number[]} */ nrm) => lit(mul(T, nrm))) : null;
  m.f.forEach((/** @type {number[]} */ f, /** @type {number} */ fk) => {
    const fi = gour ? 0 : lit(mul(T, m.fn[fk]));
    for (let t = 1; t + 1 < f.length; ++t) {
      const a = sv[f[0]], b = sv[f[t]], c = sv[f[t + 1]]; if (!a || !b || !c) continue;
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area <= 1e-9) continue; // (its back, or edge on: a solid is closed; on the screen y is down, so a front face reads this way round)
      tris++; cost += P.tri;
      const xa = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), xb = Math.min(W - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), yb = Math.min(H - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
      const ia = vi ? vi[f[0]] : fi, ib = vi ? vi[f[t]] : fi, ic = vi ? vi[f[t + 1]] : fi;
      for (let y = ya; y <= yb; ++y) for (let x = xa; x <= xb; ++x) {
        const qx = x + 0.5, qy = y + 0.5;
        const w0 = ((b[0] - qx) * (c[1] - qy) - (b[1] - qy) * (c[0] - qx)) / area, w1 = ((c[0] - qx) * (a[1] - qy) - (c[1] - qy) * (a[0] - qx)) / area, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2], i = y * W + x; if (z >= zb[i]) continue;
        zb[i] = z; const v = (w0 * ia + w1 * ib + w2 * ic) * 15;
        bm.px[i] = ramp + clamp(dith ? Math.floor(v + BAYER[(y & 3) * 4 + (x & 3)] / 16) : Math.round(v), 0, 15); px++;
      }
    }
  });
  return { px, cost: cost + px * per, tris };
};
MO.solid = SO;
root.S88Solid = SO;
if (typeof module !== 'undefined' && module.exports) module.exports = SO;
})(typeof window !== 'undefined' ? window : globalThis);
