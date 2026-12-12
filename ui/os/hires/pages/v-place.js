// STELLATE 88 page: PLACE (docs/STELLATE88.md 65, 66). Where each track sits around the listener: the room from above,
// the head in the middle, a dot a placed track (its colour); the selected track's dot dragged round the head (its
// azimuth) and in or out (its distance). Beside it the selected track's PLACE: OFF, PHONES or SPEAKERS, AZIMUTH, HEIGHT,
// DISTANCE, DOPPLER, AIR, CENTRE; under them the master's LED filter. No tab: MIX's page list opens it. The commands
// are the core's (os/app/vintage.js).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C, A = window.S88App;
const U = V.U;
V.add({ key: 'place', name: 'PLACE', icon: 'bullseye', parent: 'mix', tip: 'Where each track sits around you: ears or speakers', draw });
const FAR = 20; // (the edge of the room, in metres)

/** @param {{ x: number, y: number, w: number, h: number }} r */
function draw(r) {
  const b = V.header(r, 'PLACE', 'bullseye', 'g2'), tr = V.tr(), p = A.placeOf(tr);
  K.label('pl.track', r.x + 120, r.y + 13, 200, tr.name, 'white', 'ui');
  const side = Math.min(b.h - 16, b.w - 280), cx = b.x + 8 + side / 2, cy = b.y + 8 + side / 2, R = side / 2 - 6;
  // ---- the room from above: rings a few metres apart, the speakers at +-30 degrees, the head
  G.well(b.x + 8, b.y + 8, side, side, 'well');
  for (const m of [2, 5, 10, 20]) G.ring(cx, cy, R * Math.sqrt(m / FAR), 'wellLine', 1);
  const at = (/** @type {number} */ az, /** @type {number} */ d) => { const rr = R * Math.sqrt(Math.min(FAR, Math.max(0.5, d)) / FAR), a = az * Math.PI / 180; return [cx + rr * Math.sin(a), cy - rr * Math.cos(a)]; };
  for (const s of [-30, 30]) { const [sx, sy] = at(s, 4); G.fill(Math.round(sx) - 3, Math.round(sy) - 3, 6, 6, 'g5'); }
  G.disc(cx, cy, 6, 'g4'); G.fill(Math.round(cx) - 1, Math.round(cy) - 9, 2, 3, 'g4'); // (the head, its nose ahead)
  M.song.tracks.forEach((t, i) => { const q = A.placeOf(t); if (q.render === 'OFF' || i === U.track) return; const [dx, dy] = at(q.az, q.dist); G.disc(dx, dy, 3, G.TRACK[i % 8]); });
  { const [dx, dy] = at(p.az, p.dist); G.disc(dx, dy, 5, p.render === 'OFF' ? 'g5' : G.TRACK[U.track % 8]); G.ring(dx, dy, 6, 'ink', 1); }
  K.region(b.x + 8, b.y + 8, side, side, { id: 'pl.room', cmd: 'place.value', cursor: 'hand', tip: 'Drag the track round the head to set its azimuth and distance',
    down: (mx, my) => move(mx, my), move: (mx, my) => move(mx, my) });
  /** @param {number} mx @param {number} my */
  function move(mx, my) {
    const dx = mx - cx, dy = my - cy, az = Math.round(Math.atan2(dx, -dy) * 180 / Math.PI), d = Math.max(0.5, Math.min(FAR, (dx * dx + dy * dy) / (R * R) * FAR));
    C.exec('place.value', { key: 'az', value: az }); C.exec('place.value', { key: 'dist', value: Math.round(d * 10) / 10 });
  }
  // ---- the track's settings
  const x0 = b.x + side + 24, w0 = Math.min(240, b.x + b.w - x0 - 8), RH = 18;
  let y = b.y + 8;
  K.pick('pl.render', x0, y, w0, RH, /** @type {PickOpts} */ (Object.assign(C.bind('place.render', {}, { label: 'PLACE', lw: 70 }), { opts: [{ label: 'OFF', tip: 'Where its pan puts it' }, { label: 'PHONES', tip: 'Round a head, for headphones' }, { label: 'SPEAKERS', tip: 'Wider than the two speakers' }] })));
  y += RH + 6;
  for (const key of ['az', 'el', 'dist']) { const F = A.PLACE_FIELDS[key];
    K.field('pl.' + key, x0, y, w0, RH, Object.assign(C.bind('place.value', { key }), { label: F[0], lw: 70, min: F[1], max: F[2], def: F[3], step: key === 'dist' ? 0.5 : 1, fmt: (/** @type {number} */ v) => key === 'dist' ? v + ' M' : String(v), dim: p.render === 'OFF' })); y += RH + 6; }
  const cs = K.cols(x0, w0, ['1fr', '1fr', '1fr'], 6);
  K.button('pl.doppler', cs[0][0], y, cs[0][1], RH, { cmd: 'place.doppler', font: 'small', col: 'select' });
  K.button('pl.air', cs[1][0], y, cs[1][1], RH, { cmd: 'place.air', font: 'small', col: 'select' });
  K.button('pl.reset', cs[2][0], y, cs[2][1], RH, { cmd: 'place.reset', font: 'small' });
  y += RH + 18;
  K.label('pl.out', x0, y, w0, 'THE OUTPUT', 'g4', 'small');
  y += 10;
  K.button('pl.led', x0, y, cs[0][1], RH, { cmd: 'machine.led', font: 'small', col: 'amber', ink: 'ink' });
}
})();
