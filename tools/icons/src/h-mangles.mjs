// The mangles, twelve pixels: each generator or rewriter is a thing that does what it does to the notes. EUCLID beads
// spaced round a ring, GROOVE a record, ARP a harp, PROGRESSION a row of chord cards, ACID the smiley, THEME a
// songbird, FOLLOW footprints, SCALE the magnet, CHORD the chord, HARMONY two bells, STRUM a plectrum, OCTAVE a
// ladder, SLIDE the playground slide, VELOCITY a hammer, HUMANIZE a person, THIN scissors, ROLL drumsticks, ECHO a
// bouncing ball, DEVELOP a seedling. Drawn on the grid (tools/icons/pen.mjs), the organic ones placed by hand.
export const icons = {
  'mg:EUCLID': { is: 'five beads spaced evenly round a ring: a Euclidean rhythm',
    12: P => P.ring(6, 6, 5, 1, '#').bits(5, 1, ['rr', 'rr']).bits(9, 4, ['rr', 'rr']).bits(1, 4, ['rr', 'rr']).bits(8, 9, ['rr', 'rr']).bits(2, 9, ['rr', 'rr']).outline() },
  'mg:GROOVE': { is: 'a black record, its grooves catching the light: the groove of a genre',
    12: P => P.disc(6, 6, 5, 'K').outline().disc(6, 6, 2, 'r').pxs([[4, 2], [3, 3], [2, 4], [2, 5], [9, 6], [9, 7], [8, 8], [7, 9]], 'G') },
  'mg:ARP': { is: 'a harp: the notes of a chord one at a time',
    12: P => P.bits(1, 1, [
      'yyyyyyyy..',
      'yyyyyyyyyy',
      'yy.S.S.nnn',
      'yy.S.Snnn.',
      'yy.S.nnn..',
      'yy.Snnn...',
      'yy.nnn....',
      'yynnn.....',
      'yynn......',
      'yyy.......']).outline() },
  'mg:PROGRESSION': { is: 'a row of chord cards: a progression',
    12: P => P.rect(2, 2, 2, 8, 'w').rect(5, 2, 2, 8, 'w').rect(8, 2, 2, 8, 'w').outline().rect(2, 2, 2, 2, 'O').rect(5, 2, 2, 2, 'U').rect(8, 2, 2, 2, 'L') },
  'mg:ACID': { is: 'the acid smiley: an acid line', 12: P => P.disc(6, 6, 5.5, 'y').outline().rect(4, 3, 1, 3, '#').rect(7, 3, 1, 3, '#').pxs([[2, 7], [3, 8], [4, 9], [5, 9], [6, 9], [7, 9], [8, 8], [9, 7]], '#') },
  'mg:THEME': { is: 'a songbird: a theme to sing over the chords',
    12: P => P.bits(1, 1, [
      '.....yyy..',
      '....yyyyy.',
      'y...yyyyy.',
      'yy..yyyy..',
      'yyyyyyyyy.',
      '.yyyyyyyy.',
      '..yyyyyy..',
      '...yyyy...']).outline().pxs([[8, 3]], '#').pxs([[10, 3]], 'O').rect(4, 6, 3, 1, 'Y').pxs([[5, 10], [7, 10]], '#') },
  'mg:FOLLOW': { is: 'notes riding the chord line: transposes the notes to follow the chords', 12: 'follow', 24: 'follow@24' },
  'mg:SCALE': { is: 'a magnet: snaps the notes to the scale', 12: 'scale', 24: 'scale@24' },
  'mg:CHORD': { is: 'the chord: each note becomes a chord', 12: 'chord', 24: 'chord@24' },
  'mg:HARMONY': { is: 'two bells ringing together: a second voice a third away',
    12: P => P.bits(5, 1, ['..oo..', '.oooo.', '.oooo.', '.oooo.', 'oooooo']).outline()
      .bits(1, 4, ['..yy..', '.yyyy.', '.yyyy.', '.yyyy.', 'yyyyyy']).keyline('y').pxs([[4, 10], [8, 7]], '#') },
  'mg:STRUM': { is: 'a plectrum: the chord strummed', 12: P => P.poly([[1, 2], [11, 2], [10, 6], [6, 11], [2, 6]], 'r').outline().px(3, 3, 'W') },
  'mg:OCTAVE': { is: 'a ladder: up and down the octaves',
    12: P => P.rect(2, 1, 2, 10, 'n').rect(8, 1, 2, 10, 'n').rect(4, 2, 4, 2, 'n').rect(4, 5, 4, 2, 'n').rect(4, 8, 4, 2, 'n').outline() },
  'mg:SLIDE': { is: 'the playground slide: slides and accents, acid style', 12: 'slide', 24: 'slide@24' },
  'mg:VELOCITY': { is: 'a hammer: how hard each note is struck',
    12: P => P.rect(2, 1, 8, 3, 'd').rect(5, 4, 2, 7, 'n').outline() },
  'mg:HUMANIZE': { is: 'a person: loosened, like a human plays',
    12: P => P.disc(6, 3, 2, 's').rect(3, 6, 6, 1, 'b').rect(2, 7, 8, 4, 'b').outline() },
  'mg:THIN': { is: 'scissors: drops notes at random',
    12: P => P.bits(1, 1, [
      'mmm....mmm',
      '.mmm..mmm.',
      '..mmmmmm..',
      '...mmmm...',
      '....mm....',
      'rrr....rrr',
      'rrr....rrr',
      'rrr....rrr',
      'rrr....rrr']).outline() },
  'mg:ROLL': { is: 'two drumsticks side by side: notes into rolls',
    12: P => P.bits(2, 1, [
      '....WW..',
      '....nn..',
      '...nn.WW',
      '...nn.nn',
      '..nn.nn.',
      '..nn.nn.',
      '.nn.nn..',
      '.nn.nn..',
      'nn.nn...',
      'nn.nn...']).outline() },
  'mg:ECHO': { is: 'a bouncing ball, each bounce smaller: notes echoed as notes',
    12: P => P.disc(3, 3, 2, 'r').bits(6, 5, ['rrr', 'rrr', 'rrr']).bits(9, 9, ['rr', 'rr']).outline() },
  'mg:DEVELOP': { is: 'a seedling in its pot: the theme develops',
    12: P => P.bits(1, 1, [
      '.ggg..ggg.',
      'ggggDDgggg',
      '.gggDDggg.',
      '....DD....',
      'oooooooooo',
      'oooooooooo',
      '..........',
      '.oooooooo.',
      '..oooooo..',
      '...oooo...']).outline() },
};

