// STELLATE 88: LO-RES MOD (spec 13.6, 13.7; HI-RES's MOD, a finger's way). LFO: the four LFOs one at a time, the shape
// drawn, its shape, sync, rate, delay, KEY SYNC and UNI. ROUTES: the matrix a route at a time (its source, what it
// moves, how much), a route added to a group, INIT; MODULATE and AUTOMATE anything from a list. ENVELOPE: the mod
// envelope. The selected track's sound (on a drum track, the selected pad's).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp;
const ML = () => V.modLo;
const B = (cmd, args, label, icon, o) => ({ btn: Object.assign({ cmd, args, label, icon: icon || null }, o || {}) });
const wide = rw => rw.row ? Object.assign(rw, { row: rw.row.map(c => c && c.btn && c.btn.w ? Object.assign({ w: c.btn.w }, c) : c) }) : rw;
let lfoK = 0;
C.defs('lores', [
  { id: 'lo.lfo', label: (c, a) => 'LFO ' + ((a.k | 0) + 1), noIcon: 'its number', on: (c, a) => lfoK === a.k, when: (c, a) => a.k >= 0 && a.k < ML().NL(), tip: (c, a) => 'Show LFO ' + ((a.k | 0) + 1),
    gen: (c, r) => ({ k: Math.floor(r() * ML().NL()) }), run: (c, a) => { lfoK = a.k; } },
]);

// ======================================================================= LFO
function lfo(r, p) {
  const b = LO.header(r, p), pt = V.patch(), k = clamp(lfoK, 0, ML().NL() - 1), L = (pt.lfo || [])[k] || M.lfo(), A = { k };
  const pic = (x, y, w, h) => { G.well(x, y, w, h, 'well'); G.fill(x, y + h / 2, w, 1, 'wellLine2'); const pts = [];
    for (let i = 0; i <= 80; ++i) { const ph = (i / 80 * 2) % 1; let v = 0; try { v = M.lfoShapeAt ? M.lfoShapeAt(L.shape, ph || 0.0001) : Math.sin(ph * 6.28); } catch (e) { v = 0; } pts.push([Math.round(x + 3 + i / 80 * (w - 6)), Math.round(y + h / 2 - v * (h / 2 - 4))]); }
    G.poly(pts, 't3', 2); };
  LO.form('lo.md.lfo', b, [
    { row: Array.from({ length: ML().NL() }, (_, j) => B('lo.lfo', { k: j }, 'LFO ' + (j + 1), null, { on: k === j, col: 't3', ink: 'ink' })) },
    { h: 30, draw: pic },
    { row: [{ pick: 'lfo.shape', args: A, label: 'SHAPE' }, { pick: 'lfo.sync', args: A, label: 'SYNC' }] },
    L.sync ? { text: 'IT FOLLOWS THE TEMPO', col: 'g5' } : { bar: 'lfo.rate', args: A, label: 'RATE', col: 't3' },
    { bar: 'lfo.delay', args: A, label: 'DELAY', col: 't3' },
    { row: [B('lfo.retrig', A, 'KEY SYNC', null, { col: 'select' }), B('lfo.uni', A, 'UNIPOLAR', null, { col: 'select' })] },
  ].map(wide));
}

