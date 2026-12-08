// STELLATE 88 page: VID, the VSE-88 (docs/STELLATE88.md 43.6). The picture at twice its size, the master under it (the
// frame rate, the budget's meter: what the next frame costs against a frame's cycles, and the rate that makes); down
// the right the four channels as strips (the source, the blend, MUTE and SOLO, the fader, the track whose notes play
// it), and under them the card of the channel picked: its seed and speed, where it sits and its zoom, its envelope.
// The chip is ui/os/vid.js's. No knobs: bars and numbers, as MIX.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C, U = V.U;
const vid = V.vid, rnd = (r, n) => Math.floor(r() * n), CH = [0, 1, 2, 3];
// (its tab after MIX's: the sound's last page, then the picture's)
const page = { key: 'vid', name: 'VID', icon: 'pVid', tip: 'The VSE-88: four channels of video, played by the tracks', draw };
{ const at = V.pages.findIndex(p => p.key === 'mix'); if (at >= 0) V.pages.splice(at + 1, 0, page); else V.add(page); }
V.WIDE.vid = 1; // (the picture and its channels are the song's, not a track's: no track list beside it)
const LO = V.lo;
if (LO) { LO.EXCLUDE = LO.EXCLUDE || {}; LO.EXCLUDE['vid.*'] = "the VSE-88's VID page: its LO-RES controls come with the rest of LO-RES, at the end of the roadmap (Paul, 2026-12-08)"; }

