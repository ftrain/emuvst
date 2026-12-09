// STELLATE 88 page: TABLE. Wavetables you can see: the frames in a strip; the set as a waterfall
// in 3D with the in-between waves faint, so the interpolation shows, and the wave at the live
// position moving through it; the set as a cube (dims [nx, ny, nz]) you turn by dragging, with
// the eight frames around the point lit by their weights; a frame drawn with the mouse or built
// from harmonics. AUTOMORPH is a tool: aim (the pointer becomes a bullseye), click frames, and the
// operator morphs through them, the path drawn dotted with the time of each leg. Drawn sets live
// in song.tables. Paul: "I want to see a wavetable moving and see it in 3d and understand how it
// interpolates ... a 3D wavetable cube -- X, Y, and Z -- that I can rotate."
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, Doc = window.S88Doc;
const rnd = (r, n) => Math.floor(r() * n);
const clamp = Host.clamp;
// (no tab: TABLE opens from a TABLE operator on SOUND, or a track's cube on ARRANGE; SOUND is its parent, back is Esc)
V.add({ key: 'table', name: 'TABLE', icon: 'pTable', parent: 'sound', tip: 'Draw wavetables and set the automorph path', draw });
const TOOLS = [{ icon: 'smooth16', tip: 'Smooth brush' }, { icon: 'step16', tip: 'Steps: sixteen flat steps' }, { icon: 'pencil16', tip: 'Pencil' }];
const SHAPES = { SINE: i => Math.sin(i / 256 * 2 * Math.PI), SAW: i => 1 - i / 128, SQUARE: i => i < 128 ? 1 : -1, TRIANGLE: i => i < 64 ? i / 64 : i < 192 ? 2 - i / 64 : i / 64 - 4, NOISE: () => Math.random() * 2 - 1 };
const VIEWS = [{ label: 'DRAW', icon: 'pencil16', tip: 'Draw a frame, or build it from harmonics' }, { label: '3D', icon: 'waterfall16', tip: 'All frames as a waterfall' }, { label: 'CUBE', icon: 'cube16', tip: 'The frames as a cube you turn' },
  { label: 'GRID', icon: 'grid16', tip: 'The frames flat, a layer at a time: click to move, aim to add a point' }];
const LOOPS = ['ONCE', 'LOOP', 'BACK AND FORTH'];
const SYNC_BEATS = [0, 16, 8, 4, 2, 1, 0.5, 0.25, 0.125, 2 / 3, 1 / 3, 1 / 6, 0.75];
const T = U.table; // the store's (ui/os/core/state.js): set, frame, view, tool, rotation, aiming

function sets() { return D.tableSets(M.song); }
function curOp() { const pt = V.patch(); return pt.ops[U.op]; }
const opPath = () => { const t = U.track, tr = M.song.tracks[t]; return (tr.mode === 3 ? ['tracks', t, 'kit', Math.min(U.pad, (tr.kit || []).length - 1)] : ['tracks', t, 'patch']).concat('ops', U.op); };
const userIdx = set => set && set.user ? M.song.tables.indexOf(set.user) : -1; // (a set not the song's: none)
const run = (ops, label, merge) => ops.length ? Doc.dispatch(ops, { label: label || 'TABLE', merge }) : false;
function isTableOp(op) { return op && op.type === 'TABLE'; }
// a set's shape: [nx, ny, nz], frames = nx·ny·nz; a set without dims is a row of frames
function dimsOf(set) {
  const n = set.frames.length, src = set.cube ? set : set.rom ? (D.romTables().find(s => s.name === set.name) || {}) : set.user || {}; // (a song's cube: its own dims, section 46)
  const d = src.dims;
  if (Array.isArray(d) && d.length === 3 && d[0] * d[1] * d[2] === n) return d.map(v => Math.max(1, v | 0));
  return [Math.max(1, n), 1, 1];
}
V.tableDims = dimsOf;
const isCube = d => d[1] > 1 || d[2] > 1;
// ======================================================================= the axes, named (spec 38)
// What grows along each axis, a word: a factory cube says (tables.json's axes); any other set is named from its frames'
// spectra: the brightness (the centroid of harmonics 1 to 32), the odd harmonics' share (hollow), the top's share above
// the eighth (grit), how many harmonics there are; the largest change along the axis names it (BRIGHTER or DARKER,
// HOLLOW or FULLER, GRIT or SMOOTHER, HARMONICS or PURER); a change of shape with the same spectrum is PHASE.
const AXCACHE = new Map();
function spectrum(f) {
  const H = [];
  for (let k = 1; k <= 32; ++k) { let re = 0, im = 0; for (let i = 0; i < 256; i += 2) { const a = 2 * Math.PI * k * i / 256; re += f[i] * Math.cos(a); im += f[i] * Math.sin(a); } H.push(re * re + im * im); }
  const tot = H.reduce((a, b) => a + b, 0) + 1e-12, top = Math.max(...H);
  return { cen: H.reduce((a, e, i) => a + (i + 1) * e, 0) / tot, odd: H.reduce((a, e, i) => a + (i % 2 === 0 ? e : 0), 0) / tot,
    high: H.slice(8).reduce((a, b) => a + b, 0) / tot, count: H.filter(e => e > top * 0.01).length };
}
function deriveAxes(set, d) {
  const F = set.frames.map(spectrum), names = [null, null, null], used = new Set();
  for (let a = 0; a < 3; ++a) {
    if (d[a] < 2) continue;
    const mean = idx => { const fs = F.filter((_, f) => fCoord(d, f)[a] === idx), n = fs.length || 1; return ['cen', 'odd', 'high', 'count'].reduce((o, k) => { o[k] = fs.reduce((s2, q) => s2 + q[k], 0) / n; return o; }, {}); };
    const p = mean(0), q = mean(d[a] - 1);
    const cands = /** @type {any[]} */ ([['BRIGHTER', 'DARKER', (q.cen - p.cen) / Math.max(1, (p.cen + q.cen) / 2)], ['HOLLOW', 'FULLER', (q.odd - p.odd) * 1.5],
      ['GRIT', 'SMOOTHER', (q.high - p.high) * 2], ['HARMONICS', 'PURER', (q.count - p.count) / 10]]).map(([up, dn, sc]) => [sc >= 0 ? up : dn, Math.abs(sc)]).sort((x, y) => y[1] - x[1]);
    const pick = cands.find(([nm, sc]) => sc > 0.12 && !used.has(nm));
    let nm = pick ? pick[0] : null;
    if (!nm) { const f0 = set.frames[fIndex(d, 0, 0, 0)], f1 = set.frames[fIndex(d, a === 0 ? d[0] - 1 : 0, a === 1 ? d[1] - 1 : 0, a === 2 ? d[2] - 1 : 0)]; let df = 0; for (let i = 0; i < 256; ++i) df += Math.abs(f0[i] - f1[i]); nm = df / 256 > 0.15 && !used.has('PHASE') ? 'PHASE' : 'MORPH'; }
    if (used.has(nm)) nm += ' ' + 'XYZ'[a];
    used.add(nm); names[a] = nm;
  }
  return names;
}
function axesOf(set) {
  const d = dimsOf(set), rom = set.rom ? D.romTables().find(s => s.name === set.name) : null;
  let sum = 0; set.frames.forEach((f, i) => { sum += (f[0] + f[64] * 3 + f[128] * 5 + f[200] * 7) * (i + 1); });
  const key = set.name + ':' + d.join('x') + ':' + sum.toFixed(4);
  if (AXCACHE.has(key)) return AXCACHE.get(key);
  const out = rom && Array.isArray(rom.axes) && rom.axes.length === 3 ? rom.axes.map((nm, a) => d[a] > 1 ? String(nm).toUpperCase() : null) : deriveAxes(set, d);
  if (AXCACHE.size > 200) AXCACHE.clear();
  AXCACHE.set(key, out); return out;
}
// an axis's name on the screen: its word, or X Y Z where it has none (a flat axis)
const axisName = (set, a) => axesOf(set)[a] || 'XYZ'[a];
V.tableAxes = axesOf;
const fIndex = (d, i, j, k) => i + d[0] * (j + d[1] * k);
const fCoord = (d, f) => [f % d[0], Math.floor(f / d[0]) % d[1], Math.floor(f / (d[0] * d[1]))];
// a new user set's name: USER n, the first n no set has (after a delete the count alone repeats one)
const userName = s => { const have = new Set((s.tables || []).map(t => t && t.name)); let n = (s.tables || []).length + 1; while (have.has('USER ' + n)) ++n; return 'USER ' + n; };
// a user set to draw in: drawing on a ROM set copies it first
function editable(set, merge) {
  if (!set.rom && set.user) return set; // (a set the song does not hold, a card's: copied too)
  { const d = dimsOf(set); if (set.frames.length > 64 || (isCube(d) && d.some(n => n > 4))) { Host.say(set.name + ' is too big to copy into the song: it stays as it is'); return set; } } // (the schema's most: 64 frames, a 4x4x4 cube)
  const s = M.song, name = userName(s);
  if (s.tables.length >= 64) { const u = sets().filter(x => !x.rom).pop(); T.set = sets().indexOf(u); Host.say('No room for another set. Drawing in ' + u.name); return u; } // (64 sets: the schema's most)
  const u = { name, frames: set.frames.map(f => D.frameToB64(f)) }; const d = dimsOf(set); if (isCube(d)) u.dims = d.slice();
  const ops = [O.insert(['tables'], s.tables.length, u)], op = curOp();
  if (isTableOp(op) && op.table === set.name) ops.push(O.set(opPath().concat('table'), name));
  run(ops, 'DRAW', merge); T.set = sets().findIndex(x => x.name === name);
  Host.say(set.name + ' is read-only. Drawing in a copy, ' + name);
  return sets()[T.set];
}
// a frame, written: an op on the song's set (a drag's writes are one undo step)
function writeFrame(set, k, f, merge) { const i = userIdx(set); if (i < 0) return; run([O.set(['tables', i, 'frames', k], D.frameToB64(f))], 'DRAW', merge); }
const frameOps = (set, fn) => { const i = userIdx(set); if (i < 0) return []; const a = set.user.frames.slice(); const r = fn(a); return [O.set(['tables', i, 'frames'], r || a)]; };
const morphPath = () => opPath().concat('morph');
const setMorph = (m, merge) => run([O.set(morphPath(), m)], 'AUTOMORPH', merge);

