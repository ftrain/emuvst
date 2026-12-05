// STELLATE 88 system software: the screen. Runs on window.S88, from engine.js in a
// browser or from bridge.js inside the plugin. 680 x 400, 16 colours of 4,096.
(function () {
'use strict';
const M = window.S88;
const W = 680, H = 400;
const cv = document.getElementById('scr');
const g = cv.getContext('2d', { willReadFrequently: true });
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const commit = () => { if (M.commit) M.commit(); };
const POOL = M.POOL || 128;
const later = v => Promise.resolve(v); // engine.js answers at once; the plugin's bridge answers with a Promise

// ======================================================================= palette
const HEX = { BLACK: '000', WHITE: 'fff', LIGHT: 'ddd', SILVER: 'aaa', GREY: '777', DARK: '333', NAVY: '235', RED: 'e22',
  ORANGE: 'f93', YELLOW: 'fd4', GREEN: '6c5', TEAL: '2bb', SKY: '8cf', BLUE: '57e', PURPLE: 'a7e', PINK: 'f8c' };
const C = {}, RGB = [];
for (const [k, h] of Object.entries(HEX)) { const r = parseInt(h[0], 16) * 17, gg = parseInt(h[1], 16) * 17, b = parseInt(h[2], 16) * 17; C[k] = `rgb(${r},${gg},${b})`; RGB.push([r, gg, b]); }
const TRACK = ['ORANGE', 'YELLOW', 'GREEN', 'TEAL', 'SKY', 'BLUE', 'PURPLE', 'PINK'];
const tcol = t => C[TRACK[t]];
const tink = t => ['BLUE', 'PURPLE'].includes(TRACK[t]) ? C.WHITE : C.BLACK;
const FONT = '8px Silkscreen, monospace', BIG = '16px Silkscreen, monospace';

const mkpat = (rows, a, b) => { const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length; const x = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, i) => { x.fillStyle = ch === '1' ? a : b; x.fillRect(i, y, 1, 1); })); return g.createPattern(c, 'repeat'); };
const DESK = mkpat(['10', '01'], C.NAVY, C.DARK);
const SHADOW = mkpat(['10', '01'], C.BLACK, 'rgba(0,0,0,0)');
const DITHER = {}; // track-colour halftones, made on demand
const dither = (col, bg = C.WHITE) => DITHER[col + bg] || (DITHER[col + bg] = mkpat(['10', '01'], col, bg));

// ======================================================================= drawing
const fill = (x, y, w, h, s) => { g.fillStyle = s; g.fillRect(x, y, w, h); };
const rect = (x, y, w, h, s = C.DARK) => { fill(x, y, w, 1, s); fill(x, y + h - 1, w, 1, s); fill(x, y, 1, h, s); fill(x + w - 1, y, 1, h, s); };
const line = (x0, y0, x1, y1, s = C.BLACK) => {
  g.fillStyle = s; x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (let n = 0; n < 4000; ++n) { g.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
};
const TW = new Map();
const tw = (s, f = FONT) => { s = String(s).toUpperCase(); const k = f + s; let w = TW.get(k); if (w === undefined) { g.font = f; w = Math.ceil(g.measureText(s).width); TW.set(k, w); } return w; };
const text = (x, y, s, col = C.BLACK, f = FONT) => { g.font = f; g.fillStyle = col; g.textBaseline = 'top'; g.fillText(String(s).toUpperCase(), x | 0, y | 0); };
const ctext = (x, y, w, s, col, f) => text(x + ((w - tw(s, f)) >> 1), y, s, col, f);
const rtext = (x, y, s, col, f) => text(x - tw(s, f), y, s, col, f);
const fit = (s, w) => { s = String(s).toUpperCase(); while (s.length > 1 && tw(s) > w) s = s.slice(0, -1); return s; };

// ======================================================================= input
let hits = [], hover = null, drag = null, menu = null, help = '', toast = { text: '', t: 0 };
const mouse = { x: -50, y: -50, shift: false, inside: false };
let lastDown = { id: '', t: 0 };
const hit = (x, y, w, h, o) => { o.x = x; o.y = y; o.w = w; o.h = h; hits.push(o); return o; };
const over = (x, y, w, h) => mouse.x >= x && mouse.x < x + w && mouse.y >= y && mouse.y < y + h;
const isHover = id => hover && hover.id === id;
const isDrag = id => drag && drag.h.id === id;
const pos = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; };
const say = s => { toast = { text: s, t: performance.now() }; };
function findHit(x, y) { for (let i = hits.length - 1; i >= 0; --i) { const h = hits[i]; if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) return h; } return null; }
cv.addEventListener('pointerdown', e => {
  M.start(); ensureLibrary();
  const p = pos(e); Object.assign(mouse, p, { shift: e.shiftKey });
  const h = findHit(p.x, p.y);
  if (menu && (!h || !h.menu)) { menu = null; if (!h || !h.menu) return; }
  if (!h) return;
  cv.setPointerCapture(e.pointerId);
  const now = performance.now();
  if (h.dbl && lastDown.id === h.id && now - lastDown.t < 380) { h.dbl(p.x, p.y); lastDown = { id: '', t: 0 }; edited(); return; }
  lastDown = { id: h.id, t: now };
  drag = { h, x0: p.x, y0: p.y, lx: p.x, ly: p.y, acc: 0, moved: false };
  if (h.down) h.down(p.x, p.y, e);
});
cv.addEventListener('pointermove', e => {
  const p = pos(e); Object.assign(mouse, p, { shift: e.shiftKey, inside: true });
  if (drag) { const dx = p.x - drag.lx, dy = p.y - drag.ly; if (Math.abs(p.x - drag.x0) + Math.abs(p.y - drag.y0) > 2) drag.moved = true; if (drag.h.move) drag.h.move(p.x, p.y, dx, dy, e); drag.lx = p.x; drag.ly = p.y; }
});
const end = () => { if (drag) { if (drag.h.up) drag.h.up(mouse.x, mouse.y); drag = null; edited(); } };
cv.addEventListener('pointerup', end);
cv.addEventListener('pointercancel', end);
cv.addEventListener('pointerleave', () => { mouse.inside = false; });
cv.addEventListener('wheel', e => {
  const p = pos(e); const h = findHit(p.x, p.y);
  if (h && h.wheel) { e.preventDefault(); h.wheel(e.deltaY < 0 ? 1 : -1, e.shiftKey); edited(); }
}, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());

// ======================================================================= undo
const history = [], future = [];
let lastJSON = '';
function edited() {
  const j = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
  if (j === lastJSON) return;
  if (lastJSON) { history.push(lastJSON); if (history.length > 80) history.shift(); future.length = 0; }
  lastJSON = j; commit();
}
function restore(j) { M.loadSong(j); lastJSON = j; commit(); M.song.fx.forEach((_, k) => M.updateFx(k)); M.applyLevels(); }
const undo = () => { if (!history.length) return say('NOTHING TO UNDO'); future.push(lastJSON); restore(history.pop()); say('UNDONE'); };
const redo = () => { if (!future.length) return say('NOTHING TO REDO'); history.push(lastJSON); restore(future.pop()); say('REDONE'); };

// ======================================================================= widgets
// A value box: drag up and down, scroll, click the arrows; shift is fine; double-click resets.
function field(id, x, y, w, label, o) {
  const bw = o.bw || 50, bx = x + w - bw, v = o.get();
  const hv = isHover(id) || isDrag(id), act = isDrag(id) && drag.moved;
  text(x, y + 2, label, o.dim ? C.GREY : C.BLACK);
  fill(bx, y, bw, 11, act ? (o.col || C.NAVY) : hv ? C.WHITE : C.LIGHT);
  rect(bx, y, bw, 11, hv ? C.BLACK : C.SILVER);
  const s = o.fmt ? o.fmt(v) : String(v);
  text(bx + 3, y + 2, fit(s, bw - 12), act ? C.WHITE : C.BLACK);
  // arrows
  const ax = bx + bw - 7;
  fill(ax + 2, y + 2, 1, 1, C.DARK); fill(ax + 1, y + 3, 3, 1, C.DARK);
  fill(ax + 1, y + 7, 3, 1, C.DARK); fill(ax + 2, y + 8, 1, 1, C.DARK);
  const step = o.step || 1, range = o.max - o.min;
  const set = nv => { nv = clamp(Math.round(nv / step) * step, o.min, o.max); if (nv !== o.get()) { o.set(nv); if (o.after) o.after(nv); } };
  hit(x, y - 1, w, 13, { id, cursor: 'ns', help: o.help || label,
    down: (mx, my) => { if (mx >= ax - 1) set(o.get() + (my < y + 5.5 ? step : -step)); },
    move: (mx, my, dx, dy) => { drag.acc -= dy * (range / 140) * (mouse.shift ? 0.15 : 1); const k = Math.trunc(drag.acc / step); if (k) { drag.acc -= k * step; set(o.get() + k * step); } },
    wheel: (d, sh) => set(o.get() + d * step * (sh ? 1 : Math.max(1, Math.round(range / step / 64)))),
    dbl: o.def !== undefined ? () => set(o.def) : null });
}
// A choice from a pop-up menu.
function pick(id, x, y, w, label, opts, o) {
  const bw = o.bw || 60, bx = label ? x + w - bw : x, v = o.get(), hv = isHover(id);
  if (label) text(x, y + 2, label);
  fill(bx, y, bw, 11, hv ? C.WHITE : C.LIGHT); rect(bx, y, bw, 11, hv ? C.BLACK : C.SILVER);
  text(bx + 3, y + 2, fit(opts[v] ?? '', bw - 12), o.col && v ? o.col : C.BLACK);
  fill(bx + bw - 7, y + 4, 5, 1, C.DARK); fill(bx + bw - 6, y + 5, 3, 1, C.DARK); fill(bx + bw - 5, y + 6, 1, 1, C.DARK);
  const set = i => { if (i !== o.get()) { o.set(i); if (o.after) o.after(i); } };
  hit(x, y - 1, label ? w : bw, 13, { id, cursor: 'finger', help: o.help || label || 'CHOOSE',
    down: () => { menu = { id, x: bx, y: y + 11, w: Math.max(bw, o.menuW || 0), opts, cur: o.get(), set, cols: o.cols }; },
    wheel: d => set(clamp(o.get() - d, 0, opts.length - 1)),
    dbl: o.def !== undefined ? () => set(o.def) : null });
}
function drawMenu() {
  if (!menu) return;
  const n = menu.opts.length, cols = menu.cols || Math.ceil(n / 22), per = Math.ceil(n / cols), rowH = 11;
  const w = menu.w * cols, h = per * rowH + 4;
  let x = Math.min(menu.x, W - w - 4), y = menu.y; if (y + h > H - 12) y = Math.max(14, menu.y - h - 12);
  fill(x + 3, y + 3, w, h, SHADOW); fill(x, y, w, h, C.WHITE); rect(x, y, w, h, C.BLACK);
  menu.opts.forEach((s, i) => {
    const cx = x + Math.floor(i / per) * menu.w, cy = y + 2 + (i % per) * rowH, hv = over(cx, cy, menu.w, rowH);
    if (hv || i === menu.cur) fill(cx + 1, cy, menu.w - 2, rowH, hv ? C.NAVY : C.LIGHT);
    text(cx + 5, cy + 2, fit(s, menu.w - 8), hv ? C.WHITE : C.BLACK);
    hit(cx, cy, menu.w, rowH, { id: 'menu' + i, menu: true, cursor: 'finger', help: s, down: () => { menu.set(i); menu = null; } });
  });
  hit(x, y, w, h, { id: 'menubg', menu: true });
}
function button(id, x, y, w, label, act, o = {}) {
  const h = o.h || 12, hv = isHover(id), on = o.on, col = o.col || C.NAVY;
  const pressed = isDrag(id) && over(x, y, w, h);
  fill(x, y, w, h, on ? col : pressed ? C.SILVER : hv ? C.WHITE : C.LIGHT);
  rect(x, y, w, h, hv || on ? C.BLACK : C.SILVER);
  if (!on && !pressed) fill(x + 1, y + h - 2, w - 2, 1, C.SILVER);
  ctext(x, y + ((h - 7) >> 1), w, fit(label, w - 4), on ? (o.ink || C.WHITE) : C.BLACK, o.font);
  hit(x, y, w, h, { id, cursor: 'finger', help: o.help || label, down: o.hold ? () => act(true) : null, up: o.hold ? () => act(false) : (mx, my) => { if (over(x, y, w, h) && !o.hold) act(); }, dbl: o.dbl });
}
// A horizontal bar to drag; bipolar if min < 0.
function slider(id, x, y, w, label, o) {
  const lw = label ? (o.lw || 50) : 0, sx = x + lw, sw = w - lw - (o.vw === 0 ? 0 : (o.vw || 34)), v = o.get(), hv = isHover(id) || isDrag(id);
  if (label) text(x, y + 2, label);
  fill(sx, y + 1, sw, 9, C.LIGHT); rect(sx, y + 1, sw, 9, hv ? C.BLACK : C.SILVER);
  const f = (v - o.min) / (o.max - o.min), col = o.col || C.NAVY;
  if (o.min < 0) { const z = sx + 1 + (sw - 2) * (-o.min / (o.max - o.min)), e = sx + 1 + (sw - 2) * f; fill(Math.min(z, e), y + 2, Math.max(1, Math.abs(e - z)), 7, col); fill(z, y + 1, 1, 9, C.DARK); }
  else fill(sx + 1, y + 2, (sw - 2) * f, 7, col);
  if (o.vw !== 0) rtext(x + w, y + 2, o.fmt ? o.fmt(v) : v);
  const set = mx => { const nv = clamp(Math.round(o.min + (mx - sx) / sw * (o.max - o.min)), o.min, o.max); if (nv !== o.get()) { o.set(nv); if (o.after) o.after(nv); } };
  hit(sx, y - 1, sw, 13, { id, cursor: 'ew', help: o.help || label,
    down: mx => { if (!mouse.shift) set(mx); }, move: (mx, my, dx) => { if (mouse.shift) { o.set(clamp(o.get() + dx * 0.25 * (o.max - o.min) / sw, o.min, o.max)); o.after && o.after(o.get()); } else set(mx); },
    up: () => { o.set(Math.round(o.get())); }, wheel: d => { o.set(clamp(o.get() + d, o.min, o.max)); o.after && o.after(o.get()); }, dbl: o.def !== undefined ? () => { o.set(o.def); o.after && o.after(o.def); } : null });
}
function panel(x, y, w, h, title, col, ink) {
  fill(x + 2, y + 2, w, h, SHADOW);
  fill(x, y, w, h, C.WHITE); rect(x, y, w, h, C.DARK);
  if (title !== undefined) {
    fill(x + 1, y + 1, w - 2, 11, col || C.LIGHT);
    if (!col) for (let k = 3; k < 10; k += 2) fill(x + 2, y + k, w - 4, 1, C.SILVER);
    const tw2 = tw(title) + 8; fill(x + 6, y + 1, tw2, 11, col || C.LIGHT);
    text(x + 10, y + 3, title, ink || C.BLACK);
    fill(x + 1, y + 12, w - 2, 1, C.DARK);
  }
}
const db = v => v <= 0 ? '-INF' : (20 * Math.log10(v / 100)).toFixed(1) + ' DB';
const panFmt = v => v === 0 ? 'CENTRE' : (v < 0 ? 'L' : 'R') + Math.abs(v);
const pct = v => v + '%';
const msFmt = v => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + ' S' : Math.round(v) + ' MS';

