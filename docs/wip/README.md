# Work in progress, parked

Patches that apply to the branch they were parked on (`git apply docs/wip/<name>.patch`), kept here so that an
unfinished step is not lost and is not in the build.

## native-block.patch (parked 2026-12-11)

MUSIC EFFECT DESIGN opening the machine's own effects (roadmap, DESIGN step 4's ports "or a native block for those
not yet ported"). The patch adds to the DSP-88's microcode a NATIVE block: one of the machine's own inserts run
inside a designed program, so every insert can be opened in DESIGN before its port is written.

- Engine: op NATIVE in `MicroProg.h` (two a program, priced 8 over the insert's own price), verified, loaded,
  prepared and reset in `Micro.cpp`; `Insert` passes its context through; `tests/s88micro.cpp` has its tests.
- Screen: `ui/os/core/micro.js` compiles a node of type `'FX name'` to it; DESIGN's menus NEW, THE MACHINE'S OWN, ADD
  and their commands (`ui/os/app/design.js`, `ui/os/hires/pages/v-design.js`); `tests/ui/design.js` has a test of
  them; the toolkit lints that a menu button's command is a `menu.*` one (found on the way: DESIGN's menus never
  opened, their buttons named other commands); NOISE GATE priced in the screen's table (it was 0).
- After applying: rebuild the engine's wasm (`wasm/build.sh`), which the patch does not carry.

**Not finished, and why it is parked**: an effect opened and played by a USER insert should be the insert, sample for
sample. It is not: `tests/micro.test.mjs`'s six checks (FILTER, TAPE, HARMONIZER, DRIVE, CRUSHER, PHASER on two tracks)
fail, the two renders apart by 0.3 to 0.5 % of full scale where the effect itself changes the sound by 30 to 80 %. An
insert-level harness with constant parameters and no context agreed to 1e-5, so the difference comes in with the
song: the suspects are the knob path (KMULI, KADDI, KMOV into the block's parameters, snapped to 1/1024), the context
handed through (tempo, the key input), and the block length. It is not SMART MIX and not the DSP budget (ruled out:
one track, natively, still differs from frame 63). Still to do after that: the manual's entries for the five new
commands, the MACHINE title bar's colour, spec section 49, the roadmap's entry.
