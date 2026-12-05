// STELLATE 88 page: PERFORM. Per track (a column each, the same width however many tracks; blank to the right): the
// mute pad, the pattern, and level, cutoff, resonance, drive, filter envelope, decay, age and the three sends, each a
// gesture smoothed in time (JUMP, STEP, a beat, a bar, two bars, four bars) by the engine. The master, the returns,
// the STUTTER. Scenes, with a bright + tile to keep what is playing as a new one.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits;
const clamp = K.clamp;
V.add({ key: 'perform', name: 'PERFORM', icon: 'pPerform', tip: 'Play the song live: mutes, filters, levels and sends, smoothed in time; scenes; REMIX', draw });
const rnd = (r, n) => Math.floor(r() * n);
const PARAMS = [
  { k: 'LEVEL', name: 'LEVEL', min: 0, max: 100, def: 80, tip: 'Track level' },
  { k: 'CUTOFF', name: 'CUTOFF', min: 0, max: 127, def: 110, tip: 'Filter cutoff' },
  { k: 'RES', name: 'RESO', min: 0, max: 100, def: 10, tip: 'Filter resonance' },
  { k: 'DRIVE', name: 'DRIVE', min: 0, max: 100, def: 0, tip: 'Drive' },
  { k: 'ENV', name: 'ENV', min: -100, max: 100, def: 0, tip: 'Filter envelope amount' },
  { k: 'DECAY', name: 'DECAY', min: 0, max: 100, def: 50, tip: 'Decay: shorter or longer notes (50 is as the sound is)' },
  { k: 'AGE', name: 'AGE', min: 0, max: 100, def: 0, tip: 'Age: drift and wobble' },
  { k: 'SENDA', name: 'SEND A', min: 0, max: 100, def: 0, tip: 'Send to effect A' },
  { k: 'SENDB', name: 'SEND B', min: 0, max: 100, def: 0, tip: 'Send to effect B' },
  { k: 'SENDC', name: 'SEND C', min: 0, max: 100, def: 0, tip: 'Send to effect C' },
];
const MASTER = [{ k: 'MASTER', name: 'OUT', col: 'g3' }, { k: 'RETURNA', name: 'RET A', col: 't3' }, { k: 'RETURNB', name: 'RET B', col: 't5' }, { k: 'RETURNC', name: 'RET C', col: 't6' }];
const COL = 38;
// the REMIX modes: [name, icon, colour, what it does]; lengths in bars
const REMIX = [['STUTTER', 'stutter', 't0', 'Repeats a slice, faster and faster'], ['SLOWDOWN', 'smooth', 't4', 'A tape stop: it slows to a halt'], ['SPEED UP', 'jump', 't1', 'A tape start: it winds up'],
  ['HALF TIME', 'down', 't5', 'Half speed, in time'], ['DOUBLE TIME', 'up', 't2', 'Double speed, in time'], ['REVERSE', 'left', 't6', 'Backwards'], ['SHUFFLE', 'random', 't3', 'The slices of the bar in another order'],
  ['SCRATCH', 'slide', 't7', 'Back and forth, by hand'], ['GATE', 'steps', 't3', 'A rhythmic gate'], ['BUILD', 'stairs', 't1', 'Rolls that tighten towards the drop'], ['ECHO OUT', 'loop', 't4', 'Echoes, and away'],
  ['FILTER DROP', 'fold', 't5', 'The filter closes, then opens on the one'], ['AUTO REMIX', 'dice', 'plus', 'The engine picks: a different remix each bar, from the seed']];
