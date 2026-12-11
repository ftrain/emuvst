// The TRANSITION pads (REMIX in the code), sixteen pixels (one clear all round), each a thing you can tell from the others across the room: a
// rubber stamp (STUTTER), a snail (SLOWDOWN), a rocket on its fins (SPEED UP), a minim (HALF TIME), two semiquavers (DOUBLE
// TIME), a U-turn sign (REVERSE), two playing cards (SHUFFLE), a record (SCRATCH), a garden gate (GATE), a wall of
// bricks rising (BUILD), a megaphone calling out (ECHO OUT), a funnel letting a drop through (FILTER DROP), a sixteenth note and its echoes (PICKUP), a robot
// (AUTO), a cleaver over its pieces (CHOPPER), a tape cut and put back in another order (SPLICER). Whole-pixel rects and rows of pixels.
export const icons = {
  'rx:STUTTER': { is: 'a rubber stamp and its prints: the same slice again and again',
    32: P => P.disc(16, 6, 3, 'n').rect(14, 9, 4, 4, 'n').rect(6, 13, 20, 4, 'n').rect(6, 17, 20, 3, 'r').outline()
      .rect(8, 15, 16, 1, 'B').px(15, 5, 'W').rect(4, 24, 6, 5, 'E').rect(13, 24, 6, 5, 'E').rect(22, 24, 6, 5, 'E'),
    16: P => P.rect(6, 2, 4, 2, 'n').rect(7, 4, 2, 2, 'n').rect(3, 6, 10, 2, 'n').rect(3, 8, 10, 2, 'r').outline()
      .rect(2, 12, 2, 2, 'E').rect(7, 12, 2, 2, 'E').rect(12, 12, 2, 2, 'E'),
    12: P => P.rect(4, 1, 4, 2, 'n').rect(5, 3, 2, 1, 'n').rect(1, 4, 10, 2, 'n').rect(1, 6, 10, 2, 'r').outline()
      .rect(1, 9, 2, 2, 'E').rect(5, 9, 2, 2, 'E').rect(9, 9, 2, 2, 'E') },
  'rx:SLOWDOWN': { is: 'a snail: it slows to a halt',
    32: P => P.rect(5, 22, 22, 4, 'e').rect(4, 13, 6, 10, 'e').disc(18, 14, 8, 'n').keyline('n').outline()
      .line(5, 12, 4, 7, '#').line(7, 12, 9, 7, '#').rect(3, 5, 2, 2, 'K').rect(9, 5, 2, 2, 'K').px(6, 16, 'K')
      .ring(18, 14, 5, 1, '#', 0, 5.5).ring(18, 14, 2, 1, '#', 3, 7),
    16: P => P.rect(2, 11, 12, 2, 'e').rect(2, 7, 3, 4, 'e').disc(9, 7, 4, 'n').keyline('n').outline()
      .pxs([[2, 4], [2, 5], [2, 6], [4, 4], [4, 5], [4, 6]], '#').pxs([[9, 5], [10, 5], [11, 6], [11, 7], [10, 8], [9, 8], [8, 7], [9, 7]], '#') },
  'rx:SPEED UP': { is: 'a rocket on its fins: it winds up and takes off',
    // the flame, the fins, the silver body with its porthole, the red nose, up to the right
    // standing on its fins: the red nose, the silver body with its porthole, the fins either side, the flame
    32: P => P.poly([[16, 3], [21, 9], [11, 9]], 'r').rect(11, 9, 10, 12, 'm').poly([[11, 14], [6, 20], [6, 24], [11, 21]], 'r').poly([[21, 14], [26, 20], [26, 24], [21, 21]], 'r')
      .rect(11, 21, 10, 3, 'r').outline().disc(16, 14, 3, 'U').ring(16, 14, 3, 1, '#').px(15, 13, 'W').rect(13, 25, 6, 2, 'O').rect(14, 27, 4, 2, 'J'),
    16: P => P.bits(2, 2, [
      '.....rr.....',
      '....rrrr....',
      '...rrrrrr...',
      '...mmmmmm...',
      '...mmmmmm...',
      '...mmmmmm...',
      'rr.mmmmmm.rr',
      'rr.mmmmmm.rr',
      'rr.rrrrrr.rr',
      'rr.rrrrrr.rr',
      '.....JJ.....']).outline().rect(7, 6, 2, 2, 'U').rect(7, 13, 2, 1, 'O') },
  'rx:HALF TIME': { is: 'a minim: each beat held twice as long',
    // the open head tilted, the stem up from its right
    lint: { weight: 'a minim is an open head and a stem: mostly air, like the other notes', uneven: 'a tilted oval with its hollow: a head, not a stroke' },
    32: P => P.ell(15.5, 23.5, 6.5, 4, 'w').ell(15.5, 23.5, 3.5, 1.5, '.').outline().rect(21, 4, 2, 19, 'K'),
    16: P => P.bits(3, 9, [
      '...wwwww.',
      '.wwwwwwww',
      'wwwwwwww.',
      '.wwwww...']).outline().rect(11, 2, 2, 8, 'K').pxs([[8, 10], [7, 11]], '#') },
  'rx:DOUBLE TIME': { is: 'two semiquavers beamed: twice as many beats',
    lint: { weight: 'two notes and their beams: mostly air, like the minim' },
    32: P => P.ell(8.5, 25, 4, 2.5, 'K').ell(22.5, 23, 4, 2.5, 'K').rect(11, 6, 2, 19, 'K').rect(25, 4, 2, 19, 'K')
      .poly([[11, 6], [27, 4], [27, 7], [11, 9]], 'K').poly([[11, 11], [27, 9], [27, 12], [11, 14]], 'K'),
    16: P => P.bits(2, 2, [
      '...KKKKKKKKK',
      '...KKKKKKKKK',
      '...KK.....KK',
      '...KKKKKKKKK',
      '...KKKKKKKKK',
      '...KK.....KK',
      '...KK.....KK',
      '...KK.....KK',
      '..KKK....KKK',
      '.KKKK...KKKK',
      'KKKK...KKKK.',
      'KKK....KKK..']) },
  'rx:REVERSE': { is: 'a U-turn sign: backwards',
    // up the right, over the top, down the left to the arrowhead
    32: P => P.disc(16, 16, 13, 'b').outline().rect(19, 11, 3, 14, 'W').rect(12, 8, 8, 3, 'W').rect(19, 9, 2, 2, 'W').rect(10, 10, 3, 7, 'W').px(11, 9, 'W')
      .poly([[6, 17], [17, 17], [11.5, 23]], 'W'),
    16: P => P.disc(8, 8, 6, 'b').outline().bits(3, 4, [
      '   WWWWW ',
      '  WWWWWWW',
      '  WW   WW',
      '  WW   WW',
      '  WW   WW',
      'WWWWWW WW',
      ' WWWW  WW',
      '  WW   WW',
      '       WW']) },
  'rx:SHUFFLE': { is: 'two playing cards: the slices dealt in another order',
    32: P => { P.rect(4, 3, 13, 18, 'r').outline(); for (let y = 6; y < 19; y += 3) P.rect(6, y, 9, 1, 'R');
      return P.rect(12, 9, 15, 20, 'w').keyline('w').outline().bits(14, 14, [' RRR   RRR ', 'RRRRR RRRRR', 'RRRRRRRRRRR', 'RRRRRRRRRRR', ' RRRRRRRRR ', '  RRRRRRR  ', '   RRRRR   ', '    RRR    ', '     R     '])
        .rect(14, 11, 2, 2, 'R').rect(23, 25, 2, 2, 'R'); },
    16: P => P.rect(2, 2, 7, 9, 'r').outline().rect(6, 5, 8, 9, 'w').keyline('w').bits(7, 7, [
      ' R R ',
      'RRRRR',
      'RRRRR',
      ' RRR ',
      '  R  ']) },
  'rx:SCRATCH': { is: 'a record under the needle: back and forth by hand',
    32: P => P.disc(14, 17, 11, 'd').outline().ring(14, 17, 9, 1, 'G').ring(14, 17, 6, 1, 'G').disc(14, 17, 3, 'r').rect(13, 16, 2, 2, 'K')
      .disc(26, 6, 2, 'm').outline().line(25, 8, 20, 13, '#').rect(17, 13, 3, 3, 'S'),
    16: P => P.disc(7, 9, 5, 'd').outline().disc(7, 9, 2, 'r').line(13, 2, 10, 5, '#').rect(9, 5, 2, 2, 'S') },
  'rx:GATE': { is: 'a garden gate between its posts: open, shut, open, in time',
    // two posts, the gate between them: two pickets on two rails
    32: P => P.rect(3, 3, 4, 26, 'n').rect(25, 3, 4, 26, 'n').poly([[8, 8], [10.5, 5], [13, 8]], 'w').rect(8, 8, 5, 19, 'w').poly([[14, 8], [16, 5], [18, 8]], 'w').rect(14, 8, 4, 19, 'w')
      .poly([[19, 8], [21.5, 5], [24, 8]], 'w').rect(19, 8, 5, 19, 'w').rect(8, 10, 16, 3, 'w').rect(8, 20, 16, 3, 'w').outline().rect(3, 3, 4, 1, 'B').rect(25, 3, 4, 1, 'B'),
    16: P => P.rect(2, 2, 2, 12, 'n').rect(11, 2, 2, 12, 'n').rect(5, 3, 2, 10, 'w').rect(8, 3, 2, 10, 'w').rect(5, 5, 5, 2, 'w').rect(5, 10, 5, 2, 'w').outline() },
  'rx:BUILD': { is: 'a wall of bricks rising: the build to the drop',
    32: P => { P.rect(3, 21, 8, 8, 'r').rect(11, 13, 8, 16, 'r').rect(19, 4, 10, 25, 'r').outline();
      const lines = [[8, 19], [12, 19], [16, 11], [20, 11], [24, 3]]; for (const [y, x0] of lines) P.rect(x0, y, 29 - x0, 1, '#');
      [[5, 7], [9, 11], [13, 15], [17, 19], [21, 23], [25, 28]].forEach(([a, b], k) => { for (const x of k % 2 ? [7, 15, 23] : [10, 18, 26]) if (P.get(x, a) === 'r') P.rect(x, a, 1, b - a + 1, '#'); });
      return P; },
    16: P => P.rect(2, 9, 4, 5, 'r').rect(6, 6, 4, 8, 'r').rect(10, 3, 4, 11, 'r').outline()
      .rect(2, 11, 12, 1, '#').rect(6, 8, 8, 1, '#').rect(10, 5, 4, 1, '#')
      .rect(5, 12, 1, 2, '#').rect(9, 12, 1, 2, '#').rect(7, 9, 1, 2, '#').rect(11, 9, 1, 2, '#').rect(9, 6, 1, 2, '#') },
  'rx:ECHO OUT': { is: 'a megaphone calling out, the echoes fading',
    32: P => P.rect(4, 12, 4, 8, 'm').poly([[8, 12], [19, 5], [19, 27], [8, 20]], 'y').rect(19, 4, 2, 24, 'o').outline()
      .ring(17, 16, 8, 1, '#', -0.7 + 2 * Math.PI, 7).ring(17, 16, 8, 1, '#', 0, 0.7).ring(17, 16, 10, 1, 'G', -0.75 + 2 * Math.PI, 7).ring(17, 16, 10, 1, 'G', 0, 0.75)
      .ring(17, 16, 12, 1, 'S', -0.75 + 2 * Math.PI, 7).ring(17, 16, 12, 1, 'S', 0, 0.75),
    16: P => P.rect(2, 6, 2, 4, 'm').bits(4, 2, [
      '....y',
      '...yy',
      '..yyy',
      '.yyyy',
      'yyyyy',
      'yyyyy',
      'yyyyy',
      'yyyyy',
      '.yyyy',
      '..yyy',
      '...yy',
      '....y']).outline().pxs([[11, 5], [12, 6], [12, 7], [12, 8], [12, 9], [11, 10]], '#').pxs([[13, 4], [14, 5], [14, 6], [14, 7], [14, 8], [14, 9], [14, 10], [13, 11]], 'G') },
  'rx:FILTER DROP': { is: 'a funnel letting a drop through: the filter closes, then the drop',
    32: P => P.poly([[3, 3], [29, 3], [18, 15], [18, 18], [14, 18], [14, 15]], 'o').bits(12, 21, ['...bb...', '..bbbb..', '.bbbbbb.', 'bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb', '.bbbbbb.', '..bbbb..']).outline()
      .rect(3, 3, 26, 1, 'B').px(14, 24, 'W'),
    16: P => { for (let j = 0; j < 5; ++j) P.rect(2 + j, 2 + j, 12 - 2 * j, 1, 'o');
      return P.rect(7, 7, 2, 2, 'o').bits(6, 10, ['.bb.', 'bbbb', 'bbbb', '.bb.']).outline().rect(2, 2, 12, 1, 'B'); } },
  'rx:PICKUP': { is: 'a sixteenth note and its echoes, each fainter: the bar\'s last 1/16 echoed',
    32: P => P.disc(8, 22, 6, 'y').rect(11, 4, 4, 18, 'y').rect(15, 4, 8, 4, 'y').rect(15, 11, 8, 4, 'y').outline()
      .disc(20, 25, 4, 'G').outline().disc(26, 25, 2, 'S').px(7, 20, 'W').shift(1, 0),
    16: P => P.disc(4, 12, 2, 'y').rect(5, 2, 2, 10, 'y').rect(7, 2, 3, 2, 'y').rect(7, 5, 3, 2, 'y').outline()
      .rect(10, 11, 2, 2, 'G').rect(13, 11, 2, 2, 'S') },
  'rx:AUTO REMIX': { is: 'a robot: the machine picks the transition by itself',
    32: P => P.rect(6, 10, 20, 17, 'm').rect(15, 8, 2, 2, 'd').rect(14, 5, 4, 3, 'r').rect(3, 14, 3, 7, 'd').rect(26, 14, 3, 7, 'd').outline()
      .rect(9, 14, 5, 4, 'K').rect(10, 15, 3, 2, 'A').rect(18, 14, 5, 4, 'K').rect(19, 15, 3, 2, 'A').rect(10, 21, 12, 3, 'K')
      .pxs([[12, 22], [14, 22], [16, 22], [18, 22], [20, 22]], 'S').pxs([[8, 12], [23, 12], [8, 24], [23, 24]], 'S'),
    16: P => P.rect(4, 5, 8, 8, 'm').rect(2, 7, 2, 3, 'd').rect(12, 7, 2, 3, 'd').rect(7, 3, 2, 2, 'd').outline().rect(7, 2, 2, 1, 'E')
      .rect(5, 7, 2, 2, 'A').rect(9, 7, 2, 2, 'A').rect(6, 10, 4, 1, '#') },
  'rx:CHOPPER': { is: 'a cleaver over the pieces it cut: the mix chopped on the grid',
    32: P => P.rect(4, 4, 17, 12, 'm').rect(21, 8, 8, 4, 'n').outline().rect(4, 15, 17, 1, 'W').px(7, 7, 'W').disc(17, 8, 1, '#')
      .rect(3, 22, 6, 6, 'r').rect(10, 22, 4, 6, 'r').rect(15, 22, 6, 6, 'r').rect(22, 22, 7, 6, 'r').outline(),
    16: P => P.rect(2, 2, 8, 6, 'm').rect(10, 4, 4, 2, 'n').outline().px(8, 3, '#')
      .rect(2, 11, 3, 3, 'r').rect(6, 11, 2, 3, 'r').rect(9, 11, 2, 3, 'r').rect(12, 11, 2, 3, 'r').outline() },
  'rx:SPLICER': { is: 'a strip of tape cut into slices and put back in another order',
    32: P => P.rect(3, 4, 6, 8, 'y').rect(10, 4, 6, 8, 'b').rect(17, 4, 5, 8, 'r').rect(23, 4, 6, 8, 'o').outline()
      .rect(3, 20, 6, 8, 'y').rect(10, 20, 6, 8, 'o').rect(17, 20, 5, 8, 'r').rect(23, 20, 6, 8, 'b').outline()
      .line(12, 14, 19, 18, '#').line(19, 14, 12, 18, '#'),
    16: P => P.rect(2, 2, 3, 4, 'y').rect(6, 2, 3, 4, 'b').rect(10, 2, 4, 4, 'r').outline()
      .rect(2, 10, 4, 4, 'r').rect(7, 10, 3, 4, 'y').rect(11, 10, 3, 4, 'b').outline() },
};
