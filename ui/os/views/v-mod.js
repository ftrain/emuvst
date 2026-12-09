// STELLATE 88 page: MOD. Four LFOs (their shapes drawn; bars, no knobs), the mod envelope, and the mod matrix: up to
// thirty-two routes from a source to a destination, listed by what they move (Paul: "clustered by voice": each operator,
// A B C D, then the whole voice, the filter, the amp, the envelopes, the LFOs, the DAC, the singer, the track's strip,
// the inserts: M.DEST_GROUPS), a + for each group to add a route there. Everything continuous is a destination
// (section 15, M.DESTS): a route's destination is picked as a group, then a parameter in it. The selected track's
// sound (on a drum track, the selected pad's).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
V.add({ key: 'mod', name: 'MOD', icon: 'pMod', tip: 'LFOs, mod envelope and mod matrix', draw });
const rnd = (r, n) => Math.floor(r() * n);
const NL = () => M.NUM_LFOS || 4, NR = () => M.MAX_ROUTES || 32;
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const patchOf = c => O.get(c.s, PP(c)) || {};
const lfoV = (key, extra) => Object.assign({ path: (c, a) => PP(c).concat('lfo', a.k, key) }, extra);
const routeV = (key, extra) => Object.assign({ path: (c, a) => PP(c).concat('mod', a.k, key) }, extra);
const hasLfo = (c, a) => !!(patchOf(c).lfo || [])[a.k];
const hasRoute = (c, a) => !!(patchOf(c).mod || [])[a.k];
const GROUPS = () => M.MOD_GROUPS || [];
const groupOf = m => (M.modGroupOf ? M.modGroupOf(m.dst) : -1);
const dstId = m => M.destId ? M.destId(m.dst) : m.dst;
const assigned = m => !!m && (dstId(m) !== 'OFF' || m.src > 0 || m.amt !== 0); // a route in use (an empty one is a free slot)
const SRC_SHORT = ['OFF', 'MENV', 'LFO1', 'LFO2', 'GLFO', 'VEL', 'KEY', 'WHEEL', 'RAND', 'AENV', 'LANE', 'SING', 'LFO3', 'LFO4'];
const lfoOf = (c, a) => (patchOf(c).lfo || [])[a.k] || {};
const divOf = L => L.div != null ? L.div : M.lfoDivOfSync ? M.lfoDivOfSync(L.sync | 0) : 0;
// DRAWN's steps: as drawn, or (none drawn yet) the old drawn curve at 16 steps
const stepsOf = L => Array.isArray(L.steps) && L.steps.length ? L.steps.slice() : Array.from({ length: 16 }, (_, i) => Math.round(M.lfoShapeAt(11, (i + 0.5) / 16, { steps: [] }) * 100));
// a route's amount in its unit (section 31: a pitch in cents, the cutoff in semitones, a level in dB)
const unitOf = m => M.routeUnit ? M.routeUnit(m ? m.dst : 'OFF') : { show: a => a, unshow: v => v, min: -100, max: 100, step: 1, fmt: v => K.signed(Math.round(v)), unit: '%' };
V.routeAmountText = m => { const u = unitOf(m); return u.fmt(u.show(m.amt)); };
const groupDests = g => (GROUPS()[g] || { dsts: [] }).dsts;
const GSHORT = { 'OP A': 'OP A', 'OP B': 'OP B', 'OP C': 'OP C', 'OP D': 'OP D', VOICE: 'VOICE', FILTER: 'FILTER', AMP: 'AMP', ENVELOPES: 'ENVS', LFOS: 'LFOS', DAC: 'DAC', SPEECH: 'SING', 'TRACK/MIX': 'MIX', INSERTS: 'INS', EFFECTS: 'FX' };
// where a new route goes: the first free slot, else a new one (twelve at most)
const freeSlot = c => { const mod = patchOf(c).mod || []; const k = mod.findIndex(m => !assigned(m)); return k >= 0 ? k : mod.length < NR() ? mod.length : -1; };
C.need('mod.lfo', hasLfo, 'an LFO of the sound (k)');
C.need('mod.route', hasRoute, 'a route of the sound (k)');
C.defs('mod', [
  { id: 'mod.init', args: {}, label: 'INIT MODULATION', short: 'INIT', icon: 'init', tip: 'Reset the LFOs, mod envelope and routes', gen: () => ({}),
    run: c => { const f = D.initPatch(), P = PP(c); return [O.set(P.concat('lfo'), M.patch({}).lfo), O.set(P.concat('mod'), f.mod), O.set(P.concat('menv'), f.menv)]; } },
  { id: 'lfo.shape', args: { k: 'int' }, label: 'LFO SHAPE', short: 'SHAPE', noIcon: 'a choice', requires: ['mod.lfo'], tip: (c, a) => (M.LFO_SHAPE_TIPS || [])[lfoOf(c, a).shape | 0] || 'LFO shape',
    value: lfoV('shape', { choices: () => M.LFO_SHAPES.map((n, i) => ({ label: n, tip: (M.LFO_SHAPE_TIPS || [])[i] || n })) }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, M.LFO_SHAPES.length) }) },
  // (section 31: divisions short to long, then 1, 2, 3, 4, 8, 16 and 32 bars; the command's id is as it was)
  { id: 'lfo.sync', args: { k: 'int' }, label: 'LFO SYNC', short: 'SYNC', noIcon: 'a choice', requires: ['mod.lfo'], tip: 'FREE, or a note length or a number of bars at the tempo', value: lfoV('div', { choices: () => D.LFO_DIVS }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, D.LFO_DIVS.length) }) },
  { id: 'lfo.depth', args: { k: 'int' }, label: 'LFO DEPTH', short: 'DEPTH', noIcon: 'a slider', requires: ['mod.lfo'], tip: 'How much of the LFO the routes get. A route to LFO AMOUNT moves it',
    value: lfoV('depth', { fmt: K.pct }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 101) }) },
  { id: 'lfo.glide', args: { k: 'int' }, label: 'LFO GLIDE', short: 'GLIDE', noIcon: 'a slider', when: (c, a) => hasLfo(c, a) && [11, 12].includes(lfoOf(c, a).shape | 0),
    tip: 'How much of each step glides from the last, for DRAWN and GLIDE S&H', needs: (c) => ['lfo.shape', { k: 0, value: 12 }],
    value: lfoV('glide', { fmt: K.pct }), gen: (c, r) => ({ k: 0, value: rnd(r, 101) }) },
  { id: 'lfo.step', args: { i: 'int', k: 'int', value: 'int' }, label: 'A DRAWN STEP', noIcon: 'drawn', when: (c, a) => hasLfo(c, a) && (lfoOf(c, a).shape | 0) === 11 && a.i >= 0 && a.i < 32,
    tip: 'Draw the steps with the mouse or a finger', needs: (c) => ['lfo.shape', { k: 0, value: 11 }],
    gen: (c, r) => ({ k: 0, i: rnd(r, 16), value: rnd(r, 201) - 100 }),
    run: (c, a) => { const st = stepsOf(lfoOf(c, a)); if (a.i >= st.length) return []; const v = Math.max(-100, Math.min(100, Math.round(a.value))); if (Array.isArray(lfoOf(c, a).steps) && lfoOf(c, a).steps.length && st[a.i] === v) return []; st[a.i] = v; return [O.set(PP(c).concat('lfo', a.k, 'steps'), st)]; } },
  { id: 'lfo.steps', args: { k: 'int', n: 'int' }, label: (c, a) => (a.n === 32 ? '32' : '16') + ' STEPS', noIcon: 'its label', when: (c, a) => hasLfo(c, a) && (lfoOf(c, a).shape | 0) === 11 && (a.n === 16 || a.n === 32),
    on: (c, a) => stepsOf(lfoOf(c, a)).length === a.n, tip: (c, a) => 'Draw ' + (a.n === 32 ? 'thirty-two' : 'sixteen') + ' steps', needs: (c) => ['lfo.shape', { k: 0, value: 11 }],
    gen: (c, r) => ({ k: 0, n: r() < 0.5 ? 16 : 32 }),
    run: (c, a) => { const st = stepsOf(lfoOf(c, a)); if (st.length === a.n && (lfoOf(c, a).steps || []).length) return []; const out = Array.from({ length: a.n }, (_, i) => st[Math.floor(i * st.length / a.n)]); return [O.set(PP(c).concat('lfo', a.k, 'steps'), out)]; } },
  { id: 'lfo.rate', args: { k: 'int' }, label: 'LFO RATE', short: 'RATE', noIcon: 'a slider', requires: ['mod.lfo'], tip: 'Free rate, 0.02 Hz to 80 Hz', value: lfoV('rate'), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 128) }) },
  { id: 'lfo.delay', args: { k: 'int' }, label: 'LFO DELAY', short: 'DELAY', noIcon: 'a slider', requires: ['mod.lfo'], tip: 'Fade in after the note starts', value: lfoV('delay', { max: 5000, step: 10, fmt: K.ms }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 5000) }) },
  { id: 'lfo.retrig', args: { k: 'int' }, label: 'KEY SYNC', short: 'KEY', noIcon: 'its label', requires: ['mod.lfo'], on: (c, a) => !!O.get(c.s, PP(c).concat('lfo', a.k, 'retrig')), tip: 'Restart with each note', gen: (c, r) => ({ k: rnd(r, NL()) }), run: (c, a) => { const p = PP(c).concat('lfo', a.k, 'retrig'); return [O.set(p, O.get(c.s, p) ? 0 : 1)]; } },
  { id: 'lfo.uni', args: { k: 'int' }, label: 'UNIPOLAR', short: 'UNI', noIcon: 'its label', requires: ['mod.lfo'], on: (c, a) => !!O.get(c.s, PP(c).concat('lfo', a.k, 'uni')), tip: 'Unipolar: 0 to 1 instead of -1 to 1', gen: (c, r) => ({ k: rnd(r, NL()) }), run: (c, a) => { const p = PP(c).concat('lfo', a.k, 'uni'); return [O.set(p, O.get(c.s, p) ? 0 : 1)]; } },
  { id: 'mod.src', args: { k: 'int' }, label: 'ROUTE SOURCE', noIcon: 'a choice', requires: ['mod.route'], tip: (c, a) => 'Route ' + (a.k + 1) + ' source', value: routeV('src', { choices: () => M.MOD_SRCS }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, M.MOD_SRCS.length) }) },
  { id: 'mod.group', args: { k: 'int', value: 'int' }, label: 'ROUTE DESTINATION GROUP', noIcon: 'a choice', requires: ['mod.route'], tip: (c, a) => 'Route ' + (a.k + 1) + ' destination group',
    gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, GROUPS().length) }), run: (c, a) => { const ds = groupDests(a.value); return ds.length ? [O.set(PP(c).concat('mod', a.k, 'dst'), ds[0])] : []; } },
  { id: 'mod.dst', args: { k: 'int', value: 'str' }, label: 'ROUTE DESTINATION', noIcon: 'a choice', when: (c, a) => hasRoute(c, a) && !!(M.destOf && M.destOf(a.value)),
    tip: (c, a) => { const d = M.destOf && M.destOf(dstId((patchOf(c).mod || [])[a.k] || {})); return 'Route ' + (a.k + 1) + ' destination'; },
    gen: (c, r) => ({ k: rnd(r, 6), value: M.DESTS[1 + rnd(r, M.DESTS.length - 1)].id }), run: (c, a) => [O.set(PP(c).concat('mod', a.k, 'dst'), a.value)] },
  { id: 'mod.via', args: { k: 'int' }, label: 'ROUTE VIA', short: 'VIA', noIcon: 'a choice', requires: ['mod.route'], tip: (c, a) => 'Scale route ' + (a.k + 1) + ' by a second source, as the wheel scales vibrato',
    value: routeV('via', { choices: () => ['NO VIA'].concat(M.MOD_SRCS.slice(1)) }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, M.MOD_SRCS.length) }) },
  { id: 'mod.amt', args: { k: 'int' }, label: 'ROUTE AMOUNT', short: 'AMOUNT', noIcon: 'a slider', requires: ['mod.route'],
    tip: (c, a) => { const u = unitOf((patchOf(c).mod || [])[a.k]).unit; return 'Route amount, ' + ({ ct: 'in cents', st: 'in semitones', dB: 'in dB at the top of its source' }[u] || 'positive or negative'); },
    value: routeV('amt', { fmt: v => K.signed(Math.round(v)) }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, 201) - 100 }) },
  { id: 'mod.add', args: { g: 'int' }, label: 'ADD A ROUTE', icon: 'plus', when: (c, a) => !!GROUPS()[a.g] && freeSlot(c) >= 0,
    tip: (c, a) => 'Add a route to ' + (GROUPS()[a.g] ? GROUPS()[a.g].name : ''), gen: (c, r) => ({ g: rnd(r, GROUPS().length) }),
    run: (c, a) => {
      const k = freeSlot(c), mod = patchOf(c).mod || [], P = PP(c).concat('mod');
      const r = { src: 2, dst: groupDests(a.g)[0] || 'OFF', amt: 0 };
      return k < mod.length ? [O.set(P.concat(k), r)] : [O.insert(P, k, r)];
    } },
  { id: 'mod.remove', args: { k: 'int' }, label: 'REMOVE THE ROUTE', icon: 'trash', when: (c, a) => assigned((patchOf(c).mod || [])[a.k]), tip: (c, a) => 'Remove route ' + (a.k + 1),
    gen: (c, r) => { const mod = patchOf(c).mod || []; const ks = mod.map((m, k) => assigned(m) ? k : -1).filter(k => k >= 0); return { k: ks.length ? ks[rnd(r, ks.length)] : 0 }; },
    run: (c, a) => [O.set(PP(c).concat('mod', a.k), { src: 0, dst: 'OFF', amt: 0 })] },
]);

