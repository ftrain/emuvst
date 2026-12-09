// STELLATE 88 page: VID, the VSE-88 (docs/STELLATE88.md 43.6, 43.8). The picture at twice its size, the budget under it
// (the frame rate, the meter: what the next frame costs against a frame's cycles, and the rate that makes); down the
// right one of four views, picked in the header: CHANNELS (the four strips: the source, the blend, MUTE and SOLO, the
// fader, the track whose notes play it; under them the card of the channel picked), MASTER (TRAILS, FRAME ECHO,
// STROBE, SCANLINES, the karaoke lines), CLIPS (the eight slots of clip memory) and CUES (the video lane: channels cut
// and wiped in and out on the bar). The chip is ui/os/vid.js's. No knobs: bars and numbers, as MIX.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C, U = V.U;
const vid = V.vid, rnd = (r, n) => Math.floor(r() * n), CH = [0, 1, 2, 3], NV = vid.VIEWS.length;
// (its tab after MIX's: the sound's last page, then the picture's)
const page = { key: 'vid', name: 'VID', icon: 'pVid', tip: 'The VSE-88: four channels of video, played by the tracks', draw };
{ const at = V.pages.findIndex(p => p.key === 'mix'); if (at >= 0) V.pages.splice(at + 1, 0, page); else V.add(page); }
V.WIDE.vid = 1; // (the picture and its channels are the song's, not a track's: no track list beside it)
const LO = V.lo;
if (LO) { LO.EXCLUDE = LO.EXCLUDE || {}; LO.EXCLUDE['vid.*'] = "the VSE-88's VID page: its LO-RES controls come with the rest of LO-RES, at the end of the roadmap (Paul, 2026-12-08)"; }

// ======================================================================= the commands
const chGen = (c, r) => ({ ch: rnd(r, 4) });
const nth = a => ' (channel ' + ((a.ch | 0) + 1) + ')';
// a channel's number: its range, its value now, its ops
/** @type {(...a: any[]) => CommandSpec} */
const num = (id, key, label, min, max, tip, fmt) => ({ id, args: { ch: 'int', value: 'num' }, label, noIcon: 'a number', tip: (c, a) => tip + nth(a), fmt,
  get: (c, a) => vid.get(c.s, a.ch | 0, key), gen: (c, r) => ({ ch: rnd(r, 4), value: min + rnd(r, max - min + 1) }),
  run: (c, a) => vid.ops(c.s, a.ch | 0, key, K.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
/** @type {(...a: any[]) => CommandSpec} */
const flip = (id, key, label, icon, tip) => ({ id, args: { ch: 'int' }, label, icon, tip: (c, a) => tip + nth(a), on: (c, a) => !!vid.get((c || C.ctx()).s, a.ch | 0, key), gen: chGen,
  run: (c, a) => vid.ops(c.s, a.ch | 0, key, vid.get(c.s, a.ch | 0, key) ? 0 : 1) });
/** @type {(...a: any[]) => CommandSpec} */
const choice = (id, key, label, list, tip) => ({ id, args: { ch: 'int', value: 'int' }, label, noIcon: 'a choice', tip: (c, a) => tip + nth(a), get: (c, a) => Math.max(0, list.indexOf(vid.get(c.s, a.ch | 0, key))),
  gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, list.length) }), run: (c, a) => vid.ops(c.s, a.ch | 0, key, list[K.clamp(a.value | 0, 0, list.length - 1)]) });
