// STELLATE 88 core: SOLID's LIBRARY (docs/STELLATE88.md 43.34): hundreds of solids in folders, every one made here
// when it is first wanted, from a few lines of numbers (nothing is stored: a song keeps an item's name, the chip is
// given its mesh as any solid's, solid-core.js's SO.encode). The makers: convex hulls of point sets (the regular,
// semiregular and dual solids, prisms and their kin, geodesic balls), their stellations and duals; turned profiles;
// tubes along curves (knots, springs, branches); outlines extruded (symbols, arches); surfaces over a grid
// (superquadrics, harmonics, terrain); and things built of those parts (furniture, vehicles, creatures, buildings).
// Each comes out closed, its faces anticlockwise seen from outside, at most eight corners a face, fitted to a ball of
// radius 1 and within LIB.MAX (well inside the chip's own limits, MO.LIMITS, so several fit a frame). The letters and
// a few plain solids are SOLID's own kinds (CUBE, BALL, LETTER ...), placed here so they are found with the rest.
// A model of one's own (an OBJ or an STL file) comes in through LIB.parse, thinned to fit (LIB.decimate) and kept in
// the song in a compact form (LIB.pack, LIB.unpack). LIB.thumb draws an item small, for the browser.
// Defines window.S88SolidLib (and module.exports in node).
(function (root) {
'use strict';
const MO = root.S88Motion || require('./motion-core.js'), SO = root.S88Solid || require('./solid-core.js');
const LIB = /** @type {any} */ ({});
// ======================================================================= the folders, an item's most
LIB.FOLDERS = ['PRIMITIVES', 'POLYHEDRA', 'LETTERS & NUMBERS', 'SYMBOLS', 'NATURE', 'ARCHITECTURE', 'VEHICLES', 'FURNITURE', 'FOOD', 'CREATURES', 'ABSTRACT', 'PARAMETRIC'];
LIB.MAX = { verts: 900, tris: 1400 }; // (a frame's 512,000 cycles hold a few of these: a triangle 160, a corner 48)
LIB.IMPORT = { verts: 600, tris: 1000 }; // (a model brought in: thinned to this)
// ======================================================================= vectors
/** @typedef {number[]} V3 */
/** @typedef {{ v: V3[], f: number[][] }} Mesh */
const PHI = (1 + Math.sqrt(5)) / 2, TAU = Math.PI * 2, R2 = Math.SQRT2;
const sub = (/** @type {V3} */ a, /** @type {V3} */ b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (/** @type {V3} */ a, /** @type {V3} */ b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (/** @type {V3} */ a, /** @type {number} */ k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (/** @type {V3} */ a, /** @type {V3} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (/** @type {V3} */ a, /** @type {V3} */ b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (/** @type {V3} */ a) => Math.hypot(a[0], a[1], a[2]);
const unit = (/** @type {V3} */ a) => { const d = len(a) || 1; return [a[0] / d, a[1] / d, a[2] / d]; };
const lerp = (/** @type {V3} */ a, /** @type {V3} */ b, /** @type {number} */ t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// a seeded generator (the same item the same every time)
const rng = (/** @type {number} */ seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// ======================================================================= meshes and their parts
const mesh = (/** @type {V3[]} */ v, /** @type {number[][]} */ f) => /** @type {Mesh} */ ({ v, f });
/** the signed volume (positive: the faces anticlockwise seen from outside) */
const volume = (/** @type {Mesh} */ m) => { let s = 0; for (const f of m.f) for (let i = 1; i + 1 < f.length; ++i) s += dot(m.v[f[0]], cross(m.v[f[i]], m.v[f[i + 1]])); return s / 6; };
/** a closed part turned the right way out */
const orient = (/** @type {Mesh} */ m) => volume(m) < 0 ? mesh(m.v, m.f.map(f => f.slice().reverse())) : m;
/** parts as one mesh (each turned the right way out first) */
const join = (/** @type {Mesh[]} */ list) => { const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]); for (const m0 of list) { const m = orient(m0), o = v.length; v.push(...m.v); f.push(...m.f.map(q => q.map(i => i + o))); } return mesh(v, f); };
const xf = (/** @type {Mesh} */ m, /** @type {(p: V3) => V3} */ fn) => mesh(m.v.map(fn), m.f);
const move = (/** @type {Mesh} */ m, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => xf(m, p => [p[0] + x, p[1] + y, p[2] + z]);
const scale = (/** @type {Mesh} */ m, /** @type {number} */ x, /** @type {number} */ y = x, /** @type {number} */ z = x) => orient(xf(m, p => [p[0] * x, p[1] * y, p[2] * z]));
const rotX = (/** @type {Mesh} */ m, /** @type {number} */ deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return xf(m, p => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]); };
const rotY = (/** @type {Mesh} */ m, /** @type {number} */ deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return xf(m, p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]); };
const rotZ = (/** @type {Mesh} */ m, /** @type {number} */ deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return xf(m, p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]); };
/** a box: its middle, its size */
const box = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ d) => {
  const a = w / 2, b = h / 2, c = d / 2;
  return mesh([[x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y + b, z - c], [x - a, y + b, z - c], [x - a, y - b, z + c], [x + a, y - b, z + c], [x + a, y + b, z + c], [x - a, y + b, z + c]],
    [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]);
};
/** a profile [[radius, height]] (top first; a radius of 0 is a point on the axis; closed if its ends meet) turned about Y in n steps */
const lathe = (/** @type {number[][]} */ prof, /** @type {number} */ n) => {
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]), at = /** @type {number[]} */ ([]), ring = prof.length > 2 && Math.abs(prof[0][0] - prof[prof.length - 1][0]) < 1e-9 && Math.abs(prof[0][1] - prof[prof.length - 1][1]) < 1e-9;
  const P = ring ? prof.slice(0, -1) : prof;
  P.forEach(p => { at.push(v.length); if (Math.abs(p[0]) < 1e-9) v.push([0, p[1], 0]); else for (let i = 0; i < n; ++i) { const a = i * TAU / n; v.push([p[0] * Math.cos(a), p[1], p[0] * Math.sin(a)]); } });
  const K = ring ? P.length : P.length - 1;
  for (let k = 0; k < K; ++k) {
    const k2 = (k + 1) % P.length, a = Math.abs(P[k][0]) < 1e-9, b = Math.abs(P[k2][0]) < 1e-9; if (a && b) continue;
    for (let i = 0; i < n; ++i) { const j = (i + 1) % n;
      if (a) f.push([at[k], at[k2] + j, at[k2] + i]); else if (b) f.push([at[k] + i, at[k] + j, at[k2]]); else f.push([at[k] + i, at[k] + j, at[k2] + j, at[k2] + i]); }
  }
  // (an end that is not on the axis is closed by a cap)
  if (!ring) for (const k of [0, P.length - 1]) if (Math.abs(P[k][0]) > 1e-9) { const c = []; for (let i = 0; i < n; ++i) c.push(at[k] + (k ? i : n - 1 - i)); for (const q of capOf(c)) f.push(q); }
  return orient(mesh(v, f));
};
// a ring of corners as faces of at most eight (a fan of pieces)
const capOf = (/** @type {number[]} */ c) => { if (c.length <= 8) return [c]; const out = []; for (let s = 0; s + 1 < c.length - 1; s += 6) out.push([c[0]].concat(c.slice(s + 1, Math.min(c.length, s + 8)))); return out.filter(q => q.length >= 3); };
const cyl = (/** @type {number} */ r, /** @type {number} */ h, /** @type {number} */ n = 12) => lathe([[0, h / 2], [r, h / 2], [r, -h / 2], [0, -h / 2]], n);
const frustum = (/** @type {number} */ r0, /** @type {number} */ r1, /** @type {number} */ h, /** @type {number} */ n = 12) => lathe([[0, h / 2], [r1, h / 2], [r0, -h / 2], [0, -h / 2]], n);
const cone = (/** @type {number} */ r, /** @type {number} */ h, /** @type {number} */ n = 12) => lathe([[0, h / 2], [r, -h / 2], [0, -h / 2]], n);
const ball = (/** @type {number} */ r, /** @type {number} */ n = 10) => { const m = Math.max(2, n >> 1), p = []; for (let k = 0; k <= m; ++k) { const a = k * Math.PI / m; p.push([k === 0 || k === m ? 0 : r * Math.sin(a), r * Math.cos(a)]); } return lathe(p, n); };
const blob = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ rx, /** @type {number} */ ry = rx, /** @type {number} */ rz = rx, /** @type {number} */ n = 10) => move(scale(ball(1, n), rx, ry, rz), x, y, z);
const hemi = (/** @type {number} */ r, /** @type {number} */ n = 12) => { const p = [[0, r]]; for (let k = 1; k <= 4; ++k) { const a = k * Math.PI / 8; p.push([r * Math.sin(a), r * Math.cos(a)]); } p.push([0, 0]); return lathe(p, n); };
/** a cylinder from a to b (radius ra at a, rb at b), n sides */
const rod = (/** @type {V3} */ a, /** @type {V3} */ b, /** @type {number} */ ra, /** @type {number} */ rb = ra, /** @type {number} */ n = 6) => {
  const d = sub(b, a), L = len(d) || 1e-6, m = frustum(ra, rb, L, n), z = unit(d), up = [0, 1, 0];
  // (the turned cylinder stands on Y: Y turned to the rod's way)
  const ax = cross(up, z), s = len(ax), c = dot(up, z);
  const turn = (/** @type {V3} */ p) => { if (s < 1e-9) return c > 0 ? p : [p[0], -p[1], -p[2]]; const k = unit(ax), th = Math.atan2(s, c), co = Math.cos(th), si = Math.sin(th); return add3(add3(mul(p, co), mul(cross(k, p), si)), mul(k, dot(k, p) * (1 - co))); };
  return orient(xf(m, p => add3(turn(p), lerp(a, b, 0.5))));
};
/** a tube along points (closed: a loop), its radius r(i) at each, m sides; shift: a closed loop's last ring joined that many sides round (a twist that closes) */
const tube = (/** @type {V3[]} */ pts, /** @type {number | ((i: number) => number)} */ r, /** @type {number} */ m = 6, /** @type {boolean} */ closed = false, /** @type {number} */ shift = 0) => {
  const n = pts.length, R = typeof r === 'number' ? () => r : r, tan = pts.map((p, i) => unit(sub(pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)])));
  // frames carried along (parallel transport); a loop's turn left at the end spread along it
  let nrm = unit(cross(tan[0], Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); const N = [nrm];
  for (let i = 1; i < n; ++i) { const t = tan[i]; nrm = unit(sub(nrm, mul(t, dot(nrm, t)))); N.push(nrm); }
  if (closed && !shift) { const t = tan[0], e = unit(sub(N[n - 1], mul(t, dot(N[n - 1], t)))), b0 = cross(t, N[0]), ang = Math.atan2(dot(e, b0), dot(e, N[0]));
    for (let i = 0; i < n; ++i) { const a = -ang * i / n, b = cross(tan[i], N[i]); N[i] = add3(mul(N[i], Math.cos(a)), mul(b, Math.sin(a))); } }
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
  pts.forEach((p, i) => { const b = cross(tan[i], N[i]), rr = R(i); for (let k = 0; k < m; ++k) { const a = k * TAU / m; v.push(add3(p, add3(mul(N[i], Math.cos(a) * rr), mul(b, Math.sin(a) * rr)))); } });
  for (let i = 0; i < (closed ? n : n - 1); ++i) { const i2 = (i + 1) % n, sh = i2 === 0 ? shift : 0; for (let k = 0; k < m; ++k) { const k2 = (k + 1) % m; f.push([i * m + k, i * m + k2, i2 * m + (k2 + sh) % m, i2 * m + (k + sh) % m]); } }
  if (!closed) { const a = [], b = []; for (let k = 0; k < m; ++k) { a.push(m - 1 - k); b.push((n - 1) * m + k); } f.push(...capOf(a), ...capOf(b)); }
  return orient(mesh(v, f));
};
// an outline's triangles (ear clipping; the outline simple, anticlockwise)
const ears = (/** @type {number[][]} */ p) => {
  const idx = p.map((_, i) => i), out = /** @type {number[][]} */ ([]);
  const area2 = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number[]} */ c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (/** @type {number[]} */ q, /** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number[]} */ c) => area2(a, b, q) >= -1e-12 && area2(b, c, q) >= -1e-12 && area2(c, a, q) >= -1e-12;
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; ++i) {
      const ia = idx[(i - 1 + idx.length) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = p[ia], b = p[ib], c = p[ic];
      if (area2(a, b, c) <= 1e-12) continue;
      if (idx.some(j => j !== ia && j !== ib && j !== ic && inside(p[j], a, b, c))) continue;
      out.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) { idx.splice(0, 1); } // (a pinch: drop a corner)
  }
  if (idx.length === 3) out.push(idx.slice());
  return out;
};
const area = (/** @type {number[][]} */ p) => { let s = 0; for (let i = 0; i < p.length; ++i) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** an outline [[x, y]] made d deep (along Z, its middle at 0): its faces, its sides */
const extrude = (/** @type {number[][]} */ p0, /** @type {number} */ d) => {
  const p = area(p0) < 0 ? p0.slice().reverse() : p0, n = p.length, v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
  for (const q of p) v.push([q[0], q[1], d / 2]); for (const q of p) v.push([q[0], q[1], -d / 2]);
  for (const t of ears(p)) { f.push([t[0], t[1], t[2]]); f.push([n + t[2], n + t[1], n + t[0]]); }
  for (let i = 0; i < n; ++i) { const j = (i + 1) % n; f.push([n + i, n + j, j, i]); }
  return orient(mesh(v, f));
};
const circle = (/** @type {number} */ r, /** @type {number} */ n, /** @type {number} */ a0 = 0, /** @type {number} */ cx = 0, /** @type {number} */ cy = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(a0 + i * TAU / n), cy + r * Math.sin(a0 + i * TAU / n)]);
const arc = (/** @type {number} */ r, /** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ n, /** @type {number} */ cx = 0, /** @type {number} */ cy = 0) => Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a + (b - a) * i / n), cy + r * Math.sin(a + (b - a) * i / n)]);
/** a surface over a grid closed at two poles: f(u, v) for u round (0..1) and v down (0 the top pole .. 1 the bottom) */
const poles = (/** @type {number} */ nu, /** @type {number} */ nv, /** @type {(u: number, v: number) => V3} */ fn) => {
  const v = /** @type {V3[]} */ ([fn(0, 0)]), f = /** @type {number[][]} */ ([]);
  for (let k = 1; k < nv; ++k) for (let i = 0; i < nu; ++i) v.push(fn(i / nu, k / nv));
  v.push(fn(0, 1)); const last = v.length - 1, at = (/** @type {number} */ k, /** @type {number} */ i) => 1 + (k - 1) * nu + (i % nu);
  for (let i = 0; i < nu; ++i) f.push([0, at(1, i + 1), at(1, i)]);
  for (let k = 1; k + 1 < nv; ++k) for (let i = 0; i < nu; ++i) f.push([at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)]);
  for (let i = 0; i < nu; ++i) f.push([at(nv - 1, i), at(nv - 1, i + 1), last]);
  return orient(mesh(v, f));
};
/** a surface over a grid closed both ways round (a torus's): f(u, v), each 0..1 */
const loops = (/** @type {number} */ nu, /** @type {number} */ nv, /** @type {(u: number, v: number) => V3} */ fn) => {
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
  for (let i = 0; i < nu; ++i) for (let k = 0; k < nv; ++k) v.push(fn(i / nu, k / nv));
  for (let i = 0; i < nu; ++i) for (let k = 0; k < nv; ++k) { const i2 = (i + 1) % nu, k2 = (k + 1) % nv; f.push([i * nv + k, i * nv + k2, i2 * nv + k2, i2 * nv + k]); }
  return orient(mesh(v, f));
};
const torus = (/** @type {number} */ R, /** @type {number} */ r, /** @type {number} */ nu = 16, /** @type {number} */ nv = 8) => loops(nu, nv, (u, v) => { const a = u * TAU, b = v * TAU, q = R + r * Math.cos(b); return [q * Math.cos(a), r * Math.sin(b), q * Math.sin(a)]; });
/** a closed block over a height map: n x n cells, h(x, z) for x, z in -1..1 */
const terrain = (/** @type {number} */ n, /** @type {(x: number, z: number) => number} */ h, /** @type {number} */ base = -0.3) => {
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]), at = (/** @type {number} */ i, /** @type {number} */ k) => i * (n + 1) + k;
  for (let i = 0; i <= n; ++i) for (let k = 0; k <= n; ++k) { const x = -1 + 2 * i / n, z = -1 + 2 * k / n; v.push([x, Math.max(base + 0.02, h(x, z)), z]); }
  for (let i = 0; i < n; ++i) for (let k = 0; k < n; ++k) f.push([at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]);
  // the skirt: the rim's corners, each again at the base; the bottom one face a side of the rim in pieces
  const rim = /** @type {number[]} */ ([]); for (let k = 0; k < n; ++k) rim.push(at(0, k)); for (let i = 0; i < n; ++i) rim.push(at(i, n)); for (let k = n; k > 0; --k) rim.push(at(n, k)); for (let i = n; i > 0; --i) rim.push(at(i, 0));
  const b0 = v.length; for (const i of rim) v.push([v[i][0], base, v[i][2]]);
  for (let j = 0; j < rim.length; ++j) { const j2 = (j + 1) % rim.length; f.push([rim[j], b0 + j, b0 + j2, rim[j2]]); }
  const bottom = rim.map((_, j) => b0 + j).reverse(); const m = mesh(v, f);
  // (the bottom: a fan of pieces from a corner in the middle)
  const c = v.length; v.push([0, base, 0]); for (let j = 0; j < bottom.length; ++j) f.push([c, bottom[j], bottom[(j + 1) % bottom.length]]);
  return orient(m);
};
// ======================================================================= convex hulls
/** the hull of points: its faces merged where they lie in one plane, anticlockwise seen from outside */
const hull = (/** @type {V3[]} */ pts0) => {
  const pts = /** @type {V3[]} */ ([]);
  for (const p of pts0) if (!pts.some(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-9)) pts.push(p);
  const S = Math.max(1e-9, ...pts.map(p => len(p))), eps = 1e-9 * S;
  // a tetrahedron to begin: the furthest apart
  let a = 0; for (let i = 1; i < pts.length; ++i) if (pts[i][0] < pts[a][0]) a = i;
  let b = a; for (let i = 0; i < pts.length; ++i) if (len(sub(pts[i], pts[a])) > len(sub(pts[b], pts[a]))) b = i;
  const ab = sub(pts[b], pts[a]); let c = a, best = -1; for (let i = 0; i < pts.length; ++i) { const d = len(cross(ab, sub(pts[i], pts[a]))); if (d > best) { best = d; c = i; } }
  const nrm0 = cross(ab, sub(pts[c], pts[a])); let d0 = a; best = -1; for (let i = 0; i < pts.length; ++i) { const d = Math.abs(dot(nrm0, sub(pts[i], pts[a]))); if (d > best) { best = d; d0 = i; } }
  const mid = mul(add3(add3(pts[a], pts[b]), add3(pts[c], pts[d0])), 0.25);
  /** @type {{ v: number[], n: V3, k: number }[]} */ let F = [];
  const face = (/** @type {number} */ i, /** @type {number} */ j, /** @type {number} */ k) => { let n = cross(sub(pts[j], pts[i]), sub(pts[k], pts[i])); const v = [i, j, k]; if (dot(n, sub(pts[i], mid)) < 0) { v.reverse(); n = mul(n, -1); } n = unit(n); return { v, n, k: dot(n, pts[v[0]]) }; };
  F = [face(a, b, c), face(a, b, d0), face(a, c, d0), face(b, c, d0)];
  for (let p = 0; p < pts.length; ++p) {
    if (p === a || p === b || p === c || p === d0) continue;
    const vis = F.filter(q => dot(q.n, pts[p]) - q.k > eps); if (!vis.length) continue;
    const edges = new Map(); for (const q of vis) for (let e = 0; e < 3; ++e) edges.set(q.v[e] + ':' + q.v[(e + 1) % 3], [q.v[e], q.v[(e + 1) % 3]]);
    F = F.filter(q => !vis.includes(q));
    for (const [key, e] of edges) { const [i, j] = key.split(':'); if (edges.has(j + ':' + i)) continue; const nf = { v: [e[0], e[1], p], n: /** @type {V3} */ ([0, 0, 0]), k: 0 }; nf.n = unit(cross(sub(pts[e[1]], pts[e[0]]), sub(pts[p], pts[e[0]]))); nf.k = dot(nf.n, pts[e[0]]); F.push(nf); }
  }
  // the triangles of a plane as one face, its corners round it
  const groups = /** @type {{ n: V3, k: number, vs: Set<number> }[]} */ ([]);
  for (const q of F) { let g = groups.find(g2 => dot(g2.n, q.n) > 1 - 1e-7 && Math.abs(g2.k - q.k) < 1e-6 * S); if (!g) { g = { n: q.n, k: q.k, vs: new Set() }; groups.push(g); } q.v.forEach(i => /** @type {any} */ (g).vs.add(i)); }
  const used = new Map(), v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
  for (const g of groups) {
    const vs = [...g.vs], c0 = mul(vs.reduce((s, i) => add3(s, pts[i]), [0, 0, 0]), 1 / vs.length), u = unit(sub(pts[vs[0]], c0)), w = cross(g.n, u);
    vs.sort((i, j) => Math.atan2(dot(sub(pts[i], c0), w), dot(sub(pts[i], c0), u)) - Math.atan2(dot(sub(pts[j], c0), w), dot(sub(pts[j], c0), u)));
    // (a corner on a straight edge of the face left out)
    const ring = vs.filter((i, k) => { const pa = pts[vs[(k - 1 + vs.length) % vs.length]], pb = pts[vs[(k + 1) % vs.length]]; return len(cross(sub(pts[i], pa), sub(pb, pa))) > 1e-9 * S * S; });
    f.push(ring.map(i => { if (!used.has(i)) { used.set(i, v.length); v.push(pts[i]); } return used.get(i); }));
  }
  return orient(splitBig(mesh(v, f)));
};
/** faces of more than eight corners cut into pieces of at most eight (the chip's most) */
const splitBig = (/** @type {Mesh} */ m) => mesh(m.v, m.f.flatMap(f => f.length > 8 ? capOf(f) : [f]));
/** the dual of a convex solid: a corner a face (its plane's pole), a face a corner */
const dual = (/** @type {Mesh} */ m) => hull(m.f.map(f => { const c = mul(f.reduce((s, i) => add3(s, m.v[i]), [0, 0, 0]), 1 / f.length), n = faceN(m, f), d = dot(n, c); return mul(n, 1 / d); }));
const faceN = (/** @type {Mesh} */ m, /** @type {number[]} */ f) => { let n = [0, 0, 0]; for (let i = 0; i < f.length; ++i) { const a = m.v[f[i]], b = m.v[f[(i + 1) % f.length]]; n = add3(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]); } return unit(n); };
/** a pyramid raised on each face: its point k times the face's distance out (under 1: a dent) */
const kis = (/** @type {Mesh} */ m, /** @type {number} */ k) => {
  const v = m.v.slice(), f = /** @type {number[][]} */ ([]);
  for (const q of m.f) { const c = mul(q.reduce((s, i) => add3(s, m.v[i]), [0, 0, 0]), 1 / q.length), n = faceN(m, q), at = v.length; v.push(add3(c, mul(n, dot(n, c) * (k - 1)))); for (let i = 0; i < q.length; ++i) f.push([q[i], q[(i + 1) % q.length], at]); }
  return mesh(v, f);
};
/** a solid's edges as rods */
const frame = (/** @type {Mesh} */ m, /** @type {number} */ r, /** @type {number} */ sides = 4) => { const seen = new Set(), parts = /** @type {Mesh[]} */ ([]); for (const f of m.f) for (let i = 0; i < f.length; ++i) { const a = f[i], b = f[(i + 1) % f.length], key = Math.min(a, b) + ':' + Math.max(a, b); if (seen.has(key)) continue; seen.add(key); parts.push(rod(m.v[a], m.v[b], r, r, sides)); } return join(parts); };
// ---- point sets
const perms3 = (/** @type {V3} */ p, /** @type {boolean} */ even) => even ? [[p[0], p[1], p[2]], [p[1], p[2], p[0]], [p[2], p[0], p[1]]] : [[p[0], p[1], p[2]], [p[1], p[2], p[0]], [p[2], p[0], p[1]], [p[1], p[0], p[2]], [p[0], p[2], p[1]], [p[2], p[1], p[0]]];
const oddPerms = (/** @type {V3} */ p) => [[p[1], p[0], p[2]], [p[0], p[2], p[1]], [p[2], p[1], p[0]]];
const signs = (/** @type {V3} */ p) => { const out = []; for (let s = 0; s < 8; ++s) out.push([p[0] * (s & 1 ? -1 : 1), p[1] * (s & 2 ? -1 : 1), p[2] * (s & 4 ? -1 : 1)]); return out; };
const minus = (/** @type {number[]} */ s, /** @type {V3} */ p) => [0, 1, 2].filter(i => s[i] < 0 && p[i] !== 0).length;
const all = (/** @type {V3[]} */ list, /** @type {boolean} */ even = false) => list.flatMap(p => signs(p).flatMap(q => perms3(q, even)));
const SOLIDS = /** @type {Record<string, () => V3[]>} */ ({
  TETRAHEDRON: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  CUBE: () => signs([1, 1, 1]),
  OCTAHEDRON: () => all([[1, 0, 0]]),
  DODECAHEDRON: () => signs([1, 1, 1]).concat(all([[0, 1 / PHI, PHI]], true)),
  ICOSAHEDRON: () => all([[0, 1, PHI]], true),
  'TRUNCATED TETRAHEDRON': () => perms3([3, 1, 1], false).flatMap(p => signs(p).filter(q => [0, 1, 2].filter(i => q[i] < 0).length % 2 === 0)),
  CUBOCTAHEDRON: () => all([[1, 1, 0]]),
  'TRUNCATED CUBE': () => all([[R2 - 1, 1, 1]]),
  'TRUNCATED OCTAHEDRON': () => all([[0, 1, 2]]),
  RHOMBICUBOCTAHEDRON: () => all([[1, 1, 1 + R2]]),
  'TRUNCATED CUBOCTAHEDRON': () => all([[1, 1 + R2, 1 + 2 * R2]]),
  'SNUB CUBE': () => { const t = 1.8392867552141612, out = /** @type {V3[]} */ ([]); for (const q of signs([1, 1 / t, t])) { const plus = 3 - [0, 1, 2].filter(i => q[i] < 0).length; out.push(...(plus % 2 === 0 ? perms3(q, true) : oddPerms(q))); } return out; },
  ICOSIDODECAHEDRON: () => all([[0, 0, PHI], [0.5, PHI / 2, PHI * PHI / 2]], true),
  'TRUNCATED DODECAHEDRON': () => all([[0, 1 / PHI, 2 + PHI], [1 / PHI, PHI, 2 * PHI], [PHI, 2, PHI + 1]], true),
  'TRUNCATED ICOSAHEDRON': () => all([[0, 1, 3 * PHI], [1, 2 + PHI, 2 * PHI], [PHI, 2, 2 * PHI + 1]], true),
  RHOMBICOSIDODECAHEDRON: () => all([[1, 1, PHI * PHI * PHI], [PHI * PHI, PHI, 2 * PHI], [2 + PHI, 0, PHI * PHI]], true),
  'TRUNCATED ICOSIDODECAHEDRON': () => all([[1 / PHI, 1 / PHI, 3 + PHI], [2 / PHI, PHI, 1 + 2 * PHI], [1 / PHI, PHI * PHI, 3 * PHI - 1], [2 * PHI - 1, 2, 2 + PHI], [PHI, 3, 2 * PHI]], true),
  'SNUB DODECAHEDRON': () => {
    let x = 1.7; for (let i = 0; i < 60; ++i) x -= (x * x * x - 2 * x - PHI) / (3 * x * x - 2); // (x^3 - 2x = phi)
    const al = x - 1 / x, be = x * PHI + PHI * PHI + PHI / x, P = PHI;
    const base = [[2 * al, 2, 2 * be], [al + be / P + P, -al * P + be + 1 / P, al / P + be * P - 1], [-al / P + be * P + 1, -al + be / P - P, al * P + be - 1 / P], [-al / P + be * P - 1, al - be / P - P, al * P + be + 1 / P], [al + be / P - P, al * P - be + 1 / P, al / P + be * P + 1]];
    return base.flatMap(p => [0, 3, 5, 6].map(s => /** @type {V3} */ ([p[0] * (s & 1 ? 1 : -1), p[1] * (s & 2 ? 1 : -1), p[2] * (s & 4 ? 1 : -1)])).flatMap(q => perms3(q, true))); // (the signs changed an even number of times to plus)
  },
});
const CATALAN = /** @type {Record<string, string>} */ ({ 'TRIAKIS TETRAHEDRON': 'TRUNCATED TETRAHEDRON', 'RHOMBIC DODECAHEDRON': 'CUBOCTAHEDRON', 'TRIAKIS OCTAHEDRON': 'TRUNCATED CUBE', 'TETRAKIS HEXAHEDRON': 'TRUNCATED OCTAHEDRON',
  'DELTOIDAL ICOSITETRAHEDRON': 'RHOMBICUBOCTAHEDRON', 'DISDYAKIS DODECAHEDRON': 'TRUNCATED CUBOCTAHEDRON', 'PENTAGONAL ICOSITETRAHEDRON': 'SNUB CUBE', 'RHOMBIC TRIACONTAHEDRON': 'ICOSIDODECAHEDRON',
  'TRIAKIS ICOSAHEDRON': 'TRUNCATED DODECAHEDRON', 'PENTAKIS DODECAHEDRON': 'TRUNCATED ICOSAHEDRON', 'DELTOIDAL HEXECONTAHEDRON': 'RHOMBICOSIDODECAHEDRON', 'DISDYAKIS TRIACONTAHEDRON': 'TRUNCATED ICOSIDODECAHEDRON', 'PENTAGONAL HEXECONTAHEDRON': 'SNUB DODECAHEDRON' });
