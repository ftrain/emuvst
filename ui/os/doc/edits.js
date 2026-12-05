// STELLATE 88 song kernel: the composed edits (song version 3). Each takes the song (never changes it) and returns
// Op[], so undo and the tests see only the three primitive ops. Tracks, patterns, scenes and sections keep what points
// at them right: removing a pattern moves the scenes that name a later one; removing a scene removes its sections.
// Defines window.S88Edits.
(function (root) {
'use strict';
const O = root.S88Ops || require('./ops.js');
const E = {};
const M = () => root.S88;
const clone = O.clone;
const T = (t, ...rest) => ['tracks', t, ...rest];
const newId = s => { const used = new Set(s.scenes.map(x => x.id)); let n = s.scenes.length + 1; while (used.has('s' + n)) n++; return 's' + n; };
E.newSceneId = newId;

// ======================================================================= tracks (the scenes follow their tracks)
const remapScenes = (s, map, fill = -1) => {
  const ops = [];
  s.scenes.forEach((sc, k) => {
    const out = []; sc.pats.forEach((v, t) => { const n = map(t); if (n >= 0) out[n] = v; });
    for (let i = 0; i < out.length; ++i) if (out[i] === undefined) out[i] = fill;
    if (!O.equal(out, sc.pats)) ops.push(O.set(['scenes', k, 'pats'], out));
  });
  return ops;
};
E.addTrack = (s, o = {}) => {
  if (s.tracks.length >= (M().MAX_TRACKS || 16)) return [];
  const i = s.tracks.length, tr = M().newTrack(i, Object.assign({ patch: M().patch({}) }, o));
  tr.midiCh = Math.min(16, i + 1); tr.color = M().COLORS[i % 8];
  delete tr.mangles; if (tr.insert && !Array.isArray(tr.inserts)) { tr.inserts = []; delete tr.insert; }
  tr.patterns = tr.patterns.map(E.pattern3);
  if (tr.mode === 3 && !tr.kit) tr.kit = Array.from({ length: 8 }, (_, k) => M().patch({ name: 'PAD ' + (k + 1), note: 36 + k }));
  // it plays its first pattern in every scene
  return [O.insert(['tracks'], i, tr)].concat(s.scenes.map((sc, k) => O.set(['scenes', k, 'pats'], sc.pats.concat(Array(Math.max(0, i - sc.pats.length)).fill(-1), [0]))));
};
E.removeTrack = (s, i) => {
  if (s.tracks.length <= 1 || !s.tracks[i]) return [];
  return remapScenes(s, t => t === i ? -1 : t > i ? t - 1 : t).concat([O.remove(['tracks'], i)]);
};
E.duplicateTrack = (s, i) => {
  if (s.tracks.length >= (M().MAX_TRACKS || 16) || !s.tracks[i]) return [];
  const c = clone(s.tracks[i]); c.name = (c.name.slice(0, 7) + ' 2'); c.midiCh = Math.min(16, s.tracks.length + 1);
  // the copy plays what the original does in every scene
  return [O.insert(['tracks'], i + 1, c)].concat(s.scenes.map((sc, k) => { const v = sc.pats.slice(); v.splice(i + 1, 0, sc.pats[i] != null ? sc.pats[i] : -1); return O.set(['scenes', k, 'pats'], v.slice(0, s.tracks.length + 1)); }));
};
E.moveTrack = (s, from, to) => {
  const n = s.tracks.length; if (from === to || from < 0 || to < 0 || from >= n || to >= n) return [];
  const map = t => { if (t === from) return to; if (from < to && t > from && t <= to) return t - 1; if (from > to && t >= to && t < from) return t + 1; return t; };
  return [O.move(['tracks'], from, 1, to)].concat(remapScenes(s, map));
};

// ======================================================================= patterns
E.pattern3 = q => { const p = Object.assign({ mangles: [], lanes: [] }, q); delete p.lane; return p; };
E.newPattern = (name, len) => ({ name, len, notes: [], mangles: [], lanes: [] });
E.addPattern = (s, t, name, len) => {
  const tr = s.tracks[t]; if (tr.patterns.length >= 16) return [];
  return [O.insert(T(t, 'patterns'), tr.patterns.length, E.newPattern(name, len)), O.set(T(t, 'cur'), tr.patterns.length)];
};
// the scenes that name track t's pattern indexes: map(old) -> new or -1 (a removed pattern: the track rests)
const remapPatterns = (s, t, map) => {
  const ops = [];
  s.scenes.forEach((sc, k) => { const v = sc.pats[t]; if (v != null && v >= 0) { const n = map(v); if (n !== v) ops.push(O.set(['scenes', k, 'pats', t], n)); } });
  return ops;
};
E.duplicatePattern = (s, t, p) => {
  const tr = s.tracks[t]; if (tr.patterns.length >= 16) return [];
  const q = clone(tr.patterns[p]); q.name = q.name.slice(0, 7) + '+';
  return remapPatterns(s, t, k => k > p ? k + 1 : k).concat([O.insert(T(t, 'patterns'), p + 1, q), O.set(T(t, 'cur'), p + 1)]);
};
E.deletePattern = (s, t, p) => {
  const tr = s.tracks[t]; if (tr.patterns.length <= 1) return [];
  const cur = tr.cur > p ? tr.cur - 1 : tr.cur === p ? Math.max(0, p - 1) : tr.cur;
  return remapPatterns(s, t, k => k === p ? -1 : k > p ? k - 1 : k).concat([O.set(T(t, 'cur'), Math.min(cur, tr.patterns.length - 2)), O.remove(T(t, 'patterns'), p)]);
};
const fit = (vals, len) => Array.from({ length: len }, (_, i) => vals[i] != null ? vals[i] : -1);
E.setPatternLength = (s, t, p, len) => {
  const q = s.tracks[t].patterns[p];
  return [O.set(T(t, 'patterns', p, 'len'), len)].concat(q.lanes.map((l, j) => O.set(T(t, 'patterns', p, 'lanes', j, 'vals'), fit(l.vals, len))));
};
E.clearPattern = (s, t, p) => [O.set(T(t, 'patterns', p, 'notes'), []), O.set(T(t, 'patterns', p, 'lanes'), [])];
E.replacePattern = (s, t, p, q) => { const len = q.len || s.tracks[t].patterns[p].len; return [O.set(T(t, 'patterns', p, 'notes'), q.notes.map(n => M().note(n)))].concat(E.setPatternLength(s, t, p, len)); };

// ======================================================================= notes (indexes into pattern.notes)
const NP = (t, p) => T(t, 'patterns', p, 'notes');
E.addNotes = (s, t, p, notes) => notes.length ? [O.splice(NP(t, p), s.tracks[t].patterns[p].notes.length, 0, notes.map(n => M().note(n)))] : [];
E.removeNotes = (s, t, p, idxs) => [...new Set(idxs)].sort((a, b) => b - a).map(i => O.remove(NP(t, p), i));
E.setNote = (s, t, p, i, fields) => Object.entries(fields).filter(([k, v]) => s.tracks[t].patterns[p].notes[i][k] !== v).map(([k, v]) => O.set(NP(t, p).concat(i, k), v));
E.setNotes = (s, t, p, idxs, fn) => idxs.flatMap(i => E.setNote(s, t, p, i, fn(s.tracks[t].patterns[p].notes[i], i)));
// split each note into n repeats; join runs of the same pitch that touch into one note
E.splitNotes = (s, t, p, idxs, n = 2) => {
  const ns = s.tracks[t].patterns[p].notes, add = [];
  const ops = E.setNotes(s, t, p, idxs.filter(i => ns[i].l >= 2), nt => ({ l: Math.max(1, Math.floor(nt.l / n)) }));
  idxs.forEach(i => { const nt = ns[i]; if (nt.l < 2) return; const each = Math.max(1, Math.floor(nt.l / n)); for (let k = 1; k < n; ++k) add.push(Object.assign({}, nt, { s: nt.s + k * each, l: k === n - 1 ? nt.l - each * (n - 1) : each })); });
  return ops.concat(add.length ? [O.splice(NP(t, p), ns.length, 0, add.map(x => M().note(x)))] : []);
};
E.joinNotes = (s, t, p, idxs) => {
  const ns = s.tracks[t].patterns[p].notes, byPitch = {};
  idxs.forEach(i => (byPitch[ns[i].n] = byPitch[ns[i].n] || []).push(i));
  const set = [], gone = [];
  for (const list of Object.values(byPitch)) {
    list.sort((a, b) => ns[a].s - ns[b].s);
    let head = list[0];
    for (let k = 1; k < list.length; ++k) { const h = ns[head], nx = ns[list[k]]; if (nx.s <= h.s + (set.find(x => x[0] === head) || [0, h.l])[1]) { const l = Math.max((set.find(x => x[0] === head) || [0, h.l])[1], nx.s + nx.l - h.s); const e = set.find(x => x[0] === head); if (e) e[1] = l; else set.push([head, l]); gone.push(list[k]); } else head = list[k]; }
  }
  return set.flatMap(([i, l]) => E.setNote(s, t, p, i, { l })).concat(E.removeNotes(s, t, p, gone));
};

// ======================================================================= the song: scenes and sections
E.sceneOf = (s, k) => s.scenes.find(x => x.id === (s.sections[k] || {}).scene);
E.sceneIndex = (s, id) => s.scenes.findIndex(x => x.id === id);
// a section that is not the first of its scene is a ghost
E.isGhost = (s, k) => s.sections.findIndex(x => x.scene === s.sections[k].scene) < k;
E.captureScene = (s, o = {}) => {
  const n = s.scenes.length;
  return [O.insert(['scenes'], n, { id: newId(s), name: 'SCENE ' + (n + 1), color: o.color || 't' + (n % 8), pats: s.tracks.map(t => t.mute ? -1 : t.cur) })];
};
E.deleteScene = (s, k) => {
  if (s.scenes.length <= 1) return [];
  const id = s.scenes[k].id, ops = [];
  for (let j = s.sections.length - 1; j >= 0; --j) if (s.sections[j].scene === id) ops.push(O.remove(['sections'], j));
  ops.push(O.remove(['scenes'], k));
  if (s.curScene >= k && s.curScene > 0) ops.push(O.set(['curScene'], s.curScene - 1));
  return ops;
};
// a scene now (stopped): its patterns are the tracks', resting tracks muted; it is the current scene
E.sceneNow = (s, k) => {
  const sc = s.scenes[k], ops = [];
  s.tracks.forEach((t, i) => { const p = sc.pats[i]; if (p != null && p >= 0 && t.patterns[p] && t.cur !== p) ops.push(O.set(T(i, 'cur'), p)); });
  if (s.curScene !== k) ops.push(O.set(['curScene'], k));
  return ops;
};
E.addSection = (s, at, scene, bars) => [O.insert(['sections'], at, { scene, bars })];
E.removeSection = (s, k) => [O.remove(['sections'], k)];
E.moveSection = (s, k, to) => to === k || to < 0 || to >= s.sections.length ? [] : [O.move(['sections'], k, 1, to)];
E.sectionBars = (s, k, bars) => s.sections[k].bars === bars ? [] : [O.set(['sections', k, 'bars'], bars)];
E.ghostSection = (s, k) => [O.insert(['sections'], k + 1, { scene: s.sections[k].scene, bars: s.sections[k].bars })];
// a ghost made its own: the scene copied, the section pointing at the copy
E.unlinkSection = (s, k) => {
  const sc = E.sceneOf(s, k); if (!sc) return [];
  const copy = Object.assign(clone(sc), { id: newId(s), name: (sc.name.slice(0, 13) + ' 2') });
  return [O.insert(['scenes'], s.scenes.length, copy), O.set(['sections', k, 'scene'], copy.id)];
};
// a track's pattern in a section: its scene's (the ghosts follow), or alone: a new scene for that section only
E.setCell = (s, k, t, p, alone) => {
  const sc = E.sceneOf(s, k); if (!sc) return [];
  if (!alone) { const i = E.sceneIndex(s, sc.id); return sc.pats[t] === p ? [] : [O.set(['scenes', i, 'pats', t], p)]; }
  const copy = Object.assign(clone(sc), { id: newId(s), name: (sc.name.slice(0, 13) + ' *') }); copy.pats[t] = p;
  return [O.insert(['scenes'], s.scenes.length, copy), O.set(['sections', k, 'scene'], copy.id)];
};
E.songBars = s => s.sections.reduce((a, x) => a + x.bars * (x.repeat || 1), 0);
E.sectionAt = (s, bar) => { let b = 0; for (let k = 0; k < s.sections.length; ++k) { const n = s.sections[k].bars * (s.sections[k].repeat || 1); if (bar < b + n) return { k, start: b }; b += n; } return null; };
E.sectionStart = (s, k) => s.sections.slice(0, k).reduce((a, x) => a + x.bars * (x.repeat || 1), 0);

// ======================================================================= a pattern's mangles and lanes
const MP = (t, p) => T(t, 'patterns', p, 'mangles');
E.addMangle = (s, t, p, m) => [O.insert(MP(t, p), s.tracks[t].patterns[p].mangles.length, m)];
E.removeMangle = (s, t, p, i) => {
  const q = s.tracks[t].patterns[p], ops = [];
  // lanes that move this mangle's parameters go with it; later ones are renumbered
  for (let j = q.lanes.length - 1; j >= 0; --j) { const m = /^MANGLE (\d+) (.+)$/.exec(q.lanes[j].dst); if (!m) continue; const n = +m[1]; if (n === i) ops.push(O.remove(T(t, 'patterns', p, 'lanes'), j)); else if (n > i) ops.push(O.set(T(t, 'patterns', p, 'lanes', j, 'dst'), 'MANGLE ' + (n - 1) + ' ' + m[2])); }
  return ops.concat([O.remove(MP(t, p), i)]);
};
E.moveMangle = (s, t, p, i, to) => {
  const q = s.tracks[t].patterns[p]; if (to < 0 || to >= q.mangles.length || to === i) return [];
  const ops = [O.move(MP(t, p), i, 1, to)];
  q.lanes.forEach((l, j) => { const m = /^MANGLE (\d+) (.+)$/.exec(l.dst); if (!m) return; const n = +m[1], nn = n === i ? to : n === to ? i : n; if (nn !== n) ops.push(O.set(T(t, 'patterns', p, 'lanes', j, 'dst'), 'MANGLE ' + nn + ' ' + m[2])); });
  return ops;
};
const LP = (t, p) => T(t, 'patterns', p, 'lanes');
E.addLane = (s, t, p, dst, play = 'LOOP') => [O.insert(LP(t, p), s.tracks[t].patterns[p].lanes.length, { dst, vals: Array(s.tracks[t].patterns[p].len).fill(-1), play, on: 1 })];
E.setLaneVals = (s, t, p, j, vals) => O.equal(s.tracks[t].patterns[p].lanes[j].vals, vals) ? [] : [O.set(LP(t, p).concat(j, 'vals'), vals)];

root.S88Edits = E;
if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
