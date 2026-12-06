// STELLATE 88 page: VOICE, the choir director's (spec 21). The lyric (a word a note) with its sounds; the choir (its
// singers, each with its tract, and how they sing together: JUST, SCATTER, SPREAD, BLEND, STAGE, BREATH SYNC, SHAPE);
// the singer (the glottis, the tract, the pitch, the vibrato); the vowel square (Story's two shapes of the tract as a
// plane: a point to sing toward, and a path to move along, aimed as the cube's automorph is).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = K.clamp;
V.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tip: 'The singing voice: the words, the choir, the singer, the vowels', draw });
const rnd = (r, n) => Math.floor(r() * n);
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const pt = c => O.get(c.s, PP(c));
const vop = c => { const p = pt(c); return p ? p.ops.findIndex(o => o.type === 'VOICE') : -1; };
const vo = c => { const p = pt(c), k = vop(c); return k >= 0 ? p.ops[k] : null; };
const opPath = c => PP(c).concat('ops', Math.max(0, vop(c)));
const opV = (key, extra) => Object.assign({ path: c => opPath(c).concat(key) }, extra);
const sp = (key, extra) => Object.assign({ path: c => PP(c).concat('speech', key) }, extra);
const hasV = c => vop(c) >= 0;
// a command that needs a singer: the first empty operator made one first (the walk reaches it that way)
const needsV = c => { if (hasV(c)) return null; const p = pt(c); if (!p) return null; const k = p.ops.findIndex(o => (o.type || 'OFF') === 'OFF'); return ['voice.make', { k: k >= 0 ? k : 0 }]; };
V.voiceNeeds = needsV;
const ENGINES = ['KLATT', 'TUBE', 'FOF'], ENG_SHORT = ['K', 'T', 'F'], GLOTTIS = ['LF', 'WAVE'];
const typeLen = o => [19, 17.5, 15.6, 14.6, 17.5, 17.5][o && o.voiceType != null ? o.voiceType : 1];
const cm = v => (+v).toFixed(1) + 'cm', hz = v => (+v).toFixed(1) + 'Hz', dec2 = v => (+v).toFixed(2);
// the singer's and the choir's numbers: id, key, label, short, tip, fmt, step
const NUMS = [
  ['voice.len', 'len', 'TRACT LENGTH', 'LENGTH', 'How long the throat is. Shorter sounds higher and younger', cm, 0.1],
  ['voice.rd', 'rd', 'RD', 'RD', 'The glottis from pressed (0.3) to breathy (2.7)', dec2, 0.05],
  ['voice.effort', 'effort', 'EFFORT', 'EFFORT', 'How hard they sing. Loud rings and soft is dark (velocity moves it)'],
  ['voice.ring', 'ring', 'RING', 'RING', 'The bright ring of a trained voice'],
  ['voice.open', 'open', 'OPEN', 'OPEN', 'How wide the jaw opens', K.signed],
  ['voice.tongue', 'tongue', 'TONGUE', 'TONGUE', 'The tongue forward or back', K.signed],
  ['voice.nasal', 'nasal', 'NASAL', 'NASAL', 'How much of the voice goes through the nose'],
  ['voice.growl', 'growl', 'GROWL', 'GROWL', 'A rough growl an octave down'],
  ['voice.fry', 'fry', 'FRY', 'FRY', 'The slow creak of the lowest notes'],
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
  ['voice.just', 'just', 'JUST', 'JUST', 'Tunes the chord pure against its root so it stops beating'],
  ['voice.scatter', 'scatter', 'SCATTER', 'SCATTER', 'How far apart the singers come in'],
  ['voice.spread', 'spread', 'SPREAD', 'SPREAD', 'How far off each singer starts before finding the note'],
  ['voice.blend', 'blend', 'BLEND', 'BLEND', 'How alike the singers sound. At 100 they are one voice'],
  ['voice.stage', 'stage', 'STAGE', 'STAGE', 'How wide the singers stand, left to right'],
  ['voice.inhale', 'inhale', 'BREATH SYNC', 'BREATHE', 'The singers breathe in together before each phrase'],
  ['voice.wavePos', 'posZ', 'WAVE POS', 'POS', 'Where in the wavetable the glottis reads'],
];
V.VOICE_NUMS = NUMS.map(n => n[0]);
const numDef = ([id, key, label, short, tip, fmt, step]) => ({ id, label, short, noIcon: 'a number', when: hasV, needs: needsV, tip,
  value: opV(key, Object.assign({ fmt, step: step || 1 }, key === 'len' ? { show: v => v || typeLen(V.patch().ops.find(q => q.type === 'VOICE')), map: v => clamp(+v, 13, 19) } : {})),
  gen: (c, r) => { const n = O.get(c.s, ['tracks', c.t]) && C.range(id, {}); return { value: n ? n.min + rnd(r, 1000) / 1000 * (n.max - n.min) : 0 }; } });
