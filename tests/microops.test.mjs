// DSP-88's second batch of instructions (docs/STELLATE88.md 49.3): DLOOP, BCOMB, BSVF, BDIODE, BUP/BDOWN, TREAD. Each
// does what it says (a filter filters, a comb rings at its pitch, the oversampled drive aliases less, a table reads),
// the verifier refuses what it must, and random programs of them play in the engine (ui/s88engine.wasm, mc::Machine)
// as in the core (ui/os/core/micro.js), to the last bit: a block at a time, and a sample at a time as a voice.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), ui = f => join(root, 'ui', f);
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };
const ctx = { console, Math, Number, Object, Array, Map, Set, String, Error, JSON, Float32Array, Float64Array, Uint8Array };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(ui('os/core/micro.js'), 'utf8'), ctx);
const MC = ctx.S88Micro, SR = 48000;
const require = createRequire(import.meta.url);
const S88Engine = require(ui('s88engine.js'));
const eng = await S88Engine({ wasmBinary: readFileSync(ui('s88engine.wasm')), print() {}, printErr() {} });
const str = s => { const n = eng.lengthBytesUTF8(s) + 1, p = eng._malloc(n); eng.stringToUTF8(s, p, n); return p; };
eng._s88_init(48000, 128);
const call = (cmd, ...args) => { const a = str(cmd), b = str(JSON.stringify(args)), r = eng._s88_call(a, b); eng._free(a); eng._free(b); const t = r ? eng.UTF8ToString(r) : ''; return t ? JSON.parse(t) : null; };
const IDX = Object.fromEntries(MC.OPS.map((o, i) => [o[0], i]));

// a program: code as [name, d, a, b, imm, f], init as { K: value }
const P = (code, init = {}, extra = {}) => {
  const k = new Array(128).fill(0); for (const [i, v] of Object.entries(init)) k[+i] = v;
  return Object.assign({ mc: MC.VERSION, name: 'T', lines: [], init: k, code: code.map(c => [IDX[c[0]], c[1] || 0, c[2] || 0, c[3] || 0, c[4] || 0, c[5] || 0]) }, extra);
};
const sine = (hz, n, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / SR));
const both = (p, x, kn = [50, 50, 50, 50]) => {
  const a = MC.machine(p, SR).run(x, x, kn), e = call('microRun', p, Array.from(x), Array.from(x), kn, SR);
  const same = e && a.L.every((v, i) => v === Math.fround(e[0][i]));
  return { y: a.L, same };
};
// the level of a frequency in y (from..to), as a Goertzel filter finds it
const level = (y, hz, from = 0, to = y.length) => { let re = 0, im = 0; for (let i = from; i < to; ++i) { const w = 2 * Math.PI * hz * i / SR; re += y[i] * Math.cos(w); im += y[i] * Math.sin(w); } return 2 * Math.hypot(re, im) / (to - from); };
const db = x => 20 * Math.log10(x + 1e-12);

