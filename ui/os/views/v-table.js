// STELLATE 88 page: TABLE. Wavetables: a strip of up to eight frames, a frame drawn with the
// mouse (smooth, step or pencil; normalize; build it from harmonics), and the automorph in
// stages (Paul: "automorph between wave 1-3 then morph from 3-8"). Drawn sets live in song.tables.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'table', name: 'TABLE', icon: 'pTable', tip: 'Draw wavetables and morph between their frames', draw });
const TOOLS = [{ label: 'SMOOTH', icon: 'smooth', tip: 'Smooth brush: draws and softens' }, { label: 'STEP', icon: 'stairs', tip: 'Steps: sixteen flat steps, a stepped wave' }, { label: 'PENCIL', icon: 'pencil', tip: 'Pencil: exactly where you draw' }];
const SHAPES = { SINE: i => Math.sin(i / 256 * 2 * Math.PI), SAW: i => 1 - i / 128, SQUARE: i => i < 128 ? 1 : -1, TRIANGLE: i => i < 64 ? i / 64 : i < 192 ? 2 - i / 64 : i / 64 - 4, NOISE: () => Math.random() * 2 - 1 };

function sets() { return D.tableSets(M.song); }
function curOp() { const pt = V.patch(); return pt.ops[U.op]; }
// a user set to draw in: drawing on a ROM set copies it first
function editable(set) {
  if (!set.rom) return set;
  const s = M.song, name = 'USER ' + (s.tables.length + 1);
  const u = { name, frames: set.frames.map(f => D.frameToB64(f)) };
  s.tables.push(u); U.table.set = sets().findIndex(x => x.name === name);
  const op = curOp(); if (op && op.type === 'TABLE' && op.table === set.name) op.table = name;
  K.say(set.name + ' is in ROM: drawing in a copy, ' + name);
  return sets()[U.table.set];
}
function writeFrame(set, k, f) { set.user.frames[k] = D.frameToB64(f); }

