// STELLATE 88 factory programming: the second pass over the factory patches (docs/STELLATE88.md section 36).
// tools/make_presets.js builds each voice (its operators, algorithm, filter and envelopes); this pass programs how it
// plays, the way a factory sound designer of 1988 finished a ROM card: what velocity does to its brightness and level,
// its filter (or brightness) envelope, the mod wheel, keytracking, the accent on a mono bass, the LFOs with a purpose,
// the stereo spread, the release. One line a patch, by name; a patch not named here is left as it was built.
//   require('./patch_depth.js')(PATCHES)   (make_presets.js, before the levels)
//
// The units (src/stellate88/Synth.cpp):
//   a CUTOFF route moves the cutoff 127 at amount 100 times its source; VELOCITY is 0..1, and the leveller and the band
//   play at 100 (0.79): `vc(n)` takes n off the cutoff and routes VELOCITY to it at n, so a note at 100 sounds where it
//   did, a hard one opens past it and a soft one closes (n 15 is about an octave between velocity 30 and 127).
//   an operator's `vel` is how far its level follows velocity (0 none, 100 all of it); on a modulator it is the DX7's
//   key velocity sensitivity: harder is brighter. `mv` sets it and lifts the level so a note at 100 is as bright as before.
//   the mod wheel reads 0 at rest, so a wheel route changes nothing a song plays.
// The wheel's vibrato. A route's amount is fixed; an LFO's depth is a destination (LFO n AMOUNT, 100 unless moved).
// `vib` routes an LFO to PITCH at the depth the wheel reaches and holds it down to the resting depth with a held LFO:
// LFO 3 or 4 as a unipolar SQUARE at the slowest free rate (0.02 Hz: 1 for the first 25 s of a note, from each
// note's start), routed to LFO n AMOUNT at -(100 - rest); the wheel to the same at +(100 - rest). At rest the vibrato
// is what it was (none, or the patch's own late vibrato); the wheel takes it to the full depth.
'use strict';

const SRC = { MENV: 1, LFO1: 2, LFO2: 3, GLFO: 4, VEL: 5, KEY: 6, WHEEL: 7, RAND: 8, AMP: 9, LANE: 10, SINGER: 11, LFO3: 12, LFO4: 13 };
const LFO_SRC = [2, 3, 12, 13];
const LEGACY = { 1: 'PITCH', 2: 'CUTOFF', 5: 'TABLE X', 6: 'FM AMOUNT', 11: 'VOICE PAN', 12: 'VOICE VOLUME', 18: 'PULSE WIDTH', 19: 'VOWEL' };
const OUT = [[3], [3], [1, 3], [2, 3], [1, 2, 3], [1, 2, 3], [3], [1, 3], [3], [3], [2, 3], [0, 1, 2, 3]]; // M.ALGOS[].out
const HZ = hz => Math.round(127 / 12 * Math.log2(hz / 0.02));
const CENTS = c => Math.round(c / 24 * 100) / 100;
const NOMINAL = 100 / 127; // the velocity the leveller and the band's notes sit at
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lfoDef = k => ({ shape: k === 1 ? 7 : 0, rate: k === 1 ? 30 : 50, sync: 0, delay: 0, retrig: 1, uni: 0 });

