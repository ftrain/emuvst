// STELLATE 88 system software: the screen's state, shared by every page. The page registry,
// what is selected, undo, and small helpers the pages share. Defines window.S88V.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L;
const V = window.S88V = {};
V.pages = []; // {key, name, icon, tip, draw(r)}
V.add = p => { V.pages.push(p); return p; };
V.page = key => V.pages.find(p => p.key === key);
// the content area, logical pixels
V.CR = { x: 174, y: 62, w: 844, h: 512 };

// ======================================================================= what is selected
const U = V.U = {
  page: 'pattern', track: 0, pad: 0, op: 0,
  roll: { scroll: 48, fold: 0, chord: 0, sel: null, view: 0, lower: 0 },
  song: { tool: 0, zoom: 1, scroll: 0 },
  table: { set: 0, frame: 0, tool: 0, harm: Array(16).fill(0) },
  sample: { cat: null, sel: null, q: '' },
  mangle: { sel: 0 },
  mix: { insertTrack: -1 },
  perform: { held: {}, targets: {} },
  band: { genre: null, family: 0, seed: 1, members: [0, 1, 2, 5], themes: null },
  files: { tab: 0, kind: 'patches', cat: 'ALL', sel: -1 },
  oct: 0,
};
V.song = () => M.song;
V.tr = () => M.song.tracks[U.track];
V.patch = () => { const t = V.tr(); return t.mode === 3 && t.kit ? t.kit[U.pad] || t.kit[0] : t.patch; };
V.pattern = () => { const t = V.tr(); return t.patterns[t.cur] || t.patterns[0]; };
V.drum = () => V.tr().mode === 3;
V.mono = () => { const m = V.tr().mode; return m === 1 || m === 2; };
V.go = key => { U.page = key; K.menu = null; if (typeof location !== 'undefined' && location.hash !== '#' + key) try { history.replaceState(null, '', '#' + key); } catch (e) { /* file:// */ } };
V.selectTrack = t => { U.track = t; U.pad = 0; U.roll.sel = null; if (M.select) M.select(t); };
V.playing = () => !!(M.transport && M.transport.playing);
V.playStep = t => { const tr = M.song.tracks[t]; return V.playing() && tr && tr.playStep != null ? tr.playStep : null; };
V.say = K.say;

// ======================================================================= undo, and telling the engine
const history = [], future = [];
let lastJSON = '';
V.commit = () => { if (M.commit) M.commit(); };
V.edited = () => {
  if (!M.song) return;
  const j = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
  if (j === lastJSON) return;
  if (lastJSON) { history.push(lastJSON); if (history.length > 100) history.shift(); future.length = 0; }
  lastJSON = j; V.commit();
};
V.resetHistory = () => { history.length = 0; future.length = 0; lastJSON = M.songJSON ? M.songJSON() : JSON.stringify(M.song); };
const restore = j => { M.loadSong(j); D.normalize(M.song); lastJSON = M.songJSON ? M.songJSON() : JSON.stringify(M.song); V.commit(); if (M.updateFx) M.song.fx.forEach((_, k) => M.updateFx(k)); if (M.applyLevels) M.applyLevels(); };
V.undo = () => { if (!history.length) return K.say('Nothing to undo'); future.push(lastJSON); restore(history.pop()); K.say('Undone'); };
V.redo = () => { if (!future.length) return K.say('Nothing to redo'); history.push(lastJSON); restore(future.pop()); K.say('Redone'); };
V.canUndo = () => history.length > 0; V.canRedo = () => future.length > 0;
K.onEdit = V.edited;
// replace the whole song (new, open, build): normalised; undo brings the old one back
V.setSong = (json, name) => {
  if (typeof json !== 'string') json = JSON.stringify(json);
  const was = V.playing(); if (was && M.stop) M.stop();
  M.loadSong(json); D.normalize(M.song); if (name) M.song.name = name;
  if (!M.song.tracks.length) M.song.tracks.push(M.newTrack(0));
  U.track = Math.min(U.track, M.song.tracks.length - 1); U.pad = 0; U.roll.sel = null;
  V.commit(); if (M.updateFx) M.song.fx.forEach((_, k) => M.updateFx(k)); if (M.applyLevels) M.applyLevels();
  if (lastJSON) { history.push(lastJSON); future.length = 0; }
  lastJSON = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
};
V.pushHistory = () => {}; // setSong keeps the song it replaced

