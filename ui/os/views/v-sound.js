// STELLATE 88 page: SOUND. One voice of the ISD-88, made calm: the algorithm as one small picture you click to choose
// from all twelve; four operators as four simple cards (the kind as a coloured picture, its one most important
// control, its level, everything else and a short envelope); and the voice: glide and accent, the filter, the DAC.
// Every action is a command; every edit is ops on the selected track's sound (on a drum track, the selected pad's).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits;
const OPN = ['A', 'B', 'C', 'D'];
const clamp = Host.clamp, rnd = (r, n) => Math.floor(r() * n);
V.add({ key: 'sound', name: 'SOUND', icon: 'pSound', tip: 'The track\'s sound: algorithm, operators, filter', draw });

// ======================================================================= pop-overs (shared with TABLE), open in the store
Object.defineProperty(V, 'pop', { get: () => U.pop, set: v => { U.pop = v; }, configurable: true });
V.popToggle = id => { U.pop = U.pop === id ? null : id; };
V.popover = (id, x, y, w, h, title, body) => {
  if (U.pop !== id) return null;
  const CR = V.CR; x = clamp(Math.round(x), CR.x + 4, CR.x + CR.w - w - 6); y = clamp(Math.round(y), CR.y + 4, CR.y + CR.h - h - 6);
  K.region(CR.x, CR.y, CR.w, CR.h, { id: 'pop.away', modal: true, cmd: 'pop.close', tip: 'Click outside to close', click: () => C.exec('pop.close') });
  const r = K.panel(x, y, w, h, title, { col: 'g2', icon: 'more16' });
  K.region(x, y, w, h, { id: 'pop.bg', tip: title });
  body(r);
  return r;
};

// ======================================================================= where the sound is, and its fields
// the selected sound's path: the track's patch, or on a drum track the selected pad's
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const patchOf = c => O.get(c.s, PP(c));
const opOf = (c, k) => (patchOf(c) || { ops: [] }).ops[k];
// (the walk's step toward a TABLE operator's commands: the operator shown made a TABLE)
const needTable = c => { const k = U.op | 0; return opOf(c, k) && opOf(c, k).type !== 'TABLE' ? ['op.kind', { k, type: 'TABLE' }] : null; };
V.soundPath = PP; V.soundOp = opOf; // (an operator's MANGLE chain: the mangle commands, v-notes.js)
// an operator's MANGLE tab (docs/STELLATE88.md 30): any operator that sounds, on a pitched track (a pad is one note already)
const chainOk = (c, k) => !c.drum && !!opOf(c, k) && (opOf(c, k).type || 'OFF') !== 'OFF';
V.opChainOk = chainOk;
// the tab an operator's card shows: its SOUND, or its MANGLE chain
const tabOf = (c, k) => chainOk(c, k) && (U.opTab || {})[k] === 'MANGLE' ? 'MANGLE' : 'SOUND';
V.opTabOf = tabOf;
// an operator's fields and the voice's: label, range, default, format, what it does
const OPF = {
  wave: ['WAVE', 0, 38, 0, null, 'Waveform'], ratio: ['RATIO', 0, D.RATIOS.length - 1, 3, null, 'Pitch as a ratio to the note. x 2 is an octave up'],
  fine: ['FINE', -50, 50, 0, K.signed, 'Fine tune, cents'], hz: ['HZ', 10, 8000, 440, null, 'A fixed pitch, in hertz'], level: ['LEVEL', 0, 100, 100, null, 'Level, or modulation amount'],
  fb: ['FB', 0, 100, 0, null, 'Feedback, from sine towards saw and noise'], pos: ['POS', 0, 127, 0, null, 'Position in the wavetable, or brightness'],
  posY: ['Y', 0, 127, 0, null, 'Position along Y'], posZ: ['Z', 0, 127, 0, null, 'Position along Z'], unison: ['UNI', 1, 8, 1, null, 'Unison voices'],
  detune: ['SPRD', 0, 100, 12, null, 'Unison detune'], pan: ['PAN', -100, 100, 0, K.pan, 'Pan'], vel: ['VEL', 0, 100, 50, null, 'Velocity sensitivity'],
  pw: ['PW', 5, 95, 50, K.pct, 'Pulse width'], bend: ['BEND', -100, 100, 0, null, 'Pitch bend from the mod envelope'], damp: ['DAMP', 0, 100, 50, null, 'How quickly the string dies away'],
  rrMode: ['PLAY', 0, 3, 1, null, 'Which take each hit plays'], start: ['START', 0, 100, 0, K.pct, 'Start point'], rev: ['REVERSE', 0, 1, 0, null, 'Play backwards'],
  keytrack: ['KEYS', 0, 1, 1, null, 'Pitch follows the keys'], fixed: ['FIXED', 0, 1, 0, null, 'A fixed pitch instead of a ratio'],
  voiceType: ['SINGER', 0, 12, 1, null, 'Singer: BASS to SOPRANO, ROBOT, WHISPER, or a character (CHILD, OLD MAN, OLD WOMAN, GALACTUS, CHIPMUNK, DIVA, MONK)'], choir: ['CHOIR', 1, 4, 1, null, 'Number of singers, 1 to 4'],
  harmony: ['SING', 0, 4, 0, null, 'What the choir sings: unison, octaves, fifths, a triad or spread'], vowel: ['VOWEL', -100, 100, 0, K.signed, 'Shift the vowels'],
  cons: ['CONS', 0, 100, 100, null, 'Consonant strength'], breath: ['BREATH', 0, 100, 10, null, 'Breath noise'], snap: ['SNAP', 0, 100, 50, null, 'Attack and noise'],
  // section 31
  sub: ['SUB', 0, 100, 0, null, 'A square an octave under the wave'], dens: ['DENSITY', 0, 100, 50, null, 'How many clicks a second'],
  pmod: ['PITCH MOD', 0, 200, 100, K.pct, 'How far the pitch routes move this operator. 100% is all of it'],
  // SAMPLE (section 31): a transpose in semitones; the key it plays at its own pitch; which slice of a chop it plays
  coarse: ['COARSE', -48, 48, 0, K.signed, 'Transpose, in semitones'], singCoarse: ['COARSE', -48, 48, 0, K.signed, 'Transposes the singers, in semitones'],
  singFine: ['FINE', -50, 50, 0, K.signed, 'Tunes the singers, in cents'], root: ['ROOT', -1, 127, -1, M.noteName, 'The key that plays the sample at its own pitch. Double-click: the sample\'s own'],
};
// a SAMPLE operator's ROOT as it plays (its own, or the sample's), and its slice choice as a list: WHOLE, BY KEY, 1, 2 ...
V.sampleRoot = op => op && op.root >= 0 ? op.root : ((M.samples || [])[M.sampleOf ? M.sampleOf(op || {}) : 0] || {}).root || 60;
V.sliceOpts = op => ['WHOLE', 'BY KEY'].concat(Array.from({ length: ((op && op.slices) || []).length }, (_, i) => 'SLICE ' + (i + 1)));
const sliceIndex = op => op.slice === -2 ? 1 : op.slice >= 0 ? op.slice + 2 : 0;
V.sliceIndex = sliceIndex;
const ENVF = { a: ['A', 0, 10000, 2, K.ms, 'Attack time'], d: ['D', 1, 10000, 400, K.ms, 'Decay time'], s: ['S', 0, 100, 80, K.pct, 'Sustain level'], r: ['R', 1, 10000, 300, K.ms, 'Release time'] };
const PF = {
  glide: ['GLIDE', 0, 1000, 0, K.ms, 'Glide time'], glideMode: ['WHEN', 0, 2, 0, null, 'When to glide: always, on overlapping notes, or on notes marked slide'],
  accent: ['ACCENT', 0, 100, 50, K.pct, 'Accent amount: louder, with a sharper filter envelope'], filter: ['FILTER', 0, 5, 1, null, 'Filter type'], cut: ['CUT', 0, 127, 110, null, 'Cutoff'],
  res: ['RES', 0, 100, 10, null, 'Resonance'], fenv: ['ENV', -100, 100, 0, K.signed, 'Filter envelope amount'], drive: ['DRIVE', 0, 100, 0, null, 'Drive into the filter'],
  keytrack: ['KEY', 0, 100, 30, K.pct, 'Filter key tracking'], level: ['LEVEL', 0, 100, 90, null, 'Voice level'], width: ['WIDE', 0, 100, 30, K.pct, 'Stereo width'],
  panMode: ['PAN', 0, 3, 0, null, 'How voices spread across the stereo field'], bits: ['BITS', 8, 16, 16, null, 'The voice\'s word, 8 to 16 bits. Fewer bits, more grit'], rate: ['RATE', 0, 3, 0, null, 'The voice\'s own clock. Lower rates sound like a sample pitched down'],
  law: ['LAW', 0, 1, 0, null, 'COMPAND keeps quiet tails clean at low BITS, as the old 8 bit samplers did'],
  choke: ['CHOKE', 0, 4, 0, null, 'Pads in the same choke group cut each other off'], age: ['AGE', 0, 100, 0, null, 'Drift, wobble and noise'],
  slop: ['CARDS', 0, 100, 15, null, 'How much each voice differs from the others. 0 is exact'],
};
const f = (T, key) => T[key] || [key.toUpperCase(), 0, 100, 0, null, key];
// a field's widget options, its value from the song
const opBind = (k, key, extra = {}) => { const [label, min, max, def, fmt] = f(OPF, key); return Object.assign(C.bind('op.value', { k, key }), { label, min, max, def, fmt }, extra); };
const envBind = (where, k, key, extra = {}) => { const [label, min, max, def, fmt] = f(ENVF, key); return Object.assign(C.bind('env.value', { where, k, key }), { label, min, max, def, fmt, lw: 14 }, extra); };
const pBind = (key, extra = {}) => { const [label, min, max, def, fmt] = f(PF, key); return Object.assign(C.bind('patch.value', { key }), { label, min, max, def, fmt }, extra); };
// an operator of a kind: the defaults the kind wants, as the whole operator
const withKind = (op, ty) => {
  const o = O.clone(op); o.type = ty;
  for (const [k, v] of Object.entries(D.opDefaults)) if (o[k] === undefined) o[k] = O.clone(v);
  if (ty === 'TABLE' && !o.morph) o.morph = D.newMorph();
  if (ty === 'DRUM' && o.env) { o.env.a = 0; o.env.s = 0; }
  if (ty === 'PLUCK' || ty === 'DRUM') o.wave = Math.min(o.wave || 0, ty === 'PLUCK' ? 3 : 11);
  if (ty === 'OFF') delete o.mangles; // (a chain on a silent operator plays nothing: it goes with the sound)
  return o;
};
const kArgs = (c, r) => ({ k: rnd(r, 4) });
// ---- MORPH (roadmap 14.8): OFF, ENV (an envelope on one axis of a TABLE operator's point: op.morph.env, depth, axis) or
// AUTO (the AUTOMORPH path, set on TABLE). op.morph.mode missing is AUTO (every song before 14.8)
const MORPH_MODES = ['OFF', 'ENV', 'AUTO'], AXES = ['X', 'Y', 'Z'];
const morphMode = op => !op || !op.morph || !op.morph.on ? 0 : op.morph.mode === 'ENV' ? 1 : 2;
const tableSetOf = op => D.tableSets(M.song).find(s => s.name === (op.table || 'SAW')) || null;
const dimsOfOp = op => { const set = tableSetOf(op); return set && V.tableLo ? V.tableLo.dimsOf(set) : [1, 1, 1]; };
const axisNameOf = (op, a) => { const set = tableSetOf(op); return set && V.tableLo ? V.tableLo.axisName(set, a) : AXES[a]; };
// the axis a new MORPH envelope moves: the cube's TIME, else its Z (a set of one row: X)
const morphAxisFor = op => { const d = dimsOfOp(op); if (d[1] < 2 && d[2] < 2) return 'X'; const i = [0, 1, 2].find(a => d[a] > 1 && axisNameOf(op, a) === 'TIME'); return AXES[i != null ? i : 2]; };
const morphEnvOf = op => { const m = op.morph || {}; return { env: Object.assign({ a: 0, d: 2000, s: 40, r: 300 }, m.env || {}), depth: m.depth != null ? m.depth : 100, axis: Math.max(0, AXES.indexOf(m.axis || 'Z')) }; };
// what moves each axis of operator k (written beside it): the routes to TABLE X, Y and Z by their sources, MORPH's envelope, the automorph
const SRC_SHORT = { 'MOD ENV': 'ENV', 'LFO 1': 'LFO1', 'LFO 2': 'LFO2', 'LFO 3': 'LFO3', 'LFO 4': 'LFO4', 'GLOBAL LFO': 'GLFO', VELOCITY: 'VEL', KEY: 'KEY', 'MOD WHEEL': 'WHEEL', RANDOM: 'RND', 'AMP ENV': 'AMP', LANE: 'LANE', SINGER: 'SING' };
const axisDrivers = (pt, k) => {
  const op = (pt.ops || [])[k] || {}, out = [[], [], []];
  for (const m of pt.mod || []) {
    const a = ['TABLE X', 'TABLE Y', 'TABLE Z'].indexOf(M.destId(m.dst)); if (a < 0 || !m.amt) continue;
    const s = typeof m.src === 'number' ? M.MOD_SRCS[m.src] : m.src; if (s && s !== 'OFF' && !out[a].includes(SRC_SHORT[s] || s)) out[a].push(SRC_SHORT[s] || s);
  }
  const mm = morphMode(op);
  if (mm === 1 && morphEnvOf(op).depth) out[morphEnvOf(op).axis].unshift('MORPH');
  if (mm === 2) for (let a = 0; a < 3; ++a) out[a].unshift('AUTO');
  return out.map(l => l.join('+'));
};
V.morph = { MODES: MORPH_MODES, AXES, mode: morphMode, envOf: morphEnvOf, axisFor: morphAxisFor, drivers: axisDrivers, axisName: axisNameOf, dims: dimsOfOp };

