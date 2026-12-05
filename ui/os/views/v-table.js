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
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'table', name: 'TABLE', icon: 'pTable', tip: 'Wavetables in 3D: draw them, turn the cube, aim the automorph', draw });
const TOOLS = [{ icon: 'smooth16', tip: 'Smooth brush: draws and softens' }, { icon: 'step16', tip: 'Steps: sixteen flat steps, a stepped wave' }, { icon: 'pencil16', tip: 'Pencil: exactly where you draw' }];
const SHAPES = { SINE: i => Math.sin(i / 256 * 2 * Math.PI), SAW: i => 1 - i / 128, SQUARE: i => i < 128 ? 1 : -1, TRIANGLE: i => i < 64 ? i / 64 : i < 192 ? 2 - i / 64 : i / 64 - 4, NOISE: () => Math.random() * 2 - 1 };
const VIEWS = [{ label: 'DRAW', icon: 'pencil16', tip: 'Draw a frame with the mouse, or build it from harmonics' }, { label: '3D', icon: 'waterfall16', tip: 'The set as a waterfall: every frame, the waves in between, and the live one moving' }, { label: 'CUBE', icon: 'cube16', tip: 'The set as a cube of frames, X Y and Z: drag to turn it' }];
const LOOPS = ['ONCE', 'LOOP', 'BACK AND FORTH'];
const SYNC_BEATS = [0, 16, 8, 4, 2, 1, 0.5, 0.25, 0.125, 2 / 3, 1 / 3, 1 / 6, 0.75];
const T = U.table;
if (T.view == null) T.view = 1;
if (!T.rot) T.rot = { yaw: -0.65, pitch: 0.42 };
T.aim = !!T.aim; T.page = T.page || 0;
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('keydown', e => { if (e.key === 'Escape' && T.aim) { T.aim = false; K.say('Automorph: done aiming'); } });

