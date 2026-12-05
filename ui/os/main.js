// STELLATE 88 system software: the frame. The title bar with the pages, the transport, the
// tracks down the left, the keyboard and the status line; the frame loop, the mouse and keys,
// and starting up. Loaded last.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, P = window.S88PNG;
const U = V.U, W = G.W, H = G.H, CR = V.CR;
const cv = document.getElementById('scr');
G.setup(cv);

// ======================================================================= the title bar: the logo and the pages
function titleBar() {
  G.fill(0, 0, W, 26, 'g2'); G.fill(0, 26, W, 1, 'black'); G.fill(0, 0, W, 1, 'g4');
  for (let i = 0; i < 8; ++i) G.fill(8 + i * 3, 6, 2, 14, G.TRACK[i]);
  K.label('logo', 36, 14, 118, 'STELLATE 88', 'white', 'logo');
  K.region(4, 2, 152, 24, { id: 'logo.about', cursor: 'finger', tip: 'About the STELLATE 88: credits, and the keys', click: () => V.about() });
  let x = 160;
  const room = W - x - 4, labels = V.pages.map(p => p.name), need = labels.reduce((a, s) => a + G.tw(s, 'ui') + 30, 0), pad = Math.max(0, (room - need) / V.pages.length);
  V.pages.forEach(p => {
    const w = Math.floor(G.tw(p.name, 'ui') + 30 + pad), on = U.page === p.key, hv = K.isHover('page.' + p.key);
    if (on) { G.fill(x, 3, w, 24, 'face'); G.fill(x, 3, w, 1, 'faceHi'); G.fill(x, 3, 1, 23, 'faceHi'); G.fill(x + w - 1, 3, 1, 23, 'faceLo'); }
    else if (hv) G.fill(x, 4, w, 21, 'g3');
    G.icon(p.icon, x + 7, 8, on ? 'ink' : 'g11', on ? 'select' : 'amber');
    K.label('page.' + p.key, x + 23, 14, w - 27, p.name, on ? 'ink' : 'g12');
    K.region(x, 2, w, 24, { id: 'page.' + p.key, cursor: 'finger', tip: p.tip, click: () => V.go(p.key) });
    x += w;
  });
}

V.about = () => K.ask({ title: 'ABOUT THE STELLATE 88', icon: 'star', w: 560, text: [
  'A groovebox from a 1988 that never happened: eight to sixteen ISD-88 voices, the DSP-88, and the Stellate band.',
  '',
  'Keys: space plays and stops. A to K play notes; Z and X change the octave. Cmd-Z undoes, shift-cmd-Z redoes. Everything else is the mouse: point at anything to learn what it does; double-click a value to reset it.',
  '',
  'Fonts: Departure Mono by Helena Zhang, Silkscreen by Jason Kottke, Pixelify Sans by Stefie Justprince; all under the SIL Open Font License.',
  'Samples: FluidR3 GM by Frank Wen (MIT), FreePats (CC0) and the Versilian Community Sample Library (CC0). See CREDITS.txt.',
  'The band: the Stellate composer (aboard-io/stellate), used with permission.',
].join('\n'), buttons: [{ label: 'OK', act: () => {}, col: 'select' }], enter: () => { K.dialog = null; } });

