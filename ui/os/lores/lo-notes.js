// STELLATE 88: LO-RES NOTES (spec 13.6). One track's pattern, one thing at a time. A drum track as a 1980 drum
// machine has it: choose a pad (a tap plays it), and its sixteen steps are sixteen big keys in two rows of eight (a
// tap puts a hit there or takes it away), four colours for the four beats; under them the whole pattern, small. A
// pitched track as a piano roll a phone can use: the scale's rows (and any row with a note), cells as large as the
// zoom says, a tap draws a note (as long as LEN) or takes one away, a drag from an empty cell draws a longer one, a
// drag of a note moves it; the arrows scroll, - and + zoom (no pinch).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp, rnd = (r, n) => Math.floor(r() * n);
const ZOOM = [[10, 10], [16, 14], [24, 22]]; // a cell: [step width, row height]
const LENS = [1, 2, 4, 8];
C.defs('lores', [
  { id: 'lo.zoom', label: (c, a) => a.d < 0 ? 'ZOOM OUT' : 'ZOOM IN', noIcon: 'its label, - or +', when: (c, a) => U.lo.zoom + a.d >= 0 && U.lo.zoom + a.d < ZOOM.length, tip: (c, a) => a.d < 0 ? 'Smaller cells: more steps and notes at once' : 'Bigger cells: easier to hit', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.lo.zoom = clamp(U.lo.zoom + a.d, 0, ZOOM.length - 1); } },
  { id: 'lo.scroll', label: (c, a) => a.axis === 'y' ? (a.d < 0 ? 'LOWER NOTES' : 'HIGHER NOTES') : (a.d < 0 ? 'EARLIER STEPS' : 'LATER STEPS'), icon: (c, a) => a.axis === 'y' ? (a.d < 0 ? 'down' : 'up') : (a.d < 0 ? 'left' : 'right'),
    tip: (c, a) => a.axis === 'y' ? (a.d < 0 ? 'Scroll down to lower notes' : 'Scroll up to higher notes') : (a.d < 0 ? 'Scroll to the steps before' : 'Scroll to the steps after'), gen: (c, r) => ({ axis: r() < 0.5 ? 'x' : 'y', d: r() < 0.5 ? -1 : 1 }),
    run: (c, a) => { if (a.axis === 'y') U.lo.sy = Math.max(0, (U.lo.sy < 0 ? 0 : U.lo.sy) + a.d * 3); else U.lo.sx = Math.max(0, U.lo.sx + a.d * 8); } },
  { id: 'lo.len', label: 'NOTE LENGTH', noIcon: 'its label', short: () => 'LEN ' + LENS[U.lo.len | 0], tip: () => 'A tap draws a note ' + LENS[U.lo.len | 0] + ' step' + (LENS[U.lo.len | 0] > 1 ? 's' : '') + ' long. Tap for longer', gen: (c, r) => ({ v: rnd(r, LENS.length) }),
    run: (c, a) => { U.lo.len = a.v != null ? clamp(a.v, 0, LENS.length - 1) : ((U.lo.len | 0) + 1) % LENS.length; } },
  { id: 'lo.page', label: (c, a) => a.d < 0 ? 'STEPS BEFORE' : 'STEPS AFTER', icon: (c, a) => a.d < 0 ? 'left' : 'right', when: (c, a) => { const n = Math.ceil(c.pat.len / 16); return U.lo.page + a.d >= 0 && U.lo.page + a.d < n; },
    tip: (c, a) => (a.d < 0 ? 'The sixteen steps before' : 'The next sixteen steps') + ' (' + c.pat.len + ' in all)', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.lo.page = Math.max(0, U.lo.page + a.d); } },
]);

// the SUB button (section 19), when the pattern has SUBs: the variant of the first one playing (else shown); a tap
// lists them
function subButton(x, y, w, h) {
  const c = C.ctx(), subs = c.pat.subs || []; if (!subs.length) return false;
  const pv = V.subPlaying ? V.subPlaying(c, 0) : null, v = pv != null ? pv : subs[0].sel || 0;
  LO.btn('lo.n.sub', x, y, w, h, { cmd: 'lo.sheet', args: { kind: 'subs' }, label: String.fromCharCode(65 + v), icon: 'sub', col: 'amber', ink: 'ink', on: pv != null, tip: 'SUB 1 plays variant ' + String.fromCharCode(65 + v) + '. Tap for the SUBs and their variants' });
  return true;
}
// the SUBs as amber frames on a grid: box(u) -> [x, y, w, h] or null
const subFrames = (box) => { for (const u of V.pattern().subs || []) { const b = box(u); if (b) G.frame(...b.map(Math.round), 'amber'); } };
// the pattern button: its name; a tap lists the patterns (and NEW)
function patternButton(x, y, w, h) {
  const p = V.pattern();
  LO.btn('lo.n.pat', x, y, w, h, { cmd: 'lo.sheet', args: { kind: 'patterns' }, label: G.fit(p.name, w - 24, 'small'), icon: 'pPattern', col: G.TRACK[U.track % 8], tip: 'Pattern ' + p.name + ', ' + p.len + ' steps: tap for the others, or a new one' });
}

