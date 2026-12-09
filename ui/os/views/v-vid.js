// STELLATE 88 page: VID, the VSE-88 (docs/STELLATE88.md 43.6, 43.8, 43.15). The picture at twice its size; under it
// FULL SCREEN (F; Escape leaves) and the chip's load (read only: what the next frame costs against a frame's cycles).
// Down the right one of seven views, picked in the header: CHANNELS (the four strips: the source, the blend, MUTE and
// SOLO, the fader, the track whose notes play it; under them the card of the channel picked), SETUP (the frame rate,
// the screen, PULSE, SMEAR, STUTTER, SCANLINES, the cartridge slot, the karaoke lines), CLIPS (the eight slots of clip
// memory), CUES (the video lane: channels cut and wiped in and out on the bar), WIPES (the wipe sheet, with TRY),
// BLOCKS (the boxes the channel plays in a loop: ui/os/channel.js) and SOURCE (the picked channel's source as a page
// of its own: its settings, presets, RANDOM). The chip is ui/os/vid.js's. No knobs: bars and numbers, as MIX.
(function () {
'use strict';
const Host = window.S88Host;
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
  run: (c, a) => vid.ops(c.s, a.ch | 0, key, Host.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
/** @type {(...a: any[]) => CommandSpec} */
const flip = (id, key, label, icon, tip) => ({ id, args: { ch: 'int' }, label, icon, tip: (c, a) => tip + nth(a), on: (c, a) => !!vid.get((c || C.ctx()).s, a.ch | 0, key), gen: chGen,
  run: (c, a) => vid.ops(c.s, a.ch | 0, key, vid.get(c.s, a.ch | 0, key) ? 0 : 1) });
/** @type {(...a: any[]) => CommandSpec} */
const choice = (id, key, label, list, tip) => ({ id, args: { ch: 'int', value: 'int' }, label, noIcon: 'a choice', tip: (c, a) => tip + nth(a), get: (c, a) => Math.max(0, list.indexOf(vid.get(c.s, a.ch | 0, key))),
  gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, list.length) }), run: (c, a) => vid.ops(c.s, a.ch | 0, key, list[Host.clamp(a.value | 0, 0, list.length - 1)]) });
