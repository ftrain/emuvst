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
  WIPE_SOFT: 22, WIPE_BORDER: 23, WIPE_BCOL: 24, WIPE_REV: 25, FONT: 26, LOOK: 27, K0: 28, ROT_X: 36, ROT_Y: 37, ROT_Z: 38, EYE: 39 };
const MS = { TRAILS: 0, ECHO: 1, ECHO_MIX: 2, STROBE: 3, SCAN: 4, PULSE: 5, TEMPO: 6 };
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

// ---- colour cycling and the DVE (tests/vse88.cpp paintRun, 0xf5944af9): a clip whose palette cycles, two ranges (one
// by the beat at the master's TEMPO), turned in depth over a PLASMA tipped back, through the API
m._vse_init(30);
check(m._vse_clip_alloc(3, 3) === 3, 'clip memory made for PAINT\'s picture');
{ const pp = m._vse_clip_pal(3) >> 1; for (let i = 0; i < 256; ++i) m.HEAPU16[pp + i] = i ? (i * 97 + 31) & 0xFFF : 0; }
for (let f = 0; f < 3; ++f) { const q = m._vse_clip_frame(3, f); for (let y = 0; y < 200; ++y) for (let x = 0; x < 320; ++x) m.HEAPU8[q + y * 320 + x] = ((Math.floor(x / 10) + Math.floor(y / 10) + f) % 3) ? 0 : 1 + (x + y) % 64; }
m._vse_clip_cycle_clear(3); m._vse_clip_cycle_add(3, 1, 32, 12, 0, 0, 1); m._vse_clip_cycle_add(3, 20, 64, 3, 1, 1, 1);
check(m._vse_clip_cycles(3) === 2, 'two ranges cycling');
m._vse_master(MS.TEMPO, 13000);
set(0, P.GEN, GEN.PLASMA); set(0, P.SEED, 5); set(0, P.FADER, 255); set(0, P.ROT_X, 960); set(0, P.EYE, 300);
set(1, P.GEN, GEN.CLIP); set(1, P.CLIP, 3); set(1, P.FADER, 255); set(1, P.BLEND, BLEND.KEY); set(1, P.SPEED, 32); set(1, P.X, 20); set(1, P.Y, -10); set(1, P.ZOOM, 200);
h = 0;
for (let t = 0; t < 45; ++t) {
  set(1, P.ROT_Y, t * 9); set(1, P.ROT_Z, t * 5);
  if (t % 15 === 0) m._vse_note_on(1, 60, 100);
  m._vse_tick();
  h = (Math.imul(h, 31) + m._vse_checksum()) >>> 0;
}
check(h === 0xf5944af9, 'the cycling and the DVE through the API, bit for bit: ' + h.toString(16));