// the master's numbers
/** @type {(...a: any[]) => CommandSpec} */
const mnum = (id, key, label, min, max, tip, fmt) => ({ id, args: { value: 'num' }, label, noIcon: 'a number', tip, fmt, get: c => vid.master(c.s)[key],
  gen: (c, r) => ({ value: min + rnd(r, max - min + 1) }), run: (c, a) => vid.masterOps(c.s, key, K.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
// a cue's values (a.k: which cue)
const cueGen = f => (c, r) => { const n = vid.cues(c.s).length; return n ? Object.assign({ k: rnd(r, n) }, f(c, r)) : null; };
/** @type {(...a: any[]) => CommandSpec} */
const cueNum = (id, key, label, min, max, tip) => ({ id, args: { k: 'int', value: 'num' }, label, noIcon: 'a number', tip, get: (c, a) => { const v = (vid.cues(c.s)[a.k | 0] || {})[key]; return v == null ? min : v; },
  gen: cueGen((c, r) => ({ value: min + rnd(r, max - min + 1) })), run: (c, a) => vid.cueSetOps(c.s, a.k | 0, key, K.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
/** @type {(...a: any[]) => CommandSpec} */
const cueChoice = (id, key, label, list, tip, map) => ({ id, args: { k: 'int', value: 'int' }, label, noIcon: 'a choice', tip, get: (c, a) => { const v = (vid.cues(c.s)[a.k | 0] || {})[key]; return map ? v | 0 : Math.max(0, list.indexOf(v)); },
  gen: cueGen((c, r) => ({ value: rnd(r, list.length) })), run: (c, a) => vid.cueSetOps(c.s, a.k | 0, key, map ? K.clamp(a.value | 0, 0, list.length - 1) : list[K.clamp(a.value | 0, 0, list.length - 1)]) });
const NUMS = [
  num('vid.fader', 'fader', 'FADER', 0, 255, 'How much of the channel is in the picture', v => Math.round(v * 100 / 255) + '%'),
  num('vid.seed', 'seed', 'SEED', 1, 9999, 'The generator\'s seed, which sets its colours and shapes'),
  num('vid.speed', 'speed', 'SPEED', 0, 255, 'How fast the generator moves. 64 is its own speed'),
  num('vid.x', 'x', 'X', -320, 320, 'The channel moved across the screen, in pixels'),
  num('vid.y', 'y', 'Y', -200, 200, 'The channel moved up and down the screen, in pixels'),
  num('vid.zoom', 'zoom', 'ZOOM', 32, 1024, 'The channel\'s size about its centre. 256 is its own size', v => Math.round(v * 100 / 256) + '%'),
  num('vid.a', 'env.a', 'ATTACK', 0, 120, 'Frames from a note to its peak', v => v + 'F'),
  num('vid.d', 'env.d', 'DECAY', 0, 120, 'Frames from the peak to the sustain', v => v + 'F'),
  num('vid.s', 'env.s', 'SUSTAIN', 0, 255, 'How much of the channel shows while the note is held', v => Math.round(v * 100 / 255) + '%'),
  num('vid.r', 'env.r', 'RELEASE', 0, 120, 'Frames from the note\'s end to nothing', v => v + 'F'),
  num('vid.loopA', 'loopA', 'LOOP FROM', 0, 63, 'The clip\'s loop starts at this frame', v => 'F' + (v + 1)),
  num('vid.loopB', 'loopB', 'LOOP TO', 0, 64, 'The clip\'s loop ends at this frame. 0 is its end', v => v ? 'F' + v : 'END'),
  mnum('vid.trails', 'trails', 'TRAILS', 0, 255, 'How much of the last picture stays, fading. The master\'s reverb', v => v ? Math.round(v * 100 / 255) + '%' : 'OFF'),
  mnum('vid.echo', 'echo', 'FRAME ECHO', 0, 60, 'The picture held every so many frames and mixed back. 0 is off', v => v ? v + 'F' : 'OFF'),
  mnum('vid.echoMix', 'echoMix', 'ECHO MIX', 0, 255, 'How much of the held picture comes back', v => Math.round(v * 100 / 255) + '%'),
  mnum('vid.scan', 'scan', 'SCANLINES', 0, 255, 'The odd lines darkened, as a tube shows them', v => v ? Math.round(v * 100 / 255) + '%' : 'OFF'),
  cueNum('vid.cueBar', 'bar', 'BAR', 0, 999, 'The bar the cue starts on'),
  cueNum('vid.cueBeats', 'beats', 'BEATS', 1, 64, 'How many beats a wipe takes'),
  cueNum('vid.cueSoft', 'soft', 'SOFT', 0, 64, 'How soft the wipe\'s edge is. 0 is a hard line'),
  cueNum('vid.cueBorder', 'border', 'BORDER', 0, 32, 'A band of colour along the wipe\'s edge. 0 is none'),
];
const R = {}; for (const n of NUMS) R[n.id] = Object.assign({}, n.range, n.fmt ? { fmt: n.fmt } : {});
const SLOTS = /** @type {any[]} */ ([0, 1, 2, 3, 4, 5, 6, 7]);
const slotName = (s, k) => { const c = vid.clips(s)[k]; return (k + 1) + ' ' + (c ? c.name : 'EMPTY'); };
// a channel's command used on its strip shows that channel's card below (Paul: only channel one's could be changed)
const selects = ds => ds.map(d => d.args && d.args.ch && d.run && d.id !== 'vid.sel' ? Object.assign({}, d, { run: (c, a) => { vid.ui().sel = K.clamp(a.ch | 0, 0, 3); return d.run(c, a); } }) : d);
C.defs('vid', selects(NUMS.map(n => { const d = Object.assign({}, n); delete d.range; delete d.fmt; return d; }).concat([
  choice('vid.gen', 'gen', 'SOURCE', vid.GENS, 'What the channel draws'),
  choice('vid.blend', 'blend', 'BLEND', vid.BLENDS, 'How the channel goes over the channels before it'),
  choice('vid.font', 'font', 'FONT', vid.FONTS, 'The typeface WORDS is set in'),
  choice('vid.look', 'look', 'LOOK', vid.LOOKS, 'How WORDS is finished. Chrome, airbrushed, neon or flat'),
  choice('vid.trig', 'trig', 'STARTS ON', vid.TRIGS, 'Starts the envelope on notes, or on syllables too'),
  flip('vid.mute', 'mute', 'MUTE', 'mute', 'Leave the channel out of the picture'),
  flip('vid.solo', 'solo', 'SOLO', 'solo', 'Only the soloed channels in the picture'),
  // (ENVELOPE with no track's notes leaves the channel dark: Paul took that for a fault, so the machine says why)
  Object.assign(flip('vid.env', 'env.on', 'ENVELOPE', 'smooth', 'The channel shows only while its notes play. NOTES picks the track'), {
    run: (c, a) => { const on = !vid.get(c.s, a.ch | 0, 'env.on'); if (on && vid.fromOf(c.s, a.ch | 0) < 0) K.say('ENVELOPE: dark until a track plays it. Pick one with NOTES'); return vid.ops(c.s, a.ch | 0, 'env.on', on ? 1 : 0); } }),
  flip('vid.level', 'level', 'LEVEL', 'meter', 'The track\'s loudness sets how much of the channel shows'),
  flip('vid.ping', 'ping', 'PING-PONG', 'loop', 'The clip\'s loop runs back and forth'),
  { id: 'vid.text', args: { ch: 'int', value: 'str' }, label: 'WORDS', noIcon: 'text', tip: (c, a) => 'What WORDS says. / starts line 2. Empty: what its track sings' + nth(a), get: (c, a) => vid.get(c.s, a.ch | 0, 'text'),
    gen: (c, r) => ({ ch: rnd(r, 4), value: ['STELLATE/88', 'The River', 'VSE-88', 'Hello', ''][rnd(r, 5)] }), run: (c, a) => vid.ops(c.s, a.ch | 0, 'text', String(a.value || '').slice(0, 49)) },
  { id: 'vid.clip', args: { ch: 'int', value: 'int' }, label: 'CLIP', noIcon: 'a choice', tip: (c, a) => 'The clip slot a CLIP source plays' + nth(a), get: (c, a) => vid.get(c.s, a.ch | 0, 'clip'),
    gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, 8) }), run: (c, a) => vid.ops(c.s, a.ch | 0, 'clip', K.clamp(a.value | 0, 0, 7)) },
  { id: 'vid.from', args: { ch: 'int', value: 'int' }, label: 'NOTES FROM', noIcon: 'a choice', tip: (c, a) => 'The track whose notes play the channel' + nth(a),
    get: (c, a) => vid.fromOf(c.s, a.ch | 0) + 1, gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, c.s.tracks.length + 1) }), run: (c, a) => vid.fromOps(c.s, a.ch | 0, (a.value | 0) - 1) },
  { id: 'vid.fps', args: { value: 'int' }, label: 'FRAME RATE', noIcon: 'a choice', tip: 'The chip\'s frame rate. 25 in Europe, with more cycles a frame',
    get: c => vid.of(c.s).fps === 25 ? 1 : 0, gen: (c, r) => ({ value: rnd(r, 2) }), run: (c, a) => vid.fpsOps(c.s, vid.FPS[(a.value | 0) ? 1 : 0]) },
  { id: 'vid.sel', args: { ch: 'int' }, label: 'A CHANNEL', noIcon: 'its strip', tip: (c, a) => 'Show the channel\'s card' + nth(a), on: (c, a) => vid.ui().sel === (a.ch | 0), gen: chGen, run: (c, a) => { vid.ui().sel = K.clamp(a.ch | 0, 0, 3); } },
  { id: 'vid.view', args: { value: 'int' }, label: 'VID VIEW', noIcon: 'a choice', tip: (c, a) => a.value != null ? 'Show ' + vid.VIEWS[K.clamp(a.value | 0, 0, NV - 1)] : 'What the right side shows',
    get: () => vid.ui().view | 0, gen: (c, r) => ({ value: rnd(r, NV) }), run: (c, a) => { vid.ui().view = K.clamp(a.value | 0, 0, NV - 1); } },
  // TYPE CARTRIDGE 1 (43.13): in or out of the card's slot (the machine's, not the song's)
  { id: 'vid.cart', args: {}, label: 'TYPE CARTRIDGE', icon: 'save', tip: 'Eight more faces for WORDS. Out, they are drawn as SANS',
    on: () => vid.cartIn(), gen: () => ({}), run: () => { vid.setCart(!vid.cartIn()); window.S88K.say(vid.CART.name + (vid.cartIn() ? ' in' : ' out')); } },
  // CABLE (43.12): the information channel, run unattended
  { id: 'vid.cable', args: {}, label: 'CABLE CHANNEL', icon: 'power', tip: 'Songs without end, ads, a crawl. Your song comes back after',
    on: () => !!(V.channel && V.channel.on()), gen: () => ({}), run: () => { if (V.channel.on()) V.channel.stop(); else V.channel.start(K.now()); } },
  { id: 'vid.cableScroll', args: { value: 'str' }, label: 'YOUR LINE', noIcon: 'text', tip: 'A line of your own in the crawl', get: () => V.channel.st().scroll,
    gen: (c, r) => ({ value: ['', 'HAPPY BIRTHDAY DOROTHY', 'SNOW DAY: NO SCHOOL'][rnd(r, 3)] }), run: (c, a) => { V.channel.st().scroll = String(a.value || '').toUpperCase().slice(0, 60); } },
  // the wipe sheet: its family, its page, the cue it picks for
  { id: 'vid.wipeFam', args: { value: 'int' }, label: 'WIPE FAMILY', noIcon: 'a choice', tip: 'Which family of wipes the sheet shows', get: () => vid.ui().fam | 0,
    gen: (c, r) => ({ value: rnd(r, vid.wipeFamilies()) }), run: (c, a) => { const u = vid.ui(); u.fam = K.clamp(a.value | 0, 0, vid.wipeFamilies() - 1); u.page = 0; } },
  { id: 'vid.wipePage', args: { value: 'int' }, label: 'WIPE PAGE', noIcon: 'a choice', tip: 'A page of the family\'s wipes', get: () => vid.ui().page | 0,
    gen: (c, r) => ({ value: rnd(r, 4) }), run: (c, a) => { vid.ui().page = K.clamp(a.value | 0, 0, 99); } },
  { id: 'vid.wipeSheet', args: { k: 'int' }, label: 'PICK A WIPE', noIcon: 'its name', tip: (c, a) => 'Pick cue ' + ((a.k | 0) + 1) + '\'s wipe from the sheet', gen: cueGen(() => ({})),
    run: (c, a) => { const u = vid.ui(), q = vid.cues(c.s)[a.k | 0]; u.cue = a.k | 0; u.view = 4; if (q) { u.fam = vid.wipeFamily(q.wipe | 0); u.page = -1; } } },
  // the master
  { id: 'vid.strobe', args: { value: 'int' }, label: 'STROBE', noIcon: 'a choice', tip: 'A white flash on the beat, every so many beats', get: c => vid.master(c.s).strobe | 0,
    gen: (c, r) => ({ value: rnd(r, vid.STROBES.length) }), run: (c, a) => vid.masterOps(c.s, 'strobe', K.clamp(a.value | 0, 0, vid.STROBES.length - 1)) },
  { id: 'vid.kara', args: {}, label: 'KARAOKE', icon: 'rename', tip: 'The singer\'s lines over the picture, sung a syllable at a time', on: c => !!vid.kara((c || C.ctx()).s).on, gen: () => ({}),
    run: c => { const k = vid.kara(c.s), ops = vid.karaOps(c.s, 'on', k.on ? 0 : 1); if (!k.on && k.t < 0) { const t = c.s.tracks.findIndex(tr => (tr.patterns || []).some(p => (p.notes || []).some(n => n.w))); if (t >= 0) ops.push(window.S88Ops.set(['video', 'kara', 't'], t)); } return ops; } },
  { id: 'vid.karaBars', args: {}, label: 'PITCH BARS', noIcon: 'its name', tip: 'The singer\'s notes as bars by pitch, over the lines', on: c => !!vid.kara((c || C.ctx()).s).bars, gen: () => ({}),
    run: c => vid.karaOps(c.s, 'bars', vid.kara(c.s).bars ? 0 : 1) },
  { id: 'vid.karaFrom', args: { value: 'int' }, label: 'SINGER', noIcon: 'a choice', tip: 'The track whose words the lines show', get: c => vid.kara(c.s).t + 1,
    gen: (c, r) => ({ value: rnd(r, c.s.tracks.length + 1) }), run: (c, a) => vid.karaOps(c.s, 't', K.clamp((a.value | 0) - 1, -1, c.s.tracks.length - 1)) },
  // clips
  { id: 'vid.clipImport', args: { slot: 'int' }, label: 'IMPORT', icon: 'import', tip: (c, a) => 'A picture or a film into clip slot ' + ((a.slot | 0) + 1), gen: (c, r) => ({ slot: rnd(r, 8) }),
    run: (c, a) => { vid.importFile(K.clamp(a.slot | 0, 0, 7)); } },
  { id: 'vid.clipTest', args: { slot: 'int' }, label: 'TEST CARD', icon: 'star', tip: (c, a) => 'Colour bars in clip slot ' + ((a.slot | 0) + 1) + ', a line sweeping across', gen: (c, r) => ({ slot: rnd(r, 8) }),
    run: (c, a) => vid.clipOps(c.s, K.clamp(a.slot | 0, 0, 7), vid.testCard()) },
  { id: 'vid.clipDel', args: { slot: 'int' }, label: 'DELETE CLIP', icon: 'del', tip: (c, a) => 'Empty clip slot ' + ((a.slot | 0) + 1), when: (c, a) => !!vid.clips(c.s)[a.slot | 0], needs: c => vid.clips(c.s).some(Boolean) ? null : ['vid.clipTest', { slot: 0 }],
    gen: (c, r) => { const f = SLOTS.filter(k => vid.clips(c.s)[k]); return f.length ? { slot: f[rnd(r, f.length)] } : null; }, run: (c, a) => vid.clipOps(c.s, a.slot | 0, null) },
  // cues
  { id: 'vid.cueAdd', args: {}, label: 'ADD CUE', icon: 'plus', tip: 'A cue on the bar after the last, a channel wiped in', when: c => vid.cues(c.s).length < vid.MAX_CUES, gen: () => ({}),
    // (playing: on the next bar, so it shows at once; else four bars after the last, or bar 2, so the channel is seen to come in)
    run: c => { const l = vid.cues(c.s), last = l[l.length - 1], next = vid.playing() ? Math.floor(vid.pos() / 16) + 1 : -1;
      return vid.cueAddOps(c.s, last ? { bar: Math.min(999, next >= 0 ? next : last.bar + 4), ch: (last.ch + 1) % 4, do: 'WIPE IN', wipe: (last.wipe + 1) % vid.WIPE_COUNT } : { bar: next >= 0 ? next : 1, ch: 1, do: 'WIPE IN', wipe: 0 }); } },
  { id: 'vid.cuePlay', args: { k: 'int' }, label: 'PLAY THE CUE', icon: 'play', tip: (c, a) => 'Play from the bar before cue ' + ((a.k | 0) + 1) + ', to see it', gen: cueGen(() => ({})),
    run: (c, a) => { const q = vid.cues(c.s)[a.k | 0]; if (q) V.transport({ type: 'LOCATE', bar: Math.max(0, q.bar - 1) }); } },
  { id: 'vid.cueDel', args: { k: 'int' }, label: 'DELETE CUE', icon: 'del', tip: 'Take the cue out', gen: cueGen(() => ({})), run: (c, a) => vid.cueDelOps(c.s, a.k | 0) },
  cueChoice('vid.cueCh', 'ch', 'CHANNEL', ['1', '2', '3', '4'], 'The channel the cue moves', true),
  cueChoice('vid.cueBcol', 'bcol', 'BORDER COLOUR', vid.BCOLS, 'The colour of the band along the edge', true),
  { id: 'vid.cueRev', args: { k: 'int' }, label: 'REVERSE', icon: 'flip', tip: 'The wipe run the other way. An iris closes instead', on: (c, a) => !!((vid.cues((c || C.ctx()).s)[a.k | 0] || {}).rev),
    gen: cueGen(() => ({})), run: (c, a) => vid.cueSetOps(c.s, a.k | 0, 'rev', (vid.cues(c.s)[a.k | 0] || {}).rev ? 0 : 1) },
  cueChoice('vid.cueDo', 'do', 'DOES', vid.CUE_DO, 'In or out, cut at once or wiped over its beats'),
  { id: 'vid.cueWipe', args: { k: 'int', value: 'int' }, label: 'WIPE', noIcon: 'its icon', tip: (c, a) => a.value != null ? 'Wipe with ' + vid.wipeName(a.value | 0) : 'The cue\'s wipe, one of ' + vid.WIPE_COUNT,
    get: (c, a) => (vid.cues(c.s)[a.k | 0] || {}).wipe | 0, gen: cueGen((c, r) => ({ value: rnd(r, vid.WIPE_COUNT) })),
    run: (c, a) => vid.cueSetOps(c.s, a.k | 0, 'wipe', K.clamp(a.value | 0, 0, vid.WIPE_COUNT - 1)) },
])));
const bind = (id, args, extra) => Object.assign(C.bind(id, args), R[id] || {}, extra || {});

