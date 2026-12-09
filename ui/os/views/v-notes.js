// STELLATE 88 page: NOTES (it was PATTERN). The piano roll, the drum grid with accents, and the 303 step view, with
// two tools (as ARRANGE has):
//   DRAW (D): drag empty space to draw a note, click a note to remove it, drag a note to move it, its end to
//   lengthen it. Option-drag draws a selection box instead.
//   SELECT (S): click a note to select it, shift-click to add or take it away, drag empty space for a box; drag a
//   selected note to move them all (on the grid, in the scale when snap is on), its end to lengthen them all.
//   SUB (B): drag a box over notes to make a SUB (section 19), a part of the pattern that changes each time it loops;
//   its chain of variants is the strip under the grid. Over a SUB: drag its edges or corners to resize it, inside it to
//   move it. With any tool, its letter tag can be dragged to move it too.
// With a selection: arrows nudge (shift: an octave or a bar), Delete removes, Cmd-A all, Cmd-C, X, V copy, cut and
// paste (at the playhead, or after the selection when stopped), Cmd-D duplicates it after itself, and transpose,
// FLIPPED, BACKWARDS and quantise; the velocity lane sets the selected notes together. The selection is the store's
// (U.roll.sel: indexes into the pattern's notes); every edit is ops.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits;
const clamp = Host.clamp;
const BLACK = [1, 3, 6, 8, 10];
const newNote = (s, n, o) => Object.assign({ s, n, l: 1, v: 100, p: 100, c: 0, r: 1, o: 0, g: 0, a: 0 }, o);
const audition = (n, v = 100) => { try { M.noteOn(U.track, n, v); setTimeout(() => M.noteOff(U.track, n), 160); } catch (e) { /* no engine */ } };
const rnd = (r, n) => Math.floor(r() * n);

V.add({ key: 'notes', name: 'NOTES', icon: 'pPattern', tip: 'Write a pattern: piano roll, drum grid or 303 steps', draw });

// ======================================================================= the selection
const selKey = c => c.t + ':' + c.p;
const sel = (c = C.ctx()) => U.roll.selKey === selKey(c) ? U.roll.sel.filter(i => i < c.pat.notes.length) : [];
const setSel = (c, idxs) => { U.roll.sel = [...new Set(idxs)].filter(i => i >= 0 && i < c.pat.notes.length).sort((a, b) => a - b); U.roll.selKey = selKey(c); };
const hasSel = c => sel(c).length > 0;
const lo = c => c.drum ? 0 : 0, hiNote = c => c.drum ? 7 : 127;
// a pitch moved by dn, kept in the scale when snap is on (rounding the way it moved)
const movePitch = (c, n, dn) => {
  let v = clamp(n + dn, lo(c), hiNote(c));
  if (!c.drum && c.tr.snap && dn && !M.inScale(v, c.s)) { const dir = dn > 0 ? 1 : -1; for (let k = 1; k < 12; ++k) { if (M.inScale(v + dir * k, c.s)) { v += dir * k; break; } } }
  return clamp(v, lo(c), hiNote(c));
};
// the pattern's notes as ops that set a few fields of the selected ones
const setSelNotes = (c, fn) => E.setNotes(c.s, c.t, c.p, sel(c), fn);
// pasted or duplicated notes: added, then selected
const addAndSelect = (c, notes) => { const at = c.pat.notes.length, ops = E.addNotes(c.s, c.t, c.p, notes); if (ops.length) setTimeout0(() => setSel(C.ctx(), notes.map((_, k) => at + k))); return ops; };
const setTimeout0 = f => { V.afterDispatch = f; };
window.S88Doc.listeners.push(() => { const f = V.afterDispatch; V.afterDispatch = null; if (f) f(); });
// the step the playhead is on (the playhead itself moves smoothly between steps; a note starts on a whole step)
const playStepNow = c => { const ps = V.playStep(c.t); return ps == null ? null : Math.floor(ps); };

