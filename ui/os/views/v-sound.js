// STELLATE 88 page: SOUND. One voice of the ISD-88: twelve algorithms drawn as diagrams, four
// operators each of nine kinds (OSC FM TABLE PD PLUCK SAMPLE VOICE DRUM) with that kind's
// controls, and the voice: glide and accent up front, the filter, the DAC.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const OPN = ['A', 'B', 'C', 'D'];
V.add({ key: 'sound', name: 'SOUND', icon: 'pSound', tip: 'The sound of the track: algorithm, four operators of nine kinds, glide, filter', draw });

function draw(r) {
  const tr = V.tr(), drum = tr.mode === 3, pt = V.patch();
  const c = V.header(r, 'SOUND', 'pSound', G.tc(U.track, 'd'));
  // ---- the header: the patch, presets, init, save
  const hx = r.x + 140, hy = r.y + 4;
  K.textField('snd.name', hx, hy, 140, 18, { get: () => pt.name, set: v => { pt.name = v; }, max: 14, tip: 'The sound\'s name: click to rename it' });
  K.menuButton('snd.preset', hx + 146, hy, 84, 18, { icon: 'star', label: 'PRESET', menuW: 220, tip: 'Load a preset sound (by category)', items: () => presetItems(tr, pt) });
  K.button('snd.init', hx + 236, hy, 60, 18, { icon: 'init', label: 'INIT', tip: 'Init: a plain saw, everything else off', click: () => setPatch(tr, D.initPatch()) });
  K.button('snd.save', hx + 302, hy, 60, 18, { icon: 'save', label: 'KEEP', tip: 'Keep this sound as a user preset', click: () => K.prompt('KEEP SOUND', 'A name for the preset:', pt.name, n => L.saveUser('patches', n, { name: n, cat: 'USER', patch: V.clone(Object.assign({}, pt, { name: n })) }).then(() => K.say('Kept ' + n))) });
  if (drum) K.menuButton('snd.kit', hx + 368, hy, 74, 18, { icon: 'mDRUMS', label: 'KIT', menuW: 200, tip: 'Load a whole kit, or init the kit', items: () => kitItems(tr) });
  K.seg('snd.mode', r.x + r.w - 236, hy, 230, 18, { opts: [{ label: 'POLY', icon: 'mPOLY', tip: 'Poly: chords, up to eight voices' }, { label: 'MONO', icon: 'mMONO', tip: 'Mono: one note at a time, with glide (303)' }, { label: 'DRUMS', icon: 'mDRUMS', tip: 'Drums: eight pads, each its own sound' }],
    get: () => tr.mode === 3 ? 2 : tr.mode === 0 ? 0 : 1, set: i => setMode(tr, [0, 1, 3][i]), col: 'amber', ink: 'ink' });
  let y = c.y;
  if (drum) { // the pads
    const cs = K.cols(c.x + 6, c.w - 12, Array(8).fill('1fr'), 4);
    cs.forEach(([x, w], i) => K.button('snd.pad' + i, x, y, w, 20, { label: (i + 1) + ' ' + (tr.kit[i] ? tr.kit[i].name : ''), on: U.pad === i, col: G.TRACK[U.track % 8], ink: 'ink', tip: 'Edit pad ' + (i + 1) + '. It plays MIDI note ' + (36 + i) + ' (C1 and up)',
      click: () => { U.pad = i; M.liveNoteOn(U.track, 36 + i, 110); setTimeout(() => M.liveNoteOff(U.track, 36 + i), 150); } }));
    y += 26;
  }
  // ---- the algorithms
  const A = D.ALGOS[pt.algo] || D.ALGOS[0];
  G.fill(c.x + 6, y, 130, 50, 'g12'); G.frame(c.x + 6, y, 130, 50, 'g6');
  K.label('snd.algl', c.x + 12, y + 10, 120, 'ALGORITHM ' + (pt.algo + 1), 'g4', 'small');
  K.label('snd.algn', c.x + 12, y + 28, 120, A.name, 'ink', 'ui');
  K.label('snd.algo', c.x + 12, y + 41, 120, A.out.length + ' heard', 'g5', 'small');
  K.region(c.x + 6, y, 130, 50, { id: 'snd.algtag', tip: D.ALGO_TIP[pt.algo] || A.name });
  const aw = (c.w - 12 - 136 - 11 * 4) / 12;
  D.ALGOS.forEach((al, i) => {
    const x = c.x + 142 + i * (aw + 4), on = pt.algo === i, hv = K.isHover('snd.alg' + i);
    G.bevel(x, y, aw, 50, !on, on ? 'well' : hv ? 'g13' : 'g12', on ? 'wellLine' : 'white', 'g6'); G.frame(x - 1, y - 1, aw + 2, 52, on ? 'amber' : 'g5');
    G.algoArt(al, x + 4, y + 4, aw - 8, 42, on ? 'wellText' : 'g3', on ? 'amber' : 'select', pt.ops.map(o => o.type !== 'OFF'));
    K.region(x, y, aw, 50, { id: 'snd.alg' + i, cursor: 'finger', tip: (i + 1) + ' ' + al.name + ': ' + (D.ALGO_TIP[i] || ''), click: () => { pt.algo = i; }, dbl: () => { pt.algo = 11; } });
  });
  y += 56;
  // ---- the four operators
  const voiceH = 112, oh = c.y + c.h - voiceH - 6 - y;
  const oc = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr', '1fr'], 6);
  oc.forEach(([x, w], k) => opColumn(pt, k, x, y, w, oh, A));
  voice(tr, pt, c.x + 6, c.y + c.h - voiceH, c.w - 12, voiceH, drum);
}

