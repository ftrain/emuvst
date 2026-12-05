// STELLATE 88 page: MOD. The two LFOs (with their shapes drawn), the mod envelope, and the mod matrix: six routes
// from a source to a destination. The selected track's sound (on a drum track, the selected pad's).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
V.add({ key: 'mod', name: 'MOD', icon: 'pMod', tip: 'Modulation: two LFOs, the mod envelope and the mod matrix', draw });
const rnd = (r, n) => Math.floor(r() * n);
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const lfoV = (key, extra) => Object.assign({ path: (c, a) => PP(c).concat('lfo', a.k, key) }, extra);
const routeV = (key, extra) => Object.assign({ path: (c, a) => PP(c).concat('mod', a.k, key) }, extra);
C.defs('mod', [
  { id: 'mod.init', label: 'INIT MODULATION', short: 'INIT', icon: 'init', tip: 'Init the modulation: LFOs, envelope and routes back to plain', gen: () => ({}),
    run: c => { const f = D.initPatch(), P = PP(c); return [O.set(P.concat('lfo'), f.lfo), O.set(P.concat('mod'), f.mod), O.set(P.concat('menv'), f.menv)]; } },
  { id: 'lfo.shape', label: 'LFO SHAPE', short: 'SHAPE', noIcon: 'a choice', tip: 'The shape', value: lfoV('shape', { choices: () => M.LFO_SHAPES }), gen: (c, r) => ({ k: rnd(r, 2), value: rnd(r, 12) }) },
  { id: 'lfo.sync', label: 'LFO SYNC', short: 'SYNC', noIcon: 'a choice', tip: 'FREE runs at its rate; anything else locks to the tempo', value: lfoV('sync', { choices: () => D.SYNCS }), gen: (c, r) => ({ k: rnd(r, 2), value: rnd(r, 13) }) },
  { id: 'lfo.rate', label: 'LFO RATE', short: 'RATE', noIcon: 'a number', tip: 'Rate (free)', value: lfoV('rate'), gen: (c, r) => ({ k: rnd(r, 2), value: rnd(r, 128) }) },
  { id: 'lfo.delay', label: 'LFO DELAY', short: 'DELAY', noIcon: 'a number', tip: 'Fade in after the note starts', value: lfoV('delay', { max: 5000, step: 10, fmt: K.ms }), gen: (c, r) => ({ k: rnd(r, 2), value: rnd(r, 5000) }) },
  { id: 'lfo.retrig', label: 'KEY SYNC', short: 'KEY', noIcon: 'its label', on: (c, a) => !!O.get(c.s, PP(c).concat('lfo', a.k, 'retrig')), tip: 'Restart with each note', gen: (c, r) => ({ k: rnd(r, 2) }), run: (c, a) => { const p = PP(c).concat('lfo', a.k, 'retrig'); return [O.set(p, O.get(c.s, p) ? 0 : 1)]; } },
  { id: 'lfo.uni', label: 'UNIPOLAR', short: 'UNI', noIcon: 'its label', on: (c, a) => !!O.get(c.s, PP(c).concat('lfo', a.k, 'uni')), tip: 'Unipolar: 0 to 1 instead of -1 to 1', gen: (c, r) => ({ k: rnd(r, 2) }), run: (c, a) => { const p = PP(c).concat('lfo', a.k, 'uni'); return [O.set(p, O.get(c.s, p) ? 0 : 1)]; } },
  { id: 'mod.src', label: 'ROUTE SOURCE', noIcon: 'a choice', tip: (c, a) => 'Route ' + (a.k + 1) + ': the source', value: routeV('src', { choices: () => M.MOD_SRCS }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, M.MOD_SRCS.length) }) },
  { id: 'mod.dst', label: 'ROUTE DESTINATION', noIcon: 'a choice', tip: (c, a) => 'Route ' + (a.k + 1) + ': the destination', value: routeV('dst', { choices: () => M.MOD_DSTS }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, M.MOD_DSTS.length) }) },
  { id: 'mod.amt', label: 'ROUTE AMOUNT', short: 'AMOUNT', noIcon: 'a slider', tip: 'How much, either way', value: routeV('amt', { fmt: K.signed }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, 201) - 100 }) },
]);

