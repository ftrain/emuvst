// STELLATE 88: LO-RES MORE (spec 13.6). The pages LO-RES has no page of its own for yet, as cards: each a summary of
// where you are and its key commands as big buttons (SOUND: its presets; FILES: new, open, save, export; ...), and
// HI-RES for the rest. Two of LO-RES's own: KEYS (sixteen pads in the scale, the keyboard a finger plays) and SONG
// (its name, tempo, swing, key and scale).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp;
C.defs('lores', [
  { id: 'lo.oct', label: (c, a) => a.d < 0 ? 'PADS DOWN' : 'PADS UP', icon: (c, a) => a.d < 0 ? 'down' : 'up', when: (c, a) => U.lo.oct + a.d >= -3 && U.lo.oct + a.d <= 3, tip: (c, a) => 'The pads ' + (a.d < 0 ? 'down' : 'up') + ' an octave',
    gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.lo.oct = clamp(U.lo.oct + a.d, -3, 3); } },
]);

// the list: two columns of big rows
function list(r) {
  const cards = LO.cards(), x = r.x + 2, w = r.w - 4, cw = Math.floor((w - 2) / 2), rh = 26;
  cards.forEach((k, i) => {
    const cx = x + (i % 2) * (cw + 2), cy = r.y + 2 + Math.floor(i / 2) * (rh + 2), why = V.pageWhy(k.key);
    LO.btn('lo.more.' + k.key, cx, cy, cw, rh, { cmd: 'lo.card', args: { card: k.key }, label: k.name, icon: k.icon, inkOff: why ? 'g7' : 'ink' });
  });
}
// a card's frame: back, its name, HI-RES; returns the rect under it
function card(r, title, icon) {
  const x = r.x + 2, w = r.w - 4;
  LO.btn('lo.back', x, r.y + 1, 30, 26, { cmd: 'lo.card', args: { card: '' }, label: '' });
  G.icon(icon, x + 36, r.y + 6, 'ink', 'amber', 16);
  LO.title(x + 56, r.y + 14, w - 56 - 86, title);
  LO.btn('lo.hires', x + w - 82, r.y + 1, 82, 26, { cmd: 'view.lores', args: { on: 0 }, label: 'HI-RES', icon: 'pPerform', tip: 'This page in full: HI-RES, 1024 x 640' });
  G.fill(x, r.y + 29, w, 1, 'faceLo');
  return { x, y: r.y + 32, w, h: r.y + r.h - (r.y + 32) - 1 };
}
// lines of text in a card
const lines = (id, b, ls, c = 'ink') => ls.forEach((s, i) => K.elide(id + i, b.x + 4, b.y + 6 + i * 11, b.w - 8, s, c, 'small'));
// a row of big buttons at the bottom of a card: [{id, cmd, args, label, icon, col}]
function actions(b, list) {
  const n = list.length, cs = K.cols(b.x, b.w, Array(n).fill('1fr'), 2), y = b.y + b.h - 27;
  list.forEach((a, i) => LO.btn('lo.do.' + a.id, cs[i][0], y, cs[i][1], 26, Object.assign({ face: a.col || null, inkOff: a.col ? 'white' : 'ink' }, a)));
  return y;
}
const SUMMARY = {
  sound: b => { const t = V.tr(), p = V.patch(), ops = (p.ops || []).filter(o => o && o.type !== 'OFF').map(o => o.type);
    lines('lo.c.snd', b, [t.name + ' · ' + D.MODE_NAME(t.mode) + (V.drum() ? ' · PAD ' + (U.pad + 1) : ''), 'SOUND: ' + (p.name || '—'), 'OPERATORS: ' + (ops.join(' ') || 'NONE'), 'THE OPERATORS AND THE FILTER: HI-RES']);
    actions(b, [{ id: 'preset', cmd: 'lo.sheet', args: { kind: 'presets' }, label: V.drum() ? 'KITS' : 'PRESETS', icon: 'star' }, { id: 'init', cmd: 'sound.init', label: 'INIT', icon: 'init' }]); },
  files: b => { lines('lo.c.fl', b, ['SONG: ' + M.song.name, M.song.tracks.length + ' TRACKS · ' + M.song.scenes.length + ' SCENES · ' + M.song.bpm + ' BPM']);
    const y = b.y + 30, cs = K.cols(b.x, b.w, ['1fr', '1fr', '1fr'], 2);
    [['open', 'lo.sheet', { kind: 'songs' }, 'OPEN', 'open'], ['save', 'file.save', {}, 'SAVE', 'save'], ['saveas', 'file.saveAs', {}, 'SAVE AS', 'save']].forEach(([id, cmd, args, label, icon], i) => LO.btn('lo.do.' + id, cs[i][0], y, cs[i][1], 26, { cmd, args, label, icon }));
    actions(b, [{ id: 'export', cmd: 'file.export', label: 'EXPORT', icon: 'export' }, { id: 'import', cmd: 'file.import', label: 'IMPORT', icon: 'import' }, { id: 'rename', cmd: 'file.rename', label: 'RENAME', icon: 'rename' }]); },
  chords: b => { const p = (M.song.progs || [])[0], text = (M.song.prog && M.song.prog.text) || (p && p.text) || '';
    lines('lo.c.ch', b, ['THE CHORDS:', text || '(none)', 'KEY: ' + V.keyName(), 'EDIT THEM ON HI-RES']); },
  table: b => { const why = V.pageWhy('table'); lines('lo.c.tb', b, why ? G.wrap(why, b.w - 8, 'small') : ['THE WAVETABLE CUBE, IN 3D: HI-RES']); },
  mod: b => { const p = V.patch(), routes = (p.mods || p.routes || []).filter(m => m && m.amt); lines('lo.c.md', b, ['FOUR LFOS AND THE MATRIX', (routes.length || 0) + ' ROUTES MOVE THIS SOUND', 'EDIT THEM ON HI-RES']); },
  sample: b => { lines('lo.c.sm', b, [(M.samples || []).length + ' SAMPLES IN THE LIBRARY', 'LISTEN, CHOP AND IMPORT: HI-RES']); },
  voice: b => { const t = V.tr(); lines('lo.c.vc', b, ['THE SINGING VOICE', 'LYRIC: ' + (t.lyric || '—'), 'THE CHOIR AND THE VOWELS: HI-RES']); },
  band: b => { lines('lo.c.bd', b, ['THE STELLATE BAND', 'A MAP OF EVERY GENRE: HI-RES']); },
};

