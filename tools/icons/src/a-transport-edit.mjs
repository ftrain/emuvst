// Transport, edit, arrows and files: the twelve-pixel glyphs that sit in buttons. Two or three big shapes each, a
// black outline round them, the material shaded by the run time (top-left light, bottom-right shade). Every shape is
// on the grid (whole-pixel rects, polys with whole-pixel corners) or placed by hand with bits() for twelve pixels;
// strokes two or three pixels wide, so the material can be shaded; anything one pixel wide is black.

// rows of characters, pasted at (0, 0): ' ' and '.' leave the pixel clear
const art = rows => P => P.bits(0, 0, rows.map(r => r.replace(/\./g, ' ')));
// the arrow up, turned to point the other three ways
const UP = ['............', '.....bb.....', '....bbbb....', '...bbbbbb...', '..bbbbbbbb..', '.bbbbbbbbbb.', '....bbbb....', '....bbbb....', '....bbbb....', '....bbbb....', '....bbbb....', '............'];
const turn = rows => rows[0].split('').map((_, x) => rows.map(r => r[x]).join('')); // transpose: up becomes left
// two links of a chain at size n: a ring t thick round a hole h square, the second d further on, the first over it
const links = (P, a, t, h, d) => {
  const L = 2 * t + h, ring = o => P.rect(o, o, L, L, 'm').rect(o + t, o + t, h, h, '.');
  ring(a + d); P.outline(); P.rect(a - 1, a - 1, L + 2, L + 2, '.'); ring(a); return P.outline();
};
// a clean page, its corner turned (c pixels), from (x0, y0) to (x1, y1) inclusive
const page = (P, x0, y0, x1, y1, c) => {
  P.poly([[x0, y0], [x1 + 1 - c, y0], [x1 + 1, y0 + c], [x1 + 1, y1 + 1], [x0, y1 + 1]], 'w').outline();
  P.rect(x1 + 1 - c, y0, 1, c, '#').rect(x1 + 1 - c, y0 + c - 1, c, 1, '#');
  for (let j = 0; j < c - 1; ++j) for (let i = x1 + 2 - c; i <= x1 - (c - 2 - j); ++i) if (P.get(i, y0 + j) !== '.') P.px(i, y0 + j, 'S');
  return P;
};
// a green plus, arms t thick and s long, its top-left at (x, y)
const plus = (P, x, y, s, t) => { const o = (s - t) >> 1; return P.rect(x + o, y, t, s, 'g').rect(x, y + o, s, t, 'g').keyline('g').outline(); };

