// STELLATE 88: BLOCKS, the VSE-88's channel (docs/STELLATE88.md 43.12; it was CABLE). The card ended its days in the
// back rooms of cable companies running the information channel overnight; here that channel is yours to make. A row
// of boxes, each a picture (a source with its settings), words over it (your own, the clock, the temperature), a line
// crawling along the bottom, the music under it (your song, a scene of it, a song the Stellate band makes, or
// silence), its length in seconds, the wipe it comes in by, and how often it plays (every loop, every other...).
// ON AIR plays them in order, in a loop, unattended: no undo steps pile up, a song that cannot be made is passed over,
// nothing grows. The boxes are the machine's (kept on it, as the station's rundown was), not a song's. While it is on
// the air the chip shows the boxes (vid.override), not the song's video, which is left as it is; the song open when it
// started comes back when it stops. Paul: "Give me boxes in a big row where each box opens and is a combo of
// background, text and music to play. Let me add those. Then it plays them in a sequence and a loop."
// Defines V.channel (and its commands, on VID).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, V = window.S88V, U = V.U, vid = V.vid, C = window.S88C, K = window.S88K;
const B = V.channel = /** @type {any} */ ({});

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
B.WIPE_MS = 1000; // a box's wipe in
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
// the music a box can have: your song, each of its scenes, the band's genres, silence
B.musics = () => ['YOUR SONG'].concat((B.kept() || M.song).scenes.map((sc, i) => 'SCENE ' + (i + 1) + (sc.name ? ' ' + sc.name : '')), (V.band ? V.band.genres() : []).map(g => 'BAND: ' + g.name), ['SILENCE']);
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
// the box picked, shown on the picture while BLOCKS is up and off the air (kept while it is the same box)
let shown = null, shownKey = '';
B.preview = n => { const b = B.boxes()[n]; if (!b) return null; const k = n + JSON.stringify(b) + B.saysNow(b); if (k !== shownKey) { shownKey = k; shown = B.videoOf(b); grabFor = n; grabAt = 0; } return shown; };
// the tiles' pictures: grabbed from the chip a few frames after a box comes on the picture
const thumbs = []; let grabFor = -1, grabAt = 0;
B.thumb = n => thumbs[n] || null;
B.grab = () => {
  if (grabFor < 0 || !vid.ready()) return;
  if (++grabAt < 6) return;
  const cv = vid.canvas(); if (!cv) return;
  const t = window.S88G.shrink(cv, 64, 40, thumbs[grabFor]); if (t) thumbs[grabFor] = t; grabFor = -1;
};