// ======================================================================= the transport
function transport() {
  const T = M.transport, y = 31, h = 22, s = M.song;
  G.bevel(0, 27, W, 31, true, 'face'); G.fill(0, 57, W, 1, 'ink');
  const f = K.flow(6, y, 4);
  K.button('t.play', f.take(34), y, 34, h, { icon: 'play', on: T.playing, col: 'play', ink: 'ink', tip: T.playing ? 'Playing: click to stop (space)' : 'Play (space)', click: () => { M.start && M.start(); T.playing ? M.stop() : M.play(); } });
  K.button('t.stop', f.take(34), y, 34, h, { icon: 'stop', tip: 'Stop, and release every note', click: () => { M.stop(); M.allOff && M.allOff(); } });
  K.button('t.rec', f.take(34), y, 34, h, { icon: 'rec', on: T.rec, col: 'rec', acc: 'rec', ink: 'white', inkOff: 'recDk', tip: 'Record: notes you play and controls you move go into the pattern as it loops', click: () => { T.rec = !T.rec; if (T.rec && T.mode !== 'PATTERN') T.mode = 'PATTERN'; } });
  f.take(2);
  K.seg('t.mode', f.take(160), y, 160, h, { opts: [{ label: 'PATTERN', icon: 'loop', tip: 'Pattern mode: each track loops its pattern' }, { label: 'SONG', icon: 'pSong', tip: 'Song mode: play the arrangement' }],
    get: () => T.mode === 'SONG' ? 1 : 0, set: i => { const was = T.playing; if (was) M.stop(); T.mode = i ? 'SONG' : 'PATTERN'; if (was) M.play(); } });
  f.take(4);
  K.field('t.bpm', f.take(76), y, 76, h, { label: 'BPM', get: () => s.bpm, set: v => { s.bpm = v; if (M.updateFx) s.fx.forEach((fx, k) => fx.sync && M.updateFx(k)); }, min: 40, max: 240, def: 120, tip: 'Tempo, beats a minute. Drag up and down; double-click for 120' });
  K.field('t.swing', f.take(90), y, 90, h, { label: 'SWING', get: () => s.swing, set: v => { s.swing = v; }, min: 50, max: 75, def: 50, fmt: K.pct, tip: 'Swing: 50% is straight, 66% a triplet shuffle' });
  K.pick('t.key', f.take(68), y, 68, h, { label: 'KEY', opts: M.NOTE_NAMES, get: () => s.key, set: v => { s.key = v; }, def: 0, tip: 'The key: shades the piano roll and builds the chords', cols: 2 });
  K.pick('t.scale', f.take(112), y, 112, h, { opts: M.SCALE_NAMES, get: () => M.SCALE_NAMES.indexOf(s.scale), set: v => { s.scale = M.SCALE_NAMES[v]; }, def: 1, tip: 'The scale', menuW: 140 });
  f.take(2);
  K.button('t.metro', f.take(30), y, 30, h, { icon: 'metro', on: T.metro, tip: 'Metronome', click: () => { T.metro = !T.metro; } });
  K.button('t.fill', f.take(30), y, 30, h, { icon: 'fill', on: M.fill, col: 'amber', ink: 'ink', hold: on => { M.fill = on; }, tip: 'Hold for the fill: FILL steps play, NOT FILL steps rest' });
  f.take(2);
  K.button('t.undo', f.take(30), y, 30, h, { icon: 'undo', disabled: !V.canUndo(), tip: 'Undo (cmd-Z)', click: V.undo });
  K.button('t.redo', f.take(30), y, 30, h, { icon: 'redo', disabled: !V.canRedo(), tip: 'Redo (shift-cmd-Z)', click: V.redo });
  // the position, on a little LCD
  const lx = f.take(80); G.well(lx, y, 80, h, 'lcd');
  const pos = T.playing ? Math.max(0, Math.floor(T.posSteps)) : 0, bar = Math.floor(pos / 16) + 1, beat = Math.floor(pos % 16 / 4) + 1, six = pos % 4 + 1;
  K.label('t.pos', lx + 4, y + h / 2, 72, `${String(bar).padStart(3, ' ')}.${beat}.${six}`, T.playing ? 'lcdText' : 'lcdDim', 'ui', 'center');
  K.region(lx, y, 80, h, { id: 't.posr', tip: 'Where the song is: bar, beat, sixteenth' });
  // the song's name, then the files
  const right = W - 6, bw = 30, nameW = right - f.x - 2 * (bw + 4);
  K.textField('t.name', f.x, y, nameW, h, { get: () => s.name, set: v => { s.name = v; }, tip: 'The song: click to rename it', max: 20, font: 'ui' });
  K.button('t.save', right - 2 * bw - 4, y, bw, h, { icon: 'save', tip: 'Save the song (as a PNG with the song inside)', click: () => V.saveSong() });
  K.menuButton('t.files', right - bw, y, bw, h, { icon: 'pFiles', tip: 'Songs: new, open, save as, export, import', menuW: 190, items: () => V.songMenu() });
}
V.songMenu = () => [
  { label: 'NEW SONG…', icon: 'newdoc', tip: 'Start a song from INIT, a template or a Stellate genre', act: () => { V.go('files'); U.files.tab = 0; } },
  { label: 'OPEN…', icon: 'open', tip: 'Open a song you saved, or a demo', act: () => { V.go('files'); U.files.tab = 1; } },
  { label: 'SAVE', icon: 'save', tip: 'Save the song', act: () => V.saveSong() },
  { label: 'SAVE AS…', icon: 'save', tip: 'Save the song under a new name', act: () => K.prompt('SAVE AS', 'A name for the song:', M.song.name, n => { M.song.name = n; V.saveSong(n); }, { max: 20 }) },
  { label: 'RENAME…', icon: 'rename', tip: 'Rename the song', act: () => K.prompt('RENAME SONG', "The song's name:", M.song.name, n => { M.song.name = n; }, { max: 20 }) },
  { sep: true },
  { label: 'EXPORT PNG', icon: 'export', tip: 'A PNG picture of the song that carries the song', act: () => V.exportSong() },
  { label: 'IMPORT…', icon: 'import', tip: 'Open a song PNG from a file', act: () => V.importSong() },
];
V.importSong = async () => {
  const f = await L.api('importFile', ['png']); if (!f || !f.base64) return;
  if (await L.loadPNG(P.fromB64(f.base64))) { D.normalize(M.song); V.commit(); V.resetHistory(); K.say('Opened ' + M.song.name); } else K.say('That PNG has no song in it');
};

