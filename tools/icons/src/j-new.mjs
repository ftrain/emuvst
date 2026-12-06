// Icons for commands on their way: SMART MIX (a magic wand over the faders), NEW NOTES (a page with a note and a
// plus), OPEN TABLE (the cube, an arrow out of it), SUB (three cards stacked).
export const icons = {
  smartmix: { is: 'a magic wand over a fader: the mix set by itself',
    12: P => P.rect(2, 1, 1, 11, '#').rect(1, 6, 3, 2, 'm').outline().bar(11.4, 11.4, 7.6, 5.6, 1.8, 'K').bar(7.8, 5.9, 6.6, 4.1, 1.8, 'W').outline()
      .bits(4, 0, ['.J.', 'JJJ', '.J.']).px(9, 2, 'J').px(10, 5, 'J') },
  newnotes: { is: 'a clean page with a note on it and a plus: a new pattern',
    12: P => P.poly([[1, 1], [6, 1], [9, 4], [9, 11], [1, 11]], 'w').outline().line(6, 1, 6, 4, '#').line(6, 4, 9, 4, '#')
      .ell(3.4, 8.4, 1.6, 1.2, 'K').rect(4, 3, 1, 5, 'K').pxs([[5, 4], [5, 5]], 'K').rect(6, 7, 5, 1.6, 'g').rect(7.7, 5.2, 1.6, 5, 'g').outline() },
  opentable: { is: 'the wavetable cube and an arrow out of it: open the table',
    12: P => P.rect(1, 6, 5, 5, 'b').poly([[1, 6], [3, 4], [8, 4], [6, 6]], 'c').poly([[6, 6], [8, 4], [8, 9], [6, 11]], 'N').outline().line(6, 6, 6, 10, '#').line(1, 6, 6, 6, '#')
      .bar(4.5, 7.5, 8.6, 3.4, 1.8, 'g').poly([[6.2, 1], [10.6, 1], [10.6, 5.4]], 'g').outline(),
    16: P => P.rect(1, 8, 7, 7, 'b').poly([[1, 8], [4, 5], [11, 5], [8, 8]], 'c').poly([[8, 8], [11, 5], [11, 12], [8, 15]], 'N').outline().line(8, 8, 8, 14, '#').line(1, 8, 8, 8, '#')
      .bar(6, 10, 12, 4, 2.2, 'g').poly([[9, 1], [14.8, 1], [14.8, 6.8]], 'g').outline() },
  sub: { is: 'three cards stacked in a box: a SUB, a part of a pattern that changes each time round',
    12: P => P.rect(5, 1, 6, 5, 'w').outline().rect(3, 3, 6, 5, 'b').outline().rect(1, 6, 6, 5, 'g').outline() },
};