// ======================================================================= on the air
B.st = () => U.channel || (U.channel = { on: 0, at: -1, prev: -1, t0: 0, until: 0, loop: 0, log: [], kept: null, making: 0, fails: 0, playing: '' });
B.on = () => !!B.st().on;
B.kept = () => { const st = B.st(); return st.kept ? (st.keptSong || (st.keptSong = JSON.parse(st.kept))) : null; };
B.crawl = null; // what the chip's crawl shows: {text, speed, bg, fg}, or null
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
  if (V.playing && V.playing() && M.stop) M.stop();
  window.S88Doc.load(song); // (not undoable, and the history cleared: a night's songs are not undo steps)
  U.arrange.at = 0;
  if (M.flush) M.flush(); if (M.locate) M.locate({ bar: 0 });
  V.transport('PLAY');
};
const ahead = new Map(); // music name + loop -> a promise of a band song
const makeBand = (name, seed) => V.bandMake(name, seed).then(s => { s.name = (name + ' ' + seed).slice(0, 24); return s; });
B.bandFor = (b, n, loop) => {
  const genre = b.music.replace(/^BAND: /, ''), key = n + ':' + loop;
  if (!ahead.has(key)) { const p = makeBand(genre, 1 + hash(n + 1, loop + 1) % 9999); p.catch(() => {}); ahead.set(key, p); if (ahead.size > 4) ahead.delete(ahead.keys().next().value); }
  return ahead.get(key);
};
const music = async (b, n, loop) => {
  const st = B.st(), m = b.music || 'YOUR SONG', kept = B.kept();
  if (m === 'SILENCE') { if (V.playing && V.playing()) V.transport('STOP'); st.playing = m; return; }
  if (/^BAND: /.test(m)) { const song = await B.bandFor(b, n, loop); if (!st.on) return; playSong(song); st.playing = m + ':' + n + ':' + loop; return; }
  // your song, or a scene of it: the song you had (loaded again only if a band song took its place)
  const mine = st.playing === '' || /^(YOUR SONG|SCENE)/.test(st.playing);
  if (!mine && kept) { window.S88Doc.load(JSON.parse(st.kept)); U.arrange.at = 0; if (M.flush) M.flush(); }
  const sc = /^SCENE (\d+)/.exec(m);
  if (sc) { const i = Host.clamp(+sc[1] - 1, 0, M.song.scenes.length - 1); V.transport({ type: 'LAUNCH_SCENE', i }); if (!(V.playing && V.playing())) V.transport('PLAY'); }
  else if (!(V.playing && V.playing()) || !mine) { if (M.locate) M.locate({ bar: 0 }); V.transport('PLAY'); }
  st.playing = m;
};
// box n on the air from `now` (the screen's clock in ms)
const show = async (n, loop, now) => {
  const st = B.st(), b = B.boxes()[n]; if (!b) return;
  grabFor = n; grabAt = -40; // (its tile's picture taken once its wipe in is done)
  st.prev = st.at; st.at = n; st.loop = loop; st.t0 = now; st.until = now + Host.clamp(b.secs | 0, B.SECS[0], B.SECS[1]) * 1000;
  B.crawl = b.crawl ? { text: b.crawl.toUpperCase().slice(0, 255), speed: 32, bg: 0x018, fg: 0xFF0 } : null;
  log(B.clock(B.wall()) + ' BOX ' + (n + 1) + (b.music ? ' · ' + b.music : ''));
  // the next box's band song, made while this one plays
  const nx = nextOf(n, loop); if (nx && /^BAND: /.test(B.boxes()[nx.i].music)) B.bandFor(B.boxes()[nx.i], nx.i, nx.loop);
  st.making = 1;
  try { await music(b, n, loop); st.fails = 0; if (b.len && b.len !== 'SECONDS' && st.on && st.at === n) st.until = now + B.msOf(b, M.song); }
  catch (e) { st.fails++; log('(BOX ' + (n + 1) + "'S MUSIC PASSED OVER: " + String(e && e.message || e).slice(0, 50) + ')'); }
  finally { st.making = 0; }
};
// every frame of the screen: the box's picture (its wipe in, its clock), and on to the next when its time is up
B.step = now => {
  const st = B.st(); if (!st.on) return false;
  const l = B.boxes(), b = l[st.at];
  if (b) { const prev = l[st.prev], p = (now - st.t0) / B.WIPE_MS; vid.override = B.videoOf(b, prev && st.prev !== st.at && b.wipe >= 0 ? prev : null, p); }
  if (st.making || now < st.until) return false;
  const nx = nextOf(st.at, st.loop);
  if (!nx) { B.stop(); return false; }
  st.pending = show(nx.i, nx.loop, now);
  return true;
};
B.start = now => {
  const st = B.st(); if (st.on) return;
  const l = B.boxes(); if (!l.some(b => !b.skip)) { Host.say('Every box is skipped: nothing to put on the air'); return; }
  st.kept = M.songJSON ? M.songJSON() : JSON.stringify(M.song); st.keptSong = null;
  st.on = 1; st.at = -1; st.prev = -1; st.loop = 0; st.log = []; st.fails = 0; st.playing = '';
  log(B.clock(B.wall()) + ' ON THE AIR');
  if (vid.state === 'OFF') vid.load();
  const first = l.findIndex(b => !b.skip);
  return (st.pending = show(first, 0, now));
};
B.stop = () => {
  const st = B.st(); if (!st.on) return;
  st.on = 0; st.at = -1; B.crawl = null; vid.override = null; ahead.clear();
  if (V.playing && V.playing()) V.transport('STOP');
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
const DEFS = [
  { id: 'vid.blocksAir', args: {}, label: 'ON AIR', icon: 'power', tip: 'Play the boxes in order, in a loop. Your song comes back after', on: () => B.on(), gen: () => ({}),
    run: () => { if (B.on()) B.stop(); else B.start(K.now()); } },
  { id: 'vid.boxPick', args: { n: 'int' }, label: 'A BOX', noIcon: 'its tile', tip: (c, a) => 'Open box ' + ((a.n | 0) + 1), on: (c, a) => (vid.ui().box | 0) === (a.n | 0), gen: boxGen(), run: (c, a) => { vid.ui().box = Host.clamp(a.n | 0, 0, B.boxes().length - 1); } },
  { id: 'vid.boxAdd', args: {}, label: 'ADD A BOX', icon: 'plus', tip: 'A new box at the end: a picture, words and music', when: () => B.boxes().length < B.MAX, gen: () => ({}),
    run: () => { const l = B.boxes(), last = l[l.length - 1], n = l.length; l.push(box({ bg: B.BACKS[n % B.BACKS.length], seed: 1 + n * 7, text: 'BOX ' + (n + 1), music: last ? last.music : 'YOUR SONG' })); save(); vid.ui().box = n; } },
  { id: 'vid.boxDup', args: { n: 'int' }, label: 'DUPLICATE', icon: 'dup', tip: 'A copy of the box, after it', when: () => B.boxes().length < B.MAX, gen: boxGen(),
    run: (c, a) => { const l = B.boxes(), n = a.n | 0; if (!l[n]) return; l.splice(n + 1, 0, box(JSON.parse(JSON.stringify(l[n])))); save(); thumbs.splice(n + 1, 0, thumbs[n] || null); vid.ui().box = n + 1; } },
  { id: 'vid.boxDel', args: { n: 'int' }, label: 'DELETE BOX', icon: 'del', tip: 'Take the box out of the row', when: () => B.boxes().length > 1, gen: boxGen(),
    run: (c, a) => { const l = B.boxes(), n = a.n | 0; if (!l[n] || l.length < 2) return; l.splice(n, 1); thumbs.splice(n, 1); save(); vid.ui().box = Math.min(n, l.length - 1); } },
  { id: 'vid.boxMove', args: { n: 'int', d: 'int' }, label: 'MOVE BOX', noIcon: 'an arrow', tip: (c, a) => (a.d | 0) < 0 ? 'Move the box earlier' : 'Move the box later', gen: boxGen((c, r) => ({ d: r() < 0.5 ? -1 : 1 })),
    when: (c, a) => { const to = (a.n | 0) + ((a.d | 0) < 0 ? -1 : 1); return to >= 0 && to < B.boxes().length; },
    run: (c, a) => { const l = B.boxes(), n = a.n | 0, to = n + ((a.d | 0) < 0 ? -1 : 1); if (!l[n] || to < 0 || to >= l.length) return; [l[n], l[to]] = [l[to], l[n]]; [thumbs[n], thumbs[to]] = [thumbs[to], thumbs[n]]; save(); vid.ui().box = to; } },
  { id: 'vid.boxSkip', args: { n: 'int' }, label: 'SKIP', icon: 'mute', tip: 'Leave the box out of the loop, kept in the row', on: (c, a) => !!(B.boxes()[a.n | 0] || {}).skip, gen: boxGen(),
    run: (c, a) => { edit(a.n | 0, b => { b.skip = b.skip ? 0 : 1; }); } },
  pick('vid.boxBg', 'bg', 'PICTURE', () => B.BACKS, 'What the box shows behind its words'),
  { id: 'vid.boxPre', args: { n: 'int', value: 'int' }, label: 'PICTURE PRESET', noIcon: 'its name', tip: 'One of the picture\'s presets', get: () => -1, gen: boxGen((c, r) => ({ value: rnd(r, 4) })),
    run: (c, a) => { edit(a.n | 0, b => { const p = B.presetsOf(b)[a.value | 0]; if (p) { b.k = p[1].concat([0, 0, 0, 0, 0, 0, 0, 0]).slice(0, 8); b.speed = p[2]; } }); } },
  { id: 'vid.boxRandom', args: { n: 'int' }, label: 'RANDOM PICTURE', icon: 'dice', tip: 'A new picture for the box, within taste', gen: boxGen(),
    run: (c, a) => { edit(a.n | 0, b => { const r = Math.random; b.bg = B.BACKS[rnd(r, B.BACKS.length)]; b.seed = 1 + rnd(r, 9999); b.k = (vid.KNOBS[b.bg] || []).map(d => r() < 0.3 ? 0 : d.opts ? rnd(r, d.opts.length) : d.lo + rnd(r, d.hi - d.lo + 1)).concat([0, 0, 0, 0, 0, 0, 0, 0]).slice(0, 8); }); } },
  pick('vid.boxKind', 'kind', 'WORDS', () => B.KINDS, 'Your words, the time, the temperature, or none'),
  pick('vid.boxFont', 'font', 'FONT', () => vid.FONTS.slice(0, vid.cartIn() ? 12 : 4), 'The face the words are set in'),
  pick('vid.boxLook', 'look', 'LOOK', () => vid.LOOKS, 'How the words are finished'),
  text('vid.boxText', 'text', 'ITS WORDS', 49, 'What the box says. / starts line 2'),
  text('vid.boxCrawl', 'crawl', 'CRAWL', 120, 'A line crawling along the bottom. Empty: none'),
  pick('vid.boxMusic', 'music', 'MUSIC', B.musics, 'What plays: your song, a scene, the band, or silence'),
  num('vid.boxSecs', 'secs', 'SECONDS', B.SECS[0], B.SECS[1], 'How long the box is on the air'),
  pick('vid.boxLen', 'len', 'LENGTH', () => B.LENS, 'The box on for its seconds, its bars, or the length of its song'),
  num('vid.boxBars', 'bars', 'BARS', 1, 128, 'How many bars the box is on, at its music\'s tempo'),
  num('vid.boxEvery', 'every', 'EVERY', 1, 8, 'Played every loop, or only every so many'),
  { id: 'vid.boxWipe', args: { n: 'int', value: 'int' }, label: 'COMES IN', noIcon: 'a choice', tip: 'How the box comes in over the one before', get: (c, a) => ((B.boxes()[a.n | 0] || {}).wipe | 0) + 1,
    gen: boxGen((c, r) => ({ value: rnd(r, 33) })), run: (c, a) => { edit(a.n | 0, b => { b.wipe = Host.clamp(a.value | 0, 0, 32) - 1; }); } },
];
C.defs('vid', DEFS.map(d => { const o = Object.assign({}, d); delete o.range; return o; }));
// (the number fields' ranges, for C.bind)
B.RANGES = {}; for (const d of DEFS) if (d.range) B.RANGES[d.id] = d.range;
})();
