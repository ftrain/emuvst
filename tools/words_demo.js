// The demo songs' words (docs/STELLATE88.md 21.x "Words"): every lyric put onto its notes (the screen's and the engine's
// migration, ui/os/doc/schema.js S.flowLyrics), CHANT BEAT's singers in church Latin, and HYMN: four singers, one tune,
// three verses. Its soprano carries the words, its line a SUB of three variants (the same notes, other words: verse 1, 2
// and 3 on the three times round); the alto, tenor and bass sing the soprano's words by time (wordsFrom); the organ's
// own SUB rests in the first verse. tools/make_songs.js applies this after it writes; run alone it rewrites ui/songs:
//   node tools/words_demo.js
'use strict';
const fs = require('fs'), path = require('path');
const UI = path.join(__dirname, '..', 'ui'), OUT = process.env.S88_SONGS_OUT || path.join(UI, 'songs'); // (as make_songs.js: S88_SONGS_OUT for tools/check_songs.js)
if (!global.window) global.window = {};
if (!window.S88) require(path.join(UI, 'model.js'));
const SM = require(path.join(UI, 'os', 'doc', 'schema.js')), S = SM.build ? SM.build(window.S88) : SM;
const clone = o => JSON.parse(JSON.stringify(o));
const read = f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
const write = (f, s) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(s));

// ---- HYMN: CHOIR's chorale at an eighth a step, the whole tune one pattern of 64 steps (8 bars)
function hymn(choir) {
  const H = [ // [sixteenth, length, S, A, T, B], as CHOIR (tools/make_songs.js)
    [0, 8, 69, 65, 60, 53], [8, 4, 70, 65, 62, 50], [12, 4, 72, 65, 57, 53], [16, 8, 72, 67, 60, 48], [24, 8, 70, 67, 64, 48],
    [32, 8, 69, 65, 60, 53], [40, 4, 67, 64, 60, 52], [44, 4, 65, 62, 57, 50], [48, 16, 67, 64, 60, 48],
    [64, 8, 72, 69, 65, 53], [72, 4, 74, 70, 65, 46], [76, 4, 72, 69, 64, 48], [80, 8, 70, 67, 62, 43], [88, 8, 69, 65, 60, 45],
    [96, 8, 67, 62, 58, 46], [104, 4, 69, 65, 60, 48], [108, 4, 67, 64, 58, 48], [112, 16, 65, 60, 57, 41],
  ];
  // three verses, a syllable a note (18 notes: two lines of nine)
  const VERSES = [
    'glo-ry be to the light of the day and we sing till the mor-ning comes home',
    'ri-ver car-ry me o-ver the sea hal-le-lu-jah the stars are a-wake',
    'eve-ning falls on the ci-ty of stone a-men a-men and the choir sings on',
  ].map(v => v.split(' ').flatMap(w => { const p = w.split('-'); return p.map((x, k) => x + (k < p.length - 1 ? '-' : '')); }));
  VERSES.forEach((v, k) => { if (v.length !== H.length) throw new Error('verse ' + (k + 1) + ' has ' + v.length + ' syllables, not ' + H.length); });
  const note = (h, n, v, w) => Object.assign({ s: h[0] / 2, n, l: h[1] / 2, v, p: 100, c: 0, r: 1, o: 0, g: 0, a: 0 }, w ? { w } : {});
  const s = clone(choir);
  s.name = 'HYMN';
  s.id = 'demo-hymn';
  s.tracks.forEach((t, i) => {
    t.div = 0; t.lyric = ''; t.word = 0;
    if (i < 4) {
      const line = H.map((h, k) => note(h, h[2 + i], 84 + (k % 2) * 6, i === 0 ? VERSES[0][k] : undefined));
      const p = { name: 'HYMN', len: 64, notes: line, mangles: [], lanes: [] };
      if (i === 0) p.subs = [{ s: 0, len: 64, lo: 0, hi: 127, sel: 0, vars: [{ rep: 1, notes: [] }].concat([1, 2].map(k => ({ rep: 1, notes: H.map((h, j) => note(h, h[2], 84 + (j % 2) * 6, VERSES[k][j])) }))) }];
      else t.wordsFrom = 0;
      t.patterns = [p];
    } else { // the organ: silent in the first verse, its bed in the second and third
      const bed = H.flatMap(h => [h[5] + 12, h[4]].map(n => note(h, n, 70)));
      t.patterns = [{ name: 'BED', len: 64, notes: [], mangles: [], lanes: [], subs: [{ s: 0, len: 64, lo: 0, hi: 127, sel: 0, vars: [{ rep: 1, notes: [] }, { rep: 1, notes: bed }, { rep: 1, notes: clone(bed) }] }] }];
    }
    t.cur = 0;
  });
  s.scenes = [{ id: 's1', name: 'HYMN', color: 'PINK', pats: [0, 0, 0, 0, 0], prog: s.scenes[0].prog }];
  s.sections = [{ scene: 's1', bars: 24 }];
  s.curScene = 0;
  return s;
}

function apply() {
  const idx = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8'));
  for (const e of idx) {
    if (e.file === 'hymn.json') continue;
    const s = read(e.file);
    if (e.file === 'chant-beat.json') s.tracks.forEach(t => { if (t.lyric && t.patch && (t.patch.ops || []).some(o => o.type === 'VOICE')) t.lang = 'LA'; });
    S.chordWords(S.flowLyrics(s)); // (a chord: its word on the top note, the chord sharing it)
    write(e.file, s);
  }
  const h = hymn(read('choir.json'));
  write('hymn.json', h);
  const bars = 24, secs = Math.round(bars * 4 * 60 / h.bpm);
  const entry = { file: 'hymn.json', name: 'HYMN', kind: 'showcase', about: 'Words on the notes: one tune, three verses (a SUB of three variants on the soprano), the alto, tenor and bass singing the soprano\'s words, the organ in from the second verse.',
    bpm: h.bpm, bars, length: Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'), tracks: h.tracks.length };
  const at = idx.findIndex(e => e.file === 'hymn.json');
  if (at >= 0) idx[at] = entry; else idx.splice(idx.findIndex(e => e.file === 'choir.json') + 1, 0, entry);
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(idx, null, 1));
  console.log('words: the lyrics on the notes, CHANT BEAT in Latin, HYMN written');
}
module.exports = { apply, hymn };
if (require.main === module) apply();
