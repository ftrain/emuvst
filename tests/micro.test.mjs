// The microcode's compiler in the core (docs/STELLATE88.md section 49; ui/os/core/micro.js, S88Micro.compile): a graph
// of nodes (DESIGN's patch) to a program the engine runs. What it refuses and why, what it leaves out, the order it
// keeps (a delay read before it is written), its price as the engine's; and, through the browser's engine
// (ui/s88engine.wasm), a song with compiled USER inserts: IN to OUT plays the song bit for bit as without it, a GAIN of
// 0 silences the tracks, a filter and a delay are heard.
//   node tests/micro.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), ui = f => join(root, 'ui', f);
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };
const ctx = { console, Math, Number, Object, Array, Map, Set, String, Error, JSON };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(ui('os/core/micro.js'), 'utf8'), ctx);
vm.runInContext(readFileSync(ui('os/core/micro-ported.js'), 'utf8'), ctx);
const MC = ctx.S88Micro;

// a graph from a short form: nodes { id: [type, params] }, wires [[from, out, to, in]]
const G = (nodes, wires) => ({ nodes: Object.entries(nodes).map(([id, [type, p]]) => ({ id, type, p: p || {} })), wires: wires.map(([from, out, to, inp]) => ({ from, out, to, in: inp })) });
const thru = () => G({ i: ['IN'], o: ['OUT'] }, [['i', 'L', 'o', 'L'], ['i', 'R', 'o', 'R']]);

// ---- refused, and why
const refused = (g, why, what) => { const r = MC.compile(g); check(!r.ok && why.test(r.error), what + ' (' + r.error + ')'); };
refused(G({ i: ['IN'] }, []), /NO OUT/, 'refused: no OUT');
refused(G({ i: ['IN'], o: ['OUT'], x: ['WOBBLE'] }, []), /NO KNOWN TYPE/, 'refused: a node of no known type');
refused(G({ i: ['IN'], o: ['OUT'], a: ['GAIN'], b: ['GAIN'] }, [['i', 'L', 'a', 'in'], ['a', 0, 'b', 'in'], ['b', 0, 'a', 'in'], ['b', 0, 'o', 'L']]), /TWO CABLES/, 'refused: two cables into one socket');
refused(G({ i: ['IN'], o: ['OUT'], a: ['ADD'], b: ['GAIN'] }, [['i', 'L', 'a', 'a'], ['a', 0, 'b', 'in'], ['b', 0, 'a', 'b'], ['b', 0, 'o', 'L']]), /LOOP WITHOUT A DELAY/, 'refused: a loop without a delay');
refused(G({ i: ['IN'], o: ['OUT'], g: ['GAIN'] }, [['i', 'L', 'g', 'amt'], ['g', 0, 'o', 'L']]), /TAKES A CONTROL/, 'refused: a signal into a control');
refused(G({ i: ['IN'], o: ['OUT'], g: ['GAIN'] }, [['i', 'L', 'g', 'gain'], ['g', 0, 'o', 'L']]), /SOCKET THAT IS NOT THERE/, 'refused: a socket that is not there');
{
  const nodes = { i: ['IN'], o: ['OUT'] }, wires = [];
  let last = ['i', 'L'];
  for (let k = 0; k < 5; ++k) { nodes['d' + k] = ['DELAY', { max: 0.5 }]; wires.push([last[0], last[1], 'd' + k, 'in']); last = ['d' + k, 0]; }
  wires.push([last[0], last[1], 'o', 'L']);
  refused(G(nodes, wires), /FOUR DELAYS/, 'refused: five delays');
  const many = { i: ['IN'], o: ['OUT'] }, w2 = [];
  last = ['i', 'L'];
  for (let k = 0; k < 160; ++k) { many['f' + k] = ['LOWPASS']; w2.push([last[0], last[1], 'f' + k, 'in']); last = ['f' + k, 0]; }
  w2.push([last[0], last[1], 'o', 'L']);
  refused(G(many, w2), /AT MOST|OVER BUDGET|TOO LONG/, 'refused: 160 filters');
}