const solid = (/** @type {string} */ name) => hull(SOLIDS[name]());
const ring = (/** @type {number} */ n, /** @type {number} */ r, /** @type {number} */ y, /** @type {number} */ a0 = 0) => Array.from({ length: n }, (_, i) => /** @type {V3} */ ([r * Math.cos(a0 + i * TAU / n), y, r * Math.sin(a0 + i * TAU / n)]));
const prism = (/** @type {number} */ n) => { const s = 2 * Math.sin(Math.PI / n); return hull(ring(n, 1, s / 2).concat(ring(n, 1, -s / 2))); };
const antiprism = (/** @type {number} */ n) => { const s = 2 * Math.sin(Math.PI / n), d = 2 * Math.sin(Math.PI / (2 * n)), h = Math.sqrt(Math.max(0.01, s * s - d * d)); return hull(ring(n, 1, h / 2).concat(ring(n, 1, -h / 2, Math.PI / n))); };
const pyramid = (/** @type {number} */ n, /** @type {number} */ h = 1.2) => hull(ring(n, 1, -h / 2).concat([[0, h / 2, 0]]));
const bipyramid = (/** @type {number} */ n, /** @type {number} */ h = 1) => hull(ring(n, 1, 0).concat([[0, h, 0], [0, -h, 0]]));
const cupola = (/** @type {number} */ n) => { const rt = 1 / (2 * Math.sin(Math.PI / n)), rb = 1 / (2 * Math.sin(Math.PI / (2 * n))), at = rt * Math.cos(Math.PI / n), ab = rb * Math.cos(Math.PI / (2 * n)), h = Math.sqrt(Math.max(0.05, 1 - (ab - at) * (ab - at)));
  return hull(ring(n, rt, h / 2, -Math.PI / (2 * n) * 0).concat(ring(2 * n, rb, -h / 2, -Math.PI / (2 * n)))); };
const geodesic = (/** @type {number} */ k) => { const ico = solid('ICOSAHEDRON'), pts = /** @type {V3[]} */ ([]);
  for (const f of ico.f) { const [a, b, c] = f.map(i => ico.v[i]); for (let i = 0; i <= k; ++i) for (let j = 0; j <= k - i; ++j) pts.push(unit(add3(add3(mul(a, (k - i - j) / k), mul(b, i / k)), mul(c, j / k)))); }
  return hull(pts); };
// ======================================================================= the makers of things (parts of the above)
// (y up; things stand on y = 0 or about it; the fit at the end puts any of them in the ball)
const leg = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ h, /** @type {number} */ t = 0.08) => box(x, h / 2, z, t, h, t);
const wheel = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ r, /** @type {number} */ w = 0.2) => move(rotX(cyl(r, w, 10), 90), x, y, z);
const wheels4 = (/** @type {number} */ l, /** @type {number} */ wd, /** @type {number} */ r) => [wheel(-l, r, wd, r), wheel(l, r, wd, r), wheel(-l, r, -wd, r), wheel(l, r, -wd, r)];
const roof = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ d) => move(extrude([[-w / 2, 0], [w / 2, 0], [0, h]], d), x, y, z);
const star = (/** @type {number} */ n, /** @type {number} */ r0, /** @type {number} */ r1) => Array.from({ length: 2 * n }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r1 : r0; return [r * Math.cos(a), r * Math.sin(a)]; });
const heart = () => Array.from({ length: 32 }, (_, i) => { const t = i * TAU / 32; return [16 * Math.pow(Math.sin(t), 3) / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]; });
const gear = (/** @type {number} */ n, /** @type {number} */ r0, /** @type {number} */ r1) => { const p = []; for (let i = 0; i < n; ++i) { const a = i * TAU / n, w = TAU / n / 4; p.push([r0 * Math.cos(a - w * 1.4), r0 * Math.sin(a - w * 1.4)], [r1 * Math.cos(a - w * 0.6), r1 * Math.sin(a - w * 0.6)], [r1 * Math.cos(a + w * 0.6), r1 * Math.sin(a + w * 0.6)], [r0 * Math.cos(a + w * 1.4), r0 * Math.sin(a + w * 1.4)]); } return p; };
// a twisted prism: a polygon of n corners raised through steps, turned as it goes
const twisted = (/** @type {number} */ n, /** @type {number} */ deg, /** @type {number} */ steps = 8, /** @type {(t: number) => number} */ rad = () => 1) => {
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
  for (let s = 0; s <= steps; ++s) { const t = s / steps, a0 = deg * Math.PI / 180 * t; for (let i = 0; i < n; ++i) { const a = a0 + i * TAU / n, r = rad(t); v.push([r * Math.cos(a), t * 2 - 1, r * Math.sin(a)]); } }
  for (let s = 0; s < steps; ++s) for (let i = 0; i < n; ++i) { const j = (i + 1) % n; f.push([s * n + i, (s + 1) * n + i, (s + 1) * n + j, s * n + j]); }
  f.push(...capOf(Array.from({ length: n }, (_, i) => i)), ...capOf(Array.from({ length: n }, (_, i) => steps * n + n - 1 - i)));
  return orient(mesh(v, f));
};
// an L-system: the rule applied k times, then walked by a turtle: F a branch, [ ] a fork, + - & ^ / \ turns by deg; L a leaf
const lsys = (/** @type {string} */ axiom, /** @type {Record<string, string>} */ rules, /** @type {number} */ k, /** @type {number} */ deg, /** @type {{ r?: number, taper?: number, leaf?: number, sides?: number, step?: number, seed?: number, jitter?: number }} */ o = {}) => {
  let s = axiom; for (let i = 0; i < k; ++i) s = s.split('').map(ch => rules[ch] != null ? rules[ch] : ch).join('');
  const rnd = rng(o.seed || 1), parts = /** @type {Mesh[]} */ ([]), a = deg * Math.PI / 180, step = o.step || 1, taper = o.taper || 0.75;
  /** @type {{ p: V3, H: V3, L: V3, U: V3, r: number }} */ let T = { p: [0, 0, 0], H: [0, 1, 0], L: [-1, 0, 0], U: [0, 0, 1], r: o.r || 0.12 };
  const stack = /** @type {typeof T[]} */ ([]);
  const turn = (/** @type {V3} */ ax, /** @type {number} */ th) => { const r = (/** @type {V3} */ v) => { const c = Math.cos(th), sn = Math.sin(th); return add3(add3(mul(v, c), mul(cross(ax, v), sn)), mul(ax, dot(ax, v) * (1 - c))); }; T.H = unit(r(T.H)); T.L = unit(r(T.L)); T.U = unit(r(T.U)); };
  for (const ch of s) {
    const j = 1 + (o.jitter || 0) * (rnd() - 0.5);
    if (ch === 'F') { const q = add3(T.p, mul(T.H, step)); parts.push(rod(T.p, q, T.r, T.r * 0.9, o.sides || 4)); T.p = q; T.r *= 0.92; }
    else if (ch === '+') turn(T.U, a * j); else if (ch === '-') turn(T.U, -a * j); else if (ch === '&') turn(T.L, a * j); else if (ch === '^') turn(T.L, -a * j); else if (ch === '/') turn(T.H, a * j); else if (ch === '\\') turn(T.H, -a * j);
    else if (ch === '[') { stack.push({ p: T.p, H: T.H, L: T.L, U: T.U, r: T.r }); T.r *= taper; }
    else if (ch === ']') { const t = stack.pop(); if (t) T = t; }
    else if (ch === 'L' && o.leaf) { const c = add3(T.p, mul(T.H, o.leaf * 0.6)); parts.push(move(scale(hull(SOLIDS.OCTAHEDRON()), o.leaf * 0.8, o.leaf * 0.5, o.leaf * 0.8), c[0], c[1], c[2])); }
  }
  return join(parts);
};
// a four-legged creature: body, head, legs, tail, ears (o: its proportions)
const beast = (/** @type {{ bl?: number, bh?: number, leg?: number, neck?: number, head?: number, snout?: number, tail?: number, ears?: string, trunk?: number, fat?: number }} */ o) => {
  const bl = o.bl || 1, bh = o.bh || 0.45, lg = o.leg || 0.5, hd = o.head || 0.3, fat = o.fat || 1, y = lg + bh / 2, parts = [blob(0, y, 0, bl / 2, bh / 2 * fat, bh / 2 * fat, 10)];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push(rod([x * bl * 0.32, y, z * bh * 0.3], [x * bl * 0.34, 0, z * bh * 0.3], 0.06 * fat + 0.02, 0.05 * fat + 0.02, 5));
  const nk = o.neck || 0, hx = bl / 2 + hd * 0.4 + nk * 0.3, hy = y + bh * 0.3 + nk;
  if (nk) parts.push(rod([bl * 0.4, y, 0], [hx, hy, 0], 0.08, 0.06, 5));
  parts.push(blob(hx, hy, 0, hd * 0.6, hd / 2, hd / 2, 8));
  if (o.snout) parts.push(blob(hx + hd * 0.5, hy - hd * 0.1, 0, o.snout, o.snout * 0.7, o.snout * 0.7, 6));
  if (o.trunk) parts.push(tube(Array.from({ length: 7 }, (_, i) => /** @type {V3} */ ([hx + hd * 0.5 + i * 0.05, hy - i * (o.trunk || 0) / 6, 0])), i => 0.07 - i * 0.006, 5));
  if (o.tail) parts.push(rod([-bl / 2, y + bh * 0.1, 0], [-bl / 2 - (o.tail || 0), y + bh * 0.4, 0], 0.04, 0.02, 4));
  if (o.ears === 'POINT') for (const z of [-1, 1]) parts.push(move(cone(0.07, 0.16, 4), hx - 0.02, hy + hd * 0.45, z * hd * 0.22));
  if (o.ears === 'ROUND') for (const z of [-1, 1]) parts.push(blob(hx - 0.02, hy + hd * 0.4, z * hd * 0.3, 0.08, 0.08, 0.04, 6));
  if (o.ears === 'LONG') for (const z of [-1, 1]) parts.push(blob(hx - 0.04, hy + hd * 0.7, z * hd * 0.15, 0.05, 0.22, 0.04, 6));
  if (o.ears === 'FLAP') for (const z of [-1, 1]) parts.push(blob(hx - 0.1, hy, z * hd * 0.55, 0.16, 0.2, 0.03, 6));
  return join(parts);
};
// a curve of n points t -> point, t 0..1
const curve = (/** @type {number} */ n, /** @type {(t: number) => V3} */ fn, /** @type {boolean} */ closed = false) => Array.from({ length: n }, (_, i) => fn(closed ? i / n : i / (n - 1)));
const knot = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ n = 96, /** @type {number} */ r = 0.18, /** @type {number} */ m = 6) => tube(curve(n, t => { const a = t * TAU, rr = 1 + 0.45 * Math.cos(q * a); return [rr * Math.cos(p * a), 0.45 * Math.sin(q * a), rr * Math.sin(p * a)]; }, true), r, m, true);
const sgnpow = (/** @type {number} */ x, /** @type {number} */ e) => Math.sign(x) * Math.pow(Math.abs(x), e);
const superq = (/** @type {number} */ e1, /** @type {number} */ e2) => poles(20, 12, (u, v) => { const a = u * TAU, b = Math.PI / 2 - v * Math.PI, cb = Math.cos(b); return [sgnpow(cb, e1) * sgnpow(Math.cos(a), e2), sgnpow(Math.sin(b), e1), sgnpow(cb, e1) * sgnpow(Math.sin(a), e2)]; });
const supertorus = (/** @type {number} */ e1, /** @type {number} */ e2) => loops(20, 10, (u, v) => { const a = u * TAU, b = v * TAU, q = 1 + 0.45 * sgnpow(Math.cos(b), e1); return [q * sgnpow(Math.cos(a), e2), 0.45 * sgnpow(Math.sin(b), e1), q * sgnpow(Math.sin(a), e2)]; });
const harmonic = (/** @type {number[]} */ m) => poles(24, 14, (u, v) => { const ph = u * TAU, th = v * Math.PI;
  const r = Math.pow(Math.abs(Math.sin(m[0] * th)), m[1]) + Math.pow(Math.abs(Math.cos(m[2] * th)), m[3]) + Math.pow(Math.abs(Math.sin(m[4] * ph)), m[5]) + Math.pow(Math.abs(Math.cos(m[6] * ph)), m[7]);
  const rr = 0.4 + r * 0.25; return [rr * Math.sin(th) * Math.cos(ph), rr * Math.cos(th), rr * Math.sin(th) * Math.sin(ph)]; });