function draw(r) {
  const pt = V.patch();
  const c = V.header(r, 'MOD', 'pMod', G.tc(U.track, 'd'));
  K.label('md.p', r.x + 120, r.y + 13, 300, pt.name + (V.drum() ? ' · PAD ' + (U.pad + 1) : ''), 'white');
  K.button('md.init', r.x + r.w - 96, r.y + 4, 90, 18, { cmd: 'mod.init' });
  const n = NL(), cs = K.cols(c.x + 6, c.w - 12, Array(n).fill('1fr').concat(['1.15fr']), 6), ph = 190;
  for (let k = 0; k < n; ++k) lfo(pt, k, cs[k][0], c.y, cs[k][1], ph);
  const er = K.panel(cs[n][0], c.y, cs[n][1], ph, 'MOD ENVELOPE', { col: 'g3', icon: 'pMod' });
  V.envBox(pt.menv, 'md.env', er.x, er.y, er.w, er.h - 4, 't3', 'menv');
  matrix(pt, c.x + 6, c.y + ph + 8, c.w - 12, c.h - ph - 12);
}
// who reads LFO k (a dot on its title when a route does)
const readers = (pt, k) => (pt.mod || []).filter(m => m.amt && dstId(m) !== 'OFF' && m.src === M.MOD_SRCS.indexOf('LFO ' + (k + 1))).length;
function lfo(pt, k, x, y, w, h) {
  const L = (pt.lfo || [])[k] || M.lfo(), used = readers(pt, k);
  const r = K.panel(x, y, w, h, 'LFO ' + (k + 1) + (used ? ' · ' + used + (used > 1 ? ' ROUTES' : ' ROUTE') : ''), { col: used ? 't3' : 'g3', icon: 'pMod' });
  const gh = 30, A = { k }, drawn = (L.shape | 0) === 11;
  if (drawn) V.lfoStepsBox('md.lfo' + k + '.draw', L, k, r.x, r.y, r.w, gh, used ? 't3' : 'g6');
  else V.lfoPic(L, r.x, r.y, r.w, gh, used ? 't3' : 'g6', 'md.lfo' + k + '.g', 'Two cycles of LFO ' + (k + 1));
  const rh = 20; let yy = r.y + gh + 5;
  K.pick('md.l' + k + '.shape', r.x, yy, r.w, 18, Object.assign(C.bind('lfo.shape', A, { lw: 42 }), { cols: 2, short: v => (M.LFO_SHAPES[v] || '').replace('SMOOTH RANDOM', 'SMOOTH RND') })); yy += rh;
  K.pick('md.l' + k + '.sync', r.x, yy, r.w, 18, Object.assign(C.bind('lfo.sync', A, { lw: 42 }), { cols: 3, menuW: 210 })); yy += rh;
  if (!divOf(L)) K.slider('md.l' + k + '.rate', r.x, yy, r.w, 18, C.bind('lfo.rate', A, { lw: 42, vw: 28, col: 't3' }));
  else K.label('md.l' + k + '.rl', r.x + 4, yy + 9, r.w - 8, 'RATE: ' + D.LFO_DIVS[divOf(L)], 'g4', 'small');
  yy += rh;
  K.slider('md.l' + k + '.delay', r.x, yy, r.w, 18, C.bind('lfo.delay', A, { lw: 42, vw: 40, col: 't3' })); yy += rh;
  const glides = [11, 12].includes(L.shape | 0), hw = r.w / 2 - 2;
  K.slider('md.l' + k + '.depth', r.x, yy, glides ? hw : r.w, 18, C.bind('lfo.depth', A, { lw: 42, vw: 30, col: 't3' }));
  if (glides) K.slider('md.l' + k + '.glide', r.x + hw + 4, yy, hw, 18, C.bind('lfo.glide', A, { lw: 40, vw: 30, col: 't3' }));
  yy += rh;
  const third = (r.w - 8) / 3;
  if (drawn) { // KEY, UNI, and how many steps to draw
    K.button('md.l' + k + '.retrig', r.x, yy, third, 18, { cmd: 'lfo.retrig', args: A, label: 'KEY' });
    K.button('md.l' + k + '.uni', r.x + third + 4, yy, third, 18, { cmd: 'lfo.uni', args: A });
    const n32 = stepsOf(L).length === 32;
    K.button('md.l' + k + '.steps', r.x + 2 * third + 8, yy, third, 18, { cmd: 'lfo.steps', args: { k, n: n32 ? 16 : 32 }, label: n32 ? '32' : '16', on: n32, tip: n32 ? 'Draw sixteen steps' : 'Draw thirty-two steps' });
  } else {
    K.button('md.l' + k + '.retrig', r.x, yy, r.w / 2 - 2, 18, { cmd: 'lfo.retrig', args: A });
    K.button('md.l' + k + '.uni', r.x + r.w / 2 + 2, yy, r.w / 2 - 2, 18, { cmd: 'lfo.uni', args: A });
  }
}
// an LFO's picture: two cycles, the random shapes as their stepped random line from a fixed seed (section 31)
V.lfoPic = (L, x, y, w, h, col, id, tip) => {
  G.well(x, y, w, h, 'well'); G.fill(x, y + Math.floor(h / 2), w, 1, 'wellLine2');
  let vs = []; try { vs = M.lfoPicture ? M.lfoPicture(L, 2, 80) : []; } catch (e) { vs = []; }
  const pts = vs.map((v, i) => [Math.round(x + 3 + i / 80 * (w - 6)), Math.round(y + h / 2 - Math.max(-1, Math.min(1, v)) * (h / 2 - 4))]);
  if (pts.length) G.poly(pts, col, 2);
  if (id) K.region(x, y, w, h, { id, tip });
};
// DRAWN's steps, drawn: a bar a step about the middle; drag across them to draw (one undo step a drag)
V.lfoStepsBox = (id, L, k, x, y, w, h, col) => {
  const st = stepsOf(L), n = st.length, bw = (w - 4) / n, mid = y + Math.floor(h / 2);
  G.well(x, y, w, h, 'well'); G.fill(x, mid, w, 1, 'wellLine2');
  for (let i = 0; i < n; ++i) { const v = st[i] / 100, bh = Math.round(Math.abs(v) * (h / 2 - 3)), bx = Math.round(x + 2 + i * bw); G.fill(bx, v >= 0 ? mid - bh : mid + 1, Math.max(1, Math.round(bw) - 1), Math.max(1, bh), col); }
  const at = (mx, my) => ({ k, i: Math.max(0, Math.min(n - 1, Math.floor((mx - x - 2) / bw))), value: Math.max(-100, Math.min(100, Math.round((mid - my) / (h / 2 - 3) * 100))) });
  const set = (mx, my) => C.exec('lfo.step', at(mx, my), { merge: 'lfodraw:' + (K.drag ? K.drag.t0 : 0) });
  K.region(x, y, w, h, { id, cmd: 'lfo.step', cursor: 'pencil', tip: C.tipOf('lfo.step', { k, i: 0 }), down: set, move: set });
};
// the matrix: a column of groups (each a header with its + and its routes), flowing into a second column
// the matrix over the panel's whole width: a card for each group (its header, its +, its routes), OP A..D across the
// top as four columns (as the operators on SOUND), the other groups below, each into the shortest column
function matrix(pt, x, y, w, h) {
  const used = (pt.mod || []).filter(assigned).length;
  const r = K.panel(x, y, w, h, 'MOD MATRIX · ' + used + ' OF ' + NR() + ' ROUTES', { col: 'g3', icon: 'link' });
  const gs = GROUPS(), mod = pt.mod || [];
  const byGroup = gs.map(() => []), loose = [];
  mod.forEach((m, k) => { if (!assigned(m)) return; const g = groupOf(m); (g >= 0 ? byGroup[g] : loose).push(k); });
  // laid out first (each group a header and its routes, down a column; OP A..D one a column, the rest each into the
  // shortest), then drawn from the scroll down: what does not fit scrolls (a bar at the right, the wheel over it)
  const ncol = 4, gap = 8, hh = 16, rh = RH(), cg = 4, items = [], colY = Array(ncol).fill(0);
  const shortest = () => { let c = 0; for (let i = 1; i < ncol; ++i) if (colY[i] < colY[c]) c = i; return c; };
  const group = (gi, c) => {
    const ks = gi < 0 ? loose : byGroup[gi];
    items.push({ c, y: colY[c], h: hh, draw: (X, Y, W) => header(gi, X, Y, W, ks.length) }); colY[c] += hh;
    ks.forEach(k => { items.push({ c, y: colY[c], h: rh, draw: (X, Y, W) => route(mod[k], k, X, Y, W) }); colY[c] += rh; });
    colY[c] += cg;
  };
  gs.forEach((g, gi) => { if (gi < 4) group(gi, gi); });
  gs.forEach((g, gi) => { if (gi >= 4) group(gi, shortest()); });
  if (loose.length) group(-1, shortest());
  const total = Math.max(...colY), more = total > r.h, SB = K.SB(), iw = r.w - (more ? SB + 4 : 0);
  const cw = (iw - gap * (ncol - 1)) / ncol, X = c => r.x + c * (cw + gap);
  const off = U.modScroll = more ? Host.clamp(U.modScroll | 0, 0, total - r.h) : 0;
  for (const it of items) { const Y = r.y + it.y - off; if (Y >= r.y && Y + it.h <= r.y + r.h) it.draw(X(it.c), Y, cw); }
  if (more) K.scrollbar('md.sb', r.x + r.w - SB, r.y, SB, r.h, { pos: off, view: r.h, total, step: rh, notch: rh, tip: 'Scroll the routes', set: v => { U.modScroll = v; }, area: { x: r.x, y: r.y, w: iw, h: r.h } });
}
function cont(gi, x, y, w) { // a group going on in another column
  const g = GROUPS()[gi];
  G.fill(x, y + 1, w, 14, 'g11');
  K.label('md.gc' + gi, x + 5, y + 8, w - 10, (gi < 0 ? 'NOT ROUTED' : g.name) + ' (ON)', 'white', 'small');
}
function header(gi, x, y, w, n) {
  const g = GROUPS()[gi];
  G.fill(x, y + 1, w, 14, n ? 'g11' : 'g12');
  K.label('md.gh' + gi, x + 5, y + 8, w - 40, gi < 0 ? 'NOT ROUTED' : g.name, n ? 'white' : 'g5', 'small');
  if (gi >= 0) K.button('md.add' + gi, x + w - 28, y + 1, 28, 14, { cmd: 'mod.add', args: { g: gi }, icon: 'plus', iconSize: 12, label: '' });
}
// a route, two lines: its source to its parameter; its group, its amount, its remove
// (three lines: the amount its own, the route's whole width; LO-RES two, as it was)
const RH = () => G.mode === 'lores' ? 38 : 56;
function route(m, k, x, y, w) {
  const A = { k }, on = m.src && dstId(m) !== 'OFF' && m.amt, id = dstId(m), gi = groupOf(m), ds = gi >= 0 ? groupDests(gi) : [], lo = G.mode === 'lores', hh = RH() - 2;
  G.fill(x, y + 1, w, hh, on ? 'g13' : 'g12');
  if (U.modFocus === k) K.selFrame(x, y + 1, w, hh); // (the route a MODULATE just made)
  K.label('md.mn' + k, x + 3, y + 10, 14, String(k + 1), 'g5', 'small');
  const c1 = K.cols(x + 17, w - 19, ['1fr', 10, '1.3fr'], 3), c2 = K.cols(x + 17, w - 19, lo ? ['0.6fr', '0.8fr', '1.3fr', 16] : ['1fr', '1fr', 16], 3), y1 = y + 2, y2 = y + 20;
  K.pick('md.src' + k, c1[0][0], y1, c1[0][1], 16, Object.assign(C.bind('mod.src', A), { label: undefined, cols: 2, short: v => SRC_SHORT[v] || '' }));
  G.icon('right', c1[1][0] - 1, y1 + 2, 'g4');
  K.pick('md.dst' + k, c1[2][0], y1, c1[2][1], 16, { cmd: 'mod.dst', args: A, tip: C.tipOf('mod.dst', Object.assign({ value: id }, A)), opts: ds.map(x => V.destLabel(x, null, true)), get: () => ds.indexOf(id),
    set: i => C.exec('mod.dst', { k, value: ds[i] }), cols: ds.length > 12 ? 3 : 2, none: '—', menuW: 170, short: i => (M.destShort(ds[i] || '') || '').replace('SAMPLE ', '').slice(0, 6) });
  K.pick('md.grp' + k, c2[0][0], y2, c2[0][1], 16, { cmd: 'mod.group', args: A, tip: C.tipOf('mod.group', A), opts: GROUPS().map(g => GSHORT[g.id] || g.id), get: () => gi, set: i => C.exec('mod.group', { k, value: i }), cols: 2, none: '—', menuW: 120, short: i => (GSHORT[(GROUPS()[i] || {}).id] || '').slice(0, 4) });
  K.pick('md.via' + k, c2[1][0], y2, c2[1][1], 16, Object.assign(C.bind('mod.via', A), { label: undefined, cols: 2, none: '—', short: v => v ? 'x' + (SRC_SHORT[v] || '') : 'x1' }));
  const amt = lo ? [c2[2][0], y2, c2[2][1]] : [x + 17, y + 38, w - 20];
  K.slider('md.amt' + k, amt[0], amt[1], amt[2], 16, Object.assign(C.bind('mod.amt', A, { lw: 0, vw: 50, col: 't3', label: undefined }), V.amtBind(m, k)));
  const rm = c2[lo ? 3 : 2];
  K.button('md.rm' + k, rm[0], y2 + 1, rm[1], 14, { cmd: 'mod.remove', args: A, icon: 'trash', iconSize: 12, label: '' });
}

