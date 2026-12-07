// STELLATE 88 icon lint: what makes an icon blobby, uneven or cut off, measured, so a drawing that has it fails
// node tools/make_icons.mjs --check (and so the UI tests). It reads the bitmaps (so it applies to any icon, whoever
// drew it) and, for icons made by the pen, what the pen noted while drawing (P.issues, tools/icons/pen.mjs).
//
// The rules, per icon and per size it is drawn at (an alias of another icon is checked where it is drawn):
//   clip    ink cut off by the canvas: a shape that runs past the edge, or colour on the edge row or column with no
//           outline beyond it (the outline was cut away)
//   margin  ink in the clear margin: none at 12 (a button glyph may touch its box: the button pads it), 1 px at 16
//           and 24, 2 px at 32 and more
//   frac    geometry off the pixel grid: a rect or a row/column edge between pixel edges, a stroke a fraction of a
//           pixel wide, a round thing centred off a pixel centre or corner (an edge through pixel centres is a coin
//           toss: a 3-wide rect at x.5 comes out 2 wide)
//   blob    the silhouette's outline doubled: a 2x2 block of outline that touches the outside (a lump, not a line)
//   thin    a material only one pixel wide (it cannot be shaded: a one-pixel thing is black, an outline or a stroke)
//   speck   a lone pixel or two of a material, walled in by outline (noise at 1x)
//   uneven  a stroke whose width wanders (a diagonal 2.2 wide is 2, then 3, then 2)
//   weight  ink coverage out of family: below 0.55x or above 1.6x the set's median at that size
//   centre  off-centre: the ink's box sits 2 px or more nearer one side than the other
//   size    optically small: the ink's box (its longer side) under 0.75x the set's median at that size
// A source may waive a rule for one icon with a reason: lint: { weight: 'a caret is meant to be small' }.
export const RULES = ['clip', 'margin', 'frac', 'blob', 'thin', 'speck', 'uneven', 'weight', 'centre', 'size'];
export const marginOf = n => n >= 32 ? 2 : n >= 16 ? 1 : 0;
const WEIGHT_LO = 0.55, WEIGHT_HI = 1.6, SIZE_LO = 0.75;

const isMat = ch => ch >= 'a' && ch <= 'z';
const isColour = rows => rows.some(r => /[a-zA-Z]/.test(r));

// the measures of one bitmap
export function measure(rows) {
  const n = rows.length, at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n) ? '.' : rows[y][x];
  let ink = 0, x0 = n, y0 = n, x1 = -1, y1 = -1, sx = 0, sy = 0;
  for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) if (at(x, y) !== '.') { ink++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); sx += x; sy += y; }
  const colour = isColour(rows);
  const out = { n, ink, cover: ink / (n * n), box: ink ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : [0, 0, 0, 0], colour,
    centroid: ink ? [sx / ink + 0.5 - n / 2, sy / ink + 0.5 - n / 2] : [0, 0], clip: 0, blob: 0, thin: 0, speck: 0, uneven: 0, mat: 0, edge: 0 };
  // ink on the edge: in a colour icon, colour there means its outline was cut away
  for (let i = 0; i < n; ++i) for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) { const ch = at(x, y); if (colour && ch !== '.' && ch !== '#') out.clip++; }
  if (colour) {
    // the outline doubled where it meets the outside
    const outside = (x, y) => at(x, y) === '.' || x < 0 || y < 0 || x >= n || y >= n;
    for (let y = 0; y < n - 1; ++y) for (let x = 0; x < n - 1; ++x) {
      const blk = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
      if (blk.every(([a, b]) => at(a, b) === '#') && blk.some(([a, b]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => outside(a + dx, b + dy)))) out.blob++;
    }
    // the materials, region by region
    const seen = rows.map(r => [...r].map(() => false));
    for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) {
      const ch = at(x, y); if (!isMat(ch) || seen[y][x]) continue;
      const reg = [], st = [[x, y]]; seen[y][x] = true;
      while (st.length) { const [a, b] = st.pop(); reg.push([a, b]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = a + dx, v = b + dy; if (at(u, v) === ch && !seen[v][u]) { seen[v][u] = true; st.push([u, v]); } } }
      out.mat += reg.length;
      if (reg.length <= 2) { out.speck += reg.length; continue; }
      // a pixel that is in no 2x2 block of its material is one pixel wide there
      const in2 = (a, b) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => at(a + dx, b + dy) === ch && at(a + dx + 1, b + dy) === ch && at(a + dx, b + dy + 1) === ch && at(a + dx + 1, b + dy + 1) === ch);
      let thin = 0; for (const [a, b] of reg) if (!in2(a, b)) thin++;
      // a thin region (a stroke) is allowed its ends; a filled one only its corners
      out.thin += thin > 2 && thin / reg.length > 0.34 ? thin : 0;
      // the width of a stroke, as the runs of the region across each row and down each column (a run per segment,
      // its two ends left out). A stroke at any angle has one of the two nearly constant: a bar across, its columns;
      // a 45-degree band, its rows. A wobble is that set of runs flipping between two widths (2, 3, 2, 3: a diagonal
      // 2.2 wide). A filled shape or a ring spreads over many widths and is not a stroke.
      if (reg.length >= 8) {
        const inReg = new Set(reg.map(([a, b]) => a + ',' + b)), segs = (horiz) => {
          const out2 = [];
          for (let j = 0; j < n; ++j) { let k = 0; for (let i = 0; i <= n; ++i) { const p = horiz ? [i, j] : [j, i]; if (i < n && inReg.has(p[0] + ',' + p[1])) k++; else { if (k) out2.push(k); k = 0; } } }
          return out2.length > 2 ? out2.slice(1, -1) : [];
        };
        const wobble = rs => {
          if (rs.length < 3) return 0;
          const hist = {}; for (const v of rs) hist[v] = (hist[v] || 0) + 1;
          const vals = Object.keys(hist).map(Number).sort((p, q) => p - q);
          if (vals.length !== 2 || vals[1] - vals[0] !== 1 || vals[0] < 2 || vals[1] > 4) return 0;
          const lo = Math.min(hist[vals[0]], hist[vals[1]]);
          return lo >= 2 && lo / rs.length >= 0.3 ? lo : 0;
        };
        const R = segs(true), C = segs(false);
        // the direction the stroke runs in is the one whose runs are the more alike
        const spread = rs => rs.length ? new Set(rs).size : 99;
        const w = spread(R) <= spread(C) ? wobble(R) : wobble(C);
        if (w) out.uneven += w;
      }
    }
  }
  out.edge = Math.min(x0, y0, n - 1 - x1, n - 1 - y1);
  return out;
}

