// Writes the STELLATE 88 factory presets (docs/STELLATE88.md section 9) into ui/presets/:
//   patches.json  [{ name, cat, patch, lyric? }]   the ISD-88 voices, INIT first
//   kits.json     [{ name, cat, pads, kit: [8 patches] }]   pads in the band's lane order: K S C H O T R B
//   fx.json       [{ name, fx }]                   DSP-88 send-slot settings
//   inserts.json  [{ name, insert }]               per-track inserts: trance gates, choppers, ...
//   mangles.json  [{ name, tracks, mangles }]      mangle chains
//   grooves.json  [{ name, feel, bpm, swing, drums, bass }]   pattern grooves (drums on the band's lanes; bass in C)
//   node tools/make_presets.js
// Field names follow docs/STELLATE88.md sections 1, 3 and 4. A SAMPLE operator names its instrument by the
// library group (`sample: 'GRAND PIANO'`), a TABLE operator its set by name (`table: 'VOWELS'`).
// The library is the trimmed ROM (tools/trim_library.py): a preset whose own sample was dropped plays the kept one
// that serves it (BRIGHT PIANO plays GRAND PIANO, CRUNCH GUITAR and WAH GUITAR play CLEAN GUITAR, and so on).
'use strict';
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'ui', 'presets');

// ======================================================================= helpers
const RATIOS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16];
const R = x => { const i = RATIOS.indexOf(x); if (i < 0) throw new Error('ratio ' + x); return i; };
const env = (a, d, s, r) => ({ a, d, s, r });
const OPDEF = { type: 'OFF', wave: 0, pos: 0, ratio: 3, fine: 0, fixed: 0, hz: 440, level: 100, fb: 0, unison: 1, detune: 12, pan: 0, pw: 50,
  bend: 0, sample: '', rrMode: 1, slice: -1, start: 0, rev: 0, keytrack: 1, vel: 50, env: env(2, 400, 80, 300),
  table: '', morph: { on: 0, from: 0, stages: [], loop: 0 }, damp: 50, snap: 0, choir: 1, harmony: 0, voiceType: 1, vowel: 0, cons: 100, breath: 0 };
const op = o => Object.assign(JSON.parse(JSON.stringify(OPDEF)), o);
const W = { SINE: 0, TRIANGLE: 1, SAW: 2, PULSE: 3, 'TRI&SAW': 4, 'PULSE&SAW': 5, NOISE: 6, METAL: 7, 'PULSE&TRI': 11, 'PULSE&TRI&SAW': 12 };
const PDS = { SAW: 0, SQUARE: 1, PULSE: 2, 'DOUBLE SINE': 3, 'SAW-PULSE': 4, 'RESO 1': 5, 'RESO 2': 6, 'RESO 3': 7 };
const DRUMS = ['BOOM KICK', 'CLUB KICK', 'BOOM SNARE', 'CLUB SNARE', 'TOM', 'CONGA', 'RIM', 'CLAP', 'CLOSED HAT', 'OPEN HAT', 'CYMBAL', 'COWBELL'];
const osc = (w, o) => op(Object.assign({ type: 'OSC', wave: W[w] }, o));
const fm = (ratio, o) => op(Object.assign({ type: 'FM', ratio: R(ratio) }, o));
const tab = (t, o) => op(Object.assign({ type: 'TABLE', table: t }, o));
const pd = (sh, o) => op(Object.assign({ type: 'PD', wave: PDS[sh] }, o));
const pluck = (exc, o) => op(Object.assign({ type: 'PLUCK', wave: ['NOISE', 'SOFT', 'PICK', 'BOWED'].indexOf(exc) }, o));
const smp = (name, o) => op(Object.assign({ type: 'SAMPLE', sample: name, rrMode: 1 }, o));
const voice = o => op(Object.assign({ type: 'VOICE', choir: 1, harmony: 0, voiceType: 1, cons: 80, breath: 10 }, o));
const drum = (model, o) => op(Object.assign({ type: 'DRUM', wave: DRUMS.indexOf(model), keytrack: 0, fixed: 1 }, o));
const morph = (from, stages, loop) => ({ on: 1, from, stages: stages.map(([to, time, sync]) => ({ to, time, sync: sync || 0 })), loop: loop || 0 });
const lfo = (shape, rate, o) => Object.assign({ shape, rate, sync: 0, delay: 0, retrig: 1, uni: 0 }, o);
// Vibrato in a player's units. The engine's free LFO runs at 0.02 Hz x 2^(rate/127 x 12) (rate 64 is 1.3 Hz) and a PITCH
// route moves 24 semitones at amount 100 (amount 5 is 120 cents). The factory vibratos were written as rate 60-72 and
// amount 3-10, meant as about 5 Hz and a few cents; they played at 1 to 2 Hz and 70 to 240 cents each way: Paul's
// "endless pitch wobble", "everything sounds drunk". Now each says its rate in Hz and its depth in cents (each way).
const HZ = hz => Math.round(127 / 12 * Math.log2(hz / 0.02));
const CENTS = c => Math.round(c / 24 * 100) / 100; // a PITCH route's amount for c cents at the source's full swing
const SRC = { ENV: 1, LFO1: 2, LFO2: 3, GLFO: 4, VEL: 5, KEY: 6, WHEEL: 7, RAND: 8, AMP: 9, LANE: 10, SINGER: 11, RELVEL: 14, PRESS: 15 }; // (RELEASE VEL, PRESSURE: spec 57.3)
// a route's destination by its name (Dests.h; the presets once wrote the old numbers, gone 2026-12-09)
const DST = { PITCH: 'PITCH', CUT: 'CUTOFF', RES: 'RESONANCE', DRIVE: 'DRIVE', TPOS: 'TABLE X', FM: 'FM AMOUNT', OPA: 'OP A LEVEL', OPB: 'OP B LEVEL',
  OPC: 'OP C LEVEL', OPD: 'OP D LEVEL', PAN: 'VOICE PAN', VOL: 'VOICE VOLUME', BEND: 'BEND', DETUNE: 'DETUNE', START: 'SAMPLE START',
  LFO1RATE: 'LFO 1 RATE', LFO2RATE: 'LFO 2 RATE', PW: 'PULSE WIDTH', VOWEL: 'VOWEL', AGE: 'AGE', TPOSY: 'TABLE Y', TPOSZ: 'TABLE Z' };
const route = (s, d, amt) => ({ src: SRC[s], dst: DST[d], amt });
const SYNC = { FREE: 0, '4 BARS': 1, '2 BARS': 2, '1 BAR': 3, '1/2': 4, '1/4': 5, '1/8': 6, '1/16': 7, '1/32': 8, '1/4 T': 9, '1/8 T': 10, '1/16 T': 11, '1/8 DOT': 12 };
const FILT = { OFF: 0, LP12: 1, LP24: 2, BAND: 3, HIGH: 4, NOTCH: 5 };
const ALGO = { STACK: 0, 'TWO INTO TWO': 1, 'TWO PAIRS': 2, 'THREE AND ONE': 3, 'ONE TO THREE': 4, 'PAIR AND TWO': 5, Y: 6, RING: 7, 'FEEDBACK LOOP': 8, 'THREE TO ONE': 9, 'CHAIN AND CARRIER': 10, LAYER: 11 };
function patch(name, o) {
  const p = Object.assign({ name, algo: 11, filter: 1, cut: 110, res: 10, drive: 0, grit: 0, keytrack: 30, fenv: 0, menv: env(5, 300, 0, 300),
    glide: 0, glideMode: 0, accent: 50, panMode: 0, width: 30, bits: 16, rate: 0, crush: 0, age: 0, level: 90, note: 60, choke: 0,
    speech: { rate: 100, size: 100, vib: 30, glide: 35 } }, o);
  if (typeof p.algo === 'string') p.algo = ALGO[p.algo];
  if (typeof p.filter === 'string') p.filter = FILT[p.filter];
  p.ops = (o.ops || []).slice(); while (p.ops.length < 4) p.ops.push(op({}));
  p.lfo = (o.lfo || []).slice(); while (p.lfo.length < 2) p.lfo.push(lfo(p.lfo.length ? 7 : 0, p.lfo.length ? 30 : 50));
  p.mod = (o.mod || []).slice(); while (p.mod.length < 6) p.mod.push({ src: 0, dst: 'OFF', amt: 0 });
  return p;
}
const PATCHES = [];
const P = (cat, name, o, extra) => PATCHES.push(Object.assign({ name, cat, patch: patch(name, o) }, extra || {}));

// ======================================================================= INIT
P('INIT', 'INIT', { ops: [osc('SAW', { env: env(2, 400, 80, 300) })] });

// ======================================================================= BASS
const acid = (name, o) => P('BASS', name, Object.assign({ algo: 'LAYER', filter: 'LP24', cut: 46, res: 78, drive: 25, fenv: 70, keytrack: 20,
  menv: env(0, 220, 0, 120), glide: 70, glideMode: 2, accent: 80, ops: [osc('SAW', { env: env(0, 900, 70, 40), vel: 30 })], mod: [route('VEL', 'CUT', 15)] }, o));
acid('ACID BOX', {});
acid('ACID SQUELCH', { res: 90, cut: 38, fenv: 85, drive: 45, menv: env(0, 160, 0, 90), accent: 95 });
acid('ACID RUBBER', { ops: [osc('PULSE', { pw: 50, env: env(0, 700, 60, 40) })], res: 70, cut: 50, fenv: 55 });
acid('ACID DEEP', { cut: 30, res: 64, fenv: 50, drive: 10, menv: env(0, 400, 10, 150), accent: 65 });
acid('ACID SCREAM', { cut: 56, res: 96, drive: 70, fenv: 75, grit: 30, lfo: [lfo(1, 0, { sync: SYNC['2 BARS'] })], mod: [route('LFO1', 'CUT', 25), route('VEL', 'CUT', 15)] });
P('BASS', 'BOOM SUB', { algo: 'LAYER', filter: 'LP12', cut: 70, res: 0, drive: 30, glide: 50, glideMode: 1, ops: [osc('SINE', { env: env(0, 1800, 0, 300), bend: 0 }),
  osc('TRIANGLE', { level: 25, env: env(0, 120, 0, 50) })], mod: [route('ENV', 'PITCH', 12)], menv: env(0, 45, 0, 40) });
P('BASS', 'SUB BASS', { filter: 'LP12', cut: 60, ops: [osc('SINE', { env: env(2, 300, 90, 120) }), osc('TRIANGLE', { level: 30, env: env(2, 300, 90, 120) })] });
P('BASS', 'FAT BASS', { algo: 'LAYER', filter: 'LP24', cut: 58, res: 25, drive: 30, fenv: 45, menv: env(0, 260, 20, 150), glide: 20, glideMode: 1,
  ops: [osc('SAW', { unison: 2, detune: 10 }), osc('PULSE', { pw: 35, ratio: R(0.5), level: 70 }), osc('SINE', { ratio: R(0.5), level: 60 })] });
P('BASS', 'SQUARE BASS', { filter: 'LP24', cut: 62, res: 20, fenv: 30, menv: env(0, 200, 10, 100), ops: [osc('PULSE', { pw: 50, env: env(0, 500, 70, 80) }), osc('PULSE', { pw: 25, ratio: R(0.5), level: 50 })] });
P('BASS', 'LADDER BASS', { filter: 'LP24', cut: 52, res: 35, drive: 35, fenv: 55, menv: env(0, 300, 25, 150), glide: 35, glideMode: 1,
  ops: [osc('SAW', { env: env(0, 800, 80, 90) }), osc('SAW', { fine: 7, level: 80 }), osc('PULSE', { ratio: R(0.5), level: 60 })] });
P('BASS', 'FM BASS', { algo: 'TWO PAIRS', filter: 'LP12', cut: 90, ops: [fm(1, { level: 60, fb: 30, env: env(0, 260, 20, 120) }), fm(1, { env: env(0, 700, 70, 90) }),
  fm(2, { level: 35, env: env(0, 150, 0, 100) }), fm(0.5, { level: 70, env: env(0, 600, 70, 90) })], mod: [route('VEL', 'FM', 30)] });
P('BASS', 'WAVE BASS', { filter: 'LP24', cut: 70, res: 30, bits: 10, rate: 2, ops: [tab('DIGITAL 3', { pos: 20, env: env(0, 500, 70, 80), morph: morph(0, [[5, 300]], 0) })] });
P('BASS', 'WOW BASS', { filter: 'LP24', cut: 64, res: 40, ops: [voice({ voiceType: 0, vowel: -60, env: env(10, 400, 80, 120) }), osc('SAW', { level: 40 })],
  lfo: [lfo(0, 0, { sync: SYNC['1/4'] })], mod: [route('LFO1', 'VOWEL', 60), route('LFO1', 'CUT', 30)] }, { lyric: 'wow wow wow wow' });
P('BASS', 'UPRIGHT BASS', { filter: 'LP12', cut: 96, ops: [smp('UPRIGHT BASS', { env: env(0, 2200, 0, 200), vel: 60 })] });
P('BASS', 'FINGER BASS', { filter: 'LP12', cut: 104, ops: [smp('FINGER BASS', { env: env(0, 2600, 30, 160) })] });
P('BASS', 'PICK BASS', { filter: 'LP12', cut: 110, drive: 15, ops: [smp('PICK BASS', { env: env(0, 2200, 30, 120) })] });
P('BASS', 'SLAP BASS', { filter: 'OFF', ops: [smp('SLAP BASS', { env: env(0, 1800, 20, 120), vel: 70 })] });
P('BASS', 'FRETLESS BASS', { filter: 'LP12', cut: 98, glide: 40, glideMode: 1, ops: [smp('FRETLESS BASS', { env: env(4, 3000, 50, 200) })], lfo: [lfo(0, HZ(5.0), { delay: 400 })], mod: [route('LFO1', 'PITCH', CENTS(10))] });
P('BASS', 'CONTRABASS', { filter: 'LP12', cut: 90, ops: [smp('CELLO', { env: env(30, 2000, 85, 300) })] });
P('BASS', 'REESE BASS', { filter: 'LP24', cut: 60, res: 20, drive: 35, ops: [osc('SAW', { unison: 3, detune: 28 }), osc('SAW', { fine: 14, unison: 2, detune: 20 })],
  lfo: [lfo(0, 25)], mod: [route('LFO1', 'CUT', 18), route('LFO1', 'DETUNE', 20)] });
P('BASS', 'PD BASS', { algo: 'LAYER', filter: 'OFF', ops: [pd('RESO 2', { pos: 70, env: env(0, 600, 40, 100) })], menv: env(0, 220, 0, 100), mod: [route('ENV', 'TPOS', 60)] });
P('BASS', 'PLUCK BASS', { filter: 'LP12', cut: 80, ops: [pluck('PICK', { pos: 60, damp: 70, env: env(0, 2000, 0, 200) })] });
P('BASS', 'SYNTH BASS', { filter: 'LP12', cut: 100, ops: [smp('SYNTH BASS', { env: env(0, 1500, 60, 100) })] });

// ======================================================================= LEAD
P('LEAD', 'SAW LEAD', { filter: 'LP24', cut: 92, res: 30, drive: 20, glide: 40, glideMode: 1, ops: [osc('SAW', { unison: 2, detune: 10 }), osc('SAW', { ratio: R(2), level: 35 })],
  lfo: [lfo(0, HZ(5.5), { delay: 350 })], mod: [route('LFO1', 'PITCH', CENTS(15)), route('WHEEL', 'CUT', 30)] });
P('LEAD', 'SQUARE LEAD', { filter: 'LP12', cut: 100, glide: 30, glideMode: 1, ops: [osc('PULSE', { pw: 50 }), osc('PULSE', { pw: 30, ratio: R(2), level: 30 })], lfo: [lfo(0, HZ(5.5), { delay: 300 })], mod: [route('LFO1', 'PITCH', CENTS(15))] });
P('LEAD', 'SYNC LEAD', { algo: 'PAIR AND TWO', filter: 'LP24', cut: 100, res: 20, ops: [tab('SYNC SWEEP', { pos: 10, morph: morph(0, [[7, 700]], 2) }), osc('SAW', { level: 60 }), osc('PULSE', { ratio: R(0.5), level: 30 })],
  mod: [route('WHEEL', 'TPOS', 60)] });
P('LEAD', 'PULSE LEAD', { filter: 'LP12', cut: 104, bits: 8, rate: 2, ops: [osc('PULSE', { pw: 25 })], lfo: [lfo(1, 40)], mod: [route('LFO1', 'PW', 30)] });
P('LEAD', 'LEAD GUITAR', { filter: 'LP12', cut: 100, drive: 50, glide: 20, glideMode: 1, ops: [smp('DIST GUITAR', { env: env(0, 4000, 70, 300) })], lfo: [lfo(0, HZ(5.5), { delay: 500 })], mod: [route('LFO1', 'PITCH', CENTS(18))] });
P('LEAD', 'SURF GUITAR', { filter: 'LP12', cut: 104, ops: [smp('CLEAN GUITAR', { env: env(0, 2500, 40, 300) })], lfo: [lfo(0, 80)], mod: [route('LFO1', 'VOL', 25)] });
P('LEAD', 'FM SAX', { algo: 'Y', filter: 'LP12', cut: 104, ops: [fm(1, { level: 40, fb: 40, env: env(30, 400, 50, 150) }), fm(3, { level: 45, env: env(20, 300, 60, 150) }),
  fm(1, { level: 30, fb: 70, env: env(0, 120, 10, 80) }), fm(1, { env: env(25, 500, 90, 180) })], lfo: [lfo(0, HZ(5.2), { delay: 450 })], mod: [route('LFO1', 'PITCH', CENTS(15)), route('VEL', 'FM', 30), route('ENV', 'PITCH', CENTS(-30))], menv: env(0, 80, 0, 50) });
P('LEAD', 'FM TRUMPET', { algo: 'THREE TO ONE', filter: 'LP12', cut: 108, ops: [fm(1, { level: 55, env: env(70, 300, 70, 150) }), fm(2, { level: 25, env: env(90, 300, 60, 150) }),
  fm(3, { level: 18, fb: 30, env: env(0, 90, 0, 60) }), fm(1, { env: env(30, 400, 85, 160) })], lfo: [lfo(0, HZ(5.5), { delay: 500 })], mod: [route('LFO1', 'PITCH', CENTS(12)), route('VEL', 'FM', 40), route('ENV', 'PITCH', CENTS(-40))], menv: env(0, 60, 0, 40) });
P('LEAD', 'FM FLUTE', { algo: 'PAIR AND TWO', filter: 'LP12', cut: 110, ops: [fm(2, { level: 12, env: env(60, 300, 60, 200) }), fm(1, { env: env(60, 400, 90, 250) }), fm(1, { level: 18, fb: 95, env: env(0, 120, 8, 100) }), op({})],
  lfo: [lfo(0, HZ(5.0), { delay: 600 })], mod: [route('LFO1', 'PITCH', CENTS(12)), route('LFO1', 'VOL', 6)] });
