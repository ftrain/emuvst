// The TABLE page's tools and views, sixteen pixels (one pixel clear all round): the pencil, the eraser, a paintbrush
// (the smooth brush), the stairs (the step brush), the target (aim the automorph), a turning arrow, the cube, hills
// one behind the other (the 3D view), waves in a grid (GRID), an arrow into a frame (morph). Each is placed on the
// grid for its size: the diagonal things are bands of whole pixels along x + y (three pixels across, so they can be
// shaded), the rest whole-pixel rects and rows of pixels.
import { sin } from '../pen.mjs';

// a thing lying on the diagonal from bottom left to top right, row by row: each row is w pixels from x = c - y, so
// every row (and every column) of it is the same width; mat(y) the material of that row
export const diag = (P, c, w, y0, y1, mat) => { for (let y = y0; y <= y1; ++y) P.rect(c - y, y, w, 1, mat(y)); return P; };

export const icons = {
  pencil16: { is: 'a yellow pencil: exactly where you draw',
    // the lead, the cut wood, the yellow body, the metal ferrule, the pink rubber, up to the right
    lint: { weight: 'a pencil lies thin along the diagonal, like the brush' },
    16: P => diag(P, 13, 3, 2, 11, y => y <= 3 ? 'p' : y <= 5 ? 'm' : y <= 9 ? 'y' : 'n').rect(2, 12, 2, 1, 'n').outline().rect(2, 13, 1, 1, 'K') },
  eraser16: { is: 'an eraser, pink with a blue sleeve, seen from above the front: rub it out',
    16: P => P.bits(2, 4, [
      '.....pppbbbb',
      '....pppbbbb.',
      '............',
      'ppppp.bbbbbb',
      'ppppp.bbbbbb',
      'ppppp.bbbbbb',
      'ppppp.bbbbbb',
      'ppppp.bbbbbb']).outline() },
  smooth16: { is: 'a paintbrush: draws and softens',
    // the bristles (blue, coming to a point), the ferrule, the wooden handle
    lint: { weight: 'a brush lies thin along the diagonal, like the pencil' },
    // the wooden handle (three wide), the ferrule (four), the bristles fanning out to their point
    lint: { weight: 'a brush lies thin along the diagonal, like the pencil' },
    16: P => diag(P, 13, 3, 2, 6, () => 'n').rect(6, 7, 4, 1, 'm').rect(5, 8, 4, 1, 'm').rect(3, 9, 5, 1, 'b').rect(2, 10, 5, 1, 'b').rect(2, 11, 4, 1, 'b').rect(2, 12, 3, 1, 'b')
      .outline().rect(2, 13, 2, 1, 'U') },
  step16: { is: 'a flight of steps: a stepped wave',
    16: P => P.rect(2, 11, 3, 3, 'g').rect(5, 8, 3, 6, 'g').rect(8, 5, 3, 9, 'g').rect(11, 2, 3, 12, 'g').outline() },
  bullseye16: { is: 'a red and white target: aim the automorph',
    16: P => P.disc(8, 8, 6, 'E').disc(8, 8, 4, 'W').disc(8, 8, 2, 'E').outline() },
  bullseye: { is: 'a red and white target: aim at a frame',
    12: P => P.disc(6, 6, 5, 'E').disc(6, 6, 3, 'W').disc(6, 6, 1, 'E').outline(), 16: 'bullseye16',
    24: P => P.disc(12, 12, 10, 'E').disc(12, 12, 8, 'W').disc(12, 12, 6, 'E').disc(12, 12, 4, 'W').disc(12, 12, 2, 'E').outline().rect(11, 11, 2, 2, 'K') },
  rotate16: { is: 'an arrow going round: turn the cube',
    // a ring two pixels thick, open at the top right, its head pointing right along the top
    16: P => P.ring(8, 8, 5, 2, 'b', 0, 4.5).bits(7, 2, [
      'bb  ',
      'bbbb',
      'bbbb',
      'bb  ']).outline() },
  cube16: { is: 'a cube: the frames in three dimensions',
    16: P => P.bits(2, 2, [
      '...cccccccc.',
      '..cccccccc.N',
      '.cccccccc.NN',
      '..........NN',
      'bbbbbbbb.NNN',
      'bbbbbbbb.NNN',
      'bbbbbbbb.NNN',
      'bbbbbbbb.NNN',
      'bbbbbbbb.NNN',
      'bbbbbbbb.NN.',
      'bbbbbbbb.N..',
      'bbbbbbbb....']).outline(),
    12: P => P.bits(2, 1, [
      '..ccccc.',
      '.ccccc.N',
      '.......N',
      'bbbbb.NN',
      'bbbbb.NN',
      'bbbbb.NN',
      'bbbbb.NN',
      'bbbbb.N.',
      'bbbbb...']).outline(),
    // 24: the 32's cube smaller, its front face ruled in three
    24: P => { const L = 3, T = 8, s = 13, d = 5; P.rect(L, T, s, s, 'b');
      for (let j = 0; j < d; ++j) { P.rect(L + 1 + j, T - 2 - j, s - 1, 1, 'c'); P.rect(L + s + 1 + j, T - 1 - j, 1, s - 1, 'N'); }
      P.outline(); for (const v of [5, 9]) P.rect(L + v - 1, T, 1, s, 'U').rect(L, T + v - 1, s, 1, 'U');
      return P; },
    // 32: the same cube, its front face ruled into frames, the top and side a black line apart
    32: P => { const L = 3, T = 11, s = 17, d = 7; P.rect(L, T, s, s, 'b');
      for (let j = 0; j < d; ++j) { P.rect(L + 1 + j, T - 2 - j, s - 1, 1, 'c'); P.rect(L + s + 1 + j, T - 1 - j, 1, s - 1, 'N'); }
      P.outline(); for (const v of [8, 14]) P.rect(L + v - 1, T, 1, s, 'U').rect(L, T + v - 1, s, 1, 'U');
      return P.pxs([[L + 1, T + 1], [L + 7, T + 1], [L + 13, T + 1], [L + 1, T + 7], [L + 7, T + 7], [L + 13, T + 7], [L + 1, T + 13], [L + 7, T + 13], [L + 13, T + 13]], 'J'); } },
  waterfall16: { is: 'three waves one behind the other on a screen: the 3D view',
    // on a dark screen, three waves, each a little behind and above the last
    16: P => { P.rect(2, 2, 12, 12, 'k').outline(); const wave = (x, y, ch) => P.bits(x, y, [' ' + ch + ch + '    ', ch + '  ' + ch + '  ' + ch, '    ' + ch + ch + ' ']);
      wave(6, 3, 'T'); wave(5, 6, 'X'); wave(4, 9, 'A'); return P; } },
  grid16: { is: 'four small waves on a screen in a grid: the frames laid flat, the GRID view',
    // a dark screen cut in four by the outline, a wave in each, the one the operator plays in amber
    16: P => P.bits(2, 2, [
      'KKKKK#KKKKK',
      'KTKKK#KXKKK',
      'TKTKT#XKXKX',
      'KKKTK#KKKXK',
      'KKKKK#KKKKK',
      '###########',
      'KKKKK#KKKKK',
      'KAKKK#KYKKK',
      'AKAKA#YKYKY',
      'KKKAK#KKKYK',
      'KKKKK#KKKKK']).outline() },
  morph16: { is: 'an arrow into a frame: morph to here',
    16: P => P.rect(8, 3, 6, 10, 'k').bits(2, 5, [
      '..g..',
      '..gg.',
      'ggggg',
      'ggggg',
      '..gg.',
      '..g..']).outline().curve(sin, 9, 12, 8, 2, 'X') },
};