// KEYS: sixteen pads in the scale, two rows of eight; a press plays, lower on the pad for louder
function keys(r) {
  const b = card(r, 'KEYS', 'piano'), t = U.track, drum = V.drum(), col = G.TRACK[t % 8];
  const f = K.flow(b.x, b.y, 2);
  LO.btn('lo.k.dn', f.take(30), b.y, 30, 26, { cmd: 'lo.oct', args: { d: -1 }, label: '' });
  LO.btn('lo.k.up', f.take(30), b.y, 30, 26, { cmd: 'lo.oct', args: { d: 1 }, label: '' });
  K.label('lo.k.o', f.take(120), b.y + 13, 120, drum ? 'THE EIGHT PADS' : 'OCTAVE ' + K.signed(U.lo.oct) + ' · ' + V.keyName(), 'ink', 'small');
  const sc = M.SCALES[M.song.scale] || M.SCALES.MINOR, base = 48 + M.song.key + U.lo.oct * 12, gy = b.y + 28, gh = b.y + b.h - gy, ph = Math.floor((gh - 2) / 2);
  const cs = K.cols(b.x, b.w, Array(8).fill('1fr'), 2), held = U.keys.held;
  for (let k = 0; k < 16; ++k) {
    if (drum && k >= 8) break;
    const n = drum ? 36 + k : base + Math.floor(k / sc.length) * 12 + sc[k % sc.length], c = cs[k % 8], y = gy + (drum ? 0 : (1 - Math.floor(k / 8))) * (ph + 2), hh = drum ? gh : ph, id = 'lo.k.' + k, on = held[id] != null;
    K.bevel3(c[0], y, c[1], hh, on, on ? col : 'g12');
    K.elide(id + '.n', c[0] + 3, y + 8, c[1] - 6, drum ? (((V.tr().kit || [])[k] || {}).name || 'PAD ' + (k + 1)) : M.noteName(n), on ? 'ink' : 'g4', 'small');
    K.region(c[0], y, c[1], hh, { id, cursor: 'finger', cmd: 'keys.play', tip: (drum ? 'Pad ' + (k + 1) : M.noteName(n)) + ': press to play (lower on the pad for louder)',
      down: (mx, my) => { held[id] = n; C.exec('keys.play', { n, on: true, vel: clamp(Math.round(50 + (my - y) / hh * 77), 1, 127) }); },
      up: () => { if (held[id] != null) { C.exec('keys.play', { n, on: false }); delete held[id]; } } });
  }
}
// SONG: the name, and its values large
function song(r) {
  const b = card(r, 'SONG', 'pSong');
  K.textField('lo.s.name', b.x, b.y, b.w, 26, Object.assign(C.bind('song.name'), { max: 20, font: 'title', elide: true }));
  const y = b.y + 30, cs = K.cols(b.x, b.w, ['1fr', '1fr', '1fr', '1fr'], 2);
  LO.num('lo.s.bpm', cs[0][0], y, cs[0][1], 40, Object.assign(C.bind('song.bpm'), { label: 'BPM' }));
  LO.num('lo.s.swing', cs[1][0], y, cs[1][1], 40, Object.assign(C.bind('song.swing'), { label: 'SWING' }));
  LO.num('lo.s.key', cs[2][0], y, cs[2][1], 40, Object.assign(C.bind('song.key'), { label: 'KEY', min: 0, max: 11, fmt: v => M.NOTE_NAMES[v] }));
  const sb = C.bind('song.scale'); LO.num('lo.s.scale', cs[3][0], y, cs[3][1], 40, Object.assign(sb, { label: 'SCALE', min: 0, max: M.SCALE_NAMES.length - 1, fmt: v => String(M.SCALE_NAMES[v] || '').slice(0, 5) }));
  actions(b, [{ id: 'new', cmd: 'song.init', label: 'NEW SONG', icon: 'newdoc' }, { id: 'redo', cmd: 'edit.redo', label: 'REDO', icon: 'redo' }]);
}

LO.add({ key: 'more', draw(r) {
  const k = U.lo.card, cd = LO.cards().find(q => q.key === k);
  if (!cd) return list(r);
  if (k === 'keys') return keys(r);
  if (k === 'song') return song(r);
  const b = card(r, cd.name, cd.icon);
  (SUMMARY[k] || (bb => lines('lo.c.x', bb, ['HI-RES ONLY FOR NOW'])))(b);
} });
})();
