// STELLATE 88 system software: the song as a PNG. The picture is the song (its title, the
// arrangement as coloured clips with their notes, the chord track) drawn into a 16-colour
// indexed image; the song itself rides along in a private chunk, 'stLa':
//
//   'S88' 0x01 | u32 length of the deflated JSON | the song JSON, deflated (zlib)
//   | u16 user samples | per sample: u16 name bytes, name (UTF-8), u32 rate, u8 root,
//     u32 length of the deflated PCM, the PCM (16-bit little-endian, mono), deflated
//
// Library samples are referenced by name, not stored. Drawn tables are in the JSON already
// (song.tables). Deflate is CompressionStream('deflate'). Defines window.S88PNG.
(function () {
'use strict';
const P = window.S88PNG = {};
const te = new TextEncoder(), td = new TextDecoder();

// ======================================================================= deflate, crc
async function pipe(bytes, stream) {
  const s = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
P.deflate = b => pipe(b, new CompressionStream('deflate'));
P.inflate = b => pipe(b, new DecompressionStream('deflate'));
const CRC = new Uint32Array(256);
for (let n = 0; n < 256; ++n) { let c = n; for (let k = 0; k < 8; ++k) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
const crc32 = (b, c = 0xffffffff) => { for (let i = 0; i < b.length; ++i) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; };
const u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function chunk(type, data) {
  const t = te.encode(type), out = new Uint8Array(12 + data.length);
  out.set(u32(data.length), 0); out.set(t, 4); out.set(data, 8);
  const c = (crc32(data, crc32(t)) ^ 0xffffffff) >>> 0; out.set(u32(c), 8 + data.length);
  return out;
}
const cat = parts => { const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
P.toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
P.fromB64 = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; ++i) u[i] = s.charCodeAt(i); return u; };

// ======================================================================= a tiny raster for the picture
const PAL = ['112', '223', '334', '889', 'eed', 'f63', 'fb2', '9d4', '3cb', '5af', '87f', 'c6e', 'f7b', '556', '9f6', 'fff'];
const TC = [5, 6, 7, 8, 9, 10, 11, 12];
const FONT = { // 5 x 7, rows as 5-bit numbers
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16], Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31], 0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12], '-': [0, 0, 0, 31, 0, 0, 0], ':': [0, 12, 12, 0, 12, 12, 0], '/': [1, 1, 2, 4, 8, 16, 16], '#': [10, 10, 31, 10, 31, 10, 10],
  '+': [0, 4, 4, 31, 4, 4, 0], "'": [4, 4, 8, 0, 0, 0, 0], '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4], '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8], '&': [12, 18, 20, 8, 21, 18, 13],
  ',': [0, 0, 0, 0, 12, 4, 8], '*': [0, 4, 21, 14, 21, 4, 0], b: [16, 16, 22, 25, 17, 17, 30],
};
function raster(w, h) {
  const px = new Uint8Array(w * h);
  const r = {
    w, h, px,
    rect: (x, y, rw, rh, c) => { x = Math.round(x); y = Math.round(y); rw = Math.round(rw); rh = Math.round(rh); for (let j = Math.max(0, y); j < Math.min(h, y + rh); ++j) px.fill(c, j * w + Math.max(0, x), j * w + Math.min(w, x + rw)); },
    text: (x, y, s, c, sc = 1) => { for (const ch of String(s).toUpperCase()) { const gl = FONT[ch] || FONT[ch.toUpperCase()] || FONT['?']; for (let j = 0; j < 7; ++j) for (let i = 0; i < 5; ++i) if (gl[j] & (16 >> i)) r.rect(x + i * sc, y + j * sc, sc, sc, c); x += 6 * sc; } return x; },
  };
  return r;
}
// the picture of a song: 512 x 288
P.picture = (song, M) => {
  const r = raster(512, 288);
  r.rect(0, 0, 512, 288, 0);
  for (let y = 0; y < 288; y += 2) for (let x = (y / 2) % 2; x < 512; x += 2) r.px[y * 512 + x] = 1; // the desk, dithered
  r.rect(8, 8, 496, 40, 2); r.rect(8, 8, 496, 1, 3);
  for (let i = 0; i < 8; ++i) r.rect(16 + i * 4, 16, 3, 24, TC[i]);
  const name = String(song.name || 'UNTITLED').slice(0, 20);
  r.text(56, 14, name, 15, 2);
  const keyName = (M.NOTE_NAMES || ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])[song.key || 0];
  r.text(56, 34, `${song.bpm} BPM  ${keyName} ${song.scale || ''}  STELLATE 88`.slice(0, 70), 3);
  // the arrangement
  const clips = song.clips || [], bars = Math.max(16, ...clips.map(c => c.bar + c.len), (song.loop || [0, 16])[1]);
  const ax = 16, aw = 480, ay = 58, rowH = 24, bw = aw / bars;
  r.rect(ax - 2, ay - 2, aw + 4, rowH * 8 + 4, 0);
  for (let b = 0; b <= bars; b += 4) r.rect(ax + b * bw, ay, 1, rowH * 8, 13);
  (song.tracks || []).forEach((t, ti) => {
    const y = ay + ti * rowH;
    r.rect(ax, y + rowH - 1, aw, 1, 1);
    for (const c of clips.filter(c => c.t === ti)) {
      const x = ax + c.bar * bw, w = Math.max(2, c.len * bw - 1);
      r.rect(x, y + 1, w, rowH - 3, TC[ti]);
      r.rect(x, y + 1, w, 1, 15);
      const p = t.patterns && t.patterns[c.p]; if (!p || !p.notes || !p.notes.length) continue;
      const steps = c.len * 16, notes = p.notes, lo = Math.min(...notes.map(n => n.n)), hi = Math.max(...notes.map(n => n.n)), span = Math.max(1, hi - lo);
      for (let s0 = 0; s0 < steps; s0 += p.len || 16) for (const n of notes) {
        if (s0 + n.s >= steps) continue;
        const nx = x + (s0 + n.s) / steps * w, ny = y + rowH - 5 - Math.round((n.n - lo) / span * (rowH - 9));
        r.rect(nx, ny, Math.max(1, Math.min(n.l || 1, steps - s0 - n.s) / steps * w), 2, 0);
      }
    }
  });
  // the chord track
  const cy = ay + rowH * 8 + 8;
  r.rect(ax - 2, cy, aw + 4, 22, 2);
  const prog = String((song.prog && song.prog.text) || '').trim().split(/\s+/).filter(Boolean), pb = Math.max(1, (song.prog && song.prog.bars) || 1);
  if (prog.length) for (let b = 0, k = 0; b < bars; b += pb, ++k) { const x = ax + b * bw; r.rect(x, cy, 1, 22, 13); if (pb * bw >= 14) r.text(x + 3, cy + 8, prog[k % prog.length].slice(0, Math.max(1, Math.floor((pb * bw - 4) / 6))), k % 2 ? 4 : 14); }
  return r;
};

