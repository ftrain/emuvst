// The STELLATE 88 app icon (home screen, PWA, iOS app): the badge from the start-up screen's logotype (ui/os/hires/boot.js
// BS.logo), its eight bars in the eight track colours, set italic (each row a step right of the one under it), the
// lower rows cut by the speed lines, a drop shadow; under it the 88 in the logotype's letters, a track colour a row.
// Drawn with the icon pen (tools/icons/pen.mjs) on a grid of logical pixels; tools/make_app_icons.mjs samples it and
// scales it by whole numbers to every size.
//   variant 'any':      the badge and the 88 fill the square (an iOS app icon, a PWA's "any" icon, apple-touch-icon)
//   variant 'maskable': the same, smaller, inside the middle 80% circle a launcher may cut out (a PWA "maskable" icon)
// What a cell holds: '.' the background (the desk), '0'..'7' a track colour, 's' the shadow.
import { Pen } from './pen.mjs';

// the logotype's 8's glyph, six cells by eight (boot.js GLYPHS[8])
const EIGHT = ['.####.', '##..##', '##..##', '.####.', '##..##', '##..##', '##..##', '.####.'];

export const GRID = { any: 48, maskable: 64 };

export function draw(variant = 'any') {
  const N = GRID[variant], P = Pen(N);
  // c: the cell (pixels a logotype row and column); the badge's bars are 3 wide with 1 between; one pixel of slant a row
  const c = 2, bw = 3, bg = 1, slant = 1, drop = 1;
  const rowH = r => c - (r >= 6 ? 1 : 0); // the speed lines: the last two rows lose their bottom pixel
  const sx = r => (7 - r) * slant;
  const badgeW = 8 * bw + 7 * bg + 7 * slant, badgeH = 8 * c;
  const eightW = (2 * 6 + 1) * c + 7 * slant, eightH = 8 * c; // the 88, one cell between the two
  const gap = 4, totalH = badgeH + gap + eightH;
  const x0 = Math.round((N - badgeW) / 2), y0 = Math.round((N - totalH) / 2);
  const ex = Math.round((N - eightW) / 2), ey = y0 + badgeH + gap;
  for (const pass of [0, 1]) {
    const d = pass ? 0 : drop;
    for (let i = 0; i < 8; ++i) for (let r = 0; r < 8; ++r)
      P.rect(x0 + i * (bw + bg) + sx(r) + d, y0 + r * c + d, bw, rowH(r), pass ? String(i) : 's');
    for (let k = 0; k < 2; ++k) EIGHT.forEach((row, r) => { for (let i = 0; i < 6; ++i) if (row[i] === '#') P.rect(ex + (k * 7 + i) * c + sx(r) + d, ey + r * c + d, c, rowH(r), pass ? String(r) : 's'); });
  }
  return P.rows();
}
