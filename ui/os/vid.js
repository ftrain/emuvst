// STELLATE 88: the VSE-88, the video chip, on the screen (docs/STELLATE88.md 43). Its own WebAssembly module
// (ui/vse88.js + ui/vse88.wasm, wasm/build_vse88.sh), apart from the sound engine's: the screen runs it beside the
// audio, never inside it. This file is the chip's driver: the song's video (song.video, track.vid), the chip loaded on
// first use, ticked by the clock at its frame rate, its parameters from the song each tick, and the notes of the tracks
// sent to it followed from the engine's status (the pattern each track plays and its step, the notes the engine's
// render says it plays: a frame late, as 43.4 says). The VID page (views/v-vid.js) draws it. Defines V.vid.
(function () {
'use strict';
const M = window.S88, V = window.S88V, O = window.S88Ops, L = window.S88L, U = V.U, St = window.S88State;
const vid = V.vid = {};

// ======================================================================= the song's video (spec 43.5)
vid.GENS = ['BARS', 'PLASMA', 'CYCLE'];
vid.BLENDS = ['ADD', 'MULTIPLY', 'SCREEN', 'DIFFERENCE', 'KEY'];
vid.FPS = [30, 25];
vid.W = 320; vid.H = 200;
// a channel as a new song has it: channel 1 a PLASMA at full, the others ready and faded down
vid.defChannel = i => ({ gen: ['PLASMA', 'BARS', 'CYCLE', 'BARS'][i], seed: i + 1, speed: 64, fader: i ? 0 : 255, blend: ['ADD', 'KEY', 'SCREEN', 'ADD'][i],
  mute: 0, solo: 0, env: { on: 0, a: 2, d: 6, s: 200, r: 12 }, x: 0, y: 0, zoom: 256 });
vid.defVideo = () => ({ fps: 30, channels: [0, 1, 2, 3].map(vid.defChannel) });
vid.of = s => (s && s.video) || DEF;
const DEF = vid.defVideo();
vid.chan = (s, i) => Object.assign({}, vid.defChannel(i), (vid.of(s).channels || [])[i] || {});
vid.get = (s, i, key) => { const c = vid.chan(s, i); return key.startsWith('env.') ? Object.assign({ on: 0, a: 2, d: 6, s: 200, r: 12 }, c.env)[key.slice(4)] : c[key]; };
// the ops that set a channel's value: song.video made first, whole, if the song has none
vid.ops = (s, i, key, value) => {
  const ops = [];
  if (!s.video || !Array.isArray(s.video.channels) || s.video.channels.length !== 4) ops.push(O.set(['video'], Object.assign(vid.defVideo(), s.video || {}, { channels: [0, 1, 2, 3].map(k => vid.chan(s, k)) })));
  else if (key.startsWith('env.') && !s.video.channels[i].env) ops.push(O.set(['video', 'channels', i, 'env'], vid.chan(s, i).env));
  const path = ['video', 'channels', i].concat(key.split('.'));
  if (!O.equal(O.get(s, path), value) || ops.length) ops.push(O.set(path, value));
  return ops;
};
vid.fpsOps = (s, fps) => s.video ? [O.set(['video', 'fps'], fps)] : [O.set(['video'], Object.assign(vid.defVideo(), { fps }))];
// which track's notes a channel follows (track.vid = channel + 1; the first such track); -1 none
vid.fromOf = (s, i) => s.tracks.findIndex(t => (t.vid | 0) === i + 1);
// a track sent to a channel: the channel's other senders let go (one track a channel, as the page shows it)
vid.fromOps = (s, i, t) => {
  const ops = [];
  s.tracks.forEach((tr, k) => { if ((tr.vid | 0) === i + 1 && k !== t) ops.push(O.set(['tracks', k, 'vid'], 0)); });
  if (t >= 0 && s.tracks[t] && (s.tracks[t].vid | 0) !== i + 1) ops.push(O.set(['tracks', t, 'vid'], i + 1));
  return ops;
};

// ======================================================================= the screen's state: the channel whose card shows
St.SHAPE.vid = { sel: 0 };
vid.ui = () => U.vid || (U.vid = { sel: 0 });

// ======================================================================= the chip
// The parameters by number (src/vse88/VseApi.cpp's VseParam)
const P = { GEN: 0, SEED: 1, SPEED: 2, FADER: 3, BLEND: 4, MUTE: 5, SOLO: 6, ENV_ON: 7, A: 8, D: 9, S: 10, R: 11, X: 12, Y: 13, ZOOM: 14 };
let mod = null, loading = null, fpsNow = 0, t0 = 0, ticks = 0, cvs = null, dirty = false;
vid.state = 'OFF'; // OFF, LOADING, ON, NONE (no module here)
vid.why = '';
// a test (or the native machine) hands the factory in; a browser loads ui/vse88.js as a script
vid.useFactory = f => { vid.factory = f; if (!mod) { loading = null; vid.state = 'OFF'; } }; // (a load waiting on a script that never came is dropped)
vid.load = () => {
  if (mod || loading) return loading;
  vid.state = 'LOADING';
  const got = () => vid.factory || (typeof window !== 'undefined' && window.VSE88) || null;
  const script = () => new Promise((res, rej) => {
    if (got() || typeof document === 'undefined' || !document.createElement || !document.body) return res();
    const s = document.createElement('script'); s.src = 'vse88.js'; s.onload = res; s.onerror = () => rej(new Error('vse88.js did not load')); document.body.appendChild(s);
  });
  loading = script().then(() => {
    const f = got(); if (!f) throw new Error('the VSE-88 is not in this build');
    return f(vid.wasmBinary ? { wasmBinary: vid.wasmBinary, print() {}, printErr() {} } : { print() {}, printErr() {} });
  }).then(m => { mod = m; vid.mod = m; vid.state = 'ON'; fpsNow = 0; }, e => { vid.state = 'NONE'; vid.why = String(e && e.message || e); loading = null; });
  return loading;
};
vid.ready = () => !!mod;

// the song's values into the chip (every tick: four channels, fifteen numbers each)
const push = s => {
  const v = vid.of(s);
  for (let i = 0; i < 4; ++i) {
    const c = vid.chan(s, i), e = Object.assign({ on: 0, a: 2, d: 6, s: 200, r: 12 }, c.env), set = (p, x) => mod._vse_set(i, p, x | 0);
    set(P.GEN, Math.max(0, vid.GENS.indexOf(c.gen))); set(P.SEED, c.seed); set(P.SPEED, c.speed); set(P.FADER, c.fader);
    set(P.BLEND, Math.max(0, vid.BLENDS.indexOf(c.blend))); set(P.MUTE, c.mute); set(P.SOLO, c.solo);
    set(P.ENV_ON, e.on); set(P.A, e.a); set(P.D, e.d); set(P.S, e.s); set(P.R, e.r); set(P.X, c.x); set(P.Y, c.y); set(P.ZOOM, c.zoom);
  }
  return v.fps === 25 ? 25 : 30;
};

// ======================================================================= the notes (43.4): a frame late
// For each track sent to a channel: the notes the engine plays for the pattern it is on (its render: the mangles'
// output; cached until the song changes), walked step by step from where the track was last tick to its step now.
let songVer = 0; if (window.S88Doc) window.S88Doc.listeners.push(() => { songVer++; });
const rendered = new Map(), pending = new Set();
const notesOf = (t, p) => {
  const key = t + ':' + p + ':' + songVer;
  if (rendered.has(key)) return rendered.get(key);
  if (!pending.has(key)) {
    pending.add(key);
    const done = n => { pending.delete(key); rendered.set(key, Array.isArray(n) ? n : []); if (rendered.size > 64) rendered.delete(rendered.keys().next().value); };
    try { Promise.resolve(M.call && M.engineV3 ? M.call('render', t, p) : L.localBake(M.song, t, p)).then(r => done(Array.isArray(r) ? r : L.localBake(M.song, t, p)), () => done(L.localBake(M.song, t, p))); }
    catch (e) { done([]); }
  }
  return null;
};
const follow = []; // per track: {key, pos, cyc, on: [{n, end}]}
let wasPlaying = false;
vid.notesSent = 0; // (the page's count, and the tests')
const noteOn = (ch, n, v) => { mod._vse_note_on(ch, n, v); vid.notesSent++; };
const followNotes = s => {
  const st = M.status, playing = !!(st && st.transport && st.transport.playing);
  if (!playing) { if (wasPlaying) { mod._vse_all_off(); follow.length = 0; } wasPlaying = false; return; }
  wasPlaying = true;
  s.tracks.forEach((tr, t) => {
    const ch = (tr.vid | 0) - 1;
    if (ch < 0 || ch > 3) { if (follow[t]) { for (const a of follow[t].on) mod._vse_note_off(follow[t].ch, a.n); follow[t] = null; } return; }
    const p = Math.max(0, (st.cur || [])[t] | 0), pat = tr.patterns[p]; if (!pat) return;
    const notes = notesOf(t, p); if (!notes) return;
    const len = Math.max(1, pat.len | 0), top = notes.reduce((m, n) => Math.max(m, (n.s | 0) + 1), 1), cyc = len * Math.max(1, Math.ceil(top / len));
    const pos = (((st.playPass || [])[t] | 0) * len + ((st.playStep || [])[t] | 0)) % cyc;
    const key = p + ':' + songVer + ':' + ch;
    let f = follow[t];
    if (!f || f.key !== key) { if (f) for (const a of f.on) mod._vse_note_off(f.ch, a.n); f = follow[t] = { key, ch, pos: (pos + cyc - 1) % cyc, cyc, on: [] }; }
    let k = f.pos, guard = 0;
    while (k !== pos && guard++ < cyc) {
      k = (k + 1) % cyc;
      for (const a of f.on.filter(a => a.end === k)) mod._vse_note_off(ch, a.n);
      f.on = f.on.filter(a => a.end !== k);
      for (const n of notes) if ((n.s | 0) === k && n.n >= 0) { noteOn(ch, n.n | 0, Math.max(1, Math.min(127, n.v | 0 || 100))); f.on.push({ n: n.n | 0, end: (k + Math.max(1, n.l | 0)) % cyc }); }
    }
    f.pos = pos;
  });
};

// ======================================================================= the clock
// The chip's frame periods from the time: a tick each 1/fps s (at most four at once: after a pause it goes on from now)
vid.step = (n = 1) => {
  if (!mod) return 0;
  const s = M.song, fps = push(s);
  if (fps !== fpsNow) { mod._vse_init(fps); fpsNow = fps; push(s); follow.length = 0; }
  let drew = 0;
  for (let i = 0; i < n; ++i) { followNotes(s); drew += mod._vse_tick(); }
  if (drew) dirty = true;
  return drew;
};
vid.pump = now => {
  if (!mod) return 0;
  const fps = vid.of(M.song).fps === 25 ? 25 : 30;
  if (!t0 || fps !== fpsNow) { t0 = now; ticks = 0; return vid.step(1); }
  const due = Math.floor((now - t0) * fps / 1000) - ticks;
  if (due <= 0) return 0;
  if (due > 4) { t0 = now; ticks = 0; return vid.step(1); }
  ticks += due;
  return vid.step(due);
};
// what the meter shows: the last frame's cost against the budget, the frame rate it makes, the frames drawn
vid.meter = () => {
  if (!mod) return null;
  const cost = mod._vse_cost(), next = mod._vse_next_cost(), budget = mod._vse_budget(), fps = fpsNow || 30;
  return { cost, next, budget, fps, rate: fps / Math.max(1, Math.ceil(next / budget)), drawn: mod._vse_frames_drawn(), frame: mod._vse_frame_no(), vram: mod._vse_vram() };
};
vid.opacity = i => mod ? mod._vse_opacity(i) : 0;
vid.note = i => mod ? mod._vse_note(i) : -1;
vid.checksum = () => mod ? mod._vse_checksum() >>> 0 : 0;
// the picture: a 320x200 canvas, refreshed when the chip drew a new frame
vid.canvas = () => {
  if (!mod) return null;
  if (!cvs) { cvs = window.S88G && window.S88G.rgbaCanvas ? window.S88G.rgbaCanvas(vid.W, vid.H) : null; if (!cvs) return null; dirty = true; }
  if (dirty) { const p = mod._vse_rgba(); cvs.put(mod.HEAPU8.subarray(p, p + vid.W * vid.H * 4)); dirty = false; }
  return cvs.canvas;
};

// ======================================================================= the page's icon (a monitor showing colour bars)
// Drawn, not typed: a bezel ('m' material), its screen outlined, three bars (FLAT red, green, blue), a neck and a foot.
const monitor = n => {
  const rows = Array.from({ length: n }, () => Array(n).fill('.')), b = n >= 24 ? 2 : 1, top = Math.round(n / 12), bot = Math.round(n * 0.7);
  for (let y = top; y <= bot; ++y) for (let x = 0; x < n; ++x) {
    const edge = y === top || y === bot || x === 0 || x === n - 1, sx0 = b + 1, sx1 = n - b - 2, sy0 = top + b + 1, sy1 = bot - b - 1;
    const inS = x >= sx0 && x <= sx1 && y >= sy0 && y <= sy1, sEdge = inS && (x === sx0 || x === sx1 || y === sy0 || y === sy1);
    rows[y][x] = edge || sEdge ? '#' : inS ? 'EDU'[Math.min(2, Math.floor((x - sx0 - 1) * 3 / Math.max(1, sx1 - sx0 - 1)))] : 'm';
  }
  const nw = 2 * Math.max(1, Math.round(n / 12)), nx = (n - nw) / 2, fw = n - 2 * Math.round(n * 0.2), fx = (n - fw) / 2;
  for (let y = bot + 1; y < n - 1 - Math.floor(n / 16); ++y) for (let x = nx; x < nx + nw; ++x) rows[y][x] = '#';
  for (let x = fx; x < fx + fw; ++x) rows[n - 1 - Math.floor(n / 16)][x] = '#';
  return rows.map(r => r.join(''));
};
if (window.S88G && window.S88G.ICONS && !window.S88G.ICONS.pVid) window.S88G.ICONS.pVid = { 12: monitor(12), 16: monitor(16), 24: monitor(24), 32: monitor(32) };
})();
