// STELLATE 88 core: VID, the VSE-88's page: channels, master, cues, clips, wipes (docs/STELLATE88.md 43) (spec 48): the page's logic and commands, no drawing. Moved from os/hires/pages/v-vid.js, which draws them.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88;
const C = window.S88C;
const U = window.S88State.U;
const A = window.S88App;
const vid = A.vid, rnd = (r, n) => Math.floor(r() * n), CH = [0, 1, 2, 3], NV = vid.VIEWS.length;
A.WIDE.vid = 1;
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
const R = {};
for (const n of NUMS) R[n.id] = Object.assign({}, n.range, n.fmt ? { fmt: n.fmt } : {});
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
const bind = (id, args, extra) => Object.assign(C.bind(id, args), R[id] || {}, extra || {});
// ======================================================================= drawing
const CHCOL = ['t0', 't2', 't4', 't6'];
// what the page's drawing reads
A.vidParts = { vid, rnd, CH, NV, chGen, nth, flip, choice, cueGen, cueChoice, NUMS, SLOTS, clipText, libText, slotName, selects, bind, CHCOL };
})();