// ======================================================================= interpolation: what the operator hears
// trilinear between the eight frames around a point (lattice units); returns the wave and the corners with their weights
function corners(d, X, Y, Z) {
  const out = new Map(), ax = [[X, d[0]], [Y, d[1]], [Z, d[2]]].map(([v, n]) => { v = clamp(v, 0, n - 1); const i0 = Math.min(n - 1, Math.floor(v)), i1 = Math.min(n - 1, i0 + 1); return [i0, i1, v - i0]; });
  for (let c = 0; c < 8; ++c) {
    const p = [0, 1, 2].map(a => (c >> a) & 1), w = p.reduce((m, b, a) => m * (b ? ax[a][2] : 1 - ax[a][2]), 1);
    if (w <= 0) continue;
    const f = fIndex(d, ax[0][p[0]], ax[1][p[1]], ax[2][p[2]]); out.set(f, (out.get(f) || 0) + w);
  }
  return out;
}
function waveAt(set, d, X, Y, Z) {
  const out = new Float32Array(256);
  for (const [f, w] of corners(d, X, Y, Z)) { const fr = set.frames[f]; if (fr) for (let i = 0; i < 256; ++i) out[i] += fr[i] * w; }
  return out;
}
// the operator's base position, in lattice units
const basePos = (op, d) => [(op.pos || 0) / 127 * (d[0] - 1), (op.posY || 0) / 127 * (d[1] - 1), (op.posZ || 0) / 127 * (d[2] - 1)];
const stagePoint = (st, d) => st.x != null ? [st.x / 127 * (d[0] - 1), (st.y || 0) / 127 * (d[1] - 1), (st.z || 0) / 127 * (d[2] - 1)] : fCoord(d, clamp(st.to | 0, 0, d[0] * d[1] * d[2] - 1));
// where the morph starts, in lattice units: a frame (from: its index) or a point on a cube (from: {x, y, z} 0..127)
const fromPoint = (m, d) => m.from && typeof m.from === 'object' ? stagePoint(m.from, d) : fCoord(d, clamp(m.from | 0, 0, d[0] * d[1] * d[2] - 1));
const fromXYZ = (m, d) => { const p = fromPoint(m, d); return p.map((v, a) => d[a] > 1 ? Math.round(v / (d[a] - 1) * 127) : 0); };
const legMs = st => st.sync ? SYNC_BEATS[st.sync] * 60000 / (M.song.bpm || 120) : st.time || 1;
// the morph's path: points in lattice units, and the time of each leg
function pathOf(op, d) {
  const m = op.morph; if (!m || !m.stages || !m.stages.length) return null;
  const pts = [fromPoint(m, d)];
  for (const st of m.stages) pts.push(stagePoint(st, d));
  return { pts, ms: m.stages.map(legMs) };
}
// where the operator is now: the engine says (status tablePos), else the morph played here
function livePos(op, d) {
  const st = M.status && M.status.tablePos && M.status.tablePos[U.track];
  if (Array.isArray(st) && st.length >= 1) {
    const frac = st.every(v => v >= 0 && v <= 1) && st.some(v => v % 1 !== 0);
    return [0, 1, 2].map(a => (frac ? (st[a] || 0) : (st[a] || 0) / 127) * (d[a] - 1));
  }
  const p = pathOf(op, d);
  if (!p || !op.morph.on) return basePos(op, d);
  const total = p.ms.reduce((a, b) => a + b, 0), loop = op.morph.loop || 0, now = K.now();
  let t;
  if (loop === 2) { const ph = now % (2 * total); t = ph < total ? ph : 2 * total - ph; }
  else if (loop === 1) t = now % total;
  else t = Math.min(total, now % (total + 1200)); // ONCE: run, rest at the end, again (so you can watch it)
  let at = 0;
  for (let k = 0; k < p.ms.length; ++k) { if (t <= at + p.ms[k]) { const u = (t - at) / p.ms[k]; return [0, 1, 2].map(a => p.pts[k][a] + (p.pts[k + 1][a] - p.pts[k][a]) * u); } at += p.ms[k]; }
  return p.pts[p.pts.length - 1];
}

