// STELLATE 88 core: SAMPLE, the sampler (docs/STELLATE88.md 18) (spec 48): the page's logic and commands, no drawing. Moved from os/hires/pages/v-sample.js, which draws them.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88;
const D = window.S88D;
const L = window.S88L;
const P = window.S88PNG;
const U = window.S88State.U;
const C = window.S88C;
const O = window.S88Ops;
const clamp = Host.clamp;
const A = window.S88App;
/** @type {Map<string, SamplePeaks>} */
const peaks = new Map();
 // a cache of the waveforms' peaks (not state)
/** @param {number} i @param {number} cols @returns {SamplePeaks | null} */
function peakOf(i, cols) {
  const k = i + ':' + cols, s = M.samples[i]; if (!s || !s.data) return null;
  const had = peaks.get(k); if (had && had.len === s.data.length) return had;
  const d = s.data, out = /** @type {SamplePeaks} */ (new Float32Array(cols * 2)), per = Math.max(1, Math.floor(d.length / cols));
  for (let c = 0; c < cols; ++c) { let lo = 0, hi = 0; for (let j = c * per; j < Math.min(d.length, (c + 1) * per); j += Math.max(1, per >> 6)) { const v = d[j]; if (v < lo) lo = v; if (v > hi) hi = v; } out[c * 2] = lo; out[c * 2 + 1] = hi; }
  out.len = d.length; peaks.set(k, out); return out;
}
const rnd = (/** @type {() => number} */ r, /** @type {number} */ n) => Math.floor(r() * n);
// what the list shows now
const listNow = () => { const groups = D.sampleGroups(), q = (U.sample.q || '').toUpperCase().trim(); return q ? groups.filter(g => g.group.toUpperCase().includes(q) || g.cat.includes(q)) : groups.filter(g => g.cat === U.sample.cat); };
const groupNamed = (/** @type {string | number | null | undefined} */ name) => D.sampleGroups().find(g => g.group === name);
const target = () => A.drum() ? 'PAD ' + (U.pad + 1) : 'OPERATOR ' + 'ABCD'[U.op];
// the zone of an instrument that plays a note (a velocity of 2 where there are layers)
const zoneFor = (/** @type {SampleGroup} */ g, /** @type {number} */ note) => { const S = M.samples; const inR = g.idx.filter(i => S[i] && (S[i].lo == null || (S[i].lo <= note && S[i].hi >= note)) && (S[i].rr || 1) === 1); return inR.length ? inR[Math.floor(inR.length / 2)] : g.best; };
// the preview: the zone, as it is, from the library's own bytes (no track's sound changes); a new one stops the last
/** @type {AudioBufferSourceNode | null} */
let voice = null;
L.preview = (i, note) => {
  L.calls.push(['preview', i, note]);
  try { if (voice) { voice.stop(); voice = null; } } catch (e) { voice = null; }
  const s = M.samples[i]; if (!s || !s.data || typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return false;
  try {
    // (the native machine's context has no buffers: it throws below, and nothing plays)
    const ctx = /** @type {AudioContext} */ ((window.S88Web && window.S88Web.context && window.S88Web.context()) || L.previewCtx || (L.previewCtx = new (window.AudioContext || window.webkitAudioContext)()));
    if (ctx.state !== 'running' && ctx.resume) ctx.resume();
    const n = Math.min(s.data.length, (s.rate || 32000) * 4), buf = ctx.createBuffer(1, n, s.rate || 32000);
    buf.copyToChannel ? buf.copyToChannel(s.data.subarray(0, n), 0) : buf.getChannelData(0).set(s.data.subarray(0, n));
    const src = ctx.createBufferSource(), amp = ctx.createGain(); src.buffer = buf; src.playbackRate.value = Math.pow(2, (note - (s.root || 60)) / 12) || 1;
    amp.gain.value = 0.8; src.connect(amp); amp.connect(ctx.destination); src.start(); voice = src; return true;
  } catch (e) { return false; }
};
// a sound made on the screen (THE BLOCKS' HEAR, 4): its channels at its rate, played as the preview is (it stops the one
// before; the native machine's context has none)
L.playBuffer = (chs, rate) => {
  L.calls.push(['playBuffer', chs.length, chs[0] ? chs[0].length : 0, rate]);
  try { if (voice) { voice.stop(); voice = null; } } catch (e) { voice = null; }
  if (!chs.length || typeof AudioContext === 'undefined' && typeof webkitAudioContext === 'undefined') return false;
  try {
    const ctx = /** @type {AudioContext} */ ((window.S88Web && window.S88Web.context && window.S88Web.context()) || L.previewCtx || (L.previewCtx = new (window.AudioContext || window.webkitAudioContext)()));
    if (ctx.state !== 'running' && ctx.resume) ctx.resume();
    const buf = ctx.createBuffer(chs.length, chs[0].length, rate);
    chs.forEach((c, k) => buf.getChannelData(k).set(c));
    const src = ctx.createBufferSource(), amp = ctx.createGain(); src.buffer = buf; amp.gain.value = 0.8; src.connect(amp); amp.connect(ctx.destination); src.start(); voice = src; return true;
  } catch (e) { return false; }
};
const audition = (/** @type {SampleGroup} */ g) => { const note = U.sample.last || 60, z = zoneFor(g, note); U.sample.audition = g.group; L.preview(z, note); };
/** @param {SampleGroup | null | undefined} g @returns {Op[]} */
function use(g) {
  if (!g) return [];
  const t = U.track, tr = A.tr(), drum = tr.mode === 3, pad = Math.min(U.pad, (tr.kit || []).length - 1);
  const base = drum ? ['tracks', t, 'kit', pad] : ['tracks', t, 'patch'], k = drum ? 0 : U.op, pt = O.get(M.song, base);
  if (!pt || !pt.ops[k]) return [];
  const ops = [O.set(base.concat('ops', k, 'type'), 'SAMPLE'), O.set(base.concat('ops', k, 'sample'), D.sampleValue(g))];
  if (drum) ops.push(O.set(base.concat('ops', k, 'keytrack'), 0), O.set(base.concat('name'), g.group.slice(0, 10)));
  Host.say(g.group + ' is on ' + target());
  return ops;
}
A.useSample = (/** @type {SampleGroup | null | undefined} */ g) => window.S88Doc.dispatch(use(g), { label: 'USE SAMPLE' });
const pickGroup = (/** @type {CommandCtx} */ c, /** @type {() => number} */ r) => { const l = listNow(); return l.length ? { group: l[rnd(r, l.length)].group } : null; };
// CHOP (section 31): the zone the waveform shows is the one chopped; by its transients, by the song's grid (a slice every
// so many sixteenths at the tempo) or into equal parts. Its slices go TO KEYS (the operator plays the slice under each key,
// from its ROOT up, at their own pitch) or TO PADS (a kit, a slice a pad)
/** @type {ChopBy[]} */
const CHOP_BY = [{ id: 'TRANSIENTS', tip: 'Chop where each hit starts' }, { id: 'GRID 1/4', n: 4, tip: 'A slice every beat, at the song\'s tempo' },
  { id: 'GRID 1/8', n: 2, tip: 'A slice every eighth, at the song\'s tempo' }, { id: 'GRID 1/16', n: 1, tip: 'A slice every sixteenth, at the song\'s tempo' },
  { id: '4 PARTS', parts: 4, tip: 'Four equal slices' }, { id: '8 PARTS', parts: 8, tip: 'Eight equal slices' }, { id: '16 PARTS', parts: 16, tip: 'Sixteen equal slices' },
  { id: '32 PARTS', parts: 32, tip: 'Thirty-two equal slices' }];
A.CHOP_BY = CHOP_BY;
const chopOf = (/** @type {string | number} */ how) => how === 'AUTO' ? CHOP_BY[0] : typeof how === 'number' ? CHOP_BY.find(x => x.parts === how) : CHOP_BY.find(x => x.id === how);
const selGroup = () => groupNamed(U.sample.sel);
// the zone the waveform shows (and CHOP chops): the one that plays the note last played
const shownZone = () => { const g = selGroup(); return g ? zoneFor(g, U.sample.last || 60) : -1; };
A.sampleZoneShown = shownZone;
const slicesNow = () => { const s = M.samples[shownZone()]; return s && Array.isArray(s.slices) && s.slices.length > 1 ? s.slices : null; };
// what an operator stores for the chopped zone: an instrument's one recording by its name, a zone of several by its number
const zoneValue = (/** @type {SampleGroup} */ g, /** @type {number} */ si) => g.idx.length > 1 ? si : D.sampleValue(g);
C.defs('sample', [
  { id: 'sample.search', args: { value: 'str' }, label: 'SEARCH THE LIBRARY', noIcon: 'text', tip: 'Search by name', get: () => U.sample.q || '', gen: (c, r) => ({ value: ['FLUTE', 'PIANO', 'KICK', ''][rnd(r, 4)] }), run: (c, a) => { U.sample.q = String(a.value || ''); } },
  { id: 'sample.clearSearch', needs: () => (U.sample.q ? null : ['sample.search', { value: 'FLUTE' }]), args: {}, label: 'CLEAR THE SEARCH', icon: 'del', when: () => !!U.sample.q, tip: 'Clear the search', gen: () => ({}), run: () => { U.sample.q = ''; } },
  { id: 'sample.resample', args: {}, label: 'RESAMPLE', short: 'RESAMPLE', icon: 'rec', tip: 'Record two bars of the master into a new sample, from the next bar', gen: () => ({}), run: () => { if (M.startResample) { M.startResample(-1, 2); Host.say('Resampling two bars from the next bar'); } else Host.say('Resampling is not available here'); } },
  { id: 'sample.cat', args: { cat: 'str' }, label: 'A CATEGORY', icon: 'folder', tip: (c, a) => D.sampleGroups().filter(g => g.cat === a.cat).length + ' instruments', gen: (c, r) => { const cs = D.sampleCats(); return { cat: cs[rnd(r, cs.length)] }; }, run: (c, a) => { U.sample.cat = a.cat; U.sample.q = ''; } },
  { id: 'sample.audition', args: { group: 'str' }, label: 'LISTEN', icon: 'speaker', when: (c, a) => !!groupNamed(a.group), tip: (c, a) => { const g = groupNamed(a.group); return g ? 'Listen to ' + g.group : ''; },
    gen: pickGroup, run: (c, a) => { U.sample.sel = a.group; audition(/** @type {SampleGroup} */ (groupNamed(a.group))); } },
  { id: 'sample.use', args: { group: 'str?' }, label: 'USE', short: 'USE', icon: 'link', when: (c, a) => !!groupNamed(a.group || U.sample.sel), tip: (c, a) => 'Put ' + (a.group || U.sample.sel || 'it') + ' on ' + target(), gen: pickGroup, run: (c, a) => use(groupNamed(a.group || U.sample.sel)) },
  { id: 'sample.play', args: {}, label: 'PLAY ON THE TRACK', short: 'PLAY', icon: 'play', when: () => !!groupNamed(U.sample.sel), tip: () => 'Put it on ' + target() + ' and play it', gen: () => ({}),
    run: c => { const g = /** @type {SampleGroup} */ (groupNamed(U.sample.sel)), s = M.samples[g.best] || {}, n = A.drum() ? 36 + U.pad : (s.root || 60); const ops = use(g); setTimeout(() => { M.liveNoteOn(c.t, n, 110); setTimeout(() => M.liveNoteOff(c.t, n), 600); }, 0); return ops; } },
  { id: 'sample.chopBy', args: { value: 'int' }, label: 'CHOP BY', noIcon: 'a choice', tip: (c, a) => (CHOP_BY[a.value != null ? a.value : U.sample.chopBy | 0] || CHOP_BY[0]).tip, get: () => clamp(U.sample.chopBy | 0, 0, CHOP_BY.length - 1),
    gen: (c, r) => ({ value: rnd(r, CHOP_BY.length) }), run: (c, a) => { U.sample.chopBy = clamp(a.value | 0, 0, CHOP_BY.length - 1); } },
  { id: 'sample.chop', args: { how: 'str?' }, label: 'CHOP', short: 'CHOP', icon: 'fx:CHOPPER', when: (c, a) => !!selGroup() && !!chopOf(a.how != null ? a.how : CHOP_BY[U.sample.chopBy | 0].id),
    tip: (c, a) => (chopOf(a.how != null ? a.how : CHOP_BY[U.sample.chopBy | 0].id) || CHOP_BY[0]).tip, gen: (c, r) => ({ how: CHOP_BY[rnd(r, CHOP_BY.length)].id }),
    run: (c, a) => {
      const by = /** @type {ChopBy} */ (chopOf(a.how != null ? a.how : CHOP_BY[U.sample.chopBy | 0].id)), si = shownZone();
      const p = by.n ? M.chop(si, 'GRID', c.s.bpm || 120, by.n) : M.chop(si, by.parts || 'TRANSIENTS');
      return Promise.resolve(p).then(sl => { const n = sl ? sl.length : 0; Host.say(n > 1 ? n + ' slices. TO KEYS or TO PADS plays them' : 'No slices found here'); return null; });
    } },
  { id: 'sample.toKeys', args: {}, label: 'TO KEYS', short: 'TO KEYS', icon: 'piano', when: c => !c.drum && !!slicesNow() && !!(c.tr.patch || {}).ops, needs: () => ['sample.chop', { how: '8 PARTS' }],
    tip: () => 'Play the slices on ' + target() + ', one a key from C4 up', gen: () => ({}),
    run: c => {
      const g = selGroup(), si = shownZone(), sl = slicesNow(), k = U.op, base = ['tracks', c.t, 'patch', 'ops', k], op = (c.tr.patch.ops || [])[k];
      if (!g || !sl || !op) return [];
      Host.say(sl.length + ' slices on ' + target() + ', from C4 up');
      return [O.set(base, Object.assign(A.clone(op), { type: 'SAMPLE', sample: zoneValue(g, si), slices: sl.slice(0, 33), slice: -2, keytrack: 0, rrMode: 0, root: 60, start: 0, rev: 0 }))];
    } },
  { id: 'sample.toKit', args: {}, label: 'TO PADS', short: 'TO PADS', icon: 'mDRUMS', when: () => !!slicesNow(), needs: () => ['sample.chop', { how: '8 PARTS' }], tip: "Make the slices this track's kit, a slice a pad", gen: () => ({}),
    run: c => { if (!M.slicesToKit) return Host.say('Not available here'); const si = shownZone(); return Promise.resolve(M.slicesToKit(c.t, si)).then(ok => { if (ok) Host.say('The slices are now the kit of ' + A.tr().name); return null; }); } },
  { id: 'tape.grab', args: { back: 'num', len: 'num' }, label: 'KEEP A PIECE OF THE TAPE', icon: 'rec', tip: 'The last 30 seconds of the mix. Drag across to keep a piece as a sample', when: (c, a) => a.len > 0.05 && a.back > 0, gen: (c, r) => ({ back: 2 + rnd(r, 20), len: 1 + rnd(r, 2) }),
    run: (c, a) => Promise.resolve(M.grabTape ? M.grabTape(a.back, a.len) : -1).then(i => { if (i >= 0 && M.samples[i]) { U.sample.cat = 'USER'; U.sample.sel = M.samples[i].name; Host.say('Kept ' + a.len.toFixed(1) + ' s as ' + M.samples[i].name); } return null; }) },
]);
// what the page's drawing reads
A.sampleParts = { peakOf, listNow, zoneFor, audition, CHOP_BY };
})();
