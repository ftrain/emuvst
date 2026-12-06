// The pages (the tabs along the top) and the track kinds, twelve pixels. A page is the thing you work on there:
// ARRANGE the clips on their lanes, NOTES a pair of quavers, SOUND the ISD-88 chip, TABLE a stack of wave cards,
// MOD a patch cable, SAMPLE a cassette, VOICE a microphone, MANGLE a mangle (the wringer), MIX three faders, BAND a
// star chart, FILES a box of floppies. Track kinds: POLY a chord of three notes, MONO one note, DRUMS a drum.
import { sin, saw, tri } from '../pen.mjs';

const quaver = (P, x, ch) => P.ell(x + 1.5, 9.3, 2, 1.6, ch).rect(x + 2.5, 2, 1, 7, ch);

export const icons = {
  pSong: { is: 'clips laid out on their lanes: the arrangement',
    12: P => P.rect(1, 1, 6, 2, 'o').rect(8, 1, 3, 2, 'o').rect(3, 4, 8, 2, 'b').rect(1, 7, 3, 2, 'g').rect(5, 7, 6, 2, 'g').outline().rect(0, 10, 12, 1, '.').rect(7, 0, 1, 11, '#').rect(0, 3, 12, 1, '#').rect(0, 6, 12, 1, '#') },
  pPattern: { is: 'two quavers, beamed: the notes',
    12: P => P.ell(3, 9.4, 2.3, 1.7, 'v').ell(9, 8.4, 2.3, 1.7, 'v').rect(4.5, 2.5, 1.4, 7, 'v').rect(10.5, 1.5, 1.4, 7, 'v').poly([[4.5, 1.5], [11.9, 0.5], [11.9, 2.6], [4.5, 3.6]], 'v').outline() },
  pSound: { is: 'the ISD-88 sound chip, on its legs',
    12: P => { P.rect(1, 3, 10, 6, 'd'); for (const x of [2, 4, 6, 8]) { P.rect(x + 0.5, 1, 1, 2, 'M'); P.rect(x + 0.5, 9, 1, 2, 'M'); } P.outline().rect(1, 5, 1, 2, '#'); return P.px(3, 4, 'W').rect(5, 6, 5, 1, 'G'); } },
  pTable: { is: 'a stack of wave cards: the wavetables', 12: 'oTABLE' },
  pMod: { is: 'a jack plug on its patch cord: modulation',
    12: P => P.bars([[1, 11.5], [1.4, 8.5], [3.5, 6]], 1.7, 'y').rect(3, 4, 3, 4, 'r').rect(6, 5, 3, 2, 'm').outline().rect(9, 5, 2, 2, '#') },
  pSample: { is: 'a cassette: the samples', 12: 'oSAMPLE' },
  pVoice: { is: 'a microphone: the singer',
    12: P => P.ell(6, 3.8, 3.2, 3.5, 'm').rect(5, 7, 2, 3, 'd').rect(3, 10, 6, 1.5, 'd').outline().rect(4, 3, 4, 1, 'G').rect(4, 5, 4, 1, 'G') },
  pMangle: { is: 'eggs scrambled in a pan: the notes stirred into a new shape',
    12: P => P.disc(5, 6, 4.8, 'd').bar(8.6, 8.6, 11.6, 11.6, 1.8, 'n').outline().disc(5, 6, 3.4, 'K').pxs([[3, 4], [4, 4], [6, 4], [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [2, 6], [4, 6], [5, 6], [7, 6], [3, 7], [4, 7], [6, 7], [7, 7], [5, 8], [6, 8], [4, 3]], 'J').pxs([[5, 4], [6, 6], [3, 6], [5, 7]], 'W') },
  pMix: { is: 'three faders: the mixer',
    12: P => { for (const x of [2, 6, 10]) P.rect(x, 0, 1, 12, '#'); return P.rect(0.5, 7, 4, 2, 'm').rect(4.5, 2, 4, 2, 'm').rect(8.5, 5, 3, 2, 'm').outline().rect(1, 7, 3, 1, 'E').rect(5, 2, 3, 1, 'E').rect(9, 5, 2, 1, 'E'); } },
  pPerform: { is: 'four drum pads, one lit: play it live',
    12: P => P.rect(1, 1, 4, 4, 'm').rect(7, 1, 4, 4, 'o').rect(1, 7, 4, 4, 'm').rect(7, 7, 4, 4, 'm').outline().rect(0, 5, 12, 1, '.').rect(5, 0, 1, 12, '.').outline() },
  pBand: { is: 'a chart of the stars: the band, Stellate',
    12: P => P.rect(1, 1, 10, 10, 'k').outline().line(3, 8, 6, 3, 'U').line(6, 3, 9, 7, 'U').bits(2, 7, [' J ', 'JJJ', ' J ']).bits(5, 2, [' J ', 'JJJ', ' J ']).bits(8, 6, [' J ', 'JJJ', ' J ']) },
  pFiles: { is: 'a box of floppy disks: your songs',
    12: P => P.rect(2, 1, 4, 5, 'b').rect(6, 2, 4, 4, 'o').outline().rect(1, 6, 10, 5, 'n').outline().rect(3, 1, 2, 1, 'M').rect(7, 2, 2, 1, 'M').rect(3, 8, 6, 1, 'W') },
  mPOLY: { is: 'a keyboard lit blue: a poly track, chords',
    12: P => P.rect(1, 2, 10, 9, 'b').outline().rect(4, 7, 1, 4, '#').rect(8, 7, 1, 4, '#').rect(3, 2, 2, 5, 'K').rect(7, 2, 2, 5, 'K') },
  mMONO: { is: 'one note with its flag: a mono line',
    12: P => P.ell(4, 9, 3, 2, 'o').rect(6, 1, 1.6, 8, 'o').poly([[6, 1], [10, 4], [10, 7], [7.6, 4.5]], 'o').outline() },
  mDRUMS: { is: 'a snare drum: a drum track',
    12: P => P.rect(1, 4, 10, 6, 'r').ell(6, 10, 5, 1.5, 'r').ell(6, 4, 5, 1.6, 'w').outline().ell(6, 4, 5, 1.6, 'w').line(1, 7, 10, 7, 'W') },
};
void sin; void saw; void tri; void quaver;
