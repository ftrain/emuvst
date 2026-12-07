// The start-up screen (ui/os/boot.js, spec 13.8): the machine's parts as they come online, and the extensions. Each
// is drawn once on a 16-unit grid and sampled at every size it has (12 for a LO-RES line and a menu, 16 for a HI-RES
// line and the LO-RES extensions row, 32 for the HI-RES row): the 32 is the same drawing with twice the pixels, its
// outline still one pixel, so it is finer, not fatter.
//   parts: a chip on its legs (ISD-88 with the eight track colours on its label, DSP-88 a wave, MXA-88 three faders),
//   the 68000 (CPU A and B, a long chip), the VDP-88 (a monitor), the IO-88 (a MIDI socket), the FDC-88 (a 3.5"
//   drive), the engine (an expansion card), the audio out (a loudspeaker), the sample and wavetable ROMs (cartridges),
//   DMAOS (the system disk), a song (a disk with a note), the sounds (keys), the effects (a stomp box), the grooves (a
//   step strip), the start-up screen (a monitor showing the badge).
//   extensions: VOICE a ribbon microphone, TABLE wave cards, CUBE the wavetable cube, SUBS a box in a box, MANGLES a
//   laundry mangle (two rollers and a crank), CHORDS three notes stacked, REMIX a record on a turntable, SMART MIX
//   faders and a spark, BAND a constellation, LO-RES a portable television, MIDI a five-pin plug, FLOPPY a disk with
//   a picture on its label.

// a pen on the 16-unit grid, for a size of n pixels: every coordinate times n / 16; outline and the rest per pixel
const Sc = (P, n) => {
  const k = n / 16, r = v => v * k, w = t => Math.max(1, Math.round(t * k));
  const S = {
    k, n,
    rect(x, y, rw, rh, ch) { P.rect(r(x), r(y), r(rw), r(rh), ch); return S; },
    poly(pts, ch) { P.poly(pts.map(([x, y]) => [r(x), r(y)]), ch); return S; },
    ell(cx, cy, rx, ry, ch) { P.ell(r(cx), r(cy), r(rx), r(ry), ch); return S; },
    disc(cx, cy, rad, ch) { P.disc(r(cx), r(cy), r(rad), ch); return S; },
    ring(cx, cy, rad, t, ch, a0, a1) { P.ring(r(cx), r(cy), r(rad), Math.max(1, t * k), ch, a0, a1); return S; },
    bar(x0, y0, x1, y1, wd, ch) { P.bar(r(x0), r(y0), r(x1), r(y1), Math.max(1, wd * k), ch); return S; },
    bars(pts, wd, ch) { P.bars(pts.map(([x, y]) => [r(x), r(y)]), Math.max(1, wd * k), ch); return S; },
    line(x0, y0, x1, y1, ch, t = 1) { P.line(Math.round(r(x0)), Math.round(r(y0)), Math.round(r(x1)), Math.round(r(y1)), ch, w(t)); return S; },
    dot(x, y, ch) { P.rect(r(x), r(y), Math.max(1, Math.round(k)), Math.max(1, Math.round(k)), ch); return S; },
    curve(fn, x0, x1, yc, amp, ch) { const a = Math.round(r(x0)), b = Math.round(r(x1)); P.curve(fn, a, b, Math.round(r(yc)), r(amp), ch, Math.max(1, Math.round(k))); return S; },
    outline(ch, diag) { P.outline(ch, diag); return S; },
    keyline(ch, diag) { P.keyline(ch, diag); return S; },
    seam(ch, o) { P.seam(ch, o); return S; },
    swap(a, b) { P.swap(a, b); return S; },
  };
  return S;
};
const sin = p => Math.sin(p * 2 * Math.PI);
// one drawing at the sizes given
const at = (is, draw, sizes) => { const o = { is }; for (const n of sizes) o[n] = P => { draw(Sc(P, n)); return P; }; return o; };
const LINE = [12, 16], ROW = [16, 32];

