// STELLATE 88: the VOICE operator's choir director (spec 21), no page of its own: SOUND draws a VOICE operator's card,
// expanded, with V.voicePanel. The commands of the choir (its singers, each with its tract, and how they sing together:
// PURE, SCATTER, SPREAD, BLEND, STAGE, BREATH SYNC, SHAPE), of the singer (the glottis, the tract, the pitch, the
// vibrato) and of the vowel square (Story's two shapes of the tract as a plane: a point to sing toward, and a path to
// move along, aimed as the cube's automorph is). The words are NOTES's (spec 21.x).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = Host.clamp;
const rnd = (r, n) => Math.floor(r() * n);
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const pt = c => O.get(c.s, PP(c));
const vop = c => { const p = pt(c); return p ? p.ops.findIndex(o => o.type === 'VOICE') : -1; };
const vo = c => { const p = pt(c), k = vop(c); return k >= 0 ? p.ops[k] : null; };
const opPath = c => PP(c).concat('ops', Math.max(0, vop(c)));
const opV = (key, extra) => Object.assign({ path: c => opPath(c).concat(key) }, extra);
const sp = (key, extra) => Object.assign({ path: c => PP(c).concat('speech', key) }, extra);
const hasV = c => vop(c) >= 0;
// a command that needs a singer: an operator made a VOICE first (the first empty one), as SOUND does it
// (then, on the big screen, its card expanded: the controls are there)
const needsV = c => { const p = pt(c); if (!p) return null; if (hasV(c)) return V.voiceWideOp && V.voiceWideOp(p) < 0 ? ['voice.wide', { k: vop(c) }] : null; const k = p.ops.findIndex(o => (o.type || 'OFF') === 'OFF'); return ['op.kind', { k: k >= 0 ? k : 0, type: 'VOICE' }]; };
const ENGINES = ['KLATT', 'TUBE', 'FOF', 'CUBE'], ENG_SHORT = ['K', 'T', 'F', 'C'], GLOTTIS = ['LF', 'WAVE'];
const typeLen = o => M.VOICE_LEN[o && o.voiceType != null ? o.voiceType : 1];
const cm = v => (+v).toFixed(1), hz = v => (+v).toFixed(1) + 'Hz', dec2 = v => (+v).toFixed(2);
// the singer's and the choir's numbers: id, key, label, short, tip, fmt, step
const NUMS = [
  ['voice.len', 'len', 'TRACT LENGTH', 'LENGTH', 'How long the throat is, in cm. Shorter sounds higher and younger', cm, 0.1],
  ['voice.rd', 'rd', 'RD', 'RD', 'The glottis, pressed at 0.3 to breathy at 2.7', dec2, 0.05],
  ['voice.effort', 'effort', 'EFFORT', 'EFFORT', 'How hard they sing. Loud rings and soft is dark (velocity moves it)'],
  ['voice.ring', 'singRing', 'RING', 'RING', 'The bright ring of a trained voice'],
  ['voice.open', 'open', 'OPEN', 'OPEN', 'How wide the jaw opens', K.signed],
  ['voice.tongue', 'tongue', 'TONGUE', 'TONGUE', 'The tongue forward or back', K.signed],
  ['voice.nasal', 'nasal', 'NASAL', 'NASAL', 'How much of the voice goes through the nose'],
  ['voice.growl', 'growl', 'GROWL', 'GROWL', 'A rough growl an octave down'],
  ['voice.fry', 'fry', 'FRY', 'FRY', 'The slow creak of the lowest notes'],
  ['voice.coarse', 'singCoarse', 'COARSE', 'COARSE', 'Transposes the singers, in semitones', K.signed],
  ['voice.fine', 'singFine', 'FINE', 'FINE', 'Tunes the singers, in cents', K.signed],
  ['voice.vibRate', 'vibRate', 'VIB RATE', 'V RATE', 'How fast the vibrato swings', hz, 0.1],
  ['voice.vibDelay', 'vibDelay', 'VIB DELAY', 'V DELAY', 'How long a note holds still before the vibrato comes in', K.ms, 10],
  ['voice.vibReg', 'vibReg', 'VIB EVEN', 'V EVEN', 'How steady the vibrato is. Lower and it wanders as a person does'],
  ['voice.scoop', 'scoop', 'SCOOP', 'SCOOP', 'Each note starts a little below and rises into place'],
  ['voice.overshoot', 'overshoot', 'OVERSHOOT', 'OVERSHOOT', 'How far the pitch passes a new note before it settles'],
  ['voice.legato', 'legato', 'LEGATO', 'LEGATO', 'How slowly the pitch moves from note to note'],
  ['voice.diction', 'diction', 'DICTION', 'DICTION', 'How crisp the consonants are'],
  ['voice.whistle', 'whistle', 'WHISTLE', 'WHISTLE', 'Overtone singing. A whistle on one harmonic over the note'],
  ['voice.wharm', 'wharm', 'HARMONIC', 'HARM', 'Which harmonic the whistle sings'],
  ['voice.shape', 'shape', 'SHAPE', 'SHAPE', 'Effort, jaw and vibrato in one gesture. Draw it as a lane'],
  ['voice.pull', 'vsq', 'PULL', 'PULL', 'How far every vowel goes to the point in the square'],
  ['voice.just', 'just', 'PURE', 'PURE', 'Tunes the chord pure against its root so it stops beating'],
  ['voice.scatter', 'scatter', 'SCATTER', 'SCATTER', 'How far apart the singers come in'],
  ['voice.spread', 'spread', 'SPREAD', 'SPREAD', 'How far off each singer starts before finding the note'],
  ['voice.blend', 'blend', 'BLEND', 'BLEND', 'How alike the singers sound. At 100 they are one voice'],
  ['voice.stage', 'stage', 'STAGE', 'STAGE', 'How wide the singers stand, left to right'],
  ['voice.inhale', 'inhale', 'BREATH SYNC', 'BREATHE', 'The singers breathe in together before each phrase'],
  ['voice.wavePos', 'posZ', 'WAVE POS', 'POS', 'Where in the wavetable the glottis reads'],
];
const numDef = ([id, key, label, short, tip, fmt, step]) => ({ id, args: { value: 'num' }, label, short, noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip,
  value: opV(key, Object.assign({ fmt: fmt || (v => String(Math.round(v))), step: step || 1 }, key === 'len' ? { show: v => v || typeLen(V.patch().ops.find(q => q.type === 'VOICE')), map: v => clamp(+v, 13, 19) } : key === 'singCoarse' ? { min: -48, max: 48, map: v => clamp(Math.round(+v), -48, 48) } : key === 'singFine' ? { min: -50, max: 50, map: v => clamp(+v, -50, 50) } : {})),
  gen: (c, r) => { const n = O.get(c.s, ['tracks', c.t]) && C.range(id, {}), st = step || 1; return { value: n ? +(Math.round((n.min + rnd(r, 1000) / 1000 * (n.max - n.min)) / st) * st).toFixed(2) : 0 }; } });