const LENS = ['1/4', '1/2', '1', '2', '4', '8'], LEN_BARS = [0.25, 0.5, 1, 2, 4, 8];
const RX = () => U.perform.remix;
// the engine's remix when it has one; else the stutter, for STUTTER (the others need the new engine)
function remixStart(mode) {
  const x = RX(); x.mode = mode; x.t0 = K.now(); x.bars = LEN_BARS[x.len];
  const o = { length: LEN_BARS[x.len], quant: 1, mix: x.mix, target: x.target, seed: x.seed, hold: !!x.hold };
  L.api('remix', mode, o).then(r => { if (r === null && mode === 'STUTTER') L.api('stutter', true, 2, x.mix); });
}
function remixStop() { const x = RX(); x.mode = null; L.api('remixStop'); L.api('stutter', false, 2, x.mix); } // a track's column: the width it has with sixteen tracks, always
const paramIndex = (t, k) => M.paramIndex ? M.paramIndex(t, k) : D.param(t, k);
const masterIndex = k => M.paramIndex ? M.paramIndex(-1, k) : D.MASTER_PARAMS[k];
const smoothNow = () => (M.song.perform && M.song.perform.smooth) || 'STEP';
// where a host parameter is in the song, and its value there
const pathOf = i => { const q = M.PARAMS[i]; return (q.track != null ? ['tracks', q.track] : []).concat(q.at); };
const valueOf = i => { const v = O.get(M.song, pathOf(i)); return v == null ? M.PARAMS[i].def : v; };
// a gesture (song version 3): the motion is captured over the time you move it. RECORD on (option flips it for one
// gesture): written, a value a step, into the track's current pattern as a lane of that destination, with the play
// mode (ONCE, LOOP, PING-PONG). RECORD off: a live motion, the engine plays it back ONCE (then holds), LOOPs or
// PING-PONGs in musical time (an engine without motions ramps to where you let go, smoothed as the page says)
const PLAYS = ['ONCE', 'LOOP', 'PINGPONG'];
const LANE_OF = { LEVEL: 'LEVEL', CUTOFF: 'CUTOFF', RES: 'RESONANCE', DRIVE: 'DRIVE', ENV: 'ENV', DECAY: 'DECAY', AGE: 'AGE', SENDA: 'SEND A', SENDB: 'SEND B', SENDC: 'SEND C' };
const stepMs = () => 60000 / (M.song.bpm || 120) / 4;
function gesture(i, value, final, smooth, a = {}) {
  const sm = smooth || (K.mouse.shift ? 'JUMP' : smoothNow()), q = M.PARAMS[i]; value = clamp(Math.round(value), q.min, q.max);
  const mo = U.perform.motion && U.perform.motion.param === i ? U.perform.motion : (U.perform.motion = { param: i, t0: K.now(), pts: [], step0: Math.floor((M.transport && M.transport.posSteps) || 0) });
  mo.pts.push([Math.round(K.now() - mo.t0), value]);
  U.perform.targets[i] = value;
  if (!final) return sm === 'JUMP' && !a.record ? (valueOf(i) === value ? [] : [O.set(pathOf(i), value)]) : [];
  delete U.perform.targets[i]; U.perform.motion = null;
  const record = a.record != null ? !!a.record : !!U.perform.record !== !!K.mouse.alt, play = PLAYS[a.play != null ? a.play : U.perform.play] || 'ONCE';
  if (record && q.track != null && LANE_OF[a.k]) return recordLane(q.track, LANE_OF[a.k], mo, q, play);
  if (M.engineV3 && M.call && mo.pts.length > 1) { M.call('motion', i, mo.pts, play); return []; }
  V.ramp(i, value, sm);
  return M.call ? (sm === 'JUMP' && valueOf(i) !== value ? [O.set(pathOf(i), value)] : []) : [O.set(pathOf(i), value)];
}
// the motion, quantised to steps, into the track's current pattern as a lane (from the step it started on)
function recordLane(t, dst, mo, q, play) {
  const tr = M.song.tracks[t], pi = tr.cur, pat = tr.patterns[pi], len = pat.len, j = pat.lanes.findIndex(l => l.dst === dst);
  const dur = mo.pts[mo.pts.length - 1][0], steps = Math.max(1, Math.min(len, Math.round(dur / stepMs()) + 1)), s0 = V.playing() ? mo.step0 % len : 0;
  const vals = j >= 0 ? pat.lanes[j].vals.slice() : Array(len).fill(-1);
  for (let k = 0; k < steps; ++k) { const tms = k * stepMs(); let v = mo.pts[0][1]; for (const [ms, x] of mo.pts) if (ms <= tms) v = x; vals[(s0 + k) % len] = clamp(Math.round((v - q.min) / (q.max - q.min) * 127), 0, 127); }
  const P = ['tracks', t, 'patterns', pi, 'lanes'];
  K.say('Recorded ' + dst + ' into ' + pat.name + ' (' + play + ')');
  return j >= 0 ? [O.set(P.concat(j, 'vals'), vals), O.set(P.concat(j, 'play'), play)] : [O.insert(P, pat.lanes.length, { dst, vals, play, on: 1 })];
}
const okTrack = (c, a) => !!c.s.tracks[a.t];
// recorded automation: the lanes a perform control writes, in the track's current pattern (what CLEAR takes away)
const PERF_DSTS = Object.values(LANE_OF);
const curPat = (c, t) => { const tr = c.s.tracks[t]; return tr ? tr.patterns[tr.cur] : null; };
const laneIdx = (c, t, k) => { const pat = curPat(c, t); return pat && LANE_OF[k] ? pat.lanes.findIndex(l => l.dst === LANE_OF[k]) : -1; };
const perfLanes = (c, t) => { const pat = curPat(c, t); return pat ? pat.lanes.map((l, j) => PERF_DSTS.includes(l.dst) ? j : -1).filter(j => j >= 0) : []; };
const lanesPath = (c, t) => ['tracks', t, 'patterns', c.s.tracks[t].cur, 'lanes'];
const stopMotion = param => { if (M.motionStop) M.motionStop(param); if (param < 0) Object.keys(U.perform.targets).forEach(k => delete U.perform.targets[k]); else delete U.perform.targets[param]; U.perform.motion = null; };
const withLane = (c, r) => { const all = []; c.s.tracks.forEach((t, i) => PARAMS.forEach(P => { if (laneIdx(c, i, P.k) >= 0) all.push({ t: i, k: P.k }); })); return all.length ? all[rnd(r, all.length)] : null; };
function cellMenu(t, k, x, y) {
  const items = [{ cmd: 'perform.clearLane', args: { t, k } }, { cmd: 'perform.clearTrack', args: { t } }, { cmd: 'perform.stop', args: {} }];
  C.exec('menu.perfCell', { open: () => K.openMenu('pf.cmenu', x, y, 230, items.map(it => Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => C.exec(items[i].cmd, items[i].args), null, 'menu.perfCell') });
}
C.defs('perform', [
  { id: 'perform.clearLane', label: 'CLEAR THIS LANE', icon: 'del', when: (c, a) => laneIdx(c, a.t, a.k) >= 0,
    tip: (c, a) => { const t = c.s.tracks[a.t] || c.tr, pat = curPat(c, a.t) || {}; return 'Clear the recorded ' + (LANE_OF[a.k] || 'control') + ' automation of ' + t.name + ' in pattern ' + pat.name + ', and stop its motion (undo brings it back)'; },
    gen: withLane, run: (c, a) => { stopMotion(paramIndex(a.t, a.k)); K.say('Cleared ' + LANE_OF[a.k] + ' on ' + c.s.tracks[a.t].name); return [O.splice(lanesPath(c, a.t), laneIdx(c, a.t, a.k), 1)]; } },
  { id: 'perform.clearTrack', label: "CLEAR THE TRACK'S LANES", icon: 'trash', when: (c, a) => okTrack(c, a) && perfLanes(c, a.t).length > 0,
    tip: (c, a) => { const t = c.s.tracks[a.t] || c.tr, n = okTrack(c, a) ? perfLanes(c, a.t).length : 0; return 'Clear every automation recorded here for ' + t.name + ' in pattern ' + ((curPat(c, a.t) || {}).name || '') + ' (' + n + ' lane' + (n === 1 ? '' : 's') + ': level, filter, drive, envelope, decay, age, sends), and stop its motions. Undo brings them back'; },
    gen: (c, r) => { const ts = c.s.tracks.map((t, i) => i).filter(i => perfLanes(c, i).length); return ts.length ? { t: ts[rnd(r, ts.length)] } : null; },
    run: (c, a) => { PARAMS.forEach(P => stopMotion(paramIndex(a.t, P.k))); K.say('Cleared the lanes of ' + c.s.tracks[a.t].name); return perfLanes(c, a.t).reverse().map(j => O.splice(lanesPath(c, a.t), j, 1)); } },
  { id: 'perform.stop', label: 'STOP THE MOTIONS', short: 'STOP', icon: 'stop', tip: 'Stop every gesture still moving (a LOOP or PING-PONG motion plays until stopped); recorded lanes stay', gen: () => ({}), run: () => { stopMotion(-1); K.say('Every motion stopped'); } },
  { id: 'menu.perfCell', label: 'THIS CONTROL', icon: 'caret', tip: 'Right-click a control: clear its lane, the track\'s lanes, or stop the motions', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'perform.smooth', label: 'SMOOTHING', noIcon: 'its label', short: (c, a) => D.SMOOTH[a.v], icon: (c, a) => a.v === 0 ? 'jump' : a.v === 1 ? 'stairs' : null, on: (c, a) => smoothNow() === D.SMOOTH[a.v], tip: (c, a) => D.SMOOTH_TIP[a.v], gen: (c, r) => ({ v: rnd(r, 6) }),
    run: (c, a) => smoothNow() === D.SMOOTH[a.v] ? [] : [O.set(['perform', 'smooth'], D.SMOOTH[a.v])] },
  { id: 'pattern.queue', label: 'PLAY A PATTERN', noIcon: 'a choice', when: (c, a) => okTrack(c, a) && !!c.s.tracks[a.t].patterns[a.value], tip: (c, a) => (c.s.tracks[a.t] || c.tr).name + ': the pattern playing; a new one starts at the next bar',
    gen: (c, r) => { const t = rnd(r, c.s.tracks.length); return { t, value: rnd(r, c.s.tracks[t].patterns.length) }; }, run: (c, a) => { V.transport({ type: 'LAUNCH_PATTERN', t: a.t, p: a.value }); } },
  { id: 'perform.gesture', label: 'A GESTURE', noIcon: 'a bar', when: (c, a) => okTrack(c, a) && PARAMS.some(p => p.k === a.k), tip: (c, a) => { const P = PARAMS.find(p => p.k === a.k) || PARAMS[0]; return `${(c.s.tracks[a.t] || c.tr).name} ${P.tip}. Drag; it moves ${smoothNow() === 'JUMP' ? 'at once' : 'smoothly over ' + smoothNow()} (shift: at once). Double-click resets`; },
    gen: (c, r) => { const P = PARAMS[rnd(r, PARAMS.length)]; return { t: rnd(r, c.s.tracks.length), k: P.k, value: P.min + rnd(r, P.max - P.min + 1), final: true, record: rnd(r, 2), play: rnd(r, 3) }; }, run: (c, a) => gesture(paramIndex(a.t, a.k), a.value, a.final, a.smooth, a) },
  { id: 'perform.record', label: 'RECORD GESTURES', short: 'RECORD', icon: 'rec', on: () => !!U.perform.record, tip: 'RECORD on: a gesture is written into the track\'s pattern as a lane. Off: it plays live (option flips it for one gesture)', gen: () => ({}), run: () => { U.perform.record = U.perform.record ? 0 : 1; } },
  { id: 'perform.play', label: 'GESTURES PLAY', noIcon: 'its label', short: (c, a) => ['ONCE', 'LOOP', 'PING-PONG'][a.v], on: (c, a) => U.perform.play === a.v, tip: (c, a) => ['ONCE: the motion plays once, then holds where it ended', 'LOOP: the motion repeats, in time', 'PING-PONG: the motion forward, then back'][a.v], gen: (c, r) => ({ v: rnd(r, 3) }), run: (c, a) => { U.perform.play = a.v; } },
  { id: 'perform.master', label: 'A MASTER FADER', noIcon: 'a fader', when: (c, a) => MASTER.some(m => m.k === a.k), tip: (c, a) => (MASTER.find(m => m.k === a.k) || MASTER[0]).name + ': drag (smoothed); double-click resets',
    gen: (c, r) => ({ k: MASTER[rnd(r, 4)].k, value: rnd(r, 101), final: true }), run: (c, a) => gesture(masterIndex(a.k), a.value, a.final, a.smooth, Object.assign({}, a, { record: 0 })) },
  // REMIX (it was STUTTER): a pad a mode; it runs its length (LATCH) or while held (HOLD), on the master or a track
  { id: 'remix.pad', label: (c, a) => a.mode || 'REMIX', icon: (c, a) => G.remixIcon ? G.remixIcon(a.mode) : (REMIX.find(m => m[0] === a.mode) || [])[1] || 'stutter', when: (c, a) => REMIX.some(m => m[0] === a.mode), on: (c, a) => RX().mode === a.mode,
    tip: (c, a) => ((REMIX.find(m => m[0] === a.mode) || [])[3] || '') + '. ' + (RX().hold ? 'Hold it' : 'Click: it runs ' + LENS[RX().len] + (RX().len < 2 ? ' of a bar' : ' bar' + (RX().len > 2 ? 's' : ''))), gen: (c, r) => ({ mode: REMIX[rnd(r, REMIX.length)][0], on: r() < 0.6 }),
    run: (c, a) => { const x = RX(); if (a.on === false || (!x.hold && x.mode === a.mode)) return remixStop(); remixStart(a.mode); } },
  { id: 'remix.len', label: 'REMIX LENGTH', short: 'LEN', noIcon: 'a choice', tip: 'How long a pad runs: a quarter of a bar to eight bars', get: () => RX().len, gen: (c, r) => ({ value: rnd(r, LENS.length) }), run: (c, a) => { RX().len = clamp(a.value | 0, 0, LENS.length - 1); } },
  { id: 'remix.hold', label: 'HOLD OR LATCH', noIcon: 'its label', short: (c, a) => a.v ? 'HOLD' : 'LATCH', on: (c, a) => !!RX().hold === !!a.v, tip: (c, a) => a.v ? 'HOLD: it runs while you hold the pad' : 'LATCH: press to start; it runs its length', gen: (c, r) => ({ v: rnd(r, 2) }), run: (c, a) => { RX().hold = a.v ? 1 : 0; } },
  { id: 'remix.target', label: 'REMIX ON', short: 'ON', noIcon: 'a choice', tip: 'What it remixes: the master, or one track', get: () => RX().target + 1, gen: (c, r) => ({ value: rnd(r, c.s.tracks.length + 1) }), run: (c, a) => { RX().target = clamp((a.value | 0) - 1, -1, M.song.tracks.length - 1); } },
  { id: 'remix.mix', label: 'REMIX MIX', short: 'MIX', noIcon: 'a slider', tip: 'How much of the remix you hear', get: () => RX().mix, gen: (c, r) => ({ value: rnd(r, 101) }), run: (c, a) => { RX().mix = clamp(a.value, 0, 100); } },
  { id: 'remix.seed', label: 'REMIX SEED', short: 'SEED', noIcon: 'a number', tip: 'The dice for SHUFFLE, SCRATCH and AUTO REMIX: the same seed, the same remix', get: () => RX().seed, gen: (c, r) => ({ value: 1 + rnd(r, 999) }), run: (c, a) => { RX().seed = clamp(a.value | 0, 1, 999); } },
  { id: 'remix.dice', label: 'NEW SEED', icon: 'dice', tip: 'Roll the dice: a new seed', gen: () => ({}), run: () => { RX().seed = 1 + Math.floor(Math.random() * 999); } },
  { id: 'scene.launch', label: 'LAUNCH A SCENE', icon: 'scene', when: (c, a) => !!c.s.scenes[a.i], tip: (c, a) => { const sc = c.s.scenes[a.i]; if (!sc) return ''; const desc = c.s.tracks.map((tr, t) => !(sc.pats[t] >= 0) ? null : tr.name + ' ' + (tr.patterns[sc.pats[t]] || {}).name).filter(Boolean).join(', '); return 'Scene ' + sc.name + ': ' + (desc || 'everything rests') + '. Stopped: it is the scene you are on; playing: it plays from the next bar'; },
    gen: (c, r) => c.s.scenes.length ? { i: rnd(r, c.s.scenes.length) } : null, run: (c, a) => { V.transport({ type: 'LAUNCH_SCENE', i: a.i }); K.say('Scene ' + c.s.scenes[a.i].name + (V.playing() ? ' from the next bar' : '')); } },
  { id: 'scene.capture', label: 'ADD SCENE', short: 'ADD SCENE', icon: 'plus', when: c => c.s.scenes.length < 64, tip: 'Keep what is playing now (patterns and mutes) as a new scene', gen: () => ({}),
    run: c => { K.say('Kept what is playing as SCENE ' + (c.s.scenes.length + 1)); return E.captureScene(c.s, { color: G.TRACK[c.s.scenes.length % 8] }); } },
  { id: 'scene.rename', label: 'RENAME A SCENE', icon: 'rename', when: (c, a) => !!c.s.scenes[a.i], tip: 'Rename this scene', prompt: { title: 'RENAME SCENE', text: "The scene's name:", value: (c, a) => c.s.scenes[a.i].name, max: 10 },
    gen: (c, r) => c.s.scenes.length ? { i: rnd(r, c.s.scenes.length), value: 'S' + rnd(r, 99) } : null, run: (c, a) => [O.set(['scenes', a.i, 'name'], String(a.value).slice(0, 10))] },
  { id: 'scene.delete', label: 'DELETE A SCENE', icon: 'trash', when: (c, a) => !!c.s.scenes[a.i] && c.s.scenes.length > 1, tip: 'Delete this scene (undo brings it back)', gen: (c, r) => c.s.scenes.length ? { i: rnd(r, c.s.scenes.length) } : null, run: (c, a) => E.deleteScene(c.s, a.i) },
  { id: 'scenes.page', label: 'MORE SCENES', icon: (c, a) => a.d < 0 ? 'up' : 'down', tip: (c, a) => a.d < 0 ? 'Earlier scenes' : 'More scenes', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.perform.scenePage = Math.max(0, U.perform.scenePage + a.d); } },
]);