// ======================================================================= a drum track: pads, then the steps of the pad
const BEAT = ['t0', 't1', 'accent', 'paper']; // the four beats, as a TR-808 colours its keys
function drums(r) {
  const t = U.track, tr = V.tr(), pat = V.pattern(), x = r.x + 2, w = r.w - 4, col = G.TRACK[t % 8];
  const pages = Math.max(1, Math.ceil(pat.len / 16)); U.lo.page = clamp(U.lo.page | 0, 0, pages - 1);
  const pg = U.lo.page, s0 = pg * 16, ps = V.playStep(t), now = ps != null ? ps % pat.len : -1;
  // the top row: the pattern, the steps page, a groove
  const y1 = r.y + 1, f = K.flow(x, y1, 2);
  patternButton(f.take(70), y1, 70, 26);
  LO.btn('lo.n.pgL', f.take(30), y1, 30, 26, { cmd: 'lo.page', args: { d: -1 }, label: '' });
  const lw = 58, lx = f.take(lw); K.label('lo.n.pgl', lx, y1 + 13, lw, (s0 + 1) + '-' + Math.min(pat.len, s0 + 16) + '/' + pat.len, 'ink', 'small', 'center');
  LO.btn('lo.n.pgR', f.take(30), y1, 30, 26, { cmd: 'lo.page', args: { d: 1 }, label: '' });
  if (f.x + 48 <= x + w - 68) subButton(f.take(48), y1, 48, 26);
  LO.btn('lo.n.groove', x + w - 66, y1, 66, 26, { cmd: 'lo.sheet', args: { kind: 'grooves' }, label: 'GROOVE', icon: 'star' });
  // the eight pads: a tap plays one and chooses it
  const y2 = y1 + 28, cs = K.cols(x, w, Array(8).fill('1fr'), 2);
  for (let k = 0; k < 8; ++k) {
    const nm = ((tr.kit || [])[k] || {}).name || 'PAD ' + (k + 1), on = U.pad === k, act = M.activity && M.activity[t] ? M.activity[t][k] || 0 : 0;
    LO.btn('lo.n.pad' + k, cs[k][0], y2, cs[k][1], 28, { cmd: 'drum.pad', args: { pad: k, tap: true }, label: '', icon: null, on, col, ink: 'ink' });
    if (act > 0.3) G.fill(cs[k][0] + 3, y2 + 3, 4, 4, 'rec');
    K.elide('lo.n.padl' + k, cs[k][0] + 3, y2 + 14, cs[k][1] - 6, nm.replace(/^PAD /, ''), on ? 'ink' : 'g3', 'small', 'center');
  }
  // the sixteen steps of the pad: two rows of eight
  const y3 = y2 + 31, sh = 30;
  for (let j = 0; j < 16; ++j) {
    const s = s0 + j, row = j >> 3, c = cs[j & 7], y = y3 + row * (sh + 2), id = 'lo.n.st' + j;
    if (s >= pat.len) { G.fill(c[0], y, c[1], sh, 'g10'); continue; }
    const hit = pat.notes.find(n => n.n === U.pad && n.s === s), pr = K.isDrag(id);
    K.bevel3(c[0], y, c[1], sh, pr, hit ? col : 'g12');
    G.fill(c[0] + 3, y + sh - 7, c[1] - 6, 3, BEAT[(s >> 2) & 3]);
    if (hit && hit.a) G.icon('accent', c[0] + c[1] - 15, y + 3, 'ink');
    K.label(id + '.n', c[0] + 4, y + 9, c[1] - 8, String(s + 1), hit ? 'ink' : 'g6', 'small');
    if (s === now) G.frame(c[0] + 1, y + 1, c[1] - 2, sh - 2, 'rec', 2);
    if ((pat.subs || []).some(u => s >= u.s && s < u.s + u.len && U.pad >= u.lo && U.pad <= u.hi)) G.fill(c[0] + 2, y + 2, c[1] - 4, 2, 'amber'); // (in a SUB)
    K.region(c[0], y, c[1], sh, { id, cursor: 'finger', cmd: 'drum.hit', tip: 'Step ' + (s + 1) + ' of ' + (((tr.kit || [])[U.pad] || {}).name || 'the pad') + ': tap to ' + (hit ? 'take the hit away' : 'put a hit there'), click: () => C.exec('drum.hit', { s, pad: U.pad }) });
  }
  // the whole pattern, small: eight lanes, the page shown framed
  const y4 = y3 + 2 * (sh + 2), oh = r.y + r.h - y4 - 1, sw = w / pat.len, lh = Math.max(1, Math.floor(oh / 8));
  G.fill(x, y4, w, oh, 'well');
  for (const n of pat.notes) if (n.n >= 0 && n.n < 8) G.fill(x + n.s * sw, y4 + n.n * lh, Math.max(1, sw - 1), Math.max(1, lh - (lh > 2 ? 1 : 0)), n.n === U.pad ? 'white' : col);
  subFrames(u => u.lo > 7 ? null : [x + u.s * sw, y4 + u.lo * lh, Math.max(2, u.len * sw), Math.max(2, (Math.min(7, u.hi) - u.lo + 1) * lh)]);
  G.frame(x + s0 * sw, y4, Math.min(16, pat.len - s0) * sw, oh, 'amber');
  if (now >= 0) G.fill(x + now * sw, y4, Math.max(1, sw), oh, 'rec');
  K.region(x, y4, w, oh, { id: 'lo.n.over', tip: 'The whole pattern, every pad (the one you are on in white); the steps shown are framed' });
}

