// STELLATE 88: LO-RES PLAY (spec 13.6; 14.3's PERFORM, a track at a time). The track large (its colour, its name,
// what it plays), the one before and the next a tap or a swipe away, MUTE and SOLO; its patterns as big chips (a tap
// queues one for the next bar); three bars of the SET played as PERFORM plays them (perform.gesture: smoothed, and
// written into the pattern as a lane with RECORD GESTURES on). Defines V.lo's track header (MIX has it too).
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
  const bw = o.title ? 0 : 30, cx = x + 30, ex = (o.extra || []).reduce((n, b) => n + b.w + 2, 0), cw = w - 60 - ex - (bw ? 2 * (bw + 2) : 0);
  let bx = cx + cw + 2;
  (o.extra || []).forEach(b => { LO.btn(b.id, bx, y, b.w, h, b.o); bx += b.w + 2; });
  if (!o.title) {
    LO.btn('lo.mute', bx, y, bw, h, { cmd: 'track.mute', args: { t }, label: '', col: 'g4', ink: 'white', acc: 'rec' });
    LO.btn('lo.solo', bx + bw + 2, y, bw, h, { cmd: 'track.solo', args: { t }, label: '', col: 'amber', ink: 'ink' });
  }
  // the card: the colour, the kind, the name (large), and a line of what it plays
  const id = 'lo.trk', pr = K.isDrag(id) && !K.drag.moved;
  K.bevel3(cx, y, cw, h, pr, o.title ? 'g12' : 'g13');
  G.fill(cx + 2, y + 2, 5, h - 4, col);
  const silent = !o.title && (tr.mute || (s.tracks.some(q => q.solo) && !tr.solo));
  if (!o.title) G.icon(D.MODE_ICON[tr.mode] || 'mPOLY', cx + 10, y + 3, silent ? 'g7' : 'ink');
  K.elide('lo.trk.n', cx + (o.title ? 11 : 25), y + 9, cw - (o.title ? 15 : 29), o.title || tr.name, silent ? 'g6' : 'ink', 'title');
  const pat = tr.patterns[tr.cur], ps = V.playStep(t), sc = s.scenes[s.curScene];
  const line = o.line || ((t + 1) + '/' + s.tracks.length + ' · ' + (pat ? pat.name : '—') + (ps != null && pat ? ' ' + (ps % pat.len + 1) + '/' + pat.len : '') + (sc ? ' · ' + sc.name : ''));
  K.elide('lo.trk.l', cx + 10, y + h - 8, cw - 14, line, 'g5', 'small');
  const m = Math.min(1, (M.meters && M.meters[o.title ? M.meters.length - 1 : t] || 0) * 1.4);
  G.fill(cx + 10, y + h - 3, (cw - 14) * m, 1, m > 0.95 ? 'rec' : 'play');
  K.region(cx, y, cw, h, { id, cursor: 'finger', cmds: ['lo.sheet', 'lo.track'], tip: (o.title || tr.name) + ': tap for the list of tracks; swipe left or right for the next',
    click: (mx, my, d) => { if (d && Math.abs(mx - d.x0) > 24) { C.exec('lo.track', { d: mx < d.x0 ? 1 : -1 }); return; } if (d && d.moved) return; C.exec('lo.sheet', { kind: 'tracks' }); },
    up: (mx, my, d) => { if (d && Math.abs(mx - d.x0) > 24 && !(mx >= cx && mx < cx + cw && my >= y && my < y + h)) C.exec('lo.track', { d: mx < d.x0 ? 1 : -1 }); } });
};

// the patterns as chips: a tap queues one (from the next bar; stopped, it is the one you are on); more than fit: a list
// (a chip as wide as its name, 28 to 64 px; the names cut where they must)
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
  if (i < n) LO.btn('lo.pat.more', cx, y, 28, h, { cmd: 'lo.sheet', args: { kind: 'patterns' }, label: '…', icon: null, font: 'title' });
};

LO.smoothNow = () => (M.song.perform && M.song.perform.smooth) || 'STEP';
LO.add({ key: 'play', draw(r) {
  const t = U.track, tr = M.song.tracks[t], x = r.x + 2, w = r.w - 4;
  LO.trackHeader(x, r.y + 1, w, 30);
  // the patterns; then RECORD GESTURES and the SET
  // (how a move of a bar is timed, as on PERFORM and MIX: SMOOTH, a tap lists the lengths; LATCH or HOLD, a tap flips it)
  const y2 = r.y + 33, sw = 54, mw = 44, hw = 40, sm = LO.smoothNow(), hold = !!U.perform.hold;
  LO.patternChips(x, y2, w - sw - 2 - 32 - mw - 2 - hw - 2, 26);
  LO.btn('lo.smooth', x + w - sw - 32 - hw - 2 - mw - 2, y2, mw, 26, { cmd: 'lo.sheet', args: { kind: 'smooth' }, label: D.SMOOTH_SHORT[D.SMOOTH.indexOf(sm)] || sm, icon: null, col: 'select', tip: 'SMOOTH: how long a move of a bar takes to arrive (' + sm + '). Tap for the lengths' });
  LO.btn('lo.hold', x + w - sw - 32 - hw - 2, y2, hw, 26, { cmd: 'perform.hold', args: { v: hold ? 0 : 1 }, label: hold ? 'HOLD' : 'LATCH', icon: null, on: hold, col: 'select', tip: hold ? 'HOLD: a move lasts while you hold the bar and goes back when you let go. Tap for LATCH' : 'LATCH: a move stays where you let go. Tap for HOLD' });
  LO.btn('lo.prec', x + w - sw - 32, y2, 30, 26, { cmd: 'perform.record', label: '', col: 'rec', acc: 'rec', ink: 'white' });
  const set = clamp(U.lo.set | 0, 0, LO.SETS.length - 1), next = (set + 1) % LO.SETS.length;
  LO.btn('lo.set', x + w - sw, y2, sw, 26, { cmd: 'lo.set', args: { v: next }, label: LO.SETS[set][0] + ' ›', on: false, tip: 'The bars: ' + LO.SETS[set][2] + '. Tap for ' + LO.SETS[next][0] });
  // the bars, large (a drum track has no filter of its own: the ones it has)
  const keys = LO.SETS[set][1].filter(k => V.perfCtl(t, k)), y3 = y2 + 28, bh = 26;
  keys.forEach((k, j) => V.perfCell(t, k, x, y3 + j * (bh + 1), w, bh, { idp: 'lo', label: (V.PERF.find(P => P.k === k) || {}).name }));
  if (!keys.length) K.label('lo.nobars', x + 4, y3 + 13, w - 8, tr.name + ' has none of these: tap ' + LO.SETS[set][0] + ' for others', 'g5', 'small');
} });
})();