// ---------------------------------------------------------------- the verifier
{
  const v = (p, why) => { const r = MC.verify(p), e = call('microRun', p, [0.5], [0.5], [0, 0, 0, 0], SR); return !r.ok && why.test(r.error) && e && e[0][0] === 0; };
  check(v(P([['BUP', 2, 0, 8]]), /UP WITHOUT A DOWN/) && v(P([['BDOWN', 2, 0, 8]]), /DOWN WITHOUT/) && v(P([['BUP', 2, 0, 8], ['BUP', 3, 0, 20], ['BDOWN', 2, 2, 40]]), /UP INSIDE/),
    'BUP and BDOWN come in pairs, not nested (the core and the engine refuse the rest alike)');
  check(v(P([['BUP', 2, 0, 8], ['DTAP', 2, 2, 0], ['BDOWN', 2, 2, 40]], {}, { lines: [0.1] }), /LINE BETWEEN/) && v(P([['DLOOP', 2, 0, 8, 0]]), /LINE IT DID NOT/) && v(P([['TREAD', 2, 0, 1, 0]]), /TABLE IT DID NOT/),
    'no line between UP and DOWN; DLOOP and BCOMB want a line asked for, TREAD a table');
  check(v(P([['TREAD', 2, 0, 1, 0]], {}, { tables: [[1]] }), /TABLE'S SIZE/) && v(P([], {}, { tables: [{ frames: 3, data: [1, 2, 3, 4] }] }), /TABLE'S SIZE/) && v(P([], {}, { tables: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] }), /TOO MANY TABLES/),
    "a table's size is frames of two points or more; four tables at most");
  const up = MC.verify(P([['BUP', 2, 0, 8], ['BTANH', 2, 2], ['BDOWN', 2, 2, 40]])), flat = MC.verify(P([['BTANH', 2, 0]]));
  check(up.ok && up.cost === 12 + 2 * 8 + 12 && flat.cost === 8, 'between UP and DOWN a block instruction costs twice (UP, TANH, DOWN: ' + up.cost + ' cycles)');
}