// ---- colour cycling is the rule (docs 43.18), PAINT's own twin (os/app/paint-palette.js, PT.cycleAt): the ranges in order, each live one (on,
// rate > 0, two entries or more) turned by s = steps mod n, steps = floor(t rate / fps) or by the beat
// floor(t tempo rate / (6000 fps)), t the frame period from the chip's start; entry a + i shows a + ((i - s) mod n)
// forward, a + ((i + s) mod n) reversed. A frame of every index, ADD over black, read back each frame
{
  const cyclePal = require(join(root, 'ui', 'os', 'app', 'paint-palette.js')).cycleAt; // (PAINT's twin, PT.cycleAt)
  const g8 = c4 => { const c5 = (c4 << 1) | (c4 >> 3); return (c5 << 3) | (c5 >> 2); };
  let r = 777; const rnd = n => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) % n; };
  let bad = 0, first = '', frames = 0;
  for (let trial = 0; trial < 12; ++trial) {
    const fps = trial & 1 ? 25 : 30, tempo = 6000 + rnd(14001), pal = Array.from({ length: 256 }, () => 1 + rnd(4095));
    const ranges = Array.from({ length: 1 + rnd(4) }, () => ({ lo: rnd(256), hi: rnd(256), rate: rnd(5) ? 1 + rnd(60) : 0, beat: rnd(2), rev: rnd(2), on: rnd(6) ? 1 : 0 }));
    if (trial === 0) ranges.splice(0, ranges.length, { lo: 10, hi: 13, rate: 6, beat: 0, rev: 0, on: 1 }, { lo: 12, hi: 40, rate: 2, beat: 1, rev: 1, on: 1 });
    m._vse_init(fps); m._vse_clip_alloc(4, 1); m._vse_master(MS.TEMPO, tempo);
    const pp = m._vse_clip_pal(4) >> 1, q = m._vse_clip_frame(4, 0);
    for (let i = 0; i < 256; ++i) m.HEAPU16[pp + i] = pal[i];
    for (let i = 0; i < 64000; ++i) m.HEAPU8[q + i] = i & 255;
    m._vse_clip_cycle_clear(4); for (const c of ranges) m._vse_clip_cycle_add(4, c.lo, c.hi, c.rate, c.beat, c.rev, c.on);
    set(0, P.GEN, GEN.CLIP); set(0, P.CLIP, 4); set(0, P.FADER, 255); set(0, P.BLEND, BLEND.ADD);
    for (let t = 0; t < 70; ++t) {
      const drew = m._vse_tick(), o = m._vse_rgba(), want = cyclePal(pal, ranges, t, fps, tempo); ++frames;
      for (let k = 0; k < 256; ++k) {
        const c = want[k];
        if (!drew || m.HEAPU8[o + k * 4] !== g8((c >> 8) & 15) || m.HEAPU8[o + k * 4 + 1] !== g8((c >> 4) & 15) || m.HEAPU8[o + k * 4 + 2] !== g8(c & 15)) { ++bad; if (!first) first = 'trial ' + trial + ' frame ' + t + ' entry ' + k + (drew ? '' : ' not drawn'); break; }
      }
    }
  }
  check(!bad, 'colour cycling is the rule, ' + frames + ' frames of 256 entries' + (first ? ': ' + first : ''));
}

// ---- the DVE on a channel is PAINT's DVE (os/app/dve.js DV.stamp), pixel for pixel: a clip's one frame turned, the
// frame the brush with its handle at its centre, posed at the picture's centre moved by X and Y. KEY over black is
// DV.stamp's MATTE (index 0 left out); ADD over black, colour 0 not black, is its REPLACE (every pixel it reaches)
{
  const DV = require(join(root, 'ui', 'os', 'app', 'dve.js')), RA = require(join(root, 'ui', 'os', 'app', 'raster.js'));
  const br = { w: 320, h: 200, px: new Uint8Array(64000), ox: 160, oy: 100, key: 0 };
  for (let y = 0; y < 200; ++y) for (let x = 0; x < 320; ++x) br.px[y * 320 + x] = ((x >> 3) + (y >> 3)) % 5 ? 1 + (x * 7 + y * 3) % 200 : 0;
  const pal = Array.from({ length: 256 }, (_, i) => (i * 37 + 0x111) & 0xFFF);
  const g8 = c4 => { const c5 = (c4 << 1) | (c4 >> 3); return (c5 << 3) | (c5 >> 2); };
  // poses: [ROT X, ROT Y, ROT Z (1024ths), X, Y, EYE]; a quarter turn about Z, tips, turns, the mirror, edge on, a
  // corner behind the eye, and some at random
  const poses = [[0, 0, 256, 0, 0, 256], [100, 0, 0, 0, 0, 256], [0, 150, 0, 30, -20, 256], [60, 1024 - 90, 33, -40, 25, 180], [400, 0, 0, 0, 0, 64],
    [0, 512, 0, 0, 0, 256], [700, 300, 900, 10, 10, 1024], [0, 256, 0, 0, 0, 256], [0, 0, 512, -300, 150, 256]];
  let r = 12345; const rnd = n => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) % n; };
  for (let k = 0; k < 12; ++k) poses.push([rnd(1024), rnd(1024), rnd(1024), rnd(161) - 80, rnd(101) - 50, 64 + rnd(961)]);
  for (const [blend, mode] of [['KEY', 'MATTE'], ['ADD', 'REPLACE']]) {
    m._vse_init(30); m._vse_clip_alloc(2, 1);
    const pp = m._vse_clip_pal(2) >> 1, q = m._vse_clip_frame(2, 0);
    pal[0] = blend === 'ADD' ? 0x123 : 0;
    for (let i = 0; i < 256; ++i) m.HEAPU16[pp + i] = pal[i];
    m.HEAPU8.set(br.px, q);
    set(0, P.GEN, GEN.CLIP); set(0, P.CLIP, 2); set(0, P.FADER, 255); set(0, P.BLEND, BLEND[blend]);
    let bad = 0, lit = 0, first = '';
    for (const [ax, ay, az, x, y, eye] of poses) {
      set(0, P.ROT_X, ax); set(0, P.ROT_Y, ay); set(0, P.ROT_Z, az); set(0, P.X, x); set(0, P.Y, y); set(0, P.EYE, eye);
      const drew = m._vse_tick(), o = m._vse_rgba(), chip = m.HEAPU8.subarray(o, o + 256000);
      const b = RA.make(320, 200, 255); DV.stamp(b, br, { x: 160 + x, y: 100 + y, ax, ay, az }, { eye, mode });
      let off = 0;
      for (let i = 0; i < 64000; ++i) {
        const k = b.px[i], c = k === 255 ? -1 : pal[k], want = c < 0 ? [0, 0, 0] : [g8((c >> 8) & 15), g8((c >> 4) & 15), g8(c & 15)];
        if (c > 0) ++lit;
        if (chip[i * 4] !== want[0] || chip[i * 4 + 1] !== want[1] || chip[i * 4 + 2] !== want[2]) ++off;
      }
      if (off || !drew) { ++bad; if (!first) first = [ax, ay, az, x, y, eye].join(',') + ': ' + off + ' pixels' + (drew ? '' : ', not drawn'); }
    }
    check(!bad && lit > 100000, blend + ' over black is DV.stamp\'s ' + mode + ', ' + poses.length + ' poses pixel for pixel (' + lit + ' lit)' + (first ? ': ' + first : ''));
  }
}

