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

// the 24s (LO-RES at two dots a pixel shows its 12s with these): the same things, drawn for 24
icons.smartmix[24] = P => P.rect(3, 12, 8, 5, 'm').outline().rect(6, 2, 1, 10, '#').rect(6, 17, 1, 5, '#').rect(4, 14, 6, 1, 'E')
  .bits(10, 2, ['     yy', '     yy', '    yyyy', '  yyyyyyyy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', '  yyyyyyyy', '    yyyy', '     yy', '     yy']).outline().rect(9, 3, 1, 3, 'J').rect(8, 4, 3, 1, 'J');
icons.opentable[24] = P => { P.rect(3, 12, 9, 9, 'b').poly([[3, 12], [6, 9], [15, 9], [12, 12]], 'c').poly([[12, 12], [15, 9], [15, 18], [12, 21]], 'N').outline();
  for (let y = 6; y <= 13; ++y) P.rect(9 + (13 - y), y, 4, 1, 'g'); return P.poly([[13, 2], [21, 2], [21, 10]], 'g').keyline('g').outline(); };
icons.sub[24] = P => P.rect(11, 3, 10, 8, 'w').outline().rect(13, 5, 5, 1, 'S').rect(7, 8, 10, 8, 'b').keyline('b').outline().rect(3, 13, 10, 8, 'g').keyline('g').outline();