P('LEAD', 'BREATHY WIND', { filter: 'BAND', cut: 84, res: 30, ops: [osc('SINE', { env: env(120, 500, 80, 400) }), osc('NOISE', { pos: 40, level: 30, env: env(80, 300, 30, 300) })], lfo: [lfo(7, 30)], mod: [route('LFO1', 'CUT', 15)] });
P('LEAD', 'FLUTE', { filter: 'LP12', cut: 112, ops: [smp('FLUTE', { env: env(30, 1500, 85, 250) })], lfo: [lfo(0, HZ(5.0), { delay: 500 })], mod: [route('LFO1', 'PITCH', CENTS(12))] });
P('LEAD', 'PAN FLUTE', { ops: [smp('PAN FLUTE', { env: env(40, 1500, 85, 300) })], lfo: [lfo(0, HZ(4.5), { delay: 500 })], mod: [route('LFO1', 'PITCH', CENTS(10))] });
P('LEAD', 'SHAKUHACHI', { ops: [smp('SHAKUHACHI', { env: env(60, 2000, 80, 400) }), osc('NOISE', { pos: 60, level: 15, env: env(50, 200, 10, 200) })], mod: [route('WHEEL', 'PITCH', 8)] });
P('LEAD', 'RECORDER', { ops: [smp('RECORDER', { env: env(20, 1500, 90, 200) })] });
P('LEAD', 'TIN WHISTLE', { ops: [smp('WHISTLE', { env: env(10, 1500, 90, 150) })], lfo: [lfo(0, HZ(5.5), { delay: 300 })], mod: [route('LFO1', 'PITCH', CENTS(6))] });
P('LEAD', 'TENOR SAX', { filter: 'LP12', cut: 112, ops: [smp('TENOR SAX', { env: env(15, 2500, 85, 220) })], lfo: [lfo(0, HZ(5.2), { delay: 450 })], mod: [route('LFO1', 'PITCH', CENTS(15))] });
P('LEAD', 'ALTO SAX', { ops: [smp('ALTO SAX', { env: env(15, 2500, 85, 220) })], lfo: [lfo(0, HZ(5.5), { delay: 450 })], mod: [route('LFO1', 'PITCH', CENTS(15))] });
P('LEAD', 'BARI SAX', { ops: [smp('BARITONE SAX', { env: env(15, 2500, 85, 220) })] });
P('LEAD', 'CLARINET', { filter: 'LP12', cut: 100, ops: [smp('CLARINET', { env: env(20, 2000, 85, 200) }), osc('PULSE', { pw: 50, level: 15, env: env(30, 800, 80, 200) })] });
P('LEAD', 'OBOE', { ops: [smp('OBOE', { env: env(20, 2000, 85, 200) })], lfo: [lfo(0, HZ(5.5), { delay: 400 })], mod: [route('LFO1', 'PITCH', CENTS(12))] });
P('LEAD', 'SHENAI', { ops: [smp('SHENAI', { env: env(10, 2000, 90, 200) })], glide: 60, glideMode: 1 });
P('LEAD', 'MELODICA', { filter: 'LP12', cut: 104, ops: [smp('HARMONICA', { env: env(20, 1500, 90, 200), level: 70 }), tab('REED', { pos: 40, level: 50, env: env(20, 1500, 85, 200) })] });
P('LEAD', 'ERHU', { glide: 80, glideMode: 1, filter: 'BAND', cut: 96, res: 20, ops: [pluck('BOWED', { pos: 80, damp: 95, env: env(80, 2000, 85, 300) }), tab('STRINGS', { pos: 60, level: 40, env: env(80, 2000, 80, 300) })],
  lfo: [lfo(0, HZ(6.0), { delay: 250 })], mod: [route('LFO1', 'PITCH', CENTS(25))] });
P('LEAD', 'ROBOT VOX', { ops: [voice({ voiceType: 4, cons: 100, breath: 0, env: env(5, 300, 90, 80) })], bits: 8, rate: 2, speech: { rate: 110, size: 90, vib: 0, glide: 10 } }, { lyric: 'we are the robots we are the sound' });
P('LEAD', 'DIGI LEAD', { ops: [tab('DIGITAL 5', { pos: 30, morph: morph(1, [[6, 1200]], 2) })], filter: 'LP12', cut: 100, bits: 12, lfo: [lfo(0, HZ(5.5), { delay: 300 })], mod: [route('LFO1', 'PITCH', CENTS(12))] });

// ======================================================================= PAD
P('PAD', 'SOFT PAD', { filter: 'LP12', cut: 84, res: 10, width: 80, ops: [osc('SAW', { unison: 3, detune: 18, env: env(700, 2000, 85, 1500) }), osc('TRIANGLE', { ratio: R(2), level: 40, env: env(900, 2000, 80, 1500) })],
  lfo: [lfo(1, 24), lfo(7, 15)], mod: [route('LFO1', 'CUT', 12), route('LFO2', 'PAN', 20)] });
P('PAD', 'CHORUS PAD', { filter: 'LP24', cut: 80, res: 22, width: 90, ops: [osc('PULSE', { pw: 40, unison: 2, detune: 14, env: env(500, 2000, 85, 1400) }), osc('SAW', { level: 70, env: env(500, 2000, 85, 1400) })],
  lfo: [lfo(1, 30), lfo(0, 50)], mod: [route('LFO1', 'PW', 30), route('LFO2', 'CUT', 8)] });
P('PAD', 'FM PAD', { algo: 'TWO PAIRS', filter: 'LP12', cut: 96, width: 80, ops: [fm(2, { level: 30, env: env(900, 3000, 60, 2000) }), fm(1, { env: env(800, 3000, 85, 2000) }), fm(3, { level: 20, env: env(1200, 3000, 50, 2000) }), fm(1, { fine: 7, env: env(1000, 3000, 85, 2000) })],
  lfo: [lfo(0, 20)], mod: [route('LFO1', 'FM', 20)] });
P('PAD', 'GLASS PAD', { width: 90, filter: 'LP12', cut: 90, ops: [tab('BELL PARTIALS', { pos: 20, unison: 3, detune: 16, env: env(900, 2000, 85, 1800), morph: morph(0, [[2, 2000], [7, 8000]], 2) }), smp('WINE GLASS', { level: 45, env: env(1200, 2000, 90, 2000) })],
  lfo: [lfo(1, 22)], mod: [route('LFO1', 'TPOS', 25)] });
P('PAD', 'STRING MACHINE', { filter: 'LP12', cut: 88, width: 100, ops: [osc('SAW', { unison: 4, detune: 22, env: env(300, 2000, 90, 1200) }), osc('SAW', { ratio: R(2), unison: 2, detune: 18, level: 50, env: env(400, 2000, 90, 1200) })],
  lfo: [lfo(0, HZ(5.5)), lfo(1, 40)], mod: [route('LFO1', 'PITCH', CENTS(6)), route('LFO2', 'DETUNE', 20)] });
P('PAD', 'PWM STRINGS', { filter: 'LP24', cut: 86, res: 15, width: 90, ops: [tab('PWM', { pos: 64, unison: 2, detune: 16, env: env(400, 2000, 90, 1300) }), osc('SAW', { level: 50, env: env(500, 2000, 85, 1300) })],
  lfo: [lfo(1, 34)], mod: [route('LFO1', 'TPOS', 45)] });
P('PAD', 'POLY SYNTH', { filter: 'LP24', cut: 78, res: 28, fenv: 40, menv: env(20, 700, 30, 500), width: 70, ops: [osc('SAW', { unison: 2, detune: 9, env: env(15, 1500, 80, 500) }), osc('PULSE', { pw: 45, fine: 5, level: 75, env: env(15, 1500, 80, 500) })],
  lfo: [lfo(1, 45)], mod: [route('LFO1', 'PW', 20), route('VEL', 'CUT', 20)] });
P('PAD', 'VOWEL PAD', { filter: 'OFF', width: 90, ops: [tab('VOWELS', { pos: 0, unison: 3, detune: 14, env: env(800, 2000, 85, 1800), morph: morph(0, [[2, 3000], [4, 4000]], 2) })] });
P('PAD', 'ANALOG DRIFT', { filter: 'LP24', cut: 70, res: 30, width: 90, ops: [osc('SAW', { unison: 2, detune: 30, env: env(1500, 3000, 80, 2500) }), osc('PULSE', { pw: 30, ratio: R(0.5), level: 50, env: env(1500, 3000, 80, 2500) })],
  lfo: [lfo(7, 12), lfo(6, 20)], mod: [route('LFO1', 'CUT', 25), route('LFO2', 'PITCH', CENTS(8)), route('RAND', 'PAN', 30)] });
P('PAD', 'DIGITAL PAD', { filter: 'LP12', cut: 96, bits: 12, width: 80, ops: [tab('DIGITAL 2', { pos: 0, env: env(600, 2000, 85, 1500), morph: morph(0, [[2, 1500], [7, 6000]], 3) }), tab('DIGITAL 7', { pos: 60, level: 50, fine: 8, env: env(800, 2000, 80, 1500) })] });
P('PAD', 'HALO PAD', { width: 100, ops: [smp('HALO PAD', { env: env(800, 3000, 90, 2500) })], lfo: [lfo(0, 20)], mod: [route('LFO1', 'PAN', 30)] });
P('PAD', 'WARM PAD', { width: 90, ops: [smp('WARM PAD', { env: env(600, 3000, 90, 2000) }), osc('SAW', { unison: 2, detune: 15, level: 30, env: env(900, 3000, 80, 2000) })], filter: 'LP12', cut: 90 });
P('PAD', 'SWEEP PAD', { width: 90, ops: [smp('SWEEP PAD', { env: env(500, 3000, 90, 2500) })], filter: 'LP24', cut: 80, res: 40, lfo: [lfo(1, 0, { sync: SYNC['4 BARS'] })], mod: [route('LFO1', 'CUT', 35)] });
P('PAD', 'SPACE CHOIR PAD', { width: 100, ops: [smp('SPACE VOICE', { env: env(900, 3000, 90, 2500) }), tab('CHOIR', { level: 50, env: env(1200, 3000, 85, 2500), morph: morph(0, [[7, 6000]], 2) })] });
P('PAD', 'FANTASIA', { width: 90, ops: [smp('FANTASIA', { env: env(50, 3000, 80, 2500) })] });

// ======================================================================= KEYS
P('KEYS', 'GRAND PIANO', { filter: 'OFF', ops: [smp('GRAND PIANO', { env: env(0, 6000, 0, 400), vel: 70 })] });
// the PIANO card's sampled grand: the recorded grand at its four recorded dynamics (velocity layers), so the velocity scales less
P('KEYS', 'WARM GRAND', { filter: 'OFF', ops: [smp('WARM GRAND', { env: env(0, 8000, 0, 450), vel: 30 })] }, { card: 'PIANO' });
P('KEYS', 'BRIGHT PIANO', { filter: 'OFF', ops: [smp('GRAND PIANO', { env: env(0, 5000, 0, 350), vel: 70 })] });
P('KEYS', 'UPRIGHT PIANO', { filter: 'OFF', ops: [smp('UPRIGHT PIANO', { env: env(0, 5000, 0, 350), vel: 70 })] });
P('KEYS', 'FELT PIANO', { filter: 'LP12', cut: 88, ops: [smp('FELT PIANO', { env: env(5, 5000, 0, 600), vel: 50 })], age: 20 });
P('KEYS', 'HONKY TONK', { filter: 'OFF', ops: [smp('HONKY TONK', { env: env(0, 4000, 0, 300) })] });
P('KEYS', 'TINE EP', { algo: 'TWO PAIRS', filter: 'LP12', cut: 108, width: 50, ops: [fm(14, { level: 28, env: env(0, 400, 0, 300), vel: 90 }), fm(1, { pan: -25, env: env(1, 2400, 30, 500) }),
  fm(1, { level: 42, env: env(0, 1000, 0, 400), vel: 80 }), fm(1, { fine: 6, pan: 25, env: env(1, 2400, 30, 500) })], lfo: [lfo(0, 56)], mod: [route('LFO1', 'PAN', 30), route('VEL', 'FM', 35)] });
P('KEYS', 'FM EP', { filter: 'OFF', ops: [smp('FM EP', { env: env(0, 4000, 20, 400) })], lfo: [lfo(0, 50)], mod: [route('LFO1', 'VOL', 12)] });
P('KEYS', 'SAMPLED EP', { filter: 'LP12', cut: 104, ops: [smp('TINE EP', { env: env(0, 4000, 20, 400) })], lfo: [lfo(0, 54)], mod: [route('LFO1', 'PAN', 35)] });
P('KEYS', 'HARPSICHORD', { filter: 'OFF', ops: [smp('HARPSICHORD', { env: env(0, 3000, 0, 200) })] });
// the band sits on the clav's honk (about 1.3 kHz at velocity 100); at cut 96 the velocity route swept it to 9 kHz and
// passed only the top partials, 20 dB down, past what the leveller's 24 dB may make up
P('KEYS', 'CLAV', { filter: 'BAND', cut: 58, res: 30, ops: [smp('CLAV', { env: env(0, 1500, 20, 100) })], mod: [route('VEL', 'CUT', 30)] });
// the ROM cards (section 41): a cube a voice, played the way the card's cubes were cut. KEY moves X to the register
// (a cube's eight notes span lo..hi: X is (note - lo) / (hi - lo) of the way, so KEY's +-24 semitones route at
// 2400 / (hi - lo) percent, centred on middle C's place), VELOCITY moves Y, and MORPH, the operator's envelope on the
// table (roadmap 14.8), walks Z, TIME, from the strike into the decay: Z sits at 127 and the envelope's peak (depth -100)
// pulls it to 0, the strike; it decays over z ms to its sustain, `zs` percent: the timbre held partway along TIME, not run
// out to the last frame; let go, it releases to the end. The level holds too, at `s` (a real sustain: Paul, 2026-12-07,
// "It's hard to get a good sustain out of the piano"). Two cube voices a hair apart beat as strings do; a SAMPLE
// operator under them plays only the first 60 ms of the library's recording: the hammer, the tine's tick, the quill,
// the pick, as SPLICE does (a sampled attack on a synthesised sustain).
const morphEnv = (a, d, s, r, depth, axis) => ({ on: 1, mode: 'ENV', from: 0, stages: [], loop: 0, env: env(a, d, s, r), depth, axis });
const cubeVoice = (cat, card, name, table, attack, lo, hi, o) => P(cat, name, Object.assign({ algo: 'LAYER', filter: 'OFF',
  ops: [tab(table, { pos: Math.round(127 * (60 - lo) / (hi - lo)), posY: 0, posZ: 127, unison: o.beat ? 2 : 1, detune: o.beat || 12, env: env(0, o.d, o.s, o.r), vel: 75,
                     morph: morphEnv(0, o.z, o.zs, 300, -100, 'Z') }),
        smp(attack, { level: o.hammer, env: env(0, 60, 0, 40), vel: o.hvel != null ? o.hvel : 85 })],
  mod: [route('KEY', 'TPOS', Math.round(2400 / (hi - lo))), route('VEL', 'TPOSY', 100)] }, o.patch || {}), { card });
// (make_cube.py's eight notes: lo + 3 .. hi - 3 of each instrument's range)
const piano = (name, table, attack, lo, hi, o) => cubeVoice('KEYS', 'PIANO', name, table, attack, lo + 3, hi - 3, o);
piano('CUBE GRAND', 'GRAND CUBE', 'GRAND STRIKE', 21, 108, { z: 4000, d: 7000, s: 35, zs: 45, r: 450, beat: 4, hammer: 45, hvel: 40 }); // (the recorded grand's own strikes: four layers, so the velocity scales less)
piano('CUBE BRIGHT', 'BRIGHT CUBE', 'GRAND PIANO', 21, 108, { z: 3500, d: 6000, s: 35, zs: 50, r: 400, beat: 5, hammer: 50 });
piano('CUBE ELEC GRAND', 'ELEC GRAND CUBE', 'GRAND PIANO', 28, 103, { z: 3000, d: 5000, s: 35, zs: 45, r: 350, beat: 8, hammer: 40 });
piano('CUBE TINE', 'TINE CUBE', 'TINE EP', 28, 103, { z: 2500, d: 5000, s: 40, zs: 45, r: 450, beat: 3, hammer: 35 });
piano('CUBE REED EP', 'REED EP CUBE', 'TINE EP', 28, 103, { z: 2000, d: 4000, s: 40, zs: 45, r: 300, beat: 3, hammer: 30 });
piano('CUBE HARPSI', 'HARPSI CUBE', 'HARPSICHORD', 29, 89, { z: 2500, d: 3500, s: 25, zs: 40, r: 200, beat: 6, hammer: 55 });
piano('CUBE CLAV', 'CLAV CUBE', 'CLAV', 29, 89, { z: 1200, d: 1600, s: 30, zs: 40, r: 90, beat: 2, hammer: 45 });
const guitar = (cat, name, table, attack, lo, hi, o) => cubeVoice(cat, 'GUITARS', name, table, attack, lo + 3, hi - 3, o);
guitar('PLUCK', 'CUBE NYLON', 'NYLON CUBE', 'NYLON GUITAR', 40, 84, { z: 2500, d: 4000, s: 25, zs: 45, r: 300, beat: 3, hammer: 50 });
guitar('PLUCK', 'CUBE STEEL', 'STEEL CUBE', 'STEEL GUITAR', 40, 84, { z: 2500, d: 4500, s: 25, zs: 45, r: 300, beat: 4, hammer: 50 });
guitar('PLUCK', 'CUBE CLEAN GTR', 'CLEAN GTR CUBE', 'CLEAN GUITAR', 40, 86, { z: 2500, d: 4500, s: 30, zs: 45, r: 250, beat: 3, hammer: 40 });
guitar('PLUCK', 'CUBE MUTED GTR', 'MUTED GTR CUBE', 'MUTED GUITAR', 40, 86, { z: 600, d: 700, s: 10, zs: 30, r: 80, beat: 2, hammer: 55 });
guitar('PLUCK', 'CUBE DRIVE GTR', 'DRIVE GTR CUBE', 'DIST GUITAR', 40, 86, { z: 3000, d: 6000, s: 60, zs: 55, r: 200, beat: 6, hammer: 35 });
guitar('BASS', 'CUBE FINGER BASS', 'FINGER BASS CUBE', 'FINGER BASS', 28, 67, { z: 2000, d: 3500, s: 35, zs: 45, r: 120, beat: 0, hammer: 45 });
guitar('BASS', 'CUBE PICK BASS', 'PICK BASS CUBE', 'PICK BASS', 28, 67, { z: 1800, d: 3000, s: 35, zs: 45, r: 120, beat: 0, hammer: 55 });
guitar('BASS', 'CUBE FRETLESS', 'FRETLESS CUBE', 'FRETLESS BASS', 28, 67, { z: 2500, d: 4000, s: 40, zs: 50, r: 150, beat: 0, hammer: 30 });
guitar('BASS', 'CUBE SLAP BASS', 'SLAP BASS CUBE', 'SLAP BASS', 28, 67, { z: 1200, d: 2500, s: 30, zs: 40, r: 100, beat: 0, hammer: 65 });
// held cubes (WINDS, BRASS, STRINGS, VOICES): Z is BREATH on the mod wheel, from blown softly (posZ) up; the
// envelope holds; the attack is the instrument's own sample, a tongue or a bow's bite, held briefly; a delayed vibrato
const heldVoice = (cat, card, name, table, attack, lo, hi, o) => P(cat, name, Object.assign({ algo: 'LAYER', filter: 'OFF',
  glide: o.glide || 0, glideMode: o.glide ? 1 : 0, lfo: [lfo(0, HZ(o.vib || 5.2), { delay: 350 })],
  ops: [tab(table, { pos: Math.round(127 * (60 - lo) / (hi - lo)), posY: 0, posZ: o.z || 40, unison: o.beat ? 2 : 1, detune: o.beat || 8, env: env(o.a, 400, 92, o.r), vel: 60 }),
        smp(attack, { level: o.tongue, env: env(0, 70, 0, 40), vel: 80 })],
  mod: [route('KEY', 'TPOS', Math.min(100, Math.round(2400 / (hi - lo)))), route('VEL', 'TPOSY', 100), route('WHEEL', 'TPOSZ', 127 - (o.z || 40)),
        route('LFO1', 'PITCH', CENTS(o.cents || 12))] }, o.patch || {}), { card });
