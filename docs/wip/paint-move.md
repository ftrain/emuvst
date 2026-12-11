**MOVE, as built** (2026-12-11; `ui/os/app/paint-move.js`, the model and commands; `ui/os/hires/pages/v-paint-move.js`,
the panel and the preview; `tests/ui/paint-move.js`). The animation requester of the 1988 paint programs, on the DVE's
maths: the brush (a built-in one, or a title picked up) flown from **HERE** and turned in three dimensions over the
frames, a frame a step. A panel of PAINT's (MOVE), a tool (MOVE: a press puts HERE) and twenty commands
(`paint.move.*`), every one in HELP's MOVE.

**The settings** are the screen's (`U.paint.opt.MOVE`), each a command with its own get and range (or choices), so a
surface reads and sets them as it does any value. The draw mode and the brush are the core's (DRAW MODE, the brushes).

| setting | command | | range | default |
|---|---|---|---|---|
| X, Y | `x`, `y` | HERE: where the move starts (or, TO HERE, lands), picture pixels | a picture either side | the middle |
| DX, DY, DZ | `dx`, `dy`, `dz` | how far it goes across, down, into the picture (below 0: toward the eye) | ±1024; -1024..4096 | 0, 0, 2048 |
| TURN X, Y, Z | `turnX`, `turnY`, `turnZ` | degrees: its top tipping toward you; its right side toward you; clockwise in its plane | ±3600 | 0, 0, 720 |
| STEPS | `steps` | a frame each (the bar shows their time at the video's 30 or 25 frames a second) | 1..64 | 24 |
| EASE | `ease` | EVEN, EASE IN (slow away), EASE OUT (slow to a stop), BOTH | | EASE OUT |
| CYCLIC | `cyclic` | the last step one short of the end: a loop with no seam | | off |
| TRAILS | `trails` | the steps before each drawn with it (64: ALL); a ghost with STILL | 0..64 | 0 |
| STILL | `still` | every step into the frame shown | | off |
| RAMP | `ramp` | step k in colour fg + k, a run of this many from the colour (0: off; cut at 255); COLOUR only | 2..32 | off |
| EYE | `eye` | the eye's distance: nearer, deeper perspective | 64..1024 | 256 |
| DIRECTION | `way` | FROM HERE, or TO HERE | | TO HERE |

The defaults are SPIN IN at the picture's middle. A ready-made move lights while its settings are as it set them;
changing HERE or the ramp (where, and in what colours, not the move) leaves it lit.

**TO HERE** is the move run backwards: step k is drawn at the pose of step n - 1 - k (`DV.poseAt`), so the first frame
is the far end (x + dx, y + dy, dz, turned) and the last is HERE, facing the eye on the picture's plane, which the DVE
draws exactly as a plain stamp: a title that flies in lands as it was picked up. The easing turns round with it (EASE IN
and EASE OUT swapped), so EASE OUT slows to a stop at the end as the frames play, whichever way the move goes. FROM HERE
is `DV.move` itself; TO HERE is DV.move's own loop (trails oldest first, STILL, the ramp a step a colour in the order the
frames play) over the reversed poses (`PT.move.draw`). It is the screen's: the chip receives frames, not moves.

**DRAW THE MOVE** (`paint.move.draw`) draws it into the slot from the frame shown on (an empty slot: a new picture from
frame 1), step k into frame from + k (STILL: all into the one). Frames past the picture's end are added as copies of its
last frame as it was (so a move over a background keeps the background; blank in an empty slot), then the move drawn
over each. One command, one undo step (`PT.putManyOps`). It cannot run, and says why, when the move would end past
frame 64 ("A picture has 64 frames at most, and this move would end on frame 70") or the frames it adds pass the clip
memory's room ("The clip memory has room for 5 more frames, and this move needs 6"): 4 MB is 65 frames in all slots
together, so a move of 64 frames is nearly the whole of it. The worst case (a full-picture brush near the eye, 64 steps,
every trail: 2,080 stamps of 64,000 pixels) takes about 2 seconds; a title, tens of milliseconds.