// ======================================================================= lanes and the mangles: helpers
const PLAY = ['LOOP', 'ONCE', 'PINGPONG'];
// how a lane moves between its steps (spec "Lane shapes"; the engine's laneShaped, Song3.cpp): its value at x (0..1)
// through a step whose held level is cur, prev the one before, next and next2 the two after; k the intensity 0..100
const SHAPES = ['STEP', 'GLIDE', 'CURVE', 'RISE', 'FALL'];
const SHAPE_TIPS = { STEP: 'A level per step', GLIDE: 'Slides into the next step', CURVE: 'Curves through the steps', RISE: 'Each step climbs to its level, then snaps', FALL: 'Each step hits its level and falls away' };
const INT_TIPS = { STEP: 'How far the shape goes (STEP has none)', GLIDE: 'How much of the step the slide takes', CURVE: 'From straight to fully round', RISE: 'How deep each step starts', FALL: 'How far each step falls' };
const shapedAt = (shape, k0, prev, cur, next, next2, x) => {
  const k = clamp(k0, 0, 100) / 100, u = clamp(x, 0, 1);
  if (shape === 'GLIDE') return k <= 0 || u < 1 - k ? cur : cur + (next - cur) * (u - (1 - k)) / k;
  if (shape === 'CURVE') { const lin = cur + (next - cur) * u, u2 = u * u, u3 = u2 * u, cr = 0.5 * (2 * cur + (next - prev) * u + (2 * prev - 5 * cur + 4 * next - next2) * u2 + (3 * cur - prev - 3 * next + next2) * u3); return clamp(lin + (cr - lin) * k, 0, 127); }
  if (shape === 'RISE') return cur * (1 - k * (1 - u));
  if (shape === 'FALL') return cur * (1 - k * (1 - Math.exp(-4 * u)) / (1 - Math.exp(-4)));
  return cur;
};
// a shaped lane's levels as the engine holds them: each step's (a -1 holds the one before it, round the pattern; null: none yet)
const heldVals = vals => { const n = vals.length, out = vals.map(() => null); let last = null; for (let pass = 0; pass < 2; ++pass) for (let s = 0; s < n; ++s) { if (vals[s] >= 0) last = vals[s]; if (pass === 1 || out[s] == null) out[s] = last; } return out; };
V.laneShapedAt = shapedAt; V.laneShapes = SHAPES; // (the tests read the curve the screen draws)
const ZX = [1, 2, 4], ROWH = [9, 12, 16, 22];
const LP = c => ['tracks', c.t, 'patterns', c.p, 'lanes'];
const MP = c => ['tracks', c.t, 'patterns', c.p, 'mangles'];
const S3 = window.S88Schema;
// what a lane can move: the perform parameters and sound targets, and each mangle's parameters
// what a lane can move (section 15): every destination (M.DESTS, by group), the perform parameters, a mangle's
const mangleDsts = c => c.pat.mangles.flatMap((m, i) => ((D.mangleDef(m.type) || {}).p || []).filter(q => q[2] !== 't').map(q => 'MANGLE ' + i + ' ' + q[0]));
const padDst = d => /^PAD \d MUTE$/.test(d); // (a drum pad's mute: a drum track's lanes only)
const laneDsts = c => [...new Set(S3.LANE.DSTS.filter(d => d !== 'VELOCITY' && (c.drum || !padDst(d))).concat((M.DESTS || []).map(x => x.id).filter(x => x !== 'OFF' && (c.drum || !padDst(x)))))].concat(mangleDsts(c));
const dstLabel = (c, dst) => { const m = /^MANGLE (\d+) (.+)$/.exec(dst || ''); if (!m) return V.destLabel ? V.destLabel(dst, c.t) : dst || ''; const mg = c.pat.mangles[+m[1]], d = mg && D.mangleDef(mg.type), q = d && d.p.find(x => x[0] === m[2]); return (mg ? mg.type : 'MANGLE') + ' ' + (q ? q[1] : m[2]); };
const laneName = (c, j) => c.pat.lanes[j] ? dstLabel(c, c.pat.lanes[j].dst) : '';
V.laneDsts = c => laneDsts(c || C.ctx()); V.laneDstLabel = (dst, c) => dstLabel(c || C.ctx(), dst); // (LO-RES lists them too)
const laneArgs = (c, r) => c.pat.lanes.length ? { j: rnd(r, c.pat.lanes.length) } : null;
// a mangle chain: the pattern's (NOTES), or an operator's (SOUND's MANGLE tab; a.op the operator, docs/STELLATE88.md 30).
// The same commands and the same strip edit both; an operator's chain holds at most M.MAX_OP_MANGLES and has no lanes
const onOp = a => !!a && a.op != null;
const ML = (c, a) => onOp(a) ? V.soundPath(c).concat('ops', a.op, 'mangles') : MP(c);
const opOk = (c, a) => !!V.opChainOk && V.opChainOk(c, a.op); // (an operator that sounds, on a pitched track)
const mlist = (c, a) => onOp(a) ? (opOk(c, a) ? V.soundOp(c, a.op).mangles || [] : []) : c.pat.mangles;
const mmax = a => onOp(a) ? (M.MAX_OP_MANGLES || 2) : 16;
const mmode = (c, a) => onOp(a) ? 0 : c.tr.mode; // (a layer is polyphonic: a POLY track's mangles)
const mselGet = a => onOp(a) ? ((U.opMangle || {})[a.op] === undefined ? 0 : U.opMangle[a.op]) : U.roll.mangle; // (an operator's chain: its first open, until one is chosen)
const mselSet = (a, v) => { if (onOp(a)) { U.opMangle = Object.assign({}, U.opMangle, { [a.op]: v }); } else U.roll.mangle = v; };
const at0 = a => onOp(a) ? { op: a.op } : {};
const mArgs = (c, r) => c.pat.mangles.length ? { i: rnd(r, c.pat.mangles.length) } : null;
const lohi = (vals, d = [0, 127]) => { const v = vals.filter(x => x >= 0); return v.length > 1 && Math.min(...v) < Math.max(...v) ? [Math.min(...v), Math.max(...v)] : d; };
const at3 = (vals, i, d) => vals[i] != null && vals[i] >= 0 ? vals[i] : d;
const prng = seed => { let s = (seed * 9301 + 49297) >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
// a lane's values reshaped by fn(value, step) (j -1: the velocities of the notes, a step at a time)
const shape = (c, j, fn) => j < 0 ? velShape(c, (v, s) => clamp(fn(v, s), 1, 127)) : E.setLaneVals(c.s, c.t, c.p, j, c.pat.lanes[j].vals.map((v, s) => clamp(fn(v, s), -1, 127)));
// the velocities: of the selected notes (or every note), as fn(velocity, step, the steps' velocities) says
const velShape = (c, fn, reset) => {
  const idx = hasSel(c) ? sel(c) : c.pat.notes.map((_, i) => i), vals = Array.from({ length: c.pat.len }, (_, s) => { const n = c.pat.notes.find((q, i) => q.s === s && idx.includes(i)); return n ? n.v : -1; });
  return E.setNotes(c.s, c.t, c.p, idx, nt => { const x = reset ? 100 : fn(nt.v, nt.s, vals); return { v: Number.isFinite(x) ? clamp(Math.round(x), 1, 127) : nt.v }; }); // (a note past a shortened pattern's end keeps its own)
};
const velAt = (c, s, v) => { const idx = c.pat.notes.map((n, i) => n.s === s && (!c.drum || n.n === U.pad) && (!hasSel(c) || sel(c).includes(i)) ? i : -1).filter(i => i >= 0); return E.setNotes(c.s, c.t, c.p, idx, () => ({ v: clamp(Math.round(v), 1, 127) })); };
// what the pattern's mangles make of it: the engine's own render when it has one (the same code that plays it), else a
// sketch; refreshed when the song changes
const ghost = { key: '', notes: null, pending: false };
let songVer = 0; window.S88Doc.listeners.push(() => { songVer++; });
const ghostNotes = (t, p) => {
  const key = t + ':' + p + ':' + songVer;
  if (ghost.key !== key && !ghost.pending) {
    ghost.pending = true; const want = key;
    const done = notes => { ghost.pending = false; ghost.key = want; ghost.notes = Array.isArray(notes) ? notes : null; };
    if (M.call) Promise.resolve(M.call('render', t, p)).then(r => done(Array.isArray(r) ? r : L.localBake(M.song, t, p)), () => done(L.localBake(M.song, t, p)));
    else done(L.localBake(M.song, t, p));
  }
  return ghost.notes;
};

// ======================================================================= the page's commands
C.need('notes.sel', hasSel, 'notes selected');
C.need('patterns.room', c => c.tr.patterns.length < 16, 'room for another pattern on the track (16)');
C.need('patterns.more', c => c.tr.patterns.length > 1, 'more than one pattern on the track');
C.defs('notes', [
  { id: 'roll.draw', args: {}, label: 'DRAW', short: 'DRAW', icon: 'pencil', keys: ['d'], shadows: ['keys.note'], on: () => U.roll.tool === 0, tip: 'Draw notes. Click a note to remove it', gen: () => ({}), run: () => { U.roll.tool = 0; } },
  { id: 'roll.select', args: {}, label: 'SELECT', short: 'SELECT', icon: 'hand', keys: ['s'], shadows: ['keys.note'], on: () => U.roll.tool === 1, tip: 'Select notes to move or edit them', gen: () => ({}), run: () => { U.roll.tool = 1; } },
  // the patterns of the track
  { id: 'pattern.launch', args: { i: 'int' }, label: 'PATTERN', noIcon: 'its label is the pattern', short: (c, a) => (c.tr.patterns[a.i] || {}).name, on: (c, a) => c.tr.cur === a.i, when: (c, a) => !!c.tr.patterns[a.i],
    tip: (c, a) => { const q = c.tr.patterns[a.i]; return q ? `Pattern ${q.name}, ${q.len} steps. ` + (V.playing() ? 'Plays from the next bar' : 'Click to edit it') : ''; }, gen: (c, r) => ({ i: rnd(r, c.tr.patterns.length) }),
    run: (c, a) => { V.transport({ type: 'LAUNCH_PATTERN', t: c.t, p: a.i }); } },
  { id: 'pattern.new', args: {}, whyNot: 'A track holds 16 patterns at most', label: 'NEW PATTERN', icon: 'plus', requires: ['patterns.room'], tip: 'A new empty pattern', gen: () => ({}), run: c => E.addPattern(c.s, c.t, String.fromCharCode(65 + c.tr.patterns.length % 26), c.pat.len) },
  { id: 'pattern.dup', args: {}, whyNot: 'A track holds 16 patterns at most', label: 'DUPLICATE PATTERN', icon: 'dup', requires: ['patterns.room'], tip: 'Duplicate this pattern', gen: () => ({}), run: c => E.duplicatePattern(c.s, c.t, c.p) },
  { id: 'pattern.delete', args: {}, whyNot: 'A track keeps at least one pattern', label: 'DELETE PATTERN', icon: 'trash', requires: ['patterns.more'], tip: 'Delete this pattern and its clips', gen: () => ({}), run: c => E.deletePattern(c.s, c.t, c.p) },
  { id: 'pattern.clear', args: {}, label: 'INIT PATTERN', icon: 'init', tip: 'Clear every note and lane', gen: () => ({}), run: c => { Host.say('Cleared ' + c.pat.name); U.roll.sel = []; return E.clearPattern(c.s, c.t, c.p); } },
  { id: 'menu.groove', args: { open: 'fn?' }, label: 'GROOVES', short: 'PRESET', icon: 'star', tip: 'Load a groove preset', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'groove.save', args: {}, label: 'SAVE AS GROOVE…', icon: 'save', tip: 'Keep this pattern as a groove preset', prompt: { title: 'SAVE GROOVE', text: 'A name for this groove:', value: c => c.pat.name }, gen: (c, r) => ({ value: 'G' + rnd(r, 99) }),
    run: (c, a) => L.saveUser('grooves', a.value, { name: a.value, mode: c.tr.mode, pattern: V.clone(c.pat) }).then(() => { Host.say('Saved groove ' + a.value); }) },
  { id: 'pattern.name', args: {}, label: 'PATTERN NAME', noIcon: 'text', tip: 'Rename the pattern', value: { path: c => ['tracks', c.t, 'patterns', c.p, 'name'] }, gen: (c, r) => ({ value: 'P' + rnd(r, 99) }) },
  { id: 'pattern.len', args: {}, label: 'STEPS', short: 'STEPS', noIcon: 'a number', tip: 'Pattern length in steps', value: { path: c => ['tracks', c.t, 'patterns', c.p, 'len'], also: (c, a, v) => E.setPatternLength(c.s, c.t, c.p, v).slice(1) }, gen: (c, r) => ({ value: 1 + rnd(r, 64) }) },
  { id: 'track.div', args: {}, label: 'STEP', short: 'STEP', noIcon: 'a choice', tip: 'How long each step is', value: { path: c => ['tracks', c.t, 'div'], choices: () => D.DIVS }, gen: (c, r) => ({ value: rnd(r, 5) }) },
  { id: 'notes.view', args: { v: 'int' }, whyNot: 'The 303 view is for MONO tracks', label: 'VIEW', noIcon: 'its label', short: (c, a) => ['ROLL', 'STEPS'][a.v], icon: (c, a) => ['piano', 'steps'][a.v], on: (c, a) => U.roll.view === a.v, requires: ['mono'], tip: (c, a) => ['The piano roll', 'The 303 step view: note, slide and accent per step'][a.v], gen: (c, r) => ({ v: rnd(r, 2) }), run: (c, a) => { U.roll.view = a.v; } },
  { id: 'roll.fold', args: { value: 'int' }, label: 'FOLD', short: 'FOLD', noIcon: 'a choice', tip: 'Fold the rows to the scale, the chords or the rows in use', get: () => U.roll.fold, gen: (c, r) => ({ value: rnd(r, 4) }), run: (c, a) => { U.roll.fold = a.value; } },
  { id: 'roll.chord', args: { value: 'int' }, label: 'DRAW CHORDS', short: 'DRAW', noIcon: 'a choice', tip: 'Draw single notes or chords built from the scale', get: () => U.roll.chord, gen: (c, r) => ({ value: rnd(r, (M.CHORDS || ['NOTE']).length) }), run: (c, a) => { U.roll.chord = a.value; } },
  { id: 'track.snap', args: {}, label: 'SNAP TO SCALE', icon: 'scale', on: c => !!c.tr.snap, tip: 'Keep drawn notes in the scale', gen: () => ({}), run: c => [O.set(['tracks', c.t, 'snap'], c.tr.snap ? 0 : 1)] },
  { id: 'notes.transpose', args: { d: 'int' }, writes: ['tracks.*.patterns'], whyNot: 'Drum hits do not transpose', label: 'TRANSPOSE', icon: (c, a) => a.d < 0 ? 'down' : 'up', tip: (c, a) => 'Transpose ' + (hasSel(c) ? 'the selected notes' : 'every note') + (a.d < 0 ? ' down' : ' up') + ' a semitone', requires: ['!drum'], gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }),
    run: (c, a) => { const idx = hasSel(c) ? sel(c) : c.pat.notes.map((_, i) => i); return E.setNotes(c.s, c.t, c.p, idx, nt => ({ n: clamp(nt.n + a.d, 0, 127) })); } },
  // notes, drawn and moved
  { id: 'note.add', args: { mono: 'bool?', notes: 'list' }, label: 'DRAW A NOTE', icon: 'pencil', tip: 'Draw a note (or a chord)', when: (c, a) => Array.isArray(a.notes) && a.notes.length > 0 && a.notes.every(n => n.s >= 0 && n.s < 256 && n.n >= 0 && n.n <= 127),
    gen: (c, r) => { const s = rnd(r, c.pat.len), n = c.drum ? rnd(r, 8) : 36 + rnd(r, 48); return { notes: [{ s, n, l: 1 + rnd(r, 4) }], mono: c.mono }; },
    run: (c, a) => { const ops = a.mono ? E.removeNotes(c.s, c.t, c.p, c.pat.notes.map((q, i) => q.s === a.notes[0].s ? i : -1).filter(i => i >= 0)) : []; const d0 = ops.length ? O.applyAll(c.s, ops) : c.s;
      return ops.concat(E.addNotes(d0, c.t, c.p, a.notes.map(n => newNote(n.s, n.n, { l: n.l || 1, v: n.v || 100 })))); } },
  { id: 'note.remove', args: { i: 'int' }, label: 'REMOVE A NOTE', icon: 'eraser', tip: 'Remove the note', when: (c, a) => !!c.pat.notes[a.i], gen: (c, r) => c.pat.notes.length ? { i: rnd(r, c.pat.notes.length) } : null, run: (c, a) => { U.roll.sel = []; return E.removeNotes(c.s, c.t, c.p, [a.i]); } },
  { id: 'note.edit', args: { i: 'int', l: 'int?', n: 'int?', s: 'int?' }, label: 'MOVE A NOTE', icon: 'hand', tip: 'Move the note, or lengthen it', when: (c, a) => !!c.pat.notes[a.i], gen: (c, r) => c.pat.notes.length ? { i: rnd(r, c.pat.notes.length), s: rnd(r, c.pat.len), l: 1 + rnd(r, 4) } : null,
    run: (c, a) => { const f = {}; if (a.s != null) f.s = clamp(a.s, 0, c.pat.len - 1); if (a.n != null) f.n = clamp(a.n, 0, hiNote(c)); if (a.l != null) f.l = Math.max(1, a.l); return E.setNote(c.s, c.t, c.p, a.i, f); } },
  // the selection
  { id: 'sel.set', args: { add: 'bool?', idxs: 'list' }, label: 'SELECT NOTES', icon: 'hand', tip: 'Select these notes', gen: (c, r) => ({ idxs: c.pat.notes.map((_, i) => i).filter(() => r() < 0.4), add: r() < 0.3 }),
    run: (c, a) => { setSel(c, (a.add ? sel(c) : []).concat(a.idxs || [])); } },
  { id: 'sel.toggle', args: { i: 'int' }, label: 'SELECT A NOTE', icon: 'hand', tip: 'Add the note to the selection, or take it away', when: (c, a) => !!c.pat.notes[a.i], gen: (c, r) => c.pat.notes.length ? { i: rnd(r, c.pat.notes.length) } : null,
    run: (c, a) => { const s0 = sel(c); setSel(c, s0.includes(a.i) ? s0.filter(i => i !== a.i) : s0.concat(a.i)); } },
  { id: 'sel.all', args: {}, label: 'SELECT ALL', icon: 'hand', keys: ['cmd+a'], tip: 'Select every note of the pattern', gen: () => ({}), run: c => { setSel(c, c.pat.notes.map((_, i) => i)); } },
  { id: 'sel.none', args: {}, whyNot: 'No notes are selected', label: 'SELECT NONE', icon: 'del', keys: ['esc'], requires: ['notes.sel'], tip: 'Let the selection go', gen: () => ({}), run: () => { U.roll.sel = []; } },
  { id: 'sel.nudge', args: { dn: 'int?', ds: 'int?' }, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'NUDGE', icon: 'right', keys: ['left', 'right', 'up', 'down', 'shift+left', 'shift+right', 'shift+up', 'shift+down'], requires: ['notes.sel'],
    keyArgs: (c, key) => { const big = /shift/.test(key), d = /left|down/.test(key) ? -1 : 1; return /left|right/.test(key) ? { ds: d * (big ? 16 : 1) } : { dn: d * (big ? (c.drum ? 1 : 12) : 1) }; },
    tip: 'Nudge the selection', gen: (c, r) => r() < 0.5 ? { ds: r() < 0.5 ? -1 : 1 } : { dn: r() < 0.5 ? -1 : 12 }, run: (c, a) => C.get('sel.move').run(c, a) },
  { id: 'sel.move', args: { dn: 'int', ds: 'int' }, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'MOVE THE SELECTION', icon: 'hand', requires: ['notes.sel'], tip: 'Move the selected notes', gen: (c, r) => ({ ds: rnd(r, 5) - 2, dn: rnd(r, 5) - 2 }),
    run: (c, a) => { const idx = sel(c), ns = idx.map(i => c.pat.notes[i]), minS = Math.min(...ns.map(n => n.s)), maxS = Math.max(...ns.map(n => n.s)), ds = clamp(a.ds || 0, -minS, Math.max(-minS, c.pat.len - 1 - maxS)); // (a note past a shortened pattern's end: never before step 0)
      return E.setNotes(c.s, c.t, c.p, idx, nt => ({ s: nt.s + ds, n: a.dn ? movePitch(c, nt.n, a.dn) : nt.n })); } },
  { id: 'sel.length', args: { dl: 'int' }, writes: ['tracks.*.patterns'], whyNot: c => c.drum ? 'Drum hits have no length' : 'Select some notes first', label: 'LENGTHEN THE SELECTION', icon: 'right', requires: ['notes.sel', '!drum'], tip: 'Lengthen the selected notes', gen: (c, r) => ({ dl: rnd(r, 5) - 2 }), run: (c, a) => setSelNotes(c, nt => ({ l: Math.max(1, nt.l + (a.dl || 0)) })) },
  { id: 'sel.velocity', args: { v: 'int' }, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'VELOCITY OF THE SELECTION', noIcon: 'a lane', requires: ['notes.sel'], tip: 'Velocity of the selected notes', gen: (c, r) => ({ v: 1 + rnd(r, 127) }), run: (c, a) => setSelNotes(c, () => ({ v: clamp(Math.round(a.v), 1, 127) })) },
  { id: 'sel.delete', args: {}, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'DELETE NOTES', icon: 'trash', keys: ['backspace', 'delete'], requires: ['notes.sel'], tip: 'Remove the selected notes', gen: () => ({}), run: c => { const idx = sel(c); U.roll.sel = []; return E.removeNotes(c.s, c.t, c.p, idx); } },
  { id: 'sel.copy', args: {}, whyNot: 'Select some notes first', label: 'COPY', icon: 'dup', keys: ['cmd+c'], requires: ['notes.sel'], tip: 'Copy the selected notes', gen: () => ({}), run: c => { const ns = sel(c).map(i => c.pat.notes[i]), s0 = Math.min(...ns.map(n => n.s)); U.roll.clip = { notes: ns.map(n => Object.assign({}, n, { s: n.s - s0 })), span: Math.max(...ns.map(n => n.s + n.l)) - s0, drum: c.drum }; Host.say('Copied ' + ns.length + ' notes'); } },
  { id: 'sel.cut', args: {}, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'CUT', icon: 'trash', keys: ['cmd+x'], requires: ['notes.sel'], tip: 'Cut the selected notes', gen: () => ({}), run: c => { C.get('sel.copy').run(c, {}); return C.get('sel.delete').run(c, {}); } },
  { id: 'sel.paste', args: {}, whyNot: () => U.roll.clip ? 'Drum hits paste into a drum track, notes into the others' : 'Copy some notes first', label: 'PASTE', icon: 'import', keys: ['cmd+v'], when: c => !!U.roll.clip && U.roll.clip.drum === c.drum, tip: 'Paste at the playhead', gen: () => ({}),
    run: (c) => { const cl = U.roll.clip, ps = playStepNow(c), idx = sel(c), at = ps != null ? ps : idx.length ? Math.ceil(Math.max(...idx.map(i => c.pat.notes[i].s + c.pat.notes[i].l))) : 0; // (a length need not be whole steps; a start is)
      const notes = cl.notes.map(n => Object.assign({}, n, { s: at + n.s })).filter(n => n.s < c.pat.len); return addAndSelect(c, notes); } },
  { id: 'sel.dup', args: {}, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'DUPLICATE NOTES', icon: 'dup', keys: ['cmd+d'], requires: ['notes.sel'], tip: 'Duplicate the selection after itself', gen: () => ({}),
    run: c => { const ns = sel(c).map(i => c.pat.notes[i]), s0 = Math.min(...ns.map(n => n.s)), span = Math.ceil(Math.max(...ns.map(n => n.s + n.l)) - s0); return addAndSelect(c, ns.map(n => Object.assign({}, n, { s: n.s + span })).filter(n => n.s < c.pat.len)); } },
  { id: 'sel.flip', args: {}, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'FLIPPED', icon: 'flip', requires: ['notes.sel'], tip: 'Flip the selection upside down', gen: () => ({}),
    run: c => { const ns = sel(c).map(i => c.pat.notes[i]), lo0 = Math.min(...ns.map(n => n.n)), hi0 = Math.max(...ns.map(n => n.n)); return setSelNotes(c, nt => ({ n: c.drum ? clamp(hi0 + lo0 - nt.n, 0, 7) : clamp(c.tr.snap ? M.snapToScale(hi0 + lo0 - nt.n, c.s) : hi0 + lo0 - nt.n, 0, 127) })); } },
  { id: 'sel.reverse', args: {}, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'BACKWARDS', icon: 'left', requires: ['notes.sel'], tip: 'Reverse the selection', gen: () => ({}),
    run: c => { const ns = sel(c).map(i => c.pat.notes[i]), s0 = Math.min(...ns.map(n => n.s)), e0 = Math.max(...ns.map(n => n.s + Math.max(1, Math.round(n.l)))); return setSelNotes(c, nt => ({ s: clamp(s0 + e0 - nt.s - Math.max(1, Math.round(nt.l)), 0, c.pat.len - 1) })); } },
  { id: 'sel.quantize', args: {}, writes: ['tracks.*.patterns'], whyNot: 'Select some notes first', label: 'QUANTISE', icon: 'steps', requires: ['notes.sel'], tip: 'Snap the selected notes to the steps', gen: () => ({}), run: c => setSelNotes(c, nt => ({ o: 0, l: Math.max(1, Math.round(nt.l)) })) },
  { id: 'sel.field', args: { k: 'str', value: 'int' }, whyNot: 'Select some notes first', label: 'NOTE SETTING', noIcon: 'a field', when: (c, a) => hasSel(c) && ['v', 'p', 'c', 'r', 'g', 'a'].includes(a.k), tip: (c, a) => ({ v: 'Velocity', p: 'The chance it plays', c: 'When it plays: every pass, 1 in 2, or only in a fill', r: 'Repeat the note within its step', g: 'Glide into it from the note before', a: 'Accent it' })[a.k] || '',
    gen: (c, r) => { const k = ['v', 'p', 'c', 'r', 'g', 'a'][rnd(r, 6)]; return { k, value: { v: 1 + rnd(r, 127), p: rnd(r, 101), c: rnd(r, 6), r: 1 + rnd(r, 8), g: rnd(r, 2), a: rnd(r, 2) }[k] }; },
    run: (c, a) => setSelNotes(c, () => ({ [a.k]: a.value })) },
  // the drum grid
  { id: 'drum.hit', args: { pad: 'int', s: 'int' }, label: 'A HIT', icon: 'pencil', when: (c, a) => c.drum && a.s >= 0 && a.s < c.pat.len && a.pad >= 0 && a.pad < 8, tip: 'Add or remove a hit', gen: (c, r) => ({ s: rnd(r, c.pat.len), pad: rnd(r, 8) }),
    run: (c, a) => { const i = c.pat.notes.findIndex(n => n.n === a.pad && n.s === a.s); U.pad = a.pad; if (i >= 0) { U.roll.sel = []; return E.removeNotes(c.s, c.t, c.p, [i]); } return E.addNotes(c.s, c.t, c.p, [newNote(a.s, a.pad, { v: 100 })]); } },
  { id: 'drum.accent', args: { pad: 'int', s: 'int' }, label: 'ACCENT A HIT', icon: 'accent', when: (c, a) => c.drum && c.pat.notes.some(n => n.n === a.pad && n.s === a.s), tip: 'Accent a hit', gen: (c, r) => { const h = c.pat.notes[rnd(r, c.pat.notes.length)]; return h ? { s: h.s, pad: h.n } : null; },
    run: (c, a) => { const i = c.pat.notes.findIndex(n => n.n === a.pad && n.s === a.s); return E.setNote(c.s, c.t, c.p, i, { a: c.pat.notes[i].a ? 0 : 1 }); } },
  { id: 'drum.velocity', args: { i: 'int', v: 'int' }, label: 'HIT VELOCITY', noIcon: 'a drag', when: (c, a) => c.drum && !!c.pat.notes[a.i], tip: 'Set a hit\'s velocity (drag up or down)', gen: (c, r) => c.pat.notes.length ? { i: rnd(r, c.pat.notes.length), v: 1 + rnd(r, 127) } : null, run: (c, a) => E.setNote(c.s, c.t, c.p, a.i, { v: clamp(Math.round(a.v), 1, 127) }) },
  { id: 'drum.accentStep', args: { s: 'int' }, label: 'ACCENT A STEP', icon: 'accent', when: (c, a) => c.drum && c.pat.notes.some(n => n.s === a.s), tip: 'Accent every hit on the step', gen: (c, r) => { const h = c.pat.notes[rnd(r, c.pat.notes.length)]; return h ? { s: h.s } : null; },
    run: (c, a) => { const on = c.pat.notes.map((n, i) => n.s === a.s ? i : -1).filter(i => i >= 0), v = on.every(i => c.pat.notes[i].a) ? 0 : 1; return E.setNotes(c.s, c.t, c.p, on, () => ({ a: v })); } },
  { id: 'drum.pad', args: { pad: 'int', tap: 'bool' }, label: 'A PAD', icon: 'mDRUMS', when: (c, a) => c.drum && a.pad >= 0 && a.pad < 8, tip: (c, a) => 'Play and select ' + ((c.tr.kit || [])[a.pad] || {}).name, gen: (c, r) => ({ pad: rnd(r, 8), tap: true }),
    run: (c, a) => { U.pad = a.pad; if (a.on !== false) M.liveNoteOn(c.t, 36 + a.pad, 110); if (a.tap || a.on === false) M.liveNoteOff(c.t, 36 + a.pad); } },
  { id: 'drum.sound', args: { pad: 'int' }, label: 'EDIT THE PAD', icon: 'pSound', requires: ['drum'], tip: 'Edit the pad\'s sound on the SOUND page', gen: (c, r) => ({ pad: rnd(r, 8) }), run: (c, a) => { U.pad = a.pad; V.go('sound'); } },
  // the 303 steps
  { id: 'step.pitch', args: { n: 'int', s: 'int' }, label: 'STEP NOTE', noIcon: 'a drag', when: (c, a) => c.mono && a.s >= 0 && a.s < c.pat.len, tip: 'Set the step\'s note (drag up or down)', gen: (c, r) => ({ s: rnd(r, c.pat.len), n: 24 + rnd(r, 60) }),
    run: (c, a) => { const i = c.pat.notes.findIndex(q => q.s === a.s), n = clamp(a.n, 24, 84); if (i < 0) return E.addNotes(c.s, c.t, c.p, [newNote(a.s, n)]); return c.pat.notes[i].n === n ? [] : E.setNote(c.s, c.t, c.p, i, { n }); } },
  ...[['gate', 'GATE', 'steps', 'Play or rest the step'], ['tie', 'TIE', 'link', 'Tie the step into the next one'], ['slide', 'SLIDE', 'slide', 'Glide into this note from the one before'], ['accent', 'ACCENT', 'accent', 'Accent: louder, with a snappier filter']].map(([k, label, icon, tip]) => ({
    id: 'step.' + k, args: { s: 'int' }, label: 'STEP ' + label, icon, tip, when: (c, a) => c.mono && a.s >= 0 && a.s < c.pat.len, gen: (c, r) => ({ s: rnd(r, c.pat.len) }),
    run: (c, a) => {
      const i = c.pat.notes.findIndex(q => q.s === a.s), pv = c.pat.notes.filter(q => q.s < a.s).sort((x, y) => y.s - x.s)[0];
      if (k === 'gate') return i >= 0 ? E.removeNotes(c.s, c.t, c.p, [i]) : E.addNotes(c.s, c.t, c.p, [newNote(a.s, pv ? pv.n : 36 + c.s.key)]);
      if (i < 0) return E.addNotes(c.s, c.t, c.p, [newNote(a.s, 36 + c.s.key, k === 'tie' ? { l: 2 } : k === 'slide' ? { g: 1 } : { a: 1 })]);
      const nt = c.pat.notes[i];
      return E.setNote(c.s, c.t, c.p, i, k === 'tie' ? { l: nt.l > 1 ? 1 : 2 } : k === 'slide' ? { g: nt.g ? 0 : 1 } : { a: nt.a ? 0 : 1 });
    } })),
  // under the grid: velocity and the lanes (song version 3: a pattern has as many lanes as it needs)
  { id: 'lane.tab', args: { j: 'int' }, label: 'A LANE', noIcon: 'its label', short: (c, a) => a.j < 0 ? 'VELOCITY' : laneName(c, a.j), on: (c, a) => U.roll.lane === a.j, when: (c, a) => a.j === -1 || !!c.pat.lanes[a.j],
    tip: (c, a) => a.j < 0 ? 'Velocity of each note' : 'The lane moving ' + laneName(c, a.j) + ', ' + c.pat.lanes[a.j].play, gen: (c, r) => ({ j: rnd(r, c.pat.lanes.length + 1) - 1 }), run: (c, a) => { U.roll.lane = a.j; } },
  { id: 'menu.laneAdd', args: { open: 'fn?' }, label: 'ADD A LANE', short: 'LANE', icon: 'plus', tip: 'Add a lane: a value per step for any parameter', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'menu.laneDst', args: {}, label: 'WHAT THE LANE MOVES', icon: 'caret', tip: 'Choose what this lane moves', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'lane.add', args: { dst: 'str' }, whyNot: 'A pattern holds 32 lanes at most', label: (c, a) => dstLabel(c, a.dst), icon: 'plus', when: (c, a) => laneDsts(c).includes(a.dst) && c.pat.lanes.length < 32, tip: (c, a) => 'A lane that moves ' + dstLabel(c, a.dst), gen: (c, r) => { const d = laneDsts(c); return { dst: d[rnd(r, d.length)] }; },
    run: (c, a) => { U.roll.lane = c.pat.lanes.length; return E.addLane(c.s, c.t, c.p, a.dst); } },
  { id: 'lane.remove', args: { j: 'int' }, label: 'REMOVE THE LANE', icon: 'trash', when: (c, a) => !!c.pat.lanes[a.j], tip: 'Remove this lane', gen: laneArgs, run: (c, a) => { U.roll.lane = -1; return [O.remove(LP(c), a.j)]; } },
  { id: 'lane.dst', args: { dst: 'str', j: 'int' }, label: 'LANE MOVES', noIcon: 'a choice', when: (c, a) => !!c.pat.lanes[a.j], tip: 'What the lane moves', gen: (c, r) => { const x = laneArgs(c, r); if (!x) return null; const d = laneDsts(c); return Object.assign(x, { dst: d[rnd(r, d.length)] }); },
    run: (c, a) => c.pat.lanes[a.j].dst === a.dst ? [] : [O.set(LP(c).concat(a.j, 'dst'), a.dst)] },
  { id: 'lane.play', args: { j: 'int', v: 'int' }, label: 'LANE PLAYS', noIcon: 'its label', short: (c, a) => ['LOOP', 'ONCE', 'PING-PONG'][a.v], on: (c, a) => !!c.pat.lanes[a.j] && c.pat.lanes[a.j].play === PLAY[a.v], when: (c, a) => !!c.pat.lanes[a.j],
    tip: (c, a) => ['Play the lane every pass', 'Play the lane once, then hold', 'Play the lane forward, then back'][a.v], gen: (c, r) => { const x = laneArgs(c, r); return x ? Object.assign(x, { v: rnd(r, 3) }) : null; },
    run: (c, a) => c.pat.lanes[a.j].play === PLAY[a.v] ? [] : [O.set(LP(c).concat(a.j, 'play'), PLAY[a.v])] },
  { id: 'lane.shape', args: { j: 'int' }, label: 'LANE SHAPE', noIcon: 'a choice', when: (c, a) => !!c.pat.lanes[a.j], tip: (c, a) => c.pat.lanes[a.j] ? (c.pat.lanes[a.j].shape || 'STEP') + ' (' + SHAPE_TIPS[c.pat.lanes[a.j].shape || 'STEP'].toLowerCase() + ')' : 'How the lane moves between its steps',
    value: { path: (c, a) => LP(c).concat(a.j, 'shape'), show: v => Math.max(0, SHAPES.indexOf(v || 'STEP')), unshow: i => SHAPES[i] || 'STEP', choices: () => SHAPES },
    gen: (c, r) => { const x = laneArgs(c, r); return x ? Object.assign(x, { value: SHAPES[rnd(r, SHAPES.length)] }) : null; } },
  { id: 'lane.intensity', args: { j: 'int' }, label: 'LANE INTENSITY', short: 'INTENSITY', noIcon: 'a number', when: (c, a) => !!c.pat.lanes[a.j], tip: (c, a) => INT_TIPS[(c.pat.lanes[a.j] && c.pat.lanes[a.j].shape) || 'STEP'],
    value: { path: (c, a) => LP(c).concat(a.j, 'intensity') }, gen: (c, r) => { const x = laneArgs(c, r); return x ? Object.assign(x, { value: rnd(r, 101) }) : null; } },
  { id: 'lane.on', args: { j: 'int' }, label: 'LANE ON', icon: 'power', on: (c, a) => !!c.pat.lanes[a.j] && c.pat.lanes[a.j].on !== 0, when: (c, a) => !!c.pat.lanes[a.j], tip: 'Turn the lane on or off', gen: laneArgs, run: (c, a) => [O.set(LP(c).concat(a.j, 'on'), c.pat.lanes[a.j].on === 0 ? 1 : 0)] },
  { id: 'lane.tool', args: { v: 'int' }, label: 'LANE TOOL', noIcon: 'its label', short: (c, a) => ['DRAW', 'LINE'][a.v], icon: (c, a) => ['pencil', 'ruler'][a.v], on: (c, a) => U.roll.ltool === a.v, tip: (c, a) => ['Draw a value per step', 'Draw a straight line between two values'][a.v], gen: (c, r) => ({ v: rnd(r, 2) }), run: (c, a) => { U.roll.ltool = a.v; } },
  { id: 'lane.set', args: { j: 'int', s: 'int', v: 'int' }, label: 'DRAW A STEP', icon: 'pencil', when: (c, a) => a.s >= 0 && a.s < c.pat.len && (a.j === -1 || !!c.pat.lanes[a.j]), tip: 'Draw the lane', gen: (c, r) => { const j = rnd(r, c.pat.lanes.length + 1) - 1; return { j, s: rnd(r, c.pat.len), v: rnd(r, 128) }; },
    run: (c, a) => { if (a.j < 0) return velAt(c, a.s, a.v); const v = clamp(Math.round(a.v), -1, 127); return c.pat.lanes[a.j].vals[a.s] === v ? [] : [O.set(LP(c).concat(a.j, 'vals', a.s), v)]; } },
  { id: 'lane.line', args: { j: 'int', s0: 'int', s1: 'int', v0: 'int', v1: 'int' }, label: 'A LINE', icon: 'ruler', when: (c, a) => (a.j === -1 || !!c.pat.lanes[a.j]) && a.s0 >= 0 && a.s1 < c.pat.len, tip: 'A straight line between two values', gen: (c, r) => { const j = rnd(r, c.pat.lanes.length + 1) - 1, s0 = rnd(r, c.pat.len), s1 = rnd(r, c.pat.len); return { j, s0: Math.min(s0, s1), s1: Math.max(s0, s1), v0: rnd(r, 128), v1: rnd(r, 128) }; },
    run: (c, a) => shape(c, a.j, (v, s) => s < a.s0 || s > a.s1 ? v : Math.round(a.v0 + (a.v1 - a.v0) * (a.s1 === a.s0 ? 0 : (s - a.s0) / (a.s1 - a.s0))), true) },
  ...[['ramp', 'RAMP', 'ruler', 'A ramp from the lowest value to the highest', (vals, len) => vals.map((v, s) => Math.round(lohi(vals)[0] + (lohi(vals)[1] - lohi(vals)[0]) * s / Math.max(1, len - 1)))],
    ['smooth', 'SMOOTH', 'smooth', 'Smooth the lane', vals => vals.map((v, s) => v < 0 ? v : Math.round((at3(vals, s - 1, v) + 2 * v + at3(vals, s + 1, v)) / 4))],
    ['invert', 'INVERT', 'flip', 'Flip the lane: high becomes low', vals => vals.map(v => v < 0 ? v : 127 - v)],
    ['clear', 'CLEAR', 'init', 'Clear the lane', vals => vals.map(() => -1)]].map(([k, label, icon, tip, fn]) => ({
    id: 'lane.' + k, args: { j: 'int' }, label, short: label, icon, tip, when: (c, a) => a.j === -1 || !!c.pat.lanes[a.j], gen: (c, r) => ({ j: rnd(r, c.pat.lanes.length + 1) - 1 }),
    run: (c, a) => a.j < 0 ? velShape(c, (v, s, vals) => fn(vals.map(x => x), vals.length)[s], k === 'clear') : E.setLaneVals(c.s, c.t, c.p, a.j, fn(c.pat.lanes[a.j].vals.slice(), c.pat.len)) })),
  { id: 'lane.randomize', args: { j: 'int', seed: 'int' }, label: 'RANDOMIZE', short: 'RANDOM', icon: 'random', when: (c, a) => a.j === -1 || !!c.pat.lanes[a.j], tip: 'Random values within the range drawn', gen: (c, r) => ({ j: rnd(r, c.pat.lanes.length + 1) - 1, seed: 1 + rnd(r, 999) }),
    run: (c, a) => { const R = prng(a.seed || 1); if (a.j < 0) return velShape(c, () => Math.round(40 + R() * 87)); const vals = c.pat.lanes[a.j].vals, [lo, hi] = lohi(vals, [0, 127]); return E.setLaneVals(c.s, c.t, c.p, a.j, vals.map(() => Math.round(lo + R() * (hi - lo)))); } },
  { id: 'lane.humanize', args: { amount: 'int?', j: 'int', seed: 'int' }, label: 'HUMANIZE', short: 'HUMAN', icon: 'hand', when: (c, a) => a.j === -1 || !!c.pat.lanes[a.j], tip: 'Random drift around the values drawn', gen: (c, r) => ({ j: rnd(r, c.pat.lanes.length + 1) - 1, seed: 1 + rnd(r, 999), amount: 4 + rnd(r, 12) }),
    run: (c, a) => { const R = prng(a.seed || 1), amt = a.amount || 8; if (a.j < 0) return velShape(c, v => clamp(Math.round(v + (R() * 2 - 1) * amt), 1, 127)); return E.setLaneVals(c.s, c.t, c.p, a.j, c.pat.lanes[a.j].vals.map(v => v < 0 ? v : clamp(Math.round(v + (R() * 2 - 1) * amt), 0, 127))); } },
  // the pattern's mangles: a strip above the notes
  { id: 'menu.mangleAdd', args: { open: 'fn?' }, label: 'ADD A MANGLE', short: 'MANGLE', icon: 'plus', tip: 'Add a generator or a rewriter to the chain', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'mangle.add', args: { op: 'int?', type: 'str' }, label: (c, a) => a.type || 'A MANGLE', icon: (c, a) => G.mangleIcon(a.type), tip: (c, a) => (D.mangleDef(a.type) || {}).tip || '',
    when: (c, a) => !!D.mangleDef(a.type) && (!onOp(a) || opOk(c, a)) && mlist(c, a).length < mmax(a) && D.manglesFor(mmode(c, a)).some(d => d.type === a.type),
    gen: (c, r) => { const d = D.manglesFor(c.tr.mode); return d.length ? { type: d[rnd(r, d.length)].type } : null; },
    run: (c, a) => { const l = mlist(c, a); mselSet(a, l.length); Host.say('Added ' + a.type + (onOp(a) ? ' to operator ' + 'ABCD'[a.op] : ' to ' + c.pat.name)); const m = D.newMangle(a.type, !onOp(a) && c.tr.mode === 3);
      return onOp(a) ? [Array.isArray(V.soundOp(c, a.op).mangles) ? O.insert(ML(c, a), l.length, m) : O.set(ML(c, a), [m])] : E.addMangle(c.s, c.t, c.p, m); } },
  { id: 'menu.manglePreset', args: { open: 'fn?' }, label: 'MANGLE SETS', short: '', icon: 'star', tip: 'Load a mangle set, or save this chain as one', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  // a mangle set: the chain, kept as a user preset (as a sound is KEPT), to load onto any pattern (or an operator's MANGLE
  // tab, a.op: the same chain editor)
  { id: 'mangle.saveSet', args: {}, label: 'SAVE MANGLE SET…', icon: 'save', when: (c, a) => V.mangleChain(c, a).length > 0, tip: 'Keep this chain of mangles as a set of your own',
    prompt: { title: 'SAVE MANGLE SET', text: 'A name for this set:', value: (c, a) => V.mangleChain(c, a).map(m => m.type).join(' ').slice(0, 14), max: 14 }, gen: (c, r) => ({ value: 'SET ' + rnd(r, 99) }),
    run: (c, a) => { const chain = V.mangleChain(c, a), mode = a.op != null ? 0 : c.tr.mode;
      return L.saveUser('mangles', a.value, { name: a.value, cat: 'USER', tracks: ({ 0: 'POLY', 1: 'MONO', 2: 'MONO', 3: 'DRUMS' })[mode] || 'ALL', mangles: V.clone(chain) }).then(() => { Host.say('Saved the mangle set ' + a.value); return null; }); } },
  { id: 'mangle.select', args: { i: 'int' }, label: 'A MANGLE', noIcon: 'its name', short: (c, a) => (mlist(c, a)[a.i] || {}).type, on: (c, a) => mselGet(a) === a.i, when: (c, a) => !!mlist(c, a)[a.i], tip: (c, a) => ((D.mangleDef((mlist(c, a)[a.i] || {}).type) || {}).tip || 'Edit this mangle'), gen: mArgs, run: (c, a) => { mselSet(a, mselGet(a) === a.i ? -1 : a.i); } },
  { id: 'mangle.bypass', args: { i: 'int', op: 'int?' }, label: 'BYPASS A MANGLE', icon: 'power', when: (c, a) => !!mlist(c, a)[a.i], on: (c, a) => !!(mlist(c, a)[a.i] || {}).on, tip: (c, a) => (mlist(c, a)[a.i] || {}).on ? 'Bypass this mangle' : 'Turn this mangle on', gen: mArgs, run: (c, a) => [O.set(ML(c, a).concat(a.i, 'on'), mlist(c, a)[a.i].on ? 0 : 1)] },
  { id: 'mangle.left', args: { i: 'int', op: 'int?' }, label: 'EARLIER', icon: 'left', when: (c, a) => a.i > 0 && !!mlist(c, a)[a.i], tip: 'Earlier in the chain', gen: mArgs, run: (c, a) => { mselSet(a, a.i - 1); return onOp(a) ? [O.move(ML(c, a), a.i, 1, a.i - 1)] : E.moveMangle(c.s, c.t, c.p, a.i, a.i - 1); } },
  { id: 'mangle.right', args: { i: 'int' }, label: 'LATER', icon: 'right', when: (c, a) => a.i >= 0 && a.i < mlist(c, a).length - 1, tip: 'Later in the chain', gen: mArgs, run: (c, a) => { mselSet(a, a.i + 1); return onOp(a) ? [O.move(ML(c, a), a.i, 1, a.i + 1)] : E.moveMangle(c.s, c.t, c.p, a.i, a.i + 1); } },
  { id: 'mangle.remove', args: { i: 'int', op: 'int?' }, label: 'REMOVE A MANGLE', icon: 'trash', when: (c, a) => !!mlist(c, a)[a.i], tip: (c, a) => onOp(a) ? 'Remove this mangle' : 'Remove this mangle and its lanes', gen: mArgs, run: (c, a) => { mselSet(a, -1); return onOp(a) ? [O.remove(ML(c, a), a.i)] : E.removeMangle(c.s, c.t, c.p, a.i); } },
  { id: 'mangle.param', args: { i: 'int', k: 'str', op: 'int?', value: 'int|str' }, label: 'A MANGLE SETTING', noIcon: 'a field', when: (c, a) => !!mlist(c, a)[a.i] && !!a.k, tip: (c, a) => a.k ? String(a.k).toUpperCase() : '',
    gen: (c, r) => { const x = mArgs(c, r); if (!x) return null; const d = D.mangleDef(c.pat.mangles[x.i].type); if (!d || !d.p.length) return null; const [k, , kind, lo, hi] = d.p[rnd(r, d.p.length)]; return Object.assign(x, { k, value: kind === 'n' ? lo + rnd(r, hi - lo + 1) : kind === 'o' ? rnd(r, D.optsOf(lo).length) : 'SONG' }); },
    run: (c, a) => { const m = mlist(c, a)[a.i], d = D.mangleDef(m.type), q = d && d.p.find(x => x[0] === a.k); let v = a.value; if (q && q[2] === 'n') v = clamp(Math.round(v), q[3], q[4]); if (q && q[2] === 'o') v = clamp(v | 0, 0, D.optsOf(q[3]).length - 1);
      return (m.p || {})[a.k] === v ? [] : [O.set(ML(c, a).concat(a.i, 'p'), Object.assign({}, m.p, { [a.k]: v }))]; } },
  // zoom and the view along time
  { id: 'roll.zoom', args: { axis: 'str', d: 'int' }, label: 'ZOOM', noIcon: 'its label', short: (c, a) => (a.axis === 'y' ? (a.d < 0 ? '▼' : '▲') : (a.d < 0 ? '−' : '+')), when: (c, a) => a.axis === 'y' ? U.roll.zy + a.d >= 0 && U.roll.zy + a.d < ROWH.length : U.roll.zx + a.d >= 0 && U.roll.zx + a.d < ZX.length,
    tip: (c, a) => (a.axis === 'y' ? (a.d < 0 ? 'Shorter rows' : 'Taller rows') : (a.d < 0 ? 'Zoom out: more steps' : 'Zoom in: wider steps')) + '', gen: (c, r) => ({ axis: r() < 0.5 ? 'x' : 'y', d: r() < 0.5 ? -1 : 1 }),
    run: (c, a) => { if (a.axis === 'y') U.roll.zy = clamp(U.roll.zy + a.d, 0, ROWH.length - 1); else { U.roll.zx = clamp(U.roll.zx + a.d, 0, ZX.length - 1); U.roll.xs = clamp(U.roll.xs, 0, Math.max(0, c.pat.len - Math.ceil(c.pat.len / ZX[U.roll.zx]))); } } },
  { id: 'lane.zoom', args: { d: 'int' }, label: 'TALLER LANES', noIcon: 'its label', short: (c, a) => a.d < 0 ? '▼' : '▲', when: (c, a) => (U.roll.lz | 0) + a.d >= 0 && (U.roll.lz | 0) + a.d <= 2, tip: (c, a) => a.d < 0 ? 'Shorter lanes' : 'Taller lanes', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.roll.lz = clamp((U.roll.lz | 0) + a.d, 0, 2); } },
  { id: 'roll.scrollx', args: { by: 'int' }, label: 'SCROLL THE STEPS', icon: 'right', when: () => U.roll.zx > 0, tip: 'Scroll along the pattern', gen: (c, r) => ({ by: rnd(r, 9) - 4 }), run: (c, a) => { U.roll.xs = clamp(U.roll.xs + a.by, 0, Math.max(0, c.pat.len - Math.ceil(c.pat.len / ZX[U.roll.zx]))); } },
  { id: 'sel.split', args: {}, writes: ['tracks.*.patterns'], label: 'SPLIT', icon: 'steps', requires: ['notes.sel', '!drum'], tip: 'Split each selected note in two', gen: () => ({}), run: c => { const idx = sel(c); U.roll.sel = []; return E.splitNotes(c.s, c.t, c.p, idx, 2); } },
  { id: 'sel.join', args: {}, label: 'JOIN', icon: 'link', when: c => sel(c).length > 1 && !c.drum, tip: 'Join touching notes of the same pitch', gen: () => ({}), run: c => { const idx = sel(c); U.roll.sel = []; return E.joinNotes(c.s, c.t, c.p, idx); } },
]);