function draw(r) {
  const s = M.song, all = sets(); U.table.set = clamp(U.table.set, 0, all.length - 1);
  let set = all[U.table.set]; if (!set) return;
  U.table.frame = clamp(U.table.frame, 0, set.frames.length - 1);
  const c = V.header(r, 'TABLE', 'pTable');
  const hy = r.y + 4;
  K.pick('tb.set', r.x + 130, hy, 170, 18, { label: 'SET', lc: 'g11', opts: all.map(x => ({ label: x.name, icon: x.rom ? 'oTABLE' : 'pencil' })), get: () => U.table.set, set: v => { U.table.set = v; U.table.frame = 0; }, tip: 'The wavetable set: ROM sets, and the ones drawn for this song' });
  K.button('tb.new', r.x + 306, hy, 26, 18, { icon: 'plus', tip: 'A new set: one sine frame', click: () => { s.tables.push({ name: 'USER ' + (s.tables.length + 1), frames: [D.frameToB64(Float32Array.from({ length: 256 }, (_, i) => SHAPES.SINE(i)))] }); U.table.set = sets().length - 1; U.table.frame = 0; } });
  K.button('tb.copy', r.x + 336, hy, 26, 18, { icon: 'dup', tip: 'Copy this set to a new user set', click: () => { s.tables.push({ name: 'USER ' + (s.tables.length + 1), frames: set.frames.map(f => D.frameToB64(f)) }); U.table.set = sets().length - 1; } });
  if (!set.rom) {
    K.textField('tb.name', r.x + 368, hy, 110, 18, { get: () => set.user.name, set: v => { const old = set.user.name; set.user.name = v; for (const t of s.tracks) for (const p of [t.patch].concat(t.kit || []).filter(Boolean)) for (const o of p.ops) if (o.table === old) o.table = v; }, max: 10, tip: "The set's name: click to rename it" });
    K.button('tb.del', r.x + 482, hy, 26, 18, { icon: 'trash', tip: 'Delete this set (undo brings it back)', click: () => { s.tables.splice(s.tables.indexOf(set.user), 1); U.table.set = 0; } });
  }
  const op = curOp(), useOk = op && op.type === 'TABLE';
  K.button('tb.use', r.x + r.w - 220, hy, 214, 18, { icon: 'link', label: useOk ? (op.table === set.name ? 'OPERATOR ' + 'ABCD'[U.op] + ' PLAYS THIS' : 'PLAY ON OPERATOR ' + 'ABCD'[U.op]) : 'PLAY ON OPERATOR ' + 'ABCD'[U.op], on: useOk && op.table === set.name, col: 'opTABLE', ink: 'ink',
    tip: 'Use this set on operator ' + 'ABCD'[U.op] + ' of ' + V.patch().name, click: () => { if (!op.morph) op.morph = D.newMorph(); op.type = 'TABLE'; op.table = set.name; K.say('Operator ' + 'ABCD'[U.op] + ' plays ' + set.name); } });
  // ---- the frames
  const fy = c.y, fw = (c.w - 12 - 7 * 6 - 70) / 8, fh = 58;
  for (let k = 0; k < 8; ++k) {
    const x = c.x + 6 + k * (fw + 6), f = set.frames[k];
    if (!f) { if (k === set.frames.length && !set.rom && set.frames.length < 8) { K.button('tb.addf', x, fy, fw, fh, { icon: 'plus', label: 'FRAME', tip: 'Add a frame: a copy of the last', click: () => { set = editable(set); set.user.frames.push(set.user.frames[set.user.frames.length - 1]); U.table.frame = set.user.frames.length - 1; } }); } else G.dither(x, fy, fw, fh, 'g10', 'g11'); continue; }
    const sel = U.table.frame === k, hv = K.isHover('tb.f' + k);
    G.fill(x, fy, fw, fh, 'well'); G.frame(x - 1, fy - 1, fw + 2, fh + 2, sel ? 'amber' : hv ? 'white' : 'g5', sel ? 2 : 1);
    wave(f, x + 3, fy + 4, fw - 6, fh - 16, sel ? 'opTABLE' : 'wellText', 1);
    K.label('tb.fn' + k, x + 4, fy + fh - 6, fw - 8, String(k + 1), sel ? 'amber' : 'wellDim', 'small');
    K.region(x, fy, fw, fh, { id: 'tb.f' + k, cursor: 'finger', tip: 'Frame ' + (k + 1) + ': click to draw it', click: () => { U.table.frame = k; } });
  }
  const bx = c.x + c.w - 66;
  K.button('tb.fdup', bx, fy, 60, 18, { icon: 'dup', label: 'DUP', disabled: set.frames.length >= 8, tip: 'Duplicate this frame after itself', click: () => { const k = U.table.frame; set = editable(set); set.user.frames.splice(k + 1, 0, set.user.frames[k]); U.table.frame = k + 1; } });
  K.button('tb.fdel', bx, fy + 20, 60, 18, { icon: 'trash', label: 'DEL', disabled: set.frames.length <= 1, tip: 'Delete this frame', click: () => { set = editable(set); set.user.frames.splice(U.table.frame, 1); U.table.frame = Math.max(0, U.table.frame - 1); } });
  K.button('tb.fmov', bx, fy + 40, 60, 18, { icon: 'right', label: 'MOVE', disabled: U.table.frame >= set.frames.length - 1, tip: 'Move this frame one later', click: () => { const k = U.table.frame; set = editable(set); const a = set.user.frames; [a[k], a[k + 1]] = [a[k + 1], a[k]]; U.table.frame = k + 1; } });
  // ---- the drawing
  const dy = fy + fh + 10, harmW = 220, dw = c.w - 12 - harmW - 10, dh = 196;
  const tb = K.flow(c.x + 6, dy, 6);
  K.seg('tb.tool', tb.take(270), dy, 270, 20, { opts: TOOLS, get: () => U.table.tool, set: v => { U.table.tool = v; } });
  Object.keys(SHAPES).forEach(n => K.button('tb.sh' + n, tb.take(n.length * 7 + 14), dy, n.length * 7 + 14, 20, { label: n, tip: 'Replace the frame with a ' + n.toLowerCase(), click: () => { set = editable(set); writeFrame(set, U.table.frame, Float32Array.from({ length: 256 }, (_, i) => SHAPES[n](i))); } }));
  const frame = set.frames[U.table.frame];
  const op1 = (lab, tip, fn) => K.button('tb.op' + lab, tb.take(lab.length * 7 + 14), dy, lab.length * 7 + 14, 20, { label: lab, tip, click: () => { set = editable(set); writeFrame(set, U.table.frame, fn(Float32Array.from(set.frames[U.table.frame]))); } });
  op1('NORM', 'Normalize: as loud as it can be, centred', f => { let m = 0, a = 0; f.forEach(v => { a += v; }); a /= 256; f.forEach((v, i) => { f[i] = v - a; m = Math.max(m, Math.abs(f[i])); }); return m ? f.map(v => v / m) : f; });
  op1('INV', 'Invert: upside down', f => f.map(v => -v));
  op1('REV', 'Reverse: back to front', f => f.reverse());
  const gx = c.x + 6, gy = dy + 26;
  G.well(gx, gy, dw, dh, 'well');
  for (let k = 1; k < 8; ++k) G.fill(gx + k * dw / 8, gy, 1, dh, 'wellLine');
  G.fill(gx, gy + dh / 2, dw, 1, 'wellLine2');
  // the neighbours, faint, then the frame
  if (set.frames[U.table.frame - 1]) wave(set.frames[U.table.frame - 1], gx, gy + 4, dw, dh - 8, 'wellLine2', 1);
  wave(frame, gx, gy + 4, dw, dh - 8, 'opTABLE', 2);
  K.label('tb.fl', gx + 6, gy + 10, 200, 'FRAME ' + (U.table.frame + 1) + ' OF ' + set.frames.length + (set.rom ? ' · ROM' : ''), 'wellText', 'small');
  const toV = my => clamp(1 - (my - gy - 4) / (dh - 8) * 2, -1, 1), toI = mx => clamp(Math.round((mx - gx) / dw * 255), 0, 255);
  K.region(gx, gy, dw, dh, { id: 'tb.draw', cursor: 'pencil', tip: 'Draw the frame with the mouse. ' + TOOLS[U.table.tool].tip,
    down: (mx, my) => { set = editable(set); K.drag.buf = Float32Array.from(set.frames[U.table.frame]); K.drag.last = [toI(mx), toV(my)]; paint(K.drag.buf, toI(mx), toV(my), toI(mx), toV(my)); writeFrame(set, U.table.frame, K.drag.buf); },
    move: (mx, my) => { const d = K.drag; if (!d.buf) return; const i = toI(mx), v = toV(my); paint(d.buf, d.last[0], d.last[1], i, v); d.last = [i, v]; writeFrame(sets()[U.table.set], U.table.frame, d.buf); } });
  harmonics(set, c.x + 6 + dw + 10, dy, harmW, dh + 26);
  morph(c.x + 6, gy + dh + 10, c.w - 12, c.y + c.h - (gy + dh + 10), set);
}
function paint(buf, i0, v0, i1, v1) {
  const tool = U.table.tool, a = Math.min(i0, i1), b = Math.max(i0, i1);
  for (let i = a; i <= b; ++i) {
    const v = i0 === i1 ? v1 : v0 + (v1 - v0) * (i - i0) / (i1 - i0);
    if (tool === 1) { const s0 = Math.floor(i / 16) * 16; for (let k = s0; k < s0 + 16; ++k) buf[k] = Math.round(v * 8) / 8; }
    else buf[i] = v;
  }
  if (tool === 0) for (let pass = 0; pass < 2; ++pass) for (let i = Math.max(1, a - 6); i <= Math.min(254, b + 6); ++i) buf[i] = (buf[i - 1] + 2 * buf[i] + buf[i + 1]) / 4;
}
function wave(f, x, y, w, h, c, wd) { const pts = []; for (let i = 0; i < 256; i += 2) pts.push([x + i / 255 * w, y + h / 2 - f[i] * h / 2]); pts.push([x + w, y + h / 2 - f[255] * h / 2]); G.poly(pts, c, wd); }
function harmonics(set, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'HARMONICS', { col: 'g3', icon: 'pMix' });
  const n = 16, bw = r.w / n, bh = r.h - 30;
  if (!K.isDrag('tb.harm')) { // what the frame is made of: the first sixteen harmonics
    const f = set.frames[U.table.frame], mags = [];
    for (let k = 1; k <= n; ++k) { let re = 0, im = 0; for (let i = 0; i < 256; ++i) { const a = 2 * Math.PI * k * i / 256; re += f[i] * Math.cos(a); im += f[i] * Math.sin(a); } mags.push(Math.hypot(re, im) / 128); }
    const top = Math.max(1e-6, ...mags); U.table.harm = mags.map(m => Math.min(1, m / top));
  }
  const hs = U.table.harm;
  G.well(r.x, r.y, r.w, bh, 'well');
  hs.forEach((v, k) => { G.fill(r.x + k * bw + 1, r.y + bh - v * (bh - 2) - 1, bw - 2, v * (bh - 2), k % 2 ? 'opTABLE' : 'plus'); });
  K.region(r.x, r.y, r.w, bh, { id: 'tb.harm', cursor: 'ns', tip: 'Draw the harmonics (1 to 16); the frame is built from them as you draw',
    down: (mx, my) => setH(mx, my), move: (mx, my) => setH(mx, my) });
  function setH(mx, my) { const k = clamp(Math.floor((mx - r.x) / bw), 0, n - 1); hs[k] = clamp((r.y + bh - my) / bh, 0, 1); const st = editable(sets()[U.table.set]); writeFrame(st, U.table.frame, build(hs)); }
  K.button('tb.hclr', r.x, r.y + bh + 6, r.w / 2 - 3, 20, { icon: 'init', label: 'CLEAR', tip: 'Back to just the fundamental', click: () => { hs.fill(0); hs[0] = 1; const st = editable(sets()[U.table.set]); writeFrame(st, U.table.frame, build(hs)); } });
  K.button('tb.hsaw', r.x + r.w / 2 + 3, r.y + bh + 6, r.w / 2 - 3, 20, { label: '1/N', tip: 'Every harmonic at 1/n: a saw', click: () => { hs.forEach((_, k) => { hs[k] = 1 / (k + 1); }); const st = editable(sets()[U.table.set]); writeFrame(st, U.table.frame, build(hs)); } });
}
function build(hs) { const f = new Float32Array(256); let m = 0; for (let i = 0; i < 256; ++i) { let s = 0; hs.forEach((a, k) => { s += a * Math.sin((k + 1) * i / 256 * 2 * Math.PI); }); f[i] = s; m = Math.max(m, Math.abs(s)); } return m ? f.map(v => v / m) : f; }
// ======================================================================= the automorph of the selected operator
function morph(x, y, w, h, set) {
  const op = curOp(), isT = op && op.type === 'TABLE';
  const r = K.panel(x, y, w, h, 'AUTOMORPH · OPERATOR ' + 'ABCD'[U.op] + (isT ? ' · ' + (op.table || '') : ''), { col: 'plusDk', icon: 'smooth' });
  if (!isT) { K.label('tb.mx', r.x, r.y + 10, r.w, 'Operator ' + 'ABCD'[U.op] + ' is not a TABLE operator. Use the button at the top right, or pick another on the SOUND page.', 'g3'); return; }
  const m = op.morph = op.morph || D.newMorph(), nf = Math.max(1, set.frames.length), frames = Array.from({ length: 8 }, (_, i) => 'FRAME ' + (i + 1));
  K.toggle('tb.mon', r.x, r.y, 90, 20, { icon: 'power', label: m.on ? 'ON' : 'OFF', col: 'play', ink: 'ink', get: () => m.on, set: v => { m.on = v; }, tip: 'Automorph on or off: it restarts at each note' });
  K.pick('tb.mfrom', r.x + 96, r.y, 130, 20, { label: 'FROM', opts: frames, get: () => m.from || 0, set: v => { m.from = v; }, def: 0, tip: 'The frame it starts on' });
  K.pick('tb.mloop', r.x + 232, r.y, 160, 20, { label: 'THEN', opts: ['STOP', 'LOOP', 'PING-PONG', 'HOLD LAST'], get: () => m.loop || 0, set: v => { m.loop = v; }, def: 0, tip: 'After the last stage: stop, loop, ping-pong or hold' });
  K.button('tb.madd', r.x + 398, r.y, 100, 20, { icon: 'plus', label: 'STAGE', disabled: m.stages.length >= 6, tip: 'Add a stage: morph on to another frame', click: () => { const last = m.stages[m.stages.length - 1]; m.stages.push({ to: Math.min(7, (last ? last.to : m.from) + 2), time: 800, sync: 0 }); } });
  // the stages
  const sw = 168;
  m.stages.forEach((st, k) => {
    const sx = r.x + k * (sw + 6), sy = r.y + 26; if (sx + sw > r.x + r.w - 160) return;
    G.fill(sx, sy, sw, 50, 'g12'); G.frame(sx, sy, sw, 50, 'g6');
    K.label('tb.sn' + k, sx + 4, sy + 8, 80, 'STAGE ' + (k + 1), 'g4', 'small');
    K.button('tb.sdel' + k, sx + sw - 20, sy + 2, 18, 14, { icon: 'del', flat: true, tip: 'Remove this stage', click: () => { m.stages.splice(k, 1); } });
    K.pick('tb.sto' + k, sx + 4, sy + 16, 80, 16, { label: 'TO', opts: frames.map((_, i) => String(i + 1)), get: () => st.to, set: v => { st.to = v; }, tip: 'Morph to this frame' });
    K.toggle('tb.ssy' + k, sx + 88, sy + 16, 76, 16, { label: st.sync ? 'SYNC' : 'MS', get: () => st.sync ? 1 : 0, set: v => { st.sync = v ? 5 : 0; }, tip: 'Time in milliseconds, or synced to the tempo' });
    if (st.sync) K.pick('tb.sst' + k, sx + 4, sy + 33, sw - 8, 15, { opts: D.SYNCS, get: () => st.sync, set: v => { st.sync = Math.max(1, v); }, tip: 'How long, in beats' });
    else K.field('tb.stm' + k, sx + 4, sy + 33, sw - 8, 15, { label: 'TIME', get: () => st.time, set: v => { st.time = v; }, min: 10, max: 20000, step: 10, def: 800, fmt: K.ms, tip: 'How long the stage takes' });
  });
  // the path, drawn: time across, frame up
  const px = r.x + r.w - 150, py = r.y + 26, pw = 150, ph = r.h - 28;
  G.well(px, py, pw, ph, 'well');
  const pts = [[0, m.from || 0]]; let t = 0;
  for (const st of m.stages) { t += st.sync ? 600 : st.time; pts.push([t, st.to]); }
  const T = Math.max(1, t);
  G.poly(pts.map(([tt, f]) => [px + 4 + tt / T * (pw - 8), py + ph - 4 - f / 7 * (ph - 8)]), m.on ? 'plus' : 'wellDim', 2);
  K.region(px, py, pw, ph, { id: 'tb.path', tip: 'The morph: time across, the frame up. ' + (m.on ? '' : '(off)') });
}
})();
