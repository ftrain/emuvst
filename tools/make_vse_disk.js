// STELLATE 88: draws the VSE-88's FACES DISK 1 (docs/STELLATE88.md 43.32): eight pixel faces for WORDS, in the type
// cartridge's format (src/vse88/Type.cpp: TypeGlyph, TypeFont; 4 bits a pixel, two pixels a byte, rows padded), written
// to src/vse88/VseDiskData.inc (checked in, so a build needs no tool). The faces are the machine's own: one alphabet
// drawn here by hand on a grid 7 wide and 9 high (3 more below the line), and eight ways of setting its squares.
//   node tools/make_vse_disk.js            writes src/vse88/VseDiskData.inc
//   node tools/make_vse_disk.js --show HI  prints the faces as text (to look at them)
'use strict';
const fs = require('fs'), path = require('path');

// ---- the alphabet: a glyph its rows from the cap's top (row 0) down, '/' between; the baseline is under row 8;
// "N:" before the rows starts at row N. A glyph is as wide as its widest row.
const A = {
  ' ': '....',
  '!': '#/#/#/#/#/#/././#',
  '"': '#.#/#.#/#.#',
  '#': '.#...#./.#...#./#######/.#...#./.#...#./.#...#./#######/.#...#./.#...#.',
  '$': '...#.../.#####./#..#.../#..#.../.#####./...#..#/...#..#/.#####./...#...',
  '%': '.#....#/#.#..#./.#..#../....#../...#.../..#..../..#..#./.#..#.#/#....#.',
  '&': '..##.../.#..#../.#..#../..##.../.##..../#..#..#/#...##./#...#../.###.##',
  '\'': '#/#/#',
  '(': '..#/.#./#../#../#../#../#../.#./..#',
  ')': '#../.#./..#/..#/..#/..#/..#/.#./#..',
  '*': '2:#.#.#/.###./#####/.###./#.#.#',
  '+': '3:..#../..#../#####/..#../..#..',
  ',': '7:.#/.#/#.',
  '-': '5:#####',
  '.': '8:#',
  '/': '....#/....#/...#./...#./..#../.#.../.#.../#..../#....',
  '0': '.####./#....#/#...##/#..#.#/#.#..#/##...#/#....#/#....#/.####.',
  '1': '..#.../.##.../#.#.../..#.../..#.../..#.../..#.../..#.../#####.',
  '2': '.####./#....#/.....#/.....#/....#./..##../.#..../#...../######',
  '3': '.####./#....#/.....#/.....#/..###./.....#/.....#/#....#/.####.',
  '4': '....#./...##./..#.#./.#..#./#...#./######/....#./....#./....#.',
  '5': '######/#...../#...../#####./.....#/.....#/.....#/#....#/.####.',
  '6': '..###./.#..../#...../#...../#####./#....#/#....#/#....#/.####.',
  '7': '######/.....#/.....#/....#./....#./...#../...#../..#.../..#...',
  '8': '.####./#....#/#....#/#....#/.####./#....#/#....#/#....#/.####.',
  '9': '.####./#....#/#....#/#....#/.#####/.....#/.....#/....#./.###..',
  ':': '4:#/./././#',
  ';': '4:.#/../../.#/.#/#.',
  '<': '2:...#/..#./.#../#.../.#../..#./...#',
  '=': '4:#####/...../#####',
  '>': '2:#.../.#../..#./...#/..#./.#../#...',
  '?': '.####./#....#/.....#/....#./...#../..#.../..#.../....../..#...',
  '@': '.#####./#.....#/#..##.#/#.#.#.#/#.#.#.#/#..####/#....../#.....#/.#####.',
  'A': '..###../.#...#./#.....#/#.....#/#######/#.....#/#.....#/#.....#/#.....#',
  'B': '######./#.....#/#.....#/#.....#/######./#.....#/#.....#/#.....#/######.',
  'C': '.#####./#.....#/#....../#....../#....../#....../#....../#.....#/.#####.',
  'D': '#####../#....#./#.....#/#.....#/#.....#/#.....#/#.....#/#....#./#####..',
  'E': '#######/#....../#....../#....../#####../#....../#....../#....../#######',
  'F': '#######/#....../#....../#....../#####../#....../#....../#....../#......',
  'G': '.#####./#.....#/#....../#....../#..####/#.....#/#.....#/#.....#/.#####.',
  'H': '#.....#/#.....#/#.....#/#.....#/#######/#.....#/#.....#/#.....#/#.....#',
  'I': '###/.#./.#./.#./.#./.#./.#./.#./###',
  'J': '..#####/.....#./.....#./.....#./.....#./.....#./#....#./#....#./.####..',
  'K': '#.....#/#....#./#...#../#..#.../###..../#..#.../#...#../#....#./#.....#',
  'L': '#....../#....../#....../#....../#....../#....../#....../#....../#######',
  'M': '#.....#/##...##/#.#.#.#/#..#..#/#..#..#/#.....#/#.....#/#.....#/#.....#',
  'N': '#.....#/##....#/#.#...#/#.#...#/#..#..#/#...#.#/#...#.#/#....##/#.....#',
  'O': '.#####./#.....#/#.....#/#.....#/#.....#/#.....#/#.....#/#.....#/.#####.',
  'P': '######./#.....#/#.....#/#.....#/######./#....../#....../#....../#......',
  'Q': '.#####./#.....#/#.....#/#.....#/#.....#/#.....#/#...#.#/#....#./.####.#',
  'R': '######./#.....#/#.....#/#.....#/######./#..#.../#...#../#....#./#.....#',
  'S': '.#####./#.....#/#....../#....../.#####./......#/......#/#.....#/.#####.',
  'T': '#######/...#.../...#.../...#.../...#.../...#.../...#.../...#.../...#...',
  'U': '#.....#/#.....#/#.....#/#.....#/#.....#/#.....#/#.....#/#.....#/.#####.',
  'V': '#.....#/#.....#/#.....#/.#...#./.#...#./.#...#./..#.#../..#.#../...#...',
  'W': '#.....#/#.....#/#.....#/#.....#/#..#..#/#..#..#/#.#.#.#/##...##/#.....#',
  'X': '#.....#/#.....#/.#...#./..#.#../...#.../..#.#../.#...#./#.....#/#.....#',
  'Y': '#.....#/#.....#/.#...#./..#.#../...#.../...#.../...#.../...#.../...#...',
  'Z': '#######/......#/.....#./....#../...#.../..#..../.#...../#....../#######',
  '[': '###/#../#../#../#../#../#../#../###',
  '\\': '#..../#..../.#.../.#.../..#../...#./...#./....#/....#',
  ']': '###/..#/..#/..#/..#/..#/..#/..#/###',
  '^': '..#../.#.#./#...#',
  '_': '9:######',
  '`': '#./.#',
  'a': '3:.####./.....#/.#####/#....#/#....#/.#####',
  'b': '#...../#...../#...../#####./#....#/#....#/#....#/#....#/#####.',
  'c': '3:.####./#....#/#...../#...../#....#/.####.',
  'd': '.....#/.....#/.....#/.#####/#....#/#....#/#....#/#....#/.#####',
  'e': '3:.####./#....#/######/#...../#...../.#####',
  'f': '..##/.#../.#../####/.#../.#../.#../.#../.#..',
  'g': '3:.#####/#....#/#....#/#....#/#....#/.#####/.....#/.....#/.####.',
  'h': '#...../#...../#...../#####./#....#/#....#/#....#/#....#/#....#',
  'i': '1:.#./.../##./.#./.#./.#./.#./###',
  'j': '1:...#/..../..##/...#/...#/...#/...#/...#/...#/#..#/.##.',
  'k': '#..../#..../#..../#...#/#..#./###../#..#./#...#/#...#',
  'l': '##./.#./.#./.#./.#./.#./.#./.#./###',
  'm': '3:###.##./#..#..#/#..#..#/#..#..#/#..#..#/#..#..#',
  'n': '3:#.###./##...#/#....#/#....#/#....#/#....#',
  'o': '3:.####./#....#/#....#/#....#/#....#/.####.',
  'p': '3:#####./#....#/#....#/#....#/#....#/#####./#...../#...../#.....',
  'q': '3:.#####/#....#/#....#/#....#/#....#/.#####/.....#/.....#/.....#',
  'r': '3:#.##./##..#/#..../#..../#..../#....',
  's': '3:.#####/#...../.####./.....#/.....#/#####.',
  't': '1:.#../.#../####/.#../.#../.#../.#../..##',
  'u': '3:#....#/#....#/#....#/#....#/#....#/.#####',
  'v': '3:#...#/#...#/#...#/.#.#./.#.#./..#..',
  'w': '3:#.....#/#.....#/#..#..#/#..#..#/#.#.#.#/.#...#.',
  'x': '3:#...#/.#.#./..#../..#../.#.#./#...#',
  'y': '3:#....#/#....#/#....#/#....#/#....#/.#####/.....#/.....#/.####.',
  'z': '3:#####/....#/...#./..#../.#.../#####',
  '{': '..##/.#../.#../.#../#.../.#../.#../.#../..##',
  '|': '#/#/#/#/#/#/#/#/#',
  '}': '##../..#./..#./..#./...#/..#./..#./..#./##..',
  '~': '4:.##..#/#..##.',
};
const ROWS = 12, CAP = 9;
// a glyph's squares: rows[y][x], 12 rows, as wide as it is
const cells = ch => {
  let src = A[ch], y0 = 0;
  const m = /^(\d+):/.exec(src);
  if (m) { y0 = +m[1]; src = src.slice(m[0].length); }
  const lines = src.split('/'), w = Math.max(...lines.map(l => l.length));
  const rows = [];
  for (let y = 0; y < ROWS; ++y) { const l = lines[y - y0] || ''; rows.push(Array.from({ length: w }, (_, x) => l[x] === '#' ? 1 : 0)); }
  return { rows, w };
};
// struck twice, a square to the right: the heavy weight
const bold = g => ({ w: g.w + 1, rows: g.rows.map(r => Array.from({ length: g.w + 1 }, (_, x) => (r[x] || r[x - 1]) ? 1 : 0)) });
// the squares as pixels (0..15), a square cw by ch
const pixels = (g, cw, ch, lvl = 15) => { const w = g.w * cw, h = ROWS * ch, p = new Uint8Array(w * h); for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) p[y * w + x] = g.rows[Math.floor(y / ch)][Math.floor(x / cw)] ? lvl : 0; return { p, w, h }; };
const at = (b, x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h ? b.p[y * b.w + x] : 0;
const make = (w, h, f) => { const p = new Uint8Array(w * h); for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) p[y * w + x] = Math.max(0, Math.min(15, Math.round(f(x, y)))); return { p, w, h }; };