// ---------------------------------------------------------------- each does what it says
{
  // BSVF: K8 Hz, K9 resonance into blocks; low passes 100 Hz and stops 8 kHz at 1 kHz, high the other way, band peaks
  const svf = mode => P([['BK', 4, 8], ['BK', 5, 9], ['BSVF', 0, 0, 20, 4 + 16 * 5 + 256 * mode]], { 8: 1000, 9: 0.2 });
  const n = 9600, lo = sine(100, n), hi = sine(8000, n), mid = sine(1000, n);
  const g = (mode, x, hz) => { const r = both(svf(mode), x); return { d: db(level(r.y, hz, 4800) / 0.5), same: r.same }; };
  const L1 = g(0, lo, 100), L2 = g(0, hi, 8000), H1 = g(2, lo, 100), H2 = g(2, hi, 8000), B1 = g(1, mid, 1000), B2 = g(1, hi, 8000);
  check(L1.d > -1 && L2.d < -30 && H1.d < -30 && H2.d > -1 && B1.d > B2.d + 12 && [L1, L2, H1, H2, B1, B2].every(x => x.same),
    'SVF at 1 kHz: LOW passes 100 Hz (' + L1.d.toFixed(1) + ' dB) and stops 8 kHz (' + L2.d.toFixed(1) + '), HIGH the other way (' + H1.d.toFixed(1) + ', ' + H2.d.toFixed(1) + '), BAND peaks; the engine the same');
}
{
  // BDIODE: a low-pass of 24 dB an octave; the resonance rings
  const dio = (hz, res) => P([['BK', 4, 8], ['BK', 5, 9], ['BDIODE', 0, 0, 20, 4 + 16 * 5]], { 8: hz, 9: res, 26: 1 });
  const n = 9600, a = both(dio(500, 0), sine(100, n)), b = both(dio(500, 0), sine(4000, n));
  const imp = new Float32Array(4800); imp[0] = 0.5;
  const r0 = both(dio(1000, 0), imp), r9 = both(dio(1000, 0.9), imp);
  const tail = y => Math.sqrt(y.slice(480, 2400).reduce((s, v) => s + v * v, 0));
  const l1 = db(level(a.y, 100, 4800) / 0.5), l2 = db(level(b.y, 4000, 4800) / 0.5);
  check(l1 > -8 && l2 < -45 && tail(r9.y) > 20 * tail(r0.y) && a.same && b.same && r0.same && r9.same,
    'DIODE at 500 Hz passes 100 Hz (' + l1.toFixed(1) + ' dB), stops 4 kHz (' + l2.toFixed(1) + '); at resonance 0.9 it rings; the engine the same');
}
{
  // BCOMB +: an impulse comes back every 1/Hz; - an octave down (every 2/Hz, the sign turned each time)
  const comb = mode => P([['BK', 4, 8], ['BCOMB', 0, 0, 20, 0 + 16 * 4 + 256 * mode]], { 8: 400, 20: 0, 21: 0.9, 22: 0 }, { lines: [0.05] });
  const imp = new Float32Array(2400); imp[0] = 0.5;
  const p = both(comb(0), imp), m = both(comb(1), imp), f = both(comb(2), imp);
  const peak = (y, from, to) => { let at = from; for (let i = from; i < to; ++i) if (Math.abs(y[i]) > Math.abs(y[at])) at = i; return at; };
  const p1 = peak(p.y, 10, 200), m1 = peak(m.y, 10, 200);
  check(p1 === 120 && p.y[p1] > 0 && m1 === 60 && m.y[m1] < 0 && p.same && m.same && f.same,
    'COMB + at 400 Hz comes back after 120 samples, - after 60 with the sign turned (its pitch the same, odd harmonics); the engine the same');
}
{
  // DLOOP: a plucked string: noise into a line read 109 samples back, fed back damped: its pitch 48000 / 109.5
  const n = 9600, x = new Float32Array(n); let s = 5; for (let i = 0; i < 109; ++i) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; x[i] = (s / 4294967296 - 0.5); }
  const p = P([['BK', 4, 8], ['DLOOP', 0, 0, 20, 0 + 16 * 4]], { 8: 109, 21: 0.995, 22: 0.5 }, { lines: [0.05] });
  const r = both(p, x), y = r.y;
  let best = 0, at = 0; for (let lag = 50; lag < 300; ++lag) { let c = 0; for (let i = 2000; i < 8000; ++i) c += y[i] * y[i + lag]; if (c > best) { best = c; at = lag; } }
  const e1 = Math.sqrt(y.slice(1000, 2000).reduce((q, v) => q + v * v, 0)), e2 = Math.sqrt(y.slice(8000, 9000).reduce((q, v) => q + v * v, 0));
  check(Math.abs(at - 110) <= 1 && e2 < e1 && e2 > 0.05 * e1 && r.same, 'DLOOP plucks a string: its period ' + at + ' samples (a delay of 109 and the damping\'s half), dying away; the engine the same');
}
{
  // BUP / BDOWN: driven hard, an 11 kHz sine's third harmonic (33 kHz) folds to 15 kHz; oversampled, far less
  const n = 9600, x = sine(11000, n, 0.9);
  const flat = both(P([['BMULI', 2, 0, 0, 6], ['BTANH', 0, 2]]), x), os = both(P([['BUP', 2, 0, 8], ['BMULI', 2, 2, 0, 6], ['BTANH', 2, 2], ['BDOWN', 0, 2, 20]]), x);
  const thru = both(P([['BUP', 2, 0, 8], ['BDOWN', 0, 2, 20]]), sine(1000, n)), th = thru.y;
  const a1 = db(level(flat.y, 15000, 2400)), a2 = db(level(os.y, 15000, 2400)), g = db(level(th, 1000, 2400) / 0.5), g2 = db(level(both(P([['BUP', 2, 0, 8], ['BDOWN', 0, 2, 20]]), sine(18000, n)).y, 18000, 2400) / 0.5);
  check(a2 < a1 - 25 && Math.abs(g) < 0.01 && Math.abs(g2) < 0.1 && flat.same && os.same && thru.same,
    'UP and DOWN: the fold at 15 kHz ' + a1.toFixed(0) + ' dB plain, ' + a2.toFixed(0) + ' oversampled; up and down flat (1 kHz ' + g.toFixed(3) + ' dB, 18 kHz ' + g2.toFixed(2) + '); the engine the same');
}
{
  // TREAD: a table of a sine cycle played by a phase is a sine; two frames morph; a sample once and looped
  const N = 64, cyc = Array.from({ length: N }, (_, i) => Math.sin(2 * Math.PI * i / N)), sq = Array.from({ length: N }, (_, i) => i < N / 2 ? 1 : -1);
  const tabs = [{ frames: 2, data: cyc.concat(sq) }, [0, 1, 2, 3, 4, 5, 6, 7]];
  const n = 4800, read = (frame, mode, t, rate) => P(mode === 0 ? [['BPHASE', 2, 8, 9], ['BK', 3, 10], ['TREAD', 0, 2, 3, t + 16 * mode]] : [['BPHASE', 2, 8, 9], ['BMULI', 2, 2, 0, rate], ['TREAD', 0, 2, 3, t + 16 * mode]], { 8: 0, 9: 440 / SR, 10: frame }, { tables: tabs });
  const s0 = both(read(0, 0, 0), new Float32Array(n)), s1 = both(read(1, 0, 0), new Float32Array(n));
  const err = s0.y.reduce((m, v, i) => Math.max(m, Math.abs(v - Math.sin(2 * Math.PI * 440 * (i + 1) / SR))), 0);
  const once = both(P([['BPHASE', 2, 8, 9], ['BMULI', 2, 2, 0, 64], ['TREAD', 0, 2, 0, 1 + 16]], { 8: 0, 9: 1 / 64 }, { tables: tabs }), new Float32Array(64));
  const loop = both(P([['BPHASE', 2, 8, 9], ['BMULI', 2, 2, 0, 64], ['TREAD', 0, 2, 0, 1 + 32]], { 8: 0, 9: 1 / 64 }, { tables: tabs }), new Float32Array(64));
  check(err < 0.005 && level(s1.y, 1320, 0) > 0.3 && level(s0.y, 1320, 0) < 0.01 && Math.abs(once.y[2] - 3) < 1e-6 && once.y[63] === 0 && Math.abs(loop.y[48] - 1) < 1e-6 && [s0, s1, once, loop].every(r => r.same),
    'TREAD plays a cycle (frame 0 a sine within ' + err.toFixed(4) + ', frame 1 a square), a sample once (silent past its end) and looped; the engine the same');
  // a table is the program's: its hash differs, and the engine and the core read the same
}

