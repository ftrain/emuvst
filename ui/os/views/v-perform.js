// STELLATE 88: performing (docs/STELLATE88.md 14.2, 14.3). Not a page: PERFORM is a view of ARRANGE, and MIX is played
// the same way. Here: the performance controls (a track's level, pan, filter, drive, envelope, decay, age, sends and
// strip EQ), each a bar-slider (the PERFORM cell: a bar in the track's colour; drag, the wheel, double-click resets,
// right-click clears its lane, a red L when a lane moves it). A move is a gesture smoothed in time (JUMP, STEP, a beat,
// a bar, two bars, four bars); with RECORD on it is written into the playing pattern as a lane (ONCE, LOOP or
// PING-PONG). The panel beside ARRANGE in both views: RECORD and how gestures play, SMOOTH, the master's bars and the
// REMIX. A track's row in the PERFORM view: its header (name, mute, solo, pattern, FOLLOW) and its bars (the SET).
// The scenes, as tiles to launch. The STELLATE 88 has no knobs: values are bar-sliders (and faders in the master).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits;
const clamp = K.clamp;
const rnd = (r, n) => Math.floor(r() * n);
// the controls: k (the perform id, M.paramIndex's key), the lane they write (M.LANES' id), a short name for a narrow
// bar; mid: zero (or flat) in the middle. EQ (14.1): track.eq's fields, 0..127, 64 flat; a host parameter if the engine
// has one (M.paramIndex), else the song is written (the engine reads it with the song)
const PERF = [
  { k: 'LEVEL', name: 'LEVEL', short: 'LEV', lane: 'LEVEL', tip: 'level', min: 0, max: 100, def: 80 },
  { k: 'PAN', name: 'PAN', short: 'PAN', lane: 'PAN', tip: 'pan, left to right', min: -100, max: 100, def: 0, mid: 1 },
  { k: 'CUTOFF', name: 'CUTOFF', short: 'CUT', lane: 'CUTOFF', tip: 'filter cutoff', min: 0, max: 127, def: 110 },
  { k: 'RES', name: 'RESO', short: 'RES', lane: 'RESONANCE', tip: 'filter resonance', min: 0, max: 100, def: 10 },
  { k: 'DRIVE', name: 'DRIVE', short: 'DRV', lane: 'DRIVE', tip: 'drive', min: 0, max: 100, def: 0 },
  { k: 'ENV', name: 'ENV', short: 'ENV', lane: 'ENV', tip: 'filter envelope amount', min: -100, max: 100, def: 0, mid: 1 },
  { k: 'DECAY', name: 'DECAY', short: 'DCY', lane: 'DECAY', tip: 'decay: shorter or longer notes (50 is as the sound is)', min: 0, max: 100, def: 50 },
  { k: 'AGE', name: 'AGE', short: 'AGE', lane: 'AGE', tip: 'age: drift and wobble', min: 0, max: 100, def: 0 },
  { k: 'SENDA', name: 'SEND A', short: 'A', lane: 'SEND A', tip: 'send to effect A', min: 0, max: 100, def: 0 },
  { k: 'SENDB', name: 'SEND B', short: 'B', lane: 'SEND B', tip: 'send to effect B', min: 0, max: 100, def: 0 },
  { k: 'SENDC', name: 'SEND C', short: 'C', lane: 'SEND C', tip: 'send to effect C', min: 0, max: 100, def: 0 },
  { k: 'EQLO', name: 'EQ LOW', short: 'LO', lane: 'EQ LOW', eq: 'low', tip: 'EQ low shelf (64 is flat; 0 is -15 dB, 127 +15 dB)', mid: 1 },
  { k: 'EQMID', name: 'EQ MID', short: 'MID', lane: 'EQ MID', eq: 'mid', tip: 'EQ mid bell (64 is flat; 0 is -15 dB, 127 +15 dB)', mid: 1 },
  { k: 'EQMIDF', name: 'MID FREQ', short: 'MF', lane: 'EQ MID FREQ', eq: 'midF', tip: 'EQ mid frequency, 200 Hz to 8 kHz' },
  { k: 'EQHI', name: 'EQ HIGH', short: 'HI', lane: 'EQ HIGH', eq: 'high', tip: 'EQ high shelf (64 is flat; 0 is -15 dB, 127 +15 dB)', mid: 1 },
];
// track.eq's defaults (14.1), each 0..127: gains 64 (0 dB); lowF 100 Hz of 20..500, midF 1 kHz of 200..8k, midQ 1 of
// 0.3..6, highF 8 kHz of 1.5k..16k, on log scales
const logPos = (v, a, b) => Math.round(Math.log(v / a) / Math.log(b / a) * 127);
const EQ_DEF = M.EQ_DEFAULTS ? M.EQ_DEFAULTS() : { on: 1, low: 64, lowF: logPos(100, 20, 500), mid: 64, midF: logPos(1000, 200, 8000), midQ: logPos(1, 0.3, 6), high: 64, highF: logPos(8000, 1500, 16000) }; // (model.js's: the scales are there, M.eqLowHz ...)
V.EQ_DEF = EQ_DEF;
PERF.forEach(P => { if (P.eq) Object.assign(P, { min: 0, max: 127, def: EQ_DEF[P.eq] }); });
V.PERF = PERF;
// which bars a PERFORM row shows (14.3)
const SETS = [['TONE', ['CUTOFF', 'RES', 'DRIVE', 'ENV', 'DECAY'], 'The sound: cutoff, resonance, drive, envelope, decay'], ['MIX', ['LEVEL', 'PAN', 'SENDA', 'SENDB', 'SENDC'], 'The mix: level, pan, the three sends'],
  ['EQ', ['EQLO', 'EQMID', 'EQMIDF', 'EQHI'], 'The strip EQ: low, mid, mid frequency, high'], ['ALL', PERF.map(P => P.k), 'Every control (left and right for more)']];