// needs (the walk's way in): an operator whose MORPH is ENV, else a TABLE operator's MORPH set to ENV, else a TABLE operator
const morphEnvNeeds = c => { const ops = (c.tr && c.tr.patch && c.tr.patch.ops) || [];
  if (ops.some(o => morphMode(o) === 1)) return null; const k = ops.findIndex(o => o && o.type === 'TABLE');
  return k >= 0 ? ['op.morphMode', { k, value: 1 }] : ['op.kind', { k: 0, type: 'TABLE' }]; };
C.defs('sound', [
  { id: 'sound.name', args: {}, label: 'SOUND NAME', noIcon: 'text', tip: 'Sound name', value: { path: c => PP(c).concat('name') }, gen: (c, r) => ({ value: 'SOUND ' + rnd(r, 99) }) },
  { id: 'menu.soundPreset', args: { open: 'fn?' }, label: 'PRESETS', short: 'PRESET', icon: 'star', tip: c => c.drum ? 'Load a drum kit' : 'Load a preset sound', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'menu.padSound', args: { open: 'fn?' }, label: 'PAD SOUND', short: 'PAD SOUND', icon: 'oDRUM', requires: ['drum'], tip: () => 'Load a drum sound into pad ' + (U.pad + 1), gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'sound.init', args: {}, label: 'INIT', short: 'INIT', icon: 'init', tip: c => c.drum ? 'Reset this pad to a plain saw' : 'Reset to a plain saw', gen: () => ({}),
    run: c => { const p = D.initPatch(); if (c.drum) p.note = (patchOf(c) || {}).note || 36 + U.pad; Host.say('Init ' + (c.drum ? 'pad ' + (U.pad + 1) : c.tr.name)); return [O.set(PP(c), p)]; } },
  // track sounds (section 22; the song's `programs`): the track's other sounds, for a section to switch to
  { id: 'menu.programs', args: { open: 'fn?' }, label: 'TRACK SOUNDS', icon: 'pSound', tip: 'Other sounds this track can switch to where a section starts', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'program.keep', args: {}, label: 'ADD A TRACK SOUND', icon: 'plus', when: c => !!c.tr && ((c.tr.programs || []).length < (M.MAX_PROGRAMS || 15)), tip: 'Add a copy of this sound to the track, then change it: a section can switch back',
    gen: () => ({}), run: c => E.keepProgram(c.s, c.t) },
  { id: 'program.edit', args: { p: 'int' }, label: (c, a) => (c.tr.programs || [])[a.p - 1] ? 'EDIT SOUND ' + (a.p + 1) + ' · ' + c.tr.programs[a.p - 1].name : 'EDIT A TRACK SOUND', icon: 'pSound', when: (c, a) => !!(c.tr.programs || [])[a.p - 1],
    tip: 'Bring this sound to the front to edit it. The song still plays the same',
    gen: (c, r) => (c.tr.programs || []).length ? { p: 1 + rnd(r, c.tr.programs.length) } : null, run: (c, a) => E.editProgram(c.s, c.t, a.p) },
  { id: 'program.remove', args: { p: 'int' }, label: (c, a) => (c.tr.programs || [])[a.p - 1] ? 'REMOVE SOUND ' + (a.p + 1) + ' · ' + c.tr.programs[a.p - 1].name : 'REMOVE A TRACK SOUND', icon: 'trash', when: (c, a) => !!(c.tr.programs || [])[a.p - 1],
    tip: 'Remove this track sound. The sections that chose it keep the sound before',
    gen: (c, r) => (c.tr.programs || []).length ? { p: 1 + rnd(r, c.tr.programs.length) } : null, run: (c, a) => E.removeProgram(c.s, c.t, a.p) },
  { id: 'sound.keep', args: {}, label: 'SAVE', short: 'SAVE', icon: 'save', tip: 'Save this sound to the library as a user preset', prompt: { title: 'SAVE AS A USER PRESET', text: 'A name for the user preset:', value: c => patchOf(c).name, max: 14 }, gen: (c, r) => ({ value: 'MINE ' + rnd(r, 99) }),
    run: (c, a) => L.saveUser('patches', a.value, { name: a.value, cat: c.drum ? 'DRUM' : 'USER', patch: V.clone(Object.assign({}, patchOf(c), { name: a.value })) }).then(() => { Host.say('Saved ' + a.value + ' as a user preset'); return null; }) },
  { id: 'track.mode', args: { v: 'int' }, label: 'TRACK KIND', noIcon: 'its label', short: (c, a) => ['POLY', 'MONO', 'DRUMS', 'AUDIO'][a.v], icon: (c, a) => ['mPOLY', 'mMONO', 'mDRUMS', 'mAUDIO'][a.v], on: (c, a) => c.tr.mode === [0, 1, 3, 4][a.v] || (a.v === 1 && c.tr.mode === 2),
    tip: (c, a) => ['Poly: up to eight voices', 'Mono: one note at a time, with glide', 'Drums: eight pads, each with its own sound', 'Audio: clips of recorded audio on the bars'][a.v], gen: (c, r) => ({ v: rnd(r, 4) }),
    run: (c, a) => { const m = /** @type {any[]} */ ([0, 1, 3, 4])[a.v], T = ['tracks', c.t], ops = []; if (c.tr.mode === m) return []; if (m === 4 && !Array.isArray(c.tr.clips)) ops.push(O.set(T.concat('clips'), [])); if (m === 3 && !c.tr.kit) ops.push(O.set(T.concat('kit'), V.INIT.kit())); if (m !== 3 && !c.tr.patch) ops.push(O.set(T.concat('patch'), D.initPatch())); /* (a drum track has no patch of its own) */ ops.push(O.set(T.concat('mode'), m)); if (m === 3) ops.push(O.set(T.concat('follow'), 'OFF')); else if ((c.tr.follow || 'OFF') === 'OFF' && c.tr.mode === 3) ops.push(O.set(T.concat('follow'), 'DEGREE')); U.pad = 0; Host.say(c.tr.name + ' is now ' + D.MODE_NAME(m)); return ops; } },
  { id: 'sound.pad', args: { pad: 'int' }, label: 'A PAD', icon: 'mDRUMS', when: (c, a) => c.drum && a.pad >= 0 && a.pad < 8, tip: (c, a) => 'Edit pad ' + (a.pad + 1) + ', ' + (((c.tr.kit || [])[a.pad]) || {}).name + ', MIDI note ' + (36 + a.pad), gen: (c, r) => ({ pad: rnd(r, 8) }),
    run: (c, a) => { U.pad = a.pad; M.liveNoteOn(c.t, 36 + a.pad, 110); setTimeout(() => M.liveNoteOff(c.t, 36 + a.pad), 150); } },
  { id: 'pop.open', args: { id: 'str' }, label: 'OPEN', icon: 'more16', tip: 'Open', gen: (c, r) => ({ id: ['kind0', 'kind1', 'kind2', 'kind3'][rnd(r, 4)] }), run: (c, a) => { V.popToggle(a.id); } },
  { id: 'pop.close', args: {}, label: 'CLOSE', icon: 'del', when: () => !!U.pop, needs: () => ['pop.open', { id: 'kind' + (U.op | 0) }], tip: 'Close', gen: () => ({}), run: () => { U.pop = null; } },
  { id: 'sound.algo', args: { value: 'int' }, label: 'ALGORITHM', icon: 'pSound', when: (c, a) => a.value >= 0 && a.value < 12, tip: (c, a) => (a.value + 1) + ' ' + (D.ALGOS[a.value] || {}).name + ': ' + (D.ALGO_TIP[a.value] || ''), gen: (c, r) => ({ value: rnd(r, 12) }),
    run: (c, a) => { U.pop = null; return patchOf(c).algo === a.value ? [] : [O.set(PP(c).concat('algo'), a.value)]; } },
  { id: 'op.kind', args: { k: 'int', type: 'str' }, label: 'OPERATOR KIND', icon: (c, a) => 'T_' + (a.type || 'OFF'), when: (c, a) => D.OPTYPES.includes(a.type) && !!opOf(c, a.k), tip: (c, a) => (D.OPTYPE_TIP[a.type] || a.type) + ((M.OP_COST || {})[a.type] ? ' (' + M.OP_COST[a.type] + (a.type === 'VOICE' ? ' slots a singer)' : M.OP_COST[a.type] === 1 ? ' slot a note)' : ' slots a note)') : ''), gen: (c, r) => ({ k: rnd(r, 4), type: D.OPTYPES[rnd(r, D.OPTYPES.length)] }),
    run: (c, a) => { U.op = a.k; U.pop = null; const op = opOf(c, a.k); return op.type === a.type ? [] : [O.set(PP(c).concat('ops', a.k), withKind(op, a.type))]; } },
  // the card's two tabs (section 30): the operator's sound, or its MANGLE chain (with one, it plays the chain's notes as a layer)
  { id: 'op.tab', args: { k: 'int', tab: 'str' }, label: 'OPERATOR TAB', noIcon: 'its label', short: (c, a) => a.tab === 'MANGLE' ? 'MANGLE' : 'SOUND', on: (c, a) => tabOf(c, a.k) === a.tab,
    when: (c, a) => (a.tab === 'SOUND' || a.tab === 'MANGLE') && !!opOf(c, a.k) && (a.tab === 'SOUND' || chainOk(c, a.k)),
    whyNot: (c, a) => c.drum ? 'A pad plays one note already: its mangles are the pattern\'s' : 'Choose a kind first: a silent operator has no notes to mangle',
    tip: (c, a) => a.tab === 'MANGLE' ? 'Operator ' + OPN[a.k] + '\'s own mangles: with any, it plays them as a layer of its own' : 'Operator ' + OPN[a.k] + '\'s sound',
    gen: (c, r) => ({ k: rnd(r, 4), tab: r() < 0.5 ? 'SOUND' : 'MANGLE' }), run: (c, a) => { U.op = a.k; U.opTab = Object.assign({}, U.opTab, { [a.k]: a.tab }); } },
  { id: 'op.select', args: { k: 'int' }, label: 'AN OPERATOR', icon: 'pSound', tip: (c, a) => 'Select operator ' + OPN[a.k], gen: kArgs, run: (c, a) => { U.op = a.k; } },
  { id: 'op.init', args: { k: 'int' }, label: 'INIT THE OPERATOR', icon: 'init', when: (c, a) => !!opOf(c, a.k), tip: 'Reset this operator, keeping its kind', gen: kArgs, run: (c, a) => { const o = withKind(D.initOp(), opOf(c, a.k).type || 'OFF'), mg = opOf(c, a.k).mangles; if (Array.isArray(mg) && o.type !== 'OFF') o.mangles = O.clone(mg); /* (its MANGLE tab is not its sound) */ return [O.set(PP(c).concat('ops', a.k), o)]; } },
  { id: 'op.copy', args: { k: 'int' }, label: 'COPY TO THE NEXT', icon: 'dup', when: (c, a) => !!opOf(c, a.k), tip: 'Copy this operator to the next one', gen: kArgs, run: (c, a) => { Host.say('Copied ' + OPN[a.k] + ' to ' + OPN[(a.k + 1) % 4]); return [O.set(PP(c).concat('ops', (a.k + 1) % 4), O.clone(opOf(c, a.k)))]; } },
  { id: 'op.value', args: { k: 'int', key: 'str' }, label: 'AN OPERATOR SETTING', noIcon: 'a field', when: (c, a) => !!opOf(c, a.k) && !!OPF[a.key], tip: (c, a) => f(OPF, a.key)[5],
    value: { path: (c, a) => PP(c).concat('ops', a.k, a.key), min: (c, a) => f(OPF, a.key)[1], max: (c, a) => f(OPF, a.key)[2], def: (c, a) => f(OPF, a.key)[3] },
    gen: (c, r) => { const keys = Object.keys(OPF), key = keys[rnd(r, keys.length)], [, lo, hi] = OPF[key]; return { k: rnd(r, 4), key, value: lo + rnd(r, hi - lo + 1) }; } },
  { id: 'env.value', args: { k: 'int', key: 'str', where: 'str' }, label: 'AN ENVELOPE TIME', noIcon: 'a field', when: (c, a) => !!ENVF[a.key] && (a.where === 'menv' || (a.where === 'morph' ? morphMode(opOf(c, a.k)) === 1 && !!opOf(c, a.k).morph.env : !!opOf(c, a.k))),
    tip: (c, a) => (a.where === 'morph' ? 'MORPH ' : '') + f(ENVF, a.key)[5],
    value: { path: (c, a) => a.where === 'menv' ? PP(c).concat('menv', a.key) : a.where === 'morph' ? PP(c).concat('ops', a.k, 'morph', 'env', a.key) : PP(c).concat('ops', a.k, 'env', a.key), min: (c, a) => f(ENVF, a.key)[1], max: (c, a) => f(ENVF, a.key)[2], def: (c, a) => f(ENVF, a.key)[3] },
    gen: (c, r) => { const key = 'adsr'[rnd(r, 4)], [, lo, hi] = ENVF[key], w = r(); return { where: w < 0.3 ? 'menv' : w < 0.45 ? 'morph' : 'op', k: rnd(r, 4), key, value: lo + rnd(r, Math.min(3000, hi - lo + 1)) }; } },
  // MORPH (14.8): its mode; an envelope's depth and axis; which envelope the card's box shows
  { id: 'op.morphMode', args: { k: 'int', value: 'int' }, label: 'MORPH', noIcon: 'a choice', when: (c, a) => !!opOf(c, a.k) && opOf(c, a.k).type === 'TABLE' && a.value >= 0 && a.value < 3,
    tip: 'Moves through the table with an envelope (ENV) or along a path set on TABLE (AUTO)', get: (c, a) => morphMode(opOf(c, a.k)), gen: (c, r) => ({ k: rnd(r, 4), value: rnd(r, 3) }),
    run: (c, a) => { const op = opOf(c, a.k), v = a.value | 0; if (v === morphMode(op)) return [];
      const m = Object.assign(D.newMorph(), O.clone(op.morph || {}));
      if (v === 0) m.on = 0;
      else if (v === 2) { m.on = 1; m.mode = 'AUTO'; }
      else { const e = morphEnvOf(op); Object.assign(m, { on: 1, mode: 'ENV', env: e.env, depth: e.depth, axis: op.morph && op.morph.axis ? op.morph.axis : morphAxisFor(op) }); U.tableFace[a.k] = 1; }
      return [O.set(PP(c).concat('ops', a.k, 'morph'), m)]; } },
  { id: 'op.morphDepth', needs: morphEnvNeeds, args: { k: 'int', value: 'int' }, label: 'MORPH DEPTH', short: 'DEPTH', noIcon: 'a field', when: (c, a) => morphMode(opOf(c, a.k)) === 1,
    tip: 'How far the envelope moves the table at its peak. Below 0 it moves back', value: { path: (c, a) => PP(c).concat('ops', a.k, 'morph', 'depth'), min: () => -100, max: () => 100, def: () => 100 },
    gen: (c, r) => ({ k: rnd(r, 4), value: rnd(r, 201) - 100 }) },
  { id: 'op.morphAxis', needs: morphEnvNeeds, args: { k: 'int', value: 'int' }, label: 'MORPH AXIS', short: 'AXIS', noIcon: 'a choice', when: (c, a) => morphMode(opOf(c, a.k)) === 1 && a.value >= 0 && a.value < 3,
    tip: 'Which way through the table the envelope moves', get: (c, a) => morphEnvOf(opOf(c, a.k)).axis, gen: (c, r) => ({ k: rnd(r, 4), value: rnd(r, 3) }),
    run: (c, a) => morphEnvOf(opOf(c, a.k)).axis === a.value ? [] : [O.set(PP(c).concat('ops', a.k, 'morph', 'axis'), AXES[a.value])] },
  { id: 'op.face', args: { k: 'int', v: 'int' }, label: 'THE CARD\'S FACE', noIcon: 'its label', short: (c, a) => a.v ? 'MORPH' : 'TONE', when: (c, a) => !!opOf(c, a.k) && opOf(c, a.k).type === 'TABLE', on: (c, a) => (U.tableFace[a.k] | 0) === (a.v ? 1 : 0),
    tip: (c, a) => a.v ? 'X, Y and Z, and how MORPH moves them' : 'Pitch, unison, pan and the level\'s envelope', gen: (c, r) => ({ k: rnd(r, 4), v: rnd(r, 2) }), run: (c, a) => { U.tableFace[a.k] = a.v ? 1 : 0; } },
  { id: 'machine.dac', args: {}, label: 'DAC', short: 'DAC', noIcon: 'a choice', when: c => !!c.s, needs: () => ['go.sound', {}],
    tip: 'The song\'s converter, for every track whose own is SONG',
    value: { path: c => c.s.machine ? ['machine', 'dac'] : ['machine'], map: (v, c) => c.s.machine ? v : { dac: v }, show: v => Math.max(0, D.DAC_MODES.indexOf(v || 'PERIOD')), unshow: i => D.DAC_MODES[i] || 'PERIOD', choices: () => D.DAC_MODES },
    gen: (c, r) => ({ value: D.DAC_MODES[rnd(r, 3)] }) },
  { id: 'track.dac', args: {}, label: 'THE TRACK\'S DAC', short: 'DAC', noIcon: 'a choice', requires: ['track'], needs: () => ['go.sound', {}],
    tip: c => 'This track\'s converter. SONG is the song\'s, now ' + (((c.s || {}).machine || {}).dac || 'PERIOD'),
    value: { path: c => ['tracks', c.t, 'dac'], show: v => Math.max(0, ['SONG'].concat(D.DAC_MODES).indexOf(v || 'SONG')), unshow: i => ['SONG'].concat(D.DAC_MODES)[i] || 'SONG', choices: () => ['SONG'].concat(D.DAC_MODES) },
    gen: (c, r) => ({ value: ['SONG'].concat(D.DAC_MODES)[rnd(r, 4)] }) },
  { id: 'track.tuning', args: { value: 'int' }, label: 'THE TRACK\'S TUNING', short: 'TUNING', noIcon: 'a choice', requires: ['track', '!drum'], tip: c => 'This track\'s tuning. SONG is the song\'s, now ' + ((c.s.tuning || {}).name || 'EQUAL'),
    get: c => c.tr.tuning ? V.tuningAt(c.tr.tuning) : 0, gen: (c, r) => ({ value: rnd(r, D.TUNINGS.length) }), // (0 SONG, then the built-ins after EQUAL, then an imported one)
    run: (c, a) => { if (a.value >= D.TUNINGS.length) return []; const t = a.value === 0 ? null : JSON.parse(JSON.stringify(D.TUNINGS[a.value].t));
      Host.say(c.tr.name + (t ? ' is in ' + t.name : ' follows the song\'s tuning')); return [O.set(['tracks', c.t, 'tuning'], t)]; } },
  { id: 'patch.value', args: { key: 'str' }, label: 'A VOICE SETTING', noIcon: 'a field', when: (c, a) => !!PF[a.key], tip: (c, a) => f(PF, a.key)[5],
    value: { path: (c, a) => PP(c).concat(a.key), min: (c, a) => f(PF, a.key)[1], max: (c, a) => f(PF, a.key)[2], def: (c, a) => f(PF, a.key)[3] },
    gen: (c, r) => { const keys = Object.keys(PF), key = keys[rnd(r, keys.length)], [, lo, hi] = PF[key]; return { key, value: lo + rnd(r, Math.min(1000, hi - lo + 1)) }; } },
  { id: 'op.morph', args: { k: 'int' }, label: 'AUTOMORPH ON', icon: 'bullseye', when: (c, a) => !!opOf(c, a.k) && opOf(c, a.k).type === 'TABLE', on: (c, a) => morphMode(opOf(c, a.k)) === 2, tip: 'Move through the frames automatically. Set the path on the TABLE page', gen: kArgs,
    run: (c, a) => { const op = opOf(c, a.k), m = Object.assign(D.newMorph(), op.morph || {}), was = morphMode(op) === 2; m.on = was ? 0 : 1; if (!was) m.mode = 'AUTO'; return [O.set(PP(c).concat('ops', a.k, 'morph'), m)]; } },
  { id: 'op.toTable', args: { k: 'int' }, label: 'OPEN TABLE', icon: 'opentable', when: (c, a) => !!opOf(c, a.k) && opOf(c, a.k).type === 'TABLE', needs: needTable, tip: 'Open the wavetable on the TABLE page', gen: kArgs,
    run: (c, a) => { U.op = a.k; const sets = D.tableSets(M.song); U.table.set = Math.max(0, sets.findIndex(s => s.name === opOf(c, a.k).table)); V.go('table'); } },
  { id: 'op.table', args: { k: 'int', value: 'int' }, label: 'THE WAVETABLE SET', noIcon: 'a choice', when: (c, a) => !!opOf(c, a.k) && opOf(c, a.k).type === 'TABLE', needs: needTable, tip: 'Wavetable set', gen: (c, r) => { const s = D.tableSets(M.song); return { k: rnd(r, 4), value: rnd(r, s.length) }; },
    run: (c, a) => { const s = D.tableSets(M.song)[a.value]; return s && opOf(c, a.k).table !== s.name ? [O.set(PP(c).concat('ops', a.k, 'table'), s.name)] : []; } },
  { id: 'menu.opWave', args: { open: 'fn?' }, label: 'THE WAVE', icon: 'T_OSC', tip: 'Choose the wave, by family', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'op.partial', args: { h: 'int', k: 'int', value: 'int' }, label: 'A PARTIAL', noIcon: 'drawn', when: (c, a) => { const o = opOf(c, a.k); return !!o && o.type === 'OSC' && o.wave === M.W.ADDITIVE && a.h >= 0 && a.h < 16; },
    tip: 'Draw the partials: the first is the note, the next an octave up, and so on',
    gen: (c, r) => ({ k: U.op, h: rnd(r, 16), value: rnd(r, 101) }), needs: c => { const k = U.op | 0, o = opOf(c, k); return o && o.type !== 'OSC' ? ['op.kind', { k, type: 'OSC' }] : ['op.value', { k, key: 'wave', value: M.W.ADDITIVE }]; },
    run: (c, a) => { const o = opOf(c, a.k), ps = (Array.isArray(o.partials) ? o.partials.slice(0, 16) : [100]); while (ps.length < 16) ps.push(0);
      const v = clamp(Math.round(a.value), 0, 100); if (ps[a.h] === v) return []; ps[a.h] = v; return [O.set(PP(c).concat('ops', a.k, 'partials'), ps)]; } },
  // a chopped SAMPLE operator's slice (section 31): 0 WHOLE (-1), 1 BY KEY (-2), then slice 1, 2 ... (0, 1 ...)
  { id: 'op.slice', args: { k: 'int', value: 'int' }, label: 'SLICE', noIcon: 'a choice', when: (c, a) => { const op = opOf(c, a.k); return !!op && op.type === 'SAMPLE' && (op.slices || []).length > 0 && (a.value == null || (a.value >= 0 && a.value < V.sliceOpts(op).length)); },
    // (once the track's sound has a chopped SAMPLE, what it needs is SOUND itself: TO KEYS again would go round for ever)
    needs: c => ((patchOf(c) || {}).ops || []).some(o => o && o.type === 'SAMPLE' && (o.slices || []).length) ? ['go.sound', {}] : C.when('sample.toKeys', {}) ? ['sample.toKeys', {}] : ['sample.chop', { how: '8 PARTS' }], tip: 'All of the sample, the slice under each key, or one slice', get: (c, a) => opOf(c, a.k) ? sliceIndex(opOf(c, a.k)) : 0,
    gen: (c, r) => { const k = ((patchOf(c) || { ops: [] }).ops || []).findIndex(o => o && (o.slices || []).length); return { k: k >= 0 ? k : rnd(r, 4), value: rnd(r, 3) }; }, run: (c, a) => { const v = a.value === 0 ? -1 : a.value === 1 ? -2 : a.value - 2; return opOf(c, a.k).slice === v ? [] : [O.set(PP(c).concat('ops', a.k, 'slice'), v)]; } },
  { id: 'menu.opSample', args: {}, label: 'THE SAMPLE', icon: 'oSAMPLE', tip: 'Choose a sample', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'op.sample', args: { group: 'str', k: 'int' }, label: (c, a) => a.group || 'A SAMPLE', icon: 'oSAMPLE', when: (c, a) => !!opOf(c, a.k) && !!D.sampleGroups().find(g => g.group === a.group), tip: (c, a) => { const g = D.sampleGroups().find(x => x.group === a.group); return g ? 'Use ' + g.group + ', ' + D.keyRange(g).toLowerCase() : ''; },
    gen: (c, r) => { const gs = D.sampleGroups(); return gs.length ? { k: rnd(r, 4), group: gs[rnd(r, gs.length)].group } : null; },
    run: (c, a) => { const g = D.sampleGroups().find(x => x.group === a.group), v = D.sampleValue(g); return opOf(c, a.k).sample === v ? [] : [O.set(PP(c).concat('ops', a.k, 'sample'), v)]; } },
]);

