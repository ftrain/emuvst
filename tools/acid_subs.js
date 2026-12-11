// ACID JAM's SUBs (docs/STELLATE88.md section 19): the second bar of the ACID track's ANSWER and the hats of the drums' FULL
// (its second half bar) change as the pattern loops. Neither plays in the song's first 8 bars, so its golden render
// (tests/golden/songs.txt) stays as it was. tools/make_songs.js applies this to the song it writes; run alone, it puts them into
// ui/songs/acid-jam.json as it is (nothing else in the file changes):
//   node tools/acid_subs.js
'use strict';
const fs = require('fs'), path = require('path');
// a note, steps and rows from the SUB's corner
const N = (s, n, l, v, o = {}) => Object.assign({ s, n, l, v, p: 100, c: 0, r: 1, o: 0 }, o);
const acc = { a: 1 }, gl = { g: 1 }, both = { a: 1, g: 1 };

function acidSubs(song) {
  const drums = song.tracks.find(t => t.name === 'DRUMS'), bass = song.tracks.find(t => t.name === 'ACID');
  const full = drums && drums.patterns.find(p => p.name === 'FULL'), answer = bass && bass.patterns.find(p => p.name === 'ANSWER');
  if (!full || !answer) throw new Error('ACID JAM has no FULL drums or ANSWER ACID');
  // the hats (CLUB HAT and CLUB OPEN, the fourth and fifth pads: rows 3 and 4) of the second half bar: A as written, twice; then a
  // run of sixteenths, the open hat on the offbeats, and a gap before the next bar
  full.subs = [{ s: 8, len: 8, lo: 3, hi: 4, sel: 0, vars: [
    { rep: 2, notes: [] },
    { rep: 1, notes: [0, 1, 2, 3, 4, 5, 6, 7].map(s => N(s, 0, 1, s % 2 ? 70 : 100, s === 6 ? acc : {})) },
    { rep: 1, notes: [N(0, 0, 1, 78), N(2, 1, 1, 110), N(4, 0, 1, 78), N(6, 1, 1, 110, acc)] },
    { rep: 1, notes: [N(0, 0, 1, 90), N(1, 0, 1, 122, acc), N(7, 1, 1, 104)] },
  ] }];
  // the ACID track's ANSWER, its second bar (steps 17..32, C2 to G3): A as written, then a climb, the bottom, and a scream;
  // an 8-bar section hears all four
  answer.subs = [{ s: 16, len: 16, lo: 36, hi: 55, sel: 0, vars: [
    { rep: 1, notes: [] },
    { rep: 1, notes: [N(0, 12, 1, 120, acc), N(1, 12, 1, 96), N(2, 15, 2, 96, gl), N(4, 19, 1, 120, both), N(5, 17, 1, 96), N(6, 15, 1, 96, gl), N(7, 12, 1, 96),
      N(8, 0, 1, 120, acc), N(10, 12, 1, 96), N(11, 10, 2, 96, gl), N(14, 7, 2, 120, both)] },
    { rep: 1, notes: [N(0, 0, 2, 120, acc), N(3, 0, 1, 96), N(4, 3, 1, 96, gl), N(5, 0, 1, 96), N(6, 7, 2, 120, both), N(8, 0, 1, 120, acc), N(9, 0, 1, 96),
      N(11, 12, 2, 96, gl), N(13, 10, 1, 96), N(14, 7, 2, 96, gl)] },
    { rep: 1, notes: [N(2, 10, 1, 120, acc), N(3, 12, 3, 96, gl), N(8, 19, 2, 120, both), N(10, 17, 1, 96, gl), N(12, 15, 4, 96, gl)] },
  ] }];
  return song;
}
module.exports = acidSubs;

if (require.main === module) {
  const f = path.join(__dirname, '..', 'ui', 'songs', 'acid-jam.json');
  const song = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(f, JSON.stringify(acidSubs(song)));
  console.log('acid-jam.json: SUBs on FULL (the hats) and ANSWER (the ACID track)');
}