function draw(r) {
  const pt = V.patch();
  const c = V.header(r, 'MOD', 'pMod', G.tc(U.track, 'd'));
  K.label('md.p', r.x + 120, r.y + 13, 300, pt.name + (V.drum() ? ' · PAD ' + (U.pad + 1) : ''), 'white');
  K.button('md.init', r.x + r.w - 96, r.y + 4, 90, 18, { cmd: 'mod.init' });
  const cs = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr'], 8), ph = 196;
  for (let k = 0; k < 2; ++k) lfo(pt, k, cs[k][0], c.y, cs[k][1], ph);
  const er = K.panel(cs[2][0], c.y, cs[2][1], ph, 'MOD ENVELOPE', { col: 'g3', icon: 'pMod' });
  K.legacyPage = 'sound'; // the envelope editor is the SOUND page's (being redrawn)
  try { V.envBox(pt.menv, 'md.env', er.x, er.y, er.w, er.h - 4, 't3'); } finally { K.legacyPage = null; }
  matrix(pt, c.x + 6, c.y + ph + 10, c.w - 12, c.h - ph - 16);
}
function lfo(pt, k, x, y, w, h) {
  const L = pt.lfo[k] || M.lfo();
  const r = K.panel(x, y, w, h, 'LFO ' + (k + 1), { col: 'g3', icon: 'pMod' });
  const gh = 62; G.well(r.x, r.y, r.w, gh, 'well');
  const pts = []; for (let i = 0; i <= 120; ++i) { const p = (i / 120 * 2) % 1; let v = 0; try { v = M.lfoShapeAt ? M.lfoShapeAt(L.shape, p || 0.0001) : Math.sin(p * 6.28); } catch (e) { v = 0; } pts.push([Math.round(r.x + 3 + i / 120 * (r.w - 6)), Math.round(r.y + gh / 2 - v * (gh / 2 - 5))]); }
  G.fill(r.x, r.y + gh / 2, r.w, 1, 'wellLine2'); G.poly(pts, 't3', 2);
  K.region(r.x, r.y, r.w, gh, { id: 'md.lfo' + k + '.g', tip: 'Two cycles of LFO ' + (k + 1) });
  const g = K.grid(r.x, r.y + gh + 6, r.w, h - gh - 40, 2, 4, 6), A = { k };
  const c0 = g(0, 0, 2, 1);
  K.pick('md.l' + k + '.shape', c0.x, c0.y, c0.w, 18, Object.assign(C.bind('lfo.shape', A, { lw: 50 }), { cols: 2 }));
  let c1 = g(0, 1);
  K.pick('md.l' + k + '.sync', c1.x, c1.y, c1.w, 18, Object.assign(C.bind('lfo.sync', A, { lw: 40 }), { cols: 2 }));
  c1 = g(1, 1);
  if (!L.sync) K.field('md.l' + k + '.rate', c1.x, c1.y, c1.w, 18, C.bind('lfo.rate', A));
  else K.label('md.l' + k + '.rl', c1.x + 4, c1.y + 9, c1.w - 8, 'RATE: ' + D.SYNCS[L.sync], 'g4', 'small');
  const c2 = g(0, 2), c3 = g(1, 2);
  K.field('md.l' + k + '.delay', c2.x, c2.y, c2.w, 18, C.bind('lfo.delay', A));
  K.button('md.l' + k + '.retrig', c3.x, c3.y, c3.w / 2 - 2, 18, { cmd: 'lfo.retrig', args: A });
  K.button('md.l' + k + '.uni', c3.x + c3.w / 2 + 2, c3.y, c3.w / 2 - 2, 18, { cmd: 'lfo.uni', args: A });
}
function matrix(pt, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'MOD MATRIX', { col: 'g3', icon: 'link' });
  const rows = pt.mod.length, rh = Math.min(30, (r.h - 4) / rows);
  pt.mod.forEach((m, k) => {
    const yy = r.y + k * rh, on = m.src && m.dst && m.amt, A = { k };
    G.fill(r.x, yy, r.w, rh - 4, on ? 'g13' : 'g12');
    K.label('md.mn' + k, r.x + 6, yy + (rh - 4) / 2, 20, String(k + 1), 'g5', 'small');
    const cs = K.cols(r.x + 24, r.w - 28, ['1fr', 16, '1fr', '2fr'], 8), yc = yy + (rh - 4) / 2 - 9;
    K.pick('md.src' + k, cs[0][0], yc, cs[0][1], 18, Object.assign(C.bind('mod.src', A), { label: undefined, cols: 2 }));
    G.icon('right', cs[1][0], yc + 3, 'g4');
    K.pick('md.dst' + k, cs[2][0], yc, cs[2][1], 18, Object.assign(C.bind('mod.dst', A), { label: undefined, cols: 3 }));
    K.slider('md.amt' + k, cs[3][0], yc, cs[3][1], 18, C.bind('mod.amt', A, { lw: 60, vw: 34, col: 't3' }));
  });
}
})();