// ------------------------------------------------------------------ the steps (each returns (p, e) => void)
const active = p => p.ops.map((o, i) => o.type !== 'OFF' ? i : -1).filter(i => i >= 0);
const carriers = p => OUT[p.algo].filter(i => p.ops[i].type !== 'OFF');
const mods = p => active(p).filter(i => !OUT[p.algo].includes(i));
const lfoUsed = (p, k) => p.mod.some(r => r.src === LFO_SRC[k] && r.dst && r.amt);
function add(p, src, dst, amt) {
  const i = p.mod.findIndex(r => !r.src || !r.dst || !r.amt);
  const r = { src: SRC[src], dst, amt };
  if (i >= 0) p.mod[i] = r; else p.mod.push(r);
  if (p.mod.filter(r => r.src && r.dst && r.amt).length > 12) throw new Error(p.name + ': more than 12 routes (leave the band four)');
}
const opsOf = (p, which) => which == null ? carriers(p) : which === 'all' ? active(p) : which === 'mods' ? mods(p) : which;
// velocity to the cutoff (the filter switched in, open, if the patch had none: a note at 100 at `top`)
const vc = (n, top) => p => {
  if (!p.filter) { p.filter = 1; p.res = 10; p.cut = top || 122; }
  p.cut = clamp(Math.round(p.cut - n), 0, 127);
  add(p, 'VEL', 'CUTOFF', n);
};
// velocity to the wavetable position (the table operators' own positions moved down to match)
const vt = n => p => { p.ops.forEach(o => { if (o.type === 'TABLE' || o.type === 'PD') o.pos = clamp(Math.round(o.pos - n), 0, 127); }); add(p, 'VEL', 'TABLE X', n); };
// velocity to the FM amount (the modulators lowered so a note at 100 is as bright as it was)
const vfm = n => p => { const f = 1 + 2 * NOMINAL * n / 100; mods(p).forEach(i => { p.ops[i].level = clamp(Math.round(p.ops[i].level / f), 0, 100); }); add(p, 'VEL', 'FM AMOUNT', n); };
const VELK = v => 1 - v / 100 * (1 - NOMINAL);
// operators' velocity: the carriers' (loudness) by default; `mv`: the modulators' (brightness), level-matched at 100
const ov = (v, which) => p => opsOf(p, which).forEach(i => { p.ops[i].vel = v; });
const mv = (v, which) => p => opsOf(p, which || 'mods').forEach(i => { const o = p.ops[i]; o.level = clamp(Math.round(o.level * VELK(o.vel) / VELK(v)), 0, 100); o.vel = v; });
// the filter envelope: depth, the mod envelope, and the cutoff taken down by `drop` so the sustain sits where it did
const fe = (amt, a, d, s, r, drop) => p => { p.fenv = amt; p.menv = { a, d, s, r }; p.cut = clamp(Math.round(p.cut - (drop == null ? amt * (0.15 + s / 200) : drop)), 0, 127); };
const kt = v => p => { p.keytrack = v; };
const acc = v => p => { p.accent = v; };
const pan = (mode, width) => p => { p.panMode = mode; if (width != null) p.width = width; };
const rel = (ms, which) => p => opsOf(p, which || 'all').forEach(i => { p.ops[i].env.r = ms; });
const route = (src, dst, amt) => p => add(p, src, dst, amt);
const wh = (dst, amt) => route('WHEEL', dst, amt);
const lfo = (k, shape, hz, o) => p => { while (p.lfo.length < 4) p.lfo.push(lfoDef(p.lfo.length)); p.lfo[k] = Object.assign(lfoDef(k), { shape, rate: HZ(hz) }, o || {}); };
// hold LFO k down to rest% of its depth; the wheel brings it to 100%
function gate(p, k, rest) {
  if (rest >= 100) return;
  while (p.lfo.length < 4) p.lfo.push(lfoDef(p.lfo.length));
  const h = [2, 3].find(j => j !== k && !lfoUsed(p, j));
  if (h == null) throw new Error(p.name + ': no LFO left to hold the wheel');
  p.lfo[h] = { shape: 4, rate: 0, sync: 0, delay: 0, retrig: 1, uni: 1 };
  add(p, h === 2 ? 'LFO3' : 'LFO4', 'LFO ' + (k + 1) + ' AMOUNT', -(100 - rest));
  add(p, 'WHEEL', 'LFO ' + (k + 1) + ' AMOUNT', 100 - rest);
}
// the wheel's vibrato: `full` cents each way at the top of the wheel (30 at most: section 12, "a vibrato of at most
// 30 cents each way", tests/s88tune.cpp), `rest` at rest (the patch's own late vibrato
// when it has one); o: { hz, delay, k } for a new LFO (5.5 Hz, 300 ms, the first free of LFO 1..3)
const vib = (full, rest, o) => p => {
  if (full > 30) throw new Error(p.name + ": a vibrato of at most 30 cents each way");
  o = o || {};
  const r = p.mod.find(r => LFO_SRC.includes(r.src) && (r.dst === 1 || r.dst === 'PITCH') && r.amt);
  let k;
  if (r) { k = LFO_SRC.indexOf(r.src); rest = Math.round(r.amt * 24); r.amt = CENTS(full); }
  else {
    k = o.k != null ? o.k : [0, 1, 2].find(j => !lfoUsed(p, j));
    lfo(k, 0, o.hz || 5.5, { delay: o.delay == null ? 300 : o.delay })(p);
    add(p, LFO_SRC[k] === 2 ? 'LFO1' : LFO_SRC[k] === 3 ? 'LFO2' : 'LFO3', 'PITCH', CENTS(full));
    rest = rest || 0;
  }
  gate(p, k, Math.round(rest / full * 100));
};
// a wind's own late vibrato, as the band gave one to a wind without it (ui/stellate.js produceTrack: LFO 3, 12 cents,
// 400 ms late), so the band's songs play as they did; the wheel deepens it
const windVib = full => vib(full, 12, { k: 2, hz: 0.02 * Math.pow(2, 85 / 127 * 12), delay: 400 });
// an LFO through a destination, held to rest% and opened by the wheel (a tremolo, a vibraphone's motor, an EP's pan)
const wlfo = (k, dst, amt, rest) => p => { const r = p.mod.find(r => r.src === LFO_SRC[k] && (r.dst === dst || LEGACY[r.dst] === dst) && r.amt); if (r) r.amt = amt; else add(p, ['LFO1', 'LFO2', 'LFO3', 'LFO4'][k], dst, amt); gate(p, k, rest); };
// a rotary speaker on LFO k: slow (chorale) at rest, the wheel to fast (tremolo); a little pitch, the pan and the level
const rotor = k => p => {
  lfo(k, 0, 0.8)(p);
  const s = ['LFO1', 'LFO2', 'LFO3'][k];
  add(p, s, 'VOICE PAN', 35); add(p, s, 'VOICE VOLUME', 8);
  add(p, 'WHEEL', 'LFO ' + (k + 1) + ' RATE', Math.round((HZ(6.5) - HZ(0.8)) / 64 * 100));
};
// the explicit marker for a patch flat on purpose: vel | wheel | env, and why (tools/check_content.js reads it)
const flat = (what, why) => (p, e) => { e.flat = Object.assign(e.flat || {}, { [what]: why }); };
// the filter switched in, open, for a wheel or an envelope on a patch that had none
const open = top => p => { if (!p.filter) { p.filter = 1; p.res = 10; p.cut = top || 122; } };