// the master's numbers
/** @type {(...a: any[]) => CommandSpec} */
const mnum = (id, key, label, min, max, tip, fmt) => ({ id, args: { value: 'num' }, label, noIcon: 'a number', tip, fmt, get: c => vid.master(c.s)[key],
  gen: (c, r) => ({ value: min + rnd(r, max - min + 1) }), run: (c, a) => vid.masterOps(c.s, key, Host.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
// a cue's values (a.k: which cue)
const cueGen = f => (c, r) => { const n = vid.cues(c.s).length; return n ? Object.assign({ k: rnd(r, n) }, f(c, r)) : null; };
/** @type {(...a: any[]) => CommandSpec} */
const cueNum = (id, key, label, min, max, tip) => ({ id, args: { k: 'int', value: 'num' }, label, noIcon: 'a number', tip, get: (c, a) => { const v = (vid.cues(c.s)[a.k | 0] || {})[key]; return v == null ? min : v; },
  gen: cueGen((c, r) => ({ value: min + rnd(r, max - min + 1) })), run: (c, a) => vid.cueSetOps(c.s, a.k | 0, key, Host.clamp(Math.round(+a.value || 0), min, max)), range: { min, max } });
/** @type {(...a: any[]) => CommandSpec} */
const cueChoice = (id, key, label, list, tip, map) => ({ id, args: { k: 'int', value: 'int' }, label, noIcon: 'a choice', tip, get: (c, a) => { const v = (vid.cues(c.s)[a.k | 0] || {})[key]; return map ? v | 0 : Math.max(0, list.indexOf(v)); },
  gen: cueGen((c, r) => ({ value: rnd(r, list.length) })), run: (c, a) => vid.cueSetOps(c.s, a.k | 0, key, map ? Host.clamp(a.value | 0, 0, list.length - 1) : list[Host.clamp(a.value | 0, 0, list.length - 1)]) });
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
  mnum('vid.trails', 'trails', 'SMEAR', 0, 255, 'How much of the last picture stays, fading: movement smears', v => v ? Math.round(v * 100 / 255) + '%' : 'OFF'),
  mnum('vid.echo', 'echo', 'STUTTER', 0, 60, 'A picture held every so many frames and mixed back: it stutters', v => v ? v + 'F' : 'OFF'),
  mnum('vid.echoMix', 'echoMix', 'STUTTER MIX', 0, 255, 'How much of the held picture comes back', v => Math.round(v * 100 / 255) + '%'),
  mnum('vid.depth', 'depth', 'PULSE DEPTH', 0, 64, 'How far PULSE lifts the picture. At most a quarter: never a flash', v => Math.round(v * 100 / 256) + '%'),
  mnum('vid.scan', 'scan', 'SCANLINES', 0, 255, 'The odd lines darkened, as a tube shows them', v => v ? Math.round(v * 100 / 255) + '%' : 'OFF'),
  cueNum('vid.cueBar', 'bar', 'BAR', 0, 999, 'The bar the cue starts on'),
  cueNum('vid.cueBeats', 'beats', 'BEATS', 1, 64, 'How many beats a wipe takes'),
  cueNum('vid.cueSoft', 'soft', 'SOFT', 0, 64, 'How soft the wipe\'s edge is. 0 is a hard line'),
  cueNum('vid.cueBorder', 'border', 'BORDER', 0, 32, 'A band of colour along the wipe\'s edge. 0 is none'),
];
const R = {}; for (const n of NUMS) R[n.id] = Object.assign({}, n.range, n.fmt ? { fmt: n.fmt } : {});
const SLOTS = /** @type {any[]} */ ([0, 1, 2, 3, 4, 5, 6, 7]);
// a slot's clip's words (in the song), a library film's (on this machine)
const clipText = (id, key, label, tip) => ({ id, args: { slot: 'int', value: 'str' }, label, noIcon: 'text', tip, get: (c, a) => (vid.clips(c.s)[a.slot | 0] || {})[key] || '',
  when: (c, a) => !!vid.clips(c.s)[a.slot | 0], gen: (c, r) => { const f = SLOTS.filter(k => vid.clips(c.s)[k]); return f.length ? { slot: f[rnd(r, f.length)], value: ['A CAT', 'SAN FRANCISCO, 1955', ''][rnd(r, 3)] } : null; },
  run: (c, a) => vid.clipMetaOps(c.s, a.slot | 0, key, a.value) });
const libText = (id, key, label, tip) => ({ id, args: { k: 'int', value: 'str' }, label, noIcon: 'text', tip, get: (c, a) => String((vid.library()[a.k | 0] || {})[key] || ''),
  when: (c, a) => !!vid.library()[a.k | 0], gen: (c, r) => { const n = vid.library().length; return n ? { k: rnd(r, n), value: ['GOOD FOR THE INTRO', ''][rnd(r, 2)] } : null; },
  run: (c, a) => { const f = vid.library()[a.k | 0]; if (f) vid.libEdit(f.id, key, a.value); } });
const slotName = (s, k) => { const c = vid.clips(s)[k]; return (k + 1) + ' ' + (c ? c.name : 'EMPTY'); };
// a channel's command used on its strip shows that channel's card below (Paul: only channel one's could be changed)
const selects = ds => ds.map(d => d.args && d.args.ch && d.run && d.id !== 'vid.sel' ? Object.assign({}, d, { run: (c, a) => { vid.ui().sel = Host.clamp(a.ch | 0, 0, 3); return d.run(c, a); } }) : d);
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
    run: (c, a) => { const on = !vid.get(c.s, a.ch | 0, 'env.on'); if (on && vid.fromOf(c.s, a.ch | 0) < 0) Host.say('ENVELOPE: dark until a track plays it. Pick one with NOTES'); return vid.ops(c.s, a.ch | 0, 'env.on', on ? 1 : 0); } }),
  flip('vid.level', 'level', 'LEVEL', 'meter', 'The track\'s loudness sets how much of the channel shows'),
  flip('vid.ping', 'ping', 'PING-PONG', 'loop', 'The clip\'s loop runs back and forth'),
  { id: 'vid.text', args: { ch: 'int', value: 'str' }, label: 'WORDS', noIcon: 'text', tip: (c, a) => 'What WORDS says. / starts line 2. Empty: what its track sings' + nth(a), get: (c, a) => vid.get(c.s, a.ch | 0, 'text'),
    gen: (c, r) => ({ ch: rnd(r, 4), value: ['STELLATE/88', 'The River', 'VSE-88', 'Hello', ''][rnd(r, 5)] }), run: (c, a) => vid.ops(c.s, a.ch | 0, 'text', String(a.value || '').slice(0, 49)) },
  { id: 'vid.clip', args: { ch: 'int', value: 'int' }, label: 'CLIP', noIcon: 'a choice', tip: (c, a) => 'The clip slot a CLIP source plays' + nth(a), get: (c, a) => vid.get(c.s, a.ch | 0, 'clip'),
    gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, 8) }), run: (c, a) => vid.ops(c.s, a.ch | 0, 'clip', Host.clamp(a.value | 0, 0, 7)) },
  { id: 'vid.from', args: { ch: 'int', value: 'int' }, label: 'NOTES FROM', noIcon: 'a choice', tip: (c, a) => 'The track whose notes play the channel' + nth(a),
    get: (c, a) => vid.fromOf(c.s, a.ch | 0) + 1, gen: (c, r) => ({ ch: rnd(r, 4), value: rnd(r, c.s.tracks.length + 1) }), run: (c, a) => vid.fromOps(c.s, a.ch | 0, (a.value | 0) - 1) },
  { id: 'vid.fps', args: { value: 'int' }, label: 'FRAME RATE', noIcon: 'a choice', tip: 'The chip\'s frame rate. 25 in Europe, with more cycles a frame',
    get: c => vid.of(c.s).fps === 25 ? 1 : 0, gen: (c, r) => ({ value: rnd(r, 2) }), run: (c, a) => vid.fpsOps(c.s, vid.FPS[(a.value | 0) ? 1 : 0]) },
  { id: 'vid.wide', args: { value: 'int' }, label: 'PICTURE SIZE', noIcon: 'a choice', tip: '320 by 200, or WIDE 384 by 216. WIDE takes STUTTER\'s memory',
    get: c => vid.of(c.s).wide ? 1 : 0, gen: (c, r) => ({ value: rnd(r, 2) }), run: (c, a) => vid.setOps(c.s, ['wide'], (a.value | 0) ? 1 : 0) },
  { id: 'vid.sel', args: { ch: 'int' }, label: 'A CHANNEL', noIcon: 'its strip', tip: (c, a) => 'Show the channel\'s card' + nth(a), on: (c, a) => vid.ui().sel === (a.ch | 0), gen: chGen, run: (c, a) => { vid.ui().sel = Host.clamp(a.ch | 0, 0, 3); } },
  { id: 'vid.view', args: { value: 'int' }, label: 'VID VIEW', noIcon: 'a choice', tip: (c, a) => a.value != null ? 'Show ' + vid.VIEWS[Host.clamp(a.value | 0, 0, NV - 1)] : 'What the right side shows',
    get: () => vid.ui().view | 0, gen: (c, r) => ({ value: rnd(r, NV) }), run: (c, a) => { vid.ui().view = Host.clamp(a.value | 0, 0, NV - 1); } },
  // TYPE CARTRIDGE 1 (43.13): in or out of the card's slot (the machine's, not the song's)
  { id: 'vid.cart', args: {}, label: 'TYPE CARTRIDGE', icon: 'save', tip: 'Eight more faces for WORDS. Out, they are drawn as SANS',
    on: () => vid.cartIn(), gen: () => ({}), run: () => { vid.setCart(!vid.cartIn()); window.S88Host.say(vid.CART.name + (vid.cartIn() ? ' in' : ' out')); } },
  // the wipe sheet: its family, its page, the cue it picks for
  { id: 'vid.wipeFam', args: { value: 'int' }, label: 'WIPE FAMILY', noIcon: 'a choice', tip: 'Which family of wipes the sheet shows', get: () => vid.ui().fam | 0,
    gen: (c, r) => ({ value: rnd(r, vid.wipeFamilies()) }), run: (c, a) => { const u = vid.ui(); u.fam = Host.clamp(a.value | 0, 0, vid.wipeFamilies() - 1); u.page = 0; } },
  { id: 'vid.wipePage', args: { value: 'int' }, label: 'WIPE PAGE', noIcon: 'a choice', tip: 'A page of the family\'s wipes', get: () => vid.ui().page | 0,
    gen: (c, r) => ({ value: rnd(r, 4) }), run: (c, a) => { vid.ui().page = Host.clamp(a.value | 0, 0, 99); } },
  { id: 'vid.wipeSheet', args: { k: 'int' }, label: 'PICK A WIPE', noIcon: 'its name', tip: (c, a) => 'Pick cue ' + ((a.k | 0) + 1) + '\'s wipe from the sheet', gen: cueGen(() => ({})),
    run: (c, a) => { const u = vid.ui(), q = vid.cues(c.s)[a.k | 0]; u.cue = a.k | 0; u.view = 4; if (q) { u.fam = vid.wipeFamily(q.wipe | 0); u.page = -1; } } },
  // the master
  // PULSE (it was STROBE, a white flash: Paul found it dangerous): a soft swell, at most 3 a second
  { id: 'vid.pulse', args: { value: 'int' }, label: 'PULSE', noIcon: 'a choice', tip: 'A soft swell of light on the beat. Never a flash, at most 3 a second', get: c => vid.master(c.s).pulse | 0,
    gen: (c, r) => ({ value: rnd(r, vid.PULSES.length) }), run: (c, a) => { const ops = vid.masterOps(c.s, 'pulse', Host.clamp(a.value | 0, 0, vid.PULSES.length - 1)); return (vid.of(c.s).master || {}).strobe != null ? vid.then(c.s, ops, t => { const m = Object.assign({}, vid.master(t)); return vid.setOps(t, ['master'], m); }) : ops; } },
  { id: 'vid.screen', args: { value: 'int' }, label: 'SCREEN', noIcon: 'a choice', tip: 'How the picture is drawn. Square pixels, smoothed, or with a TV\'s lines', get: c => Math.max(0, vid.SCREENS.indexOf(vid.master(c.s).screen)),
    gen: (c, r) => ({ value: rnd(r, vid.SCREENS.length) }), run: (c, a) => vid.masterOps(c.s, 'screen', vid.SCREENS[Host.clamp(a.value | 0, 0, vid.SCREENS.length - 1)]) },
  // FULL SCREEN: the picture alone, as big as it goes in whole pixels; the transport still on its keys
  { id: 'vid.full', args: {}, label: 'FULL SCREEN', icon: 'full', keys: ['f'], shadows: ['keys.note'], tip: 'The picture alone, filling the screen. Escape leaves', on: () => !!vid.ui().full, gen: () => null, // (the walk leaves it: the screen it leaves is the picture alone)
    run: () => { const u = vid.ui(); u.full = u.full ? 0 : 1; u.fullAt = K.now(); } },
  { id: 'vid.fullOff', args: {}, label: 'LEAVE FULL SCREEN', icon: 'left', keys: ['esc'], tip: 'Back to the VID page', when: () => !!vid.ui().full, gen: () => ({}), run: () => { vid.ui().full = 0; } },
  // the source's page: its own settings, its presets, RANDOM
  { id: 'vid.knob', args: { ch: 'int', j: 'int', value: 'num' }, label: 'SOURCE SETTING', noIcon: 'a number', tip: (c, a) => { const d = (vid.KNOBS[vid.get(c.s, a.ch | 0, 'gen')] || [])[a.j | 0]; return (d ? d.tip : 'A setting of the source') + nth(a); },
    when: (c, a) => !!(vid.KNOBS[vid.get(c.s, a.ch | 0, 'gen')] || [])[a.j | 0], get: (c, a) => vid.knobs(c.s, a.ch | 0)[a.j | 0],
    gen: (c, r) => { const i = rnd(r, 4), l = vid.KNOBS[vid.get(c.s, i, 'gen')] || []; return l.length ? { ch: i, j: rnd(r, l.length), value: rnd(r, 9) } : null; },
    run: (c, a) => { const d = (vid.KNOBS[vid.get(c.s, a.ch | 0, 'gen')] || [])[a.j | 0]; if (!d) return []; return vid.knobOps(c.s, a.ch | 0, a.j | 0, Host.clamp(Math.round(+a.value || 0), 0, d.opts ? d.opts.length - 1 : d.max)); } },
  { id: 'vid.preset', args: { ch: 'int', k: 'int' }, label: 'SOURCE PRESET', noIcon: 'its name', tip: (c, a) => { const p = (vid.PRESETS[vid.get(c.s, a.ch | 0, 'gen')] || [])[a.k | 0]; return (p ? 'The source set as ' + p[0] : 'A preset of the source') + nth(a); },
    when: (c, a) => !!(vid.PRESETS[vid.get(c.s, a.ch | 0, 'gen')] || [])[a.k | 0], gen: (c, r) => ({ ch: rnd(r, 4), k: rnd(r, 4) }), run: (c, a) => vid.presetOps(c.s, a.ch | 0, a.k | 0) },
  { id: 'vid.random', args: { ch: 'int' }, label: 'RANDOM', icon: 'dice', tip: (c, a) => 'New settings and seed, within taste' + nth(a), gen: chGen,
    run: (c, a) => vid.randomOps(c.s, a.ch | 0, Math.random) },
  { id: 'vid.source', args: { ch: 'int' }, label: 'SOURCE PAGE', icon: 'right', tip: (c, a) => 'The source\'s own page: its settings, presets, RANDOM' + nth(a), gen: chGen,
    run: (c, a) => { const u = vid.ui(); u.sel = Host.clamp(a.ch | 0, 0, 3); u.view = 6; } },
  // WIPES: a wipe tried on the picture without a cue (the picked channel wiped in once, over a second)
  { id: 'vid.wipeTry', args: { value: 'int' }, label: 'TRY', icon: 'play', tip: (c, a) => 'Run ' + vid.wipeName(a.value | 0) + ' once on the picture', gen: (c, r) => ({ value: rnd(r, 32) }),
    run: (c, a) => { vid.tryWipe(Host.clamp(a.value | 0, 0, vid.WIPE_COUNT - 1), vid.ui().sel | 0, K.now()); } },
  { id: 'vid.kara', args: {}, label: 'KARAOKE', icon: 'rename', tip: 'The singer\'s lines over the picture, sung a syllable at a time', on: c => !!vid.kara((c || C.ctx()).s).on, gen: () => ({}),
    run: c => { const k = vid.kara(c.s), ops = vid.karaOps(c.s, 'on', k.on ? 0 : 1); if (!k.on && k.t < 0) { const t = c.s.tracks.findIndex(tr => (tr.patterns || []).some(p => (p.notes || []).some(n => n.w))); if (t >= 0) ops.push(window.S88Ops.set(['video', 'kara', 't'], t)); } return ops; } },
  { id: 'vid.karaBars', args: {}, label: 'PITCH BARS', noIcon: 'its name', tip: 'The singer\'s notes as bars by pitch, over the lines', on: c => !!vid.kara((c || C.ctx()).s).bars, gen: () => ({}),
    run: c => vid.karaOps(c.s, 'bars', vid.kara(c.s).bars ? 0 : 1) },
  { id: 'vid.karaFrom', args: { value: 'int' }, label: 'SINGER', noIcon: 'a choice', tip: 'The track whose words the lines show', get: c => vid.kara(c.s).t + 1,
    gen: (c, r) => ({ value: rnd(r, c.s.tracks.length + 1) }), run: (c, a) => vid.karaOps(c.s, 't', Host.clamp((a.value | 0) - 1, -1, c.s.tracks.length - 1)) },
  // clips
  { id: 'vid.clipImport', args: { slot: 'int' }, label: 'IMPORT', icon: 'import', tip: (c, a) => 'A picture or a film into clip slot ' + ((a.slot | 0) + 1), gen: (c, r) => ({ slot: rnd(r, 8) }),
    run: (c, a) => { vid.importFile(Host.clamp(a.slot | 0, 0, 7)); } },
  { id: 'vid.clipTest', args: { slot: 'int' }, label: 'TEST CARD', icon: 'star', tip: (c, a) => 'Colour bars in clip slot ' + ((a.slot | 0) + 1) + ', a line sweeping across', gen: (c, r) => ({ slot: rnd(r, 8) }),
    run: (c, a) => vid.clipOps(c.s, Host.clamp(a.slot | 0, 0, 7), vid.testCard()) },
  { id: 'vid.clipDel', args: { slot: 'int' }, label: 'DELETE CLIP', icon: 'del', tip: (c, a) => 'Empty clip slot ' + ((a.slot | 0) + 1), when: (c, a) => !!vid.clips(c.s)[a.slot | 0], needs: c => vid.clips(c.s).some(Boolean) ? null : ['vid.clipTest', { slot: 0 }],
    gen: (c, r) => { const f = SLOTS.filter(k => vid.clips(c.s)[k]); return f.length ? { slot: f[rnd(r, f.length)] } : null; }, run: (c, a) => vid.clipOps(c.s, a.slot | 0, null) },
  { id: 'vid.clipPick', args: { slot: 'int' }, label: 'CLIP SLOT', noIcon: 'its name', tip: (c, a) => 'Clip slot ' + ((a.slot | 0) + 1) + ': its name, note and source below', on: (c, a) => (vid.ui().clip | 0) === (a.slot | 0),
    gen: (c, r) => ({ slot: rnd(r, 8) }), run: (c, a) => { vid.ui().clip = Host.clamp(a.slot | 0, 0, 7); } },
  clipText('vid.clipName', 'name', 'NAME', 'The clip\'s name, as its slot shows it'),
  clipText('vid.clipNote', 'note', 'NOTE', 'What the clip is, in your words'),
  clipText('vid.clipTitle', 'title', 'TITLE', 'The film it came from'),
  clipText('vid.clipYear', 'year', 'YEAR', 'When the film was made'),
  clipText('vid.clipCat', 'cat', 'CAT. NO.', 'Its number in the film library\'s catalogue'),
  clipText('vid.clipLicence', 'licence', 'LICENCE', 'Whose it is, and how it may be used'),
  // the library (43.16)
  { id: 'vid.libPick', args: { k: 'int' }, label: 'FILM', noIcon: 'its picture', tip: 'A film from the library: its note and where it came from below', on: (c, a) => (vid.ui().lib | 0) === (a.k | 0),
    gen: (c, r) => { const n = vid.library().length; return n ? { k: rnd(r, n) } : null; }, run: (c, a) => { vid.ui().lib = Math.max(0, a.k | 0); } },
  libText('vid.libNote', 'note', 'NOTE', 'What the film is, in your words. Kept on this machine'),
  libText('vid.libName', 'name', 'NAME', 'The film\'s name in the library. Kept on this machine'),
  libText('vid.libTitle', 'title', 'TITLE', 'The film it came from. Kept on this machine'),
  libText('vid.libYear', 'year', 'YEAR', 'When the film was made. Kept on this machine'),
  libText('vid.libCat', 'item', 'CAT. NO.', 'Its number in the film library\'s catalogue'),
  libText('vid.libLicence', 'licence', 'LICENCE', 'Whose it is, and how it may be used'),
  { id: 'vid.libSlot', args: { value: 'int' }, label: 'INTO SLOT', noIcon: 'a choice', tip: 'The clip slot the film goes into', get: () => vid.ui().clip | 0,
    gen: (c, r) => ({ value: rnd(r, 8) }), run: (c, a) => { vid.ui().clip = Host.clamp(a.value | 0, 0, 7); } },
  { id: 'vid.libLen', args: { value: 'int' }, label: 'FRAMES', noIcon: 'a choice', tip: 'How many of its 64 frames the film brings. MOST: what fits', get: () => vid.ui().libN | 0,
    gen: (c, r) => ({ value: rnd(r, 5) }), run: (c, a) => { vid.ui().libN = Host.clamp(a.value | 0, 0, 4); } },
  { id: 'vid.libPut', args: {}, label: 'PUT IN SLOT', icon: 'import', tip: c => 'The film into clip slot ' + ((vid.ui().clip | 0) + 1) + ', its note and source with it',
    when: c => !!vid.library()[vid.ui().lib | 0], gen: () => ({}), run: () => { const f = vid.library()[vid.ui().lib | 0]; if (f) vid.libPut(vid.ui().clip | 0, f); } },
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
    run: (c, a) => vid.cueSetOps(c.s, a.k | 0, 'wipe', Host.clamp(a.value | 0, 0, vid.WIPE_COUNT - 1)) },
])));
const bind = (id, args, extra) => Object.assign(C.bind(id, args), R[id] || {}, extra || {});

