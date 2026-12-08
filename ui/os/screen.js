// STELLATE 88 system software: what every page shares. The page registry (with the old names redirected), the
// selection helpers, undo and redo (the kernel's), the transport's statechart driven against the engine, and small
// drawing helpers. The state is the store's (ui/os/state.js), the song the kernel's (ui/os/doc). Defines window.S88V.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, Doc = window.S88Doc, O = window.S88Ops, E = window.S88Edits, X = window.S88Transport;
const V = window.S88V = /** @type {any} */ ({});
V.pages = []; // {key, name, icon, tip, draw(r)}
V.add = p => { V.pages.push(p); return p; };
V.ALIAS = { song: 'arrange', pattern: 'notes', perform: 'arrange' }; // the pages' old names (and hash routes); PERFORM is ARRANGE's other view
V.page = key => V.pages.find(p => p.key === (V.ALIAS[key] || key));
// the content area, logical pixels
V.CR = { x: 174, y: 62, w: 844, h: 512 };
// the page's rect: a page with no track list beside it takes that width too. ARRANGE (both views) and MIX: their rows
// and strips are the tracks (14.3); CHORDS and COMPOSE are the song's, not a track's
V.WIDE = { arrange: 1, mix: 1, chords: 1, band: 1 };
const CR_WIDE = { x: 6, y: V.CR.y, w: V.CR.x + V.CR.w - 6, h: V.CR.h };
V.pageRect = () => V.WIDE[U.page] ? CR_WIDE : V.CR;
// bars stacked in a column (MIX's strips, a PERFORM row opened): one gap between any two, whatever group they are in
V.BAR_GAP = 2;

// ======================================================================= what is selected (the store)
const U = V.U = window.S88State.U;
V.song = () => M.song;
V.tr = () => M.song.tracks[Math.min(U.track, M.song.tracks.length - 1)];
V.patch = () => { const t = V.tr(); return t.mode === 3 && t.kit ? t.kit[U.pad] || t.kit[0] : t.patch; };
// a page that needs something of the selected sound: TABLE needs a wavetable operator. why(key): the reason it is
// closed, or '' when it is open
V.PAGE_NEEDS = { table: () => ((V.patch() || {}).ops || []).some(o => o && o.type === 'TABLE') ? '' : 'Set an operator to TABLE on SOUND to open TABLE' };
V.pageWhy = key => V.PAGE_NEEDS[key] ? V.PAGE_NEEDS[key]() : '';
V.pattern = () => { const t = V.tr(); return t.patterns[t.cur] || t.patterns[0]; };
V.drum = () => V.tr().mode === 3;
V.mono = () => { const m = V.tr().mode; return m === 1 || m === 2; };
V.go = key => {
  if (key === 'perform') U.arrange.view = 1;
  key = V.ALIAS[key] || key; if (!V.page(key)) return;
  if (U.page !== key && U.mix) U.mix.smart = null; // (SMART MIX's report: for when you come back to MIX, not after)
  U.page = key; K.menu = null;
  if (typeof location !== 'undefined' && location.hash !== '#' + key) try { history.replaceState(null, '', '#' + key); } catch (e) { /* file:// */ }
};
V.selectTrack = t => { U.track = Math.max(0, Math.min(t, M.song.tracks.length - 1)); U.pad = 0; U.roll.sel = []; if (M.select) M.select(U.track); };
V.playing = () => !!(M.transport && M.transport.playing);
V.playStep = t => { const tr = M.song.tracks[t]; const ps = M.playSteps ? M.playSteps[t] : tr && tr.playStep; return V.playing() && ps != null && ps >= 0 ? ps : null; };
V.say = K.say;

