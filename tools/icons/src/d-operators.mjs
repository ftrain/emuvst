// The operator kinds, at 32 (the operator cards), 16 and 12 (menus, lists, buttons). Each is the thing that makes
// the sound: a scope showing a sine (OSC), a radio (FM), a stack of wave cards (TABLE), a bent wave on a screen
// (PD), a guitar (PLUCK), a cassette (SAMPLE), a singing face (VOICE), a snare and sticks (DRUM), an empty socket (OFF).
import { sin, pd } from '../pen.mjs';

const OPS32 = {
  // a sine on an oscilloscope
  OSC: a => {
    a.rect(1, 3, 30, 24, 'm').rect(4, 6, 17, 16, 'k').rect(24, 26, 4, 3, 'd').rect(4, 26, 4, 3, 'd');
    a.ell(26, 10, 2.6, 2.6, 'd').ell(26, 18, 2.6, 2.6, 'd').rect(23, 23, 6, 1, 'G');
    a.outline();
    for (let y = 7; y < 22; y += 4) for (let x = 5; x < 21; x += 4) a.px(x, y, 'T');
    a.rect(4, 6, 17, 1, 'G').rect(4, 6, 1, 16, 'G').rect(4, 22, 17, 1, 'W').rect(21, 6, 1, 17, 'W');
    a.curve(sin, 5, 20, 14, 5.5, 'A', 1);
    a.px(26, 9, 'W').px(26, 17, 'W');
    return a.rows(); },
  // two sines, linked: one modulates the other
  FM: a => {
    a.line(23, 11, 29, 1, 'm', 1).rect(28, 0, 2, 2, 'm');
    a.rect(3, 4, 18, 2, 'd').rect(3, 4, 2, 8, 'd').rect(19, 4, 2, 8, 'd');
    a.rect(1, 10, 30, 20, 'o');
    a.outline();
    a.rect(4, 13, 12, 13, 'd'); for (let y = 15; y < 25; y += 3) a.rect(5, y, 10, 1, '#');
    a.rect(18, 13, 10, 7, 'w').rect(18, 12, 10, 1, '#').rect(18, 20, 10, 1, '#').rect(17, 12, 1, 9, '#').rect(28, 12, 1, 9, '#');
    a.curve(sin, 18, 27, 16, 2.4, 'K'); a.rect(23, 13, 1, 7, 'E');
    a.disc(20.5, 24.5, 2.5, 'm').disc(25.5, 24.5, 2.5, 'm'); a.ring(20.5, 24.5, 3.4, 1, '#').ring(25.5, 24.5, 3.4, 1, '#');
    return a.rows(); },
  // a stack of waves: the frames of a table, front to back
  TABLE: a => {
    const card = (x, y, fn) => { a.rect(x, y, 20, 13, 'k'); for (let i = 0; i < 20; ++i) { a.px(x + i, y - 1, '#'); a.px(x + i, y + 13, '#'); } for (let j = -1; j < 14; ++j) { a.px(x - 1, y + j, '#'); a.px(x + 20, y + j, '#'); } a.curve(fn, x + 1, x + 18, y + 6, 4, 'X', 1); };
    card(11, 2, p => 1 - 2 * p); card(6, 9, p => (p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4)); card(1, 17, sin);
    return a.rows(); },
  // a wave bent out of shape: phase distortion
  PD: a => {
    a.rect(1, 3, 30, 26, 'q'); a.outline(); a.rect(3, 5, 26, 22, 'k');
    a.curve(sin, 4, 27, 16, 8, 'G'); for (let x = 5; x < 28; x += 2) a.px(x, 16, 'T');
    a.curve(pd, 4, 27, 16, 8, 'F', 2);
    return a.rows(); },
  // a guitar, its string plucked
  PLUCK: a => {
    a.ell(13, 23, 9, 7.5, 'n').ell(13, 13.5, 6.5, 5.5, 'n').rect(11, 0, 5, 3, 'B').rect(12, 3, 3, 8, 'B');
    a.outline();
    a.ell(13, 18, 2.6, 2.6, 'K').rect(9, 26, 9, 2, 'K');
    a.line(12, 1, 12, 26, 'S').line(14, 1, 14, 26, 'S');
    a.line(22, 12, 28, 12, 'y').line(23, 13, 28, 13, 'y').line(24, 14, 28, 14, 'y').line(25, 15, 27, 15, 'y').px(26, 16, 'y');
    a.px(21, 11, '#').line(22, 11, 29, 11, '#').line(29, 12, 29, 14, '#').line(28, 15, 28, 16, '#').px(27, 17, '#').px(26, 17, '#').px(25, 16, '#').px(24, 15, '#').px(23, 14, '#').px(22, 13, '#').px(21, 12, '#');
    a.line(18, 6, 20, 4, 'K').line(19, 8, 22, 7, 'K').line(17, 4, 18, 2, 'K');
    return a.rows(); },
  // a cassette: a recording
  SAMPLE: a => {
    a.rect(1, 5, 30, 22, 'd');
    a.outline();
    a.rect(4, 8, 24, 11, 'w').rect(4, 9, 24, 2, 'O').rect(9, 13, 14, 5, 'K');
    a.ell(12, 15.5, 2.2, 2.2, 'W').ell(20, 15.5, 2.2, 2.2, 'W').px(11, 15, 'K').px(19, 15, 'K');
    a.rect(14, 14, 4, 3, 'B');
    for (let x = 7; x < 25; ++x) a.px(x, 21, '#'); a.line(7, 21, 5, 26, '#').line(24, 21, 26, 26, '#'); a.rect(8, 22, 16, 4, 'G').rect(7, 25, 18, 1, 'G');
    a.px(10, 24, 'K').px(21, 24, 'K').px(3, 7, 'S').px(28, 7, 'S').px(3, 24, 'S').px(28, 24, 'S');
    return a.rows(); },
  // a face, singing, and its note
  VOICE: a => {
    a.ell(12, 18, 11, 12, 's').rect(23, 3, 2, 14, 'K').ell(22, 18, 3.6, 2.8, 'p').rect(24, 3, 6, 3, 'p');
    a.outline();
    a.rect(23, 4, 1, 13, '#');
    a.rect(6, 13, 2, 2, '#').rect(15, 13, 2, 2, '#').rect(5, 11, 3, 1, '#').rect(15, 11, 3, 1, '#');
    a.ell(11.5, 23, 3.4, 3.6, 'R').rect(10, 25, 3, 1, 'E');
    a.px(4, 18, 'F').px(5, 18, 'F').px(18, 18, 'F').px(19, 18, 'F');
    return a.rows(); },
  // a snare drum and its sticks
  DRUM: a => {
    a.ell(16, 26, 14, 4, 'r').rect(2, 14, 28, 12, 'r').ell(16, 14, 14, 4, 'w');
    a.line(5, 1, 15, 11, 'n', 2).line(27, 1, 18, 10, 'n', 2);
    a.outline();
    a.ell(16, 14, 14, 4, 'w');
    for (let x = 2; x < 30; ++x) { a.px(x, 18, 'S'); } for (const x of [6, 11, 16, 21, 26]) a.line(x, 18, x, 27, 'S');
    a.ell(16, 13, 3, 1.2, 'W');
    a.line(5, 1, 14, 10, 'n', 2).line(27, 1, 19, 9, 'n', 2);
    return a.rows(); },
  // an empty socket: nothing plugged in
  OFF: a => {
    a.rect(4, 3, 24, 26, 'w');
    a.outline();
    a.ell(16, 16, 8.5, 8.5, 'm');
    a.ring(16, 16, 8.5, 1, '#');
    a.rect(12, 13, 2, 6, 'K').rect(19, 13, 2, 6, 'K').rect(15, 22, 3, 2, 'K');
    a.px(16, 5, 'G').px(16, 27, 'G');
    return a.rows(); },
  // a laundry mangle: two rollers in a wooden frame and a crank; the notes go in at the top, pressed flat below
  MANGLE: a => {
    a.rect(5, 6, 3, 21, 'n').rect(22, 6, 3, 21, 'n').rect(2, 26, 26, 3, 'n');
    a.rect(3, 9, 24, 5, 'w').rect(3, 15, 24, 5, 'w');
    a.disc(28.5, 17.5, 2.5, 'm').bar(28, 17, 29, 6, 2, 'm');
    a.rect(10, 21, 10, 4, 'w');
    a.outline();
    a.line(3, 14, 26, 14, '#');
    a.rect(28, 4, 3, 3, 'R');
    a.rect(13, 0, 1, 7, 'K').rect(11, 5, 3, 3, 'K').rect(14, 0, 3, 1, 'K').rect(16, 1, 1, 2, 'K');
    a.rect(11, 22, 2, 2, 'A').rect(14, 23, 2, 1, 'A').rect(17, 22, 2, 2, 'A');
    return a.rows(); },
};
const OPS16 = {
  OSC: a => { a.rect(0, 1, 16, 13, 'm').rect(2, 3, 9, 8, 'k'); a.px(13, 4, 'd').px(13, 8, 'd'); a.outline(); a.curve(sin, 2, 10, 7, 2.4, 'A'); return a.rows(); },
  FM: a => { a.line(10, 5, 14, 0, 'm').rect(1, 5, 14, 10, 'o'); a.outline(); a.rect(3, 7, 5, 6, 'd').rect(3, 8, 5, 1, '#').rect(3, 10, 5, 1, '#'); a.rect(9, 7, 4, 3, 'W').px(11, 7, 'E').px(11, 8, 'E').px(11, 9, 'E'); a.rect(9, 11, 2, 2, 'm').px(12, 12, 'K'); return a.rows(); },
  TABLE: a => {
    const card = (x, y, fn) => { a.rect(x, y, 10, 6, 'k'); for (let i = -1; i < 11; ++i) { a.px(x + i, y - 1, '#'); a.px(x + i, y + 6, '#'); } for (let j = -1; j < 7; ++j) { a.px(x - 1, y + j, '#'); a.px(x + 10, y + j, '#'); } a.curve(fn, x, x + 9, y + 3, 2, 'X'); };
    card(5, 1, p => 1 - 2 * p); card(3, 5, p => (p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4)); card(1, 9, sin); return a.rows(); },
  PD: a => { a.rect(0, 1, 16, 14, 'q'); a.outline(); a.rect(1, 2, 14, 12, 'k'); a.curve(pd, 2, 13, 8, 4, 'F', 1); return a.rows(); },
  PLUCK: a => { a.ell(7, 12, 5, 4, 'n').ell(7, 7, 3.5, 3, 'n').rect(6, 0, 3, 5, 'B'); a.outline(); a.ell(7, 9.5, 1.3, 1.3, 'K'); a.line(7, 0, 7, 14, 'S'); a.rect(12, 5, 3, 2, 'y').px(13, 7, 'y'); a.px(11, 4, '#').px(12, 4, '#').px(13, 4, '#').px(14, 4, '#').px(15, 5, '#').px(15, 6, '#').px(14, 7, '#').px(13, 8, '#').px(12, 7, '#').px(11, 6, '#').px(11, 5, '#'); return a.rows(); },
  SAMPLE: a => a.rect(0.5, 2, 15, 12, 'd').outline().rect(2, 4, 12, 6, 'w').rect(2, 4, 12, 1, 'O').rect(4, 6, 8, 3, 'K').disc(5.5, 7.5, 1.2, 'W').disc(10.5, 7.5, 1.2, 'W').poly([[3.5, 14], [5, 11], [11, 11], [12.5, 14]], 'G').line(5, 11, 10, 11, '#').line(4, 12, 4, 13, '#').line(11, 12, 11, 13, '#'),
  VOICE: a => { a.ell(6, 9, 6, 6.5, 's').rect(12, 1, 1, 8, 'K').ell(11.5, 9, 2, 1.5, 'p').rect(12, 1, 3, 2, 'p'); a.outline(); a.px(3, 7, '#').px(8, 7, '#'); a.ell(5.5, 12, 1.6, 1.8, 'R'); return a.rows(); },
  DRUM: a => { a.ell(8, 13, 7, 2, 'r').rect(1, 7, 14, 6, 'r').ell(8, 7, 7, 2, 'w'); a.line(2, 0, 7, 5, 'n').line(14, 0, 9, 5, 'n'); a.outline(); a.ell(8, 7, 7, 2, 'w'); a.line(1, 9, 14, 9, 'S'); a.line(2, 0, 7, 5, 'n').line(14, 0, 9, 5, 'n'); return a.rows(); },
  OFF: a => { a.rect(1, 1, 14, 14, 'w'); a.outline(); a.ell(8, 8, 5, 5, 'm'); a.ring(8, 8, 5, 1, '#'); a.rect(6, 6, 1, 3, 'K').rect(9, 6, 1, 3, 'K'); return a.rows(); },
  MANGLE: a => { a.rect(2, 4, 2, 11, 'n').rect(12, 4, 2, 11, 'n').rect(0, 14, 16, 2, 'n'); a.rect(1, 5, 14, 3, 'w').rect(1, 8, 14, 3, 'w'); a.outline(); a.line(1, 8, 14, 8, '#'); a.rect(7, 0, 1, 4, 'K').rect(6, 3, 2, 1, 'K'); a.rect(6, 12, 4, 1, 'A'); return a.rows(); },
};
const OPS12 = {
  OFF: a => a.bits(0, 0, ['............', '.##########.', '#wwwwwwwwww#', '#www####www#', '#ww#mmmm#ww#', '#w#m#mm#m#w#', '#w#m#mm#m#w#', '#w#mmmmmm#w#', '#ww#mmmm#ww#', '#www####www#', '#wwwwwwwwww#', '.##########.']),
  OSC: a => { a.rect(0, 1, 12, 10, 'm').rect(1, 2, 8, 7, 'k'); a.outline(); a.curve(sin, 1, 8, 5, 2, 'A'); a.px(10, 4, 'd'); return a.rows(); },
  FM: a => { a.line(8, 3, 11, 0, 'm').rect(1, 3, 10, 8, 'o'); a.outline(); a.rect(2, 5, 4, 4, 'd').rect(2, 6, 4, 1, '#').rect(2, 8, 4, 1, '#'); a.rect(7, 5, 3, 2, 'W').px(8, 5, 'E').px(8, 6, 'E'); a.px(8, 8, 'K'); return a.rows(); },
  TABLE: a => { for (const [x, y] of [[4, 0], [2, 3], [0, 6]]) { a.rect(x, y, 8, 5, 'k'); for (let i = -1; i < 9; ++i) { a.px(x + i, y - 1, '#'); a.px(x + i, y + 5, '#'); } for (let j = -1; j < 6; ++j) { a.px(x - 1, y + j, '#'); a.px(x + 8, y + j, '#'); } a.curve(sin, x, x + 7, y + 2, 1.5, 'X'); } return a.rows(); },
  PD: a => { a.rect(0, 1, 12, 10, 'q'); a.outline(); a.rect(1, 2, 10, 8, 'k'); a.curve(pd, 1, 10, 6, 3, 'F'); return a.rows(); },
  PLUCK: a => { a.ell(5, 9, 4, 3, 'n').ell(5, 5.5, 2.8, 2.3, 'n').rect(4, 0, 2, 4, 'B'); a.outline(); a.px(5, 7, 'K').line(5, 0, 5, 11, 'S'); a.rect(9, 3, 2, 2, 'y'); return a.rows(); },
  SAMPLE: a => a.rect(0.5, 2, 11, 8, 'd').outline().rect(2, 3, 8, 4, 'w').rect(2, 3, 8, 1, 'O').rect(3, 5, 6, 1, 'K').px(4, 5, 'W').px(7, 5, 'W').rect(3, 8, 6, 2, 'G').line(3, 8, 8, 8, '#'),
  VOICE: a => { a.ell(5, 6.5, 5, 5, 's').rect(9, 0, 1, 5, 'K').rect(9, 0, 3, 1, 'p').ell(9, 5, 1.5, 1.2, 'p'); a.outline(); a.px(3, 5, '#').px(6, 5, '#'); a.rect(4, 8, 2, 2, 'R'); return a.rows(); },
  DRUM: a => { a.ell(6, 10, 5.5, 1.6, 'r').rect(1, 5, 10, 5, 'r').ell(6, 5, 5.5, 1.6, 'w'); a.line(1, 0, 5, 4, 'n').line(11, 0, 7, 4, 'n'); a.outline(); a.ell(6, 5, 5.5, 1.6, 'w'); a.line(1, 7, 10, 7, 'S'); return a.rows(); },
  MANGLE: a => { a.rect(1, 3, 2, 8, 'n').rect(9, 3, 2, 8, 'n').rect(0, 10, 12, 2, 'n'); a.rect(0, 4, 12, 2, 'w').rect(0, 6, 12, 2, 'w'); a.outline(); a.line(0, 6, 11, 6, '#'); a.rect(5, 0, 1, 3, 'K'); return a.rows(); },
};

const IS = {
  OSC: 'an oscilloscope showing a sine: the oscillator', FM: 'a transistor radio: FM, one wave bending another',
  TABLE: 'a stack of wave cards, front to back: the wavetable', PD: 'a screen with a bent sine: phase distortion',
  PLUCK: 'a guitar, its string plucked', SAMPLE: 'a cassette: a recording', VOICE: 'a face, singing', DRUM: 'a snare drum and its sticks',
  OFF: 'an empty socket: nothing plugged in',
  MANGLE: 'a laundry mangle: notes fed through its rollers come out changed',
};
export const icons = {};
for (const k of Object.keys(OPS32)) {
  icons['o' + k] = { is: IS[k] + ' (small)', 12: OPS12[k] };
  icons['T_' + k] = { is: IS[k], 32: OPS32[k], 16: OPS16[k], 12: 'o' + k };
}
icons['fx:OFF'] = { is: 'an empty socket: no effect', 32: 'T_OFF', 16: 'T_OFF', 12: 'oOFF' };