// ======================================================================= the automorph, as a gesture
function newMorph() { return { on: 1, from: 0, stages: [], loop: 0 }; }
// MORPH's second mode (14.8): the AUTOMORPH path. Aiming makes it the operator's MORPH (an envelope's settings kept for later)
const isAuto = m => !!(m && m.on && m.mode !== 'ENV');
const asAuto = (old, m) => { if (old) for (const k of ['env', 'depth', 'axis']) if (old[k] != null) m[k] = old[k]; m.on = 1; m.mode = 'AUTO'; return m; };
// aim at a frame: the first click starts from where the operator is; a click on the last point takes it back
function aimAt(f) {
  const op = curOp(); if (!isTableOp(op)) { Host.say('Operator ' + 'ABCD'[U.op] + ' is not a TABLE operator'); return; }
  const set = sets()[T.set], d = dimsOf(set);
  if (op.table !== set.name) run([O.set(opPath().concat('table'), set.name)]);
  let m = op.morph ? O.clone(op.morph) : null;
  if (!isAuto(m) || T.fresh) { // (a frame past 64, as in a resampled cube's 256: a point instead)
    const b = basePos(op, d), fi = fIndex(d, Math.round(b[0]), Math.round(b[1]), Math.round(b[2]));
    const from = fi <= 63 ? fi : { x: d[0] > 1 ? Math.round(b[0] / (d[0] - 1) * 127) : 0, y: d[1] > 1 ? Math.round(b[1] / (d[1] - 1) * 127) : 0, z: d[2] > 1 ? Math.round(b[2] / (d[2] - 1) * 127) : 0 };
    m = asAuto(m, Object.assign(newMorph(), { loop: m ? m.loop || 0 : 0, from })); T.fresh = false; }
  const last = m.stages[m.stages.length - 1];
  const same = st => st && (st.x != null ? fIndex(d, ...stagePoint(st, d).map(Math.round)) === f : st.to === f);
  if (same(last)) { m.stages.pop(); setMorph(m); Host.say('Took back the last leg'); return; }
  if (m.stages.length >= 8) { Host.say('The path is full: eight legs at most'); return; }
  const t = last ? last.time || 400 : 400;
  if (isCube(d)) { const [i, j, k] = fCoord(d, f); m.stages.push({ x: Math.round(i / Math.max(1, d[0] - 1) * 127), y: Math.round(j / Math.max(1, d[1] - 1) * 127), z: Math.round(k / Math.max(1, d[2] - 1) * 127), time: t, sync: 0 }); }
  else m.stages.push({ to: f, time: t, sync: 0 });
  m.on = 1; m.mode = 'AUTO'; setMorph(m);
  Host.say('Morph to frame ' + (f + 1) + ' in ' + K.ms(t));
}
function frameMenu(f, x, y) {
  const items = [{ cmd: 'table.drawFrame', args: { f } }, { cmd: 'table.morphTo', args: { f } }, { cmd: 'table.playFrom', args: { f } }];
  C.exec('menu.frame', { open: () => K.openMenu('tb.fmenu', x, y, 170, items.map(it => Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => C.exec(items[i].cmd, items[i].args), null, 'menu.frame') });
}
// a frame's region: select (or aim), and its menu on a right click
function frameHit(id, f, x, y, w, h, tip) {
  K.region(x, y, w, h, { id, cursor: T.aim ? 'bullseye' : 'finger', cmds: ['table.frame', 'table.aimAt', 'menu.frame'], tip: T.aim ? 'Morph to frame ' + (f + 1) : tip,
    down: (mx, my, e) => { if (e && e.button === 2) { K.drag = null; frameMenu(f, mx, my); } },
    click: () => C.exec(T.aim ? 'table.aimAt' : 'table.frame', { f }), hwheel: px => { if (framesBar) framesBar.hwheel(px); } });
}
let framesBar = null; // the strip's scroll bar, when its frames take more than a page (a trackpad on a frame moves it)
// the path drawn over any view: dotted, a time on each leg you drag to change it
function drawPath(op, d, toXY, idp, clipR, noTimes) {
  const p = pathOf(op, d); if (!p) return;
  const on = op.morph.on, xy = p.pts.map(toXY);
  G.dots(xy, on ? 'amber' : 'wellDim', 2, 2, 1);
  xy.forEach(([px, py], k) => { G.fill(px - 2, py - 2, 5, 5, k === 0 ? 'white' : on ? 'amber' : 'wellDim'); G.frame(px - 3, py - 3, 7, 7, 'black'); });
  if (noTimes) return; // (LO-RES's GRID: the legs' times are on MORPH, finger-sized)
  p.ms.forEach((ms, k) => {
    const st = op.morph.stages[k], [ax, ay] = xy[k], [bx, by] = xy[k + 1], s = st.sync ? D.SYNCS[st.sync] : K.ms(st.time || 0);
    const tw = Math.ceil(G.tw(s, 'small')) + 6, lx = Math.round((ax + bx) / 2 - tw / 2), ly = Math.round((ay + by) / 2 - 12);
    if (clipR && (lx < clipR.x || lx + tw > clipR.x + clipR.w || ly < clipR.y || ly + 10 > clipR.y + clipR.h)) return;
    G.fill(lx, ly, tw, 10, on ? 'amber' : 'g8'); G.frame(lx - 1, ly - 1, tw + 2, 12, 'black');
    K.label(idp + '.tl' + k, lx + 3, ly + 5, tw - 4, s, 'ink', 'small');
    K.region(lx - 1, ly - 1, tw + 2, 12, { id: idp + '.leg' + k, float: true, cursor: 'ew', cmd: 'morph.leg', tip: 'Leg ' + (k + 1) + ': ' + s + '. Drag across to change its time',
      move: (mx, my, dx) => { const dd = K.drag; dd.acc += dx; const steps = Math.trunc(dd.acc / 4); if (!steps) return; dd.acc -= steps * 4; C.exec('morph.leg', { k, steps }, { merge: 'drag:' + dd.t0 }); } });
  });
}


// ======================================================================= the commands
const cubeNeeds = () => !isTableOp(curOp()) ? ['op.kind', { k: U.op, type: 'TABLE' }] : U.page !== 'table' ? ['go.table', {}] : !isCube(dimsOf(curSet())) ? ['table.newCube', { size: 2 }] : null;
const curSet = () => sets()[clamp(T.set, 0, sets().length - 1)];
const playsSet = () => { const op = curOp(); return isTableOp(op) && op.table === curSet().name; };
const morphOf = () => { const op = curOp(); return isTableOp(op) && op.morph ? op.morph : null; };
const legArgs = (c, r) => { const m = morphOf(); return m && m.stages.length ? { k: rnd(r, m.stages.length) } : null; };
const fArgs = (c, r) => ({ f: rnd(r, curSet().frames.length) });
const userSet = () => !curSet().rom && !isCube(dimsOf(curSet()));
const fitsUser = set => !!set && set.frames.length <= 64 && dimsOf(set).every(v => v <= 4); // (what a song's own set may hold: the kernel's schema)
C.defs('table', [
  { id: 'table.set', args: { value: 'int' }, label: 'A WAVETABLE SET', noIcon: 'a choice', tip: 'Wavetable set', gen: (c, r) => ({ value: rnd(r, sets().length) }), run: (c, a) => { T.set = clamp(a.value | 0, 0, sets().length - 1); T.frame = 0; T.page = 0; } },
  { id: 'table.new', args: {}, label: 'A NEW SET', icon: 'plus', when: c => c.s.tables.length < 64, tip: 'New set with one sine frame', gen: () => ({}),
    run: c => { const ops = [O.insert(['tables'], c.s.tables.length, { name: userName(c.s), frames: [D.frameToB64(Float32Array.from({ length: 256 }, (_, i) => SHAPES.SINE(i)))] })]; setTimeout0(() => { T.set = sets().length - 1; T.frame = 0; }); return ops; } },
  { id: 'table.copy', args: {}, label: 'COPY THE SET', icon: 'dup', when: c => c.s.tables.length < 64 && fitsUser(curSet()), needs: () => fitsUser(curSet()) ? null : ['table.set', { value: Math.max(0, sets().findIndex(fitsUser)) }],
    tip: () => fitsUser(curSet()) ? 'Copy this set to a new user set' : 'Too big to copy: a song\'s own set holds 64 frames, 4 a side', gen: () => ({}),
    run: c => { const set = curSet(), d = dimsOf(set), u = { name: userName(c.s), frames: set.frames.map(f => D.frameToB64(f)) }; if (isCube(d)) u.dims = d.slice(); setTimeout0(() => { T.set = sets().length - 1; }); return [O.insert(['tables'], c.s.tables.length, u)]; } },
  { id: 'table.rename', args: { value: 'str' }, label: 'RENAME THE SET', icon: 'rename', when: () => !curSet().rom, tip: 'Set name', gen: (c, r) => ({ value: 'SET ' + rnd(r, 99) }),
    run: (c, a) => { const set = curSet(), i = userIdx(set), old = set.user.name, v = String(a.value).slice(0, 10); if (!v || v === old || c.s.tables.some(t => t.name === v)) return []; const ops = [O.set(['tables', i, 'name'], v)];
      c.s.tracks.forEach((t, ti) => [['patch', t.patch]].concat((t.kit || []).map((p, k) => [['kit', k], p])).forEach(([w, p]) => { if (p) p.ops.forEach((o, k) => { if (o.table === old) ops.push(O.set(['tracks', ti].concat(w, 'ops', k, 'table'), v)); }); })); return ops; } },
  { id: 'table.delete', args: {}, label: 'DELETE THE SET', icon: 'trash', when: () => !curSet().rom, tip: 'Delete this set', gen: () => ({}), run: () => { const i = userIdx(curSet()); T.set = 0; return [O.remove(['tables'], i)]; } },
  { id: 'table.use', args: {}, label: 'PLAY ON THE OPERATOR', icon: 'link', on: () => playsSet(), tip: () => 'Use this set on operator ' + 'ABCD'[U.op] + ' of ' + V.patch().name, gen: () => ({}),
    run: () => { const set = curSet(), op = curOp(), n = Object.assign(O.clone(op), { type: 'TABLE', table: set.name }); if (!n.morph) n.morph = D.newMorph(); Host.say('Operator ' + 'ABCD'[U.op] + ' plays ' + set.name); return [O.set(opPath(), n)]; } },
  { id: 'table.view', args: { v: 'int' }, label: 'A VIEW', noIcon: 'its label', short: (c, a) => VIEWS[a.v].label, icon: (c, a) => VIEWS[a.v].icon, on: (c, a) => T.view === a.v, tip: (c, a) => VIEWS[a.v].tip, gen: (c, r) => ({ v: rnd(r, 4) }), run: (c, a) => { T.view = a.v; } },
  { id: 'table.tool', args: { v: 'int' }, label: 'A BRUSH', icon: (c, a) => TOOLS[a.v].icon, on: (c, a) => T.tool === a.v, tip: (c, a) => TOOLS[a.v].tip, gen: (c, r) => ({ v: rnd(r, 3) }), run: (c, a) => { T.tool = a.v; } },
  { id: 'menu.tableShape', args: {}, label: 'NEW WAVE', icon: 'plus', tip: 'Replace the frame with a plain wave', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'table.shape', args: { name: 'str' }, label: (c, a) => a.name || 'A WAVE', icon: 'pencil', when: (c, a) => !!SHAPES[a.name], tip: (c, a) => 'Replace the frame with a ' + String(a.name).toLowerCase(), gen: (c, r) => ({ name: Object.keys(SHAPES)[rnd(r, 4)] }),
    run: (c, a) => { const set = editable(curSet()); writeFrame(set, T.frame, Float32Array.from({ length: 256 }, (_, i) => SHAPES[a.name](i))); } },
  { id: 'table.frameOp', args: { kind: 'str' }, label: (c, a) => a.kind || 'A FRAME OP', noIcon: 'its label', when: (c, a) => ['NORM', 'INV', 'REV'].includes(a.kind), tip: (c, a) => ({ NORM: 'Normalize', INV: 'Invert', REV: 'Reverse' })[a.kind] || '', gen: (c, r) => ({ kind: ['NORM', 'INV', 'REV'][rnd(r, 3)] }),
    run: (c, a) => { const set = editable(curSet()), f = Float32Array.from(set.frames[T.frame]); let out = f;
      if (a.kind === 'NORM') { let m = 0, av = 0; f.forEach(v => { av += v; }); av /= 256; f.forEach((v, i) => { f[i] = v - av; m = Math.max(m, Math.abs(f[i])); }); out = m ? f.map(v => v / m) : f; } else if (a.kind === 'INV') out = f.map(v => -v); else out = f.reverse();
      writeFrame(set, T.frame, out); } },
  { id: 'table.frame', args: { f: 'int' }, label: 'A FRAME', icon: 'oTABLE', when: (c, a) => a.f >= 0 && a.f < curSet().frames.length, tip: 'Select a frame', gen: fArgs, run: (c, a) => { T.frame = a.f; } },
  { id: 'table.page', args: { d: 'int', per: 'int' }, label: 'MORE FRAMES', icon: (c, a) => a.d < 0 ? 'left' : 'right', when: (c, a) => { const per = a.per || 16, pages = Math.ceil(curSet().frames.length / per); return T.page + a.d >= 0 && T.page + a.d < pages; }, tip: (c, a) => a.d < 0 ? 'Earlier frames' : 'Later frames',
    // (the walk: a set of more than 16 frames first, then a way it can go; it missed MORE FRAMES on a walk of 8-frame sets)
    needs: () => curSet().frames.length > 16 ? null : ['table.set', { value: Math.max(0, sets().findIndex(s => s.frames.length > 16)) }],
    gen: (c, r) => { const pages = Math.ceil(curSet().frames.length / 16), ds = [-1, 1].filter(d => T.page + d >= 0 && T.page + d < pages); return { d: ds.length ? ds[rnd(r, ds.length)] : 1, per: 16 }; }, run: (c, a) => { T.page += a.d; T.frame = T.page * (a.per || 16); } },
  { id: 'table.addFrame', args: {}, label: 'ADD A FRAME', icon: 'plus', when: () => userSet() && curSet().frames.length < 8,
    needs: () => { if (userSet() && curSet().frames.length < 8) return null; const i = sets().findIndex(s => !s.rom && !isCube(dimsOf(s)) && s.frames.length < 8); return i >= 0 ? ['table.set', { value: i }] : ['table.new', {}]; }, tip: 'Add a copy of the last frame', gen: () => ({}), run: () => { const set = curSet(); T.frame = set.frames.length; return frameOps(set, a => { a.push(a[a.length - 1]); }); } },
  { id: 'table.dupFrame', args: {}, label: 'DUPLICATE THE FRAME', icon: 'dup', when: () => !isCube(dimsOf(curSet())) && curSet().frames.length < 8,
    needs: () => { if (!isCube(dimsOf(curSet())) && curSet().frames.length < 8) return null; const i = sets().findIndex(s => !isCube(dimsOf(s)) && s.frames.length < 8); return i >= 0 ? ['table.set', { value: i }] : ['table.new', {}]; }, tip: 'Duplicate this frame', gen: () => ({}), run: () => { const k = T.frame, set = editable(curSet()); T.frame = k + 1; return frameOps(set, a => { a.splice(k + 1, 0, a[k]); }); } },
  { id: 'table.delFrame', args: {}, label: 'DELETE THE FRAME', icon: 'trash', when: () => !isCube(dimsOf(curSet())) && curSet().frames.length > 1, tip: 'Delete this frame', gen: () => ({}), run: () => { const k = T.frame, set = editable(curSet()); T.frame = Math.max(0, k - 1); return frameOps(set, a => { a.splice(k, 1); }); } },
  { id: 'table.moveFrame', args: {}, label: 'MOVE THE FRAME LATER', icon: 'right', when: () => !isCube(dimsOf(curSet())) && T.frame >= 0 && T.frame < curSet().frames.length - 1, tip: 'Move this frame one later', gen: () => ({}), run: () => { const k = T.frame, set = editable(curSet()); T.frame = k + 1; return frameOps(set, a => { [a[k], a[k + 1]] = [a[k + 1], a[k]]; }); } },
  { id: 'table.draw', args: { data: 'str', f: 'int' }, label: 'DRAW A FRAME', icon: 'pencil', when: (c, a) => typeof a.data === 'string' && a.f >= 0 && a.f < curSet().frames.length, tip: 'Draw the frame with the mouse', gen: (c, r) => ({ f: T.frame, data: D.frameToB64(Float32Array.from({ length: 256 }, (_, i) => Math.sin(i / 256 * 2 * Math.PI * (1 + rnd(r, 4))))) }),
    run: (c, a) => { const set = editable(curSet()), i = userIdx(set); return i < 0 ? [] : [O.set(['tables', i, 'frames', a.f], a.data)]; } },
  { id: 'table.harmonics', args: { f: 'int', hs: 'list' }, label: 'HARMONICS', noIcon: 'bars', when: (c, a) => Array.isArray(a.hs) && a.f >= 0 && a.f < curSet().frames.length, tip: 'Build the frame from harmonics 1 to 16', gen: (c, r) => ({ f: T.frame, hs: Array.from({ length: 16 }, () => r()) }),
    run: (c, a) => { const set = editable(curSet()), i = userIdx(set); T.harm = a.hs.slice(); return i < 0 ? [] : [O.set(['tables', i, 'frames', a.f], D.frameToB64(build(a.hs)))]; } },
  { id: 'table.turn', args: { pitch: 'num', yaw: 'num' }, label: 'TURN THE CUBE', icon: 'rotate16', tip: 'Turn the cube', gen: (c, r) => ({ yaw: r() - 0.5, pitch: r() - 0.5 }), run: (c, a) => { T.rot.yaw += a.yaw || 0; T.rot.pitch = clamp(T.rot.pitch + (a.pitch || 0), -1.45, 1.45); } },
  { id: 'table.squareOn', args: {}, label: 'SQUARE ON', icon: 'rotate16', tip: 'Reset the cube\'s angle', gen: () => ({}), run: () => { T.rot = { yaw: -0.65, pitch: 0.42 }; } },
  { id: 'table.newCube', args: { size: 'int?' }, label: 'NEW CUBE', icon: 'cube16', when: c => c.s.tables.length < 64, tip: 'New 2 x 2 x 2 cube from the first eight frames', gen: (c, r) => ({ size: 2 + rnd(r, 3) }),
    run: (c, a) => { const set = curSet(), name = 'CUBE ' + (c.s.tables.filter(t => /^CUBE/.test(t.name)).length + 1), n = set.frames.length, op = curOp(), z = clamp(a.size || 2, 2, 4);
      const ops = [O.insert(['tables'], c.s.tables.length, { name, dims: [z, z, z], frames: Array.from({ length: z * z * z }, (_, i) => D.frameToB64(set.frames[i % n])) })];
      if (isTableOp(op)) ops.push(O.set(opPath().concat('table'), name));
      setTimeout0(() => { T.set = sets().findIndex(x => x.name === name); T.frame = 0; T.view = 3; }); Host.say('Made ' + name + ' from ' + set.name); return ops; } },
  { id: 'menu.frame', args: { open: 'fn?' }, label: 'THIS FRAME', icon: 'caret', tip: 'Frame actions', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'table.drawFrame', args: { f: 'int' }, label: 'DRAW IT', icon: 'pencil', when: (c, a) => a.f >= 0 && a.f < curSet().frames.length, tip: 'Select this frame and draw it', gen: fArgs, run: (c, a) => { T.frame = a.f; T.view = 0; } },
  { id: 'table.morphTo', args: { f: 'int' }, label: 'MORPH TO HERE', icon: 'bullseye', when: (c, a) => isTableOp(curOp()) && a.f >= 0 && a.f < curSet().frames.length, tip: 'Morph the operator to this frame', gen: fArgs, run: (c, a) => { T.fresh = !T.aim; aimAt(a.f); } },
  { id: 'table.playFrom', args: { f: 'int' }, label: 'PLAY FROM HERE', icon: 'play', when: (c, a) => isTableOp(curOp()) && a.f >= 0 && a.f < curSet().frames.length, tip: "Set the operator's position to this frame", gen: fArgs,
    run: (c, a) => { const d = dimsOf(curSet()), [i, j, k] = fCoord(d, a.f), P = opPath(); return [O.set(P.concat('pos'), Math.round(i / Math.max(1, d[0] - 1) * 127)), O.set(P.concat('posY'), Math.round(j / Math.max(1, d[1] - 1) * 127)), O.set(P.concat('posZ'), Math.round(k / Math.max(1, d[2] - 1) * 127))]; } },
  { id: 'table.aim', args: {}, label: 'AIM', icon: 'bullseye16', on: () => !!T.aim, when: (c, a) => !a.off || T.aim, tip: () => T.aim ? 'Click frames to add them to the path. Click here when done' : 'Set the automorph path by clicking frames', gen: () => ({}),
    run: (c, a) => { const m = morphOf(); T.aim = a.off ? false : !T.aim; T.fresh = T.aim && !(m && m.on && m.stages.length); if (!T.aim) Host.say('Path set'); } },
  { id: 'table.back', args: {}, label: 'BACK TO SOUND', short: 'SOUND', icon: 'left', keys: ['esc'], tip: () => T.aim ? 'Stop aiming' : 'Back to SOUND', gen: () => ({}),
    run: () => { if (T.aim) { T.aim = false; Host.say('Path set'); return; } V.go('sound'); } },
  { id: 'table.aimAt', args: { f: 'int' }, label: 'MORPH TO A FRAME', icon: 'bullseye', when: (c, a) => isTableOp(curOp()) && a.f >= 0 && a.f < curSet().frames.length, tip: 'Morph to a frame', gen: fArgs, run: (c, a) => { aimAt(a.f); } },
  { id: 'morph.on', args: {}, label: 'AUTOMORPH ON', icon: 'power', when: () => !!morphOf(), on: () => isAuto(morphOf()), tip: 'Automorph on or off. It restarts on each note. On, it is the operator\'s MORPH', gen: () => ({}),
    run: () => isAuto(morphOf()) ? [O.set(morphPath().concat('on'), 0)] : [O.set(morphPath().concat('on'), 1), O.set(morphPath().concat('mode'), 'AUTO')] },
  { id: 'morph.loop', args: { value: 'int' }, label: 'AT THE END', noIcon: 'a choice', when: () => !!morphOf(), tip: 'What the automorph does at the end of the path', gen: (c, r) => ({ value: rnd(r, 3) }), run: (c, a) => [O.set(morphPath().concat('loop'), clamp(a.value | 0, 0, 2))] },
  { id: 'morph.time', args: { k: 'int', sync: 'int?', time: 'int?' }, label: 'A LEG\'S TIME', noIcon: 'a field', when: (c, a) => !!morphOf() && !!morphOf().stages[a.k], tip: 'Leg time', gen: (c, r) => { const x = legArgs(c, r); return x ? Object.assign(x, r() < 0.5 ? { time: 10 + rnd(r, 4000) } : { sync: 1 + rnd(r, 12) }) : null; },
    run: (c, a) => a.sync != null ? [O.set(morphPath().concat('stages', a.k, 'sync'), clamp(a.sync | 0, 1, D.SYNCS.length - 1))] : [O.set(morphPath().concat('stages', a.k, 'time'), clamp(Math.round(a.time), 10, 20000))] },
  { id: 'morph.leg', args: { k: 'int', steps: 'int' }, label: 'DRAG A LEG', noIcon: 'a drag', when: (c, a) => !!morphOf() && !!morphOf().stages[a.k], tip: 'Change the leg\'s time', gen: (c, r) => { const x = legArgs(c, r); return x ? Object.assign(x, { steps: rnd(r, 7) - 3 }) : null; },
    run: (c, a) => { const st = morphOf().stages[a.k], P = morphPath().concat('stages', a.k); return st.sync ? [O.set(P.concat('sync'), clamp(st.sync - a.steps, 1, D.SYNCS.length - 1))] : [O.set(P.concat('time'), clamp(Math.round(((st.time || 400) * Math.pow(1.06, a.steps)) / 10) * 10, 10, 20000))]; } },
  { id: 'morph.sync', args: { k: 'int' }, label: 'SYNC THE LEG', icon: 'metro', when: (c, a) => !!morphOf() && !!morphOf().stages[a.k], on: (c, a) => !!(morphOf() && morphOf().stages[a.k] && morphOf().stages[a.k].sync), tip: (c, a) => (morphOf() && morphOf().stages[a.k] && morphOf().stages[a.k].sync) ? 'Synced to the tempo. Click for milliseconds' : 'In milliseconds. Click to sync to the tempo', gen: legArgs,
    run: (c, a) => [O.set(morphPath().concat('stages', a.k, 'sync'), morphOf().stages[a.k].sync ? 0 : 5)] },
  { id: 'morph.delLeg', args: { k: 'int' }, label: 'REMOVE THE LEG', icon: 'del', when: (c, a) => !!morphOf() && !!morphOf().stages[a.k], tip: 'Remove this leg', gen: legArgs, run: (c, a) => [O.remove(morphPath().concat('stages'), a.k)] },
  // needs: the step that brings a command within reach (the walk takes it when the command was never run): here,
  // TABLE with a TABLE operator playing a cube
  { id: 'morph.aimPoint', args: { x: 'int', y: 'int', z: 'int' }, label: 'MORPH TO A POINT', icon: 'bullseye', needs: cubeNeeds, when: (c, a) => isTableOp(curOp()) && isCube(dimsOf(curSet())) && [a.x, a.y, a.z].every(v => v >= 0 && v <= 127),
    tip: 'Morph to a point in the cube', gen: (c, r) => ({ x: rnd(r, 128), y: rnd(r, 128), z: rnd(r, 128) }), run: (c, a) => { aimPoint(a.x, a.y, a.z); } },
  { id: 'morph.point', args: { axis: 'int', k: 'int', value: 'int' }, label: 'A LEG\'S POINT', noIcon: 'a field', needs: c => cubeNeeds(c) || (C.when('morph.aimPoint', { x: 64, y: 64, z: 64 }) ? ['morph.aimPoint', { x: 64, y: 64, z: 64 }] : null), when: (c, a) => !!morphOf() && !!morphOf().stages[a.k] && morphOf().stages[a.k].x != null && a.axis >= 0 && a.axis < 3,
    tip: (c, a) => 'Leg ' + (a.k + 1) + ': where it goes along ' + axisName(curSet(), a.axis || 0), gen: (c, r) => { const x = legArgs(c, r); return x && morphOf().stages[x.k].x != null ? Object.assign(x, { axis: rnd(r, 3), value: rnd(r, 128) }) : null; },
    run: (c, a) => { const st = morphOf().stages[a.k], key = 'xyz'[a.axis], v = clamp(Math.round(a.value), 0, 127); return (st[key] || 0) === v ? [] : [O.set(morphPath().concat('stages', a.k, key), v)]; } },
  { id: 'morph.from', args: { axis: 'int', value: 'int' }, label: 'WHERE IT STARTS', noIcon: 'a field', when: (c, a) => !!morphOf() && isCube(dimsOf(curSet())) && a.axis >= 0 && a.axis < 3,
    tip: (c, a) => 'Where it starts along ' + axisName(curSet(), a.axis || 0), gen: (c, r) => morphOf() && isCube(dimsOf(curSet())) ? { axis: rnd(r, 3), value: rnd(r, 128) } : null, needs: c => cubeNeeds(c) || (!morphOf() && C.when('morph.aimPoint', { x: 64, y: 64, z: 64 }) ? ['morph.aimPoint', { x: 64, y: 64, z: 64 }] : null),
    run: (c, a) => { const m = morphOf(), d = dimsOf(curSet()), p = fromXYZ(m, d), v = clamp(Math.round(a.value), 0, 127); if (typeof m.from === 'object' && p[a.axis] === v) return []; p[a.axis] = v; return [O.set(morphPath().concat('from'), { x: p[0], y: p[1], z: p[2] })]; } },
  // GRID (spec 38): a click puts the operator there (X and Y, or a frame of a row); the layer shown when it does not play
  { id: 'table.place', args: { x: 'int', y: 'int?' }, label: 'MOVE THE OPERATOR HERE', icon: 'bullseye', needs: () => !isTableOp(curOp()) ? ['op.kind', { k: U.op, type: 'TABLE' }] : !playsSet() ? ['table.use', {}] : null,
    when: (c, a) => playsSet() && a.x >= 0 && a.x <= 127 && (a.y == null || (a.y >= 0 && a.y <= 127)), whyNot: () => 'Play this set on operator ' + 'ABCD'[U.op] + ' first',
    tip: (c, a) => 'Put operator ' + 'ABCD'[U.op] + ' here in the set', gen: (c, r) => ({ x: rnd(r, 128), y: rnd(r, 128) }),
    run: (c, a) => { const P = opPath(), op = curOp(), out = [], x = clamp(Math.round(a.x), 0, 127), y = a.y == null ? null : clamp(Math.round(a.y), 0, 127);
      if ((op.pos | 0) !== x) out.push(O.set(P.concat('pos'), x)); if (y != null && isCube(dimsOf(curSet())) && (op.posY | 0) !== y) out.push(O.set(P.concat('posY'), y)); return out; } },
  { id: 'table.layer', args: { value: 'int' }, label: 'A LAYER', noIcon: 'a field', when: (c, a) => isCube(dimsOf(curSet())) && a.value >= 0 && a.value < dimsOf(curSet())[2], tip: () => 'The layer shown, along ' + axisName(curSet(), 2),
    needs: () => isCube(dimsOf(curSet())) ? null : ['table.set', { value: Math.max(0, sets().findIndex(x => isCube(dimsOf(x)) && dimsOf(x)[2] > 1)) }],
    gen: (c, r) => isCube(dimsOf(curSet())) ? { value: rnd(r, dimsOf(curSet())[2]) } : null, run: (c, a) => { T.layer = a.value | 0; } },
  { id: 'morph.clear', args: {}, label: 'CLEAR THE PATH', icon: 'init', when: () => !!morphOf() && morphOf().stages.length > 0, tip: 'Remove every leg', gen: () => ({}), run: () => [O.set(morphPath().concat('stages'), []), O.set(morphPath().concat('on'), 0)] },
]);
// after the ops land: the page's own selection follows (the new set); an edit in place synced first is not them
let after = null; const setTimeout0 = f => { after = f; };
Doc.listeners.push(why => { if (why === 'inplace') return; const f = after; after = null; if (f) f(); });

// ======================================================================= the page
function draw(r) {
  const s = M.song, all = sets(); T.set = clamp(T.set, 0, all.length - 1);
  let set = all[T.set]; if (!set) return;
  T.frame = clamp(T.frame, 0, set.frames.length - 1);
  const d = dimsOf(set), op = curOp(), useOk = isTableOp(op), plays = useOk && op.table === set.name;
  const c = V.header(r, 'TABLE', 'pTable');
  const hy = r.y + 4;
  K.button('tb.back', r.x + 112, hy, 18, 18, { cmd: 'table.back', label: '', icon: 'left', tip: C.tipOf('table.back') });
  K.pick('tb.set', r.x + 134, hy, 186, 18, { cmd: 'table.set', label: 'SET', lc: 'g11', opts: all.map(x => ({ label: x.name, icon: x.rom ? 'oTABLE' : 'pencil' })), get: () => T.set, set: v => C.exec('table.set', { value: v }), tip: C.tipOf('table.set') });
  K.button('tb.new', r.x + 326, hy, 26, 18, { cmd: 'table.new', label: '' });
  K.button('tb.copy', r.x + 356, hy, 26, 18, { cmd: 'table.copy', label: '' });
  if (!set.rom) {
    K.textField('tb.name', r.x + 388, hy, 110, 18, { cmd: 'table.rename', get: () => set.user.name, set: v => C.exec('table.rename', { value: v }), max: 10, elide: true, tip: C.tipOf('table.rename') });
    K.button('tb.del', r.x + 502, hy, 26, 18, { cmd: 'table.delete', label: '' });
  }
  // (a user set's name and DELETE first: narrow, no room for it; SAMPLE's RESAMPLE TO CUBE has it)
  if (r.w - 456 >= (set.rom ? 386 : 532)) K.button('tb.resample', r.x + r.w - 456, hy, 138, 18, { cmd: 'table.cube', font: 'small', on: !!(M.cubeJob && M.cubeJob.state === 1), label: M.cubeJob && M.cubeJob.state === 1 ? 'RESAMPLING ' + (M.cubeJob.done | 0) + '/32' : 'RESAMPLE TO CUBE' });
  K.button('tb.hear', r.x + r.w - 312, hy, 88, 18, { cmd: 'sound.audition', hold: on => C.exec('sound.audition', { on }), on: !!U.drv.held, col: 'amber', ink: 'ink' });
  K.button('tb.use', r.x + r.w - 220, hy, 214, 18, { cmd: 'table.use', icon: 'link', label: plays ? 'OPERATOR ' + 'ABCD'[U.op] + ' PLAYS THIS' : 'PLAY ON OPERATOR ' + 'ABCD'[U.op], on: plays, col: 'opTABLE', ink: 'ink' });
  const live = useOk && plays ? livePos(op, d) : [T.frame % d[0], 0, 0];
  // ---- the strip of frames
  const sh = strip(set, d, op, plays, live, c.x + 6, c.y, c.w - 12, 52);
  // ---- the left: a view and its tools; the right: the operator's position and the automorph
  const rw = 252, lx = c.x + 6, lw = c.w - 12 - rw - 10, ty = c.y + sh + 8, vy = ty + 26, vh = c.y + c.h - 6 - vy;
  VIEWS.forEach((vw, v) => K.button('tb.view.' + v, lx + v * 60, ty, 58, 20, { cmd: 'table.view', args: { v }, iconSize: 16 }));
  if (T.view === 0) {
    const tb = K.flow(lx + 244, ty, 4);
    const tx = tb.take(84); TOOLS.forEach((tl, v) => K.button('tb.tool.' + v, tx + v * 28, ty, 26, 20, { cmd: 'table.tool', args: { v }, label: '', iconSize: 16 }));
    K.menuButton('tb.shape', tb.take(100) + 2, ty, 96, 20, { cmd: 'menu.tableShape', icon: 'plus', label: 'NEW WAVE', menuW: 150, items: () => Object.keys(SHAPES).map(n => ({ cmd: 'table.shape', args: { name: n } })) });
    tb.take(4);
    for (const lab of ['NORM', 'INV', 'REV']) K.button('tb.op' + lab, tb.take(46), ty, 46, 20, { cmd: 'table.frameOp', args: { kind: lab }, label: lab, icon: null });
    drawView(set, lx, vy, lw, vh - 84);
    harmonics(set, lx, vy + vh - 78, lw, 78);
  } else if (T.view === 1) waterfall(set, d, op, plays, live, lx, vy, lw, vh);
  else if (T.view === 3) grid(set, d, op, plays, live, lx, vy, lw, vh);
  else {
    K.button('tb.reset', lx + 244, ty, 110, 20, { cmd: 'table.squareOn', iconSize: 16, label: 'SQUARE ON' });
    cube(set, d, op, plays, live, lx, vy, lw, vh);
  }
  position(set, d, op, plays, live, lx + lw + 10, ty, rw, 150);
  automorph(set, d, op, plays, lx + lw + 10, ty + 158, rw, c.y + c.h - 6 - (ty + 158));
}

// ======================================================================= a track's cube, small (14.4: on its row in ARRANGE)
// the track's first TABLE operator (its patch's; a drum track has none of its own), or -1
V.tableOpOf = t => { const tr = M.song.tracks[t], ops = tr && tr.mode !== 3 && tr.patch ? tr.patch.ops || [] : []; return ops.findIndex(o => o && o.type === 'TABLE'); };
C.def({ id: 'table.open', args: { t: 'int' }, label: 'ITS TABLE', icon: 'cube16', when: (c, a) => V.tableOpOf(a.t) >= 0,
  tip: (c, a) => { const k = V.tableOpOf(a.t), tr = c.s.tracks[a.t] || c.tr, op = k >= 0 ? tr.patch.ops[k] : {}; return 'Open ' + tr.name + '\'s wavetable, ' + (op.table || 'TABLE'); },
  gen: (c, r) => { const ts = c.s.tracks.map((t, i) => i).filter(i => V.tableOpOf(i) >= 0); return ts.length ? { t: ts[rnd(r, ts.length)] } : null; },
  run: (c, a) => { V.selectTrack(a.t); U.op = V.tableOpOf(a.t); const op = c.s.tracks[a.t].patch.ops[U.op], i = sets().findIndex(x => x.name === op.table); if (i >= 0) T.set = i; T.view = i >= 0 && isCube(dimsOf(sets()[i])) ? 3 : 1; V.go('table'); } });
// the glyph: a wire cube 16 x 16 and the point where the track's TABLE operator reads now (status tablePos, 0..127)
V.cubeGlyph = (t, x, y, id) => {
  x = Math.round(x); y = Math.round(y);
  const p = (M.status && M.status.tablePos && M.status.tablePos[t]) || null, hv = K.isHover(id);
  G.fill(x, y, 16, 16, hv ? 'well2' : 'well'); G.frame(x, y, 16, 16, hv ? 'white' : 'wellLine2');
  const fx = x + 2, fy = y + 5, e = 8, dz = 4; // front face 9 x 9 from (fx, fy); the back 4 up and right
  G.frame(fx + dz, fy - dz, e + 1, e + 1, 'wellDim');
  G.line(fx, fy, fx + dz, fy - dz, 'opTABLE'); G.line(fx + e, fy, fx + e + dz, fy - dz, 'opTABLE'); G.line(fx + e, fy + e, fx + e + dz, fy + e - dz, 'opTABLE'); G.line(fx, fy + e, fx + dz, fy + e - dz, 'wellDim');
  G.frame(fx, fy, e + 1, e + 1, 'opTABLE');
  if (p) { const px = Math.round(fx + p[0] / 127 * e + (p[2] || 0) / 127 * dz), py = Math.round(fy + e - (p[1] || 0) / 127 * e - (p[2] || 0) / 127 * dz); G.fill(px - 1, py - 1, 3, 3, 'amber'); G.fill(px, py, 1, 1, 'white'); }
  K.region(x, y, 16, 16, { id, cursor: 'finger', cmd: 'table.open', tip: C.tipOf('table.open', { t }) + (p ? ' (X ' + Math.round(p[0]) + ' Y ' + Math.round(p[1]) + ' Z ' + Math.round(p[2] || 0) + ')' : ''), click: () => C.exec('table.open', { t }) });
};

// ======================================================================= the strip
function strip(set, d, op, plays, live, x, y, w, h) {
  const n = set.frames.length, bw = 26, sw = w - bw - 6, per = Math.max(8, Math.min(16, n)), pages = Math.ceil(n / per);
  T.page = clamp(T.page, 0, pages - 1);
  if (T.frame < T.page * per || T.frame >= (T.page + 1) * per) T.page = Math.floor(T.frame / per);
  const f0 = T.page * per, fw = (sw - (per - 1) * 4) / per, cx = k => x + (k - f0) * (fw + 4) + fw / 2;
  for (let s2 = 0; s2 < per; ++s2) {
    const k = f0 + s2, fx = Math.round(x + s2 * (fw + 4)), fww = Math.round(fw), f = set.frames[k];
    if (!f) {
      if (k === n && !set.rom && n < 8 && !isCube(d)) K.button('tb.addf', fx, y, fww, h, { cmd: 'table.addFrame', label: fww > 60 ? 'FRAME' : '' });
      else G.dither(fx, y, fww, h, 'g10', 'g11');
      continue;
    }
    const sel = T.frame === k, hv = K.isHover('tb.f' + k), w8 = corners(d, live[0], live[1], live[2]).get(k) || 0;
    G.fill(fx, y, fww, h, 'well'); G.frame(fx - 1, y - 1, fww + 2, h + 2, sel ? 'amber' : hv ? 'white' : 'g5', sel ? 2 : 1);
    if (plays && w8 > 0.001) { G.fill(fx, y + h - 3, Math.max(1, Math.round(fww * w8)), 3, 'amber'); if (w8 > 0.2 && !sel) G.frame(fx - 1, y - 1, fww + 2, h + 2, 'amber'); } // heard: by its weight
    wave(f, fx + 3, y + 4, fww - 6, h - 18, sel ? 'opTABLE' : 'wellText', 1);
    const [i, j, kk] = fCoord(d, k);
    K.label('tb.fn' + k, fx + 4, y + h - 9, fww - 8, isCube(d) && fww > 50 ? (k + 1) + ' · ' + i + j + kk : String(k + 1), sel ? 'amber' : 'wellDim', 'small');
    frameHit('tb.f' + k, k, fx, y, fww, h, 'Frame ' + (k + 1) + (isCube(d) ? ' (X' + i + ' Y' + j + ' Z' + kk + ')' : '') + '. Right-click for more');
    if (sel) K.button('tb.fm' + k, fx + fww - 15, y + 2, 13, 12, { cmd: 'menu.frame', icon: 'caret', label: '', flat: true, face: 'well', inkOff: 'wellText', click: () => frameMenu(k, fx + fww - 15, y + 15) });
  }
  if (plays && !isCube(d)) drawPath(op, d, p => [Math.round(cx(p[0])), y + Math.round(h / 2)], 'tb.sp', { x, y, w: sw, h });
  // where it reads now (a row of frames): a line at the fractional frame, moving as the sound plays
  const pp = ((M.playPos && M.playPos[U.track]) || []).find(q => q && q.kind === 'TABLE' && q.op === U.op), fr = pp && typeof pp.frame === 'number' ? pp.frame : live[0]; // (the engine's frame, the voice heard last)
  if (plays && !isCube(d) && fr >= f0 && fr <= f0 + per - 1) { const lx = Math.round(cx(fr)); G.fill(lx, y - 2, 1, h + 4, 'white'); G.fill(lx - 1, y - 3, 3, 2, 'amber'); G.fill(lx - 1, y + h + 1, 3, 2, 'amber'); }
  const bx = x + w - bw;
  // more frames than a page: the machine's scroll bar under them, a page a step (the strip is that much taller)
  framesBar = null;
  if (pages > 1) { const SB = K.SB(); framesBar = K.scrollbar('tb.sb', x, y + h + 2, sw, SB, { pos: T.page, view: 1, total: pages, cmd: 'table.page', args: { per }, area: { x, y, w: sw, h }, tip: 'More frames', set: v => C.exec('table.page', { d: v - T.page, per }) }); return h + SB + 2; }
  K.button('tb.fdup', bx, y, bw, 16, { cmd: 'table.dupFrame', label: '' });
  K.button('tb.fdel', bx, y + 18, bw, 16, { cmd: 'table.delFrame', label: '' });
  K.button('tb.fmov', bx, y + 36, bw, 16, { cmd: 'table.moveFrame', label: '' });
  return h;
}

// ======================================================================= DRAW: a frame with the mouse
function drawView(set, gx, gy, dw, dh) {
  const frame = set.frames[T.frame];
  G.well(gx, gy, dw, dh, 'well');
  for (let k = 1; k < 8; ++k) G.fill(gx + Math.round(k * dw / 8), gy, 1, dh, 'wellLine');
  G.fill(gx, gy + Math.round(dh / 2), dw, 1, 'wellLine2');
  if (set.frames[T.frame - 1]) wave(set.frames[T.frame - 1], gx, gy + 4, dw, dh - 8, 'wellLine2', 1);
  wave(frame, gx, gy + 4, dw, dh - 8, 'opTABLE', 2);
  K.label('tb.fl', gx + 6, gy + 10, 200, 'FRAME ' + (T.frame + 1) + ' OF ' + set.frames.length + (set.rom ? ' · ROM' : ''), 'wellText', 'small');
  const toV = my => clamp(1 - (my - gy - 4) / (dh - 8) * 2, -1, 1), toI = mx => clamp(Math.round((mx - gx) / dw * 255), 0, 255);
  K.region(gx, gy, dw, dh, { id: 'tb.draw', cursor: 'pencil', cmd: 'table.draw', tip: 'Draw the frame. ' + TOOLS[T.tool].tip,
    down: (mx, my) => { const dd = K.drag, mg = 'drag:' + dd.t0; set = editable(set, mg); dd.buf = Float32Array.from(set.frames[T.frame]); dd.last = [toI(mx), toV(my)]; paint(dd.buf, toI(mx), toV(my), toI(mx), toV(my)); C.exec('table.draw', { f: T.frame, data: D.frameToB64(dd.buf) }, { merge: mg }); },
    move: (mx, my) => { const dd = K.drag; if (!dd.buf) return; const i = toI(mx), v = toV(my); paint(dd.buf, dd.last[0], dd.last[1], i, v); dd.last = [i, v]; C.exec('table.draw', { f: T.frame, data: D.frameToB64(dd.buf) }, { merge: 'drag:' + dd.t0 }); } });
}
function paint(buf, i0, v0, i1, v1) {
  const tool = T.tool, a = Math.min(i0, i1), b = Math.max(i0, i1);
  for (let i = a; i <= b; ++i) {
    const v = i0 === i1 ? v1 : v0 + (v1 - v0) * (i - i0) / (i1 - i0);
    if (tool === 1) { const s0 = Math.floor(i / 16) * 16; for (let k = s0; k < s0 + 16; ++k) buf[k] = Math.round(v * 8) / 8; }
    else buf[i] = v;
  }
  if (tool === 0) for (let pass = 0; pass < 2; ++pass) for (let i = Math.max(1, a - 6); i <= Math.min(254, b + 6); ++i) buf[i] = (buf[i - 1] + 2 * buf[i] + buf[i + 1]) / 4;
}
// a wave, on the pixel grid: one point a logical pixel
function wave(f, x, y, w, h, c, wd) {
  const pts = [], n = Math.max(2, Math.round(w));
  for (let i = 0; i <= n; ++i) { const v = f[Math.min(255, Math.floor(i / n * 255.999))]; pts.push([x + i * w / n, y + h / 2 - v * h / 2]); }
  G.poly(pts, c, wd);
}
function harmonics(set, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'HARMONICS', { col: 'g3', icon: 'pMix', right: 0 });
  const n = 16, bwid = 60, hw = r.w - bwid - 8, bw = hw / n, bh = r.h;
  if (!K.isDrag('tb.harm')) {
    const f = set.frames[T.frame], mags = [];
    for (let k = 1; k <= n; ++k) { let re = 0, im = 0; for (let i = 0; i < 256; ++i) { const a = 2 * Math.PI * k * i / 256; re += f[i] * Math.cos(a); im += f[i] * Math.sin(a); } mags.push(Math.hypot(re, im) / 128); }
    const top = Math.max(1e-6, ...mags); T.harm = mags.map(m => Math.min(1, m / top));
  }
  const hs = T.harm;
  G.well(r.x, r.y, hw, bh, 'well');
  hs.forEach((v, k) => { const hh = Math.round(v * (bh - 2)); G.fill(Math.round(r.x + k * bw + 1), r.y + bh - 1 - hh, Math.max(1, Math.round(bw) - 2), hh, k % 2 ? 'opTABLE' : 'plus'); });
  K.region(r.x, r.y, hw, bh, { id: 'tb.harm', cursor: 'ns', cmd: 'table.harmonics', tip: 'Draw harmonics 1 to 16',
    down: (mx, my) => setH(mx, my), move: (mx, my) => setH(mx, my) });
  function setH(mx, my) { const k = clamp(Math.floor((mx - r.x) / bw), 0, n - 1); hs[k] = clamp((r.y + bh - my) / bh, 0, 1); C.exec('table.harmonics', { f: T.frame, hs: hs.slice() }, { merge: K.drag ? 'drag:' + K.drag.t0 : null }); }
  const bx = r.x + r.w - bwid;
  K.button('tb.hclr', bx, r.y, bwid, Math.floor(bh / 2) - 2, { cmd: 'table.harmonics', args: { f: T.frame, hs: Array.from({ length: 16 }, (_, k) => k ? 0 : 1) }, icon: 'init', label: 'ONE', tip: 'Fundamental only: a sine' });
  K.button('tb.hsaw', bx, r.y + Math.ceil(bh / 2) + 2, bwid, Math.floor(bh / 2) - 2, { cmd: 'table.harmonics', args: { f: T.frame, hs: Array.from({ length: 16 }, (_, k) => 1 / (k + 1)) }, icon: null, label: '1/N', tip: 'Each harmonic at 1/n: a saw' });
}
function build(hs) { const f = new Float32Array(256); let m = 0; for (let i = 0; i < 256; ++i) { let s = 0; hs.forEach((a, k) => { s += a * Math.sin((k + 1) * i / 256 * 2 * Math.PI); }); f[i] = s; m = Math.max(m, Math.abs(s)); } return m ? f.map(v => v / m) : f; }

