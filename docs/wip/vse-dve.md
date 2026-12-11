### 43.19 The chip's side of PAINT: colour cycling, a channel turned in depth, STEP (2026-12-11, as built)

PAINT (43.18) made the picture and the moves; this is the chip's half. Three things, each integer, each priced, each
leaving every song made before it as it was (the five goldens, `0x462e3080`, `0x9bdf61d4`, `0x54f79080`, `0x93004b00`
and `0x40d34088`, are unchanged).

**Colour cycling in the chip.** A clip's `cycle` (43.18: up to four ranges `{ lo, hi, rate, beat, rev, on }`) turns
its palette as a CLIP channel draws it, a frame at a time, at no cost to the memory. The rule, which PAINT's own twin
(the palette panel's preview) keeps too:

- The ranges in order, each on the palette the ranges before it left. A range does nothing when it is off, its rate is
  0, or it has fewer than two entries. Its entries are a = min(lo, hi) to b = max(lo, hi) (either way round), n of
  them.
- **Time** is the chip's: t, the frame period since the chip started (0 the first), so a second is t / fps, and the
  picture is the same whatever the frame rate the budget leaves (a frame dropped is a frame not drawn, not a step
  lost). **steps** = floor(t x rate / fps); with `beat`, rate is steps a beat: floor(t x TEMPO x rate / (6000 x fps)),
  TEMPO the master's, the song's tempo in hundredths of a beat a minute (the driver sends round(bpm x 100); 12,000 as
  the chip starts). s = steps mod n.
- Forward, entry a + i shows the colour that was at a + ((i - s) mod n): the colours run up the range. `rev`: a + ((i +
  s) mod n), down it.
- Then the clip's look (TINT, NEGATIVE and the rest of its page) on the turned palette, as before.
- **Cost:** 2 cycles an entry of each live range, a frame, on a CLIP channel that has a clip (a range of 256 is 512
  cycles; nothing beside a picture's 64,000 pixels).

The API: `vse_clip_cycle_clear(slot)`, `vse_clip_cycle_add(slot, lo, hi, rate, beat, rev, on)` (clamped to 0..255; at
most four, the rest left out), `vse_clip_cycles(slot)` (how many); `vse_clip_alloc` clears them. The interface:
`S88Vse.clip(slot, { pal, frames, cycle })`, and `S88Vse.cycle(slot, ranges)` alone (optional for a port's backend).
The driver sends a clip's cycling alone when its frames and palette are the ones loaded (by identity) and only its
ranges changed, so turning a range on in PAINT does not reload 4 MB.

**The DVE on a channel.** ROT X, ROT Y, ROT Z and EYE on every channel, beside X, Y and ZOOM: the channel's frame
turned in 3D and seen in perspective, by PAINT's maths (`ui/os/app/dve.js`, `DV.axes` and `DV.stamp`), integer for
integer, in the chip's C++ (64-bit products; JavaScript's floored division where it divides).

- The frame is the brush: its handle at its centre (W/2, H/2), posed at the picture's centre moved by (X, Y), z 0,
  turned ax, ay, az (R = Ry Rx Rz: spun in its own plane, then tipped about X, then turned about Y), the eye EYE pixels
  in front of the picture's middle. Each pixel of the box the frame's four corners project to (a pixel wider; all of
  the picture when a corner is at or behind the eye) is traced back to the frame; edge on (K = 0) nothing is drawn.
- **ZOOM with a turn** scales the frame about its centre in its own plane, before it is turned: a frame pixel is
  ZOOM / 256 plane pixels. The traced point is floor((256 (P1 N + K S1) + ox x ZOOM x Q x N) / (ZOOM x Q x N)), so at
  256 it is DV.stamp's exactly; the corners are scaled the same for the box.
- **All three rotations 0 (mod a turn) is the flat path**, unchanged to the pixel (whatever EYE): the goldens hold.
  The key, the blend, the wipe and the fader are the channel's, per pixel, as flat.
- **Units.** The chip: 1024ths of a turn (`P_ROT_X` 36, `P_ROT_Y` 37, `P_ROT_Z` 38, kept 0..1023, so a turn and back is
  where it was), `P_EYE` 39 (64..1024 pixels; 256 as a channel starts). The song: **degrees**, `rotX`, `rotY`, `rotZ`
  -360..360 (0) and `eye` 64..1024 (256) in `S.vidChannel`; the driver turns degrees to 1024ths by DV.deg's rule,
  floor((2048 d + 360) / 720), the nearest a half up (`vid.turn`).
- **Cost:** a turned channel costs every pixel of its box, whether the frame lands there or not, at its flat cost a
  pixel (source, blend, wipe, look) plus 2 (`DVE_COST`), with no ZOOM surcharge (ZOOM is in the trace). A frame
  edge on costs nothing. Its trail is the master's SMEAR, as 43.18 said: no frame of memory a channel.
- **Screen.** The channel's card: ZOOM, EYE (grey while the channel is not tipped or turned) and ENVELOPE a row; ROT
  X, ROT Y, ROT Z a row (degrees); the envelope's A, D, S and R four to a row (as SOURCE has them), so the
  card is no taller. Commands `vid.rotX`, `vid.rotY`, `vid.rotZ` (-360..360), `vid.eye` (64..1024); HELP's VID chapter
  has them as TURNED IN DEPTH; LO-RES's channel card has their bars under IN THE PICTURE.

**A clip stepped by notes.** CLIP's eighth setting, **STEP** (`k[7]`): TIME (0, as before: the frame periods since its
note, at SPEED), NOTES (a page a note, a flipbook: the channel's note count, through to LOOP TO and then the loop, as
time goes, PING-PONG and REVERSE as they are), PITCH (the note picks the frame: C3, note 48, the first, round the
clip's frames). RANDOM leaves it as it is (`keep` on the setting: what moves the film is not a look). Free.

**Tests.** `tests/vse88.cpp`: cycling (a range forward at 30 fps, one reversed at 25, two overlapping with one by the
beat, the ones that do nothing and cost nothing, through the chip frame by frame with its cost), the DVE (the sine's
quadrants, flat whatever the eye, a whole turn none, a quarter turn about Z standing the frame on end, ZOOM with the
turn, the mirror, edge on nothing at no cost, a tip's perspective, a corner behind the eye), STEP (NOTES, NOTES through
a ping-pong loop, PITCH), and a golden of all of it, **PAINT 0xf5944af9** (a cycling clip turned over a tipped PLASMA,
45 frames). `tests/vse88.test.mjs`: the golden through the API bit for bit; the cycling rule in JavaScript against the
chip, 840 frames of 256 entries (random ranges, tempos, both frame rates); and the DVE against `DV.stamp` itself, 21
poses (a quarter turn, tips, turns, the mirror, edge on, behind the eye, twelve at random) pixel for pixel, KEY over
black as its MATTE and ADD over black (colour 0 not black) as its REPLACE. `tests/ui/vid.js`: the card's fields, the
song's degrees into the chip, the picture turned and back, the cost up, a whole turn none, the cycling sent alone and
turning a still frame, STEP's NOTES and PITCH, RANDOM keeping it; nothing on the card overflows at its widest.
`tests/fuzz/fuzz_vse.cpp` calls the cycling and every parameter to 47.