// ======================================================================= the song: the kernel's store
V.commit = () => { if (M.commit) M.commit(); };
V.edited = () => { Doc.sync(); };          // after a gesture: edits made in place become ops
K.onEdit = () => { Doc.sync(); Doc.seal(); };
// a step that replaced the whole song (COMPOSE's NEW SONG and MIX IN, an open): undone or redone while playing, the
// engine takes the song at the next bar, where it is (replaceSong), as MIX IN brought it in
const wholeSong = e => !!(e && e.ops && e.ops.some(o => Array.isArray(o.path) && !o.path.length));
V.undo = () => { if (wholeSong(Doc.history[Doc.history.length - 1]) && M.replaceSoon) M.replaceSoon(); const l = Doc.undo(); K.say(l ? 'Undone: ' + l : 'Nothing to undo'); return l; };
V.redo = () => { if (wholeSong(Doc.future[Doc.future.length - 1]) && M.replaceSoon) M.replaceSoon(); const l = Doc.redo(); K.say(l ? 'Redone: ' + l : 'Nothing to redo'); return l; };
V.canUndo = Doc.canUndo; V.canRedo = Doc.canRedo;
V.resetHistory = () => Doc.clearHistory();
V.dispatch = (ops, label) => Doc.dispatch(ops, { label });
// replace the whole song (new, open, build): one undo step brings the old one back (o.label: the step's name)
V.setSong = (json, name, o = {}) => {
  const was = V.playing(); if (was && M.stop) M.stop();
  let s = typeof json === 'string' ? JSON.parse(json) : O.clone(json);
  if (name) s.name = name;
  if (!s.tracks || !s.tracks.length) s.tracks = [M.newTrack(0)];
  Doc.load(s, { undoable: true, label: o.label || 'NEW SONG' });
  U.track = Math.min(U.track, M.song.tracks.length - 1); U.pad = 0; U.roll.sel = [];
};
// replace the whole song without stopping (COMPOSE's MIX IN): playing, the engine takes it at the next bar, the
// arrangement's place kept (replaceSong, docs/STELLATE88.md 34); one undo step, undone the same way
V.replaceSong = (json, label) => {
  const s = typeof json === 'string' ? JSON.parse(json) : O.clone(json);
  if (!s.tracks || !s.tracks.length) return false;
  if (M.replaceSoon) M.replaceSoon();
  Doc.load(s, { undoable: true, label: label || 'SONG' });
  U.track = Math.min(U.track, M.song.tracks.length - 1); U.pad = 0; U.roll.sel = [];
  return true;
};
V.pushHistory = () => {}; // setSong keeps the song it replaced
// the Stellate composer (ui/stellate.js) reads and writes version 2 songs (clips): it gets the song as version 2, and
// what it returns comes back through setSong, migrated
V.forBand = () => window.S88Schema.toV2(M.song);