// ---- PAINT's TEXT (43.18): one line of the type ROM as a coverage mask, the picture's size, its left 8 px in, its
// baseline at size * 5 / 4 + 4, its width; the same mask for the same words; the PIXEL face (3) in whole cells
{
  m._vse_size(0); m._vse_init(30);
  const put = s => { const p = m._vse_buf(); for (let i = 0; i < s.length; ++i) m.HEAPU8[p + i] = s.charCodeAt(i); return s.length; };
  const type = (font, size, s) => { const p = m._vse_type(font, size, put(s)); return { mask: m.HEAPU8.slice(p, p + 64000), width: m._vse_type_w() }; };
  const box = mk => { let x0 = 320, x1 = -1, y0 = 200, y1 = -1; for (let i = 0; i < 64000; ++i) if (mk[i] >= 128) { const x = i % 320, y = (i / 320) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
  const a = type(0, 40, 'HELLO'), [x0, y0, x1, y1] = box(a.mask), base = 40 * 5 / 4 + 4;
  check(x0 >= 8 && x0 <= 12 && y1 <= base + 2 && y1 >= base - 2 && base - y0 >= 38 && base - y0 <= 42 && a.width >= x1 && a.width <= x1 + 12,
    'TEXT: HELLO in SANS at 40: from ' + x0 + ',' + y0 + ' to ' + x1 + ',' + y1 + ', its caps on the baseline at ' + base + ', ' + a.width + ' px wide');
  check(Buffer.compare(Buffer.from(type(0, 40, 'HELLO').mask), Buffer.from(a.mask)) === 0, 'TEXT: the same mask again');
  const p = type(3, 21, 'A'); let cells = true; for (let i = 0; i < 64000; ++i) if (p.mask[i] !== 0 && p.mask[i] !== 255) cells = false;
  const [px0, py0, px1, py1] = box(p.mask);
  check(cells && px1 - px0 + 1 === 15 && py1 - py0 + 1 === 21, 'TEXT: PIXEL at 21 is the 5x7 letters three to a dot: ' + (px1 - px0 + 1) + ' x ' + (py1 - py0 + 1));
  const hi = box(type(0, 40, 'HI').mask), big = box(type(0, 80, 'HI').mask); check(big[2] - big[0] > 1.8 * (hi[2] - hi[0]) && big[3] - big[1] > 1.8 * (hi[3] - hi[1]), 'TEXT: twice the size, twice as big');
  const cart = type(8, 40, 'HELLO'); check(box(cart.mask)[2] > 8 && Buffer.compare(Buffer.from(cart.mask), Buffer.from(a.mask)) !== 0, 'TEXT: a cartridge face, its own letters');
}

// ---- the pixel microcode (43.20): the core's table, interpreter and compiler (ui/os/core/micro-pix.js) held to the chip's
{
  globalThis.window = globalThis.window || {};
  new Function(readFileSync(join(root, 'ui', 'os', 'core', 'micro-pix.js'), 'utf8'))();
  const X = globalThis.window.S88Pix;
  const ops = /enum PixOp : uint8_t \{([^}]*)\}/.exec(readFileSync(join(root, 'src', 'vse88', 'Pix.h'), 'utf8'))[1].split(',').map(t => t.trim().replace(/^PX_/, '')).filter(t => t && t !== 'PIX_OPS');
  check(JSON.stringify(ops) === JSON.stringify(X.OPS.map(o => o[0])), 'the instructions are the chip\'s, in its order: ' + ops.join(' '));
  const ib = () => m._vse_ibuf() >> 2;
  const put = p => { const w = X.encode(p); m.HEAP32.set(w, ib()); return w.length; };
  // random programs: every pixel the core gets, the chip gets (arithmetic, shifts, wrapping, the shapes)
  let seed = 7; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  let same = 0, all = 0;
  const pure = X.OPS.map((o, i) => i).filter(i => !['READ', 'WIPE', 'IN'].includes(X.OPS[i][0]));
  for (let k = 0; k < 300; ++k) {
    const px = [[1, 1, 0, 0, 0], [1, 2, 0, 0, 1], [1, 3, 0, 0, 2], [0, 4, 0, 0, rnd(2) ? rnd(70000) - 35000 : (rnd(65536) << 16) | rnd(65536)]];
    for (let j = 0; j < 12; ++j) { const op = pure[rnd(pure.length)], o = X.OPS[op][1]; px.push([op, rnd(8), rnd(8), rnd(8), o === 's' ? rnd(32) : o === 'r' ? rnd(8) : o === 'n' ? rnd(1 << 30) - (1 << 29) : 0]); }
    const p = { kind: 'GEN', pal: 0, px };
    if (!X.verify(p).ok) continue;
    const n = put(p);
    for (const [x, y, t] of [[0, 0, 0], [319, 199, 5], [17, 91, 1000], [160, 100, 77]]) { ++all; if (m._vse_pix_eval(n, x, y, t) === X.run(p, { t }, x, y)) ++same; }
  }
  check(all > 1000 && same === all, 'random programs: every pixel the same in the core and the chip (' + same + ' of ' + all + ')');
  check(m._vse_pix_eval(put({ kind: 'GEN', px: [[X.OPS.findIndex(o => o[0] === 'READ'), 0, 0, 0, 0]] }), 0, 0, 0) === -999999 && !X.verify({ kind: 'GEN', px: [[23, 0, 0, 0, 0]] }).ok, 'both refuse a source that reads the picture');
  // a channel given a program: its slot by kind; the wrong kind refused
  const own = (name, kind) => { const r = X.compile((kind === 'GEN' ? X.GEN_OWN : X.FX_OWN)[name].graph, name); return r; };
  for (const nm of Object.keys(X.FX_OWN)) { const r = own(nm, 'FX'); check(r.ok && r.prog.kind === 'FX', nm + ' compiles to an effect: ' + (r.error || r.cost + ' cycles a pixel, ' + r.prog.px.length + ' steps')); }
  for (const nm of Object.keys(X.GEN_OWN)) { const r = own(nm, 'GEN'); check(r.ok && r.prog.kind === 'GEN', nm + ' compiles to a source: ' + (r.error || r.cost + ' cycles a pixel')); }
  // the machine's own, through the chip, to the same picture as its C++: the clip's MIRROR, FLIP, KALEIDOSCOPE
  const frame = new Uint8Array(64000); for (let i = 0; i < 64000; ++i) frame[i] = (Math.imul(i, 2654435761) >>> 24) & 63;
  const runClip = (look, prog) => {
    m._vse_init(30); m._vse_clip_alloc(0, 1);
    const pal = m._vse_clip_pal(0) >> 1; for (let k = 0; k < 256; ++k) m.HEAPU16[pal + k] = (k * 73) & 0xFFF;
    m.HEAPU8.set(frame, m._vse_clip_frame(0, 0));
    set(0, P.GEN, GEN.CLIP); set(0, P.FADER, 255); set(0, P.K0, look);
    if (prog) check(m._vse_prog(0, 1, put(prog)) === 1, 'the effect taken');
    m._vse_tick(); return m._vse_checksum();
  };
  [['MIRROR', 1], ['FLIP', 2], ['KALEIDOSCOPE', 3]].forEach(([nm, look]) => check(runClip(look, null) === runClip(0, own(nm, 'FX').prog), nm + ' in microcode is the clip\'s MIRROR ' + look + ', pixel for pixel'));
  // CYCLE's rings, through the chip: the same pictures as CYCLE with its RINGS set, frame after frame
  const runGen = (user) => {
    m._vse_init(30);
    set(0, P.FADER, 255); set(0, P.SEED, 5); set(0, P.K0, 4); set(0, P.SPEED, 80);
    if (user) { set(0, P.GEN, 14); check(m._vse_prog(0, 0, put(own('CYCLE', 'GEN').prog)) === 1, 'the source taken'); } else set(0, P.GEN, GEN.CYCLE);
    let hh = 0; for (let t = 0; t < 12; ++t) { m._vse_tick(); hh = (Math.imul(hh, 31) + m._vse_checksum()) >>> 0; }
    return hh;
  };
  check(runGen(false) === runGen(true), 'CYCLE in microcode is CYCLE\'s rings, twelve frames');
  check(m._vse_prog(0, 0, put(own('MIRROR', 'FX').prog)) === 0 && m._vse_prog(0, 2, put({ kind: 'WIPE', px: [[1, 0, 0, 0, 2]] })) === 0, 'a slot takes its own kind alone, and a wipe reads no time');
  // a USER wipe of the ROM's, as the ROM's
  const runWipe = (w, prog) => { m._vse_init(30); set(0, P.GEN, GEN.PLASMA); set(0, P.FADER, 255); set(0, P.WIPE_POS, 128); if (prog) m._vse_prog(0, 2, put(prog)); set(0, P.WIPE, w); m._vse_tick(); return m._vse_checksum(); };
  const r9 = X.compile({ nodes: [{ id: 'w', type: 'WIPE', x: 0, y: 0, p: { wipe: 9 } }, { id: 'o', type: 'OUT', x: 0, y: 0 }], wires: [{ from: 'w', out: 'v', to: 'o', in: 'v' }] }, 'IRIS', 'WIPE');
  check(r9.ok && runWipe(-2, r9.prog) === runWipe(9, null), 'a USER wipe of the ROM\'s IRIS OUT is the ROM\'s');
  // the compiler's refusals, in words
  const bad = (g, kind) => X.compile(g, 'X', kind).error;
  check(/NO OUT/.test(bad({ nodes: [], wires: [] })), 'no OUT');
  check(/LOOP/.test(bad({ nodes: [{ id: 'a', type: 'ADD' }, { id: 'o', type: 'OUT' }], wires: [{ from: 'a', out: 'v', to: 'a', in: 'a' }, { from: 'a', out: 'v', to: 'o', in: 'v' }] })), 'a loop');
  check(/READS NO TIME/.test(bad({ nodes: [{ id: 't', type: 'TIME' }, { id: 'o', type: 'OUT' }], wires: [{ from: 't', out: 'v', to: 'o', in: 'v' }] }, 'WIPE')), 'a wipe that reads the time');
  const long = { nodes: [{ id: 'o', type: 'OUT' }, { id: 'x', type: 'X' }], wires: [] };
  let prev = 'x'; for (let k = 0; k < 70; ++k) { long.nodes.push({ id: 'n' + k, type: 'ABS' }); long.wires.push({ from: prev, out: 'v', to: 'n' + k, in: 'a' }); prev = 'n' + k; }
  long.wires.push({ from: prev, out: 'v', to: 'o', in: 'v' });
  check(/64/.test(bad(long)), 'more than 64 steps');
  check(X.listing(own('CYCLE', 'GEN').prog).some(l => /DIST R\d+, R\d+/.test(l)), 'the listing reads');
}

if (failures) { console.log(failures + ' failure(s)'); process.exit(1); }
console.log('vse88 wasm: ok');