// the vowel square's path: the operator's morph, as the cube's automorph keeps it (points 0..127 a side)
const morphPath = c => opPath(c).concat('morph');
// (a path is points: an operator's old morph of frames, from when it was a TABLE, is not one)
const isPath = m => !!(m && m.stages && m.stages.every(st => st.x != null || st.y != null));
const morphOf = c => { const o = vo(c); return o && isPath(o.morph) && o.morph.stages.length ? o.morph : null; };
const SQ = { aim: false };
// a path's commands need a path: a point of it first (a voice first)
const needsPath = c => needsV(c) || (hasV(c) && !morphOf(c) ? ['voice.aimPoint', { x: 30, y: 100 }] : null);
const legArgs = (c, r) => { const m = morphOf(c); return m && m.stages.length ? { k: rnd(r, m.stages.length) } : null; };
C.need('voice.op', hasV, 'a VOICE operator in the sound');
C.defs('sound', [ // (SOUND's: a VOICE operator's card)
  { id: 'voice.wide', args: { k: 'int' }, label: (c, a) => U.voiceWide === (a.k | 0) && U.voiceWideT === U.track ? 'NARROW' : 'EXPAND', icon: 'oVOICE', when: (c, a) => !!pt(c) && !!pt(c).ops[a.k | 0] && pt(c).ops[a.k | 0].type === 'VOICE', on: (c, a) => U.voiceWide === (a.k | 0) && U.voiceWideT === U.track,
    tip: (c, a) => U.voiceWide === (a.k | 0) && U.voiceWideT === U.track ? 'Back to four operators side by side' : 'The choir across the whole width: singers, throats and vowels', gen: (c, r) => ({ k: rnd(r, 4) }),
    run: (c, a) => { SQ.aim = false; U.voiceWide = U.voiceWide === (a.k | 0) && U.voiceWideT === U.track ? -1 : a.k | 0; U.voiceWideT = U.track; U.op = a.k | 0; if (U.page !== 'sound') V.go('sound'); } },
  { id: 'voice.singers', args: {}, label: 'SINGERS', short: 'SINGERS', noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip: 'One to four singers in each voice', value: opV('choir', { min: 1, max: 4 }), gen: (c, r) => ({ value: 1 + rnd(r, 4) }) },
  { id: 'voice.harmony', args: {}, label: 'SING', short: 'SING', noIcon: 'a choice', requires: ['voice.op'], needs: needsV, tip: 'What the choir sings: unison, octaves, fifths, a triad or spread', value: opV('harmony', { choices: () => D.HARMONY }), gen: (c, r) => ({ value: rnd(r, 5) }) },
  { id: 'voice.type', args: {}, label: 'VOICE', short: 'VOICE', noIcon: 'a choice', requires: ['voice.op'], needs: needsV, tip: 'Who sings: bass to soprano, robot, whisper, or a character with its own range', value: opV('voiceType', { choices: () => D.VOICE_TYPES, also: c => (vo(c) || {}).len ? [O.set(opPath(c).concat('len'), 0)] : [] }), gen: (c, r) => ({ value: rnd(r, D.VOICE_TYPES.length) }) },
  { id: 'voice.engine', args: {}, label: 'ENGINE', short: 'ENGINE', noIcon: 'a choice', requires: ['voice.op'], needs: needsV, tip: 'How singers are made: KLATT chip, TUBE throat, FOF glass, CUBE real sung vowels', value: opV('engine', { choices: () => ENGINES, also: c => (vo(c) || {}).seng && (vo(c).seng || []).some(x => x >= 0) ? [O.set(opPath(c).concat('seng'), [])] : [] }), gen: (c, r) => ({ value: rnd(r, 4) }) },
  { id: 'voice.singerEngine', args: { s: 'int', value: 'int' }, label: (c, a) => 'SINGER ' + ((a.s | 0) + 1) + ' ENGINE', noIcon: 'a choice', when: (c, a) => hasV(c) && (a.s | 0) >= 0 && (a.s | 0) < 4, needs: needsV, tip: (c, a) => 'How singer ' + ((a.s | 0) + 1) + ' is made, apart from the rest',
    gen: (c, r) => ({ s: rnd(r, 4), value: rnd(r, 4) }), get: (c, a) => { const o = vo(c) || {}; const e = (o.seng || [])[a.s | 0]; return e != null && e >= 0 ? e : (o.engine | 0); },
    run: (c, a) => { const o = vo(c); const s = [-1, -1, -1, -1].map((x, i) => (o.seng || [])[i] != null ? o.seng[i] : -1); const v = clamp(a.value | 0, 0, 3); s[a.s | 0] = v === (o.engine | 0) ? -1 : v; return O.equal(s, o.seng || [-1, -1, -1, -1]) ? [] : [O.set(opPath(c).concat('seng'), s)]; } },
  { id: 'voice.glottis', args: {}, label: 'GLOTTIS', short: 'GLOTTIS', noIcon: 'a choice', requires: ['voice.op'], needs: needsV, tip: 'The voice itself. LF a real glottis, WAVE a wavetable from the ROM', value: opV('glottis', { choices: () => GLOTTIS }), gen: (c, r) => ({ value: rnd(r, 2) }) },
  { id: 'voice.wave', args: { value: 'int' }, label: 'GLOTTIS WAVE', short: 'WAVE', noIcon: 'a choice', when: c => hasV(c) && (vo(c).glottis | 0) === 1, needs: c => needsV(c) || (hasV(c) && (vo(c).glottis | 0) !== 1 ? ['voice.glottis', { value: 1 }] : null), tip: 'The wavetable the glottis plays',
    gen: (c, r) => ({ value: rnd(r, D.tableSets(M.song).length) }), get: c => Math.max(0, D.tableSets(M.song).findIndex(s => s.name === (vo(c) || {}).table)),
    run: (c, a) => { const s = D.tableSets(M.song)[a.value | 0]; return s && vo(c).table !== s.name ? [O.set(opPath(c).concat('table'), s.name)] : []; } },
  { id: 'voice.vowel', args: {}, label: 'VOWEL', short: 'VOWEL', noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip: 'Moves every vowel along the line from EE to OO', value: opV('vowel', { fmt: K.signed }), gen: (c, r) => ({ value: rnd(r, 201) - 100 }) },
  { id: 'voice.cons', args: {}, label: 'CONSONANTS', short: 'CONSON', noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip: 'How loud the consonants are', value: opV('cons'), gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'voice.breath', args: {}, label: 'BREATH', short: 'BREATH', noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip: 'How much breath is in the voice', value: opV('breath', { def: 10 }), gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'voice.rate', args: {}, label: 'SPEED', short: 'SPEED', noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip: 'How fast the words go by', value: sp('rate', { min: 25, max: 300, fmt: K.pct }), gen: (c, r) => ({ value: 25 + rnd(r, 276) }) },
  { id: 'voice.vib', args: {}, label: 'VIB DEPTH', short: 'V DEPTH', noIcon: 'a number', requires: ['voice.op'], needs: needsV, tip: 'How wide the vibrato swings', value: sp('vib'), gen: (c, r) => ({ value: rnd(r, 101) }) },
  ...NUMS.map(numDef).map(d => d.id === 'voice.wavePos' ? Object.assign(d, { when: c => hasV(c) && (vo(c).glottis | 0) === 1, needs: c => needsV(c) || (hasV(c) && (vo(c).glottis | 0) !== 1 ? ['voice.glottis', { value: 1 }] : null) }) : d),
  // the vowel square
  { id: 'voice.square', args: { x: 'int', y: 'int' }, label: 'THE VOWEL SQUARE', noIcon: 'a drag', when: (c, a) => hasV(c) && a.x >= 0 && a.x <= 127 && a.y >= 0 && a.y <= 127, needs: needsV, tip: 'Click or drag to the vowel to sing toward',
    gen: (c, r) => ({ x: rnd(r, 128), y: rnd(r, 128) }),
    run: (c, a) => { const o = vo(c), P = opPath(c), x = Math.round(a.x), y = Math.round(a.y); const ops = []; if (o.pos !== x) ops.push(O.set(P.concat('pos'), x)); if ((o.posY || 0) !== y) ops.push(O.set(P.concat('posY'), y)); if (!o.vsq) ops.push(O.set(P.concat('vsq'), 100)); return ops; } },
  { id: 'voice.throat', args: {}, label: 'THE THROAT', noIcon: 'its name', on: () => !!U.voiceThroat, requires: ['voice.op'], needs: needsV, tip: 'The throat as it sings, or the vowel square', gen: () => ({}),
    run: () => { U.voiceThroat = U.voiceThroat ? 0 : 1; } },
  { id: 'voice.aim', args: {}, label: 'AIM', icon: 'bullseye', on: () => SQ.aim, requires: ['voice.op'], needs: needsV, tip: () => SQ.aim ? 'Click in the square to add points, here again when done' : 'Aim a path. Each click in the square adds a point to sing through', gen: () => ({}),
    run: () => { SQ.aim = !SQ.aim; if (!SQ.aim) Host.say('The path: done aiming'); } },
  { id: 'voice.aimPoint', args: { x: 'int', y: 'int' }, label: 'A POINT OF THE PATH', icon: 'bullseye', when: (c, a) => hasV(c) && a.x >= 0 && a.x <= 127 && a.y >= 0 && a.y <= 127, needs: needsV, tip: 'Add a point to the path the vowel moves along', gen: (c, r) => ({ x: rnd(r, 128), y: rnd(r, 128) }),
    run: (c, a) => { const o = vo(c), m = isPath(o.morph) ? O.clone(o.morph) : { on: 1, from: { x: o.pos || 0, y: o.posY || 0, z: 0 }, stages: [], loop: 0 };
      if (!m.stages.length) m.from = { x: o.pos || 0, y: o.posY || 0, z: 0 }; if (m.stages.length >= 8) return [];
      m.stages.push({ x: Math.round(a.x), y: Math.round(a.y), z: 0, time: 400, sync: 0 }); m.on = 1;
      const ops = [O.set(morphPath(c), m)]; if (!o.vsq) ops.push(O.set(opPath(c).concat('vsq'), 100)); return ops; } },
  { id: 'voice.pathOn', args: {}, label: 'PATH ON', icon: 'power', when: c => !!morphOf(c), needs: needsPath, on: c => !!(morphOf(c) || {}).on, tip: 'The path on or off. It starts again at each note', gen: () => ({}), run: c => [O.set(morphPath(c).concat('on'), morphOf(c).on ? 0 : 1)] },
  { id: 'voice.pathLoop', args: { value: 'int' }, label: 'AT THE END', noIcon: 'a choice', when: c => !!morphOf(c), needs: needsPath, tip: 'At the end of the path stop, start again, or go back and forth', gen: (c, r) => ({ value: rnd(r, 3) }), get: c => (morphOf(c) || {}).loop | 0, run: (c, a) => [O.set(morphPath(c).concat('loop'), clamp(a.value | 0, 0, 2))] },
  { id: 'voice.leg', args: { k: 'int', steps: 'int' }, label: 'DRAG A LEG', noIcon: 'a drag', when: (c, a) => !!morphOf(c) && !!morphOf(c).stages[a.k], needs: needsPath, tip: 'Drag across to make this leg of the path longer or shorter', gen: (c, r) => { const x = legArgs(c, r); return x ? Object.assign(x, { steps: rnd(r, 7) - 3 }) : null; },
    run: (c, a) => { const st = morphOf(c).stages[a.k]; return [O.set(morphPath(c).concat('stages', a.k, 'time'), clamp(Math.round(((st.time || 400) * Math.pow(1.06, a.steps)) / 10) * 10, 10, 20000))]; } },
  { id: 'voice.pathClear', args: {}, label: 'CLEAR THE PATH', icon: 'init', when: c => !!morphOf(c) && morphOf(c).stages.length > 0, tip: 'Remove every point of the path', gen: () => ({}), run: c => { SQ.aim = false; return [O.set(morphPath(c).concat('stages'), []), O.set(morphPath(c).concat('on'), 0)]; } },
]);