// ------------------------------------------------------------------ the library, category by category
const S = {};
const D = (name, ...steps) => { S[name] = steps; };

// INIT is the empty page: a saw, nothing programmed
D('INIT', flat('vel', 'the empty patch to start from'), flat('wheel', 'the empty patch to start from'));

// ---- BASS: velocity opens the filter and the attack; accent on the mono synth basses; the wheel opens the filter
D('303 ACID', acc(85), wh('CUTOFF', 25), wh('RESONANCE', 15));
D('303 SQUELCH', wh('CUTOFF', 25), wh('RESONANCE', 10));
D('303 RUBBER', acc(80), wh('CUTOFF', 25));
D('303 DEEP', acc(70), wh('CUTOFF', 30));
D('303 SCREAM', acc(85), wh('CUTOFF', 20), wh('DRIVE', 30));
D('808 SUB', ov(40), route('VEL', 'DRIVE', 15), p => { p.drive = 16; }, acc(70), kt(0), wh('DRIVE', 45));
D('SUB BASS', ov(40), vc(10), fe(14, 0, 250, 0, 150, 4), kt(20), acc(60), wh('CUTOFF', 30));
D('FAT BASS', ov(40), vc(15), acc(70), kt(25), wh('CUTOFF', 30));
D('SQUARE BASS', ov(40), vc(12), acc(65), kt(25), wh('CUTOFF', 30));
D('MOOG BASS', ov(40), vc(15), acc(75), kt(25), wh('CUTOFF', 30));
D('FM BASS', mv(75, [0, 2]), ov(40), acc(65), wh('FM AMOUNT', 30));
D('WAVE BASS', ov(40), vc(10), fe(35, 0, 300, 10, 150, 4), acc(65), kt(25), wh('TABLE X', 35));
D('WOW BASS', ov(40), vc(12), acc(65), kt(20), wh('CUTOFF', 25));
D('UPRIGHT BASS', vc(18), fe(16, 0, 400, 0, 200, 4), kt(35), acc(55), wh('CUTOFF', 20));
D('FINGER BASS', ov(55), vc(18), fe(14, 0, 500, 0, 200, 4), kt(30), acc(55), wh('CUTOFF', 20));
D('PICK BASS', ov(55), vc(20), fe(20, 0, 300, 0, 150, 6), kt(30), acc(60), wh('CUTOFF', 20));
D('SLAP BASS', vc(20, 127), fe(12, 0, 200, 0, 120, 3), kt(30), acc(65), wh('CUTOFF', 20));
D('FRETLESS BASS', ov(55), vc(16), fe(12, 10, 600, 20, 200), kt(30), vib(30));
D('CONTRABASS', ov(55), vc(16), fe(8, 60, 800, 60, 300), kt(35), vib(25, 0, { hz: 5, delay: 400 }));
D('REESE BASS', ov(40), vc(10), fe(18, 0, 500, 40, 200), acc(60), kt(25), wh('CUTOFF', 30));
D('PD BASS', ov(40), vt(25), acc(70), wh('TABLE X', 30));
D('PLUCK BASS', ov(45), vc(15), fe(14, 0, 300, 0, 150, 4), kt(30), acc(60), wh('CUTOFF', 25));
D('SYNTH BASS', ov(45), vc(18), fe(22, 0, 350, 0, 150, 6), kt(25), acc(70), wh('CUTOFF', 25));
D('RATCHET BASS', ov(40, [0, 1]), vc(15), acc(70), kt(25), wh('CUTOFF', 30)); // its MANGLE operator (C) left alone