function draw(r) {
  const tr = V.tr(), drum = tr.mode === 3, pt = V.patch();
  const c = V.header(r, 'SOUND', 'pSound', G.tc(U.track, 'd'));
  const hx = r.x + 140, hy = r.y + 4;
  K.textField('snd.name', hx, hy, 140, 18, Object.assign(C.bind('sound.name'), { max: 14, elide: true }));
  K.menuButton('snd.preset', hx + 146, hy, 84, 18, { cmd: 'menu.soundPreset', icon: drum ? 'mDRUMS' : 'star', label: drum ? 'KITS' : 'PRESET', menuW: 220, items: () => presetItems(drum ? { for: 'kit' } : { for: 'patch' }, null, { id: 'snd.preset', x: hx + 146, y: hy + 19, w: 220 }) });
  K.button('snd.init', hx + 236, hy, 60, 18, { cmd: 'sound.init' });
  K.button('snd.save', hx + 302, hy, 60, 18, { cmd: 'sound.keep' });
  K.menuButton('snd.progs', hx + 368, hy, 96, 18, { cmd: 'menu.programs', label: (tr.programs || []).length ? 'SOUNDS ' + (tr.programs.length + 1) : 'TRACK SOUNDS', font: 'small', menuW: 230,
    items: () => [{ cmd: 'program.keep' }].concat((tr.programs || []).length ? [{ sep: true, label: 'TRACK SOUNDS' }] : [], ...(tr.programs || []).map((g, i) => [{ cmd: 'program.edit', args: { p: i + 1 } }, { cmd: 'program.remove', args: { p: i + 1 } }])) });

  [0, 1, 2, 3].forEach(v => K.button('snd.mode.' + v, r.x + r.w - 236 + v * 59, hy, 57, 18, { cmd: 'track.mode', args: { v }, col: 'amber', ink: 'ink', font: 'small' }));
  let y = c.y;
  if (tr.mode === 4) { K.label('snd.audio', c.x + 10, y + 14, c.w - 20, 'An AUDIO track plays its clips: its sound here is kept, silent. AUDIO edits the clips.', 'g4'); K.button('snd.goaudio', c.x + 10, y + 30, 120, 22, { cmd: 'go.audio', label: 'AUDIO', icon: 'mAUDIO', primary: true }); return; }
  if (drum) { // the pads, and the selected pad's sound (drum sounds only)
    const cs = K.cols(c.x + 6, c.w - 12, Array(8).fill('1fr').concat([116]), 4);
    cs.slice(0, 8).forEach(([x, w], i) => {
      const id = 'snd.pad' + i, on = U.pad === i;
      K.button(id, x, y, w, 20, { cmd: 'sound.pad', args: { pad: i }, label: '', icon: null, on, col: G.TRACK[U.track % 8], ink: 'ink' }); // (its name is the label: no icon under it)
      K.elide(id + '.n', x + 4, y + 10, w - 8, (i + 1) + ' ' + (tr.kit[i] ? tr.kit[i].name : ''), 'ink', 'small'); // a pad's name is data: shortened to fit
    });
    const [px, pw] = cs[8];
    K.menuButton('snd.padsnd', px, y, pw, 20, { cmd: 'menu.padSound', menuW: 240, items: () => presetItems({ for: 'pad', pad: U.pad }) });
    y += 26;
  }
  // ---- the algorithms: all twelve as small diagrams across the row (the current one lit); a click chooses one
  const layers = M.opLayers ? M.opLayers(pt, tr.mode) : [];
  const A0 = D.ALGOS[pt.algo] || D.ALGOS[0], A = D.algoPlayed(A0, layers, pt), kinds = pt.ops.map(o => o.type || 'OFF');
  const sx0 = c.x + 6, sw0 = c.w - 12, gap = 3, tw = Math.floor((sw0 - gap * 11) / 12), th = 42; // (short: the operator cards below need the height)
  D.ALGOS.forEach((al, i) => {
    const tx = sx0 + i * (tw + gap), on = pt.algo === i, id = 'snd.alg' + i, hv = K.isHover(id);
    K.bevel3(tx, y, tw, th, K.isDrag(id), on ? 'white' : hv ? 'g13' : 'g12');
    if (on) K.selFrame(tx, y, tw, th);
    G.algoArt(on ? A : al, tx + 13, y + 4, tw - 17, th - 8, { kinds: on ? kinds : null, ink: on ? 'ink' : 'g3' }); // (the current one as it plays: a layer lifted out)
    K.label(id + '.n', tx + 2, y + 8, 12, String(i + 1), on ? 'ink' : 'g4', 'small');
    K.region(tx, y, tw, th, { id, cursor: 'finger', cmd: 'sound.algo', tip: C.tipOf('sound.algo', { value: i }), click: () => C.exec('sound.algo', { value: i }), dbl: () => C.exec('sound.algo', { value: 11 }) });
  });
  y += th + 4;
  // the current one's name; and what a note of this sound takes from the pool (section 22)
  // (with MANGLE chains: the track's own note, and each layer's note, apart)
  const lift = new Set(layers.map(l => l.op)), opCost = o => M.patchCost({ ops: [o] });
  const cost = layers.length ? pt.ops.reduce((a, o, k) => a + (lift.has(k) ? 0 : opCost(o)), 0) : V.patchCost ? V.patchCost(pt) : 0;
  const hd = cost + (cost === 1 ? ' SLOT' : ' SLOTS') + ' A NOTE' + layers.map(l => ' · ' + OPN[l.op] + ' ' + opCost(pt.ops[l.op]) + ' A NOTE').join(''), hw = Math.ceil(G.tw(hd, 'small')) + 4;
  K.label('snd.algn', sx0, y + 7, sw0 - hw - 92, (pt.algo + 1) + ' · ' + A0.name + (layers.length ? ' · ' + layers.map(l => OPN[l.op]).join(' ') + ' LIFTED OUT' : ''), 'ink', 'head');
  K.button('snd.driver', sx0 + sw0 - hw - 84, y, 78, 14, { cmd: 'sound.toDriver', on: !!pt.drv, col: 'amber', ink: 'ink', font: 'small', iconSize: 12 }); // (section 24: lit when the sound has one)
  K.label('snd.algo.h', sx0 + sw0 - hw, y + 7, hw, hd, 'g5', 'small', 'right');
  const ah = 0; y += 16 + ah;
  const voiceH = 112, oh = c.y + c.h - voiceH - 8 - y;
  const oc = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr', '1fr'], 8);
  const wide = V.voiceWideOp ? V.voiceWideOp(pt) : -1; // (a VOICE operator expanded: the choir director, all four wide)
  if (wide >= 0) opCard(tr, pt, wide, c.x + 6, y, c.w - 12, oh, A, layers);
  else oc.forEach(([x, w], k) => opCard(tr, pt, k, x, y, w, oh, A, layers));
  voice(tr, pt, c.x + 6, c.y + c.h - voiceH, c.w - 12, voiceH, drum);
  // ---- the pop-overs, over everything
  for (let k = 0; k < 4; ++k) {
    const [x] = oc[k], op = pt.ops[k];
    const rows = Math.ceil(D.OPTYPES.length / 3);
    V.popover('kind' + k, x, y + 44, 3 * 72 + 16, rows * 62 + 34, 'OPERATOR ' + OPN[k] + ' IS…', p => {
      D.OPTYPES.forEach((ty, i) => {
        const tx = p.x + (i % 3) * 72, tyy = p.y + Math.floor(i / 3) * 62, on = (op.type || 'OFF') === ty, h2 = K.isHover('op' + k + '.type' + i);
        K.bevel3(tx, tyy, 68, 58, false, on ? 'g13' : h2 ? 'white' : 'g12'); if (on) K.selFrame(tx, tyy, 68, 58);
        G.icon('T_' + ty, tx + 18, tyy + 5, 'ink', null, 32);
        K.label('op' + k + '.tyl' + i, tx + 2, tyy + 48, 64, ty, 'ink', 'small', 'center');
        const cost = (M.OP_COST || {})[ty] || 0; // (what it takes from the pool: section 22)
        if (cost) K.label('op' + k + '.tyc' + i, tx + 44, tyy + 9, 20, String(cost), 'g4', 'small', 'right');
        K.region(tx, tyy, 68, 58, { id: 'op' + k + '.type' + i, cursor: 'finger', cmd: 'op.kind', tip: C.tipOf('op.kind', { k, type: ty }), click: () => C.exec('op.kind', { k, type: ty }) });
      });
    });
  }
}
// presets that fit where you are (V.presetPicker): a kit on a drum track, drum sounds for a pad, patches elsewhere
// a ROM card's presets are not in the list itself (it would need an eighth column): one line a card, which opens
// that card's own list in its place (card: that card's)
function presetItems(cx, card, at) {
  const pk = V.presetPicker(cx), items = [], cardOf = it => it.rec && it.rec.card;
  if (pk.for === 'patch' && !card) items.push({ cmd: 'sound.init', label: 'INIT' });
  const own = pk.items.filter(it => card ? cardOf(it) === card : !cardOf(it)), cards = card ? [] : [...new Set(pk.items.map(cardOf).filter(Boolean))];
  if (card) items.push({ sep: true, label: card + ' CARD' });
  let cat = null;
  for (const it of own) { if (it.cat !== cat) { items.push({ sep: true, label: it.cat }); cat = it.cat; } items.push(Object.assign({ cmd: 'preset.load', args: Object.assign({ name: it.name }, cx), hint: it.src === 'USER' ? 'USER' : '' }, pk.for === 'pad' ? { label: (it.rec.patch && it.rec.patch.name) || it.name, icon: 'oDRUM' } : pk.for === 'patch' ? { icon: null } : {})); } // (a sound's list: no star on each, so seven columns hold the names)
  if (cards.length) items.push({ sep: true, label: 'ROM CARDS' });
  for (const c of cards) items.push({ label: c + ' CARD', hint: String(pk.items.filter(it => cardOf(it) === c).length), act: () => { if (!at) return; const sub = presetItems(cx, c, at).map(x => x && x.cmd ? Object.assign(C.itemOpts(x.cmd, x.args), x) : x); K.openMenu(at.id, at.x, at.y, at.w, sub, -1, i => { const s = sub[i]; if (s && s.cmd) C.exec(s.cmd, s.args); else if (s && s.act) s.act(); }); } });
  if (!pk.items.length) items.push({ label: 'NONE LOADED', disabled: true });
  return items;
}

