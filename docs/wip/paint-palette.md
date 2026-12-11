# 43.18 PAINT: the palette, colour cycling and the TV (for the spec, built 2026-12-11)

Text to merge into docs/STELLATE88.md 43.18, after "The TV's graphics" (and the "Built" paragraph's list).

**The palette, colour cycling and the TV, built 2026-12-11** (`ui/os/app/paint-palette.js`: the maths, pure, and the
commands; `ui/os/hires/pages/v-paint-palette.js`: the panels, the guides over the canvas and the preview's clock;
`tests/paint-palette.test.mjs`, `tests/ui/paint-palette.js`). Three panels under the colours: PALETTE, CYCLE and TV.
Every change to a picture's palette or its cycles is one command and **one undo step** (a drag along a bar is one too,
its moves merged); the palette's ops are `['clips', slot, 'pal', k]` when one entry changes, the palette whole when more
do, the cycles' `['clips', slot, 'cycle']`. **An empty slot is made a picture first** (one frame of colour 0 in the
palette a new picture has, as a first stroke makes it), so a palette can be set up before anything is drawn; SWAP alone
needs a picture (it has no pixels to keep).

**PALETTE.** The drawing colour's red, green and blue as bars, 0 to 15 each (`paint.gun`), and the colour with its
number and 12-bit value; a colour set whole (`paint.colour { k, value }`). From the drawing colour (FG) to the
background (BG), the two colours chosen: **SPREAD** (`paint.spread`) makes the entries between them a ramp from FG's
colour to BG's (either way round, the ends kept): entry lo + i, of n = hi - lo, has each gun p + floor((2 (q - p) i + n)
/ (2 n)), the nearest level, a half rounded up, in integers; neighbours have nothing between them and cannot be spread.
**COPY** (`paint.copyColour`) puts FG's colour in BG's place. **SWAP** (`paint.swap`) exchanges the two entries **and
the pixels of every frame** painted in them, so the picture looks the same (one op: the clip, its frames a string each
from then on, as a stroke leaves them; with colour 0 it moves what keys). **READY-MADE** (`paint.palette`): DEFAULT (a
new picture's), GREYS (entry k the grey k >> 4: sixteen of each level, black to white), TV SAFE (the default with MAKE
SAFE done); the one the picture has is lit. The pixels are not touched.

**CYCLE: colour cycling.** A picture has up to four cycles (`clip.cycle`: lo, hi, rate, beat, rev, on), each a run of
the palette turned round as it plays. The panel shows one (1 to 4; `paint.cycleRange`, the screen's), + CYCLE
(`paint.cycleAdd`: over BG to FG, or sixteen from FG when the two are one colour, the last sixteen past 240; 8 steps a
second, forward, on), - CYCLE (`paint.cycleDel`), and the one shown: its run of colours as they show now, FROM and TO,
RATE, COUNTED (A SECOND or A BEAT), DIRECTION (UP or DOWN), OFF or ON (`paint.cycleSet { k, key, value }`), and BG TO FG
(`paint.cycleFrom`: its run set from the two colours chosen). **PREVIEW** (`paint.cyclePreview`, the screen's state,
`U.paint.opt.CYCLE`): while lit the canvas shows the palette turned (`PT.palShown`, set by the screen's file, the only
one that reads the clock): the seconds since the preview began and the beats, the song's while it plays (its step / 4),
else those seconds at its tempo.

**The rule** (`PT.cyclePal(pal, cycles, seconds, beats)`, pure; the chip turns a CLIP source's palette by it, so the
screen and the song's video agree): the cycles apply in order, each on the palette the one before left. A cycle with on
0, rate 0, or fewer than two entries does nothing. lo and hi either way round: a = the lower, b = the higher (cut to the
palette), n = b - a + 1. steps = floor(beat ? beats x rate : seconds x rate) (rate: steps a second, or with beat steps a
beat); s = steps mod n, never negative (a step back is a step the other way). Forward (rev 0) entry a + i shows the
colour entry a + ((i - s) mod n) had: the colours move up the run. rev 1: entry a + i shows a + ((i + s) mod n). The
palette given is left as it was. Worked: entries 2..5 of 0..9, one step: forward 0 1 5 2 3 4 6 .., reversed 0 1 3 4 5 2
6 ..; two cycles 0..3 then 2..4, a step each: 3 0 4 1 2 5 ...

**TV.** **SAFE AREAS** (`paint.guides`: OFF, ACTION, TITLE, BOTH; `U.paint.guides` 1, 2, 3): over the canvas ACTION SAFE
(amber, 288 x 180 from 16, 10) and TITLE SAFE (cyan, 256 x 160 from 32, 20), each named in its corner. **SHOW THE KEY**
(`paint.key`, `U.paint.key`): colour 0 drawn as a checker. **TWITTER** (`paint.twitter`, `U.paint.opt.TV`): over the
canvas each run that would flicker on an interlaced set framed in red, its row marked at the left edge, and the rows
counted on the panel. A pixel twitters when its luma (299 R + 587 G + 114 B, white 15,000) is above both the pixel over
it and the one under it by 3,750 (a quarter of white) or more, or below both by as much: a line one pixel high, not an
edge (lighter above, darker below) and not a line two high; a run of four such pixels or more in a row is marked
(`PT.twitter(px, w, h, pal)`: [y, x0, x1] runs; the top and bottom rows have no neighbour and are not). The frame shown,
in the palette shown (turned, while previewing). **Legal colours**: R, G, B 0..1; Y = 0.299 R + 0.587 G + 0.114 B, U =
0.492 (B - Y), V = 0.877 (R - Y), C = sqrt(U^2 + V^2); a colour is illegal when Y + C > 1.10 or Y - C < -0.20 (floats:
the screen's check). Full yellow, cyan and green, full red and blue are out; full magenta and every grey are in; 44 of
the default palette's 256 are out. The panel shows the 256, 32 a row, the illegal ones marked (a press picks the colour,
the other button the background), and how many. **MAKE SAFE** (`paint.makeSafe`, one undo step): each illegal colour
pulled toward its own grey (g = its Y x 15, rounded) in 12-bit steps, each step a fifteenth of the way for every gun
(gun = g + round((gun - g) m / 15), m from 14 down, a half away from the grey), so each gun moves a level a step at most
and the hue holds, until it is legal (a grey always is); the legal colours are left as they are. Full red becomes #D11.

**Not yet**: the chip's side (the CLIP source's palette turned by the same rule) is built beside this in the C++; the
key's checker, the guides and twitter are the screen's only (nothing of them is in the song); TV ROUND is the ellipse
tool's.
