// Packs the CMU Pronouncing Dictionary (cmudict.dict, cmusphinx/cmudict; the copy packed is tools/cmudict/) into the
// engine's compact form, keeping of each pronunciation only where the letter-to-sound rules get it wrong:
//   cmake --build build --target s88cmurules
//   build/s88cmurules tools/cmudict/cmudict.dict > rules.txt      (what the rules say for every word)
//   node tools/make_cmudict.js tools/cmudict/cmudict.dict rules.txt  ->  src/stellate88/CmuDictData.inc
// The words are sorted (byte order) and front-coded in blocks of 64: each entry is the length it shares with the word
// before (none at a block's start), the rest of its letters, then its pronunciation as edits to what the rules say
// (NRL with the stress guessed, src/stellate88/Words.cpp: nrlCmu): KEEP the rules' next phoneme, DROP it, CHANGE it to
// another, ADD one, and END (the rest as the rules have it). A word the rules get right is one END. Letters are coded
// in the context of the letter before, edits in the context of the rules' phoneme they stand at and the edit before,
// all in canonical Huffman codes. Variants ("read(2)") follow their word, in the dictionary's order; comments
// ("# place, danish") are dropped. Every word keeps its place, so a word the rules get right is still the dictionary's.
// The decoder is src/stellate88/CmuDict.cpp; tests/s88words.cpp reads the whole dictionary back against this file.
// When the rules change, pack again (the test says so).
'use strict';
const fs = require('fs'), path = require('path');
const [src, rulesTxt] = process.argv.slice(2);
if (!src || !rulesTxt) { console.error('usage: node tools/make_cmudict.js cmudict.dict rules.txt [out.inc]'); process.exit(1); }
const out = process.argv[4] || path.join(__dirname, '../src/stellate88/CmuDictData.inc');