// ======================================================================= drawing
const CHCOL = ['t0', 't2', 't4', 't6'];
function draw(r) {
  const c = V.header(r, 'VID', 'pVid'), ui = vid.ui(), s = M.song;
  K.seg('vid.view', r.x + r.w - 476, r.y + 4, 470, 18, Object.assign(bind('vid.view', {}), { opts: vid.VIEWS, col: 'amber', ink: 'black', font: 'small' }));
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  // BLOCKS: the box picked shows on the picture while its view is up (on the air, the channel's own)
  if (V.channel && !V.channel.on()) vid.override = ui.view === 5 ? V.channel.preview(ui.box | 0) : null;
  vid.pump(K.now());
  if (V.channel && V.channel.grab) V.channel.grab();
  // ---- the picture, twice its size
  const px = c.x + 8, py = c.y + 2, pw = 640, ph = Math.round(640 * vid.H / vid.W); // (twice 320 x 200; WIDE in the same width)
  G.fill(px - 2, py - 2, pw + 4, ph + 4, 'black');
  picture(px, py, pw, ph);
  K.region(px, py, pw, ph, { id: 'vid.pic', cmd: 'vid.sel', args: { ch: ui.sel }, tip: 'The picture, 320 by 200, its four channels mixed' });
  under(px, py + ph + 6, pw, c.y + c.h - (py + ph + 6) - 4);
  // ---- the view, down the right
  const sx = px + pw + 12, sw = c.x + c.w - 6 - sx, top = c.y + 2, h = c.y + c.h - 4 - top;
  if (ui.view === 1) setup(sx, top, sw, h, s);
  else if (ui.view === 2) clips(sx, top, sw, h, s);
  else if (ui.view === 3) cues(sx, top, sw, h, s);
  else if (ui.view === 4) wipes(sx, top, sw, h, s);
  else if (ui.view === 5) blocks(sx, top, sw, h);
  else if (ui.view === 6) source(sx, top, sw, h, s);
  else if (ui.view === 7) library(sx, top, sw, h, s);
  else {
    const sh = 70;
    CH.forEach(i => strip(i, sx, top + i * (sh + 4), sw, sh, s, ui.sel === i));
    card(ui.sel, sx, top + 4 * (sh + 4) + 2, sw, h - (4 * (sh + 4) + 2), s);
  }
}
// the chip's picture into a rectangle, as SETUP's SCREEN says: SHARP, SOFT, or TV (soft, with its lines)
function picture(x, y, w, h) {
  const cv = vid.canvas();
  if (!cv) {
    if (vid.ready()) G.fill(x, y, w, h, 'black');
    else { G.fill(x, y, w, h, 'g2'); K.label('vid.none', x + 12, y + h / 2, w - 24, vid.state === 'NONE' ? 'THE VSE-88 IS NOT HERE: ' + vid.why.toUpperCase() : 'THE VSE-88 IS STARTING', 'white', 'ui', 'center'); }
    return;
  }
  const look = vid.master(M.song).screen;
  if (look === 'SHARP') { G.image(cv, x, y, w, h); return; }
  G.imageSoft(cv, x, y, w, h);
  if (look === 'TV') { const step = h / vid.H, lh = Math.max(1, Math.floor(step / 2)); G.alpha(0.28); for (let k = 0; k < vid.H; ++k) G.fill(x, Math.round(y + k * step + step - lh), w, lh, 'black'); G.alpha(1); }
}
// FULL SCREEN: the picture alone, as big as it goes in whole pixels (SOFT and TV: as big as it goes), on black; a click
// or Escape leaves. Drawn instead of the screen while it is on (main.js asks first)
vid.drawFull = () => {
  const ui = vid.ui(); if (ui.full && (U.page !== 'vid' || (U.lo && U.lo.on))) ui.full = 0; // (leaving VID, or in LO-RES, leaves it)
  if (!ui.full) return false;
  G.begin(); const W = G.W || 1024, H = G.H || 640;
  G.fill(0, 0, W, H, 'black');
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  if (V.channel && !V.channel.on()) vid.override = ui.view === 5 ? V.channel.preview(ui.box | 0) : null;
  vid.pump(K.now());
  const sharp = vid.master(M.song).screen === 'SHARP', k = Math.min(W / vid.W, H / vid.H), sc = sharp ? Math.max(1, Math.floor(k)) : k;
  const w = vid.W * sc, h = vid.H * sc;
  picture(Math.round((W - w) / 2), Math.round((H - h) / 2), w, h);
  K.region(0, 0, W, H, { id: 'vid.fullPic', cmd: 'vid.full', tip: 'Click or press Escape to leave' });
  if (K.now() - (ui.fullAt || 0) < 2500) K.label('vid.fullSay', 8, H - 10, 300, 'F OR ESCAPE LEAVES', 'g8', 'small');
  return true;
};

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
  K.label('vid.card', x + 8, y + 11, w - 120, 'CHANNEL ' + (i + 1) + ' · ' + gen, 'ink', 'title');
  K.button('vid.source' + i, x + w - 104, y + 3, 98, 18, { cmd: 'vid.source', args: { ch: i }, label: 'ITS PAGE', icon: 'right' });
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
  extras(i, x + 8, row(6), w - 16, s, gen);
}
// what the source needs on its card and its page: WORDS its text, CLIP its slot and loop
function extras(i, x, y, w, s, gen) {
  if (gen === 'WORDS') {
    const q = K.cols(x, w, ['1fr', 62, 84], 4);
    K.textField('vid.text' + i, q[0][0], y, q[0][1], 18, Object.assign(bind('vid.text', { ch: i }), { set: v => C.exec('vid.text', { ch: i, value: v }), allowEmpty: true, max: 49, placeholder: 'what it says…' }));
    K.pick('vid.font' + i, q[1][0], y, q[1][1], 18, bind('vid.font', { ch: i }, { label: null, opts: vid.FONTS }));
    K.pick('vid.look' + i, q[2][0], y, q[2][1], 18, bind('vid.look', { ch: i }, { label: null, opts: vid.LOOKS }));
  } else if (gen === 'CLIP') {
    const q = K.cols(x, w, ['1fr', 64, 64, 22], 4);
    K.pick('vid.clip' + i, q[0][0], y, q[0][1], 18, bind('vid.clip', { ch: i }, { label: null, opts: SLOTS.map(k => slotName(s, k)) }));
    K.field('vid.loopA' + i, q[1][0], y, q[1][1], 18, bind('vid.loopA', { ch: i }, { label: null }));
    K.field('vid.loopB' + i, q[2][0], y, q[2][1], 18, bind('vid.loopB', { ch: i }, { label: null }));
    K.button('vid.ping' + i, q[3][0], y, q[3][1], 18, { cmd: 'vid.ping', args: { ch: i }, icon: 'loop' });
  } else K.elide('vid.hint' + i, x, y + 9, w, vid.KNOBS[gen] ? 'MORE ON ITS PAGE: ' + vid.KNOBS[gen].map(d => d.label).join(', ') : 'ITS SEED SETS ITS LOOK, A NOTE ITS COLOUR AND SCALE', 'g5', 'small');
}