// ---- LEAD: a filter (or brightness) envelope; velocity to brightness; the wheel's vibrato (synths keep a wheel to the filter too)
D('SAW LEAD', ov(40), vc(12), fe(28, 0, 500, 40, 300), kt(40), vib(30));
D('SQUARE LEAD', ov(40), vc(12), fe(24, 0, 400, 40, 300), kt(40), vib(30));
D('SYNC LEAD', ov(40), route('MENV', 'TABLE X', 35), p => { p.menv = { a: 0, d: 600, s: 20, r: 300 }; p.ops[0].pos = clamp(p.ops[0].pos - 10, 0, 127); }, vt(18), kt(40));
D('PULSE LEAD', ov(40), vc(10), fe(24, 0, 400, 40, 300), kt(40), vib(30));
D('LEAD GUITAR', ov(55), vc(16), fe(18, 0, 700, 40, 400), kt(30), vib(30));
D('SURF GUITAR', ov(60), vc(20), fe(15, 0, 600, 30, 300), kt(30), vib(30, 0, { hz: 6, delay: 0 }));
D('FM SAX', ov(55), kt(40), vib(30));
D('FM TRUMPET', ov(50), kt(40), vib(30));
D('FM FLUTE', ov(45), mv(70, [0]), vfm(15), kt(40), vib(30));
D('BREATHY WIND', ov(45), vc(12), fe(16, 80, 400, 30, 300), kt(40), vib(30, 0, { hz: 5 }));
D('FLUTE', ov(50), vc(16), fe(10, 0, 250, 0, 200, 2), kt(40), vib(30));
D('PAN FLUTE', ov(50), vc(14), fe(12, 0, 200, 0, 200, 2), kt(40), vib(30));
D('SHAKUHACHI', ov(55), mv(85, [1]), vc(14), fe(15, 30, 400, 20, 300), kt(40), windVib(12));
D('RECORDER', ov(45), vc(12), fe(12, 0, 150, 0, 150, 2), kt(40), windVib(30));
D('TIN WHISTLE', ov(45), vc(12), fe(10, 0, 150, 0, 150, 2), kt(40), vib(30));
D('TENOR SAX', ov(60), vc(22), fe(15, 20, 500, 40, 300), kt(35), vib(30));
D('ALTO SAX', ov(60), vc(22), fe(15, 20, 500, 40, 300), kt(35), vib(30));
D('BARI SAX', ov(60), vc(22), fe(15, 20, 500, 40, 300), kt(30), windVib(30));
D('CLARINET', ov(50), vc(16), fe(10, 20, 400, 50, 250), kt(35), windVib(30));
D('OBOE', ov(50), vc(16), fe(12, 15, 400, 50, 250), kt(35), vib(30));
D('SHENAI', ov(55), vc(18), fe(12, 10, 400, 50, 250), kt(35), windVib(30));
D('MELODICA', ov(50), vc(16), fe(10, 10, 300, 40, 200), kt(35), windVib(30));
D('ERHU', ov(50), vc(12), fe(15, 80, 600, 50, 300), kt(35), vib(30));
D('ROBOT VOX', ov(45), vc(12), fe(12, 10, 300, 40, 200), vib(30));
D('DIGI LEAD', ov(40), route('MENV', 'TABLE X', 25), p => { p.menv = { a: 0, d: 600, s: 30, r: 300 }; }, vc(12), kt(40), vib(30));

// ---- PAD: a soft touch to the filter; slow movement; the wheel opens the filter (or the table, the FM, the detune)
D('SOFT PAD', ov(30), vc(8), fe(14, 1500, 2000, 60, 1500), kt(35), wh('CUTOFF', 25));
D('JUNO PAD', ov(30), vc(8), kt(35), wh('CUTOFF', 25));
D('FM PAD', ov(30), mv(65, [0, 2]), kt(35), wh('FM AMOUNT', 40));
D('GLASS PAD', ov(30), vc(8), kt(35), wh('TABLE X', 30));
D('STRING MACHINE', ov(30), vc(8), fe(10, 400, 2000, 70, 1200), kt(40), vib(25));
D('PWM STRINGS', ov(30), vc(8), kt(40), wh('CUTOFF', 25));
D('PROPHET POLY', ov(35), kt(40), wh('CUTOFF', 25));
D('VOWEL PAD', ov(30), lfo(0, 1, 0.12), route('LFO1', 'TABLE X', 18), vc(10, 124), wh('TABLE X', 40));
D('ANALOG DRIFT', ov(30), vc(8), kt(35), wh('CUTOFF', 25));
D('DIGITAL PAD', ov(30), lfo(0, 1, 0.15), route('LFO1', 'TABLE X', 18), vc(8, 124), wh('TABLE X', 35));
D('HALO PAD', ov(30), vc(8), lfo(1, 7, 0.1), route('LFO2', 'CUTOFF', 8), kt(35), wh('CUTOFF', 20));
D('WARM PAD', ov(30), vc(8), lfo(0, 7, 0.12), route('LFO1', 'CUTOFF', 8), kt(35), wh('CUTOFF', 25));
D('SWEEP PAD', ov(30), vc(6), kt(35), wh('RESONANCE', 30));
D('SPACE CHOIR PAD', ov(30), vc(8), lfo(0, 1, 0.1), route('LFO1', 'OP B TABLE X', 20), kt(35), wh('CUTOFF', 20));
D('GLASS ARP PAD', ov(30, [0, 2, 3]), vc(8), kt(35), wh('CUTOFF', 25));
D('FANTASIA', ov(35), vc(10), lfo(0, 0, 0.15), route('LFO1', 'VOICE PAN', 20), kt(35), wh('CUTOFF', 20));
D('SUPERSAW', ov(30), vc(8), kt(35), wh('DETUNE', 30));