// the alphabets (the decoder has the same): letters, END = 0
const LETTERS = "\0'-._0123456789abcdefghijklmnopqrstuvwxyz";
const BASE = ['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'B', 'CH', 'D', 'DH', 'EH', 'ER', 'EY', 'F', 'G', 'HH', 'IH', 'IY', 'JH', 'K', 'L', 'M', 'N', 'NG', 'OW', 'OY', 'P', 'R', 'S', 'SH', 'T', 'TH', 'UH', 'UW', 'V', 'W', 'Y', 'Z', 'ZH'];
const VOWELS = new Set(['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW']);
// phoneme symbols: none = 0, then each base phone (a vowel three times: stress 0, 1, 2)
const PSYM = ['END']; for (const b of BASE) { if (VOWELS.has(b)) PSYM.push(b + '0', b + '1', b + '2'); else PSYM.push(b); }
const pidx = new Map(PSYM.map((s, i) => [s, i]));
const nP = PSYM.length;
// the edits: END, KEEP, DROP, CHANGE to each phoneme, ADD each phoneme; their context: the rules' phoneme at the cursor
// (none past the end) and the edit before (none, KEEP, DROP, CHANGE, ADD)
const OP_END = 0, OP_KEEP = 1, OP_DROP = 2, OP_CHANGE = 3, OP_ADD = 3 + (nP - 1), nOp = 3 + 2 * (nP - 1), nPrev = 5;
const prevOf = op => op === OP_KEEP ? 1 : op === OP_DROP ? 2 : op < OP_ADD ? 3 : 4;

// ---- read
const rules = new Map();
for (const l of fs.readFileSync(rulesTxt, 'utf8').split('\n')) { if (!l) continue; const [w, r] = l.split('\t'); rules.set(w, r ? r.split(' ') : []); }
const entries = [];
for (const raw of fs.readFileSync(src, 'utf8').split('\n')) {
  const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
  const parts = line.split(/\s+/); const w = parts[0].replace(/\(\d+\)$/, '');
  const ph = parts.slice(1);
  if (![...w].every(ch => LETTERS.includes(ch) && ch !== '\0')) { console.error('skipped (letters):', w); continue; }
  if (!ph.every(p => pidx.has(p))) { console.error('skipped (phonemes):', line); continue; }
  if (!rules.has(w)) { console.error('no rules for', w, ': run s88cmurules on the same file'); process.exit(1); }
  if (!rules.get(w).every(p => pidx.has(p))) { console.error('the rules say something the dictionary cannot:', w, rules.get(w).join(' ')); process.exit(1); }
  entries.push({ w, ph, ord: entries.length });
}
// sorted by bytes, the variants in their order
entries.sort((a, b) => a.w < b.w ? -1 : a.w > b.w ? 1 : a.ord - b.ord);

// ---- a pronunciation as edits to the rules' (the fewest; a change of stress alone counts half)
function edits(R, T) {
  const n = R.length, m = T.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const sub = (a, b) => a === b ? 0 : a.replace(/\d/, '') === b.replace(/\d/, '') ? 0.5 : 1;
  for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + sub(R[i - 1], T[j - 1]), D[i - 1][j] + 1, D[i][j - 1] + 1);
  const ops = []; let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + sub(R[i - 1], T[j - 1])) { ops.push(R[i - 1] === T[j - 1] ? OP_KEEP : OP_CHANGE + pidx.get(T[j - 1]) - 1); i--; j--; }
    else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push(OP_DROP); i--; }
    else { ops.push(OP_ADD + pidx.get(T[j - 1]) - 1); j--; }
  }
  ops.reverse();
  while (ops.length && ops[ops.length - 1] === OP_KEEP) ops.pop();
  ops.push(OP_END);
  return ops;
}
// the edits with their contexts
const opCodes = e => {
  const R = rules.get(e.w), res = []; let i = 0, prev = 0;
  for (const op of edits(R, e.ph)) {
    const r = i < R.length ? pidx.get(R[i]) : 0;
    res.push([r * nPrev + prev, op]);
    if (op === OP_KEEP || op === OP_DROP || (op >= OP_CHANGE && op < OP_ADD)) i++;
    prev = prevOf(op);
  }
  // (the check: the edits applied to the rules give the dictionary's)
  const back = []; i = 0;
  for (const [, op] of res) {
    if (op === OP_END) { while (i < R.length) back.push(R[i++]); break; }
    if (op === OP_KEEP) back.push(R[i++]); else if (op === OP_DROP) i++; else if (op < OP_ADD) { back.push(PSYM[op - OP_CHANGE + 1]); i++; } else back.push(PSYM[op - OP_ADD + 1]);
  }
  if (back.join(' ') !== e.ph.join(' ')) { console.error('edits do not give it back:', e.w); process.exit(1); }
  return res;
};

// ---- the symbol streams, with their contexts
const BLOCK = 64, MAXPRE = 31;
const nL = LETTERS.length, nCtx = nP * nPrev;
const freqPre = new Array(MAXPRE + 1).fill(0);
const freqL = Array.from({ length: nL }, () => new Array(nL).fill(0));
const freqO = Array.from({ length: nCtx }, () => new Array(nOp).fill(0));
const coded = entries.map((e, i) => {
  const prev = i % BLOCK === 0 ? '' : entries[i - 1].w;
  let pre = 0; while (pre < prev.length && pre < e.w.length && pre < MAXPRE && prev[pre] === e.w[pre]) pre++;
  return { pre, first: i % BLOCK === 0, ops: opCodes(e) };
});
const letCodes = (e, c) => { const res = []; let ctx = c.pre > 0 ? LETTERS.indexOf(e.w[c.pre - 1]) : 0; for (const ch of e.w.slice(c.pre) + '\0') { const s = LETTERS.indexOf(ch); res.push([ctx, s]); ctx = s; } return res; };
entries.forEach((e, i) => { const c = coded[i]; if (!c.first) freqPre[c.pre]++; for (const [x, s] of letCodes(e, c)) freqL[x][s]++; for (const [x, s] of c.ops) freqO[x][s]++; });

