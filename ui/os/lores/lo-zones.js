// STELLATE 88: LO-RES KEY ZONES (docs/STELLATE88.md 59; HI-RES's KEY ZONES), a card of MORE. The keys with the zones
// over them in their tracks' colours; a zone's track, LOW and HIGH (a number, or KEY: the next key pressed), channel,
// transpose, velocities and pedal; each track's MIDI channel; WEB MIDI in a browser. The commands: os/app/zones.js.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, LO = /** @type {S88LoRes} */ (V.lo), A = window.S88App;
const WHITE = [0, 2, 4, 5, 7, 9, 11];
LO.add({ key: 'zones', name: 'ZONES', icon: 'piano', tab: 'more', hi: 'zones', tip: 'Split or layer the keyboard: keys and MIDI channels to tracks',
  covers: ['zone.add', 'zone.remove', 'zone.clear', 'zone.track', 'zone.lo', 'zone.hi', 'zone.learn', 'zone.ch', 'zone.tr', 'zone.vlo', 'zone.vhi', 'zone.pedal', 'track.midiCh', 'midi.web'],
  draw(r, p) {
    A.zonesPoll();
    const b = LO.header(r, p), zs = A.zones(), tr = M.song.tracks;
    /** @type {LoRow} */
    const keys = { h: 12 + 6 * Math.max(1, zs.length), wide: true, draw: (x, y, w, h) => {
      const kw = w / 75, lane = 6, ky = y + zs.length * lane;
      /** @type {number[]} */ const wx = []; let wi = 0;
      for (let n = 0; n < 128; ++n) wx[n] = WHITE.includes(n % 12) ? x + (wi++) * kw : x + wi * kw - kw * 0.32;
      G.fill(x, y, w, h, 'well');
      zs.forEach((z, i) => { const x0 = wx[Math.min(z.lo, z.hi)], x1 = wx[Math.max(z.lo, z.hi)] + kw; G.fill(x0, y + i * lane + 1, Math.max(2, x1 - x0), lane - 2, G.TRACK[z.t % 8]); });
      for (let n = 0; n < 128; ++n) if (WHITE.includes(n % 12)) G.fill(wx[n], ky, Math.max(1, kw - 1), y + h - ky, 'paper');
      for (let n = 0; n < 128; ++n) if (!WHITE.includes(n % 12)) G.fill(wx[n], ky, Math.max(1, kw * 0.64), (y + h - ky) * 0.6, 'ink');
      K.region(x, y, w, h, { id: 'lo.zn.keys', tip: zs.length ? 'The keys and the zones that play them' : 'No zones: the keys play the selected track' });
    } };
    /** @type {LoRow[]} */
    const rows = [
      { row: [{ btn: { cmd: 'zone.add', label: 'ADD ZONE', icon: 'plus' } }, { btn: { cmd: 'zone.clear', label: 'NO ZONES' } }, { btn: { cmd: 'midi.web', label: 'WEB MIDI', col: 'select' } }] },
      keys,
    ];
    if (!zs.length) rows.push({ text: 'NO ZONES: THE KEYS PLAY THE SELECTED TRACK', col: 'g5' });
    zs.forEach((z, i) => {
      const a = { z: i };
      rows.push({ head: 'ZONE ' + (i + 1) + ': ' + ((tr[z.t] || {}).name || '?') + ' · ' + A.zoneKeys(z) });
      rows.push({ pick: 'zone.track', args: a, label: 'TRACK' });
      rows.push({ row: [{ num: 'zone.lo', args: a, label: 'LOW', w: '3fr' }, { btn: { cmd: 'zone.learn', args: { z: i, end: 'lo' }, label: 'KEY', col: 'amber' } }] });
      rows.push({ row: [{ num: 'zone.hi', args: a, label: 'HIGH', w: '3fr' }, { btn: { cmd: 'zone.learn', args: { z: i, end: 'hi' }, label: 'KEY', col: 'amber' } }] });
      rows.push({ pick: 'zone.ch', args: a, label: 'CHANNEL' });
      rows.push({ num: 'zone.tr', args: a, label: 'TRANSPOSE' });
      rows.push({ row: [{ num: 'zone.vlo', args: a, label: 'VEL LOW' }, { num: 'zone.vhi', args: a, label: 'VEL HIGH' }] });
      rows.push({ row: [{ btn: { cmd: 'zone.pedal', args: a, label: 'PEDAL', col: 'select' } }, { btn: { cmd: 'zone.remove', args: a, label: 'REMOVE', icon: 'trash' } }] });
    });
    rows.push({ head: 'TRACKS ON MIDI CHANNELS' });
    tr.forEach((t, i) => rows.push({ pick: 'track.midiCh', args: { t: i }, label: t.name }));
    LO.form('lo.zn', b, rows);
  } });
})();