function draw(r) {
  const s = M.song, n = s.tracks.length;
  const c = V.header(r, 'PERFORM', 'pPerform');
  K.label('pf.sml', r.x + 140, r.y + 13, 50, 'SMOOTH', 'g11', 'small');
  const sw = 50; D.SMOOTH.forEach((sm, v) => K.button('pf.smooth.' + v, r.x + 184 + v * (sw + 2), r.y + 4, sw, 18, { cmd: 'perform.smooth', args: { v }, col: 'amber', ink: 'ink', font: 'small', dbl: () => C.exec('perform.smooth', { v: 1 }) }));
  K.button('pf.rec', r.x + 504, r.y + 4, 76, 18, { cmd: 'perform.record', col: 'rec', acc: 'rec', ink: 'white', font: 'small' });
  K.button('pf.stop', r.x + 584 + 3 * 72, r.y + 4, 22, 18, { cmd: 'perform.stop', label: '' });
  [0, 1, 2].forEach(v => K.button('pf.play' + v, r.x + 584 + v * 72, r.y + 4, 70, 18, { cmd: 'perform.play', args: { v }, col: 'select', font: 'small' }));
  const masterW = 150, gx = c.x + 6, labW = 62, cw = COL;
  let y = c.y;
  s.tracks.forEach((t, i) => {
    const x = gx + labW + i * cw, col = G.TRACK[i % 8], silent = t.mute || (s.tracks.some(q => q.solo) && !t.solo);
    G.fill(x + 1, y, cw - 2, 16, col); K.elide('pf.tn' + i, x + 3, y + 8, cw - 6, t.name, 'ink', 'small', 'center');
    const hv = K.isHover('pf.mute' + i);
    G.bevel(x + 1, y + 18, cw - 2, 38, silent, silent ? 'g3' : col + 'l', silent ? 'g2' : 'white', silent ? 'g4' : col + 'd'); G.frame(x, y + 17, cw, 40, hv ? 'white' : 'ink');
    const act = M.activity && M.activity[i];
    if (act) for (let v = 0; v < 8; ++v) if (act[v] > 0.05) G.fill(x + 4 + v * (cw - 8) / 8, y + 48, (cw - 8) / 8 - 1, 4, silent ? 'g6' : col + 'd');
    G.icon(silent ? 'mute' : 'speaker', x + cw / 2 - 6, y + 24, silent ? 'g7' : 'ink', silent ? 'rec' : 'ink');
    K.region(x + 1, y + 18, cw - 2, 38, { id: 'pf.mute' + i, cursor: 'finger', cmd: 'track.mute', tip: (silent ? 'Unmute ' : 'Mute ') + t.name + ' now', click: () => C.exec('track.mute', { t: i }) });
  });
  K.label('pf.ml', gx, y + 37, labW - 4, 'MUTE', 'g3', 'small');
  y += 62;
  K.label('pf.pl', gx, y + 9, labW - 4, 'PATTERN', 'g3', 'small');
  s.tracks.forEach((t, i) => {
    const x = gx + labW + i * cw, q = M.trackState && M.trackState[i] ? M.trackState[i].queued : -1;
    K.pick('pf.pat' + i, x + 1, y, cw - 2, 18, { cmd: 'pattern.queue', opts: t.patterns.map(p => p.name), short: v => String(v + 1), get: () => t.cur, set: v => C.exec('pattern.queue', { t: i, value: v }), tip: C.tipOf('pattern.queue', { t: i }) + (q >= 0 ? ' (one is waiting)' : ''), ink: q >= 0 ? 'recDk' : 'ink' });
  });
  y += 24;
  const rh = 23, gw = labW + n * cw;
  PARAMS.forEach((P, pi) => {
    const ry = y + pi * rh;
    G.fill(gx, ry, gw, rh - 2, pi % 2 ? 'g11' : 'g12');
    K.label('pf.pn' + pi, gx + 4, ry + rh / 2 - 1, labW - 8, P.name, 'ink', 'small');
    s.tracks.forEach((t, i) => cell(t, i, P, gx + labW + i * cw + 2, ry + 2, cw - 4, rh - 6));
  });
  y += PARAMS.length * rh;
  // the lanes recorded: per track, how many, and a button that clears them
  K.label('pf.ln', gx + 4, y + 8, labW - 8, 'LANES', 'g3', 'small');
  s.tracks.forEach((t, i) => { const nl = perfLanes(C.ctx(), i).length, x = gx + labW + i * cw + 2;
    K.button('pf.clr' + i, x, y, cw - 4, 16, { cmd: 'perform.clearTrack', args: { t: i }, label: nl ? String(nl) : '', icon: nl ? 'trash' : null, font: 'small', face: nl ? 'rec' : null, inkOff: nl ? 'white' : 'g8', iconSize: 12 }); });
  y += 22;
  master(c.x + c.w - masterW - 6, c.y, masterW, y - c.y - 6);
  scenes(gx, y, c.w - 12, c.y + c.h - y);
}

