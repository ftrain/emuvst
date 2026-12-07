// STELLATE 88: LO-RES PLAY (spec 13.6; 14.3's PERFORM, a track at a time). Three views. BARS: the track large (its
// colour, its name, what it plays), the one before and the next a tap or a swipe away, MUTE and SOLO; its patterns as
// chips (a tap queues one for the next bar); three bars of a SET played as PERFORM plays them (perform.gesture:
// smoothed, written into the pattern as a lane with RECORD GESTURES on), or on a drum track its pads (PADS: mute, solo). REMIX: the thirteen pads and how they run.
// MOVES: how a move of a bar is timed (RECORD, ONCE, LOOP, PING-PONG, SMOOTH, LATCH or HOLD), the recorded lanes to
// clear, the master's bars. Defines V.lo's track header (MIX and NOTES have it too) and its PERFORM bar.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp;

// the track header: [<] the track (a tap lists the tracks; a swipe goes to the next) [M] [S] [>]. o.title: in place of
// the track (MIX's master); o.extra: buttons of the page's own after the card ([{id, w, o}]: LO.btn's)
LO.trackHeader = (x, y, w, h, o = {}) => {
  const s = M.song, t = U.track, tr = s.tracks[t], col = o.col || G.TRACK[t % 8];
  LO.btn('lo.prev', x, y, 28, h, { cmd: 'lo.track', args: { d: -1 }, label: '' });
  LO.btn('lo.next', x + w - 28, y, 28, h, { cmd: 'lo.track', args: { d: 1 }, label: '' });
  const bw = o.title || o.noMS ? 0 : 30, cx = x + 30, ex = (o.extra || []).reduce((n, b) => n + b.w + 2, 0), cw = w - 60 - ex - (bw ? 2 * (bw + 2) : 0);
  let bx = cx + cw + 2;
  (o.extra || []).forEach(b => { LO.btn(b.id, bx, y, b.w, h, b.o); bx += b.w + 2; });
  if (bw) {
    LO.btn('lo.mute', bx, y, bw, h, { cmd: 'track.mute', args: { t }, label: '', col: 'g4', ink: 'white', acc: 'rec' });
    LO.btn('lo.solo', bx + bw + 2, y, bw, h, { cmd: 'track.solo', args: { t }, label: '', col: 'amber', ink: 'ink' });
  }
  // the card: the colour, the kind, the name (large), and a line of what it plays
  const id = 'lo.trk', pr = K.isDrag(id) && !K.drag.moved;
  K.bevel3(cx, y, cw, h, pr, o.title ? 'g12' : 'g13');
  G.fill(cx + 2, y + 2, 5, h - 4, col);
  const silent = !o.title && (tr.mute || (s.tracks.some(q => q.solo) && !tr.solo));
  if (!o.title) G.icon(D.MODE_ICON[tr.mode] || 'mPOLY', cx + 10, y + 3, silent ? 'g7' : 'ink');
  K.elide('lo.trk.n', cx + (o.title ? 11 : 25), y + (h >= 30 ? 9 : 8), cw - (o.title ? 15 : 29), o.title || tr.name, silent ? 'g6' : 'ink', h >= 30 ? 'title' : 'small');
  const pat = tr.patterns[tr.cur], ps = V.playStep(t), sc = s.scenes[s.curScene];
  const line = o.line || ((t + 1) + '/' + s.tracks.length + ' · ' + (pat ? pat.name : '—') + (ps != null && pat ? ' ' + (ps % pat.len + 1) + '/' + pat.len : '') + (sc ? ' · ' + sc.name : ''));
  K.elide('lo.trk.l', cx + 10, y + h - 8, cw - 14, line, 'g5', 'small');
  const m = Math.min(1, (M.meters && M.meters[o.title ? M.meters.length - 1 : t] || 0) * 1.4);
  G.fill(cx + 10, y + h - 3, (cw - 14) * m, 1, m > 0.95 ? 'rec' : 'play');
  K.region(cx, y, cw, h, { id, cursor: 'finger', cmds: ['lo.sheet', 'lo.track'], args: { kind: 'tracks' }, tip: (o.title || tr.name) + '',
    click: (mx, my, d) => { if (d && Math.abs(mx - d.x0) > 24) { C.exec('lo.track', { d: mx < d.x0 ? 1 : -1 }); return; } if (d && d.moved) return; C.exec('lo.sheet', { kind: 'tracks' }); },
    up: (mx, my, d) => { if (d && Math.abs(mx - d.x0) > 24 && !(mx >= cx && mx < cx + cw && my >= y && my < y + h)) C.exec('lo.track', { d: mx < d.x0 ? 1 : -1 }); } });
};