// ======================================================================= 3D: the waterfall
// Back to front, each wave hides what is behind it (hidden lines); the waves in between the
// frames are drawn faint, so you can see how one frame turns into the next; the live wave moves.
function waterfall(set, d, op, plays, live, x, y, w, h) {
  G.well(x, y, w, h, 'well');
  // a card's cube has 256 frames or more: drawn as at most 48 rows, every step-th frame (each row stands for its step)
  const n = set.frames.length, step = Math.max(1, Math.ceil(n / 48)), rows = Math.ceil(n / step), rowOf = k => Math.floor(k / step), frameOfRow = r => Math.min(n - 1, r * step);
  const sub = rows <= 8 ? 3 : rows <= 16 ? 1 : 0, L = (rows - 1) * (sub + 1) + 1;
  const dx = L > 1 ? Math.min(16, w * 0.34 / (L - 1)) : 0, dy = L > 1 ? Math.min(12, h * 0.52 / (L - 1)) : 0;
  const ww = w - 24 - dx * (L - 1), amp = Math.max(8, Math.min(h * 0.16, (h - dy * (L - 1)) / 2 - 12));
  const org = j => [x + 12 + dx * j, y + h - amp - 14 - dy * j];
  const items = [];
  for (let j = 0; j < L; ++j) items.push({ j, f: step > 1 ? frameOfRow(j) : j / (sub + 1), real: j % (sub + 1) === 0 }); // (in-between rows only when every frame is drawn)
  // where the live wave sits: its lattice point as a fractional frame index (its row, drawn)
  const fl = isCube(d) ? fIndex(d, Math.round(live[0]), Math.round(live[1]), Math.round(live[2])) : live[0];
  if (plays) items.push({ j: (step > 1 ? fl / step : fl) * (sub + 1), f: fl, live: true });
  items.sort((a, b) => b.j - a.j || (a.live ? 1 : -1));
  const frameAt = fi => { const a = Math.floor(fi), b = Math.min(n - 1, a + 1), u = fi - a, fa = set.frames[a], fb = set.frames[b], out = new Float32Array(256); for (let i = 0; i < 256; ++i) out[i] = fa[i] * (1 - u) + fb[i] * u; return out; };
  const selRow = rowOf(T.frame);
  G.clip(x, y, w, h);
  for (const it of items) {
    const [ox, oy] = org(it.j), wv = it.live ? waveAt(set, d, live[0], live[1], live[2]) : it.real ? set.frames[Math.round(it.f)] : frameAt(it.f);
    const pts = [], np = Math.max(2, Math.round(ww / 2));
    for (let i = 0; i <= np; ++i) pts.push([ox + i * ww / np, oy - wv[Math.min(255, Math.floor(i / np * 255.999))] * amp]);
    G.fillPoly(pts.concat([[ox + ww, oy + amp + 3], [ox, oy + amp + 3]]), 'well');
    const k = Math.round(it.f), sel = it.real && (step > 1 ? rowOf(k) === selRow : k === T.frame);
    const c = it.live ? 'amber' : sel ? 'white' : it.real ? 'opTABLE' : 'wellLine2';
    G.poly(pts, c, it.live ? 2 : 1);
    if (it.live) { G.fill(Math.round(ox) - 7, Math.round(oy) - 1, 5, 3, 'amber'); G.fill(Math.round(ox) - 3, Math.round(oy) - 2, 1, 5, 'amber'); } // a marker on the live wave's row
    if (it.real) { G.fill(Math.round(ox) - 1, Math.round(oy), 3, 1, 'wellDim'); if (step === 1 || sel || rowOf(k) % 4 === 0) K.label('tb.wn' + k, Math.round(ox + ww) + 4, Math.round(oy), 20, String(k + 1), sel ? 'white' : 'wellDim', 'small'); }
  }
  G.unclip();
  // the rows to click (front ones on top), and the path
  // (each row's band from halfway to the one behind to halfway to the one in front: they touch, never overlap)
  const sp = dy * (sub + 1), half = rows > 1 ? sp / 2 : 6;
  for (let r = rows - 1; r >= 0; --r) { const k = frameOfRow(r), [ox, oy] = org(r * (sub + 1)), y0 = Math.round(oy - half), y1 = Math.round(oy + half); frameHit('tb.wf' + k, k, Math.round(ox), y0, Math.round(ww), Math.max(1, y1 - y0), 'Frame ' + (k + 1) + (step > 1 ? ' (a row a ' + step + ' frames)' : '') + '. Right-click for more'); }
  if (plays && !isCube(d)) drawPath(op, d, p => { const [ox, oy] = org(p[0] / step * (sub + 1)); return [Math.round(ox), Math.round(oy)]; }, 'tb.wp', { x, y, w, h });
}