function cell(t, i, P, x, y, w, h) {
  const id = 'pf.' + P.k + '.' + i, param = paramIndex(i, P.k), v = valueOf(param), f = clamp((v - P.min) / (P.max - P.min), 0, 1), hv = K.isHover(id) || K.isDrag(id);
  G.fill(x, y, w, h, 'well'); G.frame(x, y, w, h, hv ? 'white' : 'wellLine2');
  const col = G.TRACK[i % 8];
  if (P.min < 0) { const z = x + w / 2, e = x + 1 + (w - 2) * f; G.fill(Math.min(z, e), y + 1, Math.abs(e - z), h - 2, col); G.fill(z, y, 1, h, 'wellText'); }
  else G.fill(x + 1, y + 1, (w - 2) * f, h - 2, col);
  const tgt = U.perform.targets[param];
  if (tgt != null) { const tf = clamp((tgt - P.min) / (P.max - P.min), 0, 1); G.fill(x + 1 + (w - 4) * tf, y - 1, 3, h + 2, 'amber'); }
  if (w > 30) { const vs = String(Math.round(tgt != null ? tgt : v)); K.label(id + '.vs', x + 4, y + h / 2 + 1, w - 6, vs, 'black', 'small', 'right'); K.label(id + '.v', x + 3, y + h / 2, w - 6, vs, 'white', 'small', 'right'); }
  const val = mx => clamp(Math.round(P.min + (mx - x) / w * (P.max - P.min)), P.min, P.max);
  const go = (mx, final) => C.exec('perform.gesture', { t: i, k: P.k, value: val(mx), final }, { merge: K.drag ? 'drag:' + K.drag.t0 : null });
  const lane = (V.tr && M.song.tracks[i].patterns[M.song.tracks[i].cur] || {}).lanes || [];
  const has = lane.some(l => l.dst === LANE_OF[P.k]); // recorded: a lane moves it
  K.region(x, y - 2, w, h + 4, { id, cursor: 'ew', kind: 'perf', cmds: ['perform.gesture', 'menu.perfCell'], tip: C.tipOf('perform.gesture', { t: i, k: P.k }) + (has ? '. A recorded lane moves it: right-click to clear' : '. Right-click: clear, stop'),
    down: (mx, my, e) => { if (e && e.button === 2) { K.drag = null; cellMenu(i, P.k, mx, my); return; } go(mx, false); }, move: mx => go(mx, false), up: mx => go(mx, true),
    dbl: () => C.exec('perform.gesture', { t: i, k: P.k, value: P.def, final: true, smooth: smoothNow() }) });
  if (has) { // the LANE marker: an L in red; a click clears that lane
    const mid = id + '.lane', hl = K.isHover(mid);
    G.fill(x + 1, y + 1, 9, h - 2, hl ? 'white' : 'rec'); K.label(mid + '.l', x + 1, y + h / 2, 9, hl ? 'X' : 'L', hl ? 'rec' : 'white', 'small', 'center');
    K.region(x, y - 2, 11, h + 4, { id: mid, cursor: 'finger', cmd: 'perform.clearLane', tip: C.tipOf('perform.clearLane', { t: i, k: P.k }), click: () => C.exec('perform.clearLane', { t: i, k: P.k }) });
  }
}

