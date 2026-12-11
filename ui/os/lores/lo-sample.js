// STELLATE 88: LO-RES SAMPLE (spec 13.6, 13.7; HI-RES's SAMPLE). LIBRARY: a category (a tap lists them) or a search
// typed with the keyboard, then the instruments a row each: a tap plays one and chooses it; the one before and the
// next. CHOSEN: the instrument chosen, its waveform, USE it on the operator or pad, PLAY it on the track, its ROOT, CHOP it
// (by transients, the grid or equal parts: section 31), its slices TO KEYS or TO PADS. TAPE: the last thirty seconds of the mix, a finger drags across it to keep a piece; RESAMPLE, IMPORT.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, LO = /** @type {S88LoRes} */ (V.lo);
const clamp = Host.clamp;
const groups = () => D.sampleGroups();
const listNow = () => { const q = (U.sample.q || '').toUpperCase().trim(); return q ? groups().filter(g => g.group.toUpperCase().includes(q) || g.cat.includes(q)) : groups().filter(g => g.cat === U.sample.cat); };
const target = () => V.drum() ? 'PAD ' + (U.pad + 1) : 'OPERATOR ' + 'ABCD'[U.op];
/** @type {LoBtnCell} */
const B = (cmd, args, label, icon, o) => ({ btn: Object.assign({ cmd, args, label, icon: icon || null }, o || {}) });
LO.opts['sample.chopBy'] = () => (V.CHOP_BY || []).map(x => x.id);
LO.gets['sample.chopBy'] = () => U.sample.chopBy | 0;

/** @param {Rect} r @param {LoPage} p */
function library(r, p) {
  const b = LO.header(r, p), cats = D.sampleCats(), x = b.x + 2, w = b.w - 4, q = (U.sample.q || '').trim();
  if (typeof U.sample.cat !== 'string' || !cats.includes(U.sample.cat)) U.sample.cat = cats[0];
  const f = K.cols(x, w, ['1.2fr', '1.6fr', 30, 30, 30], 2);
  LO.btn('lo.sm.cat', f[0][0], b.y, f[0][1], 26, { cmd: 'lo.sheet', args: { kind: 'sampleCats' }, label: q ? 'ALL' : U.sample.cat, icon: 'folder', tip: 'Category' });
  K.textField('lo.sm.q', f[1][0], b.y, f[1][1], 26, Object.assign(C.bind('sample.search'), { set: (/** @type {string} */ v) => C.exec('sample.search', { value: v }), allowEmpty: true, upper: false, max: 24, font: 'small', elide: true, placeholder: 'SEARCH', title: 'SEARCH THE LIBRARY' }));
  LO.btn('lo.sm.qx', f[2][0], b.y, f[2][1], 26, { cmd: 'sample.clearSearch', label: '' });
  LO.btn('lo.sm.prev', f[3][0], b.y, f[3][1], 26, { cmd: 'sample.prev', label: '' });
  LO.btn('lo.sm.next', f[4][0], b.y, f[4][1], 26, { cmd: 'sample.next', label: '' });
  const list = listNow();
  if (!list.length) { K.label('lo.sm.none', x + 4, b.y + 44, w - 8, q ? 'NOTHING CALLED THAT' : 'NONE', 'g5', 'small'); return; }
  LO.list('lo.sm.l', { x: b.x, y: b.y + 28, w: b.w, h: b.h - 28 }, list.map(g => ({ label: g.group, hint: (q ? g.cat + ' ' : '') + (g.zones > 1 ? g.zones + ' ZONES' : '1 ZONE'), icon: U.sample.audition === g.group ? 'speaker' : 'oSAMPLE',
    on: U.sample.sel === g.group, cmd: 'sample.audition', args: { group: g.group } })));
}
LO.SHEETS.sampleCats = () => ({ title: 'THE LIBRARY', items: D.sampleCats().map(cat => ({ label: cat, hint: String(groups().filter(g => g.cat === cat).length), icon: 'folder', cmd: 'sample.cat', args: { cat }, on: !U.sample.q && U.sample.cat === cat })) });