// ======================================================================= drawing
const CHCOL = ['t0', 't2', 't4', 't6'];
function draw(r) {
  const c = V.header(r, 'VID', 'pVid'), ui = vid.ui(), s = M.song;
  K.seg('vid.view', r.x + r.w - 416, r.y + 4, 410, 18, Object.assign(bind('vid.view', {}), { opts: vid.VIEWS, col: 'amber', ink: 'black' }));
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  vid.pump(K.now());
  // ---- the picture, twice its size
  const px = c.x + 8, py = c.y + 2, pw = vid.W * 2, ph = vid.H * 2;
  G.fill(px - 2, py - 2, pw + 4, ph + 4, 'black');
  const cv = vid.canvas();
  if (cv) G.image(cv, px, py, pw, ph);
  else if (vid.ready()) G.fill(px, py, pw, ph, 'black');
  else { G.fill(px, py, pw, ph, 'g2'); K.label('vid.none', px + 12, py + ph / 2, pw - 24, vid.state === 'NONE' ? 'THE VSE-88 IS NOT HERE: ' + vid.why.toUpperCase() : 'THE VSE-88 IS STARTING', 'white', 'ui', 'center'); }
  K.region(px, py, pw, ph, { id: 'vid.pic', cmd: 'vid.sel', args: { ch: ui.sel }, tip: 'The picture, 320 by 200, its four channels mixed' });
  budget(px, py + ph + 6, pw, c.y + c.h - (py + ph + 6) - 4);
  // ---- the view, down the right
  const sx = px + pw + 12, sw = c.x + c.w - 6 - sx, top = c.y + 2, h = c.y + c.h - 4 - top;
  if (ui.view === 1) master(sx, top, sw, h, s);
  else if (ui.view === 2) clips(sx, top, sw, h, s);
  else if (ui.view === 3) cues(sx, top, sw, h, s);
  else if (ui.view === 4) wipes(sx, top, sw, h, s);
  else if (ui.view === 5) cable(sx, top, sw, h);
  else {
    const sh = 70;
    CH.forEach(i => strip(i, sx, top + i * (sh + 4), sw, sh, s, ui.sel === i));
    card(ui.sel, sx, top + 4 * (sh + 4) + 2, sw, h - (4 * (sh + 4) + 2), s);
  }
}