// ======================================================================= SUBs (section 19): a box of notes that changes as the
// pattern loops. The SUB tool draws one; the strip under the grid is its chain of variants
const subsOf = c => c.pat.subs || [];
const subK = c => { const n = subsOf(c).length; return n ? clamp(U.roll.sub | 0, 0, n - 1) : -1; };
const LETTER = v => String.fromCharCode(65 + v);
const subName = k => 'SUB ' + (k + 1);
const SUB_TIP = 'Box notes to make a SUB. Drag a SUB to move it, its edges to resize it';
// a free place for a SUB (the walk's way in): one step, one row, where no SUB is
const freeRect = c => { const rows = c.drum ? [0, 1, 2, 3, 4, 5, 6, 7] : [60, 62, 64, 67, 69, 48, 72]; for (let s = 0; s < c.pat.len; ++s) for (const n of rows) { const r = { s, len: 1, lo: n, hi: n }; if (E.subFits(c.pat, r)) return r; } return null; };
const needSub = c => subsOf(c).length ? null : (r => r ? ['sub.add', r] : null)(freeRect(c));
const subArgs = (c, r) => { const n = subsOf(c).length; return n ? { k: rnd(r, n) } : null; };
const varArgs = (c, r) => { const a = subArgs(c, r); return a ? Object.assign(a, { v: rnd(r, subsOf(c)[a.k].vars.length) }) : null; };
const hasVar = (c, a) => !!subsOf(c)[a.k] && !!subsOf(c)[a.k].vars[a.v];
C.need('notes.variation', hasVar, 'a SUB and a variation of it on the pattern (k, v)');
// the variant playing now on this pattern (null when it is not playing)
const playingVar = (c, k) => { const u = subsOf(c)[k], ps = V.playStep(c.t); if (!u || ps == null || c.tr.cur !== c.p) return null; const st = M.trackState && M.trackState[c.t]; return E.variantAt(u, st ? st.pass | 0 : 0); };
V.subPlaying = playingVar;
C.defs('notes', [
  { id: 'roll.sub', args: {}, label: 'SUB', short: 'SUB', icon: 'sub', keys: ['b'], shadows: ['keys.note'], on: () => U.roll.tool === 2, tip: 'Draw SUBs: notes that change each time the pattern loops', gen: () => ({}), run: () => { U.roll.tool = 2; } },
  { id: 'sub.add', args: { hi: 'int', len: 'int', lo: 'int', s: 'int' }, label: 'NEW SUB', icon: 'sub', when: (c, a) => a.len >= 1 && subsOf(c).length < E.SUB_MAX && E.subFits(c.pat, a), tip: 'Make a SUB of these steps and rows',
    gen: (c, r) => { const s = rnd(r, c.pat.len), len = 1 + rnd(r, Math.min(8, c.pat.len - s)), lo = c.drum ? rnd(r, 8) : 36 + rnd(r, 48), hi = c.drum ? clamp(lo + rnd(r, 3), 0, 7) : lo + rnd(r, 12); return { s, len, lo, hi }; },
    run: (c, a) => { U.roll.sub = subsOf(c).length; U.roll.sel = []; Host.say(subName(U.roll.sub) + ' made. Its variant A is the notes in it'); return E.addSub(c.s, c.t, c.p, a); } },
  { id: 'sub.pick', args: { k: 'int' }, label: 'A SUB', noIcon: 'its name', short: (c, a) => subName(a.k), on: (c, a) => subK(c) === a.k, when: (c, a) => !!subsOf(c)[a.k], needs: needSub,
    tip: (c, a) => { const u = subsOf(c)[a.k]; return u ? subName(a.k) + ', steps ' + (u.s + 1) + ' to ' + (u.s + u.len) + ', ' + u.vars.length + ' variant' + (u.vars.length > 1 ? 's' : '') + '. Click to show its chain' : ''; }, gen: subArgs, run: (c, a) => { U.roll.sub = a.k; } },
  { id: 'sub.show', args: { k: 'int', v: 'int' }, writes: ['tracks.*.patterns'], label: 'A VARIANT', noIcon: 'its letter', short: (c, a) => LETTER(a.v), on: (c, a) => hasVar(c, a) && (subsOf(c)[a.k].sel || 0) === a.v, requires: ['notes.variation'], needs: needSub,
    tip: (c, a) => hasVar(c, a) ? 'Variant ' + LETTER(a.v) + ', plays ' + subsOf(c)[a.k].vars[a.v].rep + (subsOf(c)[a.k].vars[a.v].rep > 1 ? ' times' : ' time') + '. Click to edit it, drag to move it in the chain' : '', gen: varArgs,
    run: (c, a) => { U.roll.sub = a.k; U.roll.sel = []; return E.showVariant(c.s, c.t, c.p, a.k, a.v); } },
  { id: 'sub.addVar', args: { k: 'int' }, label: 'NEW VARIANT', icon: 'plus', when: (c, a) => !!subsOf(c)[a.k] && subsOf(c)[a.k].vars.length < E.VAR_MAX, needs: needSub, tip: 'Add an empty variant after this one', gen: subArgs,
    run: (c, a) => { U.roll.sub = a.k; U.roll.sel = []; return E.addVariant(c.s, c.t, c.p, a.k, false); } },
  { id: 'sub.dupVar', args: { k: 'int' }, label: 'DUPLICATE VARIANT', icon: 'dup', when: (c, a) => !!subsOf(c)[a.k] && subsOf(c)[a.k].vars.length < E.VAR_MAX, needs: needSub, tip: 'Duplicate this variant', gen: subArgs,
    run: (c, a) => { U.roll.sub = a.k; U.roll.sel = []; return E.addVariant(c.s, c.t, c.p, a.k, true); } },
  { id: 'sub.delVar', args: { k: 'int', v: 'int' }, label: 'DELETE VARIANT', icon: 'trash', when: (c, a) => hasVar(c, a) && subsOf(c)[a.k].vars.length > 1, tip: 'Delete this variant', gen: varArgs,
    needs: c => { const u = subsOf(c)[0]; return !u ? needSub(c) : u.vars.length < 2 ? ['sub.addVar', { k: 0 }] : null; },
    run: (c, a) => { U.roll.sel = []; return E.removeVariant(c.s, c.t, c.p, a.k, a.v); } },
  { id: 'sub.moveVar', args: { k: 'int', to: 'int', v: 'int' }, label: 'MOVE VARIANT', icon: 'hand', when: (c, a) => hasVar(c, { k: a.k, v: a.v }) && a.to >= 0 && a.to < subsOf(c)[a.k].vars.length && a.to !== a.v, tip: 'Move the variant in the chain',
    gen: (c, r) => { const a = varArgs(c, r); return a ? Object.assign(a, { to: rnd(r, subsOf(c)[a.k].vars.length) }) : null; },
    needs: c => { const u = subsOf(c)[0]; return !u ? needSub(c) : u.vars.length < 2 ? ['sub.addVar', { k: 0 }] : null; },
    run: (c, a) => E.moveVariant(c.s, c.t, c.p, a.k, a.v, a.to) },
  { id: 'sub.rep', args: { k: 'int', v: 'int' }, label: 'REPEATS', noIcon: 'a number', requires: ['notes.variation'], needs: needSub, tip: 'How many times this variant plays before the next one',
    value: { path: (c, a) => ['tracks', c.t, 'patterns', c.p, 'subs', a.k, 'vars', a.v, 'rep'] }, gen: (c, r) => { const a = varArgs(c, r); return a ? Object.assign(a, { value: 1 + rnd(r, 16) }) : null; } },
  { id: 'sub.dissolve', args: { k: 'int' }, label: 'PLAIN NOTES', icon: 'init', when: (c, a) => !!subsOf(c)[a.k], needs: needSub, tip: 'Turn the SUB back into notes, keeping the variant shown', gen: subArgs,
    run: (c, a) => { U.roll.sub = Math.max(0, a.k - 1); Host.say(subName(a.k) + ' is plain notes again'); return E.dissolveSub(c.s, c.t, c.p, a.k); } },
  // the box: its steps and rows (the notes stay where they are: the box decides which are the shown variant's)
  { id: 'sub.resize', args: { hi: 'int', k: 'int', len: 'int', lo: 'int', s: 'int' }, label: 'RESIZE SUB', icon: 'ruler', when: (c, a) => E.resizeSub(c.s, c.t, c.p, a.k, rectOf(a), topOf(c)).length > 0, needs: needSub,
    tip: 'Change the steps and rows the SUB covers', gen: (c, r) => { const a = subArgs(c, r); if (!a) return null; const x = Object.assign(E.subRect(subsOf(c)[a.k]), a); x[['s', 'len', 'lo', 'hi'][rnd(r, 4)]] += r() < 0.5 ? -1 : 1; return x; },
    run: (c, a) => { U.roll.sub = a.k; const n = E.subDrops(c.pat, a.k, rectOf(a)); if (n) Host.say(dropText(n)); return E.resizeSub(c.s, c.t, c.p, a.k, rectOf(a), topOf(c)); } },
  { id: 'sub.move', args: { k: 'int', lo: 'int', s: 'int' }, label: 'MOVE SUB', icon: 'hand', when: (c, a) => E.moveSub(c.s, c.t, c.p, a.k, a, topOf(c)).length > 0, needs: needSub,
    tip: 'Move the SUB and its variants. The notes under it stay', gen: (c, r) => { const a = subArgs(c, r); if (!a) return null; const u = subsOf(c)[a.k], d = r() < 0.5 ? -1 : 1; return Object.assign(a, r() < 0.5 ? { s: u.s + d, lo: u.lo } : { s: u.s, lo: u.lo + d }); },
    run: (c, a) => { U.roll.sub = a.k; return E.moveSub(c.s, c.t, c.p, a.k, a, topOf(c)); } },
]);
// ======================================================================= a SUB's box by hand: with the SUB tool its edges and
// corners resize it and a drag inside moves it; with any tool, a drag of its letter tag moves it. Nothing changes until
// the drag ends (one undo step); meanwhile the box it will be is drawn dashed, and what it drops is said beside it
const topOf = c => c.drum ? 7 : 127;
const rectOf = a => ({ s: a.s, len: a.len, lo: a.lo, hi: a.hi });
const GRIP = /^sub\.(move|tag|l|r|t|b|tl|tr|bl|br)\d+$/;
const dropText = n => n + (n > 1 ? ' notes' : ' note') + ' in other variants dropped. Undo brings them back';
// geo (a grid's): box(u) -> [x, y, w, h] or null; clip [x, y, w, h]; gx, sw (step 0's x, a step's width); rows: null
// (the 303 steps: no rows) or { y0, rh, n, note(r) (the note of the row r from the top), down (notes rise downward) }
function subWant(c, k, part, d, mx, my, geo) {
  const u = subsOf(c)[k], R = geo.rows, rowAt = y => R ? R.note(clamp(Math.floor((y - R.y0) / R.rh), 0, R.n - 1)) : null;
  if (part === 'move' || part === 'tag') {
    const n0 = rowAt(d.y0), n1 = rowAt(my), want = { s: u.s + Math.round((mx - d.x0) / geo.sw), lo: u.lo + (n0 != null && n1 != null ? n1 - n0 : 0) };
    return { want: Object.assign({ len: u.len }, want, { hi: want.lo + u.hi - u.lo }), r: E.subReach(c.pat, k, want, topOf(c), true) };
  }
  const want = E.subRect(u), edge = Math.round((mx - geo.gx) / geo.sw);
  if (/l/.test(part)) { want.len = u.s + u.len - edge; want.s = edge; }
  if (/r/.test(part)) want.len = edge - u.s;
  if (R && /[tb]/.test(part)) { // the line between two rows nearest the finger: the row past it is the box's last
    const e = clamp(Math.round((my - R.y0) / R.rh), 0, R.n), n = R.note(/t/.test(part) ? Math.min(R.n - 1, e) : Math.max(0, e - 1));
    if (n != null) want[/t/.test(part) === !R.down ? 'hi' : 'lo'] = n;
  }
  return { want, r: E.subReach(c.pat, k, want, topOf(c)) };
}
// the grips of the SUBs on a grid (after its own region, so they take the pointer where they are)
function subGrips(c, geo) {
  const [cx, cy, cw, ch] = geo.clip, tool = U.roll.tool === 2;
  const cut = (x, y, w, h) => { const x0 = Math.max(cx, x), y0 = Math.max(cy, y), x1 = Math.min(cx + cw, x + w), y1 = Math.min(cy + ch, y + h); return x1 - x0 >= 2 && y1 - y0 >= 2 ? [x0, y0, x1 - x0, y1 - y0] : null; };
  subsOf(c).forEach((u, k) => {
    const b = geo.box(u); if (!b) return;
    const [x, y, w, h] = b.map(Math.round), name = subName(k), e = clamp(Math.floor(Math.min(w, h) / 4), 2, 4);
    const grip = (part, rect, cursor, tip, float) => { const q = cut(...rect); if (!q) return;
      const moving = part === 'move' || part === 'tag';
      // a SUB over the whole grid in view (every step and row shown): its move grip is the grid's own rect, a control on
      // top of the grid by design (with the SUB tool a click there picks the SUB either way), not one hiding another
      if (part === 'move' && q.every((v, i) => Math.abs(v - geo.clip[i]) < 1)) float = true;
      K.region(...q, { id: 'sub.' + part + k, cursor, float, cmds: moving ? ['sub.move', 'sub.pick'] : ['sub.resize'], tip,
        down: () => { U.roll.sedit = null; },
        move: (mx, my) => { const d = K.drag; if (!d.moved) return; const cc = C.ctx(), w2 = subWant(cc, k, part, d, mx, my, geo); U.roll.sedit = Object.assign(w2, { k, drop: moving ? 0 : E.subDrops(cc.pat, k, w2.r) }); },
        up: (mx, my, d) => {
          const ed = U.roll.sedit, cc = C.ctx(), now = subsOf(cc)[k]; U.roll.sedit = null;
          if (!d.moved) { C.exec('sub.pick', { k }); return; }
          if (!ed || !now) return;
          if (!E.sameRect(ed.r, ed.want)) { const w2 = ed.want, inside = w2.s >= 0 && w2.s + w2.len <= cc.pat.len && w2.lo >= 0 && w2.hi <= topOf(cc); Host.say(inside ? 'Stopped at the next SUB. SUBs cannot overlap' : 'Stopped at the edge of the pattern'); }
          if (E.sameRect(ed.r, now)) return;
          if (moving) C.exec('sub.move', { k, s: ed.r.s, lo: ed.r.lo }); else C.exec('sub.resize', Object.assign({ k }, ed.r));
        } }); };
    if (tool) {
      grip('move', [x, y, w, h], 'hand', 'Drag to move ' + name + '. Click to show its chain');
      grip('l', [x - e, y + e, 2 * e, h - 2 * e], 'ew', 'Drag to change where ' + name + ' starts', true);
      grip('r', [x + w - e, y + e, 2 * e, h - 2 * e], 'ew', 'Drag to change where ' + name + ' ends', true);
      if (geo.rows) {
        grip('t', [x + e, y - e, w - 2 * e, 2 * e], 'ns', 'Drag to change the rows ' + name + ' covers', true);
        grip('b', [x + e, y + h - e, w - 2 * e, 2 * e], 'ns', 'Drag to change the rows ' + name + ' covers', true);
        for (const [p, px, py] of [['tl', x, y], ['tr', x + w, y], ['bl', x, y + h], ['br', x + w, y + h]]) grip(p, [px - e, py - e, 2 * e, 2 * e], 'cross', 'Drag to resize ' + name, true);
      }
    } else {
      const tw = Math.ceil(G.tw(LETTER(u.sel || 0), 'small')) + 6;
      if (w > tw + 2 && h > 10) grip('tag', [x + 1, y + 1, tw, 10], 'hand', 'Drag to move ' + name + '. Click to show its chain');
    }
  });
}
// a SUB's handles (on hover, with the SUB tool) and the box it is becoming (a drag), drawn on its grid
function subHandles(c, k, b, rows) {
  const [x, y, w, h] = b.map(Math.round), dragging = K.drag && GRIP.test(K.drag.h.id);
  if (U.roll.tool === 2 && !dragging && K.over(x - 5, y - 5, w + 10, h + 10)) {
    const pts = rows ? [[x, y], [x + w / 2, y], [x + w, y], [x, y + h / 2], [x + w, y + h / 2], [x, y + h], [x + w / 2, y + h], [x + w, y + h]] : [[x, y + h / 2], [x + w, y + h / 2]];
    for (const [px, py] of pts) { G.fill(Math.round(px) - 3, Math.round(py) - 3, 6, 6, 'white'); G.frame(Math.round(px) - 3, Math.round(py) - 3, 6, 6, 'black'); }
  }
  if (K.isHover('sub.tag' + k)) G.frame(x + 1, y + 1, Math.ceil(G.tw(LETTER(subsOf(c)[k].sel || 0), 'small')) + 6, 10, 'white');
}
function subPreview(c, box) {
  const ed = U.roll.sedit; if (!ed || !ed.r || !K.drag || !GRIP.test(K.drag.h.id)) return;
  const b = box(ed.r); if (!b) return;
  const [x, y, w, h] = b.map(Math.round); band(x, y, x + w - 1, y + h - 1);
  if (ed.drop) { const s = 'DROPS ' + ed.drop + (ed.drop > 1 ? ' NOTES' : ' NOTE'), tw = Math.ceil(G.tw(s, 'small')) + 6; G.fill(x + 1, y + h - 11, tw, 10, 'rec'); K.label('sub.drop', x + 2, y + h - 6, tw - 2, s, 'white', 'small'); }
}
// a box drawn with the SUB tool: steps s0..s1 and rows of notes n0..n1 (in any order). A click inside a SUB picks it
function subGesture(c, s0, s1, n0, n1, moved) {
  const r = { s: Math.min(s0, s1), len: Math.abs(s1 - s0) + 1, lo: Math.min(n0, n1), hi: Math.max(n0, n1) };
  const k = subsOf(c).findIndex(u => E.subInside(u, { s: r.s, n: r.lo }));
  if (!moved && k >= 0) return C.exec('sub.pick', { k });
  if (subsOf(c).length >= E.SUB_MAX) { Host.say('A pattern holds ' + E.SUB_MAX + ' SUBs at most'); return false; }
  if (!E.subFits(c.pat, r)) { Host.say('SUBs cannot overlap'); return false; }
  return C.exec('sub.add', r);
}
// the SUBs on a grid: box(u) -> [x, y, w, h] or null (not in view). The one whose chain shows is framed in amber; the
// variant playing, when it is not the one shown, is drawn as outlines
function drawSubs(c, box, noteBox, rows = true) {
  const kk = subK(c);
  subsOf(c).forEach((u, k) => {
    const b = box(u); if (!b) return;
    const [x, y, w, h] = b.map(Math.round), on = k === kk;
    G.alpha(on ? 0.14 : 0.07); G.fill(x, y, w, h, 'amber'); G.alpha(1);
    G.frame(x, y, w, h, on ? 'amber' : 'amberDk'); if (on) G.frame(x + 1, y + 1, w - 2, h - 2, 'amberDk');
    const tag = LETTER(u.sel || 0), tw = Math.ceil(G.tw(tag, 'small')) + 6;
    if (w > tw + 2 && h > 10) { G.fill(x + 1, y + 1, tw, 10, on ? 'amber' : 'amberDk'); K.label('sub.tag' + k, x + 2, y + 6, tw - 2, tag, 'ink', 'small', 'center'); }
    const pv = playingVar(c, k);
    if (pv != null && pv !== (u.sel || 0) && noteBox) for (const nt of E.variantNotes(c.pat, k, pv)) { const nb = noteBox(nt); if (nb) G.frame(...nb.map(Math.round), 'amber'); }
    subHandles(c, k, b, rows);
  });
  subPreview(c, box);
}
// the strip under the grid: the SUBs, then the chain of the one picked (a cell a variant, as wide as its repeats, the
// shown one lit, the one playing marked), its repeats, add, copy, delete, plain notes
function subStrip(c, x0, y0, w) {
  const k = subK(c); if (k < 0) return;
  const u = subsOf(c)[k], sel0 = u.sel || 0, col = G.TRACK[U.track % 8];
  G.fill(x0, y0 - 2, w, 22, 'g11');
  const f = K.flow(x0, y0, 3);
  subsOf(c).forEach((q, j) => K.button('sub.k' + j, f.take(44), y0, 44, 18, { cmd: 'sub.pick', args: { k: j }, font: 'small', col: 'amber', ink: 'ink' }));
  const rw = 96 + 3 + 22 * 3 + 3 * 3 + 90, cx = f.x + 4, cw = x0 + w - rw - cx - 6, tot = u.vars.reduce((a, v) => a + v.rep, 0);
  // the cells: as wide as their repeats when that fits, else all alike
  const unit = Math.min(24, (cw - 2 * u.vars.length) / tot), even = unit < 12, eachW = (cw - 2 * u.vars.length) / u.vars.length;
  const widths = u.vars.map(v => Math.floor(even ? eachW : v.rep * unit)), xs = [];
  let x = cx; widths.forEach(ww => { xs.push(x); x += ww + 2; });
  const pv = playingVar(c, k), drag = K.drag && K.drag.h && /^sub\.v/.test(K.drag.h.id) ? K.drag : null;
  const slotAt = mx => { let to = u.vars.length - 1; for (let i = 0; i < xs.length; ++i) if (mx < xs[i] + widths[i]) { to = i; break; } return to; };
  u.vars.forEach((v, i) => {
    const vx = xs[i], ww = widths[i], id = 'sub.v' + i, shown = i === sel0;
    K.bevel3(vx, y0, ww, 18, K.isDrag(id), shown ? col + 'l' : pv === i ? 'play' : 'g12');
    if (pv === i) { G.fill(vx + 1, y0 + 13, ww - 2, 4, 'play'); G.fill(vx + 1, y0 + 12, ww - 2, 1, 'black'); }
    const lab = LETTER(i) + (v.rep > 1 && ww >= 30 ? ' x' + v.rep : '');
    K.label(id + '.l', vx + 2, y0 + 8, ww - 4, lab, 'ink', 'small', 'center');
    K.region(vx, y0, ww, 18, { id, cursor: 'finger', cmds: ['sub.show', 'sub.moveVar'], tip: C.tipOf('sub.show', { k, v: i }), down: () => {},
      up: (mx, my, d) => { if (!d.moved) { C.exec('sub.show', { k, v: i }); return; } const to = slotAt(mx); if (to !== i) C.exec('sub.moveVar', { k, v: i, to }); } });
  });
  if (drag && drag.moved) { const i = +drag.h.id.slice(5), to = slotAt(K.mouse.x); if (to !== i && xs[to] != null) G.fill(to > i ? xs[to] + widths[to] : xs[to] - 2, y0 - 1, 2, 20, 'white'); }
  const g = K.flow(x0 + w - rw, y0, 3);
  K.field('sub.rep', g.take(96), y0, 96, 18, Object.assign(C.bind('sub.rep', { k, v: sel0 }), { label: 'REPEATS', min: 1, max: E.REP_MAX, def: 1 }));
  K.button('sub.add', g.take(22), y0, 22, 18, { cmd: 'sub.addVar', args: { k }, label: '' });
  K.button('sub.dup', g.take(22), y0, 22, 18, { cmd: 'sub.dupVar', args: { k }, label: '' });
  K.button('sub.del', g.take(22), y0, 22, 18, { cmd: 'sub.delVar', args: { k, v: sel0 }, label: '' });
  K.button('sub.plain', g.take(90), y0, 90, 18, { cmd: 'sub.dissolve', args: { k }, font: 'small', label: 'PLAIN NOTES' });
}