// ======================================================================= the commands
const chGen = (c, r) => ({ ch: rnd(r, 4) });
// a channel's number: its range, its value now, its ops
const num = (id, key, label, min, max, tip, fmt) => ({ id, label, noIcon: 'a number', tip: (c, a) => tip + ' (channel ' + ((a.ch | 0) + 1) + ')', fmt,
  get: (c, a) => vid.get(c.s, a.ch | 0, key), gen: (c, r) => ({ ch: rnd(r, 4), value: min + rnd(r, max - min + 1) }),
  run: (c, a) => vid.ops(c.s, a.ch | 0, key, K.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
const flip = (id, key, label, icon, tip) => ({ id, label, icon, tip: (c, a) => tip + ' (channel ' + ((a.ch | 0) + 1) + ')', on: (c, a) => !!vid.get((c || C.ctx()).s, a.ch | 0, key), gen: chGen,
  run: (c, a) => vid.ops(c.s, a.ch | 0, key, vid.get(c.s, a.ch | 0, key) ? 0 : 1) });
const NUMS = [
  num('vid.fader', 'fader', 'FADER', 0, 255, 'How much of the channel is in the picture', v => Math.round(v * 100 / 255) + '%'),
  num('vid.seed', 'seed', 'SEED', 1, 9999, 'The generator\'s seed, which sets its colours and shapes'),
  num('vid.speed', 'speed', 'SPEED', 0, 255, 'How fast the generator moves. 64 is its own speed'),
  num('vid.x', 'x', 'X', -320, 320, 'The channel moved across the screen, in pixels'),
  num('vid.y', 'y', 'Y', -200, 200, 'The channel moved up and down the screen, in pixels'),
  num('vid.zoom', 'zoom', 'ZOOM', 32, 1024, 'The channel\'s size about its centre. 256 is its own size', v => Math.round(v * 100 / 256) + '%'),
  num('vid.a', 'env.a', 'ATTACK', 0, 120, 'Frames from a note to its peak', v => v + 'F'),
  num('vid.d', 'env.d', 'DECAY', 0, 120, 'Frames from the peak to the sustain', v => v + 'F'),
  num('vid.s', 'env.s', 'SUSTAIN', 0, 255, 'How much of the channel shows while the note is held', v => Math.round(v * 100 / 255) + '%'),
  num('vid.r', 'env.r', 'RELEASE', 0, 120, 'Frames from the note\'s end to nothing', v => v + 'F'),
];
const R = {}; for (const n of NUMS) R[n.id] = Object.assign({}, n.range, n.fmt ? { fmt: n.fmt } : {});
C.defs('vid', NUMS.map(n => { const d = Object.assign({}, n); delete d.range; delete d.fmt; return d; }).concat([
  { id: 'vid.gen', label: 'SOURCE', noIcon: 'a choice', tip: (c, a) => 'The generator channel ' + ((a.ch | 0) + 1) + ' draws', get: (c, a) => Math.max(0, vid.GENS.indexOf(vid.get(c.s, a.ch | 0, 'gen'))),
    gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, vid.GENS.length) }), run: (c, a) => vid.ops(c.s, a.ch | 0, 'gen', vid.GENS[K.clamp(a.value | 0, 0, vid.GENS.length - 1)]) },
  { id: 'vid.blend', label: 'BLEND', noIcon: 'a choice', tip: (c, a) => 'How channel ' + ((a.ch | 0) + 1) + ' goes over the channels before it', get: (c, a) => Math.max(0, vid.BLENDS.indexOf(vid.get(c.s, a.ch | 0, 'blend'))),
    gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, vid.BLENDS.length) }), run: (c, a) => vid.ops(c.s, a.ch | 0, 'blend', vid.BLENDS[K.clamp(a.value | 0, 0, vid.BLENDS.length - 1)]) },
  flip('vid.mute', 'mute', 'MUTE', 'mute', 'Leave the channel out of the picture'),
  flip('vid.solo', 'solo', 'SOLO', 'solo', 'Only the soloed channels in the picture'),
  flip('vid.env', 'env.on', 'ENVELOPE', 'smooth', 'The channel shows only while its notes play, by its envelope'),
  { id: 'vid.from', label: 'NOTES FROM', noIcon: 'a choice', tip: (c, a) => 'The track whose notes play channel ' + ((a.ch | 0) + 1),
    get: (c, a) => vid.fromOf(c.s, a.ch | 0) + 1, gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, c.s.tracks.length + 1) }), run: (c, a) => vid.fromOps(c.s, a.ch | 0, (a.value | 0) - 1) },
  { id: 'vid.fps', label: 'FRAME RATE', noIcon: 'a choice', tip: 'The chip\'s frame rate. 25 in Europe, with more cycles a frame',
    get: c => vid.of(c.s).fps === 25 ? 1 : 0, gen: (c, r) => ({ value: rnd(r, 2) }), run: (c, a) => vid.fpsOps(c.s, vid.FPS[(a.value | 0) ? 1 : 0]) },
  { id: 'vid.sel', label: 'A CHANNEL', noIcon: 'its strip', tip: (c, a) => 'Show channel ' + ((a.ch | 0) + 1) + '\'s card', on: (c, a) => vid.ui().sel === (a.ch | 0), gen: chGen, run: (c, a) => { vid.ui().sel = K.clamp(a.ch | 0, 0, 3); } },
]));
const bind = (id, args, extra) => Object.assign(C.bind(id, args), R[id] || {}, extra || {});