function strip(i, x, y, w, h, s, on) {
  G.fill(x, y, w, h, on ? 'g13' : 'g12'); G.frame(x, y, w, h, on ? 'amber' : 'g8', on ? 2 : 1);
  K.region(x, y, w, h, { id: 'vid.strip' + i, cmd: 'vid.sel', args: { ch: i }, tip: C.tipOf('vid.sel', { ch: i }) });
  G.fill(x + 4, y + 4, 22, 18, CHCOL[i]); K.label('vid.n' + i, x + 4, y + 13, 22, String(i + 1), 'white', 'ui', 'center');
  const cs = K.cols(x + 30, w - 34, ['1fr', '1fr', 22, 22], 4);
  K.pick('vid.gen' + i, cs[0][0], y + 4, cs[0][1], 18, bind('vid.gen', { ch: i }, { label: null, opts: vid.GENS }));
  K.pick('vid.blend' + i, cs[1][0], y + 4, cs[1][1], 18, bind('vid.blend', { ch: i }, { label: null, opts: vid.BLENDS }));
  K.button('vid.mute' + i, cs[2][0], y + 4, cs[2][1], 18, { cmd: 'vid.mute', args: { ch: i }, icon: 'mute', col: 'g6' });
  K.button('vid.solo' + i, cs[3][0], y + 4, cs[3][1], 18, { cmd: 'vid.solo', args: { ch: i }, icon: 'solo', col: 'amber', ink: 'black' });
  K.bar('vid.fader' + i, x + 4, y + 26, w - 8, 18, Object.assign(bind('vid.fader', { ch: i }), { label: 'FADER', set: K.onChange(bind('vid.fader', { ch: i })), col: CHCOL[i] }));
  const names = ['NONE'].concat(s.tracks.map(t => t.name));
  K.pick('vid.from' + i, x + 4, y + 48, Math.min(200, w - 150), 18, bind('vid.from', { ch: i }, { label: 'NOTES', opts: names }));
  // what it is doing now: the note its pitch comes from, and its opacity
  const n = vid.note(i), op = vid.opacity(i), mx = x + w - 100;
  K.label('vid.nowL' + i, mx - 40, y + 57, 40, 'SHOWS', 'g6', 'small');
  K.label('vid.now' + i, mx, y + 57, 44, n >= 0 ? M.noteName(n) : '—', 'g5', 'small');
  K.region(mx - 40, y + 50, 140, 14, { id: 'vid.shows' + i, cmd: 'vid.sel', args: { ch: i }, tip: 'The note playing it, and how much of it the picture shows' });
  G.fill(mx + 44, y + 52, 52, 10, 'well'); if (op > 0) G.fill(mx + 45, y + 53, Math.max(1, Math.round(50 * op / 255)), 8, CHCOL[i]);
}