// ======================================================================= cursors
const CURSORS = {
  arrow: { h: [0, 0], p: ['#           ', '##          ', '#.#         ', '#..#        ', '#...#       ', '#....#      ', '#.....#     ', '#......#    ', '#.......#   ', '#........#  ', '#.....#####  ', '#..#..#     ', '#.# #..#    ', '##  #..#    ', '#    #..#   ', '     ####   '] },
  finger: { h: [5, 0], p: ['    ##      ', '   #..#     ', '   #..#     ', '   #..#     ', '   #..###   ', '   #..#..## ', '## #..#..#.#', '#..#.....#.#', '#.........#', ' #........#', '  #.......#', '  #.......#', '   #.....#  ', '   #.....#  ', '    #####   ', '            '] },
  hand: { h: [6, 6], p: ['    ##      ', ' ##.#.##    ', '#..#.#..#   ', '#..#.#..# # ', ' #.#.#.#.#.#', ' #.......#.#', '##........# ', '#.#.......# ', '#.........# ', ' #........# ', '  #......#  ', '   #.....#  ', '   #.....#  ', '   ######   ', '            ', '            '] },
  ns: { h: [5, 7], p: ['     #      ', '    #.#     ', '   #...#    ', '  #.....#   ', '  ###.###   ', '    #.#     ', '    #.#     ', '    #.#     ', '    #.#     ', '    #.#     ', '  ###.###   ', '  #.....#   ', '   #...#    ', '    #.#     ', '     #      ', '            '] },
  ew: { h: [7, 5], p: ['            ', '            ', '   #    #   ', '  ##    ##  ', ' #.######.# ', '#..........#', ' #.######.# ', '  ##    ##  ', '   #    #   ', '            ', '            ', '            ', '            ', '            ', '            ', '            '] },
  pencil: { h: [0, 15], p: ['         ## ', '        #..#', '       #.#.#', '      #.#.# ', '     #.#.#  ', '    #.#.#   ', '   #.#.#    ', '  #.#.#     ', ' #.#.#      ', ' #..#       ', '#..#        ', '###         ', '            ', '            ', '            ', '#           '] },
  cross: { h: [6, 6], p: ['     ##     ', '     ##     ', '     ##     ', '     ##     ', '            ', '####    ####', '####    ####', '            ', '     ##     ', '     ##     ', '     ##     ', '     ##     ', '            ', '            ', '            ', '            '] },
  scissors: { h: [6, 0], p: [' #       #  ', ' #.#   #.#  ', '  #.# #.#   ', '   #.#.#    ', '    #.#     ', '   ##.##    ', '  #.# #.#   ', ' ##     ##  ', '#..#   #..# ', '#..#   #..# ', ' ##     ##  ', '            ', '            ', '            ', '            ', '            '] },
  beam: { h: [5, 7], p: ['  ### ###   ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '     #      ', '  ### ###   ', '            ', '            '] },
};
function drawCursor() {
  if (!mouse.inside) return;
  let k = drag ? (drag.h.cursorDrag || drag.h.cursor) : hover ? hover.cursor : 'arrow';
  if (drag && k === 'hand') k = 'hand';
  const c = CURSORS[k] || CURSORS.arrow, sc = 2, x0 = Math.round(mouse.x) - c.h[0] * sc, y0 = Math.round(mouse.y) - c.h[1] * sc;
  c.p.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') fill(x0 + x * sc, y0 + y * sc, sc, sc, C.BLACK); else if (ch === '.') fill(x0 + x * sc, y0 + y * sc, sc, sc, C.WHITE); }));
}

// ======================================================================= state
const UI = { view: 1, track: 0, kitVoice: 0, op: 0, pat: { tool: 0, chord: 0, scrollNote: 48, sel: null, lower: 0 }, song: { zoom: 1, tool: 0 },
  sample: { cat: 0, sel: -1, scroll: 0, tab: 0, table: 0, resBars: 2 }, ab: {}, lyricEdit: false, oct: 0, kbVel: 100, mixTop: 0 };
const VIEWS = ['SONG', 'PATTERN', 'SOUND', 'MOD', 'SAMPLE', 'SPEECH', 'MIX', 'PERFORM'];
const song = () => M.song;
const curTrack = () => song().tracks[UI.track];
const curPatch = () => { const t = curTrack(); return t.mode === 3 ? t.kit[UI.kitVoice] : t.patch; };
const curPattern = () => { const t = curTrack(); return t.patterns[t.cur]; };
let libraryPromise = null;
function ensureLibrary() { if (!libraryPromise) libraryPromise = M.ready ? M.ready : M.loadLibrary(); return libraryPromise; }
const loading = () => !M.libraryLoaded;

// ======================================================================= chrome
const CX = 94, CY = 30, CW = 586, CH = 304; // content area
function menuBar() {
  fill(0, 0, W, 13, C.WHITE); fill(0, 13, W, 1, C.BLACK);
  // logo: eight bars in the track colours
  for (let i = 0; i < 8; ++i) fill(5 + i * 2, 3, 2, 7, tcol(i));
  text(24, 3, 'STELLATE 88', C.BLACK);
  let x = 82;
  VIEWS.forEach((v, i) => {
    const w = tw(v) + 14, on = UI.view === i, hv = over(x, 0, w, 13);
    if (on || hv) fill(x, 1, w, 12, on ? C.BLACK : C.LIGHT);
    text(x + 7, 3, v, on ? C.WHITE : C.BLACK);
    hit(x, 0, w, 13, { id: 'tab' + i, cursor: 'finger', help: VIEW_HELP[i], down: () => { UI.view = i; menu = null; } });
    x += w;
  });
  const s = song().name + ' · ' + song().bpm + ' BPM';
  rtext(W - 6, 3, s, C.GREY);
}
const VIEW_HELP = ['ARRANGE PATTERNS INTO A SONG', 'WRITE NOTES AND BEATS', 'THE FOUR OPERATORS OF A SOUND', 'LFOS, ENVELOPE AND THE MOD MATRIX', 'SAMPLES, CHOPPING, RESAMPLING AND TABLES',
  'LYRICS FOR THE SINGING VOICE', 'LEVELS, SENDS AND THE THREE EFFECTS', 'MUTES, PATTERNS AND SCENES, LIVE'];
function transport() {
  const T = M.transport, y = 15;
  fill(0, 14, W, 16, C.LIGHT); fill(0, 29, W, 1, C.SILVER);
  button('play', 4, y, 40, T.playing ? 'PLAYING' : 'PLAY', () => { M.start(); T.playing ? M.stop() : M.play(); }, { on: T.playing, col: C.GREEN, ink: C.BLACK, help: 'START OR STOP (SPACE)' });
  button('stop', 46, y, 30, 'STOP', () => { M.stop(); }, { help: 'STOP AND RELEASE ALL NOTES' });
  button('rec', 78, y, 30, 'REC', () => { T.rec = !T.rec; if (T.rec && T.mode !== 'PATTERN') T.mode = 'PATTERN'; }, { on: T.rec, col: C.RED, help: 'RECORD NOTES AND LANE MOVES INTO THE PATTERN AS IT LOOPS' });
  button('mode', 112, y, 56, T.mode, () => { const was = T.playing; M.stop(); T.mode = T.mode === 'PATTERN' ? 'SONG' : 'PATTERN'; if (was) M.play(); }, { help: 'PATTERN: EACH TRACK LOOPS ITS PATTERN. SONG: PLAY THE ARRANGEMENT' });
  field('bpm', 172, y, 66, 'BPM', { get: () => song().bpm, set: v => { song().bpm = v; M.song.fx.forEach((f, k) => f.sync && M.updateFx(k)); }, min: 40, max: 240, def: 120, bw: 34, help: 'TEMPO' });
  field('swing', 242, y, 74, 'SWING', { get: () => song().swing, set: v => song().swing = v, min: 50, max: 75, def: 50, bw: 34, fmt: pct, help: 'SWING: 50% IS STRAIGHT' });
  button('swdiv', 318, y, 22, song().swingDiv === 16 ? '16' : '8', () => { song().swingDiv = song().swingDiv === 16 ? 8 : 16; }, { help: 'SWING SIXTEENTHS OR EIGHTHS' });
  pick('key', 344, y, 54, 'KEY', M.NOTE_NAMES, { get: () => song().key, set: v => song().key = v, bw: 30, def: 0, help: 'THE KEY: SHADES THE PIANO ROLL AND BUILDS CHORDS' });
  pick('scale', 400, y, 76, '', M.SCALE_NAMES, { get: () => M.SCALE_NAMES.indexOf(song().scale), set: v => song().scale = M.SCALE_NAMES[v], bw: 76, menuW: 84, help: 'THE SCALE' });
  button('metro', 480, y, 30, 'TICK', () => { T.metro = !T.metro; }, { on: T.metro, help: 'METRONOME' });
  button('fill', 512, y, 26, 'FILL', on => { M.fill = on; }, { on: M.fill, hold: true, col: C.ORANGE, ink: C.BLACK, help: 'HOLD: PLAY THE FILL STEPS' });
  button('undo', 542, y, 32, 'UNDO', undo, { help: 'UNDO (CMD-Z)' });
  button('redo', 576, y, 32, 'REDO', redo, { help: 'REDO (SHIFT-CMD-Z)' });
  const pos = T.playing ? Math.floor(T.posSteps) : 0, bar = Math.floor(pos / 16) + 1, beat = Math.floor(pos % 16 / 4) + 1, six = pos % 4 + 1;
  fill(612, y, 64, 12, C.BLACK); text(617, y + 3, `${String(bar).padStart(3, ' ')}.${beat}.${six}`, T.playing ? C.GREEN : C.SILVER);
}
function sidebar() {
  fill(0, 30, 92, 304, C.LIGHT); fill(92, 30, 1, 304, C.SILVER);
  text(6, 35, 'TRACKS', C.GREY);
  const anySolo = song().tracks.some(t => t.solo);
  song().tracks.forEach((t, i) => {
    const y = 56 + i * 34, sel = UI.track === i, hv = over(0, y, 92, 33);
    fill(1, y, 91, 33, sel ? C.WHITE : hv ? '#e6e6e6' : C.LIGHT);
    fill(1, y, 5, 33, tcol(i));
    if (sel) { rect(0, y - 1, 93, 35, C.BLACK); }
    text(10, y + 4, fit(t.name, 52), C.BLACK);
    text(10, y + 14, fit((t.patterns[t.cur] ? t.patterns[t.cur].name + ' · ' : '') + M.TMODES[t.mode], 56), C.GREY);
    const silent = t.mute || (anySolo && !t.solo);
    // voice lights
    for (let v = 0; v < 8; ++v) { const a = M.activity[i][v]; fill(10 + v * 5, y + 24, 4, 4, a > 0.4 ? tcol(i) : a > 0.05 ? dither(tcol(i), C.LIGHT) : C.SILVER); }
    // meter
    const m = Math.min(1, M.meters[i] * 1.5); fill(54, y + 24, 30, 4, C.SILVER); fill(54, y + 24, 30 * m, 4, m > 0.95 ? C.RED : silent ? C.GREY : C.DARK);
    hit(0, y, 66, 33, { id: 'trk' + i, cursor: 'finger', help: `${t.name}: CLICK TO EDIT. MIDI CHANNEL ${t.midiCh}`, down: () => { UI.track = i; UI.kitVoice = 0; } });
    button('mute' + i, 68, y + 3, 10, 'M', () => { t.mute = t.mute ? 0 : 1; }, { on: !!t.mute, col: C.DARK, help: 'MUTE ' + t.name });
    button('solo' + i, 79, y + 3, 10, 'S', () => { t.solo = t.solo ? 0 : 1; }, { on: !!t.solo, col: C.YELLOW, ink: C.BLACK, help: 'SOLO ' + t.name });
    // pool use
    const pu = M.pool[i] / POOL; fill(68, y + 17, 21, 3, C.SILVER); fill(68, y + 17, 21 * Math.min(1, pu), 3, pu > 0.9 ? C.RED : C.GREY);
    hit(66, y + 15, 26, 7, { id: 'pool' + i, help: `OSCILLATOR POOL: ${M.pool[i]} OF ${POOL} IN USE` });
  });
}
// the tape: the last 30 seconds, always
let tapeSel = null;
function tapeStrip() {
  const y = 336, x0 = 40, w = W - x0 - 4;
  fill(0, y - 2, W, 14, C.DARK);
  text(6, y + 2, 'TAPE', C.SILVER);
  fill(x0, y, w, 10, C.BLACK);
  const env = M.tapeEnvelope ? M.tapeEnvelope(w) : null;
  if (env) for (let i = 0; i < w; ++i) { const h = Math.min(5, env[i] * 8); if (h > 0.3) fill(x0 + i, y + 5 - h, 1, h * 2, C.TEAL); }
  for (let s = 0; s <= 30; s += 5) fill(x0 + w - s / 30 * w, y, 1, 2, C.GREY);
  if (tapeSel) { const a = Math.min(tapeSel[0], tapeSel[1]), b = Math.max(tapeSel[0], tapeSel[1]); fill(a, y, Math.max(1, b - a), 10, dither(C.YELLOW, 'rgba(0,0,0,0)')); }
  hit(x0, y, w, 10, { id: 'tape', cursor: 'scissors', help: 'THE LAST 30 SECONDS OF THE MIX, ALWAYS RECORDING. DRAG ACROSS IT TO KEEP A PIECE AS A SAMPLE',
    down: mx => { tapeSel = [mx, mx]; }, move: mx => { if (tapeSel) tapeSel[1] = clamp(mx, x0, x0 + w); },
    up: () => { if (!tapeSel) return; const a = Math.min(...tapeSel), b = Math.max(...tapeSel); tapeSel = null; if (b - a < 2) return;
      const back = (x0 + w - a) / w * 30, len = (b - a) / w * 30; later(M.grabTape(back, len)).then(i => { if (i >= 0 && M.samples[i]) { UI.sample.sel = i; UI.sample.cat = 5; say(`KEPT ${len.toFixed(1)} S AS ${M.samples[i].name}. IT'S IN SAMPLES, USER`); } }); } });
}
// keyboard: three octaves, velocity by where you press
const KB = { y: 350, h: 36 };
const held = new Map();
function keyboard() {
  const y = KB.y, h = KB.h;
  fill(0, 348, W, 40, C.DARK);
  button('octdn', 4, y, 18, '-', () => { UI.oct = Math.max(-3, UI.oct - 1); }, { help: 'OCTAVE DOWN (Z)', h: 16 });
  button('octup', 24, y, 18, '+', () => { UI.oct = Math.min(3, UI.oct + 1); }, { help: 'OCTAVE UP (X)', h: 16 });
  text(6, y + 21, 'OCT ' + (UI.oct >= 0 ? '+' : '') + UI.oct, C.SILVER);
  // mod wheel
  const mx = 46; fill(mx, y, 14, h, C.BLACK); rect(mx, y, 14, h, C.GREY); const mh = M.modWheel * (h - 4); fill(mx + 2, y + h - 2 - mh, 10, mh, C.TEAL);
  hit(mx, y, 14, h, { id: 'modwheel', cursor: 'ns', help: 'MOD WHEEL: A SOURCE IN THE MOD MATRIX', down: (a, b) => { M.modWheel = clamp((y + h - b) / h, 0, 1); }, move: (a, b) => { M.modWheel = clamp((y + h - b) / h, 0, 1); }, dbl: () => { M.modWheel = 0; } });
  const x0 = 64, base = 48 + UI.oct * 12, nWhite = 29, kw = (W - x0 - 4) / nWhite, tr = curTrack();
  const playing = new Set(); (M.voices[UI.track] || []).forEach(v => { if (v.on && v.held) v.stack.forEach(n => playing.add(n)); });
  let wi = 0; const blacks = [];
  for (let n = base; wi < nWhite; ++n) {
    const pc = n % 12, white = [0, 2, 4, 5, 7, 9, 11].includes(pc);
    if (!white) { blacks.push([x0 + wi * kw - kw * 0.32, n]); continue; }
    const x = x0 + wi * kw, on = playing.has(n) || held.has('k' + n);
    fill(x, y, kw - 1, h, on ? tcol(UI.track) : C.WHITE);
    if (tr.mode !== 3 && !M.inScale(n, song())) fill(x + 1, y + h - 9, kw - 3, 7, C.LIGHT);
    if (pc === 0) text(x + 2, y + h - 9, 'C' + (Math.floor(n / 12) - 1), C.GREY);
    keyHit('k' + n, x, y, kw - 1, h, n);
    wi++;
  }
  for (const [x, n] of blacks) { const on = playing.has(n) || held.has('k' + n); fill(x, y, kw * 0.64, h * 0.6, on ? tcol(UI.track) : C.BLACK); keyHit('k' + n, x, y, kw * 0.64, h * 0.6, n); }
}
function keyHit(id, x, y, w, h, n) {
  hit(x, y, w, h, { id, cursor: 'finger', help: curTrack().mode === 3 ? 'PLAYS DRUM ' + (((n % 8) + 8) % 8 + 1) : M.noteName(n) + ' · PRESS LOWER ON THE KEY FOR LOUDER',
    down: (mx, my) => { const vel = clamp(Math.round(40 + (my - y) / h * 87), 1, 127); held.set(id, n); M.start(); M.liveNoteOn(UI.track, n, vel); },
    up: () => { if (held.has(id)) { M.liveNoteOff(UI.track, n); held.delete(id); } } });
}
function statusBar() {
  fill(0, 388, W, 12, C.WHITE); fill(0, 388, W, 1, C.BLACK);
  const fresh = performance.now() - toast.t < 3500;
  const s = fresh ? toast.text : (hover && hover.help) || (loading() ? 'LOADING SAMPLES…' : 'STELLATE 88 · CLICK ANYTHING · DOUBLE-CLICK A VALUE TO RESET IT');
  text(5, 391, fit(s, W - 90), fresh ? C.RED : C.BLACK);
  const m = M.meters[8]; text(W - 82, 391, 'OUT');
  for (let i = 0; i < 16; ++i) fill(W - 60 + i * 3.5, 391, 2.5, 7, i / 16 < m * 1.1 ? (i > 13 ? C.RED : i > 10 ? C.YELLOW : C.GREEN) : C.LIGHT);
}

// ======================================================================= PATTERN
function viewPattern() {
  const tr = curTrack(), p = curPattern(), drum = tr.mode === 3, x0 = CX, y0 = CY;
  // row 1: patterns of this track
  let x = x0;
  tr.patterns.forEach((q, i) => {
    const w = Math.min(64, tw(q.name) + 14);
    button('pat' + i, x, y0, w, q.name, () => { M.queuePattern(UI.track, i); }, { on: tr.cur === i, col: tcol(UI.track), ink: tink(UI.track), help: `PATTERN ${q.name}, ${q.len} STEPS. DOUBLE-CLICK TO RENAME`,
      dbl: () => { const nm = prompt2('PATTERN NAME', q.name); if (nm) q.name = nm; } });
    x += w + 2;
  });
  if (tr.patterns.length < 12) button('patnew', x, y0, 18, '+', () => { tr.patterns.push(M.newPattern(String.fromCharCode(65 + tr.patterns.length), p ? p.len : 16)); tr.cur = tr.patterns.length - 1; }, { help: 'NEW PATTERN' });
  button('patdup', x0 + CW - 70, y0, 34, 'COPY', () => { const c = JSON.parse(JSON.stringify(p)); c.name = p.name.slice(0, 5) + '+'; tr.patterns.push(c); tr.cur = tr.patterns.length - 1; say('COPIED TO A NEW PATTERN'); }, { help: 'COPY THIS PATTERN TO A NEW ONE' });
  button('patclr', x0 + CW - 34, y0, 34, 'CLEAR', () => { p.notes = []; p.lane.vals.fill(-1); }, { help: 'CLEAR THIS PATTERN (UNDO BRINGS IT BACK)' });
  if (!p) return;
  // row 2: tools
  const y1 = y0 + 15;
  field('len', x0, y1, 76, 'STEPS', { get: () => p.len, set: v => { p.len = v; p.lane.vals.length = v; for (let i = 0; i < v; ++i) if (p.lane.vals[i] == null) p.lane.vals[i] = -1; }, min: 1, max: 64, def: 16, bw: 30, help: 'PATTERN LENGTH IN STEPS: ANY LENGTH, FOR POLYRHYTHMS' });
  pick('div', x0 + 82, y1, 76, 'STEP', M.DIVS, { get: () => tr.div, set: v => tr.div = v, bw: 44, def: 1, help: 'HOW LONG EACH STEP IS' });
  ['DRAW', 'ERASE'].forEach((t, i) => button('tool' + i, x0 + 164 + i * 36, y1, 34, t, () => { UI.pat.tool = i; }, { on: UI.pat.tool === i, help: i ? 'CLICK OR DRAG OVER NOTES TO REMOVE THEM' : 'CLICK TO ADD A NOTE; DRAG IT TO MOVE, DRAG ITS END TO LENGTHEN; DOUBLE-CLICK TO REMOVE' }));
  if (!drum) {
    pick('chord', x0 + 238, y1, 82, 'CHORD', M.CHORDS, { get: () => UI.pat.chord, set: v => UI.pat.chord = v, bw: 50, help: 'DRAW CHORDS BUILT FROM THE SCALE' });
    button('snap', x0 + 324, y1, 40, 'SCALE', () => { tr.snap = tr.snap ? 0 : 1; }, { on: !!tr.snap, help: 'KEEP NEW NOTES IN THE SCALE (HOLD SHIFT TO OVERRIDE)' });
    button('fitsc', x0 + 366, y1, 24, 'FIT', () => { p.notes.forEach(n => n.n = M.snapToScale(n.n, song())); say('MOVED EVERY NOTE INTO ' + M.NOTE_NAMES[song().key] + ' ' + song().scale); }, { help: 'MOVE EVERY NOTE INTO THE SCALE' });
    button('tdn', x0 + 392, y1, 14, '-', () => { p.notes.forEach(n => n.n--); }, { help: 'TRANSPOSE DOWN A SEMITONE' });
    button('tup', x0 + 408, y1, 14, '+', () => { p.notes.forEach(n => n.n++); }, { help: 'TRANSPOSE UP A SEMITONE' });
  }
  field('groove', x0 + 428, y1, 78, 'PUSH', { get: () => tr.groove, set: v => tr.groove = v, min: -50, max: 50, def: 0, bw: 34, fmt: v => (v > 0 ? '+' : '') + v, help: 'MOVE THIS TRACK AHEAD OF (-) OR BEHIND (+) THE BEAT' });
  field('human', x0 + 510, y1, 76, 'LOOSE', { get: () => tr.human, set: v => tr.human = v, min: 0, max: 100, def: 0, bw: 32, fmt: pct, help: 'HUMANISE: RANDOM TIMING AND VELOCITY' });
  // the grid
  const gy = y0 + 31, gh = 190, labW = drum ? 62 : 30, gx = x0 + labW, gw = CW - labW, sw = gw / p.len;
  fill(x0, gy, CW, gh, C.WHITE); rect(x0 - 1, gy - 1, CW + 2, gh + 2, C.DARK);
  const rows = drum ? 8 : 24, rh = gh / rows;
  const top = UI.pat.scrollNote + rows - 1; // highest note shown
  const rowOf = n => drum ? n : top - n, noteOfRow = r => drum ? r : top - r;
  for (let r = 0; r < rows; ++r) {
    const n = noteOfRow(r), y = gy + r * rh;
    if (!drum) { const inS = M.inScale(n, song()), root = ((n - song().key) % 12 + 12) % 12 === 0; if (!inS) fill(gx, y, gw, rh, C.LIGHT); if (root) fill(gx, y, gw, rh, dither(tcol(UI.track), C.WHITE)); fill(gx, y + rh - 1, gw, 1, n % 12 === 0 ? C.SILVER : '#eeeeee'); }
    else fill(gx, y + rh - 1, gw, 1, C.LIGHT);
    // labels
    const lh = isHover('lab' + r);
    fill(x0, y, labW - 1, rh, drum ? (lh ? C.WHITE : r % 2 ? '#e6e6e6' : C.LIGHT) : [1, 3, 6, 8, 10].includes(n % 12) ? C.DARK : C.WHITE);
    const lab = drum ? (tr.kit[r] ? tr.kit[r].name : '') : (n % 12 === 0 || rh > 9 ? M.noteName(n) : '');
    if (lab && (drum || rh >= 7)) text(x0 + 3, y + Math.max(0, (rh - 7) / 2), fit(lab, labW - 6), drum ? C.BLACK : [1, 3, 6, 8, 10].includes(n % 12) ? C.WHITE : C.BLACK);
    hit(x0, y, labW - 1, rh, { id: 'lab' + r, cursor: 'finger', help: drum ? 'PLAY ' + lab + '. DOUBLE-CLICK TO EDIT ITS SOUND' : 'PLAY ' + M.noteName(n), down: () => { M.liveNoteOn(UI.track, n, 100); if (drum) UI.kitVoice = r; }, up: () => M.liveNoteOff(UI.track, n), dbl: drum ? () => { UI.kitVoice = r; UI.view = 2; } : null,
      wheel: d => { if (!drum) UI.pat.scrollNote = clamp(UI.pat.scrollNote + d * 2, 12, 100); } });
  }
  for (let s = 0; s <= p.len; ++s) fill(gx + s * sw, gy, 1, gh, s % 16 === 0 ? C.DARK : s % 4 === 0 ? C.SILVER : '#e4e4e4');
  if (M.transport.playing && tr.playStep != null) fill(gx + tr.playStep * sw + 1, gy, Math.max(1, sw - 1), gh, dither(C.GREEN, 'rgba(0,0,0,0)'));
  // notes
  const sel = UI.pat.sel;
  p.notes.forEach(nt => {
    const r = rowOf(nt.n); if (r < 0 || r >= rows) return;
    const x = gx + nt.s * sw + 1, y = gy + r * rh + 1, w = Math.max(3, nt.l * sw - 2), h = rh - 2;
    const col = tcol(UI.track);
    fill(x, y, w, h, nt.v > 90 ? col : nt.v > 55 ? dither(col, C.WHITE) : dither(col, C.LIGHT));
    rect(x, y, w, h, sel === nt ? C.BLACK : C.DARK);
    if (nt.p < 100) for (let k = 0; k < w; k += 3) fill(x + k, y, 1, 1, C.WHITE);
    if (nt.r > 1) for (let k = 1; k < nt.r; ++k) fill(x + w * k / nt.r, y + 1, 1, h - 2, C.BLACK);
    if (nt.c && h >= 7) text(x + 2, y + (h - 7) / 2, ['', '2', '3', '4', 'F', '!F'][nt.c], C.BLACK);
  });
  // interaction
  const at = (mx, my) => ({ s: clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), r: clamp(Math.floor((my - gy) / rh), 0, rows - 1) });
  const noteAt = (mx, my) => { const { r } = at(mx, my), n = noteOfRow(r), s = (mx - gx) / sw; return p.notes.find(nt => nt.n === n && s >= nt.s && s < nt.s + nt.l); };
  hit(gx, gy, gw, gh, { id: 'grid', cursor: UI.pat.tool ? 'cross' : 'pencil',
    help: UI.pat.tool ? 'ERASE: CLICK OR DRAG OVER NOTES' : (drum ? 'CLICK A STEP TO ADD A HIT. DRAG UP AND DOWN ON A HIT FOR VELOCITY' : 'CLICK TO ADD. DRAG TO MOVE. DRAG THE END TO LENGTHEN. DOUBLE-CLICK TO REMOVE. SCROLL FOR PITCH'),
    down: (mx, my) => {
      const ex = noteAt(mx, my);
      if (UI.pat.tool === 1) { if (ex) p.notes.splice(p.notes.indexOf(ex), 1); drag.erase = true; return; }
      if (ex) {
        UI.pat.sel = ex; const endX = gx + (ex.s + ex.l) * sw; drag.mode = mx > endX - Math.min(6, sw / 3) && !drum ? 'len' : 'move'; drag.note = ex; drag.s0 = ex.s; drag.n0 = ex.n; drag.v0 = ex.v;
        drag.h.cursorDrag = drag.mode === 'len' ? 'ew' : 'hand';
        M.noteOn(UI.track, ex.n, ex.v); setTimeout(() => M.noteOff(UI.track, ex.n), 160); return;
      }
      const { s, r } = at(mx, my); let n = noteOfRow(r);
      if (!drum && tr.snap && !mouse.shift) n = M.snapToScale(n, song());
      const notes = drum ? [n] : M.chordOf(n, song(), M.CHORDS[UI.pat.chord]);
      const made = notes.map(nn => { const nt = { s, n: nn, l: 1, v: 100, p: 100, c: 0, r: 1, o: 0 }; p.notes.push(nt); return nt; });
      UI.pat.sel = made[0]; drag.mode = drum ? 'vel' : 'paint'; drag.made = made; drag.s0 = s; drag.note = made[0]; drag.v0 = 100;
      notes.forEach(nn => M.noteOn(UI.track, nn, 100)); setTimeout(() => notes.forEach(nn => M.noteOff(UI.track, nn)), 180);
    },
    move: (mx, my) => {
      if (drag.erase) { const ex = noteAt(mx, my); if (ex) p.notes.splice(p.notes.indexOf(ex), 1); return; }
      const { s, r } = at(mx, my);
      if (drag.mode === 'paint') drag.made.forEach(nt => { nt.l = Math.max(1, s - drag.s0 + 1); });
      else if (drag.mode === 'len') drag.note.l = Math.max(1, s - drag.note.s + 1);
      else if (drag.mode === 'vel' || (drag.mode === 'move' && drum && Math.abs(my - drag.y0) > Math.abs(mx - drag.x0) + 4)) { drag.mode = 'vel'; drag.note.v = clamp(Math.round(drag.v0 - (my - drag.y0) * 1.5), 1, 127); }
      else if (drag.mode === 'move') { drag.note.s = clamp(drag.s0 + Math.round((mx - drag.x0) / sw), 0, p.len - drag.note.l); if (!drum) { let nn = clamp(drag.n0 - Math.round((my - drag.y0) / rh), 0, 127); if (tr.snap && !mouse.shift) nn = M.snapToScale(nn, song()); drag.note.n = nn; } }
    },
    dbl: (mx, my) => { const ex = noteAt(mx, my); if (ex) { p.notes.splice(p.notes.indexOf(ex), 1); UI.pat.sel = null; } },
    wheel: d => { if (!drum) UI.pat.scrollNote = clamp(UI.pat.scrollNote + d * 2, 12, 100); } });
  if (!drum) { button('scrup', x0 + CW - 12, gy + 1, 11, '+', () => { UI.pat.scrollNote = clamp(UI.pat.scrollNote + 6, 12, 100); }, { help: 'SHOW HIGHER NOTES' }); button('scrdn', x0 + CW - 12, gy + gh - 12, 11, '-', () => { UI.pat.scrollNote = clamp(UI.pat.scrollNote - 6, 12, 100); }, { help: 'SHOW LOWER NOTES' }); }
  // lower area: velocity, chance or lane; and the selected note
  const ly = gy + gh + 4, lh = 50;
  const LOW = ['VELOCITY', 'CHANCE', 'LANE'];
  LOW.forEach((t, i) => button('low' + i, x0, ly + i * 17, labW - 2 > 50 ? 58 : 58, t, () => { UI.pat.lower = i; }, { on: UI.pat.lower === i, help: ['HOW HARD EACH STEP PLAYS', 'THE CHANCE EACH STEP PLAYS', 'AUTOMATION: ONE CONTROL, STEP BY STEP'][i] }));
  const bx = gx, bw = gw - 140, bsw = bw / p.len;
  fill(bx, ly, bw, lh, C.WHITE); rect(bx - 1, ly - 1, bw + 2, lh + 2, C.DARK);
  for (let s = 0; s < p.len; ++s) fill(bx + s * bsw, ly, 1, lh, s % 4 ? '#eeeeee' : C.LIGHT);
  const stepNotes = s => p.notes.filter(n => n.s === s && (!drum || n.n === UI.kitVoice || !p.notes.some(m => m.s === s && m.n === UI.kitVoice)));
  if (UI.pat.lower < 2) {
    for (let s = 0; s < p.len; ++s) { const ns = stepNotes(s); if (!ns.length) continue; const v = UI.pat.lower ? Math.max(...ns.map(n => n.p)) / 100 : Math.max(...ns.map(n => n.v)) / 127; fill(bx + s * bsw + 1, ly + lh - v * (lh - 2) - 1, Math.max(1, bsw - 2), v * (lh - 2), tcol(UI.track)); rect(bx + s * bsw + 1, ly + lh - v * (lh - 2) - 1, Math.max(2, bsw - 2), Math.max(2, v * (lh - 2)), C.DARK); }
    const paint = (mx, my) => { const s = clamp(Math.floor((mx - bx) / bsw), 0, p.len - 1), v = clamp((ly + lh - my) / lh, 0, 1); stepNotes(s).forEach(n => { if (UI.pat.lower) n.p = Math.round(v * 100); else n.v = Math.max(1, Math.round(v * 127)); }); };
    hit(bx, ly, bw, lh, { id: 'velbars', cursor: 'pencil', help: UI.pat.lower ? 'DRAW THE CHANCE EACH STEP PLAYS' : 'DRAW HOW HARD EACH STEP PLAYS' + (drum ? ' (FOR THE SELECTED DRUM)' : ''), down: paint, move: paint });
  } else {
    pick('lanedst', bx + bw - 104, ly - 14, 104, '', M.LANE_DSTS, { get: () => p.lane.dst, set: v => p.lane.dst = v, bw: 104, help: 'WHAT THE LANE CONTROLS' });
    if (p.lane.dst) for (let s = 0; s < p.len; ++s) { const v = p.lane.vals[s]; if (v == null || v < 0) continue; const hh = v / 127 * (lh - 2); fill(bx + s * bsw + 1, ly + lh - 1 - hh, Math.max(1, bsw - 2), Math.max(1, hh), C.NAVY); }
    else ctext(bx, ly + lh / 2 - 3, bw, 'CHOOSE WHAT THE LANE CONTROLS, ABOVE RIGHT', C.GREY);
    const paint = (mx, my) => { if (!p.lane.dst) return; const s = clamp(Math.floor((mx - bx) / bsw), 0, p.len - 1); p.lane.vals[s] = mouse.shift ? -1 : clamp(Math.round((ly + lh - my) / lh * 127), 0, 127); };
    hit(bx, ly, bw, lh, { id: 'lanebars', cursor: 'pencil', help: 'DRAW THE LANE. SHIFT-DRAG CLEARS STEPS. WHILE RECORDING, MOVING THE CONTROL WRITES IT', down: paint, move: paint });
  }
  // the selected note
  const nx = bx + bw + 6, nw = CW - (nx - x0);
  panel(nx, ly - 2, nw, lh + 26 > 70 ? 70 : lh + 26, sel && p.notes.includes(sel) ? 'NOTE ' + (drum ? (tr.kit[sel.n] || {}).name || '' : M.noteName(sel.n)) : 'NO NOTE CHOSEN');
  if (sel && p.notes.includes(sel)) {
    const cy = ly + 13;
    field('nv', nx + 4, cy, nw - 8, 'VEL', { get: () => sel.v, set: v => sel.v = v, min: 1, max: 127, def: 100, bw: 36 });
    field('np', nx + 4, cy + 12, nw - 8, 'CHANCE', { get: () => sel.p, set: v => sel.p = v, min: 0, max: 100, def: 100, bw: 36, fmt: pct, help: 'THE CHANCE THIS NOTE PLAYS' });
    pick('nc', nx + 4, cy + 24, nw - 8, 'WHEN', M.CONDS, { get: () => sel.c, set: v => sel.c = v, bw: 56, def: 0, help: 'PLAY ALWAYS, EVERY 2ND/3RD/4TH TIME, ONLY IN FILLS OR NOT IN FILLS' });
    field('nr', nx + 4, cy + 36, (nw - 8) / 2 - 2, 'X', { get: () => sel.r, set: v => sel.r = v, min: 1, max: 4, def: 1, bw: 20, help: 'RATCHET: REPEAT THE NOTE 1 TO 4 TIMES IN ITS STEP' });
    field('no', nx + 4 + (nw - 8) / 2 + 2, cy + 36, (nw - 8) / 2 - 2, 'NUDGE', { get: () => sel.o, set: v => sel.o = v, min: -50, max: 50, def: 0, bw: 28, fmt: v => (v > 0 ? '+' : '') + v, help: 'MOVE THE NOTE OFF THE GRID, IN % OF A STEP' });
  } else text(nx + 6, ly + 18, 'CLICK A NOTE', C.GREY);
}
function prompt2(label, cur) { // a typed name; the keyboard is optional everywhere else
  try { const v = window.prompt(label, cur); return v ? v.toUpperCase().slice(0, 10) : null; } catch (e) { return null; }
}

// ======================================================================= SONG
function viewSong() {
  const s = song(), x0 = CX, tr = curTrack(), bars = [16, 32, 64][UI.song.zoom], bw = (CW - 2) / bars;
  // pattern bank: drag these onto the tracks
  text(x0, CY + 3, 'DRAG A PATTERN ONTO ' + fit(tr.name, 60) + ':', C.GREY);
  let x = x0 + tw('DRAG A PATTERN ONTO ' + fit(tr.name, 60) + ':') + 6;
  tr.patterns.forEach((q, i) => {
    const w = Math.min(60, tw(q.name) + 12), hv = isHover('bank' + i);
    fill(x, CY, w, 12, tcol(UI.track)); rect(x, CY, w, 12, hv ? C.BLACK : C.DARK); ctext(x, CY + 3, w, q.name, tink(UI.track));
    hit(x, CY, w, 12, { id: 'bank' + i, cursor: 'hand', cursorDrag: 'hand', help: `DRAG ${q.name} ONTO THE SONG`, down: () => { drag.carry = { t: UI.track, p: i }; },
      up: (mx, my) => { const row = Math.floor((my - 56) / 34), bar = Math.floor((mx - x0) / bw); if (row >= 0 && row < 8 && my < 328 && mx >= x0) { const q2 = s.tracks[row].patterns[row === UI.track ? i : Math.min(i, s.tracks[row].patterns.length - 1)]; s.clips = s.clips.filter(c => !(c.t === row && c.bar === bar)); s.clips.push({ t: row, bar: clamp(bar, 0, bars - 1), p: row === UI.track ? i : 0, len: Math.max(1, Math.ceil(q2.len * [2, 1, 0.5, 4 / 3, 2 / 3][s.tracks[row].div] / 16)) }); say('PLACED ' + q.name); } } });
    x += w + 3;
  });
  button('zoom', x0 + CW - 82, CY, 40, bars + ' BARS', () => { UI.song.zoom = (UI.song.zoom + 1) % 3; }, { help: 'SHOW MORE OR FEWER BARS' });
  button('songclr', x0 + CW - 40, CY, 40, 'CLEAR', () => { s.clips = []; }, { help: 'CLEAR THE ARRANGEMENT (UNDO BRINGS IT BACK)' });
  // ruler with the loop
  const ry = 44; fill(x0, ry, CW, 11, C.LIGHT);
  const lx0 = x0 + 1 + s.loop[0] * bw, lx1 = x0 + 1 + s.loop[1] * bw;
  fill(lx0, ry + 1, lx1 - lx0, 9, C.NAVY);
  for (let b = 0; b < bars; ++b) { fill(x0 + 1 + b * bw, ry + 7, 1, 4, C.GREY); if (b % (bars > 32 ? 8 : 4) === 0) text(x0 + 3 + b * bw, ry + 2, b + 1, b >= s.loop[0] && b < s.loop[1] ? C.WHITE : C.BLACK); }
  hit(x0, ry, CW, 11, { id: 'ruler', cursor: 'ew', help: 'THE LOOP: DRAG ITS ENDS, OR DRAG ACROSS THE RULER FOR A NEW ONE',
    down: mx => { const b = Math.round((mx - x0) / bw); drag.end = Math.abs(b - s.loop[0]) < Math.abs(b - s.loop[1]) ? 0 : 1; },
    move: mx => { const b = clamp(Math.round((mx - x0) / bw), 0, bars); s.loop[drag.end] = b; if (s.loop[0] >= s.loop[1]) s.loop[drag.end ? 1 : 0] = s.loop[drag.end ? 0 : 1] + (drag.end ? 1 : -1); s.loop[0] = clamp(s.loop[0], 0, bars - 1); s.loop[1] = clamp(s.loop[1], 1, bars); } });
  // rows
  for (let t = 0; t < 8; ++t) {
    const y = 56 + t * 34; fill(x0, y, CW, 33, t % 2 ? '#f2f2f2' : C.WHITE);
    for (let b = 0; b <= bars; ++b) fill(x0 + 1 + b * bw, y, 1, 33, b % 4 === 0 ? C.LIGHT : '#ececec');
    hit(x0, y, CW, 33, { id: 'row' + t, cursor: 'arrow', help: 'DRAG PATTERNS HERE FROM THE BANK ABOVE. DOUBLE-CLICK A BAR TO PLACE ' + fit(s.tracks[t].patterns[s.tracks[t].cur].name, 40),
      dbl: mx => { const b = Math.floor((mx - x0) / bw); const p = s.tracks[t].cur, q = s.tracks[t].patterns[p]; s.clips = s.clips.filter(c => !(c.t === t && b >= c.bar && b < c.bar + c.len)); s.clips.push({ t, bar: b, p, len: Math.max(1, Math.ceil(q.len * [2, 1, 0.5, 4 / 3, 2 / 3][s.tracks[t].div] / 16)) }); } });
  }
  s.clips.forEach((c, ci) => {
    const tr2 = s.tracks[c.t], q = tr2.patterns[c.p]; if (!q || c.bar >= bars) return;
    const x = x0 + 2 + c.bar * bw, y = 57 + c.t * 34, w = Math.max(3, c.len * bw - 2), h = 31, hv = isHover('clip' + ci);
    fill(x, y, w, h, tcol(c.t)); rect(x, y, w, h, hv ? C.BLACK : C.DARK);
    if (w > 20) text(x + 3, y + 3, fit(q.name, w - 6), tink(c.t));
    // tiny notes
    const per = c.len * 16 / ([2, 1, 0.5, 4 / 3, 2 / 3][tr2.div] * q.len);
    if (q.notes.length) { const ns = q.notes.map(n => n.n), lo = Math.min(...ns), hi = Math.max(...ns); for (let r = 0; r < per && r < 8; ++r) q.notes.forEach(n => { const nx = x + 1 + (r * q.len + n.s) / (q.len * per) * (w - 2), ny = y + h - 3 - (hi > lo ? (n.n - lo) / (hi - lo) : 0.5) * (h - 14); fill(nx, ny, Math.max(1, n.l / (q.len * per) * (w - 2)), 2, tink(c.t)); }); }
    if (M.transport.playing && M.transport.mode === 'SONG') { const pb = s.loop[0] + M.transport.posSteps / 16; if (pb >= c.bar && pb < c.bar + c.len) rect(x - 1, y - 1, w + 2, h + 2, C.BLACK); }
    hit(x, y, w, h, { id: 'clip' + ci, cursor: 'hand', help: `${tr2.name}: ${q.name}. DRAG TO MOVE, DRAG THE END TO LENGTHEN, DOUBLE-CLICK TO REMOVE`,
      down: mx => { drag.mode = mx > x + w - 5 ? 'len' : 'move'; drag.h.cursorDrag = drag.mode === 'len' ? 'ew' : 'hand'; drag.b0 = c.bar; drag.l0 = c.len; UI.track = c.t; s.tracks[c.t].cur = c.p; },
      move: mx => { const db2 = Math.round((mx - drag.x0) / bw); if (drag.mode === 'len') c.len = Math.max(1, drag.l0 + db2); else c.bar = clamp(drag.b0 + db2, 0, bars - 1); },
      dbl: () => { s.clips.splice(s.clips.indexOf(c), 1); } });
  });
  if (M.transport.playing && M.transport.mode === 'SONG') { const px = x0 + 1 + (s.loop[0] + M.transport.posSteps / 16) * bw; fill(px, 44, 1, 288, C.RED); }
  if (drag && drag.carry) { const w = 40; fill(mouse.x - 6, mouse.y - 6, w, 12, tcol(drag.carry.t)); rect(mouse.x - 6, mouse.y - 6, w, 12, C.BLACK); }
}

// ======================================================================= SOUND
const OPN = ['A', 'B', 'C', 'D'];
function algoIcon(x, y, a, sel) {
  const A = M.ALGOS[a], pos = [];
  // place operators: carriers on the bottom row, modulators above
  const level = k => { let d = 0, cur = [k]; for (let guard = 0; guard < 4; ++guard) { const ups = cur.flatMap(c => A.mods.map((m, i) => m.includes(c) ? i : -1).filter(i => i >= 0)); if (!ups.length) break; d++; cur = ups; } return d; };
  const depth = k => { let d = 0; let cur = k; for (let guard = 0; guard < 4; ++guard) { const down = A.mods.findIndex(m => m.includes(cur)); if (down < 0) break; d++; cur = down; } return d; };
  const cols = {}; for (let k = 0; k < 4; ++k) { const d = depth(k); cols[d] = (cols[d] || 0) + 1; pos[k] = { d, i: cols[d] - 1 }; }
  for (let k = 0; k < 4; ++k) { const p = pos[k], n = cols[p.d]; p.x = x + 4 + (p.i + 0.5) * (54 / n) - 4; p.y = y + 20 - p.d * 7; }
  for (let k = 0; k < 4; ++k) for (const m of A.mods[k]) line(pos[m].x + 4, pos[m].y + 5, pos[k].x + 4, pos[k].y, sel ? C.WHITE : C.DARK);
  for (let k = 0; k < 4; ++k) { const out = A.out.includes(k); fill(pos[k].x, pos[k].y, 9, 6, out ? (sel ? C.YELLOW : C.NAVY) : sel ? C.WHITE : C.SILVER); rect(pos[k].x, pos[k].y, 9, 6, C.BLACK); }
  level; // (kept for clarity of intent: carriers at the bottom)
}
function viewSound() {
  const tr = curTrack(), P = curPatch(), x0 = CX;
  let y = CY;
  if (tr.mode === 3) {
    tr.kit.forEach((k, i) => button('kv' + i, x0 + i * 73, y, 71, (i + 1) + ' ' + k.name, () => { UI.kitVoice = i; M.noteOn(UI.track, i, 100); }, { on: UI.kitVoice === i, col: tcol(UI.track), ink: tink(UI.track), help: 'EDIT AND PLAY ' + k.name, dbl: () => { const nm = prompt2('DRUM NAME', k.name); if (nm) k.name = nm; } }));
    y += 15;
  } else { text(x0, y + 3, tr.name + ' · ' + P.name, C.BLACK); button('pname', x0 + tw(tr.name + ' · ' + P.name) + 6, y, 42, 'RENAME', () => { const nm = prompt2('SOUND NAME', P.name); if (nm) P.name = nm; }); y += 15; }
  // algorithms
  M.ALGOS.forEach((a, i) => {
    const x = x0 + i * 73, on = P.algo === i, hv = isHover('algo' + i);
    fill(x, y, 71, 28, on ? C.NAVY : hv ? C.WHITE : C.LIGHT); rect(x, y, 71, 28, hv || on ? C.BLACK : C.SILVER);
    algoIcon(x + 6, y + 1, i, on);
    hit(x, y, 71, 28, { id: 'algo' + i, cursor: 'finger', help: 'ALGORITHM ' + (i + 1) + ': ' + a.name + '. BLUE BOXES ARE HEARD; THE OTHERS MODULATE THE ONES BELOW THEM', down: () => { P.algo = i; } });
  });
  y += 32;
  // four operators
  const A = M.ALGOS[P.algo], ow = (CW - 9) / 4, oh = 182;
  P.ops.forEach((o, k) => {
    const x = x0 + k * (ow + 3), car = A.out.includes(k), role = o.type === 'OFF' ? 'OFF' : car ? 'HEARD' : 'MODULATES ' + OPN[A.mods.findIndex(m => m.includes(k))];
    panel(x, y, ow, oh, OPN[k] + ' · ' + role, o.type === 'OFF' ? C.LIGHT : car ? tcol(UI.track) : C.SILVER, car && o.type !== 'OFF' ? tink(UI.track) : C.BLACK);
    const cx = x + 5, cw = ow - 10; let cy = y + 16;
    const id = 'op' + k + '_';
    pick(id + 'type', cx, cy, cw, 'TYPE', M.OPTYPES, { get: () => M.OPTYPES.indexOf(o.type), set: v => { o.type = M.OPTYPES[v]; if (o.type === 'VOICE' && !tr.lyric) tr.lyric = 'la la la'; }, bw: 62, help: 'OSC: WAVES, NOISE AND WAVETABLES. SAMPLE: FROM SAMPLE MEMORY. VOICE: SINGS THE LYRIC' }); cy += 13;
    if (o.type === 'OFF') { text(cx, cy + 4, 'NOT IN USE', C.GREY); return; }
    if (o.type === 'OSC') pick(id + 'wave', cx, cy, cw, 'WAVE', M.WAVES, { get: () => o.wave, set: v => o.wave = v, bw: 76, menuW: 90, def: 0, help: 'THE SHAPE. TABLES MORPH WITH POSITION, FROM AN ENVELOPE OR LFO' });
    else if (o.type === 'SAMPLE') { const sm = M.samples[o.sample]; button(id + 'smp', cx, cy, cw, sm ? sm.name : 'CHOOSE', () => { UI.view = 4; UI.op = k; UI.sample.sel = o.sample; UI.sample.cat = Math.max(0, M.SAMPLE_CATS.indexOf(sm ? sm.cat : 'DRUM')); }, { help: 'CHOOSE THE SAMPLE ON THE SAMPLE SCREEN' }); }
    else { button(id + 'lyr', cx, cy, cw, 'SINGS: ' + (tr.lyric || '').split(' ')[0], () => { UI.view = 5; }, { help: 'EDIT THE LYRIC ON THE SPEECH SCREEN' }); }
    cy += 13;
    if (o.fixed) field(id + 'hz', cx, cy, cw, 'FIXED', { get: () => o.hz, set: v => o.hz = v, min: 10, max: 8000, def: 440, bw: 52, fmt: v => v + ' HZ', help: 'A FIXED PITCH, WHATEVER KEY YOU PLAY' });
    else field(id + 'ratio', cx, cy, cw, 'RATIO', { get: () => o.ratio, set: v => o.ratio = v, min: 0, max: M.RATIOS.length - 1, def: 3, bw: 52, fmt: v => 'X' + M.RATIOS[v], help: 'PITCH AS A MULTIPLE OF THE NOTE' });
    button(id + 'fx', cx + cw - 52 - 18, cy, 16, o.fixed ? 'F' : 'K', () => { o.fixed = o.fixed ? 0 : 1; }, { on: !!o.fixed, help: o.fixed ? 'FIXED PITCH: CLICK TO FOLLOW THE KEYS' : 'FOLLOWS THE KEYS: CLICK FOR A FIXED PITCH' });
    cy += 13;
    slider(id + 'lvl', cx, cy, cw, 'LEVEL', { get: () => o.level, set: v => o.level = v, min: 0, max: 100, def: 100, lw: 34, vw: 22, col: car ? tcol(UI.track) : C.GREY, help: car ? 'HOW LOUD IT IS' : 'HOW MUCH IT MODULATES: THE BRIGHTNESS' }); cy += 13;
    field(id + 'fine', cx, cy, cw, 'TUNE', { get: () => o.fine, set: v => o.fine = v, min: -1200, max: 1200, def: 0, bw: 52, step: 1, fmt: v => (v > 0 ? '+' : '') + v + ' CT', help: 'FINE TUNING IN CENTS' }); cy += 13;
    if (o.type !== 'VOICE') { field(id + 'uni', cx, cy, cw / 2 - 2, 'UNI', { get: () => o.unison, set: v => o.unison = v, min: 1, max: 8, def: 1, bw: 20, help: 'UNISON: UP TO 8 DETUNED COPIES, SPREAD IN STEREO. USES THE POOL' });
      field(id + 'det', cx + cw / 2 + 2, cy, cw / 2 - 2, 'SPRD', { get: () => o.detune, set: v => o.detune = v, min: 0, max: 100, def: 12, bw: 26, help: 'DETUNE BETWEEN THE UNISON COPIES, IN CENTS' }); }
    else { field(id + 'uni', cx, cy, cw / 2 - 2, 'CHOIR', { get: () => o.unison, set: v => o.unison = v, min: 1, max: 8, def: 1, bw: 20, help: 'HOW MANY SINGERS' }); field(id + 'det', cx + cw / 2 + 2, cy, cw / 2 - 2, 'SPRD', { get: () => o.detune, set: v => o.detune = v, min: 0, max: 100, def: 12, bw: 26 }); }
    cy += 13;
    field(id + 'pan', cx, cy, cw, 'PAN', { get: () => o.pan, set: v => o.pan = v, min: -64, max: 64, def: 0, bw: 52, fmt: panFmt, help: 'WHERE THIS OPERATOR SITS IN STEREO' }); cy += 13;
    if (o.type === 'OSC') {
      field(id + 'bend', cx, cy, cw / 2 - 2, 'BEND', { get: () => o.bend, set: v => o.bend = v, min: 0, max: 127, def: 0, bw: 24, help: 'BENDS THE WAVE (PHASE DISTORTION): FROM SMOOTH TO SHARP' });
      if (M.isTable(o.wave)) field(id + 'pos', cx + cw / 2 + 2, cy, cw / 2 - 2, 'POS', { get: () => o.pos, set: v => o.pos = v, min: 0, max: 127, def: 0, bw: 24, help: 'WHERE IN THE WAVETABLE. SWEEP IT WITH THE MOD MATRIX: MOD ENV OR LFO TO TABLE POS' });
      else if (o.wave === 3 || o.wave === 5) field(id + 'pw', cx + cw / 2 + 2, cy, cw / 2 - 2, 'WIDTH', { get: () => o.pw, set: v => o.pw = v, min: 2, max: 98, def: 50, bw: 24, help: 'PULSE WIDTH' });
      else field(id + 'fb', cx + cw / 2 + 2, cy, cw / 2 - 2, 'FEED', { get: () => o.fb, set: v => o.fb = v, min: 0, max: 100, def: 0, bw: 24, help: 'FEEDBACK: THE OPERATOR MODULATES ITSELF, TOWARDS A SAW, THEN NOISE' });
    } else if (o.type === 'SAMPLE') {
      pick(id + 'rr', cx, cy, cw / 2 + 12, '', M.RRMODES, { get: () => o.rrMode, set: v => o.rrMode = v, bw: cw / 2 + 12, menuW: 90, help: 'ROUND ROBIN: CYCLE THE RECORDED TAKES; VARY: A LITTLE DIFFERENT EVERY HIT' });
      const sm = M.samples[o.sample];
      if (sm && sm.slices) field(id + 'slice', cx + cw / 2 + 14, cy, cw / 2 - 14, 'SL', { get: () => o.slice, set: v => o.slice = v, min: -1, max: sm.slices.length - 1, def: -1, bw: 22, fmt: v => v < 0 ? 'ALL' : v + 1, help: 'PLAY ONE SLICE OF THE CHOPPED SAMPLE' });
      else field(id + 'start', cx + cw / 2 + 14, cy, cw / 2 - 14, 'ST', { get: () => o.start, set: v => o.start = v, min: 0, max: 100, def: 0, bw: 22, help: 'START POINT, % OF THE SAMPLE' });
    } else {
      field(id + 'vow', cx, cy, cw / 2 - 2, 'VOWEL', { get: () => o.vowel, set: v => o.vowel = v, min: -64, max: 64, def: 0, bw: 22, help: 'MORPH TOWARDS EE (-) OR OO (+). THE MOD MATRIX CAN SWEEP IT' });
      field(id + 'br', cx + cw / 2 + 2, cy, cw / 2 - 2, 'BRTH', { get: () => o.breath, set: v => o.breath = v, min: 0, max: 100, def: 0, bw: 24, help: 'BREATH: 100 IS A WHISPER' });
    }
    cy += 14;
    // envelope
    envGraph(id + 'env', cx, cy, cw, 24, o.env, car ? tcol(UI.track) : C.GREY);
    cy += 26;
    envFields(id, cx, cy, cw, o.env);
  });
  // bottom: tone, voice, character
  const by = y + oh + 4, bh = CY + CH - by;
  const fw = 196;
  panel(x0, by, fw, bh, 'TONE');
  pick('flt', x0 + 5, by + 16, 90, 'FILTER', M.FILTERS, { get: () => P.filter, set: v => P.filter = v, bw: 50, def: 1 });
  button('grit', x0 + 100, by + 16, 34, 'GRIT', () => { P.grit = P.grit ? 0 : 1; }, { on: !!P.grit, help: 'A COARSE, 12-BIT FILTER: STEPPY SWEEPS AND GRAINY RESONANCE' });
  field('drive', x0 + 138, by + 16, fw - 143, 'DRV', { get: () => P.drive, set: v => P.drive = v, min: 0, max: 127, def: 0, bw: 26, help: 'DRIVE INTO THE FILTER' });
  slider('cut', x0 + 5, by + 30, fw - 10, 'CUTOFF', { get: () => P.cut, set: v => { P.cut = v; M.recordLane(UI.track, v); }, min: 0, max: 127, def: 110, lw: 40, fmt: v => { const hz = 20 * 2 ** (v / 127 * 9.8); return hz >= 1000 ? (hz / 1000).toFixed(1) + 'K' : Math.round(hz) + ''; }, col: C.NAVY, help: 'CUTOFF. DOUBLE-CLICK TO RESET' });
  slider('res', x0 + 5, by + 43, fw - 10, 'RESO', { get: () => P.res, set: v => P.res = v, min: 0, max: 127, def: 10, lw: 40 });
  field('fenv', x0 + 5, by + 57, fw / 2 - 7, 'ENV', { get: () => P.fenv, set: v => P.fenv = v, min: -64, max: 64, def: 0, bw: 26, help: 'MOD ENVELOPE TO CUTOFF' });
  field('fkey', x0 + fw / 2 + 2, by + 57, fw / 2 - 7, 'KEY', { get: () => P.keytrack, set: v => P.keytrack = v, min: 0, max: 100, def: 30, bw: 26, fmt: pct, help: 'CUTOFF FOLLOWS THE KEYS' });
  const vx = x0 + fw + 4, vw = 196;
  panel(vx, by, vw, bh, 'VOICE');
  slider('vlev', vx + 5, by + 16, vw - 10, 'LEVEL', { get: () => P.level, set: v => P.level = v, min: 0, max: 100, def: 90, lw: 40, fmt: db, col: tcol(UI.track) });
  field('glide', vx + 5, by + 30, vw / 2 - 7, 'GLIDE', { get: () => P.glide, set: v => P.glide = v, min: 0, max: 1000, def: 0, step: 5, bw: 36, fmt: msFmt, help: 'SLIDE BETWEEN NOTES (MONO AND LEGATO TRACKS)' });
  pick('tmode', vx + vw / 2 + 2, by + 30, vw / 2 - 7, '', M.TMODES, { get: () => tr.mode, set: v => setMode(tr, v), bw: vw / 2 - 7, help: 'POLY, MONO, LEGATO, OR DRUMS: EIGHT SOUNDS, ONE PER ROW' });
  pick('panm', vx + 5, by + 44, vw / 2 - 7, '', M.PANMODES, { get: () => P.panMode, set: v => P.panMode = v, bw: vw / 2 - 7, help: 'STEREO PER NOTE: CENTRE, ALTERNATE LEFT AND RIGHT, RANDOM, OR BY KEY' });
  field('width', vx + vw / 2 + 2, by + 44, vw / 2 - 7, 'WIDE', { get: () => P.width, set: v => P.width = v, min: 0, max: 100, def: 30, bw: 30, fmt: pct, help: 'STEREO WIDTH OF UNISON AND PAN MOVES' });
  field('midich', vx + 5, by + 57, vw / 2 - 7, 'MIDI', { get: () => tr.midiCh, set: v => tr.midiCh = v, min: 1, max: 16, def: UI.track + 1, bw: 24, help: 'THE MIDI CHANNEL THIS TRACK LISTENS TO IN YOUR DAW' });
  button('say', vx + vw / 2 + 2, by + 57, vw / 2 - 7, 'NAME TRACK', () => { const nm = prompt2('TRACK NAME', tr.name); if (nm) tr.name = nm; });
  const ax = vx + vw + 4, aw = CW - (ax - x0);
  panel(ax, by, aw, bh, 'CHARACTER');
  slider('age', ax + 5, by + 16, aw - 10, 'AGE', { get: () => P.age, set: v => { P.age = v; M.recordLane(UI.track, v); }, min: 0, max: 127, def: 0, lw: 26, fmt: v => v < 10 ? 'NEW' : v < 50 ? 'USED' : v < 90 ? 'WORN' : 'FOUND', col: C.ORANGE, help: 'AGE: FROM FACTORY NEW TO FOUND IN A SKIP. BITS, RATE, LEAK, DRIFT AND GRIT IN ONE KNOB' });
  field('bits', ax + 5, by + 30, aw / 2 - 9, 'BITS', { get: () => P.bits, set: v => P.bits = v, min: 2, max: 12, def: 12, bw: 24, help: 'BIT DEPTH OF THE DAC: 12 IS CLEAN' });
  field('crush', ax + aw / 2 - 2, by + 30, aw / 2 - 3, 'RATE', { get: () => P.crush, set: v => P.crush = v, min: 0, max: 127, def: 0, bw: 36, fmt: v => v ? Math.round(SRATE() / (1 + Math.floor(v / 127 * 40)) / 1000) + 'K' : 'FULL', help: 'SAMPLE RATE OF THE DAC: LOWER IS GRITTIER' });
  // A/B
  const ab = UI.ab[UI.track + ':' + UI.kitVoice] || (UI.ab[UI.track + ':' + UI.kitVoice] = {});
  ['A', 'B'].forEach((k, i) => button('ab' + k, ax + 5 + i * 40, by + 45, 38, ab[k] ? 'SOUND ' + k : 'KEEP ' + k, () => {
    if (!ab[k] || mouse.shift) { ab[k] = JSON.stringify(P); say('KEPT THIS SOUND AS ' + k + '. CLICK ' + k + ' TO RETURN TO IT; SHIFT-CLICK TO KEEP AGAIN'); }
    else { const np = M.patch(JSON.parse(ab[k])); if (tr.mode === 3) tr.kit[UI.kitVoice] = np; else tr.patch = np; say('SOUND ' + k); }
  }, { on: !!ab[k], col: C.NAVY, help: 'SNAPSHOTS: KEEP A SOUND, TWEAK, AND COMPARE' }));
  const pu = M.pool[UI.track]; text(ax + 88, by + 47, 'POOL', C.GREY);
  fill(ax + 112, by + 47, aw - 118, 6, C.LIGHT); fill(ax + 112, by + 47, (aw - 118) * Math.min(1, pu / POOL), 6, pu > POOL * 0.9 ? C.RED : C.GREY);
  hit(ax + 88, by + 45, aw - 90, 10, { id: 'poolbar', help: `OSCILLATOR POOL: ${pu} OF ${POOL} PLAYING. WHEN IT'S FULL, THE QUIETEST VOICE STOPS` });
}
const SRATE = () => (M.sampleRate ? M.sampleRate() : 48000);
function setMode(tr, v) {
  if (v === 3 && !tr.kit) { tr.kit = Array.from({ length: 8 }, (_, i) => M.patch({ name: 'DRUM ' + (i + 1), ops: [M.op({ type: 'OSC', wave: i % 2 ? 6 : 0, fixed: 1, hz: 60 + i * 40, keytrack: 0, env: M.env(0, 200, 0, 100) })] })); }
  if (v !== 3 && !tr.patch) tr.patch = M.patch({ ops: [M.op({ type: 'OSC', wave: 2 })] });
  tr.mode = v;
}
function envGraph(id, x, y, w, h, e, col) {
  fill(x, y, w, h, C.WHITE); rect(x, y, w, h, C.SILVER);
  const T = t => Math.log2(1 + t / 4) / Math.log2(1 + 20000 / 4) * (w - 8) / 2.4;
  const ax = x + 2 + T(e.a), dx = ax + T(e.d), sy = y + h - 2 - e.s / 100 * (h - 4), hold = 10, rx = Math.min(x + w - 2, dx + hold + T(e.r));
  g.fillStyle = dither(col, C.WHITE); g.beginPath(); g.moveTo(x + 2, y + h - 2); g.lineTo(ax, y + 2); g.lineTo(dx, sy); g.lineTo(dx + hold, sy); g.lineTo(rx, y + h - 2); g.closePath(); g.fill();
  line(x + 2, y + h - 2, ax, y + 2, C.BLACK); line(ax, y + 2, dx, sy, C.BLACK); line(dx, sy, dx + hold, sy, C.BLACK); line(dx + hold, sy, rx, y + h - 2, C.BLACK);
  const inv = px => 4 * (2 ** (Math.max(0, px) / ((w - 8) / 2.4) * Math.log2(1 + 20000 / 4)) - 1);
  const handle = (hid, hx, hy, mv, label) => { const hv = isHover(hid) || isDrag(hid); fill(hx - 2, hy - 2, 5, 5, hv ? C.RED : C.BLACK); hit(hx - 4, hy - 4, 9, 9, { id: hid, cursor: 'hand', help: label, move: mv }); };
  handle(id + 'a', ax, y + 2, mx => { e.a = Math.round(clamp(inv(mx - x - 2), 0, 20000)); }, 'ATTACK: DRAG');
  handle(id + 'd', dx, sy, (mx, my) => { e.d = Math.round(clamp(inv(mx - ax), 1, 20000)); e.s = Math.round(clamp((y + h - 2 - my) / (h - 4) * 100, 0, 100)); }, 'DECAY AND SUSTAIN: DRAG');
  handle(id + 'r', rx, y + h - 2, mx => { e.r = Math.round(clamp(inv(mx - dx - hold), 1, 20000)); }, 'RELEASE: DRAG');
}
function envFields(id, x, y, w, e) { // two rows: attack and decay, sustain and release
  const q = (w - 4) / 2;
  [['A', 'a', 0, 20000, 2], ['D', 'd', 1, 20000, 400], ['S', 's', 0, 100, 80], ['R', 'r', 1, 20000, 300]].forEach(([l, k, mn, mx, df], i) =>
    field(id + 'e' + k, x + (i % 2) * (q + 4), y + Math.floor(i / 2) * 12, q, l, { get: () => e[k], set: v => e[k] = v, min: mn, max: mx, def: df, bw: q - 14, step: k === 's' ? 1 : e[k] > 2000 ? 100 : e[k] > 200 ? 10 : 1, fmt: k === 's' ? pct : v => v >= 1000 ? (+(v / 1000).toFixed(v >= 10000 ? 0 : 1)) + 'S' : v + '', help: { a: 'ATTACK', d: 'DECAY', s: 'SUSTAIN LEVEL', r: 'RELEASE' }[k] }));
}

// ======================================================================= MOD
function viewMod() {
  const P = curPatch(), x0 = CX, tr = curTrack();
  if (tr.mode === 3) { tr.kit.forEach((k, i) => button('mkv' + i, x0 + i * 73, CY, 71, (i + 1) + ' ' + k.name, () => { UI.kitVoice = i; }, { on: UI.kitVoice === i, col: tcol(UI.track), ink: tink(UI.track) })); }
  else text(x0, CY + 3, tr.name + ' · ' + P.name, C.BLACK);
  const y = CY + 15, lw = 194, lh = 132;
  P.lfo.forEach((L, k) => {
    const x = x0 + k * (lw + 2);
    panel(x, y, lw, lh, 'LFO ' + (k + 1));
    M.LFO_SHAPES.forEach((s, i) => {
      const sx = x + 5 + (i % 6) * 31, sy = y + 16 + Math.floor(i / 6) * 22, on = L.shape === i, hv = isHover('lf' + k + 's' + i);
      fill(sx, sy, 29, 20, on ? C.NAVY : hv ? C.WHITE : C.LIGHT); rect(sx, sy, 29, 20, on || hv ? C.BLACK : C.SILVER);
      let py = null; for (let j = 0; j < 25; ++j) { const v = M.lfoShapeAt(i, j / 25 + 0.0001); const yy = sy + 10 - v * 7; if (py !== null) line(sx + 2 + j, py, sx + 3 + j, yy, on ? C.WHITE : C.BLACK); py = yy; }
      hit(sx, sy, 29, 20, { id: 'lf' + k + 's' + i, cursor: 'finger', help: 'LFO SHAPE: ' + s, down: () => { L.shape = i; } });
    });
    let cy = y + 62;
    pick('lf' + k + 'sync', x + 5, cy, lw - 10, 'SPEED', M.SYNCS, { get: () => L.sync, set: v => L.sync = v, bw: 60, def: 0, help: 'FREE RUNNING, OR LOCKED TO THE TEMPO' }); cy += 13;
    if (!L.sync) slider('lf' + k + 'rate', x + 5, cy, lw - 10, 'RATE', { get: () => L.rate, set: v => L.rate = v, min: 0, max: 127, def: 50, lw: 40, fmt: v => { const hz = 0.02 * 2 ** (v / 127 * 12); return hz < 1 ? hz.toFixed(2) : hz.toFixed(1); } }); else text(x + 5, cy + 2, 'LOCKED TO ' + M.SYNCS[L.sync], C.GREY);
    cy += 13;
    field('lf' + k + 'dl', x + 5, cy, lw - 10, 'FADE IN', { get: () => L.delay, set: v => L.delay = v, min: 0, max: 5000, def: 0, step: 10, bw: 50, fmt: msFmt, help: 'THE LFO FADES IN AFTER EACH NOTE' }); cy += 13;
    button('lf' + k + 'rt', x + 5, cy, 90, L.retrig ? 'RESTARTS' : 'FREE', () => { L.retrig = L.retrig ? 0 : 1; }, { on: !!L.retrig, help: 'RESTART THE LFO ON EACH NOTE, OR LET IT RUN' });
    button('lf' + k + 'un', x + 99, cy, 90, L.uni ? 'UP ONLY' : 'UP AND DOWN', () => { L.uni = L.uni ? 0 : 1; }, { on: !!L.uni, help: 'BIPOLAR OR UNIPOLAR' });
  });
  // mod envelope
  const ex = x0 + 2 * (lw + 2), ew = CW - (ex - x0);
  panel(ex, y, ew, lh, 'MOD ENVELOPE');
  envGraph('menv', ex + 5, y + 16, ew - 10, 64, P.menv, C.TEAL);
  envFields('menv', ex + 5, y + 84, ew - 10, P.menv);
  text(ex + 5, y + 112, 'FOR A WAVETABLE SWEEP, ROUTE', C.GREY); text(ex + 5, y + 121, 'MOD ENV → TABLE POS BELOW.', C.GREY);
  // matrix
  const my = y + lh + 4, mh = CY + CH - my;
  panel(x0, my, CW, mh, 'MOD MATRIX: SOURCE → DESTINATION, AND HOW MUCH');
  P.mod.forEach((r, i) => {
    const ry = my + 16 + i * 14, act = r.src && r.dst && r.amt;
    text(x0 + 6, ry + 2, i + 1, act ? C.BLACK : C.SILVER);
    pick('m' + i + 's', x0 + 18, ry, 104, '', M.MOD_SRCS, { get: () => r.src, set: v => r.src = v, bw: 104, menuW: 96, def: 0 });
    text(x0 + 128, ry + 2, '→');
    pick('m' + i + 'd', x0 + 140, ry, 110, '', M.MOD_DSTS, { get: () => r.dst, set: v => r.dst = v, bw: 110, menuW: 96, cols: 2, def: 0 });
    slider('m' + i + 'a', x0 + 258, ry, CW - 266, '', { get: () => r.amt, set: v => r.amt = v, min: -100, max: 100, def: 0, fmt: v => (v > 0 ? '+' : '') + v + '%', col: act ? tcol(UI.track) : C.SILVER, help: 'HOW MUCH, AND WHICH WAY' });
  });
}

// ======================================================================= SAMPLE
function viewSample() {
  const x0 = CX;
  ['SAMPLES', 'TABLES'].forEach((t, i) => button('stab' + i, x0 + i * 62, CY, 60, t, () => { UI.sample.tab = i; }, { on: UI.sample.tab === i }));
  if (UI.sample.tab === 1) return viewTables();
  if (loading()) { text(x0, CY + 30, 'LOADING THE SAMPLE LIBRARY…'); return; }
  const y = CY + 15, lw = 132;
  // categories
  M.SAMPLE_CATS.forEach((c, i) => button('cat' + i, x0 + (i % 3) * 44, y + Math.floor(i / 3) * 13, 42, c, () => { UI.sample.cat = i; UI.sample.scroll = 0; }, { on: UI.sample.cat === i, help: c === 'USER' ? 'YOUR SAMPLES: IMPORTED, RESAMPLED AND TAKEN FROM THE TAPE' : 'FROM THE VERSILIAN COMMUNITY SAMPLE LIBRARY (CC0)' }));
  const list = M.librarySorted(M.SAMPLE_CATS[UI.sample.cat]);
  if (UI.sample.sel < 0 && list.length) UI.sample.sel = list[0];
  const ly = y + 28, rows = 17, lh = rows * 12;
  panel(x0, ly, lw, lh + 4);
  const sc = clamp(UI.sample.scroll, 0, Math.max(0, list.length - rows));
  list.slice(sc, sc + rows).forEach((si, k) => {
    const s = M.samples[si], ry = ly + 2 + k * 12, on = UI.sample.sel === si, hv = isHover('sl' + si);
    if (on || hv) fill(x0 + 1, ry, lw - 2, 12, on ? C.NAVY : C.LIGHT);
    text(x0 + 5, ry + 3, fit(s.name, lw - 30), on ? C.WHITE : C.BLACK);
    const layers = M.samples.filter(x => x.group === s.group).length; if (layers > 1) rtext(x0 + lw - 4, ry + 3, '×' + layers, on ? C.WHITE : C.GREY);
    hit(x0, ry, lw, 12, { id: 'sl' + si, cursor: 'finger', help: s.name + (layers > 1 ? `: ${layers} TAKES, BY VELOCITY AND ROUND ROBIN` : '') + '. DOUBLE-CLICK TO PUT IN OPERATOR ' + OPN[UI.op], down: () => { UI.sample.sel = si; previewSample(si); }, dbl: () => assignSample(si), wheel: d => { UI.sample.scroll = clamp(sc - d * 2, 0, Math.max(0, list.length - rows)); } });
  });
  if (!list.length) text(x0 + 6, ly + 8, UI.sample.cat === 5 ? 'NONE YET' : '', C.GREY);
  if (list.length > rows) { button('sup', x0, ly + lh + 6, lw / 2 - 1, '▲', () => { UI.sample.scroll = Math.max(0, sc - rows); }); button('sdn', x0 + lw / 2 + 1, ly + lh + 6, lw / 2 - 1, '▼', () => { UI.sample.scroll = sc + rows; }); }
  // the waveform, large
  const si = UI.sample.sel, s = M.samples[si], wx = x0 + lw + 6, ww = CW - lw - 6, wy = CY, wh = 128;
  panel(wx, wy, ww, wh, s ? `${s.name} · ${(s.data.length / s.rate).toFixed(2)} S · ${s.user ? '12' : '8'}-BIT ${Math.round(s.rate / 1000)} KHZ` : 'CHOOSE A SAMPLE');
  if (s) {
    const gx = wx + 4, gy = wy + 15, gw = ww - 8, gh = wh - 19, d = s.data;
    fill(gx, gy, gw, gh, C.BLACK);
    for (let x = 0; x < gw; ++x) { const i0 = Math.floor(x / gw * d.length), i1 = Math.floor((x + 1) / gw * d.length); let mn = 0, mx = 0; for (let i = i0; i < i1; i += 2) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v; } fill(gx + x, gy + gh / 2 - mx * gh / 2.1, 1, Math.max(1, (mx - mn) * gh / 2.1), C.TEAL); }
    fill(gx, gy + gh / 2, gw, 1, C.DARK);
    if (s.loop != null) { const lx = gx + s.loop / d.length * gw; fill(lx, gy, 1, gh, C.YELLOW); text(lx + 2, gy + 2, 'LOOP', C.YELLOW); }
    if (s.slices) s.slices.forEach((p, k) => {
      const sx = gx + p / d.length * gw, hv = isHover('slice' + k);
      fill(sx, gy, 1, gh, hv ? C.WHITE : C.ORANGE); fill(sx, gy, 9, 8, hv ? C.WHITE : C.ORANGE); text(sx + 1, gy + 1, k + 1, C.BLACK);
      hit(sx - 3, gy, 12, gh, { id: 'slice' + k, cursor: 'hand', help: 'SLICE ' + (k + 1) + ': CLICK TO HEAR, DRAG TO MOVE, DOUBLE-CLICK TO REMOVE', down: () => previewSample(si, p, s.slices[k + 1] || d.length),
        move: mx => { if (k > 0) s.slices[k] = clamp(Math.round((mx - gx) / gw * d.length), s.slices[k - 1] + 100, (s.slices[k + 1] || d.length) - 100); }, dbl: () => { if (k > 0) s.slices.splice(k, 1); } });
    });
    hit(gx, gy, gw, gh, { id: 'wave', cursor: 'scissors', help: 'CLICK TO HEAR FROM HERE. DOUBLE-CLICK TO CUT A SLICE HERE', down: mx => { const p = Math.floor((mx - gx) / gw * d.length); previewSample(si, p); },
      dbl: mx => { const p = Math.floor((mx - gx) / gw * d.length); s.slices = (s.slices || [0]).concat(p).sort((a, b) => a - b); } });
  }
  // actions
  const ay = wy + wh + 4, aw = ww;
  panel(wx, ay, aw, 74, 'USE AND CHOP');
  if (s) {
    const P = curPatch();
    text(wx + 6, ay + 18, 'PUT IN', C.BLACK);
    OPN.forEach((o, k) => button('as' + k, wx + 50 + k * 22, ay + 16, 20, o, () => { UI.op = k; assignSample(si); }, { on: P.ops[k].type === 'SAMPLE' && P.ops[k].sample === si, col: tcol(UI.track), ink: tink(UI.track), help: `USE ${s.name} IN OPERATOR ${o} OF ${curTrack().name}${curTrack().mode === 3 ? ' · ' + P.name : ''}` }));
    button('prev', wx + 142, ay + 16, 40, 'PLAY', () => previewSample(si), { help: 'HEAR IT' });
    button('root', wx + 186, ay + 16, aw - 192, 'ROOT ' + M.noteName(s.root), () => { s.root = (s.root + 1) % 128; }, { help: 'THE NOTE IT WAS RECORDED AT. SCROLL TO CHANGE', dbl: () => { s.root = 60; } });
    text(wx + 6, ay + 34, 'CHOP', C.BLACK);
    [['8', 8], ['16', 16], ['AT HITS', 'AUTO']].forEach(([l, how], k) => button('chop' + k, wx + 50 + k * 36, ay + 32, k === 2 ? 50 : 34, l, () => { later(M.chop(si, how)).then(n => say(`CUT INTO ${(n || []).length} SLICES`)); }, { help: how === 'AUTO' ? 'CUT WHERE THE HITS ARE' : 'CUT INTO ' + l + ' EQUAL SLICES' }));
    button('kit', wx + 180, ay + 32, aw - 186, 'SLICES → DRUMS ON ' + fit(curTrack().name, 50), () => { const t = UI.track; (async () => { if (!s.slices) await later(M.chop(si, 'AUTO')); await later(M.slicesToKit(t, si)); say('THE SLICES ARE NOW THE DRUMS OF ' + M.song.tracks[t].name + ', WITH A PATTERN THAT PLAYS THEM IN ORDER'); })(); }, { help: 'TURN THE SLICES INTO A DRUM KIT AND A PATTERN THAT PLAYS THEM' });
  }
  text(wx + 6, ay + 52, 'RECORD', C.BLACK);
  const rec = M.rec;
  const recT = rec ? (rec.track != null ? rec.track : UI.sample.recTrack) : null;
  button('rsmix', wx + 50, ay + 50, 48, rec && recT < 0 ? (rec.on ? 'REC…' : 'NEXT BAR') : 'THE MIX', () => { UI.sample.recTrack = -1; M.startResample(-1, UI.sample.resBars); say('RECORDING THE MIX FOR ' + UI.sample.resBars + ' BARS FROM THE NEXT BAR'); }, { on: !!(rec && recT < 0), col: C.RED, help: 'RESAMPLE: RECORD THE WHOLE MIX INTO A NEW SAMPLE, FROM THE NEXT BAR' });
  button('rstrk', wx + 102, ay + 50, 56, rec && recT >= 0 ? (rec.on ? 'REC…' : 'NEXT BAR') : fit(curTrack().name, 56), () => { UI.sample.recTrack = UI.track; M.startResample(UI.track, UI.sample.resBars); say('RECORDING ' + curTrack().name + ' FROM THE NEXT BAR'); }, { on: !!(rec && recT >= 0), col: C.RED, help: 'BOUNCE: RECORD JUST THIS TRACK, DRY, INTO A NEW SAMPLE' });
  field('rsbars', wx + 162, ay + 50, 62, 'BARS', { get: () => UI.sample.resBars, set: v => UI.sample.resBars = v, min: 1, max: 8, def: 2, bw: 22 });
  button('import', wx + 228, ay + 50, aw - 234, 'IMPORT FILE', () => fileInput.click(), { help: 'LOAD A WAV, AIFF OR MP3 (OR DROP A FILE ON THE SCREEN)' });
  if (M.lastBounce != null && M.lastBounce !== UI.sample.lastSeen) { UI.sample.lastSeen = M.lastBounce; UI.sample.sel = M.lastBounce; UI.sample.cat = 5; say('NEW SAMPLE: ' + M.samples[M.lastBounce].name); }
  const used = M.sampleBytes(); text(wx + 6, ay + 66, `YOUR SAMPLES: ${Math.round(used / 1024)} KB OF 512 KB`, used > 524288 ? C.RED : C.GREY);
}
let previewT = 0;
function previewSample(si, from, to) { // through a temporary voice on the current track's chip
  M.start();
  const s = M.samples[si]; if (!s) return;
  const P = M.patch({ name: 'PREVIEW', ops: [M.op({ type: 'SAMPLE', sample: si, keytrack: 0, rrMode: 0, start: from ? from / s.data.length * 100 / 0.95 : 0, env: M.env(0, 20000, 100, 60) })], filter: 0 });
  const t = UI.track, tr = curTrack(), keep = { mode: tr.mode, patch: tr.patch, kit: tr.kit };
  tr.mode = 0; tr.patch = P;
  if (M.plugin && M.call) { M.call('setSong', JSON.stringify(M.song)); M.noteOn(t, 60, 110); Object.assign(tr, keep); M.call('setSong', JSON.stringify(M.song)); return; }
  M.noteOn(t, 60, 110); Object.assign(tr, keep);
  clearTimeout(previewT); if (to) previewT = setTimeout(() => M.voices[t].forEach(v => { if (v.patch === P) v.on = false; }), (to - from) / s.rate * 1000);
}
function assignSample(si) {
  const P = curPatch(), o = P.ops[UI.op], s = M.samples[si];
  Object.assign(o, { type: 'SAMPLE', sample: si, slice: -1, keytrack: curTrack().mode === 3 ? 0 : 1, rrMode: M.samples.filter(x => x.group === s.group).length > 1 ? 1 : 0 });
  if (o.env.s < 50) o.env = M.env(0, 4000, 100, 200);
  say(`${s.name} IS IN OPERATOR ${OPN[UI.op]} OF ${curTrack().name}`);
}
function viewTables() {
  const x0 = CX, y = CY + 15;
  text(x0 + 130, CY + 3, 'EIGHT TABLES TO DRAW. THE DRAWN TABLE WAVE MORPHS ACROSS THEM', C.GREY);
  for (let t = 0; t < 8; ++t) {
    const tb = M.drawnTable(t), x = x0 + t * 73, on = UI.sample.table === t, hv = isHover('tb' + t);
    fill(x, y, 71, 30, on ? C.NAVY : hv ? C.WHITE : C.LIGHT); rect(x, y, 71, 30, on || hv ? C.BLACK : C.SILVER);
    let py = null; for (let i = 0; i < 67; ++i) { const v = tb[Math.floor(i / 67 * 256)], yy = y + 15 - v * 12; if (py !== null) line(x + 2 + i, py, x + 3 + i, yy, on ? C.WHITE : C.BLACK); py = yy; }
    hit(x, y, 71, 30, { id: 'tb' + t, cursor: 'finger', help: 'DRAWN TABLE ' + (t + 1), down: () => { UI.sample.table = t; } });
  }
  const tb = M.drawnTable(UI.sample.table), ex = x0, ey = y + 36, ew = 512, eh = CY + CH - ey - 4;
  panel(ex, ey, ew + 8, eh, 'TABLE ' + (UI.sample.table + 1) + ' · 256 STEPS · DRAW WITH THE PENCIL');
  const gx = ex + 4, gy = ey + 15, gh = eh - 19;
  fill(gx, gy, ew, gh, C.BLACK); fill(gx, gy + gh / 2, ew, 1, C.DARK);
  for (let i = 0; i < 256; ++i) { const v = tb[i], yy = gy + gh / 2 - v * (gh / 2 - 2); fill(gx + i * 2, Math.min(yy, gy + gh / 2), 2, Math.max(1, Math.abs(gy + gh / 2 - yy)), dither(C.TEAL, C.BLACK)); fill(gx + i * 2, yy, 2, 2, C.TEAL); }
  let last = null;
  const paint = (mx, my) => { const i = clamp(Math.floor((mx - gx) / 2), 0, 255), v = clamp((gy + gh / 2 - my) / (gh / 2 - 2), -1, 1);
    if (last) { const [li, lv] = last, n = Math.abs(i - li); for (let k = 0; k <= n; ++k) tb[Math.round(li + (i - li) * k / Math.max(1, n))] = lv + (v - lv) * k / Math.max(1, n); } else tb[i] = v; last = [i, v]; };
  hit(gx, gy, ew, gh, { id: 'tdraw', cursor: 'pencil', help: 'DRAW THE WAVE', down: (mx, my) => { last = null; paint(mx, my); }, move: paint });
  const bx = ex + ew + 14, bw = CW - (bx - x0);
  const shapes = { SINE: i => Math.sin(i / 256 * 2 * Math.PI), TRIANGLE: i => i < 128 ? i / 64 - 1 : 3 - i / 64, SAW: i => i / 128 - 1, SQUARE: i => i < 128 ? 0.8 : -0.8, NOISE: () => Math.random() * 2 - 1 };
  Object.entries(shapes).forEach(([n, f], k) => button('tsh' + k, bx, ey + k * 15, bw, n, () => { for (let i = 0; i < 256; ++i) tb[i] = f(i); }, { help: 'START FROM A ' + n }));
  button('tsm', bx, ey + 78, bw, 'SMOOTH', () => { const c = Float32Array.from(tb); for (let i = 0; i < 256; ++i) tb[i] = (c[(i + 255) % 256] + 2 * c[i] + c[(i + 1) % 256]) / 4; });
  button('tnorm', bx, ey + 93, bw, 'LOUDEST', () => { let pk = 0; tb.forEach(v => pk = Math.max(pk, Math.abs(v))); if (pk) for (let i = 0; i < 256; ++i) tb[i] /= pk; });
  button('tfromsmp', bx, ey + 108, bw, 'FROM SAMPLE', () => { const s = M.samples[UI.sample.sel]; if (!s) return say('CHOOSE A SAMPLE FIRST'); const st = Math.floor(s.data.length * 0.2); for (let i = 0; i < 256; ++i) tb[i] = s.data[st + i * 2] || 0; say('TOOK A CYCLE FROM ' + s.name); }, { help: 'GRAB 256 STEPS FROM THE CHOSEN SAMPLE' });
}

