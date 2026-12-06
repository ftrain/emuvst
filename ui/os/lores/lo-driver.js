// STELLATE 88: LO-RES DRIVER (spec sections 13.6 and 20). The music driver one table at a time, finger-sized: the four
// tables as tabs; the row picked, large, with the row before and after a tap away (lit while it plays); its ticks and
// its value dragged; rows, loops and ends added; the mode flipped. Reached from the SOUND card (a DRIVER button on it),
// so MORE's list stays as it is. Its own file: the rest of LO-RES is lo-*.js's.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, LO = V.lo;
if (!LO) return;
const clamp = K.clamp, rnd = (r, n) => Math.floor(r() * n);
const TABS = ['arp', 'wave', 'pulse', 'filter'], TNAME = ['ARP', 'WAVE', 'PULSE', 'FILTER'];
const hex = n => (n < 16 ? '0' : '') + (n | 0).toString(16).toUpperCase();
const ctx = () => C.ctx();
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const patchOf = c => O.get(c.s, PP(c)) || { ops: [] };
const drvOf = c => patchOf(c).drv || null;
const tab = () => clamp(U.drv.lo | 0, 0, 3);
const rowsOf = (c, k) => { const d = drvOf(c); return d && d[TABS[k]] && Array.isArray(d[TABS[k]].rows) ? d[TABS[k]].rows : []; };
const selOf = (c, k) => clamp(U.drv.row[k] | 0, 0, Math.max(0, rowsOf(c, k).length - 1));
const DP = (c, ...rest) => PP(c).concat('drv', ...rest);
const open = () => { const l = U.lo; l.tab = 'more'; l.card = 'driver'; V.go('driver'); l.last = U.page; };

C.defs('lores', [
  { id: 'lo.drv.open', label: 'DRIVER', icon: 'mg:ARP', tip: 'The driver, one table at a time', gen: () => ({}), run: open },
  { id: 'lo.drv.tab', label: (c, a) => TNAME[a.tab | 0], noIcon: 'its name', on: (c, a) => tab() === a.tab, when: (c, a) => a.tab >= 0 && a.tab < 4,
    tip: (c, a) => ['ARP: notes over the played one, a tick each', 'WAVE: the wave each tick', 'PULSE: the pulse width each tick', 'FILTER: the cutoff each tick'][a.tab | 0],
    gen: (c, r) => ({ tab: rnd(r, 4) }), run: (c, a) => { U.drv.lo = a.tab; } },
  { id: 'lo.drv.row', label: (c, a) => a.d < 0 ? 'THE ROW BEFORE' : 'THE NEXT ROW', icon: (c, a) => a.d < 0 ? 'up' : 'down',
    when: (c, a) => { const n = rowsOf(c, tab()).length, s = selOf(c, tab()); return n > 0 && (a.d < 0 ? s > 0 : s < n - 1); }, needs: () => ['lo.drv.add', { c: 0 }],
    tip: (c, a) => a.d < 0 ? 'Pick the row before' : 'Pick the next row', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.drv.row[tab()] = selOf(c, tab()) + a.d; } },
  // a driver if there is none, else a row (a LOOP, an END) after the one picked
  { id: 'lo.drv.add', label: (c, a) => !drvOf(c) ? 'ADD A DRIVER' : ['ADD A ROW', 'ADD A LOOP', 'ADD AN END'][a.c | 0], icon: (c, a) => ['plus', 'loop', 'stop'][a.c | 0],
    when: (c, a) => !drvOf(c) || rowsOf(c, tab()).length < 32, tip: (c, a) => !drvOf(c) ? 'Give this sound a driver' : ['A row after this one', 'Loop back to the top from here', 'Stop here, the last row holds'][a.c | 0],
    gen: (c, r) => ({ c: rnd(r, 3) }),
    run: (c, a) => {
      if (!drvOf(c)) { K.say('A driver for ' + (patchOf(c).name || 'the sound')); return [O.set(DP(c), D.newDriver())]; }
      const k = tab(), rows = rowsOf(c, k), at = rows.length ? selOf(c, k) + 1 : 0, prev = rows[at - 1];
      const it = a.c === 1 ? { t: 1, c: 1, m: 0, v: 0, f: 0, r: -1 } : a.c === 2 ? { t: 1, c: 2, m: 0, v: 0, f: 0, r: -1 }
        : prev && !prev.c ? O.clone(prev) : { t: 1, c: 0, m: 0, v: k === 2 ? 2048 : k === 3 ? 64 : k === 1 ? 2 : 0, f: 0, r: -1 };
      U.drv.row[k] = at;
      return [O.insert(DP(c, TABS[k], 'rows'), at, it)];
    } },
  { id: 'lo.drv.del', label: 'DELETE THE ROW', icon: 'del', when: c => rowsOf(c, tab()).length > 0, needs: () => ['lo.drv.add', { c: 0 }], tip: 'Delete this row', gen: () => ({}),
    run: c => { const k = tab(), at = selOf(c, k); U.drv.row[k] = Math.max(0, at - 1); return [O.remove(DP(c, TABS[k], 'rows'), at)]; } },
]);

