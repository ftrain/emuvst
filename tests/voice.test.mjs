// VOICE DESIGN (docs/STELLATE88.md 49, VOICE DESIGN): the core's DSP-88 (ui/os/core/micro.js, S88Micro.machine) against
// the engine's (src/stellate88/Micro.cpp, mc::Machine) through the browser's engine (ui/s88engine.wasm): random
// programs run on random blocks, sample for sample (to a float's last bit where both use the same arithmetic; a biquad
// or a power, designed with the browser's sine and the engine's own, within a hair); the machine's own waves, opened as
// voice designs, printed as they should be.
//   node tests/voice.test.mjs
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
const MC = ctx.S88Micro;

// the engine (its JSON writes a float to ten figures: enough to read the same float back)
const require = createRequire(import.meta.url);
const S88Engine = require(ui('s88engine.js'));
const m = await S88Engine({ wasmBinary: readFileSync(ui('s88engine.wasm')), print() {}, printErr() {} });
const str = s => { const n = m.lengthBytesUTF8(s) + 1, p = m._malloc(n); m.stringToUTF8(s, p, n); return p; };
m._s88_init(48000, 128);
const call = (cmd, ...args) => { const a = str(cmd), b = str(JSON.stringify(args)), r = m._s88_call(a, b); m._free(a); m._free(b); const t = r ? m.UTF8ToString(r) : ''; return t ? JSON.parse(t) : null; };

let seed = 88;
const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
const IDX = Object.fromEntries(MC.OPS.map((o, i) => [o[0], i]));
// a random program: any instruction but NATIVE (the core has no machine blocks), operands in range for their kinds
const program = () => {
  const lines = rnd(2) ? [0.002 + rnd(10) / 1000] : [], code = [], init = [];
  for (let k = 0; k < 24; ++k) init.push(rnd(3) ? (rnd(2000) - 1000) / 250 : 0);
  const n = 4 + rnd(28);
  for (let i = 0; i < n; ++i) {
    let op; do op = rnd(MC.OPS.length); while (MC.OPS[op][0] === 'NATIVE' || MC.OPS[op][0] === 'NOP' || (!lines.length && /^(DTAP|DWRITE|KLEN)$/.test(MC.OPS[op][0])));
    const o = MC.OPS[op], arg = k => k === 'B' ? rnd(MC.NBUF) : k === 'K' ? rnd(24) : k === 'W' ? MC.KIN + rnd(16) : k === 'Q' ? rnd(MC.NBQ) : k === 'L' ? 0 : 0;
    const name = o[0], imm = /^Q(LP|HP|AP)$/.test(name) ? 0.5 + rnd(80) / 10 : name === 'BQ' ? rnd(2) : name === 'BGLIDE' || name === 'BLAG' ? rnd(100) / 100 : (rnd(4000) - 2000) / 500;
    code.push([op, arg(o[1]), arg(o[2]), arg(o[3]), imm, rnd(4) ? 0 : 1]);
  }
  return { mc: MC.VERSION, name: 'R', lines, init, code };
};
let exact = 0, near = 0, bad = '';
for (let t = 0; t < 300 && !bad; ++t) {
  const p = program(), v = MC.verify(p);
  if (!v.ok) { bad = 'a random program refused: ' + v.error + ' ' + JSON.stringify(p).slice(0, 300); break; }
  const n = 64 + rnd(200), inL = [], inR = [];
  for (let i = 0; i < n; ++i) { inL.push(Math.fround((rnd(2000) - 1000) / 1000)); inR.push(Math.fround((rnd(2000) - 1000) / 1000)); }
  const k = [rnd(101), rnd(101), rnd(101), rnd(101)], sr = [48000, 44100, 256][rnd(3)];
  const a = MC.machine(p, sr).run(inL, inR, k), b = call('microRun', p, inL, inR, k, sr);
  const approx = p.code.some(c => /^(QLP|QHP|QAP|KPOW)$/.test(MC.OPS[c[0]][0]));
  const same = (x, y) => (Number.isNaN(x) && Number.isNaN(y)) || x === Math.fround(y) || (approx && Math.abs(x - y) <= 1e-4 * Math.max(1, Math.abs(x), Math.abs(y)));
  if (!b || ![0, 1].every(c => (c ? a.R : a.L).every((x, i) => same(x, b[c][i] == null ? NaN : b[c][i])))) {
    const c = b ? (a.L.findIndex((x, i) => !same(x, b[0][i]))) : -1;
    bad = JSON.stringify({ p, sr, k, at: c, core: c >= 0 ? a.L[c] : null, engine: b && c >= 0 ? b[0][c] : null }).slice(0, 900);
    break;
  }
  if (approx) ++near; else ++exact;
}
check(!bad, exact + ' random programs the same to the last bit in the core and the engine, ' + near + ' with a biquad or a power within a hair' + (bad ? ': ' + bad : ''));
// (an infinity or a NaN is the JSON's null: the engine's output carries what the program made; the insert silences it, not the machine)