function draw(r) {
  const tr = V.tr(), p = V.pattern(), drum = V.drum(), mono = V.mono(), ctx = C.ctx();
  if (U.roll.selKey !== selKey(ctx)) { U.roll.sel = []; U.roll.selKey = selKey(ctx); }
  const c = V.header(r, 'NOTES', 'pPattern', G.tc(U.track, 'd'));
  // ---- the patterns of this track, along the header
  let x = r.x + 160;
  const maxX = r.x + r.w - 196;
  tr.patterns.forEach((q, i) => {
    const w = Math.max(34, Math.ceil(G.tw(q.name)) + 16); if (x + w > maxX) return;
    const queued = M.trackState && M.trackState[U.track] && M.trackState[U.track].queued === i;
    K.button('pat.' + i, x, r.y + 4, w, 18, { cmd: 'pattern.launch', args: { i }, on: tr.cur === i || (queued && Math.floor(K.now() / 200) % 2), col: G.TRACK[U.track % 8], ink: 'ink' });
    x += w + 3;
  });
  const bx = r.x + r.w - 190;
  K.button('pat.new', bx, r.y + 4, 26, 18, { cmd: 'pattern.new', label: '' });
  K.button('pat.dup', bx + 30, r.y + 4, 26, 18, { cmd: 'pattern.dup', label: '' });
  K.button('pat.del', bx + 60, r.y + 4, 26, 18, { cmd: 'pattern.delete', label: '' });
  K.button('pat.init', bx + 90, r.y + 4, 26, 18, { cmd: 'pattern.clear', label: '' });
  K.menuButton('pat.groove', bx + 118, r.y + 4, 70, 18, { cmd: 'menu.groove', menuW: 200, items: () => grooveItems() });

  // ---- the tools (DRAW, SELECT and SUB each with its word; the row fits a MONO track's, the widest: ROLL and STEPS too)
  const ty = c.y, f = K.flow(c.x + 6, ty, 5);
  K.button('roll.draw', f.take(54), ty, 54, 20, { cmd: 'roll.draw' });
  K.button('roll.sel', f.take(70), ty, 70, 20, { cmd: 'roll.select' });
  K.button('roll.sub', f.take(46), ty, 46, 20, { cmd: 'roll.sub' });
  K.textField('pat.name', f.take(60), ty, 60, 20, Object.assign(C.bind('pattern.name'), { max: 10, elide: true }));
  K.field('pat.len', f.take(76), ty, 76, 20, C.bind('pattern.len'));
  K.pick('pat.div', f.take(80), ty, 80, 20, Object.assign(C.bind('track.div'), { short: v => D.DIVS[v].replace(' ', '') }));
  if (!drum) {
    if (mono) { const vx = f.take(126); K.tabs('pat.view', vx, ty, 126, 20, [0, 1].map(v => ({ id: 'pat.view.' + v, cmd: 'notes.view', args: { v } }))); }
    if (!mono || U.roll.view === 0) {
      K.pick('pat.fold', f.take(98), ty, 98, 20, Object.assign(C.bind('roll.fold'), { label: 'FOLD', opts: D.FOLDS.map((s, i) => ({ label: s, icon: 'fold', tip: D.FOLD_TIP[i] })), def: 0, short: v => D.FOLDS[v].slice(0, 3) }));
      K.pick('pat.chord', f.take(80), ty, 80, 20, Object.assign(C.bind('roll.chord'), { label: undefined, opts: (M.CHORDS || ['NOTE']).map(s => ({ label: s, icon: s === 'NOTE' ? 'piano' : 'chord' })), def: 0, short: v => (M.CHORDS || ['NOTE'])[v].slice(0, 3) }));
    }
    K.button('pat.snap', f.take(24), ty, 24, 20, { cmd: 'track.snap', label: '' });
    K.button('pat.tdn', f.take(22), ty, 22, 20, { cmd: 'notes.transpose', args: { d: -1 }, label: '' });
    K.button('pat.tup', f.take(22), ty, 22, 20, { cmd: 'notes.transpose', args: { d: 1 }, label: '' });
  }
  // the zoom
  const zf = K.flow(c.x + c.w - 4 * 21, ty + 26, 1), zy = ty + 26;
  K.button('roll.zxo', zf.take(20), zy, 20, 18, { cmd: 'roll.zoom', args: { axis: 'x', d: -1 } });
  K.button('roll.zxi', zf.take(20), zy, 20, 18, { cmd: 'roll.zoom', args: { axis: 'x', d: 1 } });
  K.button('roll.zyo', zf.take(20), zy, 20, 18, { cmd: 'roll.zoom', args: { axis: 'y', d: -1 } });
  K.button('roll.zyi', zf.take(20), zy, 20, 18, { cmd: 'roll.zoom', args: { axis: 'y', d: 1 } });
  // the pattern's mangles, then the notes, then velocity and the lanes
  // a singing track: WORDS (a menu), and the word picked (its sounds, where they came from, how early, SAY IT AS) in place
  // of the mangles' chain while it is picked
  const wbw = W.shows(tr) ? W.bar(c.x, ty + 26, c.w - 214) : 0, picked = wbw >= c.w - 214;
  const strip = picked ? 0 : mangleStrip(tr, p.mangles, c.x + wbw, ty + 26, c.w - 214 - wbw);
  // FOLLOW, where you see the notes: amber when the chords move them; OFF in red (the menu has FOLLOW, KEEPING THE SOUND)
  if (!drum) { const fo = tr.follow || 'DEGREE', on = fo !== 'OFF';
    K.menuButton('pat.follow', c.x + c.w - 210, ty + 26, 120, 18, { cmd: 'menu.follow', label: 'FOLLOW ' + V.FOLLOW_SHORT[Math.max(0, V.FOLLOWS.indexOf(fo))], icon: 'chord', on, col: 'amber', ink: 'ink', inkOff: 'recDk', font: 'small', menuW: 210,
      tip: tr.name + (on ? ' follows the chords: ' + fo : ' does not follow the chords'), items: () => V.followItems(U.track) }); }
  const vis = Math.max(1, Math.ceil(p.len / ZX[U.roll.zx])); U.roll.xs = clamp(U.roll.xs, 0, Math.max(0, p.len - vis));
  const subH = subsOf(ctx).length ? 24 : 0;
  const gx = c.x, gy = ty + 50 + strip, gw = c.w, lowerH = [116, 156, 206][U.roll.lz] || 116, gh = c.h - (gy - c.y) - lowerH - 6 - subH, xs = U.roll.xs;
  // the scroll bars (the machine's, K.scrollbar): the piano roll's rows down its right (the lanes keep that width free,
  // so their steps stay under the roll's), the steps along the foot of the grid when they do not all show
  const SB = K.SB(), rows = !drum && !(mono && U.roll.view === 1), rr = rows ? SB + 2 : 0, hb = vis < p.len ? SB + 2 : 0;
  const steps = drum ? drumGrid(tr, p, gx, gy, gw - rr, gh - hb, xs, vis) : !rows ? stepView(tr, p, gx, gy, gw - rr, gh - hb, xs, vis) : roll(tr, p, gx, gy, gw - rr, gh - hb, xs, vis);
  if (hb) stepsBar = K.scrollbar('roll.sbx', steps.x, gy + gh - SB, steps.w, SB, { pos: xs, view: vis, total: p.len, cmd: 'roll.scrollx', area: { x: steps.x, y: gy, w: steps.w, h: c.y + c.h - gy }, // (the lanes under it go along)
    set: v => C.exec('roll.scrollx', { by: v - U.roll.xs }), tip: 'Scroll along the pattern' });
  else stepsBar = null;
  if (subH) subStrip(C.ctx(), gx, gy + gh + 6, gw);
  lower(tr, p, gx, gy + gh + 6 + subH, gw, lowerH, xs, vis, rr);
}
// the steps' bar drawn last (a trackpad's left and right, a pixel a pixel; before it is drawn, a step a gesture)
let stepsBar = null;
const stepsWheel = px => { if (stepsBar) stepsBar.hwheel(px); else C.exec('roll.scrollx', { by: px > 0 ? 1 : -1 }); };
function grooveItems() {
  const pk = V.presetPicker({ for: 'grooves' });
  const items = pk.items.map(it => ({ cmd: 'preset.load', args: { for: 'grooves', name: it.name }, hint: it.src === 'USER' ? 'USER' : '' }));
  if (!items.length) items.push({ label: 'NO GROOVES YET', disabled: true });
  items.push({ sep: true }, { cmd: 'groove.save' });
  return items;
}