// ---- what it makes
{
  const r = MC.compile(thru());
  check(r.ok && r.prog.code.length === 0 && r.cost === 0, 'IN to OUT: no instructions, no cost');
  const sw = MC.compile(G({ i: ['IN'], o: ['OUT'] }, [['i', 'L', 'o', 'R'], ['i', 'R', 'o', 'L']]));
  check(sw.ok && sw.prog.code.length === 3, 'left and right crossed: through a spare register (' + MC.listing(sw.prog).join(' / ') + ')');
  const dead = MC.compile(G({ i: ['IN'], o: ['OUT'], n: ['NOISE'], f: ['LOWPASS'] }, [['i', 'L', 'o', 'L'], ['i', 'R', 'o', 'R'], ['n', 0, 'f', 'in']]));
  check(dead.ok && dead.prog.code.length === 0, 'a NOISE into a LOWPASS that goes nowhere: left out');
  const fb = MC.compile(G({ i: ['IN'], o: ['OUT'], d: ['DELAY', { secs: 0.3, max: 1 }], g: ['GAIN', { amt: 0.6 }], a: ['ADD'] },
    [['i', 'L', 'a', 'a'], ['g', 0, 'a', 'b'], ['a', 0, 'd', 'in'], ['d', 0, 'g', 'in'], ['a', 0, 'o', 'L'], ['a', 0, 'o', 'R']]));
  const names = fb.ok ? fb.prog.code.map(c => c[0]) : [];
  check(fb.ok && names.indexOf('DTAP') < names.indexOf('DWRITE') && names.lastIndexOf('DWRITE') > names.indexOf('BADD'), 'a feedback loop through a DELAY: read, then the sum, then written (' + names.join(' ') + ')');
  check(fb.ok && fb.prog.lines.length === 1 && fb.prog.lines[0] === 1, 'its line as long as its MAX');
  const v = MC.verify(fb.prog);
  check(v.ok && v.cost === fb.cost && v.cost > 0, 'the core prices it as the engine would: ' + v.cost + ' cycles');
  const echo = JSON.parse(readFileSync(ui('micro/echo.json'), 'utf8'));
  check(MC.verify(echo).ok && MC.verify(echo).cost === 139, 'the factory ECHO, verified in the core at the engine\'s price (139)');
  check(JSON.stringify(MC.PORTED.ECHO) === JSON.stringify(echo), 'the screens\' ECHO (S88Micro.PORTED, which DESIGN opens) is ui/micro/echo.json, the one held to the C++');
  check(!MC.verify(Object.assign({}, echo, { mc: 2 })).ok && !MC.verify(Object.assign({}, echo, { code: [['KSET', 2, 0, 0, 1]] })).ok, 'and refused as the engine refuses: a newer version, a write to an input');
}

