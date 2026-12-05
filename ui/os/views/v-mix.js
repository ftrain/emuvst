// STELLATE 88 page: MIX. A strip a track (insert, sends, pan, level, meter), the DSP-88's three
// send effects (synced to the tempo where it matters), the selected track's insert with the
// trance gate's sixteen steps, and the master.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'mix', name: 'MIX', icon: 'pMix', tip: 'Levels, pans and sends; the inserts; the three effects and the master', draw });
const SEND_COL = ['t3', 't5', 't6'];

function draw(r) {
  const s = M.song, n = s.tracks.length;
  const c = V.header(r, 'MIX', 'pMix');
  K.field('mx.master', r.x + r.w - 230, r.y + 4, 120, 18, { label: 'MASTER', lc: 'g11', get: () => s.master == null ? 85 : s.master, set: v => { s.master = v; M.applyLevels && M.applyLevels(); }, min: 0, max: 100, def: 85, tip: 'Master level' });
  K.button('mx.reset', r.x + r.w - 104, r.y + 4, 98, 18, { icon: 'init', label: 'FLAT MIX', tip: 'Init the mix: every level 80, centred, no sends', click: () => K.confirm('FLAT MIX', 'Set every track to level 80, centred, with no sends?', 'FLAT', () => s.tracks.forEach(t => { t.level = 80; t.pan = 0; t.sends = [0, 0, 0]; })) });
  const fxW = 250, sw = (c.w - 12 - fxW - 8) / n, sh = 300;
  s.tracks.forEach((t, i) => strip(t, i, c.x + 6 + i * sw, c.y, sw - 3, sh));
  insert(V.tr(), c.x + 6, c.y + sh + 8, c.w - 12 - fxW - 8, c.h - sh - 14);
  const fx0 = c.x + c.w - fxW - 6, fh = (c.h - 6 - 12) / 3;
  for (let k = 0; k < 3; ++k) fxSlot(k, fx0, c.y + k * (fh + 6), fxW, fh);
}

function strip(t, i, x, y, w, h) {
  const col = G.TRACK[i % 8], sel = U.track === i, compact = w < 50, s = M.song;
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'face'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g5');
  G.fill(x + 1, y + 1, w - 2, 16, col);
  K.elide('mx.n' + i, x + 2, y + 9, w - 4, t.name, 'ink', compact ? 'small' : 'ui', 'center');
  K.region(x, y, w, 18, { id: 'mx.sel' + i, cursor: 'finger', tip: 'Select ' + t.name + ' (its insert is below)', click: () => V.selectTrack(i) });
  let yy = y + 22;
  const ins = t.insert || V.INIT.insert();
  const setType = n2 => { t.insert = M.insert ? M.insert({ type: n2, steps: ins.steps, mix: ins.mix }) : Object.assign(ins, { type: n2 }); V.selectTrack(i); };
  if (compact) K.menuButton('mx.ins' + i, x + 3, yy, w - 6, 18, { icon: 'link', on: ins.type !== 'OFF', col: col, ink: 'ink', tip: t.name + ' insert: ' + ins.type, menuW: 150, items: () => D.INSERTS.map(n2 => ({ label: n2, tip: D.INSERT_TIP[n2], act: () => setType(n2) })) });
  else K.pick('mx.ins' + i, x + 3, yy, w - 6, 18, { opts: D.INSERTS.map(n2 => ({ label: n2, tip: D.INSERT_TIP[n2] })), get: () => Math.max(0, D.INSERTS.indexOf(ins.type)), set: v => setType(D.INSERTS[v]), def: 0, tip: t.name + ' insert: ' + (D.INSERT_TIP[ins.type] || ins.type), menuW: 150 });
  yy += 24;
  // the sends and the pan, as four labelled knobs, the same place on every strip
  const knobs = [0, 1, 2].map(k => ({ id: 'mx.send' + i + '.' + k, label: 'ABC'[k], get: () => t.sends[k], set: v => { t.sends[k] = v; M.applyLevels && M.applyLevels(); }, min: 0, max: 100, def: 0, col: SEND_COL[k], tip: t.name + ' send to effect ' + 'ABC'[k] + ' (' + (s.fx[k] ? s.fx[k].type : '') + ')' }))
    .concat([{ id: 'mx.pan' + i, label: 'PAN', get: () => t.pan, set: v => { t.pan = v; M.applyLevels && M.applyLevels(); }, min: -100, max: 100, def: 0, col: 'g3', fmt: K.pan, tip: t.name + ' pan' }]);
  const two = w >= 56, kw = two ? (w - 6) / 2 : w - 6, kh = two ? 36 : 30;
  knobs.forEach((kb, k) => K.miniKnob(kb.id, x + 3 + (two ? (k % 2) * kw : 0), yy + (two ? Math.floor(k / 2) : k) * kh, kw, kh, kb));
  yy += (two ? 2 : 4) * kh + 2;
  const fh = y + h - yy - 46;
  K.vslider('mx.lev' + i, x + 3, yy + 4, Math.min(26, w / 2), fh, { get: () => t.level, set: v => { t.level = v; M.applyLevels && M.applyLevels(); }, min: 0, max: 100, def: 80, col: col, tip: t.name + ' level: ' + K.db(t.level) });
  const m = Math.min(1, (M.meters && M.meters[i] || 0) * 1.4), mx = x + w - 10;
  G.fill(mx, yy + 4, 6, fh, 'well'); const nseg = 20;
  for (let k = 0; k < nseg; ++k) if (k / nseg < m) G.fill(mx + 1, yy + 4 + fh - (k + 1) * fh / nseg + 1, 4, fh / nseg - 1, k > 17 ? 'rec' : k > 13 ? 'amber' : 'play');
  K.label('mx.db' + i, x + 2, y + h - 36, w - 4, String(t.level), 'g3', 'small', 'center');
  const bw = (w - 9) / 2;
  K.button('mx.m' + i, x + 3, y + h - 24, bw, 20, { icon: 'mute', on: !!t.mute, col: 'g4', ink: 'white', acc: 'rec', tip: 'Mute ' + t.name, click: () => { t.mute = t.mute ? 0 : 1; } });
  K.button('mx.s' + i, x + 6 + bw, y + h - 24, bw, 20, { icon: 'solo', on: !!t.solo, col: 'amber', ink: 'ink', tip: 'Solo ' + t.name, click: () => { t.solo = t.solo ? 0 : 1; } });
}

