// STELLATE 88 page: SOUND. One voice of the ISD-88, made calm: the algorithm as one small
// picture you click to choose from all twelve; four operators as four simple cards (the kind as a
// coloured picture, its one most important control, its level and its envelope, the rest under
// MORE); and the voice: glide and accent, the filter, the DAC.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const OPN = ['A', 'B', 'C', 'D'];
V.add({ key: 'sound', name: 'SOUND', icon: 'pSound', tip: 'The sound of the track: algorithm, four operators of nine kinds, glide, filter', draw });
U.opMore = U.opMore || [0, 0, 0, 0];

// ======================================================================= pop-overs (shared with TABLE)
// One small window over the page, open until a choice or a click outside it.
V.pop = null;
V.popToggle = id => { V.pop = V.pop === id ? null : id; };
V.popover = (id, x, y, w, h, title, body) => {
  if (V.pop !== id) return null;
  const CR = V.CR; x = K.clamp(Math.round(x), CR.x + 4, CR.x + CR.w - w - 6); y = K.clamp(Math.round(y), CR.y + 4, CR.y + CR.h - h - 6);
  K.region(CR.x, CR.y, CR.w, CR.h, { id: 'pop.away', tip: 'Click outside to close', click: () => { V.pop = null; } });
  const r = K.panel(x, y, w, h, title, { col: 'g2', icon: 'more16' });
  K.region(x, y, w, h, { id: 'pop.bg', tip: title });
  body(r);
  return r;
};

