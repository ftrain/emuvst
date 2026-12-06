// The NOTES tools and the music things, twelve pixels: the pencil, the eraser, the hand, the keys, the step keys,
// a chord box, a magnet (snap to the scale), a folded paper, the accent mark, a glissando, the iron (smooth), the
// lightning (at once), the stairs (in steps), the clapperboard (a scene), the speaker, the headphones (solo), the
// ruler (a straight line), the frying pan (flip it), the footprints (follow).

// a thing along a diagonal from (x0, y0) to (x1, y1): [t0, t1, width, material] pieces, t from 0 to 1
const along = (P, x0, y0, x1, y1, parts) => {
  const dx = x1 - x0, dy = y1 - y0;
  for (const [a, b, w0, ch, w1 = w0] of parts) {
    const L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, A = [x0 + dx * a, y0 + dy * a], B = [x0 + dx * b, y0 + dy * b];
    P.poly([[A[0] + nx * w0 / 2, A[1] + ny * w0 / 2], [B[0] + nx * w1 / 2, B[1] + ny * w1 / 2], [B[0] - nx * w1 / 2, B[1] - ny * w1 / 2], [A[0] - nx * w0 / 2, A[1] - ny * w0 / 2]], ch);
  }
  return P;
};
export { along };

export const icons = {
  pencil: { is: 'a yellow pencil: draw',
    12: P => along(P, 0.8, 11.2, 11.2, 0.8, [[0.06, 0.25, 0.1, 'n', 3.4], [0.25, 0.74, 3.4, 'y'], [0.74, 0.84, 3.4, 'm'], [0.84, 1, 3.4, 'p']]).outline().px(1, 10, '#') },
  eraser: { is: 'a pink and blue eraser: rub it out',
    12: P => P.poly([[0.5, 6], [3.5, 3], [11.5, 3], [8.5, 6]], 'p').rect(0.5, 6, 8, 4, 'p').poly([[8.5, 6], [11.5, 3], [11.5, 7], [8.5, 10]], 'b').rect(5.5, 6, 3, 4, 'b').poly([[5.5, 6], [8.5, 3], [11.5, 3], [8.5, 6]], 'b').outline().line(1, 6, 8, 6, '#').line(9, 5, 10, 4, '#').line(5, 6, 5, 9, '#') },
  hand: { is: 'an open hand: pick it up, move it',
    12: P => P.rect(3, 2, 8, 6, 's').rect(3, 6, 8, 4, 's').bar(4, 8, 0.6, 4.6, 2.2, 's').rect(4, 10, 6, 1, 's').outline()
      .rect(5, 2, 1, 4, '#').rect(7, 2, 1, 4, '#').rect(9, 2, 1, 4, '#').pxs([[3, 2], [5, 1], [7, 1], [9, 1], [10, 2]], '#').pxs([[4, 1], [6, 0], [8, 0], [10, 1]], '.')
      .pxs([[4, 0], [6, 0], [8, 0]], '.') },
  piano: { is: 'piano keys: play it on the keys',
    12: P => P.rect(1, 2, 10, 9, 'w').outline().rect(4, 7, 1, 4, '#').rect(8, 7, 1, 4, '#').rect(3, 2, 2, 5, 'K').rect(7, 2, 2, 5, 'K') },
  steps: { is: 'a row of step keys, some lit: the step grid',
    12: P => { P.rect(0, 2, 12, 9, '#'); [[1, 3, 'o'], [4, 3, 'm'], [7, 3, 'o'], [10, 3, 'm'], [1, 7, 'm'], [4, 7, 'o'], [7, 7, 'm'], [10, 7, 'm']].forEach(([x, y, m]) => P.rect(x, y, 2, 3, m)); return P.rect(0, 2, 12, 1, '#'); } },
  chord: { is: 'a chord box: the strings, the frets and the fingers on them',
    12: P => P.rect(1, 1, 10, 10, 'w').outline().rect(1, 1, 10, 1, '#').rect(3, 2, 1, 9, 'G').rect(6, 2, 1, 9, 'G').rect(9, 2, 1, 9, 'G').rect(1, 6, 10, 1, 'G').rect(2, 3, 3, 2, 'K').rect(5, 3, 3, 2, 'K').rect(8, 8, 3, 2, 'K') },
  scale: { is: 'a magnet: snap to the scale',
    12: P => P.ring(6, 6, 5.5, 3, 'r', Math.PI, 2 * Math.PI).rect(0.5, 6, 3, 3, 'r').rect(8.5, 6, 3, 3, 'r').rect(0.5, 9, 3, 2.5, 'm').rect(8.5, 9, 3, 2.5, 'm').outline().line(1, 9, 3, 9, '#').line(9, 9, 11, 9, '#') },
  fold: { is: 'a folded paper: fold the rows away',
    12: P => P.poly([[0.5, 3], [4, 1], [4, 9], [0.5, 11]], 'w').poly([[4, 1], [8, 3], [8, 11], [4, 9]], 'm').poly([[8, 3], [11.5, 1], [11.5, 9], [8, 11]], 'w').outline().line(4, 1, 4, 9, '#').line(8, 3, 8, 10, '#') },
  accent: { is: 'the accent mark: play it harder', 12: P => P.bars([[1.5, 2], [10, 6], [1.5, 10]], 2.6, 'o').outline() },
  slide: { is: 'a playground slide: one note slides into the next (303 slide)',
    12: P => P.rect(1, 2, 1, 9, 'm').rect(3, 2, 1, 9, 'm').bars([[3, 2.5], [6, 3.5], [10, 9], [11.5, 9.5]], 2.2, 'q').outline().px(2, 4, '#').px(2, 7, '#').px(2, 10, '#') },
  smooth: { is: 'a clothes iron: smooth it out',
    12: P => P.poly([[0.5, 10], [3, 6], [11.5, 6], [11.5, 10]], 'm').rect(4, 2, 7, 2, 'd').rect(9, 2, 2, 4, 'd').rect(4, 4, 1, 2, 'd').outline() },
  jump: { is: 'a lightning bolt: at once', 12: P => P.poly([[7, 0.5], [2, 7], [5.5, 7], [4, 11.5], [10, 4.5], [6.5, 4.5], [8.5, 0.5]], 'y').outline() },
  stairs: { is: 'a staircase: in steps', 12: P => P.poly([[0.5, 11], [0.5, 8], [3.5, 8], [3.5, 5.5], [6.5, 5.5], [6.5, 3], [9, 3], [9, 0.5], [11.5, 0.5], [11.5, 11]], 'g').outline() },
  scene: { is: 'a clapperboard: a scene',
    12: P => { P.rect(0.5, 5, 11, 6, 'd').poly([[0.5, 2.5], [10, 0.2], [10.7, 2.6], [1.2, 4.5]], 'w').outline(); for (const x of [2, 5, 8]) P.rect(x + 0.5, 1, 1.5, 4, '#'); return P.poly([[0.5, 2.5], [10, 0.2], [10.7, 2.6], [1.2, 4.5]], 'w').bars([[3, 1.2], [3.6, 4.2]], 1.3, '#').bars([[6, 0.5], [6.6, 3.5]], 1.3, '#').bars([[9, 0], [9.5, 2.8]], 1.3, '#').rect(0, 4, 12, 1, '#').rect(2, 7, 8, 1, 'W').rect(2, 9, 5, 1, 'W'); } },
  mute: { is: 'a loudspeaker with a red cross: silent',
    12: P => P.rect(0.5, 4, 3, 4, 'm').poly([[3, 4], [7, 0.5], [7, 11.5], [3, 8]], 'm').outline().bar(8, 4, 11.5, 7.8, 1.5, 'E').bar(8, 7.8, 11.5, 4, 1.5, 'E') },
  speaker: { is: 'a loudspeaker and its sound: hear it',
    12: P => P.rect(0.5, 4, 3, 4, 'm').poly([[3, 4], [7, 0.5], [7, 11.5], [3, 8]], 'm').outline().ring(6, 6, 3.6, 1, '#', -0.9 + 2 * Math.PI, 7).ring(6, 6, 3.6, 1, '#', 0, 0.9).ring(6, 6, 5.8, 1, '#', -0.9 + 2 * Math.PI, 7).ring(6, 6, 5.8, 1, '#', 0, 0.9) },
  solo: { is: 'headphones: hear this one alone',
    12: P => P.ring(6, 7, 5.5, 1.6, 'd', Math.PI, 2 * Math.PI).rect(0.5, 6, 3, 5, 'r').rect(8.5, 6, 3, 5, 'r').outline() },
  ruler: { is: 'a wooden ruler: a straight line',
    12: P => { P.rect(0.5, 3.5, 11, 5, 'y').outline(); for (let x = 2; x <= 10; x += 2) P.rect(x, 4, 1, x % 4 ? 1 : 2, '#'); return P; } },
  flip: { is: 'a shape and its reflection: flip it over',
    12: P => P.poly([[6, 0.5], [11, 5], [1, 5]], 'b').outline().poly([[6, 11.5], [11, 7], [1, 7]], 'w').outline().rect(0, 6, 12, 1, '.').pxs([[0, 6], [2, 6], [4, 6], [6, 6], [8, 6], [10, 6]], '#').rect(0, 5, 12, 1, '.').rect(0, 7, 12, 1, '.').poly([[6, 0.5], [11, 5], [1, 5]], 'b').outline().poly([[6, 11.5], [11, 7], [1, 7]], 'w').outline() },
  follow: { is: 'footprints: follow the chords',
    12: P => P.bits(1, 5, ['.K.K.', 'K....', '.KKK.', 'KKKKK', 'KKKK.', '.KKK.', '..K..']).bits(6, 0, ['.K.K.', '....K', '.KKK.', 'KKKKK', '.KKKK', '.KKK.', '..K..']) },
  stutter: { is: 'a rubber stamp: the same slice again and again (small)', 12: 'rx:STUTTER@12' },
};
