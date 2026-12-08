// STELLATE 88: LO-RES MEMORY (docs/STELLATE88.md section 45; HI-RES's MEMORY). The ROM, the RAM and the disk as they
// fill, the EXPANDED card in its slot (a tap puts it in or takes it out), the ROM cards, and what the song holds that
// would not fit without the card.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, LO = V.lo;
const B = n => M.bytesText(n || 0);
LO.add({ key: 'memory', name: 'MEMORY', icon: 'mMEMORY', tab: 'more', hi: 'memory', tip: 'The ROM, the RAM and the card\'s disk as they fill',
  views: [{ key: 'mem', name: 'MEMORY', covers: ['machine.expanded'] }],
  draw(r, p) {
    const b = LO.header(r, p), R = V.budgetRaw(), ex = !!(M.song && M.song.machine && M.song.machine.expanded);
    const store = st => ({ h: 16, draw: (x, y, w, h) => {
      const size = R[st] || 0, used = R[st + 'Used'] || 0;
      G.well(x, y, w, h, 'well');
      if (size) G.fill(x + 1, y + 1, Math.round((w - 2) * Math.min(1, used / size)), h - 2, used / size > 0.95 ? 'amber' : st === 'rom' ? 'g5' : 'select');
      K.elide('lo.mem.' + st, x + 4, y + h / 2, w - 8, st.toUpperCase() + ' ' + (size ? B(used) + ' / ' + B(size) : 'NONE'), 'wellText', 'small');
    } });
    const unl = R.unloaded || [], without = V.memWithout ? V.memWithout(R) : [];
    LO.form('lo.mem', b, [
      store('rom'), store('ram'), store('disk'),
      { row: [{ btn: { cmd: 'machine.expanded', label: ex ? 'EXPANDED: IN' : 'EXPANDED: OUT', icon: null, on: ex, col: 'select' } }] },
      { head: 'ROM CARDS' },
      ...(R.cards || []).map(c => ({ text: c.name + ' ' + B(c.bytes) + (c.used ? ' · PLAYING' : ''), col: c.used ? 'white' : 'g5' })),
      { head: ex ? (without.length ? 'WITHOUT THE CARD' : 'FITS WITHOUT THE CARD') : (unl.length ? 'NOT LOADED' : 'IT ALL FITS') },
      ...(ex ? without : unl.map(u => u.name + ' ' + B(u.bytes))).slice(0, 8).map(t => ({ text: t, col: 'amber' })),
    ]);
  } });
})();