// the machine's own waves, opened as voice designs
const printed = Object.fromEntries(Object.entries(MC.VOICES).map(([k, v]) => { const c = MC.compile(v.graph, k); return [k, c.ok ? MC.voiceFrames(c.prog, MC.readsShape(v.graph), v.graph.defaults.slice(1)) : c.error]; }));
check(Object.values(printed).every(f => Array.isArray(f) && f.every(w => w.length === 256 && w.every(Number.isFinite))), 'the machine\'s own compile and print: ' + Object.entries(printed).map(([k, f]) => k + ' ' + (Array.isArray(f) ? f.length : f)).join(', '));
const at = (w, x) => w[Math.round(x * 256) % 256];
const S = printed.SINE[0];
check(S.every((v, i) => Math.abs(v - Math.sin(2 * Math.PI * i / 256)) < 0.003), 'SINE: a sine to 0.3% (Bhaskara\'s), one frame');
const W = printed.SAW[0];
check(W.every((v, i) => i === 0 || v < W[i - 1]) && Math.abs(W[0] - 1) < 0.01 && Math.abs(at(W, 0.5)) < 0.01, 'SAW: a falling ramp, 1 at the start and 0 halfway');
const T = printed.TRIANGLE[0];
check(Math.abs(at(T, 0) + 1) < 0.01 && Math.abs(at(T, 0.5) - 1) < 0.01 && Math.abs(at(T, 0.25)) < 0.02, 'TRIANGLE: -1 at the start, 1 halfway, 0 at a quarter');
const P = printed.PULSE, up = w => w.filter(v => v > 0).length / 256;
check(P.length === 16 && Math.abs(up(P[0]) - 0.5) < 0.02 && up(P[15]) > 0.9 && P.every((w, i) => i === 0 || up(w) >= up(P[i - 1])), 'PULSE: 16 frames along SHAPE, a square at the first (' + up(P[0]).toFixed(2) + ' high), narrowing to ' + (1 - up(P[15])).toFixed(2) + ' low at the last');
const H = printed['HALF SINE'][0];
check(H.slice(128).every(v => Math.abs(v - H[200]) < 1e-6) && H[64] > 0.99, 'HALF SINE: its lower half flat, its top full');
const O = printed.ORGAN, harm = (w, h) => Math.hypot(...[Math.cos, Math.sin].map(f => w.reduce((a, v, i) => a + v * f(2 * Math.PI * h * i / 256), 0) / 128));
check(O.length === 16 && harm(O[0], 4) < 0.01 && harm(O[15], 4) > 0.1 && harm(O[0], 1) > 0.2 && harm(O[0], 3) > 0.2, 'ORGAN: the 16\', 5 1/3\' and 8\' at the first frame, the upper drawbars drawn along SHAPE (the 4\' ' + harm(O[0], 4).toFixed(3) + ' to ' + harm(O[15], 4).toFixed(3) + ')');
// a set as it is printed: each frame's average taken out, the loudest point full
check(Object.values(printed).every(f => Math.abs(Math.max(...f.map(w => Math.max(...w.map(Math.abs)))) - 1) < 1e-6 && f.every(w => Math.abs(w.reduce((a, v) => a + v, 0) / 256) < 1e-6)), 'every set printed: each frame\'s average out, the loudest point full');
// a voice the engine refuses to run is printed silent, and a refused one in the core too
check(MC.voiceFrames({ mc: 1, name: 'X', lines: [], init: [], code: [[999, 0, 0, 0]] }, false).every(w => w.every(v => v === 0)), 'a refused program prints silence');
process.exit(failures ? 1 : 0);