const lumpy = (/** @type {number} */ seed, /** @type {number} */ amt, /** @type {number} */ nu = 16, /** @type {number} */ nv = 10, /** @type {V3} */ sz = [1, 1, 1]) => { const R = rng(seed), w = Array.from({ length: 6 }, () => [R() * 3 + 1, R() * TAU, R() * 3 + 1, R() * TAU, R()]);
  return poles(nu, nv, (u, v) => { const ph = u * TAU, th = v * Math.PI; let r = 1; for (const q of w) r += amt * q[4] * Math.sin(q[0] * ph + q[1]) * Math.sin(q[2] * th + q[3]) / 3; return [sz[0] * r * Math.sin(th) * Math.cos(ph), sz[1] * r * Math.cos(th), sz[2] * r * Math.sin(th) * Math.sin(ph)]; }); };
const noise2 = (/** @type {number} */ seed) => { const R = rng(seed), w = Array.from({ length: 7 }, (_, i) => [(R() - 0.5) * (2 + i * 1.5), (R() - 0.5) * (2 + i * 1.5), R() * TAU, 1 / (1 + i)]); return (/** @type {number} */ x, /** @type {number} */ z) => w.reduce((s, q) => s + q[3] * Math.sin(q[0] * x * 3 + q[1] * z * 3 + q[2]), 0) * 0.15; };
const crystal = (/** @type {number} */ r, /** @type {number} */ h, /** @type {number} */ n = 6) => hull(ring(n, r, h / 2).concat(ring(n, r, -h / 2), [[0, h / 2 + r * 1.2, 0], [0, -h / 2 - r * 0.6, 0]]));
const tilt = (/** @type {Mesh} */ m, /** @type {number} */ ax, /** @type {number} */ az) => rotZ(rotX(m, ax), az);
// ======================================================================= the items
/** @typedef {{ id: string, folder: string, name: string, tags: string, make?: () => Mesh, as?: { kind: string, n?: number, text?: string } }} LibItem */
const ITEMS = /** @type {LibItem[]} */ ([]);
let folderNow = '';
const F = (/** @type {string} */ f) => { folderNow = f; };
const I = (/** @type {string} */ name, /** @type {(() => Mesh) | { kind: string, n?: number, text?: string }} */ make, /** @type {string} */ tags = '') => ITEMS.push(Object.assign({ id: folderNow + '/' + name, folder: folderNow, name, tags }, typeof make === 'function' ? { make } : { as: make }));
// ---- PRIMITIVES (SOLID's own kinds first: their sides set on the shape)
F('PRIMITIVES');
I('CUBE', { kind: 'CUBE' }, 'box block'); I('BALL', { kind: 'BALL', n: 12 }, 'sphere globe'); I('BALL LOW', { kind: 'BALL', n: 6 }, 'sphere'); I('BALL SMOOTH', { kind: 'BALL', n: 20 }, 'sphere');
I('TUBE', { kind: 'TUBE', n: 12 }, 'cylinder'); I('CONE', { kind: 'CONE', n: 12 }); I('RING', { kind: 'RING', n: 12 }, 'torus donut'); I('LATHE', { kind: 'LATHE', n: 12 }, 'turned profile drawn');
I('TEAPOT', { kind: 'TEAPOT', n: 12 }, 'test object kettle');
I('SLAB', () => box(0, 0, 0, 2, 0.4, 1.4), 'box flat'); I('PLANK', () => box(0, 0, 0, 2.4, 0.15, 0.5), 'board'); I('PILLAR', () => box(0, 0, 0, 0.5, 2.4, 0.5), 'post');
I('WEDGE', () => extrude([[-1, -0.5], [1, -0.5], [-1, 0.5]], 1.2), 'ramp slope'); I('HEMISPHERE', () => hemi(1, 14), 'dome half ball');
I('CAPSULE', () => { const p = [[0, 1.2]]; for (let k = 1; k <= 3; ++k) p.push([0.5 * Math.sin(k * Math.PI / 6), 0.7 + 0.5 * Math.cos(k * Math.PI / 6)]); for (let k = 3; k >= 1; --k) p.push([0.5 * Math.sin(k * Math.PI / 6), -0.7 - 0.5 * Math.cos(k * Math.PI / 6)]); p.push([0, -1.2]); return lathe(p, 12); }, 'pill');
I('DISC', () => cyl(1, 0.2, 16), 'coin'); I('FRUSTUM', () => frustum(1, 0.5, 1, 12), 'cone cut'); I('SPINDLE', () => lathe([[0, 1], [0.5, 0], [0, -1]], 12));
I('EGG', () => poles(14, 10, (u, v) => { const a = u * TAU, b = v * Math.PI, r = 0.7 * Math.sin(b) * (1 + 0.15 * Math.cos(b)); return [r * Math.cos(a), Math.cos(b), r * Math.sin(a)]; }), 'oval');
I('PIPE', () => lathe([[0.6, 1], [1, 1], [1, -1], [0.6, -1], [0.6, 1]], 14), 'hollow tube'); I('WASHER', () => lathe([[0.4, 0.12], [1, 0.12], [1, -0.12], [0.4, -0.12], [0.4, 0.12]], 16), 'flat ring');
I('TORUS THIN', () => torus(1, 0.15, 20, 6), 'ring'); I('TORUS FAT', () => torus(1, 0.6, 16, 10), 'ring donut');
I('CROSS BLOCK', () => join([box(0, 0, 0, 2, 0.5, 0.5), box(0, 0, 0, 0.5, 2, 0.5), box(0, 0, 0, 0.5, 0.5, 2)]), 'jack plus');
I('L BLOCK', () => extrude([[0, 0], [2, 0], [2, 0.6], [0.6, 0.6], [0.6, 2], [0, 2]], 0.6), 'angle'); I('T BLOCK', () => extrude([[-1, 2], [-1, 1.4], [-0.3, 1.4], [-0.3, 0], [0.3, 0], [0.3, 1.4], [1, 1.4], [1, 2]], 0.6));
I('U BLOCK', () => extrude([[-1, 0], [1, 0], [1, 2], [0.5, 2], [0.5, 0.5], [-0.5, 0.5], [-0.5, 2], [-1, 2]], 0.6), 'channel');
I('STEP', () => extrude([[0, 0], [2, 0], [2, 0.5], [1, 0.5], [1, 1], [0, 1]], 1)); I('QUARTER PIPE', () => extrude([[0, 0], [1, 0]].concat(arc(1, -Math.PI / 2, -Math.PI, 6, 1, 1).slice(1, -1), [[0, 1]]), 1.6), 'ramp');
I('ROUNDED BOX', () => superq(0.3, 0.3), 'soft cube'); I('PEBBLE', () => lumpy(3, 0.3, 14, 8, [1, 0.5, 0.8]), 'stone');
// ---- POLYHEDRA
F('POLYHEDRA');
for (const n of ['TETRAHEDRON', 'CUBE', 'OCTAHEDRON', 'DODECAHEDRON', 'ICOSAHEDRON']) I(n, () => solid(n), 'platonic regular');
for (const n of Object.keys(SOLIDS).slice(5)) I(n, () => solid(n), 'archimedean semiregular');
for (const n of Object.keys(CATALAN)) I(n, () => dual(solid(CATALAN[n])), 'catalan dual');
for (let n = 3; n <= 12; ++n) I('PRISM ' + n, () => prism(n), 'prism');
for (let n = 3; n <= 12; ++n) I('ANTIPRISM ' + n, () => antiprism(n), 'antiprism');
for (let n = 3; n <= 10; ++n) I('PYRAMID ' + n, () => pyramid(n), 'pyramid');
for (let n = 3; n <= 10; ++n) I('BIPYRAMID ' + n, () => bipyramid(n), 'dipyramid');
for (let n = 3; n <= 10; ++n) I('TRAPEZOHEDRON ' + n, () => dual(antiprism(n)), 'dice kite');
for (const n of [3, 4, 5]) I('CUPOLA ' + n, () => cupola(n), 'johnson');
for (const k of [2, 3, 4]) { I('GEODESIC ' + k, () => geodesic(k), 'sphere dome'); I('GOLDBERG ' + k, () => dual(geodesic(k)), 'football hexagons'); }
I('STELLA OCTANGULA', () => join([solid('TETRAHEDRON'), scale(solid('TETRAHEDRON'), -1)]), 'stellated octahedron compound star');
I('SMALL STELLATED DODECAHEDRON', () => kis(solid('DODECAHEDRON'), Math.sqrt(5)), 'star kepler'); I('GREAT STELLATED DODECAHEDRON', () => kis(solid('ICOSAHEDRON'), 3), 'star kepler');
I('STELLATED CUBE', () => kis(solid('CUBE'), 2), 'star spikes'); I('STELLATED ICOSAHEDRON', () => kis(solid('ICOSAHEDRON'), 1.6), 'star spikes'); I('STELLATED RHOMBIC', () => kis(dual(solid('CUBOCTAHEDRON')), 1.5), 'star');
I('DENTED ICOSAHEDRON', () => kis(solid('ICOSAHEDRON'), 0.55), 'excavated'); I('DENTED DODECAHEDRON', () => kis(solid('DODECAHEDRON'), 0.6), 'excavated');
I('CUBE AND OCTAHEDRON', () => join([solid('CUBE'), scale(solid('OCTAHEDRON'), 1.5)]), 'compound'); I('THREE CUBES', () => join([solid('CUBE'), rotX(solid('CUBE'), 45), rotY(rotZ(solid('CUBE'), 45), 90)]), 'compound');
I('TWO DODECAHEDRA', () => join([solid('DODECAHEDRON'), rotY(solid('DODECAHEDRON'), 90)]), 'compound'); I('ICOSAHEDRON AND DODECAHEDRON', () => join([solid('ICOSAHEDRON'), scale(solid('DODECAHEDRON'), 1.05)]), 'compound');
// ---- LETTERS & NUMBERS (SOLID's LETTER: its text can be changed after)
F('LETTERS & NUMBERS');
for (const ch of MO.GLYPHS) I(ch === ' ' ? 'SPACE' : ch, { kind: 'LETTER', text: ch }, /[A-Z]/.test(ch) ? 'letter alphabet' : /\d/.test(ch) ? 'number digit' : 'sign punctuation');
for (const w of ['HELLO', 'OK', 'S88', 'LIVE', 'END', 'NEWS', 'LOVE', 'YES', 'NO', 'WOW', '2000', 'GO']) I(w, { kind: 'LETTER', text: w }, 'word');
// ---- SYMBOLS (outlines made solid)
F('SYMBOLS');
for (let n = 4; n <= 8; ++n) I('STAR ' + n, () => extrude(star(n, 1, 0.45), 0.35), 'star'); I('STAR THIN', () => extrude(star(5, 1, 0.3), 0.3));
I('HEART', () => extrude(heart(), 0.4), 'love'); I('ARROW', () => extrude([[-1, -0.2], [0.3, -0.2], [0.3, -0.55], [1, 0], [0.3, 0.55], [0.3, 0.2], [-1, 0.2]], 0.3), 'pointer');
I('DOUBLE ARROW', () => extrude([[-1, 0], [-0.5, -0.45], [-0.5, -0.18], [0.5, -0.18], [0.5, -0.45], [1, 0], [0.5, 0.45], [0.5, 0.18], [-0.5, 0.18], [-0.5, 0.45]], 0.3));
I('CHEVRON', () => extrude([[-1, -0.6], [-0.6, -0.6], [0.2, 0], [-0.6, 0.6], [-1, 0.6], [-0.2, 0]], 0.3)); I('PLUS', () => extrude([[-0.3, -1], [0.3, -1], [0.3, -0.3], [1, -0.3], [1, 0.3], [0.3, 0.3], [0.3, 1], [-0.3, 1], [-0.3, 0.3], [-1, 0.3], [-1, -0.3], [-0.3, -0.3]], 0.35), 'cross add');
I('CROSS', () => rotZ(extrude([[-0.25, -1], [0.25, -1], [0.25, -0.25], [1, -0.25], [1, 0.25], [0.25, 0.25], [0.25, 1], [-0.25, 1], [-0.25, 0.25], [-1, 0.25], [-1, -0.25], [-0.25, -0.25]], 0.35), 45), 'x times');
I('CHECK', () => extrude([[-1, 0], [-0.7, 0.3], [-0.3, -0.1], [0.7, 0.9], [1, 0.6], [-0.3, -0.7]], 0.3), 'tick yes'); I('MOON', () => extrude(arc(1, Math.PI * 0.35, Math.PI * 1.65, 14).concat(arc(0.8, Math.PI * 1.45, Math.PI * 0.55, 12, 0.35, 0).slice(1, -1)), 0.35), 'crescent night');
I('BOLT', () => extrude([[-0.2, 1], [0.5, 1], [0.1, 0.2], [0.5, 0.2], [-0.4, -1], [-0.1, -0.1], [-0.5, -0.1]], 0.3), 'lightning flash'); I('DROP', () => extrude(arc(0.6, -Math.PI * 1.2, Math.PI * 0.2, 14, 0, -0.3).concat([[0, 1]]), 0.4), 'water rain');
I('SHIELD', () => extrude([[-0.8, 0.8], [0.8, 0.8], [0.8, 0], [0.5, -0.6], [0, -1], [-0.5, -0.6], [-0.8, 0]], 0.3), 'badge'); I('DIAMOND', () => extrude([[0, 1], [0.6, 0], [0, -1], [-0.6, 0]], 0.3), 'rhombus card');
I('SPADE', () => join([extrude(heart().map(p => [p[0], -p[1]]), 0.35), move(extrude([[-0.15, 0], [0.15, 0], [0.35, -0.6], [-0.35, -0.6]], 0.3), 0, -0.6, 0)]), 'card suit');
I('CLUB', () => join([move(rotX(cyl(0.4, 0.35, 12), 90), 0, 0.4, 0), move(rotX(cyl(0.4, 0.35, 12), 90), -0.4, -0.1, 0), move(rotX(cyl(0.4, 0.35, 12), 90), 0.4, -0.1, 0), extrude([[-0.12, 0], [0.12, 0], [0.3, -0.9], [-0.3, -0.9]], 0.3)]), 'card suit');
I('NOTE', () => join([move(scale(rotX(cyl(0.3, 0.2, 12), 90), 1.3, 1, 1), -0.3, -0.7, 0), box(0.06, 0.15, 0, 0.1, 1.6, 0.15), move(extrude([[0, 0], [0.5, -0.4], [0.45, -0.6], [0, -0.3]], 0.12), 0.08, 0.95, 0)]), 'music quaver');
I('TWO NOTES', () => join([move(scale(rotX(cyl(0.25, 0.2, 12), 90), 1.3, 1, 1), -0.75, -0.7, 0), move(scale(rotX(cyl(0.25, 0.2, 12), 90), 1.3, 1, 1), 0.55, -0.5, 0), box(-0.45, 0.15, 0, 0.1, 1.6, 0.15), box(0.85, 0.35, 0, 0.1, 1.6, 0.15), rotZ(box(0.2, 1.05, 0, 1.35, 0.2, 0.15), 9)]), 'music');
I('GEAR SIGN', () => extrude(gear(8, 0.75, 1), 0.3), 'cog settings'); I('HEXAGON', () => extrude(circle(1, 6), 0.3)); I('OCTAGON', () => extrude(circle(1, 8, Math.PI / 8), 0.3), 'stop'); I('TRIANGLE', () => extrude(circle(1, 3, Math.PI / 2), 0.3), 'warning');
I('KEYHOLE', () => extrude(arc(0.45, -Math.PI * 0.3, Math.PI * 1.3, 12, 0, 0.3).concat([[-0.3, -0.9], [0.3, -0.9]]), 0.3), 'lock'); I('SPEECH', () => extrude(arc(1, -Math.PI * 0.4, Math.PI * 1.2, 14, 0, 0.2).concat([[-0.6, -0.9]]), 0.3), 'bubble talk');
I('SNOWFLAKE', () => extrude(Array.from({ length: 24 }, (_, i) => { const a = i * TAU / 24, r = [1, 0.35, 0.55, 0.35][i % 4]; return [r * Math.cos(a), r * Math.sin(a)]; }), 0.2), 'winter ice'); I('SUN', () => join([rotX(cyl(0.5, 0.3, 14), 90), ...Array.from({ length: 8 }, (_, i) => rotZ(move(rotZ(cone(0.15, 0.4, 4), -90), 0.85, 0, 0), i * 45))]), 'rays');
I('INFINITY', () => tube(curve(48, t => { const a = t * TAU, d = 1 + Math.sin(a) * Math.sin(a); return [Math.cos(a) / d, 0.1 * Math.sin(2 * a) * 0, Math.sin(a) * Math.cos(a) / d]; }, true), 0.12, 6, true), 'lemniscate loop');
I('PEACE DOVE', () => extrude([[-1, 0], [-0.4, 0.2], [0, 0.8], [0.2, 0.3], [0.6, 0.4], [1, 0.1], [0.5, -0.1], [0, -0.3], [-0.6, -0.2]], 0.25), 'bird');
// ---- NATURE
F('NATURE');
const TREES = /** @type {[string, () => Mesh][]} */ ([
  ['TREE', () => lsys('A', { A: 'F[&+AL][&-AL][^AL]' }, 3, 28, { r: 0.12, leaf: 0.45, step: 0.9, sides: 4 })],
  ['TREE TALL', () => lsys('FFA', { A: 'F[&AL]/////[&AL]///////[&AL]' }, 3, 24, { r: 0.1, leaf: 0.4, step: 0.7, sides: 4 })],
  ['TREE WIDE', () => lsys('A', { A: 'F[&&+AL][&&-AL][&&/AL]' }, 3, 35, { r: 0.15, leaf: 0.5, step: 0.9 })],
  ['TREE BARE', () => lsys('A', { A: 'F[&+A][&-A]F[^/A]' }, 4, 30, { r: 0.1, step: 0.6, sides: 3, jitter: 0.4, seed: 4 })],
  ['SHRUB', () => lsys('A', { A: '[&FLA]/////[&FLA]///////[&FLA]' }, 3, 30, { r: 0.08, leaf: 0.3, step: 0.4 })],
  ['FERN', () => lsys('A', { A: 'F[+AL][-AL]FA' }, 3, 35, { r: 0.04, leaf: 0.12, step: 0.3, sides: 3 })],
  ['SAPLING', () => lsys('FA', { A: 'F[&+L][&-L][^L]' }, 2, 40, { r: 0.05, leaf: 0.25, step: 0.5 })],
  ['WEED', () => lsys('A', { A: 'F[+A]F[-A]+A' }, 3, 25, { r: 0.03, step: 0.25, sides: 3 })],
]);
for (const [n, f] of TREES) I(n, f, 'tree plant branch');
I('PINE', () => join([move(cyl(0.12, 0.6, 6), 0, 0.3, 0), move(cone(0.8, 1, 10), 0, 0.9, 0), move(cone(0.6, 0.8, 10), 0, 1.4, 0), move(cone(0.4, 0.6, 10), 0, 1.85, 0)]), 'tree fir christmas');
I('PALM', () => join([tube(curve(8, t => [0.4 * t * t, t * 2.2, 0]), i => 0.12 - i * 0.008, 6), ...Array.from({ length: 6 }, (_, i) => rotY(move(rotZ(scale(ball(1, 6), 0.7, 0.06, 0.2), -20), 0.9, 2.15, 0), i * 60))]), 'tree tropical');
I('BIRCH', () => join([move(cyl(0.08, 2, 6), 0, 1, 0), blob(0, 2.1, 0, 0.6, 0.8, 0.6, 8)]), 'tree'); I('LOLLIPOP TREE', () => join([move(cyl(0.1, 1.2, 6), 0, 0.6, 0), blob(0, 1.6, 0, 0.6, 0.6, 0.6, 10)]), 'tree round');
I('BUSH', () => join([blob(0, 0.4, 0, 0.5, 0.4, 0.5, 8), blob(0.4, 0.35, 0.1, 0.35, 0.3, 0.35, 8), blob(-0.35, 0.3, -0.1, 0.35, 0.3, 0.35, 8), blob(0, 0.6, 0.2, 0.3, 0.3, 0.3, 8)]), 'hedge');
for (let k = 1; k <= 6; ++k) I('ROCK ' + k, () => lumpy(10 + k, 0.5 + k * 0.08, 12, 8, [1, 0.6 + (k % 3) * 0.15, 0.85]), 'stone boulder');
for (let k = 1; k <= 6; ++k) I('TERRAIN ' + k, () => terrain(14, noise2(20 + k)), 'land hills ground patch');
for (let k = 1; k <= 3; ++k) I('ISLAND ' + k, () => terrain(14, (x, z) => { const d = Math.hypot(x, z); return Math.max(-0.2, 0.55 * (1 - d * d) + noise2(40 + k)(x, z)); }, -0.25), 'land sea');
for (let k = 1; k <= 3; ++k) I('MOUNTAIN ' + k, () => terrain(14, (x, z) => { const d = Math.hypot(x, z); return 1.3 * Math.max(0, 1 - d) + noise2(60 + k)(x, z) * (1 - d * 0.5); }, -0.05), 'peak');
I('VALLEY', () => terrain(14, (x, z) => 0.6 * x * x + noise2(77)(x, z) * 0.6), 'land'); I('CRATER', () => terrain(14, (x, z) => { const d = Math.hypot(x, z); return 0.5 * Math.exp(-(d - 0.6) * (d - 0.6) * 20) - (d < 0.5 ? 0.15 : 0); }, -0.25), 'moon');
I('CRYSTAL', () => crystal(0.3, 1.2), 'gem quartz'); I('CRYSTALS', () => join([crystal(0.25, 1.2), tilt(move(crystal(0.18, 0.8), 0, 0.2, 0), 25, 20), tilt(move(crystal(0.16, 0.7), 0, 0.2, 0), -30, -25), tilt(move(crystal(0.14, 0.6), 0, 0.1, 0), 20, -40)]), 'gem cluster');
I('GEM', () => hull(ring(8, 1, 0.3).concat(ring(8, 0.6, 0.6, Math.PI / 8), [[0, -0.9, 0]])), 'jewel diamond cut'); I('MUSHROOM', () => join([lathe([[0, 0.9], [0.5, 0.85], [0.8, 0.55], [0.85, 0.45], [0, 0.45]], 14), move(cyl(0.18, 0.5, 8), 0, 0.2, 0)]), 'toadstool fungus');
I('CACTUS', () => join([move(cyl(0.25, 2, 8), 0, 1, 0), blob(0, 2, 0, 0.25, 0.25, 0.25, 8), rod([0.2, 0.8, 0], [0.6, 0.8, 0], 0.12, 0.12, 6), move(cyl(0.12, 0.6, 6), 0.6, 1.1, 0), rod([-0.2, 1.1, 0], [-0.55, 1.1, 0], 0.12, 0.12, 6), move(cyl(0.12, 0.5, 6), -0.55, 1.35, 0)]), 'desert');
I('FLOWER', () => join([move(cyl(0.04, 1.2, 5), 0, 0.6, 0), blob(0, 1.25, 0, 0.15, 0.1, 0.15, 8), ...Array.from({ length: 6 }, (_, i) => rotY(blob(0.3, 1.25, 0, 0.22, 0.05, 0.1, 6), i * 60)), move(rotZ(scale(ball(1, 6), 0.25, 0.04, 0.1), 30), 0.15, 0.5, 0)]), 'daisy plant');
I('TULIP', () => join([move(cyl(0.04, 1.1, 5), 0, 0.55, 0), lathe([[0, 1.1], [0.15, 1.45], [0.25, 1.3], [0.2, 1.1], [0, 1.05]], 6)]), 'flower');
I('LEAF', () => extrude(Array.from({ length: 16 }, (_, i) => { const t = i / 16 * TAU; return [Math.cos(t), 0.4 * Math.sin(t) * (1 + 0.3 * Math.cos(t))]; }), 0.08)); I('CLOUD', () => join([blob(0, 0, 0, 0.6, 0.45, 0.45), blob(0.6, -0.1, 0, 0.45, 0.35, 0.4), blob(-0.6, -0.1, 0, 0.45, 0.35, 0.4), blob(0.2, 0.3, 0, 0.4, 0.35, 0.35)]), 'sky weather');
I('SHELL', () => tube(curve(40, t => { const a = t * 4 * Math.PI, r = 0.1 + t * 0.8; return [r * Math.cos(a), t * 0.6, r * Math.sin(a)]; }), i => 0.03 + i * 0.012, 8), 'spiral snail sea'); I('LOG', () => rotZ(cyl(0.35, 2, 10), 90), 'wood timber');
I('STUMP', () => join([lathe([[0, 0.5], [0.45, 0.5], [0.5, 0.1], [0.75, 0], [0, 0]], 10)]), 'tree cut'); I('GRASS', () => join(Array.from({ length: 9 }, (_, i) => tilt(move(cone(0.06, 0.8, 3), (i % 3 - 1) * 0.15, 0.4, (Math.floor(i / 3) - 1) * 0.15), (i % 3 - 1) * 12, (Math.floor(i / 3) - 1) * 12))), 'tuft');
I('PLANET', () => join([ball(0.8, 14), scale(torus(1.3, 0.25, 24, 4), 1, 0.15, 1)].map(m => rotZ(m, 20))), 'saturn rings space'); I('SNOWBALL', () => lumpy(8, 0.15, 14, 9), 'snow'); I('ICEBERG', () => lumpy(5, 0.7, 10, 8, [1, 1.2, 0.9]), 'ice');
I('VOLCANO', () => lathe([[0, 0.55], [0.25, 0.75], [0.35, 0.8], [1.2, -0.2], [1.2, -0.3], [0, -0.3]], 14), 'mountain');
// ---- ARCHITECTURE
F('ARCHITECTURE');
for (const n of [4, 6, 8, 12]) I('STAIRS ' + n, () => join(Array.from({ length: n }, (_, i) => box(0, (i + 0.5) / n, (i / n + 1) / 2 - 0.5, 1, 1 / n, 1 - i / n))), 'steps flight');
I('SPIRAL STAIRS', () => join([move(cyl(0.08, 2.2, 6), 0, 1.1, 0), ...Array.from({ length: 12 }, (_, i) => rotY(box(0.45, 0.1 + i * 0.18, 0, 0.8, 0.06, 0.25), i * 30))]), 'steps');
I('ARCH', () => extrude([[-1, 0], [-0.6, 0], ...arc(0.6, Math.PI, 0, 10, 0, 1).slice(1, -1), [0.6, 0], [1, 0], [1, 1], ...arc(1, 0, Math.PI, 10, 0, 1).slice(1, -1), [-1, 1]], 0.4), 'round doorway');
I('POINTED ARCH', () => extrude([[-1, 0], [-0.6, 0], [-0.6, 1], ...arc(1.2, Math.PI, Math.PI * 0.65, 5, 0.6, 1).slice(1), ...arc(1.2, Math.PI * 0.35, 0, 5, -0.6, 1).slice(0, -1), [0.6, 1], [0.6, 0], [1, 0], [1, 1], ...arc(1.6, 0, Math.PI * 0.3, 5, -0.6, 1).slice(1), ...arc(1.6, Math.PI * 0.7, Math.PI, 5, 0.6, 1).slice(0, -1), [-1, 1]].filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-6), 0.4), 'gothic window');
I('COLUMN', () => lathe([[0, 2.2], [0.4, 2.2], [0.4, 2.05], [0.25, 2], [0.22, 0.25], [0.35, 0.18], [0.4, 0.1], [0.4, 0], [0, 0]], 12), 'pillar classical');
I('PILLARS', () => join([-1, -0.33, 0.33, 1].map(x => move(cyl(0.12, 1.6, 8), x, 0.8, 0)).concat([box(0, 1.7, 0, 2.5, 0.2, 0.4), box(0, -0.05, 0, 2.5, 0.1, 0.4)])), 'colonnade');
I('HOUSE', () => join([box(0, 0.5, 0, 1.4, 1, 1), roof(0, 1, 0, 1.6, 0.7, 1.1)]), 'home building'); I('COTTAGE', () => join([box(0, 0.4, 0, 1.6, 0.8, 1), roof(0, 0.8, 0, 1.8, 0.6, 1.1), box(0.5, 1.2, 0.2, 0.2, 0.5, 0.2), box(0, 0.25, 0.5, 0.3, 0.5, 0.05)]), 'home chimney');
I('BARN', () => join([box(0, 0.5, 0, 1.2, 1, 1.6), move(rotY(extrude([[-0.6, 0], [0.6, 0], [0.45, 0.35], [0, 0.55], [-0.45, 0.35]], 1.6), 90), 0, 1, 0)]), 'farm'); I('TOWER', () => join([move(cyl(0.5, 2, 12), 0, 1, 0), move(cone(0.6, 0.8, 12), 0, 2.4, 0)]), 'turret');
I('CASTLE TOWER', () => join([move(cyl(0.6, 2, 12), 0, 1, 0), move(cyl(0.7, 0.2, 12), 0, 2.1, 0), ...Array.from({ length: 8 }, (_, i) => rotY(box(0.62, 2.3, 0, 0.16, 0.25, 0.2), i * 45))]), 'battlement');
I('WALL', () => join([box(0, 0.5, 0, 3, 1, 0.3), ...[-1.3, -0.65, 0, 0.65, 1.3].map(x => box(x, 1.12, 0, 0.3, 0.25, 0.3))]), 'battlement crenel');
I('GATEHOUSE', () => join([move(cyl(0.4, 1.8, 10), -0.9, 0.9, 0), move(cyl(0.4, 1.8, 10), 0.9, 0.9, 0), move(extrude([[-0.6, 0], [-0.4, 0], ...arc(0.4, Math.PI, 0, 6, 0, 0.7).slice(1, -1), [0.4, 0], [0.6, 0], [0.6, 1.3], [-0.6, 1.3]], 0.5), 0, 0, 0)]), 'castle');
I('ZIGGURAT', () => join([0, 1, 2, 3].map(i => box(0, 0.15 + i * 0.3, 0, 2 - i * 0.45, 0.3, 2 - i * 0.45))), 'stepped pyramid temple'); I('PYRAMID', () => pyramid(4, 1.3), 'tomb');
I('DOME', () => join([move(cyl(1, 0.6, 16), 0, 0.3, 0), move(hemi(1, 16), 0, 0.6, 0), move(cone(0.1, 0.4, 6), 0, 1.75, 0)]), 'cupola'); I('TEMPLE', () => join([box(0, 0.1, 0, 2.4, 0.2, 1.4), ...[-1, -0.5, 0, 0.5, 1].map(x => move(cyl(0.1, 1.2, 8), x, 0.8, 0.55)), box(0, 0.8, -0.3, 2.2, 1.2, 0.6), box(0, 1.45, 0, 2.4, 0.1, 1.4), roof(0, 1.5, 0, 2.4, 0.4, 1.4)]), 'classical');
I('LIGHTHOUSE', () => join([lathe([[0, 2], [0.3, 2], [0.3, 1.6], [0.45, 1.55], [0.4, 0.05], [0.55, 0], [0, 0]], 12), move(cone(0.35, 0.4, 12), 0, 2.2, 0)]), 'coast beacon');
I('WINDMILL', () => join([frustum(0.6, 0.4, 1.8, 10), move(cone(0.5, 0.5, 10), 0, 1.15, 0), ...[0, 90, 180, 270].map(a => move(rotZ(box(0, 0.6, 0, 0.2, 1.2, 0.04), a), 0, 0.9, 0.5))]), 'mill farm');
I('BRIDGE', () => extrude([[-2, 0], [-1.6, 0], ...arc(1.6, Math.PI, 0, 10).slice(1, -1), [1.6, 0], [2, 0], [2, 2], [-2, 2]], 0.8), 'arch river');
I('SKYSCRAPER', () => join([box(0, 1, 0, 0.8, 2, 0.8), box(0, 2.3, 0, 0.6, 0.6, 0.6), box(0, 2.75, 0, 0.35, 0.3, 0.35), move(cyl(0.03, 0.6, 4), 0, 3.2, 0)]), 'tower city'); I('FLATS', () => join([box(0, 0.8, 0, 1.6, 1.6, 0.8), box(0, 1.65, 0, 1.7, 0.1, 0.9)]), 'apartments block');
I('OBELISK', () => join([frustum(0.25, 0.18, 2.2, 4), move(scale(pyramid(4, 0.3), 0.18, 1, 0.18), 0, 1.25, 0)]), 'monument needle'); I('FENCE', () => join([...[-1.5, -0.75, 0, 0.75, 1.5].map(x => box(x, 0.4, 0, 0.1, 0.8, 0.1)), box(0, 0.6, 0, 3.2, 0.08, 0.05), box(0, 0.25, 0, 3.2, 0.08, 0.05)]), 'rail');
I('WELL', () => join([lathe([[0.4, 0.5], [0.55, 0.5], [0.55, 0], [0.4, 0], [0.4, 0.5]], 12), box(-0.5, 0.85, 0, 0.08, 0.7, 0.08), box(0.5, 0.85, 0, 0.08, 0.7, 0.08), roof(0, 1.2, 0, 1.3, 0.4, 0.7)]), 'water'); I('TENT', () => roof(0, 0, 0, 1.6, 1.1, 1.8), 'camp');
I('IGLOO', () => join([hemi(1, 14), move(rotX(lathe([[0.3, 0.7], [0.35, 0.7], [0.35, 0], [0.3, 0], [0.3, 0.7]], 8), 90), 0, 0.15, 0.9)]), 'snow house'); I('PAGODA', () => join([0, 1, 2].flatMap(i => [box(0, 0.3 + i * 0.6, 0, 1.2 - i * 0.25, 0.4, 1.2 - i * 0.25), move(frustum(1 - i * 0.22, 0.35 - i * 0.08, 0.2, 4), 0, 0.6 + i * 0.6, 0)])), 'temple');
I('CHURCH', () => join([box(0, 0.5, 0, 1.8, 1, 1), roof(0, 1, 0, 1.9, 0.6, 1.05), box(-1.1, 0.8, 0, 0.5, 1.6, 0.5), move(pyramid(4, 0.8), -1.1, 2, 0)]), 'chapel spire'); I('FOUNTAIN', () => join([lathe([[0, 0.3], [0.9, 0.3], [1, 0.35], [1, 0], [0, 0]], 14), move(cyl(0.1, 0.8, 6), 0, 0.7, 0), move(lathe([[0, 0.1], [0.4, 0.1], [0.4, 0], [0, -0.1]], 10), 0, 1.1, 0)]), 'water park');
I('CITY BLOCK', () => { const R = rng(9), parts = []; for (let i = 0; i < 4; ++i) for (let k = 0; k < 4; ++k) { const h = 0.3 + R() * 1.4; parts.push(box(-0.75 + i * 0.5, h / 2, -0.75 + k * 0.5, 0.4, h, 0.4)); } return join(parts); }, 'buildings town');
I('PLINTH', () => join([box(0, 0.1, 0, 1.2, 0.2, 1.2), box(0, 0.6, 0, 0.9, 0.8, 0.9), box(0, 1.05, 0, 1.1, 0.1, 1.1)]), 'pedestal base'); I('DOORWAY', () => join([box(-0.6, 1, 0, 0.2, 2, 0.3), box(0.6, 1, 0, 0.2, 2, 0.3), box(0, 2.1, 0, 1.4, 0.2, 0.3)]), 'frame door');
// ---- VEHICLES
F('VEHICLES');
I('CAR', () => join([box(0, 0.45, 0, 2, 0.4, 0.9), move(extrude([[-0.6, 0], [0.5, 0], [0.3, 0.35], [-0.4, 0.35]], 0.8), 0, 0.65, 0), ...wheels4(0.65, 0.45, 0.22)]), 'auto');
I('RACE CAR', () => join([extrude([[-1.1, 0], [1.1, 0], [1.1, 0.12], [0.2, 0.25], [-0.5, 0.25], [-1.1, 0.2]], 0.6), box(-1, 0.4, 0, 0.2, 0.05, 0.9), box(-1, 0.3, 0, 0.05, 0.2, 0.05), blob(-0.2, 0.3, 0, 0.2, 0.12, 0.15, 6), ...wheels4(0.75, 0.42, 0.2)].map((m, i) => i === 0 ? move(m, 0, 0.12, 0) : m)), 'formula');
I('TRUCK', () => join([box(0.75, 0.6, 0, 0.6, 0.7, 0.9), box(-0.35, 0.65, 0, 1.5, 0.8, 1), ...wheels4(0.6, 0.48, 0.22)]), 'lorry'); I('VAN', () => join([box(0, 0.65, 0, 2, 0.85, 0.95), move(extrude([[0, 0], [0.3, 0], [0, 0.4]], 0.95), 1, 0.25, 0), ...wheels4(0.65, 0.48, 0.2)]), 'delivery');
I('BUS', () => join([box(0, 0.75, 0, 2.6, 1, 1), box(0, 1.28, 0, 2.5, 0.05, 0.95), ...wheels4(0.9, 0.5, 0.22)]), 'coach'); I('JEEP', () => join([box(0, 0.6, 0, 1.6, 0.4, 0.9), box(-0.2, 0.95, 0, 0.9, 0.3, 0.85), ...wheels4(0.55, 0.5, 0.28), move(rotZ(cyl(0.25, 0.2, 10), 90), -0.9, 0.7, 0)]), 'off road');
I('TRAIN', () => join([move(rotZ(cyl(0.35, 1.4, 12), 90), 0.3, 0.7, 0), box(-0.7, 0.75, 0, 0.7, 1, 0.8), box(0, 0.25, 0, 2, 0.15, 0.7), move(cyl(0.1, 0.4, 6), 0.7, 1.2, 0), ...[-0.7, 0, 0.7].flatMap(x => [wheel(x, 0.2, 0.38, 0.2, 0.1), wheel(x, 0.2, -0.38, 0.2, 0.1)])]), 'locomotive steam engine');
I('CARRIAGE', () => join([box(0, 0.8, 0, 2.2, 0.8, 0.8), box(0, 1.25, 0, 2.1, 0.1, 0.75), ...[-0.8, -0.5, 0.5, 0.8].flatMap(x => [wheel(x, 0.2, 0.32, 0.18, 0.08), wheel(x, 0.2, -0.32, 0.18, 0.08)])]), 'train wagon rail'); I('TRAM', () => join([box(0, 0.8, 0, 2.2, 1, 0.8), box(0, 1.5, 0, 0.5, 0.4, 0.05), ...wheels4(0.7, 0.32, 0.16)]), 'streetcar');
I('BOAT', () => join([extrude([[-1, 0.4], [0.7, 0.4], [1.2, 0.5], [0.8, 0], [-0.9, 0]], 0.8), box(-0.2, 0.65, 0, 0.6, 0.4, 0.5)]), 'ship motor'); I('SAILBOAT', () => join([extrude([[-1, 0.3], [1.1, 0.35], [0.7, 0], [-0.8, 0]], 0.6), move(cyl(0.03, 2, 4), 0, 1.3, 0), move(extrude([[0.05, 0], [0.9, 0], [0.05, 1.7]], 0.03), 0, 0.45, 0), move(extrude([[-0.05, 0], [-0.6, 0], [-0.05, 1.4]], 0.03), 0, 0.45, 0)]), 'yacht sail');
I('SHIP', () => join([extrude([[-1.5, 0.5], [1.4, 0.5], [1.7, 0.7], [1.3, 0], [-1.4, 0]], 0.9), box(-0.4, 0.8, 0, 1.4, 0.4, 0.7), box(-0.5, 1.15, 0, 0.8, 0.3, 0.6), move(cyl(0.15, 0.6, 8), 0.1, 1.3, 0), move(cyl(0.15, 0.6, 8), -0.5, 1.4, 0)]), 'liner steamer');
I('CANOE', () => rotZ(scale(lathe([[0, 1.2], [0.2, 0.8], [0.3, 0], [0.2, -0.8], [0, -1.2]], 8), 1, 1, 0.5), 90), 'kayak');
I('SUBMARINE', () => join([scale(ball(1, 12), 1.4, 0.35, 0.35), box(0.1, 0.45, 0, 0.4, 0.35, 0.12), move(cyl(0.02, 0.3, 4), 0.2, 0.75, 0), move(rotX(extrude([[0, 0], [0.3, 0.25], [0.3, -0.25]], 0.04), 0), -1.35, 0, 0)]), 'sub');
I('PLANE', () => join([scale(ball(1, 10), 1.4, 0.18, 0.18), box(0.1, 0, 0, 0.5, 0.05, 2.4), box(-1.2, 0.05, 0, 0.3, 0.04, 0.9), move(extrude([[0, 0], [0.4, 0], [0.05, 0.45]], 0.04), -1.4, 0.1, 0)]), 'aeroplane airliner');
I('JET', () => join([scale(ball(1, 10), 1.3, 0.16, 0.16), rotX(extrude([[0.4, 0], [-0.6, 1.1], [-0.8, 1.1], [-0.6, 0], [-0.8, -1.1], [-0.6, -1.1]], 0.05), 90), move(extrude([[0, 0], [0.4, 0], [0.05, 0.4]], 0.04), -1.25, 0.1, 0)]), 'fighter');
I('GLIDER', () => join([scale(ball(1, 8), 1, 0.12, 0.12), box(0.1, 0.05, 0, 0.25, 0.03, 3), box(-0.95, 0.05, 0, 0.15, 0.03, 0.7), move(extrude([[0, 0], [0.25, 0], [0.02, 0.35]], 0.03), -1.05, 0.08, 0)]), 'sailplane');
I('HELICOPTER', () => join([blob(0.1, 0.5, 0, 0.55, 0.38, 0.38, 10), rod([-0.4, 0.55, 0], [-1.4, 0.65, 0], 0.08, 0.04, 5), box(-1.4, 0.8, 0, 0.1, 0.3, 0.03), move(cyl(0.04, 0.2, 4), 0.1, 0.95, 0), box(0.1, 1.06, 0, 2.2, 0.03, 0.12), box(0.1, 1.06, 0, 0.12, 0.03, 2.2), box(0.1, 0.05, 0.3, 1.1, 0.05, 0.06), box(0.1, 0.05, -0.3, 1.1, 0.05, 0.06)]), 'chopper');
I('ROCKET', () => join([lathe([[0, 2], [0.2, 1.7], [0.3, 1.2], [0.3, 0.2], [0.25, 0], [0, 0]], 12), ...[0, 120, 240].map(a => rotY(move(extrude([[0, 0], [0.35, -0.15], [0.35, 0.1], [0, 0.6]], 0.04), 0.25, 0.05, 0), a))]), 'space missile');
I('SAUCER', () => join([lathe([[0, 0.12], [1, 0], [0, -0.15]], 16), move(hemi(0.35, 12), 0, 0.08, 0)]), 'ufo flying space'); I('SPACESHIP', () => join([rotX(extrude([[1.2, 0], [-0.8, 0.9], [-0.6, 0], [-0.8, -0.9]], 0.2), 90), blob(0.2, 0.12, 0, 0.35, 0.12, 0.15, 8), move(rotZ(cyl(0.12, 0.3, 8), 90), -0.75, 0, 0)]), 'space fighter');
I('SATELLITE', () => join([box(0, 0, 0, 0.5, 0.5, 0.5), box(0, 0, 0.9, 0.5, 0.04, 1.2), box(0, 0, -0.9, 0.5, 0.04, 1.2), move(lathe([[0, 0.05], [0.35, 0.2], [0.35, 0.15], [0, 0]], 10), 0, 0.3, 0)]), 'space');
I('BALLOON', () => join([lathe([[0, 1.6], [0.6, 1.4], [0.75, 1], [0.55, 0.55], [0.2, 0.3], [0, 0.3]], 12), box(0, 0, 0, 0.3, 0.2, 0.3), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => rod([x * 0.13, 0.1, z * 0.13], [x * 0.18, 0.35, z * 0.18], 0.01, 0.01, 3))]), 'hot air');
I('AIRSHIP', () => join([scale(ball(1, 12), 1.5, 0.45, 0.45), box(0, -0.55, 0, 0.6, 0.15, 0.2), ...[0, 90, 180, 270].map(a => rotX(move(extrude([[0, 0], [0.4, 0], [0.4, 0.35]], 0.04), -1.5, 0.2, 0), a))]), 'blimp zeppelin');
I('BICYCLE', () => join([rotX(torus(0.4, 0.04, 16, 4), 90), move(rotX(torus(0.4, 0.04, 16, 4), 90), 1.2, 0, 0), rod([0, 0, 0], [0.5, 0.45, 0], 0.03, 0.03, 4), rod([0.5, 0.45, 0], [1.2, 0, 0], 0.03, 0.03, 4), rod([0.5, 0.45, 0], [1.05, 0.55, 0], 0.03, 0.03, 4), rod([0.5, 0.45, 0], [0.45, 0.6, 0], 0.03, 0.03, 4), box(0.45, 0.62, 0, 0.2, 0.04, 0.08), rod([1.05, 0.55, -0.2], [1.05, 0.55, 0.2], 0.025, 0.025, 4)].map(m => move(m, 0, 0.4, 0))), 'bike cycle');
I('SCOOTER', () => join([box(0, 0.1, 0, 1, 0.06, 0.25), rod([0.45, 0.1, 0], [0.55, 1, 0], 0.03, 0.03, 4), rod([0.55, 1, -0.25], [0.55, 1, 0.25], 0.03, 0.03, 4), wheel(-0.45, 0.08, 0, 0.1, 0.06), wheel(0.5, 0.08, 0, 0.1, 0.06)]), 'kick');
I('TRACTOR', () => join([box(0, 0.6, 0, 1, 0.5, 0.6), box(-0.3, 1.05, 0, 0.5, 0.5, 0.55), wheel(-0.45, 0.45, 0.45, 0.45, 0.25), wheel(-0.45, 0.45, -0.45, 0.45, 0.25), wheel(0.45, 0.25, 0.35, 0.25, 0.18), wheel(0.45, 0.25, -0.35, 0.25, 0.18), move(cyl(0.05, 0.4, 6), 0.3, 1, 0)]), 'farm');
I('CART', () => join([box(0, 0.5, 0, 1, 0.3, 0.7), wheel(0, 0.3, 0.42, 0.3, 0.06), wheel(0, 0.3, -0.42, 0.3, 0.06), rod([0.5, 0.5, 0.2], [1.2, 0.45, 0.2], 0.03, 0.03, 4), rod([0.5, 0.5, -0.2], [1.2, 0.45, -0.2], 0.03, 0.03, 4)]), 'wagon barrow'); I('SKATEBOARD', () => join([scale(superq(0.2, 0.4), 0.9, 0.04, 0.25), ...wheels4(0.6, 0.18, 0.06).map(m => move(m, 0, -0.12, 0))]), 'board');
I('FORKLIFT', () => join([box(0, 0.45, 0, 0.9, 0.5, 0.7), box(-0.15, 0.95, 0, 0.5, 0.5, 0.6), box(0.5, 0.9, 0.25, 0.06, 1.6, 0.06), box(0.5, 0.9, -0.25, 0.06, 1.6, 0.06), box(0.75, 0.2, 0.2, 0.5, 0.04, 0.08), box(0.75, 0.2, -0.2, 0.5, 0.04, 0.08), ...wheels4(0.3, 0.38, 0.18)]), 'loader');
I('TANKER', () => join([move(rotZ(scale(cyl(0.45, 2, 12), 1, 1, 1), 90), -0.3, 0.8, 0), box(1, 0.65, 0, 0.5, 0.7, 0.9), ...wheels4(0.8, 0.45, 0.2)]), 'truck fuel'); I('DIGGER', () => join([box(0, 0.5, 0, 1, 0.4, 0.8), box(0, 0.25, 0.3, 1.2, 0.2, 0.2), box(0, 0.25, -0.3, 1.2, 0.2, 0.2), box(-0.15, 0.95, 0, 0.5, 0.5, 0.6), rod([0.3, 0.8, 0], [0.9, 1.4, 0], 0.07, 0.07, 4), rod([0.9, 1.4, 0], [1.3, 0.5, 0], 0.06, 0.06, 4), box(1.35, 0.4, 0, 0.3, 0.25, 0.4)]), 'excavator');
// ---- FURNITURE
F('FURNITURE');
I('TABLE', () => join([box(0, 0.75, 0, 1.6, 0.08, 0.9), leg(-0.7, -0.35, 0.72), leg(0.7, -0.35, 0.72), leg(-0.7, 0.35, 0.72), leg(0.7, 0.35, 0.72)]), 'desk dining'); I('ROUND TABLE', () => join([move(cyl(0.7, 0.06, 16), 0, 0.75, 0), move(cyl(0.06, 0.72, 6), 0, 0.36, 0), move(cyl(0.35, 0.04, 10), 0, 0.02, 0)]), 'cafe');
I('CHAIR', () => join([box(0, 0.45, 0, 0.5, 0.06, 0.5), box(-0.22, 0.75, 0, 0.06, 0.6, 0.5), leg(-0.2, -0.2, 0.42, 0.05), leg(0.2, -0.2, 0.42, 0.05), leg(-0.2, 0.2, 0.42, 0.05), leg(0.2, 0.2, 0.42, 0.05)]), 'seat'); I('STOOL', () => join([move(cyl(0.25, 0.06, 12), 0, 0.7, 0), ...[0, 120, 240].map(a => rotY(rod([0.08, 0.68, 0], [0.25, 0, 0], 0.03, 0.03, 4), a))]), 'seat bar');
I('BENCH', () => join([box(0, 0.45, 0, 1.8, 0.08, 0.4), leg(-0.75, 0, 0.42, 0.08), leg(0.75, 0, 0.42, 0.08)]), 'seat park'); I('SOFA', () => join([box(0, 0.25, 0, 2, 0.3, 0.9), box(0, 0.5, -0.35, 2, 0.6, 0.2), box(-0.92, 0.45, 0, 0.18, 0.4, 0.9), box(0.92, 0.45, 0, 0.18, 0.4, 0.9), box(-0.45, 0.45, 0.05, 0.85, 0.12, 0.7), box(0.45, 0.45, 0.05, 0.85, 0.12, 0.7)]), 'couch settee');
I('ARMCHAIR', () => join([box(0, 0.25, 0, 0.9, 0.3, 0.9), box(0, 0.6, -0.35, 0.9, 0.8, 0.2), box(-0.4, 0.5, 0, 0.15, 0.4, 0.9), box(0.4, 0.5, 0, 0.15, 0.4, 0.9), box(0, 0.45, 0.05, 0.65, 0.12, 0.7)]), 'seat'); I('BED', () => join([box(0, 0.25, 0, 2, 0.3, 1.3), box(0, 0.45, 0, 1.95, 0.15, 1.25), box(-1, 0.5, 0, 0.08, 1, 1.35), box(-0.75, 0.6, 0, 0.35, 0.1, 0.9)]), 'sleep mattress');
I('BUNK BED', () => join([box(0, 0.35, 0, 2, 0.15, 1), box(0, 1.35, 0, 2, 0.15, 1), ...[[-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5]].map(([x, z]) => box(x, 0.85, z, 0.08, 1.7, 0.08))]), 'bed'); I('DESK', () => join([box(0, 0.75, 0, 1.4, 0.06, 0.7), box(0.45, 0.37, 0, 0.45, 0.7, 0.66), leg(-0.65, -0.3, 0.72), leg(-0.65, 0.3, 0.72)]), 'table office');
I('SHELF', () => join([box(-0.6, 0.9, 0, 0.05, 1.8, 0.35), box(0.6, 0.9, 0, 0.05, 1.8, 0.35), ...[0.05, 0.6, 1.2, 1.78].map(y => box(0, y, 0, 1.2, 0.05, 0.35))]), 'shelves'); I('BOOKCASE', () => { const R = rng(3), parts = [box(-0.6, 0.9, 0, 0.05, 1.8, 0.35), box(0.6, 0.9, 0, 0.05, 1.8, 0.35), box(0, 0.9, -0.17, 1.2, 1.8, 0.02), ...[0.05, 0.6, 1.2, 1.78].map(y => box(0, y, 0, 1.2, 0.05, 0.35))]; for (const y of [0.08, 0.63]) { let x = -0.55; while (x < 0.45) { const w = 0.05 + R() * 0.06, h = 0.3 + R() * 0.15; parts.push(box(x + w / 2, y + h / 2, 0, w, h, 0.25)); x += w + 0.01; } } return join(parts); }, 'books library');
I('CABINET', () => join([box(0, 0.45, 0, 0.9, 0.9, 0.45), box(0, 0.92, 0, 0.95, 0.04, 0.5), box(-0.1, 0.5, 0.24, 0.04, 0.15, 0.03), box(0.1, 0.5, 0.24, 0.04, 0.15, 0.03)]), 'cupboard'); I('DRAWERS', () => join([box(0, 0.6, 0, 0.9, 1.2, 0.5), ...[0.25, 0.6, 0.95].map(y => box(0, y, 0.26, 0.3, 0.05, 0.03))]), 'chest dresser');
I('WARDROBE', () => join([box(0, 1, 0, 1.2, 2, 0.6), box(-0.06, 1, 0.31, 0.03, 0.2, 0.03), box(0.06, 1, 0.31, 0.03, 0.2, 0.03)]), 'closet'); I('LAMP', () => join([move(cyl(0.2, 0.04, 10), 0, 0.02, 0), move(cyl(0.025, 0.6, 5), 0, 0.3, 0), move(lathe([[0, 0.25], [0.12, 0.25], [0.25, 0], [0, 0]], 10), 0, 0.55, 0)]), 'light table');
I('FLOOR LAMP', () => join([move(cyl(0.25, 0.04, 10), 0, 0.02, 0), move(cyl(0.025, 1.6, 5), 0, 0.8, 0), move(frustum(0.3, 0.15, 0.3, 10), 0, 1.6, 0)]), 'light standard'); I('DESK LAMP', () => join([move(cyl(0.15, 0.04, 10), 0, 0.02, 0), rod([0, 0, 0], [0.2, 0.5, 0], 0.02, 0.02, 4), rod([0.2, 0.5, 0], [0.5, 0.6, 0], 0.02, 0.02, 4), move(rotZ(cone(0.12, 0.2, 8), 120), 0.55, 0.55, 0)]), 'light anglepoise');
I('CANDLE', () => join([move(cyl(0.12, 0.6, 8), 0, 0.3, 0), move(lathe([[0, 0.15], [0.04, 0.05], [0, 0]], 5), 0, 0.62, 0), move(cyl(0.2, 0.04, 10), 0, 0.02, 0)]), 'flame light'); I('VASE', () => lathe([[0, 0], [0.25, 0], [0.4, 0.4], [0.3, 0.9], [0.18, 1.05], [0.22, 1.2], [0.15, 1.2], [0, 0.4]], 12), 'pot urn');
I('POT PLANT', () => join([frustum(0.25, 0.32, 0.45, 10), blob(0, 0.55, 0, 0.35, 0.3, 0.35, 8), blob(0.15, 0.75, 0, 0.2, 0.25, 0.2, 6)]), 'houseplant'); I('TELEVISION', () => join([box(0, 0.6, 0, 1.4, 0.8, 0.08), box(0, 0.15, 0, 0.4, 0.05, 0.25), box(0, 0.22, 0, 0.08, 0.2, 0.05)]), 'tv screen');
I('OLD TELEVISION', () => join([box(0, 0.45, 0, 0.9, 0.7, 0.7), box(-0.05, 0.45, 0.36, 0.6, 0.5, 0.04), rod([0, 0.8, 0], [-0.25, 1.15, 0], 0.01, 0.01, 3), rod([0, 0.8, 0], [0.25, 1.15, 0], 0.01, 0.01, 3)]), 'tv set'); I('COMPUTER', () => join([box(0, 0.45, 0, 0.8, 0.55, 0.05), box(0, 0.12, 0, 0.1, 0.2, 0.05), box(0, 0.02, 0.05, 0.3, 0.03, 0.2), box(0, 0.02, 0.45, 0.8, 0.03, 0.25)]), 'monitor keyboard');
I('CLOCK', () => join([rotX(cyl(0.5, 0.1, 16), 90), box(0, 0.15, 0.07, 0.04, 0.3, 0.02), box(0.1, 0, 0.07, 0.2, 0.03, 0.02)]), 'time wall'); I('GRANDFATHER CLOCK', () => join([box(0, 0.8, 0, 0.5, 1.6, 0.3), box(0, 1.85, 0, 0.6, 0.5, 0.35), move(rotX(cyl(0.18, 0.02, 12), 90), 0, 1.85, 0.18)]), 'time');
I('UPRIGHT PIANO', () => join([box(0, 0.7, 0, 1.5, 1.4, 0.5), box(0, 0.75, 0.4, 1.5, 0.08, 0.35), box(0, 0.4, 0.5, 0.06, 0.7, 0.06)]), 'keys music'); I('DOOR', () => join([box(0, 1, 0, 0.9, 2, 0.06), move(ball(0.04, 6), 0.35, 1, 0.06)]), 'entrance'); I('MIRROR', () => rotX(scale(cyl(0.5, 0.05, 16), 0.7, 1, 1), 90), 'glass oval');
I('RUG', () => box(0, 0.01, 0, 2, 0.02, 1.3), 'carpet mat'); I('CUP', () => join([lathe([[0, 0.4], [0.18, 0.4], [0.15, 0], [0, 0]], 10), move(rotX(torus(0.1, 0.025, 8, 4), 90), 0.2, 0.2, 0)]), 'mug coffee tea');
I('MUG', () => join([cyl(0.2, 0.45, 12), move(rotX(torus(0.12, 0.03, 10, 4), 90), 0.22, 0, 0)]), 'cup coffee'); I('BOTTLE', () => lathe([[0, 1], [0.07, 1], [0.07, 0.75], [0.2, 0.55], [0.2, 0], [0, 0]], 10), 'drink glass');
I('WINE GLASS', () => lathe([[0, 1], [0.2, 1], [0.18, 0.7], [0, 0.6], [0.03, 0.55], [0.03, 0.05], [0.18, 0.02], [0.18, 0], [0, 0]], 10), 'drink'); I('PLATE', () => lathe([[0, 0.04], [0.4, 0.04], [0.5, 0.08], [0.52, 0.06], [0.4, 0], [0, 0]], 16), 'dish');
I('BOWL', () => lathe([[0, 0.1], [0.4, 0.4], [0.45, 0.4], [0.3, 0], [0, 0]], 14), 'dish'); I('KETTLE', () => join([lathe([[0, 0.6], [0.1, 0.6], [0.3, 0.45], [0.35, 0], [0, 0]], 12), rod([0.25, 0.3, 0], [0.5, 0.5, 0], 0.04, 0.03, 4), move(rotX(torus(0.15, 0.025, 8, 4), 90), -0.1, 0.65, 0)]), 'pot');
I('CRATE', () => join([box(0, 0.4, 0, 0.8, 0.8, 0.8), box(0, 0.4, 0.41, 0.84, 0.1, 0.02), box(0, 0.4, -0.41, 0.84, 0.1, 0.02)]), 'box'); I('BARREL', () => lathe([[0, 1], [0.35, 1], [0.42, 0.5], [0.35, 0], [0, 0]], 12), 'cask keg');
I('LADDER', () => join([box(-0.25, 1, 0, 0.05, 2, 0.05), box(0.25, 1, 0, 0.05, 2, 0.05), ...[0.2, 0.55, 0.9, 1.25, 1.6].map(y => box(0, y, 0, 0.5, 0.04, 0.04))]), 'steps'); I('CHEST', () => join([box(0, 0.25, 0, 1, 0.5, 0.6), move(scale(rotZ(cyl(0.3, 1, 12), 90), 1, 0.5, 1), 0, 0.5, 0)]), 'treasure trunk');
I('BUCKET', () => join([frustum(0.25, 0.32, 0.45, 12), move(rotZ(torus(0.3, 0.015, 12, 3), 90), 0, 0.22, 0)]), 'pail'); I('UMBRELLA', () => join([move(lathe([[0, 0.4], [0.9, 0], [0, 0]], 8), 0, 1.4, 0), move(cyl(0.02, 1.5, 4), 0, 0.75, 0)]), 'parasol rain');
I('BATHTUB', () => join([box(0, 0.3, 0, 1.6, 0.2, 0.8), box(0, 0.5, 0.37, 1.6, 0.4, 0.06), box(0, 0.5, -0.37, 1.6, 0.4, 0.06), box(0.77, 0.5, 0, 0.06, 0.4, 0.8), box(-0.77, 0.5, 0, 0.06, 0.4, 0.8), ...[[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]].map(([x, z]) => leg(x, z, 0.2, 0.08))]), 'bath');
I('FRIDGE', () => join([box(0, 0.9, 0, 0.8, 1.8, 0.7), box(0.3, 1.3, 0.37, 0.04, 0.3, 0.04), box(0.3, 0.5, 0.37, 0.04, 0.3, 0.04)]), 'refrigerator kitchen'); I('STOVE', () => join([box(0, 0.45, 0, 0.8, 0.9, 0.7), ...[[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]].map(([x, z]) => move(cyl(0.12, 0.02, 8), x, 0.91, z)), box(0, 0.4, 0.36, 0.6, 0.4, 0.02)]), 'cooker oven kitchen');
I('SINK', () => join([box(0, 0.45, 0, 0.8, 0.9, 0.55), box(0, 0.92, 0, 0.85, 0.05, 0.6), rod([0, 0.95, -0.2], [0, 1.15, -0.2], 0.02, 0.02, 4), rod([0, 1.15, -0.2], [0, 1.15, -0.05], 0.02, 0.02, 4)]), 'basin kitchen'); I('COAT STAND', () => join([move(cyl(0.03, 1.8, 5), 0, 0.9, 0), move(cyl(0.25, 0.04, 8), 0, 0.02, 0), ...[0, 90, 180, 270].map(a => rotY(rod([0, 1.7, 0], [0.2, 1.8, 0], 0.02, 0.02, 3), a))]), 'hat rack');
I('PICTURE FRAME', () => join([box(0, 0.6, 0, 1, 0.08, 0.05), box(0, -0.6, 0, 1, 0.08, 0.05), box(-0.46, 0, 0, 0.08, 1.2, 0.05), box(0.46, 0, 0, 0.08, 1.2, 0.05), box(0, 0, -0.01, 0.84, 1.12, 0.02)]), 'art painting'); I('RADIO', () => join([box(0, 0.25, 0, 0.8, 0.5, 0.3), move(rotX(cyl(0.12, 0.02, 10), 90), -0.2, 0.25, 0.15), rod([0.3, 0.5, 0], [0.5, 1, 0], 0.01, 0.01, 3)]), 'wireless');
// ---- FOOD
F('FOOD');
I('APPLE', () => join([lathe([[0, 0.85], [0.25, 0.95], [0.5, 0.9], [0.55, 0.5], [0.4, 0.1], [0.15, 0.05], [0, 0.12]], 12), move(cyl(0.02, 0.2, 4), 0, 0.95, 0), move(rotZ(scale(ball(1, 6), 0.15, 0.03, 0.07), 20), 0.12, 1, 0)]), 'fruit'); I('PEAR', () => join([lathe([[0, 1.05], [0.12, 1], [0.18, 0.75], [0.4, 0.4], [0.38, 0.1], [0, 0]], 12), move(cyl(0.02, 0.2, 4), 0, 1.1, 0)]), 'fruit');
I('ORANGE', () => lumpy(31, 0.04, 14, 9), 'fruit citrus'); I('LEMON', () => lathe([[0, 1], [0.12, 0.92], [0.38, 0.7], [0.4, 0.3], [0.12, 0.08], [0, 0]], 12), 'fruit citrus'); I('CHERRIES', () => join([blob(-0.2, 0.2, 0, 0.2), blob(0.22, 0.15, 0, 0.2), tube(curve(6, t => [-0.2 + t * 0.2, 0.35 + t * 0.6, 0]), 0.015, 3), tube(curve(6, t => [0.22 - t * 0.22, 0.3 + t * 0.65, 0]), 0.015, 3)]), 'fruit');
I('BANANA', () => tube(curve(12, t => { const a = (t - 0.5) * 2.2; return [Math.sin(a), -Math.cos(a) * 0.6, 0]; }), i => 0.04 + 0.16 * Math.sin(Math.PI * i / 11), 6), 'fruit'); I('GRAPES', () => { const parts = [], R = rng(5); for (let row = 0; row < 5; ++row) for (let k = 0; k <= 4 - row; ++k) parts.push(blob((k - (4 - row) / 2) * 0.22 + (R() - 0.5) * 0.05, 1 - row * 0.2, (R() - 0.5) * 0.15, 0.12, 0.12, 0.12, 6)); return join(parts); }, 'fruit bunch');
I('STRAWBERRY', () => join([lathe([[0, 0.8], [0.3, 0.75], [0.35, 0.5], [0.15, 0.05], [0, 0]], 10), ...Array.from({ length: 5 }, (_, i) => rotY(move(rotZ(scale(ball(1, 4), 0.15, 0.02, 0.05), -15), 0.12, 0.82, 0), i * 72))]), 'fruit berry'); I('PINEAPPLE', () => join([lumpy(2, 0.05, 10, 8, [0.4, 0.6, 0.4]), ...Array.from({ length: 6 }, (_, i) => rotY(tilt(move(cone(0.05, 0.5, 3), 0, 0.8, 0), 0, -15 - (i % 2) * 15), i * 60))]), 'fruit tropical');
I('CARROT', () => join([lathe([[0, 1], [0.15, 0.95], [0.12, 0.4], [0, 0]], 8), ...[-15, 0, 15].map(a => rotZ(move(scale(ball(1, 4), 0.03, 0.25, 0.06), 0, 1.2, 0), a))]), 'vegetable'); I('PUMPKIN', () => poles(24, 10, (u, v) => { const a = u * TAU, b = v * Math.PI, r = (1 + 0.08 * Math.cos(a * 12)) * Math.sin(b); return [r * Math.cos(a), 0.7 * Math.cos(b), r * Math.sin(a)]; }), 'vegetable halloween squash');
I('TOMATO', () => poles(18, 8, (u, v) => { const a = u * TAU, b = v * Math.PI, r = (1 + 0.05 * Math.cos(a * 6)) * Math.sin(b); return [r * Math.cos(a), 0.75 * Math.cos(b), r * Math.sin(a)]; }), 'vegetable'); I('BROCCOLI', () => join([frustum(0.18, 0.1, 0.6, 6), ...[[0, 0.55, 0], [0.25, 0.45, 0], [-0.25, 0.45, 0], [0, 0.45, 0.25], [0, 0.45, -0.25]].map(p => blob(p[0], p[1], p[2], 0.2, 0.18, 0.2, 6))]), 'vegetable');
I('CORN', () => join([scale(ball(1, 10), 0.22, 0.75, 0.22), ...[0, 120, 240].map(a => rotY(move(rotZ(scale(ball(1, 4), 0.06, 0.6, 0.15), 15), 0.15, -0.2, 0), a))]), 'vegetable maize'); I('PEPPER', () => join([lumpy(14, 0.2, 10, 8, [0.4, 0.6, 0.4]), move(cyl(0.04, 0.2, 4), 0, 0.65, 0)]), 'vegetable');
I('WATERMELON SLICE', () => extrude([[0, 0.6]].concat(arc(1, Math.PI * 1.15, Math.PI * 1.85, 10, 0, 0.6)), 0.3), 'fruit'); I('CHEESE', () => rotX(extrude([[0, 0], [1.2, -0.45], [1.2, 0.45]], 0.5), 90), 'wedge');
I('BREAD', () => join([scale(superq(0.4, 0.4), 1, 0.45, 0.5), move(scale(superq(0.6, 0.5), 0.95, 0.25, 0.45), 0, 0.35, 0)]), 'loaf'); I('CROISSANT', () => tube(curve(12, t => { const a = (t - 0.5) * 2.6; return [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.5]; }), i => 0.07 + 0.22 * Math.sin(Math.PI * i / 11), 8), 'pastry');
I('DOUGHNUT', () => join([torus(0.6, 0.3, 16, 8), move(scale(torus(0.6, 0.28, 16, 6), 1, 0.5, 1), 0, 0.12, 0)]), 'donut ring'); I('BAGEL', () => scale(torus(0.55, 0.3, 14, 8), 1, 0.8, 1), 'bread ring');
I('BURGER', () => join([move(lathe([[0, 0.3], [0.45, 0.25], [0.6, 0.05], [0.6, 0], [0, 0]], 12), 0, 0.5, 0), move(cyl(0.62, 0.14, 12), 0, 0.42, 0), move(scale(lathe([[0, 0.02], [0.7, 0.02], [0.7, 0], [0, 0]], 12), 1, 1, 1), 0, 0.33, 0), move(cyl(0.58, 0.1, 12), 0, 0.27, 0), move(lathe([[0, 0.2], [0.6, 0.2], [0.55, 0.02], [0, 0]], 12), 0, 0.02, 0)]), 'sandwich');
I('HOT DOG', () => join([move(rotZ(scale(ball(1, 8), 0.12, 0.85, 0.12), 90), 0, 0.18, 0), scale(superq(0.6, 0.6), 0.75, 0.15, 0.25)]), 'sausage'); I('PIZZA SLICE', () => rotX(join([extrude([[0, 0], [1.2, -0.45], [1.2, 0.45]], 0.06), move(rotX(cyl(0.08, 0.95, 6), 90), 1.2, 0, 0)]), 90), 'slice');
I('PIE', () => join([lathe([[0, 0.3], [0.85, 0.3], [1, 0.32], [1, 0.25], [0.8, 0], [0, 0]], 16)]), 'tart'); I('CAKE', () => join([cyl(0.8, 0.4, 16), move(cyl(0.55, 0.35, 16), 0, 0.37, 0), move(cyl(0.04, 0.25, 5), 0, 0.67, 0)]), 'birthday tiers');
I('CUPCAKE', () => join([frustum(0.3, 0.4, 0.4, 12), move(lathe([[0, 0.45], [0.2, 0.35], [0.42, 0.12], [0.45, 0], [0, 0]], 12), 0, 0.2, 0), blob(0, 0.68, 0, 0.07)]), 'muffin'); I('ICE CREAM', () => join([move(rotX(cone(0.25, 0.8, 10), 180), 0, 0.4, 0), blob(0, 0.9, 0, 0.3, 0.27, 0.3, 10), blob(0, 1.2, 0, 0.24, 0.22, 0.24, 10)]), 'cone gelato');
I('LOLLIPOP', () => join([move(rotX(cyl(0.35, 0.1, 14), 90), 0, 1.2, 0), move(cyl(0.03, 1, 4), 0, 0.5, 0)]), 'candy sweet'); I('CANDY', () => join([scale(ball(1, 10), 0.4, 0.3, 0.3), move(rotZ(cone(0.25, 0.3, 6), 90), 0.5, 0, 0), move(rotZ(cone(0.25, 0.3, 6), -90), -0.5, 0, 0)]), 'sweet wrapped');
I('FRIED EGG', () => join([scale(lumpy(4, 0.25, 14, 6), 1, 0.06, 0.8), move(scale(hemi(0.3, 10), 1, 0.6, 1), 0.1, 0.03, 0)]), 'breakfast'); I('SUSHI', () => join([cyl(0.35, 0.4, 12), move(cyl(0.3, 0.02, 12), 0, 0.21, 0)]), 'roll fish rice');
I('CAN', () => lathe([[0, 0.9], [0.27, 0.9], [0.3, 0.85], [0.3, 0.05], [0.27, 0], [0, 0]], 12), 'tin soda drink'); I('CARTON', () => join([box(0, 0.5, 0, 0.5, 1, 0.5), roof(0, 1, 0, 0.5, 0.25, 0.5)]), 'milk juice');
I('CHOCOLATE', () => join([box(0, 0, 0, 1.6, 0.08, 0.8), ...[-0.6, -0.2, 0.2, 0.6].flatMap(x => [-0.2, 0.2].map(z => box(x, 0.07, z, 0.35, 0.06, 0.35)))]), 'bar sweet'); I('ICE LOLLY', () => join([scale(superq(0.3, 0.6), 0.3, 0.6, 0.12), move(box(0, 0, 0, 0.08, 0.5, 0.03), 0, -0.75, 0)]), 'popsicle');
I('TEACUP', () => join([lathe([[0, 0.35], [0.3, 0.35], [0.22, 0.05], [0, 0]], 12), move(lathe([[0, 0.03], [0.45, 0.04], [0.45, 0], [0, 0]], 14), 0, -0.03, 0), move(rotX(torus(0.08, 0.02, 8, 4), 90), 0.3, 0.2, 0)]), 'cup saucer'); I('JAR', () => join([lathe([[0, 0.8], [0.3, 0.8], [0.35, 0.7], [0.35, 0], [0, 0]], 12), move(cyl(0.32, 0.12, 12), 0, 0.86, 0)]), 'jam honey');
I('WAFFLE', () => join([cyl(0.8, 0.12, 16), ...[-0.4, 0, 0.4].map(x => box(x, 0.07, 0, 0.08, 0.04, 1.3)), ...[-0.4, 0, 0.4].map(z => box(0, 0.07, z, 1.3, 0.04, 0.08))]), 'breakfast'); I('EGG CUP', () => join([lathe([[0, 0.4], [0.2, 0.4], [0.12, 0.2], [0.08, 0.1], [0.2, 0], [0, 0]], 10), move(scale(ball(1, 10), 0.18, 0.25, 0.18), 0, 0.55, 0)]), 'breakfast boiled');
// ---- CREATURES
F('CREATURES');
I('FISH', () => join([scale(ball(1, 10), 0.8, 0.4, 0.2), move(rotX(extrude([[0, 0], [0.4, 0.35], [0.4, -0.35]], 0.05), 0), -0.8, 0, 0), move(extrude([[0, 0], [0.3, 0], [0.1, 0.25]], 0.04), -0.1, 0.35, 0)]), 'sea animal'); I('WHALE', () => join([scale(ball(1, 12), 1.3, 0.5, 0.5), move(rotX(extrude([[0, 0], [0.3, 0.5], [0.4, -0.5]], 0.06), 90), -1.3, 0.1, 0)]), 'sea animal');
I('SHARK', () => join([scale(ball(1, 10), 1.2, 0.3, 0.3), move(extrude([[0, 0], [0.4, 0], [0.05, 0.45]], 0.05), -0.1, 0.25, 0), move(extrude([[0, 0], [0.3, 0.4], [0.35, -0.3]], 0.05), -1.2, 0, 0), move(rotX(extrude([[0, 0], [0.35, 0], [0.1, -0.3]], 0.04), 90), 0.1, -0.15, 0.2), move(rotX(extrude([[0, 0], [0.35, 0], [0.1, -0.3]], 0.04), -90), 0.1, -0.15, -0.2)]), 'sea fish');
I('BIRD', () => join([scale(ball(1, 8), 0.4, 0.3, 0.3), blob(0.38, 0.25, 0, 0.18), move(rotZ(cone(0.06, 0.18, 4), -90), 0.62, 0.23, 0), move(rotX(scale(ball(1, 4), 0.25, 0.04, 0.4), 15), -0.05, 0.12, 0.35), move(rotX(scale(ball(1, 4), 0.25, 0.04, 0.4), -15), -0.05, 0.12, -0.35), move(extrude([[0, 0], [-0.3, 0.12], [-0.3, -0.12]], 0.03), -0.35, 0, 0)]), 'animal sparrow');
I('DUCK', () => join([scale(ball(1, 10), 0.5, 0.32, 0.35), blob(0.38, 0.4, 0, 0.2), move(scale(ball(1, 6), 0.15, 0.04, 0.1), 0.6, 0.37, 0), move(rotZ(cone(0.12, 0.25, 4), 60), -0.5, 0.15, 0)]), 'bird animal'); I('PENGUIN', () => join([scale(ball(1, 10), 0.35, 0.6, 0.32), blob(0, 0.7, 0, 0.22), move(rotZ(cone(0.05, 0.15, 4), -90), 0.27, 0.68, 0), blob(0.1, -0.6, 0.12, 0.12, 0.03, 0.08, 6), blob(0.1, -0.6, -0.12, 0.12, 0.03, 0.08, 6), blob(0, 0, 0.33, 0.08, 0.35, 0.03, 6), blob(0, 0, -0.33, 0.08, 0.35, 0.03, 6)]), 'bird animal');
I('OWL', () => join([scale(ball(1, 10), 0.4, 0.55, 0.38), blob(0, 0.55, 0, 0.32, 0.28, 0.3), move(cone(0.07, 0.2, 4), 0, 0.85, 0.15), move(cone(0.07, 0.2, 4), 0, 0.85, -0.15), blob(0.27, 0.6, 0.12, 0.05), blob(0.27, 0.6, -0.12, 0.05)]), 'bird night');
I('SNAKE', () => tube(curve(30, t => [t * 3 - 1.5, 0.15, 0.4 * Math.sin(t * 3 * Math.PI)]), i => 0.05 + 0.1 * Math.sin(Math.PI * Math.min(1, i / 26 + 0.05)), 6), 'reptile serpent'); I('WORM', () => tube(curve(20, t => [t * 2 - 1, 0.15 + 0.15 * Math.abs(Math.sin(t * 2 * Math.PI)), 0]), 0.1, 6), 'earthworm');
I('SNAIL', () => join([tube(curve(30, t => { const a = t * 3.5 * Math.PI, r = 0.45 - t * 0.38; return [r * Math.cos(a), 0.55 + r * Math.sin(a), 0]; }), i => 0.2 - i * 0.005, 8), move(scale(ball(1, 8), 0.7, 0.13, 0.2), 0.1, 0.13, 0), rod([0.65, 0.2, 0.05], [0.8, 0.5, 0.08], 0.02, 0.02, 3), rod([0.65, 0.2, -0.05], [0.8, 0.5, -0.08], 0.02, 0.02, 3)]), 'slug shell');
I('BEETLE', () => join([scale(ball(1, 10), 0.5, 0.25, 0.35), blob(0.5, 0, 0, 0.15, 0.12, 0.15, 6), ...[-0.25, 0, 0.25].flatMap(x => [rod([x, 0, 0.3], [x + 0.1, -0.2, 0.55], 0.02, 0.02, 3), rod([x, 0, -0.3], [x + 0.1, -0.2, -0.55], 0.02, 0.02, 3)])]), 'bug insect'); I('LADYBIRD', () => join([scale(hemi(1, 12), 0.45, 0.35, 0.4), move(scale(hemi(1, 8), 0.15, 0.15, 0.2), 0.42, 0, 0)]), 'bug insect');
I('SPIDER', () => join([blob(0, 0.3, 0, 0.3, 0.25, 0.3), blob(0.38, 0.25, 0, 0.15, 0.12, 0.15, 6), ...[-0.15, -0.05, 0.05, 0.15].flatMap(x => [1, -1].map(s => tube([[x, 0.3, 0.1 * s], [x * 2, 0.55, 0.45 * s], [x * 3, 0, 0.7 * s]], 0.02, 3)))]), 'arachnid bug'); I('ANT', () => join([blob(-0.45, 0.2, 0, 0.25, 0.18, 0.18, 6), blob(0, 0.2, 0, 0.15, 0.12, 0.12, 6), blob(0.35, 0.25, 0, 0.15, 0.13, 0.13, 6), ...[-0.1, 0, 0.1].flatMap(x => [1, -1].map(s => tube([[x, 0.2, 0], [x * 2, 0.3, 0.3 * s], [x * 3, 0, 0.45 * s]], 0.015, 3)))]), 'insect bug');
I('BUTTERFLY', () => join([scale(ball(1, 6), 0.06, 0.06, 0.5), ...[1, -1].flatMap(s => [move(rotY(scale(ball(1, 6), 0.45, 0.02, 0.3), 30 * s), 0.35 * s, 0, 0.15), move(rotY(scale(ball(1, 6), 0.3, 0.02, 0.22), -30 * s), 0.25 * s, 0, -0.25)])]), 'insect moth'); I('BEE', () => join([scale(ball(1, 8), 0.4, 0.28, 0.28), blob(0.4, 0.05, 0, 0.17), ...[1, -1].map(s => move(rotX(scale(ball(1, 6), 0.25, 0.02, 0.15), 20 * s), -0.05, 0.3, 0.18 * s)), move(rotZ(cone(0.06, 0.15, 4), 90), -0.45, 0, 0)]), 'insect bug');
I('CAT', () => beast({ bl: 0.9, bh: 0.35, leg: 0.35, head: 0.28, tail: 0.6, ears: 'POINT' }), 'animal pet kitten'); I('DOG', () => beast({ bl: 1, bh: 0.4, leg: 0.45, head: 0.3, snout: 0.12, tail: 0.3, ears: 'FLAP' }), 'animal pet puppy');
I('PIG', () => beast({ bl: 1, bh: 0.55, leg: 0.25, head: 0.35, snout: 0.1, tail: 0.1, ears: 'POINT', fat: 1.3 }), 'animal farm'); I('COW', () => beast({ bl: 1.4, bh: 0.6, leg: 0.6, head: 0.35, snout: 0.15, tail: 0.5, ears: 'ROUND' }), 'animal farm');
I('HORSE', () => beast({ bl: 1.3, bh: 0.5, leg: 0.8, neck: 0.35, head: 0.3, snout: 0.12, tail: 0.5, ears: 'POINT' }), 'animal pony'); I('SHEEP', () => join([beast({ bl: 0.9, bh: 0.45, leg: 0.35, head: 0.25 }), ...[-0.3, 0, 0.3].flatMap(x => [blob(x, 0.75, 0.12, 0.25), blob(x, 0.75, -0.12, 0.25)])]), 'animal farm lamb wool');
I('MOUSE', () => beast({ bl: 0.5, bh: 0.25, leg: 0.08, head: 0.2, tail: 0.6, ears: 'ROUND' }), 'animal rat'); I('RABBIT', () => beast({ bl: 0.6, bh: 0.4, leg: 0.15, head: 0.25, ears: 'LONG', fat: 1.2 }), 'animal bunny hare');
I('ELEPHANT', () => beast({ bl: 1.5, bh: 0.8, leg: 0.6, head: 0.5, trunk: 0.5, ears: 'FLAP', tail: 0.3, fat: 1.4 }), 'animal'); I('GIRAFFE', () => beast({ bl: 1, bh: 0.45, leg: 1.1, neck: 1.1, head: 0.25, tail: 0.4, ears: 'POINT' }), 'animal');
I('DINOSAUR', () => join([beast({ bl: 1.4, bh: 0.6, leg: 0.5, neck: 0.9, head: 0.25, fat: 1.2 }), tube(curve(8, t => [-0.7 - t * 1.2, 0.8 - t * 0.6, 0]), i => 0.2 - i * 0.025, 6)]), 'animal reptile'); I('BEAR', () => join([blob(0, 0.55, 0, 0.45, 0.55, 0.4), blob(0, 1.25, 0, 0.3), blob(0, 1.5, 0.2, 0.1), blob(0, 1.5, -0.2, 0.1), blob(0.25, 1.2, 0, 0.12, 0.1, 0.12, 6), blob(0.15, 0.1, 0.25, 0.2, 0.15, 0.15, 6), blob(0.15, 0.1, -0.25, 0.2, 0.15, 0.15, 6), blob(0.1, 0.7, 0.4, 0.12, 0.25, 0.12, 6), blob(0.1, 0.7, -0.4, 0.12, 0.25, 0.12, 6)]), 'teddy toy');
I('FROG', () => join([scale(ball(1, 10), 0.5, 0.3, 0.45), blob(0.3, 0.28, 0.18, 0.1), blob(0.3, 0.28, -0.18, 0.1), blob(-0.2, -0.15, 0.4, 0.3, 0.1, 0.12, 6), blob(-0.2, -0.15, -0.4, 0.3, 0.1, 0.12, 6), blob(0.35, -0.2, 0.25, 0.1, 0.12, 0.08, 6), blob(0.35, -0.2, -0.25, 0.1, 0.12, 0.08, 6)]), 'toad amphibian'); I('TURTLE', () => join([scale(hemi(1, 12), 0.7, 0.4, 0.55), move(scale(cyl(1, 0.08, 12), 0.72, 1, 0.57), 0, 0, 0), blob(0.8, 0.1, 0, 0.18, 0.13, 0.13, 6), ...[[0.4, 0.4], [0.4, -0.4], [-0.4, 0.4], [-0.4, -0.4]].map(([x, z]) => blob(x, -0.05, z, 0.15, 0.08, 0.12, 6))]), 'tortoise reptile');
I('OCTOPUS', () => join([move(scale(ball(1, 10), 0.45, 0.55, 0.45), 0, 0.75, 0), ...Array.from({ length: 8 }, (_, i) => rotY(tube(curve(8, t => [0.15 + t * 0.7, 0.4 - t * 0.45 + 0.2 * t * t, 0.25 * Math.sin(t * 4)]), j => 0.08 - j * 0.008, 4), i * 45))]), 'sea squid'); I('JELLYFISH', () => join([move(scale(hemi(1, 12), 0.6, 0.45, 0.6), 0, 0.6, 0), ...Array.from({ length: 6 }, (_, i) => rotY(tube(curve(8, t => [0.3, 0.6 - t * 1, 0.1 * Math.sin(t * 8 + i)]), 0.025, 3), i * 60))]), 'sea');
I('STARFISH', () => rotX(extrude(star(5, 1, 0.4), 0.25), 90), 'sea star'); I('CRAB', () => join([scale(ball(1, 8), 0.5, 0.18, 0.4), blob(0.45, 0.25, 0.45, 0.18, 0.1, 0.1, 6), blob(0.45, 0.25, -0.45, 0.18, 0.1, 0.1, 6), rod([0.3, 0, 0.3], [0.45, 0.25, 0.45], 0.04, 0.04, 4), rod([0.3, 0, -0.3], [0.45, 0.25, -0.45], 0.04, 0.04, 4), ...[-0.25, 0, 0.2].flatMap(x => [1, -1].map(s => tube([[x, 0, 0.3 * s], [x - 0.1, 0.1, 0.6 * s], [x - 0.15, -0.25, 0.75 * s]], 0.025, 3)))]), 'sea');
I('SNOWMAN', () => join([blob(0, 0.5, 0, 0.5), blob(0, 1.15, 0, 0.35), blob(0, 1.62, 0, 0.25), move(rotZ(cone(0.05, 0.25, 5), -90), 0.35, 1.62, 0), move(cyl(0.22, 0.04, 10), 0, 1.84, 0), move(cyl(0.15, 0.25, 10), 0, 1.97, 0)]), 'winter snow'); I('ROBOT', () => join([box(0, 1, 0, 0.7, 0.8, 0.45), box(0, 1.6, 0, 0.45, 0.35, 0.4), box(-0.18, 0.35, 0, 0.18, 0.7, 0.2), box(0.18, 0.35, 0, 0.18, 0.7, 0.2), box(-0.45, 1.05, 0, 0.15, 0.7, 0.15), box(0.45, 1.05, 0, 0.15, 0.7, 0.15), move(cyl(0.02, 0.25, 4), 0, 1.9, 0), blob(0, 2.05, 0, 0.05)]), 'android machine');
I('GHOST', () => lathe([[0, 1.4], [0.35, 1.3], [0.5, 0.9], [0.5, 0.1], [0.4, 0], [0.3, 0.1], [0.2, 0], [0, 0.1]], 10), 'spook halloween'); I('ALIEN', () => join([blob(0, 1.3, 0, 0.35, 0.45, 0.35), move(scale(ball(1, 8), 0.2, 0.45, 0.15), 0, 0.5, 0), blob(0.28, 1.3, 0.13, 0.06, 0.1, 0.08, 6), blob(0.28, 1.3, -0.13, 0.06, 0.1, 0.08, 6), rod([0, 0.75, 0.15], [0.1, 0.4, 0.45], 0.04, 0.03, 4), rod([0, 0.75, -0.15], [0.1, 0.4, -0.45], 0.04, 0.03, 4), rod([0, 0.1, 0.08], [0, -0.4, 0.12], 0.05, 0.04, 4), rod([0, 0.1, -0.08], [0, -0.4, -0.12], 0.05, 0.04, 4)]), 'martian space');
I('CATERPILLAR', () => join(Array.from({ length: 7 }, (_, i) => blob(i * 0.28 - 0.85, 0.2 + 0.06 * Math.sin(i * 1.3), 0, i === 6 ? 0.2 : 0.17, i === 6 ? 0.2 : 0.17, i === 6 ? 0.2 : 0.17, 7))), 'bug larva'); I('BAT', () => join([blob(0, 0, 0, 0.15, 0.2, 0.12, 6), ...[1, -1].map(s => extrude([[0.1 * s, 0.1], [0.9 * s, 0.25], [0.75 * s, 0], [0.6 * s, -0.1], [0.45 * s, 0], [0.3 * s, -0.12], [0.12 * s, -0.05]], 0.03)), move(cone(0.05, 0.12, 3), 0.06, 0.22, 0), move(cone(0.05, 0.12, 3), -0.06, 0.22, 0)]), 'night animal');
// ---- ABSTRACT
F('ABSTRACT');
for (const [p, q] of [[2, 3], [2, 5], [3, 2], [3, 4], [3, 5], [2, 7], [5, 2], [3, 7], [4, 3], [5, 3], [4, 5], [5, 4]]) I('TORUS KNOT ' + p + '-' + q, () => knot(p, q, p * q > 12 ? 112 : 96, p * q > 12 ? 0.12 : 0.16, p * q > 12 ? 5 : 6), 'knot loop');
I('TREFOIL', () => tube(curve(90, t => { const a = t * TAU; return [Math.sin(a) + 2 * Math.sin(2 * a), Math.cos(a) - 2 * Math.cos(2 * a), -Math.sin(3 * a)]; }, true), 0.4, 6, true), 'knot'); I('FIGURE EIGHT KNOT', () => tube(curve(110, t => { const a = t * TAU; return [(2 + Math.cos(2 * a)) * Math.cos(3 * a), (2 + Math.cos(2 * a)) * Math.sin(3 * a), Math.sin(4 * a)]; }, true), 0.35, 6, true), 'knot');
for (const [a, b, c, ph] of [[3, 2, 5, 0.7], [3, 4, 7, 0.1], [2, 3, 5, 0.3], [3, 5, 7, 0.4]]) I('LISSAJOUS ' + a + '-' + b + '-' + c, () => tube(curve(120, t => { const s = t * TAU; return [Math.cos(a * s + ph), Math.cos(b * s + ph * 2), Math.cos(c * s)]; }, true), 0.08, 5, true), 'knot curve');
I('HELIX', () => tube(curve(60, t => { const a = t * 6 * Math.PI; return [Math.cos(a) * 0.6, t * 2 - 1, Math.sin(a) * 0.6]; }), 0.1, 6), 'spiral coil'); I('SPRING', () => tube(curve(100, t => { const a = t * 12 * Math.PI; return [Math.cos(a) * 0.5, t * 2 - 1, Math.sin(a) * 0.5]; }), 0.06, 5), 'coil');
I('DOUBLE HELIX', () => join([0, Math.PI].map(o => tube(curve(50, t => { const a = t * 4 * Math.PI + o; return [Math.cos(a) * 0.5, t * 2.4 - 1.2, Math.sin(a) * 0.5]; }), 0.07, 5)).concat(Array.from({ length: 10 }, (_, i) => { const t = (i + 0.5) / 10, a = t * 4 * Math.PI; return rod([Math.cos(a) * 0.5, t * 2.4 - 1.2, Math.sin(a) * 0.5], [-Math.cos(a) * 0.5, t * 2.4 - 1.2, -Math.sin(a) * 0.5], 0.03, 0.03, 4); }))), 'dna');
I('CONE SPIRAL', () => tube(curve(70, t => { const a = t * 8 * Math.PI, r = 1 - t * 0.9; return [r * Math.cos(a), t * 1.6 - 0.8, r * Math.sin(a)]; }), i => 0.12 - i * 0.0013, 5), 'vortex whirl');
I('MOBIUS BAND', () => mobius(2, 48), 'strip twist'); I('TWISTED RING', () => mobius(3, 48, 0.35, 0.35), 'torus twist');
I('MENGER SPONGE', () => { const parts = []; for (let x = -1; x <= 1; ++x) for (let y = -1; y <= 1; ++y) for (let z = -1; z <= 1; ++z) if ([x, y, z].filter(q => q === 0).length < 2) parts.push(box(x, y, z, 1, 1, 1)); return join(parts); }, 'fractal cube'); I('SIERPINSKI 1', () => sierp(1), 'fractal tetrahedron'); I('SIERPINSKI 2', () => sierp(2), 'fractal tetrahedron'); I('SIERPINSKI 3', () => sierp(3), 'fractal tetrahedron');
I('CUBE FRAME', () => frame(solid('CUBE'), 0.08), 'wire edges lattice'); I('OCTAHEDRON FRAME', () => frame(solid('OCTAHEDRON'), 0.06), 'wire edges'); I('DODECAHEDRON FRAME', () => frame(solid('DODECAHEDRON'), 0.05), 'wire edges'); I('ICOSAHEDRON FRAME', () => frame(solid('ICOSAHEDRON'), 0.06), 'wire edges'); I('ICOSIDODECAHEDRON FRAME', () => frame(solid('ICOSIDODECAHEDRON'), 0.04), 'wire edges');
I('SPIKY BALL', () => kis(geodesic(2), 1.6), 'urchin star'); I('SPIKES', () => kis(solid('DODECAHEDRON'), 2.6), 'star burst');
for (let k = 1; k <= 6; ++k) I('BLOB ' + k, () => lumpy(100 + k, 0.9 + k * 0.1, 16, 10), 'organic lump');
for (const n of [3, 4, 5, 6]) I('TWISTED PRISM ' + n, () => twisted(n, 120, 10), 'twist tower');
I('TWISTED TOWER', () => twisted(4, 180, 12, t => 0.9 - t * 0.5), 'twist'); I('WAVY TOWER', () => twisted(6, 60, 12, t => 0.6 + 0.25 * Math.sin(t * 3 * Math.PI)), 'wave column');
I('INTERLOCKED RINGS', () => join([torus(0.7, 0.12, 20, 6), move(rotX(torus(0.7, 0.12, 20, 6), 90), 0.7, 0, 0)]), 'links'); I('BORROMEAN RINGS', () => join([0, 1, 2].map(i => { const t = scale(torus(1, 0.1, 22, 5), 1, 1, 0.6); return i === 0 ? t : i === 1 ? rotZ(rotX(t, 90), 90) : rotX(rotZ(t, 90), 90); })), 'links knot');
I('CHAIN', () => join([0, 1, 2, 3].map(i => move(i % 2 ? rotX(scale(torus(0.35, 0.07, 14, 5), 1.4, 1, 1), 90) : scale(torus(0.35, 0.07, 14, 5), 1.4, 1, 1), i * 0.75 - 1.1, 0, 0))), 'links'); I('STACKED RINGS', () => join([0, 1, 2, 3, 4].map(i => move(torus(1 - i * 0.15, 0.1, 18, 5), 0, i * 0.25, 0))), 'tower');
I('ORBITS', () => join([ball(0.3, 10), torus(0.9, 0.03, 24, 3), rotX(torus(0.9, 0.03, 24, 3), 60), rotX(torus(0.9, 0.03, 24, 3), -60)]), 'atom'); I('STAR BURST', () => join(geodesic(1).v.map(p => rod([0, 0, 0], mul(p, 1), 0.08, 0.005, 3))), 'rays');
I('CUBES', () => { const R = rng(12), parts = []; for (let i = 0; i < 12; ++i) parts.push(rotY(rotX(box((R() - 0.5) * 2, (R() - 0.5) * 2, (R() - 0.5) * 2, 0.4, 0.4, 0.4), R() * 90), R() * 90)); return join(parts); }, 'scatter'); I('LATTICE', () => { const parts = []; for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) parts.push(box(0, a, b, 2, 0.1, 0.1), box(a, 0, b, 0.1, 2, 0.1), box(a, b, 0, 0.1, 0.1, 2)); return join(parts); }, 'grid frame');
I('STAIRWAY LOOP', () => join(Array.from({ length: 16 }, (_, i) => rotY(box(0.8, Math.sin(i * TAU / 16) * 0.4, 0, 0.4, 0.1, 0.25), i * 22.5))), 'impossible'); I('KNOT BALL', () => tube(curve(140, t => { const a = t * TAU; return unit([Math.cos(5 * a) * Math.cos(2 * a) + 0.01, Math.sin(3 * a), Math.cos(5 * a) * Math.sin(2 * a)]); }, true), 0.06, 4, true), 'yarn');
// ---- PARAMETRIC
F('PARAMETRIC');
const EX = [0.2, 0.5, 1, 2, 3];
for (const e1 of EX) for (const e2 of EX) I('SUPERQUADRIC ' + e1 + ' ' + e2, () => superq(e1, e2), 'superellipsoid');
for (const [e1, e2] of [[0.3, 0.3], [0.3, 1], [1, 0.3], [1, 3], [3, 1], [3, 3]]) I('SUPERTORUS ' + e1 + ' ' + e2, () => supertorus(e1, e2), 'torus');
const HARM = [[2, 2, 2, 2, 2, 2, 2, 2], [4, 3, 2, 1, 3, 2, 1, 2], [1, 4, 3, 2, 4, 3, 2, 1], [6, 2, 1, 3, 2, 4, 6, 2], [3, 2, 3, 2, 3, 2, 3, 2], [5, 1, 2, 4, 2, 3, 1, 4], [2, 6, 4, 2, 5, 1, 3, 3], [4, 4, 4, 4, 2, 2, 2, 2]];
HARM.forEach((m, i) => I('HARMONIC ' + (i + 1), () => harmonic(m), 'spherical harmonic'));
for (let k = 1; k <= 8; ++k) I('VASE ' + k, () => lathe(Array.from({ length: 11 }, (_, i) => { const y = 1 - i / 10; return [i === 0 || i === 10 ? 0 : 0.25 + 0.2 * Math.sin(y * k * 0.9 + k) + 0.15 * Math.sin(y * 3 + k * 0.5) * (k % 2 ? 1 : -1) + 0.1, y * 2]; }), 12), 'lathe profile urn');
for (const n of [3, 4, 5, 6]) for (const d of [90, 180]) I('TWIST ' + n + ' ' + d, () => twisted(n, d, 10), 'twisted extrusion');
for (const n of [8, 12, 16, 24]) I('GEAR ' + n, () => extrude(gear(n, 0.82, 1), 0.3), 'cog wheel');
for (let k = 2; k <= 7; ++k) I('ROSE ' + k, () => extrude(Array.from({ length: k % 2 ? k * 8 : k * 16 }, (_, i) => { const t = i * TAU / (k % 2 ? k * 8 : k * 16), r = 0.25 + 0.75 * Math.abs(Math.cos(k * t / 2)); return [r * Math.cos(t), r * Math.sin(t)]; }), 0.25), 'rhodonea flower curve');
for (const [R, r] of [[1, 0.2], [1, 0.4], [1, 0.7], [1, 1]]) I('TORUS ' + r, () => torus(R, r, 18, 10), 'ring donut');
for (const n of [3, 5, 7]) I('STAR PRISM ' + n, () => extrude(star(n, 1, 0.5), 1.2), 'star column');
for (const c of [3, 5, 8]) I('SPRING ' + c, () => tube(curve(c * 14, t => { const a = t * c * TAU; return [Math.cos(a) * 0.5, t * 2 - 1, Math.sin(a) * 0.5]; }), 0.07, 5), 'coil helix');
for (const k of [2, 3, 4, 5]) I('WAVE RING ' + k, () => loops(32, 6, (u, v) => { const a = u * TAU, b = v * TAU, R = 1 + 0.12 * Math.sin(k * a); return [(R + 0.15 * Math.cos(b)) * Math.cos(a), 0.25 * Math.sin(k * a) + 0.15 * Math.sin(b), (R + 0.15 * Math.cos(b)) * Math.sin(a)]; }), 'torus wave');
for (const n of [3, 4, 6]) I('DOME ' + n, () => hull(Array.from({ length: n * 2 + 1 }, (_, k) => { const a = k * Math.PI / 2 / (n * 2); return ring(n * 4, Math.cos(a), Math.sin(a), k * Math.PI / (n * 4)); }).flat().concat([[0, 1, 0]])), 'hemisphere geodesic');
// (the makers the items above call before they are defined: hoisted)
/** a band of a square's section taken once round with a twist of s quarter turns (s = 2: a band with one side) */
function mobius(/** @type {number} */ s, /** @type {number} */ n, /** @type {number} */ w = 0.5, /** @type {number} */ t = 0.12) {
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]), sec = [[w, t], [-w, t], [-w, -t], [w, -t]];
  for (let i = 0; i < n; ++i) { const a = i * TAU / n, tw = a * s / 4, c = Math.cos(tw), sn = Math.sin(tw); for (const q of sec) { const r = 1 + q[0] * c - q[1] * sn, y = q[0] * sn + q[1] * c; v.push([r * Math.cos(a), y, r * Math.sin(a)]); } }
  for (let i = 0; i < n; ++i) { const i2 = (i + 1) % n, sh = i2 === 0 ? s % 4 : 0; for (let k = 0; k < 4; ++k) { const k2 = (k + 1) % 4; f.push([i * 4 + k, i * 4 + k2, i2 * 4 + (k2 + sh) % 4, i2 * 4 + (k + sh) % 4]); } }
  return orient(mesh(v, f));
}
function sierp(/** @type {number} */ k) { const T = SOLIDS.TETRAHEDRON(); let list = [T]; for (let i = 0; i < k; ++i) list = list.flatMap(t => t.map(c => t.map(p => mul(add3(p, c), 0.5)))); return join(list.map(t => hull(t))); }
// ======================================================================= the library, read
const byId = new Map(ITEMS.map(it => [it.id, it]));
LIB.items = () => ITEMS;
LIB.get = (/** @type {string} */ id) => byId.get(String(id || '').toUpperCase()) || null;
LIB.inFolder = (/** @type {string} */ folder) => ITEMS.filter(it => it.folder === folder);
// what matches the words (every word in the name or what it is tagged with), in a folder or in all
LIB.find = (/** @type {string} */ q, /** @type {string | null} */ folder) => {
  const words = String(q || '').toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return folder ? LIB.inFolder(folder) : ITEMS.slice();
  return ITEMS.filter(it => (!folder || it.folder === folder) && words.every(w => (it.name + ' ' + it.tags.toUpperCase() + ' ' + it.folder).split(/[\s&]+/).some(x => x.startsWith(w))));
};
/** @type {Map<string, Mesh>} */ const built = new Map();
// an item's mesh, made once: fitted to the ball (a kind of SOLID's own: as that kind draws it)
LIB.mesh = (/** @type {string} */ id) => {
  const it = LIB.get(id); if (!it) return null;
  let m = built.get(it.id); if (m) return m;
  if (it.as) { const sm = SO.mesh(MO.defShape(it.as.kind, { n: it.as.n || 12, text: it.as.text || '' })); m = mesh(sm.v, sm.f); }
  else m = LIB.fit(splitBig(/** @type {() => Mesh} */ (it.make)()));
  built.set(it.id, m); return m;
};
// a mesh with its middle at 0 and its furthest corner 1 away; the corners no face uses left out
LIB.fit = (/** @type {Mesh} */ m) => {
  const use = new Map(), v = /** @type {V3[]} */ ([]); const f = m.f.filter(q => q.length >= 3).map(q => q.map(i => { if (!use.has(i)) { use.set(i, v.length); v.push(m.v[i]); } return use.get(i); }));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of v) for (let k = 0; k < 3; ++k) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const c = lo.map((q, k) => (q + hi[k]) / 2); let r = 1e-9; for (const p of v) r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
  return mesh(v.map(p => [(p[0] - c[0]) / r, (p[1] - c[1]) / r, (p[2] - c[2]) / r]), f);
};
LIB.tris = (/** @type {Mesh} */ m) => m.f.reduce((s, q) => s + q.length - 2, 0);
// what is wrong with a mesh for the chip, in words ([]: nothing). closed: every edge met twice, once each way round
LIB.check = (/** @type {Mesh} */ m, /** @type {{ closed?: boolean }} */ o = {}) => {
  const out = [], L = MO.LIMITS;
  if (m.v.length > LIB.MAX.verts || m.v.length > L.verts) out.push(m.v.length + ' corners');
  if (LIB.tris(m) > LIB.MAX.tris || m.f.length > L.faces) out.push(LIB.tris(m) + ' triangles');
  if (m.f.some(q => q.length < 3 || q.length > L.faceN)) out.push('a face of ' + Math.max(...m.f.map(q => q.length)) + ' corners');
  if (m.v.some(p => p.some(q => !isFinite(q)) || len(p) > 1.0001)) out.push('a corner outside the ball');
  if (m.f.some(q => q.some(i => !(i >= 0 && i < m.v.length)))) out.push('a face with a corner that is not there');
  if (o.closed !== false) { const e = new Map(); for (const q of m.f) for (let i = 0; i < q.length; ++i) { const k = q[i] + ':' + q[(i + 1) % q.length]; e.set(k, (e.get(k) || 0) + 1); }
    let open = 0; for (const [k, n] of e) { const [a, b] = k.split(':'); if (n !== (e.get(b + ':' + a) || 0)) open++; } if (open) out.push(open + ' edges not closed'); }
  if (volume(m) <= 0) out.push('inside out');
  return out;
};
// ======================================================================= a model of one's own: OBJ or STL, thinned
/** an OBJ's or an STL's (ASCII or binary) corners and faces; null: neither */
LIB.parse = (/** @type {string} */ name, /** @type {Uint8Array} */ bytes) => {
  const ext = (/\.([a-z0-9]+)$/i.exec(name || '') || ['', ''])[1].toLowerCase();
  const text = () => { let s = ''; for (let i = 0; i < bytes.length; i += 65536) s += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(i, i + 65536))); return s; };
  if (ext === 'stl' || (ext !== 'obj' && bytes.length > 84 && bytes.length === 84 + 50 * new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true))) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length >= 84 ? dv.getUint32(80, true) : 0, v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
    if (n && bytes.length === 84 + n * 50) { for (let i = 0; i < n; ++i) { const o = 84 + i * 50 + 12, q = []; for (let k = 0; k < 3; ++k) { q.push(v.length); v.push([dv.getFloat32(o + k * 12, true), dv.getFloat32(o + k * 12 + 4, true), dv.getFloat32(o + k * 12 + 8, true)]); } f.push(q); } return weld(mesh(v, f)); }
    const s = text(), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g; let mt, q = [];
    while ((mt = re.exec(s))) { q.push(v.length); v.push([+mt[1], +mt[2], +mt[3]]); if (q.length === 3) { f.push(q); q = []; } }
    return f.length ? weld(mesh(v, f)) : null;
  }
  const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]);
  for (const line of text().split(/\r?\n/)) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'v' && w.length >= 4) v.push([+w[1] || 0, +w[2] || 0, +w[3] || 0]);
    else if (w[0] === 'f' && w.length >= 4) { const q = w.slice(1).map(t => { const k = parseInt(t.split('/')[0], 10); return k < 0 ? v.length + k : k - 1; }).filter(k => k >= 0 && k < v.length); for (let i = 1; i + 1 < q.length; ++i) f.push([q[0], q[i], q[i + 1]]); }
  }
  return f.length ? mesh(v, f) : null;
};
// (an STL's triangles each have their own corners: the same places made one corner)
const weld = (/** @type {Mesh} */ m) => { const at = new Map(), v = /** @type {V3[]} */ ([]); const f = m.f.map(q => q.map(i => { const p = m.v[i], k = p.map(x => Math.round(x * 1e5)).join(','); if (!at.has(k)) { at.set(k, v.length); v.push(p); } return at.get(k); })); return mesh(v, f); };
// a mesh thinned to at most o.verts corners and o.tris triangles: the corners in a grid's cell made one (each cell's
// average), the grid coarser until it fits; faces left with fewer than three corners dropped
LIB.decimate = (/** @type {Mesh} */ m0, /** @type {{ verts: number, tris: number }} */ o = LIB.IMPORT) => {
  const m = LIB.fit(mesh(m0.v, m0.f.flatMap(q => { const out = []; for (let i = 1; i + 1 < q.length; ++i) out.push([q[0], q[i], q[i + 1]]); return out; })));
  let g = 64, out = m;
  while (g >= 2) {
    if (out.v.length <= o.verts && out.f.length <= o.tris) break;
    const cell = new Map(), sum = /** @type {number[][]} */ ([]), idx = m.v.map(p => { const k = p.map(x => Math.min(g - 1, Math.floor((x + 1) / 2 * g))).join(','); if (!cell.has(k)) { cell.set(k, sum.length); sum.push([0, 0, 0, 0]); } const c = sum[cell.get(k)]; c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; c[3]++; return cell.get(k); });
    const seen = new Set(), f = /** @type {number[][]} */ ([]);
    for (const q of m.f) { const t = q.map(i => idx[i]); if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; const key = t.slice().sort((a, b) => a - b).join(','); if (seen.has(key)) continue; seen.add(key); f.push(t); }
    out = LIB.fit(mesh(sum.map(c => [c[0] / c[3], c[1] / c[3], c[2] / c[3]]), f));
    g = Math.floor(g * 0.8);
  }
  return out;
};
// the compact form a song keeps: corners as three signed bytes (the ball's radius 127), faces as three corners of two
// bytes each, base64; a count of each first
LIB.pack = (/** @type {Mesh} */ m) => {
  const nf = m.f.length, b = new Uint8Array(4 + m.v.length * 3 + nf * 6); b[0] = m.v.length & 255; b[1] = m.v.length >> 8; b[2] = nf & 255; b[3] = nf >> 8;
  let o = 4; for (const p of m.v) for (let k = 0; k < 3; ++k) b[o++] = Math.max(-127, Math.min(127, Math.round(p[k] * 127))) & 255;
  for (const q of m.f) for (let k = 0; k < 3; ++k) { b[o++] = q[k] & 255; b[o++] = q[k] >> 8; }
  let s = ''; for (let i = 0; i < b.length; ++i) s += String.fromCharCode(b[i]);
  return btoa(s);
};
LIB.unpack = (/** @type {string} */ s) => {
  try {
    const raw = atob(String(s || '')), b = Uint8Array.from(raw, c => c.charCodeAt(0));
    const nv = b[0] | (b[1] << 8), nf = b[2] | (b[3] << 8); if (b.length !== 4 + nv * 3 + nf * 6 || !nv || !nf) return null;
    const v = /** @type {V3[]} */ ([]), f = /** @type {number[][]} */ ([]); let o = 4;
    for (let i = 0; i < nv; ++i) { const p = []; for (let k = 0; k < 3; ++k) { const x = b[o++]; p.push((x > 127 ? x - 256 : x) / 127); } v.push(/** @type {V3} */ (p)); }
    for (let i = 0; i < nf; ++i) { const q = []; for (let k = 0; k < 3; ++k) { q.push(b[o] | (b[o + 1] << 8)); o += 2; } if (q.every(x => x < nv)) f.push(q); }
    return mesh(v, f);
  } catch (e) { return null; }
};
// ======================================================================= a thumbnail
// an item drawn small: w x h RGBA bytes (no key: what is not the solid is clear), turned a little and lit from the
// upper left, in the amber the machine picks with; made once an item and size
/** @type {Map<string, Uint8ClampedArray>} */ const thumbs = new Map();
LIB.thumb = (/** @type {string} */ id, /** @type {number} */ w, /** @type {number} */ h) => {
  const key = id + ':' + w + 'x' + h; let t = thumbs.get(key); if (t) return t;
  const m = LIB.mesh(id); t = new Uint8ClampedArray(w * h * 4); if (!m) return t;
  const ca = Math.cos(0.6), sa = Math.sin(0.6), cb = Math.cos(-0.4), sb = Math.sin(-0.4);
  const P = m.v.map(p => { const x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca, y = p[1] * cb - z * sb, z2 = p[1] * sb + z * cb; return [x, y, z2]; });
  const k = Math.min(w, h) * 0.46, cx = w / 2, cy = h / 2, zb = new Float32Array(w * h).fill(1e9), L = unit([-0.5, 0.7, -0.6]); // (seen as the chip sees the stage: from in front, z going away)
  for (const q of m.f) for (let i = 1; i + 1 < q.length; ++i) {
    const a = P[q[0]], b = P[q[i]], c = P[q[i + 1]], n = unit(cross(sub(b, a), sub(c, a))); if (n[2] >= 0) continue;
    const lit = 0.3 + 0.7 * Math.max(0, dot(n, L)), sx = [a, b, c].map(p => cx + p[0] * k), sy = [a, b, c].map(p => cy - p[1] * k);
    const x0 = Math.max(0, Math.floor(Math.min(...sx))), x1 = Math.min(w - 1, Math.ceil(Math.max(...sx))), y0 = Math.max(0, Math.floor(Math.min(...sy))), y1 = Math.min(h - 1, Math.ceil(Math.max(...sy)));
    const ar = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sy[1] - sy[0]) * (sx[2] - sx[0]); if (Math.abs(ar) < 1e-9) continue;
    for (let y = y0; y <= y1; ++y) for (let x = x0; x <= x1; ++x) {
      const px = x + 0.5, py = y + 0.5, e0 = ((sx[1] - px) * (sy[2] - py) - (sy[1] - py) * (sx[2] - px)) / ar, e1 = ((sx[2] - px) * (sy[0] - py) - (sy[2] - py) * (sx[0] - px)) / ar, e2 = 1 - e0 - e1;
      if (e0 < 0 || e1 < 0 || e2 < 0) continue;
      const z = e0 * a[2] + e1 * b[2] + e2 * c[2], j = y * w + x; if (z >= zb[j]) continue; zb[j] = z;
      t[j * 4] = 255 * lit; t[j * 4 + 1] = 186 * lit; t[j * 4 + 2] = 64 * lit; t[j * 4 + 3] = 255;
    }
  }
  if (thumbs.size > 400) thumbs.delete(/** @type {string} */ (thumbs.keys().next().value));
  thumbs.set(key, t); return t;
};
LIB.thumbReady = (/** @type {string} */ id, /** @type {number} */ w, /** @type {number} */ h) => thumbs.has(id + ':' + w + 'x' + h);
root.S88SolidLib = LIB;
if (typeof module !== 'undefined' && module.exports) module.exports = LIB;
})(typeof window !== 'undefined' ? window : globalThis);