// ======================================================================= inits: every part has one
V.INIT = {
  song: () => {
    const s = { name: 'UNTITLED', bpm: 120, swing: 50, swingDiv: 16, key: 0, scale: 'MINOR', master: 85, v: 2,
      tracks: Array.from({ length: 8 }, (_, i) => M.newTrack(i, i === 0 ? { name: 'DRUMS', mode: 3, kit: Array.from({ length: 8 }, (_, k) => Object.assign(D.initPatch(), { name: 'PAD ' + (k + 1), note: 36 + k })) } : { name: ['DRUMS', 'BASS', 'KEYS', 'PAD', 'PERC', 'LEAD', 'VOICE', 'TEXTURE'][i], mode: i === 1 || i === 5 ? 1 : 0, patch: D.initPatch() })),
      clips: [], loop: [0, 8], scenes: [], prog: { text: 'i VI III VII', bars: 2 }, perform: { smooth: 'STEP' }, tables: [],
      fx: [{ type: 'HALL', p: [60, 20, 50, 80], ret: 70, sync: 0 }, { type: 'ECHO', p: [50, 40, 50, 20], ret: 60, sync: 1, div: 3 }, { type: 'ENSEMBLE', p: [30, 50, 80, 60], ret: 50, sync: 0 }] };
    s.tracks[4].mode = 3; s.tracks[4].name = 'PERC'; s.tracks[4].kit = Array.from({ length: 8 }, (_, k) => Object.assign(D.initPatch(), { name: 'PAD ' + (k + 1), note: 36 + k })); s.tracks[4].patch = D.initPatch();
    return s;
  },
  track: i => M.newTrack(i, { patch: D.initPatch() }),
  pattern: (name, len) => M.newPattern(name || 'A', len || 16),
  patch: () => D.initPatch(),
  kit: () => Array.from({ length: 8 }, (_, k) => Object.assign(D.initPatch(), { name: 'PAD ' + (k + 1), note: 36 + k })),
  op: () => { const o = D.initOp(); return o; },
  fx: () => ({ type: 'OFF', p: [50, 50, 50, 50], ret: 70, sync: 0 }),
  insert: () => ({ type: 'OFF', p: [50, 50, 50, 50], steps: 0xFFFF, mix: 100 }),
};
V.clone = o => JSON.parse(JSON.stringify(o));

// ======================================================================= perform: ramps in the engine, or here
V.ramp = (param, value, smooth, local) => {
  L.api('ramp', param, value, smooth);
  if (!M.call && local) { // no engine ramps (the old browser engine): glide the song value here
    const from = local.get(), steps = { JUMP: 0, STEP: 1, '1/4': 4, '1 BAR': 16, '2 BARS': 32, '4 BARS': 64 }[smooth] || 0;
    if (!steps) { local.set(value); return; }
    const ms = steps * 60000 / (M.song.bpm || 120) / 4, t0 = K.now();
    const id = (V.rampIds = V.rampIds || {})[param] = Math.random();
    const tick = () => { if (V.rampIds[param] !== id) return; const f = Math.min(1, (K.now() - t0) / ms), q = smooth === 'STEP' ? 1 : f; local.set(Math.round(from + (value - from) * q)); if (M.applyLevels) M.applyLevels(); if (f < 1) setTimeout(tick, 30); };
    tick();
  }
};

