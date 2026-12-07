// LO-RES on an iPhone, at true scale: node tools/lores_phone.mjs shot.png out.png [portrait]
// The shot is LO-RES's framebuffer at any size (the native headless `shot PATH`: W x 200 logical pixels at one or two
// dots each). It is scaled, nearest, to what Safari shows in landscape on an iPhone 15 (844 x 390 pt at 3 device px a
// pt): the page's CSS box is min(100vw - 60px, (100vh - 40px) x W / 200), and G.resize takes the largest whole
// number of device px a logical px that fits, 5 (at two dots a logical px a dot is then 2 or 3 device px, as the
// phone draws it); 320 x 200 is 1600 x 1000 device px, 433 x 200 is 2165 x 1000. It is drawn on the phone's
// 2532 x 1170 screen with the page's background, its bezel, the rounded corners and the Dynamic Island, in a black
// body. One pixel of the output is one device pixel.
import fs from 'node:fs';
import zlib from 'node:zlib';

function readPNG(file) {
  const b = fs.readFileSync(file); let o = 8, w = 0, h = 0, ct = 0, idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len); o += 12 + len;
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw new Error('8 bit only'); }
    else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break; }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 0 ? 1 : 0; if (!bpp) throw new Error('colour type ' + ct);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(w * h * 4), prev = Buffer.alloc(stride), cur = Buffer.alloc(stride);
  for (let y = 0; y < h; ++y) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; ++i) { const a = i >= bpp ? cur[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      cur[i] = v & 255; }
    for (let x = 0; x < w; ++x) { const q = (y * w + x) * 4; if (bpp === 1) { px[q] = px[q + 1] = px[q + 2] = cur[x]; px[q + 3] = 255; } else { px[q] = cur[x * bpp]; px[q + 1] = cur[x * bpp + 1]; px[q + 2] = cur[x * bpp + 2]; px[q + 3] = bpp === 4 ? cur[x * bpp + 3] : 255; } }
    cur.copy(prev);
  }
  return { w, h, px };
}
function writePNG(file, w, h, px) {
  const raw = Buffer.alloc(h * (w * 4 + 1)); for (let y = 0; y < h; ++y) { raw[y * (w * 4 + 1)] = 0; px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; ++k) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xFFFFFFFF; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const [, , inFile, outFile, mode] = process.argv;
const raw = readPNG(inFile), portrait = mode === 'portrait';
// the logical size: 200 high; the scale the phone takes for it (whole device px a logical px; then a dot is what it is)
const gh = 200, gw = Math.round(raw.w * gh / raw.h), cssW = Math.min((portrait ? 390 : 844) - 60, ((portrait ? 844 : 390) - 40) * gw / gh);
const k = Math.max(1, Math.floor(cssW * 3 / gw + 1e-6)), shot = { w: gw * k, h: gh * k, px: Buffer.alloc(gw * k * gh * k * 4) };
for (let y = 0; y < shot.h; ++y) for (let x = 0; x < shot.w; ++x) { const sx = Math.min(raw.w - 1, Math.floor(x * raw.w / shot.w)), sy = Math.min(raw.h - 1, Math.floor(y * raw.h / shot.h)); raw.px.copy(shot.px, (y * shot.w + x) * 4, (sy * raw.w + sx) * 4, (sy * raw.w + sx) * 4 + 4); }
const SW = portrait ? 1170 : 2532, SH = portrait ? 2532 : 1170, BZ = 60, W = SW + 2 * BZ, H = SH + 2 * BZ, px = Buffer.alloc(W * H * 4);
const inRound = (x, y, x0, y0, w, h, r) => { if (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h) return false; const cx = x < x0 + r ? x0 + r : x >= x0 + w - r ? x0 + w - r - 1 : x, cy = y < y0 + r ? y0 + r : y >= y0 + h - r ? y0 + h - r - 1 : y; return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };
const set = (x, y, c) => { const q = (y * W + x) * 4; px[q] = c[0]; px[q + 1] = c[1]; px[q + 2] = c[2]; px[q + 3] = 255; };
const body = hex('#202024'), page = hex('#1a1a22'), bezel = hex('#0b0b0e');
// the page's own bezel (.bezel: padding min(1.4vw, 14px), radius 12px) round the canvas, centred on the screen
const pad = Math.round(Math.min(0.014 * (portrait ? 390 : 844), 14) * 3), cx0 = BZ + Math.round((SW - shot.w) / 2), cy0 = BZ + Math.round((SH - shot.h) / 2);
for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) {
  if (!inRound(x, y, 0, 0, W, H, 210)) continue;
  let c = body;
  if (inRound(x, y, BZ, BZ, SW, SH, 165)) { c = page; if (inRound(x, y, cx0 - pad, cy0 - pad, shot.w + 2 * pad, shot.h + 2 * pad, 36)) c = bezel; }
  set(x, y, c);
}
// the Dynamic Island: a pill 37 x 126 pt, 11 pt in from the edge (landscape: on the left, upright)
const iw = portrait ? 378 : 111, ih = portrait ? 111 : 378, ix = portrait ? BZ + (SW - iw) / 2 : BZ + 33, iy = portrait ? BZ + 33 : BZ + (SH - ih) / 2;
for (let y = 0; y < ih; ++y) for (let x = 0; x < iw; ++x) if (inRound(x, y, 0, 0, iw, ih, Math.min(iw, ih) / 2)) set(Math.round(ix + x), Math.round(iy + y), [0, 0, 0]);
for (let y = 0; y < shot.h; ++y) shot.px.copy(px, ((cy0 + y) * W + cx0) * 4, y * shot.w * 4, (y + 1) * shot.w * 4);
writePNG(outFile, W, H, px);
console.log(outFile + ': ' + W + ' x ' + H + ' device px (the screen ' + SW + ' x ' + SH + '), LO-RES ' + shot.w + ' x ' + shot.h + ' at ' + (cx0 - BZ) + ',' + (cy0 - BZ));