/** @param {Rect} r @param {LoPage} p */
function chosen(r, p) {
  const b = LO.header(r, p), g = groups().find(q => q.group === U.sample.sel);
  if (!g) { K.label('lo.sm.nosel', b.x + 6, b.y + 14, b.w - 12, 'NONE CHOSEN', 'g5', 'small'); return; }
  const zi = V.sampleZoneShown ? V.sampleZoneShown() : -1, si = zi >= 0 ? zi : g.best, s = M.samples[si];
  const tk = V.drum() ? 0 : U.op, top = (V.patch() || { ops: [] }).ops[tk];
  LO.form('lo.sm.c', b, [
    { h: 46, draw: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => {
      G.well(x, y, w, h, 'well'); G.fill(x, y + h / 2, w, 1, 'wellLine2');
      if (s && s.data && s.data.length) { const n = s.data.length, cols = Math.floor(w), per = Math.max(1, Math.floor(n / cols / 16));
        for (let c = 0; c < cols; ++c) { let lo = 0, hi = 0; const a = Math.floor(c * n / cols), e = Math.floor((c + 1) * n / cols); for (let i = a; i < e; i += per) { const v = s.data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
          G.fill(x + c, Math.round(y + h / 2 - hi * (h / 2 - 3)), 1, Math.max(1, Math.round((hi - lo) * (h / 2 - 3))), 't3'); }
        (s.slices || []).forEach(q => G.fill(x + q / n * w, y, 1, h, 'amber')); }
      K.elide('lo.sm.cn', x + 4, y + 7, w - 8, g.group + ' · ' + g.zones + (g.zones > 1 ? ' ZONES · ' : ' ZONE · ') + D.keyRange(g), 'wellText', 'small');
      K.region(x, y, w, h, { id: 'lo.sm.wave', cmd: 'sample.audition', args: { group: g.group }, tip: 'Tap to hear it', click: () => C.exec('sample.audition', { group: g.group }) });
    } },
    { row: [B('sample.use', {}, 'USE ON ' + target(), 'link', { primary: true }), B('sample.play', {}, 'PLAY', 'play')] },
    top && top.type === 'SAMPLE' ? { bar: 'op.value', args: { k: tk, key: 'root' }, label: 'ROOT', col: 'opSAMPLE', o: { get: () => V.sampleRoot(top), fmt: M.noteName, def: -1, min: -1, max: 127 } } : null,
    { row: [{ pick: 'sample.chopBy', label: 'CHOP BY', w: '2fr' }, B('sample.chop', {}, 'CHOP', 'fx:CHOPPER')] },
    { row: [B('sample.toKeys', {}, 'TO KEYS', 'piano'), B('sample.toKit', {}, 'TO PADS', 'mDRUMS')] },
  ].filter(Boolean));
}

/** @param {Rect} r @param {LoPage} p */
function tape(r, p) {
  const b = LO.header(r, p), x = b.x + 2, w = b.w - 4, cs = K.cols(x, w, ['1fr', '1fr'], 2);
  LO.btn('lo.sm.res', cs[0][0], b.y, cs[0][1], 26, { cmd: 'sample.resample', icon: 'rec', acc: 'rec' });
  LO.btn('lo.sm.imp', cs[1][0], b.y, cs[1][1], 26, { cmd: 'sample.import', icon: 'import' });
  const busy = !!(M.cubeJob && M.cubeJob.state === 1); // (RESAMPLE TO CUBE: the track's sound held, section 46)
  LO.btn('lo.sm.cube', x, b.y + 28, w, 26, { cmd: 'table.cube', icon: 'cube16', on: busy, label: busy ? 'RESAMPLING ' + (M.cubeJob.done | 0) + '/32' : 'RESAMPLE TO CUBE' });
  K.label('lo.sm.tl', x + 2, b.y + 64, w - 4, 'TAPE · LAST 30 S', 'g4', 'small');
  const tx = x, tw = w, ty = b.y + 72, th = b.y + b.h - ty - 2;
  G.fill(tx, ty, tw, th, 'black');
  const env = M.tapeEnvelope ? M.tapeEnvelope(Math.floor(tw)) : null;
  if (env) for (let i = 0; i < env.length; ++i) { const hh = Math.min(th / 2, env[i] * th); if (hh > 0.3) G.fill(tx + i, Math.round(ty + th / 2 - hh), 1, Math.max(1, Math.round(hh * 2)), 't3'); }
  for (let sec = 0; sec <= 30; sec += 5) G.fill(tx + tw - sec / 30 * tw, ty, 1, 4, 'g6');
  const sel = U.tapeSel;
  if (sel) { const a = Math.min(sel[0], sel[1]), e = Math.max(sel[0], sel[1]); G.alpha(0.4); G.fill(a, ty, Math.max(1, e - a), th, 'amber'); G.alpha(1); }
  K.region(tx, ty, tw, th, { id: 'lo.sm.tape', cursor: 'ew', cmd: 'tape.grab', tip: 'Drag across to keep a piece as a sample',
    down: mx => { U.tapeSel = [mx, mx]; }, move: mx => { if (U.tapeSel) U.tapeSel[1] = clamp(mx, tx, tx + tw); },
    up: () => { if (!U.tapeSel) return; const a = Math.min(...U.tapeSel), e = Math.max(...U.tapeSel); U.tapeSel = null; if (e - a < 4) return; C.exec('tape.grab', { back: (tx + tw - a) / tw * 30, len: (e - a) / tw * 30 }); } });
}

LO.add({ key: 'sample', name: 'SAMPLE', icon: 'pSample', tab: 'more', hi: 'sample', tip: 'The sample library and the tape',
  views: [{ key: 'library', name: 'LIBRARY', covers: ['sample.cat', 'sample.search', 'sample.clearSearch', 'sample.prev', 'sample.next', 'sample.audition'] },
    { key: 'chosen', name: 'CHOSEN', covers: ['sample.audition', 'sample.use', 'sample.play', 'sample.chopBy', 'sample.chop', 'sample.toKeys', 'sample.toKit'] },
    { key: 'tape', name: 'TAPE', covers: ['tape.grab', 'sample.resample', 'sample.import', 'table.cube'] }],
  draw(r, p) { const v = LO.viewOf('sample'); if (v === 'chosen') chosen(r, p); else if (v === 'tape') tape(r, p); else library(r, p); } });
})();
