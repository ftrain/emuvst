// SMART MIX (a fader and a magic sparkle over it), NEW NOTES (a page with a note and a plus), OPEN TABLE (the cube,
// an arrow out of it), SUB (three cards stacked). On the grid, or placed by hand with bits() for each size.
const art = rows => P => P.bits(0, 0, rows.map(r => r.replace(/\./g, ' ')));

export const icons = {
  smartmix: { is: 'a fader and a magic sparkle over it: the mix set by itself',
    12: P => P.rect(1, 7, 3, 2, 'm').outline().rect(2, 1, 1, 6, '#').rect(2, 9, 1, 2, '#')
      .bits(4, 1, ['   J', '   J', '  JJJ', 'JJJJJJJ', '  JJJ', '   J', '   J']).outline() },
  newnotes: { is: 'a note and a green plus: a new pattern',
    12: P => P.rect(2, 1, 2, 8, 'v').bits(0, 7, ['  vv', ' vvvv', ' vvvv', '  vv']).outline().rect(7, 2, 2, 6, 'g').rect(5, 4, 6, 2, 'g').outline() },
  opentable: { is: 'the wavetable cube and an arrow out of it: open the table',
    12: P => art(['............', '......ggggg.', '.......gggg.', '......ggggg.', '.....ggg.gg.', '...ccgg.....', '..ccccN.....', '.bbbbNN.....', '.bbbbNN.....', '.bbbbNN.....', '.bbbbN......', '............'])(P).outline(),
    16: P => P.bits(0, 0, ['', '', '', '', '', '', '', '', '    cccccc', '   ccccccN', '  bbbbbbNN', '  bbbbbbNN', '  bbbbbbNN', '  bbbbbbN'])
      .bits(0, 0, ['', '', '        gggggg', '         ggggg', '        gggggg', '       gggg gg', '      gggg', '     gggg']).outline() },
  sub: { is: 'three cards stacked: a SUB, a part of a pattern that changes each time round',
    12: P => P.rect(5, 1, 6, 5, 'w').outline().rect(3, 3, 6, 5, 'b').outline().rect(1, 6, 6, 5, 'g').outline() },
};