// ======================================================================= GRID: the frames flat (spec 38)
// A cube as X by Y, a layer of Z at a time (where the operator plays when it plays this set, else the layer picked):
// each cell the wave there (between two layers, the wave in between), the axes named by what grows along them, the
// operator's place a dot, the automorph's path across it. A click puts the operator there; aiming, it adds a point to
// the path. A row of frames wraps, eight a line, read left to right.
function gridGeom(set, d, x, y, w, h, o = {}) {
  const cube = isCube(d), n = set.frames.length, nx = cube ? d[0] : Math.min(8, n), ny = cube ? d[1] : Math.ceil(n / nx);
  const zH = cube && d[2] > 1 ? (o.zH != null ? o.zH : 24) : 0, gx = x + (o.left != null ? o.left : 18), gy = y + 16, gw = x + w - 6 - gx, gh = y + h - 14 - zH - gy; // (Z: a bar under the well)
  const cw = gw / nx, ch = gh / ny;
  // a lattice point (cube) or a fractional frame (row) to the screen, and back
  const toXY = p => { if (cube) return [Math.round(gx + (p[0] + 0.5) * cw), Math.round(gy + (ny - 1 - p[1] + 0.5) * ch)];
    const f = clamp(p[0], 0, n - 1), a = Math.floor(f), b = Math.min(n - 1, a + 1), u = f - a, c = k => [gx + (k % nx + 0.5) * cw, gy + (Math.floor(k / nx) + 0.5) * ch], A = c(a), B = c(b);
    return Math.floor(a / nx) === Math.floor(b / nx) ? [Math.round(A[0] + (B[0] - A[0]) * u), Math.round(A[1])] : u < 0.5 ? [Math.round(A[0]), Math.round(A[1])] : [Math.round(B[0]), Math.round(B[1])]; };
  const at = (mx, my) => { const i = clamp(Math.floor((mx - gx) / cw), 0, nx - 1), j = clamp(Math.floor((my - gy) / ch), 0, ny - 1);
    if (cube) { const fx = clamp((mx - gx) / cw - 0.5, 0, nx - 1), fy = clamp(ny - 1 - ((my - gy) / ch - 0.5), 0, ny - 1);
      return { f: fIndex(d, i, ny - 1 - j, clamp(Math.round(T.zNow || 0), 0, d[2] - 1)), x: nx > 1 ? Math.round(fx / (nx - 1) * 127) : 0, y: ny > 1 ? Math.round(fy / (ny - 1) * 127) : 0 }; }
    const f = Math.min(n - 1, j * nx + i); return { f, x: n > 1 ? Math.round(f / (n - 1) * 127) : 0 }; };
  return { cube, n, nx, ny, zH, gx, gy, gw, gh, cw, ch, toXY, at };
}
function grid(set, d, op, plays, live, x, y, w, h, o = {}) {
  const g = gridGeom(set, d, x, y, w, h, o), { cube, n, nx, ny, gx, gy, gw, gh, cw, ch } = g, names = axesOf(set), idp = o.id || 'tb.g';
  const zl = cube ? (plays ? live[2] : clamp(T.layer | 0, 0, d[2] - 1)) : 0; T.zNow = zl;
  const wts = plays ? corners(d, live[0], live[1], live[2]) : new Map(), wh = h - g.zH;
  G.well(x, y, w, wh, 'well');
  G.clip(x + 1, y + 1, w - 2, wh - 2);
  for (let j = 0; j < ny; ++j) for (let i = 0; i < nx; ++i) {
    const cx = Math.round(gx + i * cw), cy = Math.round(gy + j * ch), cww = Math.round(gx + (i + 1) * cw) - cx, chh = Math.round(gy + (j + 1) * ch) - cy;
    let wv, f, wgt = 0;
    if (cube) { const lj = ny - 1 - j; f = fIndex(d, i, lj, Math.round(zl)); wv = d[2] > 1 && zl % 1 ? waveAt(set, d, i, lj, zl) : set.frames[f]; for (const [k, q] of wts) { const c = fCoord(d, k); if (c[0] === i && c[1] === lj) wgt += q; } }
    else { f = j * nx + i; if (f >= n) { G.dither(cx + 1, cy + 1, cww - 2, chh - 2, 'well', 'well2'); continue; } wv = set.frames[f]; wgt = wts.get(f) || 0; }
    const sel = f === T.frame;
    G.fill(cx + 1, cy + 1, cww - 2, chh - 2, wgt > 0.001 ? 'well2' : 'well'); G.frame(cx + 1, cy + 1, cww - 2, chh - 2, wgt > 0.2 ? 'amber' : sel ? 'white' : 'wellLine2');
    wave(wv, cx + 4, cy + 4, cww - 8, chh - 8, wgt > 0.001 ? 'amber' : sel ? 'white' : 'wellText', cww > 60 ? 2 : 1);
    if (wgt > 0.001) G.fill(cx + 2, cy + chh - 4, Math.max(1, Math.round((cww - 4) * wgt)), 2, 'amber'); // (heard: by its weight)
    if (!cube && cww >= 30) K.label(idp + '.n' + f, cx + 4, cy + chh - 6, 20, String(f + 1), 'wellDim', 'small');
  }
  // the path across it (the points on other layers too, where they fall in X and Y), and the operator's place
  if (plays) drawPath(op, d, g.toXY, idp + '.p', { x, y, w, h: wh }, o.noTimes);
  if (plays) { const [px, py] = g.toXY(live); G.disc(px, py, 4, 'amber'); G.ring(px, py, 6, 'white', 1); }
  if (T.aim && plays && K.isHover(idp + '.hit')) { const q = g.at(K.mouse.x, K.mouse.y), pt = cube ? [q.x / 127 * (d[0] - 1), q.y / 127 * Math.max(0, d[1] - 1), 0] : [q.f, 0, 0], [ax2, ay2] = g.toXY(pt); G.ring(ax2, ay2, 6, 'rec', 2); G.ring(ax2, ay2, 3, 'white', 1); }
  G.unclip();
  // the axes, by name: X along the bottom, Y up the left, Z the layer
  if (cube) {
    K.elide(idp + '.ax', gx, y + h - 7 - g.zH, gw, names[0] + ' →', 'mRh', 'small', 'center');
    if (d[1] > 1) K.elide(idp + '.ay', x + 4, y + 8, gw, '↑ ' + names[1], 'mGh', 'small');
  } else K.elide(idp + '.ax', gx, y + h - 7, gw, (n > nx ? 'READ ACROSS: ' : '') + names[0] + ' →', 'mRh', 'small', 'center');
  K.region(gx, gy, gw, gh, { id: idp + '.hit', cursor: T.aim ? 'bullseye' : 'finger', cmds: ['table.place', 'morph.aimPoint', 'table.aimAt', 'table.frame'],
    tip: T.aim ? 'Click to add a point to the path' : plays ? 'Click to put operator ' + 'ABCD'[U.op] + ' there' : 'Click a frame to pick it',
    click: (mx, my, dd) => { if (dd && dd.moved) return; const q = g.at(mx, my);
      if (T.aim && plays) { if (cube) C.exec('morph.aimPoint', { x: q.x, y: q.y, z: d[2] > 1 ? clamp(op.posZ | 0, 0, 127) : 0 }); /* (Z: the layer its bar sets) */ else C.exec('table.aimAt', { f: q.f }); return; }
      if (plays) C.exec('table.place', cube ? { x: q.x, y: q.y } : { x: q.x }); else C.exec('table.frame', { f: q.f }); } });
  // Z: where the operator plays along it (it plays this set), else the layer looked at
  if (cube && d[2] > 1 && g.zH > 0) {
    const zy = y + h - g.zH + 4, zw = w;
    if (plays) K.slider(idp + '.z', x, zy, zw, 18, Object.assign(C.bind('op.value', { k: U.op, key: 'posZ' }), { label: G.fit(names[2], 80, 'small'), lw: 84, vw: 28, min: 0, max: 127, def: 0, col: 'mB', tip: 'Operator ' + 'ABCD'[U.op] + ', ' + names[2] + ' (Z): the layer it plays' }));
    else { K.label(idp + '.zl', x, zy + 9, 80, G.fit(names[2], 80, 'small'), 'ink', 'small'); K.seg(idp + '.zs', x + 84, zy, zw - 84, 18, { cmd: 'table.layer', opts: Array.from({ length: d[2] }, (_, k) => ({ label: String(k + 1), cmd: 'table.layer', args: { value: k } })), get: () => T.layer | 0, set: v => C.exec('table.layer', { value: v }), col: 'select', tip: 'The layer shown' }); }
  }
}

