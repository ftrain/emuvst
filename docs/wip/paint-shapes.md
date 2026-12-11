**The shape tools** (`ui/os/app/paint-shapes.js`; its geometry `A.paint.shapes`, and `module.exports` in node). Ten
tools on the toolbox beside DRAW and FILL, in the order a 1988 toolbox had them: the strokes (DRAW, AIRBRUSH, LINE,
CURVE), the shapes (BOX, SOLID BOX, OVAL, SOLID OVAL), the fills (SHAPE, DITHER, GRADIENT, FILL). Each is a pure tool
(`apply(bm, pts, o)`), integers only. **Outlines are the brush** stamped along the shape's pixels in the draw mode
(COLOUR, MATTE, REPLACE, so a picked-up brush draws a box of itself); **fills are the colour**. Settings are on the
TOOL panel (`paint.opt`, each tool its own).

| key | button | kind | what a stroke makes | settings |
|---|---|---|---|---|
| `AIRBRUSH` | AIRBRUSH | free | dots of the brush sprayed round the pointer as it moves | SIZE 2..40 (12): how far, in pixels; FLOW 1..32 (6): dots a spray |
| `LINE` | LINE | shape | the brush along raster.js's line, press to release | |
| `CURVE` | CURVE | shape | a quadratic curve, press to release, bent through the drag's farthest point | |
| `BOX` | BOX | shape | the brush round a rectangle, corner to corner | |
| `SOLIDBOX` | SOLID BOX | shape | the rectangle filled (raster.js's box) | |
| `OVAL` | OVAL | shape | the brush round an ellipse, its middle at the press, its radii the drag | TV ROUND off/on |
| `SOLIDOVAL` | SOLID OVAL | shape | the ellipse filled (raster.js's ellipse by rows) | TV ROUND off/on |
| `SHAPE` | SHAPE | shape | the drag's points closed and filled, even-odd, with its edges | |
| `DITHER` | DITHER | click | the area pressed on in an ordered dither of the colour on the background | LEVEL 0..16 (8): sixteenths the colour |
| `GRADIENT` | GRADIENT | click | the area pressed on, shaded through the palette from the colour | RANGE 2..32 (8); DIRECTION DOWN, UP, RIGHT, LEFT, OUT, IN; DITHER off/on (on) |

The geometry, exactly (so the chip, or a test, can make the same pixels):

- **A path** is the outline's pixels in order, not cut to the picture (a brush just off the edge still draws on it);
  the brush is stamped at each, a pixel the same as the one before left out. LINE's is raster.js's `R.walk`; BOX's
  goes along the top, down the right, back along the bottom and up the left, each pixel once (with a one-pixel brush
  it is `R.box`'s outline).
- **OVAL's outline** is the ellipse of `R.spans` (so the same one SOLID OVAL fills): row by row from the top, each
  row's left run and right run, a row's run reaching in to one past the next row out (no gaps on a steep side, no
  doubled pixels on a flat one), the top and bottom rows whole. With its inside it is exactly the filled ellipse;
  a radius of 0 one way is a line the other.
- **TV ROUND**: a 320 x 200 pixel on a 4:3 tube is 5/6 as wide as it is tall, so a circle round on the TV is 6/5 as
  wide in pixels as it is tall. Dragged by (dx, dy), s = isqrt((5 dx)^2 + (6 dy)^2) (its radius in sixths of a
  pixel's height), rx = round(s / 5), ry = round(s / 6): the circle through the pointer as the TV shows it (a drag of
  60 across gives 60 by 50).
- **CURVE**: one drag (no second step): P0 the press, P2 the release, M the drag's point farthest from the line P0 P2
  (the largest |cross product|, the first on a tie). The quadratic through M halfway, its control point C = 2M - (P0 +
  P2) / 2, is sampled at N + 1 points, N the control polygon's length made even (each step a pixel at most, M a
  sample). Each half is made from its own end to M: a sample is that end A plus ((N - j)^2 A + j (N - j) 2C + j^2 B -
  N^2 A) / N^2 rounded half away from zero, the samples joined by `R.walk`, the half thinned from its end (a pixel
  whose neighbours before and after touch corner to corner goes). So a drag mirrored is a curve mirrored, pixel for
  pixel, and a one-pixel curve has no doubled pixels at its steps. A drag along the line is the straight line; one
  that comes back to its start, a line out to M.
- **SHAPE**: the points are pixel centres, as the raster's lines have them; each row's crossings with the edges are
  exact fractions (an edge holds the rows from its upper end to one short of its lower, so a corner between two
  edges going on is crossed once and a peak not at all), sorted exactly, taken in pairs, the pixels from the first
  rounded up to the second rounded down; then every edge (the last back to the first) as a line. A square is SOLID
  BOX; a star drawn in one go has its middle as a hole.
- **AIRBRUSH**: a spray at (x, y) is FLOW dots, dot j at the first of eight tries t whose offset (from the 32-bit
  hash h of x, y, j, t: (h & 0xFFFF) mod (2r + 1) - r across, (h >> 16) mod (2r + 1) - r down) lies within r^2 + r of
  the middle (none of the eight: no dot); each dot is the brush stamped. A stroke sprays at its first point, then
  along each move at steps of half the SIZE (the move's end the last, 64 a move at most). A spray depends on its
  place alone and reads nothing of the picture, so the same spray twice running is the spray once: the view's pieces
  (the press, then each move with the point before) and the stroke replayed whole are the same pixels. (So the spray
  thickens as the pointer moves, not while it is held still: a still pointer gives the view no new points.)
- **The area** DITHER and GRADIENT fill is raster.js's 4-connected flood of the colour pressed on (as FILL's).
  **DITHER**: a pixel is the colour where the ordered dither's 4 x 4 threshold at (x & 3, y & 3) (Bayer: 0 8 2 10 /
  12 4 14 6 / 3 11 1 9 / 15 7 13 5) is below LEVEL, else the background: LEVEL 8 a checkerboard, and areas dithered
  apart line up. **GRADIENT**: n = RANGE colours fg, fg + 1, ... (cut at 255), over the box round the area: a pixel's
  place t of tmax is its row or column from the box's side (DOWN, UP, RIGHT, LEFT), or its distance from the box's
  middle with the box taken as a circle, isqrt(((2x - x0 - x1) h)^2 + ((2y - y0 - y1) w)^2), tmax the area's farthest
  (OUT; IN the other way). Banded: colour fg + floor(t n / (tmax + 1)). Dithered: p = floor(16 t (n - 1) / tmax),
  colour fg + (p >> 4), one more where p & 15 is above the dither's threshold, so the bands blend. In the default
  palette a run of a hue row is dark to full to white: a TV title's sky in one press.

All of it is pinned in `tests/paint-shapes.test.mjs` (the geometry of each tool, and every tool's preview against its
stroke replayed, in the three draw modes with a picked-up brush; a scene with every tool pinned by hash) and
`tests/ui/paint-shapes.js` (each tool dragged on the canvas: its shape, the view's preview the frame stored, one undo
step a stroke; the settings by `paint.opt` and on the TOOL panel; the lints with each tool and its settings shown).
Icons: `tools/icons/src/n-paint-shapes.mjs` (a rod, an arch, a frame, a block, a ring, an egg, a cut-out, a spray can,
a checkered card, a shaded card).

Found on the way: `R.ellipse`'s outline (raster.js) draws a full row through the ellipse's middle, and leaves gaps
where the outline runs flat near the top and bottom (it joins a row to the row nearer the middle, which is wider, so
each row is its two end pixels alone). OVAL does not use it; the fix in raster.js is to take, for the row dy from
the middle, the run from min(w(dy + 1) + 1, w(dy)) to w(dy) each side (w(ry + 1) = -1: the top and bottom rows
whole), as `A.paint.shapes.ovalPath` does.