// the vowel square's path: the operator's morph, as the cube's automorph keeps it (points 0..127 a side)
const morphPath = c => opPath(c).concat('morph');
// (a path is points: an operator's old morph of frames, from when it was a TABLE, is not one)
const isPath = m => !!(m && m.stages && m.stages.every(st => st.x != null || st.y != null));
const morphOf = c => { const o = vo(c); return o && isPath(o.morph) && o.morph.stages.length ? o.morph : null; };
const SQ = { aim: false };
const legArgs = (c, r) => { const m = morphOf(c); return m && m.stages.length ? { k: rnd(r, m.stages.length) } : null; };
C.defs('voice', [
  { id: 'voice.say', label: 'SAY IT', short: 'SAY IT', icon: 'speaker', tip: 'Speak the lyric once on this track', gen: () => ({}), run: c => { if (M.say) M.say(c.t); } },
  { id: 'track.lyric', label: 'LYRIC', noIcon: 'text', tip: 'The words. Each note of the pattern sings the next word, and the words loop', value: { path: c => ['tracks', c.t, 'lyric'], map: v => String(v).toLowerCase(), also: (c, a, v) => c.tr.word ? [O.set(['tracks', c.t, 'word'], 0)] : [] }, gen: (c, r) => ({ value: ['hello world', 'kyrie eleison', 'listen to the river', ''][rnd(r, 4)] }) },
  // a sound without a VOICE operator: one made a VOICE (the first empty one, or the one you pick); the lyric works without
  { id: 'voice.make', label: (c, a) => 'MAKE ' + 'ABCD'[a.k | 0] + ' A VOICE', short: (c, a) => 'MAKE ' + 'ABCD'[a.k | 0] + ' A VOICE', icon: 'oVOICE', when: (c, a) => !hasV(c) && (a.k | 0) >= 0 && (a.k | 0) < 4,
    tip: (c, a) => { const o = pt(c).ops[a.k | 0] || {}; return 'Turn operator ' + 'ABCD'[a.k | 0] + ' (' + ((o.type || 'OFF') === 'OFF' ? 'empty' : 'now ' + o.type) + ') into a singer'; }, gen: (c, r) => ({ k: rnd(r, 4) }),
    run: (c, a) => { const k = a.k | 0, o = Object.assign({}, pt(c).ops[k], { type: 'VOICE' }); Object.keys(D.opDefaults).forEach(q => { if (o[q] === undefined) o[q] = D.opDefaults[q]; }); return [O.set(PP(c).concat('ops', k), o)]; } },
  { id: 'voice.singers', label: 'SINGERS', short: 'SINGERS', noIcon: 'a number', when: hasV, needs: needsV, tip: 'One to four singers in each voice', value: opV('choir', { min: 1, max: 4 }), gen: (c, r) => ({ value: 1 + rnd(r, 4) }) },
  { id: 'voice.harmony', label: 'SING', short: 'SING', noIcon: 'a choice', when: hasV, needs: needsV, tip: 'Unison, octaves, fifths, a triad in the scale, or spread', value: opV('harmony', { choices: () => D.HARMONY }), gen: (c, r) => ({ value: rnd(r, 5) }) },
  { id: 'voice.type', label: 'VOICE', short: 'VOICE', noIcon: 'a choice', when: hasV, needs: needsV, tip: 'Bass to soprano sets the tract length, or a robot, or a whisper', value: opV('voiceType', { choices: () => D.VOICE_TYPES, also: c => (vo(c) || {}).len ? [O.set(opPath(c).concat('len'), 0)] : [] }), gen: (c, r) => ({ value: rnd(r, 6) }) },
  { id: 'voice.engine', label: 'ENGINE', short: 'ENGINE', noIcon: 'a choice', when: hasV, needs: needsV, tip: 'How every singer is made. KLATT the chip, TUBE a throat, FOF glass', value: opV('engine', { choices: () => ENGINES, also: c => (vo(c) || {}).seng && (vo(c).seng || []).some(x => x >= 0) ? [O.set(opPath(c).concat('seng'), [])] : [] }), gen: (c, r) => ({ value: rnd(r, 3) }) },
  { id: 'voice.singerEngine', label: (c, a) => 'SINGER ' + ((a.s | 0) + 1) + ' ENGINE', noIcon: 'a choice', when: (c, a) => hasV(c) && (a.s | 0) >= 0 && (a.s | 0) < 4, needs: needsV, tip: (c, a) => 'How singer ' + ((a.s | 0) + 1) + ' is made, apart from the rest',
    gen: (c, r) => ({ s: rnd(r, 4), value: rnd(r, 3) }), get: (c, a) => { const o = vo(c) || {}; const e = (o.seng || [])[a.s | 0]; return e != null && e >= 0 ? e : (o.engine | 0); },
    run: (c, a) => { const o = vo(c); const s = [-1, -1, -1, -1].map((x, i) => (o.seng || [])[i] != null ? o.seng[i] : -1); const v = clamp(a.value | 0, 0, 2); s[a.s | 0] = v === (o.engine | 0) ? -1 : v; return O.equal(s, o.seng || [-1, -1, -1, -1]) ? [] : [O.set(opPath(c).concat('seng'), s)]; } },
  { id: 'voice.glottis', label: 'GLOTTIS', short: 'GLOTTIS', noIcon: 'a choice', when: hasV, needs: needsV, tip: 'The voice itself. LF a real glottis, WAVE a wavetable from the ROM', value: opV('glottis', { choices: () => GLOTTIS }), gen: (c, r) => ({ value: rnd(r, 2) }) },
  { id: 'voice.wave', label: 'GLOTTIS WAVE', short: 'WAVE', noIcon: 'a choice', when: c => hasV(c) && (vo(c).glottis | 0) === 1, needs: c => needsV(c) || (hasV(c) && (vo(c).glottis | 0) !== 1 ? ['voice.glottis', { value: 1 }] : null), tip: 'The wavetable the glottis plays',
    gen: (c, r) => ({ value: rnd(r, D.tableSets(M.song).length) }), get: c => Math.max(0, D.tableSets(M.song).findIndex(s => s.name === (vo(c) || {}).table)),
    run: (c, a) => { const s = D.tableSets(M.song)[a.value | 0]; return s && vo(c).table !== s.name ? [O.set(opPath(c).concat('table'), s.name)] : []; } },
  { id: 'voice.vowel', label: 'VOWEL', short: 'VOWEL', noIcon: 'a number', when: hasV, needs: needsV, tip: 'Moves every vowel along the line from EE to OO', value: opV('vowel', { fmt: K.signed }), gen: (c, r) => ({ value: rnd(r, 201) - 100 }) },
  { id: 'voice.cons', label: 'CONSONANTS', short: 'CONSONANTS', noIcon: 'a number', when: hasV, needs: needsV, tip: 'How loud the consonants are', value: opV('cons'), gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'voice.breath', label: 'BREATH', short: 'BREATH', noIcon: 'a number', when: hasV, needs: needsV, tip: 'How much breath is in the voice', value: opV('breath', { def: 10 }), gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'voice.rate', label: 'SPEED', short: 'SPEED', noIcon: 'a number', when: hasV, needs: needsV, tip: 'How fast the words go by', value: sp('rate', { min: 25, max: 300, fmt: K.pct }), gen: (c, r) => ({ value: 25 + rnd(r, 276) }) },
  { id: 'voice.vib', label: 'VIB DEPTH', short: 'V DEPTH', noIcon: 'a number', when: hasV, needs: needsV, tip: 'How wide the vibrato swings', value: sp('vib'), gen: (c, r) => ({ value: rnd(r, 101) }) },
  ...NUMS.map(numDef).map(d => d.id === 'voice.wavePos' ? Object.assign(d, { when: c => hasV(c) && (vo(c).glottis | 0) === 1, needs: c => needsV(c) || (hasV(c) && (vo(c).glottis | 0) !== 1 ? ['voice.glottis', { value: 1 }] : null) }) : d),
  // the vowel square
  { id: 'voice.square', label: 'THE VOWEL SQUARE', noIcon: 'a drag', when: (c, a) => hasV(c) && a.x >= 0 && a.x <= 127 && a.y >= 0 && a.y <= 127, needs: needsV, tip: 'Click or drag to the vowel to sing toward',
    gen: (c, r) => ({ x: rnd(r, 128), y: rnd(r, 128) }),
    run: (c, a) => { const o = vo(c), P = opPath(c), x = Math.round(a.x), y = Math.round(a.y); const ops = []; if (o.pos !== x) ops.push(O.set(P.concat('pos'), x)); if ((o.posY || 0) !== y) ops.push(O.set(P.concat('posY'), y)); if (!o.vsq) ops.push(O.set(P.concat('vsq'), 100)); return ops; } },
  { id: 'voice.aim', label: 'AIM', icon: 'bullseye16', on: () => SQ.aim, when: hasV, needs: needsV, tip: () => SQ.aim ? 'Click in the square to add points, here again when done' : 'Aim a path. Each click in the square adds a point to sing through', gen: () => ({}),
    run: () => { SQ.aim = !SQ.aim; if (!SQ.aim) K.say('The path: done aiming'); } },
  { id: 'voice.aimPoint', label: 'A POINT OF THE PATH', icon: 'bullseye', when: (c, a) => hasV(c) && a.x >= 0 && a.x <= 127 && a.y >= 0 && a.y <= 127, needs: needsV, tip: 'Add a point to the path the vowel moves along', gen: (c, r) => ({ x: rnd(r, 128), y: rnd(r, 128) }),
    run: (c, a) => { const o = vo(c), m = isPath(o.morph) ? O.clone(o.morph) : { on: 1, from: { x: o.pos || 0, y: o.posY || 0, z: 0 }, stages: [], loop: 0 };
      if (!m.stages.length) m.from = { x: o.pos || 0, y: o.posY || 0, z: 0 }; if (m.stages.length >= 8) return [];
      m.stages.push({ x: Math.round(a.x), y: Math.round(a.y), z: 0, time: 400, sync: 0 }); m.on = 1;
      const ops = [O.set(morphPath(c), m)]; if (!o.vsq) ops.push(O.set(opPath(c).concat('vsq'), 100)); return ops; } },
  { id: 'voice.pathOn', label: 'PATH ON', icon: 'power', when: c => !!morphOf(c), on: c => !!(morphOf(c) || {}).on, tip: 'The path on or off. It starts again at each note', gen: () => ({}), run: c => [O.set(morphPath(c).concat('on'), morphOf(c).on ? 0 : 1)] },
  { id: 'voice.pathLoop', label: 'AT THE END', noIcon: 'a choice', when: c => !!morphOf(c), tip: 'At the end of the path stop, start again, or go back and forth', gen: (c, r) => ({ value: rnd(r, 3) }), get: c => (morphOf(c) || {}).loop | 0, run: (c, a) => [O.set(morphPath(c).concat('loop'), clamp(a.value | 0, 0, 2))] },
  { id: 'voice.leg', label: 'DRAG A LEG', noIcon: 'a drag', when: (c, a) => !!morphOf(c) && !!morphOf(c).stages[a.k], tip: 'Drag across to make this leg of the path longer or shorter', gen: (c, r) => { const x = legArgs(c, r); return x ? Object.assign(x, { steps: rnd(r, 7) - 3 }) : null; },
    run: (c, a) => { const st = morphOf(c).stages[a.k]; return [O.set(morphPath(c).concat('stages', a.k, 'time'), clamp(Math.round(((st.time || 400) * Math.pow(1.06, a.steps)) / 10) * 10, 10, 20000))]; } },
  { id: 'voice.pathClear', label: 'CLEAR THE PATH', icon: 'init', when: c => !!morphOf(c) && morphOf(c).stages.length > 0, tip: 'Remove every point of the path', gen: () => ({}), run: c => { SQ.aim = false; return [O.set(morphPath(c).concat('stages'), []), O.set(morphPath(c).concat('on'), 0)]; } },
]);
V.voiceSq = SQ;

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
  for (const v of V.VOWEL_SQUARE) { G.fill(px(v.x) - 1, py(v.y) - 1, 3, 3, 'wellText'); K.label(id + '.v' + v.k, px(v.x) + 4, py(v.y), 24, v.k, 'wellText', 'small'); }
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
  K.region(x, y, s, s, { id, cursor: SQ.aim ? 'bullseye' : 'finger', cmds: ['voice.square', 'voice.aimPoint'],
    tip: SQ.aim ? 'Click to add a point to the path' : 'The vowels as the throat shapes them. Click or drag to sing toward one',
    down: (mx, my) => { const p = at(mx, my); C.exec(SQ.aim ? 'voice.aimPoint' : 'voice.square', p); },
    move: (mx, my) => { if (!SQ.aim) C.exec('voice.square', at(mx, my), { merge: 'drag:' + K.drag.t0 }); } });
};