// ======================================================================= THE THROAT (14.4): the tract as it sings
// In the spirit of Pink Trombone: the singer's tract drawn from the side, the glottis at the bottom, the throat going up
// and turning forward through the mouth to the lips; the roof and the back of the throat fixed, the tongue and the floor
// moving with the area the engine sings now (the status's speechNow.area, 44 points glottis to lips, in cm2; Speech.cpp
// areaOf), the nose open as far as the velum lets it, the glottis lit while it voices. At rest (nothing sung yet): the
// neutral tube, Story's OMEGA (src/stellate88/TractData.h).
const OMEGA = [0.79788, 0.82823, 0.85751, 0.93034, 1.05119, 1.15867, 1.29304, 1.41672, 1.525, 1.6063, 1.66138, 1.70022, 1.71218, 1.72279, 1.72763, 1.73566,
  1.73952, 1.75973, 1.78335, 1.79231, 1.79154, 1.7865, 1.77938, 1.76717, 1.75078, 1.73043, 1.71478, 1.71479, 1.7101, 1.72227, 1.73385, 1.72571,
  1.72694, 1.72306, 1.71315, 1.72378, 1.74626, 1.76185, 1.7421, 1.72065, 1.69964, 1.67293, 1.63256, 1.57894];
V.TRACT_REST = OMEGA.map(o => Math.PI / 4 * o * o);
V.tractNow = () => { const a = (M.speechNow || {}).area; return Array.isArray(a) && a.length === 44 && a.some(v => v > 0) ? a : V.TRACT_REST; };
// the centre line: up the throat (the first 16 points), round the bend (to 26), forward through the mouth to the lips;
// x, y in units of the drawing's scale, and the normal pointing to the roof / the back wall. (Drawn shorter and wider
// than a throat is, as Pink Trombone draws it: a 17.5 cm tube 2 cm across would be a line)
V.tractLine = () => {
  const out = [], RB = 3;
  for (let j = 0; j < 44; ++j) {
    let x, y, nx, ny;
    if (j <= 16) { x = 0; y = (16 - j) * 10 / 16; nx = -1; ny = 0; }
    else if (j <= 26) { const th = (j - 16) / 10 * Math.PI / 2; x = RB - RB * Math.cos(th); y = -RB * Math.sin(th); nx = -Math.cos(th); ny = -Math.sin(th); }
    else { x = RB + (j - 26) * 8 / 17; y = -RB; nx = 0; ny = -1; }
    out.push({ x, y, nx, ny });
  }
  return out;
};
const VELUM_AT = 24; // the nose leaves the tract at the velum, at the back of the mouth
V.tractView = (id, x, y, w, h, o = {}) => {
  G.well(x, y, w, h, 'well');
  const area = V.tractNow(), line = V.tractLine(), sp = M.speechNow || {};
  // the roof and back wall stand R units from the centre line; the line runs 11 units across (glottis to lips) and 13
  // down; the whole fitted and centred, room left under it for the phoneme
  const R = 2.4, bw = 11 + R + 0.8, bh = 13 + R + 0.6;
  const u = Math.min((w - 12) / bw, (h - 22) / bh), ox = x + (w - bw * u) / 2 + R * u, oy = y + 6 + (3 + R) * u;
  const P = (q, off) => [ox + (q.x + q.nx * off) * u, oy + (q.y + q.ny * off) * u];
  const d = a => Math.min(2 * R - 0.2, Math.max(0, 1.1 * Math.sqrt(Math.max(0, a)))); // the opening (units) from the area (cm2)
  // the air in the tract: between the fixed wall (+R) and the moving one (+R - opening)
  const wall = line.map(q => P(q, R)), floor = line.map((q, j) => P(q, R - d(area[j])));
  G.fillPoly(wall.concat(floor.slice().reverse()), 'wellLine2');
  // the nose: up from the velum, open as far as the velum is (0 to 2 cm2), to the nostrils
  const vel = Math.max(0, Math.min(1, (+sp.velum || 0) / 1.2)), v0 = P(line[VELUM_AT], R);
  const nose = [[v0[0], v0[1]], [v0[0] + 0.8 * u, v0[1] - 1.2 * u], [ox + 9.5 * u, v0[1] - 1.2 * u], [ox + 10.6 * u, v0[1] - 0.4 * u]];
  G.poly(nose, vel > 0.05 ? 'amberDk' : 'wellText', Math.max(1, Math.round(1 + vel * 3 * u / 4)));
  // the walls: the roof and back fixed, the tongue and floor the singer's
  G.poly(wall, 'wellText', 1);
  G.poly(floor, 'amber', Math.max(1, Math.round(u / 3)));
  // the lips: closing as the last points close
  const lipA = Math.min(area[42], area[43]), lp = P(line[43], R), lf = P(line[43], R - d(lipA));
  G.fill(lp[0] - 1, lp[1] - 2, Math.max(2, u / 2), 3, 'rec'); G.fill(lf[0] - 1, lf[1] - 1, Math.max(2, u / 2), 3, 'rec');
  // the glottis: lit while it voices
  const g = P(line[0], R / 2), on = (+sp.voice || 0) > 0.05 && V.playing();
  G.disc(g[0], g[1] + u / 2, Math.max(2, u / 2), on ? 'amber' : 'g8');
  if (o.label !== false) K.label(id + '.k', x + 6, y + h - 8, w - 12, sp.k ? sp.k + (sp.word ? '  ' + String(sp.word).toUpperCase() : '') : 'AT REST', 'wellText', 'small');
  K.region(x, y, w, h, { id, cursor: 'arrow', tip: 'The throat as it sings: the tongue and the lips, the nose open or shut' });
};