// lint a set: bitmaps {name: {n: rows}}; src {name: {n: {issues: [...], alias: bool}}}; waive {name: {rule: why}}
export function lint(bitmaps, { src = {}, waive = {} } = {}) {
  const items = [];
  const seen = new Map();
  for (const [name, sizes] of Object.entries(bitmaps)) for (const [k, rows] of Object.entries(sizes)) {
    if (!rows) continue;
    const n = +k, s = (src[name] || {})[n];
    if (s && s.alias) continue; // checked where it is drawn
    const key = rows.join('/'); if (!s && seen.has(key)) continue; seen.set(key, name + '@' + n);
    items.push({ name, n, rows, m: measure(rows), issues: s ? s.issues : [] });
  }
  // the family at each size: the median coverage and the median box
  const med = a => { const b = a.slice().sort((p, q) => p - q); return b.length ? b[b.length >> 1] : 0; };
  const fam = {};
  for (const n of new Set(items.map(i => i.n))) {
    const its = items.filter(i => i.n === n && i.m.ink);
    fam[n] = { cover: med(its.map(i => i.m.cover)), side: med(its.map(i => Math.max(i.m.box[2], i.m.box[3]))), count: its.length };
  }
  const findings = [];
  for (const it of items) {
    const { name, n, m } = it, F = fam[n], w = waive[name] || {}, add = (rule, detail, score) => { if (!w[rule]) findings.push({ name, n, rule, detail, score }); };
    const clips = it.issues.filter(i => i.rule === 'clip').map(i => i.what);
    if (m.clip || clips.length) add('clip', (m.clip ? m.clip + ' coloured px on the edge' : '') + (clips.length ? (m.clip ? '; ' : '') + clips.slice(0, 2).join('; ') : ''), 3 + m.clip);
    const mg = marginOf(n); if (mg && m.ink && m.edge < mg) add('margin', `ink ${m.edge} px from the edge (wants ${mg})`, 2 * (mg - m.edge));
    const fr = it.issues.filter(i => i.rule === 'frac').map(i => i.what);
    if (fr.length) add('frac', fr.length + ': ' + fr.slice(0, 2).join('; ') + (fr.length > 2 ? ' ...' : ''), Math.min(4, fr.length));
    if (m.blob) add('blob', m.blob + ' doubled outline block(s)', Math.min(4, m.blob));
    if (m.thin) add('thin', m.thin + ' px of colour one pixel wide', Math.min(4, m.thin / 3));
    if (m.speck) add('speck', m.speck + ' px of lone colour', Math.min(3, m.speck));
    if (m.uneven) add('uneven', m.uneven + ' px off the stroke width', Math.min(4, m.uneven / 3));
    if (F.count >= 3 && m.ink) {
      const r = m.cover / F.cover;
      if (r < WEIGHT_LO || r > WEIGHT_HI) add('weight', `coverage ${(m.cover * 100).toFixed(0)}% vs ${(F.cover * 100).toFixed(0)}% median (${r.toFixed(2)}x)`, 2 + Math.abs(Math.log(r)) * 3);
      const side = Math.max(m.box[2], m.box[3]);
      if (side < SIZE_LO * F.side) add('size', `${m.box[2]}x${m.box[3]} vs ${F.side} median`, 2);
    }
    if (m.ink) {
      const [bx, by, bw, bh] = m.box, dx = bx - (n - bx - bw), dy = by - (n - by - bh);
      if (Math.abs(dx) >= 2 || Math.abs(dy) >= 2) add('centre', `box off by ${dx / 2}, ${dy / 2} px`, Math.max(Math.abs(dx), Math.abs(dy)) / 2);
    }
  }
  return { findings, fam, items };
}

// the findings as lines, and a score per icon (for the worst sheet)
export function report(findings) {
  const by = new Map();
  for (const f of findings) { const k = f.name + '@' + f.n; if (!by.has(k)) by.set(k, []); by.get(k).push(f); }
  return [...by].map(([k, fs]) => k + ': ' + fs.map(f => f.rule + ' (' + f.detail + ')').join(', '));
}
export function scores(findings) {
  const s = new Map();
  for (const f of findings) s.set(f.name, (s.get(f.name) || 0) + f.score);
  return s;
}
