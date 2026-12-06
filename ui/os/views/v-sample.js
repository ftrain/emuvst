// STELLATE 88 page: SAMPLE. The library by category (a click on an instrument plays it: the zone nearest middle C, or
// the note last played; the arrow keys walk the list and play each), the waveform with its slices, chopping, slices
// to a kit, importing, resampling, and the tape: the last thirty seconds, always.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, P = window.S88PNG, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = K.clamp;
V.add({ key: 'sample', name: 'SAMPLE', icon: 'pSample', tip: 'The sample library: click to listen, chop, put on a pad or an operator, import, resample, keep a piece of the tape', draw });
// where this sample is playing now (the engine's status.playPos, M.playPos[t]: [{op, kind, sample, pos, loop, rev}]): a
// line on the waveform for each voice playing it, the loop shaded; nothing while the engine does not say
V.samplePlayhead = (si, s, x, y, w, h) => {
  const all = M.playPos; if (!all || !s || !s.data) return;
  const len = s.data.length, frac = v => v <= 1 ? v : v / len;
  for (const list of Array.isArray(all) ? all : []) for (const p of list || []) {
    if (!p || (p.kind && p.kind !== 'SAMPLE') || !(p.sample === si || p.sample === s.name)) continue;
    if (Array.isArray(p.loop)) { const a = frac(p.loop[0]), b = frac(p.loop[1]); G.alpha(0.18); G.fill(Math.round(x + a * w), y, Math.max(1, Math.round((b - a) * w)), h, 'glide'); G.alpha(1); }
    const f = Math.max(0, Math.min(1, frac(p.pos || 0))), px = Math.round(x + f * w); // (pos is where it reads: REV runs it backwards)
    G.fill(px, y, 1, h, 'white'); G.fill(px - 1, y, 3, 2, 'amber'); G.fill(px - 1, y + h - 2, 3, 2, 'amber');
  }
};
const peaks = new Map(); // a cache of the waveforms' peaks (not state)
function peakOf(i, cols) {
  const k = i + ':' + cols, s = M.samples[i]; if (!s || !s.data) return null;
  if (peaks.has(k) && peaks.get(k).len === s.data.length) return peaks.get(k);
  const d = s.data, out = new Float32Array(cols * 2), per = Math.max(1, Math.floor(d.length / cols));
  for (let c = 0; c < cols; ++c) { let lo = 0, hi = 0; for (let j = c * per; j < Math.min(d.length, (c + 1) * per); j += Math.max(1, per >> 6)) { const v = d[j]; if (v < lo) lo = v; if (v > hi) hi = v; } out[c * 2] = lo; out[c * 2 + 1] = hi; }
  out.len = d.length; peaks.set(k, out); return out;
}
const rnd = (r, n) => Math.floor(r() * n);
// what the list shows now
const listNow = () => { const groups = D.sampleGroups(), q = (U.sample.q || '').toUpperCase().trim(); return q ? groups.filter(g => g.group.toUpperCase().includes(q) || g.cat.includes(q)) : groups.filter(g => g.cat === U.sample.cat); };
const groupNamed = name => D.sampleGroups().find(g => g.group === name);
const target = () => V.drum() ? 'PAD ' + (U.pad + 1) : 'OPERATOR ' + 'ABCD'[U.op];
// the zone of an instrument that plays a note (a velocity of 2 where there are layers)
const zoneFor = (g, note) => { const S = M.samples; const inR = g.idx.filter(i => S[i] && (S[i].lo == null || (S[i].lo <= note && S[i].hi >= note)) && (S[i].rr || 1) === 1); return inR.length ? inR[Math.floor(inR.length / 2)] : g.best; };
// the preview: the zone, as it is, from the library's own bytes (no track's sound changes); a new one stops the last
let voice = null;
L.preview = (i, note) => {
  L.calls.push(['preview', i, note]);
  try { if (voice) { voice.stop(); voice = null; } } catch (e) { voice = null; }
  const s = M.samples[i]; if (!s || !s.data || typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return false;
  try {
    const ctx = (window.S88Web && window.S88Web.context && window.S88Web.context()) || L.previewCtx || (L.previewCtx = new (window.AudioContext || window.webkitAudioContext)());
    if (ctx.state !== 'running' && ctx.resume) ctx.resume();
    const n = Math.min(s.data.length, (s.rate || 32000) * 4), buf = ctx.createBuffer(1, n, s.rate || 32000);
    buf.copyToChannel ? buf.copyToChannel(s.data.subarray(0, n), 0) : buf.getChannelData(0).set(s.data.subarray(0, n));
    const src = ctx.createBufferSource(), amp = ctx.createGain(); src.buffer = buf; src.playbackRate.value = Math.pow(2, (note - (s.root || 60)) / 12) || 1;
    amp.gain.value = 0.8; src.connect(amp); amp.connect(ctx.destination); src.start(); voice = src; return true;
  } catch (e) { return false; }
};
const audition = g => { const note = U.sample.last || 60, z = zoneFor(g, note); U.sample.audition = g.group; L.preview(z, note); };
function use(g) {
  if (!g) return [];
  const t = U.track, tr = V.tr(), drum = tr.mode === 3, pad = Math.min(U.pad, (tr.kit || []).length - 1);
  const base = drum ? ['tracks', t, 'kit', pad] : ['tracks', t, 'patch'], k = drum ? 0 : U.op, pt = O.get(M.song, base);
  if (!pt || !pt.ops[k]) return [];
  const ops = [O.set(base.concat('ops', k, 'type'), 'SAMPLE'), O.set(base.concat('ops', k, 'sample'), D.sampleValue(g))];
  if (drum) ops.push(O.set(base.concat('ops', k, 'keytrack'), 0), O.set(base.concat('name'), g.group.slice(0, 10)));
  K.say(g.group + ' is on ' + target());
  return ops;
}
V.useSample = g => window.S88Doc.dispatch(use(g), { label: 'USE SAMPLE' });
const pickGroup = (c, r) => { const l = listNow(); return l.length ? { group: l[rnd(r, l.length)].group } : null; };

C.defs('sample', [
  { id: 'sample.search', label: 'SEARCH THE LIBRARY', noIcon: 'text', tip: 'Type part of a name: the list shows every instrument that matches', get: () => U.sample.q || '', gen: (c, r) => ({ value: ['FLUTE', 'PIANO', 'KICK', ''][rnd(r, 4)] }), run: (c, a) => { U.sample.q = String(a.value || ''); } },
  { id: 'sample.clearSearch', label: 'CLEAR THE SEARCH', icon: 'del', when: () => !!U.sample.q, tip: 'Clear the search', gen: () => ({}), run: () => { U.sample.q = ''; } },
  { id: 'sample.import', label: 'IMPORT', short: 'IMPORT', icon: 'import', tip: 'Import a WAV (or drop one on the screen)', gen: () => ({}), run: () => importWav() },
  { id: 'sample.resample', label: 'RESAMPLE', short: 'RESAMPLE', icon: 'rec', tip: 'Record the master for two bars into a new sample (from the next bar)', gen: () => ({}), run: () => { if (M.startResample) { M.startResample(-1, 2); K.say('Resampling two bars from the next bar'); } else K.say('No resampling here'); } },
  { id: 'sample.cat', label: 'A CATEGORY', icon: 'folder', tip: (c, a) => a.cat + ': ' + D.sampleGroups().filter(g => g.cat === a.cat).length + ' instruments', gen: (c, r) => { const cs = D.sampleCats(); return { cat: cs[rnd(r, cs.length)] }; }, run: (c, a) => { U.sample.cat = a.cat; U.sample.q = ''; } },
  { id: 'sample.audition', label: 'LISTEN', icon: 'speaker', when: (c, a) => !!groupNamed(a.group), tip: (c, a) => { const g = groupNamed(a.group); return g ? g.group + ': ' + g.zones + ' zone' + (g.zones > 1 ? 's' : '') + ', ' + D.keyRange(g) + '. Click to hear it; double-click to use it on ' + target() : ''; },
    gen: pickGroup, run: (c, a) => { U.sample.sel = a.group; audition(groupNamed(a.group)); } },
  { id: 'sample.next', label: 'NEXT INSTRUMENT', icon: 'down', keys: ['down'], tip: 'The next instrument in the list, played', gen: () => ({}), run: () => step(1) },
  { id: 'sample.prev', label: 'PREVIOUS INSTRUMENT', icon: 'up', keys: ['up'], tip: 'The instrument before, played', gen: () => ({}), run: () => step(-1) },
  { id: 'sample.use', label: 'USE', short: 'USE', icon: 'link', when: (c, a) => !!groupNamed(a.group || U.sample.sel), tip: (c, a) => 'Put ' + (a.group || U.sample.sel || 'it') + ' on ' + target(), gen: pickGroup, run: (c, a) => use(groupNamed(a.group || U.sample.sel)) },
  { id: 'sample.play', label: 'PLAY ON THE TRACK', short: 'PLAY', icon: 'play', when: () => !!groupNamed(U.sample.sel), tip: () => 'Play it on this track (puts it on ' + target() + ' first)', gen: () => ({}),
    run: c => { const g = groupNamed(U.sample.sel), s = M.samples[g.best] || {}, n = V.drum() ? 36 + U.pad : (s.root || 60); const ops = use(g); setTimeout(() => { M.liveNoteOn(c.t, n, 110); setTimeout(() => M.liveNoteOff(c.t, n), 600); }, 0); return ops; } },
  { id: 'sample.chop', label: 'CHOP', noIcon: 'its label', short: (c, a) => String(a.how), icon: (c, a) => a.how === 'AUTO' ? 'random' : null, when: () => !!groupNamed(U.sample.sel), tip: (c, a) => a.how === 'AUTO' ? 'Chop at the loud onsets' : 'Chop into ' + a.how + ' even slices', gen: (c, r) => ({ how: ['AUTO', 8, 16][rnd(r, 3)] }),
    run: (c, a) => { const si = groupNamed(U.sample.sel).best; return Promise.resolve(M.chop(si, a.how)).then(sl => { K.say((sl ? sl.length : 0) + ' slices'); return null; }); } },
  { id: 'sample.toKit', label: 'TO KIT', short: 'TO KIT', icon: 'mDRUMS', when: () => { const g = groupNamed(U.sample.sel); return !!g && !!(M.samples[g.best] || {}).slices; }, tip: "Make the slices this track's drum kit, one a pad", gen: () => ({}),
    run: c => { if (!M.slicesToKit) return K.say('Not here'); const si = groupNamed(U.sample.sel).best; return Promise.resolve(M.slicesToKit(c.t, si)).then(ok => { if (ok) K.say('The slices are the kit of ' + V.tr().name); return null; }); } },
  { id: 'tape.grab', label: 'KEEP A PIECE OF THE TAPE', icon: 'rec', tip: 'The last thirty seconds of the mix, always recording. Drag across it to keep a piece as a sample', when: (c, a) => a.len > 0.05 && a.back > 0, gen: (c, r) => ({ back: 2 + rnd(r, 20), len: 1 + rnd(r, 2) }),
    run: (c, a) => Promise.resolve(M.grabTape ? M.grabTape(a.back, a.len) : -1).then(i => { if (i >= 0 && M.samples[i]) { U.sample.cat = 'USER'; U.sample.sel = M.samples[i].name; K.say('Kept ' + a.len.toFixed(1) + ' s as ' + M.samples[i].name); } return null; }) },
]);
function step(d) {
  const l = listNow(); if (!l.length) return;
  const i = l.findIndex(g => g.group === U.sample.sel), j = clamp(i < 0 ? 0 : i + d, 0, l.length - 1);
  U.sample.sel = l[j].group; audition(l[j]);
  const sc = K.scrolls['sm.list']; if (sc) { const vis = 14; if (j < sc.v) sc.v = j; if (j >= sc.v + vis) sc.v = j - vis + 1; }
}

function draw(r) {
  const cats = D.sampleCats(), groups = D.sampleGroups();
  const c = V.header(r, 'SAMPLE', 'pSample');
  K.label('sm.count', r.x + 140, r.y + 13, 170, groups.length + ' INSTRUMENTS · ' + (M.samples || []).length + ' ZONES', 'g11', 'small');
  K.textField('sm.q', r.x + 320, r.y + 4, 200, 18, Object.assign(C.bind('sample.search'), { set: v => C.exec('sample.search', { value: v }), allowEmpty: true, placeholder: 'search the library…', max: 24 }));
  if (U.sample.q) K.button('sm.qx', r.x + 524, r.y + 4, 22, 18, { cmd: 'sample.clearSearch', label: '' });
  K.button('sm.import', r.x + r.w - 196, r.y + 4, 92, 18, { cmd: 'sample.import' });
  K.button('sm.resample', r.x + r.w - 98, r.y + 4, 92, 18, { cmd: 'sample.resample', acc: 'rec' });
  if (typeof U.sample.cat !== 'string' || !cats.includes(U.sample.cat)) U.sample.cat = cats[0];
  const q = (U.sample.q || '').toUpperCase().trim();
  const cw = 112;
  K.list('sm.cats', c.x + 6, c.y, cw, c.h - 6, { n: cats.length, rowH: 22, sel: q ? -1 : cats.indexOf(U.sample.cat), cmd: 'sample.cat',
    draw: (k, x, y, w, h, hv, sel) => { const n = groups.filter(g => g.cat === cats[k]).length; G.icon('folder', x + 4, y + 5, sel ? 'white' : 'g4'); K.label('sm.c' + k, x + 20, y + h / 2, w - 48, cats[k], sel ? 'white' : 'ink'); K.label('sm.cn' + k, x + w - 28, y + h / 2, 24, String(n), sel ? 'white' : 'g6', 'small', 'right'); },
    click: k => C.exec('sample.cat', { cat: cats[k] }), tip: k => C.tipOf('sample.cat', { cat: cats[k] }) });
  const list = listNow();
  if (U.sample.sel == null || typeof U.sample.sel !== 'string' || !groups.some(g => g.group === U.sample.sel)) U.sample.sel = list.length ? list[0].group : null;
  const lx = c.x + 6 + cw + 6, lw = 246;
  K.list('sm.list', lx, c.y, lw, c.h - 6, { n: list.length, rowH: 30, sel: list.findIndex(g => g.group === U.sample.sel), cmds: ['sample.audition', 'sample.use'],
    draw: (k, x, y, w, h, hv, sel) => { const g = list[k]; G.icon(U.sample.audition === g.group ? 'speaker' : 'oSAMPLE', x + 4, y + 9, sel ? 'white' : 'g4');
      K.elide('sm.n' + k, x + 20, y + 10, w - 26, g.group, sel ? 'white' : 'ink');
      K.elide('sm.d' + k, x + 20, y + 22, w - 26, (q ? g.cat + ' · ' : '') + (g.zones > 1 ? g.zones + ' ZONES · ' : '1 ZONE · ') + D.keyRange(g), sel ? 'white' : 'g5', 'small'); },
    click: k => C.exec('sample.audition', { group: list[k].group }), dbl: k => C.exec('sample.use', { group: list[k].group }), tip: k => C.tipOf('sample.audition', { group: list[k].group }) });
  if (!list.length) K.label('sm.empty', lx + 10, c.y + 20, lw - 20, q ? 'Nothing called that' : U.sample.cat === 'USER' ? 'Import, or cut the tape' : 'None here', 'g5');
  const grp = groups.find(g => g.group === U.sample.sel), si = grp ? zoneFor(grp, U.sample.last || 60) : -1, s = M.samples[si], wx = lx + lw + 10, ww = c.x + c.w - 6 - wx;
  const wh = 230; G.well(wx, c.y, ww, wh, 'well'); V.sampleShown = si; // (the zone the waveform shows)
  if (s) {
    const pk = peakOf(si, Math.floor(ww)); G.fill(wx, c.y + wh / 2, ww, 1, 'wellLine2');
    if (pk) for (let x = 0; x < Math.floor(ww); ++x) { const lo = pk[x * 2], hi = pk[x * 2 + 1]; G.fill(wx + x, Math.round(c.y + wh / 2 - hi * (wh / 2 - 6)), 1, Math.max(1, Math.round((hi - lo) * (wh / 2 - 6))), 't3'); }
    G.clip(wx, c.y, ww, wh);
    if (s.slices) s.slices.forEach((p, k) => { const x = wx + p / s.data.length * ww; G.fill(x, c.y, 1, wh, 'amber'); K.elide('sm.sl' + k, x + 2, c.y + 8, 20, String(k + 1), 'amber', 'small'); });
    if (s.loop != null && s.loop >= 0) { const x = wx + s.loop / s.data.length * ww; G.fill(x, c.y, 1, wh, 'glide'); }
    V.samplePlayhead(si, s, wx, c.y, ww, wh);
    G.unclip();
    K.elide('sm.t', wx + 8, c.y + 12, ww - 16, grp.group + ' · ' + grp.zones + (grp.zones > 1 ? ' ZONES' : ' ZONE') + ' · ' + D.keyRange(grp), 'wellText', 'ui');
    K.elide('sm.t2', wx + 8, c.y + 26, ww - 16, 'THIS ZONE: ' + s.name + ' · ROOT ' + M.noteName(s.root || 60) + ' · ' + (s.rate || 32000) + ' HZ · ' + (s.data.length / (s.rate || 32000)).toFixed(2) + ' S', 'wellDim', 'small');
  }
  K.region(wx, c.y, ww, wh, { id: 'sm.wave', cmd: 'sample.audition', tip: 'The waveform. Amber lines are slices (chop to make them). Click to hear it', click: () => grp && C.exec('sample.audition', { group: grp.group }) });
  const ay = c.y + wh + 10, ac = K.cols(wx, ww, ['3fr', '2fr', 30, '1.4fr', '1fr', '1fr', '1.8fr'], 4);
  K.button('sm.use', ac[0][0], ay, ac[0][1], 24, { cmd: 'sample.use', args: {}, face: 'select', inkOff: 'white' });
  K.button('sm.play', ac[1][0], ay, ac[1][1], 24, { cmd: 'sample.play' });
  K.label('sm.chop', ac[2][0], ay + 12, ac[2][1], 'CHOP', 'g4', 'small');
  ['AUTO', 8, 16].forEach((how, j) => K.button('sm.chop' + how, ac[3 + j][0], ay, ac[3 + j][1], 24, { cmd: 'sample.chop', args: { how } }));
  K.button('sm.kit', ac[6][0], ay, ac[6][1], 24, { cmd: 'sample.toKit' });
  tape(wx, c.y + c.h - 50, ww, 44);
  const uy = ay + 34, uh = c.y + c.h - 60 - uy;
  if (uh > 40) { G.fill(wx, uy, ww, uh, 'g12'); G.frame(wx, uy, ww, uh, 'g6'); K.label('sm.ul', wx + 8, uy + 10, ww - 16, 'ON THIS TRACK', 'g4', 'small');
    const pts = V.drum() ? (V.tr().kit || []) : [V.tr().patch];
    let yy = uy + 22; pts.forEach((p, k) => p && p.ops.forEach((o, j) => { if (o.type !== 'SAMPLE' || yy > uy + uh - 12) return; K.elide('sm.u' + k + j, wx + 8, yy, ww - 16, (V.drum() ? 'PAD ' + (k + 1) + ' ' + p.name : p.name) + ' · ' + 'ABCD'[j] + ' · ' + D.sampleLabel(o), 'ink'); yy += 14; })); }
}
async function importWav() {
  const f = await L.api('importFile', ['wav', 'aif', 'aiff', 'mp3', 'flac']); if (!f || !f.base64) return null;
  if (!M.importSample) { K.say('No importing here'); return null; }
  const u = P.fromB64(f.base64), i = await M.importSample(u.buffer, f.name);
  if (i >= 0) { U.sample.cat = 'USER'; U.sample.sel = (M.samples[i] || {}).name; K.say('Imported ' + f.name); } else K.say("Couldn't read " + f.name);
  return null;
}
function tape(x, y, w, h) {
  G.fill(x, y, w, h, 'g2'); G.frame(x, y, w, h, 'black');
  K.label('sm.tape', x + 8, y + 10, w - 16, 'THE TAPE · THE LAST 30 SECONDS', 'g11', 'small');
  const tx = x + 6, tw = w - 12, ty = y + 18, th = h - 22;
  G.fill(tx, ty, tw, th, 'black');
  const env = M.tapeEnvelope ? M.tapeEnvelope(Math.floor(tw)) : null;
  if (env) for (let i = 0; i < env.length; ++i) { const hh = Math.min(th / 2, env[i] * th); if (hh > 0.3) G.fill(tx + i, Math.round(ty + th / 2 - hh), 1, Math.max(1, Math.round(hh * 2)), 't3'); }
  for (let sec = 0; sec <= 30; sec += 5) G.fill(tx + tw - sec / 30 * tw, ty, 1, 3, 'g6');
  const sel = U.tapeSel;
  if (sel) { const a = Math.min(sel[0], sel[1]), b = Math.max(sel[0], sel[1]); G.alpha(0.4); G.fill(a, ty, Math.max(1, b - a), th, 'amber'); G.alpha(1); }
  K.region(tx, ty, tw, th, { id: 'sm.tapeg', cursor: 'cross', cmd: 'tape.grab', tip: C.tipOf('tape.grab'),
    down: mx => { U.tapeSel = [mx, mx]; }, move: mx => { if (U.tapeSel) U.tapeSel[1] = clamp(mx, tx, tx + tw); },
    up: () => { if (!U.tapeSel) return; const a = Math.min(...U.tapeSel), b = Math.max(...U.tapeSel); U.tapeSel = null; if (b - a < 2) return; C.exec('tape.grab', { back: (tx + tw - a) / tw * 30, len: (b - a) / tw * 30 }); } });
}
})();