function draw(r) {
  const tr = V.tr(), drum = tr.mode === 3, pt = V.patch();
  const c = V.header(r, 'SOUND', 'pSound', G.tc(U.track, 'd'));
  // ---- the header: the sound's name, presets (a kit on a drum track), init, keep, the track's mode
  const hx = r.x + 140, hy = r.y + 4;
  K.textField('snd.name', hx, hy, 140, 18, { get: () => pt.name, set: v => { pt.name = v; }, max: 14, tip: 'The sound\'s name: click to rename it' });
  if (drum) K.menuButton('snd.preset', hx + 146, hy, 84, 18, { icon: 'mDRUMS', label: 'KITS', menuW: 200, tip: 'Load a whole drum kit: all eight pads', items: () => kitItems(tr) });
  else K.menuButton('snd.preset', hx + 146, hy, 84, 18, { icon: 'star', label: 'PRESET', menuW: 220, tip: 'Load a preset sound (by category)', items: () => presetItems(tr, pt) });
  K.button('snd.init', hx + 236, hy, 60, 18, { icon: 'init', label: 'INIT', tip: drum ? 'Init this pad: a plain saw, everything else off' : 'Init: a plain saw, everything else off', click: () => setPatch(tr, D.initPatch()) });
  K.button('snd.save', hx + 302, hy, 60, 18, { icon: 'save', label: 'KEEP', tip: 'Keep this sound as a user preset', click: () => K.prompt('KEEP SOUND', 'A name for the preset:', pt.name, n => L.saveUser('patches', n, { name: n, cat: 'USER', patch: V.clone(Object.assign({}, pt, { name: n })) }).then(() => K.say('Kept ' + n))) });
  K.seg('snd.mode', r.x + r.w - 236, hy, 230, 18, { opts: [{ label: 'POLY', icon: 'mPOLY', tip: 'Poly: chords, up to eight voices' }, { label: 'MONO', icon: 'mMONO', tip: 'Mono: one note at a time, with glide (303)' }, { label: 'DRUMS', icon: 'mDRUMS', tip: 'Drums: eight pads, each its own sound' }],
    get: () => tr.mode === 3 ? 2 : tr.mode === 0 ? 0 : 1, set: i => setMode(tr, [0, 1, 3][i]), col: 'amber', ink: 'ink' });
  let y = c.y;
  if (drum) { // the pads, and the selected pad's sound (drum sounds only)
    const cs = K.cols(c.x + 6, c.w - 12, Array(8).fill('1fr').concat([116]), 4);
    cs.slice(0, 8).forEach(([x, w], i) => K.button('snd.pad' + i, x, y, w, 20, { label: (i + 1) + ' ' + (tr.kit[i] ? tr.kit[i].name : ''), on: U.pad === i, col: G.TRACK[U.track % 8], ink: 'ink', tip: 'Edit pad ' + (i + 1) + '. It plays MIDI note ' + (36 + i) + ' (C1 and up)',
      click: () => { U.pad = i; M.liveNoteOn(U.track, 36 + i, 110); setTimeout(() => M.liveNoteOff(U.track, 36 + i), 150); } }));
    const [px, pw] = cs[8];
    K.menuButton('snd.padsnd', px, y, pw, 20, { icon: 'oDRUM', label: 'PAD SOUND', menuW: 220, tip: 'A drum sound for pad ' + (U.pad + 1) + ', from the kits', items: () => padItems(tr) });
    y += 26;
  }
  // ---- the algorithm: one small picture; click it for all twelve
  const A = D.ALGOS[pt.algo] || D.ALGOS[0], kinds = pt.ops.map(o => o.type || 'OFF');
  const ax = c.x + 6, aw = 84, ah = 46, hv = K.isHover('snd.algo'), open = V.pop === 'algos';
  G.bevel(ax, y, aw, ah, !open, open ? 'g13' : hv ? 'white' : 'g12', 'white', 'g6'); G.frame(ax - 1, y - 1, aw + 2, ah + 2, hv || open ? 'ink' : 'g5');
  G.algoArt(A, ax + 6, y + 4, aw - 12, ah - 8, { kinds });
  K.region(ax, y, aw, ah, { id: 'snd.algo', cursor: 'finger', tip: 'Algorithm ' + (pt.algo + 1) + ', ' + A.name + ': click to choose from all twelve', click: () => V.popToggle('algos') });
  K.label('snd.algn', ax + aw + 10, y + 12, 300, (pt.algo + 1) + ' · ' + A.name, 'ink', 'head');
  K.label('snd.algt', ax + aw + 10, y + 28, c.w - aw - 30, D.ALGO_TIP[pt.algo] || '', 'g4', 'ui');
  K.label('snd.algo.h', ax + aw + 10, y + 40, 300, A.out.map(i => OPN[i]).join(' ') + (A.out.length > 1 ? ' ARE HEARD' : ' IS HEARD'), 'g5', 'small');
  y += ah + 8;
  // ---- the four operators, as cards
  const voiceH = 112, oh = c.y + c.h - voiceH - 8 - y;
  const oc = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr', '1fr'], 8);
  oc.forEach(([x, w], k) => opCard(tr, pt, k, x, y, w, oh, A));
  voice(tr, pt, c.x + 6, c.y + c.h - voiceH, c.w - 12, voiceH, drum);
  // ---- the pop-overs, over everything
  V.popover('algos', ax, y - 4, 4 * 104 + 16, 3 * 72 + 34, 'ALGORITHM: WHO MODULATES WHOM', p => {
    D.ALGOS.forEach((al, i) => {
      const tx = p.x + (i % 4) * 104, ty = p.y + Math.floor(i / 4) * 72, on = pt.algo === i, h2 = K.isHover('snd.alg' + i);
      G.bevel(tx, ty, 100, 68, !on, on ? 'g13' : h2 ? 'white' : 'g12', 'white', 'g6'); G.frame(tx - 1, ty - 1, 102, 70, on ? 'amber' : h2 ? 'ink' : 'g6', on ? 2 : 1);
      G.algoArt(al, tx + 10, ty + 4, 80, 46, { kinds });
      K.label('snd.algl' + i, tx + 4, ty + 60, 92, (i + 1) + ' ' + al.name, 'ink', 'small', 'center');
      K.region(tx, ty, 100, 68, { id: 'snd.alg' + i, cursor: 'finger', tip: (i + 1) + ' ' + al.name + ': ' + (D.ALGO_TIP[i] || ''), click: () => { pt.algo = i; V.pop = null; }, dbl: () => { pt.algo = 11; V.pop = null; } });
    });
  });
  for (let k = 0; k < 4; ++k) {
    const [x] = oc[k], op = pt.ops[k];
    V.popover('kind' + k, x, y + 44, 3 * 72 + 16, 3 * 62 + 34, 'OPERATOR ' + OPN[k] + ' IS…', p => {
      D.OPTYPES.forEach((ty, i) => {
        const tx = p.x + (i % 3) * 72, tyy = p.y + Math.floor(i / 3) * 62, on = (op.type || 'OFF') === ty, h2 = K.isHover('op' + k + '.type' + i);
        G.bevel(tx, tyy, 68, 58, !on, on ? 'g13' : h2 ? 'white' : 'g12', 'white', 'g6'); G.frame(tx - 1, tyy - 1, 70, 60, on ? 'amber' : h2 ? 'ink' : 'g6', on ? 2 : 1);
        G.icon('T_' + ty, tx + 18, tyy + 5, 'ink', null, 32);
        K.label('op' + k + '.tyl' + i, tx + 2, tyy + 48, 64, ty, 'ink', 'small', 'center');
        K.region(tx, tyy, 68, 58, { id: 'op' + k + '.type' + i, cursor: 'finger', tip: D.OPTYPE_TIP[ty] || ty, click: () => { setType(op, ty); U.op = k; V.pop = null; } });
      });
    });
  }
}