// ---------------------------------------------------------------- random programs: the core and the engine, to the bit
{
  let seed = 4242; const rnd = k => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % k; };
  const NEW = ['DLOOP', 'BCOMB', 'BSVF', 'BDIODE', 'TREAD'], feed = ['BNOISE', 'BPHASE', 'BMULI', 'BADD', 'BMUL', 'BSIN', 'BK', 'BTANH', 'KMULI', 'KADD', 'BLADDER', 'BVCO', 'BQ', 'QLP'];
  const same = (x, y) => (!Number.isFinite(x) && y == null) || x === Math.fround(y);
  let exact = 0, live = 0, bad = '';
  for (let t = 0; t < 300 && !bad; ++t) {
    const init = []; for (let k = 0; k < 64; ++k) init.push(rnd(4) ? (rnd(2000) - 1000) / (rnd(2) ? 250 : 25000) : rnd(3) ? 0 : 50 + rnd(5000));
    const lineOk = rnd(2) === 0, lines = lineOk ? [0.01 + rnd(10) / 100, 0.02] : [], tables = rnd(2) ? [Array.from({ length: 2 + rnd(300) }, () => (rnd(2000) - 1000) / 1000), { frames: 1 + rnd(4), data: [] }] : [];
    if (tables.length) { const t1 = tables[1]; t1.data = Array.from({ length: t1.frames * (2 + rnd(50)) }, () => (rnd(2000) - 1000) / 1000); }
    const code = [], len = 4 + rnd(20); let inside = false, ups = rnd(3) === 0;
    for (let i = 0; i < len; ++i) {
      if (ups && !inside && rnd(5) === 0) { code.push([IDX.BUP, rnd(16), rnd(16), 8 + rnd(20), 0, rnd(5) ? 0 : 1]); inside = true; continue; }
      if (inside && rnd(4) === 0) { code.push([IDX.BDOWN, rnd(16), rnd(16), 40 + rnd(20), 0, rnd(5) ? 0 : 1]); inside = false; continue; }
      let nm = rnd(2) ? NEW[rnd(NEW.length)] : feed[rnd(feed.length)];
      if ((nm === 'DLOOP' || nm === 'BCOMB') && (!lineOk || inside)) nm = 'BSVF';
      if (nm === 'TREAD' && !tables.length) nm = 'BDIODE';
      const op = IDX[nm], o = MC.OPS[op];
      const arg = k => k === 'B' ? rnd(MC.NBUF) : k === 'K' ? rnd(64) : k === 'W' ? MC.KIN + rnd(40) + (rnd(4) ? 0 : 60) : k === 'Q' ? rnd(16) : 0;
      let imm = o[8] ? (rnd(8) ? rnd(o[8] + 1) : 0) : nm === 'BMULI' ? (rnd(4000) - 2000) / 500 : nm === 'QLP' ? 0.5 + rnd(5) : nm === 'BQ' ? rnd(2) : 0;
      if (nm === 'BCOMB') imm = (imm & 0xFF) + 256 * rnd(3);
      if (nm === 'BSVF') imm = (imm & 0xFF) + 256 * rnd(5);
      if (nm === 'DLOOP' || nm === 'BCOMB') imm = (imm & ~3) | rnd(lines.length);
      if (nm === 'TREAD') imm = rnd(2) + 16 * rnd(3);
      code.push([op, arg(o[1]), arg(o[2]), arg(o[3]), imm, rnd(5) ? 0 : 1]);
    }
    if (inside) code.push([IDX.BDOWN, rnd(16), rnd(16), 40, 0, 0]);
    const p = { mc: MC.VERSION, name: 'R', lines, init, code, tables }, v = MC.verify(p);
    if (!v.ok) { bad = 'a random program refused: ' + v.error + ' ' + JSON.stringify(code); break; }
    const m = 64 + rnd(300), inL = [], inR = []; for (let i = 0; i < m; ++i) { inL.push(Math.fround((rnd(2000) - 1000) / 1000)); inR.push(Math.fround(rnd(3) ? (rnd(2000) - 1000) / 1000 : rnd(2))); }
    const kn = [rnd(101), rnd(101), rnd(101), rnd(101)], sr = [48000, 44100, 256, 96000][rnd(4)];
    const a = MC.machine(p, sr).run(inL, inR, kn), b = call('microRun', p, inL, inR, kn, sr);
    const at = b ? a.L.findIndex((x, i) => !same(x, b[0][i]) || !same(a.R[i], b[1][i])) : 0;
    if (at >= 0) { bad = JSON.stringify({ list: MC.listing(p), sr, kn, at, core: [a.L[at], a.R[at]], engine: b && [b[0][at], b[1][at]] }).slice(0, 1500); break; }
    ++exact;
    if (lines.length) continue;
    // a sample at a time, as a voice plays (voiceRun): the gate let go partway
    const gates = inL.map((_, i) => i < m / 2 ? 1 : 0), mm = MC.machine(p, 256), y = [];
    for (let i = 0; i < m; ++i) { mm.note(gates[i], 0.8); y.push(mm.run([inL[i]], [inL[i]], kn).L[0]); }
    const e = call('voiceRun', p, inL, 256, kn, gates, 0.8);
    const at2 = e ? y.findIndex((x, i) => !same(x, e[i])) : 0;
    if (at2 >= 0) { bad = 'a sample at a time: ' + JSON.stringify({ list: MC.listing(p), at: at2, core: y[at2], engine: e && e[at2] }).slice(0, 1500); break; }
    ++live;
  }
  check(!bad, exact + ' random programs of the second batch the same to the last bit in the core and the engine (' + live + ' of them a sample at a time too)' + (bad ? ': ' + bad : ''));
}

if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
console.log('all passed');