// ======================================================================= the tracks
function sidebar() {
  const x = 0, y0 = 60, w = 168, s = M.song, n = s.tracks.length, maxT = M.MAX_TRACKS || 16;
  G.fill(0, 58, 170, H - 58 - 62, 'g3'); G.fill(169, 58, 1, H - 120, 'black');
  const room = 574 - y0 - 26, ch = Math.min(63, Math.floor(room / n) - 1), compact = ch < 50;
  const anySolo = s.tracks.some(t => t.solo);
  s.tracks.forEach((t, i) => {
    const y = y0 + i * (ch + 1), sel = U.track === i, hv = K.isHover('trk.' + i), c = G.TRACK[i % 8];
    G.bevel(x + 2, y, w - 4, ch, !sel, sel ? 'g13' : hv ? 'g11' : 'face');
    G.fill(x + 2, y, 6, ch, c); G.fill(x + 8, y, 1, ch, 'ink');
    if (sel) G.frame(x + 1, y - 1, w - 2, ch + 2, 'ink', 2);
    const silent = t.mute || (anySolo && !t.solo);
    K.region(x + 2, y, w - 4, ch, { id: 'trk.' + i, cursor: 'hand', tip: `${t.name}: click to edit, drag up or down to reorder, double-click to rename. ${D.MODE_NAME(t.mode)} track on MIDI channel ${t.midiCh || i + 1}`,
      down: () => { V.selectTrack(i); }, dbl: () => V.renameTrack(i), move: (mx, my) => { const to = K.clamp(Math.floor((my - y0) / (ch + 1)), 0, n - 1); K.drag.to = to; },
      up: (mx, my, d) => { const to = d && d.to; if (to != null && to !== i && d.moved) { V.moveTrack(i, to); } } });
    const act = M.activity && M.activity[i], m = Math.min(1, (M.meters && M.meters[i] || 0) * 1.5);
    const mh = compact ? Math.min(18, ch - 4) : 18, my = compact ? y + (ch - mh) / 2 : y + 4;
    K.button('trk.m' + i, x + 122, my, 19, mh, { icon: 'mute', on: !!t.mute, col: 'g4', ink: 'white', acc: 'rec', tip: 'Mute ' + t.name, click: () => { t.mute = t.mute ? 0 : 1; } });
    K.button('trk.s' + i, x + 144, my, 19, mh, { icon: 'solo', on: !!t.solo, col: 'amber', ink: 'ink', tip: 'Solo ' + t.name, click: () => { t.solo = t.solo ? 0 : 1; } });
    if (compact) {
      G.icon(D.MODE_ICON[t.mode] || 'mPOLY', x + 12, y + (ch - 12) / 2, silent ? 'g7' : 'ink');
      K.elide('trk.n' + i, x + 28, y + ch / 2 - (ch >= 26 ? 3 : 0), 90, t.name, silent ? 'g6' : 'ink', 'ui');
      if (ch >= 26) { G.fill(x + 28, y + ch - 6, 88, 3, 'g8'); G.fill(x + 28, y + ch - 6, 88 * m, 3, m > 0.95 ? 'rec' : silent ? 'g6' : 'g2'); }
      return;
    }
    G.icon(D.MODE_ICON[t.mode] || 'mPOLY', x + 14, y + 6, silent ? 'g7' : 'ink');
    K.label('trk.n' + i, x + 30, y + 12, 86, t.name, silent ? 'g6' : 'ink', 'ui');
    const p = t.patterns[t.cur];
    K.elide('trk.p' + i, x + 14, y + 28, 102, (p ? p.name : '—') + ' · ' + D.MODE_NAME(t.mode), 'g4', 'small');
    for (let v = 0; v < 8; ++v) { const a = act ? act[v] : 0; G.fill(x + 14 + v * 9, y + 40, 7, 6, a > 0.4 ? c : a > 0.05 ? c + 'd' : 'g8'); }
    G.fill(x + 14, y + ch - 10, 148, 5, 'g8'); G.fill(x + 14, y + ch - 10, 148 * m, 5, m > 0.95 ? 'rec' : silent ? 'g6' : 'g2');
    const mg = (t.mangles || []).filter(q => q.on).length;
    if (mg) { G.icon('pMangle', x + 120, y + 37, 'ink', 'amber'); K.label('trk.mg' + i, x + 134, y + 43, 28, String(mg), 'ink', 'small'); }
  });
  // the drop line while reordering
  if (K.drag && /^trk\.\d+$/.test(K.drag.h.id) && K.drag.to != null && K.drag.moved) G.fill(2, y0 + K.drag.to * (ch + 1) - 1, w - 4, 3, 'amber');
  // add, duplicate, remove
  const by = 574 - 24, can = n < maxT;
  K.menuButton('trk.add', 4, by, 64, 20, { icon: 'plus', label: 'TRACK', on: false, col: 'plus', disabled: !can, face: 'plus', tip: can ? 'Add a track: POLY, MONO or DRUMS, or from a preset' : 'Sixteen tracks is the most', items: () => V.addTrackItems() });
  K.button('trk.dup', 72, by, 26, 20, { icon: 'dup', disabled: !can, tip: 'Duplicate the selected track', click: () => V.dupTrack(U.track) });
  K.button('trk.del', 102, by, 26, 20, { icon: 'trash', disabled: n <= 1, tip: 'Remove the selected track (undo brings it back)', click: () => V.removeTrack(U.track) });
  K.label('trk.count', 132, by + 10, 34, n + '/' + maxT, 'g11', 'small', 'right');
}