const held = (cat, card, name, table, attack, lo, hi, o) => heldVoice(cat, card, name, table, attack, lo + 3, hi - 3, o);
held('LEAD', 'WINDS', 'CUBE TENOR SAX', 'TENOR SAX CUBE', 'TENOR SAX', 44, 75, { a: 25, r: 120, tongue: 40, cents: 14 });
held('LEAD', 'WINDS', 'CUBE ALTO SAX', 'ALTO SAX CUBE', 'ALTO SAX', 49, 81, { a: 20, r: 110, tongue: 40, cents: 14 });
held('BASS', 'WINDS', 'CUBE BARI SAX', 'BARI SAX CUBE', 'BARITONE SAX', 36, 69, { a: 30, r: 130, tongue: 45, cents: 10 });
held('LEAD', 'WINDS', 'CUBE FLUTE', 'FLUTE CUBE', 'FLUTE', 60, 96, { a: 45, r: 150, tongue: 30, cents: 10, z: 30 });
held('LEAD', 'WINDS', 'CUBE CLARINET', 'CLARINET CUBE', 'CLARINET', 50, 91, { a: 35, r: 120, tongue: 30, cents: 4, vib: 4.5 });
held('LEAD', 'WINDS', 'CUBE OBOE', 'OBOE CUBE', 'OBOE', 58, 91, { a: 30, r: 110, tongue: 30, cents: 10 });
held('BRASS', 'BRASS', 'CUBE TRUMPET', 'TRUMPET CUBE', 'TRUMPET', 54, 82, { a: 25, r: 120, tongue: 50, cents: 8 });
held('BRASS', 'BRASS', 'CUBE TROMBONE', 'TROMBONE CUBE', 'TROMBONE', 40, 72, { a: 35, r: 150, tongue: 45, cents: 6, glide: 35 });
held('BRASS', 'BRASS', 'CUBE HORN', 'HORN CUBE', 'FRENCH HORN', 34, 77, { a: 60, r: 220, tongue: 30, cents: 5, z: 30 });
held('BASS', 'BRASS', 'CUBE TUBA', 'TUBA CUBE', 'TUBA', 28, 58, { a: 50, r: 160, tongue: 40, cents: 4 });
held('BRASS', 'BRASS', 'CUBE MUTED TPT', 'MUTED TPT CUBE', 'MUTED TRUMPET', 54, 82, { a: 20, r: 100, tongue: 45, cents: 8 });
held('BRASS', 'BRASS', 'CUBE BRASS SECTION', 'BRASS SEC CUBE', 'BRASS SECTION', 36, 84, { a: 40, r: 200, tongue: 45, cents: 5, beat: 6 });
held('STRINGS', 'STRINGS', 'CUBE VIOLIN', 'VIOLIN CUBE', 'VIOLIN', 55, 100, { a: 80, r: 250, tongue: 25, cents: 16, vib: 5.8 });
held('STRINGS', 'STRINGS', 'CUBE CELLO', 'CELLO CUBE', 'CELLO', 36, 76, { a: 100, r: 300, tongue: 25, cents: 14, vib: 5.2 });
held('STRINGS', 'STRINGS', 'CUBE STRING SECTION', 'STRING SEC CUBE', 'STRINGS', 28, 96, { a: 200, r: 500, tongue: 0, cents: 4, beat: 8 });
cubeVoice('STRINGS', 'STRINGS', 'CUBE PIZZICATO', 'PIZZ CUBE', 'PIZZICATO', 31, 93, { z: 600, d: 900, s: 10, zs: 30, r: 120, beat: 3, hammer: 50 });
held('PAD', 'VOICES', 'CUBE CHOIR', 'CHOIR AAH CUBE', 'CHOIR AAH', 40, 79, { a: 250, r: 600, tongue: 0, cents: 6, beat: 7 });
held('PAD', 'VOICES', 'CUBE OOH', 'VOICE OOH CUBE', 'VOICE OOH', 40, 79, { a: 200, r: 500, tongue: 0, cents: 6, beat: 6 });
P('KEYS', 'PD PIANO', { ops: [pd('SAW-PULSE', { pos: 60, env: env(0, 2000, 0, 300) }), pd('DOUBLE SINE', { pos: 40, ratio: R(2), level: 40, env: env(0, 1200, 0, 300) })], menv: env(0, 600, 0, 300), mod: [route('ENV', 'TPOS', 40), route('VEL', 'TPOS', 30)] });
P('KEYS', 'HARMONIUM', { filter: 'LP12', cut: 96, ops: [smp('REED ORGAN', { env: env(60, 1000, 95, 300) }), tab('ACCORDION', { pos: 30, level: 40, env: env(80, 1000, 90, 300) })] });
P('KEYS', 'ACCORDION', { ops: [smp('ACCORDION', { env: env(20, 1000, 95, 200) })], lfo: [lfo(0, 60)], mod: [route('LFO1', 'VOL', 8)] });
P('KEYS', 'BANDONEON', { ops: [smp('ACCORDION', { env: env(30, 1000, 95, 250) })] });
P('KEYS', 'CELESTA', { filter: 'OFF', ops: [smp('CELESTA', { env: env(0, 3000, 0, 400) })] });

// ======================================================================= ORGAN
P('ORGAN', 'FULL ORGAN', { filter: 'OFF', width: 60, ops: [tab('DRAWBARS', { pos: 127, env: env(5, 100, 100, 80) }), smp('CHURCH ORGAN', { level: 50, env: env(30, 500, 95, 300) })],
  lfo: [lfo(0, HZ(6.8))], mod: [route('LFO1', 'PITCH', CENTS(10))] });
P('ORGAN', 'JAZZ ORGAN', { filter: 'OFF', ops: [tab('DRAWBARS', { pos: 40, env: env(2, 100, 100, 60) }), fm(3, { level: 30, env: env(0, 180, 0, 60), keytrack: 1 })], lfo: [lfo(0, HZ(6.8))], mod: [route('LFO1', 'PITCH', CENTS(14)), route('LFO1', 'PAN', 30)] });
P('ORGAN', 'ROCK ORGAN', { filter: 'OFF', drive: 45, ops: [smp('ROCK ORGAN', { env: env(2, 200, 100, 80) })], lfo: [lfo(0, 90)], mod: [route('LFO1', 'PAN', 40)] });
P('ORGAN', 'GOSPEL ORGAN', { filter: 'OFF', drive: 15, ops: [smp('DRAWBAR ORGAN', { env: env(2, 200, 100, 100) }), tab('DRAWBARS', { pos: 90, level: 50, env: env(2, 200, 100, 100) })], lfo: [lfo(0, HZ(6.8))], mod: [route('LFO1', 'PITCH', CENTS(14)), route('WHEEL', 'LFO1RATE', 40)] });
P('ORGAN', 'FM ORGAN', { algo: 'ONE TO THREE', filter: 'OFF', ops: [fm(2, { level: 15, fb: 20 }), fm(1, { env: env(2, 100, 100, 80) }), fm(2, { level: 60, env: env(2, 100, 100, 80) }), fm(4, { level: 35, env: env(2, 100, 100, 80) })] });
P('ORGAN', 'CHURCH ORGAN', { filter: 'OFF', width: 70, ops: [smp('CHURCH ORGAN', { env: env(40, 500, 100, 600) })] });
P('ORGAN', 'PERC ORGAN', { filter: 'OFF', ops: [smp('DRAWBAR ORGAN', { env: env(2, 300, 100, 100) })] });
P('ORGAN', 'COMBO ORGAN', { filter: 'LP12', cut: 104, ops: [osc('PULSE', { pw: 40, env: env(2, 100, 100, 60) }), osc('PULSE', { ratio: R(2), pw: 50, level: 50, env: env(2, 100, 100, 60) })], lfo: [lfo(0, HZ(6.5))], mod: [route('LFO1', 'PITCH', CENTS(15))] });

// ======================================================================= PLUCK
P('PLUCK', 'KS PLUCK', { filter: 'LP12', cut: 104, ops: [pluck('PICK', { pos: 80, damp: 60, env: env(0, 3000, 0, 300) })] });
P('PLUCK', 'SYNTH PLUCK', { filter: 'LP24', cut: 70, res: 35, fenv: 55, menv: env(0, 180, 0, 150), ops: [osc('SAW', { unison: 2, detune: 12, env: env(0, 400, 0, 200) }), osc('PULSE', { ratio: R(2), level: 40, env: env(0, 300, 0, 200) })] });
P('PLUCK', 'FM PLUCK', { algo: 'TWO PAIRS', ops: [fm(3, { level: 50, env: env(0, 200, 0, 100) }), fm(1, { env: env(0, 700, 0, 300) }), fm(5, { level: 25, env: env(0, 120, 0, 100) }), fm(1, { ratio: R(2), level: 40, env: env(0, 500, 0, 300) })] });
P('PLUCK', '8-BIT ARP', { filter: 'OFF', bits: 8, rate: 3, ops: [osc('PULSE', { pw: 25, env: env(0, 180, 30, 60) })] });
P('PLUCK', 'HARP', { filter: 'OFF', ops: [smp('HARP', { env: env(0, 3000, 0, 500) }), pluck('SOFT', { pos: 50, damp: 70, level: 40, env: env(0, 3000, 0, 500) })] });
P('PLUCK', 'NYLON GUITAR', { filter: 'OFF', ops: [smp('NYLON GUITAR', { env: env(0, 4000, 0, 300) })] });
P('PLUCK', 'STEEL GUITAR', { filter: 'OFF', ops: [smp('STEEL GUITAR', { env: env(0, 4000, 0, 300) })] });
P('PLUCK', 'CLEAN GUITAR', { filter: 'OFF', ops: [smp('CLEAN GUITAR', { env: env(0, 4000, 10, 300) })] });
P('PLUCK', 'JAZZ GUITAR', { filter: 'LP12', cut: 96, ops: [smp('JAZZ GUITAR', { env: env(0, 3500, 10, 300) })] });
P('PLUCK', 'CRUNCH GUITAR', { filter: 'LP12', cut: 104, drive: 55, ops: [smp('CLEAN GUITAR', { env: env(0, 4000, 40, 250) })] });
P('PLUCK', 'DIST GUITAR', { filter: 'LP12', cut: 100, drive: 40, ops: [smp('DIST GUITAR', { env: env(0, 5000, 60, 250) })] });
P('PLUCK', 'FUZZ GUITAR', { filter: 'LP12', cut: 96, drive: 80, grit: 30, ops: [smp('DIST GUITAR', { env: env(0, 5000, 70, 250) }), osc('PULSE', { pw: 50, ratio: R(0.5), level: 20, env: env(0, 2000, 50, 200) })] });
P('PLUCK', 'WAH GUITAR', { filter: 'BAND', cut: 80, res: 55, ops: [smp('CLEAN GUITAR', { env: env(0, 1500, 20, 150) })], lfo: [lfo(1, 0, { sync: SYNC['1/8'] })], mod: [route('LFO1', 'CUT', 40)] });
// the big sounds (docs/STELLATE88.md 3.1): voices made to go through the DSP-88's FUZZ and DOUBLER into an echo feeding a
// long reverb (ui/presets/chains.json says how; build/s88big renders and measures them)
// GAZE GUITAR: a clean guitar and a picked string, long, with the slow wander of a tremolo arm (a smooth random LFO,
// not a vibrato), for FUZZ WALL then ADT
P('PLUCK', 'GAZE GUITAR', { filter: 'LP12', cut: 104, width: 70, ops: [smp('CLEAN GUITAR', { env: env(0, 6000, 70, 1400) }), pluck('PICK', { pos: 30, damp: 25, level: 40, env: env(0, 5000, 60, 1200) })],
  lfo: [lfo(7, HZ(0.6))], mod: [route('LFO1', 'PITCH', CENTS(12))] });
// SWELL GUITAR: the volume pedal's swell (a slow attack) on a steel-strung guitar (it rings evenly up the neck), a late vibrato, a long release into the echo and the hall
P('PLUCK', 'SWELL GUITAR', { filter: 'LP12', cut: 100, width: 60, ops: [smp('STEEL GUITAR', { env: env(650, 6000, 85, 2200) }), pluck('SOFT', { pos: 50, damp: 30, level: 30, env: env(800, 5000, 80, 2000) })],
  lfo: [lfo(0, HZ(4.8), { delay: 900 })], mod: [route('LFO1', 'PITCH', CENTS(8))] });
P('PLUCK', 'SHOEGAZE WALL', { filter: 'LP12', cut: 92, drive: 70, width: 100, ops: [smp('DIST GUITAR', { unison: 2, detune: 18, env: env(80, 5000, 80, 1500) }), osc('SAW', { unison: 3, detune: 25, level: 30, env: env(400, 3000, 80, 1500) })] });
P('PLUCK', 'MUTED GUITAR', { filter: 'OFF', ops: [smp('MUTED GUITAR', { env: env(0, 800, 0, 100) })] });
P('PLUCK', 'TWELVE STRING', { filter: 'OFF', ops: [smp('STEEL GUITAR', { env: env(0, 4000, 0, 400) })] });
P('PLUCK', 'SITAR', { filter: 'OFF', ops: [smp('SITAR', { env: env(0, 5000, 20, 500) })], glide: 50, glideMode: 1 });
P('PLUCK', 'BANJO', { filter: 'OFF', ops: [smp('BANJO', { env: env(0, 2500, 0, 200) })] });
P('PLUCK', 'KOTO', { filter: 'OFF', ops: [smp('KOTO', { env: env(0, 3500, 0, 300) })] });
P('PLUCK', 'SHAMISEN', { filter: 'OFF', ops: [smp('SHAMISEN', { env: env(0, 2500, 0, 200) })] });
// the oud: a short-necked lute, gut or nylon strings and a plectrum; round, woody, dark. (It was a bright PICK with a
// mandolin over it and a 30 ms glide between notes: nasal, and in a POLY part every note slid.)
P('PLUCK', 'OUD', { filter: 'LP12', cut: 86, res: 5, ops: [smp('NYLON GUITAR', { env: env(0, 2600, 0, 280) }), pluck('PICK', { pos: 40, damp: 55, level: 45, env: env(0, 2000, 0, 250) })] });
P('PLUCK', 'LUTE', { filter: 'LP12', cut: 92, ops: [pluck('SOFT', { pos: 55, damp: 68, env: env(0, 3000, 0, 300) }), smp('NYLON GUITAR', { level: 40, env: env(0, 3000, 0, 300) })] });
P('PLUCK', 'MANDOLIN', { filter: 'OFF', ops: [smp('MANDOLIN', { env: env(0, 2500, 0, 200) })] });
P('PLUCK', 'UKULELE', { filter: 'OFF', ops: [smp('NYLON GUITAR', { env: env(0, 2500, 0, 200) })] });
P('PLUCK', 'DULCIMER', { filter: 'OFF', ops: [smp('DULCIMER', { env: env(0, 3500, 0, 300) })] });
P('PLUCK', 'PIZZICATO', { filter: 'OFF', ops: [smp('PIZZICATO', { env: env(0, 1000, 0, 150) })] });
P('PLUCK', 'TANPURA', { filter: 'OFF', width: 70, ops: [pluck('SOFT', { pos: 70, damp: 96, env: env(0, 8000, 60, 2000) }), pluck('SOFT', { pos: 70, damp: 96, ratio: R(2), fine: 3, level: 60, env: env(0, 8000, 60, 2000) })] });
P('PLUCK', 'DRONE STRING', { filter: 'LP12', cut: 90, width: 80, ops: [pluck('BOWED', { pos: 60, damp: 98, env: env(300, 6000, 85, 2500) }), tab('STRINGS', { level: 35, unison: 2, detune: 10, env: env(600, 6000, 85, 2500) })], lfo: [lfo(7, 15)], mod: [route('LFO1', 'CUT', 12)] });

// ======================================================================= BRASS
P('BRASS', 'POLY BRASS', { filter: 'LP24', cut: 70, res: 15, fenv: 50, menv: env(60, 400, 40, 300), width: 60, ops: [osc('SAW', { unison: 2, detune: 12, env: env(40, 800, 85, 300) }), osc('SAW', { fine: 6, level: 70, env: env(40, 800, 85, 300) })] });
P('BRASS', 'SYNTH BRASS', { filter: 'LP24', cut: 76, res: 25, fenv: 45, menv: env(20, 300, 40, 200), ops: [smp('SYNTH BRASS', { env: env(10, 1500, 85, 250) }), osc('SAW', { level: 40, unison: 2, detune: 10, env: env(30, 800, 85, 250) })] });
P('BRASS', 'FM BRASS', { algo: 'TWO PAIRS', ops: [fm(1, { level: 55, env: env(60, 300, 70, 150) }), fm(1, { env: env(30, 400, 85, 160) }), fm(1, { level: 50, fb: 20, env: env(80, 300, 60, 150) }), fm(1, { fine: 5, env: env(40, 400, 85, 160) })], mod: [route('VEL', 'FM', 35)] });
P('BRASS', 'TRUMPET', { filter: 'OFF', ops: [smp('TRUMPET', { env: env(10, 2000, 85, 200) })], lfo: [lfo(0, HZ(5.5), { delay: 500 })], mod: [route('LFO1', 'PITCH', CENTS(12))] });
P('BRASS', 'MUTED TRUMPET', { filter: 'OFF', ops: [smp('MUTED TRUMPET', { env: env(10, 2000, 85, 200) })] });
P('BRASS', 'TROMBONE', { filter: 'OFF', ops: [smp('TROMBONE', { env: env(20, 2000, 85, 250) })], glide: 60, glideMode: 1 });
P('BRASS', 'TUBA', { filter: 'OFF', ops: [smp('TUBA', { env: env(20, 2000, 85, 250) })] });
P('BRASS', 'FRENCH HORN', { filter: 'LP12', cut: 100, ops: [smp('FRENCH HORN', { env: env(60, 2500, 85, 400) })] });
P('BRASS', 'BRASS SECTION', { filter: 'OFF', width: 60, ops: [smp('BRASS SECTION', { env: env(15, 2000, 85, 250) }), tab('BRASS', { level: 30, env: env(40, 800, 80, 250), morph: morph(0, [[5, 300]], 0) })] });
P('BRASS', 'RAVE STAB', { algo: 'LAYER', filter: 'LP24', cut: 96, res: 30, ops: [osc('SAW', { unison: 3, detune: 20, env: env(0, 350, 0, 120) }), osc('SAW', { ratio: R(1.5), unison: 2, detune: 20, level: 70, env: env(0, 350, 0, 120) }), smp('ORCH HIT', { level: 60, env: env(0, 500, 0, 120) })] });

// ======================================================================= STRINGS
P('STRINGS', 'STRING SECTION', { filter: 'LP12', cut: 104, width: 80, ops: [smp('STRINGS', { env: env(120, 2500, 90, 600) })], lfo: [lfo(0, HZ(5.5), { delay: 500 })], mod: [route('LFO1', 'PITCH', CENTS(8))] });
P('STRINGS', 'SLOW STRINGS', { filter: 'LP12', cut: 100, width: 90, ops: [smp('SLOW STRINGS', { env: env(500, 3000, 90, 1200) })] });
P('STRINGS', 'TREMOLO STRINGS', { width: 80, ops: [smp('TREMOLO STRINGS', { env: env(80, 2500, 90, 600) })] });
P('STRINGS', 'SOLO VIOLIN', { filter: 'LP12', cut: 108, glide: 40, glideMode: 1, ops: [smp('VIOLIN', { env: env(60, 2500, 90, 400) })], lfo: [lfo(0, HZ(5.8), { delay: 350 })], mod: [route('LFO1', 'PITCH', CENTS(10))] });
P('STRINGS', 'FIDDLE', { filter: 'OFF', ops: [smp('FIDDLE', { env: env(20, 2000, 90, 300) })], lfo: [lfo(0, HZ(6.0), { delay: 300 })], mod: [route('LFO1', 'PITCH', CENTS(8))] });
P('STRINGS', 'CELLO', { filter: 'LP12', cut: 100, ops: [smp('CELLO', { env: env(80, 2500, 90, 500) })], lfo: [lfo(0, HZ(5.2), { delay: 400 })], mod: [route('LFO1', 'PITCH', CENTS(15))] });
P('STRINGS', 'SYNTH STRINGS', { width: 90, ops: [smp('SYNTH STRINGS', { env: env(200, 2500, 90, 1000) }), tab('STRINGS', { level: 40, unison: 2, detune: 15, env: env(300, 2500, 85, 1000) })] });
// the bow is a quiet noise (0.06 x (0.3 + pos), Synth.cpp) meant to sit under a TABLE in ERHU and DRONE STRING; alone, a
// brighter bow through a more open filter (it was pos 70 into cut 96: 4 dB short of the leveller's 24 dB)
P('STRINGS', 'BOWED STRING', { algo: 'LAYER', filter: 'LP12', cut: 106, ops: [pluck('BOWED', { pos: 100, damp: 96, env: env(150, 3000, 85, 600) })], lfo: [lfo(0, HZ(5.5), { delay: 300 })], mod: [route('LFO1', 'PITCH', CENTS(14))] });

