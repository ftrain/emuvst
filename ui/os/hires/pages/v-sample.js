// STELLATE 88 page: SAMPLE. The library by category (a click on an instrument plays it: the zone nearest middle C, or
// the note last played; the arrow keys walk the list and play each), the waveform with its slices, chopping, slices
// to a kit, importing, resampling, and the tape: the last thirty seconds, always.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, P = window.S88PNG, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = Host.clamp;
V.add({ key: 'sample', name: 'SAMPLE', icon: 'pSample', tip: 'Browse, chop, import and record samples', draw });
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
  Host.say(g.group + ' is on ' + target());
  return ops;
}
V.useSample = g => window.S88Doc.dispatch(use(g), { label: 'USE SAMPLE' });
const pickGroup = (c, r) => { const l = listNow(); return l.length ? { group: l[rnd(r, l.length)].group } : null; };
// CHOP (section 31): the zone the waveform shows is the one chopped; by its transients, by the song's grid (a slice every
// so many sixteenths at the tempo) or into equal parts. Its slices go TO KEYS (the operator plays the slice under each key,
// from its ROOT up, at their own pitch) or TO PADS (a kit, a slice a pad)
const CHOP_BY = [{ id: 'TRANSIENTS', tip: 'Chop where each hit starts' }, { id: 'GRID 1/4', n: 4, tip: 'A slice every beat, at the song\'s tempo' },
  { id: 'GRID 1/8', n: 2, tip: 'A slice every eighth, at the song\'s tempo' }, { id: 'GRID 1/16', n: 1, tip: 'A slice every sixteenth, at the song\'s tempo' },
  { id: '4 PARTS', parts: 4, tip: 'Four equal slices' }, { id: '8 PARTS', parts: 8, tip: 'Eight equal slices' }, { id: '16 PARTS', parts: 16, tip: 'Sixteen equal slices' },
  { id: '32 PARTS', parts: 32, tip: 'Thirty-two equal slices' }];
V.CHOP_BY = CHOP_BY;
const chopOf = how => how === 'AUTO' ? CHOP_BY[0] : typeof how === 'number' ? CHOP_BY.find(x => x.parts === how) : CHOP_BY.find(x => x.id === how);
const selGroup = () => groupNamed(U.sample.sel);
// the zone the waveform shows (and CHOP chops): the one that plays the note last played
const shownZone = () => { const g = selGroup(); return g ? zoneFor(g, U.sample.last || 60) : -1; };
V.sampleZoneShown = shownZone;
const slicesNow = () => { const s = M.samples[shownZone()]; return s && Array.isArray(s.slices) && s.slices.length > 1 ? s.slices : null; };
// what an operator stores for the chopped zone: an instrument's one recording by its name, a zone of several by its number
const zoneValue = (g, si) => g.idx.length > 1 ? si : D.sampleValue(g);

