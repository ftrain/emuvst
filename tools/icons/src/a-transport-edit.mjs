// Transport, edit, arrows and files: the twelve-pixel glyphs that sit in buttons. Two or three big shapes each, a
// black outline round them, the material shaded by the run time (top-left light, bottom-right shade).
export const icons = {
  // ---------------------------------------------------------------- transport
  play: { is: 'a green triangle: go', 12: P => P.poly([[3, 1.5], [10, 6], [3, 10.5]], 'g').outline() },
  stop: { is: 'a square block: stop', 12: P => P.rect(2, 2, 8, 8, 'd').outline() },
  // the glint is a pixel decision, not a shape: fix sets single pixels after the drawing
  rec: { is: 'a red lamp: record', 12: P => P.disc(6, 6, 4.6, 'r').outline(), fix: { 12: [[4, 4, 'W']] } },
  loop: { is: 'an arrow chasing its tail: go round again', 12: P => P.ring(6, 6.5, 5, 2, 'b', 0, 4.75).poly([[5, 0], [9.5, 2.5], [5, 5]], 'b').outline() },
  metro: { is: 'a wooden metronome, its arm swinging',
    12: P => P.poly([[4, 1.5], [7, 1.5], [10, 10.5], [1, 10.5]], 'n').rect(1, 10, 10, 1, 'd').outline().line(4, 9, 9, 0, '#').rect(6, 3, 2, 2, 'm').keyline('m') },
  plus: { is: 'a green cross: add one', 12: P => P.rect(5, 1, 2, 10, 'g').rect(1, 5, 10, 2, 'g').outline() },
  minus: { is: 'a red bar: take one away, zoom out', 12: P => P.rect(1, 4, 10, 3, 'r').outline() },
  del: { is: 'a red X: remove this one', 12: P => P.bar(2, 2, 10, 10, 2.2, 'r').bar(10, 2, 2, 10, 2.2, 'r').outline() },
  trash: { is: 'a metal dustbin with its lid: delete',
    12: P => P.rect(2, 3, 8, 1, 'm').rect(5, 1, 2, 1, 'm').rect(3, 5, 6, 6, 'm').outline().rect(5, 6, 1, 4, '#').rect(7, 6, 1, 4, '#').rect(4, 4, 4, 1, '.') },
  dup: { is: 'two sheets of paper, one copied from the other',
    12: P => P.rect(1, 1, 6, 7, 'w').outline().rect(4, 4, 8, 8, '#').rect(5, 5, 6, 6, 'w').rect(6, 7, 4, 1, 'S').rect(6, 9, 3, 1, 'S') },
  undo: { is: 'an arrow turning back to the left',
    12: P => P.rect(4, 2, 4, 2.2, 'b').ring(7.5, 6.6, 4.6, 2.2, 'b', 4.71, 7).ring(7.5, 6.6, 4.6, 2.2, 'b', 0, 1.58).rect(3, 9, 4.5, 2.2, 'b').poly([[0.5, 3.1], [4.5, -0.5], [4.5, 6.7]], 'b').outline() },
  redo: { is: 'an arrow turning back to the right', 12: 'undo' },
  init: { is: 'a broom: sweep it back to plain',
    12: P => P.bar(11.5, 0.5, 6, 6, 1.8, 'n').poly([[5, 4.5], [7.5, 7], [4.5, 11.5], [0.5, 7.5]], 'y').outline().line(5, 5, 7, 7, '#').line(2, 9, 4, 7, 'Y').line(3, 10, 5, 8, 'Y') },
  rename: { is: 'a name field and the text cursor: type a new name',
    12: P => P.rect(1, 3, 10, 6, 'w').outline().rect(2, 5, 2, 2, 'K').rect(5, 5, 1, 2, 'K').rect(8, 2, 1, 8, '#').rect(7, 1, 3, 1, '#').rect(7, 10, 3, 1, '#') },
  check: { is: 'a green tick: done', 12: P => P.bars([[1.5, 6], [4.5, 9], [10.5, 3]], 2.3, 'g').outline() },
  power: { is: 'the power switch sign: on and off', 12: P => P.ring(6, 6.5, 5, 2, 'g', 0, 4.1).ring(6, 6.5, 5, 2, 'g', 5.33, 7).rect(5, 0, 2, 6, 'g').outline() },
  gear: { is: 'a steel cog: settings',
    12: P => { P.disc(6, 6, 4, 'm'); for (let k = 0; k < 8; ++k) { const a = k * Math.PI / 4; P.bar(6, 6, 6 + Math.cos(a) * 5.4, 6 + Math.sin(a) * 5.4, 2, 'm'); } return P.outline().disc(6, 6, 1.5, '#'); } },
  link: { is: 'two links of a chain: joined',
    12: P => { const A = [4.3, 7.7], B = [7.7, 4.3], r = 3.3, t = 1.6;
      P.ring(...A, r, t, 'm').outline().ring(...B, r + 1, t + 2, '#').ring(...B, r, t, 'm');
      return P.ring(...A, r + 1, t + 2, '#', 5.55, 6.45).ring(...A, r, t, 'm', 5.6, 6.4); } },
  random: { is: 'two arrows crossing: shuffled',
    12: P => P.bar(0.5, 2, 7.5, 9, 2, 'v').rect(7, 8, 1.5, 2, 'v').poly([[8, 6], [11.5, 9], [8, 12]], 'v').outline().bar(0.5, 9, 7.5, 2, 4, '#').bar(0.5, 9, 7.5, 2, 2, 'v').rect(7, 1, 1.5, 2, 'v').poly([[8, -1], [11.5, 2], [8, 5]], 'v').outline() },
  dice: { is: 'a die showing five: at random',
    12: P => P.rect(1, 1, 10, 10, 'w').outline().pxs([[3, 3], [8, 3], [3, 8], [8, 8]], '#').rect(5, 5, 2, 2, 'R') },
  bake: { is: 'a loaf of bread: bake into notes', 12: P => P.ell(6, 7, 5.5, 4, 'n').rect(1, 7, 11, 3, 'n').outline().line(3, 4, 4, 6, '#').line(6, 3, 7, 5, '#').line(9, 4, 10, 6, '#') },
  fill: { is: 'two drumsticks crossed over a drum: a fill',
    12: P => P.rect(1, 7, 10, 4, 'r').ell(6, 7, 5, 1.6, 'w').outline().ell(6, 7, 5, 1.6, 'w').bar(1, 0.5, 7.5, 6.5, 1.5, 'n').bar(11, 0.5, 4.5, 6.5, 1.5, 'n').line(1, 9, 10, 9, 'W') },
  more16: { is: 'three dots: there is more', 16: P => { for (const x of [2.5, 8, 13.5]) P.disc(x, 8, 2, 'm'); return P.outline(); }, 12: P => { for (const x of [2, 6, 10]) P.disc(x, 6, 1.6, 'm'); return P.outline(); } },

  // ---------------------------------------------------------------- arrows: one blue arrow, four ways
  up: { is: 'a blue arrow up', 12: P => P.poly([[6, 0.5], [11, 5.5], [1, 5.5]], 'b').rect(4, 5, 4, 6, 'b').outline() },
  down: { is: 'a blue arrow down', 12: P => P.poly([[6, 11.5], [11, 6.5], [1, 6.5]], 'b').rect(4, 1, 4, 6, 'b').outline() },
  left: { is: 'a blue arrow left', 12: P => P.poly([[0.5, 6], [5.5, 1], [5.5, 11]], 'b').rect(5, 4, 6, 4, 'b').outline() },
  right: { is: 'a blue arrow right', 12: P => P.poly([[11.5, 6], [6.5, 1], [6.5, 11]], 'b').rect(1, 4, 6, 4, 'b').outline() },
  caret: { is: 'a small black triangle: a menu opens here', 12: P => P.poly([[2, 4], [10, 4], [6, 8]], '#') },

  // ---------------------------------------------------------------- files
  save: { is: 'a 3.5" floppy disk: keep it',
    12: P => P.poly([[1, 1], [10, 1], [11, 2], [11, 11], [1, 11]], 'b').outline().rect(3, 1, 5, 3, 'M').rect(6, 1, 1, 2, '#').rect(3, 6, 6, 5, 'W').rect(4, 7, 4, 1, 'S').rect(4, 9, 4, 1, 'S') },
  open: { is: 'a yellow folder, open', 12: P => P.rect(1, 1, 4, 2, 'o').rect(1, 2, 9, 9, 'o').outline().poly([[3, 5], [11.8, 5], [9.5, 11], [1, 11]], 'y').keyline('y') },
  export: { is: 'a green arrow out of a tray: send it out',
    12: P => P.rect(1, 7, 10, 4, 'd').outline().rect(2, 7, 8, 2, '.').outline().rect(5, 3, 2, 5, 'g').poly([[6, 0], [9.5, 3.5], [2.5, 3.5]], 'g').outline() },
  import: { is: 'a blue arrow into a tray: bring it in',
    12: P => P.rect(1, 7, 10, 4, 'd').outline().rect(2, 7, 8, 2, '.').outline().rect(5, 0, 2, 5, 'b').poly([[6, 8.5], [9.5, 4.5], [2.5, 4.5]], 'b').outline() },
  newdoc: { is: 'a clean page, its corner turned: a new one',
    12: P => P.poly([[1, 0.5], [6.5, 0.5], [10, 4], [10, 11.5], [1, 11.5]], 'w').outline().line(6, 1, 6, 4, '#').line(6, 4, 9, 4, '#').rect(7, 7, 5, 1.6, 'g').rect(8.7, 5.3, 1.6, 5, 'g').outline() },
  folder: { is: 'a yellow folder: a category', 12: P => P.rect(1, 2, 4, 2, 'y').rect(1, 3, 10, 8, 'y').outline().rect(1, 4, 10, 1, '#') },
  star: { is: 'a gold star: a preset, a favourite', 12: P => { const pts = []; for (let k = 0; k < 10; ++k) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 2.4 : 5.8; pts.push([6 + Math.cos(a) * r, 6.6 + Math.sin(a) * r]); } return P.poly(pts, 'y').outline(); } },
};
// redo is undo seen in a mirror
icons.redo[12] = P => { const u = icons.undo[12](P); return u.flipX(); };