function draw(r) {
  const tr = V.tr(), pt = V.patch();
  const c = V.header(r, 'VOICE', 'pVoice', G.tc(U.track, 'd'));
  K.button('vc.say', r.x + r.w - 96, r.y + 4, 90, 18, { cmd: 'voice.say' });
  // the lyric: the words in a row, each with its sounds beneath and the note that will sing it
  const words = M.lyricWords ? M.lyricWords(tr.lyric) : String(tr.lyric || '').split(/\s+/).filter(Boolean);
  const notes = V.pattern().notes.slice().sort((a, b) => a.s - b.s || b.n - a.n).filter((n, i, a) => !i || n.s !== a[i - 1].s);
  const now = (M.speechNow && M.speechNow.word || '').toLowerCase();
  const cards = words.map((w, i) => { const ph = M.wordPhonemes ? M.wordPhonemes(w).join(' ') : ''; const nt = notes.length ? notes[i % notes.length] : null, pass = notes.length ? Math.floor(i / notes.length) + 1 : 0;
    const sung = nt ? M.noteName(nt.n) + ' · STEP ' + (nt.s + 1) + (pass > 1 ? ' · PASS ' + pass : '') : 'NO NOTES';
    return { w, ph, sung, ww: Math.min(c.w - 24, Math.max(G.tw(w, 'ui'), G.tw(ph, 'small'), G.tw(sung, 'small')) + 18) }; });
  const lh = 18 + 6 + 26 + 6 + 52 + 4;
  const lr = K.panel(c.x + 6, c.y, c.w - 12, lh, 'LYRIC · ' + tr.name + ' SINGS A WORD A NOTE', { col: 'g3', icon: 'pVoice' });
  K.textField('vc.lyric', lr.x, lr.y, lr.w, 24, Object.assign(C.bind('track.lyric'), { upper: false, max: 2000, allowEmpty: true, elide: true, placeholder: 'Type the words it sings' }));
  let x = lr.x; const y = lr.y + 32;
  if (!words.length) K.label('vc.nowords', lr.x + 4, y + 20, lr.w - 8, 'No words yet. Type a lyric above.', 'g4');
  // (one row of words; the one being sung kept in view)
  const cur = Math.max(0, cards.findIndex(cd => now && cd.w.toLowerCase() === now));
  let first = 0, wsum = 0; for (let i = Math.min(cur, cards.length - 1); i >= 0; --i) { wsum += cards[i].ww + 6; if (wsum > lr.w) break; first = i; }
  for (let i = first; i < cards.length; ++i) {
    const cd = cards[i]; if (x + cd.ww > lr.x + lr.w) break;
    const on = now && now === cd.w.toLowerCase();
    G.bevel(x, y, cd.ww, 46, !on, on ? 'amber' : 'paper', 'white', 'g6'); if (on) G.frame(x - 1, y - 1, cd.ww + 2, 48, 'ink');
    K.label('vc.w' + i, x + 8, y + 10, cd.ww - 12, G.fit(cd.w, cd.ww - 12, 'ui'), 'ink');
    K.label('vc.p' + i, x + 8, y + 24, cd.ww - 12, G.fit(cd.ph, cd.ww - 12, 'small'), 'g4', 'small');
    K.label('vc.n' + i, x + 8, y + 37, cd.ww - 12, G.fit(cd.sung, cd.ww - 12, 'small'), on ? 'ink' : 'amberDk', 'small');
    K.region(x, y, cd.ww, 46, { id: 'vc.word' + i, tip: '"' + cd.w + '" is sung as ' + cd.ph + ', on ' + cd.sung.toLowerCase() });
    x += cd.ww + 6;
  }
  const vops = pt.ops.map((o, k) => [o, k]).filter(([o]) => o.type === 'VOICE');
  const sy = c.y + lh + 8, sh = c.h - lh - 14;
  if (!vops.length) {
    const sr = K.panel(c.x + 6, sy, 420, sh, 'THE CHOIR', { col: 'g3', icon: 'oVOICE' });
    // nothing sings this lyric yet: say so, and make one (the first empty operator; none empty: you pick which)
    const free = pt.ops.findIndex(o => (o.type || 'OFF') === 'OFF');
    K.elide('vc.none', sr.x, sr.y + 10, sr.w, pt.name + ' has no VOICE operator: nothing sings the words yet.', 'ink');
    if (free >= 0) K.button('vc.add', sr.x, sr.y + 28, 240, 24, { cmd: 'voice.make', args: { k: free } });
    else {
      K.label('vc.which', sr.x, sr.y + 36, 150, 'WHICH OPERATOR SINGS?', 'g4', 'small');
      pt.ops.forEach((o, k) => K.button('vc.add' + k, sr.x + 150 + k * 62, sr.y + 26, 58, 22, { cmd: 'voice.make', args: { k }, label: 'ABCD'[k] + ' ' + (o.type || 'OFF').slice(0, 5), font: 'small', icon: null }));
    }
    K.label('vc.none2', sr.x, sr.y + 66, sr.w, 'The words above are kept either way.', 'g4', 'small');
    return;
  }
  const [o, k] = vops[0];
  // three panels: the choir, the singer, the vowel square
  const w1 = 284, w3 = Math.min(252, sh - 40), w2 = c.w - 12 - w1 - w3 - 20;
  const x1 = c.x + 6, x2 = x1 + w1 + 10, x3 = x2 + w2 + 10;
  const F = (id, cmd, cx, cy, cw, lw) => K.field(id, cx, cy, cw, 18, Object.assign(C.bind(cmd), { label: C.bind(cmd).label, lw: lw || 70 }));
  const P = (id, cmd, cx, cy, cw, lw, args) => K.pick(id, cx, cy, cw, 18, Object.assign(C.bind(cmd, args || {}), { label: C.bind(cmd, args || {}).label, lw: lw || 70 }));
  // ---- THE CHOIR
  const cr = K.panel(x1, sy, w1, sh, 'THE CHOIR · OPERATOR ' + 'ABCD'[k], { col: 'g3', icon: 'oVOICE' });
  const n = o.choir || 1, eng = s => { const e = (o.seng || [])[s]; return e != null && e >= 0 ? e : o.engine | 0; };
  for (let s = 0; s < 4; ++s) {
    const hx = cr.x + 4 + s * 70, hy = cr.y + 6, lit = s < n;
    G.icon('pVoice', hx, hy, lit ? G.TRACK[U.track % 8] + 'd' : 'g9', null, 24);
    K.region(hx, hy, 30, 24, { id: 'vc.head' + s, cursor: 'finger', cmd: 'voice.singers', tip: (s + 1) + ' singer' + (s ? 's' : ''), click: () => C.exec('voice.singers', { value: s + 1 }) });
    if (lit) K.pick('vc.seng' + s, hx + 30, hy + 3, 36, 18, { cmd: 'voice.singerEngine', args: { s }, opts: ENG_SHORT, get: () => eng(s), set: v => C.exec('voice.singerEngine', { s, value: v }), tip: C.tipOf('voice.singerEngine', { s }), short: v => ENG_SHORT[v] });
  }
  const g = K.grid(cr.x, cr.y + 36, cr.w, 22 * 7, 2, 7, 6);
  const at = (i, j) => g(i, j);
  F('vc.choir', 'voice.singers', at(0, 0).x, at(0, 0).y, at(0, 0).w, 58); P('vc.harm', 'voice.harmony', at(1, 0).x, at(1, 0).y, at(1, 0).w, 36);
  P('vc.eng', 'voice.engine', at(0, 1).x, at(0, 1).y, at(0, 1).w, 58); F('vc.just', 'voice.just', at(1, 1).x, at(1, 1).y, at(1, 1).w, 58);
  F('vc.scatter', 'voice.scatter', at(0, 2).x, at(0, 2).y, at(0, 2).w, 58); F('vc.spread', 'voice.spread', at(1, 2).x, at(1, 2).y, at(1, 2).w, 58);
  F('vc.blend', 'voice.blend', at(0, 3).x, at(0, 3).y, at(0, 3).w, 58); F('vc.stage', 'voice.stage', at(1, 3).x, at(1, 3).y, at(1, 3).w, 58);
  F('vc.inhale', 'voice.inhale', at(0, 4).x, at(0, 4).y, at(0, 4).w, 58); F('vc.shape', 'voice.shape', at(1, 4).x, at(1, 4).y, at(1, 4).w, 58);
  F('vc.rate', 'voice.rate', at(0, 5).x, at(0, 5).y, at(0, 5).w, 58); F('vc.diction', 'voice.diction', at(1, 5).x, at(1, 5).y, at(1, 5).w, 58);
  F('vc.cons', 'voice.cons', at(0, 6).x, at(0, 6).y, at(0, 6).w, 72); F('vc.legato', 'voice.legato', at(1, 6).x, at(1, 6).y, at(1, 6).w, 58);
  let yy = cr.y + 36 + 22 * 7 + 6;
  if (yy + 40 <= cr.y + cr.h) {
    K.label('vc.shapeL', cr.x, yy + 6, cr.w, 'HOW LOUD, AND EACH WORD\'S SWELL AND FADE', 'g4', 'small'); yy += 14;
    const g2 = K.grid(cr.x, yy, cr.w, 18 * 2 + 4, 2, 2, 4);
    K.slider('vc.level', g2(0, 0).x, g2(0, 0).y, g2(0, 0).w, 18, Object.assign(C.bind('op.value', { k, key: 'level' }), { label: 'LEVEL', lw: 46, vw: 26, col: 'opVOICE' }));
    K.field('vc.pan', g2(1, 0).x, g2(1, 0).y, g2(1, 0).w, 18, Object.assign(C.bind('op.value', { k, key: 'pan' }), { label: 'PAN', lw: 40, fmt: K.pan }));
    [['a', 'ATTACK', K.ms], ['r', 'RELEASE', K.ms]].forEach(([key, lab, fmt], j) => { const cell = g2(j, 1);
      K.field('vc.env' + key, cell.x, cell.y, cell.w, 18, Object.assign(C.bind('env.value', { where: 'op', k, key }), { label: lab, lw: 58, fmt })); });
  }
  // ---- THE SINGER
  const srr = K.panel(x2, sy, w2, sh, 'THE SINGER', { col: 'g3', icon: 'pVoice' });
  const rows = Math.max(8, Math.floor((srr.h - 4) / 22));
  const sg = K.grid(srr.x, srr.y + 2, srr.w, 22 * rows, 2, rows, 6);
  const cells = [['P', 'vc.type', 'voice.type'], ['P', 'vc.glot', 'voice.glottis'], ['F', 'vc.len', 'voice.len'], ['F', 'vc.rd', 'voice.rd'], ['F', 'vc.effort', 'voice.effort'], ['F', 'vc.ring', 'voice.ring'],
    ['F', 'vc.open', 'voice.open'], ['F', 'vc.tongue', 'voice.tongue'], ['F', 'vc.nasal', 'voice.nasal'], ['F', 'vc.breath', 'voice.breath'], ['F', 'vc.growl', 'voice.growl'], ['F', 'vc.fry', 'voice.fry'],
    ['F', 'vc.vib', 'voice.vib'], ['F', 'vc.vibRate', 'voice.vibRate'], ['F', 'vc.vibDelay', 'voice.vibDelay'], ['F', 'vc.vibReg', 'voice.vibReg'], ['F', 'vc.scoop', 'voice.scoop'], ['F', 'vc.overshoot', 'voice.overshoot'],
    ['F', 'vc.vowel', 'voice.vowel'], ['F', 'vc.whistle', 'voice.whistle'], ['F', 'vc.wharm', 'voice.wharm']];
  if ((o.glottis | 0) === 1) cells.push(['W', 'vc.wave', 'voice.wave'], ['F', 'vc.wavePos', 'voice.wavePos']);
  cells.forEach(([kind, id, cmd], i) => { const cl = sg(i % 2, Math.floor(i / 2)); if (Math.floor(i / 2) >= rows) return;
    if (kind === 'F') F(id, cmd, cl.x, cl.y, cl.w, 68);
    else if (kind === 'W') { const sets = D.tableSets(M.song); K.pick(id, cl.x, cl.y, cl.w, 18, { cmd, label: 'WAVE', lw: 40, opts: sets.map(s => ({ label: s.name, icon: s.rom ? 'oTABLE' : 'pencil' })), get: () => Math.max(0, sets.findIndex(s => s.name === o.table)), set: v => C.exec(cmd, { value: v }), tip: C.tipOf(cmd) }); }
    else P(id, cmd, cl.x, cl.y, cl.w, 68); });
  // ---- THE VOWEL SQUARE
  const vr = K.panel(x3, sy, w3, sh, 'THE VOWEL SQUARE', { col: 'g3', icon: 'pVoice' });
  const side = Math.min(vr.w, vr.h - 50);
  V.vowelSquare('vc.square', vr.x + (vr.w - side) / 2, vr.y + 2, side);
  const by = vr.y + side + 8, bw = (vr.w - 12) / 4;
  K.field('vc.pull', vr.x, by, vr.w, 18, Object.assign(C.bind('voice.pull'), { label: 'PULL', lw: 46 }));
  K.button('vc.aim', vr.x, by + 22, bw, 18, { cmd: 'voice.aim', label: 'AIM', font: 'small' });
  K.button('vc.pathOn', vr.x + bw + 4, by + 22, bw, 18, { cmd: 'voice.pathOn', label: 'ON', font: 'small', icon: null });
  K.pick('vc.loop', vr.x + 2 * (bw + 4), by + 22, bw, 18, { cmd: 'voice.pathLoop', opts: ['ONCE', 'LOOP', 'BACK'], get: () => (o.morph || {}).loop | 0, set: v => C.exec('voice.pathLoop', { value: v }), tip: C.tipOf('voice.pathLoop'), short: v => ['1', 'LP', 'BF'][v] });
  K.button('vc.clear', vr.x + 3 * (bw + 4), by + 22, bw, 18, { cmd: 'voice.pathClear', label: 'CLEAR', font: 'small', icon: null });
}
})();
