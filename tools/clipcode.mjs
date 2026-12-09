// The VSE-88's clip code (ui/os/hires/vid.js clipFromRGBA, spec 43.8), for the tools: RGBA frames (320 x 200) to a clip, the
// colours cut to 12 bits, the `colours` most used a palette (index 0 black, so a clip keys on black), each pixel the
// nearest, each frame (count, index) run pairs, base64. The screen's own decoder reads it (vid.clipFrames).
export const W = 320, H = 200, N = W * H;
export const clipFromRGBA = (name, frames, colours = 255) => {
  const count = new Uint32Array(4096), c12 = (px, i) => ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
  for (const f of frames) for (let i = 0; i < N; ++i) count[c12(f, i * 4)]++;
  const used = []; for (let c = 1; c < 4096; ++c) if (count[c]) used.push(c);
  used.sort((a, b) => count[b] - count[a] || a - b);
  const pal = [0].concat(used.slice(0, colours)); const n = pal.length; while (pal.length < 256) pal.push(0);
  const near = new Int16Array(4096).fill(-1), gun = (c, k) => (c >> (8 - 4 * k)) & 15;
  const nearest = c => {
    if (near[c] >= 0) return near[c];
    let best = 0, bd = 1e9;
    for (let k = 0; k < n; ++k) { const p = pal[k], d = (gun(c, 0) - gun(p, 0)) ** 2 + (gun(c, 1) - gun(p, 1)) ** 2 + (gun(c, 2) - gun(p, 2)) ** 2; if (d < bd) { bd = d; best = k; if (!d) break; } }
    return (near[c] = best);
  };
  const out = [];
  for (const f of frames) {
    let run = 0, last = -1;
    for (let i = 0; i < N; ++i) { const k = nearest(c12(f, i * 4)); if (k === last && run < 255) { run++; continue; } if (run) out.push(run, last); last = k; run = 1; }
    out.push(run, last);
  }
  return { name: String(name || 'CLIP').toUpperCase().slice(0, 24), n: frames.length, pal, data: Buffer.from(Uint8Array.from(out)).toString('base64') };
};
