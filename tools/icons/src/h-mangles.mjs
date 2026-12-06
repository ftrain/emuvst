// The mangles, twelve pixels: each generator or rewriter is a thing that does what it does to the notes. EUCLID beads
// spaced round a ring, GROOVE a record, ARP a harp, PROGRESSION a row of chord cards, ACID the smiley, THEME a
// songbird, FOLLOW footprints, SCALE the magnet, CHORD the chord box, HARMONY two bells, STRUM a plectrum, OCTAVE a
// ladder, SLIDE the playground slide, VELOCITY a hammer, HUMANIZE a person, THIN scissors, ROLL drumsticks, ECHO a
// bouncing ball, DEVELOP a seedling.
export const icons = {
  'mg:EUCLID': { is: 'beads spaced evenly round a ring: a Euclidean rhythm',
    12: P => { P.ring(6, 6, 5, 1.6, 'd').outline(); for (let k = 0; k < 5; ++k) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5; P.disc(6 + Math.cos(a) * 4.2, 6 + Math.sin(a) * 4.2, 1.5, 'r'); } return P.outline(); } },
  'mg:GROOVE': { is: 'a record: the groove of a genre', 12: P => P.disc(6, 6, 5.5, 'd').outline().ring(6, 6, 4, 1, 'G').disc(6, 6, 2, 'r').px(6, 6, 'K') },
  'mg:ARP': { is: 'a harp: the notes of a chord one at a time',
    12: P => { const ny = x => 1.6 + (x - 2) * 4 / 8.2, by = x => 10.4 - (x - 2) * 4.4 / 8.2; P.bar(2, 1.6, 10.2, 5.6, 2, 'n').bar(2, 10.4, 10.2, 6, 2.4, 'n').rect(1, 1, 2, 10.5, 'n').outline(); for (const x of [4, 6, 8]) P.rect(x, Math.ceil(ny(x + 0.5) + 1), 1, Math.floor(by(x + 0.5) - 1.2) - Math.ceil(ny(x + 0.5) + 1) + 1, 'Z'); return P; } },
  'mg:PROGRESSION': { is: 'a row of chord cards: a progression',
    12: P => P.rect(0.5, 2, 3, 8, 'w').rect(4.5, 2, 3, 8, 'w').rect(8.5, 2, 3, 8, 'w').outline().rect(1, 3, 2, 2, 'O').rect(5, 3, 2, 2, 'U').rect(9, 3, 2, 2, 'L') },
  'mg:ACID': { is: 'the acid smiley: a 303 line', 12: P => P.disc(6, 6, 5.5, 'y').outline().rect(4, 3, 1, 3, '#').rect(7, 3, 1, 3, '#').pxs([[2, 7], [3, 8], [4, 9], [5, 9], [6, 9], [7, 9], [8, 8], [9, 7]], '#') },
  'mg:THEME': { is: 'a songbird: a theme to sing over the chords',
    12: P => P.disc(5, 7, 3.6, 'y').disc(8.2, 4.2, 2.3, 'y').poly([[1.5, 6], [0, 3.5], [3, 5]], 'y').outline().poly([[10, 3.5], [12, 4.5], [10, 5.5]], 'O').px(8, 3, '#').rect(4, 7, 3, 1, 'Y').rect(5, 11, 1, 1, '#').rect(3, 11, 1, 1, '#') },
  'mg:FOLLOW': { is: 'footprints: transposes the notes to follow the chords', 12: 'follow' },
  'mg:SCALE': { is: 'a magnet: snaps the notes to the scale', 12: 'scale' },
  'mg:CHORD': { is: 'the chord box: each note becomes a chord', 12: 'chord' },
  'mg:HARMONY': { is: 'two bells ringing together: a second voice a third away',
    12: P => { const bell = (cx, dy, m) => P.poly([[cx - 3, 9.5 + dy], [cx - 2.2, 8 + dy], [cx - 2, 4.5 + dy], [cx - 1, 2.5 + dy], [cx + 1, 2.5 + dy], [cx + 2, 4.5 + dy], [cx + 2.2, 8 + dy], [cx + 3, 9.5 + dy]], m);
      bell(8.4, -1.5, 'o'); P.outline(); bell(4, 0.5, 'y'); P.keyline('y'); return P.px(4, 11, '#').px(9, 9, '#'); } },
  'mg:STRUM': { is: 'a plectrum: the chord strummed', 12: P => P.poly([[1, 2], [11, 2], [10, 6], [6, 11], [2, 6]], 'r').outline().px(3, 3, 'W') },
  'mg:OCTAVE': { is: 'a ladder: up and down the octaves',
    12: P => P.rect(2, 0, 2, 12, 'n').rect(8, 0, 2, 12, 'n').rect(4, 2, 4, 1.4, 'n').rect(4, 6, 4, 1.4, 'n').rect(4, 10, 4, 1.4, 'n').outline() },
  'mg:SLIDE': { is: 'the playground slide: slides and accents, 303 style', 12: 'slide' },
  'mg:VELOCITY': { is: 'a hammer: how hard each note is struck',
    12: P => P.bar(2, 10.5, 7, 5.5, 1.8, 'n').poly([[5, 1], [9, 1], [11, 3], [11, 6], [9, 6], [9, 4], [5, 4]], 'd').outline().keyline('d') },
  'mg:HUMANIZE': { is: 'a person: loosened, like a human plays',
    12: P => P.disc(6, 2.8, 2.3, 's').ell(6, 10, 4.5, 3.5, 'b').outline().rect(0, 11, 12, 1, '#').rect(0, 11, 1, 1, '.').rect(11, 11, 1, 1, '.') },
  'mg:THIN': { is: 'scissors: drops notes at random',
    12: P => P.bar(1, 1, 8, 8, 1.4, 'm').bar(8, 1, 1, 8, 1.4, 'm').outline().ring(9, 9, 2.2, 1.2, 'r').ring(3, 9, 2.2, 1.2, 'r').outline() },
  'mg:ROLL': { is: 'two drumsticks, beating fast: notes into rolls',
    12: P => P.bar(1, 11, 8, 2, 1.6, 'n').bar(4, 11, 11, 4, 1.6, 'n').outline().rect(9, 0, 1, 2, 'E').rect(11, 1, 1, 1, 'E').rect(6, 0, 1, 1, 'E') },
  'mg:ECHO': { is: 'a bouncing ball, each bounce smaller: notes echoed as notes',
    12: P => P.disc(2.6, 4.4, 2.4, 'r').disc(6.8, 7, 1.8, 'r').disc(10.2, 9, 1.3, 'r').outline().rect(0, 11, 12, 1, 'G') },
  'mg:DEVELOP': { is: 'a seedling in its pot: the theme develops',
    12: P => P.poly([[2.5, 7], [9.5, 7], [8.5, 11.5], [3.5, 11.5]], 'o').rect(5.5, 3, 1, 4, 'g').ell(3.5, 3.5, 2.4, 1.4, 'g').ell(8.5, 2.5, 2.4, 1.4, 'g').outline().rect(2, 7, 8, 1, '#') },
};