// ======================================================================= SPEECH
function viewSpeech() {
  const tr = curTrack(), x0 = CX, P = tr.patch, op = P && P.ops.find(o => o.type === 'VOICE');
  if (!op) {
    panel(x0, CY, CW, 80, 'SPEECH');
    text(x0 + 10, CY + 22, tr.name + ' DOESN\'T SING YET.');
    button('makesing', x0 + 10, CY + 40, 200, 'MAKE ' + fit(tr.name, 80) + ' SING', () => { setMode(tr, tr.mode === 3 ? 0 : tr.mode); tr.patch.ops[0] = M.op({ type: 'VOICE', unison: 2, detune: 10, env: M.env(20, 500, 90, 250) }); if (!tr.lyric) tr.lyric = 'la la la'; }, { help: 'PUT A VOICE IN OPERATOR A' });
    let k = 0; song().tracks.forEach((t, i) => { if (t.patch && t.patch.ops.some(o => o.type === 'VOICE')) button('gosing' + i, x0 + 220 + k++ * 90, CY + 40, 86, 'GO TO ' + fit(t.name, 50), () => { UI.track = i; }); });
    return;
  }
  // lyric
  const words = M.lyricWords(tr.lyric);
  panel(x0, CY, CW, 46, 'LYRIC · EACH NOTE SINGS THE NEXT WORD; THE VOWEL HOLDS WHILE THE KEY IS DOWN');
  let x = x0 + 6, y = CY + 16;
  const curW = words.length ? tr.word % words.length : 0;
  words.forEach((w, i) => {
    const ww = tw(w) + 8; if (x + ww > x0 + CW - 120) { x = x0 + 6; y += 13; } if (y > CY + 32) return;
    const on = i === curW;
    fill(x, y, ww, 11, on ? tcol(UI.track) : isHover('w' + i) ? C.LIGHT : C.WHITE); rect(x, y, ww, 11, C.SILVER); text(x + 4, y + 2, w, on ? tink(UI.track) : C.BLACK);
    hit(x, y, ww, 11, { id: 'w' + i, cursor: 'finger', help: 'START FROM "' + w.toUpperCase() + '": ' + M.wordPhonemes(w).join(' '), down: () => { tr.word = i; } });
    x += ww + 3;
  });
  if (UI.lyricEdit) { fill(x, y, 2, 11, Math.floor(performance.now() / 400) % 2 ? C.BLACK : C.WHITE); }
  button('lyredit', x0 + CW - 112, CY + 16, 52, UI.lyricEdit ? 'DONE' : 'TYPE', () => { UI.lyricEdit = !UI.lyricEdit; }, { on: UI.lyricEdit, help: 'TYPE A NEW LYRIC WITH THE KEYBOARD; PRESS RETURN WHEN DONE' });
  button('saylyr', x0 + CW - 56, CY + 16, 50, 'SAY ALL', () => { M.start(); M.say(UI.track); }, { help: 'SPEAK THE WHOLE LYRIC' });
  button('lyrclr', x0 + CW - 112, CY + 30, 52, 'CLEAR', () => { tr.lyric = ''; UI.lyricEdit = true; });
  button('lyrrst', x0 + CW - 56, CY + 30, 50, 'FROM 1', () => { tr.word = 0; }, { help: 'BACK TO THE FIRST WORD' });
  // the formant timeline of the next few words
  const ty = CY + 50, th = 118;
  panel(x0, ty, CW, th, 'THE NEXT WORDS · FORMANTS F1 F2 F3');
  const show = []; for (let k = 0; k < 4 && words.length; ++k) show.push(words[(curW + k) % words.length]);
  const segs = []; show.forEach((w, wi) => { M.wordSegments(w).forEach(s => segs.push({ ...s, wi })); segs.push({ ...M.PH._, dur: 60, wi, gap: true }); });
  const total = segs.reduce((a, s) => a + s.dur, 0) || 1, gx = x0 + 6, gw = CW - 12, gy = ty + 15, gh = th - 30;
  fill(gx, gy, gw, gh, C.BLACK);
  let tx = gx, prev = null, lastWord = -1;
  const fy = f => gy + gh - f / 3600 * gh;
  segs.forEach(s => {
    const w = s.dur / total * gw;
    if (s.an > 0) fill(tx, gy + 2, w, gh - 4, dither(C.GREY, C.BLACK));
    const f = s.f1 ? [s.f1, s.f2, s.f3] : prev;
    if (f && (s.av > 0)) { [C.RED, C.YELLOW, C.SKY].forEach((c, k) => fill(tx, fy(f[k]) - 1, w, 3, c)); }
    if (s.wi !== lastWord) { fill(tx, gy, 1, gh, C.WHITE); text(tx + 2, gy + 2, show[s.wi], C.WHITE); lastWord = s.wi; }
    if (w > 12 && !s.gap) text(tx + 1, gy + gh + 3, s.k, C.BLACK);
    if (f) prev = f; tx += w;
  });
  // vowel chart, live
  const vy = ty + th + 4, vh = CY + CH - vy, vw = 210;
  panel(x0, vy, vw, vh, 'VOWELS · F2 ACROSS, F1 DOWN');
  const cx = x0 + 6, cyy = vy + 15, cw = vw - 12, ch = vh - 19;
  fill(cx, cyy, cw, ch, C.WHITE); rect(cx, cyy, cw, ch, C.SILVER);
  const px = f2 => cx + cw - (f2 - 700) / 1700 * cw, py = f1 => cyy + (f1 - 250) / 550 * ch;
  M.VOWEL_CHART.forEach(k => { const p = M.PH[k]; text(clamp(px(p.f2) - 6, cx + 1, cx + cw - 14), clamp(py(p.f1) - 3, cyy + 1, cyy + ch - 8), k, C.GREY); });
  const sn = M.speechNow; if (sn && sn.t === UI.track && M.activity[UI.track].some(a => a > 0.05)) { const dx = clamp(px(sn.f2), cx + 3, cx + cw - 3), dy = clamp(py(sn.f1), cyy + 3, cyy + ch - 3); fill(dx - 3, dy - 3, 7, 7, tcol(UI.track)); rect(dx - 3, dy - 3, 7, 7, C.BLACK); }
  // controls
  const kx = x0 + vw + 4, kw = CW - vw - 4;
  panel(kx, vy, kw, vh, 'VOICE');
  const S = P.speech, half = kw / 2 - 8;
  slider('sprate', kx + 5, vy + 16, half, 'SPEED', { get: () => S.rate, set: v => S.rate = v, min: 40, max: 250, def: 100, lw: 40, fmt: pct });
  slider('spsize', kx + 5, vy + 29, half, 'SIZE', { get: () => S.size, set: v => S.size = v, min: 60, max: 160, def: 100, lw: 40, fmt: v => v < 90 ? 'GIANT' : v > 115 ? 'CHILD' : 'ADULT', help: 'FORMANT SIZE: A GIANT, AN ADULT OR A CHILD' });
  slider('spvib', kx + 5, vy + 42, half, 'VIBRATO', { get: () => S.vib, set: v => S.vib = v, min: 0, max: 100, def: 30, lw: 40, fmt: pct });
  slider('spgl', kx + 5, vy + 55, half, 'SLUR', { get: () => S.glide, set: v => S.glide = v, min: 5, max: 150, def: 35, lw: 40, fmt: v => v + 'MS', help: 'HOW SMOOTHLY ONE SOUND BLENDS INTO THE NEXT' });
  const kx2 = kx + kw / 2 + 2;
  slider('spvow', kx2, vy + 16, half, 'VOWEL', { get: () => op.vowel, set: v => op.vowel = v, min: -64, max: 64, def: 0, lw: 40, fmt: v => v < -20 ? 'EE' : v > 20 ? 'OO' : 'AS SUNG', help: 'MORPH EVERY VOWEL TOWARDS EE OR OO. ROUTE AN LFO TO VOWEL FOR A TALKING SOUND' });
  slider('spcons', kx2, vy + 29, half, 'CONSON', { get: () => op.cons, set: v => op.cons = v, min: 0, max: 150, def: 100, lw: 40, fmt: pct, help: 'HOW HARD THE CONSONANTS HIT' });
  slider('spbr', kx2, vy + 42, half, 'BREATH', { get: () => op.breath, set: v => op.breath = v, min: 0, max: 100, def: 0, lw: 40, fmt: pct, help: '100% IS A WHISPER' });
  slider('spch', kx2, vy + 55, half, 'CHOIR', { get: () => op.unison, set: v => op.unison = v, min: 1, max: 8, def: 1, lw: 40, help: 'HOW MANY SINGERS' });
  text(kx + 5, vy + 72, 'OTHER TRACKS CAN FOLLOW THE SINGER: MOD SOURCE SINGER.', C.GREY);
}