// the 24s (LO-RES at two dots a pixel draws its 12-px icons with these), each drawn for 24, with more in it
const M24 = {
  EUCLID: P => { P.ring(12, 12, 8, 1, '#'); for (let k = 0; k < 5; ++k) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5; P.disc(Math.round((12 + Math.cos(a) * 7.5) * 2) / 2, Math.round((12 + Math.sin(a) * 7.5) * 2) / 2, 2.5, 'r'); } return P.outline(); },
  GROOVE: P => P.disc(12, 12, 10, 'K').outline().ring(12, 12, 8, 1, 'G', 3.5, 4.4).ring(12, 12, 6, 1, 'G', 3.6, 4.3).ring(12, 12, 8, 1, 'G', 0.4, 1.2).disc(12, 12, 3, 'r').rect(11, 11, 2, 2, 'K').rect(11, 10, 1, 1, 'W'),
  ARP: P => { P.rect(3, 3, 3, 19, 'y').poly([[5, 2], [21, 7], [21, 10], [5, 5]], 'y').poly([[5, 18], [21, 10], [21, 14], [5, 22]], 'n').outline();
    for (const x of [8, 11, 14, 17]) { const t = Math.ceil(5 + (x + 0.5 - 5) * 5 / 16) + 1, b = Math.floor(18 - (x + 0.5 - 5) * 8 / 16) - 1; P.rect(x, t, 1, b - t + 1, 'S'); } return P; },
  PROGRESSION: P => P.rect(2, 4, 6, 16, 'w').rect(9, 4, 6, 16, 'w').rect(16, 4, 6, 16, 'w').outline().rect(3, 5, 4, 4, 'O').rect(10, 5, 4, 4, 'U').rect(17, 5, 4, 4, 'L')
    .rect(3, 11, 4, 1, 'G').rect(3, 13, 3, 1, 'G').rect(10, 11, 4, 1, 'G').rect(10, 13, 3, 1, 'G').rect(17, 11, 4, 1, 'G').rect(17, 13, 3, 1, 'G'),
  ACID: P => P.disc(12, 12, 10, 'y').outline().rect(8, 7, 2, 4, '#').rect(14, 7, 2, 4, '#').ring(12, 12, 7, 1, '#', 0.5, 2.64).rect(6, 5, 2, 1, 'W'),
  THEME: P => P.ell(10, 14, 7, 5, 'y').disc(16, 8, 4, 'y').poly([[5, 12], [2, 8], [2, 12]], 'y').outline().rect(20, 8, 2, 2, 'O').rect(17, 7, 1, 1, 'K')
    .line(7, 13, 12, 16, '#').rect(9, 20, 1, 2, '#').rect(12, 20, 1, 2, '#'),
  HARMONY: P => { const bell = (x, y, m) => P.bits(x, y, ['   cccc   ', '  cccccc  ', '  cccccc  ', '  cccccc  ', '  cccccc  ', '  cccccc  ', ' cccccccc ', ' cccccccc ', 'cccccccccc', 'cccccccccc'].map(r => r.replace(/c/g, m)));
    bell(11, 2, 'o'); P.outline().rect(15, 12, 2, 2, 'K'); bell(3, 9, 'y'); return P.keyline('y').outline().rect(7, 19, 2, 2, 'K').rect(6, 11, 1, 4, 'W').shift(0, 1); },
  STRUM: P => P.poly([[2, 3], [22, 3], [20, 11], [12, 21], [4, 11]], 'r').outline().rect(5, 5, 3, 2, 'W'),
  OCTAVE: P => P.rect(5, 2, 3, 20, 'n').rect(16, 2, 3, 20, 'n').rect(8, 5, 8, 2, 'n').rect(8, 11, 8, 2, 'n').rect(8, 17, 8, 2, 'n').outline(),
  VELOCITY: P => P.rect(4, 3, 16, 6, 'd').rect(10, 9, 4, 13, 'n').outline().rect(5, 4, 3, 1, 'W').rect(9, 3, 1, 6, '#'),
  HUMANIZE: P => P.disc(12, 6, 4, 's').rect(11, 10, 2, 3, 's').poly([[6, 13], [18, 13], [20, 15], [20, 21], [4, 21], [4, 15]], 'b').outline()
    .rect(10, 5, 1, 1, 'K').rect(13, 5, 1, 1, 'K').rect(11, 8, 2, 1, 'K').rect(11, 14, 2, 7, 'B'),
  THIN: P => P.line(5, 3, 15, 13, 'm', 3).line(18, 3, 8, 13, 'm', 3).outline().ring(6, 18, 4, 2, 'r').ring(18, 18, 4, 2, 'r').outline().rect(11, 7, 2, 2, 'K'),
  ROLL: P => P.line(3, 17, 13, 7, 'n', 2).line(8, 19, 18, 9, 'n', 2).disc(15, 5, 2, 'w').disc(20, 7, 2, 'w').outline(),
  ECHO: P => P.disc(6.5, 7.5, 4.5, 'r').disc(14.5, 13.5, 3.5, 'r').disc(19.5, 18.5, 2.5, 'r').outline().rect(4, 5, 2, 1, 'W').rect(13, 11, 1, 1, 'W'),
  DEVELOP: P => P.rect(11, 5, 2, 8, 'g').ell(7.5, 6, 4, 2, 'g').ell(16.5, 5, 4, 2, 'g').poly([[6, 14], [18, 14], [16, 21], [8, 21]], 'o').rect(4, 12, 16, 2, 'o').outline().rect(4, 14, 16, 1, '#'),
};
for (const [k, f] of Object.entries(M24)) icons['mg:' + k][24] = f;