// ======================================================================= the rubber band: a dashed box on the pixel grid
function band(x0, y0, x1, y1) {
  const x = Math.round(Math.min(x0, x1)), y = Math.round(Math.min(y0, y1)), w = Math.round(Math.abs(x1 - x0)), h = Math.round(Math.abs(y1 - y0));
  for (let k = 0; k < w; k += 4) { G.fill(x + k, y, Math.min(2, w - k), 1, 'white'); G.fill(x + k, y + h, Math.min(2, w - k), 1, 'white'); }
  for (let k = 0; k < h; k += 4) { G.fill(x, y + k, 1, Math.min(2, h - k), 'white'); G.fill(x + w, y + k, 1, Math.min(2, h - k), 'white'); }
}
// a SUB being drawn: an amber box
function sband(gridId) { const b = U.roll.sband; if (!b || !K.drag || K.drag.h.id !== gridId) return; const x = Math.round(Math.min(b[0], b[2])), y = Math.round(Math.min(b[1], b[3])), w = Math.round(Math.abs(b[2] - b[0])), h = Math.round(Math.abs(b[3] - b[1])); G.frame(x, y, Math.max(2, w), Math.max(2, h), 'amber', 2); }
// a box gesture on a grid: noteIn(rect) -> the indexes inside
const boxStart = (d, mx, my) => { d.mode = 'band'; d.bx = mx; d.by = my; U.roll.band = [mx, my, mx, my]; };
const boxMove = (d, mx, my) => { U.roll.band = [d.bx, d.by, mx, my]; };
const boxEnd = (d, inside) => { const b = U.roll.band; U.roll.band = null; if (!b) return; C.exec('sel.set', { idxs: inside(Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])), add: K.mouse.shift }); };
// a drag of the selection: the moves so far, applied as they grow (one undo step)
const selDrag = (d, ds, dn) => { const pds = d.ds || 0, pdn = d.dn || 0; if (ds === pds && dn === pdn) return; C.exec('sel.move', { ds: ds - pds, dn: dn - pdn }, { merge: 'drag:' + d.t0 }); d.ds = ds; d.dn = dn; };