V.PERF_SETS = SETS;
const MASTER = [{ k: 'MASTER', name: 'OUT', col: 'g3' }, { k: 'RETURNA', name: 'RET A', col: 't3' }, { k: 'RETURNB', name: 'RET B', col: 't5' }, { k: 'RETURNC', name: 'RET C', col: 't6' }];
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
const paramIndex = (t, k) => M.paramIndex ? M.paramIndex(t, k) : D.TRACK_PARAMS.includes(k) ? D.param(t, k) : -1;
const masterIndex = k => M.paramIndex ? M.paramIndex(-1, k) : D.MASTER_PARAMS[k];
const smoothNow = () => (M.song.perform && M.song.perform.smooth) || 'STEP';
// where a host parameter is in the song
const pathOf = i => { const q = M.PARAMS[i]; return (q.track != null ? ['tracks', q.track] : []).concat(q.at); };
// a control of a track: where it lives, its range, its host parameter (or -1) and its key in the gestures' state
function ctl(t, k) {
  const P = PERF.find(p => p.k === k); if (!P || !M.song.tracks[t]) return null;
  const i = paramIndex(t, k);
  if (i >= 0 && M.PARAMS[i]) { const q = M.PARAMS[i]; return { P, t, i, key: i, path: pathOf(i), min: q.min, max: q.max, def: q.def }; }
  if (P.eq) return { P, t, i: -1, key: 't' + t + P.k, path: ['tracks', t, 'eq', P.eq], min: 0, max: 127, def: P.def };
  return null;
}
const ctlMaster = k => { const i = masterIndex(k), q = M.PARAMS[i]; return q ? { P: { k, lane: null }, t: null, i, key: i, path: pathOf(i), min: q.min, max: q.max, def: q.def } : null; };
V.perfCtl = ctl;
const valueOf = c => { const v = O.get(M.song, c.path); return v == null ? c.def : v; };
V.perfValue = (t, k) => { const c = ctl(t, k); return c ? valueOf(c) : 0; };
// writing a value: a strip without an EQ yet gets one (flat, then this)
function setOps(c, v) {
  const parent = c.path.slice(0, -1);
  if (parent[parent.length - 1] === 'eq' && O.get(M.song, parent) == null) return [O.set(parent, Object.assign({}, EQ_DEF, { [c.path[c.path.length - 1]]: v }))];
  return [O.set(c.path, v)];
}
// a gesture (song version 3): the motion is captured over the time you move it. RECORD on (option flips it for one
// gesture): what it is heard as (below) is written, a value a step, into the track's current pattern as a lane of
// that destination, with the play mode (ONCE, LOOP, PING-PONG). RECORD off: ONCE ramps from where it was to where you
// let go over the SMOOTH length, in musical time (the engine's ramp); LOOP and PING-PONG play the motion, one pass as
// long as SMOOTH says. A control without a host parameter is written as you move it
const PLAYS = ['ONCE', 'LOOP', 'PINGPONG'];
const stepMs = () => 60000 / (M.song.bpm || 120) / 4;
// SMOOTH as a length in steps (the engine's SMOOTH_STEPS): JUMP at once, STEP to the next step, 1/4 a beat, then bars
const SMOOTH_STEPS = { JUMP: 0, STEP: 1, '1/4': 4, '1 BAR': 16, '2 BARS': 32, '4 BARS': 64 };
V.SMOOTH_STEPS = SMOOTH_STEPS;
// what a gesture is heard as, [ms, value] points: ONCE, a ramp from where it was to where you let go over the SMOOTH
// length; LOOP and PING-PONG, the motion's shape with one pass stretched to the SMOOTH length (its own length for JUMP
// and STEP). RECORD writes this into the lane, so the lane plays what you heard.
function heard(mo, to, sm, play) {
  const n = SMOOTH_STEPS[sm] != null ? SMOOTH_STEPS[sm] : 1, ms = stepMs();
  if (play === 'ONCE' || mo.pts.length < 2) return n <= 0 ? [[0, to]] : [[0, mo.from], [n * ms, to]];
  const dur = mo.pts[mo.pts.length - 1][0];
  if (n < 4 || dur <= 0) return mo.pts.slice();
  return mo.pts.map(([t, v]) => [Math.round(t / dur * n * ms), v]);
}
V.perfHeard = heard;
function gesture(c, value, final, smooth, a = {}) {
  const sm = smooth || (K.mouse.shift ? 'JUMP' : smoothNow()); value = clamp(Math.round(value), c.min, c.max);
  const mo = U.perform.motion && U.perform.motion.param === c.key ? U.perform.motion : (U.perform.motion = { param: c.key, t0: K.now(), pts: [], from: valueOf(c), step0: Math.floor((M.transport && M.transport.posSteps) || 0) });
  mo.pts.push([Math.round(K.now() - mo.t0), value]);
  U.perform.targets[c.key] = value;
  const record = a.record != null ? !!a.record : !!U.perform.record !== !!K.mouse.alt, play = PLAYS[a.play != null ? a.play : U.perform.play] || 'ONCE';
  if (!final) return (sm === 'JUMP' || c.i < 0) && !(record && c.t != null) ? (valueOf(c) === value ? [] : setOps(c, value)) : [];
  delete U.perform.targets[c.key]; U.perform.motion = null;
  const pts = heard(mo, value, sm, play);
  if (record && c.t != null && c.P.lane) return recordLane(c.t, c.P.lane, { pts, step0: mo.step0 }, c, play);
  if (c.i < 0) return valueOf(c) === value ? [] : setOps(c, value);
  // the engine: ONCE ramps over the SMOOTH length in musical time (Engine::ramp); LOOP and PING-PONG play the motion
  if (play !== 'ONCE' && M.engineV3 && M.call && pts.length > 1) { M.call('motion', c.i, pts, play); return []; }
  V.ramp(c.i, value, sm);
  return M.call ? (sm === 'JUMP' && valueOf(c) !== value ? setOps(c, value) : []) : setOps(c, value);
}
// the motion as heard, quantised to steps, into the track's current pattern as a lane (from the step it started on);
// between two points the value is the line between them (a ramp is written as a ramp)
function recordLane(t, dst, mo, q, play) {
  const tr = M.song.tracks[t], pi = tr.cur, pat = tr.patterns[pi], len = pat.len, j = pat.lanes.findIndex(l => l.dst === dst);
  const P0 = mo.pts, dur = P0[P0.length - 1][0], steps = Math.max(1, Math.min(len, Math.round(dur / stepMs()) + 1)), s0 = V.playing() ? mo.step0 % len : 0;
  const at = tms => { if (tms <= P0[0][0]) return P0[0][1]; for (let k = 1; k < P0.length; ++k) if (tms <= P0[k][0]) { const [a0, v0] = P0[k - 1], [a1, v1] = P0[k]; return a1 > a0 ? v0 + (v1 - v0) * (tms - a0) / (a1 - a0) : v1; } return P0[P0.length - 1][1]; };
  const vals = j >= 0 ? pat.lanes[j].vals.slice() : Array(len).fill(-1);
  for (let k = 0; k < steps; ++k) vals[(s0 + k) % len] = clamp(Math.round((at(k * stepMs()) - q.min) / (q.max - q.min) * 127), 0, 127);
  const P = ['tracks', t, 'patterns', pi, 'lanes'];
  K.say('Recorded ' + dst + ' into ' + pat.name + ' (' + play + ', ' + steps + ' step' + (steps === 1 ? '' : 's') + ')');
  return j >= 0 ? [O.set(P.concat(j, 'vals'), vals), O.set(P.concat(j, 'play'), play)] : [O.insert(P, pat.lanes.length, { dst, vals, play, on: 1 })];
}
const okTrack = (c, a) => !!c.s.tracks[a.t];
// recorded automation: the lanes a perform control writes, in the track's current pattern (what CLEAR takes away)
const PERF_DSTS = PERF.map(P => P.lane);
const curPat = (c, t) => { const tr = c.s.tracks[t]; return tr ? tr.patterns[tr.cur] : null; };
const laneOf = k => (PERF.find(P => P.k === k) || {}).lane;
const laneIdx = (c, t, k) => { const pat = curPat(c, t), d = laneOf(k); return pat && d ? pat.lanes.findIndex(l => l.dst === d) : -1; };
const perfLanes = (c, t) => { const pat = curPat(c, t); return pat ? pat.lanes.map((l, j) => PERF_DSTS.includes(l.dst) ? j : -1).filter(j => j >= 0) : []; };
V.perfLanes = t => perfLanes(C.ctx(), t);
const lanesPath = (c, t) => ['tracks', t, 'patterns', c.s.tracks[t].cur, 'lanes'];
const stopMotion = key => { if (M.motionStop && typeof key === 'number') M.motionStop(key); if (key === -1) Object.keys(U.perform.targets).forEach(k => delete U.perform.targets[k]); else delete U.perform.targets[key]; U.perform.motion = null; };
const withLane = (c, r) => { const all = []; c.s.tracks.forEach((t, i) => PERF.forEach(P => { if (laneIdx(c, i, P.k) >= 0) all.push({ t: i, k: P.k }); })); return all.length ? all[rnd(r, all.length)] : null; };
function cellMenu(t, k, x, y) {
  const items = [{ cmd: 'perform.clearLane', args: { t, k } }, { cmd: 'perform.clearTrack', args: { t } }, { cmd: 'perform.stop', args: {} }];
  C.exec('menu.perfCell', { open: () => K.openMenu('pf.cmenu', x, y, 230, items.map(it => Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => C.exec(items[i].cmd, items[i].args), null, 'menu.perfCell') });
}
const eqOf = t => Object.assign({}, EQ_DEF, (M.song.tracks[t] || {}).eq || {});
const setOf = () => SETS[clamp(U.perform.set | 0, 0, SETS.length - 1)];
C.def({ id: 'track.eqOn', label: 'EQ ON', short: 'EQ', icon: 'power', when: (c, a) => okTrack(c, a), on: (c, a) => okTrack(c, a) && eqOf(a.t).on !== 0,
  tip: (c, a) => (c.s.tracks[a.t] || c.tr).name + "'s strip EQ: " + (okTrack(c, a) && eqOf(a.t).on !== 0 ? 'on' : 'off (bypassed)') + '. Click to switch', gen: (c, r) => ({ t: rnd(r, c.s.tracks.length) }),
  run: (c, a) => { const eq = c.s.tracks[a.t].eq; return eq ? [O.set(['tracks', a.t, 'eq', 'on'], eq.on === 0 ? 1 : 0)] : [O.set(['tracks', a.t, 'eq'], Object.assign({}, EQ_DEF, { on: 0 }))]; } });
C.defs('arrange', [
  // the PERFORM view: which bars, a row opened to all of them, left and right through ALL
  { id: 'perform.set', label: 'WHICH CONTROLS', noIcon: 'its label', short: (c, a) => (SETS[a.v] || SETS[0])[0], on: (c, a) => (U.perform.set | 0) === a.v, tip: (c, a) => 'The bars on each row: ' + (SETS[a.v] || SETS[0])[2], gen: (c, r) => ({ v: rnd(r, SETS.length) }), run: (c, a) => { U.perform.set = clamp(a.v | 0, 0, SETS.length - 1); U.perform.slide = 0; } },
  { id: 'perform.slide', label: 'MORE CONTROLS', icon: (c, a) => a.by < 0 ? 'left' : 'right', when: (c, a) => (U.perform.set | 0) === 3 && U.perform.slide + a.by >= 0 && U.perform.slide + a.by <= PERF.length - V.PERF_COLS, tip: (c, a) => a.by < 0 ? 'The controls to the left' : 'More controls, to the right', gen: (c, r) => ({ by: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.perform.slide = clamp(U.perform.slide + a.by, 0, Math.max(0, PERF.length - V.PERF_COLS)); } },
  { id: 'perform.expand', label: 'ALL OF A TRACK\'S CONTROLS', icon: (c, a) => U.perform.open === a.t ? 'up' : 'down', when: okTrack, on: (c, a) => U.perform.open === a.t, tip: (c, a) => U.perform.open === a.t ? 'Close the row' : 'Open ' + (c.s.tracks[a.t] || c.tr).name + "'s row: every control it has", gen: (c, r) => ({ t: rnd(r, c.s.tracks.length) }), run: (c, a) => { U.perform.open = U.perform.open === a.t ? -1 : a.t; } },
  { id: 'perform.clearLane', label: 'CLEAR THIS LANE', icon: 'del', when: (c, a) => laneIdx(c, a.t, a.k) >= 0,
    tip: (c, a) => { const t = c.s.tracks[a.t] || c.tr, pat = curPat(c, a.t) || {}; return 'Clear the recorded ' + (laneOf(a.k) || 'control') + ' automation of ' + t.name + ' in pattern ' + pat.name + ', and stop its motion (undo brings it back)'; },
    gen: withLane, run: (c, a) => { const cc = ctl(a.t, a.k); if (cc) stopMotion(cc.key); K.say('Cleared ' + laneOf(a.k) + ' on ' + c.s.tracks[a.t].name); return [O.splice(lanesPath(c, a.t), laneIdx(c, a.t, a.k), 1)]; } },
  { id: 'perform.clearTrack', label: "CLEAR THE TRACK'S LANES", icon: 'trash', when: (c, a) => okTrack(c, a) && perfLanes(c, a.t).length > 0,
    tip: (c, a) => { const t = c.s.tracks[a.t] || c.tr, n = okTrack(c, a) ? perfLanes(c, a.t).length : 0; return 'Clear every automation recorded here for ' + t.name + ' in pattern ' + ((curPat(c, a.t) || {}).name || '') + ' (' + n + ' lane' + (n === 1 ? '' : 's') + ': level, pan, filter, drive, envelope, decay, age, sends, EQ), and stop its motions. Undo brings them back'; },
    gen: (c, r) => { const ts = c.s.tracks.map((t, i) => i).filter(i => perfLanes(c, i).length); return ts.length ? { t: ts[rnd(r, ts.length)] } : null; },
    run: (c, a) => { PERF.forEach(P => { const cc = ctl(a.t, P.k); if (cc) stopMotion(cc.key); }); K.say('Cleared the lanes of ' + c.s.tracks[a.t].name); return perfLanes(c, a.t).reverse().map(j => O.splice(lanesPath(c, a.t), j, 1)); } },
  { id: 'perform.stop', label: 'STOP THE MOTIONS', short: 'STOP', icon: 'stop', tip: 'Stop every gesture still moving (a LOOP or PING-PONG motion plays until stopped); recorded lanes stay', gen: () => ({}), run: () => { stopMotion(-1); K.say('Every motion stopped'); } },
  { id: 'menu.perfCell', label: 'THIS CONTROL', icon: 'caret', tip: 'Right-click a control: clear its lane, the track\'s lanes, or stop the motions', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'perform.smooth', label: 'SMOOTHING', noIcon: 'its label', short: (c, a) => D.SMOOTH[a.v], icon: (c, a) => a.v === 0 ? 'jump' : a.v === 1 ? 'stairs' : null, on: (c, a) => smoothNow() === D.SMOOTH[a.v], tip: (c, a) => D.SMOOTH_TIP[a.v], gen: (c, r) => ({ v: rnd(r, 6) }),
    run: (c, a) => smoothNow() === D.SMOOTH[a.v] ? [] : [O.set(['perform', 'smooth'], D.SMOOTH[a.v])] },
  { id: 'pattern.queue', label: 'PLAY A PATTERN', noIcon: 'a choice', when: (c, a) => okTrack(c, a) && !!c.s.tracks[a.t].patterns[a.value], tip: (c, a) => (c.s.tracks[a.t] || c.tr).name + ': the pattern playing; a new one starts at the next bar',
    gen: (c, r) => { const t = rnd(r, c.s.tracks.length); return { t, value: rnd(r, c.s.tracks[t].patterns.length) }; }, run: (c, a) => { V.transport({ type: 'LAUNCH_PATTERN', t: a.t, p: a.value }); } },
  { id: 'perform.gesture', label: 'A GESTURE', noIcon: 'a bar', when: (c, a) => okTrack(c, a) && !!ctl(a.t, a.k),
    tip: (c, a) => { const P = PERF.find(p => p.k === a.k) || PERF[0]; return `${(c.s.tracks[a.t] || c.tr).name} ${P.tip}. Drag; it moves ${smoothNow() === 'JUMP' ? 'at once' : 'smoothly over ' + smoothNow()} (shift: at once)${U.perform.record ? '; RECORD is on: written into the pattern as a lane' : ''}. Double-click resets`; },
    gen: (c, r) => { const P = PERF[rnd(r, PERF.length)], t = rnd(r, c.s.tracks.length), cc = ctl(t, P.k); return cc ? { t, k: P.k, value: cc.min + rnd(r, cc.max - cc.min + 1), final: true, record: rnd(r, 2), play: rnd(r, 3) } : null; },
    run: (c, a) => gesture(ctl(a.t, a.k), a.value, a.final, a.smooth, a) },
  { id: 'perform.record', label: 'RECORD GESTURES', short: 'RECORD', icon: 'rec', on: () => !!U.perform.record, tip: 'RECORD on: a move of a bar (here, on PERFORM or on MIX) is written into the track\'s playing pattern as a lane. Off: it plays live (option flips it for one gesture)', gen: () => ({}), run: () => { U.perform.record = U.perform.record ? 0 : 1; } },
  { id: 'perform.play', label: 'GESTURES PLAY', noIcon: 'its label', short: (c, a) => ['ONCE', 'LOOP', 'PING-PONG'][a.v], on: (c, a) => U.perform.play === a.v, tip: (c, a) => ['ONCE: the motion plays once, then holds where it ended', 'LOOP: the motion repeats, in time', 'PING-PONG: the motion forward, then back'][a.v], gen: (c, r) => ({ v: rnd(r, 3) }), run: (c, a) => { U.perform.play = a.v; } },
  { id: 'perform.master', label: 'A MASTER FADER', noIcon: 'a bar', when: (c, a) => MASTER.some(m => m.k === a.k) && !!ctlMaster(a.k), tip: (c, a) => (MASTER.find(m => m.k === a.k) || MASTER[0]).name + ': drag (smoothed); double-click resets',
    gen: (c, r) => ({ k: MASTER[rnd(r, 4)].k, value: rnd(r, 101), final: true }), run: (c, a) => gesture(ctlMaster(a.k), a.value, a.final, a.smooth, Object.assign({}, a, { record: 0 })) },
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

// ======================================================================= a bar-slider (the PERFORM cell)
// cl: a control; opts {id, col, label (drawn inside, on the left), cmd, args (with value and final), tip, menu (right-click)}
function bar(cl, x, y, w, h, o) {
  const id = o.id, v = valueOf(cl), f = clamp((v - cl.min) / (cl.max - cl.min), 0, 1), hv = K.isHover(id) || K.isDrag(id), col = o.col;
  G.fill(x, y, w, h, 'well'); G.frame(x, y, w, h, hv ? 'white' : 'wellLine2');
  if (cl.min < 0 || (cl.P && cl.P.mid)) { const z = Math.round(x + w / 2), e = x + 1 + (w - 2) * f; G.fill(Math.min(z, e), y + 1, Math.max(1, Math.abs(e - z)), h - 2, col); G.fill(z, y, 1, h, 'wellText'); }
  else G.fill(x + 1, y + 1, (w - 2) * f, h - 2, col);
  const tgt = U.perform.targets[cl.key];
  if (tgt != null) { const tf = clamp((tgt - cl.min) / (cl.max - cl.min), 0, 1); G.fill(x + 1 + (w - 4) * tf, y - 1, 3, h + 2, 'amber'); }
  let lx = x + 2;
  if (o.lane) { G.fill(x + 1, y + 1, 8, h - 2, 'rec'); K.label(id + '.lane', x + 1, y + h / 2, 8, 'L', 'white', 'small', 'center'); lx = x + 11; } // a lane moves it (right-click clears it)
  if (o.label && h >= 9) { K.label(id + '.n', lx + 1, y + h / 2 + 1, w - (lx - x) - 4, o.label, 'black', 'small'); K.label(id + '.nn', lx, y + h / 2, w - (lx - x) - 4, o.label, 'white', 'small'); }
  if (w > 26 && h >= 9) { const vs = String(Math.round(tgt != null ? tgt : v)), vw = Math.ceil(G.tw(vs, 'small')) + 2; K.label(id + '.vs', x + w - vw - 2, y + h / 2 + 1, vw, vs, 'black', 'small', 'right'); K.label(id + '.v', x + w - vw - 3, y + h / 2, vw, vs, 'white', 'small', 'right'); }
  const val = mx => clamp(Math.round(cl.min + (mx - x) / w * (cl.max - cl.min)), cl.min, cl.max);
  const go = (value, final, sm) => C.exec(o.cmd, Object.assign({}, o.args, { value, final, smooth: sm }), { merge: K.drag ? 'drag:' + K.drag.t0 : null });
  const step = Math.max(1, Math.round((cl.max - cl.min) / 64));
  K.region(x, y, w, h, { id, cursor: 'ew', kind: 'perf', cmds: o.menu ? [o.cmd, 'menu.perfCell'] : [o.cmd], tip: o.tip,
    down: (mx, my, e) => { if (e && e.button === 2 && o.menu) { K.drag = null; o.menu(mx, my); return; } go(val(mx), false); }, move: mx => go(val(mx), false), up: mx => go(val(mx), true),
    wheel: d => go(clamp(valueOf(cl) + d * step, cl.min, cl.max), true, 'JUMP'),
    dbl: () => go(cl.def, true, smoothNow()) });
}
// a track's control as a bar: idp the id's prefix ('pf' on PERFORM, 'mx' on MIX)
V.perfCell = (t, k, x, y, w, h, o = {}) => {
  const cl = ctl(t, k); if (!cl) return;
  const lane = (curPat(C.ctx(), t) || {}).lanes || [], has = lane.some(l => l.dst === cl.P.lane);
  bar(cl, x, y, w, h, { id: (o.idp || 'pf') + '.' + k + '.' + t, col: o.col || G.TRACK[t % 8], label: o.label, lane: has, cmd: 'perform.gesture', args: { t, k },
    tip: C.tipOf('perform.gesture', { t, k }) + (has ? '. A recorded lane moves it: right-click to clear' : '. Right-click: clear, stop'), menu: (mx, my) => cellMenu(t, k, mx, my) });
};
V.PERF_COLS = 5;
// the bars a PERFORM row shows now (its SET; ALL from where it has slid to)
V.perfKeys = () => { const s = setOf(); return s[0] === 'ALL' ? s[1].slice(U.perform.slide | 0, (U.perform.slide | 0) + V.PERF_COLS) : s[1]; };
V.PERF_HEAD = 192; // a row's header
V.PERF_W = 5 * 50; // its bars
// the names over the bars' columns, in the ruler's row; and the SET's arrows when it slides
V.perfColHeads = (x, y, w, h) => {
  const keys = V.perfKeys(), cw = w / keys.length, all = setOf()[0] === 'ALL';
  keys.forEach((k, j) => K.elide('pf.ch' + j, x + j * cw + 3, y + h / 2, cw - 6 - (all && (j === 0 || j === keys.length - 1) ? 12 : 0) , (PERF.find(P => P.k === k) || {}).name || k, 'g3', 'small', all && j === 0 ? 'right' : 'left'));
  if (all) { K.button('pf.slideL', x, y + 1, 12, h - 2, { cmd: 'perform.slide', args: { by: -1 }, label: '', flat: true }); K.button('pf.slideR', x + w - 12, y + 1, 12, h - 2, { cmd: 'perform.slide', args: { by: 1 }, label: '', flat: true }); }
};
// a track's row in the PERFORM view: header, then its bars; opened, every control under them
V.perfRowH = (ti, base) => U.perform.open === ti ? base + 3 * 18 + 6 : base;
V.perfRow = (ti, x, y, w, h, base) => {
  const s = M.song, t = s.tracks[ti], col = G.TRACK[ti % 8], sel = ti === U.track, hw = V.PERF_HEAD, bh = Math.min(base - 5, 20), by = y + Math.round((base - bh) / 2) - 1;
  const silent = t.mute || (s.tracks.some(q => q.solo) && !t.solo);
  G.fill(x, y, w, h - 1, sel ? 'g13' : 'g11'); G.fill(x, y, 4, h - 1, col);
  const f = K.flow(x + 7, by, 2);
  K.region(f.x, y, 46, base - 1, { id: 'pf.tn' + ti, cursor: 'finger', cmd: 'track.select', tip: 'Select ' + t.name, click: () => C.exec('track.select', { t: ti }) });
  K.elide('pf.tnl' + ti, f.take(46), y + base / 2, 46, t.name, silent ? 'g6' : 'ink', 'small');
  K.button('pf.mute' + ti, f.take(17), by, 17, bh, { cmd: 'track.mute', args: { t: ti }, label: '', col: 'g4', ink: 'white', acc: 'rec', iconSize: 12 });
  K.button('pf.solo' + ti, f.take(17), by, 17, bh, { cmd: 'track.solo', args: { t: ti }, label: '', col: 'amber', ink: 'ink', iconSize: 12 });
  const q = M.trackState && M.trackState[ti] ? M.trackState[ti].queued : -1;
  K.pick('pf.pat' + ti, f.take(30), by, 30, bh, { cmd: 'pattern.queue', opts: t.patterns.map(p => p.name), short: v => String(v + 1), get: () => t.cur, set: v => C.exec('pattern.queue', { t: ti, value: v }), tip: C.tipOf('pattern.queue', { t: ti }) + (q >= 0 ? ' (one is waiting)' : ''), ink: q >= 0 ? 'recDk' : 'ink', menuW: 120 });
  if (t.mode !== 3) { const fo = t.follow || 'DEGREE';
    K.menuButton('pf.f' + ti, f.take(28), by, 28, bh, { cmd: 'menu.follow', icon: null, label: ['OFF', 'DEG', 'SEM', 'TON'][Math.max(0, V.FOLLOWS.indexOf(fo))], on: fo !== 'OFF', col: 'amber', ink: 'ink', inkOff: 'recDk', font: 'small', menuW: 210, tip: t.name + (fo !== 'OFF' ? ' follows the chords: ' + fo : ' does not follow the chords (OFF)') + '. Click to choose', items: () => V.followItems(ti) }); }
  else f.take(28);
  if (V.tableOpOf && V.tableOpOf(ti) >= 0 && base >= 17) V.cubeGlyph(ti, x + hw - 36, y + Math.round((base - 1 - 16) / 2), 'pf.cube' + ti); // its TABLE, live
  K.button('pf.open' + ti, x + hw - 16, by, 14, bh, { cmd: 'perform.expand', args: { t: ti }, label: '', flat: true, iconSize: 12 });
  // the bars of the SET
  const keys = V.perfKeys(), cw = (w - hw) / keys.length;
  keys.forEach((k, j) => V.perfCell(ti, k, Math.round(x + hw + j * cw + 2), by, Math.round(cw) - 4, bh, { idp: 'pf' }));
  if (U.perform.open !== ti) return;
  // opened: every control, named, five a line; the strip EQ's switch
  const gy = y + base + 2, per = 5, gw = (w - 8 - 34) / per;
  K.button('pf.eq' + ti, x + 6, gy, 30, 16, { cmd: 'track.eqOn', args: { t: ti }, font: 'small', col: 'select', icon: null });
  PERF.forEach((P, j) => { if (j >= 15) return; V.perfCell(ti, P.k, Math.round(x + 40 + (j % per) * gw), gy + Math.floor(j / per) * 18, Math.round(gw) - 4, 16, { idp: 'pfx', label: P.short + ' ' }); });
};

// ======================================================================= the panel beside ARRANGE (both views)
V.perfPanel = (x, y, w, h) => {
  G.bevel(x, y, w, h, true, 'g12'); G.frame(x - 1, y - 1, w + 2, h + 2, 'g5');
  const ix = x + 5, iw = w - 10; let yy = y + 5;
  K.button('pf.rec', ix, yy, iw - 26, 18, { cmd: 'perform.record', col: 'rec', acc: 'rec', ink: 'white', font: 'small' });
  K.button('pf.stop', ix + iw - 22, yy, 22, 18, { cmd: 'perform.stop', label: '' }); yy += 21;
  const pw = (iw - 4) / 3, plw = [Math.floor((iw - 62) / 2), Math.floor((iw - 62) / 2), 58];
  [0, 1, 2].forEach(v => K.button('pf.play' + v, ix + (v ? plw[0] + 2 : 0) + (v === 2 ? plw[1] + 2 : 0), yy, plw[v], 16, { cmd: 'perform.play', args: { v }, col: 'select', font: 'small' })); yy += 19;
  D.SMOOTH.forEach((sm, v) => K.button('pf.smooth.' + v, Math.round(ix + (v % 3) * (pw + 2)), yy + Math.floor(v / 3) * 18, Math.round(pw), 16, { cmd: 'perform.smooth', args: { v }, col: 'amber', ink: 'ink', font: 'small', icon: null, dbl: () => C.exec('perform.smooth', { v: 1 }) }));
  yy += 40;
  // the master's bars: the output and the three returns
  MASTER.forEach((F, k) => { const cl = ctlMaster(F.k); if (!cl) return; bar(cl, ix, yy, iw, 14, { id: 'pf.m' + k, col: F.col, label: F.name, cmd: 'perform.master', args: { k: F.k }, tip: C.tipOf('perform.master', { k: F.k }) }); yy += 16; });
  yy += 4;
  remix(ix, yy, iw, y + h - yy - 4);
};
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

// ======================================================================= the scenes, as tiles to launch (PERFORM view)
V.perfScenes = (x, y, w, h) => {
  const s = M.song, n = s.tracks.length, rows = h >= 90 ? 2 : 1;
  G.fill(x, y, w, 1, 'g6');
  K.label('pf.sc', x, y + 10, 64, 'SCENES', 'g3', 'small');
  const plusW = 76, gap = 4, ty = y + 4, th = (h - 6 - gap * (rows - 1)) / rows, area = w - 66 - plusW - gap;
  const cols = Math.max(1, Math.floor((area + gap) / (96 + gap))), tw = (area - (cols - 1) * gap) / cols, per = cols * rows;
  const pages = Math.max(1, Math.ceil(s.scenes.length / per)); U.perform.scenePage = K.clamp(U.perform.scenePage || 0, 0, pages - 1);
  const first = U.perform.scenePage * per;
  if (pages > 1) {
    K.button('pf.scup', x, y + 18, 28, Math.min(18, h - 20), { cmd: 'scenes.page', args: { d: -1 }, label: '', disabled: U.perform.scenePage === 0 });
    K.button('pf.scdn', x + 31, y + 18, 28, Math.min(18, h - 20), { cmd: 'scenes.page', args: { d: 1 }, label: '', disabled: U.perform.scenePage >= pages - 1 });
  }
  s.scenes.slice(first, first + per).forEach((sc, j) => {
    const k = first + j, tx = x + 66 + (j % cols) * (tw + gap), tyk = ty + Math.floor(j / cols) * (th + gap);
    const on = s.curScene === k, hv = K.isHover('pf.scene' + k), col = sc.color && G.C[sc.color] ? sc.color : 'select';
    K.bevel3(tx, tyk, tw, th, false, on ? col : hv ? 'g13' : 'g12');
    K.elide('pf.scn' + k, tx + 5, tyk + 8, tw - (on || hv ? 46 : 10), sc.name, on ? 'white' : 'ink', 'small');
    const mw = (tw - 10) / n, my = tyk + 15, mh = th - 19;
    if (mh >= 2) for (let t = 0; t < n; ++t) G.fill(tx + 5 + t * mw, my, Math.max(1, mw - 1), mh, sc.pats[t] >= 0 ? G.TRACK[t % 8] : 'g8');
    K.region(tx, tyk, tw, th, { id: 'pf.scene' + k, cursor: 'finger', cmd: 'scene.launch', tip: C.tipOf('scene.launch', { i: k }), click: () => C.exec('scene.launch', { i: k }), wheel: d => C.exec('scenes.page', { d: -d }) });
    if (on || hv) {
      K.button('pf.scren' + k, tx + tw - 20, tyk + 2, 17, 12, { cmd: 'scene.rename', args: { i: k }, label: '', flat: true });
      K.button('pf.scdel' + k, tx + tw - 39, tyk + 2, 17, 12, { cmd: 'scene.delete', args: { i: k }, label: '', flat: true });
    }
  });
  const tx = x + w - plusW, th2 = h - 6, hv = K.isHover('pf.addscene');
  K.bevel3(tx, ty, plusW, th2, K.isDrag('pf.addscene'), hv ? 'plus' : 'plusDk');
  G.icon('plus', tx + 6, ty + th2 / 2 - 6, 'white', 'white', 12);
  K.label('pf.addl', tx + 20, ty + th2 / 2, plusW - 24, 'SCENE', 'white', 'small');
  K.region(tx, ty, plusW, th2, { id: 'pf.addscene', cursor: 'finger', cmd: 'scene.capture', tip: C.tipOf('scene.capture'),
    click: () => { C.exec('scene.capture'); U.perform.scenePage = Math.floor((M.song.scenes.length - 1) / per); } });
};
})();