function setPatch(tr, p) { if (tr.mode === 3) tr.kit[U.pad] = Object.assign(p, { note: tr.kit[U.pad] ? tr.kit[U.pad].note : 36 + U.pad }); else tr.patch = p; D.normalize(M.song); K.say('Loaded ' + p.name); }
function setMode(tr, m) {
  if (m === 3 && !tr.kit) tr.kit = V.INIT.kit();
  if (m === 1 && tr.mode !== 1 && tr.patch && !tr.patch.glide) tr.patch.glide = 0;
  tr.mode = m; U.pad = 0; K.say(tr.name + ' is now ' + D.MODE_NAME(m));
}
// POLY and MONO: the patches by category (never a kit)
function presetItems(tr, pt) {
  const all = L.presets.patches || [], user = (L.user.patches || []).map(u => { try { return Object.assign({ cat: 'USER' }, JSON.parse(u.json)); } catch (e) { return null; } }).filter(Boolean);
  const items = [{ label: 'INIT', icon: 'init', tip: 'A plain saw, everything else off', act: () => setPatch(tr, D.initPatch()) }];
  const cats = {}; for (const p of all.concat(user)) if (p.patch && p.cat !== 'INIT') (cats[p.cat || 'OTHER'] = cats[p.cat || 'OTHER'] || []).push(p);
  for (const cat of Object.keys(cats)) { items.push({ sep: true, label: cat }); for (const p of cats[cat]) items.push({ label: p.name, hint: cat === 'USER' ? 'USER' : '', tip: 'Load ' + p.name + ' (' + cat + ')', act: () => setPatch(tr, L.patchFrom(p)) }); }
  return items;
}
// DRUMS: whole kits, all eight pads at once
function kitItems(tr) {
  const items = [{ label: 'INIT KIT', icon: 'init', tip: 'Eight plain pads', act: () => { tr.kit = V.INIT.kit(); U.pad = 0; D.normalize(M.song); K.say('Init kit'); } }];
  for (const k of (L.presets.kits || []).filter(k => k.kit && k.name !== 'INIT KIT')) items.push({ label: k.name, icon: 'mDRUMS', hint: k.cat || '', tip: 'Load the ' + k.name + ' kit: all eight pads', act: () => loadKit(tr, k) });
  return items;
}
function loadKit(tr, k) {
  tr.kit = k.kit.slice(0, 8).map((p, i) => Object.assign(M.patch(V.clone(p)), { note: p.note != null ? p.note : 36 + i }));
  while (tr.kit.length < 8) tr.kit.push(Object.assign(D.initPatch(), { note: 36 + tr.kit.length }));
  U.pad = 0; D.normalize(M.song); K.say('Loaded the ' + k.name + ' kit');
}
V.loadKit = loadKit;
// a pad: drum sounds only, the pads of every kit
function padItems(tr) {
  const items = [];
  for (const k of (L.presets.kits || []).filter(k => k.kit && k.name !== 'INIT KIT')) {
    items.push({ sep: true, label: k.name });
    k.kit.forEach(p => items.push({ label: p.name || 'PAD', icon: 'oDRUM', tip: 'Pad ' + (U.pad + 1) + ' plays ' + (p.name || 'this') + ' from the ' + k.name + ' kit', act: () => setPatch(tr, M.patch(V.clone(p))) }));
  }
  if (!items.length) items.push({ label: 'NO KITS LOADED', disabled: true });
  return items;
}