// ======================================================================= MIX
function viewMix() {
  const x0 = CX, s = song(), sw = 44, top = CY;
  s.tracks.forEach((t, i) => strip(i, x0 + i * (sw + 1), top, sw, t));
  // master
  const mx = x0 + 8 * (sw + 1) + 2;
  panel(mx, top, 40, CH, 'OUT', C.DARK, C.WHITE);
  vfader('mfad', mx + 8, top + 30, 200, () => s.master, v => { s.master = v; M.applyLevels(); }, 85, C.DARK);
  meter(mx + 26, top + 30, 200, M.meters[8]);
  ctext(mx, top + 236, 40, db(s.master), C.BLACK);
  // effects
  const fx0 = mx + 44, fw = CW - (fx0 - x0), fh = Math.floor(CH / 3) - 2;
  s.fx.forEach((f, k) => {
    const y = top + k * (fh + 3);
    panel(fx0, y, fw, fh, 'EFFECT ' + 'ABC'[k], [C.NAVY, C.DARK, C.GREY][k], C.WHITE);
    pick('fxt' + k, fx0 + 5, y + 16, fw - 10, '', M.FX_TYPES, { get: () => M.FX_TYPES.indexOf(f.type), set: v => { f.type = M.FX_TYPES[v]; M.updateFx(k); M.applyLevels(); }, bw: 72, menuW: 76, help: 'WHICH EFFECT' });
    if (f.type === 'ECHO' || f.type === 'PING-PONG') button('fxs' + k, fx0 + 80, y + 16, fw - 85, f.sync ? M.ECHO_SYNC[f.div || 0] : 'FREE TIME', () => { if (!f.sync) { f.sync = 1; f.div = 0; } else if ((f.div || 0) < M.ECHO_SYNC.length - 1) f.div = (f.div || 0) + 1; else f.sync = 0; M.updateFx(k); }, { on: !!f.sync, help: 'LOCK THE ECHO TO THE TEMPO: CLICK TO STEP THROUGH THE TIMES' });
    M.FX_PARAMS[f.type].forEach((pn, j) => { if (!pn) return; slider('fxp' + k + j, fx0 + 5, y + 30 + j * 12, fw - 10, pn, { get: () => f.p[j], set: v => { f.p[j] = v; M.updateFx(k); }, min: 0, max: 100, def: 50, lw: 50, vw: 20, col: C.NAVY }); });
    slider('fxr' + k, fx0 + 5, y + fh - 14, fw - 10, 'RETURN', { get: () => f.ret, set: v => { f.ret = v; M.applyLevels(); }, min: 0, max: 100, def: 70, lw: 50, vw: 20, col: C.DARK, help: 'HOW MUCH OF THE EFFECT COMES BACK INTO THE MIX' });
  });
}
function strip(i, x, y, w, t) {
  panel(x, y, w, CH, fit(t.name, w - 14), tcol(i), tink(i));
  ['A', 'B', 'C'].forEach((k, j) => {
    const sy = y + 16 + j * 12; text(x + 4, sy + 1, k, C.GREY);
    slider('snd' + i + j, x + 10, sy, w - 14, '', { get: () => t.sends[j], set: v => { t.sends[j] = v; }, min: 0, max: 100, def: 0, vw: 0, col: [C.NAVY, C.DARK, C.GREY][j], help: `SEND ${t.name} TO EFFECT ${k} (${M.song.fx[j].type}): ${t.sends[j]}%` });
  });
  slider('pan' + i, x + 4, y + 54, w - 8, '', { get: () => t.pan, set: v => t.pan = v, min: -100, max: 100, def: 0, vw: 0, col: tcol(i), help: 'PAN ' + t.name + ': ' + panFmt(t.pan) });
  vfader('fad' + i, x + 6, y + 70, 160, () => t.level, v => { t.level = v; }, 80, tcol(i));
  meter(x + w - 14, y + 70, 160, M.meters[i] * 1.5);
  ctext(x, y + 236, w, db(t.level), C.BLACK);
  button('mm' + i, x + 4, y + 250, w / 2 - 5, 'M', () => { t.mute = t.mute ? 0 : 1; }, { on: !!t.mute, col: C.DARK, help: 'MUTE' });
  button('ms' + i, x + w / 2 + 1, y + 250, w / 2 - 5, 'S', () => { t.solo = t.solo ? 0 : 1; }, { on: !!t.solo, col: C.YELLOW, ink: C.BLACK, help: 'SOLO' });
  button('msel' + i, x + 4, y + 266, w - 8, 'EDIT', () => { UI.track = i; UI.view = 2; }, { on: UI.track === i, help: 'EDIT ' + t.name + "'S SOUND" });
  text(x + 4, y + 284, 'CH ' + t.midiCh, C.GREY);
}
function vfader(id, x, y, h, get, set, def, col) {
  const v = get(), hv = isHover(id) || isDrag(id);
  fill(x + 6, y, 3, h, C.DARK);
  for (let k = 0; k <= 10; ++k) fill(x + 1, y + k * h / 10, 4, 1, C.SILVER);
  const ky = y + h - v / 100 * h;
  fill(x, ky - 5, 15, 10, hv ? C.BLACK : C.DARK); fill(x + 1, ky - 1, 13, 2, col);
  const setY = my => set(clamp(Math.round((y + h - my) / h * 100), 0, 100));
  hit(x - 2, y - 6, 19, h + 12, { id, cursor: 'ns', help: 'LEVEL: DRAG, SCROLL, DOUBLE-CLICK FOR 0 DB', down: (mx, my) => { if (Math.abs(my - ky) > 6) setY(my); }, move: (mx, my, dx, dy) => set(clamp(get() - dy * (mouse.shift ? 0.15 : 0.6), 0, 100)), wheel: d => set(clamp(get() + d, 0, 100)), dbl: () => set(100), up: () => set(Math.round(get())) });
}
function meter(x, y, h, m) { fill(x, y, 6, h, C.BLACK); const n = 24; for (let k = 0; k < n; ++k) { const on = k / n < Math.min(1, m); fill(x + 1, y + h - (k + 1) * h / n + 1, 4, h / n - 1, on ? (k > 21 ? C.RED : k > 17 ? C.YELLOW : C.GREEN) : C.DARK); } }

