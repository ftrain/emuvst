// STELLATE 88 system software: what every page shares. The page registry (with the old names redirected), the
// selection helpers, undo and redo (the kernel's), the transport's statechart driven against the engine, and small
// drawing helpers. The state is the store's (ui/os/core/state.js), the song the kernel's (ui/os/doc). Defines window.S88V.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, Doc = window.S88Doc, O = window.S88Ops, E = window.S88Edits, X = window.S88Transport;
const { U } = window.S88App.commonLo; // (os/app/common.js)
const V = window.S88V = /** @type {any} */ (Object.create(window.S88App || {}));

V.go = key => {
  if (key === 'perform') U.arrange.view = 1;
  key = V.ALIAS[key] || key; if (!V.page(key)) return;
  if (U.page !== key && U.mix) U.mix.smart = null; // (SMART MIX's report: for when you come back to MIX, not after)
  U.page = key; K.menu = null;
  if (typeof location !== 'undefined' && location.hash !== '#' + key) try { history.replaceState(null, '', '#' + key); } catch (e) { /* file:// */ }
};
V.say = K.say;
Host.use({ go: key => V.go(key) }); // (the core opens a page through the host: HI-RES's tabs, LO-RES's go with them)

          // after a gesture: edits made in place become ops
K.onEdit = () => { Doc.sync(); Doc.seal(); };
 


// (V.INIT: the core's, os/app/song.js, read through)


// a header strip at the top of a page: a title with an icon, then controls laid out from the right
V.header = (r, title, icon, col) => {
  V.headerCol = col || 'g2';
  G.fill(r.x, r.y, r.w, 26, col || 'g2');
  G.fill(r.x, r.y + 26, r.w, 1, 'ink');
  if (icon) G.icon(icon, r.x + 8, r.y + 1, 'white', col ? 'white' : 'amber', 24);
  K.label('hdr:' + title, r.x + (icon ? 38 : 10), r.y + 13, 180, title, 'white', 'title');
  return { x: r.x, y: r.y + 32, w: r.w, h: r.h - 32 };
};


// the ops that load a preset: what (a presetPicker item's rec), into where (the same context)
V.presetOps = (cx, rec) => {
  const s = M.song, t = cx.t != null ? cx.t : U.track, tr = s.tracks[t], P = ['tracks', t], ops = [];
  const want = cx.for || (tr.mode === 3 ? (cx.pad != null ? 'pad' : 'kit') : 'patch');
  if (want === 'kit') {
    const kit = rec.kit ? rec.kit.map((p, k) => M.patch(Object.assign({ note: 36 + k }, V.clone(p)))) : V.INIT.kit();
    while (kit.length < 8) kit.push(Object.assign(D.initPatch(), { name: 'PAD ' + (kit.length + 1), note: 36 + kit.length }));
    if (tr.mode !== 3) ops.push(O.set(P.concat('mode'), 3));
    ops.push(O.set(P.concat('kit'), kit.slice(0, 8)));
  } else if (want === 'pad') { const pad = cx.pad != null ? cx.pad : U.pad; ops.push(O.set(P.concat('kit', pad), Object.assign(L.patchFrom(rec), { note: 36 + pad }))); }
  else if (want === 'patch') ops.push(O.set(P.concat('patch'), L.patchFrom(rec)));
  else if (want === 'insert') ops.push(...V.insertOps(t, list => { const l = list.slice(); l[cx.slot || 0] = Object.assign({ on: 1 }, V.clone(rec.insert)); return l; }));
  else if (want === 'fx') { const k = cx.slot || 0; ops.push(...V.fxSlotOps(s, k, Object.assign({ type: 'OFF', p: [50, 50, 50, 50], ret: 70, sync: 0, div: 0, feed: (s.fx[k] || {}).feed || 0 }, V.clone(rec.slot)))); }
  else if (want === 'mangles') { // onto the pattern, or an operator's MANGLE tab (cx.op: as many as it holds)
    if (cx.op != null && V.soundPath) ops.push(O.set(V.soundPath(window.S88C.ctx()).concat('ops', cx.op, 'mangles'), V.clone(rec.mangles || []).slice(0, M.MAX_OP_MANGLES || 2)));
    else ops.push(O.set(P.concat('patterns', tr.cur, 'mangles'), V.clone(rec.mangles || []))); }
  else if (want === 'grooves') {
    const p = tr.cur; ops.push(...E.replacePattern(s, t, p, V.clone(rec.pattern)));
    // a groove that has its tempo and feel (the factory's): the song takes them with it, its swing and what it swings
    // (BLUES's 8ths, HIP HOP's 16ths: the composer's feel, docs/STELLATE88.md 28)
    const feel = rec.feel && L.band && L.band().feelOf ? L.band().feelOf(rec.feel) : null;
    if (rec.bpm >= 20 && rec.bpm <= 300 && rec.bpm !== s.bpm) ops.push(O.set(['bpm'], rec.bpm));
    if (rec.swing >= 50 && rec.swing <= 75 && rec.swing !== s.swing) ops.push(O.set(['swing'], rec.swing));
    const div = feel ? feel.div : rec.swing > 50 ? 16 : null;
    if (div && div !== s.swingDiv) ops.push(O.set(['swingDiv'], div));
  }
  return ops;
};


// (V.fxSlotOps, V.insertOps: the core's, os/app/song.js)
})();