function setPatch(tr, p) { if (tr.mode === 3) tr.kit[U.pad] = Object.assign(p, { note: tr.kit[U.pad] ? tr.kit[U.pad].note : 36 + U.pad }); else tr.patch = p; D.normalize(M.song); K.say('Loaded ' + p.name); }
function setMode(tr, m) {
  if (m === 3 && !tr.kit) tr.kit = V.INIT.kit();
  if (m === 1 && tr.mode !== 1 && tr.patch && !tr.patch.glide) tr.patch.glide = 0;
  tr.mode = m; U.pad = 0; K.say(tr.name + ' is now ' + D.MODE_NAME(m));
}
function presetItems(tr, pt) {
  const all = (L.presets.patches || []).filter(p => p.cat !== 'INIT' || true), user = (L.user.patches || []).map(u => { try { return Object.assign({ cat: 'USER' }, JSON.parse(u.json)); } catch (e) { return null; } }).filter(Boolean);
  const items = [{ label: 'INIT', icon: 'init', tip: 'A plain saw, everything else off', act: () => setPatch(tr, D.initPatch()) }];
  const cats = {}; for (const p of all.concat(user)) if (p.patch) (cats[p.cat || 'OTHER'] = cats[p.cat || 'OTHER'] || []).push(p);
  for (const cat of Object.keys(cats)) { items.push({ sep: true, label: cat }); for (const p of cats[cat]) items.push({ label: p.name, hint: cat === 'USER' ? 'USER' : '', tip: 'Load ' + p.name + ' (' + cat + ')', act: () => setPatch(tr, L.patchFrom(p)) }); }
  return items;
}
function kitItems(tr) {
  const items = [{ label: 'INIT KIT', icon: 'init', tip: 'Eight plain pads', act: () => { tr.kit = V.INIT.kit(); D.normalize(M.song); K.say('Init kit'); } }];
  for (const k of (L.presets.kits || []).filter(k => k.kit)) items.push({ label: k.name, hint: k.cat || '', tip: 'Load the ' + k.name + ' kit', act: () => { tr.kit = k.kit.map(p => M.patch(V.clone(p))); while (tr.kit.length < 8) tr.kit.push(D.initPatch()); D.normalize(M.song); K.say('Loaded ' + k.name); } });
  return items;
}