// ======================================================================= drawing
const CHCOL = ['t0', 't2', 't4', 't6'];
function draw(r) {
  const c = V.header(r, 'VID', 'pVid');
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  vid.pump(K.now());
  const ui = vid.ui(), s = M.song;
  // ---- the picture, twice its size
  const px = c.x + 8, py = c.y + 2, pw = vid.W * 2, ph = vid.H * 2;
  G.fill(px - 2, py - 2, pw + 4, ph + 4, 'black');
  const cv = vid.canvas();
  if (cv) G.image(cv, px, py, pw, ph);
  else if (vid.ready()) G.fill(px, py, pw, ph, 'black');
  else { G.fill(px, py, pw, ph, 'g2'); K.label('vid.none', px + 12, py + ph / 2, pw - 24, vid.state === 'NONE' ? 'THE VSE-88 IS NOT HERE: ' + vid.why.toUpperCase() : 'THE VSE-88 IS STARTING', 'white', 'ui', 'center'); }
  K.region(px, py, pw, ph, { id: 'vid.pic', cmd: 'vid.sel', args: { ch: ui.sel }, tip: 'The picture, 320 by 200, its four channels mixed' });
  master(px, py + ph + 6, pw, c.y + c.h - (py + ph + 6) - 4);
  // ---- the channels, down the right; the card of the one picked under them
  const sx = px + pw + 12, sw = c.x + c.w - 6 - sx, sh = 70;
  CH.forEach(i => strip(i, sx, c.y + 2 + i * (sh + 4), sw, sh, s, ui.sel === i));
  card(ui.sel, sx, c.y + 2 + 4 * (sh + 4) + 2, sw, c.y + c.h - 4 - (c.y + 2 + 4 * (sh + 4) + 2), s);
}

function strip(i, x, y, w, h, s, on) {
  G.fill(x, y, w, h, on ? 'g13' : 'g12'); G.frame(x, y, w, h, on ? 'amber' : 'g8', on ? 2 : 1);
  K.region(x, y, w, h, { id: 'vid.strip' + i, cmd: 'vid.sel', args: { ch: i }, tip: C.tipOf('vid.sel', { ch: i }) });
  G.fill(x + 4, y + 4, 22, 18, CHCOL[i]); K.label('vid.n' + i, x + 4, y + 13, 22, String(i + 1), 'white', 'ui', 'center');
  const cs = K.cols(x + 30, w - 34, ['1fr', '1fr', 22, 22], 4);
  K.pick('vid.gen' + i, cs[0][0], y + 4, cs[0][1], 18, bind('vid.gen', { ch: i }, { label: null, opts: vid.GENS }));
  K.pick('vid.blend' + i, cs[1][0], y + 4, cs[1][1], 18, bind('vid.blend', { ch: i }, { label: null, opts: vid.BLENDS }));
  K.button('vid.mute' + i, cs[2][0], y + 4, cs[2][1], 18, { cmd: 'vid.mute', args: { ch: i }, icon: 'mute', col: 'g6' });
  K.button('vid.solo' + i, cs[3][0], y + 4, cs[3][1], 18, { cmd: 'vid.solo', args: { ch: i }, icon: 'solo', col: 'amber', ink: 'black' });
  K.bar('vid.fader' + i, x + 4, y + 26, w - 8, 18, Object.assign(bind('vid.fader', { ch: i }), { label: 'FADER', set: K.onChange(bind('vid.fader', { ch: i })), col: CHCOL[i] }));
  const names = ['NONE'].concat(s.tracks.map(t => t.name));
  K.pick('vid.from' + i, x + 4, y + 48, Math.min(200, w - 110), 18, bind('vid.from', { ch: i }, { label: 'NOTES', opts: names }));
  // what it is doing now: the note its pitch comes from, and its opacity
  const n = vid.note(i), op = vid.opacity(i), mx = x + w - 100;
  K.label('vid.now' + i, mx, y + 57, 44, n >= 0 ? M.noteName(n) : '—', 'g5', 'small');
  G.fill(mx + 44, y + 52, 52, 10, 'well'); if (op > 0) G.fill(mx + 45, y + 53, Math.max(1, Math.round(50 * op / 255)), 8, CHCOL[i]);
}

