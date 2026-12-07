// The REMIX pads, sixteen pixels (one clear all round), each a thing you can tell from the others across the room: a
// rubber stamp (STUTTER), a snail (SLOWDOWN), a rocket on its fins (SPEED UP), a minim (HALF TIME), two semiquavers (DOUBLE
// TIME), a U-turn sign (REVERSE), two playing cards (SHUFFLE), a record (SCRATCH), a garden gate (GATE), a wall of
// bricks rising (BUILD), a megaphone calling out (ECHO OUT), a funnel letting a drop through (FILTER DROP), a robot
// (AUTO REMIX). Whole-pixel rects and rows of pixels.
export const icons = {
  'rx:STUTTER': { is: 'a rubber stamp and its prints: the same slice again and again',
    16: P => P.rect(6, 2, 4, 2, 'n').rect(7, 4, 2, 2, 'n').rect(3, 6, 10, 2, 'n').rect(3, 8, 10, 2, 'r').outline()
      .rect(2, 12, 2, 2, 'E').rect(7, 12, 2, 2, 'E').rect(12, 12, 2, 2, 'E'),
    12: P => P.rect(4, 1, 4, 2, 'n').rect(5, 3, 2, 1, 'n').rect(1, 4, 10, 2, 'n').rect(1, 6, 10, 2, 'r').outline()
      .rect(1, 9, 2, 2, 'E').rect(5, 9, 2, 2, 'E').rect(9, 9, 2, 2, 'E') },
  'rx:SLOWDOWN': { is: 'a snail: it slows to a halt',
    16: P => P.rect(2, 11, 12, 2, 'e').rect(2, 7, 3, 4, 'e').disc(9, 7, 4, 'n').keyline('n').outline()
      .pxs([[2, 4], [2, 5], [2, 6], [4, 4], [4, 5], [4, 6]], '#').pxs([[9, 5], [10, 5], [11, 6], [11, 7], [10, 8], [9, 8], [8, 7], [9, 7]], '#') },
  'rx:SPEED UP': { is: 'a rocket on its fins: it winds up and takes off',
    // the flame, the fins, the silver body with its porthole, the red nose, up to the right
    // standing on its fins: the red nose, the silver body with its porthole, the fins either side, the flame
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
    16: P => P.bits(3, 9, [
      '...wwwww.',
      '.wwwwwwww',
      'wwwwwwww.',
      '.wwwww...']).outline().rect(11, 2, 2, 8, 'K').pxs([[8, 10], [7, 11]], '#') },
  'rx:DOUBLE TIME': { is: 'two semiquavers beamed: twice as many beats',
    lint: { weight: 'two notes and their beams: mostly air, like the minim' },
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
    16: P => P.rect(2, 2, 7, 9, 'r').outline().rect(6, 5, 8, 9, 'w').keyline('w').bits(7, 7, [
      ' R R ',
      'RRRRR',
      'RRRRR',
      ' RRR ',
      '  R  ']) },
  'rx:SCRATCH': { is: 'a record under the needle: back and forth by hand',
    16: P => P.disc(7, 9, 5, 'd').outline().disc(7, 9, 2, 'r').line(13, 2, 10, 5, '#').rect(9, 5, 2, 2, 'S') },
  'rx:GATE': { is: 'a garden gate between its posts: open, shut, open, in time',
    // two posts, the gate between them: two pickets on two rails
    16: P => P.rect(2, 2, 2, 12, 'n').rect(11, 2, 2, 12, 'n').rect(5, 3, 2, 10, 'w').rect(8, 3, 2, 10, 'w').rect(5, 5, 5, 2, 'w').rect(5, 10, 5, 2, 'w').outline() },
  'rx:BUILD': { is: 'a wall of bricks rising: the build to the drop',
    16: P => P.rect(2, 9, 4, 5, 'r').rect(6, 6, 4, 8, 'r').rect(10, 3, 4, 11, 'r').outline()
      .rect(2, 11, 12, 1, '#').rect(6, 8, 8, 1, '#').rect(10, 5, 4, 1, '#')
      .rect(5, 12, 1, 2, '#').rect(9, 12, 1, 2, '#').rect(7, 9, 1, 2, '#').rect(11, 9, 1, 2, '#').rect(9, 6, 1, 2, '#') },
  'rx:ECHO OUT': { is: 'a megaphone calling out, the echoes fading',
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
    16: P => { for (let j = 0; j < 5; ++j) P.rect(2 + j, 2 + j, 12 - 2 * j, 1, 'o');
      return P.rect(7, 7, 2, 2, 'o').bits(6, 10, ['.bb.', 'bbbb', 'bbbb', '.bb.']).outline().rect(2, 2, 12, 1, 'B'); } },
  'rx:AUTO REMIX': { is: 'a robot: the machine remixes by itself',
    16: P => P.rect(4, 5, 8, 8, 'm').rect(2, 7, 2, 3, 'd').rect(12, 7, 2, 3, 'd').rect(7, 3, 2, 2, 'd').outline().rect(7, 2, 2, 1, 'E')
      .rect(5, 7, 2, 2, 'A').rect(9, 7, 2, 2, 'A').rect(6, 10, 4, 1, '#') },
};