function sets() { return D.tableSets(M.song); }
function curOp() { const pt = V.patch(); return pt.ops[U.op]; }
function isTableOp(op) { return op && op.type === 'TABLE'; }
// a set's shape: [nx, ny, nz], frames = nx·ny·nz; a set without dims is a row of frames
function dimsOf(set) {
  const n = set.frames.length, src = set.rom ? (D.romTables().find(s => s.name === set.name) || {}) : set.user || {};
  const d = src.dims;
  if (Array.isArray(d) && d.length === 3 && d[0] * d[1] * d[2] === n) return d.map(v => Math.max(1, v | 0));
  return [Math.max(1, n), 1, 1];
}
V.tableDims = dimsOf;
const isCube = d => d[1] > 1 || d[2] > 1;
const fIndex = (d, i, j, k) => i + d[0] * (j + d[1] * k);
const fCoord = (d, f) => [f % d[0], Math.floor(f / d[0]) % d[1], Math.floor(f / (d[0] * d[1]))];
// a user set to draw in: drawing on a ROM set copies it first
function editable(set) {
  if (!set.rom) return set;
  const s = M.song, name = 'USER ' + (s.tables.length + 1);
  const u = { name, frames: set.frames.map(f => D.frameToB64(f)) }; const d = dimsOf(set); if (isCube(d)) u.dims = d.slice();
  s.tables.push(u); T.set = sets().findIndex(x => x.name === name);
  const op = curOp(); if (isTableOp(op) && op.table === set.name) op.table = name;
  K.say(set.name + ' is in ROM: drawing in a copy, ' + name);
  return sets()[T.set];
}
function writeFrame(set, k, f) { set.user.frames[k] = D.frameToB64(f); }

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
const legMs = st => st.sync ? SYNC_BEATS[st.sync] * 60000 / (M.song.bpm || 120) : st.time || 1;
// the morph's path: points in lattice units, and the time of each leg
function pathOf(op, d) {
  const m = op.morph; if (!m || !m.stages || !m.stages.length) return null;
  const pts = [m.fromPt ? stagePoint(m.fromPt, d) : fCoord(d, clamp(m.from | 0, 0, d[0] * d[1] * d[2] - 1))];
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
// aim at a frame: the first click starts from where the operator is; a click on the last point takes it back
function aimAt(f) {
  const op = curOp(); if (!isTableOp(op)) { K.say('Operator ' + 'ABCD'[U.op] + ' is not a TABLE operator'); return; }
  const set = sets()[T.set], d = dimsOf(set);
  if (op.table !== set.name) { op.table = set.name; }
  let m = op.morph;
  if (!m || !m.on || T.fresh) { const b = basePos(op, d); m = op.morph = Object.assign(newMorph(), { loop: m ? m.loop || 0 : 0, from: fIndex(d, Math.round(b[0]), Math.round(b[1]), Math.round(b[2])) }); T.fresh = false; }
  const last = m.stages[m.stages.length - 1];
  const same = st => st && (st.x != null ? fIndex(d, ...stagePoint(st, d).map(Math.round)) === f : st.to === f);
  if (same(last)) { m.stages.pop(); K.say('Took back the last leg'); return; }
  if (m.stages.length >= 8) { K.say('Eight legs is the most'); return; }
  const t = last ? last.time || 400 : 400;
  if (isCube(d)) { const [i, j, k] = fCoord(d, f); m.stages.push({ x: Math.round(i / Math.max(1, d[0] - 1) * 127), y: Math.round(j / Math.max(1, d[1] - 1) * 127), z: Math.round(k / Math.max(1, d[2] - 1) * 127), time: t, sync: 0 }); }
  else m.stages.push({ to: f, time: t, sync: 0 });
  m.on = 1;
  K.say('Morph to frame ' + (f + 1) + ' in ' + K.ms(t));
}
function frameMenu(f, x, y) {
  const items = [
    { label: 'DRAW IT', icon: 'pencil', tip: 'Select this frame and draw it', act: () => { T.frame = f; T.view = 0; } },
    { label: 'MORPH TO HERE', icon: 'bullseye', tip: 'The operator morphs from where it is to this frame', act: () => { T.fresh = !T.aim; aimAt(f); } },
    { label: 'PLAY FROM HERE', icon: 'play', tip: 'Set the operator\'s position to this frame', act: () => { const op = curOp(); if (!isTableOp(op)) return; const d = dimsOf(sets()[T.set]), [i, j, k] = fCoord(d, f); op.pos = Math.round(i / Math.max(1, d[0] - 1) * 127); op.posY = Math.round(j / Math.max(1, d[1] - 1) * 127); op.posZ = Math.round(k / Math.max(1, d[2] - 1) * 127); } },
  ];
  K.openMenu('tb.fmenu', x, y, 170, items, -1, i => items[i].act());
}
// a frame's region: select (or aim), and its menu on a right click
function frameHit(id, f, x, y, w, h, tip) {
  K.region(x, y, w, h, { id, cursor: T.aim ? 'bullseye' : 'finger', tip: T.aim ? 'Morph to frame ' + (f + 1) + ' (click the last one again to take it back)' : tip,
    down: (mx, my, e) => { if (e && e.button === 2) { K.drag = null; frameMenu(f, mx, my); } },
    click: () => { if (T.aim) aimAt(f); else T.frame = f; } });
}
// the path drawn over any view: dotted, a time on each leg you drag to change it
function drawPath(op, d, toXY, idp, clipR) {
  const p = pathOf(op, d); if (!p) return;
  const on = op.morph.on, xy = p.pts.map(toXY);
  G.dots(xy, on ? 'amber' : 'wellDim', 2, 2, 1);
  xy.forEach(([px, py], k) => { G.fill(px - 2, py - 2, 5, 5, k === 0 ? 'white' : on ? 'amber' : 'wellDim'); G.frame(px - 3, py - 3, 7, 7, 'black'); });
  p.ms.forEach((ms, k) => {
    const st = op.morph.stages[k], [ax, ay] = xy[k], [bx, by] = xy[k + 1], s = st.sync ? D.SYNCS[st.sync] : K.ms(st.time || 0);
    const tw = Math.ceil(G.tw(s, 'small')) + 6, lx = Math.round((ax + bx) / 2 - tw / 2), ly = Math.round((ay + by) / 2 - 12);
    if (clipR && (lx < clipR.x || lx + tw > clipR.x + clipR.w || ly < clipR.y || ly + 10 > clipR.y + clipR.h)) return;
    G.fill(lx, ly, tw, 10, on ? 'amber' : 'g8'); G.frame(lx - 1, ly - 1, tw + 2, 12, 'black');
    K.label(idp + '.tl' + k, lx + 3, ly + 5, tw - 4, s, 'ink', 'small');
    K.region(lx - 1, ly - 1, tw + 2, 12, { id: idp + '.leg' + k, cursor: 'ew', tip: 'Leg ' + (k + 1) + ': ' + s + '. Drag across to make it longer or shorter' + (st.sync ? ' (in beats)' : ''),
      move: (mx, my, dx) => { const dd = K.drag; dd.acc += dx; const steps = Math.trunc(dd.acc / 4); if (!steps) return; dd.acc -= steps * 4;
        if (st.sync) st.sync = clamp(st.sync - steps, 1, D.SYNCS.length - 1); else st.time = clamp(Math.round(((st.time || 400) * Math.pow(1.06, steps)) / 10) * 10, 10, 20000); } });
  });
}

// ======================================================================= the page
function draw(r) {
  const s = M.song, all = sets(); T.set = clamp(T.set, 0, all.length - 1);
  let set = all[T.set]; if (!set) return;
  T.frame = clamp(T.frame, 0, set.frames.length - 1);
  const d = dimsOf(set), op = curOp(), useOk = isTableOp(op), plays = useOk && op.table === set.name;
  const c = V.header(r, 'TABLE', 'pTable');
  const hy = r.y + 4;
  K.pick('tb.set', r.x + 130, hy, 190, 18, { label: 'SET', lc: 'g11', opts: all.map(x => ({ label: x.name, icon: x.rom ? 'oTABLE' : 'pencil' })), get: () => T.set, set: v => { T.set = v; T.frame = 0; T.page = 0; }, tip: 'The wavetable set: ROM sets, and the ones drawn for this song' });
  K.button('tb.new', r.x + 326, hy, 26, 18, { icon: 'plus', tip: 'A new set: one sine frame', click: () => { s.tables.push({ name: 'USER ' + (s.tables.length + 1), frames: [D.frameToB64(Float32Array.from({ length: 256 }, (_, i) => SHAPES.SINE(i)))] }); T.set = sets().length - 1; T.frame = 0; } });
  K.button('tb.copy', r.x + 356, hy, 26, 18, { icon: 'dup', tip: 'Copy this set to a new user set', click: () => { const u = { name: 'USER ' + (s.tables.length + 1), frames: set.frames.map(f => D.frameToB64(f)) }; if (isCube(d)) u.dims = d.slice(); s.tables.push(u); T.set = sets().length - 1; } });
  if (!set.rom) {
    K.textField('tb.name', r.x + 388, hy, 110, 18, { get: () => set.user.name, set: v => { const old = set.user.name; set.user.name = v; for (const t of s.tracks) for (const p of [t.patch].concat(t.kit || []).filter(Boolean)) for (const o of p.ops) if (o.table === old) o.table = v; }, max: 10, tip: "The set's name: click to rename it" });
    K.button('tb.del', r.x + 502, hy, 26, 18, { icon: 'trash', tip: 'Delete this set (undo brings it back)', click: () => { s.tables.splice(s.tables.indexOf(set.user), 1); T.set = 0; } });
  }
  K.button('tb.use', r.x + r.w - 220, hy, 214, 18, { icon: 'link', label: plays ? 'OPERATOR ' + 'ABCD'[U.op] + ' PLAYS THIS' : 'PLAY ON OPERATOR ' + 'ABCD'[U.op], on: plays, col: 'opTABLE', ink: 'ink',
    tip: 'Use this set on operator ' + 'ABCD'[U.op] + ' of ' + V.patch().name, click: () => { if (!op.morph) op.morph = D.newMorph(); op.type = 'TABLE'; op.table = set.name; K.say('Operator ' + 'ABCD'[U.op] + ' plays ' + set.name); } });
  const live = useOk && plays ? livePos(op, d) : [T.frame % d[0], 0, 0];
  // ---- the strip of frames
  strip(set, d, op, plays, live, c.x + 6, c.y, c.w - 12, 52);
  // ---- the left: a view and its tools; the right: the operator's position and the automorph
  const rw = 252, lx = c.x + 6, lw = c.w - 12 - rw - 10, ty = c.y + 60, vy = ty + 26, vh = c.y + c.h - 6 - vy;
  K.seg('tb.view', lx, ty, 210, 20, { opts: VIEWS, get: () => T.view, set: v => { T.view = v; } });
  if (T.view === 0) {
    const tb = K.flow(lx + 222, ty, 4);
    K.seg('tb.tool', tb.take(96), ty, 96, 20, { opts: TOOLS, get: () => T.tool, set: v => { T.tool = v; } });
    K.menuButton('tb.shape', tb.take(104) + 4, ty, 100, 20, { icon: 'plus', label: 'NEW WAVE', menuW: 150, tip: 'Replace the frame with a plain wave', items: () => Object.keys(SHAPES).map(n => ({ label: n, tip: 'Replace the frame with a ' + n.toLowerCase(), act: () => { set = editable(set); writeFrame(set, T.frame, Float32Array.from({ length: 256 }, (_, i) => SHAPES[n](i))); } })) });
    tb.take(4);
    const op1 = (lab, tip, fn) => K.button('tb.op' + lab, tb.take(46), ty, 46, 20, { label: lab, tip, click: () => { set = editable(set); writeFrame(set, T.frame, fn(Float32Array.from(set.frames[T.frame]))); } });
    op1('NORM', 'Normalize: as loud as it can be, centred', f => { let m = 0, a = 0; f.forEach(v => { a += v; }); a /= 256; f.forEach((v, i) => { f[i] = v - a; m = Math.max(m, Math.abs(f[i])); }); return m ? f.map(v => v / m) : f; });
    op1('INV', 'Invert: upside down', f => f.map(v => -v));
    op1('REV', 'Reverse: back to front', f => f.reverse());
    drawView(set, lx, vy, lw, vh - 84);
    harmonics(set, lx, vy + vh - 78, lw, 78);
  } else if (T.view === 1) waterfall(set, d, op, plays, live, lx, vy, lw, vh);
  else {
    K.button('tb.reset', lx + 222, ty, 110, 20, { icon: 'rotate16', iconSize: 16, label: 'SQUARE ON', tip: 'Turn the cube back to the way it started', click: () => { T.rot = { yaw: -0.65, pitch: 0.42 }; } });
    cube(set, d, op, plays, live, lx, vy, lw, vh);
  }
  position(set, d, op, plays, live, lx + lw + 10, ty, rw, 150);
  automorph(set, d, op, plays, lx + lw + 10, ty + 158, rw, c.y + c.h - 6 - (ty + 158));
}

// ======================================================================= the strip
function strip(set, d, op, plays, live, x, y, w, h) {
  const n = set.frames.length, bw = 26, sw = w - bw - 6, per = Math.max(8, Math.min(16, n)), pages = Math.ceil(n / per);
  T.page = clamp(T.page, 0, pages - 1);
  if (T.frame < T.page * per || T.frame >= (T.page + 1) * per) T.page = Math.floor(T.frame / per);
  const f0 = T.page * per, fw = (sw - (per - 1) * 4) / per, cx = k => x + (k - f0) * (fw + 4) + fw / 2;
  for (let s2 = 0; s2 < per; ++s2) {
    const k = f0 + s2, fx = Math.round(x + s2 * (fw + 4)), fww = Math.round(fw), f = set.frames[k];
    if (!f) {
      if (k === n && !set.rom && n < 8 && !isCube(d)) K.button('tb.addf', fx, y, fww, h, { icon: 'plus', label: fww > 60 ? 'FRAME' : '', tip: 'Add a frame: a copy of the last', click: () => { set = editable(set); set.user.frames.push(set.user.frames[set.user.frames.length - 1]); T.frame = set.user.frames.length - 1; } });
      else G.dither(fx, y, fww, h, 'g10', 'g11');
      continue;
    }
    const sel = T.frame === k, hv = K.isHover('tb.f' + k), w8 = corners(d, live[0], live[1], live[2]).get(k) || 0;
    G.fill(fx, y, fww, h, 'well'); G.frame(fx - 1, y - 1, fww + 2, h + 2, sel ? 'amber' : hv ? 'white' : 'g5', sel ? 2 : 1);
    if (plays && w8 > 0.001) G.fill(fx, y + h - 3, Math.max(1, Math.round(fww * w8)), 3, 'amber');
    wave(f, fx + 3, y + 4, fww - 6, h - 18, sel ? 'opTABLE' : 'wellText', 1);
    const [i, j, kk] = fCoord(d, k);
    K.label('tb.fn' + k, fx + 4, y + h - 9, fww - 8, isCube(d) && fww > 50 ? (k + 1) + ' · ' + i + j + kk : String(k + 1), sel ? 'amber' : 'wellDim', 'small');
    frameHit('tb.f' + k, k, fx, y, fww, h, 'Frame ' + (k + 1) + (isCube(d) ? ' (X' + i + ' Y' + j + ' Z' + kk + ')' : '') + ': click to select it; right-click for MORPH TO HERE');
    if (sel) K.button('tb.fm' + k, fx + fww - 15, y + 2, 13, 12, { icon: 'caret', flat: true, face: 'well', inkOff: 'wellText', tip: 'This frame: draw it, morph to here, play from here', click: () => frameMenu(k, fx + fww - 15, y + 15) });
  }
  if (plays && !isCube(d)) drawPath(op, d, p => [Math.round(cx(p[0])), y + Math.round(h / 2)], 'tb.sp', { x, y, w: sw, h });
  const bx = x + w - bw;
  if (pages > 1) { K.button('tb.pgl', bx, y, bw, 16, { icon: 'left', disabled: T.page === 0, tip: 'Earlier frames', click: () => { T.page--; T.frame = T.page * per; } }); K.button('tb.pgr', bx, y + 18, bw, 16, { icon: 'right', disabled: T.page >= pages - 1, tip: 'Later frames', click: () => { T.page++; T.frame = T.page * per; } }); return; }
  const cube3 = isCube(d);
  K.button('tb.fdup', bx, y, bw, 16, { icon: 'dup', disabled: n >= 8 || cube3, tip: cube3 ? 'A cube keeps its shape: draw its frames instead' : 'Duplicate this frame after itself', click: () => { const k = T.frame; set = editable(set); set.user.frames.splice(k + 1, 0, set.user.frames[k]); T.frame = k + 1; } });
  K.button('tb.fdel', bx, y + 18, bw, 16, { icon: 'trash', disabled: n <= 1 || cube3, tip: cube3 ? 'A cube keeps its shape' : 'Delete this frame', click: () => { set = editable(set); set.user.frames.splice(T.frame, 1); T.frame = Math.max(0, T.frame - 1); } });
  K.button('tb.fmov', bx, y + 36, bw, 16, { icon: 'right', disabled: T.frame >= n - 1 || cube3, tip: 'Move this frame one later', click: () => { const k = T.frame; set = editable(set); const a = set.user.frames; [a[k], a[k + 1]] = [a[k + 1], a[k]]; T.frame = k + 1; } });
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
  K.region(gx, gy, dw, dh, { id: 'tb.draw', cursor: 'pencil', tip: 'Draw the frame with the mouse. ' + TOOLS[T.tool].tip,
    down: (mx, my) => { set = editable(set); K.drag.buf = Float32Array.from(set.frames[T.frame]); K.drag.last = [toI(mx), toV(my)]; paint(K.drag.buf, toI(mx), toV(my), toI(mx), toV(my)); writeFrame(set, T.frame, K.drag.buf); },
    move: (mx, my) => { const dd = K.drag; if (!dd.buf) return; const i = toI(mx), v = toV(my); paint(dd.buf, dd.last[0], dd.last[1], i, v); dd.last = [i, v]; writeFrame(sets()[T.set], T.frame, dd.buf); } });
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
  const r = K.panel(x, y, w, h, 'HARMONICS: DRAW WHAT THE FRAME IS MADE OF', { col: 'g3', icon: 'pMix', right: 0 });
  const n = 16, bwid = 60, hw = r.w - bwid - 8, bw = hw / n, bh = r.h;
  if (!K.isDrag('tb.harm')) {
    const f = set.frames[T.frame], mags = [];
    for (let k = 1; k <= n; ++k) { let re = 0, im = 0; for (let i = 0; i < 256; ++i) { const a = 2 * Math.PI * k * i / 256; re += f[i] * Math.cos(a); im += f[i] * Math.sin(a); } mags.push(Math.hypot(re, im) / 128); }
    const top = Math.max(1e-6, ...mags); T.harm = mags.map(m => Math.min(1, m / top));
  }
  const hs = T.harm;
  G.well(r.x, r.y, hw, bh, 'well');
  hs.forEach((v, k) => { const hh = Math.round(v * (bh - 2)); G.fill(Math.round(r.x + k * bw + 1), r.y + bh - 1 - hh, Math.max(1, Math.round(bw) - 2), hh, k % 2 ? 'opTABLE' : 'plus'); });
  K.region(r.x, r.y, hw, bh, { id: 'tb.harm', cursor: 'ns', tip: 'Draw the harmonics (1 to 16); the frame is built from them as you draw',
    down: (mx, my) => setH(mx, my), move: (mx, my) => setH(mx, my) });
  function setH(mx, my) { const k = clamp(Math.floor((mx - r.x) / bw), 0, n - 1); hs[k] = clamp((r.y + bh - my) / bh, 0, 1); const st = editable(sets()[T.set]); writeFrame(st, T.frame, build(hs)); }
  const bx = r.x + r.w - bwid;
  K.button('tb.hclr', bx, r.y, bwid, Math.floor(bh / 2) - 2, { icon: 'init', label: 'ONE', tip: 'Back to just the fundamental: a sine', click: () => { hs.fill(0); hs[0] = 1; const st = editable(sets()[T.set]); writeFrame(st, T.frame, build(hs)); } });
  K.button('tb.hsaw', bx, r.y + Math.ceil(bh / 2) + 2, bwid, Math.floor(bh / 2) - 2, { label: '1/N', tip: 'Every harmonic at 1/n: a saw', click: () => { hs.forEach((_, k) => { hs[k] = 1 / (k + 1); }); const st = editable(sets()[T.set]); writeFrame(st, T.frame, build(hs)); } });
}
function build(hs) { const f = new Float32Array(256); let m = 0; for (let i = 0; i < 256; ++i) { let s = 0; hs.forEach((a, k) => { s += a * Math.sin((k + 1) * i / 256 * 2 * Math.PI); }); f[i] = s; m = Math.max(m, Math.abs(s)); } return m ? f.map(v => v / m) : f; }

// ======================================================================= 3D: the waterfall
// Back to front, each wave hides what is behind it (hidden lines); the waves in between the
// frames are drawn faint, so you can see how one frame turns into the next; the live wave moves.
function waterfall(set, d, op, plays, live, x, y, w, h) {
  G.well(x, y, w, h, 'well');
  const n = set.frames.length, sub = n <= 8 ? 3 : n <= 16 ? 1 : 0, L = (n - 1) * (sub + 1) + 1;
  const dx = L > 1 ? Math.min(16, w * 0.34 / (L - 1)) : 0, dy = L > 1 ? Math.min(12, h * 0.52 / (L - 1)) : 0;
  const ww = w - 24 - dx * (L - 1), amp = Math.max(8, Math.min(h * 0.16, (h - dy * (L - 1)) / 2 - 12));
  const org = j => [x + 12 + dx * j, y + h - amp - 14 - dy * j];
  const items = [];
  for (let j = 0; j < L; ++j) items.push({ j, f: j / (sub + 1), real: j % (sub + 1) === 0 });
  // where the live wave sits: its lattice point as a fractional frame index
  const fl = isCube(d) ? fIndex(d, Math.round(live[0]), Math.round(live[1]), Math.round(live[2])) : live[0];
  if (plays) items.push({ j: fl * (sub + 1), f: fl, live: true });
  items.sort((a, b) => b.j - a.j || (a.live ? 1 : -1));
  const frameAt = fi => { const a = Math.floor(fi), b = Math.min(n - 1, a + 1), u = fi - a, fa = set.frames[a], fb = set.frames[b], out = new Float32Array(256); for (let i = 0; i < 256; ++i) out[i] = fa[i] * (1 - u) + fb[i] * u; return out; };
  G.clip(x, y, w, h);
  for (const it of items) {
    const [ox, oy] = org(it.j), wv = it.live ? waveAt(set, d, live[0], live[1], live[2]) : it.real ? set.frames[Math.round(it.f)] : frameAt(it.f);
    const pts = [], np = Math.max(2, Math.round(ww / 2));
    for (let i = 0; i <= np; ++i) pts.push([ox + i * ww / np, oy - wv[Math.min(255, Math.floor(i / np * 255.999))] * amp]);
    G.fillPoly(pts.concat([[ox + ww, oy + amp + 3], [ox, oy + amp + 3]]), 'well');
    const k = Math.round(it.f), sel = it.real && k === T.frame;
    const c = it.live ? 'amber' : sel ? 'white' : it.real ? 'opTABLE' : 'wellLine2';
    G.poly(pts, c, it.live ? 2 : 1);
    if (it.real) { G.fill(Math.round(ox) - 1, Math.round(oy), 3, 1, 'wellDim'); K.label('tb.wn' + k, Math.round(ox + ww) + 4, Math.round(oy), 20, String(k + 1), sel ? 'white' : 'wellDim', 'small'); }
  }
  G.unclip();
  // the frames to click (front ones on top), and the path
  const band = Math.max(6, Math.round(dy * (sub + 1)));
  for (let k = n - 1; k >= 0; --k) { const [ox, oy] = org(k * (sub + 1)); frameHit('tb.wf' + k, k, Math.round(ox), Math.round(oy - band / 2), Math.round(ww), band, 'Frame ' + (k + 1) + ': click to select it; right-click for MORPH TO HERE'); }
  if (plays && !isCube(d)) drawPath(op, d, p => { const [ox, oy] = org(p[0] * (sub + 1)); return [Math.round(ox), Math.round(oy)]; }, 'tb.wp', { x, y, w, h });
  K.label('tb.wl', x + 8, y + 10, w - 16, plays ? 'THE LIVE WAVE IN AMBER · THE WAVES IN BETWEEN, FAINT' : 'FRAMES FRONT TO BACK · THE WAVES IN BETWEEN, FAINT', 'wellText', 'small');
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
  const o = C8[0], ax = [['X', proj(1.35, -1, -1), 'mRh'], ['Y', proj(-1, 1.35, -1), 'mGh'], ['Z', proj(-1, -1, 1.35), 'mBh']];
  for (const [lab, p, col] of ax) { G.line(o[0], o[1], p[0], p[1], col, 1); G.fill(p[0] - 1, p[1] - 1, 3, 3, col); K.label('tb.ax' + lab, p[0] + 4, p[1], 10, lab, col, 'ui'); }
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
  if (plays) { G.disc(lp[0], lp[1], 4, 'amber'); G.ring(lp[0], lp[1], 6, 'white', 1); }
  G.unclip();
  if (plays) drawPath(op, d, p => { const q = L3(p[0], p[1], p[2]); return [q[0], q[1]]; }, 'tb.cp', { x, y, w, h });
  // the live wave, big, in the corner
  if (plays) {
    const iw = 150, ih = 60, ix = x + 8, iy = y + h - ih - 8;
    G.fill(ix, iy, iw, ih, 'well2'); G.frame(ix - 1, iy - 1, iw + 2, ih + 2, 'amber');
    wave(waveAt(set, d, live[0], live[1], live[2]), ix + 4, iy + 14, iw - 8, ih - 20, 'amber', 2);
    K.label('tb.cl', ix + 4, iy + 7, iw - 8, 'X ' + live[0].toFixed(1) + '  Y ' + live[1].toFixed(1) + '  Z ' + live[2].toFixed(1), 'amber', 'small');
  }
  K.label('tb.cd', x + 8, y + 10, w - 16, d[0] + ' x ' + d[1] + ' x ' + d[2] + (isCube(d) ? ' · THE EIGHT FRAMES ROUND THE POINT, BY WEIGHT' : ' · A ROW OF FRAMES: MAKE A CUBE ON THE RIGHT'), 'wellText', 'small');
  // drag to turn it; click a frame to pick it (or aim at it)
  const near = (mx, my) => { let best = null, bd = 16; for (const [f, p] of pts) { const dd = Math.hypot(p[0] - mx, p[1] - my); if (dd < bd) { bd = dd; best = f; } } return best; };
  K.region(x, y + 18, w, h - 18, { id: 'tb.cube', cursor: T.aim ? 'bullseye' : 'rotate', cursorDrag: 'rotate', tip: T.aim ? 'Click a frame: morph to it' : 'Drag to turn the cube; click a frame to pick it',
    move: (mx, my, ddx, ddy) => { R.yaw += ddx * 0.012; R.pitch = clamp(R.pitch + ddy * 0.012, -1.45, 1.45); },
    up: (mx, my, dd) => { if (dd.moved) return; const f = near(mx, my); if (f == null) return; if (T.aim) aimAt(f); else T.frame = f; } });
}

// ======================================================================= the operator's position: X, Y, Z
function position(set, d, op, plays, live, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'OPERATOR ' + 'ABCD'[U.op] + (plays ? ' · ' + set.name : ''), { col: 'opTABLE', ink: 'ink', icon: 'T_TABLE' });
  if (!plays) {
    const lines = G.wrap(isTableOp(op) ? 'Operator ' + 'ABCD'[U.op] + ' plays ' + op.table + '. Use the button at the top right to play this set.' : 'Operator ' + 'ABCD'[U.op] + ' is not a TABLE operator. Use the button at the top right, or pick another on SOUND.', r.w, 'ui');
    lines.slice(0, 5).forEach((l, i) => K.label('tb.px' + i, r.x, r.y + 6 + i * 14, r.w, l, 'g3'));
  } else {
    const axes = [['pos', 'X', 0], ['posY', 'Y', 1], ['posZ', 'Z', 2]];
    axes.forEach(([key, lab, a], i) => {
      const flat = d[a] < 2;
      K.slider('tb.' + key, r.x, r.y + i * 22, r.w, 18, { label: lab, lw: 16, vw: 28, get: () => op[key] || 0, set: v => { op[key] = v; }, min: 0, max: 127, def: 0, col: ['mR', 'mG', 'mB'][a], tip: flat ? lab + ': this set has one frame along ' + lab + ' (make a cube to use it)' : 'Where operator ' + 'ABCD'[U.op] + ' sits along ' + lab + ' (TABLE ' + lab + ' in the mod matrix)' });
    });
  }
  const yy = r.y + r.h - 18;
  K.label('tb.dims', r.x, yy + 9, r.w - 104, set.frames.length + ' FRAMES · ' + d.join(' x '), 'g3', 'small');
  K.button('tb.ncube', r.x + r.w - 98, yy, 98, 18, { icon: 'cube16', iconSize: 16, label: 'NEW CUBE', tip: 'A new 2 x 2 x 2 cube made from the first eight frames of this set: X, Y and Z to move through', click: () => newCube(set) });
}
function newCube(set) {
  const s = M.song, name = 'CUBE ' + (s.tables.filter(t => /^CUBE/.test(t.name)).length + 1), n = set.frames.length;
  s.tables.push({ name, dims: [2, 2, 2], frames: Array.from({ length: 8 }, (_, i) => D.frameToB64(set.frames[i % n])) });
  T.set = sets().findIndex(x => x.name === name); T.frame = 0; T.view = 2;
  const op = curOp(); if (isTableOp(op)) { op.table = name; }
  K.say('Made ' + name + ' from ' + set.name + ': eight corners. Draw them, turn it, move X Y Z');
}

