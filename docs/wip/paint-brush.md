**The brush you pick up, the colour picker and MAGNIFY** (`ui/os/app/paint-brush.js`, its drawing
`ui/os/hires/pages/v-paint-brush.js`, `tests/ui/paint-brush.js`). Three tools and the BRUSH panel, all the screen's:
the brush, its changes and the magnification are never in the song and never an undo step (CUT OUT's fill is).

- **BRUSH** (a box of dashes round a red ball; `kind: 'shape'`, `band: 'box'`, `cmd: 'paint.grab'`): drag a box over
  the picture and it is picked up as the brush, `paint.grab { pts }`: the box from the press to the release, cut to the
  picture (a box wholly off it picks nothing up), its pixels as they are (`R.grab` of the frame shown), its **key the
  background colour**, its handle in the middle. It is drawn with at once: the brush becomes YOUR BRUSH, DRAW MODE
  MATTE (its own colours, its key left out) and the tool DRAW (when it was picked up with BRUSH), as the paint
  programs of 1988 went back to drawing. In COLOUR it is a stencil, its shape in the colour; in REPLACE a block, its
  key too. Its setting **CUT OUT** (off, on) leaves the box filled with the background colour: then the pick-up is a
  stroke, the frame stored, one undo step; undone, the picture is back and the brush stays picked up.
- **The brush changes** (the BRUSH panel's buttons; each makes a new brush from the one picked up, which is drawn with
  from then on; each wants a brush picked up):

  | command | button | what it does |
  |---|---|---|
  | `paint.brushFlipX` | FLIP X | left to right |
  | `paint.brushFlipY` | FLIP Y | upside down |
  | `paint.brushTurn` | TURN | a quarter turn clockwise: the pixel (x, y) to (h - 1 - y, x), w and h swapped |
  | `paint.brushDouble` | DOUBLE | each pixel two by two (no side past 320, the picture's width) |
  | `paint.brushHalve` | HALVE | each two by two one pixel: its first that is not the key, across then down, so a line one pixel wide is kept (an odd side's last column or row a block of its own); not below one pixel |
  | `paint.brushColour` | COLOUR | every pixel but the key in the colour drawn in (not when that colour is the key: the brush would vanish) |
  | `paint.brushOutline` | OUTLINE | grown a pixel each side, every key pixel beside the shape (left, right, above or below) in the colour drawn in |
  | `paint.brushHandle` | HANDLE | where the pointer holds it: the middle (w/2, h/2, rounded down), then the corners clockwise from the top left, then the middle again |

  The handle is a **place** of the brush's box, kept through a change: a brush held by its top left corner is held by
  its top left corner flipped, turned or doubled; one picked up is held by its middle. The changes are pure functions
  of a brush (`A.paint.brushOps`), integer and exact, so DOUBLE then HALVE is the brush again and four TURNs are none.
- **PICK** (an eyedropper; `kind: 'click'`, `cmd: 'paint.pick'`): the colour under the pointer becomes the one drawn in
  (`paint.fg`); off the picture, nothing.
- **MAGNIFY** (a magnifying glass; `kind: 'click'`, `cmd: 'paint.magnify'`): each press shows the picture twice as
  big, its middle on the pixel pressed, 1X, 2X, 4X, and a press at 4X the whole picture again. `paint.zoom { value }`
  (1, 2 or 4: the panel's 1X 2X 4X) magnifies about the middle of the view; `paint.pan { dx, dy }` moves the magnified
  view by picture pixels (the panel's arrows: a quarter of the view a press; not at 1X). The view's corner (`U.paint.zx`,
  `zy`) is kept on the picture: 0 to 320 - 320/zoom across, 0 to 200 - 200/zoom down. The canvas draws that part,
  160 x 100 at 2X and 80 x 50 at 4X, at the canvas's size, and a press lands on the picture pixel under it: at 4X each
  is 8 screen pixels square.
- **The BRUSH panel**: the brush picked up shown bigger (a whole number of screen pixels a brush pixel, up to 8, on a
  checker where its key is), its handle marked; FLIP X, FLIP Y, TURN, HANDLE and DOUBLE, HALVE, COLOUR, OUTLINE; its
  size and where it is held (24 X 16, HELD BY THE MIDDLE); then MAGNIFY 1X 2X 4X, the four arrows and where the view's
  corner is (AT 80,50).
- **The brush under the pointer**: while the brush picked up is the brush and a tool that draws with it is chosen (one
  with its own drawing, not a press alone: DRAW, not FILL), its box follows the pointer over the canvas, in MATTE with
  its own colours in it.

**Built 2026-12-11:** the three tools (`pickup`, `dropper` and `magnifier` icons, `tools/icons/src/o-paint-brush.mjs`),
`paint.grab`, `paint.pick`, `paint.zoom`, `paint.magnify`, `paint.pan`, the eight brush changes, the BRUSH panel, the
brush under the pointer, HELP's area THE BRUSH YOU PICK UP, and `tests/ui/paint-brush.js` (a box picked up pixel for
pixel and stamped back in MATTE and COLOUR, each change's size and pixels, the handle's places, CUT OUT's one undo step,
PICK, MAGNIFY by presses and by the panel, a stroke at 4X on the pixel under the pointer, the lints).
