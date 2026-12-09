// STELLATE 88 page: CHORDS, and the chord lane on ARRANGE. A song has many chord sequences (song.progs); each scene
// picks one (scene.prog; none: the first). On ARRANGE the lane shows each section's chords as blocks: click one to
// edit it under the lane (degree or root, quality, inversion, bass; it plays as you change it; what usually comes
// next), drag its right edge to change its length (in beats), drag it to move it; + adds after; duplicate, delete,
// transpose the sequence, and a menu per section picks its scene's sequence or makes a new one. The CHORDS page opens
// one sequence full width: its chords, a keyboard showing their notes and how the voices move, and a library of named
// sequences. Every action is a command; every edit is ops. The engine reads the first sequence as the one-line chord
// track (song.prog) until it reads sequences itself.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits, H = window.S88Chords, D = window.S88D, L = window.S88L;
const clamp = K.clamp;
const rnd = (r, n) => Math.floor(r() * n);
V.add({ key: 'chords', name: 'CHORDS', icon: 'chord', tip: 'Edit the song\'s chord sequences', draw });

// ======================================================================= helpers
const progIdx = (s, id) => Math.max(0, s.progs.findIndex(x => x.id === id));
V.progOfScene = (s, sc) => s.progs[progIdx(s, sc && sc.prog)] || s.progs[0];
const CP = (p, i) => ['progs', p, 'chords'].concat(i == null ? [] : [i]);
// the one-line chord track the engine reads today follows the first sequence
const sync = (s0, ops) => { const s = O.applyAll(s0, ops), first = s.progs[0]; if (!first) return ops; const text = H.toText(first.chords), bars = clamp(Math.round(((first.chords[0] || {}).beats || 8) / 4), 1, 16);
  return s.prog && s.prog.text === text && s.prog.bars === bars ? ops : ops.concat([O.set(['prog'], { text, bars })]); };
const okChord = (c, a) => !!(c.s.progs[a.p] && c.s.progs[a.p].chords[a.i]);
C.need('chords.chord', okChord, 'a chord of a sequence (p, i)');
const chordArgs = (c, r) => { const ps = c.s.progs.map((x, p) => x.chords.length ? p : -1).filter(p => p >= 0); if (!ps.length) return null; const p = ps[rnd(r, ps.length)]; return { p, i: rnd(r, c.s.progs[p].chords.length) }; };
const progArgs = (c, r) => ({ p: rnd(r, c.s.progs.length) });
const newProgId = s => { const used = new Set(s.progs.map(x => x.id)); let n = s.progs.length + 1; while (used.has('p' + n)) n++; return 'p' + n; };
// the chord, heard: on the selected track (or the first that is not drums), half a second
// the library: the song's own genres first (each its changes as the composer plays them and its style's idioms, in
// the song's key and scale: S88.band.chordLibrary), then the general one. A row
// is a caption ({head}) or a sequence ({name, text, bars, chords?})
let libMemo = { s: null, at: -1, rows: [] };
V.chordLib = s => {
  const at = clamp(U.arrange.at | 0, 0, Math.max(0, s.sections.length - 1));
  if (libMemo.s === s && libMemo.at === at) return libMemo.rows;
  let groups = [];
  try { groups = M.band && typeof M.band.chordLibrary === 'function' && s.band ? M.band.chordLibrary(s, at) : []; } catch (e) { groups = []; }
  const rows = [];
  groups.forEach(g => { if (!g.items.length) return; rows.push({ head: g.genre, tip: 'For ' + g.genre + ': its own changes, then what ' + (g.style || 'its style').toLowerCase() + ' players reach for' }); g.items.forEach(x => rows.push(x)); });
  if (rows.length) rows.push({ head: 'GENERAL', tip: 'The general library' });
  H.LIBRARY.forEach(x => rows.push(x));
  libMemo = { s, at, rows };
  return rows;
};
const libAt = (s, i) => { const x = V.chordLib(s)[i]; return x && !x.head ? x : null; };
const hear = (ch, s) => { try { const t = s.tracks[U.track] && s.tracks[U.track].mode !== 3 ? U.track : Math.max(0, s.tracks.findIndex(x => x.mode !== 3)); const ns = H.spell(ch, s, 60); ns.forEach(n => M.noteOn(t, n, 90)); setTimeout(() => ns.forEach(n => M.noteOff(t, n)), 500); } catch (e) { /* no engine */ } };
// who follows the chords: said when one changes, so it is clear what moved
V.followers = s => { const n = s.tracks.filter(t => t.mode !== 3 && (t.follow || 'DEGREE') !== 'OFF').map(t => t.name); return n.length > 3 ? n.length + ' TRACKS FOLLOW THE NEW CHORD' : n.length ? (n.length > 1 ? n.slice(0, -1).join(', ') + ' AND ' + n[n.length - 1] : n[0]) + (n.length > 1 ? ' FOLLOW' : ' FOLLOWS') + ' THE NEW CHORD' : 'NO TRACK FOLLOWS THE CHORDS'; };
const setChord = (c, a, fields) => { const ch = Object.assign({}, c.s.progs[a.p].chords[a.i], fields); Object.keys(ch).forEach(k => { if (ch[k] === '' || ch[k] == null) delete ch[k]; }); hear(ch, c.s); K.say(V.followers(c.s)); return sync(c.s, [O.set(CP(a.p, a.i), ch)]); };