// ======================================================================= BELL and mallets
P('BELL', 'FM BELL', { algo: 'TWO PAIRS', filter: 'OFF', ops: [fm(3.5, { level: 55, env: env(0, 2000, 0, 1500) }), fm(1, { env: env(0, 4000, 0, 2500) }), fm(7, { level: 30, env: env(0, 800, 0, 600) }), fm(2, { level: 50, env: env(0, 3000, 0, 2000) })] });
P('BELL', 'RING BELL', { algo: 'RING', filter: 'OFF', ops: [osc('SINE', { ratio: R(3.5), env: env(0, 2500, 0, 1500) }), osc('SINE', { env: env(0, 2500, 0, 1500) }), osc('TRIANGLE', { ratio: R(5), env: env(0, 1500, 0, 1000) }), osc('SINE', { ratio: R(2), env: env(0, 1500, 0, 1000) })] });
P('BELL', 'TUBULAR BELLS', { filter: 'OFF', ops: [smp('TUBULAR BELLS', { env: env(0, 6000, 0, 3000) })] });
P('BELL', 'CHURCH BELL', { filter: 'OFF', ops: [smp('CHURCH BELL', { env: env(0, 8000, 0, 4000) })] });
P('BELL', 'GONG', { filter: 'LP12', cut: 96, ops: [smp('GONG', { keytrack: 1, env: env(0, 8000, 0, 4000) }), fm(1.5, { level: 20, fb: 50, env: env(0, 3000, 0, 2000) })] });
P('BELL', 'BELL TREE', { filter: 'OFF', ops: [smp('BELL TREE', { keytrack: 1, env: env(0, 3000, 0, 1500) }), smp('WIND CHIMES', { level: 40, env: env(0, 3000, 0, 1500) })] });
P('BELL', 'GLASS HARMONICA', { width: 70, ops: [smp('WINE GLASS', { env: env(150, 4000, 90, 1500) }), tab('BELL PARTIALS', { pos: 10, level: 30, env: env(200, 4000, 80, 1500) })], lfo: [lfo(0, 40)], mod: [route('LFO1', 'VOL', 10)] });
P('BELL', 'VIBES', { algo: 'TWO PAIRS', ops: [fm(4, { level: 22, env: env(0, 700, 0, 500) }), fm(1, { env: env(0, 2500, 0, 1200) }), fm(10, { level: 12, env: env(0, 300, 0, 300) }), smp('VIBRAPHONE', { level: 60, env: env(0, 2500, 0, 1200) })] });
P('BELL', 'MARIMBA', { filter: 'OFF', ops: [smp('MARIMBA', { keytrack: 1, env: env(0, 1500, 0, 300) })] });
P('BELL', 'XYLOPHONE', { filter: 'OFF', ops: [smp('XYLOPHONE', { env: env(0, 1200, 0, 200) })] });
P('BELL', 'MUSIC BOX', { filter: 'OFF', ops: [smp('MUSIC BOX', { env: env(0, 2500, 0, 800) })] });
P('BELL', 'STEEL PANS', { filter: 'OFF', ops: [smp('STEEL DRUMS', { env: env(0, 2000, 0, 400) })] });
P('BELL', 'GAMELAN', { algo: 'TWO PAIRS', filter: 'OFF', ops: [fm(2.5, { level: 40, env: env(0, 1500, 0, 1000) }), fm(1, { env: env(0, 3500, 0, 2000) }), fm(5, { level: 25, env: env(0, 900, 0, 600) }), smp('BALAFON', { level: 60, env: env(0, 2000, 0, 800) })] });
P('BELL', 'LOG DRUM', { filter: 'OFF', ops: [smp('LOG DRUM', { keytrack: 1, env: env(0, 800, 0, 200) })], mod: [route('VEL', 'VOL', 20)] });
P('BELL', 'KALIMBA', { filter: 'OFF', ops: [smp('KALIMBA', { keytrack: 1, env: env(0, 2000, 0, 600) })] });
P('BELL', 'TABLE BELLS', { ops: [tab('BELLS', { pos: 0, env: env(0, 3000, 0, 1500), morph: morph(0, [[7, 2500]], 0) })] });

// ======================================================================= VOX: the formant choir
const VT = { BASS: 0, TENOR: 1, ALTO: 2, SOPRANO: 3, ROBOT: 4, WHISPER: 5 }, HM = { UNISON: 0, OCTAVES: 1, FIFTHS: 2, TRIAD: 3, SPREAD: 4 };
const vox = (name, o, lyric, extra) => P('VOX', name, Object.assign({ filter: 'OFF', width: 70, speech: { rate: 100, size: 100, vib: 30, glide: 35 } }, o), Object.assign({ lyric }, extra || {}));
// the soloists (ENGINE-REVIEW 5): a soloist's vibrato, not a choir's straight tone. Prame (JASA 1994, 1997) measured about
// 70 cents each way in professional singers, pop and choral far less: VOX LEAD 40 (SPEECH VIB 80), SOPRANO 50 (100, the
// opera's, in after 100 ms: an opera singer vibrates almost from the start). The choirs keep their 15
vox('VOX LEAD', { ops: [voice({ choir: 1, voiceType: VT.TENOR, env: env(20, 600, 90, 250) })], speech: { rate: 100, size: 100, vib: 80, glide: 35 } }, 'listen to the river in the night');
vox('CHOIR 1', { ops: [voice({ choir: 1, voiceType: VT.ALTO, harmony: HM.UNISON, env: env(60, 800, 90, 500) })] }, 'ooh ah ooh ah');
vox('CHOIR 2', { ops: [voice({ choir: 2, voiceType: VT.TENOR, harmony: HM.OCTAVES, env: env(80, 800, 90, 600) })] }, 'ah ah ah ah');
vox('CHOIR 3', { ops: [voice({ choir: 3, voiceType: VT.ALTO, harmony: HM.TRIAD, env: env(100, 900, 90, 700) })] }, 'glory glory hallelujah');
vox('CHOIR 4', { ops: [voice({ choir: 4, voiceType: VT.SOPRANO, harmony: HM.TRIAD, env: env(120, 1000, 90, 900) }), smp('CHOIR AAH', { level: 35, env: env(300, 2000, 85, 900) })] }, 'ah men ah men');
vox('FIFTHS CHOIR', { ops: [voice({ choir: 4, voiceType: VT.BASS, harmony: HM.FIFTHS, env: env(150, 1000, 90, 900) })] }, 'kyrie eleison');
vox('SPREAD CHOIR', { width: 100, ops: [voice({ choir: 4, voiceType: VT.ALTO, harmony: HM.SPREAD, env: env(200, 1000, 90, 1200) })] }, 'ooh ooh ooh ooh');
vox('BASS SINGERS', { ops: [voice({ choir: 3, voiceType: VT.BASS, harmony: HM.OCTAVES, env: env(40, 800, 90, 400) })] }, 'dum dum dum doo');
vox('SOPRANO', { ops: [voice({ choir: 1, voiceType: VT.SOPRANO, vibDelay: 100, env: env(40, 800, 90, 500) })], speech: { rate: 100, size: 100, vib: 100, glide: 35 } }, 'ave maria');
vox('ROBOT CHOIR', { bits: 10, ops: [voice({ choir: 3, voiceType: VT.ROBOT, harmony: HM.TRIAD, env: env(10, 400, 90, 200) })] }, 'we are the machine we are the sound');
vox('WHISPER', { ops: [voice({ choir: 2, voiceType: VT.WHISPER, breath: 90, env: env(40, 500, 80, 400) })] }, 'come home in the night');
vox('CHANT BASSES', { ops: [voice({ choir: 4, voiceType: VT.BASS, harmony: HM.UNISON, vowel: -20, env: env(250, 2000, 90, 1500) })], speech: { rate: 80, size: 110, vib: 10, glide: 60 } }, 'ah men ah men', { note: 'the ison: low voices holding the final' });
vox('CHANT DRONE', { ops: [voice({ choir: 4, voiceType: VT.TENOR, harmony: HM.FIFTHS, vowel: 30, env: env(400, 2000, 90, 2000) }), smp('CHURCH ORGAN', { level: 30, env: env(600, 2000, 85, 2000) })] }, 'ooh ooh ooh ooh');
vox('SCHOLA', { width: 80, ops: [voice({ choir: 3, voiceType: VT.TENOR, harmony: HM.UNISON, env: env(70, 1000, 90, 600) }), voice({ choir: 2, voiceType: VT.BASS, harmony: HM.UNISON, level: 70, env: env(90, 1000, 90, 600) })],
  speech: { rate: 85, size: 105, vib: 15, glide: 50 } }, 'kyrie eleison', { note: 'the schola: tenors and basses in unison' });
vox('ORGANALIS', { ops: [voice({ choir: 2, voiceType: VT.BASS, harmony: HM.UNISON, env: env(70, 1000, 90, 600) })], speech: { rate: 85, size: 110, vib: 12, glide: 50 } }, 'kyrie eleison', { note: 'the vox organalis: the parallel voice below' });
vox('CANTOR', { ops: [voice({ choir: 1, voiceType: VT.TENOR, harmony: HM.UNISON, env: env(50, 1000, 90, 600) })], speech: { rate: 85, size: 100, vib: 20, glide: 50 } }, 'kyrie eleison christe eleison kyrie eleison agnus dei');
vox('VOCODER', { ops: [voice({ choir: 1, voiceType: VT.ROBOT, env: env(5, 300, 90, 100) }), osc('SAW', { unison: 3, detune: 15, level: 40 })], filter: 'LP12', cut: 100, lfo: [lfo(7, 40)], mod: [route('SINGER', 'CUT', 40)] }, 'stellate eighty eight');
vox('VOWEL SWEEP', { ops: [voice({ choir: 3, voiceType: VT.ALTO, harmony: HM.TRIAD, env: env(80, 800, 90, 800) })], lfo: [lfo(1, 0, { sync: SYNC['2 BARS'] })], mod: [route('LFO1', 'VOWEL', 70)] }, 'ah oh ooh ee');
vox('SAMPLED CHOIR', { ops: [smp('CHOIR AAH', { env: env(200, 3000, 90, 1200) }), smp('VOICE OOH', { level: 50, env: env(300, 3000, 90, 1200) })] }, '');

// ======================================================================= FX and TEXTURE
P('FX', 'LASER ZAP', { filter: 'OFF', ops: [osc('SAW', { env: env(0, 300, 0, 100) })], menv: env(0, 300, 0, 100), mod: [route('ENV', 'PITCH', 100)] });
P('FX', 'RISER', { filter: 'HIGH', cut: 20, res: 40, ops: [osc('NOISE', { pos: 10, env: env(4000, 100, 100, 500) }), osc('SAW', { unison: 3, detune: 30, level: 40, env: env(4000, 100, 100, 500) })], menv: env(4000, 100, 100, 500), mod: [route('ENV', 'CUT', 90), route('ENV', 'PITCH', 24)] });
P('FX', 'DOWNLIFTER', { filter: 'LP24', cut: 120, res: 30, ops: [osc('NOISE', { env: env(0, 3000, 0, 500) })], menv: env(0, 3000, 0, 500), mod: [route('ENV', 'CUT', 80)] });
P('FX', 'SIREN', { ops: [smp('SIREN', { keytrack: 1, env: env(0, 2000, 80, 400) })], lfo: [lfo(1, 30)], mod: [route('LFO1', 'PITCH', 20)] });
P('FX', 'METAL HIT', { algo: 'FEEDBACK LOOP', filter: 'BAND', cut: 90, res: 40, ops: [fm(1.5, { level: 60, fb: 60, env: env(0, 500, 0, 300) }), fm(3.5, { level: 50, env: env(0, 400, 0, 300) }), fm(5, { level: 40, env: env(0, 400, 0, 300) }), fm(1, { env: env(0, 900, 0, 500) })] });
P('FX', 'ORCH HIT', { filter: 'OFF', ops: [smp('ORCH HIT', { env: env(0, 1200, 0, 300) })] });
P('FX', 'BOWED METAL', { filter: 'BAND', cut: 84, res: 35, ops: [smp('BOWED METAL', { keytrack: 1, env: env(200, 4000, 80, 2000) }), pluck('BOWED', { pos: 100, damp: 98, ratio: R(3.5), level: 40, env: env(300, 4000, 70, 2000) })] });
P('FX', 'GLITCH', { filter: 'OFF', bits: 8, rate: 3, crush: 40, ops: [tab('DIGITAL 8', { env: env(0, 200, 0, 80), morph: morph(0, [[7, 60]], 1) })], lfo: [lfo(6, 90)], mod: [route('LFO1', 'PITCH', 30)] });
P('FX', 'SEASHORE', { filter: 'LP12', cut: 90, ops: [smp('SEASHORE', { keytrack: 0, env: env(500, 3000, 90, 2000) })] });
P('FX', 'BIRDS', { filter: 'OFF', ops: [smp('BIRDS', { keytrack: 0, env: env(10, 3000, 90, 1000) })] });
P('TEXTURE', 'DUST', { filter: 'BAND', cut: 96, res: 20, age: 60, ops: [tab('GRIT', { pos: 30, env: env(800, 3000, 80, 2000), morph: morph(0, [[7, 9000]], 2) }), osc('NOISE', { pos: 100, level: 15, env: env(800, 3000, 80, 2000) })] });
P('TEXTURE', 'NOISE BANDS', { filter: 'OFF', width: 100, ops: [tab('NOISE BANDS', { pos: 0, unison: 2, detune: 30, env: env(1500, 3000, 90, 3000), morph: morph(0, [[7, 12000, 0]], 2) })] });
P('TEXTURE', 'FORMANT DRIFT', { filter: 'OFF', width: 100, ops: [tab('FORMANT SWEEP', { pos: 0, unison: 3, detune: 20, env: env(1500, 3000, 90, 3000), morph: morph(0, [[3, 4000], [7, 8000]], 2) })] });
P('TEXTURE', 'OCEAN', { filter: 'LP12', cut: 80, ops: [smp('OCEAN DRUM', { keytrack: 0, env: env(1000, 3000, 90, 3000) })], lfo: [lfo(0, 10)], mod: [route('LFO1', 'CUT', 20)] });
P('TEXTURE', 'TAPE HISS PAD', { filter: 'LP12', cut: 86, age: 80, width: 90, ops: [tab('PIANO', { pos: 50, unison: 2, detune: 12, env: env(900, 3000, 85, 2500), morph: morph(7, [[0, 6000]], 2) })] });
P('TEXTURE', 'CRYSTAL', { filter: 'OFF', ops: [smp('CRYSTAL', { env: env(0, 3000, 0, 1500) })] });
P('TEXTURE', 'BOWED GLASS', { filter: 'OFF', ops: [smp('BOWED GLASS', { env: env(400, 3000, 90, 2000) })] });
P('TEXTURE', 'CHAIN DRONE', { algo: 'CHAIN AND CARRIER', filter: 'LP12', cut: 80, ops: [fm(0.5, { level: 30, fb: 40, env: env(2000, 4000, 80, 3000) }), fm(1.5, { level: 30, env: env(2000, 4000, 80, 3000) }), fm(1, { env: env(2000, 4000, 80, 3000) }), tab('ORGAN', { pos: 64, level: 50, env: env(2500, 4000, 85, 3000) })],
  lfo: [lfo(7, 8), lfo(0, 0, { sync: SYNC['4 BARS'] })], mod: [route('LFO1', 'FM', 30), route('LFO2', 'TPOS', 40)] });
P('TEXTURE', 'THREE INTO ONE', { algo: 'THREE TO ONE', filter: 'LP12', cut: 90, ops: [fm(2, { level: 25, env: env(800, 3000, 70, 2000) }), fm(3, { level: 20, env: env(1200, 3000, 60, 2000) }), fm(0.5, { level: 25, env: env(600, 3000, 70, 2000) }), fm(1, { env: env(600, 3000, 90, 2000) })],
  lfo: [lfo(1, 15)], mod: [route('LFO1', 'FM', 25)] });
P('TEXTURE', 'STACKED FM', { algo: 'STACK', filter: 'LP12', cut: 96, ops: [fm(3, { level: 20, env: env(0, 1500, 30, 1000) }), fm(2, { level: 30, env: env(0, 2000, 40, 1000) }), fm(1, { level: 40, env: env(0, 2500, 50, 1000) }), fm(1, { env: env(5, 3000, 80, 1500) })] });
P('TEXTURE', 'TWO INTO TWO', { algo: 'TWO INTO TWO', ops: [fm(1, { level: 30, fb: 30 }), fm(3, { level: 25 }), fm(1, { level: 40, env: env(300, 2000, 70, 1500) }), fm(1, { env: env(300, 2000, 85, 1500) })] });
P('TEXTURE', 'THREE AND ONE', { algo: 'THREE AND ONE', ops: [fm(5, { level: 20 }), fm(2, { level: 35 }), fm(1, { env: env(200, 2000, 80, 1500) }), tab('ADDITIVE SWEEP', { level: 50, env: env(800, 2000, 80, 1500), morph: morph(0, [[7, 5000]], 2) })] });

// ======================================================================= the extras the songs use
P('KEYS', 'EP 86', { algo: 'TWO PAIRS', filter: 'LP12', cut: 105, res: 8, width: 50, ops: [fm(8, { level: 30, env: env(0, 500, 0, 300), vel: 90 }), fm(1, { pan: -25, env: env(1, 1800, 30, 500) }),
  fm(1, { level: 45, env: env(0, 900, 0, 400), vel: 80 }), fm(1, { fine: 6, pan: 25, env: env(1, 1800, 30, 500) })], lfo: [lfo(0, 55), lfo(7, 20)], mod: [route('LFO1', 'PAN', 25)] });
// SOARING LEAD: a sync sweep and detuned saws, gliding, a late vibrato: for DRIVE and ADT, an echo into a hall
P('LEAD', 'SOARING LEAD', { filter: 'LP24', cut: 102, res: 18, drive: 30, glide: 70, glideMode: 1, width: 60,
  ops: [tab('SYNC SWEEP', { pos: 30, unison: 2, detune: 10, morph: morph(0, [[5, 900]], 0), env: env(5, 2000, 90, 600) }), osc('SAW', { unison: 3, detune: 16, level: 60, env: env(5, 2000, 90, 600) }),
    osc('SAW', { ratio: R(2), level: 25, env: env(5, 2000, 85, 600) })], lfo: [lfo(0, HZ(5.4), { delay: 450 })], mod: [route('LFO1', 'PITCH', CENTS(14))] });
// HUGE PAD: the analog cube, five voices wide, drifting through it, and a sub an octave down: for ENSEMBLE into SHIMMER
P('PAD', 'HUGE PAD', { filter: 'LP24', cut: 98, res: 12, width: 100, ops: [tab('ANALOG CUBE', { pos: 40, posY: 64, posZ: 30, unison: 5, detune: 22, env: env(1200, 3000, 90, 3500), morph: morph(0, [[13, 6000], [26, 8000]], 2) }),
  osc('SAW', { ratio: R(0.5), level: 35, unison: 2, detune: 10, env: env(1500, 3000, 85, 3500) })] });
P('PAD', 'SUPERSAW', { filter: 'LP24', cut: 96, res: 15, width: 100, ops: [osc('SAW', { unison: 7, detune: 35, env: env(10, 2000, 90, 600) }), osc('SAW', { ratio: R(2), unison: 5, detune: 30, level: 45, env: env(10, 2000, 90, 600) }), osc('SAW', { ratio: R(0.5), level: 40, env: env(10, 2000, 90, 600) })],
  lfo: [lfo(1, 0, { sync: SYNC['4 BARS'] })], mod: [route('LFO1', 'CUT', 15)] });