// ======================================================================= CUBE: the set as a cube you turn
function cube(set, d, op, plays, live, x, y, w, h) {
  G.well(x, y, w, h, 'well');
  const R = T.rot, cy0 = Math.cos(R.yaw), sy0 = Math.sin(R.yaw), cp = Math.cos(R.pitch), sp = Math.sin(R.pitch);
  const S = Math.min(w, h) * 0.27, ccx = x + w / 2 + 20, ccy = y + h / 2 + 6;
  const proj = (u, v, z) => { const x1 = u * cy0 - z * sy0, z1 = u * sy0 + z * cy0, y2 = v * cp - z1 * sp, z2 = v * sp + z1 * cp, f = 7 / (7 + z2); return [Math.round(ccx + x1 * S * f), Math.round(ccy - y2 * S * f), z2]; };
  const unit = (a, v) => d[a] > 1 ? v / (d[a] - 1) * 2 - 1 : 0;
  const L3 = (i, j, k) => proj(unit(0, i), unit(1, j), unit(2, k));
  G.clip(x, y, w, h);
  // the box, far edges dim
  const C8 = [];
  for (let c = 0; c < 8; ++c) C8.push(proj(c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1));
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const [a, b] of E) G.line(C8[a][0], C8[a][1], C8[b][0], C8[b][1], (C8[a][2] + C8[b][2]) / 2 > 0.2 ? 'wellLine2' : 'wellDim');
  // the axes from the corner, labelled
  const o = C8[0], ax = [['X', proj(1.35, -1, -1), 'mRh', 0], ['Y', proj(-1, 1.35, -1), 'mGh', 1], ['Z', proj(-1, -1, 1.35), 'mBh', 2]];
  for (const [lab, p, col, a] of ax) { G.line(o[0], o[1], p[0], p[1], col, 1); G.fill(p[0] - 1, p[1] - 1, 3, 3, col); const nm = axisName(set, a); K.elide('tb.ax' + lab, p[0] + 4, p[1], Math.min(90, x + w - p[0] - 6), nm, col, 'small'); }
  // the frames at their points, far first; the eight around the live point lit by weight
  const wts = plays ? corners(d, live[0], live[1], live[2]) : new Map(), N = set.frames.length;
  const tw = N > 27 ? 22 : N > 8 ? 30 : 40, th = Math.round(tw * 0.55);
  const pts = []; for (let f = 0; f < N; ++f) { const [i, j, k] = fCoord(d, f); pts.push([f, L3(i, j, k)]); }
  pts.sort((a, b) => b[1][2] - a[1][2]);
  const lp = L3(live[0], live[1], live[2]);
  if (plays) for (const [f, wgt] of wts) { const p = pts.find(q => q[0] === f)[1]; G.alpha(0.3 + 0.7 * wgt); G.line(lp[0], lp[1], p[0], p[1], 'wellHi', 1); G.alpha(1); }
  for (const [f, p] of pts) {
    const bx = p[0] - (tw >> 1), by = p[1] - (th >> 1), wgt = wts.get(f) || 0, sel = f === T.frame, near = p[2] < 0;
    G.fill(bx, by, tw, th, 'well'); G.frame(bx - 1, by - 1, tw + 2, th + 2, wgt > 0.001 ? 'amber' : sel ? 'white' : near ? 'wellDim' : 'wellLine2');
    wave(set.frames[f], bx + 1, by + 2, tw - 2, th - 4, wgt > 0.001 ? 'amber' : near ? 'opTABLE' : 'wellText', 1);
    if (wgt > 0.001) { const s = Math.round(wgt * 100) + '%', sw2 = Math.ceil(G.tw(s, 'small')) + 4; G.fill(bx + tw - sw2 + 2, by + th + 1, sw2, 9, 'amber'); K.label('tb.cw' + f, bx + tw - sw2 + 4, by + th + 5, sw2, s, 'ink', 'small'); }
  }
  if (plays) {
    // where it has been (the last second or so, fading), the lines down to the floor and back to the walls, the point
    const key = live.map(v => v.toFixed(2)).join(',');
    if (!trail.length || trail[trail.length - 1].key !== key) { trail.push({ key, p: live.slice() }); if (trail.length > 28) trail.shift(); }
    for (let k = 1; k < trail.length; ++k) { const a = L3(...trail[k - 1].p), b = L3(...trail[k].p); G.alpha(0.15 + 0.6 * k / trail.length); G.line(a[0], a[1], b[0], b[1], 'amber', 1); }
    G.alpha(1);
    const un = [0, 1, 2].map(a => unit(a, live[a])), fl = proj(un[0], -1, un[2]), wl = proj(-1, un[1], un[2]), bk = proj(un[0], un[1], -1);
    for (const [q, col] of [[fl, 'mGh'], [wl, 'mRh'], [bk, 'mBh']]) { G.alpha(0.55); G.line(lp[0], lp[1], q[0], q[1], col, 1); G.alpha(1); G.fill(q[0] - 1, q[1] - 1, 3, 3, col); }
    G.disc(lp[0], lp[1], 4, 'amber'); G.ring(lp[0], lp[1], 6, 'white', 1);
    const tp = M.status && M.status.tablePos && M.status.tablePos[U.track];
    K.label('tb.lpos', lp[0] + 9, lp[1] - 8, 96, Array.isArray(tp) ? tp.map(v => Math.round(v)).join(' ') : live.map(v => v.toFixed(1)).join(' '), 'amber', 'small');
  }
  // aiming: where a click would put the next point (the plane of the last point: Z held; shift: X; option: Y)
  const pathPts = (pathOf(op, d) || { pts: [basePos(op, d)] }).pts, lastP = pathPts[pathPts.length - 1], lastU = [0, 1, 2].map(a => unit(a, lastP[a]));
  const held = K.mouse.shift ? 0 : K.mouse.alt ? 1 : 2;
  if (T.aim && plays && isCube(d) && K.isHover('tb.cube')) {
    const pk = pickInCube(proj, lastU, held, K.mouse.x, K.mouse.y);
    if (pk) { const u = pk.map(v => v / 127 * 2 - 1), q = proj(u[0], u[1], u[2]), lq = proj(...lastU); G.alpha(0.6); G.line(lq[0], lq[1], q[0], q[1], 'rec', 1); G.alpha(1); G.ring(q[0], q[1], 6, 'rec', 2); G.ring(q[0], q[1], 3, 'white', 1); K.label('tb.aimp', q[0] + 9, q[1] + 8, 96, pk.join(' '), 'rec', 'small'); }
  }
  G.unclip();
  if (plays) drawPath(op, d, p => { const q = L3(p[0], p[1], p[2]); return [q[0], q[1]]; }, 'tb.cp', { x, y, w, h });
  // the live wave, big, in the corner
  if (plays) {
    const iw = 150, ih = 60, ix = x + 8, iy = y + h - ih - 8;
    G.fill(ix, iy, iw, ih, 'well2'); G.frame(ix - 1, iy - 1, iw + 2, ih + 2, 'amber');
    wave(waveAt(set, d, live[0], live[1], live[2]), ix + 4, iy + 14, iw - 8, ih - 20, 'amber', 2);
    K.label('tb.cl', ix + 4, iy + 7, iw - 8, 'X ' + live[0].toFixed(1) + '  Y ' + live[1].toFixed(1) + '  Z ' + live[2].toFixed(1), 'amber', 'small');
  }
  K.label('tb.cd', x + 8, y + 10, w - 16, d[0] + ' x ' + d[1] + ' x ' + d[2] + (isCube(d) ? '' : ' · NOT A CUBE'), 'wellText', 'small');
  // drag to turn it; click a frame to pick it (or aim at it)
  const near = (mx, my) => { let best = null, bd = 16; for (const [f, p] of pts) { const dd = Math.hypot(p[0] - mx, p[1] - my); if (dd < bd) { bd = dd; best = f; } } return best; };
  K.region(x, y + 18, w, h - 18, { id: 'tb.cube', cursor: T.aim ? 'bullseye' : 'rotate', cursorDrag: 'rotate', cmds: ['table.turn', 'table.frame', 'table.aimAt', 'morph.aimPoint'],
    tip: T.aim ? (isCube(d) ? 'Click a frame or a point. Shift holds X, option holds Y' : 'Morph to a frame') : 'Drag to turn. Click a frame to select it',
    move: (mx, my, ddx, ddy) => C.exec('table.turn', { yaw: ddx * 0.012, pitch: ddy * 0.012 }),
    up: (mx, my, dd) => {
      if (dd.moved) return; const f = near(mx, my), fp = f == null ? null : pts.find(q => q[0] === f)[1], onFrame = fp && Math.hypot(fp[0] - mx, fp[1] - my) < 7;
      if (f != null && (!T.aim || !isCube(d) || onFrame)) { C.exec(T.aim ? 'table.aimAt' : 'table.frame', { f }); return; } // (aiming in a cube: on a frame, the frame; else a point)
      if (T.aim && isCube(d) && plays) { const pk = pickInCube(proj, lastU, K.mouse.shift ? 0 : K.mouse.alt ? 1 : 2, mx, my); if (pk) C.exec('morph.aimPoint', { x: pk[0], y: pk[1], z: pk[2] }); else Host.say('Click inside the cube'); return; }
      if (f != null) C.exec('table.frame', { f });
    } });
}