// ======================================================================= the automorph: aim, and what's left in one menu
function automorph(set, d, op, plays, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'AUTOMORPH', { col: 'plusDk', icon: 'bullseye' });
  if (!plays) { G.wrap('Play this set on the operator first: the button at the top right.', r.w, 'ui').forEach((l, i) => K.label('tb.mx' + i, r.x, r.y + 8 + i * 14, r.w, l, 'g3')); return; }
  const m = op.morph = op.morph || D.newMorph();
  K.toggle('tb.aim', r.x, r.y, r.w, 26, { icon: 'bullseye16', iconSize: 16, label: T.aim ? 'AIMING: CLICK FRAMES' : 'AIM', col: 'amber', ink: 'ink', get: () => T.aim, set: v => { T.aim = !!v; T.fresh = !!v && !(m.on && m.stages.length); }, tip: T.aim ? 'Click frames in the strip, the waterfall or the cube; click here or press Escape when done' : 'Aim the automorph: the pointer becomes a bullseye; click the frames to morph through' });
  K.toggle('tb.mon', r.x, r.y + 32, 70, 18, { icon: 'power', label: m.on ? 'ON' : 'OFF', col: 'play', ink: 'ink', get: () => m.on, set: v => { m.on = v; }, tip: 'Automorph on or off: it starts again at each note' });
  K.pick('tb.mloop', r.x + 76, r.y + 32, r.w - 76, 18, { opts: LOOPS, get: () => Math.min(2, m.loop || 0), set: v => { m.loop = v; }, def: 0, tip: 'At the end: stop there (ONCE), start again (LOOP), or go back and forth' });
  // the legs, as words
  const ly = r.y + 58, rowH = 20, rows = Math.floor((r.h - 58 - 24) / rowH);
  const d0 = fCoord(d, m.from | 0);
  K.label('tb.mfrom', r.x, ly + 9, r.w, 'FROM FRAME ' + ((m.from | 0) + 1) + (isCube(d) ? ' (' + d0.join(' ') + ')' : ''), 'ink', 'small');
  m.stages.slice(0, rows - 1).forEach((st, k) => {
    const yy = ly + (k + 1) * rowH, p = stagePoint(st, d), name = st.x != null ? 'X' + p[0].toFixed(1) + ' Y' + p[1].toFixed(1) + ' Z' + p[2].toFixed(1) : 'FRAME ' + ((st.to | 0) + 1);
    K.label('tb.sn' + k, r.x, yy + 9, 96, (k + 1) + ' TO ' + name, 'ink', 'small');
    if (st.sync) K.pick('tb.sst' + k, r.x + 100, yy, r.w - 146, 18, { opts: D.SYNCS, get: () => st.sync, set: v => { st.sync = Math.max(1, v); }, tip: 'How long this leg takes, in beats' });
    else K.field('tb.stm' + k, r.x + 100, yy, r.w - 146, 18, { get: () => st.time, set: v => { st.time = v; }, min: 10, max: 20000, step: 10, def: 400, fmt: K.ms, tip: 'How long this leg takes' });
    K.button('tb.ssy' + k, r.x + r.w - 42, yy, 20, 18, { icon: 'metro', on: !!st.sync, col: 'amber', ink: 'ink', tip: st.sync ? 'Synced to the tempo: click for milliseconds' : 'In milliseconds: click to sync to the tempo', click: () => { st.sync = st.sync ? 0 : 5; } });
    K.button('tb.sdel' + k, r.x + r.w - 20, yy, 20, 18, { icon: 'del', tip: 'Remove this leg', click: () => { m.stages.splice(k, 1); } });
  });
  if (!m.stages.length) G.wrap('No legs yet. Press AIM, then click the frames to morph through, in order.', r.w, 'ui').slice(0, 3).forEach((l, i) => K.label('tb.mh' + i, r.x, ly + rowH + 9 + i * 14, r.w, l, 'g4'));
  K.button('tb.mclr', r.x, r.y + r.h - 18, r.w, 18, { icon: 'init', label: 'CLEAR THE PATH', disabled: !m.stages.length, tip: 'Remove every leg', click: () => { m.stages = []; m.on = 0; } });
}
})();