// ======================================================================= an operator, as a card
// The front: its kind (a coloured picture: click it to change the kind), the one control that
// matters most, its level and its envelope. MORE turns the card over to the rest.
function opCard(tr, pt, k, x, y, w, h, A) {
  const op = pt.ops[k], t = op.type || 'OFF', heard = A.out.includes(k), sel = U.op === k, more = !!U.opMore[k] && t !== 'OFF';
  const tc = 'op' + t;
  G.fill(x + 3, y + 3, w, h, 'black');
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'face'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g5');
  // the head: the kind
  G.fill(x + 1, y + 1, w - 2, 42, t === 'OFF' ? 'g9' : tc); G.fill(x + 1, y + 43, w - 2, 1, 'ink');
  const kh = K.isHover('op' + k + '.kind') || V.pop === 'kind' + k;
  G.bevel(x + 4, y + 4, 36, 36, !(V.pop === 'kind' + k), kh ? 'white' : 'g12', 'white', 'g6'); G.frame(x + 3, y + 3, 38, 38, kh ? 'ink' : 'g5');
  G.icon('T_' + t, x + 6, y + 6, 'ink', null, 32);
  K.region(x + 3, y + 3, 38, 38, { id: 'op' + k + '.kind', cursor: 'finger', tip: 'Operator ' + OPN[k] + ' is ' + t + ': click to choose its kind', click: () => { U.op = k; V.popToggle('kind' + k); } });
  K.label('op.t' + k, x + 48, y + 14, w - 96, OPN[k] + ' · ' + t, 'ink', 'head');
  K.label('op.h' + k, x + 48, y + 30, w - 96, t === 'OFF' ? 'EMPTY' : heard ? 'YOU HEAR IT' : 'IT MODULATES', 'ink', 'small');
  K.region(x + 44, y + 1, w - 92, 42, { id: 'op.sel' + k, tip: 'Operator ' + OPN[k] + (heard ? ': you hear it' : ': it modulates others') + '. Click to select it', click: () => { U.op = k; } });
  K.button('op.init' + k, x + w - 44, y + 5, 19, 16, { icon: 'init', tip: 'Init this operator', click: () => { pt.ops[k] = Object.assign(D.initOp(), { type: t }); setType(pt.ops[k], t); }, flat: true });
  K.button('op.copy' + k, x + w - 22, y + 5, 19, 16, { icon: 'dup', tip: 'Copy this operator to the next one', click: () => { pt.ops[(k + 1) % 4] = V.clone(op); K.say('Copied ' + OPN[k] + ' to ' + OPN[(k + 1) % 4]); }, flat: true });
  const bx = x + 6, bw = w - 12, by = y + 50, foot = y + h - 24;
  if (t === 'OFF') {
    const lines = G.wrap('Nothing is plugged in. Click the socket to choose what this operator is.', bw - 8, 'ui');
    lines.forEach((l, i) => K.label('op.off' + k + '.' + i, bx + 4, by + 14 + i * 14, bw - 8, l, 'g4'));
    K.button('op' + k + '.choose', bx, by + 20 + lines.length * 14, bw, 22, { icon: 'T_OSC', iconSize: 16, label: 'CHOOSE A KIND', tip: 'Choose what operator ' + OPN[k] + ' is: nine kinds', click: () => { U.op = k; V.popToggle('kind' + k); } });
    return;
  }
  if (!more) front(tr, op, k, bx, by, bw, foot - 6 - by, heard, tc);
  else back(op, k, bx, by, bw, heard, tc);
  K.button('op' + k + '.more', bx, foot, bw, 18, { icon: more ? 'left' : 'more16', iconSize: more ? 12 : 16, label: more ? 'BACK' : 'MORE', tip: more ? 'Back to the simple card' : 'Everything else about operator ' + OPN[k] + ': tuning, unison, pan…', click: () => { U.opMore[k] = more ? 0 : 1; U.op = k; } });
}
// the one control that matters most, per kind
function mainControl(tr, op, k, x, y, w) {
  const t = op.type, id = 'op' + k + '.', Pk = (n, o) => K.pick(id + n, x, y, w - 44, 18, o);
  const thumb = fn => { G.well(x + w - 38, y, 38, 18); if (fn) G.waveArt(fn, x + w - 36, y + 2, 34, 14, 'wellText'); };
  switch (t) {
    case 'OSC': Pk('wave', { opts: D.WAVES.map(n => ({ label: n })), get: () => Math.min(op.wave || 0, 7), set: v => { op.wave = v; }, def: 0, tip: 'The wave' }); thumb(G.WAVE_FN[D.WAVES[Math.min(op.wave || 0, 7)]]); break;
    case 'FM': K.pick(id + 'ratio', x, y, w, 18, { label: 'RATIO', opts: D.RATIOS.map(v => 'x ' + v), get: () => op.ratio, set: v => { op.ratio = v; }, def: 3, tip: 'Its pitch, as a ratio to the note: x 1 is the note, x 2 an octave up', cols: 2 }); break;
    case 'TABLE': {
      const sets = D.tableSets(M.song), names = sets.map(s => s.name), ti = Math.max(0, names.indexOf(op.table || 'SAW')), set = sets[ti];
      Pk('table', { opts: sets.map(s => ({ label: s.name, icon: s.rom ? 'oTABLE' : 'pencil' })), get: () => ti, set: v => { op.table = names[v]; }, def: 0, tip: 'The wavetable set: ROM, or one you drew (USER)' });
      const f = set && set.frames.length ? set.frames[Math.min(set.frames.length - 1, Math.round((op.pos || 0) / 127 * (set.frames.length - 1)))] : null;
      thumb(f ? p => f[Math.floor(p * 255.99)] : null);
      K.region(x + w - 38, y, 38, 18, { id: id + 'totable', cursor: 'finger', tip: 'Open the TABLE page: see it in 3D, draw it, automorph it', click: () => { U.op = k; U.table.set = ti; V.go('table'); } });
      break; }
    case 'PD': Pk('wave', { opts: D.PD_SHAPES, get: () => Math.min(op.wave || 0, D.PD_SHAPES.length - 1), set: v => { op.wave = v; }, def: 0, tip: 'The phase-distortion shape, the CZ way' }); thumb(p => Math.sin(2 * Math.PI * (p < 0.2 ? p / 0.2 * 0.5 : 0.5 + (p - 0.2) / 0.8 * 0.5))); break;
    case 'PLUCK': K.pick(id + 'wave', x, y, w, 18, { label: 'PLUCK', opts: D.PLUCK_EXC, get: () => Math.min(op.wave || 0, 3), set: v => { op.wave = v; }, def: 0, tip: 'What plucks the string' }); break;
    case 'SAMPLE': K.menuButton(id + 'smp', x, y, w, 18, { icon: 'oSAMPLE', label: D.sampleLabel(op), menuW: 160, tip: 'Choose a sample from the library, by category', items: () => sampleCats(op) }); break;
    case 'VOICE': {
      const words = String(tr.lyric || '').trim();
      K.button(id + 'lyric', x, y, w, 18, { icon: 'pVoice', label: words ? '“' + G.fit(words.toUpperCase(), w - 50, 'ui').replace(/…$/, '') + '”' : 'NO WORDS YET', tip: 'What it sings: the track\'s lyric, a word a note. Click to change it on the VOICE page', click: () => V.go('voice') });
      break; }
    case 'DRUM': K.pick(id + 'model', x, y, w, 18, { label: 'DRUM', opts: D.DRUMS, get: () => Math.min(op.wave || 0, D.DRUMS.length - 1), set: v => { op.wave = v; }, def: 0, tip: 'The analog drum circuit', cols: 2 }); break;
  }
}
function front(tr, op, k, x, y, w, h, heard, tc) {
  mainControl(tr, op, k, x, y, w);
  K.slider('op' + k + '.level', x, y + 24, w, 18, { label: 'LEVEL', lw: 44, vw: 28, get: () => op.level, set: v => { op.level = v; }, min: 0, max: 100, def: 100, col: tc, tip: heard ? 'How loud it is' : 'How much it modulates' });
  if (op.type === 'DRUM') {
    K.field('op' + k + '.dec', x, y + 48, w, 18, { label: 'DECAY', get: () => op.env.d, set: v => { op.env.d = v; }, min: 10, max: 3000, step: 10, def: 400, fmt: K.ms, tip: 'How long the drum rings' });
    drumPic(op, x, y + 72, w, h - 72, tc);
  } else envBox(op.env, 'op' + k + '.env', x, y + 50, w, h - 50, tc);
}
function drumPic(op, x, y, w, h, tc) { // a drum: its decay drawn as a curve
  if (h < 24) return;
  G.well(x, y, w, h);
  const d = op.env.d || 400, pts = [];
  for (let i = 0; i <= w - 4; ++i) { const tt = i / (w - 4) * 1500; pts.push([x + 2 + i, y + h - 3 - (h - 6) * Math.exp(-tt / (d * 0.35))]); }
  G.poly(pts.concat([[x + w - 2, y + h - 3], [x + 2, y + h - 3]]), null, 1, true, tc); G.poly(pts, 'wellHi', 1);
  K.region(x, y, w, h, { id: 'op.dpic', tip: 'The drum\'s decay' });
}
// the back of the card: everything else
function back(op, k, x, y, w, heard, tc) {
  const t = op.type, g = (row, half) => ({ x: x + (half === 1 ? w / 2 + 3 : 0), y: y + row * 22, w: half != null ? w / 2 - 3 : w, h: 18 });
  const F = (id, cell, o) => K.field('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, o);
  const Pk = (id, cell, o) => K.pick('op' + k + '.' + id, cell.x, cell.y, cell.w, cell.h, o);
  const T = (id, cell, o) => K.toggle('op' + k + '.' + id, cell.x, cell.y, cell.w, 18, o);
  let row = 0;
  const ratio = () => {
    if (op.fixed) F('hz', g(row, 0), { label: 'HZ', get: () => op.hz, set: v => { op.hz = v; }, min: 10, max: 8000, def: 440, tip: 'A fixed pitch, in hertz' });
    else if (t !== 'FM') Pk('ratio', g(row, 0), { label: 'x', opts: D.RATIOS.map(v => String(v)), get: () => op.ratio, set: v => { op.ratio = v; }, def: 3, tip: 'Frequency ratio to the note', cols: 2 });
    else T('fixed', g(row, 0), { label: 'FIXED', get: () => op.fixed, set: v => { op.fixed = v; }, tip: 'A fixed pitch instead of a ratio' });
    F('fine', g(row, 1), { label: 'FINE', get: () => op.fine || 0, set: v => { op.fine = v; }, min: -50, max: 50, def: 0, fmt: K.signed, tip: 'Fine tune, cents' }); row++;
  };
  const uni = () => { F('uni', g(row, 0), { label: 'UNI', get: () => op.unison || 1, set: v => { op.unison = v; }, min: 1, max: 8, def: 1, tip: 'Unison: stacked copies' }); F('det', g(row, 1), { label: 'SPRD', get: () => op.detune || 0, set: v => { op.detune = v; }, min: 0, max: 100, def: 12, tip: 'How far the unison copies spread' }); row++; };
  const panVel = () => { F('pan', g(row, 0), { label: 'PAN', get: () => op.pan || 0, set: v => { op.pan = v; }, min: -100, max: 100, def: 0, fmt: K.pan, tip: 'Pan' }); F('vel', g(row, 1), { label: 'VEL', get: () => op.vel == null ? 50 : op.vel, set: v => { op.vel = v; }, min: 0, max: 100, def: 50, tip: 'How much velocity changes the level' }); row++; };
  switch (t) {
    case 'OSC':
      F('pw', g(row, 0), { label: 'PW', get: () => op.pw == null ? 50 : op.pw, set: v => { op.pw = v; }, min: 5, max: 95, def: 50, fmt: K.pct, tip: 'Pulse width' });
      F('fb', g(row, 1), { label: 'FB', get: () => op.fb || 0, set: v => { op.fb = v; }, min: 0, max: 100, def: 0, tip: 'Self-feedback' }); row++;
      ratio(); uni(); panVel(); break;
    case 'FM':
      F('fb', g(row, 0), { label: 'FB', get: () => op.fb || 0, set: v => { op.fb = v; }, min: 0, max: 100, def: 0, tip: 'Feedback: from sine towards saw and noise, the DX way' });
      F('pos', g(row, 1), { label: 'SHAPE', get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 0, tip: 'Feedback shape' }); row++;
      ratio();
      F('bend', g(row), { label: 'BEND', get: () => op.bend || 0, set: v => { op.bend = v; }, min: -100, max: 100, def: 0, tip: 'Pitch bend from the mod envelope' }); row++;
      uni(); panVel(); break;
    case 'TABLE':
      K.slider('op' + k + '.pos', x, g(row).y, w, 18, { label: 'X', lw: 20, vw: 28, get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 0, col: tc, tip: 'Position across the set (X)' }); row++;
      K.toggle('op' + k + '.morph', g(row, 0).x, g(row, 0).y, g(row, 0).w, 18, { icon: 'bullseye', label: 'MORPH', col: 'opTABLE', ink: 'ink', get: () => op.morph && op.morph.on, set: v => { op.morph = Object.assign(D.newMorph(), op.morph || {}, { on: v }); }, tip: 'Automorph: move through the frames by itself. Draw the path on the TABLE page' });
      K.button('op' + k + '.edit', g(row, 1).x, g(row, 1).y, g(row, 1).w, 18, { icon: 'cube16', iconSize: 16, label: 'TABLE', tip: 'Open the TABLE page: see the set in 3D, draw frames, aim the automorph', click: () => { U.op = k; const sets = D.tableSets(M.song); U.table.set = Math.max(0, sets.findIndex(s => s.name === op.table)); V.go('table'); } }); row++;
      ratio(); uni(); panVel(); break;
    case 'PD':
      K.slider('op' + k + '.pos', x, g(row).y, w, 18, { label: 'DCW', lw: 34, vw: 28, get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 64, col: tc, tip: 'How much distortion (the DCW)' }); row++;
      ratio(); uni(); panVel(); break;
    case 'PLUCK':
      F('pos', g(row, 0), { label: 'BRIGHT', get: () => op.pos || 0, set: v => { op.pos = v; }, min: 0, max: 127, def: 80, tip: 'Brightness' });
      F('damp', g(row, 1), { label: 'DAMP', get: () => op.damp == null ? 50 : op.damp, set: v => { op.damp = v; }, min: 0, max: 100, def: 50, tip: 'Damping: how quickly the string dies' }); row++;
      ratio(); panVel(); break;
    case 'SAMPLE':
      Pk('rr', g(row), { label: 'PLAY', opts: M.RRMODES || ['ONE SAMPLE'], get: () => op.rrMode || 0, set: v => { op.rrMode = v; }, def: 1, tip: 'Round robin: which take each hit plays' }); row++;
      F('start', g(row, 0), { label: 'START', get: () => op.start || 0, set: v => { op.start = v; }, min: 0, max: 100, def: 0, fmt: K.pct, tip: 'Start point' });
      T('rev', g(row, 1), { label: 'REVERSE', get: () => op.rev, set: v => { op.rev = v; }, tip: 'Play backwards' }); row++;
      T('kt', g(row, 0), { label: 'KEYS', get: () => op.keytrack, set: v => { op.keytrack = v; }, tip: 'Pitch follows the keys (off: always at its own pitch)' });
      F('fine', g(row, 1), { label: 'FINE', get: () => op.fine || 0, set: v => { op.fine = v; }, min: -50, max: 50, def: 0, fmt: K.signed, tip: 'Fine tune' }); row++;
      panVel(); break;
    case 'VOICE':
      Pk('vt', g(row), { label: 'SINGER', opts: D.VOICE_TYPES, get: () => op.voiceType == null ? 1 : op.voiceType, set: v => { op.voiceType = v; }, def: 1, tip: 'The singer: BASS to SOPRANO, a ROBOT monotone, or a WHISPER' }); row++;
      F('choir', g(row, 0), { label: 'CHOIR', get: () => op.choir || 1, set: v => { op.choir = v; }, min: 1, max: 4, def: 1, tip: 'How many singers in the voice, 1 to 4' });
      Pk('harm', g(row, 1), { opts: D.HARMONY, get: () => op.harmony || 0, set: v => { op.harmony = v; }, def: 0, tip: 'What the choir sings: unison, octaves, fifths, a triad in the scale, or spread' }); row++;
      F('vowel', g(row, 0), { label: 'VOWEL', get: () => op.vowel || 0, set: v => { op.vowel = v; }, min: -100, max: 100, def: 0, fmt: K.signed, tip: 'Shift the vowels along the vowel arc' });
      F('cons', g(row, 1), { label: 'CONS', get: () => op.cons == null ? 100 : op.cons, set: v => { op.cons = v; }, min: 0, max: 100, def: 100, tip: 'Consonant strength' }); row++;
      F('breath', g(row, 0), { label: 'BREATH', get: () => op.breath || 0, set: v => { op.breath = v; }, min: 0, max: 100, def: 10, tip: 'Breath: aspiration noise' }); row++;
      panVel(); break;
    case 'DRUM':
      F('pos', g(row, 0), { label: 'TONE', get: () => op.pos == null ? 64 : op.pos, set: v => { op.pos = v; }, min: 0, max: 127, def: 64, tip: 'Tone' });
      F('snap', g(row, 1), { label: 'SNAP', get: () => op.snap == null ? 50 : op.snap, set: v => { op.snap = v; }, min: 0, max: 100, def: 50, tip: 'Attack and noise' }); row++;
      F('tune', g(row), { label: 'TUNE', get: () => op.fine || 0, set: v => { op.fine = v; }, min: -50, max: 50, def: 0, fmt: K.signed, tip: 'Tuning' }); row++;
      panVel(); break;
  }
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
// an envelope: its shape in pixels, and its four times
function envBox(e, id, x, y, w, h, col) {
  const gh = Math.max(20, h - 46);
  G.well(x, y, w, gh, 'well');
  const tot = e.a + e.d + e.r + 300, sx = v => Math.round(x + 2 + v / tot * (w - 5)), top = y + 3, bot = y + gh - 3, sy = Math.round(bot - (bot - top) * e.s / 100);
  const pts = [[x + 2, bot], [sx(e.a), top], [sx(e.a + e.d), sy], [sx(e.a + e.d + 300), sy], [sx(tot), bot]];
  for (let k = 1; k < 4; ++k) G.fill(x + Math.round(k * w / 4), y + 1, 1, gh - 2, 'wellLine');
  G.alpha(0.45); G.fillPoly(pts, col); G.alpha(1);
  G.poly(pts, 'wellHi', 1);
  for (const p of pts.slice(1, 4)) G.fill(p[0] - 1, p[1] - 1, 3, 3, 'wellHi');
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