function card(i, x, y, w, h, s) {
  if (h < 60) return;
  G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8');
  K.label('vid.card', x + 8, y + 11, w - 16, 'CHANNEL ' + (i + 1) + ' · ' + vid.get(s, i, 'gen'), 'ink', 'title');
  const cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 10), row = k => y + 26 + k * 24, f = (id, col, k, o) => K.field(id + i, cs[col][0], row(k), cs[col][1], 18, bind(id, { ch: i }, o));
  f('vid.seed', 0, 0, { label: 'SEED', lw: 58 }); f('vid.speed', 1, 0, { label: 'SPEED', lw: 58 });
  f('vid.x', 0, 1, { label: 'X', lw: 58 }); f('vid.y', 1, 1, { label: 'Y', lw: 58 });
  f('vid.zoom', 0, 2, { label: 'ZOOM', lw: 58, step: 8 });
  K.button('vid.env' + i, cs[1][0], row(2), cs[1][1], 18, { cmd: 'vid.env', args: { ch: i }, label: 'ENVELOPE', icon: 'smooth' });
  const env = !!vid.get(s, i, 'env.on'), g = env ? {} : { disabled: true };
  f('vid.a', 0, 3, Object.assign({ label: 'ATTACK', lw: 58 }, g)); f('vid.d', 1, 3, Object.assign({ label: 'DECAY', lw: 58 }, g));
  f('vid.s', 0, 4, Object.assign({ label: 'SUSTAIN', lw: 58 }, g)); f('vid.r', 1, 4, Object.assign({ label: 'RELEASE', lw: 58 }, g));
}

function master(x, y, w, h) {
  if (h < 40) return;
  G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8');
  K.seg('vid.fps', x + 6, y + 6, 150, 20, Object.assign(bind('vid.fps', {}), { opts: ['30 FPS', '25 FPS'] }));
  const m = vid.meter(), bx = x + 166, bw = w - 172;
  G.fill(bx, y + 6, bw, 20, 'well'); G.frame(bx, y + 6, bw, 20, 'wellLine2');
  if (m) {
    const f = m.next / m.budget, n = Math.max(1, Math.ceil(f)), col = n === 1 ? 'play' : n === 2 ? 'amber' : 'rec';
    G.fill(bx + 1, y + 7, Math.round((bw - 2) * Math.min(1, f / 4)), 18, col);
    for (let k = 1; k < 4; ++k) G.fill(bx + Math.round(bw * k / 4), y + 6, 1, 20, 'wellLine2');
    K.label('vid.load', bx + 6, y + 16, bw - 12, 'BUDGET ' + Math.round(f * 100) + '% · ' + (Math.round(m.rate * 10) / 10) + ' FPS', 'white', 'small');
    K.elide('vid.info', x + 8, y + 38, w - 16, 'FRAME ' + m.frame + ' · ' + m.drawn + ' DRAWN · VIDEO RAM ' + Math.round(m.vram / 1024) + ' OF 512 KB · ' + vid.notesSent + ' NOTES', 'g5', 'small');
  }
  K.region(bx, y + 6, bw, 20, { id: 'vid.meter', cmd: 'vid.fps', tip: 'What a frame costs. Over budget, the frame rate falls' });
}

// LO-RES (13.7): VID stands as a card of MORE, the picture alone; its controls are HI-RES's until LO-RES's turn
if (LO && LO.add) LO.add({ key: 'vid', name: 'VID', icon: 'pVid', tab: 'more', hi: 'vid', covers: [], tip: 'The VSE-88\'s picture', draw(r, p) {
  const b = LO.header(r, p);
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  vid.pump(K.now());
  const sc = Math.max(1, Math.min(Math.floor(b.w / vid.W), Math.floor((b.h - 14) / vid.H))), fw = Math.min(b.w, b.h - 14 > 0 ? (b.h - 14) * vid.W / vid.H : b.w);
  const w = sc * vid.W <= b.w && sc * vid.H <= b.h - 14 ? sc * vid.W : fw, h = w * vid.H / vid.W, x = b.x + (b.w - w) / 2, y = b.y;
  G.fill(x, y, w, h, 'black'); const cv = vid.canvas(); if (cv) G.image(cv, x, y, w, h);
  K.elide('lo.vid.say', b.x + 2, y + h + 7, b.w - 4, 'ITS CONTROLS ARE ON HI-RES', 'g5', 'small');
} });
})();