function panel(x, y, w, h, title) { G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8'); K.label('vid.t.' + title, x + 8, y + 11, w - 16, title, 'ink', 'title'); }

// SOURCE: the picked channel's source as a small app: which channel, what source; its presets and RANDOM; its own
// settings; the generator's common ones; its envelope drawn; what it follows, in words
function source(x, y, w, h, s) {
  const i = vid.ui().sel | 0, gen = vid.get(s, i, 'gen'), list = vid.KNOBS[gen] || [], pre = vid.PRESETS[gen] || [];
  panel(x, y, w, h, gen);
  K.seg('vid.srcCh', x + w - 106, y + 3, 100, 18, { items: CH.map(k => ({ cmd: 'vid.sel', args: { ch: k }, label: String(k + 1) })), col: 'amber', ink: 'black', idOf: k => 'vid.srcCh' + k });
  K.pick('vid.srcGen', x + 8, y + 26, w - 16, 18, bind('vid.gen', { ch: i }, { label: 'SOURCE', lw: 58, opts: vid.GENS }));
  let ry = y + 50;
  if (pre.length) {
    const pc = K.cols(x + 8, w - 16, pre.map(() => '1fr').concat([22]), 3);
    pre.forEach((p, k) => K.button('vid.preset' + k, pc[k][0], ry, pc[k][1], 18, { cmd: 'vid.preset', args: { ch: i, k }, label: p[0], font: 'small' }));
    K.button('vid.random', pc[pre.length][0], ry, pc[pre.length][1], 18, { cmd: 'vid.random', args: { ch: i }, icon: 'dice' });
    ry += 24;
  } else { K.button('vid.random', x + 8, ry, 110, 18, { cmd: 'vid.random', args: { ch: i }, label: 'NEW SEED', icon: 'dice' }); ry += 24; }
  if (gen === 'WORDS' || gen === 'CLIP') { extras(i, x + 8, ry, w - 16, s, gen); ry += 22; }
  list.forEach((d, j) => {
    const o = { min: 0, max: d.opts ? d.opts.length - 1 : d.max, label: d.label };
    if (d.opts) K.pick('vid.knobP' + j, x + 8, ry, w - 16, 18, bind('vid.knob', { ch: i, j }, { label: d.label, lw: 96, opts: d.opts }));
    else K.bar('vid.knob' + j, x + 8, ry, w - 16, 18, Object.assign(bind('vid.knob', { ch: i, j }, o), { fmt: d.fmt || (v => String(v)), set: K.onChange(bind('vid.knob', { ch: i, j }, o)), col: CHCOL[i] }));
    ry += 22;
  });

  ry += 4;
  const cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 10), f = (id, col, o) => K.field(id + 's', cs[col][0], ry, cs[col][1], 18, bind(id, { ch: i }, o));
  f('vid.seed', 0, { label: 'SEED', lw: 46 }); f('vid.speed', 1, { label: 'SPEED', lw: 46 }); ry += 22;
  f('vid.x', 0, { label: 'X', lw: 46 }); f('vid.y', 1, { label: 'Y', lw: 46 }); ry += 22;
  f('vid.zoom', 0, { label: 'ZOOM', lw: 46, step: 8 });
  K.button('vid.envs', cs[1][0], ry, cs[1][1], 18, { cmd: 'vid.env', args: { ch: i }, label: 'ENVELOPE', icon: 'smooth' }); ry += 24;
  // the envelope as a curve: attack up, decay to the sustain, held, released (a drag on it: its four fields)
  const env = Object.assign({ on: 0, a: 2, d: 6, s: 200, r: 12 }, vid.chan(s, i).env), eh = Math.max(24, Math.min(48, y + h - ry - 54));
  G.fill(x + 8, ry, w - 16, eh, 'well'); G.frame(x + 8, ry, w - 16, eh, 'wellLine2');
  { const tot = env.a + env.d + 30 + env.r || 1, sx = (w - 20) / tot, bx = x + 10, by = ry + eh - 3, top = ry + 3, lv = v => by - (by - top) * v / 255;
    const pts = [[bx, by], [bx + env.a * sx, lv(255)], [bx + (env.a + env.d) * sx, lv(env.s)], [bx + (env.a + env.d + 30) * sx, lv(env.s)], [bx + tot * sx, by]];
    for (let k = 1; k < pts.length; ++k) G.line(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], env.on ? CHCOL[i] : 'g6');
    K.region(x + 8, ry, w - 16, eh, { id: 'vid.envCurve', cmd: 'vid.env', args: { ch: i }, tip: env.on ? 'Its envelope. Drag its three handles, or set the fields below' : 'The envelope is off: the channel shows all the time' });
    // (43.16) its handles, dragged: the peak (ATTACK), the knee (DECAY across, SUSTAIN up), the end (RELEASE). The
    // frames a pixel is set when the drag starts, so the curve does not run away under the pointer as it rescales
    if (env.on) [['vid.envA', pts[1], 'ATTACK: drag it sideways'], ['vid.envK', pts[2], 'DECAY sideways, SUSTAIN up and down'], ['vid.envR', pts[4], 'RELEASE: drag it sideways']].forEach(([id, p, tip]) => {
      const hot = K.isDrag(id) || K.isHover(id);
      G.fill(p[0] - 3, p[1] - 3, 7, 7, hot ? 'amber' : CHCOL[i]); G.frame(p[0] - 3, p[1] - 3, 7, 7, 'black');
      K.region(p[0] - 6, p[1] - 6, 13, 13, { id, cmd: id === 'vid.envK' ? 'vid.d' : id === 'vid.envA' ? 'vid.a' : 'vid.r', args: { ch: i }, tip, cursor: 'hand', cursorDrag: 'grabbing',
        down: () => { const d = K.drag; d.v0 = Object.assign({}, env); d.sx = sx; },
        move: (mx, my) => {
          const d = K.drag; if (!d || !d.v0) return; const fr = Math.round((mx - d.x0) / d.sx);
          if (id === 'vid.envA') C.exec('vid.a', { ch: i, value: Host.clamp(d.v0.a + fr, 0, 120) });
          else if (id === 'vid.envR') C.exec('vid.r', { ch: i, value: Host.clamp(d.v0.r + fr, 0, 120) });
          else { C.exec('vid.d', { ch: i, value: Host.clamp(d.v0.d + fr, 0, 120) }); C.exec('vid.s', { ch: i, value: Host.clamp(Math.round(d.v0.s - (my - d.y0) * 255 / Math.max(8, by - top)), 0, 255) }); }
        } });
    }); }
  ry += eh + 4;
  const g = env.on ? {} : { disabled: true }, q = K.cols(x + 8, w - 16, ['1fr', '1fr', '1fr', '1fr'], 4);
  [['vid.a', 'A'], ['vid.d', 'D'], ['vid.s', 'S'], ['vid.r', 'R']].forEach(([id, l], k) => K.field(id + 's', q[k][0], ry, q[k][1], 18, bind(id, { ch: i }, Object.assign({ label: l, lw: 14 }, g)))); ry += 22;
  // FOLLOW, in plain words: the track whose notes play it, what starts it, its loudness
  const t = vid.fromOf(s, i), fl = t < 0 ? 'FOLLOWS NOTHING: IT RUNS ON ITS OWN' : 'FOLLOWS ' + s.tracks[t].name.toUpperCase() + ': ITS ' + (vid.get(s, i, 'trig') === 'SYLLABLES' ? 'NOTES AND SYLLABLES' : 'NOTES') + (vid.get(s, i, 'level') ? ', AND ITS LOUDNESS' : '');
  K.elide('vid.follow', x + 8, ry + 9, w - 16, fl, 'g5', 'small');
}