// ======================================================================= MODULATE and AUTOMATE, from any control (section 15)
// A control bound to a command whose value is a destination says so (C.bind asks V.destFor): {id: a M.DESTS id, t: the
// track it belongs to}. A right-click on it: MODULATE (a route to it, from the first free LFO, a modest amount; MOD
// opens on it) and AUTOMATE (a lane for it in the track's pattern; NOTES opens on it). A cyan M marks a control that a
// route moves; its tooltip says which.
const OPKEY = { sub: 'SUB', dens: 'DENSITY', pmod: 'PITCH MOD', level: 'LEVEL', fine: 'FINE', ratio: 'RATIO', hz: 'HZ', fb: 'FB', detune: 'DETUNE', pan: 'PAN', pw: 'PW', bend: 'BEND', pos: 'TABLE X', posY: 'TABLE Y', posZ: 'TABLE Z',
  start: 'SAMPLE START', vel: 'VELOCITY', vowel: 'VOWEL', cons: 'CONSONANTS', breath: 'BREATH', damp: 'DAMP', snap: 'SNAP' };
const PATCHKEY = { cut: 'CUTOFF', res: 'RESONANCE', drive: 'DRIVE', fenv: 'ENV', keytrack: 'KEYTRACK', grit: 'GRIT', glide: 'GLIDE', width: 'WIDTH', accent: 'ACCENT', slop: 'SLOP',
  level: 'PATCH LEVEL', age: 'AGE', bits: 'BITS', rate: 'RATE', crush: 'CRUSH' };
