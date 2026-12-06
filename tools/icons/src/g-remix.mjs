// The REMIX pads, sixteen pixels, each a thing you can tell from the others across the room: a rubber stamp
// (STUTTER), a snail (SLOWDOWN), a rocket (SPEED UP), a minim (HALF TIME), two semiquavers (DOUBLE TIME), a U-turn
// sign (REVERSE), two playing cards (SHUFFLE), a record (SCRATCH), a garden gate (GATE), a wall of bricks rising
// (BUILD), a megaphone calling out (ECHO OUT), a funnel letting a drop through (FILTER DROP), a robot (AUTO REMIX).
import { along } from './b-notes.mjs';

export const icons = {
  'rx:STUTTER': { is: 'a rubber stamp and its prints: the same slice again and again',
    16: P => P.disc(8, 2.5, 2.2, 'n').rect(7, 4, 2, 3, 'n').rect(2.5, 6.5, 11, 3, 'n').rect(2.5, 9.5, 11, 1.5, 'r').outline().rect(1, 13, 3, 3, 'E').rect(6.5, 13, 3, 3, 'E').rect(12, 13, 3, 3, 'E'),
    12: P => P.disc(6, 1.8, 1.6, 'n').rect(5, 3, 2, 2, 'n').rect(1.5, 5, 9, 2, 'n').rect(1.5, 7, 9, 1.5, 'r').outline().rect(1, 10, 2, 2, 'E').rect(5, 10, 2, 2, 'E').rect(9, 10, 2, 2, 'E') },
  'rx:SLOWDOWN': { is: 'a snail: it slows to a halt',
    16: P => P.rect(0.5, 11, 14, 3, 'e').disc(9, 7, 5.2, 'n').bar(2, 11, 1, 6, 1.2, 'e').bar(3.5, 11, 4, 6, 1.2, 'e').outline()
      .ring(9, 7, 3.2, 1, '#', 0, 5.5).px(9, 7, '#').px(0, 5, '#').px(4, 5, '#') },
  'rx:SPEED UP': { is: 'a rocket: it winds up and takes off',
    16: P => { along(P, 2, 14, 14.5, 1.5, [[0.18, 0.72, 5, 'm'], [0.72, 1, 5, 'r', 0.1]]);
      along(P, 0.5, 11, 5, 15.5, [[0, 1, 2.5, 'r']]); P.outline(); along(P, 0, 16, 4, 12, [[0, 1, 2, 'y']]); P.px(0, 15, 'O').px(1, 14, 'O');
      return P.disc(9.5, 6.5, 1.6, 'b'); } },
  'rx:HALF TIME': { is: 'a minim: each beat held twice as long',
    16: P => P.ell(6, 12, 4.6, 3.2, 'w').rect(9, 1, 2, 11, 'K').outline().ell(6, 12, 2.4, 1.3, '#') },
  'rx:DOUBLE TIME': { is: 'two semiquavers beamed: twice as many beats',
    16: P => P.ell(3.5, 13, 3, 2.2, 'K').ell(11.5, 13, 3, 2.2, 'K').rect(5.5, 2, 1.5, 11, 'K').rect(13.5, 2, 1.5, 11, 'K').rect(5.5, 1, 9.5, 2, 'K').rect(5.5, 5, 9.5, 2, 'K').outline().ell(3.5, 13, 3, 2.2, 'd').ell(11.5, 13, 3, 2.2, 'd') },
  'rx:REVERSE': { is: 'a U-turn sign: backwards',
    16: P => P.disc(8, 8, 7.1, 'b').outline().rect(4, 3, 7, 2, 'W').rect(9, 3, 2, 9, 'W').rect(4, 3, 2, 4, 'W').rect(2, 7, 6, 1, 'W').rect(3, 8, 4, 1, 'W').rect(4, 9, 2, 1, 'W').px(4, 3, 'b').px(10, 3, 'b') },
  'rx:SHUFFLE': { is: 'two playing cards: the slices dealt in another order',
    16: P => P.poly([[0.5, 4], [6.5, 0.5], [11, 9], [5, 12.5]], 'r').outline().rect(6, 3, 9.5, 12.8, '#').rect(7, 4, 7.5, 10.8, 'w')
      .bits(8, 6, ['.R.R.', 'RRRRR', 'RRRRR', '.RRR.', '..R..']) },
  'rx:SCRATCH': { is: 'a record under the needle: back and forth by hand',
    16: P => P.disc(7, 8.5, 7, 'd').outline().ring(7, 8.5, 5.4, 1, 'G').disc(7, 8.5, 2.5, 'r').px(7, 8, 'W').bar(15, 0.5, 10, 6, 1.6, 'm').rect(9, 5, 2, 2, 'm').outline('#').disc(7, 8.5, 2.5, 'r').px(7, 8, 'W') },
  'rx:GATE': { is: 'a garden gate: open, shut, open, in time',
    16: P => { P.rect(0.5, 2, 2.5, 13.5, 'n').rect(13, 2, 2.5, 13.5, 'n'); for (const x of [4, 7, 10]) P.poly([[x, 3.5], [x + 1, 2], [x + 2, 3.5], [x + 2, 14], [x, 14]], 'w'); return P.rect(3, 5, 10, 2, 'w').rect(3, 10, 10, 2, 'w').outline(); } },
  'rx:BUILD': { is: 'a wall of bricks rising: the build to the drop',
    16: P => { P.poly([[0.5, 15.5], [0.5, 11.5], [5, 11.5], [5, 7.5], [10, 7.5], [10, 3.5], [15.5, 3.5], [15.5, 15.5]], 'r').outline();
      for (const y of [7, 11]) P.rect(0, y, 16, 1, '#'); for (const [x, y] of [[3, 12], [8, 12], [13, 12], [6, 8], [11, 8], [13, 4]]) P.rect(x, y, 1, 3, '#'); return P.rect(0, 11, 1, 1, '.').rect(0, 7, 5, 1, '.').rect(0, 3, 10, 1, '.').outline(); } },
  'rx:ECHO OUT': { is: 'a megaphone calling out, the echoes fading',
    16: P => P.rect(0.5, 6, 2.5, 4, 'm').poly([[3, 6], [8, 2], [8, 14], [3, 10]], 'y').outline().ring(7, 8, 4.8, 1.4, 'K', -0.8 + 2 * Math.PI, 7).ring(7, 8, 4.8, 1.4, 'K', 0, 0.8)
      .ring(7, 8, 7, 1.4, 'G', -0.75 + 2 * Math.PI, 7).ring(7, 8, 7, 1.4, 'G', 0, 0.75).ring(7, 8, 9.2, 1.4, 'S', -0.7 + 2 * Math.PI, 7).ring(7, 8, 9.2, 1.4, 'S', 0, 0.7) },
  'rx:FILTER DROP': { is: 'a funnel letting a drop through: the filter closes, then the drop',
    16: P => P.poly([[0.5, 1], [13.5, 1], [8, 7], [8, 9], [6, 9], [6, 7]], 'o').outline().ell(7, 1.5, 6, 1, 'K').poly([[7, 10], [9, 13], [7, 15.5], [5, 13]], 'b').disc(7, 13.4, 2.2, 'b').outline() },
  'rx:AUTO REMIX': { is: 'a robot: the machine remixes by itself',
    16: P => P.rect(2, 5, 12, 9, 'm').rect(7, 2, 2, 3, 'd').rect(0.5, 8, 1.5, 3, 'd').rect(14, 8, 1.5, 3, 'd').outline().disc(8, 1.5, 1.5, 'r').outline()
      .rect(4, 7, 3, 2, 'A').rect(9, 7, 3, 2, 'A').rect(5, 11, 6, 1, '#').px(6, 11, 'M').px(8, 11, 'M') },
};