// ======================================================================= the operator's position: X, Y, Z
// aim at a point in the cube (0..127 on each axis): a leg to anywhere inside it, not only to a frame
function aimPoint(px, py, pz) {
  const op = curOp(); if (!isTableOp(op)) return;
  const set = sets()[T.set], d = dimsOf(set);
  if (op.table !== set.name) run([O.set(opPath().concat('table'), set.name)]);
  let m = op.morph ? O.clone(op.morph) : null;
  if (!isAuto(m) || T.fresh) { // (a frame past 64, as in a resampled cube's 256: a point instead)
    const b = basePos(op, d), fi = fIndex(d, Math.round(b[0]), Math.round(b[1]), Math.round(b[2]));
    const from = fi <= 63 ? fi : { x: d[0] > 1 ? Math.round(b[0] / (d[0] - 1) * 127) : 0, y: d[1] > 1 ? Math.round(b[1] / (d[1] - 1) * 127) : 0, z: d[2] > 1 ? Math.round(b[2] / (d[2] - 1) * 127) : 0 };
    m = asAuto(m, Object.assign(newMorph(), { loop: m ? m.loop || 0 : 0, from })); T.fresh = false; }
  if (m.stages.length >= 8) { Host.say('The path is full: eight legs at most'); return; }
  const last = m.stages[m.stages.length - 1], t = last ? last.time || 400 : 400, q = v => clamp(Math.round(v), 0, 127);
  m.stages.push({ x: q(px), y: q(py), z: q(pz), time: t, sync: 0 }); m.on = 1; m.mode = 'AUTO'; setMorph(m);
  Host.say('Morph to X ' + q(px) + ' Y ' + q(py) + ' Z ' + q(pz) + ' in ' + K.ms(t));
}
// the point a click in the cube means: on the plane through the last point of the path (Z held; shift: X held;
// option: Y held), found by search on the projection; [x, y, z] 0..127
function pickInCube(proj, lastU, held, mx, my) {
  const best = { d: 1e9, u: null };
  const at = (a, b) => held === 0 ? [lastU[0], a, b] : held === 1 ? [a, lastU[1], b] : [a, b, lastU[2]];
  const look = (a0, a1, b0, b1, n) => { for (let i = 0; i <= n; ++i) for (let j = 0; j <= n; ++j) { const a = a0 + (a1 - a0) * i / n, b = b0 + (b1 - b0) * j / n, u = at(a, b), p = proj(u[0], u[1], u[2]), dd = Math.hypot(p[0] - mx, p[1] - my); if (dd < best.d) { best.d = dd; best.u = u; best.a = a; best.b = b; } } };
  look(-1, 1, -1, 1, 32);
  for (let r = 0.0625, k = 0; k < 4; ++k, r /= 4) look(best.a - r, best.a + r, best.b - r, best.b + r, 8);
  return best.d < 12 ? best.u.map(v => clamp(Math.round((v + 1) / 2 * 127), 0, 127)) : null;
}
const trail = []; // the live point's last places (drawn fading: where it has been)

