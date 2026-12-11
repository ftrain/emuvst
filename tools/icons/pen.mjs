// The pen the icon sources draw with: vector shapes in continuous coordinates on an N x N grid of logical pixels,
// rasterised with no antialiasing. A pixel belongs to a shape when its centre (x + 0.5, y + 0.5) is inside it, so a
// rect(2, 3, 4, 5) covers columns 2..5 and rows 3..7, and a disc of radius 4.5 at (6, 6) is the classic 9-pixel round.
// Lines one pixel wide are an integer line walk between pixel positions; wider ones are thick polygons, centre-sampled.
//
// What a pixel holds (the strings icons.js reads): '.' clear, '#' the outline (black in a colour icon, the ink in a
// one-colour glyph), a lower-case letter a material (shaded at run time: its top-left edge in the highlight, its
// bottom-right edge in the shade, G.MAT), an upper-case letter one flat colour (icons.js FLAT), '+' the accent.
//
// The usual order: the shapes, then outline() (a black pixel on every clear pixel touching a shape), then the
// details drawn on top (black lines, a flat highlight, a pupil), then fix() for the pixel decisions.
//
// Hinting (the lint in tools/icons/lint.mjs reads P.issues): a shape is snapped to the grid when every edge that runs
// along a row or a column lies on a pixel edge (an integer), so a rect is rect(int, int, int, int) and a stroke has a
// whole width; a round thing is centred on a pixel centre or a pixel corner (a multiple of 0.5), so it comes out
// symmetric. An edge through pixel centres (x.5) is a coin toss: a rect(0.5, 6, 3, 3) is two pixels wide, not three.
// Ink that falls outside the canvas is clipped; the pen notes both.
//
// The house style (what the lint holds every icon to):
//   1. Each size is drawn for itself: a 12 is drawn on 12 pixels, not shrunk from a 16 or a 32, and a size that is
//      not drawn falls back to the largest drawn one that fits, at 1x (G.icon never scales: a big icon is a bigger
//      drawing with more in it, as on the old machines, never a doubled small one; the UI tests fail on any call
//      that asks for a size the icon is not drawn at, so a box that grows needs its drawing).
//      12: a button glyph; the outline may touch the box but no colour may (the button pads it). 16 and 24: one
//      pixel clear all round. 32: two.
//   2. On the grid: rect and row/column edges on whole pixels; strokes whole pixels wide (1, 2 or 3); round things
//      centred on a pixel centre or corner; diagonals at 1:1 or 1:2, as polys with whole-pixel corners or as line()
//      (an integer walk), never a bar a fraction wide. A shape the pen cannot hint (a face, a flame, a note head) is
//      placed by hand with bits(), pixel by pixel, for that size.
//   3. One outline, one pixel: outline() (four neighbours, so every corner comes out notched by a pixel: that is the
//      set's corner language; not outline('#', true)). Never two outline pixels side by side round the silhouette.
//   4. A material (lower case, shaded by the run time) only where it is two pixels wide or more; a thing one pixel
//      wide is black ('#') or a flat colour (upper case); no lone pixel of a material.
//   5. One idea, one silhouette, seen from the front (a three-quarter view only for the things that are about
//      their depth: the cube, the eraser); one or two materials and black, at most one small flat glint.
//   6. Fill the box and sit in its middle: at 12 the ink is 10 to 12 pixels on its long side, its margins left and
//      right (and top and bottom) differ by a pixel at most; the coverage near the set's.
const isInt = v => Math.abs(v - Math.round(v)) < 1e-6, isHalf = v => isInt(v * 2);
export function Pen(w, h = w) {
  const c = Array.from({ length: h }, () => Array(w).fill('.'));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const issues = [], note = (rule, what) => { if (!issues.some(i => i.rule === rule && i.what === what)) issues.push({ rule, what }); };
  const fmt = a => a.map(v => typeof v === 'number' ? +v.toFixed(2) : Array.isArray(v) ? '[' + fmt(v) + ']' : v).join(', ');
  const set = (x, y, ch) => { if (inside(x, y)) c[y][x] = ch; else if (ch !== '.') note('clip', 'a pixel at ' + x + ', ' + y); };
  const P = {
    w, h, c, issues,
    get(x, y) { return inside(x, y) ? c[y][x] : '.'; },
    // one pixel (rounded), or a list of [x, y] (or [x, y, ch]) with one material
    px(x, y, ch) { set(Math.round(x), Math.round(y), ch); return P; },
    pxs(list, ch) { for (const p of list) set(p[0], p[1], p[2] || ch); return P; },
    // any region given by a test on pixel centres
    region(test, ch, what = 'a region') {
      for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) if (test(x + 0.5, y + 0.5)) c[y][x] = ch;
      if (ch !== '.') for (let y = -4; y < h + 4; ++y) for (let x = -4; x < w + 4; ++x) if (!inside(x, y) && test(x + 0.5, y + 0.5)) { note('clip', what + ' runs off the canvas'); return P; }
      return P;
    },
    rect(x, y, rw, rh, ch) {
      if (![x, y, rw, rh].every(isInt)) note('frac', 'rect(' + fmt([x, y, rw, rh]) + ')');
      return P.region((u, v) => u >= x && u < x + rw && v >= y && v < y + rh, ch, 'rect(' + fmt([x, y, rw, rh]) + ')');
    },
    // a polygon (even-odd), points in pixel-edge coordinates
    poly(pts, ch) {
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [a, b] = [pts[i], pts[j]];
        if ((Math.abs(a[0] - b[0]) < 1e-9 && !isInt(a[0])) || (Math.abs(a[1] - b[1]) < 1e-9 && !isInt(a[1]))) { note('frac', 'poly edge (' + fmt(b) + ')-(' + fmt(a) + ') off the grid'); break; }
      }
      return P.region((u, v) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) ins = !ins; } return ins; }, ch, 'poly');
    },
    ell(cx, cy, rx, ry, ch) {
      if (!isHalf(cx) || !isHalf(cy)) note('frac', 'ell/disc centred at ' + fmt([cx, cy]) + ' (not on a pixel centre or corner)');
      return P.region((u, v) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1, ch, 'ell(' + fmt([cx, cy, rx, ry]) + ')'); },
    disc(cx, cy, r, ch) { return P.ell(cx, cy, r, r, ch); },
    // an annulus r - t < d <= r, optionally only from angle a0 to a1 (radians, 0 = right, clockwise on screen)
    ring(cx, cy, r, t, ch, a0 = 0, a1 = 7) {
      if (!isHalf(cx) || !isHalf(cy) || !isInt(t)) note('frac', 'ring(' + fmt([cx, cy, r, t]) + '): its centre off a pixel centre or corner, or its stroke not a whole pixel');
      return P.region((u, v) => { const d = Math.hypot(u - cx, v - cy); let a = Math.atan2(v - cy, u - cx); if (a < 0) a += Math.PI * 2; return d <= r && d > r - t && a >= a0 && a <= a1; }, ch, 'ring(' + fmt([cx, cy, r, t]) + ')');
    },
    // a line between pixel positions, t pixels square brush (an integer walk)
    line(x0, y0, x1, y1, ch, t = 1) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
      for (;;) { for (let j = 0; j < t; ++j) for (let i = 0; i < t; ++i) set(x0 - ((t - 1) >> 1) + i, y0 - ((t - 1) >> 1) + j, ch); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
      return P;
    },
    // a thick line in edge coordinates: the rectangle wd wide round the segment (square ends at the points)
    bar(x0, y0, x1, y1, wd, ch) {
      if (!isInt(wd)) note('frac', 'bar(' + fmt([x0, y0, x1, y1, wd]) + '): a stroke ' + fmt([wd]) + ' pixels wide');
      const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * wd / 2, ny = (x1 - x0) / L * wd / 2;
      return P.poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], ch);
    },
    // a polyline of bars
    bars(pts, wd, ch) { for (let i = 1; i < pts.length; ++i) P.bar(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], wd, ch); return P; },
    // y = yc - fn(t) * amp for t across columns x0..x1, joined up, t pixels thick
    curve(fn, x0, x1, yc, amp, ch, t = 1) {
      let py = null;
      for (let x = x0; x <= x1; ++x) {
        const y = Math.round(yc - fn((x - x0) / (x1 - x0 + 1)) * amp);
        if (py == null) P.rect(x, y, 1, t, ch); else { const a = Math.min(py, y), b = Math.max(py, y); P.rect(x, a, 1, b - a + t, ch); }
        py = y;
      }
      return P;
    },
    // the black outline round everything drawn so far: every clear pixel touching a coloured one (4 neighbours, or 8)
    outline(ch = '#', diag = false) {
      const add = [], n = [[1, 0], [-1, 0], [0, 1], [0, -1]].concat(diag ? [[1, 1], [-1, -1], [1, -1], [-1, 1]] : []);
      for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
        if (c[y][x] !== '.') continue;
        if (n.some(([dx, dy]) => { const v = P.get(x + dx, y + dy); return v !== '.' && v !== ch; })) add.push([x, y]);
      }
      for (const [x, y] of add) c[y][x] = ch;
      return P;
    },
    // a black keyline where two materials meet: the pixel of `ch` that touches `other` (or any other material)
    seam(ch, other = null) {
      const add = [];
      for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
        if (c[y][x] !== ch) continue;
        if ([[1, 0], [0, 1]].some(([dx, dy]) => { const v = P.get(x + dx, y + dy); return v !== '.' && v !== '#' && v !== ch && (!other || v === other); })) add.push([x, y]);
      }
      for (const [x, y] of add) c[y][x] = '#';
      return P;
    },
    // a black line round one material, drawn over whatever else it touches (a front part over a back one)
    keyline(ch, diag = false) {
      const add = [], n = [[1, 0], [-1, 0], [0, 1], [0, -1]].concat(diag ? [[1, 1], [-1, -1], [1, -1], [-1, 1]] : []);
      for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) { const v = c[y][x]; if (v === ch || v === '#') continue; if (n.some(([dx, dy]) => P.get(x + dx, y + dy) === ch)) add.push([x, y]); }
      for (const [x, y] of add) c[y][x] = '#';
      return P;
    },
    // paste rows of characters at (x, y): ' ' leaves what is there, any other character is set
    bits(x, y, rows) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== ' ') set(x + i, y + j, ch); })); return P; },
    // mirror the left half onto the right (a symmetric thing drawn once)
    mirror() { for (let y = 0; y < h; ++y) for (let x = Math.ceil(w / 2); x < w; ++x) c[y][x] = c[y][w - 1 - x]; return P; },
    flipX() { for (const r of c) r.reverse(); return P; },
    flipY() { c.reverse(); return P; },
    // move everything by (dx, dy)
    shift(dx, dy) { const o = c.map(r => r.slice()); for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) { const sx = x - dx, sy = y - dy; c[y][x] = sx >= 0 && sy >= 0 && sx < w && sy < h ? o[sy][sx] : '.'; } return P; },
    // replace one character by another everywhere
    swap(a, b) { for (const r of c) for (let i = 0; i < r.length; ++i) if (r[i] === a) r[i] = b; return P; },
    rows() { return c.map(r => r.join('')); },
  };
  return P;
}
export const sin = p => Math.sin(p * 2 * Math.PI);
export const tri = p => (p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4);
export const saw = p => 1 - 2 * p;
export const pd = p => Math.sin(2 * Math.PI * (p < 0.18 ? p / 0.18 * 0.5 : 0.5 + (p - 0.18) / 0.82 * 0.5));