// a PERFORM control as a bar a finger plays (14.3): drag along it (a gesture: smoothed as SMOOTH says, recorded with
// RECORD on), or tap where it should go; up and down scroll the list it is in. A red L: a recorded lane moves it; the
// long press can clear it, type a value, modulate or automate it. k: V.PERF's key; o.master: a master fader
LO.perfBar = (id, t, k, x, y, w, h, o = {}) => {
  const master = !!o.master, cl = master ? null : V.perfCtl(t, k); if (!master && !cl) return null;
  const cmd = master ? 'perform.master' : 'perform.gesture', a0 = master ? { k } : { t, k }, b = master ? masterRange(k) : cl; if (!b) return null;
  const val = () => master ? M.song && V.perfMasterValue(k) : V.perfValue(t, k), v = val(), f = clamp((v - b.min) / ((b.max - b.min) || 1), 0, 1), col = o.col || (master ? 'g3' : G.TRACK[t % 8]);
  const lane = !master && ((V.pattern && (M.song.tracks[t].patterns[M.song.tracks[t].cur] || {}).lanes) || []).some(l => l.dst === cl.P.lane);
  G.fill(x, y, w, h, 'well'); G.frame(x, y, w, h, K.isDrag(id) ? 'white' : 'wellLine2');
  if (b.min < 0 || (cl && cl.P.mid)) { const z = Math.round(x + w / 2), e = x + 1 + (w - 2) * f; G.fill(Math.min(z, e), y + 1, Math.max(1, Math.abs(e - z)), h - 2, col); G.fill(z, y, 1, h, 'wellText'); }
  else G.fill(x + 1, y + 1, (w - 2) * f, h - 2, col);
  const tgt = cl ? U.perform.targets[cl.key] : null;
  if (tgt != null) { const tf = clamp((tgt - b.min) / (b.max - b.min), 0, 1); G.fill(x + 1 + (w - 4) * tf, y - 1, 3, h + 2, 'amber'); }
  let lx = x + 4;
  if (lane) { G.fill(x + 1, y + 1, 10, h - 2, 'rec'); K.label(id + '.lane', x + 1, y + h / 2, 10, 'L', 'white', 'small', 'center'); lx = x + 14; }
  const label = o.label || (V.PERF.find(P => P.k === k) || {}).name || k, vs = String(Math.round(tgt != null ? tgt : v)), vw = Math.ceil(G.tw(vs, 'small')) + 3;
  K.elide(id + '.n', lx + G.dot(), y + h / 2 + G.dot(), w - (lx - x) - vw - 8, label, 'black', 'small'); K.elide(id + '.nn', lx, y + h / 2, w - (lx - x) - vw - 8, label, 'white', 'small');
  K.label(id + '.vs', x + w - vw - 4 + G.dot(), y + h / 2 + G.dot(), vw, vs, 'black', 'small', 'right'); K.label(id + '.v', x + w - vw - 4, y + h / 2, vw, vs, 'white', 'small', 'right');
  const at = mx => clamp(Math.round(b.min + (mx - x) / w * (b.max - b.min)), b.min, b.max);
  const go = (value, final, sm) => C.exec(cmd, Object.assign({}, a0, { value, final, smooth: sm }), { merge: K.drag ? 'drag:' + K.drag.t0 : null });
  const dest = !master && V.destFor ? V.destFor('perform.gesture', { t, k }) : null;
  return K.region(x, y, w, h, { id, cursor: 'ew', kind: 'perf', axis: 'x', cmd, args: a0, dest, tip: C.tipOf(cmd, a0),
    get: val, set: nv => go(clamp(Math.round(nv), b.min, b.max), true, 'JUMP'), min: b.min, max: b.max, def: b.def,
    extra: lane ? [{ id: 'clear', label: 'CLEAR', cmd: 'perform.clearLane', args: { t, k } }] : null,
    move: mx => { const d = K.drag; if (!d.lock) { if (Math.abs(mx - d.x0) < 5) return; d.lock = 1; } go(at(mx), false); },
    up: (mx, my, d) => { if (d && d.lock && !d.passed) go(at(mx), true); },
    click: (mx, my, d) => { if (d && d.moved) return; go(at(mx), true); },
    wheel: dd => go(clamp(val() + dd * Math.max(1, Math.round((b.max - b.min) / 64)), b.min, b.max), true, 'JUMP') });
};
const MASTERS = [['MASTER', 'OUT', 'g3'], ['RETURNA', 'RETURN A', 't3'], ['RETURNB', 'RETURN B', 't5'], ['RETURNC', 'RETURN C', 't6']];
const masterRange = k => { const i = M.paramIndex ? M.paramIndex(-1, k) : -1, q = M.PARAMS && M.PARAMS[i]; return q ? { min: q.min, max: q.max, def: q.def, i } : null; };
V.perfMasterValue = k => { const r = masterRange(k); if (!r) return 0; const q = M.PARAMS[r.i], p = (q.track != null ? ['tracks', q.track] : []).concat(q.at); const v = window.S88Ops.get(M.song, p); return v == null ? q.def : v; };

