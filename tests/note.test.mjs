// MANGLER DESIGN's note microcode (docs/STELLATE88.md 49, MANGLER DESIGN): the core's (ui/os/core/micro-note.js, S88Note) against the
// engine's (src/stellate88/Mangles.cpp) through the browser's engine (ui/s88engine.wasm): the instruction table in the
// same order as Mangles.h's; random programs run on random notes, the core's interpreter and the engine's noteRun
// answer for answer; the machine's own mangles, compiled, as USER mangles on ACID JAM's tracks, doing what they say.
//   node tests/note.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), ui = f => join(root, 'ui', f);
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };
const ctx = { console, Math, Number, Object, Array, Map, Set, String, Error, JSON, Int32Array };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(ui('os/core/micro-note.js'), 'utf8'), ctx);
const NT = ctx.S88Note;

// the table, as Mangles.h's enums
const h = readFileSync(join(root, 'src/stellate88/Mangles.h'), 'utf8');
const ops = h.match(/enum NoteOp[^{]*\{([^}]*)\}/)[1].split(',').map(s => s.trim()).filter(s => s.startsWith('NO_')).map(s => s.slice(3));
check(JSON.stringify(ops) === JSON.stringify(NT.OPS.map(o => o[0])), 'the instructions in Mangles.h\'s order: ' + ops.join(' '));
const ins = h.match(/enum NoteIn[^{]*\{([^}]*)\}/)[1].split(',').map(s => s.trim()).filter(s => s.startsWith('NI_'));
check(ins.length === 11 && ins[10] === 'NI_K0' && NT.INS.length === 14, 'the inputs: ten, then the four settings');

// the engine
const require = createRequire(import.meta.url);
const S88Engine = require(ui('s88engine.js'));
const m = await S88Engine({ wasmBinary: readFileSync(ui('s88engine.wasm')), print() {}, printErr() {} });
const str = s => { const n = m.lengthBytesUTF8(s) + 1, p = m._malloc(n); m.stringToUTF8(s, p, n); return p; };
const load = (f, file) => { const j = str(readFileSync(ui(file + '.json'), 'utf8')), b = readFileSync(ui(file + '.wav')), p = m._malloc(b.length); m.HEAPU8.set(b, p); f(j, p, b.length); m._free(j); m._free(p); };
m._s88_init(48000, 128);
load(m._s88_load_library, 'samples');
load(m._s88_load_tables, 'tables');
const call = (cmd, ...args) => { const a = str(cmd), b = str(JSON.stringify(args)), r = m._s88_call(a, b); m._free(a); m._free(b); const t = r ? m.UTF8ToString(r) : ''; return t ? JSON.parse(t) : null; };

// random programs, random notes: the core and the engine the same
let seed = 88;
const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const SCALES = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 3, 5, 7, 10], [0, 1, 4, 5, 7, 8, 10], [0]];
const BIGS = [0, 1, -1, 12, 127, -128, 255, 1000, -1000, 2147483647, -2147483648, 0x40000000];
let bad = '', runs = 0;
for (let t = 0; t < 400 && !bad; ++t) {
  const n = 1 + rnd(32), nm = [];
  for (let i = 0; i < n; ++i) {
    const op = rnd(NT.OPS.length), k = NT.OPS[op][1];
    const imm = k === 'in' ? rnd(14) : k === 's' ? rnd(32) : k === 'r' ? rnd(16) : rnd(3) ? rnd(300) - 150 : BIGS[rnd(BIGS.length)];
    nm.push([op, rnd(16), rnd(16), rnd(16), imm]);
  }
  const p = { kind: rnd(2) ? 'GEN' : 'REW', nm };
  if (!NT.verify(p).ok) { bad = 'a random program refused: ' + NT.verify(p).error; break; }
  for (let j = 0; j < 6; ++j) {
    const inp = [rnd(140) - 6, 1 + rnd(127), rnd(192), 1 + rnd(48), rnd(16), 1 + rnd(16), rnd(64), 16, rnd(12), rnd(2), rnd(128), rnd(128), rnd(128), rnd(128)];
    const salt = (rnd(1 << 24) * 256 + rnd(256)) >>> 0, key = rnd(12), sc = SCALES[rnd(SCALES.length)];
    const chord = { root: rnd(12), tones: [[0, 4, 7], [0, 3, 7, 10], [0, 4, 7, 11, 14], [0], [0, 5, 7]][rnd(5)] };
    const a = NT.run(p, inp, salt, key, sc, chord), b = call('noteEval', p, inp, salt, key, sc, chord);
    ++runs;
    if (!b || a.some((x, i) => x !== b[i])) { bad = JSON.stringify({ p, inp, salt, key, sc, chord, core: a, engine: b }); break; }
  }
}
check(!bad, runs + ' runs of random programs: the core\'s interpreter and the engine\'s the same' + (bad ? ': ' + bad.slice(0, 600) : ''));
check(call('noteEval', { kind: 'REW', nm: [[99, 0, 0, 0, 0]] }, [], 0, 0, [0], { root: 0, tones: [0] }) === null && !NT.verify({ kind: 'REW', nm: [[99, 0, 0, 0, 0]] }).ok, 'a program with no such instruction: refused by both');
check(!NT.verify({ kind: 'REW', nm: Array(33).fill([0, 0, 0, 0, 1]) }).ok && call('noteEval', { kind: 'REW', nm: Array(33).fill([0, 0, 0, 0, 1]) }, [], 0, 0, [0], { root: 0, tones: [0] }) === null, 'more than 32 instructions: refused by both');

