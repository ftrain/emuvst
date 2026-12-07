// Packs the CMU Pronouncing Dictionary (cmudict.dict, cmusphinx/cmudict) into the engine's compact form:
//   node tools/make_cmudict.js path/to/cmudict.dict  ->  src/stellate88/CmuDictData.inc
// The words are sorted (byte order) and front-coded in blocks of 64: each entry is the length it shares with the word
// before (none at a block's start), the rest of its letters, then its phonemes (ARPAbet, a vowel with its stress), all
// in canonical Huffman codes. Letters are coded in the context of the letter before, phonemes of the phoneme before (a
// table of code lengths per context), which is what makes it small. Variants ("read(2)") follow their word, in the
// dictionary's order; comments ("# place, danish") are dropped. The decoder is src/stellate88/CmuDict.cpp.
'use strict';
const fs = require('fs'), path = require('path');
const src = process.argv[2];
if (!src) { console.error('usage: node tools/make_cmudict.js cmudict.dict [out.inc]'); process.exit(1); }
const out = process.argv[3] || path.join(__dirname, '../src/stellate88/CmuDictData.inc');

// the alphabets (the decoder has the same): letters, END = 0
const LETTERS = "\0'-._0123456789abcdefghijklmnopqrstuvwxyz";
const BASE = ['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'B', 'CH', 'D', 'DH', 'EH', 'ER', 'EY', 'F', 'G', 'HH', 'IH', 'IY', 'JH', 'K', 'L', 'M', 'N', 'NG', 'OW', 'OY', 'P', 'R', 'S', 'SH', 'T', 'TH', 'UH', 'UW', 'V', 'W', 'Y', 'Z', 'ZH'];
const VOWELS = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW']);
// phoneme symbols: END = 0, then each base phone (a vowel three times: stress 0, 1, 2)
const PSYM = ['END']; for (const b of BASE) { if (VOWELS.has(b)) PSYM.push(b + '0', b + '1', b + '2'); else PSYM.push(b); }
const pidx = new Map(PSYM.map((s, i) => [s, i]));

// ---- read
const entries = [];
for (const raw of fs.readFileSync(src, 'utf8').split('\n')) {
  const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
  const parts = line.split(/\s+/); let w = parts[0].replace(/\(\d+\)$/, '');
  const ph = parts.slice(1);
  if (![...w].every(ch => LETTERS.includes(ch) && ch !== '\0')) { console.error('skipped (letters):', w); continue; }
  if (!ph.every(p => pidx.has(p))) { console.error('skipped (phonemes):', line); continue; }
  entries.push({ w, ph, ord: entries.length });
}
// sorted by bytes, the variants in their order
entries.sort((a, b) => a.w < b.w ? -1 : a.w > b.w ? 1 : a.ord - b.ord);

// ---- the symbol streams, with their contexts
const BLOCK = 64, MAXPRE = 31;
const nL = LETTERS.length, nP = PSYM.length;
const freqPre = new Array(MAXPRE + 1).fill(0);
const freqL = Array.from({ length: nL }, () => new Array(nL).fill(0));
const freqP = Array.from({ length: nP }, () => new Array(nP).fill(0));
const coded = entries.map((e, i) => {
  const prev = i % BLOCK === 0 ? '' : entries[i - 1].w;
  let pre = 0; while (pre < prev.length && pre < e.w.length && pre < MAXPRE && prev[pre] === e.w[pre]) pre++;
  return { pre, first: i % BLOCK === 0 };
});
const letCodes = (e, c) => { const out = []; let ctx = c.pre > 0 ? LETTERS.indexOf(e.w[c.pre - 1]) : 0; for (const ch of e.w.slice(c.pre) + '\0') { const s = LETTERS.indexOf(ch); out.push([ctx, s]); ctx = s; } return out; };
const phCodes = e => { const out = []; let ctx = 0; for (const p of e.ph.concat('END')) { const s = pidx.get(p); out.push([ctx, s]); ctx = s; } return out; };
entries.forEach((e, i) => { const c = coded[i]; if (!c.first) freqPre[c.pre]++; for (const [x, s] of letCodes(e, c)) freqL[x][s]++; for (const [x, s] of phCodes(e)) freqP[x][s]++; });

// ---- canonical Huffman code lengths (limited to 15 bits by flattening the rare tail)
function lengths(freq, maxLen = 15) {
  const syms = freq.map((f, s) => [f, s]).filter(([f]) => f > 0);
  const L = new Array(freq.length).fill(0);
  if (syms.length === 0) return L;
  if (syms.length === 1) { L[syms[0][1]] = 1; return L; }
  let scale = 1;
  for (;;) {
    let nodes = syms.map(([f, s]) => ({ f: Math.max(1, Math.floor(f / scale)), s }));
    while (nodes.length > 1) { nodes.sort((a, b) => a.f - b.f || ((a.s == null ? 1e9 : a.s) - (b.s == null ? 1e9 : b.s))); const [a, b] = nodes.splice(0, 2); nodes.push({ f: a.f + b.f, a, b }); }
    const walk = (n, d) => { if (n.s != null) L[n.s] = d; else { walk(n.a, d + 1); walk(n.b, d + 1); } };
    walk(nodes[0], 0);
    if (Math.max(...L) <= maxLen) return L;
    L.fill(0); scale *= 2;
  }
}
function canon(L) { // codes from lengths: by length, then symbol
  const order = L.map((l, s) => [l, s]).filter(([l]) => l > 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const codes = new Array(L.length).fill(null); let code = 0, len = 0;
  for (const [l, s] of order) { code <<= (l - len); len = l; codes[s] = [code, l]; code++; }
  return codes;
}
const Lpre = lengths(freqPre), Cpre = canon(Lpre);
const LL = freqL.map(f => lengths(f)), CL = LL.map(canon);
const LP = freqP.map(f => lengths(f)), CP = LP.map(canon);

// ---- the bit stream
const bytes = []; let acc = 0, nb = 0, bitPos = 0;
const put = ([code, len]) => { for (let k = len - 1; k >= 0; --k) { acc = (acc << 1) | ((code >> k) & 1); nb++; bitPos++; if (nb === 8) { bytes.push(acc); acc = 0; nb = 0; } } };
const index = [];
entries.forEach((e, i) => {
  const c = coded[i];
  if (c.first) index.push(bitPos);
  if (!c.first) put(Cpre[c.pre]);
  for (const [x, s] of letCodes(e, c)) put(CL[x][s]);
  for (const [x, s] of phCodes(e)) put(CP[x][s]);
});
if (nb) { bytes.push(acc << (8 - nb)); }

// ---- the blob: a header, the code lengths (4 bits each, two a byte), the block index, the stream
const blob = [];
const u32 = v => blob.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
const nibbles = arr => { for (let i = 0; i < arr.length; i += 2) blob.push((arr[i] & 15) | ((arr[i + 1] || 0) & 15) << 4); };
blob.push(...Buffer.from('CMU1'));
u32(entries.length); u32(BLOCK); u32(index.length); u32(bytes.length); u32(nL); u32(nP); u32(MAXPRE + 1);
nibbles(Lpre); for (const l of LL) nibbles(l); for (const l of LP) nibbles(l);
for (const b of index) u32(b);
for (const b of bytes) blob.push(b);

// ---- the C++ source
const lines = [];
for (let i = 0; i < blob.length; i += 40) lines.push(blob.slice(i, i + 40).join(','));
const text = '// Generated by tools/make_cmudict.js from the CMU Pronouncing Dictionary (cmusphinx/cmudict, cmudict.dict):\n' +
  '// Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved. BSD-style licence: see ui/CREDITS.txt.\n' +
  `// ${entries.length} pronunciations, ${blob.length} bytes. Do not edit.\n` +
  `static const unsigned char CMUDICT_DATA[${blob.length}] = {\n` + lines.join(',\n') + '\n};\n';
fs.writeFileSync(out, text);
const raw = fs.statSync(src).size;
console.log(`${entries.length} pronunciations, ${index.length} blocks: ${blob.length} bytes (the text was ${raw}; ${(100 * blob.length / raw).toFixed(1)}%) -> ${out}`);
