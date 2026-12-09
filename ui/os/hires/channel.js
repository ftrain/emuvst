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
const { B, box, save, edit, hash, thumbs, log, nextOf, ahead, music, rnd, boxGen, pick, num, text } = /** @type {any} */ (window.S88App).blocksParts; // (os/app/blocks.js)

 // a box's wipe in

// the music a box can have: your song, each of its scenes, the band's genres, silence
B.musics = () => ['YOUR SONG'].concat((B.kept() || M.song).scenes.map((sc, i) => 'SCENE ' + (i + 1) + (sc.name ? ' ' + sc.name : '')), (V.band ? V.band.genres() : []).map(g => 'BAND: ' + g.name), ['SILENCE']);

// the box picked, shown on the picture while BLOCKS is up and off the air (kept while it is the same box)
let shown = null, shownKey = '';
B.preview = n => { const b = B.boxes()[n]; if (!b) return null; const k = n + JSON.stringify(b) + B.saysNow(b); if (k !== shownKey) { shownKey = k; shown = B.videoOf(b); grabFor = n; grabAt = 0; } return shown; };
 let grabFor = -1, grabAt = 0;
B.grab = () => {
  if (grabFor < 0 || !vid.ready()) return;
  if (++grabAt < 6) return;
  const cv = vid.canvas(); if (!cv) return;
  const t = window.S88G.shrink(cv, 64, 40, thumbs[grabFor]); if (t) thumbs[grabFor] = t; grabFor = -1;
};

 // what the chip's crawl shows: {text, speed, bg, fg}, or null
 // music name + loop -> a promise of a band song
const makeBand = (name, seed) => V.bandMake(name, seed).then(s => { s.name = (name + ' ' + seed).slice(0, 24); return s; });
B.bandFor = (b, n, loop) => {
  const genre = b.music.replace(/^BAND: /, ''), key = n + ':' + loop;
  if (!ahead.has(key)) { const p = makeBand(genre, 1 + hash(n + 1, loop + 1) % 9999); p.catch(() => {}); ahead.set(key, p); if (ahead.size > 4) ahead.delete(ahead.keys().next().value); }
  return ahead.get(key);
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
 for (const d of DEFS) if (d.range) B.RANGES[d.id] = d.range;
})();