// ======================================================================= the keyboard
const held = new Map();
function keyboard() {
  const y = 580, h = 40;
  G.fill(0, 576, W, 46, 'g2'); G.fill(0, 576, W, 1, 'black');
  K.button('kb.dn', 6, y, 22, 18, { icon: 'left', tip: 'Octave down (Z)', click: () => { U.oct = Math.max(-3, U.oct - 1); } });
  K.button('kb.up', 30, y, 22, 18, { icon: 'right', tip: 'Octave up (X)', click: () => { U.oct = Math.min(3, U.oct + 1); } });
  K.label('kb.oct', 6, y + 30, 50, 'OCT ' + K.signed(U.oct), 'g11', 'small');
  // the mod wheel
  const mx = 58; G.well(mx, y, 14, h, 'well'); const mh = (M.modWheel || 0) * (h - 4); G.fill(mx + 2, y + h - 2 - mh, 10, mh, 't3');
  K.region(mx, y, 14, h, { id: 'kb.mod', cursor: 'ns', tip: 'The mod wheel: a source in the mod matrix. Double-click for zero', down: (a, b) => { M.modWheel = K.clamp((y + h - b) / h, 0, 1); }, move: (a, b) => { M.modWheel = K.clamp((y + h - b) / h, 0, 1); }, dbl: () => { M.modWheel = 0; } });
  const x0 = 78, base = 36 + 12 + U.oct * 12, nWhite = 42, kw = (W - x0 - 6) / nWhite, tr = V.tr(), drum = tr.mode === 3;
  let wi = 0; const blacks = [];
  for (let n = base; wi < nWhite; ++n) {
    const pc = n % 12, white = [0, 2, 4, 5, 7, 9, 11].includes(pc);
    if (!white) { blacks.push([x0 + wi * kw - kw * 0.32, n]); continue; }
    const x = x0 + wi * kw, on = held.has('k' + n);
    G.fill(x, y, kw - 1, h, on ? G.TRACK[U.track] : 'paper');
    G.fill(x, y + h - 3, kw - 1, 3, on ? G.TRACK[U.track] + 'd' : 'g10');
    if (!drum && !M.inScale(n, M.song)) G.fill(x + 2, y + h - 10, kw - 5, 4, 'g11');
    if (pc === 0) K.label('kb.c' + n, x + 2, y + h - 12, kw - 3, 'C' + (Math.floor(n / 12) - 1), 'g6', 'small');
    keyHit('k' + n, x, y, kw - 1, h, n);
    wi++;
  }
  for (const [x, n] of blacks) { const on = held.has('k' + n); G.fill(x, y, kw * 0.64, h * 0.6, on ? G.TRACK[U.track] : 'ink'); G.fill(x + 1, y + h * 0.6 - 3, kw * 0.64 - 2, 2, on ? 'white' : 'g4'); keyHit('k' + n, x, y, kw * 0.64, h * 0.6, n); }
}
function keyHit(id, x, y, w, h, n) {
  K.region(x, y, w, h, { id, cursor: 'finger', tip: V.drum() ? 'Plays pad ' + ((((n - 36) % 8) + 8) % 8 + 1) : M.noteName(n) + ': press lower on the key for louder',
    down: (mx, my) => { const vel = K.clamp(Math.round(40 + (my - y) / h * 87), 1, 127); held.set(id, n); M.start && M.start(); M.liveNoteOn(U.track, n, vel); },
    up: () => { if (held.has(id)) { M.liveNoteOff(U.track, n); held.delete(id); } } });
}