C.defs('sample', [
  { id: 'sample.search', args: { value: 'str' }, label: 'SEARCH THE LIBRARY', noIcon: 'text', tip: 'Search by name', get: () => U.sample.q || '', gen: (c, r) => ({ value: ['FLUTE', 'PIANO', 'KICK', ''][rnd(r, 4)] }), run: (c, a) => { U.sample.q = String(a.value || ''); } },
  { id: 'sample.clearSearch', args: {}, label: 'CLEAR THE SEARCH', icon: 'del', when: () => !!U.sample.q, tip: 'Clear the search', gen: () => ({}), run: () => { U.sample.q = ''; } },
  { id: 'sample.import', args: {}, label: 'IMPORT', short: 'IMPORT', icon: 'import', tip: 'Import samples or an instrument (WAVs by note, SFZ, SoundFont), or drop them', gen: () => ({}), run: () => importWav() },
  { id: 'sample.resample', args: {}, label: 'RESAMPLE', short: 'RESAMPLE', icon: 'rec', tip: 'Record two bars of the master into a new sample, from the next bar', gen: () => ({}), run: () => { if (M.startResample) { M.startResample(-1, 2); Host.say('Resampling two bars from the next bar'); } else Host.say('Resampling is not available here'); } },
  { id: 'sample.cat', args: { cat: 'str' }, label: 'A CATEGORY', icon: 'folder', tip: (c, a) => D.sampleGroups().filter(g => g.cat === a.cat).length + ' instruments', gen: (c, r) => { const cs = D.sampleCats(); return { cat: cs[rnd(r, cs.length)] }; }, run: (c, a) => { U.sample.cat = a.cat; U.sample.q = ''; } },
  { id: 'sample.audition', args: { group: 'str' }, label: 'LISTEN', icon: 'speaker', when: (c, a) => !!groupNamed(a.group), tip: (c, a) => { const g = groupNamed(a.group); return g ? 'Listen to ' + g.group : ''; },
    gen: pickGroup, run: (c, a) => { U.sample.sel = a.group; audition(groupNamed(a.group)); } },
  { id: 'sample.next', args: {}, label: 'NEXT INSTRUMENT', icon: 'down', keys: ['down'], tip: 'Play the next instrument', gen: () => ({}), run: () => step(1) },
  { id: 'sample.prev', args: {}, label: 'PREVIOUS INSTRUMENT', icon: 'up', keys: ['up'], tip: 'Play the previous instrument', gen: () => ({}), run: () => step(-1) },
  { id: 'sample.use', args: { group: 'str?' }, label: 'USE', short: 'USE', icon: 'link', when: (c, a) => !!groupNamed(a.group || U.sample.sel), tip: (c, a) => 'Put ' + (a.group || U.sample.sel || 'it') + ' on ' + target(), gen: pickGroup, run: (c, a) => use(groupNamed(a.group || U.sample.sel)) },
  { id: 'sample.play', args: {}, label: 'PLAY ON THE TRACK', short: 'PLAY', icon: 'play', when: () => !!groupNamed(U.sample.sel), tip: () => 'Put it on ' + target() + ' and play it', gen: () => ({}),
    run: c => { const g = groupNamed(U.sample.sel), s = M.samples[g.best] || {}, n = V.drum() ? 36 + U.pad : (s.root || 60); const ops = use(g); setTimeout(() => { M.liveNoteOn(c.t, n, 110); setTimeout(() => M.liveNoteOff(c.t, n), 600); }, 0); return ops; } },
  { id: 'sample.chopBy', args: { value: 'int' }, label: 'CHOP BY', noIcon: 'a choice', tip: (c, a) => (CHOP_BY[a.value != null ? a.value : U.sample.chopBy | 0] || CHOP_BY[0]).tip, get: () => clamp(U.sample.chopBy | 0, 0, CHOP_BY.length - 1),
    gen: (c, r) => ({ value: rnd(r, CHOP_BY.length) }), run: (c, a) => { U.sample.chopBy = clamp(a.value | 0, 0, CHOP_BY.length - 1); } },
  { id: 'sample.chop', args: { how: 'str?' }, label: 'CHOP', short: 'CHOP', icon: 'fx:CHOPPER', when: (c, a) => !!selGroup() && !!chopOf(a.how != null ? a.how : CHOP_BY[U.sample.chopBy | 0].id),
    tip: (c, a) => (chopOf(a.how != null ? a.how : CHOP_BY[U.sample.chopBy | 0].id) || CHOP_BY[0]).tip, gen: (c, r) => ({ how: CHOP_BY[rnd(r, CHOP_BY.length)].id }),
    run: (c, a) => {
      const by = chopOf(a.how != null ? a.how : CHOP_BY[U.sample.chopBy | 0].id), si = shownZone();
      const p = by.n ? M.chop(si, 'GRID', c.s.bpm || 120, by.n) : M.chop(si, by.parts || 'TRANSIENTS');
      return Promise.resolve(p).then(sl => { const n = sl ? sl.length : 0; Host.say(n > 1 ? n + ' slices. TO KEYS or TO PADS plays them' : 'No slices found here'); return null; });
    } },
  { id: 'sample.toKeys', args: {}, label: 'TO KEYS', short: 'TO KEYS', icon: 'piano', when: c => !c.drum && !!slicesNow() && !!(c.tr.patch || {}).ops, needs: () => ['sample.chop', { how: '8 PARTS' }],
    tip: () => 'Play the slices on ' + target() + ', one a key from C4 up', gen: () => ({}),
    run: c => {
      const g = selGroup(), si = shownZone(), sl = slicesNow(), k = U.op, base = ['tracks', c.t, 'patch', 'ops', k], op = (c.tr.patch.ops || [])[k];
      if (!g || !sl || !op) return [];
      Host.say(sl.length + ' slices on ' + target() + ', from C4 up');
      return [O.set(base, Object.assign(V.clone(op), { type: 'SAMPLE', sample: zoneValue(g, si), slices: sl.slice(0, 33), slice: -2, keytrack: 0, rrMode: 0, root: 60, start: 0, rev: 0 }))];
    } },
  { id: 'sample.toKit', args: {}, label: 'TO PADS', short: 'TO PADS', icon: 'mDRUMS', when: () => !!slicesNow(), needs: () => ['sample.chop', { how: '8 PARTS' }], tip: "Make the slices this track's kit, a slice a pad", gen: () => ({}),
    run: c => { if (!M.slicesToKit) return Host.say('Not available here'); const si = shownZone(); return Promise.resolve(M.slicesToKit(c.t, si)).then(ok => { if (ok) Host.say('The slices are now the kit of ' + V.tr().name); return null; }); } },
  { id: 'tape.grab', args: { back: 'num', len: 'num' }, label: 'KEEP A PIECE OF THE TAPE', icon: 'rec', tip: 'The last 30 seconds of the mix. Drag across to keep a piece as a sample', when: (c, a) => a.len > 0.05 && a.back > 0, gen: (c, r) => ({ back: 2 + rnd(r, 20), len: 1 + rnd(r, 2) }),
    run: (c, a) => Promise.resolve(M.grabTape ? M.grabTape(a.back, a.len) : -1).then(i => { if (i >= 0 && M.samples[i]) { U.sample.cat = 'USER'; U.sample.sel = M.samples[i].name; Host.say('Kept ' + a.len.toFixed(1) + ' s as ' + M.samples[i].name); } return null; }) },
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
  K.textField('sm.q', r.x + 140, r.y + 4, 200, 18, Object.assign(C.bind('sample.search'), { set: v => C.exec('sample.search', { value: v }), allowEmpty: true, placeholder: 'search the library…', max: 24 }));
  if (U.sample.q) K.button('sm.qx', r.x + 344, r.y + 4, 22, 18, { cmd: 'sample.clearSearch', label: '' });
  K.button('sm.cube', r.x + r.w - 436, r.y + 4, 138, 18, { cmd: 'table.cube', font: 'small', on: !!(M.cubeJob && M.cubeJob.state === 1), label: M.cubeJob && M.cubeJob.state === 1 ? 'RESAMPLING ' + (M.cubeJob.done | 0) + '/32' : 'RESAMPLE TO CUBE' }); // (section 46)
  K.button('sm.audio', r.x + r.w - 294, r.y + 4, 92, 18, { cmd: 'go.audio', label: 'AUDIO', icon: 'mAUDIO' });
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
  if (!list.length) K.label('sm.empty', lx + 10, c.y + 20, lw - 20, q ? 'No matches' : U.sample.cat === 'USER' ? 'Import, or cut the tape' : 'None here', 'g5');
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
    K.elide('sm.t2', wx + 8, c.y + 26, ww - 16, s.name + ' · ROOT ' + M.noteName(s.root || 60) + ' · ' + (s.rate || 32000) + ' HZ · ' + (s.data.length / (s.rate || 32000)).toFixed(2) + ' S', 'wellDim', 'small');
  }
  K.region(wx, c.y, ww, wh, { id: 'sm.wave', cmd: 'sample.audition', tip: 'Click to listen. Amber lines mark slices', click: () => grp && C.exec('sample.audition', { group: grp.group }) });
  const ay = c.y + wh + 10, ac = K.cols(wx, ww, ['3fr', '2fr', '2fr'], 4);
  K.button('sm.use', ac[0][0], ay, ac[0][1], 24, { cmd: 'sample.use', args: {}, primary: true });
  K.button('sm.play', ac[1][0], ay, ac[1][1], 24, { cmd: 'sample.play' });
  // ROOT: the key the operator (or pad) plays the sample at its own pitch, shown on the keyboard
  const top = V.patch(), tk = V.drum() ? 0 : U.op, top2 = top && top.ops && top.ops[tk];
  if (top2 && top2.type === 'SAMPLE') K.field('sm.root', ac[2][0], ay + 3, ac[2][1], 18, Object.assign(C.bind('op.value', { k: tk, key: 'root' }), { label: 'ROOT', get: () => V.sampleRoot(top2), fmt: M.noteName, def: -1, min: -1, max: 127 }));
  const by = ay + 30, bc = K.cols(wx, ww, ['2.2fr', '1.2fr', '1.4fr', '1.4fr'], 4);
  K.pick('sm.chopBy', bc[0][0], by, bc[0][1], 24, Object.assign(C.bind('sample.chopBy'), { label: 'CHOP BY', opts: CHOP_BY.map(x => x.id), set: i => C.exec('sample.chopBy', { value: i }), cols: 2 }));
  K.button('sm.chop', bc[1][0], by, bc[1][1], 24, { cmd: 'sample.chop', args: {} });
  K.button('sm.keys', bc[2][0], by, bc[2][1], 24, { cmd: 'sample.toKeys' });
  K.button('sm.kit', bc[3][0], by, bc[3][1], 24, { cmd: 'sample.toKit' });
  tape(wx, c.y + c.h - 50, ww, 44);
  const uy = by + 34, uh = c.y + c.h - 60 - uy;
  if (uh > 40) { G.fill(wx, uy, ww, uh, 'g12'); G.frame(wx, uy, ww, uh, 'g6'); K.label('sm.ul', wx + 8, uy + 10, ww - 16, 'ON THIS TRACK', 'g4', 'small');
    const pts = V.drum() ? (V.tr().kit || []) : [V.tr().patch];
    let yy = uy + 22; pts.forEach((p, k) => p && p.ops.forEach((o, j) => { if (o.type !== 'SAMPLE' || yy > uy + uh - 12) return; K.elide('sm.u' + k + j, wx + 8, yy, ww - 16, (V.drum() ? 'PAD ' + (k + 1) + ' ' + p.name : p.name) + ' · ' + 'ABCD'[j] + ' · ' + D.sampleLabel(o) + ' · ROOT ' + M.noteName(V.sampleRoot(o)) + ((o.slices || []).length && o.slice !== -1 ? ' · ' + o.slices.length + ' SLICES' + (o.slice === -2 ? ' BY KEY' : '') : ''), 'ink'); yy += 14; })); }
}
// IMPORT: one file or several (an instrument: WAVs named by note, an SFZ with its samples, a SoundFont), the way a
// drop takes them (ui/os/shell/drop.js); a platform without importFiles picks one
async function importWav() {
  const exts = ['wav', 'aif', 'aiff', 'mp3', 'flac', 'sf2', 'sfz'];
  let fs = await L.api('importFiles', exts);
  if (!Array.isArray(fs)) { const f = await L.api('importFile', exts); fs = f && f.base64 ? [f] : null; }
  if (!fs || !fs.length) return null;
  if (!M.importSample) { Host.say('Importing is not available here'); return null; }
  await V.openFiles(fs.filter(f => f && f.base64).map(f => ({ name: f.name, bytes: P.fromB64(f.base64) })));
  return null;
}
function tape(x, y, w, h) {
  G.fill(x, y, w, h, 'g2'); G.frame(x, y, w, h, 'black');
  K.label('sm.tape', x + 8, y + 10, w - 16, 'TAPE · LAST 30 S', 'g11', 'small');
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
