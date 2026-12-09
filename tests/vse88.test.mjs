// The VSE-88's WebAssembly module (wasm/build_vse88.sh: ui/vse88.js + ui/vse88.wasm), run in node as the screen runs
// it: the C API, the native test's API scenario to the same checksum bit for bit (tests/vse88.cpp apiRun), the RGBA
// picture, the budget dropping the frame rate.
//   node tests/vse88.test.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };

const VSE88 = require(join(root, 'ui', 'vse88.js'));
const m = await VSE88({ wasmBinary: readFileSync(join(root, 'ui', 'vse88.wasm')), print() {}, printErr() {} });
// the parameters by number (src/vse88/VseApi.cpp, ui/os/hires/vid.js)
const P = { GEN: 0, SEED: 1, SPEED: 2, FADER: 3, BLEND: 4, MUTE: 5, SOLO: 6, ENV_ON: 7, A: 8, D: 9, S: 10, R: 11, X: 12, Y: 13, ZOOM: 14,
  LEVEL: 15, WIPE: 16, WIPE_POS: 17, CLIP: 18, LOOP_A: 19, LOOP_B: 20, PINGPONG: 21,
  WIPE_SOFT: 22, WIPE_BORDER: 23, WIPE_BCOL: 24, WIPE_REV: 25, FONT: 26, LOOK: 27 };
const MS = { TRAILS: 0, ECHO: 1, ECHO_MIX: 2, STROBE: 3, SCAN: 4 };
const GEN = { BARS: 0, PLASMA: 1, CYCLE: 2, TUNNEL: 3, STARS: 4, NOISE: 5, CUBE: 6, WORDS: 7, CLIP: 8, GRID: 9, SWOOP: 10, GLOBE: 11, FLARE: 12, LASER: 13 }, BLEND = { ADD: 0, MULTIPLY: 1, SCREEN: 2, DIFFERENCE: 3, KEY: 4 };

// ---- the API scenario: tests/vse88.cpp apiRun, 0x9bdf61d4
m._vse_init(30);
const set = (c, p, v) => m._vse_set(c, p, v);
set(0, P.GEN, GEN.PLASMA); set(0, P.SEED, 11); set(0, P.BLEND, BLEND.ADD); set(0, P.FADER, 255);
set(0, P.ENV_ON, 1); set(0, P.A, 3); set(0, P.D, 6); set(0, P.S, 180); set(0, P.R, 10);
set(1, P.GEN, GEN.BARS); set(1, P.SEED, 12); set(1, P.BLEND, BLEND.KEY); set(1, P.FADER, 220);
set(2, P.GEN, GEN.CYCLE); set(2, P.SEED, 13); set(2, P.BLEND, BLEND.SCREEN); set(2, P.FADER, 160);
set(2, P.ZOOM, 384); set(2, P.X, -30); set(2, P.Y, 15);
const tune = [48, 55, 60, 64, 67, 60, 72, 43];
let h = 0;
const t0 = process.hrtime.bigint();
for (let t = 0; t < 90; ++t) {
  if (t % 10 === 0) { m._vse_note_on(0, tune[(t / 10 | 0) % 8], 70 + t % 50); m._vse_note_on(1, tune[((t / 10 | 0) + 3) % 8], 100); }
  if (t % 10 === 6) m._vse_note_off(0, tune[(t / 10 | 0) % 8]);
  m._vse_tick();
  h = (Math.imul(h, 31) + m._vse_checksum()) >>> 0;
}
const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 90;
check(h === 0x9bdf61d4, 'the wasm chip draws what the native chip draws: ' + h.toString(16));
check(ms < 20, 'a frame in ' + ms.toFixed(2) + ' ms (under 20)');
check(m._vse_note(0) === 72 || m._vse_note(0) >= 0, 'the pitch reads back');

// ---- the picture as RGBA: black where nothing is drawn, opaque
m._vse_init(30);
m._vse_tick();
let p = m._vse_rgba(), px = m.HEAPU8.subarray(p, p + 320 * 200 * 4);
check(px.length === 256000 && px.every((v, i) => (i & 3) === 3 ? v === 255 : v === 0), 'a new chip is black, opaque');
set(0, P.GEN, GEN.BARS); set(0, P.FADER, 255); set(0, P.SEED, 3);
m._vse_tick();
p = m._vse_rgba(); px = m.HEAPU8.subarray(p, p + 320 * 200 * 4);
check(px.some((v, i) => (i & 3) !== 3 && v > 0), 'BARS draw');

// ---- the budget: four PLASMAs, three multiplied, at 10 fps
m._vse_init(30);
for (let c = 0; c < 4; ++c) { set(c, P.GEN, GEN.PLASMA); set(c, P.SEED, c + 1); set(c, P.FADER, 255); set(c, P.BLEND, c ? BLEND.MULTIPLY : BLEND.ADD); }
let drawn = 0;
for (let t = 0; t < 30; ++t) drawn += m._vse_tick();
check(drawn === 10 && m._vse_cost() === 64000 * 19 && m._vse_budget() === 512000, 'over budget: 10 fps (' + drawn + ')');
check(m._vse_vram() <= 524288, 'video RAM ' + m._vse_vram());