// ---- the eight faces: name, the height of a square (the cap is nine), and how a glyph's squares become pixels
const S = 3;
const FACES = [
  // BLOCK: the heavy weight, its squares solid
  ['block', S, g => pixels(bold(g), S, S)],
  // DOTS: a lamp a square, as a sign of lamps shows them
  ['dots', S, g => { const DOT = [3, 12, 3, 12, 15, 12, 3, 12, 3]; return make(g.w * S, ROWS * S, (x, y) => g.rows[Math.floor(y / S)][Math.floor(x / S)] ? DOT[(y % S) * S + x % S] : 0); }],
  // OUTLINE: the heavy weight's edge alone
  ['outline', S, g => { const b = pixels(bold(g), S, S); return make(b.w, b.h, (x, y) => { if (!at(b, x, y)) return 0; for (let dy = -1; dy <= 1; ++dy) for (let dx = -1; dx <= 1; ++dx) if (!at(b, x + dx, y + dy)) return 15; return 0; }); }],
  // STRIPES: the heavy weight through a tube's lines, every third line dark
  ['stripes', S, g => { const b = pixels(bold(g), S, S); return make(b.w, b.h, (x, y) => y % S === S - 1 ? 0 : at(b, x, y)); }],
  // SLANT: the heavy weight leaning, a pixel over every four lines up
  ['slant', S, g => { const b = pixels(bold(g), S, S), lean = Math.ceil(b.h / 4); return make(b.w + lean, b.h, (x, y) => at(b, x - Math.floor((b.h - 1 - y) / 4), y)); }],
  // SHADOW: the plain weight, and its shadow two pixels down and across, at less than half
  ['shadow', S, g => { const b = pixels(g, S, S); return make(b.w + 2, b.h, (x, y) => at(b, x, y) || (at(b, x - 2, y - 2) ? 6 : 0)); }],
  // BUBBLE: the heavy weight with its corners worn round (a blur, then the middle of it kept)
  ['bubble', S, g => {
    const b = pixels(bold(g), S, S);
    const blur = s => make(s.w, s.h, (x, y) => { let t = 0; for (let dy = -1; dy <= 1; ++dy) for (let dx = -1; dx <= 1; ++dx) t += at(s, x + dx, y + dy); return t / 9; });
    const s = blur(blur(b));
    return make(b.w, b.h, (x, y) => (at(s, x, y) - 5.5) * 15 / 4);
  }],
  // TALL: the plain weight on squares two wide and three high
  ['tall', S, g => pixels(g, 2, S)],
];