// the patterns as chips: a tap queues one (from the next bar; stopped, it is the one you are on); more than fit: a list
LO.patternChips = (x, y, w, h) => {
  const t = U.track, tr = M.song.tracks[t], n = tr.patterns.length, q = M.trackState && M.trackState[t] ? M.trackState[t].queued : -1, blink = Math.floor(K.now() / 250) % 2 === 0;
  const ws = tr.patterns.map(p => clamp(Math.ceil(G.tw(p.name, 'small')) + 10, 28, 64));
  let cx = x, i = 0;
  for (; i < n; ++i) {
    const room = x + w - cx, last = i === n - 1;
    if (ws[i] > room - (last ? 0 : 30)) break; // (room for the … that lists the rest)
    const p = tr.patterns[i];
    LO.btn('lo.pat.' + i, cx, y, ws[i], h, { cmd: 'pattern.queue', args: { t, value: i }, label: G.fit(p.name, ws[i] - 6, 'small'), on: tr.cur === i, col: G.TRACK[t % 8], ink: 'ink', face: q === i && blink ? 'amber' : null });
    cx += ws[i] + 2;
  }
  if (i < n || !n) LO.btn('lo.pat.more', cx, y, 28, h, { cmd: 'lo.sheet', args: { kind: 'patterns' }, label: '…', icon: null, font: 'title' });
};
LO.smoothNow = () => (M.song.perform && M.song.perform.smooth) || 'STEP';