// ======================================================================= the status line
function statusBar() {
  G.fill(0, 622, W, 18, 'g13'); G.fill(0, 622, W, 1, 'black');
  const fresh = K.now() - K.toast.t < 3500;
  const s = fresh ? K.toast.text : (K.hover && K.hover.tip) || (M.libraryLoaded === false ? 'Loading the library…' : 'STELLATE 88 · point at anything to learn what it does · double-click a value to reset it');
  K.elide('status', 8, 631, W - 200, s, fresh ? 'recDk' : 'ink', 'ui');
  const m = M.meters ? M.meters[8] : 0;
  K.label('status.out', W - 168, 631, 30, 'OUT', 'g4', 'small');
  for (let i = 0; i < 24; ++i) G.fill(W - 136 + i * 5.5, 626, 4, 10, i / 24 < m * 1.1 ? (i > 20 ? 'rec' : i > 16 ? 'amber' : 'play') : 'g11');
}

// ======================================================================= files the transport reaches
V.saveSong = async (name) => {
  const s = M.song; name = name || s.name || 'UNTITLED'; s.name = name;
  try { const png = await L.songPNG(); const ok = await L.api('saveSong', name, P.toB64(png)); K.say(ok === false ? "Couldn't save " + name : 'Saved ' + name); V.filesDirty = true; return png; }
  catch (e) { K.say("Couldn't save: " + e.message); return null; }
};
V.exportSong = async () => {
  try { const png = await L.songPNG(); const name = (M.song.name || 'SONG').replace(/[^\w -]/g, '') + '.png'; await L.api('exportFile', name, P.toB64(png), 'image/png'); K.say('Exported ' + name + ' (' + Math.ceil(png.length / 1024) + ' KB, the song inside the picture)'); return png; }
  catch (e) { K.say("Couldn't export: " + e.message); return null; }
};