// ======================================================================= shared drawing
V.tcol = t => G.tc(t);
V.noteName = n => M.noteName(n);
V.keyName = () => M.NOTE_NAMES[M.song.key] + ' ' + M.song.scale;
// a header strip at the top of a page: a title with an icon, then controls laid out from the right
V.header = (r, title, icon, col) => {
  G.fill(r.x, r.y, r.w, 26, col || 'g2');
  G.fill(r.x, r.y + 26, r.w, 1, 'ink');
  if (icon) G.icon(icon, r.x + 8, r.y + 1, 'white', col ? 'white' : 'amber', 24);
  K.label('hdr:' + title, r.x + (icon ? 38 : 10), r.y + 13, 180, title, 'white', 'title');
  return { x: r.x, y: r.y + 32, w: r.w, h: r.h - 32 };
};
// the chord track (song.prog), as chords: [{bar, len, text, root, notes}]
V.chords = () => {
  const s = M.song, prog = (s.prog && s.prog.text || '').trim().split(/\s+/).filter(Boolean), bars = Math.max(1, s.prog && s.prog.bars || 1);
  return prog.map((t, i) => ({ i, text: t, bar: i * bars, len: bars, notes: V.chordNotes(t) }));
};
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
// pitch classes of a chord symbol: a Roman numeral in the song's scale, or a chord name
V.chordNotes = sym => {
  const s = M.song, sc = M.SCALES[s.scale] || M.SCALES.MINOR;
  const m = /^(b|#)?([ivIV]+)(.*)$/.exec(sym);
  if (m && ROMAN.includes(m[2].toUpperCase())) {
    const deg = ROMAN.indexOf(m[2].toUpperCase()), acc = m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0;
    if (sc.length >= 7) return [0, 2, 4].concat(/7/.test(m[3]) ? [6] : []).map(k => ((s.key + sc[(deg + k) % 7] + acc) % 12 + 12) % 12);
    return [(s.key + sc[deg % sc.length]) % 12];
  }
  const n = /^([A-G])(#|b)?(m(?!aj))?(.*)$/.exec(sym); if (!n) return [];
  const root = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[n[1]] + (n[2] === '#' ? 1 : n[2] === 'b' ? -1 : 0);
  const iv = n[3] ? [0, 3, 7] : [0, 4, 7]; if (/7/.test(n[4])) iv.push(/maj7/.test(n[4]) ? 11 : 10);
  return iv.map(k => ((root + k) % 12 + 12) % 12);
};
})();