function card(i, x, y, w, h, s) {
  if (h < 60) return;
  G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8');
  const gen = vid.get(s, i, 'gen');
  K.label('vid.card', x + 8, y + 11, w - 16, 'CHANNEL ' + (i + 1) + ' · ' + gen, 'ink', 'title');
  const cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 10), row = k => y + 24 + k * 22, f = (id, col, k, o) => K.field(id + i, cs[col][0], row(k), cs[col][1], 18, bind(id, { ch: i }, o));
  f('vid.seed', 0, 0, { label: 'SEED', lw: 58 }); f('vid.speed', 1, 0, { label: 'SPEED', lw: 58 });
  f('vid.x', 0, 1, { label: 'X', lw: 58 }); f('vid.y', 1, 1, { label: 'Y', lw: 58 });
  f('vid.zoom', 0, 2, { label: 'ZOOM', lw: 58, step: 8 });
  K.button('vid.env' + i, cs[1][0], row(2), cs[1][1], 18, { cmd: 'vid.env', args: { ch: i }, label: 'ENVELOPE', icon: 'smooth' });
  const env = !!vid.get(s, i, 'env.on'), g = env ? {} : { disabled: true };
  f('vid.a', 0, 3, Object.assign({ label: 'ATTACK', lw: 58 }, g)); f('vid.d', 1, 3, Object.assign({ label: 'DECAY', lw: 58 }, g));
  f('vid.s', 0, 4, Object.assign({ label: 'SUSTAIN', lw: 58 }, g)); f('vid.r', 1, 4, Object.assign({ label: 'RELEASE', lw: 58 }, g));
  K.seg('vid.trig' + i, cs[0][0], row(5), cs[0][1], 18, Object.assign(bind('vid.trig', { ch: i }), { opts: ['NOTES', 'SYLLABLES'] }));
  K.button('vid.level' + i, cs[1][0], row(5), cs[1][1], 18, { cmd: 'vid.level', args: { ch: i }, label: 'LEVEL', icon: 'speaker' });
  // what the source needs: WORDS its text, CLIP its slot and loop
  if (gen === 'WORDS') {
    const q = K.cols(x + 8, w - 16, ['1fr', 62, 84], 4);
    K.textField('vid.text' + i, q[0][0], row(6), q[0][1], 18, Object.assign(bind('vid.text', { ch: i }), { set: v => C.exec('vid.text', { ch: i, value: v }), allowEmpty: true, max: 49, placeholder: 'what it says…' }));
    K.pick('vid.font' + i, q[1][0], row(6), q[1][1], 18, bind('vid.font', { ch: i }, { label: null, opts: vid.FONTS }));
    K.pick('vid.look' + i, q[2][0], row(6), q[2][1], 18, bind('vid.look', { ch: i }, { label: null, opts: vid.LOOKS }));
  }
  else if (gen === 'CLIP') {
    const q = K.cols(x + 8, w - 16, ['1fr', 64, 64, 22], 4);
    K.pick('vid.clip' + i, q[0][0], row(6), q[0][1], 18, bind('vid.clip', { ch: i }, { label: null, opts: SLOTS.map(k => slotName(s, k)) }));
    K.field('vid.loopA' + i, q[1][0], row(6), q[1][1], 18, bind('vid.loopA', { ch: i }, { label: null }));
    K.field('vid.loopB' + i, q[2][0], row(6), q[2][1], 18, bind('vid.loopB', { ch: i }, { label: null }));
    K.button('vid.ping' + i, q[3][0], row(6), q[3][1], 18, { cmd: 'vid.ping', args: { ch: i }, icon: 'loop' });
  } else K.elide('vid.hint' + i, x + 8, row(6) + 9, w - 16, 'ITS SEED SETS ITS LOOK, A NOTE ITS COLOUR AND SCALE', 'g5', 'small');
}

