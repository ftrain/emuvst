// The synthesis kinds past DRUM (spec 54: PHYS, ADD, SPECTRA, VECTOR, LA, SHAPER, FORMANT, CHAOS). Until the visual
// pass draws them their own, each stands under the nearest kind's picture (a size names another icon: make_icons.mjs).
const like = (is, of) => ({ is, 32: 'T_' + of, 24: 'T_' + of, 16: 'T_' + of, 12: 'T_' + of });
export const icons = {
  T_PHYS: like('a guitar, as PLUCK has: a string or a pipe, bowed, blown or struck', 'PLUCK'),
  T_ADD: like('a wave on a screen, as OSC has: partials added up', 'OSC'),
  T_SPECTRA: like('a cassette, as SAMPLE has: a recording, its spectrum held', 'SAMPLE'),
  T_VECTOR: like('a stack of screens, as TABLE has: waves mixed by a joystick', 'TABLE'),
  T_LA: like('a cassette, as SAMPLE has: a sampled attack on a synthesised sustain', 'SAMPLE'),
  T_SHAPER: like('a bent wave, as PD has: a sine through a curve', 'PD'),
  T_FORMANT: like('a singer, as VOICE has: formants made as waves', 'VOICE'),
  T_CHAOS: like('a radio, as FM has: an oscillator that never repeats', 'FM'),
};