const PERFKEY = { LEVEL: 'LEVEL', PAN: 'PAN', CUTOFF: 'CUTOFF', RES: 'RESONANCE', DRIVE: 'DRIVE', ENV: 'ENV', AGE: 'AGE', SENDA: 'SEND A', SENDB: 'SEND B', SENDC: 'SEND C',
  EQLO: 'EQ LOW', EQMID: 'EQ MID', EQMIDF: 'EQ MID FREQ', EQHI: 'EQ HIGH' };
const VOICEKEY = { 'voice.vowel': 'VOWEL', 'voice.cons': 'CONSONANTS', 'voice.breath': 'BREATH', 'voice.wavePos': 'TABLE Z' };
const SPEECHKEY = { 'voice.rate': 'SPEECH RATE', 'voice.vib': 'SPEECH VIB' };
// the singing voice's (section 21): the patch's first VOICE operator's
const SINGKEY = { 'voice.len': 'TRACT LENGTH', 'voice.rd': 'RD', 'voice.effort': 'EFFORT', 'voice.ring': 'RING', 'voice.open': 'OPEN', 'voice.tongue': 'TONGUE', 'voice.nasal': 'NASAL',
  'voice.growl': 'GROWL', 'voice.fry': 'FRY', 'voice.vibRate': 'VIB RATE', 'voice.vibDelay': 'VIB ONSET', 'voice.vibReg': 'VIB REGULARITY', 'voice.scoop': 'SCOOP', 'voice.overshoot': 'OVERSHOOT',
  'voice.diction': 'DICTION', 'voice.legato': 'LEGATO', 'voice.shape': 'SHAPE', 'voice.engine': 'ENGINE', 'voice.pull': 'VOWEL PULL', 'voice.inhale': 'BREATH SYNC', 'voice.whistle': 'WHISTLE',
  'voice.wharm': 'WHISTLE N', 'voice.just': 'PURE', 'voice.scatter': 'SCATTER', 'voice.spread': 'SPREAD', 'voice.blend': 'BLEND', 'voice.stage': 'STAGE' };
