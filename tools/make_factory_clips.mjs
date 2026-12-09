// The STELLATE 88's own clips (spec 43.16): drawn here, frame by frame, as the factory rendered its demo reel, and put in
// the clip LIBRARY beside the Prelinger films. Each a seamless loop of 64 frames, 160 x 100, as the films are (one PNG,
// the frames in an 8 x 8 grid, 255 colours): ui/clips/<id>.png, and their cards at the head of ui/clips/index.json.
//   node tools/make_factory_clips.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'ui', 'clips');
const W = 160, H = 100, N = 64, TAU = Math.PI * 2;
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
let seed = 1; const rand = () => { let t = (seed = (seed + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // (mulberry32)
// a frame: put(x, y, r, g, b), and the shapes the reel needs
const frame = () => { const px = new Uint8ClampedArray(W * H * 4); for (let i = 3; i < px.length; i += 4) px[i] = 255; return px; };
const put = (px, x, y, r, g, b, a = 1) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; px[i] = clamp(px[i] * (1 - a) + r * a); px[i + 1] = clamp(px[i + 1] * (1 - a) + g * a); px[i + 2] = clamp(px[i + 2] * (1 - a) + b * a); };
const disc = (px, cx, cy, r, c, a = 1) => { for (let y = Math.floor(cy - r); y <= cy + r; ++y) for (let x = Math.floor(cx - r); x <= cx + r; ++x) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(px, x, y, c[0], c[1], c[2], a); };
const line = (px, x0, y0, x1, y1, c, w = 1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1; for (let k = 0; k <= n; ++k) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (w <= 1) put(px, x, y, ...c); else disc(px, x, y, w / 2, c); } };
// seven-segment digits (the reel's lettering): segments a..g
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const digit = (px, d, x, y, s, c) => { const L = { a: [0, 0, 1, 0], b: [1, 0, 1, 1], c: [1, 1, 1, 2], d: [0, 2, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1], g: [0, 1, 1, 1] };
  for (const k of SEG[d]) { const q = L[k]; line(px, x + q[0] * s, y + q[1] * s, x + q[2] * s, y + q[3] * s, c, Math.max(2, s / 4)); } };

const CLIPS = [
  { id: 'f-clock', name: 'CLOCK', title: 'The studio clock', note: 'A studio clock, its second hand sweeping round (a loop of a minute, sped up)', draw: (px, f) => {
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) put(px, x, y, 20, 24, 40 + y / 3);
    disc(px, 80, 50, 44, [230, 228, 214]); disc(px, 80, 50, 41, [250, 248, 236]);
    for (let k = 0; k < 60; ++k) { const a = k * TAU / 60, r0 = k % 5 ? 37 : 32; line(px, 80 + Math.sin(a) * r0, 50 - Math.cos(a) * r0, 80 + Math.sin(a) * 39, 50 - Math.cos(a) * 39, [30, 30, 30], k % 5 ? 1 : 2.5); }
    const sec = f * TAU / N, min = (10 + f / N) * TAU / 60, hr = (4 + min / TAU) * TAU / 12;
    line(px, 80, 50, 80 + Math.sin(hr) * 20, 50 - Math.cos(hr) * 20, [20, 20, 20], 4); line(px, 80, 50, 80 + Math.sin(min) * 32, 50 - Math.cos(min) * 32, [20, 20, 20], 3);
    line(px, 80 - Math.sin(sec) * 8, 50 + Math.cos(sec) * 8, 80 + Math.sin(sec) * 36, 50 - Math.cos(sec) * 36, [210, 30, 20], 1.5); disc(px, 80, 50, 2.5, [210, 30, 20]); } },
  { id: 'f-rain', name: 'RAIN ON GLASS', title: 'Rain on the window', note: 'A city\'s lights blurred through a window, drops running down it', draw: (px, f) => {
    seed = 7; const lights = Array.from({ length: 60 }, () => [rand() * W, 30 + rand() * 60, 3 + rand() * 7, [255, 170 + rand() * 80, 60 + rand() * 120]]);
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) put(px, x, y, 10, 14 + y / 6, 30 + y / 4);
    for (const [x, y, r, c] of lights) for (let k = r; k > 0; k -= 1) disc(px, x, y, k, c, 0.08 + 0.1 * (r - k) / r);
    seed = 11; for (let d = 0; d < 26; ++d) { const x = rand() * W, sp = 1 + Math.floor(rand() * 3), y0 = rand() * H, y = (y0 + f * sp * H / N * 1) % (H + 20) - 10, r = 1 + rand() * 2;
      for (let k = 0; k < 14; ++k) put(px, x + Math.sin((y - k) / 5) * 0.8, y - k, 120, 150, 190, 0.25 * (1 - k / 14)); disc(px, x, y, r, [190, 210, 240], 0.5); put(px, x - r / 2, y - r / 2, 255, 255, 255); } } },
  { id: 'f-fire', name: 'FIREPLACE', title: 'The yule log', note: 'A fire in the grate, for the long nights', pre: () => { // the fire, run on and caught at its loop
    const fw = W, fh = H, heat = new Float32Array(fw * fh), frames = []; seed = 3;
    const step = t => { for (let x = 0; x < fw; ++x) heat[(fh - 1) * fw + x] = (0.7 + 0.3 * (Math.sin(x * 0.21 + t * 0.4) * 0.5 + 0.5) ) * (Math.abs(x - 80) < 62 ? 1 : 0);
      for (let y = 0; y < fh - 1; ++y) for (let x = 0; x < fw; ++x) { const r = rand(), sx = Math.min(fw - 1, Math.max(0, x + Math.round(r * 2 - 1))); heat[y * fw + x] = Math.max(0, heat[(y + 1) * fw + sx] - rand() * 0.026); } };
    for (let t = 0; t < 140; ++t) step(t); const keep = []; for (let t = 0; t < N; ++t) { step(140 + t); keep.push(Float32Array.from(heat)); }
    return keep; }, draw: (px, f, keep) => { // (crossfaded at its ends so it loops)
    const a = keep[f], b = keep[(f + N - 8) % N], m = f < 8 ? (8 - f) / 16 : 0;
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) { const v = a[y * W + x] * (1 - m) + b[y * W + x] * m; put(px, x, y, v * 380, v * v * 330, v * v * v * v * 260); }
    for (let y = 86; y < H; ++y) for (let x = 20; x < 140; ++x) put(px, x, y, 60, 30 + (x * 7 % 9), 14, 0.9); } },
  { id: 'f-countdown', name: 'COUNTDOWN', title: 'The countdown leader', note: 'Eight to one, a sweep round each number, as a film leader', draw: (px, f) => {
    const n = 8 - Math.floor(f / 8), p = (f % 8) / 8;
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) { const a = (Math.atan2(x - 80, 50 - y) + TAU) % TAU; const g = a < p * TAU ? 120 : 190; put(px, x, y, g, g, g - 10); }
    line(px, 0, 50, W, 50, [30, 30, 30]); line(px, 80, 0, 80, H, [30, 30, 30]);
    for (const r of [40, 36]) for (let k = 0; k < 360; ++k) put(px, 80 + Math.cos(k * TAU / 360) * r, 50 + Math.sin(k * TAU / 360) * r, 30, 30, 30);
    digit(px, n, 68, 26, 24, [20, 20, 20]); } },
  { id: 'f-flag', name: 'FLAG', title: 'A flag of no country', note: 'A flag waving: a ring and an eight-pointed star on teal, of no country at all', draw: (px, f) => {
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) put(px, x, y, 110, 160, 220 - y);
    for (let y = 0; y < 70; ++y) for (let x = 0; x < 136; ++x) {
      const w = Math.sin(x * 0.07 - f * TAU / N * 2) * (x / 136) * 6, sh = 0.75 + 0.25 * Math.cos(x * 0.07 - f * TAU / N * 2);
      const d = Math.hypot(x - 68, y - 35), ring = d > 17 && d < 22, a = Math.atan2(y - 35, x - 68), star = d < 11 * (0.55 + 0.45 * Math.abs(Math.cos(a * 4)));
      const c = star ? [240, 140, 40] : ring ? [240, 232, 210] : y > 62 ? [240, 232, 210] : [30, 130, 140];
      put(px, 18 + x, 16 + y + w, c[0] * sh, c[1] * sh, c[2] * sh); }
    line(px, 17, 10, 17, H, [90, 80, 70], 2); } },
  { id: 'f-ident', name: 'STATION IDENT', title: 'Channel 88', note: 'The station\'s ident: rings turning round an 88', draw: (px, f) => {
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) put(px, x, y, 10 + y / 4, 0, 40 + y / 2);
    for (let r = 0; r < 5; ++r) { const t = f * TAU / N, tilt = r * TAU / 5 + t; for (let k = 0; k < 220; ++k) { const a = k * TAU / 220, x = Math.cos(a) * 44, y = Math.sin(a) * 12, rx = x * Math.cos(tilt) - y * Math.sin(tilt), ry = x * Math.sin(tilt) + y * Math.cos(tilt); put(px, 80 + rx, 50 + ry, 255, 120 + r * 30, 40 + r * 40); } }
    digit(px, 8, 62, 34, 16, [255, 255, 255]); digit(px, 8, 84, 34, 16, [255, 255, 255]); } },
  { id: 'f-weather', name: 'WEATHER MAP', title: 'The weather', note: 'A map of land and sea, the rain clouds moving over it', draw: (px, f) => {
    const t = f * TAU / N;
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) {
      const land = Math.sin(x * 0.05) + Math.sin(y * 0.07 + 1) + Math.sin((x + y) * 0.03 + 2) > 0.6;
      put(px, x, y, land ? 60 : 20, land ? 140 : 60, land ? 60 : 150);
      const c = Math.sin(x * 0.08 - Math.cos(t) * 3 + Math.sin(y * 0.05)) + Math.sin(y * 0.09 + Math.sin(t) * 2) + Math.sin((x - y) * 0.04 + t);
      if (c > 1.2) put(px, x, y, 235, 235, 245, Math.min(0.85, (c - 1.2) * 1.5)); if (c > 2) put(px, x, y, 60, 110, 220, 0.6); }
    for (let k = 0; k < 6; ++k) { const cx = 20 + k * 25, cy = 50 + Math.sin(t + k) * 30; disc(px, cx, cy, 4.5, [250, 250, 250]); digit(px, (k * 3 + 1) % 10, cx - 2, cy - 3, 3, [20, 20, 20]); } } },
  { id: 'f-pool', name: 'POOL', title: 'The pool', note: 'Light on the floor of a pool, rippling', draw: (px, f) => {
    const t = f * TAU / N;
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) {
      const u = x * 0.09, v = y * 0.11, c = Math.abs(Math.sin(u + Math.sin(v + t) + Math.cos(t)) + Math.sin(v * 1.3 + Math.cos(u + t * 2))) / 2, k = Math.pow(1 - c, 6);
      put(px, x, y, 20 + k * 220, 120 + k * 135, 170 + k * 85); }
    for (let x = 0; x < W; x += 20) line(px, x, 0, x, H, [10, 90, 130]); } },
  { id: 'f-road', name: 'ROAD AT NIGHT', title: 'The road at night', note: 'Driving at night: the lines coming at you, the lights of the town ahead', draw: (px, f) => {
    const hz = 42;
    for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) put(px, x, y, y < hz ? 10 + y / 3 : 14, y < hz ? 8 : 14, y < hz ? 30 + y : 18);
    seed = 5; for (let k = 0; k < 40; ++k) put(px, rand() * W, hz - 1 - rand() * 4, 255, 200 + rand() * 50, 120);
    for (let y = hz; y < H; ++y) { const d = (y - hz) / (H - hz), hw = 4 + d * 90, z = 1 / Math.max(0.02, d), dash = (z * 3 + f * 8 / N * 1) % 8 < 4;
      for (let x = Math.floor(80 - hw); x <= 80 + hw; ++x) put(px, x, y, 40, 40, 46);
      put(px, 80 - hw, y, 220, 220, 220); put(px, 80 + hw, y, 220, 220, 220); if (dash) for (let w = -d * 2; w <= d * 2; ++w) put(px, 80 + w, y, 240, 210, 60); }
    for (let k = 0; k < 4; ++k) { const d = ((k / 4 + f / N) % 1), y = hz + d * d * (H - hz), x = 80 + 30 + d * d * 80; disc(px, x, y - 6 - d * 16, 0.5 + d * 2, [255, 230, 160]); } } },
];
const cards = [];
for (const c of CLIPS) {
  const pre = c.pre ? c.pre() : null, raw = Buffer.alloc(W * H * 4 * N);
  for (let f = 0; f < N; ++f) { const px = frame(); c.draw(px, f, pre); raw.set(px, f * W * H * 4); }
  execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', W + 'x' + H, '-i', '-', '-vf', 'tile=8x8,split[a][b];[a]palettegen=max_colors=255:stats_mode=full[p];[b][p]paletteuse=dither=none', '-frames:v', '1', join(out, c.id + '.png')], { input: raw });
  cards.push({ id: c.id, name: c.name, frames: N, fps: 12, file: c.id + '.png', title: c.title, year: 1988, licence: 'Ours', item: 'S88-' + String(cards.length + 1).padStart(3, '0'), source: 'STELLATE 88', note: c.note });
  console.log(c.id);
}
const index = existsSync(join(out, 'index.json')) ? JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).filter(c => c.source !== 'STELLATE 88') : [];
writeFileSync(join(out, 'index.json'), JSON.stringify(cards.concat(index), null, 1) + '\n');