// ---- KEYS: velocity to the hammer's brightness; keytracking up the range; spread across the stereo by key
D('GRAND PIANO', ov(70), vc(30, 126), fe(10, 0, 1500, 0, 400, 3), kt(45), pan(3, 40), wh('CUTOFF', -30));
D('BRIGHT PIANO', ov(70), vc(24, 127), fe(8, 0, 1200, 0, 350, 2), kt(40), pan(3, 40), wh('CUTOFF', -25));
D('UPRIGHT PIANO', ov(70), vc(28, 124), fe(10, 0, 1200, 0, 350, 3), kt(45), pan(3, 30), wh('CUTOFF', -25));
D('FELT PIANO', ov(60), vc(16), fe(10, 0, 1500, 0, 600, 3), kt(40), pan(3, 25), wh('CUTOFF', 20));
D('HONKY TONK', ov(65), vc(24, 125), fe(8, 0, 1000, 0, 300, 2), kt(40), pan(3, 30), wh('CUTOFF', -25));
D('TINE EP', ov(60, [1, 3]), kt(40), wlfo(0, 'VOICE PAN', 70, 43));
D('FM EP', ov(60), vc(20, 124), fe(8, 0, 800, 0, 400, 2), kt(40), wlfo(0, 'VOICE VOLUME', 35, 34));
D('SAMPLED EP', ov(60), vc(24), fe(10, 0, 600, 0, 400, 2), kt(40), wlfo(0, 'VOICE PAN', 80, 44));
D('HARPSICHORD', ov(10), open(127), kt(30), pan(3, 30), wh('CUTOFF', -40), flat('vel', "a harpsichord's jack plucks the string the same however the key is struck"));
D('CLAVINET', ov(60), fe(20, 0, 200, 0, 100, 6), kt(40), wh('CUTOFF', -12));
D('PD PIANO', ov(65), kt(40), pan(3, 30), wh('TABLE X', 20));
D('HARMONIUM', ov(40), vc(8), fe(8, 40, 300, 60, 200, 3), kt(35), lfo(1, 0, 5.5), wlfo(1, 'VOICE VOLUME', 20, 0));
D('ACCORDION', ov(40), vc(10), fe(8, 30, 300, 60, 200, 3), kt(35), wlfo(0, 'VOICE VOLUME', 25, 32));
D('BANDONEON', ov(45), vc(10), fe(8, 40, 300, 60, 200, 3), kt(35), lfo(0, 0, 5), wlfo(0, 'VOICE VOLUME', 22, 0));
D('CELESTA', ov(60), vc(22, 124), fe(8, 0, 600, 0, 400, 2), kt(40), pan(3, 35), wh('CUTOFF', -25));
D('EP 86', ov(60, [1, 3]), kt(40), wlfo(0, 'VOICE PAN', 60, 42));

// ---- ORGAN: flat to velocity, as organs are; on the wheel a rotary speaker (slow at rest, the wheel to fast; JAZZ ORGAN's
// rotor is fast already, so its wheel brakes it to the chorale), a tremulant, the drawbars pulled, a combo's thinner tab
D('FULL ORGAN', ov(0, 'all'), wh('OP A TABLE X', 30), flat('vel', 'an organ speaks at one level whatever the touch'));
D('JAZZ ORGAN', ov(0, 'all'), wh('LFO 1 RATE', -50), flat('vel', 'an organ speaks at one level whatever the touch'));
D('ROCK ORGAN', ov(0, 'all'), open(127), wh('DRIVE', 45), flat('vel', 'an organ speaks at one level whatever the touch'));
D('GOSPEL ORGAN', ov(0, 'all'), route('LFO1', 'VOICE PAN', 25), flat('vel', 'an organ speaks at one level whatever the touch'));
D('FM ORGAN', ov(0, 'all'), rotor(0), flat('vel', 'an organ speaks at one level whatever the touch'));
D('CHURCH ORGAN', ov(0, 'all'), lfo(0, 0, 6), route('LFO1', 'PITCH', CENTS(6)), wlfo(0, 'VOICE VOLUME', 14, 0), flat('vel', 'a pipe organ speaks at one level whatever the touch'));
D('PERC ORGAN', ov(0, 'all'), rotor(0), flat('vel', 'an organ speaks at one level whatever the touch'));
D('COMBO ORGAN', ov(0, 'all'), wh('PULSE WIDTH', -30), flat('vel', 'an organ speaks at one level whatever the touch'));