// ======================================================================= the vowel square (Story's (q1, q2) plane)
// the plane's corners and the vowels' places in it, from src/stellate88/TractData.h (tools/tract_fit.cpp)
const QL = [-6.5051, 7.1733], QY = [-5.9836, 6.7324];
const VOWELS = [['IY', -4.2253, -0.0362], ['IH', -2.2934, -0.4244], ['E', -1.8459, -0.4017], ['EH', -0.2698, -0.5433], ['AE', 1.631, -0.3602], ['AA', 4.8936, -0.47],
  ['AO', 3.2914, -3.8643], ['OW', 2.217, 3.6628], ['UH', 0.3503, 3.5584], ['UW', -1.1378, 4.613], ['AH', 2.512, 1.4058], ['ER', 0.1465, -2.9216], ['AX', 0.1047, 1.6667]];
V.VOWEL_SQUARE = VOWELS.map(([k, a, b]) => ({ k, x: (a - QL[0]) / (QL[1] - QL[0]) * 127, y: (b - QY[0]) / (QY[1] - QY[0]) * 127 }));
// the square drawn in (x, y, s): its grid, the vowels, the point, the path; clicks set the point (or, aiming, add to the path)
V.vowelSquare = (id, x, y, s, o = {}) => {
  const op = V.patch().ops.find(q => q.type === 'VOICE'); if (!op) return;
  const px = v => x + 4 + v / 127 * (s - 8), py = v => y + s - 4 - v / 127 * (s - 8);
  G.well(x, y, s, s, 'well');
  for (let i = 1; i < 4; ++i) { G.fill(x + i * s / 4, y + 2, 1, s - 4, 'wellLine2'); G.fill(x + 2, y + i * s / 4, s - 4, 1, 'wellLine2'); }
  // each vowel's name right of its dot; where that would cover a name already drawn (IH and E, close in a small
  // square), left of it, then above, then below
  const placed = [], clash = (r) => placed.some(q => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
  for (const v of V.VOWEL_SQUARE) {
    const dx = px(v.x), dy = py(v.y), tw = G.tw(v.k, 'small'), dot = { x: dx - 1, y: dy - 1, w: 3, h: 3 };
    G.fill(dot.x, dot.y, 3, 3, 'wellText'); placed.push(dot);
    const tries = [[dx + 4, dy], [dx - 4 - tw, dy], [dx - tw / 2, dy - 8], [dx - tw / 2, dy + 8]];
    const at = tries.find(([lx, ly]) => !clash({ x: lx, y: ly - 3, w: tw, h: 6 })) || tries[0];
    placed.push({ x: at[0], y: at[1] - 3, w: tw, h: 6 });
    K.label(id + '.v' + v.k, at[0], at[1], tw + 2, v.k, 'wellText', 'small');
  }
  const m = isPath(op.morph) && op.morph.stages.length ? op.morph : null;
  if (m) {
    let ax = px(m.from && typeof m.from === 'object' ? m.from.x : op.pos || 0), ay = py(m.from && typeof m.from === 'object' ? m.from.y : op.posY || 0);
    m.stages.forEach((st, k) => { const bx = px(st.x || 0), by = py(st.y || 0); G.alpha(m.on ? 0.9 : 0.4); G.line(ax, ay, bx, by, 'amberDk', 1); G.alpha(1); G.ring(bx, by, 3, 'amberDk', 1);
      if (o.legs !== false) { const lx = (ax + bx) / 2, ly = (ay + by) / 2, t = K.ms(st.time || 400), tw = G.tw(t, 'small') + 4;
        G.fill(lx - 1, ly - 6, tw, 11, 'well'); K.label(id + '.leg' + k, lx + 1, ly, tw, t, 'amber', 'small');
        K.region(lx - 1, ly - 6, tw, 11, { id: id + '.legr' + k, float: true, cursor: 'ew', cmd: 'voice.leg', tip: 'Leg ' + (k + 1) + ': ' + t + '. Drag across to change it',
          move: (mx, my, dx) => { const dd = K.drag; dd.acc += dx; const steps = Math.trunc(dd.acc / 4); if (!steps) return; dd.acc -= steps * 4; C.exec('voice.leg', { k, steps }, { merge: 'drag:' + dd.t0 }); } }); }
      ax = bx; ay = by; });
  }
  const on = (op.vsq || 0) > 0;
  if (on || op.pos || op.posY) G.disc(px(op.pos || 0), py(op.posY || 0), 5, on ? 'amber' : 'g8');
  if (on || op.pos || op.posY) G.ring(px(op.pos || 0), py(op.posY || 0), 8, on ? 'amber' : 'g8', 1);
  const at = (mx, my) => ({ x: clamp(Math.round((mx - x - 4) / (s - 8) * 127), 0, 127), y: clamp(Math.round((y + s - 4 - my) / (s - 8) * 127), 0, 127) });
  K.region(x, y, s, s, { id, cursor: SQ.aim ? 'bullseye' : 'finger', cmd: SQ.aim ? 'voice.aimPoint' : 'voice.square', cmds: ['voice.square', 'voice.aimPoint'],
    tip: SQ.aim ? 'Click to add a point to the path' : 'The vowels as the throat shapes them. Click or drag to sing toward one',
    down: (mx, my) => { const p = at(mx, my); C.exec(SQ.aim ? 'voice.aimPoint' : 'voice.square', p); },
    move: (mx, my) => { if (!SQ.aim) C.exec('voice.square', at(mx, my), { merge: 'drag:' + K.drag.t0 }); } });
};

// ======================================================================= the VOICE operator, expanded in SOUND
// (SOUND draws a VOICE operator's card the width of all four while it is expanded: V.voiceWideOp; the card's head is
// SOUND's, its body this: the words it sings, the choir, the singer, the vowel square)
V.voiceWideOp = pt => { const k = U.voiceWide; return k != null && k >= 0 && U.voiceWideT === U.track && pt === V.patch() && pt.ops[k] && pt.ops[k].type === 'VOICE' ? k : -1; }; // (the track it was expanded on)
V.voicePanel = (op, k, x, y, w, h) => {
  // (the words are NOTES's: what this track sings, and SAY IT)
  const words = V.W ? V.W.summary(V.tr()) : '';
  K.elide('vc.words', x + 4, y + 10, w - 304, words ? '“' + words + '”' : 'NO WORDS YET. TYPE THEM IN NOTES', words ? 'ink' : 'g5', 'ui');
  K.button('vc.say', x + w - 90, y + 1, 90, 18, { cmd: 'voice.say' });
  const sy = y + 26, sh = h - 26;
  // the singers' tuning, beside the words they sing (the panels below are full)
  K.field('vc.coarse', x + w - 298, y + 1, 98, 18, Object.assign(C.bind('voice.coarse'), { label: 'COARSE', lw: 52 }));
  K.field('vc.fine', x + w - 194, y + 1, 98, 18, Object.assign(C.bind('voice.fine'), { label: 'FINE', lw: 52 }));
  const w1 = Math.floor(w * 0.27), w3 = Math.min(Math.floor(w * 0.24), sh + 10), w2 = w - w1 - w3 - 16;
  const x1 = x, x2 = x1 + w1 + 8, x3 = x2 + w2 + 8;
  const F = (id, cmd, cx, cy, cw, lw) => K.field(id, cx, cy, cw, 18, Object.assign(C.bind(cmd), { label: C.bind(cmd).label, lw: lw || 70 }));
  const SHORT = { 'voice.type': v => ['BASS', 'TEN', 'ALTO', 'SOP', 'ROBOT', 'WHSP', 'CHILD', 'OLD M', 'OLD W', 'GLCTS', 'CHIP', 'DIVA', 'MONK'][v] || '', 'voice.glottis': v => GLOTTIS[v] || '', 'voice.engine': v => ['KLT', 'TUBE', 'FOF', 'CUBE'][v] || '', 'voice.harmony': v => (D.HARMONY[v] || '').slice(0, 4) };
  const P = (id, cmd, cx, cy, cw, lw) => K.pick(id, cx, cy, cw, 18, Object.assign(C.bind(cmd), { label: C.bind(cmd).label, lw: lw || 70, short: SHORT[cmd] }));
  // ---- THE CHOIR: the singers (each its engine), how they sing together
  const cr = K.panel(x1, sy, w1, sh, 'THE CHOIR', { col: 'g3', icon: 'oVOICE' });
  const n = op.choir || 1, eng = s => { const e = (op.seng || [])[s]; return e != null && e >= 0 ? e : op.engine | 0; };
  const hs = Math.floor(cr.w / 4);
  for (let s = 0; s < 4; ++s) {
    const hx = cr.x + s * hs, hy = cr.y + 2, lit = s < n;
    G.icon('pVoice', hx, hy, lit ? G.TRACK[U.track % 8] + 'd' : 'g9', null, 24);
    K.region(hx, hy, 24, 24, { id: 'vc.head' + s, cursor: 'finger', cmd: 'voice.singers', tip: (s + 1) + ' singer' + (s ? 's' : ''), click: () => C.exec('voice.singers', { value: s + 1 }) });
    if (lit) K.pick('vc.seng' + s, hx + 26, hy + 3, Math.min(34, hs - 30), 18, { cmd: 'voice.singerEngine', args: { s }, opts: ENG_SHORT, get: () => eng(s), set: v => C.exec('voice.singerEngine', { s, value: v }), tip: C.tipOf('voice.singerEngine', { s }), short: v => ENG_SHORT[v] });
  }
  const fit = Math.max(1, Math.min(7, Math.floor((cr.h - 30 + 4) / 22))); // (a drum pad's card is shorter: the last rows go)
  const g = K.grid(cr.x, cr.y + 30, cr.w, 22 * 7, 2, 7, 6), at = (i, j) => g(i, j);
  const F0 = F, P0 = P, rowOf = cy => Math.round((cy - (cr.y + 30)) / 22);
  { const Fx = (id, cmd, cx, cy, cw, lw) => { if (rowOf(cy) < fit) F0(id, cmd, cx, cy, cw, lw); }; const Px = (id, cmd, cx, cy, cw, lw) => { if (rowOf(cy) < fit) P0(id, cmd, cx, cy, cw, lw); };
  const F = Fx, P = Px;
  F('vc.choir', 'voice.singers', at(0, 0).x, at(0, 0).y, at(0, 0).w, 58); P('vc.harm', 'voice.harmony', at(1, 0).x, at(1, 0).y, at(1, 0).w, 36);
  P('vc.eng', 'voice.engine', at(0, 1).x, at(0, 1).y, at(0, 1).w, 48); F('vc.just', 'voice.just', at(1, 1).x, at(1, 1).y, at(1, 1).w, 58);
  F('vc.scatter', 'voice.scatter', at(0, 2).x, at(0, 2).y, at(0, 2).w, 58); F('vc.spread', 'voice.spread', at(1, 2).x, at(1, 2).y, at(1, 2).w, 58);
  F('vc.blend', 'voice.blend', at(0, 3).x, at(0, 3).y, at(0, 3).w, 58); F('vc.stage', 'voice.stage', at(1, 3).x, at(1, 3).y, at(1, 3).w, 58);
  F('vc.inhale', 'voice.inhale', at(0, 4).x, at(0, 4).y, at(0, 4).w, 58); F('vc.shape', 'voice.shape', at(1, 4).x, at(1, 4).y, at(1, 4).w, 58);
  F('vc.diction', 'voice.diction', at(0, 5).x, at(0, 5).y, at(0, 5).w, 58); F('vc.legato', 'voice.legato', at(1, 5).x, at(1, 5).y, at(1, 5).w, 58);
  F('vc.cons', 'voice.cons', at(0, 6).x, at(0, 6).y, at(0, 6).w, 58); F('vc.breath', 'voice.breath', at(1, 6).x, at(1, 6).y, at(1, 6).w, 58); }
  // ---- THE SINGER: the throat, the glottis, the pitch (three columns)
  const srr = K.panel(x2, sy, w2, sh, 'THE SINGER', { col: 'g3', icon: 'pVoice' });
  const rows = Math.max(1, Math.floor((srr.h - 2) / 22));
  const sg = K.grid(srr.x, srr.y + 2, srr.w, 22 * rows, 3, rows, 6);
  const cells = [['P', 'vc.type', 'voice.type'], ['P', 'vc.glot', 'voice.glottis'], ['F', 'vc.len', 'voice.len'], ['F', 'vc.rd', 'voice.rd'], ['F', 'vc.effort', 'voice.effort'], ['F', 'vc.ring', 'voice.ring'],
    ['F', 'vc.open', 'voice.open'], ['F', 'vc.tongue', 'voice.tongue'], ['F', 'vc.nasal', 'voice.nasal'], ['F', 'vc.growl', 'voice.growl'], ['F', 'vc.fry', 'voice.fry'], ['F', 'vc.vowel', 'voice.vowel'],
    ['F', 'vc.vibRate', 'voice.vibRate'], ['F', 'vc.vibDelay', 'voice.vibDelay'], ['F', 'vc.vibReg', 'voice.vibReg'], ['F', 'vc.scoop', 'voice.scoop'], ['F', 'vc.overshoot', 'voice.overshoot'], ['F', 'vc.whistle', 'voice.whistle'],
    ['F', 'vc.wharm', 'voice.wharm'], ['F', 'vc.vib', 'voice.vib'], ['F', 'vc.srate', 'voice.rate']]; // (the last two the patch's: its vibrato's depth, the words' speed)
  if ((op.glottis | 0) === 1) cells.push(['W', 'vc.wave', 'voice.wave'], ['F', 'vc.wavePos', 'voice.wavePos']);
  cells.forEach(([kind, id, cmd], i) => { const cl = sg(i % 3, Math.floor(i / 3)); if (Math.floor(i / 3) >= rows) return;
    if (kind === 'F') F(id, cmd, cl.x, cl.y, cl.w, 68);
    else if (kind === 'W') { const sets = D.tableSets(M.song); K.pick(id, cl.x, cl.y, cl.w, 18, { cmd, opts: sets.map(s => ({ label: s.name, icon: s.rom ? 'oTABLE' : 'pencil' })), short: v => ((sets[v] || {}).name || '').replace(/ CUBE$/, '').slice(0, 8), // (a card set's long name, shown short in the narrow cell; whole in the list)
      get: () => Math.max(0, sets.findIndex(s => s.name === op.table)), set: v => C.exec(cmd, { value: v }), tip: C.tipOf(cmd) }); }
    else P(id, cmd, cl.x, cl.y, cl.w, 54); });
  // ---- THE VOWEL SQUARE
  const vr = K.panel(x3, sy, w3, sh, U.voiceThroat ? 'THE THROAT' : 'THE VOWEL SQUARE', { col: 'g3', icon: 'pVoice' });
  K.button('vc.throat', x3 + w3 - 64, sy + 2, 60, 16, { cmd: 'voice.throat', label: U.voiceThroat ? 'SQUARE' : 'THROAT', font: 'small', icon: null });
  if (U.voiceThroat) { V.tractView('vc.tract', vr.x, vr.y + 2, vr.w, vr.h - 4); return; }
  const side = Math.max(40, Math.min(vr.w, vr.h - 46));
  V.vowelSquare('vc.square', vr.x + (vr.w - side) / 2, vr.y + 2, side);
  const by = vr.y + side + 6, bw = (vr.w - 12) / 4;
  K.field('vc.pull', vr.x, by, vr.w, 18, Object.assign(C.bind('voice.pull'), { label: 'PULL', lw: 46 }));
  K.button('vc.aim', vr.x, by + 22, bw, 18, { cmd: 'voice.aim', label: 'AIM', font: 'small' });
  K.button('vc.pathOn', vr.x + bw + 4, by + 22, bw, 18, { cmd: 'voice.pathOn', label: 'ON', font: 'small', icon: null });
  K.pick('vc.loop', vr.x + 2 * (bw + 4), by + 22, bw, 18, { cmd: 'voice.pathLoop', opts: ['ONCE', 'LOOP', 'BACK'], get: () => (op.morph || {}).loop | 0, set: v => C.exec('voice.pathLoop', { value: v }), tip: C.tipOf('voice.pathLoop'), short: v => ['1', 'LP', 'BF'][v] });
  K.button('vc.clear', vr.x + 3 * (bw + 4), by + 22, bw, 18, { cmd: 'voice.pathClear', label: 'CLEAR', font: 'small', icon: null });
};
})();