// ---- native blocks: the machine's own inserts in a design (NATIVE)
{
  const fx = n => MC.NATIVES.findIndex(x => x[0] === n);
  const ph = MC.compile(G({ i: ['IN'], o: ['OUT'], n: ['NATIVE', { fx: fx('PHASER'), p1: 30 }] }, [['i', 'L', 'n', 'L'], ['i', 'R', 'n', 'R'], ['n', 'L', 'o', 'L'], ['n', 'R', 'o', 'R']]));
  check(ph.ok && ph.prog.natives && ph.prog.natives[0] === 'PHASER' && ph.prog.code.some(c => c[0] === 'NATIVE'), 'a PHASER as a native block: declared and called (' + (ph.ok ? MC.listing(ph.prog).join(' / ') : ph.error) + ')');
  check(ph.ok && ph.cost >= 164 && ph.cost < 164 + 10, 'at the PHASER\'s price, and a few moves (' + ph.cost + ')');
  check(ph.ok && MC.listing(ph.prog).some(l => /NATIVE\s+B\d+, B0, K\d+, PHASER/.test(l)), 'the listing names the block');
  const fl = MC.compile(G({ i: ['IN'], o: ['OUT'], n: ['NATIVE', { fx: fx('FILTER'), mode: 2 }] }, [['i', 'L', 'n', 'L'], ['i', 'R', 'n', 'R'], ['n', 'L', 'o', 'L'], ['n', 'R', 'o', 'R']]));
  check(fl.ok && fl.prog.natives[0] === 'FILTER:2', 'a FILTER with its mode (HIGH): FILTER:2');
  const crossed = MC.compile(G({ i: ['IN'], o: ['OUT'], n: ['NATIVE', { fx: fx('DRIVE') }] }, [['i', 'R', 'n', 'L'], ['i', 'L', 'n', 'R'], ['n', 'L', 'o', 'L'], ['n', 'R', 'o', 'R']]));
  check(crossed.ok && crossed.prog.code.filter(c => c[0] === 'BMOV').length >= 2, 'its two inputs not side by side: moved into a pair first');
  const chain = {}, wires = [];
  chain.i = ['IN']; chain.o = ['OUT'];
  let last = 'i', lo = 'L', ro = 'R';
  for (let k = 0; k < 5; ++k) { chain['n' + k] = ['NATIVE', { fx: fx('DRIVE') }]; wires.push([last, lo, 'n' + k, 'L'], [last, ro, 'n' + k, 'R']); last = 'n' + k; lo = 'L'; ro = 'R'; }
  wires.push([last, 'L', 'o', 'L'], [last, 'R', 'o', 'R']);
  refused(G(chain, wires), /FOUR MACHINE BLOCKS/, 'refused: five native blocks');
  check(!MC.verify({ mc: 1, natives: ['USER'], code: [] }).ok && !MC.verify({ mc: 1, natives: ['WOBBLE'], code: [] }).ok, 'refused as the engine refuses: a program calling USER, a block that is none');
  check(!MC.verify({ mc: 1, natives: ['PHASER'], code: [['NATIVE', 15, 0, 8, 0]] }).ok && !MC.verify({ mc: 1, natives: ['PHASER'], code: [['NATIVE', 2, 0, 8, 1]] }).ok, 'and a pair past B15, a block not declared');
}

