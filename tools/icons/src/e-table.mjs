// The TABLE page's tools and views, sixteen pixels: the pencil, the eraser, a paintbrush (the smooth brush), the
// stairs (the step brush), the target (aim the automorph), a turning arrow, the cube, a screen of stacked waves.
import { sin, tri } from '../pen.mjs';
import { along } from './b-notes.mjs';

export const icons = {
  pencil16: { is: 'a yellow pencil: exactly where you draw',
    16: P => { for (let i = 0; i < 14; ++i) { const cx = 1 + i, cy = 14 - i, m = i < 2 ? 'K' : i < 4 ? 'n' : i < 11 ? 'y' : i < 12 ? 'm' : 'p', t = i < 1 ? 0 : i < 3 ? 1 : 2; P.rect(cx - (t >> 1), cy - (t >> 1), t + 1, t + 1, m); } return P.outline('#', true); } },
  eraser16: { is: 'an eraser: rub it out',
    16: P => { P.rect(1, 7, 7, 6, 'p').rect(8, 7, 6, 6, 'b'); for (let j = 0; j < 3; ++j) { P.rect(2 + 3 - j, 4 + j, 7, 1, 'p'); P.rect(9 + 3 - j, 4 + j, 4, 1, 'b'); } return P.outline('#', true).line(8, 7, 8, 12, '#').line(1, 7, 13, 7, '#'); } },
  smooth16: { is: 'a paintbrush: draws and softens',
    16: P => along(P, 15, 1, 1, 15, [[0, 0.45, 2.4, 'n'], [0.45, 0.6, 3, 'm'], [0.6, 0.86, 3.6, 'b'], [0.86, 1, 3.6, 'b', 0.6]]).outline() },
  step16: { is: 'a flight of steps: a stepped wave',
    16: P => P.poly([[0.5, 15], [0.5, 11], [4.5, 11], [4.5, 7.5], [8.5, 7.5], [8.5, 4], [12, 4], [12, 0.5], [15.5, 0.5], [15.5, 15]], 'g').outline() },
  bullseye16: { is: 'a red and white target: aim the automorph',
    16: P => P.ell(8, 8, 7.5, 7.5, 'r').ell(8, 8, 5.5, 5.5, 'W').ell(8, 8, 3.5, 3.5, 'r').ell(8, 8, 1.5, 1.5, 'W').ring(8, 8, 7.6, 1, '#') },
  bullseye: { is: 'a red and white target: aim at a frame',
    12: P => P.ell(6, 6, 5.6, 5.6, 'r').ell(6, 6, 3.8, 3.8, 'W').ell(6, 6, 2, 2, 'r').outline(), 16: 'bullseye16' },
  rotate16: { is: 'an arrow going round: turn the cube',
    16: P => P.ring(8, 8.5, 6.5, 2.4, 'b', 0, 4.6).poly([[8, 0], [13, 3.2], [8, 7]], 'b').outline() },
  cube16: { is: 'a cube: the frames in three dimensions',
    16: P => P.rect(1, 5, 10, 10, 'b').poly([[1, 5], [5, 1], [15, 1], [11, 5]], 'c').poly([[11, 5], [15, 1], [15, 11], [11, 15]], 'N').outline().line(1, 5, 11, 5, '#').line(11, 5, 11, 15, '#').line(11, 5, 14, 2, '#') },
  waterfall16: { is: 'waves one behind the other, like hills: the 3D view',
    16: P => { for (const [dx, dy, m] of [[6, -6, 'g'], [3, -3, 'e'], [0, 0, 'e']]) { const pts = [[0.5 + dx, 15 + dy]]; for (let i = 0; i <= 18; ++i) { const x = 0.5 + dx + i * 9 / 18; pts.push([x, 11 + dy - 3.2 * Math.sin(i / 18 * 2 * Math.PI) - 0.2]); } pts.push([9.5 + dx, 15 + dy]); P.poly(pts, m); P.keyline(m); } return P.outline(); } },
  morph16: { is: 'an arrow into a frame: morph to here',
    16: P => P.rect(7, 2, 8, 12, 'k').outline().curve(sin, 8, 14, 8, 3, 'X').rect(0, 7, 5, 2, 'g').poly([[4, 4], [7.5, 8], [4, 12]], 'g').outline() },
};
void tri;