// ======================================================================= PNG encode (indexed, 4 bits) and decode
P.encode = async (r, extra) => {
  const rowB = Math.ceil(r.w / 2), raw = new Uint8Array((rowB + 1) * r.h);
  for (let y = 0; y < r.h; ++y) { raw[y * (rowB + 1)] = 0; for (let x = 0; x < r.w; x += 2) raw[y * (rowB + 1) + 1 + x / 2] = (r.px[y * r.w + x] << 4) | (x + 1 < r.w ? r.px[y * r.w + x + 1] : 0); }
  const ihdr = new Uint8Array([...u32(r.w), ...u32(r.h), 4, 3, 0, 0, 0]);
  const plte = new Uint8Array(PAL.length * 3); PAL.forEach((h, i) => { for (let k = 0; k < 3; ++k) plte[i * 3 + k] = parseInt(h[k], 16) * 17; });
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte)];
  if (extra) parts.push(chunk('stLa', extra));
  parts.push(chunk('IDAT', await P.deflate(raw)), chunk('IEND', new Uint8Array(0)));
  return cat(parts);
};
P.chunks = png => {
  const out = []; const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  if (png[0] !== 137 || png[1] !== 80) return out;
  for (let o = 8; o + 12 <= png.length;) { const n = dv.getUint32(o), type = td.decode(png.subarray(o + 4, o + 8)); out.push({ type, data: png.subarray(o + 8, o + 8 + n) }); o += 12 + n; }
  return out;
};

// ======================================================================= the song in and out
// samples: [{name, rate, root, pcm: Int16Array}] (the user's own); returns the PNG bytes
P.exportSong = async (song, M, samples = []) => {
  const json = te.encode(typeof song === 'string' ? song : JSON.stringify(song));
  const dj = await P.deflate(json);
  const parts = [new Uint8Array([83, 56, 56, 1]), new Uint8Array(u32(dj.length)), dj, new Uint8Array([(samples.length >> 8) & 255, samples.length & 255])];
  for (const s of samples) {
    const nb = te.encode(s.name || 'SAMPLE'), pcm = new Uint8Array(s.pcm.buffer, s.pcm.byteOffset, s.pcm.byteLength), dp = await P.deflate(pcm);
    parts.push(new Uint8Array([(nb.length >> 8) & 255, nb.length & 255]), nb, new Uint8Array(u32(s.rate || 44100)), new Uint8Array([s.root || 60]), new Uint8Array(u32(dp.length)), dp);
  }
  const songObj = typeof song === 'string' ? JSON.parse(song) : song;
  return P.encode(P.picture(songObj, M), cat(parts));
};
// returns {json, samples: [{name, rate, root, pcm}]} or null when the PNG carries no song
P.importSong = async png => {
  const c = P.chunks(png).find(k => k.type === 'stLa'); if (!c) return null;
  const d = c.data; if (d[0] !== 83 || d[1] !== 56 || d[2] !== 56) return null;
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let o = 4; const n = dv.getUint32(o); o += 4;
  const json = td.decode(await P.inflate(d.subarray(o, o + n))); o += n;
  const samples = [];
  if (o + 2 <= d.length) {
    const ns = dv.getUint16(o); o += 2;
    for (let i = 0; i < ns; ++i) {
      const nl = dv.getUint16(o); o += 2; const name = td.decode(d.subarray(o, o + nl)); o += nl;
      const rate = dv.getUint32(o); o += 4; const root = d[o]; o += 1; const pl = dv.getUint32(o); o += 4;
      const raw = await P.inflate(d.subarray(o, o + pl)); o += pl;
      samples.push({ name, rate, root, pcm: new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength >> 1) });
    }
  }
  return { json, samples };
};
// a WAV file from 16-bit PCM, for handing an imported sample back to the engine
P.wav = (pcm, rate) => {
  const n = pcm.length * 2, b = new Uint8Array(44 + n), dv = new DataView(b.buffer);
  const s = (o, t) => { for (let i = 0; i < t.length; ++i) b[o + i] = t.charCodeAt(i); };
  s(0, 'RIFF'); dv.setUint32(4, 36 + n, true); s(8, 'WAVE'); s(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); s(36, 'data'); dv.setUint32(40, n, true);
  b.set(new Uint8Array(pcm.buffer, pcm.byteOffset, n), 44);
  return b;
};
})();