// ======================================================================= tracks: 1 to 16 (the engine's calls when it has them)
(function () {
const M = window.S88, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
V.maxTracks = () => M.MAX_TRACKS || 16;
const remap = (fn) => { // clips and scenes follow their tracks: fn(oldIndex) -> new index or -1
  const s = M.song;
  s.clips = s.clips.filter(c => fn(c.t) >= 0).map(c => Object.assign(c, { t: fn(c.t) }));
};
const fixScenes = (op) => { for (const sc of M.song.scenes || []) { if (Array.isArray(sc.pats)) op(sc.pats, 0); if (Array.isArray(sc.on)) op(sc.on, 1); } };
V.addTrack = (o) => {
  const s = M.song; if (s.tracks.length >= V.maxTracks()) return K.say('Sixteen tracks is the most');
  let t;
  if (M.addTrack) { M.addTrack(o); t = s.tracks.length - 1; }
  else {
    const i = s.tracks.length;
    const tr = M.newTrack(i, Object.assign({ patch: D.initPatch() }, o)); tr.midiCh = Math.min(16, i + 1); tr.color = D.COLOR_NAMES[i % 8];
    if (tr.mode === 3 && !tr.kit) tr.kit = V.INIT.kit();
    s.tracks.push(tr); fixScenes((a, k) => a.push(k ? 1 : 0)); t = i;
  }
  D.normalize(s); V.selectTrack(t); V.commit(); V.edited(); K.say('Added ' + s.tracks[t].name);
};
V.addTrackItems = () => {
  const n = M.song.tracks.length + 1;
  const items = [
    { label: 'POLY TRACK', icon: 'mPOLY', tip: 'A polyphonic track: chords and pads', act: () => V.addTrack({ name: 'POLY ' + n, mode: 0 }) },
    { label: 'MONO TRACK', icon: 'mMONO', tip: 'A monophonic track with glide: basses and leads, 303 style', act: () => V.addTrack({ name: 'MONO ' + n, mode: 1 }) },
    { label: 'DRUM TRACK', icon: 'mDRUMS', tip: 'A drum track: eight pads', act: () => V.addTrack({ name: 'DRUMS ' + n, mode: 3, kit: V.INIT.kit() }) },
  ];
  const pats = (L.presets.patches || []).filter(p => p.patch), kits = (L.presets.kits || []).filter(k => k.kit);
  if (pats.length || kits.length) items.push({ sep: true, label: 'FROM A PRESET' });
  for (const k of kits.slice(0, 8)) items.push({ label: k.name, icon: 'mDRUMS', hint: 'KIT', tip: 'A drum track with the ' + k.name + ' kit', act: () => V.addTrack({ name: k.name.slice(0, 10), mode: 3, kit: k.kit.map(p => M.patch(V.clone(p))) }) });
  const cats = {}; for (const p of pats) (cats[p.cat] = cats[p.cat] || []).push(p);
  for (const c of Object.keys(cats).slice(0, 12)) { const p = cats[c][0]; const mono = /BASS|LEAD/.test(c); items.push({ label: p.name, icon: mono ? 'mMONO' : 'mPOLY', hint: c, tip: 'A ' + (mono ? 'MONO' : 'POLY') + ' track playing ' + p.name, act: () => V.addTrack({ name: p.name.slice(0, 10), mode: mono ? 1 : 0, patch: M.patch(V.clone(p.patch)) }) }); }
  return items;
};
V.renameTrack = i => { const t = M.song.tracks[i]; K.prompt('RENAME TRACK', 'The track\'s name:', t.name, v => { t.name = v; }, { max: 10 }); };
V.dupTrack = i => {
  const s = M.song; if (s.tracks.length >= V.maxTracks()) return K.say('Sixteen tracks is the most');
  if (M.duplicateTrack) M.duplicateTrack(i);
  else { const c = V.clone(s.tracks[i]); c.name = (c.name.slice(0, 8) + '+'); c.midiCh = Math.min(16, s.tracks.length + 1); s.tracks.splice(i + 1, 0, c);
    remap(t => t > i ? t + 1 : t); s.clips.filter(c2 => c2.t === i).forEach(c2 => s.clips.push(Object.assign({}, c2, { t: i + 1 }))); fixScenes(a => a.splice(i + 1, 0, a[i])); }
  V.selectTrack(i + 1); V.commit(); V.edited(); K.say('Duplicated ' + s.tracks[i].name);
};
V.removeTrack = i => {
  const s = M.song; if (s.tracks.length <= 1) return K.say('A song keeps at least one track');
  const name = s.tracks[i].name;
  if (M.removeTrack) M.removeTrack(i);
  else { s.tracks.splice(i, 1); remap(t => t === i ? -1 : t > i ? t - 1 : t); fixScenes(a => a.splice(i, 1)); }
  V.selectTrack(Math.min(i, s.tracks.length - 1)); V.commit(); V.edited(); K.say('Removed ' + name + ' (undo brings it back)');
};
V.moveTrack = (from, to) => {
  const s = M.song; if (from === to) return;
  if (M.moveTrack) M.moveTrack(from, to);
  else {
    const [tr] = s.tracks.splice(from, 1); s.tracks.splice(to, 0, tr);
    const map = t => { if (t === from) return to; if (from < to && t > from && t <= to) return t - 1; if (from > to && t >= to && t < from) return t + 1; return t; };
    remap(map); fixScenes(a => { const [v] = a.splice(from, 1); a.splice(to, 0, v); });
  }
  V.selectTrack(to); V.commit(); V.edited();
};
})();