// ---- EXPR (roadmap 5): a formula, compiled as the nodes it stands for, sounds as they do patched by hand
{
  const E = (f, more = {}, w = []) => ({ nodes: [{ id: 'i', type: 'IN', p: {} }, { id: 'o', type: 'OUT', p: {} }, { id: 'e', type: 'EXPR', f, p: {} }, ...Object.entries(more).map(([id, [type, p]]) => ({ id, type, p: p || {} }))],
    wires: [{ from: 'i', out: 'L', to: 'e', in: 'a' }, { from: 'e', out: 0, to: 'o', in: 'L' }, { from: 'e', out: 0, to: 'o', in: 'R' }, ...w.map(([from, out, to, inp]) => ({ from, out, to, in: inp }))] });
  const n = 4096, inL = new Float32Array(n), inR = new Float32Array(n);
  let seed = 7; for (let i = 0; i < n; ++i) { seed = (seed * 1103515245 + 12345) >>> 0; inL[i] = inR[i] = (seed / 4294967296 - 0.5) * 0.8 + 0.3 * Math.sin(i * 0.05); }
  const play = (g, p = [30, 70, 50, 50]) => { const r = MC.compile(g); return r.ok ? MC.machine(r.prog, 48000).run(inL, inR, p).L : null; };
  const same = (f, g, what) => { const a = play(E(f)), b = play(g); let d = a && b ? 0 : 1; if (a && b) for (let i = 0; i < n; ++i) d = Math.max(d, Math.abs(a[i] - b[i])); check(d < 1e-6, 'EXPR ' + f + ': as ' + what + ' patched (' + d.toExponential(1) + ')'); };
  same('a * 0.5', G({ i: ['IN'], o: ['OUT'], g: ['GAIN', { amt: 0.5 }] }, [['i', 'L', 'g', 'in'], ['g', 0, 'o', 'L']]), 'a GAIN');
  same('lowpass(in, 800, 2)', G({ i: ['IN'], o: ['OUT'], l: ['LOWPASS', { hz: 800, q: 2 }] }, [['i', 'L', 'l', 'in'], ['l', 0, 'o', 'L']]), 'a LOWPASS');
  same('a * (1 + lfo(5) * k2)', G({ i: ['IN'], o: ['OUT'], l: ['LFO', { hz: 5 }], k: ['KNOB', { knob: 1, lo: 0, hi: 1 }], m: ['GAIN'], one: ['NUMBER', { v: 1 }], s: ['ADD'], x: ['MULT'] },
    [['l', 0, 'm', 'in'], ['k', 0, 'm', 'amt'], ['one', 0, 's', 'a'], ['m', 0, 's', 'b'], ['i', 'L', 'x', 'a'], ['s', 0, 'x', 'b'], ['x', 0, 'o', 'L']]), 'a tremolo');
  same('drive(a - a / 2, 4) * -1', G({ i: ['IN'], o: ['OUT'], h: ['GAIN', { amt: 0.5 }], d: ['DRIVE', { drive: 4 }], g: ['GAIN', { amt: -1 }] },
    [['i', 'L', 'h', 'in'], ['h', 0, 'd', 'in'], ['d', 0, 'g', 'in'], ['g', 0, 'o', 'L']]), 'a drive (A - A / 2 is A x 0.5 in the end)');
  const lp = MC.compile(E('lowpass(a, 200 + k1 * 4000)')), deep = lp.ok && lp.prog;
  check(lp.ok && !!deep, 'a knob steering a filter in a formula compiles (' + (lp.ok ? lp.cost : lp.error) + ')');
  const two = E('a * b', { n: ['NOISE'] }, [['n', 0, 'e', 'b']]);
  const ring = play(two), none = play(E('a * b'));
  check(!!ring && ring.some(x => Math.abs(x) > 0.01) && !!none && none.every(x => x === 0), 'A times B: a ring modulator with NOISE in B; nothing in B is 0, silence');
  for (const [f, why] of [['foo(a)', /NO FUNCTION CALLED FOO/], ['a +', /STOPS SHORT/], ['a * x', /NO NAME X/], ['a / k1', /DIVIDE ONLY BY A NUMBER/], ['lowpass()', /WANTS 1/], ['clip(a, k1)', /LEVEL IS A NUMBER/], ['(a', /\) WANTED/], ['a $ 2', /WHAT IS \$/], ['', /EMPTY/]])
    refused(E(f), why, 'refused: the formula "' + f + '"');
  const blk = G({ i: ['IN'], o: ['OUT'], b: ['BLOCK', { K1: 1 }] }, [['i', 'L', 'b', 'L'], ['b', 'L', 'o', 'L']]);
  blk.nodes[2].block = { name: 'HALF', graph: E('a * k1 * 0.5') };
  const inBlock = play(blk), half = play(E('a * 0.5'));
  check(!!inBlock && !!half && inBlock.every((x, i) => Math.abs(x - half[i]) < 1e-6), 'a formula inside a block, its K1 turned by the block: as written out');
}