// ======================================================================= BARS
function bars(r) {
  const t = U.track, tr = M.song.tracks[t], x = r.x + 2, w = r.w - 4;
  LO.trackHeader(x, r.y + 1, w, 30);
  const y2 = r.y + 33, sw = 54, vw = 46;
  LO.patternChips(x, y2, w - sw - 2 - 32 - 2 * (vw + 2), 26);
  LO.btn('lo.p.remix', x + w - sw - 32 - 2 * (vw + 2), y2, vw, 26, { cmd: 'lo.view', args: { page: 'play', v: 'remix' }, label: 'REMIX', icon: null, tip: 'REMIX pads' });
  LO.btn('lo.p.moves', x + w - sw - 32 - (vw + 2), y2, vw, 26, { cmd: 'lo.view', args: { page: 'play', v: 'moves' }, label: 'MOVES', icon: null, tip: 'Move timing, recorded lanes, the master' });
  LO.btn('lo.prec', x + w - sw - 32, y2, 30, 26, { cmd: 'perform.record', label: '', col: 'rec', acc: 'rec', ink: 'white' });
  let set = clamp(U.lo.set | 0, 0, LO.SETS.length - 1), next = (set + 1) % LO.SETS.length;
  if (!LO.setOk(set)) set = 0; // (PADS on a track that is not a drum track: the first)
  if (!LO.setOk(next)) next = 0;
  LO.btn('lo.set', x + w - sw, y2, sw, 26, { cmd: 'lo.set', args: { v: next }, label: LO.SETS[set][0] + ' ›', on: false, tip: 'Now ' + LO.SETS[set][2].toLowerCase() + '. Tap for ' + LO.SETS[next][0] });
  if (LO.SETS[set][0] === 'PADS') { pads(x, y2 + 28, w, r.y + r.h - y2 - 29); return; }
  // the bars, large (a drum track has no filter of its own: the ones it has)
  const keys = LO.SETS[set][1].filter(k => V.perfCtl(t, k)), y3 = y2 + 28, bh = 26;
  keys.forEach((k, j) => LO.perfBar('lo.' + k + '.' + t, t, k, x, y3 + j * (bh + 1), w, bh, { label: (V.PERF.find(P => P.k === k) || {}).name }));
  if (!keys.length) K.label('lo.nobars', x + 4, y3 + 13, w - 8, tr.name + ' has none of these: tap ' + LO.SETS[set][0] + ' for others', 'g5', 'small');
}

// a drum track's pads (the SET PADS): two rows of four, a tap on one mutes it (dimmed while it is silent), S solos it
function pads(x, y, w, h) {
  const t = U.track, tr = M.song.tracks[t], col = G.TRACK[t % 8], cs = K.cols(x, w, ['1fr', '1fr', '1fr', '1fr'], 2), rh = Math.floor((h - 2) / 2), sw = 28;
  for (let k = 0; k < 8; ++k) {
    const c = cs[k & 3], y0 = y + (k >> 2) * (rh + 2), off = V.padOff(tr, k), muted = V.padBit(tr, 'padMute', k), solo = V.padBit(tr, 'padSolo', k), bw = c[1] - sw - 2;
    LO.btn('lo.pm.' + k, c[0], y0, bw, rh, { cmd: 'pad.mute', args: { t, pad: k }, label: '', icon: null, on: false, face: off ? 'g8' : null });
    if (!off) G.fill(c[0] + 3, y0 + rh - 6, bw - 6, 3, col);
    if (muted) G.icon('mute', c[0] + bw - 15, y0 + 3, 'g4');
    K.elide('lo.pm.n' + k, c[0] + 4, y0 + rh / 2 - 2, bw - (muted ? 20 : 8), V.padShort(tr, k), off ? 'g6' : 'ink', 'small');
    LO.btn('lo.ps.' + k, c[0] + bw + 2, y0, sw, rh, { cmd: 'pad.solo', args: { t, pad: k }, label: '', col: 'amber', ink: 'ink', on: solo });
  }
}

// ======================================================================= REMIX
const REMIX_N = 13;
LO.opts['remix.len'] = () => ['1/4 BAR', '1/2 BAR', '1 BAR', '2 BARS', '4 BARS', '8 BARS'];
LO.opts['remix.target'] = () => ['MASTER'].concat(M.song.tracks.map(t => t.name));
function remix(r, p) {
  const b = LO.header(r, p), R = U.perform.remix, modes = remixModes();
  const pads = []; for (let i = 0; i < modes.length; i += 3) pads.push({ row: modes.slice(i, i + 3).map(m => ({ btn: { cmd: 'remix.pad', args: { mode: m }, label: m, icon: G.remixIcon ? G.remixIcon(m) : 'stutter', iconSize: 16, on: R.mode === m, col: 'amber', ink: 'ink',
    hold: R.hold ? on => C.exec('remix.pad', { mode: m, on }) : null, click: R.hold ? null : () => C.exec('remix.pad', { mode: m }) } })).concat(Array(3 - Math.min(3, modes.length - i)).fill(null).map(() => ({ draw() {} }))) });
  LO.form('lo.rx', b, pads.concat([
    { row: [{ pick: 'remix.len', label: 'LENGTH' }, { pick: 'remix.target', label: 'ON' }] },
    { row: [{ btn: { cmd: 'remix.hold', args: { v: 0 }, col: 'select' } }, { btn: { cmd: 'remix.hold', args: { v: 1 }, col: 'select' } }] },
    { bar: 'remix.mix', label: 'MIX', col: 'rec', o: { min: 0, max: 100, def: 100 } },
    { row: [{ num: 'remix.seed', label: 'SEED', o: { min: 1, max: 999, def: 1 } }, { w: 60, btn: { cmd: 'remix.dice', label: '', icon: 'dice' } }] },
  ]));
}
// the REMIX modes, as the command knows them
const remixModes = () => { const out = []; const c = C.get('remix.pad'), ctx = C.ctx(); ['STUTTER', 'SLOWDOWN', 'SPEED UP', 'HALF TIME', 'DOUBLE TIME', 'REVERSE', 'SHUFFLE', 'SCRATCH', 'GATE', 'BUILD', 'ECHO OUT', 'FILTER DROP', 'AUTO REMIX'].forEach(m => { if (!c.when || c.when(ctx, { mode: m })) out.push(m); }); return out.slice(0, REMIX_N); };