function panel(x, y, w, h, title) { G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8'); K.label('vid.t.' + title, x + 8, y + 11, w - 16, title, 'ink', 'title'); }

function master(x, y, w, h, s) {
  panel(x, y, w, 200, 'MASTER');
  const bar = (id, k) => K.bar(id, x + 8, y + 26 + k * 24, w - 16, 18, Object.assign(bind(id, {}), { label: C.get(id).label, set: K.onChange(bind(id, {})), col: 'amber' }));
  bar('vid.trails', 0);
  const cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 10);
  K.field('vid.echo', cs[0][0], y + 50, cs[0][1], 18, bind('vid.echo', {}, { label: 'ECHO', lw: 50 }));
  K.bar('vid.echoMix', cs[1][0], y + 50, cs[1][1], 18, Object.assign(bind('vid.echoMix', {}), { label: 'MIX', set: K.onChange(bind('vid.echoMix', {})), col: 'amber' }));
  K.pick('vid.strobe', x + 8, y + 74, w - 16, 18, bind('vid.strobe', {}, { label: 'STROBE', opts: vid.STROBES }));
  bar('vid.scan', 3);
  K.elide('vid.mhint', x + 8, y + 132, w - 16, 'OVER THE FOUR CHANNELS, IN THIS ORDER', 'g5', 'small');
  // the karaoke lines
  const ky = y + 208;
  panel(x, ky, w, 96, 'KARAOKE');
  const k = vid.kara(s);
  K.button('vid.kara', x + 8, ky + 26, 110, 18, { cmd: 'vid.kara', label: 'KARAOKE', icon: 'rename' });
  K.button('vid.karaBars', x + 8, ky + 48, 110, 18, { cmd: 'vid.karaBars', label: 'PITCH BARS' });
  K.pick('vid.karaFrom', x + 124, ky + 26, w - 132, 18, bind('vid.karaFrom', {}, { label: 'SINGER', opts: ['NONE'].concat(s.tracks.map(t => t.name)) }));
  const tt = vid.titleNow;
  K.elide('vid.kline', x + 124, ky + 57, w - 132, k.on ? (tt && tt.l1 ? tt.l1 : 'THE LINES SHOW WHILE THE SONG PLAYS') : 'OFF', 'g5', 'small');
  K.elide('vid.kline2', x + 124, ky + 76, w - 132, k.on && tt ? tt.l2 : '', 'g5', 'small');
}

function clips(x, y, w, h, s) {
  panel(x, y, w, h, 'CLIPS');
  const used = vid.clipBytes(s);
  K.elide('vid.cmem', x + 8, y + 30, w - 16, 'CLIP MEMORY ' + Math.round(used / 1024) + ' OF ' + Math.round(vid.CLIP_RAM / 1024) + ' KB', 'g5', 'small');
  SLOTS.forEach(k => {
    const ry = y + 44 + k * 26, c = vid.clips(s)[k];
    G.fill(x + 8, ry, w - 16, 22, k % 2 ? 'g13' : 'g11');
    K.elide('vid.cl' + k, x + 14, ry + 11, w - 178, slotName(s, k) + (c ? ' · ' + c.n + (c.n === 1 ? ' FRAME' : ' FRAMES') : ''), c ? 'ink' : 'g6', 'ui');
    K.button('vid.clipImport' + k, x + w - 160, ry + 2, 90, 18, { cmd: 'vid.clipImport', args: { slot: k }, label: 'IMPORT', icon: 'import' });
    K.button('vid.clipTest' + k, x + w - 64, ry + 2, 22, 18, { cmd: 'vid.clipTest', args: { slot: k }, icon: 'star' });
    if (c) K.button('vid.clipDel' + k, x + w - 36, ry + 2, 22, 18, { cmd: 'vid.clipDel', args: { slot: k }, icon: 'del' });
  });
  K.elide('vid.chint', x + 8, y + 44 + 8 * 26 + 12, w - 16, 'A PICTURE OR A FILM, CUT TO 320 BY 200 AND 255 COLOURS', 'g5', 'small');
}