// ======================================================================= PERFORM
function viewPerform() {
  const s = song(), x0 = CX, cw = (CW - 7) / 8;
  s.tracks.forEach((t, i) => {
    const x = x0 + i * (cw + 1), y = CY;
    fill(x, y, cw, 14, tcol(i)); ctext(x, y + 4, cw, fit(t.name, cw - 4), tink(i));
    const silent = t.mute || (s.tracks.some(q => q.solo) && !t.solo);
    // big mute pad
    const hv = isHover('pm' + i), lit = !silent;
    fill(x, y + 16, cw, 50, lit ? tcol(i) : C.DARK); rect(x, y + 16, cw, 50, hv ? C.BLACK : C.SILVER);
    for (let v = 0; v < 8; ++v) { const a = M.activity[i][v]; if (a > 0.05) fill(x + 4 + v * (cw - 8) / 8, y + 56, (cw - 8) / 8 - 1, 6, a > 0.4 ? (lit ? C.WHITE : C.GREY) : C.SILVER); }
    ctext(x, y + 32, cw, lit ? 'ON' : 'MUTED', lit ? tink(i) : C.SILVER, BIG);
    hit(x, y + 16, cw, 50, { id: 'pm' + i, cursor: 'finger', help: 'MUTE OR UNMUTE ' + t.name + ' NOW', down: () => { t.mute = t.mute ? 0 : 1; } });
    button('ps' + i, x, y + 68, cw, t.solo ? 'SOLO ON' : 'SOLO', () => { t.solo = t.solo ? 0 : 1; }, { on: !!t.solo, col: C.YELLOW, ink: C.BLACK });
    // pattern launchers
    t.patterns.slice(0, 9).forEach((p, k) => {
      const py = y + 84 + k * 17, queued = M.trackState[i].queued === k, cur = t.cur === k;
      const blink = queued && Math.floor(performance.now() / 180) % 2;
      button('pl' + i + '_' + k, x, py, cw, (cur ? '▶ ' : '') + p.name, () => { M.queuePattern(i, k); }, { on: cur || blink, col: cur ? tcol(i) : C.SILVER, ink: cur ? tink(i) : C.BLACK, h: 15, help: queued ? 'STARTS AT THE NEXT BAR' : 'PLAY ' + p.name + ' FROM THE NEXT BAR' });
    });
  });
  // scenes
  const sy = CY + 240;
  fill(x0, sy - 4, CW, 1, C.SILVER);
  text(x0, sy + 3, 'SCENES', C.GREY);
  s.scenes.forEach((sc, k) => button('sc' + k, x0 + 52 + k * 70, sy, 66, sc.name, () => { M.launchScene(k); say('SCENE ' + sc.name + ' FROM THE NEXT BAR'); }, { on: s.curScene === k, col: C.NAVY, h: 26, help: 'SWITCH EVERY TRACK TO THIS SCENE AT THE NEXT BAR. DOUBLE-CLICK TO RENAME', dbl: () => { const nm = prompt2('SCENE NAME', sc.name); if (nm) sc.name = nm; } }));
  const ax = x0 + 52 + s.scenes.length * 70;
  if (s.scenes.length < 6) button('capt', ax, sy, 66, 'KEEP SCENE', () => { M.captureScene(); say('KEPT WHAT IS PLAYING AS A SCENE'); }, { h: 26, help: 'SAVE THE PATTERNS AND MUTES PLAYING NOW AS A SCENE' });
  button('pfill', x0 + CW - 90, sy + 30, 90, 'HOLD FOR FILL', on => { M.fill = on; }, { on: M.fill, hold: true, col: C.ORANGE, ink: C.BLACK, h: 26, help: 'HOLD: STEPS MARKED FILL PLAY, AND NOT-FILL STEPS REST' });
  button('pplay', x0 + 52, sy + 30, 66, M.transport.playing ? 'STOP' : 'PLAY', () => { M.start(); M.transport.playing ? M.stop() : M.play(); }, { on: M.transport.playing, col: C.GREEN, ink: C.BLACK, h: 26 });
}