// MORE's list without DRIVER (SOUND's card opens it), and SOUND's card with its button
const cards0 = LO.cards;
LO.cards = () => cards0().filter(k => k.key !== 'driver');
const more = LO.page('more');
if (more) {
  const draw0 = more.draw;
  more.draw = r => {
    if (U.lo.card === 'driver') return page(r);
    draw0(r);
    if (U.lo.card === 'sound') LO.btn('lo.drv.go', r.x + 2, r.y + 84, 120, 26, { cmd: 'lo.drv.open', label: drvOf(ctx()) ? 'DRIVER' : 'ADD A DRIVER', icon: 'mg:ARP' });
  };
}

// the page
function page(r) {
  const c = ctx(), x = r.x + 2, w = r.w - 4, drv = drvOf(c), k = tab();
  LO.btn('lo.drv.back', x, r.y + 1, 30, 26, { cmd: 'lo.card', args: { card: 'sound' }, label: '' });
  G.icon('mg:ARP', x + 36, r.y + 6, 'ink', 'amber', 16);
  LO.title(x + 56, r.y + 14, w - 56 - 86, 'DRIVER');
  LO.btn('lo.drv.hires', x + w - 82, r.y + 1, 82, 26, { cmd: 'view.lores', args: { on: 0 }, label: 'HI-RES', icon: 'pPerform', tip: 'The four tables at once: HI-RES' });
  G.fill(x, r.y + 29, w, 1, 'faceLo');
  let y = r.y + 32;
  if (!drv) {
    K.elide('lo.drv.none', x + 4, y + 8, w - 8, (patchOf(c).name || 'THIS SOUND') + ' HAS NO DRIVER', 'ink', 'small');
    K.elide('lo.drv.none2', x + 4, y + 20, w - 8, 'ARPS, DRUM WAVES AND SWEEPS, A TICK AT A TIME', 'g4', 'small');
    LO.btn('lo.drv.add0', x, y + 32, 150, 26, { cmd: 'lo.drv.add', args: { c: 0 } });
    return;
  }
  // the tables
  const ts = K.cols(x, w, ['1fr', '1fr', '1fr', '1fr'], 2);
  TNAME.forEach((n, q) => LO.btn('lo.drv.tab' + q, ts[q][0], y, ts[q][1], 26, { cmd: 'lo.drv.tab', args: { tab: q }, label: n + ' ' + rowsOf(c, q).length, col: 'select' }));
  y += 28;
  // the row picked: before, it, next; add and delete
  const rows = rowsOf(c, k), s = selOf(c, k), rw = rows[s];
  const play = M.drvRow && M.drvRow[U.track], playing = play && (!c.drum || play[4] === U.pad) ? play[k] : -1;
  const f = K.cols(x, w, [30, '1fr', 30, 30, 30], 2);
  LO.btn('lo.drv.prev', f[0][0], y, f[0][1], 26, { cmd: 'lo.drv.row', args: { d: -1 }, label: '' });
  const lit = rw && s === playing;
  K.bevel3(f[1][0], y, f[1][1], 26, false, lit ? 'amber' : 'paper');
  K.elide('lo.drv.cur', f[1][0] + 4, y + 13, f[1][1] - 8, rw ? 'ROW ' + hex(s) + ' OF ' + rows.length + ' · ' + said(c, k, rw) : 'NO ROWS YET', 'ink', 'small');
  K.region(f[1][0], y, f[1][1], 26, { id: 'lo.drv.curr', tip: playing >= 0 ? 'Row ' + hex(playing) + ' plays now' : 'The row picked' });
  LO.btn('lo.drv.next', f[2][0], y, f[2][1], 26, { cmd: 'lo.drv.row', args: { d: 1 }, label: '' });
  LO.btn('lo.drv.add', f[3][0], y, f[3][1], 26, { cmd: 'lo.drv.add', args: { c: 0 }, label: '' });
  LO.btn('lo.drv.del', f[4][0], y, f[4][1], 26, { cmd: 'lo.drv.del', label: '' });
  y += 28;
  if (!rw) {
    const g = K.cols(x, w, ['1fr', '1fr'], 2);
    LO.btn('lo.drv.loop', g[0][0], y, g[0][1], 26, { cmd: 'lo.drv.add', args: { c: 1 } });
    LO.btn('lo.drv.end', g[1][0], y, g[1][1], 26, { cmd: 'lo.drv.add', args: { c: 2 } });
    return;
  }
  // its ticks, its value, its mode (a LOOP row: where it goes; an END: nothing to set)
  const e = K.cols(x, w, [70, '1fr', 70], 2), H = Math.min(40, r.y + r.h - y - 2);
  const B = (key, extra) => Object.assign(C.bind('drv.row.value', { tab: k, i: s, key }), extra || {});
  if (rw.c === 2) { K.elide('lo.drv.endrow', x + 4, y + 14, w - 8, 'END: THE LAST ROW HOLDS', 'ink', 'small'); return; }
  if (rw.c === 1) { LO.num('lo.drv.to', e[1][0], y, e[1][1], H, B('v', { label: 'LOOP TO ROW', fmt: hex })); return; }
  LO.num('lo.drv.t', e[0][0], y, e[0][1], H, B('t', { label: 'TICKS' }));
  if (k === 1) {
    const names = ['KEEP'].concat(D.WAVES), vals = [-1].concat(D.WAVE_VALS);
    LO.num('lo.drv.v', e[1][0], y, e[1][1], H, Object.assign(B('v'), { label: 'WAVE', min: 0, max: vals.length - 1, def: 0, get: () => Math.max(0, vals.indexOf(rw.v)), set: j => C.exec('drv.row.value', { tab: 1, i: s, key: 'v', value: vals[j] }), fmt: j => names[j] }));
    LO.btn('lo.drv.mute', e[2][0], y, e[2][1], H, { cmd: 'drv.row.flag', args: { i: s, bit: 8 }, label: 'MUTE', col: 'select' });
    return;
  }
  LO.num('lo.drv.v', e[1][0], y, e[1][1], H, B('v', { label: ['NOTE', '', 'WIDTH', 'CUTOFF'][k], fmt: v => said(c, k, Object.assign({}, rw, { v })) }));
  const modes = k === 0 ? ['REL', 'NOTE'] : ['SET', 'ADD'];
  LO.btn('lo.drv.mode', e[2][0], y, e[2][1], H, { cmd: 'drv.row.value', args: { tab: k, i: s, key: 'm', value: rw.m ? 0 : 1 }, label: modes[rw.m | 0], tip: 'Tap for ' + modes[rw.m ? 0 : 1] });
}
// a row, said short
function said(c, k, r) {
  if (r.c === 1) return 'LOOP TO ' + hex(r.v);
  if (r.c === 2) return 'END';
  if (k === 0) return r.m ? M.noteName(r.v) : (r.v > 0 ? '+' : '') + r.v;
  if (k === 1) return r.v < 0 ? 'KEEP' : M.WAVES[r.v] || String(r.v);
  return r.m ? (r.v > 0 ? '+' : '') + r.v : String(r.v);
}
})();