// ======================================================================= the rows a roll shows
function rowsOf(p) {
  const s = M.song, f = U.roll.fold;
  if (f === 0) return null;
  let set;
  if (f === 1) { set = []; for (let n = 24; n <= 96; ++n) if (M.inScale(n, s)) set.push(n); }
  else if (f === 2) { const pcs = new Set(V.chords().flatMap(ch => ch.notes)); set = []; for (let n = 24; n <= 96; ++n) if (pcs.has(n % 12)) set.push(n); if (!set.length) for (let n = 36; n <= 84; ++n) if (M.inScale(n, s)) set.push(n); }
  else { set = [...new Set(p.notes.map(n => n.n))].sort((a, b) => a - b); }
  return set.sort((a, b) => b - a);
}

// ======================================================================= the piano roll
function roll(tr, p, x0, y0, w, h, xs, vis) {
  const s = M.song, labW = 38, gx0 = x0 + labW, gw = w - labW, sw = gw / vis, gx = gx0 - xs * sw, ctx = C.ctx(), selected = new Set(sel(ctx)), words = W.shows(tr);
  const folded = rowsOf(p);
  let rows, noteOfRow, rowOf;
  const vrows = folded ? Math.max(1, folded.length) : 127;
  const shown = Math.min(vrows, Math.floor(h / ROWH[U.roll.zy]));
  const rh = h / shown;
  if (folded) {
    U.roll.fscroll = clamp(U.roll.fscroll || 0, 0, Math.max(0, folded.length - shown));
    const off = U.roll.fscroll;
    rows = shown; noteOfRow = r => folded[r + off]; rowOf = n => { const i = folded.indexOf(n); return i < 0 ? -1 : i - off; };
  } else {
    U.roll.scroll = clamp(U.roll.scroll, 0, 127 - shown);
    const top = U.roll.scroll + shown - 1;
    rows = shown; noteOfRow = r => top - r; rowOf = n => top - n;
  }
  G.well(x0, y0, w, h, 'well');
  const col = G.TRACK[U.track % 8];
  const pcs = new Set(V.chords().flatMap(ch => ch.notes));
  // the scene's home chord (its sequence's first), marked at the left: what the notes follow from
  const sc = s.scenes[s.curScene] || s.scenes[0], pr = V.progOfScene ? V.progOfScene(s, sc) : null, home = pr && pr.chords[0] ? new Set(window.S88Chords.spell(pr.chords[0], s).map(n => ((n % 12) + 12) % 12)) : new Set();
  const scroll = d => C.exec('view.scroll') && scrollRoll(d, folded, shown);
  for (let r = 0; r < rows; ++r) {
    const n = noteOfRow(r), y = y0 + r * rh; if (n == null) continue;
    const inS = M.inScale(n, s), root = ((n - s.key) % 12 + 12) % 12 === 0;
    G.fill(gx0, y, gw, rh, root ? 'well2' : inS ? 'well' : 'black');
    if (U.roll.fold === 2 && pcs.has(n % 12)) G.fill(gx0, y, 2, rh, 'amber');
    G.fill(gx0, y + rh - 1, gw, 1, n % 12 === 0 ? 'wellLine2' : 'wellLine');
    const blk = BLACK.includes(n % 12);
    G.fill(x0, y, labW - 1, rh, blk ? 'g2' : 'g12'); G.fill(x0, y + rh - 1, labW - 1, 1, 'g6');
    if (home.has(n % 12)) G.fill(x0 + labW - 5, y + 1, 4, Math.max(1, rh - 2), 'amber');
    if (rh >= 9 && (folded || n % 12 === 0 || rh >= 12)) K.label('roll.lab' + r, x0 + 3, y + rh / 2, labW - 6, M.noteName(n), blk ? 'white' : 'ink', rh >= 12 ? 'ui' : 'small');
    K.region(x0, y, labW - 1, rh, { id: 'roll.key' + r, cursor: 'finger', cmd: 'keys.play', tip: 'Play ' + M.noteName(n) + (home.has(n % 12) ? ' (in the home chord, ' + window.S88Chords.name(pr.chords[0], s) + ')' : ''),
      down: () => C.exec('keys.play', { n, vel: 100, on: true }), up: () => C.exec('keys.play', { n, on: false }), wheel: (d, sh) => { if (K.mouse.meta) return C.exec('roll.zoom', { axis: 'y', d }); scroll(d, sh); } });
  }
  if (folded && !folded.length) K.label('roll.empty', gx0 + 20, y0 + h / 2, gw - 40, U.roll.fold === 3 ? 'No notes yet: set FOLD to NONE to draw' : 'Nothing to show', 'wellText', 'ui', 'center');
  G.clip(gx0, y0, gw, h);
  for (let st = 0; st <= p.len; ++st) G.fill(gx + st * sw, y0, 1, h, st % 16 === 0 ? 'wellBar' : st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) { G.alpha(0.35); G.fill(gx + ps * sw, y0, sw, h, 'play'); G.alpha(1); G.fill(gx + ps * sw, y0, 2, h, 'play'); }
  // what the mangles make of it: ghost notes, outlined (the engine's own render when it has one)
  const gn = p.mangles.some(m => m.on) ? ghostNotes(U.track, tr.cur) : null, hide = nt => (p.subs || []).some(u => (u.sel || 0) !== 0 && E.subInside(u, nt)); // (the preview plays each SUB's first variant)
  if (gn) for (const nt of gn) { if (hide(nt)) continue; const r = rowOf(nt.n); if (r < 0 || r >= rows || nt.s >= p.len) continue; const x = Math.round(gx + nt.s * sw + 1), y = Math.round(y0 + r * rh + 2), nw = Math.max(3, Math.round(Math.min(nt.l || 1, p.len - nt.s) * sw - 2)); G.frame(x, y, nw, Math.max(2, Math.round(rh - 4)), col + 'l'); }
  // notes (inside the grid: a long note stops at its edge)
  p.notes.forEach((nt, i) => {
    const r = rowOf(nt.n); if (r < 0 || r >= rows) return;
    const x = gx + nt.s * sw + 1, y = y0 + r * rh + 1, nw = Math.max(3, Math.min(nt.l, p.len - nt.s) * sw - 2), nh = rh - 2, on = selected.has(i);
    G.fill(x, y, nw, nh, on ? col + 'l' : nt.v > 90 ? col : col + (nt.v > 55 ? '' : 'd'));
    if (!on && nt.v <= 90 && nt.v > 55) G.dither(x, y, nw, nh, col, col + 'd');
    G.fill(x, y, nw, 1, on ? 'white' : col + 'l');
    G.frame(x, y, nw, nh, on ? 'white' : 'black');
    if (on) G.frame(x - 1, y - 1, nw + 2, nh + 2, 'black');
    if (nt.g) G.fill(x - 3, y + nh / 2 - 1, 4, 2, 'glide');
    if (nt.a) G.fill(x + nw - 4, y + 1, 3, 3, 'accent');
    if (nt.r > 1) for (let k = 1; k < nt.r; ++k) G.fill(x + nw * k / nt.r, y + 1, 1, nh - 2, 'black');
    if (nt.p < 100) for (let k = 2; k < nw - 2; k += 4) G.fill(x + k, y + nh - 2, 2, 1, 'black');
  });
  // the SUBs: rows from the highest note to the lowest it holds
  const subBox = u => { let r0, r1; if (folded) { const rs = []; for (let r = 0; r < rows; ++r) { const n = noteOfRow(r); if (n != null && n >= u.lo && n <= u.hi) rs.push(r); } if (!rs.length) return null; r0 = rs[0]; r1 = rs[rs.length - 1]; } else { r0 = Math.max(0, rowOf(u.hi)); r1 = Math.min(rows - 1, rowOf(u.lo)); if (r1 < 0 || r0 >= rows) return null; }
    return [gx + u.s * sw, y0 + r0 * rh, u.len * sw, (r1 - r0 + 1) * rh]; };
  drawSubs(ctx, subBox, nt => { const r = rowOf(nt.n); return r < 0 || r >= rows ? null : [gx + nt.s * sw + 2, y0 + r * rh + 2, Math.max(3, Math.min(nt.l, p.len - nt.s) * sw - 4), Math.max(2, rh - 4)]; });
  if (U.roll.band && K.drag && K.drag.h.id === 'roll.grid') band(...U.roll.band);
  sband('roll.grid');
  G.unclip();
  const at = (mx, my) => ({ s: clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), r: clamp(Math.floor((my - y0) / rh), 0, rows - 1) });
  const noteAt = (mx, my) => { const { r } = at(mx, my), n = noteOfRow(r), fs = (mx - gx) / sw; return p.notes.findIndex(nt => nt.n === n && fs >= nt.s && fs < nt.s + nt.l); };
  const inside = (ax, ay, bx2, by2) => p.notes.map((nt, i) => { const r = rowOf(nt.n); if (r < 0 || r >= rows) return -1; const x = gx + nt.s * sw, y = y0 + r * rh, x2 = x + Math.min(nt.l, p.len - nt.s) * sw, y2 = y + rh; return x < bx2 && x2 > ax && y < by2 && y2 > ay ? i : -1; }).filter(i => i >= 0);
  const selecting = () => U.roll.tool === 1 || K.mouse.alt;
  K.region(gx0, y0, gw, h, { id: 'roll.grid', cursor: U.roll.tool ? 'arrow' : 'pencil', cmds: ['note.add', 'note.remove', 'note.edit', 'sel.set', 'sel.toggle', 'sel.move', 'sel.length', 'sub.add', 'sub.pick', 'words.edit'],
    tip: U.roll.tool === 2 ? SUB_TIP : U.roll.tool === 1 ? 'Select notes. Drag a box around them' : 'Draw notes. Click a note to remove it',
    down: (mx, my) => {
      const d = K.drag, i = noteAt(mx, my), cx = C.ctx();
      // a double click on a note of a singing track retypes its syllable (in DRAW the first click took it away: back first)
      const tp = U.roll.tap; U.roll.tap = null;
      if (tp && words && K.now() - tp.t < 400 && Math.abs(mx - tp.x) < 4 && Math.abs(my - tp.y) < 4) {
        if (tp.gone) C.exec('edit.undo');
        d.mode = 'none'; if (tp.i >= 0 && C.when('words.edit', { i: tp.i })) C.exec('words.edit', { i: tp.i }); return;
      }
      if (U.roll.tool === 2) { const a0 = at(mx, my); d.mode = 'sub'; d.s0 = a0.s; d.r0 = a0.r; U.roll.sband = [mx, my, mx, my]; return; }
      if (selecting()) {
        if (i < 0) { boxStart(d, mx, my); return; }
        if (K.mouse.shift) { C.exec('sel.toggle', { i }); d.mode = 'none'; return; }
        if (!sel(cx).includes(i)) C.exec('sel.set', { idxs: [i] });
        const nt = p.notes[i]; d.mode = mx > gx + (nt.s + nt.l) * sw - Math.min(6, sw / 3) ? 'slen' : 'smove'; d.r0 = at(mx, my).r; d.s0 = at(mx, my).s; d.h.cursorDrag = d.mode === 'slen' ? 'ew' : 'hand'; audition(nt.n, nt.v); return;
      }
      if (i >= 0) { const ex = p.notes[i]; d.note = i; d.mode = mx > gx + (ex.s + ex.l) * sw - Math.min(6, sw / 3) ? 'len' : 'move'; d.s0 = ex.s; d.n0 = ex.n; d.h.cursorDrag = d.mode === 'len' ? 'ew' : 'hand'; audition(ex.n, ex.v); return; }
      const { s: st, r } = at(mx, my); let n = noteOfRow(r); if (n == null) return;
      if (tr.snap && !K.mouse.shift) n = M.snapToScale(n, s);
      const notes = M.chordOf ? M.chordOf(n, s, (M.CHORDS || ['NOTE'])[U.roll.chord] || 'NOTE') : [n];
      const before = p.notes.length;
      C.exec('note.add', { notes: notes.filter(q => q >= 0 && q <= 127).map(q => ({ s: st, n: q, l: 1 })), mono: V.mono() }, { merge: 'drag:' + d.t0 });
      const after = V.pattern().notes.length; void before;
      d.made = Array.from({ length: notes.length }, (_, k) => after - notes.length + k);
      d.mode = 'paint'; d.s0 = st; d.h.cursorDrag = 'ew';
      notes.forEach(nn => audition(nn));
    },
    move: (mx, my) => {
      const d = K.drag; if (!d.moved) return;
      if (d.mode === 'band') { boxMove(d, mx, my); return; }
      if (d.mode === 'sub') { U.roll.sband = [d.x0, d.y0, mx, my]; return; }
      const { s: st, r } = at(mx, my), merge = { merge: 'drag:' + d.t0 };
      if (d.mode === 'paint') { const l = Math.max(1, st - d.s0 + 1); d.made.forEach(i => C.exec('note.edit', { i, l }, merge)); }
      else if (d.mode === 'len') C.exec('note.edit', { i: d.note, l: Math.max(1, st - p.notes[d.note].s + 1) }, merge);
      else if (d.mode === 'move') { const ds = Math.floor((mx - d.x0) / sw), nn = noteOfRow(r); const cur = V.pattern().notes[d.note]; if (nn != null && nn !== cur.n) audition(nn); C.exec('note.edit', { i: d.note, s: clamp(d.s0 + ds, 0, p.len - 1), n: nn != null ? nn : cur.n }, merge); }
      else if (d.mode === 'smove') { const ds = Math.floor((mx - d.x0) / sw + 0.5 * 0), dr = r - d.r0, n0 = noteOfRow(d.r0), n1 = noteOfRow(r); selDrag(d, ds, folded ? (n1 != null && n0 != null ? n1 - n0 : 0) : -dr); }
      else if (d.mode === 'slen') { const dl = st - d.s0; if (dl !== (d.dl || 0)) { C.exec('sel.length', { dl: dl - (d.dl || 0) }, merge); d.dl = dl; } }
    },
    up: (mx, my, d) => {
      if (d.mode === 'band') { boxEnd(d, inside); return; }
      if (d.mode === 'sub') { U.roll.sband = null; const b = at(mx, my), n0 = noteOfRow(d.r0), n1 = noteOfRow(b.r); if (n0 != null && n1 != null) subGesture(C.ctx(), d.s0, b.s, n0, n1, d.moved); return; }
      if ((d.mode === 'move' || d.mode === 'len') && !d.moved) { if (words) U.roll.tap = { i: d.note, t: K.now(), x: mx, y: my, gone: 1 }; C.exec('note.remove', { i: d.note }); }
      else if (d.mode === 'smove' && !d.moved && words) U.roll.tap = { i: noteAt(mx, my), t: K.now(), x: mx, y: my, gone: 0 };
    },
    wheel: (d, sh) => { if (K.mouse.meta) return C.exec('roll.zoom', { axis: 'x', d }); scroll(d, sh); }, hwheel: stepsWheel });
  subGrips(ctx, { box: subBox, clip: [gx0, y0, gw, h], gx, sw, rows: { y0, rh, n: rows, note: noteOfRow, down: false } });
  // the words above the notes (spec 21.x): after the grid's region, so a click on a word types it
  V.rollVis = vis;
  if (words) { G.clip(gx0, y0, gw, h); W.rollWords(ctx, { gx, sw, y0, rh, rows, rowOf, len: p.len, x0: gx0, x1: gx0 + gw }); G.unclip(); }
  // the rows' bar, at the right (the top of it the highest notes)
  const all = folded ? folded.length : 127, maxS = Math.max(0, all - shown);
  K.scrollbar('roll.sby', x0 + w + 2, y0, K.SB(), h, { pos: folded ? U.roll.fscroll : maxS - U.roll.scroll, view: shown, total: all, notch: 2, area: { x: x0, y: y0, w, h }, tip: 'Scroll the notes',
    set: v => { C.exec('view.scroll'); if (folded) U.roll.fscroll = v; else U.roll.scroll = maxS - v; } });
  return { x: gx0, w: gw };
}
function scrollRoll(d, folded, shown) {
  if (folded) U.roll.fscroll = clamp((U.roll.fscroll || 0) - d * 2, 0, Math.max(0, folded.length - shown));
  else U.roll.scroll = clamp(U.roll.scroll + d * 2, 0, 127 - shown);
}