// ======================================================================= keys
const QW = 'awsedftgyhujkolp';
window.addEventListener('keydown', e => {
  if (UI.lyricEdit) {
    const tr = curTrack();
    if (e.key === 'Enter' || e.key === 'Escape') { UI.lyricEdit = false; edited(); }
    else if (e.key === 'Backspace') tr.lyric = (tr.lyric || '').slice(0, -1);
    else if (e.key.length === 1 && /[a-zA-Z' ]/.test(e.key)) tr.lyric = (tr.lyric || '') + e.key.toLowerCase();
    e.preventDefault(); return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key === ' ') { M.start(); M.transport.playing ? M.stop() : M.play(); e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if (k === 'z') { UI.oct = Math.max(-3, UI.oct - 1); return; }
  if (k === 'x') { UI.oct = Math.min(3, UI.oct + 1); return; }
  const i = QW.indexOf(k);
  if (i >= 0 && !held.has('q' + k)) { const n = 60 + UI.oct * 12 + i; held.set('q' + k, n); M.start(); M.liveNoteOn(UI.track, n, 100); e.preventDefault(); }
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (held.has('q' + k)) { M.liveNoteOff(UI.track, held.get('q' + k)); held.delete('q' + k); } });

// files
const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = 'audio/*'; fileInput.style.display = 'none'; document.body.appendChild(fileInput);
async function importFile(f) { try { const i = await M.importSample(await f.arrayBuffer(), f.name); UI.sample.sel = i; UI.sample.cat = 5; UI.view = 4; say('IMPORTED ' + M.samples[i].name); } catch (err) { say("COULDN'T READ THAT FILE"); } }
fileInput.addEventListener('change', () => { if (fileInput.files[0]) importFile(fileInput.files[0]); fileInput.value = ''; });
cv.addEventListener('dragover', e => e.preventDefault());
cv.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) importFile(f); });