// ======================================================================= an operator
function opColumn(pt, k, x, y, w, h, A) {
  const op = pt.ops[k], t = op.type || 'OFF', heard = A.out.includes(k), sel = U.op === k;
  const tc = 'op' + t;
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'face'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g5');
  G.fill(x + 1, y + 1, w - 2, 18, t === 'OFF' ? 'g6' : tc);
  K.label('op.t' + k, x + 6, y + 10, w - 60, OPN[k] + ' · ' + t + (t !== 'OFF' ? (heard ? ' · HEARD' : ' · MOD') : ''), 'ink', 'head');
  K.region(x + 1, y + 1, w - 50, 18, { id: 'op.sel' + k, tip: 'Operator ' + OPN[k] + (heard ? ': you hear it' : ': it modulates others') + '. Click to select it', click: () => { U.op = k; } });
  K.button('op.init' + k, x + w - 44, y + 3, 19, 14, { icon: 'init', tip: 'Init this operator', click: () => { pt.ops[k] = Object.assign(D.initOp(), { type: t === 'OFF' ? 'OFF' : t }); }, flat: true });
  K.button('op.copy' + k, x + w - 22, y + 3, 19, 14, { icon: 'dup', tip: 'Copy this operator to the next one', click: () => { pt.ops[(k + 1) % 4] = V.clone(op); K.say('Copied ' + OPN[k] + ' to ' + OPN[(k + 1) % 4]); }, flat: true });
  // the nine kinds, as icons
  const types = D.OPTYPES, tw = (w - 8) / types.length;
  types.forEach((ty, i) => K.button('op' + k + '.type' + i, x + 4 + i * tw, y + 22, tw - 2, 22, { icon: G.hasIcon('T_' + ty) ? 'T_' + ty : 'o' + ty, iconSize: 16, on: t === ty, col: 'ink', ink: 'white', inkOff: 'ink', face: 'g13', tip: D.OPTYPE_TIP[ty] || ty,
    click: () => { setType(op, ty); U.op = k; } }));
  const cy = y + 50, g = (row, half) => ({ x: x + 6 + (half === 1 ? (w - 12) / 2 + 3 : 0), y: cy + row * 22, w: half != null ? (w - 12) / 2 - 3 : w - 12, h: 18 });
  const F = (id, cell, o) => K.field('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, o);
  const S = (id, cell, o) => K.slider('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, Object.assign({ vw: 30 }, o));
  const Pk = (id, cell, o) => K.pick('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, o);
  const ratio = (row) => {
    if (op.fixed) F('hz', g(row, 0), { label: 'HZ', get: () => op.hz, set: v => { op.hz = v; }, min: 10, max: 8000, def: 440, tip: 'A fixed pitch, in hertz' });
    else Pk('ratio', g(row, 0), { label: 'x', opts: D.RATIOS.map(v => String(v)), get: () => op.ratio, set: v => { op.ratio = v; }, def: 3, tip: 'Frequency ratio to the note', cols: 2 });
    F('fine', g(row, 1), { label: 'FINE', get: () => op.fine || 0, set: v => { op.fine = v; }, min: -50, max: 50, def: 0, fmt: K.signed, tip: 'Fine tune, cents' });
  };
  const level = row => S('level', g(row), { label: 'LEVEL', lw: 42, get: () => op.level, set: v => { op.level = v; }, min: 0, max: 100, def: 100, col: tc, tip: heard ? 'Output level' : 'Modulation depth' });
  const uni = row => { F('uni', g(row, 0), { label: 'UNI', get: () => op.unison || 1, set: v => { op.unison = v; }, min: 1, max: 8, def: 1, tip: 'Unison: stacked copies' }); F('det', g(row, 1), { label: 'SPRD', get: () => op.detune || 0, set: v => { op.detune = v; }, min: 0, max: 100, def: 12, tip: 'How far the unison copies spread' }); };
  const panVel = row => { F('pan', g(row, 0), { label: 'PAN', get: () => op.pan || 0, set: v => { op.pan = v; }, min: -100, max: 100, def: 0, fmt: K.pan, tip: 'Pan' }); F('vel', g(row, 1), { label: 'VEL', get: () => op.vel == null ? 50 : op.vel, set: v => { op.vel = v; }, min: 0, max: 100, def: 50, tip: 'How much velocity changes the level' }); };
  switch (t) {
    case 'OFF': K.label('op.off' + k, x + 8, cy + 10, w - 16, 'Not in use: pick a kind', 'g5'); break;
    case 'OSC':
      Pk('wave', g(0), { label: 'WAVE', opts: D.WAVES.map(n => ({ label: n })), get: () => Math.min(op.wave || 0, 7), set: v => { op.wave = v; }, def: 0, tip: 'The wave' });
      waveThumb(x + w - 64, cy - 1, G.WAVE_FN[D.WAVES[Math.min(op.wave || 0, 7)]]);
      ratio(1); level(2);
      F('pw', g(3, 0), { label: 'PW', get: () => op.pw == null ? 50 : op.pw, set: v => { op.pw = v; }, min: 5, max: 95, def: 50, fmt: K.pct, tip: 'Pulse width' });
      F('fb', g(3, 1), { label: 'FB', get: () => op.fb || 0, set: v => { op.fb = v; }, min: 0, max: 100, def: 0, tip: 'Self-feedback' });
      uni(4); panVel(5); break;
    case 'FM':
      ratio(0); level(1);
      F('fb', g(2, 0), { label: 'FB', get: () => op.fb || 0, set: v => { op.fb = v; }, min: 0, max: 100, def: 0, tip: 'Feedback: from sine towards saw and noise, the DX way' });
      F('pos', g(2, 1), { label: 'SHAPE', get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 0, tip: 'Feedback shape' });
      K.toggle('op' + k + '.fixed', g(3, 0).x, g(3, 0).y, g(3, 0).w, 18, { label: 'FIXED', get: () => op.fixed, set: v => { op.fixed = v; }, tip: 'A fixed pitch instead of a ratio' });
      F('bend', g(3, 1), { label: 'BEND', get: () => op.bend || 0, set: v => { op.bend = v; }, min: -100, max: 100, def: 0, tip: 'Pitch bend from the mod envelope' });
      uni(4); panVel(5); break;
    case 'TABLE': {
      const sets = D.tableSets(M.song), names = sets.map(s => s.name), ti = Math.max(0, names.indexOf(op.table || 'SAW'));
      Pk('table', g(0), { label: 'SET', opts: sets.map(s => ({ label: s.name, icon: s.rom ? 'oTABLE' : 'pencil' })), get: () => ti, set: v => { op.table = names[v]; }, def: 0, tip: 'The wavetable set: ROM, or one you drew (USER)' });
      S('pos', g(1), { label: 'POS', lw: 42, get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 0, col: tc, tip: 'Position across the set' });
      const m = op.morph || {};
      K.toggle('op' + k + '.morph', g(2, 0).x, g(2, 0).y, g(2, 0).w, 18, { icon: 'smooth', label: 'MORPH', col: 'opTABLE', ink: 'ink', get: () => m.on, set: v => { op.morph = Object.assign(D.newMorph(), op.morph || {}, { on: v }); }, tip: 'Automorph: move through the frames by itself, in stages' });
      K.button('op' + k + '.edit', g(2, 1).x, g(2, 1).y, g(2, 1).w, 18, { icon: 'pencil', label: 'DRAW', tip: 'Open the TABLE page: draw frames and edit the morph', click: () => { U.op = k; U.table.set = ti; V.go('table'); } });
      ratio(3); level(4); uni(5); break; }
    case 'PD':
      Pk('wave', g(0), { label: 'SHAPE', opts: D.PD_SHAPES, get: () => Math.min(op.wave || 0, D.PD_SHAPES.length - 1), set: v => { op.wave = v; }, def: 0, tip: 'The phase-distortion shape, the CZ way' });
      S('pos', g(1), { label: 'DCW', lw: 42, get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 64, col: tc, tip: 'How much distortion (the DCW)' });
      ratio(2); level(3); uni(4); panVel(5); break;
    case 'PLUCK':
      Pk('wave', g(0), { label: 'EXCITE', opts: D.PLUCK_EXC, get: () => Math.min(op.wave || 0, 3), set: v => { op.wave = v; }, def: 0, tip: 'What plucks the string' });
      F('pos', g(1, 0), { label: 'BRIGHT', get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 80, tip: 'Brightness' });
      F('damp', g(1, 1), { label: 'DAMP', get: () => op.damp == null ? 50 : op.damp, set: v => { op.damp = v; }, min: 0, max: 100, def: 50, tip: 'Damping: how quickly the string dies' });
      ratio(2); level(3); panVel(4); break;
    case 'SAMPLE': {
      K.menuButton('op' + k + '.smp', g(0).x, g(0).y, g(0).w, 18, { icon: 'oSAMPLE', label: D.sampleLabel(op), menuW: 160, tip: 'Choose a sample from the library, by category', items: () => sampleCats(op) });
      Pk('rr', g(1), { label: 'PLAY', opts: M.RRMODES || ['ONE SAMPLE'], get: () => op.rrMode || 0, set: v => { op.rrMode = v; }, def: 1, tip: 'Round robin: which take each hit plays' });
      F('start', g(2, 0), { label: 'START', get: () => op.start || 0, set: v => { op.start = v; }, min: 0, max: 100, def: 0, fmt: K.pct, tip: 'Start point' });
      K.toggle('op' + k + '.rev', g(2, 1).x, g(2, 1).y, g(2, 1).w, 18, { label: 'REVERSE', get: () => op.rev, set: v => { op.rev = v; }, tip: 'Play backwards' });
      K.toggle('op' + k + '.kt', g(3, 0).x, g(3, 0).y, g(3, 0).w, 18, { label: 'KEYS', get: () => op.keytrack, set: v => { op.keytrack = v; }, tip: 'Pitch follows the keys (off: always at its own pitch)' });
      F('fine', g(3, 1), { label: 'FINE', get: () => op.fine || 0, set: v => { op.fine = v; }, min: -50, max: 50, def: 0, fmt: K.signed, tip: 'Fine tune' });
      level(4); panVel(5); break; }
    case 'VOICE':
      Pk('vt', g(0), { label: 'VOICE', opts: D.VOICE_TYPES, get: () => op.voiceType == null ? 1 : op.voiceType, set: v => { op.voiceType = v; }, def: 1, tip: 'The singer: BASS to SOPRANO, a ROBOT monotone, or a WHISPER' });
      F('choir', g(1, 0), { label: 'CHOIR', get: () => op.choir || 1, set: v => { op.choir = v; }, min: 1, max: 4, def: 1, tip: 'How many singers in the voice, 1 to 4' });
      Pk('harm', g(1, 1), { opts: D.HARMONY, get: () => op.harmony || 0, set: v => { op.harmony = v; }, def: 0, tip: 'What the choir sings: unison, octaves, fifths, a triad in the scale, or spread' });
      F('vowel', g(2, 0), { label: 'VOWEL', get: () => op.vowel || 0, set: v => { op.vowel = v; }, min: -100, max: 100, def: 0, fmt: K.signed, tip: 'Shift the vowels along the vowel arc' });
      F('cons', g(2, 1), { label: 'CONS', get: () => op.cons == null ? 100 : op.cons, set: v => { op.cons = v; }, min: 0, max: 100, def: 100, tip: 'Consonant strength' });
      F('breath', g(3, 0), { label: 'BREATH', get: () => op.breath || 0, set: v => { op.breath = v; }, min: 0, max: 100, def: 10, tip: 'Breath: aspiration noise' });
      K.button('op' + k + '.lyric', g(3, 1).x, g(3, 1).y, g(3, 1).w, 18, { icon: 'pVoice', label: 'LYRIC', tip: 'What it sings: the VOICE page', click: () => V.go('voice') });
      level(4); panVel(5); break;
    case 'DRUM':
      Pk('model', g(0), { label: 'MODEL', opts: D.DRUMS, get: () => Math.min(op.wave || 0, D.DRUMS.length - 1), set: v => { op.wave = v; }, def: 0, tip: 'The analog drum circuit', cols: 2 });
      F('pos', g(1, 0), { label: 'TONE', get: () => op.pos == null ? 64 : op.pos, set: v => { op.pos = v; }, min: 0, max: 127, def: 64, tip: 'Tone' });
      F('snap', g(1, 1), { label: 'SNAP', get: () => op.snap == null ? 50 : op.snap, set: v => { op.snap = v; }, min: 0, max: 100, def: 50, tip: 'Attack and noise' });
      F('tune', g(2, 0), { label: 'TUNE', get: () => op.fine || 0, set: v => { op.fine = v; }, min: -50, max: 50, def: 0, fmt: K.signed, tip: 'Tuning' });
      F('dec', g(2, 1), { label: 'DECAY', get: () => op.env.d, set: v => { op.env.d = v; }, min: 10, max: 3000, step: 10, def: 400, fmt: K.ms, tip: 'Decay' });
      level(3); panVel(4); break;
  }
  // the envelope
  if (t !== 'OFF') envBox(op.env, 'op' + k + '.env', x + 6, y + h - 82, w - 12, 78, tc);
}
function setType(op, ty) {
  op.type = ty;
  for (const [k, v] of Object.entries(D.opDefaults)) if (op[k] === undefined) op[k] = v;
  if (ty === 'TABLE' && !op.morph) op.morph = D.newMorph();
  if (ty === 'DRUM' && op.env) { op.env.a = 0; op.env.s = 0; }
  if (ty !== 'OSC' && ty !== 'PD' && ty !== 'PLUCK' && ty !== 'DRUM') return;
  if (ty === 'PLUCK' || ty === 'DRUM') op.wave = Math.min(op.wave || 0, ty === 'PLUCK' ? 3 : 11);
}
function sampleCats(op) {
  const groups = D.sampleGroups();
  return D.sampleCats().map(cat => ({ label: cat, icon: 'folder', hint: String(groups.filter(g => g.cat === cat).length), tip: 'Instruments in ' + cat, act: () => {
    const list = groups.filter(g => g.cat === cat);
    const opts = list.map(g => ({ label: g.group, icon: 'oSAMPLE', hint: g.zones > 1 ? g.zones + 'Z' : '', tip: g.group + ': ' + D.keyRange(g) }));
    if (!opts.length) opts.push({ label: 'NONE HERE', disabled: true });
    K.openMenu('op.smpl', K.mouse.x - 60, K.mouse.y, 190, opts, list.findIndex(g => g.group === D.sampleLabel(op)), i => { if (list[i]) op.sample = D.sampleValue(list[i]); });
  } })).concat([{ sep: true }, { label: 'THE LIBRARY…', icon: 'pSample', tip: 'Open the SAMPLE page: search and listen', act: () => { const g = D.groupOf(op); if (g) { U.sample.cat = g.cat; U.sample.sel = g.group; } V.go('sample'); } }]);
}
function waveThumb(x, y, fn) { if (!fn) return; }
// an envelope: the shape, and its four times
function envBox(e, id, x, y, w, h, col) {
  const gh = h - 46;
  G.well(x, y, w, gh, 'well');
  const tot = e.a + e.d + e.r + 300, sx = v => x + 2 + v / tot * (w - 4), top = y + 3, bot = y + gh - 2, sy = bot - (bot - top) * e.s / 100;
  const pts = [[x + 2, bot], [sx(e.a), top], [sx(e.a + e.d), sy], [sx(e.a + e.d + 300), sy], [sx(tot), bot]];
  G.alpha(0.45); G.poly(pts.concat([[x + 2, bot]]), null, 1, true, col); G.alpha(1);
  G.poly(pts, 'wellHi', 1.5);
  K.region(x, y, w, gh, { id: id + '.g', tip: 'The envelope: attack, decay, sustain and release. Set them below' });
  const cs = K.cols(x, w, ['1fr', '1fr'], 6);
  K.field(id + '.a', cs[0][0], y + gh + 4, cs[0][1], 18, { label: 'A', lw: 14, get: () => e.a, set: v => { e.a = v; }, min: 0, max: 10000, step: 1, def: 2, fmt: K.ms, tip: 'Attack time' });
  K.field(id + '.d', cs[1][0], y + gh + 4, cs[1][1], 18, { label: 'D', lw: 14, get: () => e.d, set: v => { e.d = v; }, min: 1, max: 10000, step: 1, def: 400, fmt: K.ms, tip: 'Decay time' });
  K.field(id + '.s', cs[0][0], y + gh + 26, cs[0][1], 18, { label: 'S', lw: 14, get: () => e.s, set: v => { e.s = v; }, min: 0, max: 100, def: 80, fmt: K.pct, tip: 'Sustain level' });
  K.field(id + '.r', cs[1][0], y + gh + 26, cs[1][1], 18, { label: 'R', lw: 14, get: () => e.r, set: v => { e.r = v; }, min: 1, max: 10000, step: 1, def: 300, fmt: K.ms, tip: 'Release time' });
}
V.envBox = envBox;

// ======================================================================= the voice
function voice(tr, pt, x, y, w, h, drum) {
  const r = K.panel(x, y, w, h, 'VOICE · GLIDE · FILTER · DAC', { col: 'g3', icon: 'pSound' });
  const g = K.grid(r.x, r.y, r.w, r.h, 5, 3, 16);
  const F = (id, c, o) => K.field('v.' + id, c.x, c.y, c.w, 18, o), Pk = (id, c, o) => K.pick('v.' + id, c.x, c.y, c.w, 18, o), S = (id, c, o) => K.slider('v.' + id, c.x, c.y, c.w, 18, o);
  F('glide', g(0, 0), { label: 'GLIDE', lw: 50, get: () => pt.glide || 0, set: v => { pt.glide = v; }, min: 0, max: 1000, step: 5, def: 0, fmt: K.ms, tip: 'Glide (portamento) time' });
  Pk('gmode', g(0, 1), { label: 'WHEN', lw: 50, opts: D.GLIDE_MODES.map((s, i) => ({ label: s, icon: i === 2 ? 'slide' : 'smooth' })), get: () => pt.glideMode || 0, set: v => { pt.glideMode = v; }, def: 0, tip: 'ALWAYS, LEGATO (overlapping notes only) or SLIDE (notes marked slide, 303)' });
  F('accent', g(0, 2), { label: 'ACCENT', lw: 50, get: () => pt.accent == null ? 50 : pt.accent, set: v => { pt.accent = v; }, min: 0, max: 100, def: 50, fmt: K.pct, tip: 'Accent: louder, the filter envelope deeper and shorter' });
  Pk('filter', g(1, 0), { label: 'FILTER', lw: 50, opts: D.FILTERS, get: () => pt.filter || 0, set: v => { pt.filter = v; }, def: 1, tip: 'Filter type' });
  S('cut', g(1, 1), { label: 'CUT', lw: 34, vw: 28, get: () => pt.cut, set: v => { pt.cut = v; }, min: 0, max: 127, def: 110, col: 'amber', tip: 'Cutoff' });
  S('res', g(1, 2), { label: 'RES', lw: 34, vw: 28, get: () => pt.res, set: v => { pt.res = v; }, min: 0, max: 100, def: 10, col: 'amber', tip: 'Resonance' });
  F('fenv', g(2, 0), { label: 'ENV', lw: 50, get: () => pt.fenv || 0, set: v => { pt.fenv = v; }, min: -100, max: 100, def: 0, fmt: K.signed, tip: 'Filter envelope amount (the mod envelope)' });
  F('drive', g(2, 1), { label: 'DRIVE', lw: 50, get: () => pt.drive || 0, set: v => { pt.drive = v; }, min: 0, max: 100, def: 0, tip: 'Drive into the filter' });
  F('key', g(2, 2), { label: 'KEY', lw: 50, get: () => pt.keytrack || 0, set: v => { pt.keytrack = v; }, min: 0, max: 100, def: 30, fmt: K.pct, tip: 'Filter key tracking' });
  S('level', g(3, 0), { label: 'LEVEL', lw: 42, vw: 28, get: () => pt.level, set: v => { pt.level = v; }, min: 0, max: 100, def: 90, tip: 'Voice level' });
  F('width', g(3, 1), { label: 'WIDE', lw: 50, get: () => pt.width || 0, set: v => { pt.width = v; }, min: 0, max: 100, def: 30, fmt: K.pct, tip: 'Stereo width' });
  Pk('panmode', g(3, 2), { label: 'PAN', lw: 50, opts: M.PANMODES || ['CENTRE'], get: () => pt.panMode || 0, set: v => { pt.panMode = v; }, def: 0, tip: 'How voices spread' });
  F('bits', g(4, 0), { label: 'BITS', lw: 50, get: () => pt.bits || 16, set: v => { pt.bits = v; }, min: 8, max: 16, def: 16, tip: 'The DAC: 8 to 16 bits' });
  Pk('rate', g(4, 1), { label: 'RATE', lw: 50, opts: D.DAC_RATES, get: () => pt.rate || 0, set: v => { pt.rate = v; }, def: 0, tip: "The DAC's sample rate: a choice of grit" });
  if (drum) F('choke', g(4, 2), { label: 'CHOKE', lw: 50, get: () => pt.choke || 0, set: v => { pt.choke = v; }, min: 0, max: 4, def: 0, tip: 'Choke group: pads in the same group cut each other off (hats)' });
  else F('age', g(4, 2), { label: 'AGE', lw: 50, get: () => pt.age || 0, set: v => { pt.age = v; }, min: 0, max: 100, def: 0, tip: 'Age: drift, wobble and noise, as if the chip were old' });
}
})();