// ---- PLUCK: velocity to the pick's brightness, a filter envelope as the string mellows, a finger's vibrato on the wheel
D('KS PLUCK', ov(40), vc(15), fe(20, 0, 400, 0, 300, 5), kt(35), pan(1, 30), wh('CUTOFF', 25));
D('SYNTH PLUCK', ov(45), vc(18), kt(35), pan(1, 35), wh('CUTOFF', 25));
D('ECHO PLUCK', ov(40, [0, 1]), vc(15), fe(20, 0, 400, 0, 300, 5), kt(35), pan(1, 30), wh('CUTOFF', 25));
D('FM PLUCK', ov(45), mv(80, [0, 2]), kt(35), pan(1, 30), wh('FM AMOUNT', 35));
D('8-BIT ARP', ov(40), route('MENV', 'PULSE WIDTH', -40), p => { p.menv = { a: 0, d: 150, s: 0, r: 60 }; p.ops[0].pw = 60; }, route('VEL', 'PULSE WIDTH', -20), pan(1, 40), wh('PULSE WIDTH', -40));
D('HARP', ov(60), vc(22), fe(12, 0, 1200, 0, 600, 3), kt(40), pan(3, 45), rel(1000), wh('CUTOFF', -30));
D('NYLON GUITAR', ov(60), vc(22), fe(14, 0, 800, 0, 300, 4), kt(35), vib(25, 0, { delay: 200 }));
D('STEEL GUITAR', ov(60), vc(24), fe(16, 0, 900, 0, 300, 4), kt(35), vib(25, 0, { delay: 200 }));
D('CLEAN GUITAR', ov(60), vc(22), fe(14, 0, 800, 10, 300), kt(35), vib(30, 0, { delay: 200 }));
D('JAZZ GUITAR', ov(55), vc(18), fe(10, 0, 700, 10, 300), kt(30), vib(20, 0, { delay: 200 }));
D('CRUNCH GUITAR', ov(55), vc(18), fe(12, 0, 800, 40, 300), kt(30), vib(30, 0, { delay: 200 }));
D('DIST GUITAR', ov(45), vc(14), fe(10, 0, 900, 60, 300), kt(30), vib(30, 0, { delay: 200 }));
D('FUZZ GUITAR', ov(45), vc(14), fe(10, 0, 900, 60, 300), kt(30), vib(30, 0, { delay: 200 }));
D('WAH GUITAR', ov(55), vc(12), fe(15, 0, 250, 0, 150, 3), wh('CUTOFF', 30));
D('SHOEGAZE WALL', ov(40), vc(8), fe(10, 400, 3000, 60, 1500), vib(30, 0, { hz: 4, delay: 0 }));
D('MUTED GUITAR', ov(60), vc(22), fe(18, 0, 200, 0, 100, 4), kt(35), wh('CUTOFF', 25));
D('TWELVE STRING', ov(60), vc(22), fe(14, 0, 900, 0, 400, 4), kt(35), pan(2, 25), vib(20, 0, { delay: 200 }));
D('SITAR', ov(55), vc(20), fe(12, 0, 1500, 20, 600), kt(30), rel(1500), vib(30, 0, { hz: 5, delay: 150 }));
D('BANJO', ov(55), vc(24), fe(22, 0, 300, 0, 300, 6), kt(40), rel(300), wh('CUTOFF', -25));
D('KOTO', ov(60), vc(22), fe(14, 0, 700, 0, 800, 4), kt(35), pan(3, 30), rel(800), vib(30, 0, { hz: 4.5, delay: 150 }));
D('SHAMISEN', ov(60), vc(28), fe(18, 0, 250, 0, 200, 5), kt(35), vib(30, 0, { delay: 150 }));
D('OUD', ov(55), vc(20), fe(14, 0, 500, 0, 280, 4), kt(30), vib(30, 0, { delay: 150 }));
D('LUTE', ov(55), vc(16), fe(10, 0, 600, 0, 300, 3), kt(30), wh('CUTOFF', -20));
D('MANDOLIN', ov(60), vc(24), fe(18, 0, 300, 0, 300, 5), kt(35), rel(300), vib(20, 0, { delay: 150 }));
D('UKULELE', ov(55), vc(20), fe(12, 0, 400, 0, 300, 3), kt(35), rel(300), wh('CUTOFF', -20));
D('DULCIMER', ov(60), vc(26), fe(15, 0, 600, 0, 1500, 4), kt(40), pan(3, 40), rel(1500), wh('CUTOFF', -25));
D('PIZZICATO', ov(60), vc(22), fe(12, 0, 200, 0, 250, 3), kt(40), pan(3, 35), rel(250), vib(15, 0, { delay: 100 }));
D('TANPURA', ov(35), vc(10), fe(10, 0, 3000, 40, 2000), pan(1, 40), wh('CUTOFF', -20));
D('DRONE STRING', ov(35), vc(8), fe(10, 600, 4000, 70, 2500), wh('CUTOFF', 25));

// ---- BRASS: velocity to the brass's bite (harder is brighter, as a horn is); the filter swells open; the wheel's vibrato
D('POLY BRASS', ov(40), vc(18), kt(40), windVib(30));
D('SYNTH BRASS', ov(40), vc(16), kt(40), windVib(30));
D('FM BRASS', ov(45), mv(70, [0, 2]), kt(40), windVib(30));
D('TRUMPET', ov(55), vc(30, 112), fe(20, 40, 500, 40, 250, 8), kt(40), vib(30));
D('MUTED TRUMPET', ov(55), vc(24, 114), fe(16, 30, 400, 50, 200, 6), kt(40), windVib(30));
D('TROMBONE', ov(55), vc(30, 112), fe(22, 60, 600, 50, 300, 8), kt(40), vib(30, 0, { hz: 5, delay: 400 }));
D('TUBA', ov(55), vc(24, 108), fe(18, 60, 600, 50, 300, 6), kt(50), vib(20, 0, { hz: 4.5, delay: 500 }));
D('FRENCH HORN', ov(55), vc(30), fe(15, 80, 700, 60, 400), kt(40), windVib(25));
D('BRASS SECTION', ov(55), vc(28, 114), fe(18, 30, 500, 50, 250, 6), kt(40), windVib(30));
D('RAVE STAB', ov(45), vc(14), fe(25, 0, 250, 0, 120, 4), acc(70), wh('CUTOFF', 25));