// ======================================================================= the transport's statechart
// (the space bar plays the song at start, whatever mode the engine was left in: it looped the scene, so the SCENE
// button was lit before anyone pressed it, and pressing it stopped the music)
V.chart = () => U.transport || (U.transport = X.initial({ armed: !!(M.transport && M.transport.rec) }));
V.sectionAtBar = bar => { const s = M.song; let b = 0; for (let k = 0; k < s.sections.length; ++k) { const n = s.sections[k].bars * (s.sections[k].repeat || 1); if (bar < b + n) return k; b += n; } return -1; };
// the scene playing now: the song's section's, the one looping (or launched, waiting for the bar), or (stopped) the
// current scene
V.playingScene = () => {
  const s = M.song, T = M.transport || {};
  if (!V.playing()) return s.curScene | 0;
  if (M.status && M.status.scene >= 0 && s.scenes[M.status.scene]) return M.status.scene;
  if (T.mode === 'SONG') { const k = V.sectionAtBar((T.posSteps || 0) / 16); if (k >= 0) return Math.max(0, E.sceneIndex(s, s.sections[k].scene)); }
  return s.curScene | 0;
};
// a section of scene i, for the song to play it from: the chosen one if it is that scene's, else its first; -1: none
V.sectionOfScene = i => { const s = M.song, id = (s.scenes[i] || {}).id, at = U.arrange.at | 0; if (s.sections[at] && s.sections[at].scene === id) return at; return s.sections.findIndex(x => x.scene === id); };
V.transport = ev => {
  if (ev && ev.type === 'LAUNCH_SCENE' && ev.k == null) ev = Object.assign({}, ev, { k: V.sectionOfScene(ev.i) });
  const r = X.next(V.chart(), ev); U.transport = r.state;
  const locate = x => { if (M.flush) M.flush(); if (M.call) M.call('locate', x); };
  const curScene = i => { if (M.song.curScene !== i && M.song.scenes[i]) Doc.dispatch([O.set(['curScene'], i)], { label: 'SCENE' }); };
  for (const [kind, a, b] of r.effects) {
    switch (kind) {
      case 'mode': if (M.transport) M.transport.mode = a; break; // (always sent: the engine's may have moved since the last status)
      case 'at': U.arrange.at = a; break;
      // the song from section a (playing: from the next bar; stopped: where PLAY starts)
      case 'song': locate(a); break;
      case 'songBar': { const k = V.sectionAtBar(a); if (k >= 0) U.arrange.at = k; locate({ bar: a }); break; }
      // SCENE while the song plays: the scene playing loops, from the next bar
      case 'loopHere': curScene(V.playingScene()); if (M.flush) M.flush(); if (M.call) M.call('loopScene', true); break;
      // PLAY while a scene loops: the song from the next bar, from that scene's section (or the chosen one)
      case 'songFromLoop': { const k = V.sectionOfScene(V.playingScene()), at = k >= 0 ? k : Math.min(U.arrange.at | 0, M.song.sections.length - 1);
        if (at >= 0) { U.arrange.at = at; locate(at); } else if (M.call) M.call('loopScene', false); break; }
      case 'rec': if (M.transport && M.transport.rec !== a) M.transport.rec = a; break;
      case 'play': if (M.start) M.start(); if (M.flush) M.flush(); M.play(); break;
      case 'stop': M.stop(); break;
      case 'allOff': if (M.allOff) M.allOff(); break;
      case 'cur': Doc.dispatch([O.set(['tracks', a, 'cur'], b)], { label: 'PATTERN' }); break;
      case 'queue': if (M.flush) M.flush(); if (M.call) M.call('queuePattern', a, b); break;
      case 'sceneNow': Doc.dispatch(E.sceneNow(M.song, a == null ? M.song.curScene : a), { label: 'SCENE' }); if (M.flush) M.flush(); if (M.call) M.call('launchScene', a == null ? M.song.curScene : a); break;
      case 'curScene': curScene(a); break;
      case 'scene': if (M.flush) M.flush(); if (M.call) M.call('launchScene', a); break;
      case 'locate': U.arrange.at = Math.max(0, M.song.sections.findIndex(x => x.scene === (M.song.scenes[a] || {}).id)); break;
      default: break;
    }
  }
  return r.state;
};
// the engine (or the host) moved the transport: the chart follows
V.followEngine = () => { if (!M.transport) return; const st = V.chart(), now = st.state !== 'STOPPED'; if (now !== !!M.transport.playing) U.transport = X.fromEngine(st, M.transport); };

// ======================================================================= inits: every part has one
V.INIT = {
  song: () => {
    const s = { name: 'UNTITLED', bpm: 120, swing: 50, swingDiv: 16, key: 0, scale: 'MINOR', master: 85, v: 3, sections: [{ scene: 's1', bars: 8 }],
      tracks: Array.from({ length: 8 }, (_, i) => M.newTrack(i, i === 0 ? { name: 'DRUMS', mode: 3, kit: V.INIT.kit() } : { name: ['DRUMS', 'BASS', 'KEYS', 'PAD', 'PERC', 'LEAD', 'VOICE', 'TEXTURE'][i], mode: i === 1 || i === 5 ? 1 : 0, patch: D.initPatch() })),
      scenes: [{ id: 's1', name: 'LOOP', color: 't0', pats: Array(8).fill(0) }], prog: { text: 'i VI III VII', bars: 2 }, perform: { smooth: 'STEP' }, tables: [],
      fx: [{ type: 'HALL', p: [60, 20, 50, 80], ret: 70, sync: 0 }, { type: 'ECHO', p: [50, 40, 50, 20], ret: 60, sync: 1, div: 3 }, { type: 'ENSEMBLE', p: [30, 50, 80, 60], ret: 50, sync: 0 }] };
    s.tracks[4].mode = 3; s.tracks[4].name = 'PERC'; s.tracks[4].kit = V.INIT.kit(); s.tracks[4].patch = D.initPatch();
    return s;
  },
  track: i => { const t = M.newTrack(i, { patch: D.initPatch() }); delete t.mangles; t.inserts = []; delete t.insert; t.patterns = [E.newPattern('A', 16)]; return t; },
  pattern: (name, len) => E.newPattern(name || 'A', len || 16),
  patch: () => D.initPatch(),
  kit: () => Array.from({ length: 8 }, (_, k) => Object.assign(D.initPatch(), { name: 'PAD ' + (k + 1), note: 36 + k })),
  op: () => D.initOp(),
  fx: () => ({ type: 'OFF', p: [50, 50, 50, 50], ret: 70, sync: 0 }),
  insert: () => ({ type: 'OFF', p: [50, 50, 50, 50], steps: 0xFFFF, mix: 100 }),
};
V.clone = o => JSON.parse(JSON.stringify(o));

