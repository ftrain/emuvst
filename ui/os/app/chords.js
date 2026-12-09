// STELLATE 88 core: CHORDS (spec 48). The song's chord sequences and tunings, and every command that edits them, with
// the logic under them: no drawing. HI-RES draws them in views/v-chords.js (and the lane on ARRANGE), LO-RES in
// lores/lo-chords.js; any other surface runs the same commands by name (C.describe, C.act). What the pages share is on
// window.S88App (A): the screen's V reads through to it.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, A = window.S88App, U = window.S88State.U, C = window.S88C, O = window.S88Ops, H = window.S88Chords, D = window.S88D, L = window.S88L;
const clamp = Host.clamp;
const rnd = (r, n) => Math.floor(r() * n);

// ======================================================================= helpers
const progIdx = (s, id) => Math.max(0, s.progs.findIndex(x => x.id === id));
A.progOfScene = (s, sc) => s.progs[progIdx(s, sc && sc.prog)] || s.progs[0];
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
A.chordLib = s => {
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
const libAt = (s, i) => { const x = A.chordLib(s)[i]; return x && !x.head ? x : null; };
const hear = (ch, s) => { try { const t = s.tracks[U.track] && s.tracks[U.track].mode !== 3 ? U.track : Math.max(0, s.tracks.findIndex(x => x.mode !== 3)); const ns = H.spell(ch, s, 60); ns.forEach(n => M.noteOn(t, n, 90)); setTimeout(() => ns.forEach(n => M.noteOff(t, n)), 500); } catch (e) { /* no engine */ } };
// who follows the chords: said when one changes, so it is clear what moved
A.followers = s => { const n = s.tracks.filter(t => t.mode !== 3 && (t.follow || 'DEGREE') !== 'OFF').map(t => t.name); return n.length > 3 ? n.length + ' TRACKS FOLLOW THE NEW CHORD' : n.length ? (n.length > 1 ? n.slice(0, -1).join(', ') + ' AND ' + n[n.length - 1] : n[0]) + (n.length > 1 ? ' FOLLOW' : ' FOLLOWS') + ' THE NEW CHORD' : 'NO TRACK FOLLOWS THE CHORDS'; };
const setChord = (c, a, fields) => { const ch = Object.assign({}, c.s.progs[a.p].chords[a.i], fields); Object.keys(ch).forEach(k => { if (ch[k] === '' || ch[k] == null) delete ch[k]; }); hear(ch, c.s); Host.say(A.followers(c.s)); return sync(c.s, [O.set(CP(a.p, a.i), ch)]); };

// ---- tunings (2b.4): the choices a picker shows (the built-ins, then an imported one), and which one is on
A.tuningOpts = (t, first) => (first ? [first] : []).concat(D.TUNINGS.slice(first ? 1 : 0).map((b, i) => !first && i === 0 && M.mts ? { label: 'MTS-ESP: ' + M.mts, tip: 'The DAW\'s tuning, from MTS-ESP' } : { label: b.name, tip: b.tip }), t && D.tuningIndex(t) < 0 ? [{ label: t.name, tip: 'Imported from a Scala file' }] : []);
A.tuningAt = t => !t ? 0 : D.tuningIndex(t) > 0 ? D.tuningIndex(t) : D.TUNINGS.length; // (an imported one: after the built-ins)
const tuningOf = i => i > 0 && i < D.TUNINGS.length ? JSON.parse(JSON.stringify(D.TUNINGS[i].t)) : null;
// a .scl (a new tuning) or a .kbm (laid over the one there): the song's, or the selected track's own
A.importTuning = async where => {
  const f = await L.api('importFile', ['scl', 'kbm']); if (!f || !f.base64) return null;
  const text = atob(f.base64), kbm = /\.kbm$/i.test(f.name || ''), s = M.song, T = where === 'track' ? ['tracks', U.track, 'tuning'] : ['tuning'];
  const now = where === 'track' ? (s.tracks[U.track] || {}).tuning || s.tuning : s.tuning;
  const t = kbm ? D.parseKbm(text, now) : D.parseScl(text, f.name);
  if (!t) { Host.say(kbm && !now ? 'A keyboard map needs a scale first: import a .scl' : "Couldn't read " + (f.name || 'the file')); return null; }
  C.exec('tuning.set', { where, t }); Host.say((kbm ? 'Mapped ' : 'Tuned to ') + t.name + (where === 'track' ? ' on ' + s.tracks[U.track].name : ''));
  return null;
};

// ======================================================================= the commands
C.defs('global', [
  { id: 'song.tuning', args: { value: 'int' }, label: 'TUNING', short: 'TUNING', noIcon: 'a choice', tip: 'The song\'s tuning: equal, just, meantone, maqam, gamelan or a Scala file',
    get: c => A.tuningAt(c.s.tuning), gen: (c, r) => ({ value: rnd(r, D.TUNINGS.length) }),
    run: (c, a) => { if (a.value >= D.TUNINGS.length) return []; const t = tuningOf(a.value); Host.say('The song is in ' + D.TUNINGS[a.value].name + (t && t.keyed ? ' on ' + M.NOTE_NAMES[c.s.key] : '')); return [O.set(['tuning'], t)]; } },
  { id: 'tuning.set', args: { t: 'obj', where: 'str' }, label: 'A TUNING', noIcon: 'internal', when: (c, a) => !!a.t && (a.where !== 'track' || !!c.tr), tip: 'Set a tuning', gen: (c, r) => ({ where: r() < 0.5 ? 'track' : 'song', t: D.parseScl('X\n2\n700.0\n2/1', 'X') }),
    run: (c, a) => [O.set(a.where === 'track' ? ['tracks', c.t, 'tuning'] : ['tuning'], a.t)] },
  { id: 'tuning.import', args: { where: 'str' }, label: 'IMPORT SCALA', short: 'SCL', icon: 'import', tip: 'A Scala file: a scale, or a keyboard map over the tuning there', gen: (c, r) => ({ where: r() < 0.5 ? 'track' : 'song' }),
    run: (c, a) => { A.importTuning(a.where); } },
  { id: 'chord.select', args: { i: 'int', p: 'int' }, label: 'A CHORD', icon: 'chord', requires: ['chords.chord'], tip: (c, a) => okChord(c, a) ? 'Edit ' + H.name(c.s.progs[a.p].chords[a.i], c.s) : '', gen: chordArgs,
    run: (c, a) => { U.chords.p = a.p; U.chords.sel = a.i; hear(c.s.progs[a.p].chords[a.i], c.s); } },
  { id: 'chord.close', args: {}, label: 'CLOSE', icon: 'del', when: () => U.chords.sel >= 0, tip: 'Close the chord editor', gen: () => ({}), run: () => { U.chords.sel = -1; } },
  { id: 'chord.deg', get: (c, a) => { const ch = (c.s.progs[a.p].chords[a.i] || {}); return ch.root ? 7 : Math.max(0, H.DEGREES.indexOf(String(ch.deg || 'I').replace(/^[b#]/, ''))); }, opts: () => H.DEGREES.concat(['ROOT']), args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'DEGREE', noIcon: 'a choice', requires: ['chords.chord'], tip: 'The chord\'s degree in the song\'s key, or a fixed ROOT', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 8) }) : null; },
    run: (c, a) => a.value >= 7 ? setChord(c, a, { root: H.ROOTS[H.rootPc(c.s.progs[a.p].chords[a.i], c.s)], deg: '' }) : setChord(c, a, { deg: H.DEGREES[a.value], root: '' }) },
  { id: 'chord.root', get: (c, a) => Math.max(0, H.ROOTS.indexOf(String((c.s.progs[a.p].chords[a.i] || {}).root || '').toUpperCase())), opts: () => H.ROOTS, args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'ROOT', noIcon: 'a choice', requires: ['chords.chord'], tip: 'A fixed root note (it does not follow the key)', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 12) }) : null; }, run: (c, a) => setChord(c, a, { root: H.ROOTS[a.value], deg: '' }) },
  { id: 'chord.q', get: (c, a) => Math.max(0, H.QUALS.indexOf((c.s.progs[a.p].chords[a.i] || {}).q)), opts: () => H.QUALS, args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'QUALITY', noIcon: 'a choice', requires: ['chords.chord'], tip: 'The chord\'s quality: major, minor, sevenths, suspended ...', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, H.QUALS.length) }) : null; }, run: (c, a) => setChord(c, a, { q: H.QUALS[a.value] }) },
  { id: 'chord.inv', get: (c, a) => (c.s.progs[a.p].chords[a.i] || {}).inv | 0, opts: () => ['ROOT POS', '1ST INV', '2ND INV', '3RD INV'], args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'INVERSION', noIcon: 'a choice', requires: ['chords.chord'], tip: 'Which tone is lowest: root position, first, second, third inversion', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 4) }) : null; }, run: (c, a) => setChord(c, a, { inv: clamp(a.value | 0, 0, 3) }) },
  { id: 'chord.bass', get: (c, a) => { const b = (c.s.progs[a.p].chords[a.i] || {}).bass; return b ? H.ROOTS.indexOf(String(b).toUpperCase()) : -1; }, opts: () => [{ label: '—', tip: 'No bass note', value: -1 }].concat(H.ROOTS.map((n, k) => ({ label: n, value: k }))), args: { i: 'int', p: 'int', value: 'int' }, writes: ['progs', 'prog'], label: 'BASS NOTE', noIcon: 'a choice', requires: ['chords.chord'], tip: 'A bass note under the chord (a slash chord), or none', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 13) - 1 }) : null; }, run: (c, a) => setChord(c, a, { bass: a.value >= 0 ? H.ROOTS[a.value] : '' }) },
  { id: 'chord.beats', args: { beats: 'int?', i: 'int', p: 'int', value: 'int?' }, get: (c, a) => (c.s.progs[a.p].chords[a.i] || {}).beats | 0, range: { min: 1, max: 64, step: 1, def: 4 }, writes: ['progs', 'prog'], label: 'CHORD LENGTH', noIcon: 'a drag', requires: ['chords.chord'], tip: 'How many beats the chord lasts', gen: (c, r) => { const x = chordArgs(c, r); return x ? Object.assign(x, { beats: 1 + rnd(r, 16) }) : null; },
    run: (c, a) => { const b = clamp(Math.round(a.value != null ? a.value : a.beats), 1, 64); return c.s.progs[a.p].chords[a.i].beats === b ? [] : sync(c.s, [O.set(CP(a.p, a.i).concat('beats'), b)]); } },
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
    gen: (c, r) => { const ok = A.chordLib(c.s).map((x, i) => x.head ? -1 : i).filter(i => i >= 0); return { lib: ok[rnd(r, ok.length)] }; }, run: (c, a) => C.get('prog.new').run(c, a) },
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
})();