// the machine's own, compiled, on ACID JAM
const base = JSON.parse(readFileSync(ui('songs/acid-jam.json'), 'utf8'));
const own = Object.fromEntries(Object.entries(NT.OWN).map(([k, o]) => { const c = NT.compile(o.graph, k); return [k, c]; }));
check(Object.values(own).every(c => c.ok), 'the machine\'s own compile: ' + Object.entries(own).map(([k, c]) => k + (c.ok ? ' ' + c.prog.kind + ' ' + c.prog.nm.length : ' ' + c.error)).join(', '));
const notesWith = (tr, mangle, design) => {
  const s = JSON.parse(JSON.stringify(base));
  s.micro = design ? [Object.assign({ name: design.name, tool: 'MANGLER', graph: {}, code: [] }, design)] : [];
  const pat = s.tracks[tr].patterns[0];
  pat.mangles = mangle ? [mangle] : [];
  call('setSong', JSON.stringify(s));
  return call('render', tr, 0, 1) || [];
};
const user = (name, p) => [{ type: 'USER', on: 1, prog: 0, p: Object.fromEntries(p.map((v, i) => ['k' + (i + 1), v])) }, own[name].prog];
// EUCLID: 3 in 8 on the drums' pad 36, over a bar of 16 steps: two tresillos, the drums' own notes kept
const drums0 = notesWith(0), eu = notesWith(0, ...user('EUCLID', [3, 8, 0, 36]));
const added = eu.filter(x => !drums0.some(y => y.s === x.s && y.n === x.n && y.v === x.v));
const at = eu.filter(x => x.n === 36 && x.v === 100).map(x => Math.round(x.s * 16) / 16).sort((a, b) => a - b);
check(eu.length >= drums0.length && [0, 3, 6, 8, 11, 14].every(s => at.includes(s)), 'EUCLID 3 IN 8 adds the tresillo twice in a bar on pad 36: ' + at.join(' ') + ' (' + added.length + ' added)');
// SCALE: every note in A MINOR (key 9? the song's own); OCTAVE 100%: every note an octave up
const mono0 = notesWith(1);
const inKey = (n, key, sc) => sc.includes(((n - key) % 12 + 12) % 12);
const scale = notesWith(1, ...user('SCALE', [0, 0, 0, 0]));
const steps = { MINOR: [0, 2, 3, 5, 7, 8, 10], MAJOR: [0, 2, 4, 5, 7, 9, 11] }[base.scale || 'MAJOR'] || [0, 2, 3, 5, 7, 8, 10];
check(mono0.length > 0 && scale.length === mono0.length && scale.every(x => inKey(x.n, base.key | 0, steps)), 'SCALE: the acid line\'s ' + mono0.length + ' notes all in the song\'s scale');
const oct = notesWith(1, ...user('OCTAVE', [100, 1, 0, 0]));
check(oct.length === mono0.length && oct.every((x, i) => x.n === Math.min(127, mono0[i].n + 12)), 'OCTAVE at 100%: every note an octave up');
// THIN at 100%: only the notes on the beat are left; VELOCITY: accents every 4 steps, the rest 80
const thin = notesWith(1, ...user('THIN', [100, 0, 0, 0]));
check(thin.length < mono0.length && thin.every(x => Math.abs(x.s * 16 / 4 - Math.round(x.s * 16 / 4)) < 1e-6 || Math.abs((x.s * 4) % 1) < 1e-6), 'THIN at 100%: ' + thin.length + ' of ' + mono0.length + ' left, each on a beat');
const vel = notesWith(1, ...user('VELOCITY', [4, 120, 80, 0]));
check(vel.length === mono0.length && vel.every(x => x.v === 120 || x.v === 80) && vel.some(x => x.v === 120) && vel.some(x => x.v === 80), 'VELOCITY: 120 on every fourth step, 80 the rest');
// a bar plays the same each time (the dice the stage's)
check(JSON.stringify(notesWith(1, ...user('HUMANIZE', [24, 30, 0, 0]))) === JSON.stringify(notesWith(1, ...user('HUMANIZE', [24, 30, 0, 0]))), 'HUMANIZE: the same bar rendered twice, the same notes');
// a design that is not a program: the mangle passes the notes as they came
check(JSON.stringify(notesWith(1, { type: 'USER', on: 1, prog: 0, p: {} }, { name: 'X', kind: 'REW', nm: [[99, 0, 0, 0, 0]] })) === JSON.stringify(mono0), 'a USER mangle on a refused design passes the notes as they came');
process.exit(failures ? 1 : 0);
