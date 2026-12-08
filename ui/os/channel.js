// STELLATE 88: CHANNEL, the VSE-88's last life (docs/STELLATE88.md 43.12). The card did not win the karaoke market;
// it ended its days in the back rooms of cable companies, running the information channel overnight: an endless
// playlist from the Stellate band, a crawl along the bottom (the time, the temperature, the community notices, a
// line the operator types), ads between the songs (a card and a jingle), and the station's ident on the hour. It runs
// unattended, as the stations ran it: no undo steps pile up, a song that cannot be made is passed over, nothing grows.
// The song open when it starts is kept and comes back when it stops. Defines V.channel.
(function () {
'use strict';
const M = window.S88, V = window.S88V, U = V.U, vid = V.vid;
const CH = V.channel = /** @type {any} */ ({});

// ======================================================================= what it shows (all of it made up)
CH.STATION = 'STELLATE CABLE 88';
// the ads: a card's two lines, the look, the background generator
CH.ADS = [
  ['DALE\'S CARPET BARN', 'OPEN TIL 9 TONIGHT'], ['MOONLITE LANES', 'COSMIC BOWLING FRIDAYS'], ['VERN\'S VCR REPAIR', 'WE FIX WHAT THEY CAN\'T'],
  ['THE PASTA CHALET', 'KIDS EAT FREE TUESDAY'], ['TRI-COUNTY WATERBEDS', 'NO REASONABLE OFFER'], ['GLAMOUR SHOTS BY RHONDA', 'FEEL LIKE A STAR'],
  ['AL\'S USED CARS', 'BAD CREDIT? NO CREDIT? AL'], ['THE TANNING CAVE', '10 VISITS $29'], ['RADIO HUT CLEARANCE', 'EVERYTHING MUST GO'],
  ['FIRST SAVINGS & LOAN', 'WE\'LL BE HERE FOR YOU'], ['MALL WALKERS CLUB', 'DOORS AT 7 AM'], ['DR. KESSLER DDS', 'SMILE, YOU\'RE ON CABLE'],
];
CH.NOTICES = [
  'BINGO AT ST. MARY\'S HALL THURSDAY 7 PM', 'THE LIBRARY BOOK SALE IS THIS SATURDAY', 'LOST: GREY CAT, ANSWERS TO "MR. BITS"',
  'TOWN COUNCIL MEETS MONDAY AT THE GRANGE', 'LITTLE LEAGUE SIGN-UPS AT THE FIRE HOUSE', 'PANCAKE BREAKFAST SUNDAY, VFW POST 12',
  'THE COUNTY FAIR NEEDS VOLUNTEERS', 'ROAD WORK ON ROUTE 9 ALL WEEK', 'GARAGE SALE, 41 ELM STREET, EARLY BIRDS WELCOME',
  'THE SENIOR CENTER HAS A NEW COMPUTER', 'BLOOD DRIVE AT THE HIGH SCHOOL GYM', 'CHOIR PRACTICE MOVED TO WEDNESDAY',
];
CH.LOOKS = ['CHROME', 'AIRBRUSH', 'NEON', 'SOLID'];
CH.BACKS = ['GRID', 'BARS', 'PLASMA', 'TUNNEL', 'STARS', 'SWOOP'];
CH.SONG_MAX = 300;   // a song plays its arrangement, or this many seconds at most
CH.AD_S = 10;        // an ad's card, seconds
CH.IDENT_S = 8;      // the ident's
CH.LOG = 40;         // the program log kept (the newest)

// a seeded number, the same everywhere (so a night's programme is the seed's)
const hash = (a, b) => { let h = (a * 2654435761 + b * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; };
CH.pick = (seed, n, list) => list[hash(seed, n) % list.length];

// the state: U.channel (not the song's: the channel is the machine running, not a thing a song keeps)
CH.st = () => U.channel || (U.channel = { on: 0, phase: '', until: 0, n: 0, seed: 1, hour: -1, scroll: '', log: [], kept: null, making: 0, genre: '', fails: 0 });
CH.on = () => !!CH.st().on;
// the wall clock (the tests set their own), and the temperature: a slow made-up curve over the day
CH.wall = () => Date.now();
CH.temp = ms => { const d = new Date(ms), h = d.getHours() + d.getMinutes() / 60; return Math.round(52 + 9 * Math.sin((h - 9) / 24 * 2 * Math.PI) + (hash(d.getDate(), 7) % 5) - 2); };
const clock = ms => { const d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return ((h + 11) % 12 + 1) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };
// the crawl's line now: the station, the time, the temperature, two notices, what the operator typed
CH.crawlText = ms => {
  const st = CH.st(), n = st.n;
  const parts = [CH.STATION, clock(ms), 'TEMP ' + CH.temp(ms) + 'F', CH.pick(st.seed, n * 2, CH.NOTICES), CH.pick(st.seed, n * 2 + 1, CH.NOTICES)];
  if (st.scroll) parts.push(st.scroll);
  return parts.join('   *   ').toUpperCase().slice(0, 255);
};
CH.crawl = null; // what the chip shows: {text, speed, bg, fg}, or null
const log = line => { const st = CH.st(); st.log.push(line); if (st.log.length > CH.LOG) st.log.splice(0, st.log.length - CH.LOG); };

// ======================================================================= the programme
// a song's length in seconds: its sections' bars at its tempo (4 beats a bar), at most SONG_MAX
CH.seconds = s => { const bars = (s.sections || []).reduce((a, x) => a + (x.bars | 0), 0) || 4; return Math.min(CH.SONG_MAX, Math.max(8, bars * 4 * 60 / Math.max(30, s.bpm || 120))); };
// a card on the chip: channel 1 the background, channel 2 the words over it (KEYed), the others down
const cardVideo = (seed, gen, text, look) => {
  const v = vid.defVideo();
  v.channels[0] = Object.assign(v.channels[0], { gen, seed, fader: 255, blend: 'ADD' });
  v.channels[1] = Object.assign(v.channels[1], { gen: 'WORDS', text, font: 'WIDE', look, fader: 255, blend: 'KEY', seed: seed + 1 });
  v.channels[2].fader = 0; v.channels[3].fader = 0;
  return v;
};
// a short piece of a song for a jingle: its first section, two bars
const jingle = (song, video) => Object.assign(song, { sections: [{ scene: (song.sections && song.sections[0] && song.sections[0].scene) || song.scenes[0].id, bars: 2 }], video });
// the song a programme slot plays: made by the band (the station's rotation, a genre a slot), its video a now-playing card
const make = async (kind, n) => {
  const st = CH.st(), genres = V.band ? V.band.genres() : [], genre = genres.length ? CH.pick(st.seed, n * 7 + 3, genres).name : '';
  const seed = 1 + hash(st.seed, n) % 9999;
  const song = await V.bandMake(genre, seed);
  if (kind === 'song') {
    song.name = (genre || 'SONG') + ' ' + seed;
    song.video = cardVideo(seed, CH.pick(st.seed, n, CH.BACKS), 'NOW PLAYING/' + (genre || 'MUSIC'), CH.pick(st.seed, n + 1, CH.LOOKS));
    song.video.channels[1].fader = 160;
    return { song, secs: CH.seconds(song), what: song.name };
  }
  if (kind === 'ad') { const ad = CH.pick(st.seed, n, CH.ADS); return { song: jingle(song, cardVideo(seed, CH.pick(st.seed, n + 5, CH.BACKS), ad[0] + '/' + ad[1], CH.pick(st.seed, n + 2, CH.LOOKS))), secs: CH.AD_S, what: 'AD: ' + ad[0] }; }
  const t = clock(CH.wall());
  return { song: jingle(song, cardVideo(seed, 'GLOBE', CH.STATION.replace('CABLE ', 'CABLE/'), 'CHROME')), secs: CH.IDENT_S, what: 'IDENT ' + t };
};
// what comes next: the ident when the hour has turned (and at the start), else an ad after each song, else a song
const nextKind = ms => {
  const st = CH.st(), hr = Math.floor(ms / 3600000);
  if (st.hour !== hr) { st.hour = hr; return 'ident'; }
  return st.phase === 'song' ? 'ad' : 'song';
};
const play = (song) => {
  if (V.playing && V.playing() && M.stop) M.stop();
  window.S88Doc.load(song); // (not undoable, and the history cleared: a night's songs are not undo steps)
  U.arrange.at = 0;
  if (M.flush) M.flush(); if (M.locate) M.locate({ bar: 0 });
  V.transport('PLAY');
};
// the next slot started (its song made, then played); `now` the screen's clock in ms
CH.next = async now => {
  const st = CH.st(); if (!st.on || st.making) return;
  const ms = CH.wall(), kind = nextKind(ms), n = ++st.n;
  st.making = 1;
  try {
    const it = await make(kind, n);
    if (!st.on) return;
    play(it.song);
    st.phase = kind; st.until = now + it.secs * 1000; st.fails = 0;
    log(clock(ms) + ' ' + it.what);
  } catch (e) {
    // a slot that cannot be made is passed over: the next one tried in a few seconds
    st.phase = kind; st.until = now + 3000; st.fails++;
    log(clock(ms) + ' (' + kind + ' passed over: ' + String(e && e.message || e).slice(0, 60) + ')');
  } finally { st.making = 0; }
  CH.crawl = { text: CH.crawlText(ms), speed: 32, bg: 0x018, fg: 0xFF0 };
};
// every frame of the screen: on to the next slot once this one has run its time
CH.step = now => {
  const st = CH.st();
  if (!st.on || st.making || now < st.until) return false;
  CH.next(now);
  return true;
};
CH.start = now => {
  const st = CH.st(); if (st.on) return;
  st.kept = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
  st.on = 1; st.phase = ''; st.until = 0; st.hour = -1; st.log = []; st.fails = 0;
  log(clock(CH.wall()) + ' SIGN ON');
  if (vid.state === 'OFF') vid.load();
  return CH.next(now);
};
CH.stop = () => {
  const st = CH.st(); if (!st.on) return;
  st.on = 0; st.phase = ''; CH.crawl = null;
  if (V.playing && V.playing()) V.transport('STOP');
  if (st.kept) { window.S88Doc.load(JSON.parse(st.kept)); st.kept = null; }
};
})();