// ---- tunings (2b.4): the choices a picker shows (the built-ins, then an imported one), and which one is on
V.tuningOpts = (t, first) => (first ? [first] : []).concat(D.TUNINGS.slice(first ? 1 : 0).map((b, i) => !first && i === 0 && M.mts ? { label: 'MTS-ESP: ' + M.mts, tip: 'The DAW\'s tuning, from MTS-ESP' } : { label: b.name, tip: b.tip }), t && D.tuningIndex(t) < 0 ? [{ label: t.name, tip: 'Imported from a Scala file' }] : []);
V.tuningAt = t => !t ? 0 : D.tuningIndex(t) > 0 ? D.tuningIndex(t) : D.TUNINGS.length; // (an imported one: after the built-ins)
const tuningOf = i => i > 0 && i < D.TUNINGS.length ? JSON.parse(JSON.stringify(D.TUNINGS[i].t)) : null;
// a .scl (a new tuning) or a .kbm (laid over the one there): the song's, or the selected track's own
V.importTuning = async where => {
  const f = await L.api('importFile', ['scl', 'kbm']); if (!f || !f.base64) return null;
  const text = atob(f.base64), kbm = /\.kbm$/i.test(f.name || ''), s = M.song, T = where === 'track' ? ['tracks', U.track, 'tuning'] : ['tuning'];
  const now = where === 'track' ? (s.tracks[U.track] || {}).tuning || s.tuning : s.tuning;
  const t = kbm ? D.parseKbm(text, now) : D.parseScl(text, f.name);
  if (!t) { K.say(kbm && !now ? 'A keyboard map needs a scale first: import a .scl' : "Couldn't read " + (f.name || 'the file')); return null; }
  C.exec('tuning.set', { where, t }); K.say((kbm ? 'Mapped ' : 'Tuned to ') + t.name + (where === 'track' ? ' on ' + s.tracks[U.track].name : ''));
  return null;
};