// ======================================================================= MOVES
function moves(r, p) {
  const b = LO.header(r, p), t = U.track, tr = M.song.tracks[t], pat = tr.patterns[tr.cur] || { lanes: [] };
  const sm = D.SMOOTH.map((n, v) => ({ btn: { cmd: 'perform.smooth', args: { v }, label: (D.SMOOTH_SHORT || D.SMOOTH)[v], col: 'amber', ink: 'ink' } }));
  const lanes = V.PERF.filter(P => pat.lanes.some(l => l.dst === P.lane));
  LO.form('lo.mv', b, [
    { row: [{ btn: { cmd: 'perform.record', col: 'rec', acc: 'rec', ink: 'white', icon: 'rec' } }, { btn: { cmd: 'perform.stop', icon: 'stop' } }] },
    { row: [0, 1, 2].map(v => ({ btn: { cmd: 'perform.play', args: { v }, col: 'select' } })) },
    { head: 'SMOOTH' },
    { row: sm.slice(0, 4) }, { row: sm.slice(4, 8) },
    { row: [{ btn: { cmd: 'perform.hold', args: { v: 0 }, col: 'select' } }, { btn: { cmd: 'perform.hold', args: { v: 1 }, col: 'select' } }] },
    { head: tr.name + ' · ' + pat.name + ': LANES RECORDED' },
    lanes.length ? null : { text: 'NONE', col: 'g5' },
    ...lanes.map(P => ({ row: [{ label: P.name }, { w: 90, btn: { cmd: 'perform.clearLane', args: { t, k: P.k }, label: 'CLEAR', icon: 'del' } }] })),
    lanes.length ? { btn: { cmd: 'perform.clearTrack', args: { t }, icon: 'trash' } } : null,
    { head: 'THE MASTER' },
    ...MASTERS.filter(([k]) => masterRange(k)).map(([k, n, col]) => ({ draw: (x, y, w, h) => LO.perfBar('lo.mv.m.' + k, -1, k, x, y, w, h, { master: true, label: n, col }) })),
  ]);
}

LO.add({ key: 'play', name: 'PLAY', icon: 'pPerform', tab: 'play', hi: 'arrange',
  covers: ['lo.track', 'track.mute', 'track.solo', 'track.select', 'track.add', 'track.addPreset', 'pattern.queue', 'pattern.new', 'pattern.dup', 'pattern.clear', 'pattern.delete', 'cell.newNotes'],
  views: [{ key: 'bars', name: 'BARS', covers: ['lo.set', 'perform.gesture', 'perform.record', 'pad.mute', 'pad.solo'] }, { key: 'remix', name: 'REMIX', covers: ['remix.*'] },
    { key: 'moves', name: 'MOVES', covers: ['perform.play', 'perform.stop', 'perform.smooth', 'perform.hold', 'perform.clearLane', 'perform.clearTrack', 'perform.master'] }],
  draw(r, p) { const v = LO.viewOf('play'); if (v === 'remix') remix(r, p); else if (v === 'moves') moves(r, p); else bars(r, p); } });
})();