// SETUP: the chip's settings and the master's effects; the cartridge slot; the karaoke lines
function setup(x, y, w, h, s) {
  panel(x, y, w, 178, 'SETUP');
  const cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 8), m = vid.master(s);
  K.seg('vid.fps', cs[0][0], y + 26, cs[0][1], 18, Object.assign(bind('vid.fps', {}), { opts: ['30 FPS', '25 FPS'] }));
  K.seg('vid.wide', cs[1][0], y + 26, cs[1][1], 18, Object.assign(bind('vid.wide', {}), { opts: ['320x200', 'WIDE'] }));
  K.seg('vid.screen', x + 8, y + 48, w - 16, 18, Object.assign(bind('vid.screen', {}), { opts: vid.SCREENS }));
  K.pick('vid.pulse', cs[0][0], y + 72, cs[0][1], 18, bind('vid.pulse', {}, { label: 'PULSE', lw: 46, opts: vid.PULSES }));
  K.bar('vid.depth', cs[1][0], y + 72, cs[1][1], 18, Object.assign(bind('vid.depth', {}), { label: 'DEPTH', set: K.onChange(bind('vid.depth', {})), col: 'amber', disabled: !m.pulse }));
  K.bar('vid.trails', x + 8, y + 96, w - 16, 18, Object.assign(bind('vid.trails', {}), { label: 'SMEAR', set: K.onChange(bind('vid.trails', {})), col: 'amber' }));
  const wide = !!vid.of(s).wide; // (WIDE: STUTTER's buffer is the picture's)
  K.field('vid.echo', cs[0][0], y + 120, cs[0][1], 18, bind('vid.echo', {}, Object.assign({ label: 'STUTTER', lw: 62 }, wide ? { disabled: true } : {})));
  K.bar('vid.echoMix', cs[1][0], y + 120, cs[1][1], 18, Object.assign(bind('vid.echoMix', {}), { label: 'MIX', set: K.onChange(bind('vid.echoMix', {})), col: 'amber', disabled: !m.echo || wide }));
  K.bar('vid.scan', x + 8, y + 144, w - 16, 18, Object.assign(bind('vid.scan', {}), { label: 'SCANLINES', set: K.onChange(bind('vid.scan', {})), col: 'amber' }));
  // the cartridge slot: the slot drawn, the cart in it or out beside it; its faces, when in
  const cy = y + 186, ch = 104, inn = vid.cartIn(), miss = vid.cartMissing(s);
  panel(x, cy, w, ch, 'CARTRIDGE');
  const slx = x + 12, sly = cy + 26, slw = 120, slh = 70;
  G.fill(slx, sly + 30, slw, 34, 'g4'); G.frame(slx, sly + 30, slw, 34, 'g2'); G.fill(slx + 10, sly + 38, slw - 20, 8, 'black'); // the slot
  const cx0 = slx + 14, cyc = inn ? sly + 4 : sly - 6, cw = slw - 28; // the cart: down in the slot, or up out of it
  G.fill(cx0, cyc, cw, inn ? 40 : 30, miss.length ? 'rec' : 't2'); G.frame(cx0, cyc, cw, inn ? 40 : 30, 'g2');
  G.fill(cx0 + 6, cyc + 4, cw - 12, 14, 'g13'); K.label('vid.cartName', cx0 + 8, cyc + 11, cw - 16, 'TYPE 1', 'ink', 'small', 'center');
  K.region(slx, sly, slw, slh, { id: 'vid.cartSlot', cmd: 'vid.cart', tip: inn ? 'TYPE CARTRIDGE 1 is in. Click to take it out' : 'TYPE CARTRIDGE 1 is out. Click to put it in' });
  const tx = slx + slw + 12, tw = x + w - 8 - tx;
  K.button('vid.cart', tx, sly, tw, 18, { cmd: 'vid.cart', label: inn ? 'TAKE OUT' : 'PUT IN', icon: 'save', col: miss.length ? 'rec' : undefined });
  const faces = vid.FONTS.slice(vid.CART.first);
  if (inn) { K.elide('vid.cartFaces', tx, sly + 30, tw, 'ITS EIGHT FACES FOR WORDS:', 'g5', 'small'); K.elide('vid.cartF1', tx, sly + 44, tw, faces.slice(0, 4).join(' '), 'ink', 'small'); K.elide('vid.cartF2', tx, sly + 58, tw, faces.slice(4).join(' '), 'ink', 'small'); }
  else K.elide('vid.cartFaces', tx, sly + 30, tw, miss.length ? 'THIS SONG WANTS IT: ' + miss.join(', ') : 'OUT: WORDS HAS THE FOUR FACES OF ITS ROM', miss.length ? 'rec' : 'g5', 'small');
  // the karaoke lines
  const ky = cy + ch + 8;
  if (y + h - ky < 80) return;
  panel(x, ky, w, Math.min(96, y + h - ky), 'KARAOKE');
  const k = vid.kara(s);
  K.button('vid.kara', x + 8, ky + 26, 110, 18, { cmd: 'vid.kara', label: 'KARAOKE', icon: 'rename' });
  K.button('vid.karaBars', x + 8, ky + 48, 110, 18, { cmd: 'vid.karaBars', label: 'PITCH BARS' });
  K.pick('vid.karaFrom', x + 124, ky + 26, w - 132, 18, bind('vid.karaFrom', {}, { label: 'SINGER', opts: ['NONE'].concat(s.tracks.map(t => t.name)) }));
  const tt = vid.titleNow;
  K.elide('vid.kline', x + 124, ky + 57, w - 132, k.on ? (tt && tt.l1 ? tt.l1 : 'THE LINES SHOW WHILE THE SONG PLAYS') : 'OFF', 'g5', 'small');
}