**The ready-made moves** (`paint.move.preset`, each from nothing: no distance, no turn, evenly, at EYE 256; HERE kept):

| | | |
|---|---|---|
| SPIN IN | TO HERE from DZ 2048, two turns about Z, 24 steps, EASE OUT | the station ident: far away, spinning, lands and stops |
| FLY ACROSS | from just off the left edge (by the brush's width) to just off the right, 24 steps, BOTH, TRAILS 6 | a wipe-on of a strap |
| TUMBLE | DZ 1024, two turns about X and a quarter about Z, 32 steps, EASE IN | head over heels away |
| CARD FLIP | half a turn about Y, 12 steps, BOTH | its back shows, mirrored |
| ZOOM AWAY | DZ 3072, 24 steps, EASE IN, every trail | a tunnel toward the perspective centre |
| REVOLVE | a whole turn about Y, 32 steps, CYCLIC | a revolving logo that loops without a seam |
| SPIRAL | DZ 1024, a turn about Z, 16 steps, STILL | the classic trail on a still picture |
| SWOOP IN | TO HERE from 320 right, 60 up, DZ 768, turned 60 about Y, 24 steps, EASE OUT, TRAILS 4 | a title flown in |

**The preview** (an overlay over the canvas while the MOVE panel is open): every step's outline, the brush's four
corners put through `DV.project` with the move's EYE (so an outline is where that step's pixels will go, and a turn past
90 degrees shows), the steps between in the well's light blue, the first white and the last amber, each with a dot at its
first corner (the brush's top left, so a flip or a spin is seen) and the first and last with a black shadow; the path of
the handle; a cross at the perspective centre (the picture's middle), where a move into the distance goes. Lines are cut
to the canvas before they are drawn, so a corner far off the picture costs nothing.

**The TV's graphics in MOVE.** The last outline turns orange when the move comes to rest across the edge of TITLE SAFE
(80%: a corner on the picture and one outside 32 and 20 pixels in), where a set may cut a landing title; one that ends
wholly off the picture (FLY ACROSS) is not warned. The RAMP runs the trail down a run of the default palette's shades
(sixteen a hue from 32), which the palette's colour cycling then turns, so the trail moves on the screen at no cost in
memory. STEPS shows its time at the video's rate (24 steps: 0.80 seconds at 30, 0.96 at 25). The perspective centre is
the picture's middle, as on a broadcast DVE. PLAY (`paint.move.play`) flips through the picture's frames on the canvas at
the video's frame rate, and stops when the panel is closed.

**The MOVE tool** (`kind: 'click'`, `cmd: 'paint.move.place'`): a press puts HERE (no stroke, no undo step); while it
is held the brush is shown there as it rests. Choosing it shows the MOVE panel. The panel's PLACE chooses it.

**The panel** (it fits 167 pixels tall at its full pitch, and closes up to 117): the eight ready-made moves four a row;
X and Y, DX and DY, DZ and EYE, TURN X and TURN Y, TURN Z and STEPS, TRAILS and RAMP as bars two a row; EASE, CYCLIC and
STILL; FROM HERE or TO HERE, PLACE, PLAY and DRAW THE MOVE. RAMP is a ghost outside DRAW MODE COLOUR (it colours the
brush's shape), TRAILS with STILL, PLAY with one frame, DRAW THE MOVE when it cannot run (its tip says why).

**Tests** (`tests/ui/paint-move.js`): the settings set by their commands and read by a surface; DRAW THE MOVE of 8 steps
with trails and a ramp into an empty slot is 8 frames, each exactly what `DV.move` makes on blank frames, one undo step
taking it all; SPIN IN (TO HERE) lands exactly as a plain stamp and its frames are the poses backwards with the easing
turned round; frames added past the end are copies of the last, the frame before kept; STILL puts every step in one
frame; past 64 frames and past the memory's room it says why (the ghost's tip too); the MOVE tool puts HERE with a
press and stores nothing; PLAY shows the frames round and stops with the panel; every ready-made move lights and the
preview draws an outline a step; the lints hold with the panel shown (empty, painted, MATTE, STILL, playing).