// ======================================================================= S84: the music driver (section 24)
// A driver: tick tables (ARP, WAVE, PULSE, FILTER; rows {t ticks, c 0 row 1 LOOP 2 END, m, v, f, r}), vibrato, portamento,
// hard restart, chord folding, the digi trick. Only these patches carry one: every other plays as it always has.
const drow = (t, v, o) => Object.assign({ t, c: 0, m: 0, v, f: 0, r: -1 }, o || {});
const dloop = to => ({ t: 1, c: 1, m: 0, v: to, f: 0, r: -1 }), dend = () => ({ t: 1, c: 2, m: 0, v: 0, f: 0, r: -1 });
const dtab = (rows, ops) => ({ ops: ops || 1, rows });
const drv = o => Object.assign({ rate: 0, sync: 6, speed: 100, vib: { depth: 0, speed: 8, delay: 0 }, porta: 0, hr: 0, chord: 0, digi: 0, arp: dtab([]), wave: dtab([]), pulse: dtab([]), filter: dtab([]) }, o);
const pwm = (from, step, ticks) => dtab([drow(1, from), drow(ticks, step, { m: 1 }), drow(ticks, -step, { m: 1 }), dloop(1)]);
// chord arps: a chord on one voice, a note a tick at 50 Hz, the pulse sweeping under it
const sidArp = (name, notes) => P('S84', name, { filter: 'OFF', slop: 0, ops: [osc('PULSE', { pw: 30, env: env(2, 500, 70, 250) })],
  drv: drv({ hr: 1, arp: dtab(notes.map(n => drow(1, n)).concat([dloop(0)])), pulse: pwm(1200, 30, 40) }) });
sidArp('S84 CHORD MAJOR', [0, 4, 7]);
sidArp('S84 CHORD MINOR', [0, 3, 7]);
sidArp('S84 CHORD 7TH', [0, 4, 7, 10]);
// the S84 vibrato lead: a pulse whose width sweeps, vibrato after a moment, slides where a note says so, notes that always attack
P('S84', 'S84 VIBRATO LEAD', { filter: 'LP12', cut: 104, res: 15, slop: 0, glideMode: 2, ops: [osc('PULSE', { pw: 40, env: env(3, 700, 80, 260) })],
  drv: drv({ hr: 2, porta: 80, vib: { depth: 40, speed: 8, delay: 18 }, wave: dtab([drow(1, 2), drow(1, 3)]), pulse: pwm(700, 24, 60) }) });
// the sync lead: B a saw restarted by A (silent), its pitch swept down by the mod envelope
P('S84', 'S84 SYNC LEAD', { filter: 'LP12', cut: 110, res: 10, slop: 0, glideMode: 2, menv: env(0, 700, 15, 300),
  ops: [osc('TRIANGLE', { level: 0, env: env(0, 1000, 100, 300) }), osc('SAW', { ratio: R(2), sync: 1, env: env(2, 800, 80, 300) })],
  mod: [{ src: SRC.ENV, dst: 'OP B PITCH', amt: 60 }, { src: SRC.LFO1, dst: 'OP B PITCH', amt: 4 }], lfo: [lfo(1, 30), lfo(7, 30)],
  drv: drv({ hr: 2, porta: 100, vib: { depth: 25, speed: 7, delay: 24 } }) });
// ring bells: two triangles, their signs flipped by a pulse at 3.5 times the note (silent): the STELLATE 84's ring, inharmonic
P('S84', 'RING BELLS', { filter: 'OFF', slop: 0, width: 50,
  ops: [osc('PULSE', { ratio: R(3.5), level: 0, env: env(0, 3000, 100, 2000) }), osc('TRIANGLE', { ring: 1, env: env(0, 1600, 0, 1200), pan: -20 }), osc('TRIANGLE', { ratio: R(2), ring: 1, level: 45, env: env(0, 900, 0, 800), pan: 20 })] });
// the filter-sweep bass: the cutoff opens over a few ticks and closes slowly, resonant, the pulse a little narrower each note
P('S84', 'SWEEP BASS', { filter: 'LP12', cut: 40, res: 70, drive: 15, slop: 0, keytrack: 20, ops: [osc('PULSE', { pw: 45, env: env(0, 500, 70, 90) }), osc('TRIANGLE', { ratio: R(0.5), level: 55, env: env(0, 500, 70, 90) })],
  drv: drv({ hr: 1, filter: dtab([drow(1, 22, { r: 85 }), drow(10, 5, { m: 1 }), drow(80, -1, { m: 1 }), dend()]), pulse: dtab([drow(1, 1800), drow(50, -16, { m: 1 }), dend()], 1) }) });
// PULSE&TRI: the STELLATE 84's quiet, hollow AND-ed wave, an organ of a kind
P('S84', 'PULSE TRI ORGAN', { filter: 'LP12', cut: 100, slop: 0, ops: [osc('PULSE&TRI', { pw: 40, env: env(5, 400, 90, 200) }), osc('PULSE&TRI&SAW', { ratio: R(2), pw: 60, level: 50, env: env(5, 400, 90, 200) })],
  drv: drv({ vib: { depth: 15, speed: 10, delay: 30 } }) });

// ======================================================================= MANGLE tabs (docs/STELLATE88.md 30)
// An operator with a MANGLE chain of its own plays the notes it makes as a layer (lifted out of the algorithm, a carrier):
// a pad that holds while its glass arpeggiates, a pluck whose second string echoes, a choir whose top singer strums, a
// bass whose click ratchets. lay(operator, ...chain): mangle p as M.MANGLES defines them. (Each was a MANGLE operator to
// the right of the one it mangled, until version 4: that socket is OFF now, so the algorithm is as it was.)
const lay = (o, ...chain) => Object.assign(o, { mangles: chain.map(([type, p]) => ({ type, on: 1, p })) });
const off = () => op({ type: 'OFF' });
P('PAD', 'GLASS ARP PAD', { filter: 'LP12', cut: 92, width: 90, ops: [
  lay(fm(4, { level: 55, fb: 10, env: env(0, 420, 0, 260) }), ['ARP', { mode: 2, rate: 1, oct: 2, gate: 45, latch: 0 }]), off(),
  osc('SAW', { unison: 2, detune: 16, env: env(600, 2000, 85, 1500) }), osc('TRIANGLE', { ratio: R(2), level: 35, env: env(800, 2000, 80, 1500) })] },
  { note: 'A holds the chord; the glass (A, its own layer) arpeggiates it up and down, two octaves, in sixteenths' });
P('PLUCK', 'ECHO PLUCK', { filter: 'LP12', cut: 104, width: 70, ops: [
  pluck('PICK', { pos: 80, damp: 45, env: env(0, 2000, 0, 400) }), lay(pluck('SOFT', { ratio: R(2), pos: 60, damp: 55, level: 55, pan: 30, env: env(0, 1500, 0, 300) }), ['ECHO', { time: 3, repeats: 3, decay: 45, pitch: 0 }]),
  off()] },
  { note: 'the second string (B) echoes on its own in dotted eighths; the first plays the notes as written' });
vox('STRUM CHOIR', { width: 90, ops: [voice({ choir: 2, voiceType: VT.ALTO, harmony: HM.UNISON, env: env(80, 900, 90, 600) }),
  lay(voice({ choir: 1, voiceType: VT.SOPRANO, harmony: HM.UNISON, level: 80, pan: 20, env: env(30, 700, 90, 400) }), ['STRUM', { time: 70, dir: 2 }], ['ROLL', { chance: 30, count: 2, decay: 25 }]),
  off()] }, 'ah men ah men',
  { note: 'the altos hold the chord; the top singer (B) strums it, now and then twice' });
P('BASS', 'RATCHET BASS', { filter: 'LP24', cut: 70, res: 20, fenv: 30, menv: env(0, 250, 0, 150), ops: [
  osc('SAW', { env: env(2, 600, 70, 120) }), lay(fm(8, { level: 45, fb: 40, env: env(0, 40, 0, 30) }), ['ROLL', { chance: 60, count: 3, decay: 35 }]), off()] },
  { note: 'the saw plays the line; its click (B, a layer) ratchets on six notes in ten' });

// ======================================================================= the kinds of section 57 (Kinds.cpp; M.KINDS)
// an operator of a kind: its model by name, and every knob said (pos, posY, posZ 0..127; damp, snap, dens 0..100)
const KMODELS = { PHYS: ['REED', 'JET', 'BOWED', 'BELL', 'BAR', 'MALLET', 'DISC', 'TUBE', 'SCANNED'], ADD: ['DRAWN', 'RESYNTH'], SPECTRA: ['STRETCH', 'FREEZE', 'SMEAR', 'GRAINS'],
  VECTOR: ['JOYSTICK', 'SEQUENCE', 'SHUFFLE'], SPLICE: ['SAW', 'SQUARE', 'PULSE', 'TRIANGLE', 'SINE'], SHAPER: ['HARMONIC', 'CURVE'], FORMANT: ['FOF', 'VOSIM', 'LPC', 'LPC SAMPLE'],
  CHAOS: ['BUTTERFLY', 'SPIRAL', 'LOGISTIC', 'BOOMERANG'] };
const knd = (type, model, o) => { const w = KMODELS[type].indexOf(model); if (w < 0) throw new Error(type + ' ' + model);
  return op(Object.assign({ type, wave: w, pos: 64, posY: 64, posZ: 0, damp: 50, snap: 0, dens: 50 }, o)); };
const bars = (...a) => { const p = a.slice(); while (p.length < 16) p.push(0); return p; };
P('LEAD', 'REED PIPE', { filter: 'LP12', cut: 112, ops: [knd('PHYS', 'REED', { pos: 70, posY: 45, snap: 12, env: env(20, 400, 100, 120) })], lfo: [lfo(0, HZ(5), { delay: 350 })], mod: [route('LFO1', 'PITCH', CENTS(8)), route('VEL', 'TPOS', 20)] },
  { note: 'a reed on a bore: velocity is the breath' });
P('LEAD', 'JET FLUTE', { filter: 'OFF', ops: [knd('PHYS', 'JET', { pos: 60, posY: 64, snap: 25, env: env(40, 400, 100, 150) })], lfo: [lfo(0, HZ(4.8), { delay: 400 })], mod: [route('LFO1', 'PITCH', CENTS(6))] },
  { note: 'an air jet across a pipe: at home above the middle of the keyboard' });
P('STRINGS', 'ROSIN STRING', { filter: 'LP12', cut: 110, ops: [knd('PHYS', 'BOWED', { pos: 64, posY: 30, env: env(60, 500, 100, 250) })], lfo: [lfo(0, HZ(5.5), { delay: 300 })], mod: [route('LFO1', 'PITCH', CENTS(10)), route('VEL', 'TPOS', 25)] },
  { note: 'a bow sticking and slipping on a string' });
P('BELL', 'STRUCK BELL', { filter: 'OFF', ops: [knd('PHYS', 'BELL', { pos: 90, posY: 30, damp: 20, env: env(0, 8000, 100, 3000) })], mod: [route('VEL', 'TPOS', 30)] }, { note: 'a bank of ringing modes, struck: harder is brighter' });
P('BELL', 'WOOD BAR', { filter: 'OFF', ops: [knd('PHYS', 'BAR', { pos: 50, posY: 64, damp: 70, env: env(0, 3000, 100, 600) })], mod: [route('VEL', 'TPOS', 30)] });
P('BELL', 'STEEL DISC', { filter: 'OFF', width: 60, ops: [knd('PHYS', 'DISC', { pos: 100, posY: 20, damp: 15, env: env(0, 9000, 100, 4000) }), knd('PHYS', 'TUBE', { pos: 70, posY: 40, damp: 30, level: 50, pan: 30, env: env(0, 6000, 100, 3000) })] });
P('TEXTURE', 'SCANNED STRING', { filter: 'LP12', cut: 108, width: 70, ops: [knd('PHYS', 'SCANNED', { pos: 80, posY: 40, posZ: 50, damp: 20, env: env(10, 4000, 90, 1500) })] },
  { note: 'a slow string of masses, its shape read as the wave' });
P('ORGAN', 'ADDITIVE ORGAN', { filter: 'OFF', ops: [knd('ADD', 'DRAWN', { partials: bars(100, 80, 60, 50, 0, 40, 0, 30), pos: 64, posY: 0, env: env(5, 300, 100, 80) })] });
P('BELL', 'GLASS PARTIALS', { filter: 'OFF', width: 50, ops: [knd('ADD', 'DRAWN', { partials: bars(100, 40, 60, 20, 45, 10, 30, 0, 20, 0, 12), pos: 110, posY: 50, env: env(0, 5000, 0, 2500) })] },
  { note: 'each partial with its own decay, the highs first, pulled a little sharp' });
P('PAD', 'SWELLING PARTIALS', { filter: 'OFF', width: 80, ops: [knd('ADD', 'DRAWN', { partials: bars(100, 70, 55, 45, 40, 32, 28, 22, 18, 15, 12, 10, 8, 6, 5, 4), pos: 10, posY: 4, env: env(600, 3000, 90, 2000) })] });
P('PAD', 'RESYNTH CHOIR', { filter: 'OFF', width: 70, ops: [knd('ADD', 'RESYNTH', { sample: 'CHOIR AAH', pos: 64, posY: 0, posZ: 127, dens: 30, env: env(200, 2000, 90, 1200) })] },
  { note: 'the choir taken apart into sixteen partials and built again' });
P('PAD', 'FROZEN CHOIR', { filter: 'OFF', width: 80, ops: [knd('SPECTRA', 'FREEZE', { sample: 'CHOIR AAH', pos: 40, posY: 0, posZ: 40, env: env(400, 2000, 100, 2000) })], lfo: [lfo(1, 20)], mod: [route('LFO1', 'TPOS', 10)] },
  { note: 'one moment of the choir, held for as long as the key' });
P('TEXTURE', 'STRETCHED PIANO', { filter: 'OFF', ops: [knd('SPECTRA', 'STRETCH', { sample: 'GRAND PIANO', pos: 0, posY: 12, posZ: 0, env: env(5, 4000, 100, 2000) })] }, { note: 'the piano at a fifth of its speed, at the pitch played' });
P('PAD', 'SMEARED STRINGS', { filter: 'OFF', width: 80, ops: [knd('SPECTRA', 'SMEAR', { sample: 'STRINGS', pos: 10, posY: 40, posZ: 100, env: env(300, 3000, 100, 2500) })] });
// (spec 56.2) THE GRANULAR OSCILLATOR: SPECTRA's GRAINS. posY the grain's SIZE, posZ SPRAY, dens DENSITY, detune SPRD, pw WINDOW
P('PAD', 'GRAIN CHOIR', { filter: 'OFF', width: 80, ops: [knd('SPECTRA', 'GRAINS', { sample: 'CHOIR AAH', pos: 40, posY: 80, posZ: 30, dens: 70, detune: 15, pw: 50, env: env(300, 3000, 100, 2000) })], lfo: [lfo(1, 18)], mod: [route('LFO1', 'TPOS', 15)] },
  { note: 'the choir as fifty grains a second, at the pitch played, wandering a little through the recording' });
P('TEXTURE', 'GRAIN DUST', { filter: 'OFF', width: 90, ops: [knd('SPECTRA', 'GRAINS', { sample: 'HAND BELL', pos: 20, posY: 40, posZ: 90, dens: 65, detune: 60, pw: 85, env: env(5, 3000, 100, 2500) })] },
  { note: 'short struck grains of a bell, thrown far and out of tune' });
P('KEYS', 'GRAIN PIANO', { filter: 'OFF', width: 50, ops: [knd('SPECTRA', 'GRAINS', { sample: 'GRAND PIANO', pos: 8, posY: 100, posZ: 10, dens: 60, detune: 6, pw: 30, env: env(5, 4000, 90, 1500) })] },
  { note: 'the piano just after its hammer, held as long grains' });
P('PAD', 'VECTOR PAD', { filter: 'LP12', cut: 108, width: 80, ops: [knd('VECTOR', 'JOYSTICK', { table: 'STRINGS', pos: 64, posY: 64, detune: 14, env: env(300, 3000, 90, 1800) })],
  lfo: [lfo(1, 28), lfo(0, 22)], mod: [route('LFO1', 'TPOS', 45), route('LFO2', 'TPOSY', 45)] }, { note: 'four waves at the corners, two slow hands on the stick' });
P('KEYS', 'WAVE SEQUENCE', { filter: 'LP12', cut: 110, width: 50, ops: [knd('VECTOR', 'SEQUENCE', { table: 'DRAWBARS', dens: 25, damp: 30, env: env(5, 3000, 90, 600) })] }, { note: 'a row of waves in step with the tempo' });
P('TEXTURE', 'SHUFFLED WAVES', { filter: 'LP12', cut: 104, width: 70, ops: [knd('VECTOR', 'SHUFFLE', { table: 'VOWELS', dens: 40, damp: 80, env: env(200, 3000, 90, 1500) })] });
P('KEYS', 'BREATH AND SAW', { filter: 'LP12', cut: 104, width: 50, ops: [knd('SPLICE', 'SAW', { sample: 'SHAKUHACHI', pos: 45, posY: 70, snap: 70, env: env(5, 2500, 80, 700) })] }, { note: 'a sampled breath, then a plain saw: the ear hears one instrument' });
P('PLUCK', 'QUILL AND SQUARE', { filter: 'LP12', cut: 110, ops: [knd('SPLICE', 'SQUARE', { sample: 'HARPSICHORD', pos: 30, posY: 80, snap: 80, env: env(0, 1800, 30, 400) })] });
P('BELL', 'MALLET AND SINE', { filter: 'OFF', ops: [knd('SPLICE', 'SINE', { sample: 'MARIMBA', pos: 35, posY: 60, snap: 75, env: env(0, 2500, 0, 800) })] });
P('BRASS', 'SHAPED BRASS', { filter: 'OFF', ops: [knd('SHAPER', 'HARMONIC', { partials: bars(100, 70, 60, 45, 35, 25, 18, 12), pos: 40, posY: 110, posZ: 0, env: env(40, 400, 85, 200) })], mod: [route('VEL', 'TPOS', 30)] },
  { note: 'a sine through a curve: the louder, the brighter, as a horn is' });
P('BASS', 'CURVED BASS', { filter: 'LP24', cut: 96, res: 10, ops: [knd('SHAPER', 'CURVE', { partials: bars(0, 10, 25, 45, 70, 90, 100, 100, 100, 100, 90, 70, 45, 25, 10, 0), pos: 85, posY: 80, posZ: 20, ratio: R(0.5), env: env(0, 500, 60, 120) })] });
P('VOX', 'FOF SOPRANO', { filter: 'OFF', ops: [knd('FORMANT', 'FOF', { pos: 0, posY: 80, posZ: 50, env: env(80, 500, 100, 300) })], lfo: [lfo(0, HZ(5.6), { delay: 250 })], mod: [route('LFO1', 'PITCH', CENTS(18))] },
  { note: 'a grain of each formant a period: a sung vowel' });