// ---- STRINGS: the bow's pressure (velocity) to brightness; a slow swell; spread by register; the wheel's vibrato
D('STRING SECTION', ov(45), vc(20), fe(12, 150, 1500, 60, 600), kt(45), pan(3, 35), vib(25));
D('SLOW STRINGS', ov(45), vc(16), fe(10, 500, 3000, 60, 1200), kt(45), pan(3, 35), vib(25, 0, { hz: 5, delay: 500 }));
D('TREMOLO STRINGS', ov(45), vc(18), fe(10, 80, 1500, 60, 600), kt(45), pan(3, 35), vib(20, 0, { hz: 5, delay: 400 }));
D('SOLO VIOLIN', ov(50), vc(22), fe(12, 60, 800, 60, 400), kt(40), vib(30));
D('FIDDLE', ov(50), vc(22, 124), fe(12, 20, 600, 60, 300), kt(40), vib(30));
D('CELLO', ov(50), vc(20), fe(12, 80, 800, 60, 500), kt(35), vib(30));
D('SYNTH STRINGS', ov(40), vc(14), fe(10, 200, 2500, 70, 1000), kt(40), pan(3, 30), vib(20, 0, { hz: 5, delay: 400 }));
D('BOWED STRING', ov(50), vc(16), fe(10, 150, 1500, 60, 600), kt(40), vib(30));

// ---- BELL and mallets: velocity to the strike's brightness; mallet bars brighter up the range; spread by key; the
// release as long as the bar or bell rings (no dampers but the vibraphone's and the bells')
D('FM BELL', ov(55), mv(80, [0, 2]), kt(35), pan(3, 30), wh('FM AMOUNT', 30));
D('RING BELL', ov(55, 'all'), vc(20), kt(35), pan(3, 30), wh('CUTOFF', -25));
D('TUBULAR BELLS', ov(60), vc(22), kt(40), pan(3, 30), wh('CUTOFF', -30));
D('CHURCH BELL', ov(60), vc(16), kt(35), wh('CUTOFF', -30));
D('GONG', ov(60, [0]), mv(90, [1]), vc(18), kt(30), wh('OP B LEVEL', 40));
D('BELL TREE', ov(50, 'all'), vc(14), pan(2, 50), wh('CUTOFF', -25));
D('GLASS HARMONICA', ov(40), vc(8), kt(35), wlfo(0, 'VOICE VOLUME', 30, 33));
D('VIBES', ov(60, [1, 3]), mv(80, [0, 2]), kt(35), pan(3, 35), lfo(1, 0, 5.5), wlfo(1, 'VOICE VOLUME', 30, 0));
D('MARIMBA', ov(65), vc(36, 112), fe(10, 0, 150, 0, 200, 2), kt(50), pan(3, 40), rel(1200), wh('CUTOFF', -25));
D('XYLOPHONE', ov(60), vc(22, 118), kt(40), pan(3, 35), rel(1000), wh('CUTOFF', -20));
D('MUSIC BOX', ov(10), open(127), pan(3, 25), rel(2000), wh('CUTOFF', -20), flat('vel', "a music box's comb is plucked by a pin, the same every time"));
D('STEEL PANS', ov(60), vc(24), kt(35), pan(3, 30), rel(1500), wh('CUTOFF', -25));
D('GAMELAN', ov(55, [1, 3]), mv(80, [0, 2]), kt(35), pan(2, 40), wh('FM AMOUNT', 30));
D('LOG DRUM', ov(50), vc(18), kt(35), rel(400), wh('CUTOFF', -25));
D('KALIMBA', ov(60), vc(24), fe(10, 0, 200, 0, 1500, 2), kt(40), pan(3, 30), rel(1500), wh('CUTOFF', -25));
D('TABLE BELLS', ov(55), vc(16), kt(35), pan(3, 30), wh('TABLE X', 30));

