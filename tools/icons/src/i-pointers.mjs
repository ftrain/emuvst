// The pointers: drawn one logical pixel a dot, at the size a 1988 machine drew them (an arrow eleven wide and
// seventeen tall on a 1024 x 640 screen, never doubled), black-outlined, white or a light face lit from the top left,
// a soft shadow. The arrow, the finger (click this), the open hand and the closed one (drag), the two-way arrows,
// the text beam, the pencil, the eraser, the target, the turning arrow, the hourglass, the no-entry sign, the cross.
// the two-way arrows, hand-placed: an arrowhead each end, a one-pixel white shaft between black sides
const NS = ['....#....', '...#W#...', '..#WWW#..', '.#WWWWW#.', '#WWWWWWW#', '####W####', '...#W#...', '...#W#...', '...#W#...', '...#W#...', '...#W#...',
  '####W####', '#WWWWWWW#', '.#WWWWW#.', '..#WWW#..', '...#W#...', '....#....'];
const EW = NS[0].split('').map((_, x) => NS.map(r => r[x]).join(''));
export const pointers = {
  arrow: { is: 'the arrow: point', w: 11, h: 18, hot: [0, 0],
    draw: P => P.bits(0, 0, ['#', '##', '#W#', '#WW#', '#WWW#', '#WWWW#', '#WWWWW#', '#WWWWWW#', '#WWWWWWW#', '#WWWWWWWW#', '#WWWWWWWWW#', '#WWWWW#####',
      '#WW#WW#', '#W# #WW#', '##  #WW#', '     #WW#', '     #WW#', '      ##']) },
  finger: { is: 'a pointing finger: click this', w: 18, h: 22, hot: [6, 0],
    draw: P => { P.rect(6, 1, 2, 11, 's').rect(9, 6, 2, 6, 's').rect(12, 7, 2, 5, 's').rect(15, 8, 2, 5, 's');
      P.rect(5, 11, 12, 6, 's').rect(6, 17, 10, 3, 's').rect(2, 10, 2, 2, 's').rect(3, 11, 2, 3, 's').rect(4, 13, 2, 3, 's');
      P.outline().px(8, 9, '#').px(11, 10, '#').px(14, 11, '#');
      return P.px(9, 11, 'S').px(12, 11, 'S').px(15, 12, 'S').rect(6, 19, 10, 1, 'W').rect(5, 20, 12, 1, 'W').outline(); } },
  hand: { is: 'an open hand: drag to pan', w: 20, h: 20, hot: [9, 9],
    draw: P => { P.rect(4, 3, 2, 9, 's').rect(7, 1, 2, 10, 's').rect(10, 1, 2, 10, 's').rect(13, 3, 2, 9, 's').rect(4, 9, 11, 7, 's').rect(5, 16, 9, 2, 's');
      P.rect(1, 8, 2, 3, 's').rect(2, 10, 2, 3, 's').rect(3, 12, 2, 2, 's');
      return P.outline().rect(6, 4, 1, 6, '#').rect(9, 2, 1, 8, '#').rect(12, 4, 1, 6, '#'); } },
  grabbing: { is: 'a closed hand: panning', w: 20, h: 18, hot: [9, 9],
    draw: P => { P.rect(4, 5, 11, 2, 's').rect(3, 6, 13, 8, 's').rect(5, 14, 9, 2, 's').outline(); for (const x of [6, 9, 12]) P.rect(x, 5, 1, 3, '#'); return P.rect(4, 8, 11, 1, 'S'); } },
  grabcopy: { is: 'a closed hand with a green plus: dragging a copy', w: 24, h: 20, hot: [9, 9],
    draw: P => { P.rect(4, 5, 11, 2, 's').rect(3, 6, 13, 8, 's').rect(5, 14, 9, 2, 's').outline(); for (const x of [6, 9, 12]) P.rect(x, 5, 1, 3, '#'); P.rect(4, 8, 11, 1, 'S');
      return P.rect(18, 10, 2, 8, 'g').rect(15, 13, 8, 2, 'g').rect(17, 9, 4, 1, '#').rect(17, 18, 4, 1, '#').rect(14, 12, 1, 4, '#').rect(23, 12, 1, 4, '#').rect(15, 12, 2, 1, '#').rect(21, 12, 2, 1, '#').rect(15, 15, 2, 1, '#').rect(21, 15, 2, 1, '#').rect(17, 10, 1, 2, '#').rect(20, 10, 1, 2, '#').rect(17, 16, 1, 2, '#').rect(20, 16, 1, 2, '#'); } },
  ns: { is: 'up and down arrows: drag up and down', w: 9, h: 17, hot: [4, 8], draw: P => P.bits(0, 0, NS) },
  ew: { is: 'left and right arrows: drag across', w: 17, h: 9, hot: [8, 4], draw: P => P.bits(0, 0, EW) },
  beam: { is: 'the text beam: type here', w: 9, h: 18, hot: [4, 8],
    draw: P => P.rect(1, 1, 3, 1, 'w').rect(5, 1, 3, 1, 'w').rect(4, 2, 1, 13, 'w').rect(1, 15, 3, 1, 'w').rect(5, 15, 3, 1, 'w').rect(3, 2, 3, 1, 'w').rect(3, 14, 3, 1, 'w').outline('#', true) },
  pencil: { is: 'a pencil: draw', w: 18, h: 18, hot: [1, 16],
    draw: P => { for (let i = 0; i < 16; ++i) { const cx = 1 + i, cy = 16 - i, m = i < 2 ? 'K' : i < 5 ? 'n' : i < 12 ? 'y' : i < 13 ? 'm' : 'p', t = i < 1 ? 0 : i < 3 ? 1 : 2; P.rect(cx - (t >> 1), cy - (t >> 1), t + 1, t + 1, m); } return P.outline('#', true); } },
  eraser: { is: 'an eraser: rub out', w: 18, h: 16, hot: [1, 12],
    draw: P => { for (let j = 0; j < 4; ++j) { P.rect(5 - j, 2 + j, 7, 1, 'p'); P.rect(12 - j, 2 + j, 4, 1, 'b'); } return P.rect(1, 6, 8, 6, 'p').rect(9, 6, 4, 6, 'b').outline('#', true).line(9, 6, 9, 11, '#').line(1, 6, 12, 6, '#').line(12, 6, 16, 2, '#'); } },
  bullseye: { is: 'a target: click a frame to aim at it', w: 19, h: 19, hot: [9, 9],
    draw: P => P.ell(9.5, 9.5, 8.5, 8.5, 'r').ell(9.5, 9.5, 6.5, 6.5, 'W').ell(9.5, 9.5, 4.5, 4.5, 'r').ell(9.5, 9.5, 2.5, 2.5, 'W').rect(9, 9, 1, 1, 'K').outline() },
  rotate: { is: 'an arrow going round: drag to turn', w: 19, h: 19, hot: [9, 10],
    draw: P => P.ring(9, 10, 7.5, 3, 'b', 0, 4.7).poly([[9, 0.5], [15, 4.5], [9, 8.5]], 'b').outline().rect(8, 9, 2, 2, 'K') },
  wait: { is: 'an hourglass: wait', w: 11, h: 16, hot: [5, 8],
    draw: P => P.bits(0, 0, ['###########', '#BBBBBBBBB#', '###########', '.#WWWWWWW#.', '.#ZZZZZZZ#.', '..#ZZZZZ#..', '...#ZZZ#...', '....#Z#....', '....#Z#....',
      '...#WZW#...', '..#WWZWW#..', '.#WWWZWWW#.', '.#WZZZZZW#.', '###########', '#BBBBBBBBB#', '###########']) },
  no: { is: 'a no-entry sign: not here', w: 18, h: 18, hot: [9, 9], draw: P => P.ring(9, 9, 8, 3, 'r').bar(4, 4, 14, 14, 3, 'r').outline() },
  cross: { is: 'a cross: pick a point', w: 15, h: 15, hot: [7, 7],
    draw: P => P.rect(7, 1, 1, 5, 'W').rect(7, 9, 1, 5, 'W').rect(1, 7, 5, 1, 'W').rect(9, 7, 5, 1, 'W').outline('#', true) },
};