P('VOX', 'VOSIM VOICE', { filter: 'LP12', cut: 110, ops: [knd('FORMANT', 'VOSIM', { pos: 50, posY: 50, env: env(20, 500, 90, 250) })], lfo: [lfo(1, 30)], mod: [route('LFO1', 'TPOS', 30)] });
P('VOX', 'LPC ROBOT', { filter: 'OFF', ops: [knd('FORMANT', 'LPC', { pos: 0, posY: 64, posZ: 10, env: env(10, 400, 100, 200) })], lfo: [lfo(1, HZ(0.5))], mod: [route('LFO1', 'TPOS', 50)] }, { note: 'a buzz through a ten-pole predictor, the vowels in turn' });
P('VOX', 'LPC CHOIR', { filter: 'OFF', width: 60, ops: [knd('FORMANT', 'LPC SAMPLE', { sample: 'CHOIR AAH', pos: 10, posY: 64, posZ: 20, env: env(60, 1000, 100, 600) })] }, { note: 'the choir as a filter, a buzz as its throat' });
P('TEXTURE', 'BUTTERFLY DRONE', { filter: 'LP12', cut: 100, width: 80, ops: [knd('CHAOS', 'BUTTERFLY', { pos: 50, env: env(300, 3000, 100, 2000) }), knd('CHAOS', 'SPIRAL', { pos: 20, level: 60, pan: 40, ratio: R(0.5), env: env(300, 3000, 100, 2000) })] });
P('LEAD', 'LOGISTIC LEAD', { filter: 'LP24', cut: 104, res: 15, ops: [knd('CHAOS', 'LOGISTIC', { pos: 0, posY: 30, env: env(2, 600, 85, 200) })], mod: [route('WHEEL', 'TPOS', 100)] }, { note: 'a square that the wheel breaks into noise' });
P('FX', 'BOOMERANG STORM', { filter: 'BAND', cut: 90, res: 30, width: 90, ops: [knd('CHAOS', 'BOOMERANG', { pos: 110, posY: 0, env: env(500, 4000, 100, 3000) })], lfo: [lfo(1, 25)], mod: [route('LFO1', 'CUT', 30)] });

// how each of them plays: what velocity, the mod wheel and the mod envelope move (the knobs of a kind are TABLE X, Y, Z)
const KPLAY = { 'REED PIPE': [['WHEEL', 'TPOSY', 30], ['ENV', 'TPOS', 15]], 'JET FLUTE': [['VEL', 'TPOS', 20], ['WHEEL', 'TPOSY', 25], ['ENV', 'TPOS', 12]],
  'ROSIN STRING': [['WHEEL', 'TPOSY', 30]], 'STEEL DISC': [['VEL', 'TPOS', 25]], 'SCANNED STRING': [['VEL', 'TPOS', 25]], 'GLASS PARTIALS': [['VEL', 'TPOSY', 10]],
  'SWELLING PARTIALS': [['VEL', 'VOL', 15], ['WHEEL', 'TPOS', 60]], 'RESYNTH CHOIR': [['VEL', 'VOL', 15], ['WHEEL', 'TPOSZ', -60]], 'FROZEN CHOIR': [['VEL', 'VOL', 15], ['WHEEL', 'TPOSZ', 50]],
  'STRETCHED PIANO': [['VEL', 'VOL', 20]], 'GRAIN CHOIR': [['VEL', 'VOL', 15], ['WHEEL', 'TPOSZ', 60]], 'GRAIN DUST': [['WHEEL', 'TPOS', 60]], 'GRAIN PIANO': [['VEL', 'VOL', 20]], 'SMEARED STRINGS': [['VEL', 'VOL', 15], ['WHEEL', 'TPOSY', 40]], 'VECTOR PAD': [['VEL', 'CUT', 15], ['WHEEL', 'CUT', 20]],
  'WAVE SEQUENCE': [['VEL', 'CUT', 15]], 'SHUFFLED WAVES': [['VEL', 'CUT', 15]], 'BREATH AND SAW': [['VEL', 'TPOSY', 25]], 'QUILL AND SQUARE': [['VEL', 'TPOSY', 20], ['ENV', 'TPOSY', 25]],
  'MALLET AND SINE': [['VEL', 'TPOSY', 20]], 'SHAPED BRASS': [['WHEEL', 'TPOSZ', 60], ['ENV', 'TPOS', 25]], 'CURVED BASS': [['VEL', 'TPOS', 20]],
  'FOF SOPRANO': [['VEL', 'TPOSZ', 25], ['WHEEL', 'TPOS', 60]], 'VOSIM VOICE': [['VEL', 'TPOSY', 15], ['WHEEL', 'TPOSY', 50]], 'LPC ROBOT': [['VEL', 'VOL', 15], ['WHEEL', 'TPOSZ', 60]],
  'LPC CHOIR': [['VEL', 'VOL', 15], ['WHEEL', 'TPOSZ', 60]], 'BUTTERFLY DRONE': [['VEL', 'TPOS', 15]], 'LOGISTIC LEAD': [['VEL', 'CUT', 15], ['ENV', 'CUT', 20]], 'BOOMERANG STORM': [['VEL', 'VOL', 15]] };
for (const [name, rs] of Object.entries(KPLAY)) { const e = PATCHES.find(x => x.name === name); if (!e) throw new Error('KPLAY ' + name);
  for (const [s, d, a] of rs) { const i = e.patch.mod.findIndex(r => !r.src); e.patch.mod[i] = route(s, d, a); } }
PATCHES.find(x => x.name === 'ADDITIVE ORGAN').flat = { vel: "an organ's keys are switches" };
// (spec 57.1-57.3) CHORUS by ratio; the kinds' unison; PRESSURE and RELEASE VEL as sources
P('BELL', 'RATIO BELL', { filter: 'OFF', width: 60, ops: [fm(1, { chorus: 2.01, env: env(0, 5000, 0, 2200) }), fm(1, { chorus: 3.17, level: 45, env: env(0, 2600, 0, 1400) })], mod: [route('VEL', 'OPB', 40)] },
  { note: 'two sines, each doubled at a ratio: 2.01 and 3.17 ring like a bell' });
P('PAD', 'RATIO STRINGS', { filter: 'LP12', cut: 100, width: 80, ops: [osc('SAW', { unison: 3, chorus: 1.006, env: env(450, 2000, 85, 1500) })], mod: [route('PRESS', 'CUT', 25), route('RELVEL', 'CUT', -20)] },
  { note: 'three saws a ratio apart, not cents: the beating slows down the keys as an ensemble\'s does. Pressure opens it; a quick release darkens the tail' });
P('VOX', 'FOF ENSEMBLE', { filter: 'OFF', width: 70, ops: [knd('FORMANT', 'FOF', { pos: 20, posY: 72, posZ: 45, unison: 3, detune: 14, env: env(150, 800, 100, 700) })], lfo: [lfo(0, HZ(5.2), { delay: 300 })],
  mod: [route('LFO1', 'PITCH', CENTS(12)), route('PRESS', 'TPOS', 30)] }, { note: 'three FOF singers a few cents apart, each its own grains' });
P('BRASS', 'SHAPED SECTION', { filter: 'OFF', width: 70, ops: [knd('SHAPER', 'HARMONIC', { partials: bars(100, 70, 60, 45, 35, 25, 18, 12), pos: 40, posY: 110, unison: 4, detune: 12, env: env(60, 400, 85, 250) })],
  mod: [route('VEL', 'TPOS', 30), route('PRESS', 'TPOS', 40)] }, { note: 'four shaped sines, a horn section: pressure pushes them brighter' });

// ======================================================================= the programming pass
// velocity, the filter envelopes, the mod wheel, keytracking, accent, stereo and release, patch by patch (tools/patch_depth.js)
require('./patch_depth.js')(PATCHES);

// ======================================================================= KITS
// a pad: a patch; the band kit's pads in lane order K S C H O T R B (kick, snare, clap, hat, open hat, tom, rim, bell)
const PADS = ['KICK', 'SNARE', 'CLAP', 'HAT', 'OPEN HAT', 'TOM', 'RIM', 'BELL'];
const GM = [36, 38, 39, 42, 46, 45, 37, 56];
const padP = (i, name, ops, o) => patch(name, Object.assign({ note: GM[i], filter: 'OFF', choke: i === 3 || i === 4 ? 1 : 0, ops }, o || {}));
// a sampled pad plays its one-shot to the end (a drum track ignores a note's length). A recording cut off before it has
// died away (the gong, a cymbal, an orchestral hat: 17 to 20 dB down at their last sample) stops dead there and rings
// like a held note at an unrelated pitch: those decay to silence inside their length instead (tools: tails measured)
const SHOT_DECAY = { GONG: 1500, CYMBAL: 1100, 'ORCH HAT': 260 };
const sp = (name, o) => smp(name, Object.assign({ keytrack: 0, env: SHOT_DECAY[name] ? env(0, SHOT_DECAY[name], 0, SHOT_DECAY[name] / 2) : env(0, 3000, 100, 150) }, o));
const KITS = [];
const K = (name, cat, pads) => KITS.push({ name, cat, pads: PADS, kit: pads.map((p, i) => p ? padP(i, p[0], p[1], p[2]) : padP(i, PADS[i], [])) });
K('INIT KIT', 'INIT', [['KICK', [drum('BOOM KICK')]], ['SNARE', [drum('BOOM SNARE')]], ['CLAP', [drum('CLAP')]], ['HAT', [drum('CLOSED HAT')]], ['OPEN HAT', [drum('OPEN HAT')]], ['TOM', [drum('TOM')]], ['RIM', [drum('RIM')]], ['COWBELL', [drum('COWBELL')]]]);
K('BOOM', 'ANALOG', [['BOOM KICK', [drum('BOOM KICK', { pos: 40, snap: 20, env: env(0, 900, 0, 200) })], { mod: [route('VEL', 'VOL', 30)] }],
  ['BOOM SNARE', [drum('BOOM SNARE', { pos: 60, snap: 60, env: env(0, 220, 0, 100) })]], ['BOOM CLAP', [drum('CLAP', { pos: 50, snap: 70, env: env(0, 300, 0, 100) })]],
  ['BOOM HAT', [drum('CLOSED HAT', { pos: 70, env: env(0, 60, 0, 40) })]], ['BOOM OPEN', [drum('OPEN HAT', { pos: 70, env: env(0, 450, 0, 120) })]],
  ['BOOM TOM', [drum('TOM', { pos: 40, env: env(0, 400, 0, 150) })]], ['BOOM RIM', [drum('RIM', { pos: 60 })]], ['BOOM COWBELL', [drum('COWBELL', { pos: 50, env: env(0, 300, 0, 100) })]]]);
K('CLUB', 'ANALOG', [['CLUB KICK', [drum('CLUB KICK', { pos: 50, snap: 60, env: env(0, 450, 0, 120) })], { drive: 20 }],
  ['CLUB SNARE', [drum('CLUB SNARE', { pos: 60, snap: 70, env: env(0, 260, 0, 120) })]], ['CLUB CLAP', [drum('CLAP', { pos: 60, snap: 80, env: env(0, 280, 0, 100) })]],
  ['CLUB HAT', [sp('BOOM HAT', { level: 50 }), drum('CLOSED HAT', { pos: 90, env: env(0, 70, 0, 40) })]], ['CLUB OPEN', [sp('BOOM OPEN HAT', { level: 50 }), drum('OPEN HAT', { pos: 90, env: env(0, 500, 0, 150) })]],
  ['CLUB TOM', [drum('TOM', { pos: 55, snap: 30, env: env(0, 350, 0, 120) })]], ['CLUB RIM', [drum('RIM', { pos: 70 })]], ['CLUB RIDE', [sp('POWER RIDE', { level: 80 })]]]);
K('RHYTHM BOX', 'ANALOG', [['BOX KICK', [drum('BOOM KICK', { pos: 70, snap: 10, env: env(0, 250, 0, 80) })]], ['BOX SNARE', [drum('BOOM SNARE', { pos: 40, snap: 40, env: env(0, 150, 0, 60) })]],
  ['BOX CLAP', [drum('CLAP', { pos: 30, env: env(0, 200, 0, 80) })]], ['BOX HAT', [drum('CLOSED HAT', { pos: 40, env: env(0, 40, 0, 30) })], { filter: 'HIGH', cut: 90 }],
  ['BOX CYMBAL', [drum('CYMBAL', { pos: 40, env: env(0, 600, 0, 200) })]], ['BOX BONGO', [drum('CONGA', { pos: 80, env: env(0, 180, 0, 60) })]], ['BOX RIM', [drum('RIM', { pos: 40 })]],
  ['BOX GUIRO', [sp('GUIRO', { level: 70 })]]]);
K('12-BIT', 'SAMPLED', [['12-BIT KICK', [sp('ELEC KICK')], { filter: 'LP12', cut: 90, bits: 12, rate: 1 }], ['12-BIT SNARE', [sp('ROOM SNARE')], { bits: 12, rate: 1 }], ['12-BIT CLAP', [sp('STD CLAP')], { bits: 12, rate: 1 }],
  ['12-BIT HAT', [sp('STD HAT')], { bits: 12, rate: 1 }], ['12-BIT OPEN', [sp('STD OPEN HAT')], { bits: 12, rate: 1 }], ['12-BIT TOM', [sp('ELEC TOM MID', { keytrack: 1 })], { bits: 12, rate: 1 }],
  ['12-BIT RIM', [sp('STD RIM')], { bits: 12, rate: 1 }], ['12-BIT COWBELL', [sp('STD COWBELL')], { bits: 12, rate: 1 }]]);
const fluid = (name, k, cat) => K(name, cat || 'GM SET', [[k + ' KICK', [sp(k + ' KICK')]], [k + ' SNARE', [sp(k + ' SNARE')]], [k + ' CLAP', [sp(k + ' CLAP')]], [k + ' HAT', [sp(k + ' HAT')]],
  [k + ' OPEN HAT', [sp(k + ' OPEN HAT')]], [k + ' TOM', [sp(k + ' TOM MID')]], [k + ' RIM', [sp(k + ' RIM')]], [k + ' RIDE', [sp(k + ' RIDE')]]]);
// the STELLATE 84 drum kit (section 24): each pad a driver program, the STELLATE 84 way: a noise hit, then a tone that falls; the clap a
// sample through the 4-bit digi trick
K('S84 DRUMS', 'CHIP', [
  ['S84 KICK', [osc('PULSE', { pw: 50, env: env(0, 260, 0, 60) })], { drv: drv({ wave: dtab([drow(1, 3), drow(1, 1)]), arp: dtab([drow(1, 24), drow(1, 12), drow(1, 4), drow(1, -2), drow(1, -6), drow(1, -10), drow(1, -14), dend()]) }) }],
  ['S84 SNARE', [osc('TRIANGLE', { env: env(0, 220, 0, 80) })], { drv: drv({ wave: dtab([drow(2, 6), drow(1, 3), drow(1, 1)]), arp: dtab([drow(2, 100, { m: 1 }), drow(1, 12), drow(1, 9), drow(1, 6), drow(1, 3), drow(1, 0), dend()]) }) }],
  ['DIGI CLAP', [sp('STD CLAP')], { drv: drv({ digi: 1 }) }],
  ['S84 HAT', [osc('NOISE', { env: env(0, 45, 0, 30) })], { filter: 'HIGH', cut: 96, choke: 1, drv: drv({ arp: dtab([drow(1, 112, { m: 1 })]) }) }],
  ['S84 OPEN HAT', [osc('NOISE', { env: env(0, 380, 0, 150) })], { filter: 'HIGH', cut: 92, choke: 1, drv: drv({ arp: dtab([drow(1, 110, { m: 1 })]) }) }],
  ['S84 TOM', [osc('TRIANGLE', { env: env(0, 400, 0, 120) })], { drv: drv({ wave: dtab([drow(1, 6), drow(1, 1)]), arp: dtab([drow(1, 90, { m: 1 }), drow(2, 7), drow(2, 5), drow(2, 3), drow(2, 1), drow(2, 0), drow(2, -1), drow(2, -2), dend()]) }) }],
  ['S84 BLIP', [osc('PULSE&TRI', { pw: 50, env: env(0, 50, 0, 25) })], { drv: drv({ arp: dtab([drow(1, 84, { m: 1 }), drow(1, 96, { m: 1 })]) }) }],
  ['S84 BELL', [osc('PULSE', { ratio: R(2.5), level: 0, env: env(0, 1000, 100, 400) }), osc('TRIANGLE', { ring: 1, env: env(0, 700, 0, 300) })], { filter: 'OFF' }],
]);
fluid('STANDARD', 'STD'); fluid('ROOM', 'ROOM'); fluid('POWER', 'POWER'); fluid('ELECTRONIC', 'ELEC'); fluid('BOOM SAMPLES', 'BOOM'); fluid('JAZZ', 'JAZZ'); fluid('BRUSH', 'BRUSH'); fluid('ORCHESTRA', 'ORCH');
K('PERC', 'SAMPLED', [['CONGA', [sp('CONGA')]], ['BONGO', [sp('BONGO')]], ['SHAKER', [sp('SHAKER')]], ['CABASA', [sp('CABASA')]], ['TAMBOURINE', [sp('TAMBOURINE')]], ['TUMBA', [sp('TUMBA')]], ['CLAVES', [sp('CLAVES')]], ['AGOGO', [sp('AGOGO')]]]);
K('LO-FI', 'SAMPLED', [['DUSTY KICK', [sp('ROOM KICK')], { bits: 8, rate: 3, filter: 'LP12', cut: 80, age: 60 }], ['DUSTY SNARE', [sp('BRUSH SNARE')], { bits: 8, rate: 3, age: 60 }],
  ['DUSTY CLAP', [sp('CLAP')], { bits: 8, rate: 2, age: 50 }], ['DUSTY HAT', [sp('JAZZ HAT')], { bits: 8, rate: 2, filter: 'LP12', cut: 96 }], ['DUSTY OPEN', [sp('JAZZ OPEN HAT')], { bits: 8, rate: 2 }],
  ['DUSTY TOM', [sp('JAZZ TOM MID')], { bits: 8, rate: 3 }], ['DUSTY RIM', [sp('JAZZ RIM')], { bits: 8, rate: 3 }], ['VINYL', [drum('OPEN HAT', { pos: 10, snap: 0, level: 30, env: env(0, 2000, 0, 300) })], { filter: 'BAND', cut: 70, res: 10 }]]);
K('ELECTRO', 'ANALOG', [['ELECTRO KICK', [drum('BOOM KICK', { pos: 30, snap: 50, env: env(0, 600, 0, 150) })], { drive: 30 }], ['ELECTRO SNARE', [drum('CLUB SNARE', { pos: 80, snap: 90, env: env(0, 180, 0, 80) })], { bits: 12 }],
  ['ELECTRO CLAP', [drum('CLAP', { pos: 70 })]], ['ELECTRO HAT', [drum('CLOSED HAT', { pos: 100, env: env(0, 40, 0, 30) })]], ['ELECTRO OPEN', [drum('OPEN HAT', { pos: 100, env: env(0, 300, 0, 100) })]],
  ['ZAP TOM', [osc('SINE', { env: env(0, 300, 0, 100) })], { menv: env(0, 200, 0, 100), mod: [route('ENV', 'PITCH', 60)] }], ['ELECTRO RIM', [drum('RIM', { pos: 90 })]], ['ELECTRO BELL', [drum('COWBELL', { pos: 80 })]]]);
K('ACOUSTIC', 'SAMPLED', [['KICK', [sp('KICK', { rrMode: 1 })]], ['SNARE', [sp('SNARE', { rrMode: 1 })]], ['CLAP', [sp('CLAP', { rrMode: 3 })]], ['HAT', [sp('HAT CLOSED', { rrMode: 1 })]], ['OPEN HAT', [sp('HAT OPEN')]],
  ['TOM', [sp('TOM')]], ['RIM', [sp('CLAVES')]], ['CYMBAL', [sp('CYMBAL')]]]);
// BIG ROOM KIT: the acoustic kit's pads let ring (a kick and toms that boom, a snare with its body), for GATED and ROOM
K('BIG ROOM KIT', 'SAMPLED', [['BIG KICK', [sp('KICK', { rrMode: 1 })], { filter: 'LP12', cut: 100 }], ['BIG SNARE', [sp('ROOM SNARE', { rrMode: 1 })]], ['CLAP', [sp('CLAP', { rrMode: 3 })]],
  ['HAT', [sp('HAT CLOSED', { rrMode: 1 })]], ['OPEN HAT', [sp('HAT OPEN')]], ['BIG TOM', [sp('TOM')], { filter: 'LP12', cut: 104 }], ['RIM', [sp('CLAVES')]], ['CRASH', [sp('CYMBAL')]]]);