function position(set, d, op, plays, live, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'OPERATOR ' + 'ABCD'[U.op] + (plays ? ' · ' + set.name : ''), { col: 'opTABLE', ink: 'ink', icon: 'T_TABLE' });
  if (!plays) {
    const lines = G.wrap(isTableOp(op) ? 'Operator ' + 'ABCD'[U.op] + ' plays ' + op.table + '.' : 'Operator ' + 'ABCD'[U.op] + ' is not a TABLE operator.', r.w, 'ui');
    lines.slice(0, 5).forEach((l, i) => K.label('tb.px' + i, r.x, r.y + 6 + i * 14, r.w, l, 'g3'));
  } else {
    const axes = [['pos', axisName(set, 0), 0], ['posY', axisName(set, 1), 1], ['posZ', axisName(set, 2), 2]];
    // the heard position (the engine's tablePos, or the morph played here) as a thin white mark on each bar: what moves
    const heard = [0, 1, 2].map(a => d[a] > 1 ? live[a] / (d[a] - 1) * 127 : 0);
    axes.forEach(([key, lab, a], i) => {
      const flat = d[a] < 2;
      const sy = r.y + i * 22;
      K.slider('tb.' + key, r.x, sy, r.w, 18, Object.assign(C.bind('op.value', { k: U.op, key }), { label: G.fit(lab, 70, 'ui'), lw: 74, vw: 28, min: 0, max: 127, def: 0, col: ['mR', 'mG', 'mB'][a], tip: flat ? 'This set has one frame along ' + 'XYZ'[a] + '. Make a cube to use it' : 'Operator ' + 'ABCD'[U.op] + ', ' + lab + ' (' + 'XYZ'[a] + '). The white mark is where it plays' }));
      if (!flat) { const sx = r.x + 74, sw = r.w - 74 - 32, mx = Math.round(sx + 1 + (sw - 2) * clamp(heard[a], 0, 127) / 127); G.fill(mx - 2, sy + 1, 1, 16, 'ink'); G.fill(mx - 1, sy + 1, 2, 16, 'white'); G.fill(mx + 1, sy + 1, 1, 16, 'ink'); } // (heard: the white mark)
    });
  }
  const yy = r.y + r.h - 18;
  K.label('tb.dims', r.x, yy + 9, r.w - 104, set.frames.length + ' FRAMES · ' + d.join(' x '), 'g3', 'small');
  K.button('tb.ncube', r.x + r.w - 98, yy, 98, 18, { cmd: 'table.newCube', iconSize: 16, label: 'NEW CUBE' });
}

// ======================================================================= the automorph: aim, and what's left in one menu
function automorph(set, d, op, plays, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'AUTOMORPH', { col: 'plusDk', icon: 'bullseye' });
  if (!plays) { G.wrap('Play this set on operator ' + 'ABCD'[U.op] + ' first.', r.w, 'ui').forEach((l, i) => K.label('tb.mx' + i, r.x, r.y + 8 + i * 14, r.w, l, 'g3')); return; }
  const m = op.morph || D.newMorph();
  K.button('tb.aim', r.x, r.y, r.w, 26, { cmd: 'table.aim', iconSize: 16, label: T.aim ? (T.view === 3 ? 'AIMING: CLICK THE GRID' : isCube(d) && T.view === 2 ? 'AIMING: CLICK IN THE CUBE' : 'AIMING: CLICK FRAMES') : 'AIM', col: 'amber', ink: 'ink' });
  K.button('tb.mon', r.x, r.y + 32, 70, 18, { cmd: 'morph.on', label: isAuto(m) ? 'ON' : m.on ? 'ENV' : 'OFF', col: 'play', ink: 'ink' }); // (ENV: MORPH is the envelope, on SOUND)
  K.pick('tb.mloop', r.x + 76, r.y + 32, r.w - 76, 18, { cmd: 'morph.loop', args: {}, opts: LOOPS, get: () => Math.min(2, m.loop || 0), set: v => C.exec('morph.loop', { value: v }), def: 0, tip: C.tipOf('morph.loop') });
  // the legs, as words
  const ly = r.y + 58, rowH = 20, rows = Math.floor((r.h - 58 - 24) / rowH);
  if (isCube(d)) { // on a cube it starts from a point (a frame is a corner of it): X, Y and Z, set by hand like the legs
    const p = fromXYZ(m, d), pt = m.from && typeof m.from === 'object';
    K.label('tb.mfrom', r.x, ly + 9, 34, 'FROM', 'ink', 'small');
    ['x', 'y', 'z'].forEach((key, axis) => K.field('tb.mf' + key, r.x + 36 + axis * 38, ly, 37, 18, { cmd: 'morph.from', get: () => p[axis], set: v => C.exec('morph.from', { axis, value: v }), min: 0, max: 127, step: 1, def: 0, bare: true, col: ['mR', 'mG', 'mB'][axis], tip: C.tipOf('morph.from', { axis }) }));
    K.elide('tb.mfromk', r.x + 154, ly + 9, r.w - 154, pt ? 'A POINT' : 'FRAME ' + ((m.from | 0) + 1), 'g3', 'small');
  } else K.elide('tb.mfrom', r.x, ly + 9, r.w, 'FROM FRAME ' + ((m.from | 0) + 1), 'ink', 'small');
  m.stages.slice(0, rows - 1).forEach((st, k) => {
    const yy = ly + (k + 1) * rowH, p = stagePoint(st, d), name = st.x != null ? 'X' + p[0].toFixed(1) + ' Y' + p[1].toFixed(1) + ' Z' + p[2].toFixed(1) : 'FRAME ' + ((st.to | 0) + 1);
    if (st.x != null && isCube(d)) { // a point in the cube: X, Y and Z to set by hand
      K.label('tb.sn' + k, r.x, yy + 9, 12, String(k + 1), 'ink', 'small');
      ['x', 'y', 'z'].forEach((key, axis) => K.field('tb.sp' + k + key, r.x + 10 + axis * 38, yy, 37, 18, { cmd: 'morph.point', get: () => st[key] || 0, set: v => C.exec('morph.point', { k, axis, value: v }), min: 0, max: 127, step: 1, def: 0, bare: true, col: ['mR', 'mG', 'mB'][axis], tip: C.tipOf('morph.point', { k, axis }) }));
    } else K.elide('tb.sn' + k, r.x, yy + 9, 96, (k + 1) + ' TO ' + name, 'ink', 'small');
    const tx0 = st.x != null && isCube(d) ? 125 : 100; // (a point's X Y Z take a little more room than a frame's name)
    if (st.sync) K.pick('tb.sst' + k, r.x + tx0, yy, r.w - tx0 - 46, 18, { cmd: 'morph.time', args: { k }, opts: D.SYNCS, get: () => st.sync, set: v => C.exec('morph.time', { k, sync: Math.max(1, v) }), tip: 'Leg time, in beats' });
    else K.field('tb.stm' + k, r.x + tx0, yy, r.w - tx0 - 46, 18, { cmd: 'morph.time', args: { k }, get: () => st.time, set: v => C.exec('morph.time', { k, time: v }), min: 10, max: 20000, step: 10, def: 400, fmt: K.ms, tip: 'Leg time' });
    K.button('tb.ssy' + k, r.x + r.w - 42, yy, 20, 18, { cmd: 'morph.sync', args: { k }, label: '', col: 'amber', ink: 'ink' });
    K.button('tb.sdel' + k, r.x + r.w - 20, yy, 20, 18, { cmd: 'morph.delLeg', args: { k }, label: '' });
  });
  K.button('tb.mclr', r.x, r.y + r.h - 18, r.w, 18, { cmd: 'morph.clear', label: 'CLEAR THE PATH' });
}
V.tableLo = { sets, curSet, curOp, dimsOf, isCube, livePos, cube, waterfall, grid, axesOf, axisName, playsSet, wave, morphOf, fCoord, build, paint, stagePoint, fromXYZ, editable, LOOPS, SHAPES, TOOLS }; // (LO-RES's TABLE draws the same pictures)
})();