function clips(x, y, w, h, s) {
  panel(x, y, w, h, 'CLIPS');
  const used = vid.clipBytes(s), sel = vid.ui().clip | 0;
  K.elide('vid.cmem', x + 8, y + 30, w - 16, 'CLIP MEMORY ' + Math.round(used / 1024) + ' OF ' + Math.round(vid.CLIP_RAM / 1024) + ' KB', 'g5', 'small');
  SLOTS.forEach(k => {
    const ry = y + 42 + k * 24, c = vid.clips(s)[k];
    G.fill(x + 8, ry, w - 16, 22, k === sel ? 'g10' : k % 2 ? 'g13' : 'g11');
    if (k === sel) G.fill(x + 8, ry, 3, 22, 'amber');
    K.region(x + 8, ry, w - 142, 22, { id: 'vid.clipPick' + k, cmd: 'vid.clipPick', args: { slot: k } });
    K.elide('vid.cl' + k, x + 14, ry + 11, w - 152, slotName(s, k) + (c ? ' · ' + c.n + (c.n === 1 ? ' FRAME' : ' FRAMES') : ''), c ? 'ink' : 'g6', 'ui');
    K.button('vid.clipImport' + k, x + w - 132, ry + 2, 62, 18, { cmd: 'vid.clipImport', args: { slot: k }, label: 'FILE', icon: 'import' });
    K.button('vid.clipTest' + k, x + w - 64, ry + 2, 22, 18, { cmd: 'vid.clipTest', args: { slot: k }, icon: 'star' });
    if (c) K.button('vid.clipDel' + k, x + w - 36, ry + 2, 22, 18, { cmd: 'vid.clipDel', args: { slot: k }, icon: 'del' });
  });
  // the picked slot: its name, its note, where it came from
  let ry = y + 42 + 8 * 24 + 8; const c = vid.clips(s)[sel];
  K.label('vid.clipAbout', x + 8, ry + 4, w - 16, 'SLOT ' + (sel + 1), 'ink', 'title'); ry += 16;
  if (!c) {
    K.elide('vid.chint', x + 8, ry + 6, w - 16, 'EMPTY. A FILE, THE TEST CARD, OR A FILM FROM THE LIBRARY', 'g5', 'small');
    K.button('vid.toLib', x + 8, ry + 16, 120, 18, { cmd: 'vid.view', args: { value: 7 }, label: 'LIBRARY', icon: 'open' });
    return;
  }
  const max = key => (vid.CLIP_FIELDS.find(q => q[0] === key) || [0, 0, 24])[2];
  ry = card4(x + 8, w - 16, ry, { slot: sel }, { name: 'vid.clipName', note: 'vid.clipNote', title: 'vid.clipTitle', year: 'vid.clipYear', cat: 'vid.clipCat', catKey: 'cat', licence: 'vid.clipLicence' }, max);
  if (c.info && !c.title) K.elide('vid.clipInfo', x + 8, ry + 6, w - 16, c.info.toUpperCase(), 'g5', 'small'); // (a clip from before the card had fields)
}