// ---------------------------------------------------------------- the chips
const dip = (S, face = 'd') => {
  S.rect(2, 4, 12, 8, face);
  for (let x = 3; x < 13; x += 3) { S.rect(x, 1, 1.5, 3, 'm'); S.rect(x, 12, 1.5, 3, 'm'); }
  return S.outline().rect(2, 7, 1, 2, '#');
};
const TRACKS = ['O', 'Z', 'L', 'A', 'U', 'V', 'Q', 'F']; // the eight track colours, near enough, in flat colours
export const icons = {
  'bt:chip': at('a chip on its legs: a part of the machine', S => dip(S).rect(5, 7, 6, 2, 'G'), LINE),
  'bt:isd': at('the ISD-88 sound chip: its label striped in the eight track colours', S => { dip(S); for (let i = 0; i < 8; ++i) S.rect(4 + i, 6, 1, 4, TRACKS[i]); }, LINE),
  'bt:dsp': at('the DSP-88 effects chip: a wave on its label', S => dip(S).curve(sin, 4, 12, 8, 1.6, 'A'), LINE),
  'bt:mxa': at('the MXA-88 mixing chip: three faders on its label', S => { dip(S); for (const [x, y] of [[4.5, 7.5], [7.5, 5.5], [10.5, 6.5]]) S.rect(x, 5, 1, 6, 'G').rect(x - 1, y, 3, 2, 'W'); }, LINE),
  'bt:cpu': at('the 68000: a long chip with many legs (CPU A and CPU B)', S => {
    S.rect(1, 5, 14, 6, 'd'); for (let x = 2; x < 15; x += 2) { S.rect(x, 2.5, 1, 2.5, 'm'); S.rect(x, 11, 1, 2.5, 'm'); }
    S.outline().rect(1, 7, 1, 2, '#').rect(4, 7, 8, 2, 'S'); }, LINE),
  'bt:vdp': at('the VDP-88: a monitor with a picture on it', S => {
    S.rect(1, 1, 14, 11, 'm').rect(5, 12, 6, 2, 'm').rect(3, 14, 10, 1.5, 'm').outline();
    S.rect(3, 3, 10, 7, 'K'); for (let i = 0; i < 4; ++i) S.rect(4 + i * 2, 5, 2, 3, TRACKS[i * 2]); }, LINE),
  'bt:io': at('the IO-88: a MIDI socket, five pins round a hole', S => {
    S.disc(8, 8, 7, 'm').outline().disc(8, 8, 5, 'K');
    for (const [x, y] of [[4, 8], [12, 8], [5.2, 5], [10.8, 5], [8, 4]]) S.dot(x - 0.5, y - 0.5, 'W'); S.rect(7, 11.5, 2, 1, 'G'); }, LINE),
  'bt:fdc': at('the FDC-88: a 3.5-inch drive, its slot, its button and its lamp', S => {
    S.rect(0.5, 4, 15, 8, 'm').outline().rect(2, 6, 12, 1.5, '#').rect(10, 9, 3, 1.5, 'G').rect(3, 9, 1.5, 1.5, 'L'); }, LINE),
  'bt:engine': at('the engine: an expansion card, its chips and its gold fingers', S => {
    S.rect(1, 2, 14, 10, 'g').rect(3, 12, 10, 2.5, 'y').outline();
    S.rect(3, 4, 4, 4, 'K').rect(9, 4, 4, 3, 'K'); for (let x = 4; x < 13; x += 2) S.rect(x, 12, 1, 2.5, '#'); S.rect(9, 9, 4, 1, 'D'); }, LINE),
  'bt:audio': at('the audio out: a loudspeaker in its cabinet', S => {
    S.rect(2.5, 0.5, 11, 15, 'n').outline().disc(8, 10, 4, 'd').disc(8, 10, 1.6, 'm').disc(8, 4, 1.8, 'd'); }, LINE),
  'bt:srom': at('the sample ROM: a cartridge with a sound wave on its label', S => {
    S.poly([[2, 1], [14, 1], [14, 13], [12, 15], [4, 15], [2, 13]], 'b').outline().rect(3, 3, 10, 7, 'W');
    S.curve(p => sin(p * 2) * (1 - p), 4, 12, 6.5, 2.4, 'U').rect(5, 12, 6, 1, '#'); }, LINE),
  'bt:trom': at('the wavetable ROM: a cartridge with three waves stacked on its label', S => {
    S.poly([[2, 1], [14, 1], [14, 13], [12, 15], [4, 15], [2, 13]], 'g').outline().rect(3, 3, 10, 7, 'W');
    S.line(4, 8, 7, 4, 'X').line(7, 4, 7, 8, 'X').line(7, 8, 10, 4, 'X').line(10, 4, 10, 8, 'X').rect(5, 12, 6, 1, '#'); }, LINE),
  'bt:os': at('DMAOS: the system disk, a blue floppy labelled with the badge', S => {
    S.rect(1, 1, 14, 14, 'b').outline().rect(4, 1, 7, 5, 'm').rect(8, 2, 2, 3, 'K').rect(3, 8, 10, 6, 'W'); for (let i = 0; i < 4; ++i) S.rect(4 + i * 2, 9.5, 1, 3, TRACKS[i * 2]); }, LINE),
  'bt:song': at('a song: a red floppy with a note on its label', S => {
    S.rect(1, 1, 14, 14, 'r').outline().rect(4, 1, 7, 5, 'm').rect(8, 2, 2, 3, 'K').rect(3, 8, 10, 6, 'W').ell(7, 12, 1.6, 1.2, 'K').rect(8, 9, 1, 3, 'K').rect(9, 9, 2, 1, 'K'); }, LINE),
  'bt:sounds': at('the sounds and kits: a row of piano keys', S => {
    S.rect(0.5, 3, 15, 10, 'w').outline(); for (let x = 3; x < 15; x += 3) S.rect(x, 3, 1, 10, '#'); for (const x of [2, 5, 11]) S.rect(x, 3, 2, 6, 'K'); }, LINE),
  'bt:effects': at('the effects: a stomp box, its footswitch and its lamp', S => {
    S.rect(2, 2, 12, 13, 'r').outline().rect(4, 4, 8, 3, 'K').dot(7.5, 5, 'E').disc(8, 11, 2.2, 'm'); }, LINE),
  'bt:grooves': at('the grooves: a strip of eight steps, some lit', S => {
    for (let i = 0; i < 8; ++i) S.rect(1 + i * 1.8, 4, 1.2, 8, [0, 3, 4, 6].includes(i) ? 'o' : 'd'); S.outline(); }, LINE),
  'bt:boot': at('the start-up screen: a monitor showing the badge, its eight bars', S => {
    S.rect(1, 1, 14, 11, 'm').rect(5, 12, 6, 2, 'm').rect(3, 14, 10, 1.5, 'm').outline().rect(3, 3, 10, 7, 'K'); for (let i = 0; i < 8; ++i) S.rect(4 + i, 4, 1, 5, TRACKS[i]); }, LINE),

  // ---------------------------------------------------------------- the extensions
  'ex:voice': at('VOICE: a ribbon microphone, its grille and its stand', S => {
    S.ell(8, 6, 4.5, 5.5, 'm').rect(7, 11, 2, 2.5, 'd').rect(4, 13.5, 8, 2, 'd').outline();
    for (let y = 3; y < 10; y += 2) S.rect(4.5, y, 7, 0.75, 'G'); S.rect(5, 2, 2, 1, 'W'); }, ROW),
  'ex:table': at('TABLE: three wave cards fanned out', S => {
    S.rect(6, 1, 9, 7, 'w').outline().rect(3.5, 4, 9, 7, 'w').outline().rect(1, 7, 9, 8, 'w').outline();
    S.curve(sin, 2, 9, 11, 2.2, 'X').line(8, 2, 13, 2, 'G').line(5, 5, 11, 5, 'G'); }, ROW),
  'ex:cube': at('CUBE: the wavetable cube, its lattice of frames at the corners', S => {
    S.poly([[1, 5], [6, 1], [15, 1], [10, 5]], 'c').poly([[10, 5], [15, 1], [15, 10], [10, 15]], 'b').rect(1, 5, 9, 10, 'g').outline();
    for (const [x, y] of [[2, 6], [8, 6], [2, 13], [8, 13], [5, 9.5], [13, 2], [13, 11], [7, 2]]) S.dot(x, y, 'J'); }, ROW),
  'ex:subs': at('SUBS: a box inside a box inside a box, a pattern within a pattern', S => {
    S.rect(1, 1, 14, 14, 'o').outline().rect(3.5, 3.5, 9, 9, 'y').outline().rect(6, 6, 4, 4, 'r').outline(); }, ROW),
  'ex:mangles': at('MANGLES: a laundry mangle, two rollers in a frame and the crank to turn them', S => {
    S.rect(2, 2, 2, 13, 'n').rect(11, 2, 2, 13, 'n').rect(1, 13.5, 13, 2, 'n').outline().ell(7.5, 4.5, 6, 1.6, 'w').outline().ell(7.5, 9.5, 6, 1.6, 'w').outline();
    S.bar(13, 5, 15, 5, 1.2, 'm').bar(15, 5, 15, 1.5, 1.2, 'm').outline(); }, ROW),
  'ex:chords': at('CHORDS: three notes stacked on one stem', S => {
    for (const y of [12.5, 8.5, 4.5]) S.ell(6, y, 2.8, 1.5, 'v').outline(); S.rect(8.5, 1, 1.5, 11.5, 'v').outline(); }, ROW),
  'ex:remix': at('REMIX: a record on a turntable, the arm across it', S => {
    S.rect(0.5, 1, 15, 14, 'n').outline().disc(7, 8, 6, 'K').disc(7, 8, 2, 'r').dot(6.5, 7.5, 'W').ring(7, 8, 4.2, 0.6, 'G');
    S.bar(13.5, 2.5, 13.5, 9, 1.2, 'm').bar(13.5, 9, 10.5, 11, 1.2, 'm'); }, ROW),
  'ex:smart': at('SMART MIX: three faders set by themselves, a spark over them', S => {
    for (const x of [3, 7, 11]) S.rect(x, 4, 1.2, 11, 'G'); S.rect(1.5, 11, 4, 2, 'm').rect(5.5, 7, 4, 2, 'm').rect(9.5, 9, 4, 2, 'm').outline();
    S.rect(12, 0.5, 1, 4, 'J').rect(10.5, 2, 4, 1, 'J'); }, ROW),
  'ex:band': at('BAND: a constellation on the night sky, its stars joined', S => {
    S.rect(0.5, 0.5, 15, 15, 'k').outline().line(3, 12, 6, 5, 'U').line(6, 5, 10, 8, 'U').line(10, 8, 13, 3, 'U');
    for (const [x, y] of [[3, 12], [6, 5], [10, 8], [13, 3]]) { S.dot(x - 1, y, 'J').dot(x + 1, y, 'J').dot(x, y - 1, 'J').dot(x, y + 1, 'J').dot(x, y, 'W'); } }, ROW),
  'ex:lores': at('LO-RES: a portable television, its aerial up', S => {
    S.rect(1, 5, 14, 10, 'n').outline().rect(2.5, 6.5, 8, 7, 'K').rect(12, 7, 2, 2, 'm').rect(12, 10.5, 2, 1, '#').rect(12, 12, 2, 1, '#');
    S.line(5, 4, 3, 0.5, '#').line(9, 4, 12, 0.5, '#'); for (let i = 0; i < 3; ++i) S.rect(3.5 + i * 2, 8, 2, 4, TRACKS[i * 3]); }, ROW),
  'ex:midi': at('MIDI: a five-pin plug on its cable', S => {
    S.disc(8, 7, 6.5, 'm').rect(6, 13, 4, 3, 'd').outline().disc(8, 7, 4.5, 'K');
    for (const [x, y] of [[4.5, 7], [11.5, 7], [5.5, 4.5], [10.5, 4.5], [8, 3.5]]) S.dot(x - 0.5, y - 0.5, 'S'); }, ROW),
  'ex:floppy': at('FLOPPY: a disk with a picture on its label, a song as a PNG', S => {
    S.rect(1, 1, 14, 14, 'd').outline().rect(4, 1, 7, 5, 'm').rect(8, 2, 2, 3, 'K').rect(3, 8, 10, 6, 'A');
    S.poly([[3, 14], [6, 10], [8, 12], [10, 9.5], [13, 14]], 'D').dot(10.5, 8.5, 'J'); }, ROW),
};