// ---- canonical Huffman code lengths (limited to 15 bits by flattening the rare tail)
function lengths(freq, maxLen = 15) {
  const syms = freq.map((f, s) => [f, s]).filter(([f]) => f > 0);
  const L = new Array(freq.length).fill(0);
  if (syms.length === 0) return L;
  if (syms.length === 1) { L[syms[0][1]] = 1; return L; }
  let scale = 1;
  for (;;) {
    const nodes = syms.map(([f, s]) => ({ f: Math.max(1, Math.floor(f / scale)), s }));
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
const LO = freqO.map(f => lengths(f)), CO = LO.map(canon);

// ---- the bit stream
const bytes = []; let acc = 0, nb = 0, bitPos = 0;
const bitsBy = { pre: 0, letters: 0, edits: 0 };
const put = ([code, len], k0) => { bitsBy[k0] += len; for (let k = len - 1; k >= 0; --k) { acc = (acc << 1) | ((code >> k) & 1); nb++; bitPos++; if (nb === 8) { bytes.push(acc); acc = 0; nb = 0; } } };
const index = [];
entries.forEach((e, i) => {
  const c = coded[i];
  if (c.first) index.push(bitPos);
  if (!c.first) put(Cpre[c.pre], 'pre');
  for (const [x, s] of letCodes(e, c)) put(CL[x][s], 'letters');
  for (const [x, s] of c.ops) put(CO[x][s], 'edits');
});
if (nb) { bytes.push(acc << (8 - nb)); }

// ---- the blob: a header, the code lengths, the block index, the stream
// (letters and the prefix: 4 bits a symbol, two a byte; the edits' tables, mostly empty: a count, then each symbol
// used and its length)
const blob = [];
const u16 = v => blob.push(v & 255, (v >>> 8) & 255);
const u32 = v => blob.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
const nibbles = arr => { for (let i = 0; i < arr.length; i += 2) blob.push((arr[i] & 15) | ((arr[i + 1] || 0) & 15) << 4); };
blob.push(...Buffer.from('CMU2'));
u32(entries.length); u32(BLOCK); u32(index.length); u32(bytes.length); u32(nL); u32(nP); u32(MAXPRE + 1); u32(nCtx); u32(nOp);
nibbles(Lpre); for (const l of LL) nibbles(l);
const tablesAt = blob.length;
for (const l of LO) { const used = l.map((x, s) => [x, s]).filter(([x]) => x > 0); u16(used.length); for (const [, s] of used) blob.push(s); nibbles(used.map(([x]) => x)); }
const tableBytes = blob.length - tablesAt;
for (const b of index) u32(b);
for (const b of bytes) blob.push(b);

// ---- the C++ source
const lines = [];
for (let i = 0; i < blob.length; i += 40) lines.push(blob.slice(i, i + 40).join(','));
const right = coded.filter(c => c.ops.length === 1).length;
const text = '// Generated by tools/make_cmudict.js from the CMU Pronouncing Dictionary (cmusphinx/cmudict, cmudict.dict):\n' +
  '// Copyright (C) 1993-2015 Carnegie Mellon University. All rights reserved. BSD-style licence: see ui/CREDITS.txt.\n' +
  `// ${entries.length} pronunciations (${right} as the rules say them), ${blob.length} bytes. Do not edit.\n` +
  `static const unsigned char CMUDICT_DATA[${blob.length}] = {\n` + lines.join(',\n') + '\n};\n';
fs.writeFileSync(out, text);
const raw = fs.statSync(src).size, kb = b => (b / 8 / 1024).toFixed(1) + ' KB';
console.log(`${entries.length} pronunciations, ${right} as the rules say them (${(100 * right / entries.length).toFixed(1)}%), ${index.length} blocks: ${blob.length} bytes (the text was ${raw}; ${(100 * blob.length / raw).toFixed(1)}%) -> ${out}`);
console.log(`  prefixes ${kb(bitsBy.pre)}, letters ${kb(bitsBy.letters)}, edits ${kb(bitsBy.edits)}, edit tables ${(tableBytes / 1024).toFixed(1)} KB, index ${(index.length * 4 / 1024).toFixed(1)} KB`);