// ======================================================================= the commands
C.defs('global', [
  { id: 'song.tuning', args: { value: 'int' }, label: 'TUNING', short: 'TUNING', noIcon: 'a choice', tip: 'The song\'s tuning: equal, just, meantone, maqam, gamelan or a Scala file',
    get: c => V.tuningAt(c.s.tuning), gen: (c, r) => ({ value: rnd(r, D.TUNINGS.length) }),
    run: (c, a) => { if (a.value >= D.TUNINGS.length) return []; const t = tuningOf(a.value); K.say('The song is in ' + D.TUNINGS[a.value].name + (t && t.keyed ? ' on ' + M.NOTE_NAMES[c.s.key] : '')); return [O.set(['tuning'], t)]; } },
  { id: 'tuning.set', args: { t: 'obj', where: 'str' }, label: 'A TUNING', noIcon: 'internal', when: (c, a) => !!a.t && (a.where !== 'track' || !!c.tr), tip: 'Set a tuning', gen: (c, r) => ({ where: r() < 0.5 ? 'track' : 'song', t: D.parseScl('X\n2\n700.0\n2/1', 'X') }),
    run: (c, a) => [O.set(a.where === 'track' ? ['tracks', c.t, 'tuning'] : ['tuning'], a.t)] },
  { id: 'tuning.import', args: { where: 'str' }, label: 'IMPORT SCALA', short: 'SCL', icon: 'import', tip: 'A Scala file: a scale, or a keyboard map over the tuning there', gen: (c, r) => ({ where: r() < 0.5 ? 'track' : 'song' }),
    run: (c, a) => { V.importTuning(a.where); } },
  { id: 'chord.select', args: { i: 'int', p: 'int' }, label: 'A CHORD', icon: 'chord', requires: ['chords.chord'], tip: (c, a) => okChord(c, a) ? 'Edit ' + H.name(c.s.progs[a.p].chords[a.i], c.s) : '', gen: chordArgs,
    run: (c, a) => { U.chords.p = a.p; U.chords.sel = a.i; hear(c.s.progs[a.p].chords[a.i], c.s); } },
  { id: 'chord.close', args: {}, label: 'CLOSE', icon: 'del', when: () => U.chords.sel >= 0, tip: 'Close the chord editor', gen: () => ({}), run: () => { U.chords.sel = -1; } },
  { id: 'chord.deg', args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'DEGREE', noIcon: 'a choice', requires: ['chords.chord'], tip: 'The chord\'s degree in the song\'s key, or a fixed ROOT', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 8) }) : null; },
    run: (c, a) => a.value >= 7 ? setChord(c, a, { root: H.ROOTS[H.rootPc(c.s.progs[a.p].chords[a.i], c.s)], deg: '' }) : setChord(c, a, { deg: H.DEGREES[a.value], root: '' }) },
  { id: 'chord.root', args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'ROOT', noIcon: 'a choice', requires: ['chords.chord'], tip: 'A fixed root note (it does not follow the key)', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 12) }) : null; }, run: (c, a) => setChord(c, a, { root: H.ROOTS[a.value], deg: '' }) },
  { id: 'chord.q', args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'QUALITY', noIcon: 'a choice', requires: ['chords.chord'], tip: 'The chord\'s quality: major, minor, sevenths, suspended ...', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, H.QUALS.length) }) : null; }, run: (c, a) => setChord(c, a, { q: H.QUALS[a.value] }) },
  { id: 'chord.inv', args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'INVERSION', noIcon: 'a choice', requires: ['chords.chord'], tip: 'Which tone is lowest: root position, first, second, third inversion', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 4) }) : null; }, run: (c, a) => setChord(c, a, { inv: clamp(a.value | 0, 0, 3) }) },
  { id: 'chord.bass', args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'BASS NOTE', noIcon: 'a choice', requires: ['chords.chord'], tip: 'A bass note under the chord (a slash chord), or none', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 13) - 1 }) : null; }, run: (c, a) => setChord(c, a, { bass: a.value >= 0 ? H.ROOTS[a.value] : '' }) },
  { id: 'chord.beats', args: { beats: 'int', i: 'int', p: 'int' }, writes: ['progs', 'prog'], label: 'CHORD LENGTH', noIcon: 'a drag', requires: ['chords.chord'], tip: 'How many beats the chord lasts', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { beats: 1 + rnd(r, 16) }) : null; },
    run: (c, a) => { const b = clamp(Math.round(a.beats), 1, 64); return c.s.progs[a.p].chords[a.i].beats === b ? [] : sync(c.s, [O.set(CP(a.p, a.i).concat('beats'), b)]); } },
  { id: 'chord.add', args: { i: 'int', p: 'int' }, label: 'ADD A CHORD', icon: 'plus', when: (c, a) => !!c.s.progs[a.p] && c.s.progs[a.p].chords.length < 512 && (a.i == null || (a.i >= -1 && a.i < c.s.progs[a.p].chords.length)) /* (not past the sequence's end: one shortened since, by a band path) */, tip: 'Add a chord after this one', gen: (c, r) => { const x = progArgs(c, r); return Object.assign(x, { i: c.s.progs[x.p].chords.length - 1 }); },
    run: (c, a) => { const chs = c.s.progs[a.p].chords, prev = chs[a.i], ch = a.chord || (prev ? H.suggest(prev, c.s)[0] : { deg: 'I', q: H.diatonic('I', c.s), inv: 0, beats: 4 }), at = (a.i == null ? chs.length - 1 : a.i) + 1; U.chords.p = a.p; U.chords.sel = at; hear(ch, c.s); return sync(c.s, [O.insert(CP(a.p), at, ch)]); } },
  { id: 'chord.suggest', args: { chord: 'obj', i: 'int', p: 'int' }, label: 'WHAT COMES NEXT', icon: 'star', when: (c, a) => okChord(c, a) && !!a.chord, tip: (c, a) => a.chord ? 'Add ' + H.name(a.chord, c.s) + ' after this one' : '', gen: (c, r) => { const x = chordArgs(c, r); if (!x) return null; const sg = H.suggest(c.s.progs[x.p].chords[x.i], c.s); return Object.assign(x, { chord: sg[rnd(r, sg.length)] }); },
    run: (c, a) => C.get('chord.add').run(c, a) },
  { id: 'chord.dup', args: { i: 'int', p: 'int' }, label: 'DUPLICATE THE CHORD', icon: 'dup', when: (c, a) => okChord(c, a) && c.s.progs[a.p].chords.length < 512, tip: 'The same chord again, after it', gen: chordArgs, run: (c, a) => { U.chords.sel = a.i + 1; return sync(c.s, [O.insert(CP(a.p), a.i + 1, O.clone(c.s.progs[a.p].chords[a.i]))]); } },
  { id: 'chord.remove', args: { i: 'int', p: 'int' }, writes: ['progs', 'prog'], label: 'DELETE THE CHORD', icon: 'trash', requires: ['chords.chord'], tip: 'Take the chord out of the sequence', gen: chordArgs, run: (c, a) => { U.chords.sel = Math.min(a.i, c.s.progs[a.p].chords.length - 2); return sync(c.s, [O.remove(CP(a.p), a.i)]); } },
  { id: 'chord.move', args: { i: 'int', p: 'int', to: 'int' }, label: 'MOVE A CHORD', icon: 'hand', when: (c, a) => okChord(c, a) && a.to >= 0 && a.to < c.s.progs[a.p].chords.length && a.to !== a.i, tip: 'Drag a chord to another place in the sequence', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { to: rnd(r, c.s.progs[x.p].chords.length) }) : null; },
    run: (c, a) => { U.chords.sel = a.to; return sync(c.s, [O.move(CP(a.p), a.i, 1, a.to)]); } },
  { id: 'prog.transpose', args: { d: 'int', p: 'int' }, label: 'TRANSPOSE THE SEQUENCE', icon: (c, a) => a.d < 0 ? 'down' : 'up', when: (c, a) => !!c.s.progs[a.p] && c.s.progs[a.p].chords.length > 0, tip: (c, a) => 'Every chord of the sequence a step ' + (a.d < 0 ? 'down' : 'up') + '', gen: (c, r) => Object.assign(progArgs(c, r), { d: r() < 0.5 ? -1 : 1 }),
    run: (c, a) => sync(c.s, c.s.progs[a.p].chords.map((ch, i) => { const n = Object.assign({}, ch); if (n.root) n.root = H.ROOTS[(H.ROOTS.indexOf(String(n.root).toUpperCase().replace('B', '')) + a.d + 12) % 12] || n.root; else { const m = /^(b|#)?(.+)$/.exec(n.deg || 'I'), d = (H.DEGREES.indexOf(m[2]) + a.d + 7) % 7; n.deg = (m[1] || '') + H.DEGREES[d]; n.q = H.diatonic(H.DEGREES[d], c.s) === 'MIN' && n.q === 'MAJ' ? 'MIN' : H.diatonic(H.DEGREES[d], c.s) === 'MAJ' && n.q === 'MIN' ? 'MAJ' : n.q; } return O.set(CP(a.p, i), n); })) },
  { id: 'prog.new', args: {}, label: 'A NEW SEQUENCE', icon: 'newdoc', when: c => c.s.progs.length < 64, tip: 'A new chord sequence (I IV V I to start)', gen: () => ({}),
    run: (c, a) => { const id = newProgId(c.s), lib = a.lib != null ? libAt(c.s, a.lib) : null, chords = lib ? (lib.genre && lib.chords ? O.clone(lib.chords) : H.fromText(lib.text, lib.bars, c.s)) : H.fromText('I IV V I', 1, c.s); U.chords.p = c.s.progs.length; U.chords.sel = -1;
      const ops = [O.insert(['progs'], c.s.progs.length, { id, name: lib ? (lib.genre ? lib.name : lib.name.split(':')[0]).slice(0, 24) : 'SEQUENCE ' + (c.s.progs.length + 1), chords })];
      if (a.scene != null && c.s.scenes[a.scene]) ops.push(O.set(['scenes', a.scene, 'prog'], id)); return ops; } },
  { id: 'prog.library', args: { lib: 'int' }, label: (c, a) => (libAt(c.s, a.lib) || {}).name || 'A SEQUENCE', icon: 'star', when: (c, a) => !!libAt(c.s, a.lib) && c.s.progs.length < 64, tip: (c, a) => libAt(c.s, a.lib) ? 'A new sequence: ' + libAt(c.s, a.lib).text : '',
    gen: (c, r) => { const ok = V.chordLib(c.s).map((x, i) => x.head ? -1 : i).filter(i => i >= 0); return { lib: ok[rnd(r, ok.length)] }; }, run: (c, a) => C.get('prog.new').run(c, a) },
  { id: 'prog.dup', args: { p: 'int' }, label: 'DUPLICATE THE SEQUENCE', icon: 'dup', when: (c, a) => !!c.s.progs[a.p] && c.s.progs.length < 64, tip: 'Copy this sequence', gen: progArgs,
    run: (c, a) => { const x = O.clone(c.s.progs[a.p]); x.id = newProgId(c.s); x.name = (x.name.slice(0, 21) + ' 2'); U.chords.p = c.s.progs.length; return [O.insert(['progs'], c.s.progs.length, x)]; } },
  { id: 'prog.rename', args: { p: 'int' }, label: 'RENAME THE SEQUENCE', icon: 'rename', when: (c, a) => !!c.s.progs[a.p], tip: 'Rename the sequence', prompt: { title: 'RENAME SEQUENCE', text: "The sequence's name:", value: (c, a) => c.s.progs[a.p].name, max: 24 }, gen: (c, r) => Object.assign(progArgs(c, r), { value: 'SEQ ' + rnd(r, 99) }),
    run: (c, a) => [O.set(['progs', a.p, 'name'], String(a.value).slice(0, 24))] },
  { id: 'prog.remove', args: { p: 'int' }, label: 'DELETE THE SEQUENCE', icon: 'trash', when: (c, a) => !!c.s.progs[a.p] && c.s.progs.length > 1, tip: 'Delete the sequence', gen: progArgs,
    run: (c, a) => { const id = c.s.progs[a.p].id; U.chords.p = 0; U.chords.sel = -1; return sync(c.s, c.s.scenes.map((sc, k) => sc.prog === id ? O.set(['scenes', k, 'prog'], undefined) : null).filter(Boolean).concat([O.remove(['progs'], a.p)])); } },
  { id: 'scene.prog', args: { k: 'int', p: 'int' }, label: 'THE SCENE\'S CHORDS', icon: 'chord', when: (c, a) => !!c.s.scenes[a.k] && !!c.s.progs[a.p], tip: (c, a) => 'This scene plays ' + ((c.s.progs[a.p] || {}).name || '') + '', gen: (c, r) => ({ k: rnd(r, c.s.scenes.length), p: rnd(r, c.s.progs.length) }),
    run: (c, a) => { const id = c.s.progs[a.p].id; return (c.s.scenes[a.k].prog || c.s.progs[0].id) === id ? [] : [O.set(['scenes', a.k, 'prog'], id)]; } },
  { id: 'menu.sceneProg', args: {}, label: 'CHORDS FOR THIS SCENE', icon: 'chord', tip: 'Choose the chord sequence this scene plays', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'chords.pick', args: { value: 'int' }, label: 'A SEQUENCE', noIcon: 'a choice', tip: 'The sequence to edit', get: () => U.chords.p, gen: (c, r) => ({ value: rnd(r, c.s.progs.length) }), run: (c, a) => { U.chords.p = clamp(a.value | 0, 0, M.song.progs.length - 1); U.chords.sel = -1; } },
]);

// ======================================================================= the editor of one chord: a strip
V.chordEditor = (x, y, w) => {
  const s = M.song, p = U.chords.p, pr = s.progs[p], i = U.chords.sel, ch = pr && pr.chords[i];
  if (!ch) return 0;
  const A = { p, i }, f = K.flow(x, y, 4);
  G.fill(x - 2, y - 2, w + 4, 46, 'g12'); G.frame(x - 2, y - 2, w + 4, 46, 'g6');
  K.label('ch.name', f.take(76), y + 9, 74, H.name(ch, s), 'ink', 'head');
  const degV = ch.root ? 7 : Math.max(0, H.DEGREES.indexOf(String(ch.deg || 'I').replace(/^[b#]/, '')));
  K.pick('ch.deg', f.take(76), y, 76, 18, { cmd: 'chord.deg', args: A, opts: H.DEGREES.concat(['ROOT']), get: () => degV, set: v => C.exec('chord.deg', Object.assign({ value: v }, A)), tip: C.tipOf('chord.deg') });
  if (ch.root) K.pick('ch.root', f.take(54), y, 54, 18, { cmd: 'chord.root', args: A, opts: H.ROOTS, get: () => Math.max(0, H.ROOTS.indexOf(String(ch.root).toUpperCase())), set: v => C.exec('chord.root', Object.assign({ value: v }, A)), tip: C.tipOf('chord.root'), cols: 2 });
  K.pick('ch.q', f.take(80), y, 80, 18, { cmd: 'chord.q', args: A, opts: H.QUALS, get: () => Math.max(0, H.QUALS.indexOf(ch.q)), set: v => C.exec('chord.q', Object.assign({ value: v }, A)), tip: C.tipOf('chord.q'), cols: 3 });
  K.pick('ch.inv', f.take(72), y, 72, 18, { cmd: 'chord.inv', args: A, opts: ['ROOT POS', '1ST INV', '2ND INV', '3RD INV'], get: () => ch.inv | 0, set: v => C.exec('chord.inv', Object.assign({ value: v }, A)), tip: C.tipOf('chord.inv'), short: v => ['ROOT', '1ST', '2ND', '3RD'][v] });
  K.pick('ch.bass', f.take(70), y, 70, 18, { cmd: 'chord.bass', args: A, label: 'BASS', opts: [{ label: '—', tip: 'No bass note' }].concat(H.ROOTS), get: () => ch.bass ? H.ROOTS.indexOf(String(ch.bass).toUpperCase()) + 1 : 0, set: v => C.exec('chord.bass', Object.assign({ value: v - 1 }, A)), tip: C.tipOf('chord.bass'), cols: 2 });
  K.field('ch.beats', f.take(84), y, 84, 18, { cmd: 'chord.beats', args: A, label: 'BEATS', get: () => ch.beats, set: v => C.exec('chord.beats', Object.assign({ beats: v }, A)), min: 1, max: 64, def: 4, tip: C.tipOf('chord.beats') });
  for (const [id, cmd, args] of [['ch.add', 'chord.add', A], ['ch.dup', 'chord.dup', A], ['ch.del', 'chord.remove', A], ['ch.tdn', 'prog.transpose', { p, d: -1 }], ['ch.tup', 'prog.transpose', { p, d: 1 }], ['ch.x', 'chord.close', {}]])
    if (f.x + 22 <= x + w) K.button(id, f.take(22), y, 22, 18, { cmd, args, label: '' });
  // what usually comes next
  const g = K.flow(x, y + 22, 3);
  K.label('ch.nxt', g.take(70), y + 31, 68, 'NEXT:', 'g4', 'small');
  H.suggest(ch, s).slice(0, 6).forEach((sg, k) => { const nm = H.name(sg, s), bw = Math.ceil(G.tw(nm, 'ui')) + 12; if (g.x + bw > x + w) return; K.button('ch.sg' + k, g.take(bw), y + 22, bw, 18, { cmd: 'chord.suggest', args: Object.assign({ chord: sg }, A), label: nm, icon: null, tip: 'Add ' + nm + ' after this one' }); });
  return 48;
};

// ======================================================================= the chord lane on ARRANGE
// sections: [{k, start (bars), bars}], bx(bar) -> x; returns nothing, draws blocks in the timeline's viewport
V.chordLane = (x, y, h, gx, gw, labW, bx, bw, b0, visBars, hwheel, vwheel) => {
  const s = M.song, starts = []; { let b = 0; s.sections.forEach(sec => { starts.push(b); b += sec.bars * (sec.repeat || 1); }); }
  G.fill(x + 6, y, labW + gw - 6, h, 'well2');
  G.icon('chord', x + 10, y + h / 2 - 6, 'amber', 'amber'); K.label('song.chordl', x + 26, y + h / 2, labW - 30, 'CHORDS', 'wellText', 'small');
  const blocks = [];
  G.clip(gx, y, gw, h);
  s.sections.forEach((sec, k) => {
    const sc = E.sceneOf(s, k), pr = V.progOfScene(s, sc), p = s.progs.indexOf(pr), len = sec.bars * (sec.repeat || 1) * 4;
    if (!pr || !pr.chords.length) return;
    for (let beat = 0, i = 0; beat < len; i = (i + 1) % pr.chords.length) {
      const ch = pr.chords[i], b = Math.min(ch.beats, len - beat), x0 = bx(starts[k] + beat / 4), ww = b * bw / 4;
      const first = beat < pr.chords.reduce((a, q) => a + q.beats, 0), sel = U.chords.p === p && U.chords.sel === i && first;
      if (x0 + ww >= gx && x0 <= gx + gw) {
        G.fill(x0 + 1, y + 3, ww - 2, h - 6, sel ? 'select' : first ? (i % 2 ? 'wellLine2' : 'wellBar') : 'wellLine'); G.fill(x0, y + 3, 1, h - 6, 'amber');
        if (first) G.fill(x0 + ww - 3, y + 6, 2, h - 12, 'wellText'); // the length handle
        const nm = H.name(ch, s), f = G.tw(nm, 'ui') <= ww - 6 ? 'ui' : 'small', vx = Math.max(x0 + 3, gx + 2);
        if (G.tw(nm, f) <= Math.min(x0 + ww, gx + gw) - vx - 2) G.text(vx, y + h / 2, nm, sel ? 'white' : 'wellHi', f);
        blocks.push({ k, p, i, x0, ww, first });
      }
      beat += b; if (beat >= len) break;
    }
  });
  G.unclip();
  const at = mx => blocks.find(b => mx >= b.x0 && mx < b.x0 + b.ww);
  K.region(gx, y, gw, h, { id: 'song.chords', cursor: 'finger', cmds: ['chord.select', 'chord.beats', 'chord.move', 'menu.sceneProg', 'arrange.scroll'],
    tip: 'Each section\'s chords. Click one to edit it',
    down: (mx, my) => {
      const b = at(mx), d = K.drag; if (!b) return;
      if (K.mouse.alt) { const sc = E.sceneOf(s, b.k), k = s.scenes.indexOf(sc); const items = s.progs.map((q, p) => ({ cmd: 'scene.prog', args: { k, p } , label: q.name })).concat([{ sep: true }, { cmd: 'prog.new', args: { scene: k }, label: 'A NEW SEQUENCE' }]);
        C.exec('menu.sceneProg', { open: () => K.openMenu('song.progmenu', mx, my + 6, 180, items.map(it => it.sep ? it : Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => { const it = items[i]; if (it && it.cmd) C.exec(it.cmd, it.args); }, 1, 'scene.prog') }); return; }
      C.exec('chord.select', { p: b.p, i: b.i }); d.b = b; d.mode = mx > b.x0 + b.ww - 6 && b.first ? 'len' : 'move'; d.beats0 = s.progs[b.p].chords[b.i].beats; d.h.cursorDrag = d.mode === 'len' ? 'ew' : 'hand';
    },
    move: mx => { const d = K.drag; if (!d.b || !d.moved) return; const merge = { merge: 'drag:' + d.t0 };
      if (d.mode === 'len') C.exec('chord.beats', { p: d.b.p, i: d.b.i, beats: d.beats0 + Math.round((mx - d.x0) / (bw / 4)) }, merge);
      else { const t = at(mx); if (t && t.p === d.b.p && t.i !== d.b.i) { C.exec('chord.move', { p: d.b.p, i: d.b.i, to: t.i }, merge); d.b = Object.assign({}, d.b, { i: t.i }); } } },
    wheel: vwheel, hwheel });
};

// ======================================================================= the CHORDS page
function draw(r) {
  const s = M.song; U.chords.p = clamp(U.chords.p, 0, s.progs.length - 1);
  const p = U.chords.p, pr = s.progs[p], c = V.header(r, 'CHORDS', 'chord');
  K.pick('ch.pick', r.x + 140, r.y + 4, 220, 18, Object.assign(C.bind('chords.pick'), { opts: s.progs.map(q => q.name), label: undefined, short: v => String(s.progs[v].name).slice(0, 10) }));
  const hb = K.flow(r.x + 366, r.y + 4, 4);
  for (const [id, cmd, args] of [['ch.new', 'prog.new', {}], ['ch.pdup', 'prog.dup', { p }], ['ch.ren', 'prog.rename', { p }], ['ch.pdel', 'prog.remove', { p }], ['ch.ptdn', 'prog.transpose', { p, d: -1 }], ['ch.ptup', 'prog.transpose', { p, d: 1 }]]) K.button(id, hb.take(24), r.y + 4, 24, 18, { cmd, args, label: '' });
  const used = s.scenes.filter(sc => (sc.prog || s.progs[0].id) === pr.id).map(sc => sc.name);
  K.elide('ch.used', hb.x + 6, r.y + 13, r.x + r.w - hb.x - 12, used.length ? 'PLAYED BY ' + used.join(', ') : 'NO SCENE PLAYS IT', 'g11', 'small');
  // the library, on the left
  const lw = 190, lx = c.x + 6;
  K.label('ch.libl', lx, c.y + 6, lw, 'START FROM', 'g4', 'small');
  const lib = V.chordLib(s);
  K.list('ch.lib', lx, c.y + 14, lw, c.h - 20, { n: lib.length, rowH: 30, cmd: 'prog.library',
    draw: (i, x, y, w, h, hv, sel) => { const L = lib[i];
      if (L.head) { G.fill(x, y, w, h, 'g4'); K.elide('ch.lh' + i, x + 6, y + h / 2, w - 12, L.head, 'white', 'head'); return; }
      K.elide('ch.ln' + i, x + 6, y + 10, w - 12, L.name, sel ? 'white' : 'ink'); K.elide('ch.lt' + i, x + 6, y + 22, w - 12, L.text, sel ? 'white' : 'g5', 'small'); },
    click: i => { if (!lib[i].head) C.exec('prog.library', { lib: i }); }, tip: i => lib[i].head ? lib[i].tip : C.tipOf('prog.library', { lib: i }) });
  // the sequence: its chords as blocks, as long as their beats
  const ex = lx + lw + 10, ew = c.x + c.w - 6 - ex, total = Math.max(16, pr.chords.reduce((a, q) => a + q.beats, 0)), bw = ew / total * 4;
  let y = c.y;
  K.pick('ch.tuning', ex + ew - 80 - 6 - 30 - 4 - 160, y, 160, 16, Object.assign(C.bind('song.tuning', {}, { label: 'TUNING', lw: 50 }), { opts: V.tuningOpts(s.tuning), menuW: 160 }));
  K.button('ch.scl', ex + ew - 80 - 6 - 30, y, 30, 16, { cmd: 'tuning.import', args: { where: 'song' }, label: 'SCL', icon: null, font: 'small' });
  K.label('ch.seq', ex, y + 6, Math.min(300, ew - 310), pr.name + ' · ' + pr.chords.length + ' CHORDS · ' + Math.round(pr.chords.reduce((a, q) => a + q.beats, 0) / 4 * 10) / 10 + ' BARS', 'g3', 'small');
  K.button('ch.addend', ex + ew - 80, y, 80, 16, { cmd: 'chord.add', args: { p, i: pr.chords.length - 1 }, label: 'CHORD', primary: true, font: 'small' });
  y += 20;
  const by = y, bh = 40;
  G.well(ex, by, ew, bh, 'well2');
  let beat = 0; const blocks = [];
  pr.chords.forEach((ch, i) => { const x0 = ex + beat * bw / 4, ww = ch.beats * bw / 4, sel = U.chords.sel === i; G.fill(x0 + 1, by + 2, ww - 2, bh - 4, sel ? 'select' : i % 2 ? 'wellLine2' : 'wellBar'); G.fill(x0, by + 2, 1, bh - 4, 'amber'); G.fill(x0 + ww - 3, by + 8, 2, bh - 16, 'wellText');
    K.elide('ch.b' + i, x0 + 4, by + bh / 2, ww - 8, H.name(ch, s), sel ? 'white' : 'wellHi', 'ui'); blocks.push({ p, i, x0, ww, first: true }); beat += ch.beats; });
  const at = mx => blocks.find(b => mx >= b.x0 && mx < b.x0 + b.ww);
  K.region(ex, by, ew, bh, { id: 'ch.blocks', cursor: 'finger', cmds: ['chord.select', 'chord.beats', 'chord.move'], tip: 'Click a chord to edit it',
    down: mx => { const b = at(mx), d = K.drag; if (!b) return; C.exec('chord.select', { p, i: b.i }); d.b = b; d.mode = mx > b.x0 + b.ww - 6 ? 'len' : 'move'; d.beats0 = pr.chords[b.i].beats; },
    move: mx => { const d = K.drag; if (!d.b || !d.moved) return; const merge = { merge: 'drag:' + d.t0 }; if (d.mode === 'len') C.exec('chord.beats', { p, i: d.b.i, beats: d.beats0 + Math.round((mx - d.x0) / (bw / 4)) }, merge); else { const t = at(mx); if (t && t.i !== d.b.i) { C.exec('chord.move', { p, i: d.b.i, to: t.i }, merge); d.b = Object.assign({}, d.b, { i: t.i }); } } } });
  y += bh + 8;
  if (U.chords.p === p && U.chords.sel >= 0) y += V.chordEditor(ex, y, ew) + 4;
  // who follows the chords: a chip a pitched track (amber: the chords move it), and the way to make them all follow
  { const pitched = s.tracks.map((t, i) => t.mode !== 3 ? i : -1).filter(i => i >= 0), un = V.unfollowing(s);
    K.label('ch.fl', ex, y + 9, 56, 'FOLLOW', un.length === pitched.length ? 'recDk' : 'g3', 'small');
    const bwid = un.length ? 168 : 0, cw = Math.min(70, Math.floor((ew - 60 - bwid - 6) / Math.max(1, pitched.length)) - 2);
    pitched.forEach((t, k) => { const tr = s.tracks[t], fo = tr.follow || 'DEGREE';
      K.menuButton('ch.f' + t, ex + 58 + k * (cw + 2), y, cw, 18, { cmd: 'menu.follow', icon: null, label: G.fit(tr.name, cw - 8, 'small'), on: fo !== 'OFF', col: 'amber', ink: 'ink', inkOff: 'g6', font: 'small', menuW: 210,
        tip: tr.name + (fo !== 'OFF' ? ' follows the chords: ' + fo : ' does not follow the chords'), items: () => V.followItems(t) }); });
    if (un.length) K.button('ch.adopt', ex + ew - bwid, y, bwid, 18, { cmd: 'follow.adopt', args: {}, icon: 'chord', face: 'amber', font: 'small', label: 'MAKE THEM FOLLOW' });
    y += 24; }
  // the keyboard: each chord's notes, voice-led, and how the voices move from one to the next
  const ky = y, kh = c.y + c.h - 6 - ky, lo = 36, hi = 84, rows = hi - lo, rh = kh / rows, kw = 22;
  G.well(ex, ky, ew, kh, 'well');
  for (let n = lo; n < hi; ++n) { const yy = ky + kh - (n - lo + 1) * rh, blk = [1, 3, 6, 8, 10].includes(n % 12); G.fill(ex, yy, kw, rh, blk ? 'g2' : 'g12'); if (n % 12 === 0) { G.fill(ex + kw, yy + rh - 1, ew - kw, 1, 'wellLine2'); K.label('ch.k' + n, ex + 2, yy + rh / 2, kw - 3, 'C' + (n / 12 - 1), blk ? 'white' : 'ink', 'small'); } }
  const voiced = H.voiceLead(pr.chords, s); let b2 = 0, prev = null;
  pr.chords.forEach((ch, i) => {
    const x0 = ex + kw + b2 * (ew - kw) / Math.max(1, total), ww = ch.beats * (ew - kw) / Math.max(1, total), ns = voiced[i];
    ns.forEach(n => { if (n < lo || n >= hi) return; const yy = Math.round(ky + kh - (n - lo + 1) * rh); G.fill(Math.round(x0 + 2), yy, Math.max(2, Math.round(ww - 4)), Math.max(2, Math.round(rh - 1)), U.chords.sel === i ? 'select' : 't' + (i % 8)); });
    if (prev) ns.forEach((n, k) => { const m = prev.ns[Math.min(k, prev.ns.length - 1)]; if (n === m || n < lo || n >= hi || m < lo || m >= hi) return; G.line(Math.round(prev.x1 - 2), Math.round(ky + kh - (m - lo + 0.5) * rh), Math.round(x0 + 2), Math.round(ky + kh - (n - lo + 0.5) * rh), 'wellText', 1); });
    prev = { ns, x1: x0 + ww }; b2 += ch.beats;
  });
  K.region(ex, ky, ew, kh, { id: 'ch.keys', tip: 'The voicing of each chord' });
}
})();