function cues(x, y, w, h, s) {
  panel(x, y, w, h, 'CUES');
  K.button('vid.cueAdd', x + w - 98, y + 3, 90, 18, { cmd: 'vid.cueAdd', label: 'ADD', icon: 'plus' });
  const cs = K.cols(x + 12, w - 20, [40, 32, 76, '1fr', 34, 18, 18], 3), hy = y + 32;
  ['BAR', 'CH', 'DOES', 'WIPE', 'BEATS'].forEach((t, j) => K.label('vid.ch.' + t, cs[j][0], hy, cs[j][1], t, 'g5', 'small'));
  const l = vid.cues(s), play = vid.playing(), now = play ? vid.cueNow(s, vid.pos()) : [-1, -1, -1, -1];
  if (!l.length) K.elide('vid.cnone', x + 8, hy + 24, w - 16, 'NO CUES: EVERY CHANNEL IN, ALL THE SONG', 'g5', 'small');
  else K.elide('vid.cnow', x + 8, y + h - 15, w - 16, play ? 'NOW BAR ' + (Math.floor(vid.pos() / 16) + 1) + '. THE CUES IN FORCE ARE MARKED' : 'STOPPED, EVERY CHANNEL IS IN. PLAY TO SEE THE CUES', 'g5', 'small');
  l.forEach((cue, k) => {
    const ry = hy + 10 + k * 22, cut = /^CUT/.test(cue.do);
    if (now[cue.ch & 3] === k) G.fill(x + 6, ry, 3, 18, CHCOL[cue.ch & 3]);
    K.field('vid.cueBar' + k, cs[0][0], ry, cs[0][1], 18, bind('vid.cueBar', { k }, { label: null, fmt: v => String(v + 1) }));
    K.pick('vid.cueCh' + k, cs[1][0], ry, cs[1][1], 18, bind('vid.cueCh', { k }, { label: null, opts: ['1', '2', '3', '4'] }));
    K.pick('vid.cueDo' + k, cs[2][0], ry, cs[2][1], 18, bind('vid.cueDo', { k }, { label: null, opts: vid.CUE_DO }));
    K.button('vid.cueWipe' + k, cs[3][0], ry, cs[3][1], 18, Object.assign({ cmd: 'vid.wipeSheet', args: { k }, label: vid.wipeName(cue.wipe | 0) }, cut ? { disabled: true } : {}));
    K.field('vid.cueBeats' + k, cs[4][0], ry, cs[4][1], 18, bind('vid.cueBeats', { k }, Object.assign({ label: null }, cut ? { disabled: true } : {})));
    K.button('vid.cuePlay' + k, cs[5][0], ry, cs[5][1], 18, { cmd: 'vid.cuePlay', args: { k }, icon: 'play' });
    K.button('vid.cueDel' + k, cs[6][0], ry, cs[6][1], 18, { cmd: 'vid.cueDel', args: { k }, icon: 'del' });
  });
}

// The wipe sheet: the family's wipes as icons of their geometry (where the new picture has come at half way, amber;
// the old, blue), a page at a time; the cue's own running. A click gives the cue that wipe.
function wipes(x, y, w, h, s) {
  panel(x, y, w, h, 'WIPES');
  const ui = vid.ui(), l = vid.cues(s), k = K.clamp(ui.cue | 0, 0, Math.max(0, l.length - 1)), cue = l[k];
  if (!vid.ready()) { K.elide('vid.wnone', x + 8, y + 40, w - 16, 'THE VSE-88 IS STARTING', 'g5', 'small'); return; }
  const nf = vid.wipeFamilies(), fams = Array.from({ length: nf }, (_, f) => vid.familyName(f));
  K.pick('vid.wipeFam', x + 8, y + 24, Math.min(170, w - 16), 18, bind('vid.wipeFam', {}, { label: null, opts: fams }));
  K.elide('vid.wfor', x + 186, y + 33, w - 194, cue ? 'CUE ' + (k + 1) + ' · ' + vid.wipeName(cue.wipe | 0) : 'ADD A CUE TO GIVE IT A WIPE', cue ? 'ink' : 'g5', 'small');
  // the cue's edge: SOFT, BORDER and its colour, REVERSE
  const ey = y + 48, ec = K.cols(x + 8, w - 16, ['1fr', '1fr', '1fr', 22], 4);
  if (cue) {
    K.field('vid.cueSoft', ec[0][0], ey, ec[0][1], 18, bind('vid.cueSoft', { k }, { label: 'SOFT', lw: 34 }));
    K.field('vid.cueBorder', ec[1][0], ey, ec[1][1], 18, bind('vid.cueBorder', { k }, { label: 'EDGE', lw: 34 }));
    K.pick('vid.cueBcol', ec[2][0], ey, ec[2][1], 18, bind('vid.cueBcol', { k }, { label: null, opts: vid.BCOLS }));
    K.button('vid.cueRev', ec[3][0], ey, ec[3][1], 18, { cmd: 'vid.cueRev', args: { k }, icon: 'flip' });
  } else K.elide('vid.wedge', x + 8, ey + 9, w - 16, 'SOFT, EDGE AND REVERSE BELONG TO A CUE. ADD ONE ON CUES', 'g5', 'small');
  const list = vid.familyOf(K.clamp(ui.fam | 0, 0, nf - 1)), cols = Math.max(2, Math.floor((w - 12) / 76)), tw = Math.floor((w - 16) / cols), th = Math.round(tw * 40 / 64) + 14;
  const rows = Math.max(1, Math.floor((h - 100) / th)), per = cols * rows, pages = Math.max(1, Math.ceil(list.length / per));
  if (ui.page < 0) ui.page = cue ? Math.max(0, Math.floor(list.indexOf(cue.wipe | 0) / per)) : 0; // (opened from a cue: its page)
  const pg = K.clamp(ui.page | 0, 0, pages - 1), now = K.now();
  list.slice(pg * per, pg * per + per).forEach((id, j) => {
    const tx = x + 8 + (j % cols) * tw, ty = y + 72 + Math.floor(j / cols) * th, iw = tw - 6, ih = th - 16, on = cue && (cue.wipe | 0) === id;
    G.fill(tx, ty, tw - 2, th - 2, on ? 'g14' : 'g11');
    const ic = on ? vid.iconRunning(id, now, cue) : vid.icon(id);
    if (ic) G.image(ic, tx + 2, ty + 2, iw, ih); else G.fill(tx + 2, ty + 2, iw, ih, 'black');
    if (on) G.frame(tx, ty, tw - 2, th - 2, 'amber', 2);
    K.elide('vid.wn' + j, tx + 2, ty + ih + 9, iw, vid.wipeName(id), on ? 'ink' : 'g6', 'small');
    K.region(tx, ty, tw - 2, th - 2, { id: 'vid.wipe' + j, cmd: 'vid.cueWipe', args: { k, value: id }, click: () => C.exec('vid.cueWipe', { k, value: id }), tip: C.tipOf('vid.cueWipe', { k, value: id }) });
  });
  if (pages > 1) K.seg('vid.wipePage', x + 8, y + h - 24, Math.min(w - 16, pages * 34), 18, Object.assign(bind('vid.wipePage', {}), { opts: Array.from({ length: pages }, (_, p) => String(p + 1)) }));
  else K.elide('vid.wcount', x + 8, y + h - 15, w - 16, list.length + ' WIPES · ' + vid.WIPE_COUNT + ' IN ALL', 'g5', 'small');
}