function insert(t, x, y, w, h) {
  const ins = t.insert = t.insert || V.INIT.insert();
  const r = K.panel(x, y, w, h, 'INSERT · ' + t.name + ' · ' + ins.type, { col: G.TRACK[U.track % 8] + 'd', icon: 'link' });
  K.pick('mx.itype', r.x, r.y, 170, 18, { label: 'TYPE', opts: D.INSERTS.map(n => ({ label: n, tip: D.INSERT_TIP[n] })), get: () => Math.max(0, D.INSERTS.indexOf(ins.type)), set: v => { t.insert = M.insert ? M.insert({ type: D.INSERTS[v], steps: ins.steps, mix: ins.mix }) : Object.assign(ins, { type: D.INSERTS[v] }); }, def: 0, tip: 'The insert: before the level and the sends' });
  K.menuButton('mx.ipre', r.x + 176, r.y, 84, 18, { icon: 'star', label: 'PRESET', menuW: 200, tip: 'Insert presets', items: () => {
    const all = (L.presets.inserts || []).filter(p => p.insert);
    return all.length ? all.map(p => ({ label: p.name, hint: p.insert.type, tip: 'Load ' + p.name, act: () => { t.insert = V.clone(p.insert); } })) : [{ label: 'NONE YET', disabled: true }];
  } });
  K.button('mx.iinit', r.x + 266, r.y, 60, 18, { icon: 'init', label: 'INIT', tip: 'Init the insert: off', click: () => { t.insert = V.INIT.insert(); } });
  K.slider('mx.imix', r.x + 334, r.y, r.w - 334, 18, { label: 'MIX', lw: 30, vw: 36, get: () => ins.mix == null ? 100 : ins.mix, set: v => { ins.mix = v; }, min: 0, max: 100, def: 100, fmt: K.pct, tip: 'Dry and wet' });
  const def = D.insertDef(ins.type), ps = def.params || [];
  if (!ps.length) { K.label('mx.ioff', r.x, r.y + 34, r.w, 'No insert on ' + t.name + '. Try a TRANCE GATE on a pad, or a CHOPPER on the drums.', 'g3'); return; }
  const g = K.grid(r.x, r.y + 26, r.w, 40, 2, 2, 12);
  ps.forEach((q, k) => { const cell = g(k % 2, Math.floor(k / 2)); if (ins.p[k] == null) ins.p[k] = q.def != null ? q.def : 50;
    if (q.list) K.pick('mx.ip' + k, cell.x, cell.y, cell.w, 16, { label: q.label, lw: 84, opts: q.list, get: () => K.clamp(ins.p[k] | 0, 0, q.list.length - 1), set: v => { ins.p[k] = v; }, def: q.def, tip: ins.type + ' ' + q.label + (q.help ? ': ' + D.sentence(q.help) : '') });
    else K.slider('mx.ip' + k, cell.x, cell.y, cell.w, 16, { label: q.label, lw: 84, vw: 30, get: () => ins.p[k], set: v => { ins.p[k] = v; }, min: q.min != null ? q.min : 0, max: q.max != null ? q.max : 100, def: q.def != null ? q.def : 50, col: G.TRACK[U.track % 8], tip: ins.type + ' ' + q.label + (q.help ? ': ' + D.sentence(q.help) : '') }); });
  if (ins.type === 'TRANCE GATE') { // sixteen steps of gate
    const sy = r.y + 72, sw = (r.w - 60) / 16;
    K.label('mx.gl', r.x, sy + 9, 56, 'GATE', 'ink', 'small');
    const ps = V.playStep(U.track);
    for (let k = 0; k < 16; ++k) {
      const on = (ins.steps >> k) & 1, bx = r.x + 56 + k * sw;
      K.button('mx.g' + k, bx, sy, sw - 2, 18, { on: !!on, col: ps != null && ps % 16 === k ? 'play' : G.TRACK[U.track % 8], ink: 'ink', label: '', tip: 'Gate step ' + (k + 1) + (on ? ': open' : ': closed'), click: () => { ins.steps ^= 1 << k; } });
    }
  }
}