const OPN = 'ABCD';
// a route's amount slider in its unit: get, set, range, step and format over the song's amount (section 31)
V.amtBind = (m, k) => { const u = unitOf(m); return { get: () => u.show(m.amt), set: v => C.exec('mod.amt', { k, value: u.unshow(v) }), min: u.min, max: u.max, def: 0, step: u.step, fmt: u.fmt }; };
window.S88App.destFor = (cmd, a = {}) => { // (the core asks it, C.bind: a page's, read through V; it moves to os/app/mod.js when MOD is split)
  if (!M.destOf || !M.song) return null;
  let id = null, t = a.t != null ? a.t : U.track;
  if (cmd === 'op.value' && OPKEY[a.key]) id = 'OP ' + OPN[a.k | 0] + ' ' + OPKEY[a.key];
  else if (cmd === 'env.value' && a.where === 'op') id = 'OP ' + OPN[a.k | 0] + ' ENV ' + String(a.key).toUpperCase();
  else if (cmd === 'env.value' && a.where === 'menv') id = 'MOD ENV ' + String(a.key).toUpperCase();
  else if (cmd === 'patch.value' && PATCHKEY[a.key]) id = PATCHKEY[a.key];
  else if (cmd === 'perform.gesture' && PERFKEY[a.k]) id = PERFKEY[a.k];
  else if (cmd === 'track.level' || cmd === 'track.pan') id = cmd === 'track.level' ? 'LEVEL' : 'PAN';
  else if (cmd === 'track.send') id = 'SEND ' + 'ABC'[a.k | 0];
  else if (cmd === 'fx.feed') id = 'FEED ' + 'ABC'[a.k | 0]; // (song-wide: a track's route or lane moves it; the selected track's)
  else if (cmd === 'track.width') id = 'TRACK WIDTH';
  else if (cmd === 'fx.param' && a.j >= 0 && a.j < 4) id = 'FX ' + 'ABC'[a.k | 0] + ' P' + ((a.j | 0) + 1); // (song-wide, as FEED)
  else if (cmd === 'insert.param' && a.k >= 0 && a.k < 4) id = 'INSERT ' + ((a.slot | 0) + 1) + ' P' + (a.k + 1);
  else if (cmd === 'insert.mix') id = 'INSERT ' + ((a.slot | 0) + 1) + ' MIX';
  else if (cmd === 'lfo.rate' || cmd === 'lfo.delay' || cmd === 'lfo.glide' || cmd === 'lfo.depth') id = 'LFO ' + ((a.k | 0) + 1) + ({ 'lfo.rate': ' RATE', 'lfo.delay': ' DELAY', 'lfo.glide': ' GLIDE', 'lfo.depth': ' AMOUNT' }[cmd]);
  else if (VOICEKEY[cmd]) { const k = (V.patch().ops || []).findIndex(o => o && o.type === 'VOICE'); if (k >= 0) id = 'OP ' + OPN[k] + ' ' + VOICEKEY[cmd]; }
  else if (SPEECHKEY[cmd]) id = SPEECHKEY[cmd];
  else if (SINGKEY[cmd]) id = SINGKEY[cmd];
  return id && M.destOf(id) ? { id, t } : null;
};
// a destination as a person reads it: an insert's parameter by the insert it is (INSERT 1 · TRANCE GATE · RATE)
V.destLabel = (id, t, short) => {
  const m = /^INSERT (\d) (P(\d)|MIX)$/.exec(id || ''), tr = M.song && M.song.tracks[t != null ? t : U.track];
  if (m && tr) { const ins = (V.inserts ? V.inserts(tr) : tr.inserts || [])[+m[1] - 1]; if (ins) { const q = m[3] ? ((D.insertDef(ins.type).params || [])[+m[3] - 1] || {}).label : 'MIX'; return (short ? 'INS ' + m[1] : 'INSERT ' + m[1]) + ' · ' + ins.type + ' · ' + (q || 'P' + m[3]); } }
  const fm = /^FX ([ABC]) P(\d)$/.exec(id || ''); // (a send slot's parameter: by its effect and the parameter's name)
  if (fm && M.song && M.song.fx) { const k = 'ABC'.indexOf(fm[1]), fx = M.song.fx[k] || {}, nm = (D.FX_PARAMS[fx.type] || [])[+fm[2] - 1]; if (fx.type && fx.type !== 'OFF' && nm) return (short ? 'FX ' : 'EFFECT ') + fm[1] + ' · ' + fx.type + ' · ' + nm; }
  const pm = /^PAD (\d) MUTE$/.exec(id || ''); // (a drum pad's mute: by the pad's name)
  if (pm && tr && tr.mode === 3) { const nm = V.padName(tr, +pm[1] - 1); return short ? nm + ' MUTE' : id + ' · ' + nm; }
  return short && M.destShort ? M.destShort(id) : id;
};
const patchOfT = t => { const tr = M.song.tracks[t]; return tr ? (tr.mode === 3 && tr.kit ? tr.kit[Math.min(U.pad, tr.kit.length - 1)] : tr.patch) : null; };
const PPt = t => { const tr = M.song.tracks[t]; return tr.mode === 3 ? ['tracks', t, 'kit', Math.min(U.pad, (tr.kit || []).length - 1)] : ['tracks', t, 'patch']; };
const routesTo = dest => { const p = patchOfT(dest.t); return ((p && p.mod) || []).map((m, k) => [m, k]).filter(([m]) => assigned(m) && dstId(m) === dest.id && m.src > 0 && m.amt !== 0); };
V.routesTo = routesTo;
const LFO_SRCS = [2, 3, 12, 13]; // LFO 1 .. 4 in M.MOD_SRCS
K.destHook = {
  routes: dest => routesTo(dest).map(([m, k]) => M.MOD_SRCS[m.src] + ' ' + V.routeAmountText(m) + ' (route ' + (k + 1) + ')'),
  menu: (dest, x, y) => V.destMenu(dest, x, y, []),
};
// the menu a right-click opens on a destination: MODULATE, AUTOMATE (and what the control adds of its own)
V.destMenu = (dest, x, y, extra) => {
  const items = extra.concat([{ cmd: 'mod.modulate', args: { dst: dest.id, t: dest.t } }, { cmd: 'lane.automate', args: { dst: dest.id, t: dest.t } }]);
  C.exec('menu.dest', { open: () => K.openMenu('dest.menu', x, y, 240, items.map(it => it.sep ? it : Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => { const it = items[i]; if (it && it.cmd) C.exec(it.cmd, it.args); }, null, 'menu.dest') });
};
const okDest = (c, a) => !!M.destOf(a.dst) && a.dst !== 'OFF' && !!c.s.tracks[a.t != null ? a.t : c.t];
const anyDest = (c, r) => { const ds = M.DESTS.filter(x => x.id !== 'OFF'); return { dst: ds[rnd(r, ds.length)].id, t: rnd(r, c.s.tracks.length) }; };
C.need('mod.dest', okDest, 'a destination that exists, on a track that does (dst, t)');
C.defs('global', [
  { id: 'menu.dest', args: { open: 'fn?' }, label: 'MODULATE OR AUTOMATE', icon: 'caret', tip: 'Right-click a control to modulate or automate it', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'mod.modulate', args: { dst: 'str', t: 'int' }, label: (c, a) => 'MODULATE ' + V.destLabel(a.dst, a.t) + '…', icon: 'pMod', when: (c, a) => okDest(c, a) && (patchOfT(a.t != null ? a.t : c.t) || {}).mod != null,
    tip: (c, a) => 'Add an LFO route to ' + V.destLabel(a.dst, a.t) + ' and open MOD', gen: anyDest,
    run: (c, a) => {
      const t = a.t != null ? a.t : c.t; if (t !== U.track) V.selectTrack(t);
      const p = patchOfT(t), mod = p.mod || [], used = new Set(mod.filter(assigned).map(m => m.src)), src = LFO_SRCS.find(x => !used.has(x)) || 2;
      const k = mod.findIndex(m => !assigned(m)), at = k >= 0 ? k : mod.length; if (at >= NR()) { Host.say('All ' + NR() + ' routes are in use'); return []; }
      const u = unitOf({ dst: a.dst }), amt = u.unit === 'ct' ? u.unshow(10) : 25; // (a pitch: 10 cents, a modest vibrato)
      const r = { src, dst: a.dst, amt }, P = PPt(t).concat('mod');
      Host.say(M.MOD_SRCS[src] + ' now moves ' + V.destLabel(a.dst, t) + ', route ' + (at + 1));
      V.go('mod'); U.modFocus = at;
      return at < mod.length ? [O.set(P.concat(at), r)] : [O.insert(P, at, r)];
    } },
  { id: 'lane.automate', args: { dst: 'str', t: 'int' }, label: (c, a) => 'AUTOMATE ' + V.destLabel(a.dst, a.t), icon: 'pPattern', requires: ['mod.dest'],
    tip: (c, a) => 'Add a lane for ' + V.destLabel(a.dst, a.t) + ' and open NOTES', gen: anyDest,
    run: (c, a) => {
      const t = a.t != null ? a.t : c.t; if (t !== U.track) V.selectTrack(t);
      const tr = c.s.tracks[t], pi = tr.cur, pat = tr.patterns[pi], j = pat.lanes.findIndex(l => l.dst === a.dst);
      V.go('notes');
      if (j >= 0) { U.roll.lane = j; Host.say('Showing its lane'); return []; }
      if (pat.lanes.length >= 32) { Host.say('All 32 lanes are in use'); return []; }
      U.roll.lane = pat.lanes.length; Host.say('Added a lane for ' + V.destLabel(a.dst, t));
      return window.S88Edits.addLane(c.s, t, pi, a.dst);
    } },
]);
V.modLo = { GROUPS, groupOf, groupDests, assigned, dstId, SRC_SHORT, NL, NR, stepsOf, divOf, unitOf }; // (LO-RES's MOD lists the same routes)
})();