// LIBRARY: films from archive.org's Prelinger Archives, a tile each (its loop playing when picked); the picked one's
// note (yours), where it came from, and PUT IN SLOT, as many frames as the clip memory has room for
// a clip's card as fields: NAME, NOTE, TITLE, YEAR and CAT. NO. side by side, LICENCE (43.16), every one editable
const card4 = (x, w, ry, args, ids, maxOf) => {
  const row = (list) => { const q = K.cols(x, w, list.map(() => '1fr'), 6);
    list.forEach(([id, label, key], j) => { const lw = label.length > 5 ? 52 : 38; K.label(id + '.l', q[j][0], ry + 9, lw - 2, label, 'g5', 'small');
      K.textField(id, q[j][0] + lw, ry, q[j][1] - lw, 18, Object.assign(bind(id, args), { elide: true, set: v => C.exec(id, Object.assign({}, args, { value: v })), allowEmpty: key !== 'name', max: maxOf(key), placeholder: key === 'note' ? 'what it is…' : '' })); });
    ry += 22; };
  row([[ids.name, 'NAME', 'name']]); row([[ids.note, 'NOTE', 'note']]); row([[ids.title, 'TITLE', 'title']]);
  row([[ids.year, 'YEAR', 'year'], [ids.cat, 'CAT. NO.', ids.catKey]]); row([[ids.licence, 'LICENCE', 'licence']]);
  return ry;
};
function library(x, y, w, h, s) {
  panel(x, y, w, h, 'LIBRARY');
  const L0 = vid.library(), sel = Math.min(vid.ui().lib | 0, Math.max(0, L0.length - 1)), t = K.now();
  K.elide('vid.libFrom', x + 8, y + 30, w - 16, L0.length + ' FILMS: THE STELLATE 88\'S OWN, AND THE PRELINGER ARCHIVES\'', 'g5', 'small');
  if (!L0.length) { K.elide('vid.libNone', x + 8, y + 50, w - 16, 'THE LIBRARY COMES IN FROM CLIPS/INDEX.JSON', 'g6', 'small'); return; }
  // (as many to a row as fit the films above the card: 26 films go 5 or 6 to a row)
  let cols = Math.max(2, Math.floor((w - 12) / 76)), tw, th;
  for (;;) { tw = Math.floor((w - 16 - (cols - 1) * 4) / cols); th = Math.round(tw * 0.625); if (Math.ceil(L0.length / cols) * (th + 4) <= h - 230 || tw < 40) break; ++cols; }
  L0.forEach((f, k) => {
    const tx = x + 8 + (k % cols) * (tw + 4), ty = y + 40 + Math.floor(k / cols) * (th + 4), img = vid.libLoad(f), on = k === sel;
    G.fill(tx, ty, tw, th, 'black');
    if (img && img.complete && img.naturalWidth) { const fr = on ? Math.floor(t * 12 / 1000) % 64 : 0, fw = img.naturalWidth / 8, fh = img.naturalHeight / 8; G.imagePart(img, (fr % 8) * fw, Math.floor(fr / 8) * fh, fw, fh, tx, ty, tw, th); }
    else K.elide('vid.libT' + k, tx + 2, ty + th / 2, tw - 4, f.name, 'g8', 'small', 'center');
    if (on) G.frame(tx - 1, ty - 1, tw + 2, th + 2, 'amber');
    K.region(tx, ty, tw, th, { id: 'vid.libPick' + k, cmd: 'vid.libPick', args: { k }, tip: f.name + ', ' + f.year });
  });
  let ry = y + 40 + Math.ceil(L0.length / cols) * (th + 4) + 6; const f = L0[sel];

  const max = key => key === 'item' ? 24 : (vid.CLIP_FIELDS.find(q => q[0] === key) || [0, 0, 200])[2];
  ry = card4(x + 8, w - 16, ry, { k: sel }, { name: 'vid.libName', note: 'vid.libNote', title: 'vid.libTitle', year: 'vid.libYear', cat: 'vid.libCat', catKey: 'item', licence: 'vid.libLicence' }, max) + 2;
  const n = vid.libCount(s, vid.ui().clip | 0);
  K.pick('vid.libSlot', x + 8, ry, 104, 18, bind('vid.libSlot', {}, { label: null, opts: SLOTS.map(k => slotName(s, k)) }));
  K.pick('vid.libLen', x + 116, ry, 74, 18, bind('vid.libLen', {}, { label: null, opts: ['MOST'].concat(vid.LIB_FRAMES.map(k => k + ' FR')) }));
  K.button('vid.libPut', x + 194, ry, w - 202, 18, Object.assign({ cmd: 'vid.libPut', label: n ? 'PUT IN · ' + n + ' FR' : 'NO ROOM', icon: 'import' }, n ? {} : { disabled: true }));
  K.elide('vid.libMem', x + 8, ry + 30, w - 16, 'THE CLIP MEMORY HOLDS 65 FRAMES. FEWER: A CHOPPIER LOOP', 'g5', 'small');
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
// the old, blue), a page at a time; the cue's own running. A click gives the cue that wipe; with no cue, the wipe is
// picked to TRY. TRY runs the wipe once on the picture (the picked channel wiped in), no cue made.
function wipes(x, y, w, h, s) {
  panel(x, y, w, h, 'WIPES');
  const ui = vid.ui(), l = vid.cues(s), k = Host.clamp(ui.cue | 0, 0, Math.max(0, l.length - 1)), cue = l[k];
  if (!vid.ready()) { K.elide('vid.wnone', x + 8, y + 40, w - 16, 'THE VSE-88 IS STARTING', 'g5', 'small'); return; }
  const nf = vid.wipeFamilies(), fams = Array.from({ length: nf }, (_, f) => vid.familyName(f)), picked = cue ? cue.wipe | 0 : ui.tryW | 0;
  K.pick('vid.wipeFam', x + 8, y + 24, Math.min(150, w - 16), 18, bind('vid.wipeFam', {}, { label: null, opts: fams }));
  K.elide('vid.wfor', x + 166, y + 33, w - 240, cue ? 'CUE ' + (k + 1) + ' · ' + vid.wipeName(cue.wipe | 0) : vid.wipeName(picked), 'ink', 'small');
  K.button('vid.wipeTry', x + w - 70, y + 24, 62, 18, { cmd: 'vid.wipeTry', args: { value: picked }, label: 'TRY', icon: 'play' });
  // the cue's edge: SOFT, BORDER and its colour, REVERSE
  const ey = y + 48, ec = K.cols(x + 8, w - 16, ['1fr', '1fr', '1fr', 22], 4);
  if (cue) {
    K.field('vid.cueSoft', ec[0][0], ey, ec[0][1], 18, bind('vid.cueSoft', { k }, { label: 'SOFT', lw: 34 }));
    K.field('vid.cueBorder', ec[1][0], ey, ec[1][1], 18, bind('vid.cueBorder', { k }, { label: 'EDGE', lw: 34 }));
    K.pick('vid.cueBcol', ec[2][0], ey, ec[2][1], 18, bind('vid.cueBcol', { k }, { label: null, opts: vid.BCOLS }));
    K.button('vid.cueRev', ec[3][0], ey, ec[3][1], 18, { cmd: 'vid.cueRev', args: { k }, icon: 'flip' });
  } else K.elide('vid.wedge', x + 8, ey + 9, w - 16, 'SOFT, EDGE AND REVERSE BELONG TO A CUE. ADD ONE ON CUES', 'g5', 'small');
  const list = vid.familyOf(Host.clamp(ui.fam | 0, 0, nf - 1)), cols = Math.max(2, Math.floor((w - 12) / 76)), tw = Math.floor((w - 16) / cols), th = Math.round(tw * 40 / 64) + 14;
  const rows = Math.max(1, Math.floor((h - 100) / th)), per = cols * rows, pages = Math.max(1, Math.ceil(list.length / per));
  if (ui.page < 0) ui.page = cue ? Math.max(0, Math.floor(list.indexOf(cue.wipe | 0) / per)) : 0; // (opened from a cue: its page)
  const pg = Host.clamp(ui.page | 0, 0, pages - 1), now = K.now();
  list.slice(pg * per, pg * per + per).forEach((id, j) => {
    const tx = x + 8 + (j % cols) * tw, ty = y + 72 + Math.floor(j / cols) * th, iw = tw - 6, ih = th - 16, on = picked === id;
    G.fill(tx, ty, tw - 2, th - 2, on ? 'g14' : 'g11');
    const ic = on ? vid.iconRunning(id, now, cue) : vid.icon(id);
    if (ic) G.image(ic, tx + 2, ty + 2, iw, ih); else G.fill(tx + 2, ty + 2, iw, ih, 'black');
    if (on) G.frame(tx, ty, tw - 2, th - 2, 'amber', 2);
    K.elide('vid.wn' + j, tx + 2, ty + ih + 9, iw, vid.wipeName(id), on ? 'ink' : 'g6', 'small');
    if (cue) K.region(tx, ty, tw - 2, th - 2, { id: 'vid.wipe' + j, cmd: 'vid.cueWipe', args: { k, value: id }, click: () => C.exec('vid.cueWipe', { k, value: id }), tip: C.tipOf('vid.cueWipe', { k, value: id }) });
    else K.region(tx, ty, tw - 2, th - 2, { id: 'vid.wipe' + j, cmd: 'vid.wipeTry', args: { value: id }, click: () => { ui.tryW = id; C.exec('vid.wipeTry', { value: id }); }, tip: C.tipOf('vid.wipeTry', { value: id }) });
  });
  if (pages > 1) K.seg('vid.wipePage', x + 8, y + h - 24, Math.min(w - 16, pages * 34), 18, Object.assign(bind('vid.wipePage', {}), { opts: Array.from({ length: pages }, (_, p) => String(p + 1)) }));
  else K.elide('vid.wcount', x + 8, y + h - 15, w - 16, list.length + ' WIPES · ' + vid.WIPE_COUNT + ' IN ALL', 'g5', 'small');
}

// BLOCKS (43.12): the boxes in a row (a tile each: its picture, its number, its seconds), + to add; the box picked
// opened below: its BACKGROUND, its TEXT, its MUSIC, its LENGTH, its WIPE in, how often it plays. ON AIR runs them in
// order, in a loop. ui/os/channel.js keeps them and plays them.
function blocks(x, y, w, h) {
  const B = V.channel, list = B.boxes(), ui = vid.ui(), st = B.st();
  panel(x, y, w, h, 'BLOCKS');
  K.button('vid.blocksAir', x + w - 112, y + 3, 104, 18, { cmd: 'vid.blocksAir', label: st.on ? 'OFF AIR' : 'ON AIR', icon: 'power', col: 'rec' });
  const cols = 3, tw = Math.floor((w - 16) / cols), th = Math.round((tw - 6) * 0.625) + 16, rows = 2, per = cols * rows;
  const sel = Host.clamp(ui.box | 0, 0, Math.max(0, list.length - 1)), pg = Math.floor(sel / per), items = list.length < B.MAX ? list.length + 1 : list.length;
  for (let j = 0; j < per; ++j) {
    const n = pg * per + j; if (n >= items) break;
    const tx = x + 8 + (j % cols) * tw, ty = y + 26 + Math.floor(j / cols) * th, iw = tw - 6, ih = th - 16;
    if (n === list.length) { K.button('vid.boxAdd', tx + 2, ty + 2, iw, ih, { cmd: 'vid.boxAdd', icon: 'plus' }); continue; }
    const b = list[n], on = n === sel, air = st.on && st.at === n;
    G.fill(tx, ty, tw - 2, th - 2, on ? 'g14' : 'g11');
    const th0 = B.thumb(n); if (th0) G.image(th0, tx + 2, ty + 2, iw, ih); else { G.fill(tx + 2, ty + 2, iw, ih, 'black'); K.elide('vid.boxG' + j, tx + 4, ty + 2 + ih / 2, iw - 4, b.bg, 'g8', 'small', 'center'); }
    if (on || air) G.frame(tx, ty, tw - 2, th - 2, air ? 'rec' : 'amber', 2);
    K.elide('vid.boxN' + j, tx + 2, ty + ih + 9, iw, (n + 1) + ' · ' + b.secs + 'S' + (b.skip ? ' · SKIP' : b.every > 1 ? ' · 1/' + b.every : ''), b.skip ? 'g6' : 'ink', 'small');
    K.region(tx, ty, tw - 2, th - 2, { id: 'vid.box' + j, cmd: 'vid.boxPick', args: { n }, tip: 'Open box ' + (n + 1) + ', ' + b.bg + (b.kind === 'CARD' && b.text ? ' with its words' : b.kind === 'NONE' ? '' : ' with the ' + (b.kind === 'CLOCK' ? 'time' : 'weather')) });
  }
  const pages = Math.ceil(items / per);
  if (pages > 1) K.seg('vid.boxPage', x + w - 8 - pages * 26, y + 26 + rows * th, pages * 26, 14, { opts: Array.from({ length: pages }, (_, p) => String(p + 1)), get: () => pg, set: p => { ui.box = Math.min(list.length - 1, p * per); }, tip: 'A page of boxes', font: 'small', idOf: p => 'vid.boxPage' + p });
  // the box picked
  const b = list[sel]; if (!b) return;
  let ry = y + 26 + rows * th + 18;
  K.label('vid.boxT', x + 8, ry + 9, 80, 'BOX ' + (sel + 1), 'ink', 'title');
  const tc = K.cols(x + 90, w - 98, ['1fr', '1fr', '1fr', '1fr', '1fr'], 3);
  K.button('vid.boxLeft', tc[0][0], ry, tc[0][1], 18, { cmd: 'vid.boxMove', args: { n: sel, d: -1 }, icon: 'left' });
  K.button('vid.boxRight', tc[1][0], ry, tc[1][1], 18, { cmd: 'vid.boxMove', args: { n: sel, d: 1 }, icon: 'right' });
  K.button('vid.boxDup', tc[2][0], ry, tc[2][1], 18, { cmd: 'vid.boxDup', args: { n: sel }, icon: 'dup' });
  K.button('vid.boxSkip', tc[3][0], ry, tc[3][1], 18, { cmd: 'vid.boxSkip', args: { n: sel }, icon: 'mute', col: 'g6' });
  K.button('vid.boxDel', tc[4][0], ry, tc[4][1], 18, { cmd: 'vid.boxDel', args: { n: sel }, icon: 'del' });
  ry += 24;
  const cs = K.cols(x + 8, w - 16, ['1fr', '1fr'], 8), bb = (id, o) => Object.assign(C.bind(id, { n: sel }), B.RANGES[id] || {}, o || {});
  K.pick('vid.boxBg', cs[0][0], ry, cs[0][1], 18, bb('vid.boxBg', { label: 'PICTURE', lw: 54, opts: B.BACKS }));
  K.pick('vid.boxPre', cs[1][0], ry, cs[1][1] - 26, 18, bb('vid.boxPre', { label: null, opts: B.presetsOf(b).map(p => p[0]), none: 'PRESET' }));
  K.button('vid.boxRandom', cs[1][0] + cs[1][1] - 22, ry, 22, 18, { cmd: 'vid.boxRandom', args: { n: sel }, icon: 'dice' }); ry += 22;
  K.pick('vid.boxKind', cs[0][0], ry, cs[0][1], 18, bb('vid.boxKind', { label: 'WORDS', lw: 54, opts: B.KINDS }));
  const fc = K.cols(cs[1][0], cs[1][1], ['1fr', '1fr'], 3);
  K.pick('vid.boxFont', fc[0][0], ry, fc[0][1], 18, bb('vid.boxFont', { label: null, opts: vid.FONTS.slice(0, vid.cartIn() ? 12 : 4) }));
  K.pick('vid.boxLook', fc[1][0], ry, fc[1][1], 18, bb('vid.boxLook', { label: null, opts: vid.LOOKS })); ry += 22;
  if (b.kind === 'CARD') K.textField('vid.boxText', x + 8, ry, w - 16, 18, Object.assign(bb('vid.boxText'), { set: v => C.exec('vid.boxText', { n: sel, value: v }), allowEmpty: true, max: 49, placeholder: 'its words; / starts line 2' }));
  else K.elide('vid.boxSays', x + 8, ry + 9, w - 16, 'IT SAYS ' + B.says(b), 'g5', 'small');
  ry += 22;
  K.textField('vid.boxCrawl', x + 8, ry, w - 16, 18, Object.assign(bb('vid.boxCrawl'), { label: 'CRAWL', lw: 54, set: v => C.exec('vid.boxCrawl', { n: sel, value: v }), allowEmpty: true, max: 120, placeholder: 'a line along the bottom…' })); ry += 22;
  K.pick('vid.boxMusic', x + 8, ry, w - 16, 18, bb('vid.boxMusic', { label: 'MUSIC', lw: 54, opts: B.musics() })); ry += 22;
  const lc = K.cols(x + 8, w - 16, [104, '1fr', '1fr'], 4), lenOf = b.len || 'SECONDS';
  K.pick('vid.boxLen', lc[0][0], ry, lc[0][1], 18, bb('vid.boxLen', { label: null, opts: B.LENS }));
  if (lenOf === 'BARS') K.field('vid.boxBars', lc[1][0], ry, lc[1][1], 18, bb('vid.boxBars', { label: null, fmt: v => v + (v === 1 ? ' BAR' : ' BARS') }));
  else if (lenOf === 'SONG') K.elide('vid.boxLenIs', lc[1][0] + 4, ry + 9, lc[1][1] - 4, b.music === 'SILENCE' ? (b.secs | 0) + 'S (SILENCE)' : 'ITS MUSIC\'S OWN', 'g5', 'small');
  else K.field('vid.boxSecs', lc[1][0], ry, lc[1][1], 18, bb('vid.boxSecs', { label: null, fmt: v => v + 'S' }));
  K.field('vid.boxEvery', lc[2][0], ry, lc[2][1], 18, bb('vid.boxEvery', { label: null, fmt: v => v > 1 ? 'EVERY ' + v : 'EVERY LOOP' })); ry += 22;
  K.pick('vid.boxWipe', x + 8, ry, w - 16, 18, bb('vid.boxWipe', { label: 'IN BY', lw: 54, opts: ['CUT'].concat(vid.WIPES) })); ry += 24;
  if (ry + 10 < y + h) K.elide('vid.boxNow', x + 8, Math.min(y + h - 10, ry + 9), w - 16, st.on ? 'ON THE AIR: BOX ' + (st.at + 1) + ', LOOP ' + (st.loop + 1) + ' · ' + Math.max(0, Math.ceil((st.until - K.now()) / 1000)) + 'S LEFT' : 'OFF THE AIR. THE PICTURE SHOWS THE BOX PICKED', st.on ? 'rec' : 'g5', 'small');
}

// under the picture: FULL SCREEN, and the chip's load (read only: what the next frame costs, and the frame rate that
// leaves; Paul took the old meter for a slider that did nothing)
function under(x, y, w, h) {
  if (h < 24) return;
  G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g8');
  const by = y + Math.max(4, Math.floor((h - 20) / 2));
  K.button('vid.full', x + 6, by, 130, 20, { cmd: 'vid.full', label: 'FULL SCREEN', icon: 'full' });
  const m = vid.meter(), lx = x + 148, lw = w - 154;
  K.label('vid.loadL', lx, by + 10, 70, 'CHIP LOAD', 'g6', 'small');
  const sx = lx + 72, sw = lw - 72 - 96, n = 16;
  for (let k = 0; k < n; ++k) {
    const f = m ? m.next / m.budget : 0, lit = f * n / 2 > k, col = k < n / 2 ? 'play' : k < n * 3 / 4 ? 'amber' : 'rec';
    G.fill(sx + Math.round(k * sw / n), by + 3, Math.max(2, Math.round(sw / n) - 2), 14, lit ? col : 'well');
  }
  K.label('vid.load', sx + sw + 6, by + 10, 90, m ? Math.round(m.next / m.budget * 100) + '% · ' + (Math.round(m.rate * 10) / 10) + ' FPS' : '—', 'ink', 'small');
  K.region(lx, by, lw, 20, { id: 'vid.meter', tip: 'Read only: what a frame costs the chip. Past the green, the frame rate falls' });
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