// ======================================================================= the drum grid
function drumGrid(tr, p, x0, y0, w, h, xs, vis) {
  const labW = 128, gx0 = x0 + labW, gw = w - labW, sw = gw / vis, gx = gx0 - xs * sw, rows = 9, rh = h / rows, selected = new Set(sel(C.ctx()));
  G.well(x0, y0, w, h, 'well');
  const col = G.TRACK[U.track % 8];
  // each pad's row: its name (a press plays it), MUTE and SOLO (live: its name and hits grey while it is silent)
  const ms = 17, mh = Math.max(10, Math.min(16, Math.floor(rh) - 4)), nameW = labW - 1 - 2 * (ms + 1) - 2;
  for (let r = 0; r < 8; ++r) {
    const y = y0 + r * rh, pad = tr.kit && tr.kit[r], isSel = U.pad === r, off = V.padOff(tr, r);
    G.fill(x0, y, labW - 1, rh, isSel ? 'g13' : r % 2 ? 'g11' : 'g12'); G.fill(x0, y + rh - 1, labW - 1, 1, 'g6');
    if (isSel) G.fill(x0, y, 3, rh, col);
    K.elide('dg.lab' + r, x0 + 8, y + rh / 2, nameW - 10, pad ? pad.name : 'PAD ' + (r + 1), off ? 'g7' : 'ink');
    K.region(x0, y, nameW, rh, { id: 'dg.pad' + r, cursor: 'finger', cmds: ['drum.pad', 'drum.sound'], tip: C.tipOf('drum.pad', { pad: r }),
      down: () => C.exec('drum.pad', { pad: r, on: true }), up: () => C.exec('drum.pad', { pad: r, on: false }), dbl: () => C.exec('drum.sound', { pad: r }) });
    const by = Math.round(y + (rh - mh) / 2);
    K.button('dg.m' + r, x0 + nameW, by, ms, mh, { cmd: 'pad.mute', args: { t: U.track, pad: r }, label: '', col: 'g4', ink: 'white', acc: 'rec', iconSize: 12 });
    K.button('dg.s' + r, x0 + nameW + ms + 1, by, ms, mh, { cmd: 'pad.solo', args: { t: U.track, pad: r }, label: '', col: 'amber', ink: 'ink', iconSize: 12 });
    G.fill(gx0, y + rh - 1, gw, 1, 'wellLine');
  }
  const ay = y0 + 8 * rh;
  G.fill(x0, ay, labW - 1, rh, 'g10'); G.icon('accent', x0 + 6, ay + rh / 2 - 6, 'ink'); K.label('dg.acc', x0 + 22, ay + rh / 2, labW - 26, 'ACCENT', 'ink');
  K.region(x0, ay, labW - 1, rh, { id: 'dg.accl', tip: 'Accent row: an accented step hits every pad harder' });
  G.clip(gx0, y0, gw, h);
  for (let st = 0; st <= p.len; ++st) G.fill(gx + st * sw, y0, 1, h, st % 16 === 0 ? 'wellBar' : st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) { G.alpha(0.3); G.fill(gx + ps * sw, y0, sw, h, 'play'); G.alpha(1); G.fill(gx + ps * sw, y0, 2, h, 'play'); }
  const gn = p.mangles.some(m => m.on) ? ghostNotes(U.track, tr.cur) : null;
  if (gn) for (const nt of gn) { if (nt.n < 0 || nt.n > 7 || nt.s >= p.len || (p.subs || []).some(u => (u.sel || 0) !== 0 && E.subInside(u, nt))) continue; G.frame(Math.round(gx + nt.s * sw + 3), Math.round(y0 + nt.n * rh + 3), Math.max(2, Math.round(sw - 5)), Math.max(2, Math.round(rh - 6)), col + 'l'); }
  p.notes.forEach((nt, i) => {
    const r = nt.n; if (r < 0 || r > 7 || nt.s >= p.len) return;
    const x = gx + nt.s * sw + 2, y = y0 + r * rh + 2, cw = sw - 3, ch = rh - 4, vv = nt.v / 127, on = selected.has(i);
    G.fill(x, y, cw, ch, on ? col + 'l' : V.padOff(tr, r) ? 'g7' : nt.a ? 'accent' : col + (vv > 0.6 ? '' : 'd')); // (a pad silent live: grey)
    G.fill(x, y, cw, 1, 'white'); G.frame(x, y, cw, ch, on ? 'white' : 'black'); if (on) G.frame(x - 1, y - 1, cw + 2, ch + 2, 'black');
    G.fill(x + 2, y + ch - 3, Math.max(1, (cw - 4) * vv), 2, 'black');
    if (nt.r > 1) for (let k = 1; k < nt.r; ++k) G.fill(x + cw * k / nt.r, y + 2, 1, ch - 4, 'black');
  });
  for (let st = 0; st < p.len; ++st) {
    const any = p.notes.filter(n => n.s === st), acc = any.length && any.every(n => n.a);
    G.fill(gx + st * sw + 2, ay + 3, sw - 3, rh - 6, acc ? 'accent' : 'well2'); G.frame(gx + st * sw + 2, ay + 3, sw - 3, rh - 6, acc ? 'black' : 'wellLine2');
  }
  const subBox = u => u.lo > 7 ? null : [gx + u.s * sw, y0 + u.lo * rh, u.len * sw, (Math.min(7, u.hi) - u.lo + 1) * rh];
  drawSubs(C.ctx(), subBox, nt => nt.n < 0 || nt.n > 7 ? null : [gx + nt.s * sw + 4, y0 + nt.n * rh + 4, Math.max(2, sw - 7), Math.max(2, rh - 8)]);
  if (U.roll.band && K.drag && K.drag.h.id === 'dg.grid') band(...U.roll.band);
  sband('dg.grid');
  G.unclip();
  K.region(gx0, ay, gw, rh, { id: 'dg.accrow', cursor: 'finger', cmd: 'drum.accentStep', tip: C.tipOf('drum.accentStep'),
    click: mx => { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1); if (!C.exec('drum.accentStep', { s: st })) Host.say('No hits on that step to accent'); } });
  const inside = (ax, ay2, bx2, by2) => p.notes.map((nt, i) => { const x = gx + nt.s * sw, y = y0 + nt.n * rh; return x < bx2 && x + sw > ax && y < by2 && y + rh > ay2 ? i : -1; }).filter(i => i >= 0);
  K.region(gx0, y0, gw, rh * 8, { id: 'dg.grid', cursor: U.roll.tool ? 'arrow' : 'pencil', cmds: ['drum.hit', 'drum.accent', 'drum.velocity', 'sel.set', 'sel.toggle', 'sel.move', 'sub.add', 'sub.pick'],
    tip: U.roll.tool === 2 ? SUB_TIP : U.roll.tool === 1 ? 'Select hits. Drag a box around them' : 'Add or remove hits. Shift-click accents a hit',
    down: (mx, my) => {
      const d = K.drag, st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), r = clamp(Math.floor((my - y0) / rh), 0, 7);
      const ex = p.notes.findIndex(n => n.n === r && n.s === st);
      if (U.roll.tool === 2) { d.mode = 'sub'; d.s0 = st; d.r0 = r; U.roll.sband = [mx, my, mx, my]; return; }
      if (U.roll.tool === 1 || K.mouse.alt) {
        if (ex < 0) { boxStart(d, mx, my); return; }
        if (K.mouse.shift) { C.exec('sel.toggle', { i: ex }); d.mode = 'none'; return; }
        if (!sel().includes(ex)) C.exec('sel.set', { idxs: [ex] });
        d.mode = 'smove'; d.s0 = st; d.r0 = r; return;
      }
      U.pad = r;
      if (ex >= 0 && K.mouse.shift) { C.exec('drum.accent', { s: st, pad: r }); d.mode = 'none'; return; }
      if (ex >= 0) { d.mode = 'hit'; d.note = ex; d.v0 = p.notes[ex].v; return; }
      C.exec('drum.hit', { s: st, pad: r }, { merge: 'drag:' + d.t0 }); d.mode = 'paint'; d.row = r; d.seen = new Set([st]); M.liveNoteOn(U.track, 36 + r, 100); setTimeout(() => M.liveNoteOff(U.track, 36 + r), 120);
    },
    move: (mx, my) => {
      const d = K.drag;
      if (d.mode === 'band') { if (d.moved) boxMove(d, mx, my); return; }
      if (d.mode === 'sub') { if (d.moved) U.roll.sband = [d.x0, d.y0, mx, my]; return; }
      if (d.mode === 'smove' && d.moved) { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), r = clamp(Math.floor((my - y0) / rh), 0, 7); selDrag(d, st - d.s0, r - d.r0); return; }
      if (d.mode === 'hit' && d.moved) { C.exec('drum.velocity', { i: d.note, v: d.v0 - (my - d.y0) * 1.2 }, { merge: 'drag:' + d.t0 }); d.velDrag = true; }
      if (d.mode === 'paint') { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1); if (!d.seen.has(st)) { d.seen.add(st); if (!V.pattern().notes.some(n => n.n === d.row && n.s === st)) C.exec('drum.hit', { s: st, pad: d.row }, { merge: 'drag:' + d.t0 }); } }
    },
    up: (mx, my, d) => { if (d.mode === 'band') { boxEnd(d, inside); return; } if (d.mode === 'sub') { U.roll.sband = null; subGesture(C.ctx(), d.s0, clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), d.r0, clamp(Math.floor((my - y0) / rh), 0, 7), d.moved); return; } if (d.mode === 'hit' && !d.velDrag) C.exec('drum.hit', { s: p.notes[d.note].s, pad: p.notes[d.note].n }); },
    wheel: d => { if (K.mouse.meta) C.exec('roll.zoom', { axis: 'x', d }); }, hwheel: stepsWheel });
  subGrips(C.ctx(), { box: subBox, clip: [gx0, y0, gw, rh * 8], gx, sw, rows: { y0, rh, n: 8, note: r => r, down: true } });
  return { x: gx0, w: gw };
}

// ======================================================================= the 303 step view
function stepView(tr, p, x0, y0, w, h, xs, vis) {
  const s = M.song, labW = 70, gx0 = x0 + labW, gw = w - labW, n = p.len, sw = gw / vis, gx = gx0 - xs * sw, selected = new Set(sel(C.ctx()));
  const rowsH = [h - 4 * 22, 22, 22, 22, 22], names = ['NOTE', 'GATE', 'TIE', 'SLIDE', 'ACCENT'];
  const icons = ['piano', 'steps', 'link', 'slide', 'accent'], cmds = ['step.pitch', 'step.gate', 'step.tie', 'step.slide', 'step.accent'];
  G.well(x0, y0, w, h, 'well');
  const col = G.TRACK[U.track % 8];
  const at = st => p.notes.find(q => q.s === st);
  const lo0 = 24, hi = 84, ph = rowsH[0];
  let y = y0;
  names.forEach((nm, ri) => {
    const rh = rowsH[ri];
    G.fill(x0, y, labW - 1, rh, ri % 2 ? 'g11' : 'g12'); G.fill(x0, y + rh - 1, w, 1, 'wellLine2');
    G.icon(icons[ri], x0 + 6, y + rh / 2 - 6, 'ink', 'glide');
    K.label('st.lab' + ri, x0 + 22, y + rh / 2, labW - 26, nm, 'ink', 'small');
    K.region(x0, y, labW - 1, rh, { id: 'st.l' + ri, tip: C.tipOf(cmds[ri]) });
    y += rh;
  });
  G.clip(gx0, y0, gw, h);
  for (let st = 0; st <= n; ++st) G.fill(gx + st * sw, y0, 1, h, st % 16 === 0 ? 'wellBar' : st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) { G.alpha(0.3); G.fill(gx + ps * sw, y0, sw, h, 'play'); G.alpha(1); }
  // the selected steps
  p.notes.forEach((q, i) => { if (selected.has(i) && q.s < n) { G.alpha(0.25); G.fill(gx + q.s * sw, y0, sw, h, 'white'); G.alpha(1); } });
  for (let m = lo0; m <= hi; m += 12) { const yy = y0 + ph - (m - lo0) / (hi - lo0) * ph; G.fill(gx0, yy, gw, 1, 'wellLine2'); }
  let prev = null;
  for (let st = 0; st < n; ++st) {
    const nt = at(st), x = gx + st * sw;
    if (nt) {
      const yy = y0 + ph - (clamp(nt.n, lo0, hi) - lo0) / (hi - lo0) * ph;
      if (prev && nt.g) G.line(prev[0], prev[1], x + sw / 2, yy, 'glide', 2);
      G.fill(x + 2, yy - 4, sw - 3, 8, nt.a ? 'accent' : col); G.frame(x + 2, yy - 4, sw - 3, 8, 'black');
      if (sw >= 22) K.label('st.nn' + st, x + 1, Math.min(y0 + ph - 8, yy + 12), sw - 2, M.noteName(nt.n), 'wellText', 'small', 'center');
      prev = [x + sw / 2, yy];
      if (nt.l > 1) G.fill(x + sw - 1, yy - 1, Math.min(nt.l - 1, n - st - 1) * sw, 2, col);
    } else prev = null;
    const cells = [!!nt, nt && nt.l > 1, nt && nt.g, nt && nt.a], cc = ['play', 'link', 'glide', 'accent'];
    let yy2 = y0 + ph;
    cells.forEach((on, k) => { G.fill(x + 3, yy2 + 4, sw - 5, 14, on ? cc[k] : 'well2'); G.frame(x + 3, yy2 + 4, sw - 5, 14, on ? 'black' : 'wellLine2'); yy2 += 22; });
  }
  const subBox = u => [gx + u.s * sw, y0, u.len * sw, ph];
  drawSubs(C.ctx(), subBox, null, false);
  sband('st.notes');
  G.unclip();
  for (let m = lo0; m <= hi; m += 12) K.label('st.oct' + m, x0 + 40, y0 + ph - (m - lo0) / (hi - lo0) * ph, 28, 'C' + (m / 12 - 1), 'g5', 'small');
  const stepAt = mx => clamp(Math.floor((mx - gx) / sw), 0, n - 1);
  const pitchAt = my => { let v = Math.round(lo0 + (y0 + ph - my) / ph * (hi - lo0)); v = clamp(v, lo0, hi); if (tr.snap && !K.mouse.shift) v = M.snapToScale(v, s); return v; };
  K.region(gx0, y0, gw, ph, { id: 'st.notes', hwheel: stepsWheel, cursor: U.roll.tool ? 'arrow' : 'ns', cmds: ['step.pitch', 'sel.set', 'sub.add', 'sub.pick'], tip: U.roll.tool === 2 ? 'Drag across steps to make a SUB' : U.roll.tool === 1 ? 'Select steps' : C.tipOf('step.pitch'),
    up: (mx, my, d) => { if (d.mode === 'sub') { U.roll.sband = null; subGesture(C.ctx(), d.s0, stepAt(mx), 0, 127, d.moved); } },
    down: (mx, my) => { const d = K.drag; if (U.roll.tool === 2) { d.mode = 'sub'; d.s0 = stepAt(mx); U.roll.sband = [mx, y0 + 1, mx, y0 + ph - 2]; return; } if (U.roll.tool === 1 || K.mouse.alt) { d.mode = 'range'; d.s0 = stepAt(mx); C.exec('sel.set', { idxs: p.notes.map((q, i) => q.s === d.s0 ? i : -1).filter(i => i >= 0), add: K.mouse.shift }); return; }
      d.step = stepAt(mx); const v = pitchAt(my); C.exec('step.pitch', { s: d.step, n: v }, { merge: 'drag:' + d.t0 }); audition(v); },
    move: (mx, my) => { const d = K.drag; if (d.mode === 'sub') { U.roll.sband = [d.x0, y0 + 1, mx, y0 + ph - 2]; return; } if (d.mode === 'range') { const a = Math.min(d.s0, stepAt(mx)), b = Math.max(d.s0, stepAt(mx)); C.exec('sel.set', { idxs: V.pattern().notes.map((q, i) => q.s >= a && q.s <= b ? i : -1).filter(i => i >= 0), add: K.mouse.shift }); return; }
      if (d.step != null) { const v = pitchAt(my), nt = at(d.step); if (!nt || nt.n !== v) { C.exec('step.pitch', { s: d.step, n: v }, { merge: 'drag:' + d.t0 }); audition(v); } } } });
  subGrips(C.ctx(), { box: subBox, clip: [gx0, y0, gw, ph], gx, sw, rows: null });
  ['gate', 'tie', 'slide', 'accent'].forEach((k, i) => {
    const ry = y0 + ph + i * 22;
    K.region(gx0, ry, gw, 22, { id: 'st.' + k, cursor: 'finger', cmd: 'step.' + k, tip: C.tipOf('step.' + k), click: mx => C.exec('step.' + k, { s: stepAt(mx) }), hwheel: stepsWheel });
  });
  return { x: gx0, w: gw };
}

// ======================================================================= mangle sets: every one, grouped, and SAVE
// the chain a mangle editor shows: the pattern's, or (at.op) an operator's
V.mangleChain = (c, at = {}) => { c = c || C.ctx(); if (at && at.op != null) { const op = V.soundOp ? V.soundOp(c, at.op) : null; return (op && op.mangles) || []; } return (c.pat && c.pat.mangles) || []; };
// the star menu: yours first, then the factory's (ui/presets/mangles.json) by the kind of track each is for, this
// track's kind first; a set whose mangles this track cannot run is shown, greyed, with the kind it is for. Then SAVE
V.mangleSetItems = (at = {}) => {
  const c = C.ctx(), mode = at.op != null ? 0 : c.tr.mode, kind = ({ 0: 'POLY', 1: 'MONO', 2: 'MONO', 3: 'DRUMS' })[mode];
  const pk = V.presetPicker(Object.assign({ for: 'mangles', all: true }, at.op != null ? { op: at.op } : {})), item = q => ({ cmd: 'preset.load', args: Object.assign({ for: 'mangles', name: q.name }, at.op != null ? { op: at.op } : {}), disabled: !q.fits, hint: q.fits ? (q.rec.mangles || []).length + '' : 'FOR ' + q.kind, icon: 'star' });
  const out = [], mine = pk.items.filter(q => q.src === 'USER');
  if (mine.length) out.push({ sep: true, label: 'YOUR SETS' }, ...mine.map(item));
  [kind, 'ALL'].concat(['POLY', 'MONO', 'DRUMS'].filter(k => k !== kind)).forEach(k => {
    const list = pk.items.filter(q => q.src !== 'USER' && q.kind === k);
    if (list.length) out.push({ sep: true, label: k === 'ALL' ? 'FOR ANY TRACK' : 'FOR ' + k + ' TRACKS' }, ...list.map(item));
  });
  out.push({ sep: true }, { cmd: 'mangle.saveSet', args: at.op != null ? { op: at.op } : {} });
  return out;
};