K('WORLD PERC', 'SAMPLED', [['DARBUKA', [sp('DARBUKA')]], ['DARBUKA TEK', [sp('DARBUKA TEK')]], ['FRAME DRUM', [sp('FRAME DRUM')]], ['FINGER CYMBALS', [sp('FINGER CYMBALS')]], ['BELL TREE', [sp('BELL TREE')]],
  ['LOG DRUM', [sp('LOG DRUM')]], ['WOODBLOCK', [sp('WOODBLOCK')]], ['GONG', [sp('GONG', { level: 70 })]]]);

// ======================================================================= FX slots, inserts, mangles, grooves
const FX = [
  ['BIG HALL', { type: 'HALL', p: [85, 30, 45, 90], ret: 80, sync: 0 }], ['SMALL HALL', { type: 'HALL', p: [50, 15, 50, 70], ret: 75, sync: 0 }],
  ['BRIGHT PLATE', { type: 'PLATE', p: [60, 20, 15, 80], ret: 75, sync: 0 }], ['DARK PLATE', { type: 'PLATE', p: [70, 70, 25, 70], ret: 75, sync: 0 }],
  ['DRUM ROOM', { type: 'ROOM', p: [35, 50, 70, 60], ret: 70, sync: 0 }], ['GATED 80S', { type: 'GATED', p: [45, 80, 40, 80], ret: 80, sync: 0 }],
  ['ECHO 1/8 DOT', { type: 'ECHO', p: [50, 45, 55, 10], ret: 70, sync: 1, div: 3 }], ['ECHO 1/4', { type: 'ECHO', p: [50, 35, 50, 5], ret: 70, sync: 1, div: 5 }],
  ['PING-PONG 1/8', { type: 'PING-PONG', p: [50, 40, 50, 80], ret: 70, sync: 1, div: 2 }], ['PING-PONG 1/4 T', { type: 'PING-PONG', p: [50, 45, 55, 90], ret: 70, sync: 1, div: 4 }],
  ['DUB TAPE ECHO', { type: 'TAPE ECHO', p: [50, 70, 40, 40], ret: 75, sync: 1, div: 3 }], ['WOBBLY TAPE', { type: 'TAPE ECHO', p: [50, 45, 35, 80], ret: 70, sync: 1, div: 5 }],
  ['SHIMMER', { type: 'SHIMMER', p: [80, 50, 40, 90], ret: 70, sync: 0 }], ['ENSEMBLE', { type: 'ENSEMBLE', p: [30, 50, 80, 60], ret: 60, sync: 0 }],
  // the big sounds' spaces (3.1): a long hall, a sky of shimmer, the 80s reverse, a big drum room
  ['LONG HALL', { type: 'HALL', p: [100, 40, 40, 100], ret: 80, sync: 0 }], ['SHIMMER SKY', { type: 'SHIMMER', p: [95, 70, 35, 100], ret: 75, sync: 0 }],
  ['REVERSE', { type: 'REVERSE', p: [50, 70, 40, 80], ret: 70, sync: 0 }], ['REVERSE LONG', { type: 'REVERSE', p: [90, 80, 50, 100], ret: 70, sync: 0 }],
  ['BIG DRUM ROOM', { type: 'ROOM', p: [80, 40, 85, 90], ret: 75, sync: 0 }], ['LUSH ENSEMBLE', { type: 'ENSEMBLE', p: [25, 45, 100, 70], ret: 70, sync: 0 }],
  ['ECHO INTO SPACE', { type: 'ECHO', p: [50, 55, 45, 30], ret: 55, sync: 1, div: 3, feed: 45 }],
  ['JET FLANGER', { type: 'FLANGER', p: [20, 70, 60, 40], ret: 60, sync: 0 }], ['SLOW PHASER', { type: 'PHASER', p: [15, 60, 40, 60], ret: 60, sync: 0 }],
  ['BIT CRUSHER', { type: 'CRUSHER', p: [30, 40, 30, 50], ret: 60, sync: 0 }], ['WARM DRIVE', { type: 'DRIVE', p: [40, 50, 30, 70], ret: 60, sync: 0 }],
  // the effects pack's sends (section 37): p as ui/model.js M.PACK (a list's index): SPRING [tanks (0 one .. 2 three), length,
  // drip, boing]; HARMONIZER [interval (0 -12 .. 24 +12), mode (0 shift, 1 harmony, 2 detune), detune, spread]; ROTARY [speed
  // (0 brake, 1 slow, 2 fast), drive, spread, balance]; SPACE [mode (0..3: the four buttons), width, tone]; RESONATOR
  // [mode (0 key, 1 note, 2 chord), note (0 C .. 11 B), feedback, damping]
  ['DUB SPRING TANK', { type: 'SPRING', p: [2, 70, 70, 60], ret: 70, sync: 0 }], ['SURF SPRING TANK', { type: 'SPRING', p: [1, 55, 85, 45], ret: 65, sync: 0 }],
  ['TIGHT SPRING', { type: 'SPRING', p: [0, 30, 50, 20], ret: 60, sync: 0 }],
  ['OCTAVE ABOVE', { type: 'HARMONIZER', p: [24, 0, 0, 0], ret: 50, sync: 0 }], ['FIFTH ABOVE', { type: 'HARMONIZER', p: [19, 0, 0, 30], ret: 50, sync: 0 }],
  ['WIDE DETUNE', { type: 'HARMONIZER', p: [12, 2, 40, 100], ret: 60, sync: 0 }], ['THIRDS IN KEY', { type: 'HARMONIZER', p: [16, 1, 0, 40], ret: 50, sync: 0 }],
  ['ROTARY SLOW', { type: 'ROTARY', p: [1, 20, 60, 50], ret: 70, sync: 0 }], ['ROTARY FAST', { type: 'ROTARY', p: [2, 25, 70, 50], ret: 70, sync: 0 }],
  ['SPACE CHORUS', { type: 'SPACE', p: [1, 100, 60, 50], ret: 60, sync: 0 }], ['SPACE DEEP', { type: 'SPACE', p: [3, 100, 50, 50], ret: 60, sync: 0 }],
  ['KEY RESONATOR', { type: 'RESONATOR', p: [0, 0, 75, 35], ret: 50, sync: 0 }], ['CHORD RESONATOR', { type: 'RESONATOR', p: [2, 0, 85, 30], ret: 50, sync: 0 }],
].map(([name, fx]) => ({ name, fx }));
// insert p, as ui/model.js M.INSERT_TYPES: TRANCE GATE [rate (0 1/16, 1 1/8, 2 1/32), depth, smooth, swing]; CHOPPER [slice (0 1/32, 1 1/16,
// 2 1/8, 3 1/4), chance, reverse, pitch down]; FILTER [cutoff, resonance, sweep, rate (RATE_SYNC: 0 4 BARS .. 7 1/32)] and mode (0 low, 1 band,
// 2 high); DRIVE [drive, tone, bite, level]; CRUSHER [bits, rate, drive, tone]; AUTOPAN [rate (RATE_SYNC), depth, shape, phase];
// COMPRESSOR [threshold, ratio, attack, release]; TRANSIENT [attack, sustain, speed, output]
const bits = s => s.split('').reduce((a, c, i) => a | (c === 'x' ? 1 << i : 0), 0);
// a COMPRESSOR's slot values (0..100) from dB, ratio and ms (the inverse of Insert.h's dyn:: mappings)
const comp = (thrDb, ratio, attackMs, releaseMs) => [Math.round((thrDb + 60) / 0.6), Math.round(100 * Math.log(ratio) / Math.log(20)),
  Math.round(100 * Math.log(attackMs / 0.1) / Math.log(1000)), Math.round(100 * Math.log(releaseMs / 10) / Math.log(100))];
