// STELLATE 88 page: MOD. The two LFOs (with their shapes drawn), the mod envelope, and the
// mod matrix: six routes from a source to a destination.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U;
V.add({ key: 'mod', name: 'MOD', icon: 'pMod', tip: 'Modulation: two LFOs, the mod envelope and the mod matrix', draw });

function draw(r) {
  const pt = V.patch();
  const c = V.header(r, 'MOD', 'pMod', G.tc(U.track, 'd'));
  K.label('md.p', r.x + 120, r.y + 13, 300, pt.name + (V.drum() ? ' · PAD ' + (U.pad + 1) : ''), 'white');
  K.button('md.init', r.x + r.w - 96, r.y + 4, 90, 18, { icon: 'init', label: 'INIT', tip: 'Init the modulation: LFOs, envelope and routes back to plain', click: () => { const fresh = D.initPatch(); pt.lfo = fresh.lfo; pt.mod = fresh.mod; pt.menv = fresh.menv; } });
  const cs = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr'], 8), ph = 196;
  for (let k = 0; k < 2; ++k) lfo(pt, k, cs[k][0], c.y, cs[k][1], ph);
  const er = K.panel(cs[2][0], c.y, cs[2][1], ph, 'MOD ENVELOPE', { col: 'g3', icon: 'pMod' });
  V.envBox(pt.menv, 'md.env', er.x, er.y, er.w, er.h - 4, 't3');
  matrix(pt, c.x + 6, c.y + ph + 10, c.w - 12, c.h - ph - 16);
}
function lfo(pt, k, x, y, w, h) {
  const L = pt.lfo[k] = pt.lfo[k] || M.lfo();
  const r = K.panel(x, y, w, h, 'LFO ' + (k + 1), { col: 'g3', icon: 'pMod' });
  const gh = 62; G.well(r.x, r.y, r.w, gh, 'well');
  const pts = []; for (let i = 0; i <= 120; ++i) { const p = (i / 120 * 2) % 1; let v = 0; try { v = M.lfoShapeAt ? M.lfoShapeAt(L.shape, p || 0.0001) : Math.sin(p * 6.28); } catch (e) { v = 0; } pts.push([r.x + 3 + i / 120 * (r.w - 6), r.y + gh / 2 - v * (gh / 2 - 5)]); }
  G.fill(r.x, r.y + gh / 2, r.w, 1, 'wellLine2'); G.poly(pts, 't3', 2);
  K.region(r.x, r.y, r.w, gh, { id: 'md.lfo' + k + '.g', tip: 'Two cycles of LFO ' + (k + 1) });
  const g = K.grid(r.x, r.y + gh + 6, r.w, h - gh - 40, 2, 4, 6);
  const c0 = g(0, 0, 2, 1);
  K.pick('md.l' + k + '.shape', c0.x, c0.y, c0.w, 18, { label: 'SHAPE', lw: 50, opts: M.LFO_SHAPES, get: () => L.shape, set: v => { L.shape = v; }, def: 0, tip: 'The shape', cols: 2 });
  let c1 = g(0, 1);
  K.pick('md.l' + k + '.sync', c1.x, c1.y, c1.w, 18, { label: 'SYNC', lw: 40, opts: D.SYNCS, get: () => L.sync || 0, set: v => { L.sync = v; }, def: 0, tip: 'FREE runs at its rate; anything else locks to the tempo', cols: 2 });
  c1 = g(1, 1);
  if (!L.sync) K.field('md.l' + k + '.rate', c1.x, c1.y, c1.w, 18, { label: 'RATE', get: () => L.rate, set: v => { L.rate = v; }, min: 0, max: 127, def: 50, tip: 'Rate (free)' });
  else K.label('md.l' + k + '.rl', c1.x + 4, c1.y + 9, c1.w - 8, 'RATE: ' + D.SYNCS[L.sync], 'g4', 'small');
  const c2 = g(0, 2), c3 = g(1, 2);
  K.field('md.l' + k + '.delay', c2.x, c2.y, c2.w, 18, { label: 'DELAY', get: () => L.delay || 0, set: v => { L.delay = v; }, min: 0, max: 5000, step: 10, def: 0, fmt: K.ms, tip: 'Fade in after the note starts' });
  K.toggle('md.l' + k + '.retrig', c3.x, c3.y, c3.w / 2 - 2, 18, { label: 'KEY', get: () => L.retrig, set: v => { L.retrig = v; }, tip: 'Restart with each note' });
  K.toggle('md.l' + k + '.uni', c3.x + c3.w / 2 + 2, c3.y, c3.w / 2 - 2, 18, { label: 'UNI', get: () => L.uni, set: v => { L.uni = v; }, tip: 'Unipolar: 0 to 1 instead of -1 to 1' });
}
function matrix(pt, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'MOD MATRIX', { col: 'g3', icon: 'link' });
  const rows = pt.mod.length, rh = Math.min(30, (r.h - 4) / rows);
  pt.mod.forEach((m, k) => {
    const yy = r.y + k * rh, on = m.src && m.dst && m.amt;
    G.fill(r.x, yy, r.w, rh - 4, on ? 'g13' : 'g12');
    K.label('md.mn' + k, r.x + 6, yy + (rh - 4) / 2, 20, String(k + 1), 'g5', 'small');
    const cs = K.cols(r.x + 24, r.w - 28, ['1fr', 16, '1fr', '2fr'], 8), yc = yy + (rh - 4) / 2 - 9;
    K.pick('md.src' + k, cs[0][0], yc, cs[0][1], 18, { opts: M.MOD_SRCS, get: () => m.src, set: v => { m.src = v; }, def: 0, tip: 'Route ' + (k + 1) + ': the source', cols: 2 });
    G.icon('right', cs[1][0], yc + 3, 'g4');
    K.pick('md.dst' + k, cs[2][0], yc, cs[2][1], 18, { opts: M.MOD_DSTS, get: () => m.dst, set: v => { m.dst = v; }, def: 0, tip: 'Route ' + (k + 1) + ': the destination', cols: 3 });
    K.slider('md.amt' + k, cs[3][0], yc, cs[3][1], 18, { label: 'AMOUNT', lw: 60, vw: 34, get: () => m.amt, set: v => { m.amt = v; }, min: -100, max: 100, def: 0, fmt: K.signed, col: 't3', tip: 'How much, either way' });
  });
}
})();