// ======================================================================= frame
const VIEWFN = [viewSong, viewPattern, viewSound, viewMod, viewSample, viewSpeech, viewMix, viewPerform];
const cache = new Map();
function quantize() { // every pixel to the nearest of the 16 colours
  const im = g.getImageData(0, 0, W, H), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let c = cache.get(key);
    if (c === undefined) { let best = 0, bd = 1e9; for (let k = 0; k < RGB.length; ++k) { const q = RGB[k], dd = (q[0] - d[i]) ** 2 * 3 + (q[1] - d[i + 1]) ** 2 * 4 + (q[2] - d[i + 2]) ** 2 * 2; if (dd < bd) { bd = dd; best = k; } } c = RGB[best]; cache.set(key, c); }
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}
let lastFrame = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (t - lastFrame < 30) return; lastFrame = t;
  hits = [];
  fill(0, 0, W, H, DESK);
  try {
    if (!M.song) { text(20, 40, 'STARTING…', C.WHITE); return; }
    sidebar();
    fill(CX - 2, CY - 1, CW + 4, CH + 5, C.SILVER);
    g.save(); g.beginPath(); g.rect(CX - 2, CY - 1, CW + 4, CH + 5); g.clip();
    VIEWFN[UI.view]();
    g.restore();
    tapeStrip(); keyboard(); transport(); menuBar(); statusBar(); drawMenu();
  } catch (err) { g.restore && g.restore(); text(CX + 10, CY + 40, 'ERROR: ' + err.message, C.RED); console.error(err); }
  hover = drag ? drag.h : findHit(mouse.x, mouse.y);
  if (UI.track !== UI.lastSelected) { UI.lastSelected = UI.track; if (M.select) M.select(UI.track); }
  quantize();
  drawCursor();
}
M.onRecord = () => {};
function boot() {
  const go = () => requestAnimationFrame(frame);
  ensureLibrary().then(() => {
    if (!M.song) M.newSong(); // the demo song names its samples, so it waits for the library
    if (M.plugin) { M.onSamplesChanged = () => { const u = M.samples.map((s, i) => [s, i]).filter(([s]) => s.user); if (u.length) { const i = u[u.length - 1][1]; if (i !== UI.sample.lastUser) { UI.sample.lastUser = i; UI.sample.sel = i; UI.sample.cat = 5; } } }; }
    lastJSON = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
  });
  if (document.fonts && document.fonts.load) document.fonts.load(FONT).then(go, go); else go();
}
// open a screen by name: #song, #pattern, #sound, #mod, #sample, #speech, #mix, #perform
const fromHash = () => { const m = /^#([a-z]+)(\d)?$/i.exec(location.hash || ''); if (!m) return; const i = VIEWS.indexOf(m[1].toUpperCase()); if (i >= 0) UI.view = i; if (m[2]) UI.track = clamp(+m[2] - 1, 0, 7); };
if (typeof location !== 'undefined') { fromHash(); window.addEventListener('hashchange', fromHash); }
window.STELLATE88_UI = { UI, boot, VIEWS };
boot();
})();