// ======================================================================= the frame
let lastFrame = 0;
V.errors = [];
function draw() {
  K.hits = [];
  G.begin();
  G.dither(0, 0, W, H, 'desk', 'desk2');
  if (!M.song) { G.text(40, 60, 'STARTING…', 'white', 'title'); return; }
  const page = V.page(U.page) || V.pages[0];
  try {
    sidebar();
    G.fill(CR.x - 4, CR.y - 4, CR.w + 8, CR.h + 8, 'g2');
    G.fill(CR.x, CR.y, CR.w, CR.h, 'face');
    G.clip(CR.x, CR.y, CR.w, CR.h);
    const h0 = K.hits.length;
    page.draw(CR);
    // the lint: no control may stick out of the page
    for (let i = h0; i < K.hits.length; ++i) { const h = K.hits[i]; if (h.layer || h.id === 'menu.bg') continue; if (h.x < CR.x - 1 || h.y < CR.y - 1 || h.x + h.w > CR.x + CR.w + 1 || h.y + h.h > CR.y + CR.h + 1) K.lint.set('bounds:' + h.id, { id: h.id, text: '(outside the page: ' + Math.round(h.x) + ',' + Math.round(h.y) + ' ' + Math.round(h.w) + 'x' + Math.round(h.h) + ')', need: Math.round(h.x + h.w), have: CR.x + CR.w }); }
    G.unclip();
  } catch (err) { G.unclip && G.g.restore && G.g.restore(); G.text(CR.x + 10, CR.y + 40, 'ERROR: ' + err.message, 'rec'); V.errors.push(String(err && err.stack || err)); if (typeof console !== 'undefined') console.error(err); }
  try { keyboard(); transport(); titleBar(); statusBar(); } catch (err) { V.errors.push(String(err && err.stack || err)); if (typeof console !== 'undefined') console.error(err); }
  K.drawMenu();
  K.drawDialog();
  K.hover = K.drag ? K.drag.h : K.find(K.mouse.x, K.mouse.y);
  K.drawTip();
  K.drawCursor();
}
V.draw = draw;
function frame(t) {
  requestAnimationFrame(frame);
  if (t - lastFrame < 15) return; lastFrame = t;
  G.resize();
  draw();
}