// ======================================================================= a pitched track: a piano roll for a finger
const rowsOf = pat => { // the scale's rows, and any row with a note on it, low to high
  const have = new Set(pat.notes.map(n => n.n)), out = [];
  for (let n = 24; n <= 108; ++n) if (M.inScale(n, M.song) || have.has(n)) out.push(n);
  return out;
};
function roll(r) {
  const t = U.track, pat = V.pattern(), x = r.x + 2, w = r.w - 4, col = G.TRACK[t % 8], mono = V.mono();
  const y1 = r.y + 1, f = K.flow(x, y1, 2);
  patternButton(f.take(58), y1, 58, 26);
  LO.btn('lo.n.l', f.take(28), y1, 28, 26, { cmd: 'lo.scroll', args: { axis: 'x', d: -1 }, label: '' });
  LO.btn('lo.n.r', f.take(28), y1, 28, 26, { cmd: 'lo.scroll', args: { axis: 'x', d: 1 }, label: '' });
  LO.btn('lo.n.u', f.take(28), y1, 28, 26, { cmd: 'lo.scroll', args: { axis: 'y', d: 1 }, label: '' });
  LO.btn('lo.n.d', f.take(28), y1, 28, 26, { cmd: 'lo.scroll', args: { axis: 'y', d: -1 }, label: '' });
  LO.btn('lo.n.zo', f.take(28), y1, 28, 26, { cmd: 'lo.zoom', args: { d: -1 }, label: '-', font: 'title' });
  LO.btn('lo.n.zi', f.take(28), y1, 28, 26, { cmd: 'lo.zoom', args: { d: 1 }, label: '+', font: 'title' });
  const sub = (pat.subs || []).length ? 36 : 0, lw = x + w - f.x - (sub ? sub + 2 : 0); LO.btn('lo.n.len', f.take(lw), y1, lw, 26, { cmd: 'lo.len', label: (sub ? '' : 'LEN ') + LENS[U.lo.len | 0], tip: C.tipOf('lo.len') });
  if (sub) subButton(f.x, y1, sub, 26);
  // the grid: the names of the rows down the left, then the cells
  const [cw, rh] = ZOOM[clamp(U.lo.zoom | 0, 0, ZOOM.length - 1)], gy = y1 + 28, gh = r.y + r.h - gy - 1, kx = x, kw = 22, gx = x + kw + 1, gw = w - kw - 1;
  const rows = rowsOf(pat), vr = Math.max(1, Math.floor(gh / rh)), vs = Math.max(1, Math.floor(gw / cw));
  // where it opens: the notes in the middle, else around middle C
  if (U.lo.sy < 0) { const ns = pat.notes.map(n => rows.indexOf(n.n)).filter(i => i >= 0), mid = ns.length ? Math.round((Math.min(...ns) + Math.max(...ns)) / 2) : Math.max(0, rows.indexOf(rows.find(n => n >= 60))); U.lo.sy = mid - Math.floor(vr / 2); }
  U.lo.sy = clamp(U.lo.sy, 0, Math.max(0, rows.length - vr)); U.lo.sx = clamp(U.lo.sx, 0, Math.max(0, pat.len - vs));
  const r0 = U.lo.sy, s0 = U.lo.sx, rowY = i => gy + gh - (i - r0 + 1) * rh, ps = V.playStep(t), now = ps != null ? ps % pat.len : -1;
  G.fill(kx, gy, kw, gh, 'g11'); G.fill(gx, gy, gw, gh, 'well');
  G.clip(kx, gy, w, gh);
  for (let i = r0; i < Math.min(rows.length, r0 + vr + 1); ++i) {
    const n = rows[i], y = rowY(i), root = ((n - M.song.key) % 12 + 12) % 12 === 0;
    if (root) G.fill(gx, y, gw, rh, 'well2');
    G.fill(gx, y + rh - 1, gw, 1, 'wellLine');
    if (rh >= 10 && (root || rh >= 14)) K.elide('lo.n.k' + n, kx + 2, y + rh / 2, kw - 3, M.noteName(n), root ? 'ink' : 'g5', 'small');
  }
  for (let s = s0; s <= Math.min(pat.len, s0 + vs); ++s) if (s % 4 === 0) G.fill(gx + (s - s0) * cw, gy, 1, gh, s % 16 === 0 ? 'wellLine2' : 'wellLine');
  if (pat.len - s0 < vs) G.dither(gx + (pat.len - s0) * cw, gy, gw - (pat.len - s0) * cw, gh, 'g2', 'well'); // past the end
  pat.notes.forEach((nt, k) => {
    const i = rows.indexOf(nt.n); if (i < r0 || i >= r0 + vr + 1 || nt.s + nt.l <= s0 || nt.s >= s0 + vs + 1) return;
    const nx = gx + (nt.s - s0) * cw, ny = rowY(i);
    G.fill(nx + 1, ny + 1, Math.max(2, nt.l * cw - 2), rh - 2, U.roll.sel.includes(k) ? 'white' : col); G.frame(nx + 1, ny + 1, Math.max(2, nt.l * cw - 2), rh - 2, 'black');
  });
  // the SUBs: from the highest row they hold to the lowest
  subFrames(u => { const is = rows.map((n, i) => n >= u.lo && n <= u.hi ? i : -1).filter(i => i >= 0); if (!is.length) return null; const top = rowY(is[is.length - 1]), bot = rowY(is[0]) + rh; return [gx + (u.s - s0) * cw, top, u.len * cw, bot - top]; });
  if (now >= s0 && now < s0 + vs) G.fill(gx + (now - s0) * cw, gy, 2, gh, 'rec');
  G.unclip();
  // one region, the grid: a tap draws or takes away; a drag from empty draws a longer note; a drag of a note moves it
  const cell = (mx, my) => ({ s: clamp(s0 + Math.floor((mx - gx) / cw), 0, pat.len - 1), i: clamp(r0 + Math.floor((gy + gh - my) / rh), 0, rows.length - 1) });
  const noteAt = (s, n) => pat.notes.findIndex(q => q.n === n && s >= q.s && s < q.s + q.l);
  K.region(gx, gy, gw, gh, { id: 'lo.n.grid', cursor: 'pencil', cmds: ['note.add', 'note.remove', 'note.edit'], tip: 'The notes: tap an empty cell to draw one (LEN ' + LENS[U.lo.len | 0] + '), tap a note to take it away; drag from an empty cell for a longer note, drag a note to move it',
    down: (mx, my) => { const c = cell(mx, my); K.drag.cell = c; K.drag.on = noteAt(c.s, rows[c.i]); },
    wheel: d => C.exec('lo.scroll', { axis: 'y', d }), hwheel: px => C.exec('lo.scroll', { axis: 'x', d: px > 0 ? 1 : -1 }),
    up: (mx, my, d) => {
      if (!d || !d.cell) return;
      const a = d.cell, b = cell(mx, my), n = rows[a.i];
      if (d.on >= 0) { // a note: a tap takes it away; a drag moves it
        if (!d.moved) C.exec('note.remove', { i: d.on }); else C.exec('note.edit', { i: d.on, s: clamp(pat.notes[d.on].s + b.s - a.s, 0, pat.len - 1), n: rows[b.i] });
        return;
      }
      const l = d.moved && b.s > a.s ? b.s - a.s + 1 : LENS[U.lo.len | 0];
      C.exec('note.add', { notes: [{ s: a.s, n, l: Math.min(l, pat.len - a.s) }], mono });
      if (M.liveNoteOn) { M.liveNoteOn(t, n, 100); M.liveNoteOff(t, n); }
    } });
  K.region(kx, gy, kw, gh, { id: 'lo.n.keys', tip: 'The rows: the notes of ' + V.keyName() + ' (and any row with a note on it); the key\'s root is lit' });
}

LO.add({ key: 'notes', draw(r) { if (V.drum()) drums(r); else roll(r); } });
})();