// ======================================================================= the mangle strip: the pattern's chain, above the notes
// list: the chain; at: where it is ({} the pattern's, { op: k } an operator's: SOUND draws it in the operator's MANGLE tab,
// opts.rows: the settings a row each, for a narrow panel). Returns the height it took past its first row
function mangleStrip(tr, list, x0, y0, w, at = {}, opts = {}) {
  const f = K.flow(x0, y0, 4), op = onOp(at), pre = op ? 'op' + at.op + '.mg' : 'mg', A = a => Object.assign({}, at0(at), a), max = mmax(at);
  G.fill(x0, y0 - 2, w, 24, 'g11');
  const mode = op ? 0 : tr.mode, addW = op ? Math.min(74, w - 4) : 74;
  if (list.length < max) K.menuButton(pre + '.add', f.take(addW), y0, addW, 18, { cmd: 'menu.mangleAdd', primary: true, menuW: 300, items: () => { const defs = D.manglesFor(mode), mk = d => ({ cmd: 'mangle.add', args: A({ type: d.type }) }); return [{ sep: true, label: 'GENERATORS' }].concat(defs.filter(d => d.kind === 'gen').map(mk), [{ sep: true, label: 'REWRITERS' }], defs.filter(d => d.kind !== 'gen').map(mk)); } });
  K.menuButton(op ? pre + '.preset' : 'mg.preset', f.take(22), y0, 22, 18, { cmd: 'menu.manglePreset', label: '', menuW: 240, items: () => V.mangleSetItems(op ? { op: at.op } : {}) });
  list.forEach((m, i) => {
    const d = D.mangleDef(m.type) || { kind: 'rew' }, w2 = Math.min(Math.ceil(G.tw(m.type, 'small')) + 30, w - 4); if (f.x + w2 > x0 + w - 4) return;
    const x = f.take(w2);
    K.button(pre + '.chip' + i, x, y0, w2, 18, { cmd: 'mangle.select', args: A({ i }), font: 'small', col: d.kind === 'gen' ? 'plusDk' : 'select', face: m.on ? null : 'g9', inkOff: m.on ? 'ink' : 'g6', icon: d.kind === 'gen' ? 'plus' : 'pMangle' });
  });
  const i = mselGet(at), m = list[i];
  if (!m) return 0;
  // the selected mangle's settings, in a row under the strip (or a row each)
  const d = D.mangleDef(m.type) || { p: [] }, y = y0 + 24, g = K.flow(x0, y, 4), pp = m.p || {};
  G.fill(x0, y - 2, w, 24, 'g12');
  K.button(pre + '.on', g.take(22), y, 22, 18, { cmd: 'mangle.bypass', args: A({ i }), label: '', col: 'play', ink: 'ink' });
  K.button(pre + '.l', g.take(20), y, 20, 18, { cmd: 'mangle.left', args: A({ i }), label: '' });
  K.button(pre + '.r', g.take(20), y, 20, 18, { cmd: 'mangle.right', args: A({ i }), label: '' });
  K.button(pre + '.del', g.take(22), y, 22, 18, { cmd: 'mangle.remove', args: A({ i }), label: '' });
  let ry = y;
  for (const [k, label, kind, a, b, def] of d.p) {
    const lw = Math.ceil(G.tw(label, 'ui')) + 6;
    let x, fw;
    if (opts.rows) { if (ry + 44 > (opts.bottom || 1e9)) break; ry += 22; x = x0; fw = w; }
    else { fw = kind === 't' ? 150 : kind === 'o' ? lw + 74 : lw + 46; if (g.x + fw > x0 + w) break; x = g.take(fw); }
    const yy = opts.rows ? ry : y, args = A({ i, k }), get = () => pp[k] === undefined ? def : pp[k], set = v => C.exec('mangle.param', Object.assign({ value: v }, args));
    const o = { cmd: 'mangle.param', args, get, set, tip: label + (kind === 'n' ? ' (' + a + ' to ' + b + ')' : ''), label, lw, lc: 'ink' };
    if (kind === 'n') K.field(pre + '.p.' + k, x, yy, fw, 18, Object.assign(o, { min: a, max: b, def }));
    else if (kind === 'o') { const opts2 = D.optsOf(a); K.pick(pre + '.p.' + k, x, yy, fw, 18, Object.assign(o, { opts: opts2, get: () => clamp(get() | 0, 0, opts2.length - 1), def, short: v => String(opts2[v]).slice(0, opts.rows ? 12 : 4) })); }
    else K.textField(pre + '.p.' + k, x, yy, fw, 18, Object.assign(o, { upper: false, max: 48, label: undefined, elide: true }));
  }
  return 24 + (ry - y);
}
V.mangleStrip = mangleStrip; // (SOUND's MANGLE tab: the same strip on an operator's chain)

// a destination picked in two steps: the group (M.DEST_GROUPS, then the pattern's mangles), then the parameter
function destItems(c, cmd, args) {
  const groups = (M.DEST_GROUPS || []).filter(g => c.drum || g !== 'PADS').map(g => ({ label: (M.DEST_GROUP_NAMES || {})[g] || g, icon: 'folder', hint: String(M.destsIn(g).length), tip: 'What it moves in ' + g, list: M.destsIn(g).map(x => x.id) }));
  const mg = mangleDsts(c); if (mg.length) groups.push({ label: 'MANGLES', icon: 'pMangle', hint: String(mg.length), tip: 'Mangle parameters', list: mg });
  return groups.map(g => ({ label: g.label, icon: g.icon, hint: g.hint, tip: g.tip, act: () => {
    const items = g.list.map(dst => Object.assign(C.itemOpts(cmd, Object.assign({}, args, { dst })), { cmd, args: Object.assign({}, args, { dst }), label: V.destLabel && !/^MANGLE /.test(dst) ? V.destLabel(dst, c.t, true) : dstLabel(c, dst) }));
    K.openMenu('lane.dsts', K.mouse.x + 20, Math.max(70, K.mouse.y - 40), 230, items, -1, i => { if (items[i]) C.exec(items[i].cmd, items[i].args); }, items.length > 14 ? 2 : null, cmd);
  } }));
}
const W = V.W;
// ======================================================================= under the grid: velocity and the lanes
function lower(tr, p, x0, y0, w, h, xs, vis, rr = 0) {
  const ctx = C.ctx(), selIdx = sel(ctx), first = selIdx.length ? p.notes[selIdx[0]] : null;
  U.roll.lane = U.roll.lane >= p.lanes.length || U.roll.lane < -1 ? -1 : U.roll.lane;
  const j = U.roll.lane, sideW = first && !V.drum() && j === -1 ? 300 : 0, lw = w - (sideW ? sideW + 8 : 0);
  // the tabs: velocity, then each lane, then + LANE
  const f = K.flow(x0, y0, 3);
  K.button('lane.t-1', f.take(70), y0, 70, 18, { cmd: 'lane.tab', args: { j: -1 }, font: 'small' });
  p.lanes.forEach((l, k) => { const nm = laneName(ctx, k), lw2 = Math.min(120, Math.ceil(G.tw(nm, 'small')) + 14); if (f.x + lw2 > x0 + lw - 60) return; K.button('lane.t' + k, f.take(lw2), y0, lw2, 18, { cmd: 'lane.tab', args: { j: k }, label: G.fit(nm, lw2 - 8, 'small'), font: 'small', face: l.on === 0 ? 'g9' : null }); }); // (a long name, INSERT 1 · FILTER · RESONANCE, cut to its 120 px)
  K.menuButton('lane.add', f.take(56), y0, 56, 18, { cmd: 'menu.laneAdd', menuW: 220, items: () => destItems(C.ctx(), 'lane.add', {}) });
  K.button('lane.zo', f.take(20), y0, 20, 18, { cmd: 'lane.zoom', args: { d: -1 } }); K.button('lane.zi', f.take(20), y0, 20, 18, { cmd: 'lane.zoom', args: { d: 1 } });
  // the tools for the tab
  const y1 = y0 + 21, g = K.flow(x0, y1, 3), A = { j };
  if (j >= 0) {
    { const lab = dstLabel(ctx, p.lanes[j].dst); K.menuButton('lane.dst', g.take(112), y1, 112, 18, { cmd: 'menu.laneDst', icon: null, label: G.fit(lab, 100, 'small'), font: 'small', menuW: 220, tip: 'This lane moves ' + lab, items: () => destItems(C.ctx(), 'lane.dst', { j }) }); }
    [0, 1, 2].forEach(v => K.button('lane.play' + v, g.take(v === 2 ? 74 : 46), y1, v === 2 ? 74 : 46, 18, { cmd: 'lane.play', args: { j, v }, font: 'small' }));
    K.button('lane.on', g.take(20), y1, 20, 18, { cmd: 'lane.on', args: A, label: '', col: 'play', ink: 'ink' });
    K.pick('lane.shape', g.take(58), y1, 58, 18, Object.assign(C.bind('lane.shape', A), { label: undefined, opts: SHAPES.map(s2 => ({ label: s2 })), short: v => SHAPES[v] }));
    K.field('lane.int', g.take(70), y1, 70, 18, Object.assign(C.bind('lane.intensity', A), { label: 'INT', fmt: K.pct, disabled: (p.lanes[j].shape || 'STEP') === 'STEP' }));
  }
  [0, 1].forEach(v => K.button('lane.tool' + v, g.take(40), y1, 40, 18, { cmd: 'lane.tool', args: { v }, font: 'small', icon: null }));
  for (const k of ['ramp', 'smooth', 'invert', 'randomize', 'humanize', 'clear']) { if (j < 0 && (k === 'ramp' || k === 'smooth' || k === 'invert')) continue; const bw = Math.ceil(G.tw(C.get('lane.' + k).short || '', 'small')) + 12; K.button('lane.' + k, g.take(bw), y1, bw, 18, { cmd: 'lane.' + k, args: k === 'randomize' || k === 'humanize' ? Object.assign({ seed: 1 + Math.floor(K.now()) % 997 }, A) : A, font: 'small', icon: null }); }
  if (j >= 0) K.button('lane.del', g.take(22), y1, 22, 18, { cmd: 'lane.remove', args: A, label: '' });
  // the 303 workflow: glide, when it glides, and the accent, beside the steps (on a MONO track)
  if (V.mono() && !sideW && g.x + 4 <= x0 + lw - 300) { const gf = K.flow(x0 + lw - 300, y1, 4); /* (where the lane's tools leave room) */ K.field('pat.glide', gf.take(104), y1, 104, 18, Object.assign(C.bind('patch.value', { key: 'glide' }), { label: 'GLIDE', min: 0, max: 1000, step: 5, def: 0, fmt: K.ms }));
    K.pick('pat.gmode', gf.take(86), y1, 86, 18, Object.assign(C.bind('patch.value', { key: 'glideMode' }), { label: undefined, opts: D.GLIDE_MODES.map((s2, i) => ({ label: s2, icon: i === 2 ? 'slide' : 'smooth' })), min: 0, max: 2, def: 0, short: v => D.GLIDE_MODES[v].slice(0, 4) }));
    K.field('pat.acc', gf.take(98), y1, 98, 18, Object.assign(C.bind('patch.value', { key: 'accent' }), { label: 'ACCENT', min: 0, max: 100, def: 50, fmt: K.pct })); }
  if (selIdx.length && j < 0) {
    const sf = K.flow(Math.max(f.x + 6, x0 + lw - 10 * 25), y0, 3);
    for (const [id, cmd] of [['sel.copy', 'sel.copy'], ['sel.cut', 'sel.cut'], ['sel.paste', 'sel.paste'], ['sel.dup', 'sel.dup'], ['sel.del', 'sel.delete'], ['sel.flip', 'sel.flip'], ['sel.rev', 'sel.reverse'], ['sel.q', 'sel.quantize'], ['sel.split', 'sel.split'], ['sel.join', 'sel.join']])
      K.button(id, sf.take(22), y0, 22, 18, { cmd, label: '' });
  } else if (U.roll.clip && U.roll.clip.drum === V.drum()) K.button('sel.paste', x0 + lw - 24, y0, 22, 18, { cmd: 'sel.paste', label: '' });
  // the values
  const gy = y1 + 22, gh = y0 + h - gy, labW = V.drum() ? 128 : V.mono() && U.roll.view === 1 ? 70 : 38, gx0 = x0 + labW, gw = lw - labW - (sideW ? 0 : rr), sw = gw / vis, gx = gx0 - xs * sw;
  G.well(x0, gy, lw, gh, 'well');
  K.label('lane.lab', x0 + 4, gy + gh / 2, labW - 8, j < 0 ? 'VEL' : 'LANE', 'wellText', 'small');
  const col = G.TRACK[U.track % 8];
  G.clip(gx0, gy, gw, gh);
  for (let st = 0; st <= p.len; ++st) G.fill(gx + st * sw, gy, 1, gh, st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) G.fill(gx + ps * sw, gy, 2, gh, 'play');
  const bar = (st, v, c2) => G.fill(gx + st * sw + 2, Math.round(gy + gh - (gh - 4) * v / 127), Math.max(1, sw - 3), Math.round((gh - 4) * v / 127), c2);
  if (j < 0) { const chosen = new Set(selIdx); for (let st = 0; st < p.len; ++st) { const ns = p.notes.filter((n, i) => n.s === st && (selIdx.length ? chosen.has(i) : !V.drum() || n.n === U.pad)); if (ns.length) bar(st, Math.max(...ns.map(n => n.v)), selIdx.length ? col + 'l' : col); } }
  else {
    const l = p.lanes[j];
    l.vals.forEach((v, st) => { if (v >= 0) bar(st, v, l.on === 0 ? 'g6' : 't3'); });
    // a shaped lane: the curve it moves through, over its steps (as the engine plays it, looping)
    if (l.shape && l.shape !== 'STEP') {
      const hv = heldVals(l.vals), n = hv.length, at = s => hv[((s % n) + n) % n], yOf = v => gy + gh - (gh - 4) * v / 127, SUB = Math.max(2, Math.min(16, Math.round(sw / 3)));
      for (let st = 0; st < n; ++st) {
        const cur = at(st); if (cur == null) continue;
        const prev = at(st - 1) == null ? cur : at(st - 1), nx = at(st + 1) == null ? cur : at(st + 1), nx2 = at(st + 2) == null ? nx : at(st + 2);
        let px = gx + st * sw, py = yOf(shapedAt(l.shape, l.intensity == null ? 50 : l.intensity, prev, cur, nx, nx2, 0));
        for (let q = 1; q <= SUB; ++q) { const x = q / SUB, qx = gx + (st + x) * sw, qy = yOf(shapedAt(l.shape, l.intensity == null ? 50 : l.intensity, prev, cur, nx, nx2, q === SUB ? 0.9999 : x)); G.line(px, py, qx, qy, l.on === 0 ? 'g9' : 'white', 1); px = qx; py = qy; }
      }
    }
  }
  if (U.roll.lline) { const [a, b, c2, d2] = U.roll.lline; G.line(a, b, c2, d2, 'white', 1); }
  G.unclip();
  const stepAt = mx => clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), valAt = my => clamp(Math.round((gy + gh - my) / gh * 127), 0, 127);
  K.region(gx0, gy, gw, gh, { id: j < 0 ? 'low.vel' : 'low.lane', cursor: 'pencil', cmds: ['lane.set', 'lane.line'], tip: (U.roll.ltool ? 'Draw a straight line' : j < 0 ? (selIdx.length ? 'Velocity of the selected notes' : 'Draw velocities') : 'Draw the lane'),
    down: (mx, my) => { const d = K.drag; d.s0 = stepAt(mx); d.v0 = valAt(my); if (U.roll.ltool) return; C.exec('lane.set', { j, s: d.s0, v: d.v0 }, { merge: 'drag:' + d.t0 }); },
    move: (mx, my) => { const d = K.drag; if (U.roll.ltool) { U.roll.lline = [gx + (d.s0 + 0.5) * sw, gy + gh - (gh - 4) * d.v0 / 127, mx, my]; return; } C.exec('lane.set', { j, s: stepAt(mx), v: valAt(my) }, { merge: 'drag:' + d.t0 }); },
    up: (mx, my, d) => { U.roll.lline = null; if (U.roll.ltool) { const s1 = stepAt(mx), v1 = valAt(my); C.exec('lane.line', s1 >= d.s0 ? { j, s0: d.s0, v0: d.v0, s1, v1 } : { j, s0: s1, v0: v1, s1: d.s0, v1: d.v0 }); } },
    dbl: mx => { if (j >= 0) C.exec('lane.set', { j, s: stepAt(mx), v: -1 }); },
    hwheel: stepsWheel });
  if (sideW) { // the selected notes: their settings, together
    const sx = x0 + lw + 8, fb = (k, extra) => ({ cmd: 'sel.field', args: { k }, get: () => first[k] == null ? ({ c: 0, r: 1, g: 0, a: 0 })[k] : first[k], set: v => C.exec('sel.field', { k, value: v }), tip: C.tipOf('sel.field', { k }), ...extra });
    G.fill(sx, y1, sideW, y0 + h - y1, 'g12'); G.frame(sx, y1, sideW, y0 + h - y1, 'g6');
    K.label('sel.t', sx + 6, y1 + 9, sideW - 12, selIdx.length > 1 ? selIdx.length + ' NOTES · THE FIRST ' + M.noteName(first.n) : 'NOTE ' + M.noteName(first.n) + ' · STEP ' + (first.s + 1), 'ink', 'small');
    const g2 = K.grid(sx + 6, y1 + 20, sideW - 12, y0 + h - y1 - 26, 2, 3, 4);
    let cc = g2(0, 0); K.field('sel.v', cc.x, cc.y, cc.w, cc.h, fb('v', { label: 'VEL', min: 1, max: 127, def: 100 }));
    cc = g2(1, 0); K.field('sel.p', cc.x, cc.y, cc.w, cc.h, fb('p', { label: 'CHANCE', min: 0, max: 100, def: 100, fmt: K.pct }));
    cc = g2(0, 1); K.pick('sel.c', cc.x, cc.y, cc.w, cc.h, fb('c', { label: 'WHEN', opts: D.CONDS, def: 0 }));
    cc = g2(1, 1); K.field('sel.r', cc.x, cc.y, cc.w, cc.h, fb('r', { label: 'RATCHET', min: 1, max: 8, def: 1 }));
    cc = g2(0, 2); K.toggle('sel.g', cc.x, cc.y, cc.w, cc.h, fb('g', { icon: 'slide', label: 'SLIDE', col: 'glide', ink: 'ink' }));
    cc = g2(1, 2); K.toggle('sel.a', cc.x, cc.y, cc.w, cc.h, fb('a', { icon: 'accent', label: 'ACCENT', col: 'accent', ink: 'ink' }));
  }
}
V.notesSel = sel;
})();