export const icons = {
  // ---------------------------------------------------------------- transport
  play: { is: 'a green triangle: go',
    12: P => art(['............', '...gg.......', '...ggg......', '...gggg.....', '...ggggg....', '...gggggg...', '...gggggg...', '...ggggg....', '...gggg.....', '...ggg......', '...gg.......', '............'])(P).outline() },
  stop: { is: 'a square block: stop', 12: P => P.rect(2, 2, 8, 8, 'd').outline() },
  // the glint is a pixel decision, not a shape: fix sets single pixels after the drawing
  rec: { is: 'a red lamp: record', 12: P => P.disc(6, 6, 4, 'r').outline(), fix: { 12: [[4, 4, 'W']] } },
  loop: { is: 'an arrow going round: go round again',
    12: P => art(['............', '......b.....', '..bbbbbb....', '.bbbbbbbb...', '.bb...bb....', '.bb...b..bb.', '.bb......bb.', '.bb......bb.', '.bbbbbbbbbb.', '..bbbbbbbb..', '............', '............'])(P).outline() },
  metro: { is: 'a wooden metronome, its arm swinging',
    12: P => art(['............', '.....nn.....', '....nnnn....', '....nnnn....', '...nnnnnn...', '...nnnnnn...', '..nnnnnnnn..', '..nnnnnnnn..', '.nnnnnnnnnn.', '.nnnnnnnnnn.', '............', '............'])(P).outline()
      .rect(5, 3, 2, 5, 'K').rect(4, 5, 4, 3, 'K').line(5, 8, 7, 3, 'W').rect(6, 4, 2, 1, 'J') },
  plus: { is: 'a green cross: add one', 12: P => P.rect(5, 1, 2, 10, 'g').rect(1, 5, 10, 2, 'g').outline(),
    24: P => P.rect(9, 3, 6, 18, 'g').rect(3, 9, 18, 6, 'g').outline() },
  del: { is: 'a red X: remove this one',
    12: P => art(['............', '.rrr....rrr.', '.rrrr..rrrr.', '..rrrrrrrr..', '...rrrrrr...', '....rrrr....', '....rrrr....', '...rrrrrr...', '..rrrrrrrr..', '.rrrr..rrrr.', '.rrr....rrr.', '............'])(P).outline() },
  trash: { is: 'a metal dustbin with its lid: delete',
    12: P => P.rect(1, 3, 10, 2, 'm').rect(2, 6, 8, 5, 'm').outline().rect(4, 0, 4, 1, '#').px(4, 1, '#').px(7, 1, '#').rect(4, 7, 1, 3, '#').rect(7, 7, 1, 3, '#') },
  dup: { is: 'two sheets of paper, one copied from the other',
    12: P => P.rect(1, 1, 6, 7, 'w').outline().rect(4, 4, 8, 8, '#').rect(5, 5, 6, 6, 'w').rect(6, 7, 4, 1, 'S') },
  undo: { is: 'an arrow turning back to the left',
    12: P => art(['............', '...b........', '..bbbbbbb...', '.bbbbbbbbb..', '..bb....bbb.', '...b.....bb.', '.........bb.', '.........bb.', '...bbbbbbbb.', '...bbbbbbb..', '............', '............'])(P).outline() },
  redo: { is: 'an arrow turning back to the right', 12: 'undo' },
  init: { is: 'a broom, standing on its bristles: sweep it back to plain',
    12: P => P.rect(5, 1, 2, 5, 'n').bits(0, 6, ['   yyyyyy', '  yyyyyyyy', ' yyyyyyyyyy', ' yyyyyyyyyy', ' yyyyyyyyyy']).outline().rect(3, 9, 1, 2, 'Y').rect(5, 9, 1, 2, 'Y').rect(7, 9, 1, 2, 'Y').rect(9, 9, 1, 2, 'Y') },
  rename: { is: 'a name field and the text cursor: type a new name',
    12: P => P.rect(1, 3, 10, 6, 'w').outline().rect(2, 5, 2, 2, 'K').rect(5, 5, 1, 2, 'K').rect(8, 1, 1, 10, '#').rect(7, 0, 3, 1, '#').rect(7, 11, 3, 1, '#') },
  check: { is: 'a green tick: done',
    12: P => art(['............', '............', '.........ggg', '........gggg', '.......gggg.', '..gg..gggg..', '..ggggggg...', '..gggggg....', '...gggg.....', '....gg......', '............', '............'].map(r => r.slice(1) + '.'))(P).outline() },
  power: { is: 'the power switch sign: on and off',
    12: P => art(['............', '.....gg.....', '..gg.gg.gg..', '.ggg.gg.ggg.', '.ggg.gg.ggg.', '.ggg.gg.ggg.', '.ggg....ggg.', '.gggg..gggg.', '..gggggggg..', '...gggggg...', '............', '............'])(P).outline() },
  gear: { is: 'a steel cog: settings',
    12: P => P.disc(6, 6, 4, 'm').rect(5, 1, 2, 10, 'm').rect(1, 5, 10, 2, 'm').rect(2, 2, 2, 2, 'm').rect(8, 2, 2, 2, 'm').rect(2, 8, 2, 2, 'm').rect(8, 8, 2, 2, 'm').outline().rect(5, 5, 2, 2, '#') },
  link: { is: 'two links of a chain: joined',
    12: P => { const ring = (x, y, w, h) => P.rect(x, y, w, h, 'm').rect(x + 2, y + 2, w - 4, h - 4, '.'); ring(5, 4, 6, 7); P.outline(); P.rect(0, 0, 8, 9, '.'); ring(1, 1, 6, 7); return P.outline(); }, 16: P => links(P, 2, 2, 3, 5), 24: P => { // two oval links, the second through the first: over it at the top, under it at the bottom
      const pill = (x, y, ch) => P.bits(x, y, ['  mmmmmmmmm  ', ' mmmmmmmmmmm ', 'mm         mm', 'mm         mm', 'mm         mm', 'mm         mm', 'mm         mm', ' mmmmmmmmmmm ', '  mmmmmmmmm  '].map(r => r.replace(/m/g, ch)));
      pill(2, 4, 'm'); P.outline(); pill(9, 10, 'c'); P.keyline('c').outline();
      return P.bits(13, 10, ['aa', 'aa']).keyline('a').swap('a', 'm').swap('c', 'm').px(12, 13, '.'); } },
  random: { is: 'two arrows crossing: shuffled',
    12: P => art(['............', '.......v....', '.vv....vv...', '..vv.vvvvv..', '...vvvvvv...', '....vvvv....', '....vvvv....', '...vvvvvv...', '..vv.vvvvv..', '.vv....vv...', '.......v....', '............'])(P).outline() },
  dice: { is: 'a die showing five: at random',
    12: P => P.rect(1, 1, 10, 10, 'w').outline().pxs([[3, 3], [8, 3], [3, 8], [8, 8]], '#').rect(5, 5, 2, 2, 'R') },
  bake: { is: 'a loaf of bread: bake into notes',
    12: P => P.ell(6, 6, 5, 4, 'n').rect(1, 6, 10, 4, 'n').outline().line(3, 4, 4, 6, '#').line(6, 3, 7, 5, '#').line(9, 4, 9, 5, '#') },
  fill: { is: 'two drumsticks over a drum: a fill',
    12: P => P.rect(1, 4, 10, 2, 'w').rect(1, 6, 10, 4, 'r').outline().line(1, 0, 4, 3, '#').line(10, 0, 7, 3, '#').rect(3, 7, 1, 2, '#').rect(8, 7, 1, 2, '#') },
  more16: { is: 'three dots: there is more', lint: { weight: 'an ellipsis: three dots in a row, light by nature' },
    16: P => P.rect(2, 7, 3, 3, 'm').rect(6, 7, 3, 3, 'm').rect(10, 7, 3, 3, 'm').outline(),
    12: P => P.rect(2, 5, 2, 2, 'm').rect(5, 5, 2, 2, 'm').rect(8, 5, 2, 2, 'm').outline(),
    32: P => P.disc(7, 16, 3, 'm').disc(16, 16, 3, 'm').disc(25, 16, 3, 'm').outline().px(5, 14, 'W').px(14, 14, 'W').px(23, 14, 'W') },

  // ---------------------------------------------------------------- arrows: one blue arrow, four ways
  up: { is: 'a blue arrow up', 12: P => art(UP)(P).outline() },
  down: { is: 'a blue arrow down', 12: P => art(UP.slice().reverse())(P).outline() },
  left: { is: 'a blue arrow left', 12: P => art(turn(UP))(P).outline() },
  right: { is: 'a blue arrow right', 12: P => art(turn(UP).map(r => [...r].reverse().join('')))(P).outline() },
  caret: { is: 'a small black triangle: a menu opens here', lint: { weight: 'the menu caret is meant small, beside a label', size: 'the menu caret is meant small, beside a label' },
    12: P => P.poly([[2, 4], [10, 4], [6, 8]], '#') },

  // ---------------------------------------------------------------- files
  save: { is: 'a 3.5" floppy disk: keep it',
    12: P => P.poly([[1, 1], [10, 1], [11, 2], [11, 11], [1, 11]], 'b').outline().rect(3, 1, 5, 3, 'M').rect(6, 1, 1, 2, '#').rect(3, 6, 6, 5, 'W').rect(4, 7, 4, 1, 'S').rect(4, 9, 4, 1, 'S') },
  open: { is: 'a yellow folder, open',
    12: P => P.rect(2, 1, 4, 2, 'o').rect(2, 2, 8, 8, 'o').outline().poly([[4, 5], [11, 5], [9, 10], [1, 10]], 'y').keyline('y').outline() },
  export: { is: 'a green arrow out of a tray: send it out',
    12: P => P.rect(1, 8, 10, 3, 'd').rect(1, 6, 2, 2, 'd').rect(9, 6, 2, 2, 'd').outline()
      .bits(0, 0, ['', '     gg', '    gggg', '   gggggg', '    gggg', '    gggg', '    gggg']).outline() },
  import: { is: 'a blue arrow into a tray: bring it in',
    12: P => P.rect(1, 8, 10, 3, 'd').rect(1, 6, 2, 2, 'd').rect(9, 6, 2, 2, 'd').outline()
      .bits(0, 0, ['', '    bbbb', '    bbbb', '    bbbb', '   bbbbbb', '    bbbb', '     bb']).outline() },
  newdoc: { is: 'a clean page, its corner turned, and a green plus: a new one',
    12: P => P.bits(0, 0, [' ######', ' #wwww##', ' #wwww#S#', ' #wwww#SS#', ' #wwww###', ' #wwww#', ' #wwww#', ' #wwww#', ' #wwww#', ' #wwww#', ' #wwww#', ' ########']).rect(7, 5, 2, 6, 'g').rect(5, 7, 6, 2, 'g').keyline('g').outline(),
    16: P => plus(page(P, 3, 2, 10, 13, 4), 7, 8, 6, 2),
    24: P => { P.poly([[3, 2], [13, 2], [18, 7], [18, 22], [3, 22]], 'w').outline().rect(13, 2, 1, 5, '#').rect(13, 6, 5, 1, '#').poly([[14, 3], [17, 6], [14, 6]], 'S');
      for (const [y, w] of [[9, 9], [12, 7], [15, 5]]) P.rect(6, y, w, 1, 'S');
      return P.rect(15, 13, 3, 9, 'g').rect(12, 16, 9, 3, 'g').keyline('g').outline(); } },
  folder: { is: 'a yellow folder: a category', 12: P => P.rect(1, 1, 4, 2, 'y').rect(1, 3, 10, 8, 'y').outline().rect(1, 5, 10, 1, '#') },
  star: { is: 'a gold star: a preset, a favourite', 12: P => { const pts = []; for (let k = 0; k < 10; ++k) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 2.4 : 5.8; pts.push([6 + Math.cos(a) * r, 6.6 + Math.sin(a) * r]); } return P.poly(pts, 'y').outline(); } ,
    24: P => { const pts = []; for (let k = 0; k < 10; ++k) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 4.4 : 10.6; pts.push([12 + Math.cos(a) * r, 12.8 + Math.sin(a) * r]); } return P.poly(pts, 'y').outline().px(11, 7, 'W').px(11, 8, 'W'); } },
};
// redo is undo seen in a mirror
icons.redo[12] = P => { const u = icons.undo[12](P); return u.flipX(); };
