// STELLATE 88 page: SAMPLE. The library by category, the waveform with its slices, chopping,
// slices to a kit, importing, resampling, and the tape: the last thirty seconds, always.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, P = window.S88PNG, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'sample', name: 'SAMPLE', icon: 'pSample', tip: 'The sample library: listen, chop, put on a pad or an operator, import, resample, keep a piece of the tape', draw });
const peaks = new Map();
function peakOf(i, cols) {
  const k = i + ':' + cols, s = M.samples[i]; if (!s || !s.data) return null;
  if (peaks.has(k) && peaks.get(k).len === s.data.length) return peaks.get(k);
  const d = s.data, out = new Float32Array(cols * 2), per = Math.max(1, Math.floor(d.length / cols));
  for (let c = 0; c < cols; ++c) { let lo = 0, hi = 0; for (let j = c * per; j < Math.min(d.length, (c + 1) * per); j += Math.max(1, per >> 6)) { const v = d[j]; if (v < lo) lo = v; if (v > hi) hi = v; } out[c * 2] = lo; out[c * 2 + 1] = hi; }
  out.len = d.length; peaks.set(k, out); return out;
}
let tapeSel = null;

function draw(r) {
  const cats = M.SAMPLE_CATS || ['DRUM', 'PERC', 'KEYS', 'WIND', 'FOUND', 'USER'];
  const c = V.header(r, 'SAMPLE', 'pSample');
  K.seg('sm.cat', r.x + 140, r.y + 4, 420, 18, { opts: cats.map(x => ({ label: x, tip: 'Samples: ' + x })), get: () => U.sample.cat, set: v => { U.sample.cat = v; } });
  K.button('sm.import', r.x + r.w - 196, r.y + 4, 92, 18, { icon: 'import', label: 'IMPORT', tip: 'Import a WAV (or drop one on the screen)', click: importWav });
  K.button('sm.resample', r.x + r.w - 98, r.y + 4, 92, 18, { icon: 'rec', label: 'RESAMPLE', acc: 'rec', tip: 'Record the master for two bars into a new sample (from the next bar)', click: () => { if (M.startResample) { M.startResample(-1, 2); K.say('Resampling two bars from the next bar'); } else K.say('No resampling here'); } });
  const cat = cats[U.sample.cat] || cats[0];
  const list = M.librarySorted ? M.librarySorted(cat) : M.samples.map((s, i) => i).filter(i => M.samples[i] && M.samples[i].cat === cat);
  if (U.sample.sel < 0 && list.length) U.sample.sel = list[0];
  const lw = 230;
  K.list('sm.list', c.x + 6, c.y, lw, c.h - 54, { n: list.length, rowH: 20, sel: list.indexOf(U.sample.sel),
    draw: (k, x, y, w, h, hv, sel) => { const s = M.samples[list[k]]; G.icon('oSAMPLE', x + 4, y + 4, sel ? 'white' : 'g4'); K.label('sm.n' + k, x + 20, y + h / 2, w - 74, s.name, sel ? 'white' : 'ink'); K.label('sm.d' + k, x + w - 50, y + h / 2, 46, (s.data.length / (s.rate || 32000)).toFixed(1) + 's', sel ? 'white' : 'g5', 'small', 'right'); },
    click: k => { U.sample.sel = list[k]; }, dbl: k => use(list[k]), tip: k => (M.samples[list[k]] || {}).name + ': click to look; double-click to use it on ' + target() });
  if (!list.length) K.label('sm.empty', c.x + 16, c.y + 20, lw - 20, cat === 'USER' ? 'Import, or cut the tape' : 'None here', 'g5');
  const si = U.sample.sel, s = M.samples[si], wx = c.x + lw + 16, ww = c.w - lw - 22;
  // the waveform
  const wh = 230; G.well(wx, c.y, ww, wh, 'well');
  if (s) {
    const pk = peakOf(si, Math.floor(ww)); G.fill(wx, c.y + wh / 2, ww, 1, 'wellLine2');
    if (pk) for (let x = 0; x < Math.floor(ww); ++x) { const lo = pk[x * 2], hi = pk[x * 2 + 1]; G.fill(wx + x, c.y + wh / 2 - hi * (wh / 2 - 6), 1, Math.max(1, (hi - lo) * (wh / 2 - 6)), 't3'); }
    if (s.slices) s.slices.forEach((p, k) => { const x = wx + p / s.data.length * ww; G.fill(x, c.y, 1, wh, 'amber'); K.label('sm.sl' + k, x + 2, c.y + 8, 20, String(k + 1), 'amber', 'small'); });
    if (s.loop != null && s.loop >= 0) { const x = wx + s.loop / s.data.length * ww; G.fill(x, c.y, 1, wh, 'glide'); }
    K.label('sm.t', wx + 8, c.y + 12, ww - 16, s.name + ' · ' + (s.rate || 32000) + ' HZ · ROOT ' + M.noteName(s.root || 60) + ' · ' + (s.data.length / (s.rate || 32000)).toFixed(2) + ' S', 'wellText', 'ui');
  }
  K.region(wx, c.y, ww, wh, { id: 'sm.wave', tip: 'The waveform. Amber lines are slices (chop to make them)' });
  // actions
  const ay = c.y + wh + 10, ac = K.cols(wx, ww, [170, 74, 34, 64, 40, 40, '1fr'], 5), f = { i: 0, take: () => ac[f.i++][0] };
  K.button('sm.use', f.take(), ay, ac[0][1], 24, { icon: 'link', label: 'USE ON ' + target(), on: true, col: 'select', disabled: !s, tip: 'Put this sample on ' + target(), click: () => use(si) });
  K.button('sm.play', f.take(), ay, ac[1][1], 24, { icon: 'play', label: 'PLAY', disabled: !s, tip: 'Play it on this track (puts it on ' + target() + ' first)', click: () => { use(si); M.liveNoteOn(U.track, V.drum() ? 36 + U.pad : (s.root || 60), 110); setTimeout(() => M.liveNoteOff(U.track, V.drum() ? 36 + U.pad : (s.root || 60)), 600); } });
  K.label('sm.chop', f.take(), ay + 12, ac[2][1], 'CHOP', 'g4', 'small');
  ['AUTO', 8, 16].forEach((how, j) => K.button('sm.chop' + how, f.take(), ay, ac[3 + j][1], 24, { label: String(how), icon: how === 'AUTO' ? 'random' : null, disabled: !s, tip: how === 'AUTO' ? 'Chop at the loud onsets' : 'Chop into ' + how + ' even slices', click: () => Promise.resolve(M.chop(si, how)).then(sl => K.say((sl ? sl.length : 0) + ' slices')) }));
  K.button('sm.kit', f.take(), ay, ac[6][1], 24, { icon: 'mDRUMS', label: 'TO KIT', disabled: !s || !s.slices, tip: 'Make the slices this track\'s drum kit, one a pad', click: () => { if (!M.slicesToKit) return K.say('Not here'); Promise.resolve(M.slicesToKit(U.track, si)).then(ok => { if (ok) { D.normalize(M.song); K.say('The slices are the kit of ' + V.tr().name); } }); } });
  // the tape
  tape(wx, c.y + c.h - 50, ww, 44);
  // the list, the samples in use
  const uy = ay + 34, uh = c.y + c.h - 60 - uy;
  if (uh > 40) { G.fill(wx, uy, ww, uh, 'g12'); G.frame(wx, uy, ww, uh, 'g6'); K.label('sm.ul', wx + 8, uy + 10, ww - 16, 'ON THIS TRACK', 'g4', 'small');
    const pts = V.drum() ? (V.tr().kit || []) : [V.tr().patch];
    let yy = uy + 22; pts.forEach((p, k) => p && p.ops.forEach((o, j) => { if (o.type !== 'SAMPLE' || yy > uy + uh - 12) return; const sm = M.samples[o.sample]; K.label('sm.u' + k + j, wx + 8, yy, ww - 16, (V.drum() ? 'PAD ' + (k + 1) + ' ' + p.name : p.name) + ' · ' + 'ABCD'[j] + ' · ' + (sm ? sm.name : '?'), 'ink'); yy += 14; })); }
}
function target() { return V.drum() ? 'PAD ' + (U.pad + 1) : 'OPERATOR ' + 'ABCD'[U.op]; }
function use(si) {
  const pt = V.patch(), op = pt.ops[V.drum() ? 0 : U.op]; if (!op) return;
  op.type = 'SAMPLE'; op.sample = si; if (V.drum()) { op.keytrack = 0; pt.name = (M.samples[si].name || pt.name).slice(0, 10); }
  K.say((M.samples[si] || {}).name + ' is on ' + target());
}
async function importWav() {
  const f = await L.api('importFile', ['wav', 'aif', 'aiff', 'mp3', 'flac']); if (!f || !f.base64) return;
  if (!M.importSample) return K.say('No importing here');
  const u = P.fromB64(f.base64), i = await M.importSample(u.buffer, f.name);
  if (i >= 0) { U.sample.sel = i; U.sample.cat = 5; K.say('Imported ' + f.name); } else K.say("Couldn't read " + f.name);
}
function tape(x, y, w, h) {
  G.fill(x, y, w, h, 'g2'); G.frame(x, y, w, h, 'black');
  K.label('sm.tape', x + 8, y + 10, w - 16, 'THE TAPE · LAST 30 SECONDS · DRAG TO KEEP A PIECE', 'g11', 'small');
  const tx = x + 6, tw = w - 12, ty = y + 18, th = h - 22;
  G.fill(tx, ty, tw, th, 'black');
  const env = M.tapeEnvelope ? M.tapeEnvelope(Math.floor(tw)) : null;
  if (env) for (let i = 0; i < env.length; ++i) { const hh = Math.min(th / 2, env[i] * th); if (hh > 0.3) G.fill(tx + i, ty + th / 2 - hh, 1, hh * 2, 't3'); }
  for (let sec = 0; sec <= 30; sec += 5) G.fill(tx + tw - sec / 30 * tw, ty, 1, 3, 'g6');
  if (tapeSel) { const a = Math.min(tapeSel[0], tapeSel[1]), b = Math.max(tapeSel[0], tapeSel[1]); G.alpha(0.4); G.fill(a, ty, Math.max(1, b - a), th, 'amber'); G.alpha(1); }
  K.region(tx, ty, tw, th, { id: 'sm.tapeg', cursor: 'cross', tip: 'The last thirty seconds of the mix, always recording. Drag across it to keep a piece as a sample',
    down: mx => { tapeSel = [mx, mx]; }, move: mx => { if (tapeSel) tapeSel[1] = clamp(mx, tx, tx + tw); },
    up: () => { if (!tapeSel) return; const a = Math.min(...tapeSel), b = Math.max(...tapeSel); tapeSel = null; if (b - a < 2 || !M.grabTape) return;
      const back = (tx + tw - a) / tw * 30, len = (b - a) / tw * 30; Promise.resolve(M.grabTape(back, len)).then(i => { if (i >= 0 && M.samples[i]) { U.sample.sel = i; U.sample.cat = 5; K.say('Kept ' + len.toFixed(1) + ' s as ' + M.samples[i].name); } }); } });
}
})();