// ======================================================================= an operator, as a card
function opCard(tr, pt, k, x, y, w, h, A, layers = []) {
  const op = pt.ops[k], t = op.type || 'OFF', heard = A.out.includes(k), sel = U.op === k;
  const lifted = layers.find(l => l.op === k), c = C.ctx(), tab = tabOf(c, k);
  const tc = 'op' + t;
  G.fill(x + 3, y + 3, w, h, 'black');
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'face'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g5');
  G.fill(x + 1, y + 1, w - 2, 42, t === 'OFF' ? 'g9' : tc); G.fill(x + 1, y + 43, w - 2, 1, 'ink');
  const kh = K.isHover('op' + k + '.kind') || U.pop === 'kind' + k;
  K.bevel3(x + 4, y + 4, 36, 36, U.pop === 'kind' + k, kh ? 'white' : 'g12');
  G.icon('T_' + t, x + 6, y + 6, 'ink', null, 32);
  K.region(x + 3, y + 3, 38, 38, { id: 'op' + k + '.kind', cursor: 'finger', cmd: 'pop.open', tip: 'Choose the kind of operator ' + OPN[k], click: () => { U.op = k; C.exec('pop.open', { id: 'kind' + k }); } });
  // its name, and what it is in the patch: A LAYER (its MANGLE chain plays its own notes, lifted out), or a MODULATOR
  { const is = lifted ? ['A LAYER', 'LAYER'] : !heard && t !== 'OFF' ? ['MODULATOR', 'MOD'] : null, name = OPN[k] + ' · ' + t;
    const long = is ? name + ' · ' + is[0] : name; // (the short word when the long one does not fit)
    K.elide('op.t' + k, x + 48, y + 14, w - 96, !is || G.tw(long, 'head') <= w - 96 ? long : name + ' · ' + is[1], 'ink', 'head'); }
  const wideHere = t === 'VOICE' && V.voiceWideOp && V.voiceWideOp(pt) === k; // (its NARROW button beside the name)
  K.region(x + 44, y + 1, wideHere ? w - 200 : w - 92, chainOk(c, k) ? 25 : 42, { id: 'op.sel' + k, /* (above the tabs, when it has them) */ cmd: 'op.select', tip: 'Select operator ' + OPN[k] + (heard ? '' : ', a modulator'), click: () => C.exec('op.select', { k }) });
  K.button('op.init' + k, x + w - 44, y + 5, 19, 16, { cmd: 'op.init', args: { k }, label: '', flat: true });
  K.button('op.copy' + k, x + w - 22, y + 5, 19, 16, { cmd: 'op.copy', args: { k }, label: '', flat: true });
  // DRIVEN (section 38): the driver's tables that reach this operator; a click opens them
  const by8 = V.drv ? V.drv.drivenBy(pt, k) : [];
  if (by8.length) K.button('op.drv' + k, x + w - 46, y + 25, 42, 14, { cmd: 'sound.toDriver', label: 'DRIVEN', icon: null, font: 'small', on: true, col: 'amber', ink: 'ink',
    tip: 'Driven by ' + by8.join(', ').replace(/, ([^,]*)$/, ' and $1') + '. Click to edit them on DRIVER' });
  // its two tabs (section 30): SOUND, and MANGLE (its own chain; the count when it has one). Not on a drum track, nor OFF
  if (chainOk(c, k)) { const n = (op.mangles || []).length;
    K.tabs('op' + k + '.tab', x + 48, y + 27, Math.min(150, w - 48 - (by8.length ? 50 : 6)), 14, ['SOUND', 'MANGLE'].map(tb => ({ id: 'op' + k + '.tab.' + tb, cmd: 'op.tab', args: { k, tab: tb }, icon: null,
      label: tb === 'MANGLE' && n ? 'MANGLE ' + n : tb })), { font: 'small', col: tc }); }
  const bx = x + 6, bw = w - 12, by = y + 50, foot = y + h - 24;
  if (t === 'OFF') {
    K.button('op' + k + '.choose', bx, by + 14, bw, 22, { cmd: 'pop.open', args: { id: 'kind' + k }, icon: 'plus', label: 'CHOOSE A KIND', tip: 'Choose the kind of operator ' + OPN[k] });
    return;
  }
  if (tab === 'MANGLE') { manglePanel(tr, op, k, bx, by, bw, y + h - 6, !!lifted); return; }
  if (t === 'VOICE' && V.voiceWideOp && V.voiceWideOp(pt) === k) { // (the choir director: v-voice.js)
    K.button('op' + k + '.wide', x + w - 150, y + 14, 100, 18, { cmd: 'voice.wide', args: { k }, label: 'NARROW', font: 'small' });
    V.voicePanel(op, k, bx, by - 4, bw, y + h - 6 - (by - 4)); return;
  }
  // everything at once (no MORE): the main control and the level, the rest, then the envelope, short
  front(tr, op, k, bx, by, bw, y + h - 6 - by, heard, tc);
}
// an operator's MANGLE tab (docs/STELLATE88.md 30): its own chain, in the same strip NOTES edits a pattern's chain with
// (V.mangleStrip, the mangle commands with { op: k }), over a line that says what it does
function manglePanel(tr, op, k, bx, by, bw, bottom, lifted) {
  const what = lifted ? 'A LAYER: ITS OWN NOTES' : 'NO MANGLES: THE TRACK\'S NOTES';
  G.icon(lifted ? 'T_MANGLE' : 'pPattern', bx + 2, by + 1, lifted ? 'ink' : 'g6', null, 16);
  K.elide('op' + k + '.acts', bx + 22, by + 9, bw - 22, what, lifted ? 'ink' : 'g5', 'small');
  K.region(bx, by, bw, 18, { id: 'op' + k + '.layer', tip: lifted ? 'Lifted out of the algorithm, ' + OPN[k] + ' plays these mangled notes on its own' : 'Add a mangle and ' + OPN[k] + ' plays its own notes, a layer over the rest' });
  V.mangleStrip(tr, op.mangles || [], bx, by + 26, bw, { op: k }, { rows: true, bottom });
}
// an operator the driver's WAVE or PULSE table drives, while a note sounds (status drvRow: [.., ticks, wave, width]):
// the wave and the width (0..1) it plays this tick; else null
function drivenNow(k) {
  const pt = V.patch(), d = pt.drv, op = pt.ops[k] || {}; if (!d || !V.drv) return null;
  const live = V.drv.liveOf({ drum: V.tr().mode === 3 }); if (!live || live.length < 8) return null;
  const on = t => { const T = d[t]; return T && Array.isArray(T.rows) && T.rows.length && (((T.ops == null ? 1 : T.ops) >> k) & 1); };
  if (!on('wave') && !on('pulse')) return null;
  return { wave: on('wave') && live[6] >= 0 ? live[6] : op.wave | 0, pw: on('pulse') && live[7] >= 0 ? live[7] / 4095 : (op.pw != null ? op.pw : 50) / 100 };
}
// the one control that matters most, per kind
function mainControl(tr, op, k, x, y, w) {
  const t = op.type, id = 'op' + k + '.';
  const thumb = fn => { G.well(x + w - 38, y, 38, 18); if (fn) G.waveArt(fn, x + w - 36, y + 2, 34, 14, 'wellText'); };
  switch (t) {
    case 'OSC': // the wave, by family (section 31), and its picture at its SHAPE
      K.menuButton(id + 'wave', x, y, w - 44, 18, { cmd: 'menu.opWave', label: D.waveName(op.wave | 0), icon: null, menuW: 330, cols: 3, items: () => V.waveItems(k, op) });
      { const dv = drivenNow(k); // (driven and sounding: the wave and width its tables set this tick, in amber)
        if (dv) { G.well(x + w - 38, y, 38, 18); G.waveArt(V.drv.waveFn('OSC', dv.wave, dv.pw), x + w - 36, y + 2, 34, 14, 'amber'); K.region(x + w - 38, y, 38, 18, { id: id + 'drvwave', tip: 'The wave the driver sets now, tick by tick' }); }
        else thumb(D.waveFn(op.wave | 0, (op.pos || 0) / 127, op.partials)); }
      break;
    case 'FM': { // RATIO, or HZ when FIXED; the switch between them beside it
      if (op.fixed) K.field(id + 'hz', x, y, w - 50, 18, opBind(k, 'hz'));
      else K.pick(id + 'ratio', x, y, w - 50, 18, opBind(k, 'ratio', { opts: D.RATIOS.map(v => 'x ' + v), cols: 2 }));
      K.button(id + 'fixed', x + w - 46, y, 46, 18, { cmd: 'op.value', args: { k, key: 'fixed', value: op.fixed ? 0 : 1 }, label: 'FIXED', on: !!op.fixed, col: 'select', tip: op.fixed ? 'Back to a ratio of the note' : 'A fixed pitch in hertz' });
      break; }
    case 'TABLE': {
      const sets = D.tableSets(M.song), names = sets.map(s => s.name), ti = Math.max(0, names.indexOf(op.table || 'SAW')), set = sets[ti];
      K.pick(id + 'table', x, y, w - 44, 18, { cmd: 'op.table', opts: sets.map(s => ({ label: s.name, icon: s.rom ? 'oTABLE' : 'pencil' })), get: () => ti, set: v => C.exec('op.table', { k, value: v }), def: 0, tip: C.tipOf('op.table', { k }) });
      const fr = set && set.frames.length ? set.frames[Math.min(set.frames.length - 1, Math.round((op.pos || 0) / 127 * (set.frames.length - 1)))] : null;
      thumb(fr ? p => fr[Math.floor(p * 255.99)] : null);
      K.region(x + w - 38, y, 38, 18, { id: id + 'totable', cursor: 'finger', cmd: 'op.toTable', tip: 'Open the wavetable on the TABLE page', click: () => C.exec('op.toTable', { k }) });
      break; }
    case 'PD': { K.pick(id + 'wave', x, y, w - 44, 18, opBind(k, 'wave', { label: undefined, opts: D.PD_SHAPES, get: () => Math.min(op.wave || 0, D.PD_SHAPES.length - 1), tip: 'Phase-distortion shape' }));
      const dv = drivenNow(k);
      if (dv) { G.well(x + w - 38, y, 38, 18); G.waveArt(V.drv.waveFn('PD', dv.wave), x + w - 36, y + 2, 34, 14, 'amber'); K.region(x + w - 38, y, 38, 18, { id: id + 'drvwave', tip: 'The shape the driver sets now, tick by tick' }); }
      else thumb(p => Math.sin(2 * Math.PI * (p < 0.2 ? p / 0.2 * 0.5 : 0.5 + (p - 0.2) / 0.8 * 0.5))); break; }
    case 'PLUCK': K.pick(id + 'wave', x, y, w, 18, opBind(k, 'wave', { label: 'PLUCK', opts: D.PLUCK_EXC, get: () => Math.min(op.wave || 0, 3), tip: 'What plucks the string' })); break;
    case 'SAMPLE': K.menuButton(id + 'smp', x, y, w, 18, { cmd: 'menu.opSample', label: D.sampleLabel(op), menuW: 160, items: () => sampleCats(k, op) }); break;
    case 'VOICE': {
      K.button(id + 'wide', x, y, w, 18, { cmd: 'voice.wide', args: { k }, icon: 'oVOICE', label: 'EXPAND THE CHOIR', font: 'small', tip: C.tipOf('voice.wide', { k }) });
      break; }
    case 'DRUM': K.pick(id + 'model', x, y, w, 18, opBind(k, 'wave', { label: 'DRUM', opts: D.DRUMS, get: () => Math.min(op.wave || 0, D.DRUMS.length - 1), tip: 'Drum model', cols: 2 })); break;
  }
}
function front(tr, op, k, x, y, w, h, heard, tc) {
  mainControl(tr, op, k, x, y, w);
  K.slider('op' + k + '.level', x, y + 24, w, 18, opBind(k, 'level', { lw: 44, vw: 28, col: tc, tip: heard ? 'Level' : 'Modulation amount' }));
  const ry = y + 48 + back(op, k, x, y + 48, w, heard, tc) * 22;
  if (op.type === 'DRUM') {
    K.field('op' + k + '.dec', x, ry, w, 18, envBind('op', k, 'd', { label: 'DECAY', lw: undefined, min: 10, max: 3000, step: 10, tip: 'Decay time' }));
    drumPic(op, x, ry + 24, w, y + h - ry - 24, tc);
  } else if (op.type === 'TABLE' && (U.tableFace[k] | 0)) { // the MORPH face (14.8): its envelope, or what the automorph does
    const mm = morphMode(op);
    if (mm === 1) envBox(morphEnvOf(op).env, 'op' + k + '.menv', x, ry + 2, w, y + h - ry - 2, 'opTABLE', 'morph', k);
    else G.wrap(mm === 2 ? 'The automorph runs its path of ' + ((op.morph.stages || []).length) + ' legs. Set it on TABLE.' : 'MORPH ENV moves the table with an envelope.', w, 'small')
      .slice(0, 3).forEach((l, i) => K.label('op' + k + '.mtext' + i, x, ry + 10 + i * 12, w, l, 'g3', 'small'));
  } else envBox(op.env, 'op' + k + '.env', x, ry + 2, w, y + h - ry - 2, tc, 'op', k);
}
function drumPic(op, x, y, w, h, tc) {
  if (h < 24) return;
  G.well(x, y, w, h);
  const d = op.env.d || 400, pts = [];
  for (let i = 0; i <= w - 4; ++i) { const tt = i / (w - 4) * 1500; pts.push([x + 2 + i, Math.round(y + h - 3 - (h - 6) * Math.exp(-tt / (d * 0.35)))]); }
  G.poly(pts.concat([[x + w - 2, y + h - 3], [x + 2, y + h - 3]]), null, 1, true, tc); G.poly(pts, 'wellHi', 1);
  K.region(x, y, w, h, { id: 'op.dpic', tip: 'Decay' });
}
// the back of the card: everything else
function back(op, k, x, y, w, heard, tc) {
  const t = op.type, g = (row, half) => ({ x: x + (half === 1 ? w / 2 + 3 : 0), y: y + row * 22, w: half != null ? w / 2 - 3 : w, h: 18 });
  const F = (id, cell, key, extra) => K.field('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, opBind(k, key, extra));
  const Pk = (id, cell, key, extra) => K.pick('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, opBind(k, key, extra));
  const T = (id, cell, key, label) => K.button('op' + k + '.' + id, cell.x, cell.y, cell.w, 18, { cmd: 'op.value', args: { k, key, value: op[key] ? 0 : 1 }, label: label || f(OPF, key)[0], on: !!op[key], col: 'select', tip: f(OPF, key)[5] });
  let row = 0;
  // RATIO, or HZ when FIXED, the switch beside it (both ways: FIXED lit is HZ, off is RATIO), then FINE
  const ratio = () => {
    const c0 = g(row, 0), tw = 34, cell = Object.assign({}, c0, { w: c0.w - tw - 2 });
    if (op.fixed) F('hz', cell, 'hz', { label: 'HZ' });
    else Pk('ratio', cell, 'ratio', { label: undefined, opts: D.RATIOS.map(v => 'x' + v), cols: 2 });
    K.button('op' + k + '.fixed', c0.x + c0.w - tw, c0.y, tw, 18, { cmd: 'op.value', args: { k, key: 'fixed', value: op.fixed ? 0 : 1 }, label: 'FIXED', font: 'small', on: !!op.fixed, col: 'select',
      tip: op.fixed ? 'Back to a ratio of the note' : 'A fixed pitch in hertz' });
    F('fine', g(row, 1), 'fine'); row++;
  };
  const pmod = (other) => { F('pmod', g(row, 0), 'pmod', { label: 'P MOD' }); if (other) other(g(row, 1)); row++; };
  const uni = () => { F('uni', g(row, 0), 'unison'); F('det', g(row, 1), 'detune'); row++; };
  const panVel = () => { F('pan', g(row, 0), 'pan'); F('vel', g(row, 1), 'vel'); row++; };
  switch (t) {
    case 'OSC': { // section 31: a noise's TONE and DENSITY; a library wave's SHAPE; ADDITIVE's partials; SUB and PITCH MOD
      const wv = op.wave | 0, noise = M.isNoiseWave(wv), clocked = [6, 7, 36, 37, 38].includes(wv);
      const add = wv === M.W.ADDITIVE; // (its partials where PW or SHAPE would be: the card holds five rows)
      if (noise) {
        F('tone', g(row, 0), 'pos', { label: 'TONE', tip: 'Darker as it goes up' });
        if (wv === M.W.VELVET || wv === M.W.CRACKLE) F('dens', g(row, 1), 'dens'); else if (clocked) F('pmod', g(row, 1), 'pmod', { label: 'P MOD' });
        row++;
        if (clocked) ratio();
      } else {
        if (add) partialsBox(op, k, g(row, 0).x, g(row, 0).y, g(row, 0).w, 18, tc);
        else if ([3, 5, 11, 12].includes(wv)) F('pw', g(row, 0), 'pw');
        else if (M.WAVE_SHAPES[wv]) F('shape', g(row, 0), 'pos', { label: 'SHAPE', tip: wv === M.W.SUPERSAW ? 'How far the seven saws spread' : 'Moves through the wave\'s shapes' });
        F('fb', g(row, 1), 'fb'); row++;
        ratio();
        F('sub', g(row, 0), 'sub'); F('pmod', g(row, 1), 'pmod', { label: 'P MOD' }); row++;
        uni();
      }
      panVel(); break; }
    case 'FM': F('fb', g(row, 0), 'fb', { tip: 'Feedback, from sine towards saw and noise' }); F('pos', g(row, 1), 'pos', { label: 'SHAPE', tip: 'Feedback shape' }); row++;
      F('fine', g(row, 0), 'fine'); F('bend', g(row, 1), 'bend'); row++; pmod(); uni(); panVel(); break;
    case 'TABLE': { // two faces (14.8): TONE (pitch, unison, pan) and MORPH (X, Y and Z named for the cube's axes, what moves
      // each beside it; MORPH's mode, and an envelope's depth and axis); the box under them is the face's envelope
      const face = U.tableFace[k] | 0;
      K.seg('op' + k + '.face', x, g(row).y, w - 24, 16, { items: [0, 1].map(v => ({ cmd: 'op.face', args: { k, v } })), idOf: v => 'op' + k + '.face' + v, col: 'select', font: 'small' });
      K.button('op' + k + '.edit', x + w - 22, g(row).y, 22, 16, { cmd: 'op.toTable', args: { k }, icon: 'opentable', iconSize: 12, label: '' }); row++;
      const mpick = c => K.pick('op' + k + '.morph', c.x, c.y, c.w, 18, Object.assign(C.bind('op.morphMode', { k }), { label: 'MORPH', lw: 40, opts: MORPH_MODES, def: 0, short: v => MORPH_MODES[v] }));
      if (!face) { ratio(); pmod(mpick); uni(); panVel(); break; }
      const d = dimsOfOp(op), cube = d[1] > 1 || d[2] > 1, drv = axisDrivers(V.patch(), k), dw = 40;
      (cube ? [0, 1, 2] : [0]).forEach(a => {
        const key = ['pos', 'posY', 'posZ'][a], name = cube ? axisNameOf(op, a) : 'X', cy = g(row).y;
        K.slider('op' + k + '.' + key, x, cy, w - dw - 2, 18, opBind(k, key, { label: G.fit(name, 54, 'ui'), lw: 58, vw: 26, col: tc,
          tip: (cube ? name + ', along ' + AXES[a] : 'Position in the wavetable') + (drv[a] ? '. Moved by ' + drv[a] : '') }));
        K.elide('op' + k + '.drv' + a, x + w - dw, cy + 9, dw, drv[a] || '—', drv[a] ? 'ink' : 'g5', 'small');
        row++;
      });
      mpick(g(row)); row++;
      if (morphMode(op) === 1) {
        const c0 = g(row, 0), c1 = g(row, 1);
        K.field('op' + k + '.mdepth', c0.x, c0.y, c0.w, 18, Object.assign(C.bind('op.morphDepth', { k }), { label: 'DEPTH', lw: 40, min: -100, max: 100, def: 100, fmt: K.signed }));
        K.pick('op' + k + '.maxis', c1.x, c1.y, c1.w, 18, Object.assign(C.bind('op.morphAxis', { k }), { opts: AXES.map((n, a) => n + ' ' + axisNameOf(op, a)), def: 2, short: v => AXES[v] }));
        row++;
      }
      break; }
    case 'PD': K.slider('op' + k + '.pos', x, g(row).y, w, 18, opBind(k, 'pos', { label: 'DCW', lw: 34, vw: 28, def: 64, col: tc, tip: 'Distortion amount' })); row++; ratio(); pmod(); uni(); panVel(); break;
    case 'PLUCK': F('pos', g(row, 0), 'pos', { label: 'BRIGHT', def: 80, tip: 'Brightness' }); F('damp', g(row, 1), 'damp'); row++; ratio(); pmod(); panVel(); break;
    case 'SAMPLE':
      Pk('rr', g(row), 'rrMode', { opts: M.RRMODES || ['ONE SAMPLE'] }); row++;
      if ((op.slices || []).length) K.pick('op' + k + '.slice', g(row, 0).x, g(row, 0).y, g(row, 0).w, 18, Object.assign(C.bind('op.slice', { k }), { label: undefined, opts: V.sliceOpts(op), set: i => C.exec('op.slice', { k, value: i }), cols: 2 }));
      else F('start', g(row, 0), 'start');
      F('pmod', g(row, 1), 'pmod', { label: 'P MOD' }); row++;
      F('coarse', g(row, 0), 'coarse'); F('fine', g(row, 1), 'fine'); row++;
      { const c = g(row, 0), q = c.w / 2 - 1; T('kt', { x: c.x, y: c.y, w: q }, 'keytrack'); T('rev', { x: c.x + q + 2, y: c.y, w: q }, 'rev', 'REV'); } // (five rows: the card holds no more)
      F('root', g(row, 1), 'root', { get: () => V.sampleRoot(op) }); row++;
      panVel(); break;
    case 'VOICE':
      // (six rows, as the card holds: the ENGINE and the BREATH share one, COARSE and FINE the singers' tuning)
      K.pick('op' + k + '.eng', g(row, 0).x, g(row, 0).y, g(row, 0).w, 18, Object.assign(C.bind('voice.engine'), { label: 'ENG', lw: 28 })); F('breath', g(row, 1), 'breath'); row++;
      Pk('vt', g(row), 'voiceType', { opts: D.VOICE_TYPES, cols: 2 }); row++;
      F('choir', g(row, 0), 'choir'); Pk('harm', g(row, 1), 'harmony', { label: undefined, opts: D.HARMONY }); row++;
      F('vowel', g(row, 0), 'vowel'); F('cons', g(row, 1), 'cons'); row++;
      F('coarse', g(row, 0), 'singCoarse'); F('fine', g(row, 1), 'singFine'); row++;
      panVel(); break;
    case 'DRUM':
      F('pos', g(row, 0), 'pos', { label: 'TONE', def: 64, tip: 'Tone' }); F('snap', g(row, 1), 'snap'); row++;
      F('tune', g(row), 'fine', { label: 'TUNE', tip: 'Tuning' }); row++;
      panVel(); break;
  }
  return row;
}
// ADDITIVE's sixteen partials as bars: drag across them to draw (section 31); one undo step a drag
V.partialsBox = (op, k, x, y, w, h, tc) => partialsBox(op, k, x, y, w, h, tc);
function partialsBox(op, k, x, y, w, h, tc) {
  const ps = Array.isArray(op.partials) ? op.partials : [100], n = 16, bw = (w - 4) / n, id = 'op' + k + '.parts';
  G.well(x, y, w, h);
  for (let i = 0; i < n; ++i) { const v = ps[i] || 0, bh = Math.round((h - 4) * v / 100); if (bh > 0) G.fill(Math.round(x + 2 + i * bw), y + h - 2 - bh, Math.max(1, Math.round(bw) - 1), bh, tc); }
  const at = (mx, my) => ({ h: clamp(Math.floor((mx - x - 2) / bw), 0, n - 1), value: clamp(Math.round((y + h - 2 - my) / (h - 4) * 100), 0, 100) });
  const draw = (mx, my) => C.exec('op.partial', Object.assign({ k }, at(mx, my)), { merge: 'parts:' + (K.drag ? K.drag.t0 : 0) });
  K.region(x, y, w, h, { id, cmd: 'op.partial', cursor: 'pencil', tip: C.tipOf('op.partial', { k, h: 0 }), down: draw, move: draw });
}
// an OSC's waves for a menu, by family (section 31): each the song's number, its tip
V.waveItems = (k, op) => (M.WAVE_FAMILIES || []).reduce((a, f) => a.concat([{ sep: true, label: f.name }], f.waves.map(w => ({ cmd: 'op.value', args: { k, key: 'wave', value: w },
  label: M.WAVES[w], tip: D.WAVE_TIP[w] || M.WAVES[w], icon: null, on: (op.wave | 0) === w }))), []);
function sampleCats(k, op) {
  const groups = D.sampleGroups();
  return D.sampleCats().map(cat => ({ label: cat, icon: 'folder', hint: String(groups.filter(g => g.cat === cat).length), tip: 'Instruments in ' + cat, act: () => {
    const list = groups.filter(g => g.cat === cat), items = list.map(g => ({ cmd: 'op.sample', args: { k, group: g.group }, hint: g.zones > 1 ? g.zones + 'Z' : '' }));
    if (!items.length) items.push({ label: 'NONE HERE', disabled: true });
    const opts = items.map(it => it.cmd ? Object.assign(C.itemOpts(it.cmd, it.args), it) : it);
    K.openMenu('op.smpl', K.mouse.x - 60, K.mouse.y, 190, opts, list.findIndex(g => g.group === D.sampleLabel(op)), i => { if (items[i] && items[i].cmd) C.exec(items[i].cmd, items[i].args); }, null, 'op.sample');
  } })).concat([{ sep: true }, { cmd: 'go.sample', label: 'THE LIBRARY…', icon: 'pSample', tip: 'Open the SAMPLE page' }]);
}
// an envelope: its shape in pixels, and its four times (where: 'op' an operator's, k which; 'menv' the mod envelope).
// Its corners are handles: drag the peak for the attack, the decay's corner for the decay (across) and the sustain (up and
// down), the sustain's end for the sustain, the last point for the release. A drag moves by whole logical pixels against
// the scale it began on (so the handle stays under the pointer), through the A/D/S/R fields' own command (env.value),
// and is one undo step.
const ENV_HANDLES = [['a'], ['d', 's'], ['s'], ['r']]; // what each handle (pts 1..4) moves: across, then up and down
function envBox(e, id, x, y, w, h, col, where = 'op', k = 0) {
  const gh = Math.max(14, Math.min(where === 'op' ? 30 : 60, h - 46)); // (an operator's: short, a strip of a picture)
  G.well(x, y, w, gh, 'well');
  const gid = id + '.g', dragging = K.isDrag(gid) && K.drag.env;
  const tot = dragging ? K.drag.env.tot : e.a + e.d + e.r + 300, sx = v => Math.round(x + 2 + v / tot * (w - 5)), top = y + 3, bot = y + gh - 3, sy = Math.round(bot - (bot - top) * e.s / 100);
  const pts = [[x + 2, bot], [sx(e.a), top], [sx(e.a + e.d), sy], [sx(e.a + e.d + 300), sy], [sx(e.a + e.d + 300 + e.r), bot]];
  for (let q = 1; q < 4; ++q) G.fill(x + Math.round(q * w / 4), y + 1, 1, gh - 2, 'wellLine');
  G.alpha(0.45); G.fillPoly(pts, col); G.alpha(1);
  G.poly(pts, 'wellHi', 1);
  const near = (mx, my) => { let b = 0, bd = 1e9; for (let i = 1; i < 5; ++i) { const dd = Math.abs(pts[i][0] - mx) + Math.abs(pts[i][1] - my) * 0.5; if (dd < bd) { bd = dd; b = i; } } return b; };
  const live = dragging ? K.drag.env.i : K.over(x, y, w, gh) ? near(K.mouse.x, K.mouse.y) : 0;
  for (let i = 1; i < 5; ++i) { const p = pts[i], s = i === live ? 5 : 3; if (i < 4 || i === live) G.fill(p[0] - (s >> 1), p[1] - (s >> 1), s, s, i === live ? 'ink' : 'wellHi'); }
  const set = (key, v) => { const [, lo, hi] = ENVF[key]; C.exec('env.value', { where, k, key, value: clamp(Math.round(v), lo, hi) }); }; // (no change, no op)
  K.region(x, y, w, gh, { id: gid, cmd: 'env.value', cursor: 'hand', tip: 'Drag the corners to set attack, decay, sustain and release',
    down: (mx, my) => { const d = K.drag; d.env = { i: near(mx, my), tot, a: e.a, d: e.d, s: e.s, r: e.r }; },
    move: (mx, my) => {
      const d = K.drag, v = d.env; if (!v) return;
      const dx = Math.round(mx - d.x0), dy = Math.round(my - d.y0), ms = dx * v.tot / (w - 5), pct = -dy / Math.max(1, bot - top) * 100;
      for (const key of ENV_HANDLES[v.i - 1]) set(key, key === 's' ? v.s + pct : v[key] + ms);
    } });
  const cs = K.cols(x, w, ['1fr', '1fr'], 6);
  K.field(id + '.a', cs[0][0], y + gh + 4, cs[0][1], 18, envBind(where, k, 'a'));
  K.field(id + '.d', cs[1][0], y + gh + 4, cs[1][1], 18, envBind(where, k, 'd'));
  K.field(id + '.s', cs[0][0], y + gh + 26, cs[0][1], 18, envBind(where, k, 's'));
  K.field(id + '.r', cs[1][0], y + gh + 26, cs[1][1], 18, envBind(where, k, 'r'));
}
V.envBox = envBox;

// ======================================================================= the voice
function voice(tr, pt, x, y, w, h, drum) {
  const r = K.panel(x, y, w, h, 'VOICE · GLIDE · FILTER · DAC', { col: 'g3', icon: 'pSound', right: 190 });
  if (!drum) { // the track's tuning (2b.4), in the panel's title bar: SONG, a built-in, or a Scala file
    const tt = tr.tuning, song = (M.song.tuning || {}).name || (M.mts ? 'MTS-ESP' : 'EQUAL');
    K.pick('v.tuning', x + w - 190, y + 2, 150, 15, Object.assign(C.bind('track.tuning', {}, { label: 'TUNING', lw: 48 }), { opts: V.tuningOpts(tt, { label: 'SONG: ' + song, tip: 'The song\'s tuning (on CHORDS)' }), menuW: 160, short: v => v === 0 ? 'SONG' : undefined }));
    K.button('v.scl', x + w - 36, y + 2, 30, 15, { cmd: 'tuning.import', args: { where: 'track' }, label: 'SCL', icon: null, font: 'small' });
  }
  const g = K.grid(r.x, r.y, r.w, r.h, 6, 3, 10);
  const Fd = (id, cc, key, extra) => K.field('v.' + id, cc.x, cc.y, cc.w, 18, pBind(key, Object.assign({ lw: 50 }, extra)));
  const Pk = (id, cc, key, extra) => K.pick('v.' + id, cc.x, cc.y, cc.w, 18, pBind(key, Object.assign({ lw: 50 }, extra)));
  const S = (id, cc, key, extra) => K.slider('v.' + id, cc.x, cc.y, cc.w, 18, pBind(key, extra));
  Fd('glide', g(0, 0), 'glide', { step: 5 });
  Pk('gmode', g(0, 1), 'glideMode', { opts: D.GLIDE_MODES.map((s, i) => ({ label: s, icon: i === 2 ? 'slide' : 'smooth' })) });
  Fd('accent', g(0, 2), 'accent');
  const FT = { OFF: 'No filter', 'LOW 12': 'A gentle low-pass, 12 dB', 'LOW 24': 'A steep low-pass, 24 dB', BAND: 'Band-pass', HIGH: 'High-pass', NOTCH: 'Notch', 'ACID 24': 'A 24 dB ladder low-pass, 303 style' };
  Pk('filter', g(1, 0), 'filter', { opts: D.FILTERS.map(n => ({ label: n, tip: FT[n] || n })), short: v => D.FILTERS[v].replace(/ /g, '') });
  S('cut', g(1, 1), 'cut', { lw: 34, vw: 28, col: 'amber' });
  S('res', g(1, 2), 'res', { lw: 34, vw: 28, col: 'amber' });
  Fd('fenv', g(2, 0), 'fenv'); Fd('drive', g(2, 1), 'drive'); Fd('key', g(2, 2), 'keytrack');
  S('level', g(3, 0), 'level', { lw: 42, vw: 28 }); Fd('width', g(3, 1), 'width'); Pk('panmode', g(3, 2), 'panMode', { opts: M.PANMODES || ['CENTRE'], short: v => (M.PANMODES || ['CENTRE'])[v].slice(0, 4) });
  Fd('bits', g(4, 0), 'bits'); Pk('rate', g(4, 1), 'rate', { opts: D.DAC_RATES });
  if (drum) Fd('choke', g(4, 2), 'choke'); else Fd('age', g(4, 2), 'age');
  Fd('slop', g(5, 0), 'slop');
  Pk('law', g(5, 1), 'law', { opts: D.DAC_LAWS.map(n => ({ label: n, tip: n === 'LINEAR' ? 'Even steps' : 'Fine steps near silence, coarse ones when loud' })), short: v => D.DAC_LAWS[v].slice(0, 4), dim: (pt.bits || 16) >= 16 });
  { const song = ((M.song.machine || {}).dac) || 'PERIOD';
    K.pick('v.dac', g(5, 2).x, g(5, 2).y, g(5, 2).w, 18, Object.assign(C.bind('track.dac'), { lw: 50, opts: [{ label: 'SONG: ' + song, tip: 'The song\'s converter (on MIX, the master\'s CHIPS)' }].concat(D.DAC_MODES.map(n => ({ label: n, tip: D.DAC_TIP[n] }))), short: v => v === 0 ? 'SONG' : D.DAC_MODES[v - 1] })); }
}
V.soundLo = { OPF, ENVF, PF, OPN }; // (LO-RES's SOUND lists the same fields)
})();