// ======================================================================= the mouse and the keys
const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / (r.width || W), y: (e.clientY - r.top) * H / (r.height || H) }; };
cv.addEventListener('pointerdown', e => {
  if (M.started && !M.started() && M.start) M.start();
  const p = pos(e); try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
  cv.focus && cv.focus();
  K.pointerDown(p.x, p.y, e); if (e.preventDefault) e.preventDefault();
});
cv.addEventListener('pointermove', e => { const p = pos(e); K.pointerMove(p.x, p.y, e); });
const up = e => { const p = pos(e); K.pointerUp(p.x, p.y); };
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { K.mouse.inside = false; });
cv.addEventListener('wheel', e => { const p = pos(e); if (K.wheel(p.x, p.y, e.deltaY, e)) e.preventDefault(); }, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('dragover', e => e.preventDefault());
cv.addEventListener('drop', async e => {
  e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return;
  const u = new Uint8Array(await f.arrayBuffer());
  if (/\.png$/i.test(f.name)) { if (await L.loadPNG(u)) { D.normalize(M.song); V.commit(); V.resetHistory(); K.say('Opened ' + M.song.name); } else K.say('That PNG has no song in it'); }
  else if (M.importSample) { const i = await M.importSample(u.buffer, f.name); if (i >= 0) { U.sample.cat = 'USER'; U.sample.sel = (M.samples[i] || {}).name; V.go('sample'); K.say('Imported ' + f.name); } else K.say("Couldn't read that file"); }
});
const QW = 'awsedftgyhujkolp';
const keyNote = new Map();
window.addEventListener('keydown', e => {
  if (K.key(e)) { e.preventDefault(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.shiftKey ? V.redo() : V.undo(); e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key === ' ') { M.start && M.start(); V.playing() ? M.stop() : M.play(); e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if (k === 'z') { U.oct = Math.max(-3, U.oct - 1); return; }
  if (k === 'x') { U.oct = Math.min(3, U.oct + 1); return; }
  const i = QW.indexOf(k);
  if (i >= 0 && !keyNote.has(k)) { const n = 60 + U.oct * 12 + i; keyNote.set(k, n); M.start && M.start(); M.liveNoteOn(U.track, n, 100); e.preventDefault(); }
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (keyNote.has(k)) { M.liveNoteOff(U.track, keyNote.get(k)); keyNote.delete(k); } V.edited(); });
window.addEventListener('resize', () => G.resize());

// ======================================================================= starting up
const fromHash = () => { const m = /^#([a-z]+)(\d)?$/i.exec((typeof location !== 'undefined' && location.hash) || ''); if (!m) return; if (V.page(m[1].toLowerCase())) U.page = m[1].toLowerCase(); if (m[2]) U.track = K.clamp(+m[2] - 1, 0, 7); };
if (typeof location !== 'undefined') { fromHash(); window.addEventListener('hashchange', fromHash); }
M.onSongChanged = () => { D.normalize(M.song); };
V.ready = (async () => {
  try { await (M.ready || (M.loadLibrary && M.loadLibrary())); } catch (e) { /* the screen still starts */ }
  if (!M.song) M.newSong();
  D.normalize(M.song);
  V.commit();
  V.resetHistory();
  for (const k of Object.keys(L.KINDS)) L.loadPresets(k);
  L.loadSongIndex();
  try { if (document.fonts && document.fonts.load) await Promise.all(['ui', 'small', 'title', 'logo'].map(f => document.fonts.load(G.FONTS[f].css))); } catch (e) { /* fallback fonts */ }
  G.resetMeasure();
  return true;
})();
V.ready.then(() => {
  // ?tracks=N: try the screen with N tracks (for looking at the layouts)
  const want = typeof location !== 'undefined' && /[?&]tracks=(\d+)/.exec(location.search || '');
  if (want) { const n = K.clamp(+want[1], 1, 16); while (M.song.tracks.length < n) V.addTrack({ name: 'TRACK ' + (M.song.tracks.length + 1), mode: M.song.tracks.length % 3 === 2 ? 3 : M.song.tracks.length % 3 }); while (M.song.tracks.length > n) V.removeTrack(M.song.tracks.length - 1); V.selectTrack(0); V.resetHistory(); }
  requestAnimationFrame(frame);
});
window.STELLATE88_UI = { U, V, K, G, D, L, P, draw };
})();
