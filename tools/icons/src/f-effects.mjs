// The effects, sixteen pixels (the send slots and the inserts' menus) and twelve (the inserts on a mixer strip):
// the gate's steps, a cleaver (CHOPPER), a funnel (FILTER), a flame (DRIVE), a wave in blocks (CRUSHER), two
// speakers and the sound between them (AUTOPAN), a concert hall, a steel plate on springs, a room with a door, a
// gate (GATED), repeats dying away (ECHO), a bat and ball (PING-PONG), three singers (ENSEMBLE), a comb (FLANGER),
// a swirl (PHASER), two tape reels (TAPE ECHO), a sparkle (SHIMMER).
import { sin } from '../pen.mjs';

const FX = {
  'TRANCE GATE': a => {; [10, 4, 10, 4].forEach((hh, i) => a.rect(1 + i * 4, 14 - hh, 3, hh, i % 2 ? 'd' : 'g')); a.outline(); return a.rows(); }, // the gate's steps
  CHOPPER: a => {; a.rect(1, 3, 9, 9, 'm').rect(10, 5, 6, 3, 'n'); a.outline(); a.ell(7.5, 5.5, 1, 1, '#'); a.line(1, 11, 9, 11, 'W'); return a.rows(); }, // a cleaver
  FILTER: a => {; for (let j = 0; j < 7; ++j) a.rect(1 + j, 2 + j, 14 - 2 * j, 1, 'o'); a.rect(7, 9, 2, 4, 'o'); a.outline(); a.rect(2, 2, 12, 1, 'B'); a.px(8, 14, 'A').px(8, 15, 'A'); return a.rows(); }, // a funnel
  DRIVE: a => {; a.ell(8, 10, 5.5, 5, 'r').ell(8, 7, 3.5, 6, 'r').ell(5, 6, 1.6, 4, 'r').ell(11, 5, 1.6, 4, 'r'); a.outline(); a.ell(8, 11, 3, 3, 'y').ell(8, 9, 1.8, 3.5, 'y'); return a.rows(); }, // a flame
  CRUSHER: a => {; [6, 9, 11, 9, 6, 4, 3, 4].forEach((v, i) => { a.rect(i * 2, 15 - v, 2, v, 'v'); }); a.outline(); return a.rows(); }, // a wave in blocks
  AUTOPAN: a => {; a.rect(0, 5, 3, 6, 'd').rect(13, 5, 3, 6, 'd'); a.line(4, 8, 11, 8, 'b', 2); for (let j = 0; j < 3; ++j) { a.rect(4 + j, 8 - j - 1, 1, 2 * j + 2, 'b'); a.rect(11 - j, 8 - j - 1, 1, 2 * j + 2, 'b'); } a.outline(); return a.rows(); }, // left and right
  HALL: a => {; for (let j = 0; j < 4; ++j) a.rect(7 - 2 * j, 1 + j, 2 + 4 * j, 1, 'w'); a.rect(1, 5, 14, 1, 'w'); for (const x of [2, 6, 10, 13]) a.rect(x, 6, 1, 7, 'w'); a.rect(0, 13, 16, 2, 'w'); a.outline(); return a.rows(); }, // a concert hall
  PLATE: a => {; a.rect(1, 6, 14, 7, 'm'); a.outline(); for (const x of [3, 12]) for (let y = 0; y < 5; ++y) a.px(x + (y % 2), y, '#'); a.curve(sin, 2, 13, 9, 1.5, 'G'); return a.rows(); }, // a steel plate on springs, ringing
  ROOM: a => {; a.rect(1, 1, 14, 9, 'y').rect(1, 10, 14, 5, 'n'); a.outline(); a.rect(6, 4, 4, 6, 'B').px(9, 7, 'J'); return a.rows(); }, // a room with a door
  GATED: a => {; for (const x of [1, 5, 9, 13]) a.rect(x, 2, 2, 12, 'n'); a.rect(0, 5, 16, 2, 'n').rect(0, 10, 16, 2, 'n'); a.outline(); return a.rows(); }, // a gate
  ECHO: a => {; [12, 8, 5, 3].forEach((hh, i) => a.rect(1 + i * 4, 14 - hh, 2, hh, 'c')); a.outline(); return a.rows(); }, // repeats, dying away
  'PING-PONG': a => {; a.ell(6, 6, 5, 5, 'r').rect(8, 10, 2, 5, 'n'); a.outline(); a.ell(13, 3, 2, 2, 'W'); a.ring(13, 3, 2.2, 1, '#'); return a.rows(); }, // a bat and its ball
  ENSEMBLE: a => {; a.curve(sin, 0, 15, 4, 2, 'E', 1); a.curve(sin, 0, 15, 8, 2, 'D', 1); a.curve(sin, 0, 15, 12, 2, 'U', 1); return a.rows(); }, // three voices, a little apart
  FLANGER: a => {; a.rect(1, 2, 14, 4, 'y'); for (let x = 1; x < 15; x += 2) a.rect(x, 6, 1, 8, 'y'); a.outline(); return a.rows(); }, // a comb
  PHASER: a => {; for (let t = 0; t < 2.6 * Math.PI; t += 0.05) a.px(8 + Math.cos(t) * t * 0.85, 8 + Math.sin(t) * t * 0.85, 'q'); a.outline(); return a.rows(); }, // a swirl
  'TAPE ECHO': a => {; a.ell(4, 5, 4, 4, 'm').ell(12, 5, 4, 4, 'm'); a.outline(); for (const cx of [4, 12]) { a.px(cx, 5, 'K'); a.px(cx - 2, 4, 'K').px(cx + 2, 4, 'K').px(cx, 7, 'K'); } a.line(1, 9, 3, 13, 'B').line(15, 9, 13, 13, 'B').line(3, 13, 13, 13, 'B'); a.rect(7, 12, 3, 3, 'd'); return a.rows(); }, // reel to reel, past the heads
  SHIMMER: a => {; a.rect(7, 1, 2, 14, 'y').rect(1, 7, 14, 2, 'y').rect(5, 5, 6, 6, 'y'); a.outline(); a.px(2, 2, 'A').px(13, 3, 'A').px(3, 13, 'A').px(13, 13, 'A'); return a.rows(); }, // a sparkle
};
// three singers side by side: the ensemble (a chorus)
FX.ENSEMBLE = a => { for (const [x, m] of [[3, 'r'], [13, 'g'], [8, 'b']]) { a.ell(x, 14, 3.2, 4, m).disc(x, 6.5, 2.6, 's'); } a.outline(); for (const x of [3, 8, 13]) a.px(x, 7, '#'); return a; };
// a level-crossing barrier, striped, its lamp: the trance gate opens and shuts the sound in time
FX['TRANCE GATE'] = a => a.rect(1, 4, 3, 11, 'd').rect(0, 14, 5, 1.5, 'd').disc(2.5, 2.2, 1.8, 'r').rect(4, 6, 11.5, 3, 'W').outline().rect(6, 6, 2, 3, 'E').rect(10, 6, 2, 3, 'E').rect(14, 6, 1, 3, 'E');
// a spring squeezed between two plates: the compressor
FX.COMPRESSOR = a => a.rect(1, 1, 14, 2.5, 'd').rect(1, 12.5, 14, 2.5, 'd').outline().line(2, 11, 4, 4, '#').line(5, 11, 7, 4, '#').line(8, 11, 10, 4, '#').line(11, 11, 13, 4, '#');
// a wave whose front is a lightning bolt: the transient shaper sharpens the attack
FX.TRANSIENT = a => a.poly([[5.6, 0.5], [1.2, 9.2], [4.6, 9.2], [3, 15.5], [8.4, 6], [5.2, 6], [7.6, 0.5]], 'y').outline().curve(p => Math.sin(p * 3 * 2 * Math.PI) * (1 - p * 0.8), 8, 15, 8, 5, 'K', 1);
const IS = {
  'TRANCE GATE': 'a level-crossing barrier: the sound let through, then stopped, in time', CHOPPER: 'a cleaver: chops the sound', FILTER: 'a funnel: lets some through', DRIVE: 'a flame: hot, driven',
  CRUSHER: 'a wave in blocks: fewer bits', AUTOPAN: 'two speakers and the sound moving between them', HALL: 'a concert hall', PLATE: 'a steel plate on springs, ringing',
  ROOM: 'a room with a door', GATED: 'a fence: the reverb cut short', ECHO: 'repeats, dying away', 'PING-PONG': 'a bat and its ball: left, right',
  ENSEMBLE: 'three singers: a chorus', FLANGER: 'a comb', PHASER: 'a swirl', 'TAPE ECHO': 'reel to reel, past the heads', SHIMMER: 'a sparkle',
  COMPRESSOR: 'a spring squeezed between two plates: the compressor', TRANSIENT: 'a wave with a lightning-bolt front: the transient shaper',
};
// every effect again at twelve: the strips, the menus, the pickers
const FX12 = {
  'TRANCE GATE': P => P.rect(1, 3, 2, 8, 'd').rect(0.5, 10, 4, 1.5, 'd').disc(2, 1.6, 1.3, 'r').rect(3, 4.5, 8.5, 2, 'W').outline().rect(4, 4, 2, 3, 'E').rect(8, 4, 2, 3, 'E').outline(),
  CHOPPER: P => P.rect(0.5, 2, 7, 7, 'm').rect(7.5, 4, 4, 2.5, 'n').outline().px(5, 4, '#').line(1, 8, 6, 8, 'W'),
  FILTER: P => P.poly([[0.5, 1], [11.5, 1], [7, 6], [7, 9], [5, 9], [5, 6]], 'o').outline().rect(1, 1, 10, 1, 'B').px(6, 11, 'A'),
  DRIVE: P => P.ell(6, 8, 4.5, 3.6, 'r').ell(6, 5, 2.6, 5, 'r').ell(3.6, 5, 1.4, 3.4, 'r').ell(8.6, 4, 1.4, 3.4, 'r').outline().ell(6, 8.6, 2.3, 2.2, 'y').ell(6, 7, 1.2, 2.6, 'y'),
  CRUSHER: P => { [4, 7, 9, 7, 4, 2].forEach((v, i) => P.rect(i * 2, 11 - v, 2, v, 'v')); return P.outline(); },
  AUTOPAN: P => P.rect(0, 3, 2.5, 6, 'd').rect(9.5, 3, 2.5, 6, 'd').rect(4, 5, 4, 2, 'b').poly([[2.5, 6], [5, 3], [5, 9]], 'b').poly([[9.5, 6], [7, 3], [7, 9]], 'b').outline(),
  HALL: P => P.poly([[1, 4], [6, 1], [11, 4]], 'w').rect(1, 4, 10, 1, 'w').rect(2, 5, 8, 4, 'w').rect(1, 9, 10, 2, 'w').outline().rect(1, 4, 10, 1, '#').rect(1, 9, 10, 1, '#').rect(3, 5, 1, 4, '#').rect(5, 5, 1, 4, '#').rect(7, 5, 1, 4, '#').rect(9, 5, 1, 4, '#').outline(),
  PLATE: P => P.rect(1, 5, 10, 5, 'm').outline().pxs([[2, 0], [3, 1], [2, 2], [3, 3], [8, 0], [9, 1], [8, 2], [9, 3]], '#').curve(p => Math.sin(p * 2 * Math.PI), 2, 9, 7, 1, 'G'),
  ROOM: P => P.rect(1, 1, 10, 6, 'y').rect(1, 7, 10, 4, 'n').outline().rect(4, 3, 3, 4, 'B').px(6, 5, 'J').rect(4, 7, 3, 1, 'B'),
  GATED: P => P.rect(1, 1, 2, 10, 'n').rect(5, 1, 2, 10, 'n').rect(9, 1, 2, 10, 'n').rect(1, 3, 10, 1.5, 'n').rect(1, 7, 10, 1.5, 'n').outline(),
  ECHO: P => { [9, 6, 4, 2].forEach((h, i) => P.rect(1 + i * 3, 11 - h, 2, h, 'c')); return P.outline(); },
  'PING-PONG': P => P.disc(4.6, 4.6, 3.8, 'r').bar(6.5, 6.5, 9.5, 10.5, 1.8, 'n').outline().disc(10, 2.2, 1.3, 'W').outline(),
  ENSEMBLE: P => { for (const [x, m] of [[2.5, 'r'], [9.5, 'g'], [6, 'b']]) P.ell(x, 10.5, 2.2, 2.6, m).disc(x, 5, 1.8, 's'); return P.outline().rect(0, 11, 12, 1, '#'); },
  FLANGER: P => { P.rect(1, 2, 10, 3, 'y'); for (const x of [1, 3, 5, 7, 9]) P.rect(x, 5, 1, 5, 'y'); return P.outline(); },
  PHASER: P => { const pts = []; for (let k = 0; k <= 40; ++k) { const t = k / 40 * 3.2 * Math.PI, r = 5.2 - k / 40 * 4.2; pts.push([6 + Math.cos(t) * r, 6 + Math.sin(t) * r]); } return P.bars(pts, 1.5, 'q').outline(); },
  'TAPE ECHO': P => P.disc(3.5, 4, 3, 'm').disc(8.5, 4, 3, 'm').outline().px(3, 3, '#').px(8, 3, '#').rect(1, 9, 10, 1, 'B').rect(5, 8, 2, 3, 'd').outline(),
  SHIMMER: P => P.poly([[6, 0.5], [7.3, 4.7], [11.5, 6], [7.3, 7.3], [6, 11.5], [4.7, 7.3], [0.5, 6], [4.7, 4.7]], 'y').outline().px(10, 1, 'A').px(1, 10, 'A'),
  COMPRESSOR: P => P.rect(1, 1, 10, 2, 'd').rect(1, 9, 10, 2, 'd').outline().line(1, 8, 3, 4, '#').line(4, 8, 6, 4, '#').line(7, 8, 9, 4, '#').line(9, 8, 10, 6, '#'),
  TRANSIENT: P => P.poly([[4.4, 0.5], [1, 7], [3.6, 7], [2.4, 11.5], [6.4, 4.5], [4, 4.5], [5.8, 0.5]], 'y').outline().curve(p => Math.sin(p * 2 * 2 * Math.PI) * (1 - p * 0.8), 6, 11, 6, 4, 'K', 1),
};
export const icons = {};
for (const [k, f] of Object.entries(FX)) icons['fx:' + k] = Object.assign({ is: IS[k] || k, 16: f }, FX12[k] ? { 12: FX12[k] } : {});