// ---- through the engine: a song with compiled USER inserts
const require = createRequire(import.meta.url);
const S88Engine = require(ui('s88engine.js'));
const sr = 48000, block = 128, secs = 2.5;
async function render(song) {
  const m = await S88Engine({ wasmBinary: readFileSync(ui('s88engine.wasm')), print() {}, printErr() {} });
  const str = s => { const n = m.lengthBytesUTF8(s) + 1, p = m._malloc(n); m.stringToUTF8(s, p, n); return p; };
  const load = (f, file) => { const j = str(readFileSync(ui(file + '.json'), 'utf8')), b = readFileSync(ui(file + '.wav')), p = m._malloc(b.length); m.HEAPU8.set(b, p); f(j, p, b.length); m._free(j); m._free(p); };
  m._s88_init(sr, block);
  load(m._s88_load_library, 'samples');
  load(m._s88_load_tables, 'tables');
  const call = (cmd, ...args) => { const a = str(cmd), b = str(JSON.stringify(args)); m._s88_call(a, b); m._free(a); m._free(b); };
  call('setSong', JSON.stringify(song));
  call('transport', { mode: 'PATTERN' });
  call('play');
  const out = new Float32Array(secs * sr * 2);
  for (let done = 0, k = 0; done < secs * sr; done += block) {
    m._s88_process(block);
    const L = m.HEAPF32.subarray(m._s88_out_left() >> 2, (m._s88_out_left() >> 2) + block), R = m.HEAPF32.subarray(m._s88_out_right() >> 2, (m._s88_out_right() >> 2) + block);
    for (let i = 0; i < block; ++i) { out[k++] = L[i]; out[k++] = R[i]; }
  }
  return out;
}
const base = JSON.parse(readFileSync(ui('songs/acid-jam.json'), 'utf8'));
const withUser = (graph, p = [50, 50, 50, 50]) => {
  const s = JSON.parse(JSON.stringify(base)), c = MC.compile(graph);
  if (!c.ok) throw new Error(c.error);
  s.micro = [c.prog];
  s.tracks.forEach(t => { t.inserts = [...(t.inserts || []), { on: 1, type: 'USER', prog: 0, p, mix: 100 }].slice(-3); });
  return s;
};
const rms = (x, from) => { let e = 0; for (let i = from * 2; i < x.length; ++i) e += x[i] * x[i]; return Math.sqrt(e / (x.length - from * 2)); };
const plain = await render(base);
const same = await render(withUser(thru()));
check(plain.every((x, i) => x === same[i]) && rms(plain, 0) > 0.01, 'IN to OUT on every track: ACID JAM bit for bit as without it');
const silent = await render(withUser(G({ i: ['IN'], o: ['OUT'], g: ['GAIN', { amt: 0 }], h: ['GAIN', { amt: 0 }] }, [['i', 'L', 'g', 'in'], ['i', 'R', 'h', 'in'], ['g', 0, 'o', 'L'], ['h', 0, 'o', 'R']])));
const db = x => (20 * Math.log10(x + 1e-12)).toFixed(1);
check(rms(silent, sr / 2) < rms(plain, sr / 2) * 0.01, 'a GAIN of 0 on every track: silence (' + db(rms(silent, sr / 2)) + ' dB against ' + db(rms(plain, sr / 2)) + ')');
const dark = await render(withUser(G({ i: ['IN'], o: ['OUT'], k: ['KNOB', { knob: 0, lo: 100, hi: 10000, curve: 1 }], l: ['LOWPASS'], r: ['LOWPASS'] },
  [['k', 0, 'l', 'hz'], ['k', 0, 'r', 'hz'], ['i', 'L', 'l', 'in'], ['i', 'R', 'r', 'in'], ['l', 0, 'o', 'L'], ['r', 0, 'o', 'R']]), [0, 50, 50, 50]));
let d = 0; for (let i = 0; i < plain.length; ++i) d = Math.max(d, Math.abs(plain[i] - dark[i]));
check(d > 0.05 && rms(dark, sr / 2) < rms(plain, sr / 2), 'a LOWPASS at 100 Hz (KNOB 1 at 0): darker and quieter (' + db(rms(dark, sr / 2)) + ' dB)');
const nat = G({ i: ['IN'], o: ['OUT'], n: ['NATIVE', { fx: MC.NATIVES.findIndex(x => x[0] === 'FILTER'), mode: 2, p1: 90, p2: 20, p3: 0 }] },
  [['i', 'L', 'n', 'L'], ['i', 'R', 'n', 'R'], ['n', 'L', 'o', 'L'], ['n', 'R', 'o', 'R']]);
const high = await render(withUser(nat));
d = 0; for (let i = 0; i < plain.length; ++i) d = Math.max(d, Math.abs(plain[i] - high[i]));
check(d > 0.05 && rms(high, sr / 2) < rms(plain, sr / 2), 'the machine\'s FILTER, HIGH at 90, as a native block on every track: thinner and quieter (' + db(rms(high, sr / 2)) + ' dB)');
const again = await render(withUser(nat));
check(high.every((x, i) => x === again[i]), 'and the same, bit for bit, played again');
process.exit(failures ? 1 : 0);
