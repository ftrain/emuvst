// The pen the icon sources draw with: vector shapes in continuous coordinates on an N x N grid of logical pixels,
// rasterised with no antialiasing. A pixel belongs to a shape when its centre (x + 0.5, y + 0.5) is inside it, so a
// rect(2, 3, 4, 5) covers columns 2..5 and rows 3..7, and a disc of radius 4.5 at (6, 6) is the classic 9-pixel round.
// Lines one pixel wide are Bresenham between pixel positions; wider ones are thick polygons, centre-sampled.
//
// What a pixel holds (the strings icons.js reads): '.' clear, '#' the outline (black in a colour icon, the ink in a
// one-colour glyph), a lower-case letter a material (shaded at run time: its top-left edge in the highlight, its
// bottom-right edge in the shade, G.MAT), an upper-case letter one flat colour (icons.js FLAT), '+' the accent.
//
// The usual order: the shapes, then outline() (a black pixel on every clear pixel touching a shape), then the
// details drawn on top (black lines, a flat highlight, a pupil), then fix() for the pixel decisions.
export function Pen(w, h = w) {
  const c = Array.from({ length: h }, () => Array(w).fill('.'));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const set = (x, y, ch) => { if (inside(x, y)) c[y][x] = ch; };
  const P = {
    w, h, c,
    get(x, y) { return inside(x, y) ? c[y][x] : '.'; },
    // one pixel (rounded), or a list of [x, y] (or [x, y, ch]) with one material
    px(x, y, ch) { set(Math.round(x), Math.round(y), ch); return P; },
    pxs(list, ch) { for (const p of list) set(p[0], p[1], p[2] || ch); return P; },
    // any region given by a test on pixel centres
    region(test, ch) { for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) if (test(x + 0.5, y + 0.5)) c[y][x] = ch; return P; },
    rect(x, y, rw, rh, ch) { return P.region((u, v) => u >= x && u < x + rw && v >= y && v < y + rh, ch); },
    // a polygon (even-odd), points in pixel-edge coordinates
    poly(pts, ch) {
      return P.region((u, v) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) ins = !ins; } return ins; }, ch);
    },
    ell(cx, cy, rx, ry, ch) { return P.region((u, v) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1, ch); },
    disc(cx, cy, r, ch) { return P.ell(cx, cy, r, r, ch); },
    // an annulus r - t < d <= r, optionally only from angle a0 to a1 (radians, 0 = right, clockwise on screen)
    ring(cx, cy, r, t, ch, a0 = 0, a1 = 7) {
      return P.region((u, v) => { const d = Math.hypot(u - cx, v - cy); let a = Math.atan2(v - cy, u - cx); if (a < 0) a += Math.PI * 2; return d <= r && d > r - t && a >= a0 && a <= a1; }, ch);
    },
    // a line between pixel positions, t pixels square brush (Bresenham)
    line(x0, y0, x1, y1, ch, t = 1) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
      for (;;) { for (let j = 0; j < t; ++j) for (let i = 0; i < t; ++i) set(x0 - ((t - 1) >> 1) + i, y0 - ((t - 1) >> 1) + j, ch); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
      return P;
    },
    // a thick line in edge coordinates: the rectangle wd wide round the segment (square ends at the points)
    bar(x0, y0, x1, y1, wd, ch) {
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

// The same drawing at k times the pixels (a LO-RES screen of two dots a pixel, spec 13.6): a pen on an (n k) grid that
// takes the source's coordinates on the n grid. Shapes are sampled at the finer pixel centres, so curves come out
// smoother; lines and single pixels keep their weight (k x k); outline(), seam() and keyline() work per pixel at the
// finer size, so the outline is one fine pixel: finer, not fatter (as the start-up screen's 32 px parts).
export function ScaledPen(n, k) {
  const P = Pen(n * k), r = v => v * k, blk = (x, y, ch) => { for (let j = 0; j < k; ++j) for (let i = 0; i < k; ++i) P.px(x * k + i, y * k + j, ch); };
  const S = {
    w: n, h: n, k, base: P,
    get(x, y) { return P.get(Math.round(x) * k, Math.round(y) * k); },
    px(x, y, ch) { blk(Math.round(x), Math.round(y), ch); return S; },
    pxs(list, ch) { for (const p of list) blk(p[0], p[1], p[2] || ch); return S; },
    region(test, ch) { P.region((u, v) => test(u / k, v / k), ch); return S; },
    rect(x, y, rw, rh, ch) { P.rect(r(x), r(y), r(rw), r(rh), ch); return S; },
    poly(pts, ch) { P.poly(pts.map(([x, y]) => [r(x), r(y)]), ch); return S; },
    ell(cx, cy, rx, ry, ch) { P.ell(r(cx), r(cy), r(rx), r(ry), ch); return S; },
    disc(cx, cy, rad, ch) { P.disc(r(cx), r(cy), r(rad), ch); return S; },
    ring(cx, cy, rad, t, ch, a0, a1) { P.ring(r(cx), r(cy), r(rad), r(t), ch, a0, a1); return S; },
    line(x0, y0, x1, y1, ch, t = 1) { P.line(Math.round(x0) * k, Math.round(y0) * k, Math.round(x1) * k, Math.round(y1) * k, ch, t * k); return S; },
    bar(x0, y0, x1, y1, wd, ch) { P.bar(r(x0), r(y0), r(x1), r(y1), r(wd), ch); return S; },
    bars(pts, wd, ch) { P.bars(pts.map(([x, y]) => [r(x), r(y)]), r(wd), ch); return S; },
    curve(fn, x0, x1, yc, amp, ch, t = 1) { P.curve(fn, x0 * k, (x1 + 1) * k - 1, r(yc), r(amp), ch, t * k); return S; },
    outline(ch, diag) { P.outline(ch, diag); return S; },
    seam(ch, other) { P.seam(ch, other); return S; },
    keyline(ch, diag) { P.keyline(ch, diag); return S; },
    bits(x, y, rows) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ' ') blk(x + i, y + j, ch); })); return S; },
    mirror() { P.mirror(); return S; }, flipX() { P.flipX(); return S; }, flipY() { P.flipY(); return S; },
    shift(dx, dy) { P.shift(dx * k, dy * k); return S; },
    swap(a, b) { P.swap(a, b); return S; },
    rows() { return P.rows(); },
  };
  return S;
}