const INSERTS = [
  ['OFF', { type: 'OFF', p: [50, 50, 50, 50], steps: 0xFFFF, mix: 100 }],
  ['GATE 16THS', { type: 'TRANCE GATE', p: [0, 100, 15, 0], steps: bits('xxxxxxxxxxxxxxxx'), mix: 100 }],
  ['GATE OFFBEAT', { type: 'TRANCE GATE', p: [0, 100, 20, 0], steps: bits('..x...x...x...x.'), mix: 100 }],
  ['GATE CLASSIC', { type: 'TRANCE GATE', p: [0, 100, 10, 0], steps: bits('x.xx.xx.x.xx.xx.'), mix: 100 }],
  ['GATE GALLOP', { type: 'TRANCE GATE', p: [0, 100, 10, 0], steps: bits('x.xxx.xxx.xxx.xx'), mix: 100 }],
  ['GATE STUTTER', { type: 'TRANCE GATE', p: [2, 100, 5, 0], steps: bits('xxxx..xx..x.x.x.'), mix: 100 }],
  ['GATE SOFT 8THS', { type: 'TRANCE GATE', p: [1, 70, 60, 20], steps: bits('x.x.x.x.x.x.x.x.'), mix: 100 }],
  ['GATE TRESILLO', { type: 'TRANCE GATE', p: [0, 100, 20, 0], steps: bits('x..x..x.x..x..x.'), mix: 100 }],
  ['CHOP 16THS', { type: 'CHOPPER', p: [1, 40, 20, 10], steps: 0xFFFF, mix: 100 }],
  ['CHOP BREAKS', { type: 'CHOPPER', p: [2, 60, 30, 20], steps: 0xFFFF, mix: 100 }],
  ['CHOP REVERSE', { type: 'CHOPPER', p: [2, 50, 70, 0], steps: 0xFFFF, mix: 100 }],
  ['CHOP TAPE STOP', { type: 'CHOPPER', p: [3, 30, 10, 60], steps: 0xFFFF, mix: 100 }],
  ['FILTER SWEEP', { type: 'FILTER', p: [50, 60, 60, 0], steps: 0xFFFF, mix: 100, mode: 0 }],
  ['FILTER WOBBLE 1/8', { type: 'FILTER', p: [40, 70, 50, 5], steps: 0xFFFF, mix: 100, mode: 0 }],
  ['BAND PASS 1/4', { type: 'FILTER', p: [60, 50, 40, 4], steps: 0xFFFF, mix: 100, mode: 1 }],
  ['HIGH PASS BUILD', { type: 'FILTER', p: [20, 30, 70, 1], steps: 0xFFFF, mix: 100, mode: 2 }],
  ['TAPE DRIVE', { type: 'DRIVE', p: [35, 45, 20, 70], steps: 0xFFFF, mix: 100 }], ['FUZZ', { type: 'DRIVE', p: [90, 60, 80, 60], steps: 0xFFFF, mix: 100 }],
  ['12 BIT', { type: 'CRUSHER', p: [60, 70, 10, 60], steps: 0xFFFF, mix: 100 }], ['8 BIT', { type: 'CRUSHER', p: [30, 40, 30, 50], steps: 0xFFFF, mix: 100 }],
  ['AUTOPAN 1/8', { type: 'AUTOPAN', p: [5, 70, 0, 0], steps: 0xFFFF, mix: 100 }], ['AUTOPAN 1 BAR', { type: 'AUTOPAN', p: [2, 90, 0, 0], steps: 0xFFFF, mix: 100 }],
  // COMPRESSOR [threshold, ratio, attack, release] in their units (src/stellate88/Insert.h dyn::); MIX under 100 is parallel
  ['DRUM SMASH', { type: 'COMPRESSOR', p: comp(-30, 10, 1, 80), steps: 0xFFFF, mix: 60 }],      // New York: crushed, under the dry
  ['GLUE', { type: 'COMPRESSOR', p: comp(-18, 2, 10, 300), steps: 0xFFFF, mix: 100 }],          // a bus's gentle hold
  ['VOCAL LEVEL', { type: 'COMPRESSOR', p: comp(-24, 4, 5, 150), steps: 0xFFFF, mix: 100 }],
  ['BASS CONTROL', { type: 'COMPRESSOR', p: comp(-20, 6, 20, 200), steps: 0xFFFF, mix: 100 }],
  ['PUMP', { type: 'COMPRESSOR', p: comp(-36, 12, 3, 250), steps: 0xFFFF, mix: 100 }],            // breathes with the kick
  // TRANSIENT [attack, sustain, speed, output] (50 none)
  ['PUNCH', { type: 'TRANSIENT', p: [80, 50, 50, 50], steps: 0xFFFF, mix: 100 }],
  ['SUSTAIN', { type: 'TRANSIENT', p: [50, 80, 50, 50], steps: 0xFFFF, mix: 100 }],
  ['TIGHT', { type: 'TRANSIENT', p: [65, 20, 50, 50], steps: 0xFFFF, mix: 100 }],
  ['SOFT ATTACK', { type: 'TRANSIENT', p: [25, 55, 50, 50], steps: 0xFFFF, mix: 100 }],
  // FUZZ [sustain, tone, mids, level] (a two-stage fuzz pedal's); DOUBLER [time, depth, spread, tone] (ADT)
  ['FUZZ WALL', { type: 'FUZZ', p: [85, 45, 35, 60], steps: 0xFFFF, mix: 100 }],
  ['FUZZ SCOOP', { type: 'FUZZ', p: [65, 50, 0, 60], steps: 0xFFFF, mix: 100 }],
  ['FUZZ BLEND', { type: 'FUZZ', p: [75, 60, 50, 60], steps: 0xFFFF, mix: 50 }],
  ['LEAD DRIVE', { type: 'DRIVE', p: [45, 55, 25, 35], steps: 0xFFFF, mix: 100 }],
  ['ADT DOUBLE', { type: 'DOUBLER', p: [35, 45, 85, 60], steps: 0xFFFF, mix: 100 }],
  ['WIDE LEAD', { type: 'DOUBLER', p: [25, 30, 70, 70], steps: 0xFFFF, mix: 80 }],
  ['SLAP DOUBLE', { type: 'DOUBLER', p: [100, 20, 100, 50], steps: 0xFFFF, mix: 100 }],
  // the effects pack (section 37): p as ui/model.js M.PACK, a list's index where it has one
  ...[
    // HARMONIZER [interval (0 -12 .. 12 unison .. 24 +12), mode (0 shift, 1 harmony, 2 detune), detune, spread]
    ['OCTAVE UP', 'HARMONIZER', [24, 0, 0, 0], 40], ['OCTAVE DOWN', 'HARMONIZER', [0, 0, 0, 0], 40], ['MICRO SHIFT', 'HARMONIZER', [12, 2, 30, 100], 50],
    ['THIRD ABOVE', 'HARMONIZER', [16, 1, 0, 40], 45], ['FIFTH STACK', 'HARMONIZER', [19, 0, 0, 20], 40],
    // VOCODER [release, sibilance, unvoiced, formant (50 none)]: its KEY is the track that speaks
    ['ROBOT VOICE', 'VOCODER', [25, 40, 50, 50], 100], ['STRING VOCODER', 'VOCODER', [45, 30, 30, 50], 100], ['DRUM VOCODER', 'VOCODER', [15, 10, 0, 50], 100],
    // SPRING [tanks, length, drip, boing]
    ['DUB SPRING', 'SPRING', [2, 70, 70, 60], 45], ['SURF SPRING', 'SPRING', [1, 55, 85, 45], 40], ['SHORT SPRING', 'SPRING', [0, 25, 50, 15], 30],
    // ROTARY [speed (0 brake, 1 slow, 2 fast), drive, spread, balance]
    ['ROTARY SLOW', 'ROTARY', [1, 20, 60, 50], 100], ['ROTARY FAST', 'ROTARY', [2, 25, 60, 50], 100], ['GOSPEL ROTARY', 'ROTARY', [2, 55, 75, 55], 100],
    // WAH [mode (0 pedal, 1 env up, 2 env down), position, range, Q]
    ['AUTO WAH', 'WAH', [1, 15, 70, 55], 100], ['FUNK QUACK', 'WAH', [1, 10, 85, 75], 100], ['ENV WAH DOWN', 'WAH', [2, 85, 70, 60], 100], ['CRY PEDAL', 'WAH', [0, 50, 0, 60], 100],
    // TREMOLO [mode (0 tremolo, 1 harmonic, 2 vibrato), rate (free: 0.5 .. 12 Hz), depth, sync (0 free, 1 4 BARS .. 6 1/8 .. 8 1/32)]
    ['SURF TREMOLO', 'TREMOLO', [0, 78, 60, 0], 100], ['HARMONIC TREM', 'TREMOLO', [1, 50, 70, 0], 100], ['VIBRATO', 'TREMOLO', [2, 60, 40, 0], 100], ['TREM 1/8', 'TREMOLO', [0, 50, 70, 6], 100],
    // EXCITER [freq (1 .. 10 kHz), drive, amount, colour (odd .. even)]
    ['AIR', 'EXCITER', [60, 40, 40, 30], 100], ['PRESENCE', 'EXCITER', [35, 50, 45, 50], 100], ['BRIGHT VOCAL', 'EXCITER', [50, 40, 35, 20], 100],
    // FORMANT [vowel (EE EH AH AW OO), resonance, size, move]
    ['VOWEL AH', 'FORMANT', [50, 55, 50, 0], 100], ['VOWEL EE', 'FORMANT', [0, 55, 50, 0], 100], ['TALKING BASS', 'FORMANT', [40, 70, 35, 60], 100],
    // DE-ESSER [freq (4 .. 10 kHz), threshold (-50 .. 0 dB), range (0 .. 24 dB), listen]
    ['DE-ESS', 'DE-ESSER', [40, 45, 50, 0], 100], ['DE-ESS HARD', 'DE-ESSER', [35, 35, 75, 0], 100], ['DE-ESS BRIGHT', 'DE-ESSER', [70, 45, 40, 0], 100],
    // RING MOD [mode (0 fixed, 1 note, 2 key), freq (fixed: 30 Hz .. 3 kHz; note and key: -24 .. +24 semitones), drift, shape]
    ['RING BELL', 'RING MOD', [0, 55, 0, 0], 100], ['RING ON NOTE', 'RING MOD', [1, 64, 0, 0], 60], ['RING ROBOT', 'RING MOD', [0, 25, 0, 30], 100],
    // SPACE [mode (the four buttons), width, tone]
    ['SPACE 2', 'SPACE', [1, 100, 60, 50], 100], ['SPACE 4', 'SPACE', [3, 100, 60, 50], 100], ['SPACE SUBTLE', 'SPACE', [0, 70, 60, 50], 100],
    // TAPE [drive, wow, hiss, stop (0 play, 1 stop: automate it)]
    ['TAPE WARMTH', 'TAPE', [45, 15, 0, 0], 100], ['WORN CASSETTE', 'TAPE', [60, 70, 40, 0], 100], ['TAPE STOP', 'TAPE', [30, 10, 0, 0], 100],
    // RESONATOR [mode (0 key, 1 note, 2 chord), note (C .. B), feedback, damping]
    ['KEY RESONANCE', 'RESONATOR', [0, 0, 70, 40], 35], ['CHORD STRINGS', 'RESONATOR', [2, 0, 85, 30], 40], ['METAL COMB', 'RESONATOR', [1, 0, 92, 10], 50],
    // LO-FI [mode (0 phone, 1 radio, 2 megaphone), drive, noise, tone]
    ['TELEPHONE', 'LO-FI', [0, 30, 10, 50], 100], ['AM RADIO', 'LO-FI', [1, 20, 30, 50], 100], ['MEGAPHONE', 'LO-FI', [2, 60, 5, 50], 100],
    // VINYL [speed (0 33, 1 45, 2 78), wear, warp, stop (0 play, 1 stop: automate it)]
    ['DUSTY LP', 'VINYL', [0, 45, 15, 0], 100], ['WARPED 45', 'VINYL', [1, 30, 80, 0], 100], ['OLD 78', 'VINYL', [2, 60, 25, 0], 100],
    ['THRIFT STORE', 'VINYL', [0, 85, 40, 0], 100], ['POWER OFF', 'VINYL', [0, 10, 0, 0], 100],
    // the sends' programs as inserts: the send's parameters (an echo's TIME its synced division: 0 1/16 .. 5 1/4 .. 8 1 BAR), a MIX
    ['HALL INSERT', 'HALL', [60, 20, 50, 80], 30], ['PLATE ON THE VOICE', 'PLATE', [45, 30, 20, 70], 25], ['ROOM INSERT', 'ROOM', [35, 50, 70, 60], 30],
    ['GATED SNARE', 'GATED', [40, 60, 40, 80], 35], ['SHIMMER INSERT', 'SHIMMER', [80, 50, 40, 90], 30], ['REVERSE SWELL', 'REVERSE', [50, 70, 40, 80], 40],
    ['SLAP ECHO', 'ECHO', [0, 20, 70, 0], 30], ['PING-PONG INSERT', 'PING-PONG', [2, 40, 50, 80], 30], ['DUB ECHO INSERT', 'TAPE ECHO', [3, 60, 40, 40], 35],
    ['CHORUS INSERT', 'ENSEMBLE', [30, 50, 80, 60], 50], ['FLANGE INSERT', 'FLANGER', [20, 70, 60, 40], 100], ['PHASE INSERT', 'PHASER', [15, 60, 40, 60], 100],
  ].map(([name, type, p, mix]) => [name, { type, p, steps: 0xFFFF, mix }]),
].map(([name, insert]) => ({ name, insert }));
// the doomed workstation's (spec 37.1): the effects that were obviously bad in retrospect, each with its note from the
// VSE-88 disk's sleeve (1989), in the preset's tooltip
const ECHO_DIV = { '1/16': 0, '1/8 T': 1, '1/8': 2, '1/8 DOT': 3, '1/4 T': 4, '1/4': 5, '1/4 DOT': 6, '1/2': 7, '1 BAR': 8 };
for (const [name, type, p, mix, about] of [
  // PING-PONG II [ball (0 bounce, 1 click, 2 table tennis), time (a division), decay, spread]
  ['DROPPED BALL', 'PING-PONG II', [0, ECHO_DIV['1/4'], 60, 80], 50, 'Every echo sooner than the last, like a real ball. It stops, eventually'],
  ['CLICKY PONG', 'PING-PONG II', [1, ECHO_DIV['1/8 DOT'], 70, 80], 50, 'Each repeat crisper than the one before. By the eighth it is all crisp'],
  ['TABLE TENNIS', 'PING-PONG II', [2, ECHO_DIV['1/8'], 75, 90], 50, 'Realistic play: now and then the ball goes into the net. We call this a feature'],
  // MAIL ECHO [time, feedback, lost, tone]
  ['LOST IN THE MAIL', 'MAIL ECHO', [ECHO_DIV['1/8'], 60, 80, 60], 50, 'Your echoes, delivered. Not necessarily in the order sent'],
  ['SECOND CLASS', 'MAIL ECHO', [ECHO_DIV['1/4'], 70, 40, 40], 40, 'Slower delivery, fewer surprises. Allow six to eight repeats'],
  // WIDER [width, time (1..30 ms), mono (0 off, 1 on), tone]
  ['WIDER THAN THE ROOM', 'WIDER', [85, 40, 0, 30], 100, 'Wider than the room you play it in. Do not play it on a mono cable feed'],
  ['CABLE FEED', 'WIDER', [85, 40, 1, 30], 100, 'The same, as the cable station hears it. Where did it go'],
  // SPONSOR DUCK [every (1, 2, 4, 8 bars), depth, length (1/4, 1/2, 1 bar), fade]
  ['A WORD FROM OUR SPONSOR', 'SPONSOR DUCK', [2, 60, 1, 30], 100, 'Room for the announcement every four bars. The announcement is sold separately'],
  ['STATION BREAK', 'SPONSOR DUCK', [3, 80, 2, 50], 100, 'A whole bar of waiting, every eight. Stay tuned'],
  // LAUGH TRACK [on (every bar, 4 bars, drops), crowd, chance, level]
  ['STUDIO AUDIENCE', 'LAUGH TRACK', [1, 60, 70, 50], 100, 'A live audience, recorded live, every four bars. They love it'],
  ['LAUGH AT THE DROP', 'LAUGH TRACK', [2, 80, 100, 60], 100, 'The crowd laughs when the beat comes back in. Nobody knows why'],
  // VHS [tracking, ticks, dropouts, tone]
  ['RENTAL COPY', 'VHS', [40, 30, 20, 40], 100, 'Be kind, rewind'],
  ['THIRD GENERATION', 'VHS', [80, 50, 60, 20], 100, 'A copy of a copy of the demo tape. Adjust your tracking'],
  // AUTO-TALENT [key (C..B), scale (major, minor, pentatonic), retune, amount]
  ['AUTO-TALENT', 'AUTO-TALENT', [0, 0, 5, 100], 100, 'Every singer in tune with the station. The station is in C'],
  ['KARAOKE CORRECT', 'AUTO-TALENT', [0, 2, 30, 100], 100, 'Five notes are enough for anyone'],
  // SHOEBOX [size, swell, rise, damping]
  ['CATHEDRAL IN A SHOEBOX', 'SHOEBOX', [60, 30, 60, 40], 60, 'A cathedral, in a box, under the desk. The tail is bigger than the note'],
  ['MALL ATRIUM', 'SHOEBOX', [90, 60, 40, 60], 50, 'The sound of the food court at closing time'],
]) INSERTS.push({ name, insert: { type, p, steps: 0xFFFF, mix }, about });
// mangle p as ui/model.js M.MANGLES defines them: a param with a list stores the index into it
const mg = (type, p) => ({ type, on: 1, p });
const ARPM = { UP: 0, DOWN: 1, 'UP-DOWN': 2, RANDOM: 3, ORDER: 4, CHORD: 5 }, STYLE = { BLOCK: 0, STAB: 1, OFFBEAT: 2, STRUM: 3, PAD: 4, ARP: 5 };
const LANEMAP = { K: 0, S: 1, C: 2, H: 3, O: 4, T: 5, R: 6, B: 7 };   // the band kits' pads, in lane order
const MANGLES = [
  ['ACID BOX', 'MONO', [mg('ACID', { seed: 303, steps: 16, density: 70, slide: 30, accent: 35, range: 1, lock: 1, note: 36 }), mg('SLIDE', { slide: 25, accent: 30 })]],
  ['ACID WANDER', 'MONO', [mg('ACID', { seed: 198, steps: 32, density: 60, slide: 40, accent: 25, range: 2, lock: 0, note: 36 }), mg('SCALE', { how: 0 })]],
  ['EUCLID TRIBE', 'DRUMS', [mg('EUCLID', { steps: 16, hits: 5, rot: 0, note: 0, vel: 110, accent: 0, len: 1 }), mg('EUCLID', { steps: 12, hits: 7, rot: 2, note: 3, vel: 80, accent: 3, len: 1 }),
    mg('EUCLID', { steps: 7, hits: 3, rot: 0, note: 5, vel: 90, accent: 0, len: 1 }), mg('EUCLID', { steps: 9, hits: 4, rot: 1, note: 6, vel: 85, accent: 2, len: 1 }), mg('HUMANIZE', { time: 6, vel: 10 })]],
  ['EUCLID 3 IN 8', 'DRUMS', [mg('EUCLID', { steps: 8, hits: 3, rot: 0, note: 0, vel: 110, accent: 0, len: 1 })]],
  ['EUCLID BELL 5 IN 12', 'DRUMS', [mg('EUCLID', { steps: 12, hits: 5, rot: 0, note: 7, vel: 95, accent: 0, len: 1 })]],
  ['POP PROGRESSION I V vi IV', 'POLY', [mg('PROGRESSION', { text: 'I V vi IV', bars: 1, style: STYLE.PAD, low: 52, spread: 1, vel: 85 })]],
  ['MINOR LOOP i VI III VII', 'POLY', [mg('PROGRESSION', { text: 'i VI III VII', bars: 1, style: STYLE.STAB, low: 55, spread: 0, vel: 90 })]],
  ['SONG CHORDS OFFBEAT', 'POLY', [mg('PROGRESSION', { text: 'SONG', bars: 1, style: STYLE.OFFBEAT, low: 55, spread: 0, vel: 85 })]],
  ['SONG CHORDS STRUM', 'POLY', [mg('PROGRESSION', { text: 'SONG', bars: 1, style: STYLE.STRUM, low: 48, spread: 1, vel: 90 }), mg('STRUM', { time: 12, dir: 2 })]],
  ['ROOTS ON THE CHORDS', 'MONO', [mg('PROGRESSION', { text: 'SONG', bars: 1, style: STYLE.BLOCK, low: 36, spread: 0, vel: 100 })]],
  ['ARP 16THS', 'POLY', [mg('ARP', { mode: ARPM.UP, rate: 1, oct: 2, gate: 60, latch: 0 })]],
  ['ARP UP-DOWN 8THS', 'POLY', [mg('ARP', { mode: ARPM['UP-DOWN'], rate: 0, oct: 2, gate: 80, latch: 0 })]],
  ['ARP RANDOM TRIPLETS', 'POLY', [mg('ARP', { mode: ARPM.RANDOM, rate: 4, oct: 3, gate: 50, latch: 1 }), mg('ECHO', { time: 2, repeats: 2, decay: 50, pitch: 12 })]],
  ['FOLLOW THE CHORDS', 'POLY', [mg('FOLLOW', { how: 0 }), mg('SCALE', { how: 0 })]],
  ['THIRDS ABOVE', 'POLY', [mg('HARMONY', { interval: 5, chance: 100 })]],
  ['SEVENTH CHORDS', 'POLY', [mg('CHORD', { kind: 1, inversion: 0, spread: 0 })]],
  ['OCTAVE JUMPS', 'MONO', [mg('OCTAVE', { chance: 25, range: 1 })]],
  ['HUMAN HANDS', 'ALL', [mg('HUMANIZE', { time: 8, vel: 12 }), mg('VELOCITY', { curve: 0, every: 4, amount: 15, random: 10 })]],
  ['THINNED', 'ALL', [mg('THIN', { chance: 30, keep: 1 })]],
  ['SNARE ROLLS', 'DRUMS', [mg('ROLL', { chance: 15, count: 3, decay: 30 })]],
  ['DUB ECHO', 'ALL', [mg('ECHO', { time: 3, repeats: 3, decay: 55, pitch: 0 })]],
  ['THEME RIVER', 'MONO', [mg('THEME', { text: '1--3-5--4-3-1---', note: 50, follow: 0, vel: 100, len: 90 })]],
  ['THEME FOUR ON THE FLOOR', 'DRUMS', [mg('THEME', { text: 'Kx...x...x...x...Hx.x.x.x.x.x.x.x.', note: 60, follow: 2, vel: 100, len: 90 })]],
  ['GROOVE HOUSE', 'DRUMS', [mg('GROOVE', Object.assign({ text: 'HOUSE' }, LANEMAP))]], ['GROOVE BOSSA', 'DRUMS', [mg('GROOVE', Object.assign({ text: 'BOSSA' }, LANEMAP))]],
  ['GROOVE TECHNO', 'DRUMS', [mg('GROOVE', Object.assign({ text: 'TECHNO' }, LANEMAP))]],
  ['DEVELOP EVERY 4', 'ALL', [mg('DEVELOP', { word: 1, every: 4, on: 4 })]], ['DEVELOP SLOW', 'ALL', [mg('DEVELOP', { word: 2, every: 8, on: 5 })]],
].map(([name, tracks, mangles]) => ({ name, tracks, mangles }));
// grooves: drums on the band lanes (pad K0 S1 C2 H3 O4 T5 R6 B7), the bass in C (36 = C2)
const lanesTo = (lanes, len) => { const notes = []; Object.entries(lanes).forEach(([k, s]) => s.split('').forEach((c, i) => { if (c !== '.' && i < len) notes.push({ s: i, n: 'KSCHOTRB'.indexOf(k), l: 1, v: c === 'X' ? 120 : k === 'H' ? 80 : 100, p: 100, c: 0, r: 1, o: 0, ...(c === 'X' ? { a: 1 } : {}) }); })); return notes.sort((a, b) => a.s - b.s || a.n - b.n); };
const bassTo = (spec, len) => spec.map(([s, n, l, g, a]) => ({ s, n: 36 + n, l: l || 1, v: a ? 120 : 100, p: 100, c: 0, r: 1, o: 0, ...(g ? { g: 1 } : {}), ...(a ? { a: 1 } : {}) })).filter(x => x.s < len);
const GROOVES = [
  ['DEEP BOOM-BAP', 'HIP HOP', 90, 58, { K: 'x.........x.x...', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.', O: '..............x.' }, [[0, 0, 3], [10, 0, 2], [12, 3, 2], [14, -2, 2]]],
  ['CLUB FOUR ON THE FLOOR', 'HOUSE', 124, 50, { K: 'x...x...x...x...', C: '....x.......x...', H: 'xxxxxxxxxxxxxxxx', O: '..x...x...x...x.' }, [[2, 0, 1], [6, 0, 1], [10, 0, 1], [14, 12, 1]]],
  ['HOUSE PIANO GROOVE', 'HOUSE', 122, 54, { K: 'x...x...x...x...', C: '....x.......x...', O: '..x...x...x...x.', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 2], [3, 0, 1], [6, 7, 1], [8, 0, 2], [11, 10, 1], [14, 12, 1]]],
  ['TECHNO DRIVE', 'TECHNO', 132, 50, { K: 'x...x...x...x...', H: '..x...x...x...x.', R: '...x..x....x..x.', C: '....x.......x...' }, [[0, 0, 1], [2, 0, 1], [4, 0, 1], [6, 12, 1], [8, 0, 1], [10, 0, 1], [12, 0, 1], [14, 3, 1]]],
  ['ACID BOX LINE', 'ACID', 128, 50, { K: 'x...x...x...x...', H: '..x...x...x...x.', C: '....x.......x...' }, [[0, 0, 1, 0, 1], [2, 12, 1], [3, 0, 1, 1], [4, 3, 1, 0, 1], [6, 0, 2], [8, 7, 1, 0, 1], [9, 10, 1, 1], [10, 12, 1], [12, 0, 1, 0, 1], [14, 15, 2, 1]]],
  ['BREAKBEAT', 'BREAKS', 130, 52, { K: 'x.x.......x.....', S: '....x..x.x..x..x', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 3], [6, 0, 1], [10, 7, 2], [12, 5, 2]]],
  ['JUNGLE AMEN', 'JUNGLE', 170, 50, { K: 'x.x.......xx....', S: '....x..x.x..x..x', H: 'x.x.x.x.x.x.x.x.', O: '..............x.' }, [[0, 0, 8], [8, -2, 4], [12, -5, 4]]],
  ['ELECTRO', 'ELECTRO', 118, 50, { K: 'x.....x...x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.', T: '..........x..x..' }, [[0, 0, 1], [3, 0, 1], [6, 0, 1], [8, 7, 1], [10, 0, 1], [13, 10, 1]]],
  ['DEMBOW', 'REGGAETON', 95, 50, { K: 'x...x...x...x...', S: '...x..x....x..x.', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 3], [6, 0, 2], [8, 0, 3], [14, -2, 2]]],
  ['AFROBEAT', 'AFROBEAT', 110, 54, { K: 'x.....x...x.....', S: '....x.......x...', H: 'x.xxx.xxx.xxx.xx', O: '..x.......x.....', B: 'x..x..x...x.x...' }, [[0, 0, 2], [3, 0, 1], [6, 10, 1], [8, 7, 2], [11, 10, 1], [14, 12, 1]]],
  ['ONE DROP', 'REGGAE', 76, 56, { K: '........x.......', R: '........x.......', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 3], [4, 0, 2], [8, 7, 3], [12, 5, 2]]],
  ['BOSSA NOVA', 'BOSSA', 128, 50, { K: 'x..x x..x x..x x..x'.replace(/ /g, ''), R: 'x..x..x...x..x..', H: 'xxxxxxxxxxxxxxxx' }, [[0, 0, 3], [3, 7, 1], [4, 7, 3], [7, 0, 1], [8, 0, 3], [11, 7, 1], [12, 7, 3], [15, 0, 1]]],
  ['TRAP', 'TRAP', 140, 50, { K: 'x.........x..x..', S: '........x.......', H: 'x.x.x.x.x.xxx.xx' }, [[0, 0, 8], [10, 0, 3], [13, -2, 3]]],
  ['DISCO', 'DISCO', 118, 50, { K: 'x...x...x...x...', S: '....x.......x...', O: '..x...x...x...x.', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 1], [2, 12, 1], [4, 0, 1], [6, 12, 1], [8, 5, 1], [10, 17, 1], [12, 7, 1], [14, 19, 1]]],
  ['FUNK', 'FUNK', 104, 56, { K: 'x.x.......x..x..', S: '....x..x.x..x...', H: 'xxxxxxxxxxxxxxxx', O: '...........x....' }, [[0, 0, 1], [3, 0, 1], [6, 12, 1], [7, 10, 1], [10, 7, 1], [13, 0, 1], [14, 3, 1]]],
  ['ROCK', 'ROCK', 120, 50, { K: 'x.....x.x.......', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 2], [2, 0, 2], [4, 0, 2], [6, 0, 2], [8, 5, 2], [10, 5, 2], [12, 7, 2], [14, 7, 2]]],
  ['SHUFFLE BLUES', 'BLUES', 96, 66, { K: 'x.......x.......', S: '....x.......x...', H: 'x..xx..xx..xx..x'.replace(/./g, (c, i) => i % 4 === 0 || i % 4 === 3 ? 'x' : '.') }, [[0, 0, 3], [3, 4, 1], [4, 7, 3], [7, 9, 1], [8, 10, 3], [11, 9, 1], [12, 7, 3], [15, 4, 1]]],
  ['DUB STEPPERS', 'DUB', 140, 50, { K: 'x...x...x...x...', R: '....x.......x...', H: '..x...x...x...x.' }, [[0, 0, 4], [6, 0, 2], [8, -2, 4], [14, -5, 2]]],
  ['DRUM AND BASS', 'DRUM+BASS', 174, 50, { K: 'x.........x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, [[0, 0, 6], [10, 0, 4], [14, 3, 2]]],
  ['NEW WAVE', 'SYNTHPOP', 126, 50, { K: 'x...x...x...x...', S: '....x.......x...', H: 'xxxxxxxxxxxxxxxx' }, [[0, 0, 1], [2, 0, 1], [4, 0, 1], [6, 0, 1], [8, 0, 1], [10, 0, 1], [12, 12, 1], [14, 0, 1]]],
].map(([name, feel, bpm, swing, lanes, bass]) => ({ name, feel, bpm, swing, drums: { name, len: 16, notes: lanesTo(lanes, 16) }, bass: { name, len: 16, notes: bassTo(bass, 16) } }));

// ======================================================================= write
fs.mkdirSync(OUT, { recursive: true });
// a route's amount is -100..100 (the screen refuses a preset past it: CUBE TRUMPET's KEY route was 109)
for (const p of PATCHES) for (const m of p.patch.mod || []) if (Math.abs(m.amt) > 100) throw new Error(p.name + ': a route amount of ' + m.amt);
// every route names its destination (no old numbers)
const numDst = (/** @type {any} */ x) => x && typeof x === 'object' && (Array.isArray(x) ? x.some(numDst) : (typeof x.dst === 'number' && 'amt' in x) || Object.values(x).some(numDst));
const w = (f, d) => { if (numDst(d)) throw new Error(f + ': a route with a numeric dst'); fs.writeFileSync(path.join(OUT, f), JSON.stringify(d, null, 0).replace(/\},\{"name"/g, '},\n{"name"')); console.log(f.padEnd(14), d.length); };
// ---- MXA-88: each preset's loudness trim (tools/levels.json, from build/s88level presets --write)
const ML = require('./mix_levels.js'); ML.applyPresetLevels('patches', PATCHES); ML.applyPresetLevels('kits', KITS);
w('patches.json', PATCHES); w('kits.json', KITS); w('fx.json', FX); w('inserts.json', INSERTS); w('mangles.json', MANGLES); w('grooves.json', GROOVES);
const byCat = {}; PATCHES.forEach(p => byCat[p.cat] = (byCat[p.cat] || 0) + 1); console.log(JSON.stringify(byCat));
