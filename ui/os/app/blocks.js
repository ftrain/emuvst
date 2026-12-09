// STELLATE 88 core: BLOCKS, the VSE-88's channel of boxes (docs/STELLATE88.md 43.12) (spec 48): the page's logic and commands, no drawing. Moved from os/hires/channel.js, which draws them.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88;
const U = window.S88State.U;
const vid = window.S88App.vid;
const C = window.S88C;
const A = window.S88App;
const B = A.channel = /** @type {any} */ ({});
// ======================================================================= the boxes
B.MAX = 24;
B.KINDS = ['CARD', 'CLOCK', 'WEATHER', 'NONE'];
B.BACKS = ['PLASMA', 'BARS', 'CYCLE', 'TUNNEL', 'STARS', 'NOISE', 'CUBE', 'GRID', 'SWOOP', 'GLOBE', 'FLARE', 'LASER'];
B.SECS = [2, 600];
// how long a box is on: SECONDS (its secs), BARS (its bars at the tempo of what plays), or SONG (the music's own
// length, at most twenty minutes; silence: its secs)
B.LENS = ['SECONDS', 'BARS', 'SONG'];
B.msOf = (b, song) => {
  const secs = Host.clamp(b.secs | 0, B.SECS[0], B.SECS[1]) * 1000, bar = 4 * 60000 / Math.max(20, (song && song.bpm) || 120);
  if (b.len === 'BARS' && b.music !== 'SILENCE') return Host.clamp(b.bars | 0, 1, 128) * bar;
  if (b.len === 'SONG' && b.music !== 'SILENCE' && song) { const E = window.S88Edits, n = E && E.songBars && song.sections ? E.songBars(song) : 0; return n ? Math.min(20 * 60000, n * bar) : secs; }
  return secs;
};
B.WIPE_MS = 1000;
B.LOG = 40;
B.STATION = 'STELLATE 88';
const KEY = 's88.vse.blocks';
const box = o => Object.assign({ bg: 'PLASMA', seed: 1, speed: 64, k: [0, 0, 0, 0, 0, 0, 0, 0], kind: 'CARD', text: '', font: 'WIDE', look: 'CHROME', crawl: '', music: 'YOUR SONG', secs: 8, len: 'SECONDS', bars: 8, wipe: 0, every: 1, skip: 0 }, o || {});
// a first rundown: something on the air at once (your song under all three, so the music never stops between them)
B.first = () => [
  box({ bg: 'PLASMA', seed: 7, k: [3, 64, 30, 7, 0], text: 'STELLATE 88/ON THE AIR', secs: 8, wipe: -1 }),
  box({ bg: 'STARS', seed: 3, speed: 120, k: [200, 200, 255, 2, 2], kind: 'CLOCK', look: 'NEON', secs: 6, wipe: 8 }),
  box({ bg: 'BARS', seed: 5, k: [0, 0, 0, 0, 1], kind: 'WEATHER', look: 'SOLID', font: 'SANS', crawl: 'THANK YOU FOR WATCHING   *   MORE AFTER THIS', secs: 10, wipe: 0 }),
];
let list = null;
const load = () => { try { const j = typeof localStorage !== 'undefined' && localStorage.getItem(KEY); const l = j ? JSON.parse(j) : null; if (Array.isArray(l) && l.length) return l.slice(0, B.MAX).map(box); } catch (e) { /* a fresh rundown */ } return B.first(); };
const save = () => { try { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* kept for this run */ } };
B.boxes = () => list || (list = load());
B.set = l => { list = l.slice(0, B.MAX).map(box); save(); thumbs.length = 0; };
const edit = (n, f) => { const l = B.boxes(); if (!l[n]) return; f(l[n], l); save(); thumbs[n] = null; };
// what a box's words say now: its text, the clock, the temperature (a slow made-up curve over the day)
B.wall = () => Date.now();
const hash = (a, b) => { let h = (a * 2654435761 + b * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; };
B.temp = ms => { const d = new Date(ms), h = d.getHours() + d.getMinutes() / 60; return Math.round(52 + 9 * Math.sin((h - 9) / 24 * 2 * Math.PI) + (hash(d.getDate(), 7) % 5) - 2); };
B.clock = ms => { const d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
B.says = b => b.kind === 'CLOCK' ? 'THE TIME/' + B.clock(B.wall()) : b.kind === 'WEATHER' ? 'TEMP/' + B.temp(B.wall()) + 'F' : b.kind === 'NONE' ? '' : (b.text || '');
B.saysNow = b => b.kind === 'CLOCK' ? B.clock(B.wall()) : b.kind === 'WEATHER' ? B.temp(B.wall()) + 'F' : b.kind === 'NONE' ? '' : (b.text || '');
B.presetsOf = b => vid.PRESETS[b.bg] || [];
// ======================================================================= a box as the chip's video
// Channel 1 its picture, 2 its words over it (KEYed); in its first second the box before stays on 1 and 2 and this
// one comes in over it on 3 and 4, by its wipe
const chanOf = (b, words) => words
  ? Object.assign(vid.defChannel(1), { gen: 'WORDS', text: B.saysNow(b).slice(0, 49), font: b.font, look: b.look, fader: B.saysNow(b) ? 255 : 0, blend: 'KEY', seed: (b.seed | 0) + 1 })
  : Object.assign(vid.defChannel(0), { gen: b.bg, seed: b.seed | 0 || 1, speed: b.speed == null ? 64 : b.speed, k: (b.k || []).slice(0, 8), fader: 255, blend: 'ADD' });
B.videoOf = (b, prev, p) => {
  const v = vid.defVideo(), off = i => Object.assign(vid.defChannel(i), { fader: 0 });
  if (prev && p < 1) {
    const cut = { wipe: b.wipe < 0 ? -1 : b.wipe | 0, pos: Math.round(p * 256) };
    v.channels = [chanOf(prev, false), chanOf(prev, true), Object.assign(chanOf(b, false), { blend: 'KEY', cut }), Object.assign(chanOf(b, true), { cut })];
  } else v.channels = [chanOf(b, false), chanOf(b, true), off(2), off(3)];
  v.master = Object.assign(vid.master(M.song), { pulse: 0 });
  return v;
};
// the tiles' pictures: grabbed from the chip a few frames after a box comes on the picture
const thumbs = [];
B.thumb = n => thumbs[n] || null;
// ======================================================================= on the air
B.st = () => U.channel || (U.channel = { on: 0, at: -1, prev: -1, t0: 0, until: 0, loop: 0, log: [], kept: null, making: 0, fails: 0, playing: '' });
B.on = () => !!B.st().on;
B.kept = () => { const st = B.st(); return st.kept ? (st.keptSong || (st.keptSong = JSON.parse(st.kept))) : null; };
B.crawl = null;
const log = line => { const st = B.st(); st.log.push(line); if (st.log.length > B.LOG) st.log.splice(0, st.log.length - B.LOG); };
// the next box to play after box n: in order, round again (a loop more), passing over the skipped and those not due
const nextOf = (n, loop) => {
  const l = B.boxes();
  for (let k = 1; k <= l.length * 8; ++k) {
    const i = (n + k) % l.length, lp = loop + Math.floor((n + k) / l.length);
    if (!l[i].skip && lp % Math.max(1, l[i].every | 0) === 0) return { i, loop: lp };
  }
  return null;
};
// the music: kept going when the next box wants the same (your song plays on through boxes); a song the band makes is
// made while the box before plays (made ahead), so it starts on time
const playSong = song => {
  if (A.playing && A.playing() && M.stop) M.stop();
  window.S88Doc.load(song); // (not undoable, and the history cleared: a night's songs are not undo steps)
  U.arrange.at = 0;
  if (M.flush) M.flush(); if (M.locate) M.locate({ bar: 0 });
  A.transport('PLAY');
};
const ahead = new Map();
const music = async (b, n, loop) => {
  const st = B.st(), m = b.music || 'YOUR SONG', kept = B.kept();
  if (m === 'SILENCE') { if (A.playing && A.playing()) A.transport('STOP'); st.playing = m; return; }
  if (/^BAND: /.test(m)) { const song = await B.bandFor(b, n, loop); if (!st.on) return; playSong(song); st.playing = m + ':' + n + ':' + loop; return; }
  // your song, or a scene of it: the song you had (loaded again only if a band song took its place)
  const mine = st.playing === '' || /^(YOUR SONG|SCENE)/.test(st.playing);
  if (!mine && kept) { window.S88Doc.load(JSON.parse(st.kept)); U.arrange.at = 0; if (M.flush) M.flush(); }
  const sc = /^SCENE (\d+)/.exec(m);
  if (sc) { const i = Host.clamp(+sc[1] - 1, 0, M.song.scenes.length - 1); A.transport({ type: 'LAUNCH_SCENE', i }); if (!(A.playing && A.playing())) A.transport('PLAY'); }
  else if (!(A.playing && A.playing()) || !mine) { if (M.locate) M.locate({ bar: 0 }); A.transport('PLAY'); }
  st.playing = m;
};
B.stop = () => {
  const st = B.st(); if (!st.on) return;
  st.on = 0; st.at = -1; B.crawl = null; vid.override = null; ahead.clear();
  if (A.playing && A.playing()) A.transport('STOP');
  if (st.kept && !/^(YOUR SONG|SCENE)/.test(st.playing || 'YOUR SONG')) window.S88Doc.load(JSON.parse(st.kept));
  st.kept = null; st.keptSong = null; st.playing = '';
};
// ======================================================================= the commands (on VID's BLOCKS)
const rnd = (r, n) => Math.floor(r() * n), boxGen = f => (c, r) => { const n = B.boxes().length; return n ? Object.assign({ n: rnd(r, n) }, f ? f(c, r) : {}) : null; };
const pick = (id, key, label, list, tip) => ({ id, args: { n: 'int', value: 'int' }, label, noIcon: 'a choice', tip, get: (c, a) => Math.max(0, list().indexOf((B.boxes()[a.n | 0] || {})[key])),
  gen: boxGen((c, r) => ({ value: rnd(r, list().length) })), run: (c, a) => { const l = list(); edit(a.n | 0, b => { b[key] = l[Host.clamp(a.value | 0, 0, l.length - 1)]; }); } });
const num = (id, key, label, min, max, tip) => ({ id, args: { n: 'int', value: 'num' }, label, noIcon: 'a number', tip, get: (c, a) => (B.boxes()[a.n | 0] || {})[key] | 0, range: { min, max },
  gen: boxGen((c, r) => ({ value: min + rnd(r, max - min + 1) })), run: (c, a) => { edit(a.n | 0, b => { b[key] = Host.clamp(Math.round(+a.value || 0), min, max); }); } });
const text = (id, key, label, max, tip) => ({ id, args: { n: 'int', value: 'str' }, label, noIcon: 'text', tip, get: (c, a) => (B.boxes()[a.n | 0] || {})[key] || '',
  gen: boxGen((c, r) => ({ value: ['', 'HELLO/WORLD', 'MORE AFTER THIS', 'SNOW DAY'][rnd(r, 4)] })), run: (c, a) => { edit(a.n | 0, b => { b[key] = String(a.value || '').slice(0, max); }); } });
// (the number fields' ranges, for C.bind)
B.RANGES = {};
// what the page's drawing reads
A.blocksParts = { B, box, save, edit, hash, thumbs, log, nextOf, ahead, music, rnd, boxGen, pick, num, text };
})();