// ---- a face's glyphs, trimmed to what is lit, in the cartridge's format
const face = ([name, ch, draw]) => {
  const glyphs = [], bytes = [];
  for (let c = 32; c < 127; ++c) {
    const g = cells(String.fromCharCode(c)), b = draw(g);
    let x0 = b.w, x1 = -1, y0 = b.h, y1 = -1;
    for (let y = 0; y < b.h; ++y) for (let x = 0; x < b.w; ++x) if (b.p[y * b.w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const adv = (b.w + (name === 'tall' ? 2 : S)) * 16;
    if (x1 < 0) { glyphs.push([adv, 0, 0, 0, 0, bytes.length]); continue; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    glyphs.push([adv, x0, y0 - CAP * ch, w, h, bytes.length]);
    for (let y = 0; y < h; ++y) for (let x = 0; x < w; x += 2) bytes.push((b.p[(y0 + y) * b.w + x0 + x] << 4) | (x + 1 < w ? b.p[(y0 + y) * b.w + x0 + x + 1] : 0));
  }
  return { name, px: ROWS * ch, ascent: CAP * ch, cap: CAP * ch, glyphs, bytes, draw };
};
const faces = FACES.map(face);

if (process.argv[2] === '--show') {
  const text = process.argv[3] || 'Stellate 88';
  for (const F of FACES) {
    const bs = [...text].map(c => F[2](cells(c)));
    console.log(F[0]);
    for (let y = 0; y < bs[0].h; ++y) console.log(bs.map(b => Array.from({ length: b.w }, (_, x) => ' .:-=+*#%@@@@@@@'[b.p[y * b.w + x]]).join('')).join('   '));
  }
  process.exit(0);
}
let out = '// Generated by tools/make_vse_disk.js: the VSE-88\'s FACES DISK 1. Do not edit.\n'
  + '// Eight pixel faces of the machine\'s own, from one alphabet drawn on a grid in that tool.\n'
  + '// TypeGlyph: advance (1/16 px), left, top (from the baseline, up negative), w, h, offset into the bytes\n'
  + '// (two pixels a byte, the left in the high nibble, rows padded to a byte)\n';
const wrap = (items, n) => { let s = ''; for (let i = 0; i < items.length; i += n) s += items.slice(i, i + n).join(',') + ',\n'; return s; };
for (const f of faces) {
  out += 'static const TypeGlyph disk_' + f.name + '_glyphs[95] = {\n' + wrap(f.glyphs.map(g => '{' + g.join(',') + '}'), 6) + '};\n';
  out += 'static const unsigned char disk_' + f.name + '_bytes[' + f.bytes.length + '] = {\n' + wrap(f.bytes, 48) + '};\n';
}
out += 'static const TypeFont DISK_FONTS[] = {\n' + faces.map(f => '  {"' + f.name + '", ' + f.px + ', ' + f.ascent + ', ' + f.cap + ', disk_' + f.name + '_glyphs, disk_' + f.name + '_bytes},\n').join('') + '};\n';
const file = path.join(__dirname, '..', 'src', 'vse88', 'VseDiskData.inc');
fs.writeFileSync(file, out);
console.log('wrote src/vse88/VseDiskData.inc: ' + faces.length + ' faces, ' + faces.reduce((a, f) => a + f.bytes.length, 0) + ' bytes of pixels, ' + out.length + ' of text');