// CABLE (43.12): on and off, the operator's line, what is on and the log
function cable(x, y, w, h) {
  panel(x, y, w, h, 'CABLE CHANNEL');
  const st = V.channel.st(), cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 10);
  K.button('vid.cable', x + 8, y + 26, cs[0][1], 18, { cmd: 'vid.cable', label: st.on ? 'SIGN OFF' : 'SIGN ON', icon: 'power', col: 'amber', ink: 'black' });
  K.textField('vid.cableScroll', x + 8, y + 50, w - 16, 18, Object.assign(bind('vid.cableScroll', {}), { label: 'LINE', lw: 40, set: v => C.exec('vid.cableScroll', { value: v }), allowEmpty: true, max: 60, placeholder: 'a line of your own…' }));
  K.elide('vid.cableNow', x + 8, y + 84, w - 16, st.on ? (st.making ? 'MAKING THE NEXT…' : 'ON AIR: ' + (st.log[st.log.length - 1] || '')) : 'OFF THE AIR', st.on ? 'amber' : 'g5', 'small');
  const lines = Math.max(0, Math.floor((h - 108) / 14));
  st.log.slice(-lines).reverse().forEach((l, k) => K.elide('vid.cableLog' + k, x + 8, y + 104 + k * 14, w - 16, l, 'g5', 'small'));
}

function budget(x, y, w, h) {
  if (h < 40) return;
  G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8');
  K.seg('vid.fps', x + 6, y + 6, 150, 20, Object.assign(bind('vid.fps', {}), { opts: ['30 FPS', '25 FPS'] }));
  const m = vid.meter(), bx = x + 166, bw = w - 172;
  G.fill(bx, y + 6, bw, 20, 'well'); G.frame(bx, y + 6, bw, 20, 'wellLine2');
  if (m) {
    const f = m.next / m.budget, n = Math.max(1, Math.ceil(f)), col = n === 1 ? 'play' : n === 2 ? 'amber' : 'rec';
    G.fill(bx + 1, y + 7, Math.round((bw - 2) * Math.min(1, f / 4)), 18, col);
    for (let k = 1; k < 4; ++k) G.fill(bx + Math.round(bw * k / 4), y + 6, 1, 20, 'wellLine2');
    K.label('vid.load', bx + 6, y + 16, bw - 12, 'BUDGET ' + Math.round(f * 100) + '% · ' + (Math.round(m.rate * 10) / 10) + ' FPS', 'white', 'small');
    K.elide('vid.info', x + 8, y + 38, w - 112, 'FRAME ' + m.frame + ' · ' + m.drawn + ' DRAWN · VIDEO RAM ' + Math.round(m.vram / 1024) + ' OF ' + (M.MEMORY.vse.size >> 10) + ' KB · ' + vid.notesSent + ' NOTES', 'g5', 'small');
  }
  const miss = vid.cartMissing(M.song);
  K.button('vid.cart', x + w - 100, y + 30, 94, 16, { cmd: 'vid.cart', label: vid.cartIn() ? 'CART 1 IN' : 'CART 1 OUT', icon: 'save', col: miss.length ? 'rec' : undefined, font: 'small' });
  K.region(bx, y + 6, bw, 20, { id: 'vid.meter', cmd: 'vid.fps', tip: 'What a frame costs. Over budget, the frame rate falls' });
}

// LO-RES (13.7): VID stands as a card of MORE, the picture alone; its controls are HI-RES's until LO-RES's turn
if (LO && LO.add) LO.add({ key: 'vid', name: 'VID', icon: 'pVid', tab: 'more', hi: 'vid', covers: [], tip: 'The VSE-88\'s picture', draw(r, p) {
  const b = LO.header(r, p);
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  vid.pump(K.now());
  const sc = Math.max(1, Math.min(Math.floor(b.w / vid.W), Math.floor((b.h - 14) / vid.H))), fw = Math.min(b.w, b.h - 14 > 0 ? (b.h - 14) * vid.W / vid.H : b.w);
  const w = sc * vid.W <= b.w && sc * vid.H <= b.h - 14 ? sc * vid.W : fw, h = w * vid.H / vid.W, x = b.x + (b.w - w) / 2, y = b.y;
  G.fill(x, y, w, h, 'black'); const cv = vid.canvas(); if (cv) G.image(cv, x, y, w, h);
  K.elide('lo.vid.say', b.x + 2, y + h + 7, b.w - 4, 'ITS CONTROLS ARE ON HI-RES', 'g5', 'small');
} });
})();
