# STELLATE 88: the ten-minute demo

One pass through the machine, in the order that shows it best. Every click and every console line is given. The times
are a guide. Run it at 1280x800 or larger, in a fresh tab, with the sound on. Open `ui/index.html?boot=off` to skip the
start-up screen, or let it run and click once to start.

`` ` `` opens the console. ESC closes it: with the console's line focused, `` ` `` types a backquote.

## 1. RIVER (0:00 to 1:30)

1. FILES, then DISK BOX, then the RIVER disk under DEMOS. Eight tracks load: DRUMS, BASS, KEYS, PAD, TEXTURE, LEAD,
   SINGER and CHOIR.
2. PLAY. Let it run through the intro. The meters at the top right and on MIX move.
3. NOTES: the piano roll for the selected track. Click LEAD in the track list to show the hook.
4. MIX: eight strips, the sends, the master. Leave it playing.

## 2. SOUND (1:30 to 3:30)

1. SOUND, with KEYS selected. The card for each operator shows its kind, its envelope and its settings.
2. Click an operator's kind. The pop-up lists every kind: the old ones and the eight new ones (PHYS, ADD, SPECTRA,
   VECTOR, LA, SHAPER, FORMANT and CHAOS). Pick SHAPER, then PHYS, and play a few keys on the keyboard at the bottom.
3. PRESET, then PAD under CATEGORIES, then VECTOR PAD. (A preset is two clicks now: the category, then the sound.)
4. The CHOR field on the card is the operator's chorus. Drag it up a little and play a chord.
5. Stop with the square button next to SCENE.

## 3. THE STUDIOS and the racks (3:30 to 5:00)

1. DESIGN, then THE STUDIOS. Each studio is a period workshop: THE TAPE STUDIO, THE OSCILLATOR STUDIO, THE GRANULAR
   OSCILLATOR and the rest.
2. Open THE TAPE STUDIO, then TAPE LOOP. Show the BOARD view, then the RACK view: the same patch as a row of modules.
3. `` ` `` and type:

        rack east

   DESIGN builds EAST, a whole voice, as a rack of modules patched with cords. The console lists the cords as they go
   in, and the voice is printed into operator A. Play a few keys, then ESC.

## 4. The console teaches (5:00 to 7:30)

1. `` ` `` and type:

        lesson fugue

   The lesson says its first step and plays it. Type the step's link number, `1`, to go on. Two or three steps are
   enough. Do not type `next`: in the console that word moves the cursor, not the lesson. `lesson next` also works.
2. Finish or leave the lesson before the course. Then:

        course counterpoint

   The course card opens at 1 OF 9. WRITE, then put a wrong line on NOTES (two voices a fifth apart, moving in
   parallel). CHECK. The marks show on NOTES under the faults. TUCK puts the card away, so the console behind it can be
   read.
3. Show the finished piece:

        open fugue

   FUGUE FOR THREE loads. Type `1` (RUN) and it plays.

## 5. VID (7:30 to 9:00)

1. FILES, then NEW RIVER. PLAY. VID shows a channel playing the song's picture.
2. Stop. FILES, then KARAOKE AT THE MALL. PLAY, then VID, then KARAOKE: the words go by under the picture, a word at a
   time.
3. RENDER KARAOKE starts a render of the song to a file. Show it running for a few seconds, then STOP THE RENDER.

## 6. LO-RES (9:00 to 10:00)

1. Open `ui/index.html` on a phone, or at 390x844 in the browser's device view. The same machine, on a portrait screen.
2. PLAY, then SOUND (the kinds are the same, on a sheet), then MORE, then STUDIOS and COURSES.
3. End on MIX with the song playing.

## What to avoid

- **CHIP LOAD on the new video songs.** NEW RIVER, KARAOKE AT THE MALL and CHANNEL 88 SIGN-OFF run their video channels
  over the budget: the CHIP LOAD reads 190 to 210% and goes red, and VID drops to 15 frames a second (10 on LO-RES).
  The sound holds. Do not open the chip's load page on these songs.
- **`next` in a lesson.** It moves the console's cursor. Use the step's number or `lesson next`.
- **A lesson and a course at once.** `course counterpoint` during a lesson runs both, and `open run` then swaps the
  course's song out under the card. One at a time.
- **HEAR on the course card.** It plays the example without the transport: PLAY does not light and the position does
  not move.
- **The course card over the console.** It dims the log. TUCK first.
- **Preset names.** Two presets in the PAD and POLY lists carry names that are due to be renamed. Pick VECTOR PAD.