// ======================================================================= perform: ramps in the engine, or here
V.ramp = (param, value, smooth, local) => {
  L.api('ramp', param, value, smooth);
  if (!M.call && local) { // no engine ramps: set it here
    local.set(value);
  }
};

// ======================================================================= shared drawing
V.tcol = t => G.tc(t);
V.noteName = n => M.noteName(n);
V.keyName = () => M.NOTE_NAMES[M.song.key] + ' ' + M.song.scale;
// a header strip at the top of a page: a title with an icon, then controls laid out from the right
V.header = (r, title, icon, col) => {
  V.headerCol = col || 'g2';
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

// ======================================================================= tracks: 1 to 16, as composed edits
V.maxTracks = () => M.MAX_TRACKS || 16;
V.addTrack = (o) => {
  const s = M.song; if (s.tracks.length >= V.maxTracks()) return K.say('Eight tracks is the most');
  if (Doc.dispatch(E.addTrack(s, o), { label: 'ADD TRACK' })) { V.selectTrack(M.song.tracks.length - 1); K.say('Added ' + V.tr().name); }
};
V.renameTrack = i => window.S88C.exec('track.rename', { t: i });
V.dupTrack = i => { if (Doc.dispatch(E.duplicateTrack(M.song, i), { label: 'DUPLICATE TRACK' })) { V.selectTrack(i + 1); K.say('Duplicated ' + M.song.tracks[i].name); } else K.say('Eight tracks is the most'); };
V.removeTrack = i => { const name = M.song.tracks[i] && M.song.tracks[i].name; if (Doc.dispatch(E.removeTrack(M.song, i), { label: 'REMOVE TRACK' })) { V.selectTrack(Math.min(i, M.song.tracks.length - 1)); K.say('Removed ' + name); } else K.say('A song keeps at least one track'); };
V.moveTrack = (from, to) => { if (Doc.dispatch(E.moveTrack(M.song, from, to), { label: 'MOVE TRACK' })) V.selectTrack(to); };

// ======================================================================= presets, by where you are (one rule)
// presetPicker(context) -> {kind, title, items: [{name, cat, src, rec}]}: only what fits. context: {for: 'kit' | 'pad' |
// 'patch' | 'insert' | 'fx' | 'mangles' | 'grooves', t, slot, pad}; omitted, it is the selected track's sound (a kit
// on a drum track, the pad's sound with a pad chosen, the patch otherwise). Load with the command preset.load.
V.presetPicker = (cx = {}) => {
  const t = cx.t != null ? cx.t : U.track, tr = M.song.tracks[t], drum = tr.mode === 3;
  const want = cx.for || (drum ? (cx.pad != null ? 'pad' : 'kit') : 'patch');
  const users = kind => (L.user[kind] || []).map(u => { try { return Object.assign({ src: 'USER', cat: 'USER' }, typeof u.json === 'string' ? JSON.parse(u.json) : u.json, { name: u.name }); } catch (e) { return null; } }).filter(Boolean);
  // the factory files' own shapes, read as one: an effect's slot (fx), a chain's modes (tracks: 'MONO' ... 'ALL'), a
  // groove's pattern (drums on a drum track, the bass line elsewhere)
  const shape = p => {
    const o = Object.assign({}, p);
    if (!o.slot && o.fx) o.slot = o.fx;
    if (!o.modes && typeof o.tracks === 'string' && o.tracks !== 'ALL') o.modes = [o.tracks];
    if (!o.pattern && (o.drums || o.bass)) { o.pattern = drum ? o.drums : o.bass; o.mode = drum ? 3 : 1; }
    return o;
  };
  const rom = kind => (L.loadPresets(kind) || []).map(p => shape(Object.assign({ src: 'ROM' }, p)));
  const modeOk = p => { const ms = p.modes ? p.modes.map(x => typeof x === 'string' ? ({ POLY: 0, MONO: 1, DRUMS: 3 })[x] : x) : p.mode != null ? [p.mode] : null; return !ms || ms.includes(tr.mode === 2 ? 1 : tr.mode); };
  // a drum sound: every pad of every kit, and the patches filed as drums
  const pads = () => rom('kits').concat(users('kits')).filter(k => Array.isArray(k.kit)).flatMap(k => k.kit.map((q, i) => ({ name: k.name + ' · ' + (q.name || 'PAD ' + (i + 1)), cat: k.name, src: k.src, patch: q })));
  let kind, list;
  if (want === 'kit') { kind = 'kits'; list = rom('kits').concat(users('kits')).filter(p => p.kit); }
  else if (want === 'pad') { kind = 'patches'; list = pads().concat(rom('patches'), users('patches').map(shape)).filter(p => p.patch && (p.cat && (/DRUM|PERC|KIT/i.test(p.cat) || p.name.includes(' · ')))); }
  else if (want === 'patch') { kind = 'patches'; list = rom('patches').concat(users('patches')).filter(p => p.patch && !/^(DRUM|PERC)$/i.test(p.cat || '')); }
  else if (want === 'insert') { kind = 'inserts'; list = rom('inserts').concat(users('inserts')).filter(p => p.insert); }
  else if (want === 'fx') { kind = 'fx'; list = rom('fx').concat(users('fx').map(shape)).filter(p => p.slot); }
  else if (want === 'mangles') { // (a set fits when this track can run every mangle in it; cx.all: the ones that do not too, marked)
    kind = 'mangles'; const can = new Set(D.manglesFor(cx.op != null ? 0 : tr.mode).map(d => d.type)), fits = p => p.mangles.every(m => can.has(m.type));
    list = rom('mangles').concat(users('mangles').map(shape)).filter(p => Array.isArray(p.mangles) && (cx.all || fits(p))).map(p => Object.assign({}, p, { fits: fits(p), kind: typeof p.tracks === 'string' ? p.tracks : Array.isArray(p.modes) && p.modes.length === 1 ? ({ 0: 'POLY', 1: 'MONO', 3: 'DRUMS' })[p.modes[0]] || String(p.modes[0]) : 'ALL' })); }
  else if (want === 'grooves') { kind = 'grooves'; list = rom('grooves').concat(users('grooves').map(shape)).filter(p => p.pattern && Array.isArray(p.pattern.notes) && (p.mode == null || (p.mode === 3) === drum)); }
  else list = [];
  const TITLE = { kit: 'KITS', pad: 'DRUM SOUNDS', patch: 'SOUNDS', insert: 'INSERTS', fx: 'EFFECTS', mangles: 'MANGLE CHAINS', grooves: 'GROOVES' };
  return { kind, for: want, title: TITLE[want] || '', t, items: list.map(p => ({ name: p.name, cat: p.cat || (p.mode != null ? D.MODE_NAME(p.mode) : 'OTHER'), src: p.src, rec: p, fits: p.fits !== false, kind: p.kind })) };
};
// the ops that load a preset: what (a presetPicker item's rec), into where (the same context)
V.presetOps = (cx, rec) => {
  const s = M.song, t = cx.t != null ? cx.t : U.track, tr = s.tracks[t], P = ['tracks', t], ops = [];
  const want = cx.for || (tr.mode === 3 ? (cx.pad != null ? 'pad' : 'kit') : 'patch');
  if (want === 'kit') {
    const kit = rec.kit ? rec.kit.map((p, k) => M.patch(Object.assign({ note: 36 + k }, V.clone(p)))) : V.INIT.kit();
    while (kit.length < 8) kit.push(Object.assign(D.initPatch(), { name: 'PAD ' + (kit.length + 1), note: 36 + kit.length }));
    if (tr.mode !== 3) ops.push(O.set(P.concat('mode'), 3));
    ops.push(O.set(P.concat('kit'), kit.slice(0, 8)));
  } else if (want === 'pad') { const pad = cx.pad != null ? cx.pad : U.pad; ops.push(O.set(P.concat('kit', pad), Object.assign(L.patchFrom(rec), { note: 36 + pad }))); }
  else if (want === 'patch') ops.push(O.set(P.concat('patch'), L.patchFrom(rec)));
  else if (want === 'insert') ops.push(...V.insertOps(t, list => { const l = list.slice(); l[cx.slot || 0] = Object.assign({ on: 1 }, V.clone(rec.insert)); return l; }));
  else if (want === 'fx') { const k = cx.slot || 0; ops.push(...V.fxSlotOps(s, k, Object.assign({ type: 'OFF', p: [50, 50, 50, 50], ret: 70, sync: 0, div: 0, feed: (s.fx[k] || {}).feed || 0 }, V.clone(rec.slot)))); }
  else if (want === 'mangles') { // onto the pattern, or a MANGLE operator's chain (cx.op: as many as it holds)
    if (cx.op != null && V.soundPath) ops.push(O.set(V.soundPath(window.S88C.ctx()).concat('ops', cx.op, 'mangles'), V.clone(rec.mangles || []).slice(0, M.MAX_OP_MANGLES || 2)));
    else ops.push(O.set(P.concat('patterns', tr.cur, 'mangles'), V.clone(rec.mangles || []))); }
  else if (want === 'grooves') {
    const p = tr.cur; ops.push(...E.replacePattern(s, t, p, V.clone(rec.pattern)));
    // a groove that has its tempo and feel (the factory's): the song takes them with it, its swing and what it swings
    // (BLUES's 8ths, HIP HOP's 16ths: the composer's feel, docs/STELLATE88.md 28)
    const feel = rec.feel && L.band && L.band().feelOf ? L.band().feelOf(rec.feel) : null;
    if (rec.bpm >= 20 && rec.bpm <= 300 && rec.bpm !== s.bpm) ops.push(O.set(['bpm'], rec.bpm));
    if (rec.swing >= 50 && rec.swing <= 75 && rec.swing !== s.swing) ops.push(O.set(['swing'], rec.swing));
    const div = feel ? feel.div : rec.swing > 50 ? 16 : null;
    if (div && div !== s.swingDiv) ops.push(O.set(['swingDiv'], div));
  }
  return ops;
};

// A send slot set (its type, a preset, INIT): the slot, and the chain's order with the reverbs last unless it was set by
// hand (song.fxPin; docs/STELLATE88.md 3.1). The slot keeps its FEED.
V.fxSlotOps = (s, k, slot) => {
  const fx = s.fx.map((f, i) => i === k ? slot : f), ops = [];
  if (JSON.stringify(slot) !== JSON.stringify(s.fx[k])) ops.push(O.set(['fx', k], slot));
  if (!s.fxPin) { const want = M.fxReverbLast(fx), now = M.fxOrderOf(s); if (want.join() !== now.join()) ops.push(O.set(['fxOrder'], want)); }
  return ops;
};

// ======================================================================= inserts: up to three a track (or the one)
// track.inserts (0..3, in series, each {type, p, steps, mix, on}) when the engine has it; else track.insert alone.
V.inserts = tr => Array.isArray(tr.inserts) ? tr.inserts : tr.insert && tr.insert.type !== 'OFF' ? [Object.assign({ on: 1 }, tr.insert)] : [];
// the ops that make a track's inserts fn(list): written as inserts, and the first also as insert (the engine reads it)
V.insertOps = (t, fn) => {
  const tr = M.song.tracks[t], list = fn(V.inserts(tr).map(x => Object.assign({}, x))).slice(0, 3);
  const first = list.find(x => x.on !== 0) || V.INIT.insert(), plain = Object.assign({}, first); delete plain.on;
  const ops = [O.set(['tracks', t, 'inserts'], list)];
  if ('insert' in tr && !O.equal(plain, tr.insert)) ops.push(O.set(['tracks', t, 'insert'], Object.assign({ mode: 0 }, plain)));
  return ops;
};
})();