function fxSlot(k, x, y, w, h) {
  const s = M.song, fx = s.fx[k] = s.fx[k] || V.INIT.fx();
  const r = K.panel(x, y, w, h, 'EFFECT ' + 'ABC'[k] + ' · ' + fx.type, { col: SEND_COL[k] + 'd', icon: 'pMix' });
  K.pick('fx.type' + k, r.x, r.y, 140, 18, { opts: D.FX_TYPES, get: () => Math.max(0, D.FX_TYPES.indexOf(fx.type)), set: v => { fx.type = D.FX_TYPES[v]; if (D.SYNCED_FX.includes(fx.type) && fx.sync == null) { fx.sync = 1; fx.div = 5; } M.updateFx && M.updateFx(k); }, def: 0, tip: 'The effect in slot ' + 'ABC'[k], menuW: 150, cols: 2 });
  K.menuButton('fx.pre' + k, r.x + 144, r.y, 26, 18, { icon: 'star', tip: 'Effect presets', menuW: 180, items: () => {
    const all = (L.presets.fx || []).filter(p => p.slot);
    return all.length ? all.map(p => ({ label: p.name, hint: p.slot.type, tip: 'Load ' + p.name + ' into slot ' + 'ABC'[k], act: () => { s.fx[k] = V.clone(p.slot); M.updateFx && M.updateFx(k); } })) : [{ label: 'NONE YET', disabled: true }];
  } });
  K.button('fx.init' + k, r.x + 174, r.y, 26, 18, { icon: 'init', tip: 'Init this slot: off', click: () => { s.fx[k] = V.INIT.fx(); M.updateFx && M.updateFx(k); } });
  K.slider('fx.ret' + k, r.x, r.y + r.h - 18, r.w, 16, { label: 'RETURN', lw: 54, vw: 30, get: () => fx.ret, set: v => { fx.ret = v; M.updateFx && M.updateFx(k); }, min: 0, max: 100, def: 70, col: SEND_COL[k], tip: 'How much of the effect you hear' });
  if (fx.type === 'OFF') { K.label('fx.off' + k, r.x, r.y + 30, r.w, 'Slot ' + 'ABC'[k] + ' is empty', 'g4'); return; }
  let y0 = r.y + 22;
  const sk = D.FX_SYNC[fx.type], synced = !!sk, syncList = sk === 'RATE' ? D.RATE_SYNC : D.ECHO_SYNC;
  if (synced) {
    K.toggle('fx.sync' + k, r.x, y0, 64, 16, { icon: 'metro', label: 'SYNC', get: () => fx.sync, set: v => { fx.sync = v; if (fx.div == null) fx.div = 5; M.updateFx && M.updateFx(k); }, tip: 'Lock the time to the tempo' });
    if (fx.sync) K.pick('fx.div' + k, r.x + 70, y0, r.w - 70, 16, { opts: syncList, get: () => clamp(fx.div == null ? 5 : fx.div, 0, syncList.length - 1), set: v => { fx.div = v; M.updateFx && M.updateFx(k); }, def: 5, tip: 'The time, in notes' });
    y0 += 20;
  }
  const names = D.FX_PARAMS[fx.type] || [];
  const avail = r.y + r.h - 22 - y0, ph = Math.min(16, Math.floor(avail / 4) - 2);
  names.forEach((nm, j) => { if (ph < 10) return; K.slider('fx.p' + k + '.' + j, r.x, y0 + j * (ph + 2), r.w, ph, { label: nm, lw: 76, vw: 28, get: () => fx.p[j], set: v => { fx.p[j] = v; M.updateFx && M.updateFx(k); }, min: 0, max: 100, def: 50, col: SEND_COL[k], tip: fx.type + ' ' + nm }); });
}
})();