function master(x, y, w, h) {
  G.bevel(x, y, w, h, true, 'g12'); G.frame(x - 1, y - 1, w + 2, h + 2, 'g5');
  K.label('pf.mt', x + 8, y + 10, w - 16, 'MASTER', 'ink', 'head');
  const fh = Math.max(50, h - 262), fw = (w - 16) / 4;
  MASTER.forEach((F, k) => {
    const fx0 = x + 8 + k * fw, param = masterIndex(F.k);
    K.vslider('pf.m' + k, fx0 + 2, y + 26, fw - 4, fh, { cmd: 'perform.master', get: () => valueOf(param), set: v => C.exec('perform.master', { k: F.k, value: v, final: false }, { merge: K.drag ? 'drag:' + K.drag.t0 : null }),
      up: () => C.exec('perform.master', { k: F.k, value: U.perform.targets[param] != null ? U.perform.targets[param] : valueOf(param), final: true }), min: 0, max: 100, def: 85, col: F.col, target: U.perform.targets[param], tip: C.tipOf('perform.master', { k: F.k }) });
    K.label('pf.mn' + k, fx0, y + 34 + fh, fw, F.name, 'ink', 'small', 'center');
  });
  remix(x + 6, y + fh + 44, w - 12, y + h - (y + fh + 44) - 4);
}
// the REMIX panel: the mode pads, how long, HOLD or LATCH, on what, the mix, the seed, and where it is in its length
function remix(x, y, w, h) {
  const R = RX(), cols = 3, pw = Math.floor((w - (cols - 1) * 2) / cols), ph = 18;
  K.label('pf.rxt', x, y + 5, w, 'REMIX', 'ink', 'head');
  REMIX.forEach(([mode, icon, col], k) => {
    const px = x + (k % cols) * (pw + 2), py = y + 12 + Math.floor(k / cols) * (ph + 2);
    K.button('pf.rx' + k, px, py, pw, ph, { cmd: 'remix.pad', args: { mode }, label: '', icon: G.remixIcon ? G.remixIcon(mode) : icon, iconSize: 16, col, ink: 'ink', acc: col, hold: R.hold ? on => C.exec('remix.pad', { mode, on }) : null, click: R.hold ? null : () => C.exec('remix.pad', { mode }) });
  });
  let yy = y + 12 + Math.ceil(REMIX.length / cols) * (ph + 2) + 2;
  // where it is: the bar fills over its length
  G.fill(x, yy, w, 5, 'well'); if (R.mode) { const ms = (R.bars || 1) * 4 * 60000 / (M.song.bpm || 120), f = R.hold ? 1 : Math.min(1, (K.now() - R.t0) / ms); G.fill(x + 1, yy + 1, (w - 2) * f, 3, 'rec'); if (!R.hold && f >= 1) R.mode = null; }
  K.region(x, yy, w, 5, { id: 'pf.rxbar', tip: R.mode ? R.mode + ' runs' : 'Where the remix is in its length' });
  yy += 8;
  K.pick('pf.rxlen', x, yy, w, 16, Object.assign(C.bind('remix.len'), { label: 'LEN', opts: LENS.map(l => l + (l === '1' ? ' BAR' : l.includes('/') ? '' : ' BARS')), def: 2 })); yy += 19;
  K.button('pf.rxl', x, yy, w / 2 - 1, 16, { cmd: 'remix.hold', args: { v: 0 }, font: 'small' }); K.button('pf.rxh', x + w / 2 + 1, yy, w / 2 - 1, 16, { cmd: 'remix.hold', args: { v: 1 }, font: 'small' }); yy += 19;
  K.pick('pf.rxtg', x, yy, w, 16, Object.assign(C.bind('remix.target'), { label: 'ON', opts: ['MASTER'].concat(M.song.tracks.map(t => t.name)), short: v => v ? String(v) : 'MST' })); yy += 19;
  K.slider('pf.rxmix', x, yy, w, 16, Object.assign(C.bind('remix.mix'), { label: 'MIX', lw: 30, vw: 26, min: 0, max: 100, def: 100, col: 'rec' })); yy += 19;
  if (yy + 16 <= y + h + 4) { K.field('pf.rxseed', x, yy, w - 24, 16, Object.assign(C.bind('remix.seed'), { label: 'SEED', min: 1, max: 999, def: 1 })); K.button('pf.rxdice', x + w - 20, yy, 20, 16, { cmd: 'remix.dice', label: '' }); }
}