// ======================================================================= ROUTES
const dLabel = id => (V.destLabel ? V.destLabel(id, U.track) : id) || id;
function routes(r, p) {
  const b = LO.header(r, p), pt = V.patch(), mod = pt.mod || [], used = mod.map((m, k) => [m, k]).filter(([m]) => ML().assigned(m));
  const rows = [
    { row: [B('lo.sheet', { kind: 'modAdd' }, 'ADD A ROUTE', 'plus', { face: 'plus', inkOff: 'white', w: '2fr' }), B('mod.init', {}, 'INIT', 'init')] },
    { row: [B('lo.sheet', { kind: 'modulate' }, 'MODULATE…', 'pMod'), B('lo.sheet', { kind: 'automate' }, 'AUTOMATE…', 'pPattern')] },
    { head: used.length + ' OF ' + ML().NR() + ' ROUTES' },
  ];
  if (!used.length) rows.push({ text: 'NO ROUTES. ADD ONE, OR MODULATE A SETTING', col: 'g5' });
  used.forEach(([m, k]) => {
    const A = { k }, gi = ML().groupOf(m), g = ML().GROUPS()[gi];
    rows.push({ row: [{ label: String(k + 1), w: 16 }, { pick: 'mod.src', args: A, label: '', w: '1fr' }, B('lo.sheet', { kind: 'modDst', k }, dLabel(ML().dstId(m)), 'caret', { w: '1.4fr', tip: 'Route ' + (k + 1) + ': what it moves. Tap for the others' })] });
    rows.push({ row: [{ w: 16, draw() {} }, B('lo.sheet', { kind: 'modGroup', k }, g ? g.id : 'GROUP', 'caret', { tip: 'Route ' + (k + 1) + ': the group it moves' }), { bar: 'mod.amt', args: A, label: 'AMOUNT', col: 't3', w: '1.6fr' }, B('mod.remove', A, '', 'trash', { w: 30 })] });
  });
  LO.form('lo.md.rt', b, rows.map(wide));
}
LO.SHEETS.modAdd = () => ({ title: 'ADD A ROUTE TO', items: ML().GROUPS().map((g, i) => ({ label: g.name, cmd: 'mod.add', args: { g: i } })) });
LO.SHEETS.modGroup = sh => { const m = (V.patch().mod || [])[sh.k] || {}, gi = ML().groupOf(m); return { title: 'ROUTE ' + (sh.k + 1) + ' MOVES', items: ML().GROUPS().map((g, i) => ({ label: g.name, cmd: 'mod.group', args: { k: sh.k, value: i }, on: gi === i })) }; };
LO.SHEETS.modDst = sh => { const m = (V.patch().mod || [])[sh.k] || {}, gi = ML().groupOf(m), ds = gi >= 0 ? ML().groupDests(gi) : [];
  return { title: 'ROUTE ' + (sh.k + 1) + ' MOVES', items: ds.map(id => ({ label: dLabel(id), cmd: 'mod.dst', args: { k: sh.k, value: id }, on: ML().dstId(m) === id })) }; };
const destSheet = (cmd, title) => () => { const items = [];
  ML().GROUPS().forEach(g => { const ds = g.dsts.filter(id => id !== 'OFF' && C.when(cmd, { dst: id, t: U.track })); if (!ds.length) return; items.push({ head: g.name }); ds.forEach(id => items.push({ label: dLabel(id), cmd, args: { dst: id, t: U.track } })); });
  return { title, items }; };
LO.SHEETS.modulate = destSheet('mod.modulate', 'MODULATE WHAT');
LO.SHEETS.automate = destSheet('lane.automate', 'AUTOMATE WHAT');

// ======================================================================= ENVELOPE
function envelope(r, p) {
  const b = LO.header(r, p), pt = V.patch();
  LO.form('lo.md.env', b, [{ text: 'THE MOD ENVELOPE: A SOURCE FOR THE ROUTES', col: 'g5' }].concat(LO.soundEnvRows('menv', 0, pt.menv || {})));
}

LO.add({ key: 'mod', name: 'MOD', icon: 'pMod', tab: 'more', hi: 'mod', tip: 'MOD: four LFOs, the mod envelope and the routes',
  views: [{ key: 'lfo', name: 'LFO', covers: ['lo.lfo', 'lfo.*'] },
    { key: 'routes', name: 'ROUTES', covers: ['mod.*', 'lane.automate', 'lo.sheet'] },
    { key: 'env', name: 'ENVELOPE', covers: ['env.value'] }],
  draw(r, p) { const v = LO.viewOf('mod'); if (v === 'routes') routes(r, p); else if (v === 'env') envelope(r, p); else lfo(r, p); } });
})();
