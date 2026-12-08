// The browser's engine against the plugin's (ENGINE-REVIEW change 9): the same song through the same C API, natively
// (tests/s88rawrender.cpp) and in WebAssembly (ui/s88engine.wasm), and the largest difference between them. They are
// not bit for bit. Measured 2026-12-08: an empty song is bit for bit; the demos differ from their first notes by
// -52 to -61 dBFS at worst, steady, not growing. arm64's fused multiply-adds (-ffp-contract=on, stated in
// CMakeLists.txt and wasm/build.sh) are part of it (with them off the first difference comes 440 samples later), but
// not most of it: something else (a libm function a last bit apart that then crosses a threshold: a table index, a
// noise clock, an envelope stage) flips a step. Found (ENGINE-REVIEW 7): macOS's libm and emscripten's musl differ in
// the last bit of every transcendental function; one maths library for both builds would make them agree. Until that is found the test holds
// what we have, within -45 dBFS, so a gross break (a rate, a feature missing from one build) still fails.
//   node tests/wasm_vs_native.mjs <path to s88rawrender>
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ui = f => join(root, 'ui', f);
const require = createRequire(import.meta.url);
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };
const native = process.argv[2];
const secs = 8, sr = 48000, block = 128;

for (const song of ['river.json', 'acid-jam.json', 'choir.json']) {
  const path = ui('songs/' + song);
  const nat = new Float32Array(execFileSync(native, [join(root, 'ui'), path, String(secs)], { maxBuffer: 1 << 28 }).buffer.slice(0));
  const S88Engine = require(ui('s88engine.js'));
  const m = await S88Engine({ wasmBinary: readFileSync(ui('s88engine.wasm')), print() {}, printErr() {} });
  const str = s => { const n = m.lengthBytesUTF8(s) + 1, p = m._malloc(n); m.stringToUTF8(s, p, n); return p; };
  const load = (f, file) => { const j = str(readFileSync(ui(file + '.json'), 'utf8')), b = readFileSync(ui(file + '.wav')), p = m._malloc(b.length); m.HEAPU8.set(b, p); f(j, p, b.length); m._free(j); m._free(p); };
  m._s88_init(sr, block);
  load(m._s88_load_library, 'samples');
  load(m._s88_load_tables, 'tables');
  const call = (cmd, ...args) => { const a = str(cmd), b = str(JSON.stringify(args)); m._s88_call(a, b); m._free(a); m._free(b); };
  call('setSong', readFileSync(path, 'utf8'));
  call('transport', { mode: 'PATTERN' });
  call('play');
  let worst = 0, peak = 0, k = 0;
  for (let done = 0; done < secs * sr; done += block) {
    m._s88_process(block);
    const L = m.HEAPF32.subarray(m._s88_out_left() >> 2, (m._s88_out_left() >> 2) + block), R = m.HEAPF32.subarray(m._s88_out_right() >> 2, (m._s88_out_right() >> 2) + block);
    for (let i = 0; i < block; ++i, k += 2) {
      worst = Math.max(worst, Math.abs(L[i] - nat[k]), Math.abs(R[i] - nat[k + 1]));
      peak = Math.max(peak, Math.abs(nat[k]));
    }
  }
  const db = worst > 0 ? 20 * Math.log10(worst) : -Infinity;
  check(peak > 0.01 && k === nat.length, `${song}: native and wasm both rendered ${secs} s (peak ${peak.toFixed(2)})`);
  check(db < -45, `${song}: the browser's engine within ${db.toFixed(1)} dBFS of the plugin's (under -45; the goal -90)`);
}
process.exit(failures ? 1 : 0);