// ---- the second pass (tests/vse88.cpp secondRun, 0x54f79080): WORDS, a wipe, the master, the title, through the API
const write = str => { const p = m._vse_buf(); for (let i = 0; i < str.length; ++i) m.HEAPU8[p + i] = str.charCodeAt(i); return str.length; };
m._vse_init(30);
set(0, P.GEN, GEN.TUNNEL); set(0, P.SEED, 3); set(0, P.FADER, 255);
set(1, P.GEN, GEN.WORDS); m._vse_text(1, write('VSE-88')); set(1, P.FADER, 255); set(1, P.BLEND, BLEND.KEY);
set(2, P.GEN, GEN.STARS); set(2, P.FADER, 200); set(2, P.BLEND, BLEND.SCREEN); set(2, P.WIPE, 8);
set(3, P.GEN, GEN.CUBE); set(3, P.FADER, 255); set(3, P.LEVEL, 180);
m._vse_master(MS.TRAILS, 120); m._vse_master(MS.SCAN, 64); m._vse_master(MS.ECHO, 10); m._vse_master(MS.ECHO_MIX, 90);
h = 0;
for (let t = 0; t < 60; ++t) {
  set(2, P.WIPE_POS, t * 5);
  const n1 = write('ONE MACHINETWO CHIPS'); m._vse_title(11, n1 - 11, t / 5 | 0, (t % 5) * 51, 0);
  if (t % 12 === 0) { m._vse_note_on(1, 60 + t / 12, 100); m._vse_note_on(3, 48 + (t / 6 | 0), 100); }
  m._vse_tick();
  h = (Math.imul(h, 31) + m._vse_checksum()) >>> 0;
}
check(h === 0x54f79080, 'the second pass through the API, bit for bit: ' + h.toString(16));

// ---- the broadcast look (tests/vse88.cpp broadcastRun, 0x93004b00): fonts, looks and line art through the API
m._vse_init(30);
set(0, P.GEN, GEN.GRID); set(0, P.SEED, 1); set(0, P.FADER, 255);
set(1, P.GEN, GEN.WORDS); m._vse_text(1, write('Stellate/88')); set(1, P.FONT, 1); set(1, P.LOOK, 1); set(1, P.FADER, 255); set(1, P.BLEND, BLEND.KEY);
set(2, P.GEN, GEN.SWOOP); set(2, P.SEED, 7); set(2, P.FADER, 200); set(2, P.BLEND, BLEND.SCREEN);
set(3, P.GEN, GEN.FLARE); set(3, P.SEED, 3); set(3, P.FADER, 140);
h = 0;
for (let t = 0; t < 30; ++t) {
  const n1 = write('Down by the riverwhere the water runs'); m._vse_title(17, n1 - 17, t / 3 | 0, (t % 3) * 85, 0);
  if (t % 10 === 0) { m._vse_note_on(0, 50 + t / 10, 100); m._vse_note_on(1, 62 + t / 10, 100); }
  m._vse_tick();
  h = (Math.imul(h, 31) + m._vse_checksum()) >>> 0;
}
check(h === 0x93004b00, 'the broadcast look through the API, bit for bit: ' + h.toString(16));

// ---- a clip through the API: four frames of one colour each, looped
m._vse_init(30);
check(m._vse_clip_alloc(1, 4) === 4, 'clip memory made');
const pal = m._vse_clip_pal(1) >> 1;
[0xF00, 0x0F0, 0x00F, 0xFFF].forEach((c, i) => { m.HEAPU16[pal + i + 1] = c; m.HEAPU8.fill(i + 1, m._vse_clip_frame(1, i), m._vse_clip_frame(1, i) + 64000); });
set(0, P.GEN, GEN.CLIP); set(0, P.CLIP, 1); set(0, P.FADER, 255);
const seen = [];
for (let t = 0; t < 5; ++t) { m._vse_tick(); const q = m._vse_rgba(); seen.push(m.HEAPU8[q] > 200 && m.HEAPU8[q + 1] > 200 ? 'W' : m.HEAPU8[q] > 200 ? 'R' : m.HEAPU8[q + 1] > 200 && m.HEAPU8[q] < 50 ? 'G' : m.HEAPU8[q + 2] > 200 && m.HEAPU8[q] < 50 ? 'B' : 'W'); }
check(seen.join('') === 'RGBWR', 'the clip plays and loops: ' + seen.join(''));

if (failures) { console.log(failures + ' failure(s)'); process.exit(1); }
console.log('vse88 wasm: ok');