// ---- VOX: velocity to the voice's brightness (a singer pushed is brighter); the wheel to the singer's vibrato
const singer = (n, more, top) => [ov(40), vc(n || 28, top || 114), wh('SPEECH VIB', more || 45)];
// VOX LEAD is the band's lead singer (a growl in METAL, a soprano in OPERA): no filter in its way; velocity moves its
// breath instead (a soft note breathier, a pushed one full: the breath 16 more at velocity 0 than at 100)
D('VOX LEAD', ov(40), p => { p.ops[0].breath = Math.round(p.ops[0].breath + 20 * NOMINAL); }, route('VEL', 'OP A BREATH', -20), wh('SPEECH VIB', 50));
D('CHOIR 1', ...singer());
D('STRUM CHOIR', ov(40, [0, 1]), vc(28, 114), wh('SPEECH VIB', 45));
D('CHOIR 2', ...singer());
D('CHOIR 3', ...singer());
D('CHOIR 4', ...singer());
D('FIFTHS CHOIR', ...singer());
D('SPREAD CHOIR', ...singer());
D('BASS SINGERS', ...singer(24, 40));
D('SOPRANO', ...singer(30, 50));
D('ROBOT CHOIR', ...singer(24, 40));
D('WHISPER', ov(40), vc(20, 124), wh('OP A BREATH', 40));
D('CHANT BASSES', ...singer(22, 30));
D('CHANT DRONE', ...singer(22, 30));
D('SCHOLA', ...singer(22, 35));
D('ORGANALIS', ...singer(22, 35));
D('CANTOR', ...singer(26, 40));
D('VOCODER', ov(40), vc(10), wh('CUTOFF', 25));
D('VOWEL SWEEP', ...singer(22, 40));
D('SAMPLED CHOIR', ov(40), vc(22, 114), kt(35), vib(20, 0, { hz: 5, delay: 400 }));

// ---- FX and TEXTURE: velocity to brightness (or the FM, the table); the wheel to the obvious knob
D('LASER ZAP', ov(50), vc(12, 124), wh('MOD ENV D', 25));
D('RISER', ov(40), vc(10), wh('RESONANCE', 30));
D('DOWNLIFTER', ov(40), vc(10), wh('RESONANCE', 30));
D('SIREN', ov(40), vc(10), wh('LFO 1 RATE', 40));
D('METAL HIT', ov(55), vfm(20), vc(10), wh('FM AMOUNT', 30));
D('ORCH HIT', ov(70), vc(28, 124), fe(14, 0, 300, 0, 300, 3), kt(30), wh('CUTOFF', -25));
D('BOWED METAL', ov(40), vc(10), wh('RESONANCE', 25));
D('GLITCH', ov(50), vc(14, 124), wh('LFO 1 RATE', 40));
D('SEASHORE', ov(40), vc(12), wh('CUTOFF', 30));
D('BIRDS', ov(40), vc(10, 124), pan(2, 60), wh('CUTOFF', -25));
D('DUST', ov(30), vc(8), lfo(0, 7, 0.15), route('LFO1', 'CUTOFF', 10), wh('CUTOFF', 20));
D('NOISE BANDS', ov(30), lfo(0, 1, 0.08), route('LFO1', 'TABLE X', 25), vc(10, 124), wh('TABLE X', 35));
D('FORMANT DRIFT', ov(30), lfo(0, 7, 0.1), route('LFO1', 'TABLE X', 30), vt(8), wh('TABLE X', 30));
D('OCEAN', ov(30), vc(8), wh('CUTOFF', 25));
D('TAPE HISS PAD', ov(30), vc(8), lfo(0, 7, 0.5), route('LFO1', 'PITCH', CENTS(4)), wh('CUTOFF', 25));
D('CRYSTAL', ov(50), vc(20, 124), pan(2, 40), wh('CUTOFF', -25));
D('BOWED GLASS', ov(30), vc(8, 124), lfo(0, 0, 0.2), route('LFO1', 'VOICE PAN', 20), wh('CUTOFF', -20));
D('CHAIN DRONE', ov(30), vfm(15), wh('FM AMOUNT', 30));
D('THREE INTO ONE', ov(30), mv(70), wh('FM AMOUNT', 30));
D('STACKED FM', ov(35), vfm(20), lfo(1, 1, 0.1), route('LFO2', 'FM AMOUNT', 12), wh('FM AMOUNT', 30));
D('TWO INTO TWO', ov(35), vfm(18), lfo(1, 1, 0.12), route('LFO2', 'FM AMOUNT', 12), wh('FM AMOUNT', 30));
D('THREE AND ONE', ov(35), vfm(18), wh('OP D TABLE X', 30));

// ---- SID: the music driver's patches (section 24) left as the driver made them: their timbre is the tables'
const sid = "a SID voice's timbre comes from the driver's tables, not from the key's velocity (only its level follows it)";
['SID CHORD MAJOR', 'SID CHORD MINOR', 'SID CHORD 7TH', 'HUBBARD LEAD', 'SID SYNC LEAD', 'RING BELLS', 'SWEEP BASS', 'PULSE TRI ORGAN'].forEach(n => D(n, flat('vel', sid)));

module.exports = function depth(list) {
  const seen = new Set();
  for (const e of list) {
    const steps = S[e.name];
    if (!steps) continue;
    seen.add(e.name);
    const p = e.patch;
    while (p.mod.length < 6) p.mod.push({ src: 0, dst: 0, amt: 0 });
    steps.forEach(f => f(p, e));
  }
  const missing = Object.keys(S).filter(n => !seen.has(n));
  if (missing.length) throw new Error('patch_depth: no patch called ' + missing.join(', '));
  return list;
};
module.exports.HZ = HZ;
module.exports.CENTS = CENTS;