function scenes(x, y, w, h) {
  const s = M.song, n = s.tracks.length;
  G.fill(x, y, w, 1, 'g6');
  K.label('pf.sc', x, y + 10, 70, 'SCENES', 'g3', 'head');
  const plusW = 96, gap = 6, ty = y + 18, th = (h - 22 - gap) / 2, area = w - 70 - plusW - gap;
  const cols = Math.max(1, Math.floor((area + gap) / (112 + gap))), tw = (area - (cols - 1) * gap) / cols, per = cols * 2;
  const pages = Math.max(1, Math.ceil(s.scenes.length / per)); U.perform.scenePage = K.clamp(U.perform.scenePage || 0, 0, pages - 1);
  const first = U.perform.scenePage * per;
  if (pages > 1) {
    K.button('pf.scup', x, y + 24, 30, 20, { cmd: 'scenes.page', args: { d: -1 }, label: '', disabled: U.perform.scenePage === 0 });
    K.button('pf.scdn', x + 34, y + 24, 30, 20, { cmd: 'scenes.page', args: { d: 1 }, label: '', disabled: U.perform.scenePage >= pages - 1 });
    K.label('pf.scpg', x, y + 54, 64, (U.perform.scenePage + 1) + ' OF ' + pages, 'g4', 'small');
  }
  s.scenes.slice(first, first + per).forEach((sc, j) => {
    const k = first + j, tx = x + 70 + (j % cols) * (tw + gap), tyk = ty + Math.floor(j / cols) * (th + gap);
    const on = s.curScene === k, hv = K.isHover('pf.scene' + k), col = sc.color && G.C[sc.color] ? sc.color : 'select';
    K.bevel3(tx, tyk, tw, th, false, on ? col : hv ? 'g13' : 'g12');
    K.elide('pf.scn' + k, tx + 6, tyk + 9, tw - 50, sc.name, on ? 'white' : 'ink');
    const mw = (tw - 12) / n, my = tyk + 18, mh = th - 23;
    for (let t = 0; t < n; ++t) G.fill(tx + 6 + t * mw, my, Math.max(1, mw - 1), mh, sc.pats[t] >= 0 ? G.TRACK[t % 8] : 'g8');
    K.region(tx, tyk, tw, th, { id: 'pf.scene' + k, cursor: 'finger', cmd: 'scene.launch', tip: C.tipOf('scene.launch', { i: k }), click: () => C.exec('scene.launch', { i: k }), wheel: d => C.exec('scenes.page', { d: -d }) });
    if (on || hv) {
      K.button('pf.scren' + k, tx + tw - 22, tyk + 2, 18, 14, { cmd: 'scene.rename', args: { i: k }, label: '', flat: true });
      K.button('pf.scdel' + k, tx + tw - 42, tyk + 2, 18, 14, { cmd: 'scene.delete', args: { i: k }, label: '', flat: true });
    }
  });
  const tx = x + w - plusW, th2 = h - 22, hv = K.isHover('pf.addscene');
  K.bevel3(tx, ty, plusW, th2, K.isDrag('pf.addscene'), hv ? 'plus' : 'plusDk');
  G.icon('plus', tx + plusW / 2 - 12, ty + th2 / 2 - 20, 'white', 'white', 24);
  K.label('pf.addl', tx + 4, ty + th2 / 2 + 14, plusW - 8, 'ADD SCENE', 'white', 'ui', 'center');
  K.region(tx, ty, plusW, th2, { id: 'pf.addscene', cursor: 'finger', cmd: 'scene.capture', tip: C.tipOf('scene.capture'),
    click: () => { C.exec('scene.capture'); U.perform.scenePage = Math.floor((M.song.scenes.length - 1) / per); } });
}
})();
