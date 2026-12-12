// STELLATE 88: LO-RES PLACE (docs/STELLATE88.md 67, 68; HI-RES's PLACE), a card of MORE. The room from above with the
// selected track's dot (dragged round the head: its azimuth and distance), its PLACE (OFF, PHONES, SPEAKERS), AZIMUTH,
// HEIGHT, DISTANCE, DOPPLER, AIR, CENTRE; the master's LED filter. The commands: os/app/vintage.js.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C, LO = /** @type {S88LoRes} */ (V.lo), A = window.S88App;
const U = V.U;
const FAR = 20;
const B = (/** @type {string} */ cmd, /** @type {CommandArgs} */ args, /** @type {string} */ label, /** @type {Partial<ButtonOpts>} */ o = {}) => ({ btn: Object.assign({ cmd, args, label, icon: null }, o) });
LO.opts['place.render'] = () => A.PLACE_RENDERS.slice();
LO.gets['place.render'] = () => Math.max(0, A.PLACE_RENDERS.indexOf(A.placeOf(V.tr()).render));
LO.add({ key: 'place', name: 'PLACE', icon: 'pMix', tab: 'more', hi: 'place', tip: 'Where each track sits around you',
  covers: ['place.render', 'place.value', 'place.doppler', 'place.air', 'place.reset', 'machine.led'],
  draw(r, p) {
    const b = LO.header(r, p), tr = V.tr(), pl = A.placeOf(tr);
    /** @type {LoRows} */
    const rows = [
      { text: tr.name, col: 'g5' },
      { h: 96, draw: (x, y, w, h) => { const cx = x + w / 2, cy = y + h / 2, R = h / 2 - 4;
        G.well(x, y, w, h, 'well'); for (const m of [2, 5, 20]) G.ring(cx, cy, R * Math.sqrt(m / FAR), 'wellLine', 1);
        const at = (/** @type {number} */ az, /** @type {number} */ d) => { const rr = R * Math.sqrt(Math.min(FAR, Math.max(0.5, d)) / FAR), a = az * Math.PI / 180; return [cx + rr * Math.sin(a), cy - rr * Math.cos(a)]; };
        G.disc(cx, cy, 4, 'g4');
        M.song.tracks.forEach((t, i) => { const q = A.placeOf(t); if (q.render === 'OFF' || i === U.track) return; const [dx, dy] = at(q.az, q.dist); G.disc(dx, dy, 2, G.TRACK[i % 8]); });
        { const [dx, dy] = at(pl.az, pl.dist); G.disc(dx, dy, 4, pl.render === 'OFF' ? 'g5' : G.TRACK[U.track % 8]); }
        const mv = (/** @type {number} */ mx, /** @type {number} */ my) => { const dx = mx - cx, dy = my - cy;
          C.exec('place.value', { key: 'az', value: Math.round(Math.atan2(dx, -dy) * 180 / Math.PI) });
          C.exec('place.value', { key: 'dist', value: Math.round(Math.max(0.5, Math.min(FAR, (dx * dx + dy * dy) / (R * R) * FAR)) * 10) / 10 }); };
        K.region(x, y, w, h, { id: 'lo.pl.room', cmd: 'place.value', cursor: 'finger', tip: 'Drag round the head', down: mv, move: mv }); } },
      { pick: 'place.render', label: 'PLACE' },
      ...['az', 'el', 'dist'].map(key => ({ bar: 'place.value', args: { key }, label: A.PLACE_FIELDS[key][0], col: 'select', o: { step: key === 'dist' ? 0.5 : 1 } })),
      { row: [B('place.doppler', {}, 'DOPPLER', { col: 'select' }), B('place.air', {}, 'AIR', { col: 'select' }), B('place.reset', {}, 'CENTRE')] },
      { head: 'THE OUTPUT' },
      { row: [B('machine.led', {}, 'LED FILTER', { col: 'amber', ink: 'ink' })] },
    ];
    LO.form('lo.pl', b, rows);
  } });
})();
