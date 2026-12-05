// Reads advance widths and vertical metrics straight from a TTF/OTF, so the node harness
// measures text exactly as the browser does (the pixel fonts have no kerning we rely on).
'use strict';
const fs = require('fs');
function load(file) {
  const b = fs.readFileSync(file), u16 = o => b.readUInt16BE(o), i16 = o => b.readInt16BE(o), u32 = o => b.readUInt32BE(o);
  const n = u16(4), T = {};
  for (let i = 0; i < n; ++i) { const o = 12 + i * 16; T[b.toString('latin1', o, o + 4)] = u32(o + 8); }
  const upem = u16(T.head + 18);
  const asc = i16(T.hhea + 4), desc = i16(T.hhea + 6), nH = u16(T.hhea + 34);
  const os2 = T['OS/2'], ver = u16(os2), cap = ver >= 2 ? i16(os2 + 88) : asc * 0.7, xh = ver >= 2 ? i16(os2 + 86) : asc * 0.5;
  const adv = []; for (let i = 0; i < nH; ++i) adv.push(u16(T.hmtx + i * 4));
  const cmap = new Map();
  const nt = u16(T.cmap + 2);
  for (let i = 0; i < nt; ++i) {
    const pid = u16(T.cmap + 4 + i * 8), off = T.cmap + u32(T.cmap + 8 + i * 8), fmt = u16(off);
    if (pid !== 3 && pid !== 0) continue;
    if (fmt === 4) {
      const segX2 = u16(off + 6), ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ros = deltas + segX2;
      for (let s = 0; s < segX2 / 2; ++s) {
        const e = u16(ends + s * 2), st = u16(starts + s * 2), d = i16(deltas + s * 2), ro = u16(ros + s * 2);
        for (let c = st; c <= e && c !== 0xffff; ++c) {
          let gid;
          if (ro === 0) gid = (c + d) & 0xffff;
          else { gid = u16(ros + s * 2 + ro + (c - st) * 2); if (gid) gid = (gid + d) & 0xffff; }
          if (!cmap.has(c)) cmap.set(c, gid);
        }
      }
    } else if (fmt === 12) {
      const ng = u32(off + 12);
      for (let k = 0; k < ng; ++k) { const st = u32(off + 16 + k * 12), e = u32(off + 20 + k * 12), g0 = u32(off + 24 + k * 12); for (let c = st; c <= e; ++c) if (!cmap.has(c)) cmap.set(c, g0 + c - st); }
    }
  }
  const advOf = ch => { const g = cmap.get(ch.codePointAt(0)) || 0; return adv[Math.min(g, adv.length - 1)]; };
  return { upem, asc, desc, cap, xh, has: ch => cmap.has(ch.codePointAt(0)), width: (s, px) => { let w = 0; for (const ch of String(s)) w += advOf(ch); return w * px / upem; } };
}
module.exports = { load };
if (require.main === module) {
  for (const f of process.argv.slice(2)) {
    const m = load(f);
    console.log(f.split('/').pop(), 'upem', m.upem, 'asc', m.asc, 'desc', m.desc, 'cap', m.cap, 'xh', m.xh, 'PLAYING@11', m.width('PLAYING', 11), 'Hi@16', m.width('Hi', 16), 'M@8', m.width('M', 8), 'i@8', m.width('i', 8), 'lower', m.has('a'), 'arrow', m.has('▶'), m.has('·'), m.has('…'));
  }
}
