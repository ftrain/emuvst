# emuvst

A synth plugin (VST3, AU, standalone) that is a Commodore 64. It boots an
emulated C64 inside your DAW, runs real C64 synth software on it, and feeds
your track's MIDI into the C64 through an emulated MIDI cartridge. The sound
comes from the emulated SID chip, and the plugin window shows the C64's screen.

![emuvst running Cynthcart and SID303](docs/screens.png)

## What it's built from

| Part | Project | License |
|---|---|---|
| Plugin | [JUCE](https://juce.com) 9 | AGPLv3 or commercial |
| C64 (6510, CIAs, VIC-II) | [floooh/chips](https://github.com/floooh/chips) `c64.h` | zlib |
| Two SID chips | [reSID](https://github.com/libsidplayfp/resid) | GPLv2+ |
| MIDI cartridge | `src/Machine.cpp`: a 6850 ACIA wired like a Datel/Siel/JMS cartridge | MIT |

The C64 software, downloaded when you build:

| App | What it is | License |
|---|---|---|
| [Cynthcart](https://github.com/PaulSlocum/cynthcart) by Paul Slocum | Live-performance synth: arpeggiator, portamento, 30 presets | personal use only |
| [SID303](https://github.com/grue74/sidsynth) by Jarkko Lehti | TB-303-style acid bass with step sequencer | GPLv3 |
| [SID101](https://github.com/grue74/sidsynth) by Jarkko Lehti | SH-101-style lead synth with sync, sub and arpeggiator | GPLv3 |

**Load PRG...** runs any other C64 program. MIDI only reaches it if it reads a
Datel/Siel/JMS MIDI cartridge.

## Build

You need CMake 3.22+, a C++17 compiler and git. On Linux, also install JUCE's
dependencies:

```sh
sudo apt install libasound2-dev libx11-dev libxrandr-dev libxinerama-dev \
  libxcursor-dev libxi-dev libxcomposite-dev libfreetype-dev libfontconfig1-dev libgl-dev
```

```sh
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target EmuVST_VST3 EmuVST_Standalone
cmake --build build --target smoketest && ctest --test-dir build
```

Configuring downloads JUCE, chips and reSID, plus the C64 ROMs and the apps.
Everything is pinned to a release tag or commit, and the ROMs and apps are
also checked by SHA-256. The plugin ends up in
`build/EmuVST_artefacts/Release/`. `smoketest` boots each app with no window,
plays notes into it, and checks that sound comes out.

This has been built and tested on Linux only. JUCE also targets macOS and
Windows, but those builds haven't been tried.

## Play

- Put it on an instrument track and play. All three apps listen on every MIDI
  channel.
- Click the C64 keyboard under the screen to type on the C64. Holding the
  mouse down on a key holds the key, so Cynthcart's piano rows (QWERTY and
  the numbers) work too. SHIFT, C= and CTRL stay down until you click the next
  key: C= then F3 is C=+F3. SHIFT LOCK stays down until you click it again.
  The CRSR keys work like a real C64's (down and right), except that clicking
  the top or left half goes up or left, which on a C64 takes SHIFT. For an
  easier way, the arrow keys right of the space bar (which a real C64 doesn't
  have) each go their own way. The key
  legends and graphics come from the C64's own KERNAL and character ROMs.
- Drag the bottom-right corner to resize the window.
- Or click the screen and use your computer keyboard, if your host passes keys
  to plugins: letters, digits, F1–F8, the cursor keys, Return, Home, Backspace
  (DEL) and Esc (RUN/STOP).
- In Cynthcart, press RETURN for a page of its key commands. In SID303 and
  SID101, F1/F2 or the cursor keys pick a parameter, F3/F4 change its value
  and C= with F3/F4 changes the preset.
- The menu at the top right picks the SID chip: the 6581 (original C64) or the
  8580 (later C64C). The SidSynth apps are tuned for the 8580.
- There's a second SID at $DF00, where a SIDcart II stereo cartridge puts it.
  The first SID plays on the left, the second on the right. Programs that only
  use one SID play in the centre. Cynthcart uses both: by default it doubles
  its voices across them for stereo, and its 6-voice mode gives each SID three.
- The plugin saves the chosen app and SID model with your project, including
  the program itself if you loaded your own PRG.

## How it works

`processBlock` runs the C64 one clock cycle at a time until reSID has produced
enough samples for the block. Each MIDI event goes into the cartridge's
receive queue at its exact sample position, and the cartridge passes the bytes
on at MIDI's real 31250 baud, raising an IRQ for each one. The C64 program
handles the interrupt, reads the byte and plays the SID. Switching apps boots
a fresh C64 off the audio thread and swaps it in, so the old app keeps playing
until the new one is ready. On the test machine the emulator used about 18% of
one CPU core.

Not emulated: MIDI out, and the disk drive, so apps can't save or load files.

## STELLATE 88

STELLATE 88 is a second plugin in this repository: a groovebox from 1986 that never
existed. It has eight ISD-88 sound chips, one per track. Each chip plays 8
voices of 4 operators: oscillators, samples, or a formant voice that sings the
track's lyric word by word, arranged by 8 FM algorithms. Each voice has a
filter with drive and grit, an AGE control, two LFOs and a 6-route mod matrix.
A DSP-88 has three effect slots that every track sends to: HALL, PLATE, ROOM,
GATED, ECHO, PING-PONG, ENSEMBLE, FLANGER, PHASER, CRUSHER and DRIVE. A step
sequencer plays a pattern on each track, with its own length and time
division, probability, conditions, ratchets, offsets, groove, humanise and an
automation lane. Scenes switch patterns at the bar, and a song arranger chains
them. You can resample the master or one track, grab the last 30 seconds from
a tape loop, chop a sample into slices and play the slices as a kit, and
import your own sounds.

It has no emulated CPU and no C64. The engine (`src/stellate88/`) is plain C++17
with no JUCE in it. It is a port of the JavaScript prototype engine, and it
loads the prototype's song format. The screen is HTML (`ui/`) shown in the
plugin window. `ui/bridge.js` connects the screen to the engine and documents
the protocol between them.

### Build

```sh
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --target STELLATE88_VST3 STELLATE88_AU STELLATE88_Standalone
cmake --build build --target s88test && ctest --test-dir build
```

The plugins end up in `build/STELLATE88_artefacts/Release/`. Copy them to
`~/Library/Audio/Plug-Ins/VST3` or `.../Components` on macOS. Everything in
`ui/` is built into the plugin, so changing the screen means rebuilding.
`s88test` plays the demo song for 12 seconds in each mode. It checks the
sound, speech, chop, capture, MIDI routing, recording and host sync, and
prints the CPU time. On an M1 Ultra the demo song uses about 5% of one core
with all eight tracks playing at once.

### Use it in Ableton Live

- Put STELLATE 88 on a MIDI track. Its own sequencer follows Live's tempo and
  transport. In SONG mode it follows Live's bar position. In PATTERN mode the
  patterns line up with Live's bars. When Live is stopped, the PLAY button on
  the screen runs the sequencer on its own. Turn off SYNC TO HOST if you don't
  want STELLATE 88 to follow Live.
- Each track listens on its own MIDI channel, 1 to 8 in the demo song. With
  FOLLOW on (the default), notes on a channel that no track listens on go to
  the track that's selected on the screen. So the MIDI track that STELLATE 88 sits
  on plays whichever part you're editing.
- To play a part from another MIDI track, set that track's "MIDI To" to the
  STELLATE 88 track and pick the part's channel underneath.
- STELLATE 88 handles note on and off, velocity, pitch bend (±2 semitones), the
  mod wheel (the MOD WHEEL source in the mod matrix), sustain (CC64) and all
  notes off (CC123). On a drum track, C1 plays the first pad and the next seven
  notes play the others.
- If the internal sequencer is recording (REC), notes you play are written
  into the pattern.
- To mix the parts separately, create audio tracks, set their "Audio From" to
  the STELLATE 88 track, and pick "Track 1" to "Track 8" in the menu below. Those
  outputs are dry: they come before the effects. Every part still feeds the
  effect sends and the main output.
- Each part's LEVEL, PAN, CUTOFF, RESONANCE, AGE and SEND A, B and C, plus the
  master level and the three effect returns, can be automated. On a drum part,
  CUTOFF, RESONANCE and AGE shift every pad from where it's set.
- Live saves the song, the plugin settings and the samples you've made with
  the set.

### Samples, wavetables, presets, songs and the band

The sample library (`ui/samples.json` + `ui/samples.wav`: 16-bit mono, 32 or
44.1 kHz per sample, about 28 MB, 299 instruments in 644 zones with their loop
points) is built by `tools/make_library.py` from three permissive sources only:

- [FluidR3 GM](https://packages.debian.org/source/sid/fluid-soundfont) by Frank Wen, MIT
  (its melodic keymaps and its eight drum kits as one-shots);
- [FreePats](https://freepats.zenvoid.org/), CC0 (the FSBS electric guitars, the
  tenor saxophone, Upright Piano KW);
- the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) (VCSL), CC0.

`ui/CREDITS.txt` lists every source, its licence and the FluidR3 licence text.
The wavetable ROM (`ui/tables.json` + `ui/tables.wav`, 50 sets of up to 8
frames: the saw and square sets, PWM, sync, additive, vowels and formants,
FM-made, late-80s digital sets, noise, and single cycles taken from the
samples) is made by `tools/make_tables.py`.

The factory presets (`ui/presets/`: 190 patches, 18 kits, send effects,
inserts, mangle chains and grooves) are written by `tools/make_presets.js`; the
songs (`ui/songs/`, listed in `index.json`: RIVER finished, ACID JAM, TRANCE
GATE, CHOIR, EUCLID, songs the band built, and the INIT template) by
`tools/make_songs.js`. `node tools/check_content.js` checks all of it against
the spec and the library.

The Stellate band (`ui/stellate.js`, section 8 of `docs/STELLATE88.md`) is a
port of the composer in Stellate's lilguys firmware: pick one of the 516 genres
in `ui/genres.json` (made by `tools/make_genres.py` from Stellate's genre data,
with each genre's place on Stellate's star map) and it writes the whole song:
the form, the chord track, a pattern per section per member, the clips, the
scenes and the sounds. `addMember` adds a member from any genre to a song the
band made (a chant, then a drummer from trip hop); `buildPath` makes a song
that travels across the star map, a genre a section. `node tools/test_band.js`
builds every genre at three seeds and checks each note is in key and off
clashes; `tools/band-spread.txt` shows what it wrote for a spread of genres.

The screen's pixel font is [Silkscreen](https://github.com/googlefonts/silkscreen)
(`ui/fonts/`), under the SIL Open Font License 1.1 (`ui/fonts/OFL.txt`).

## Licensing

This repository's code is MIT-licensed. A built EmuVST also contains JUCE
(AGPLv3 unless you have a JUCE license) and reSID (GPLv2+), so the binary as
a whole is covered by AGPLv3. A built STELLATE 88 contains JUCE but not reSID; its
samples are CC0 (VCSL, FreePats) and MIT (FluidR3 GM), and its font is under the SIL Open Font License.

A built EmuVST also embeds the Commodore 64 ROMs (still under copyright) and
Cynthcart (licensed for personal use only). That's why the build downloads
them rather than this repository shipping them. Keep your builds to yourself
unless you swap those out.
