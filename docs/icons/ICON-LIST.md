# Every icon, in batches of 48

Made by hand from docs/icons/METAPHORS.md (what each is a picture of), the icons in ui/os/toolkit/icons.js (the sizes drawn), the
commands that show each icon (their tooltips: what it does), and a run of the UI tests with ICON_LOG set (the sizes the
screens asked for). 214 icons, then the 15 pointers.

## The sizes

An icon is never scaled: each size is its own drawing, one pixel a dot (ui/os/toolkit/icons.js, G.icon). LO-RES draws two dots
a pixel, so there it asks for the drawing at twice the size; with none, the smaller one is drawn doubled.

| size | what it is for |
|---|---|
| 12 | a button glyph (transport, edit, arrows, files, most commands) |
| 16 | tools, effects and inserts, remix pads, mangles, the small operator kinds |
| 24 | a 12 glyph on LO-RES (two dots a pixel), and a few bigger HI-RES buttons |
| 32 | the operator kinds on HI-RES; a 16 icon on LO-RES |

Today: 68 icons are drawn at 12 and 24, 50 at 12 and 16, 26 at 16 and 32, 24 at all four, 22 at 12, 16 and 24, 11 at 12
only, 9 at 16 only, 3 at 12, 16 and 32, 1 at 16 and 24. The UI tests fail when a screen asks for a size an icon is not
drawn at, so every size a screen needs exists. "Asked for" is what one quick run of the tests saw; a dash means that run
never drew it.

## Batch 1: icons 1 to 48

| # | icon | group | sizes drawn | asked for | a picture of | what it does |
|---|---|---|---|---|---|---|
| 1 | `play` | Transport | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a green triangle: go | **Go.** 7 commands, e.g. "Play the song from here"; "Play the song from bar 1"; "Set the operator's position to this frame". |
| 2 | `stop` | Transport | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a square block: stop | **Stop.** 2 commands, e.g. "Stop every moving gesture"; "Stop, and release every note". |
| 3 | `rec` | Transport | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a red lamp: record | **Record.** 4 commands, e.g. "Record two bars of the master into a new sample, from the next bar"; "The last 30 seconds of the mix. Drag across to keep a piece as a sample"; "Record moves into the playing pattern as lanes". |
| 4 | `loop` | Transport | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | an arrow going round: go round again | **Go round again.** 2 commands, e.g. "The clip's loop runs back and forth (channel 1)"; "Loop INTRO B from its start". |
| 5 | `metro` | Transport | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a wooden metronome, its arm swinging | **A wooden metronome, its arm swinging.** 3 commands, e.g. "In milliseconds. Click to sync to the tempo"; "Lock the time to the tempo"; "Metronome on or off". |
| 6 | `plus` | Edit | 12, 24 | HI-RES 12, 24; LO-RES 12 (drawn 24) | a green cross: add one | **Add one.** 21 commands, e.g. "Add a scene of what the tracks play now, after the chosen section"; "Add a scene to the end of the song"; "Scene at the end of the song, for four bars". |
| 7 | `del` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a red X: remove this one | **Remove this one.** 14 commands, e.g. "Close the chord editor"; "Let the selection go"; "Close". |
| 8 | `trash` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a metal dustbin with its lid: delete | **Delete.** 20 commands, e.g. "Remove the section from the song. Its scene stays"; "Take the chord out of the sequence"; "Delete the sequence". |
| 9 | `dup` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | two sheets of paper, one copied from the other | **Two sheets of paper, one copied from the other.** 12 commands, e.g. "Repeat this section as a ghost that changes with it"; "The same chord again, after it"; "Copy this sequence". |
| 10 | `undo` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | an arrow turning back to the left | **An arrow turning back to the left.** 3 commands, e.g. "Undo every SMART MIX change"; "Undo the last NEW SONG or MIX IN"; "Undo". |
| 11 | `redo` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | an arrow turning back to the right | **An arrow turning back to the right.** 1 command, e.g. "Redo". |
| 12 | `init` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a broom, standing on its bristles: sweep it back to plain | **Sweep it back to plain.** 14 commands, e.g. "This word goes back to how the dictionary says it"; "Clear every note and lane"; "Clear the lane". |
| 13 | `rename` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a name field and the text cursor: type a new name | **Type a new name.** 10 commands, e.g. "Retype what this note sings, or its sounds in slashes"; "Type the word above this note. Space or a hyphen goes on to the next"; "How this word sounds everywhere in this song, in sounds like R IY1 D". |
| 14 | `check` | Edit | 12 | — | a green tick: done | **Done.** Drawn by track.lang, track.wordsFrom. |
| 15 | `power` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | the power switch sign: on and off | **On and off.** 9 commands, e.g. "Turn the lane on or off"; "Turn this mangle on"; "Automorph on or off. It restarts on each note". |
| 16 | `gear` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a steel cog: settings | **Settings.** Drawn by kit:936, dialog title (kit). |
| 17 | `link` | Edit | 12, 16, 24 | HI-RES 12, 16; LO-RES 12 (drawn 24) | two links of a chain: joined | **Joined.** 6 commands, e.g. "Make this ghost its own scene"; "Tie the step into the next one"; "Join touching notes of the same pitch". |
| 18 | `random` | Edit | 12, 24 | — | two arrows crossing: shuffled | **Shuffled.** 1 command, e.g. "Random values within the range drawn". |
| 19 | `dice` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a die showing five: at random | **At random.** 3 commands, e.g. "New seed"; "A random genre"; "The song of the next seed, 2". |
| 20 | `bake` | Edit | 12 | — | a loaf of bread: bake into notes | **Bake into notes.** Named in bridge.js. |
| 21 | `fill` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | two drumsticks over a drum: a fill | **A fill.** 2 commands, e.g. "Give the scene the next colour"; "Hold to play the fill steps". |
| 22 | `more16` | Edit | 12, 16, 32 | HI-RES 12; LO-RES 16 (drawn 32) | three dots: there is more | **There is more.** 2 commands, e.g. "Open"; "A list". |
| 23 | `smartmix` | Edit | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a fader and a magic sparkle over it: the mix set by itself | **The mix set by itself.** 1 command, e.g. "Set each track's level, pan, EQ and sends by its role". |
| 24 | `up` | Arrows | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a blue arrow up | **A blue arrow up.** 3 commands, e.g. "Every chord of the sequence a step up"; "Transpose every note up a semitone"; "Play the previous instrument". |
| 25 | `down` | Arrows | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a blue arrow down | **A blue arrow down.** 3 commands, e.g. "Down the table"; "Play the next instrument"; "Show every control of DRUMS". |
| 26 | `left` | Arrows | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a blue arrow left | **A blue arrow left.** 5 commands, e.g. "Reverse the selection"; "Earlier in the chain"; "Back to SOUND". |
| 27 | `right` | Arrows | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a blue arrow right | **A blue arrow right.** 16 commands, e.g. "Follow the playhead"; "Scroll along the song"; "Set how many bars a section plays". |
| 28 | `caret` | Arrows | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a small black triangle: a menu opens here | **A menu opens here.** 7 commands, e.g. "How this word is said: the song's own way, or the dictionary's"; "Section menu: launch, rename, colour, ghost, unlink, remove"; "Choose what this lane moves". |
| 29 | `save` | Files | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a 3.5" floppy disk: keep it | **Keep it.** 5 commands, e.g. "Keep this pattern as a groove preset"; "Keep this chain of mangles as a set of your own"; "Save this sound to the library as a user preset". |
| 30 | `open` | Files | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a yellow folder, open | **A yellow folder, open.** 2 commands, e.g. "Open undefined"; "Open a song you saved, or a demo". |
| 31 | `export` | Files | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a green arrow out of a tray: send it out | **Send it out.** 1 command, e.g. "Export the song as a floppy PNG". |
| 32 | `import` | Files | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a blue arrow into a tray: bring it in | **Bring it in.** 5 commands, e.g. "A Scala file: a scale, or a keyboard map over the tuning there"; "Paste at the playhead"; "Import samples or an instrument (WAVs by note, SFZ, SoundFont), or drop them". |
| 33 | `newdoc` | Files | 12, 16, 24 | HI-RES 12, 16; LO-RES 12 (drawn 24) | a clean page, its corner turned, and a green plus: a new one | **A new one.** 3 commands, e.g. "A new chord sequence (I IV V I to start)"; "Start an empty song at 120 BPM"; "Start a song: the EMPTY SONG disk, first in the disk box". |
| 34 | `folder` | Files | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a yellow folder: a category | **A category.** 2 commands, e.g. "0 instruments"; "Show undefined". |
| 35 | `star` | Files | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a gold star: a preset, a favourite | **A preset, a favourite.** 15 commands, e.g. "WHAT COMES NEXT"; "A SEQUENCE"; "Load a groove preset". |
| 36 | `newnotes` | Files | 12 | HI-RES 12 | a note and a green plus: a new pattern | **A new pattern.** 1 command, e.g. "New empty notes for DRUMS". |
| 37 | `pencil` | Notes tools | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a yellow pencil: draw | **Draw.** 8 commands, e.g. "Put the syllables typed onto the notes, one a note"; "Draw notes. Click a note to remove it"; "Draw a note (or a chord)". |
| 38 | `eraser` | Notes tools | 12 | — | a pink and blue eraser: rub it out | **Rub it out.** 1 command, e.g. "Remove the note". |
| 39 | `hand` | Notes tools | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | an open hand: pick it up, move it | **Pick it up, move it.** 17 commands, e.g. "Move a section along the song"; "Drag a chord to another place in the sequence"; "Select notes to move or edit them". |
| 40 | `piano` | Notes tools | 12, 16, 24, 32 | HI-RES 12; LO-RES 12, 16 (drawn 24, 32) | piano keys: play it on the keys | **Play it on the keys.** 3 commands, e.g. "Play the slices on PAD 1, one a key from C4 up"; "Play notes on the selected track"; "Play the note. Lower on the key is louder". |
| 41 | `steps` | Notes tools | 12 | HI-RES 12 | two rows of step keys, some lit: the step grid | **The step grid.** 3 commands, e.g. "Snap the selected notes to the steps"; "Play or rest the step"; "Split each selected note in two". |
| 42 | `chord` | Notes tools | 12, 16, 24, 32 | HI-RES 12, 24; LO-RES 12 (drawn 24) | three note heads on one stem, on the staff: a chord | **A chord.** 4 commands, e.g. "A CHORD"; "This scene plays"; "Choose the chord sequence this scene plays". |
| 43 | `scale` | Notes tools | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a horseshoe magnet: snap to the scale | **Snap to the scale.** 1 command, e.g. "Keep drawn notes in the scale". |
| 44 | `fold` | Notes tools | 12 | HI-RES 12 | an accordion, its bellows pressed shut: fold the rows away | **Fold the rows away.** Drawn by v-notes FOLD. |
| 45 | `accent` | Notes tools | 12, 24 | HI-RES 12, 24; LO-RES 12 (drawn 24) | the accent mark: play it harder | **Play it harder.** 3 commands, e.g. "Accent a hit"; "Accent every hit on the step"; "Accent: louder, with a snappier filter". |
| 46 | `slide` | Notes tools | 12, 24 | HI-RES 12, 24; LO-RES 12 (drawn 24) | a playground slide: one note slides into the next (303 slide) | **One note slides into the next (303 slide).** 1 command, e.g. "Glide into this note from the one before". |
| 47 | `smooth` | Notes tools | 12 | HI-RES 12 | a clothes iron: smooth it out | **Smooth it out.** 2 commands, e.g. "Smooth the lane"; "The channel shows only while its notes play, by its envelope (channel 1)". |
| 48 | `jump` | Notes tools | 12 | — | a lightning bolt: at once | **At once.** Drawn by perform.smooth. |

## Batch 2: icons 49 to 96

| # | icon | group | sizes drawn | asked for | a picture of | what it does |
|---|---|---|---|---|---|---|
| 49 | `stairs` | Notes tools | 12 | HI-RES 12 | a staircase: in steps | **In steps.** Drawn by v-driver:346, perform.smooth. |
| 50 | `scene` | Notes tools | 12, 16, 24 | HI-RES 12, 16; LO-RES 12 (drawn 24) | a clapperboard: a scene | **A scene.** 3 commands, e.g. "A SECTION"; "Every scene in the song: launch one"; "LAUNCH A SCENE". |
| 51 | `mute` | Notes tools | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a loudspeaker with a red cross: silent | **Silent.** 4 commands, e.g. "Drop PAD NaN in ? (its ghosts too)"; "Mute the group and every track in it"; "Leave the channel out of the picture (channel 1)". |
| 52 | `speaker` | Notes tools | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a loudspeaker and its sound: hear it | **Hear it.** 3 commands, e.g. "Speak the words of this pattern once"; "Hold to hear a note as it plays now. Let go to hear its release"; "LISTEN". |
| 53 | `solo` | Notes tools | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | headphones: hear this one alone | **Hear this one alone.** 4 commands, e.g. "Solo the group: its tracks and nothing else"; "Only the soloed channels in the picture (channel 1)"; "Solo DRUMS". |
| 54 | `ruler` | Notes tools | 12, 24 | LO-RES 12 (drawn 24) | a wooden ruler: a straight line | **A straight line.** 3 commands, e.g. "A straight line between two values"; "A ramp from the lowest value to the highest"; "Change the steps and rows the SUB covers". |
| 55 | `flip` | Notes tools | 12 | HI-RES 12 | a shape and its reflection: flip it over | **Flip it over.** 3 commands, e.g. "Flip the selection upside down"; "Flip the lane: high becomes low"; "The wipe run the other way. An iris closes instead". |
| 56 | `follow` | Notes tools | 12, 16, 24 | HI-RES 12; LO-RES 12 (drawn 24) | two notes riding a chord line as it steps up: the notes follow the chords | **The notes follow the chords.** 3 commands, e.g. "Follow the chords: OFF"; "How this track follows the chords"; "Make every pitched track follow the chords, sounding as now". |
| 57 | `stutter` | Notes tools | 12 | — | a rubber stamp: the same slice again and again (small) | **The same slice again and again (small).** Drawn by remix.pad. |
| 58 | `pSong` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 16, 24; LO-RES 12, 16 (drawn 24, 32) | clips laid out on their lanes: the arrangement | **The arrangement.** 3 commands, e.g. "The song: scenes, sections and the patterns each track plays"; "See this song on ARRANGE"; "Arrange the song as a chain of scenes, or perform it live". |
| 59 | `pPattern` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 16, 24; LO-RES 12, 16 (drawn 24, 32) | two quavers, beamed: the notes | **The notes.** 4 commands, e.g. "A TRACK IN A SECTION"; "Choose the pattern this track plays in this section"; "Add a lane for undefined and open NOTES". |
| 60 | `pSound` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 16, 24; LO-RES 12 (drawn 24) | the ISD-88 sound chip on its legs, its label striped in the eight track colours | **The ISD-88 sound chip on its legs, its label striped in the eight track colours.** 7 commands, e.g. "Switch to ITS OWN SOUND where this section starts"; "Edit the pad's sound on the SOUND page"; "Other sounds this track can switch to where a section starts". |
| 61 | `pTable` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 16, 24; LO-RES 12 (drawn 24) | a stack of wave cards: the wavetables | **The wavetables.** 1 command, e.g. "Set an operator to TABLE on SOUND to open TABLE". |
| 62 | `pMod` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 24; LO-RES 12 (drawn 24) | a jack plug on its patch cord: modulation | **Modulation.** 2 commands, e.g. "Add an LFO route to undefined and open MOD"; "LFOs, mod envelope and mod matrix". |
| 63 | `pSample` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 24; LO-RES 12 (drawn 24) | a cassette: the samples | **The samples.** 1 command, e.g. "Browse, chop, import and record samples". |
| 64 | `pVoice` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 24; LO-RES 12 (drawn 24) | a microphone on its stand: the singer | **The singer.** 2 commands, e.g. "Type the words for the notes picked, or for the whole pattern"; "The words: LYRIC, SAY IT, the language, the words of another track". |
| 65 | `pMangle` | Pages and track kinds | 12, 16, 24 | HI-RES 12, 16; LO-RES 12 (drawn 24) | a laundry mangle from the front: two rollers, the crank on the top one, a sheet of notes squeezed out under them | **Two rollers, the crank on the top one, a sheet of notes squeezed out under them.** 1 command, e.g. "A MANGLE". |
| 66 | `pMix` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 16, 24; LO-RES 12, 16 (drawn 24, 32) | three faders: the mixer | **The mixer.** 2 commands, e.g. "The reverbs are last in the chain (the order follows the effects)"; "Levels, sends, inserts, effects and the master". |
| 67 | `pPerform` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 24; LO-RES 12, 16 (drawn 24, 32) | four drum pads, one lit: play it live | **Play it live.** 1 command, e.g. "Play a track live". |
| 68 | `pBand` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 16, 24; LO-RES 12 (drawn 24) | a chart of the stars: the band, Stellate | **The band, Stellate.** 1 command, e.g. "Make a song from a genre, or mix a genre into this one". |
| 69 | `pFiles` | Pages and track kinds | 12, 16, 24, 32 | HI-RES 12, 16, 24; LO-RES 12 (drawn 24) | a box of floppy disks: your songs | **Your songs.** 2 commands, e.g. "New, open, save as, export, import"; "Songs, presets and init". |
| 70 | `mPOLY` | Pages and track kinds | 12, 16, 24 | HI-RES 12, 16; LO-RES 12 (drawn 24) | a keyboard lit blue: a poly track, chords (the piano keys of NOTES, in blue) | **A poly track, chords (the piano keys of NOTES, in blue).** 2 commands, e.g. "Chords and pads, up to eight voices"; "A track playing a preset". |
| 71 | `mMONO` | Pages and track kinds | 12, 16, 24 | HI-RES 12; LO-RES 12 (drawn 24) | one note with its flag: a mono line | **A mono line.** Drawn by defs table, track header (lo-play), track.add, track header (main), track header (v-arrange), track header (v-mix), .... |
| 72 | `mDRUMS` | Pages and track kinds | 12, 16, 24 | HI-RES 12, 16; LO-RES 12 (drawn 24) | a snare drum: a drum track | **A drum track.** 4 commands, e.g. "Play and select undefined"; "Edit pad NaN, undefined, MIDI note NaN"; "Make the slices this track's kit, a slice a pad". |
| 73 | `oMANGLE` | Operators | 12, 24 | — | a laundry mangle: the notes fed through its rollers come out changed (small) | **The notes fed through its rollers come out changed (small).** Not used yet. |
| 74 | `T_MANGLE` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a laundry mangle: the notes fed through its rollers come out changed | **The notes fed through its rollers come out changed.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 75 | `oOSC` | Operators | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | a scope showing a sine: the oscillator (small) | **The oscillator (small).** Named in os/hires/pages/v-files.js. |
| 76 | `T_OSC` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a scope showing a sine: the oscillator | **The oscillator.** 1 command, e.g. "Choose the wave, by family". |
| 77 | `oPD` | Operators | 12, 24 | — | a scope with its sine bent: phase distortion (small) | **Phase distortion (small).** Not used yet. |
| 78 | `T_PD` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a scope with its sine bent: phase distortion | **Phase distortion.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 79 | `oTABLE` | Operators | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a stack of screens, each with its wave, front to back: the wavetable (small) | **The wavetable (small).** 1 command, e.g. "Select a frame". |
| 80 | `T_TABLE` | Operators | 12, 16, 24, 32 | HI-RES 12, 32; LO-RES 12 (drawn 24) | a stack of screens, each with its wave, front to back: the wavetable | **The wavetable.** Drawn by lo-sound:138, op.kind, operator card (v-sound), v-table:642. |
| 81 | `oFM` | Operators | 12, 24 | — | a transistor radio: FM, one wave bending another (small) | **FM, one wave bending another (small).** Not used yet. |
| 82 | `T_FM` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a transistor radio: FM, one wave bending another | **FM, one wave bending another.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 83 | `oPLUCK` | Operators | 12, 24 | — | an acoustic guitar: a plucked string (small) | **A plucked string (small).** Not used yet. |
| 84 | `T_PLUCK` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | an acoustic guitar: a plucked string | **A plucked string.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 85 | `oSAMPLE` | Operators | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a cassette: a recording (small) | **A recording (small).** 2 commands, e.g. "Choose a sample"; "A SAMPLE". |
| 86 | `T_SAMPLE` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a cassette: a recording | **A recording.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 87 | `oVOICE` | Operators | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a singer in profile, hair swept back, mouth open on a note (small) | **A singer in profile, hair swept back, mouth open on a note (small).** 1 command, e.g. "The choir across the whole width: singers, throats and vowels". |
| 88 | `T_VOICE` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a singer in profile, hair swept back, mouth open on a note | **A singer in profile, hair swept back, mouth open on a note.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 89 | `oDRUM` | Operators | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a snare drum and its sticks (small) | **A snare drum and its sticks (small).** 1 command, e.g. "Load a drum sound into pad 1". |
| 90 | `T_DRUM` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | a snare drum and its sticks | **A snare drum and its sticks.** Drawn by lo-sound:138, op.kind, operator card (v-sound). |
| 91 | `oOFF` | Operators | 12, 24 | — | an empty socket: nothing plugged in (small) | **Nothing plugged in (small).** Not used yet. |
| 92 | `T_OFF` | Operators | 12, 16, 24, 32 | HI-RES 32; LO-RES 12 (drawn 24) | an empty socket: nothing plugged in | **Nothing plugged in.** 1 command, e.g. "undefined". |
| 93 | `pencil16` | Wavetable tools | 16 | HI-RES 16 | a yellow pencil: exactly where you draw | **Exactly where you draw.** Drawn by v-table:16, v-table DRAW. |
| 94 | `eraser16` | Wavetable tools | 16 | — | an eraser, pink with a blue sleeve, seen from above the front: rub it out | **Rub it out.** Not used yet. |
| 95 | `smooth16` | Wavetable tools | 16 | HI-RES 16 | a paintbrush: draws and softens | **Draws and softens.** Drawn by v-table:16. |
| 96 | `step16` | Wavetable tools | 16 | HI-RES 16 | a flight of steps: a stepped wave | **A stepped wave.** Drawn by v-table:16. |

## Batch 3: icons 97 to 144

| # | icon | group | sizes drawn | asked for | a picture of | what it does |
|---|---|---|---|---|---|---|
| 97 | `bullseye16` | Wavetable tools | 16 | HI-RES 16 | a red and white target: aim the automorph | **Aim the automorph.** 1 command, e.g. "Set the automorph path by clicking frames". |
| 98 | `bullseye` | Wavetable tools | 12, 16, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a red and white target: aim at a frame | **Aim at a frame.** 7 commands, e.g. "Move through the frames automatically. Set the path on the TABLE page"; "Morph the operator to this frame"; "Morph to a frame". |
| 99 | `rotate16` | Wavetable tools | 16 | HI-RES 16 | an arrow going round: turn the cube | **Turn the cube.** 2 commands, e.g. "Turn the cube"; "Reset the cube's angle". |
| 100 | `cube16` | Wavetable tools | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a cube: the frames in three dimensions | **The frames in three dimensions.** 2 commands, e.g. "New 2 x 2 x 2 cube from the first eight frames"; "Open DRUMS's wavetable, TABLE". |
| 101 | `waterfall16` | Wavetable tools | 16 | HI-RES 16 | three waves one behind the other on a screen: the 3D view | **The 3D view.** Drawn by v-table 3D. |
| 102 | `grid16` | Wavetable tools | 16 | HI-RES 16 | four small waves on a screen in a grid: the frames laid flat, the GRID view | **The frames laid flat, the GRID view.** Drawn by v-table GRID. |
| 103 | `morph16` | Wavetable tools | 16 | — | an arrow into a frame: morph to here | **Morph to here.** Not used yet. |
| 104 | `opentable` | Wavetable tools | 12, 16, 24 | HI-RES 12 | the wavetable cube and an arrow out of it: open the table | **Open the table.** 1 command, e.g. "Open the wavetable on the TABLE page". |
| 105 | `fx:OFF` | Effects: inserts and sends | 12, 16, 32 | — | an empty socket: no effect | **No effect.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 106 | `fx:TRANCE GATE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a level-crossing barrier: the sound let through, then stopped, in time | **The sound let through, then stopped, in time.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 107 | `fx:CHOPPER` | Effects: inserts and sends | 12, 16, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a cleaver: chops the sound | **Chops the sound.** 1 command, e.g. "Chop where each hit starts". |
| 108 | `fx:FILTER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a funnel: lets some through | **Lets some through.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 109 | `fx:DRIVE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a flame: hot, driven | **Hot, driven.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 110 | `fx:CRUSHER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a wave cut into stairs on a screen: fewer bits, a lower rate | **Fewer bits, a lower rate.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 111 | `fx:AUTOPAN` | Effects: inserts and sends | 12, 16 | HI-RES 12 | two speakers and a two-way arrow over them: the sound moving between them | **The sound moving between them.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 112 | `fx:HALL` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a concert hall | **A concert hall.** Drawn by lo-mix:134, fx.type. |
| 113 | `fx:PLATE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a steel plate on springs, ringing | **A steel plate on springs, ringing.** Drawn by lo-mix:134, fx.type. |
| 114 | `fx:ROOM` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a room with a door | **A room with a door.** Drawn by lo-mix:134, fx.type. |
| 115 | `fx:GATED` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a fence: the reverb cut short | **The reverb cut short.** Drawn by lo-mix:134, fx.type. |
| 116 | `fx:ECHO` | Effects: inserts and sends | 12, 16 | HI-RES 12 | repeats, dying away | **Repeats, dying away.** Drawn by lo-mix:134, fx.type. |
| 117 | `fx:PING-PONG` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a bat and its ball: left, right | **Left, right.** Drawn by lo-mix:134, fx.type. |
| 118 | `fx:ENSEMBLE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | three singers: a chorus | **A chorus.** Drawn by lo-mix:134, fx.type. |
| 119 | `fx:FLANGER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a comb | **A comb.** Drawn by lo-mix:134, fx.type. |
| 120 | `fx:PHASER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a swirl | **A swirl.** Drawn by lo-mix:134, fx.type. |
| 121 | `fx:TAPE ECHO` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a reel of tape, the tape wound on it | **A reel of tape, the tape wound on it.** Drawn by lo-mix:134, fx.type. |
| 122 | `fx:SHIMMER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a sparkle | **A sparkle.** Drawn by lo-mix:134, fx.type. |
| 123 | `fx:COMPRESSOR` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a spring squeezed between two plates: the compressor | **The compressor.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 124 | `fx:TRANSIENT` | Effects: inserts and sends | 12, 16 | HI-RES 12 | the envelope of a hit on a screen, a sharp peak then falling away: the transient shaper | **The transient shaper.** Drawn by lo-mix:76, lo-mix:83, v-mix TYPE. |
| 125 | `fx:NOISE GATE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a garden gate shut between its posts, its latch: the noise gate, shut to the hiss, opened by the sound | **The noise gate, shut to the hiss, opened by the sound.** Drawn by lo-mix:134, fx.type. |
| 126 | `fx:FUZZ` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a round fuzz pedal, its two knobs and its footswitch: fuzz | **Fuzz.** Drawn by lo-mix:134, fx.type. |
| 127 | `fx:DOUBLER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a wave and its copy a little behind it, on a screen: doubled | **Doubled.** Drawn by lo-mix:134, fx.type. |
| 128 | `fx:REVERSE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | the envelope of a hit backwards on a screen, swelling then cut off: reversed | **Reversed.** Drawn by lo-mix:134, fx.type. |
| 129 | `fx:WIDTH` | Effects: inserts and sends | 12, 16 | — | two arrows pushing out from a line in the middle to both sides: the stereo width | **The stereo width.** Drawn by lo-mix:134, fx.type. |
| 130 | `fx:HARMONIZER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a note and its copy a third higher, in a lighter colour: the harmonizer | **The harmonizer.** Drawn by lo-mix:134, fx.type. |
| 131 | `fx:VOCODER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a string synth's keyboard with its gooseneck microphone: the vocoder | **The vocoder.** Drawn by lo-mix:134, fx.type. |
| 132 | `fx:SPRING` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a coiled spring, turn on turn, as in a reverb tank: spring reverb | **Spring reverb.** Drawn by lo-mix:134, fx.type. |
| 133 | `fx:ROTARY` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a rotary speaker: its horn spinning on top of its wooden cabinet | **Its horn spinning on top of its wooden cabinet.** Drawn by lo-mix:134, fx.type. |
| 134 | `fx:WAH` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a wah pedal from the side, its treadle rocked up on its base | **A wah pedal from the side, its treadle rocked up on its base.** Drawn by lo-mix:134, fx.type. |
| 135 | `fx:TREMOLO` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a wave on a screen, swelling and shrinking twice: its loudness rising and falling | **Its loudness rising and falling.** Drawn by lo-mix:134, fx.type. |
| 136 | `fx:EXCITER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a light bulb, lit: the sound brightened (the exciter) | **The sound brightened (the exciter).** Drawn by lo-mix:134, fx.type. |
| 137 | `fx:FORMANT` | Effects: inserts and sends | 12, 16 | HI-RES 12 | an open mouth, its lips round a vowel: the formants | **The formants.** Drawn by lo-mix:134, fx.type. |
| 138 | `fx:DE-ESSER` | Effects: inserts and sends | 12, 16 | HI-RES 12 | an S, a hiss, struck through in red: the esses taken down | **The esses taken down.** Drawn by lo-mix:134, fx.type. |
| 139 | `fx:RING MOD` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a ring with a cross in it: the ring modulator's sign, two signals multiplied | **The ring modulator's sign, two signals multiplied.** Drawn by lo-mix:134, fx.type. |
| 140 | `fx:DIMENSION` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a rack unit with four push buttons in a row: the Dimension's four modes | **The Dimension's four modes.** Drawn by lo-mix:134, fx.type. |
| 141 | `fx:TAPE` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a cassette, its tape wound on the left hub: tape (its warmth, its hiss) | **Tape (its warmth, its hiss).** Drawn by lo-mix:134, fx.type. |
| 142 | `fx:RESONATOR` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a tuning fork, ringing: the resonator | **The resonator.** Drawn by lo-mix:134, fx.type. |
| 143 | `fx:VINYL` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a record seen from above, its label in the middle, a tone arm on it: a record on a turntable | **A record on a turntable.** Drawn by lo-mix:134, fx.type. |
| 144 | `fx:LO-FI` | Effects: inserts and sends | 12, 16 | HI-RES 12 | a telephone handset: the sound down a phone line | **The sound down a phone line.** Drawn by lo-mix:134, fx.type. |

## Batch 4: icons 145 to 192

| # | icon | group | sizes drawn | asked for | a picture of | what it does |
|---|---|---|---|---|---|---|
| 145 | `rx:STUTTER` | Remix | 12, 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a rubber stamp and its prints: the same slice again and again | **The same slice again and again.** Drawn by remix.pad. |
| 146 | `rx:SLOWDOWN` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a snail: it slows to a halt | **It slows to a halt.** Drawn by remix.pad. |
| 147 | `rx:SPEED UP` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a rocket on its fins: it winds up and takes off | **It winds up and takes off.** Drawn by remix.pad. |
| 148 | `rx:HALF TIME` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a minim: each beat held twice as long | **Each beat held twice as long.** Drawn by remix.pad. |
| 149 | `rx:DOUBLE TIME` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | two semiquavers beamed: twice as many beats | **Twice as many beats.** Drawn by remix.pad. |
| 150 | `rx:REVERSE` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a U-turn sign: backwards | **Backwards.** Drawn by remix.pad. |
| 151 | `rx:SHUFFLE` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | two playing cards: the slices dealt in another order | **The slices dealt in another order.** Drawn by remix.pad. |
| 152 | `rx:SCRATCH` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a record under the needle: back and forth by hand | **Back and forth by hand.** Drawn by remix.pad. |
| 153 | `rx:GATE` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a garden gate between its posts: open, shut, open, in time | **Open, shut, open, in time.** Drawn by remix.pad. |
| 154 | `rx:BUILD` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a wall of bricks rising: the build to the drop | **The build to the drop.** Drawn by remix.pad. |
| 155 | `rx:ECHO OUT` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a megaphone calling out, the echoes fading | **A megaphone calling out, the echoes fading.** Drawn by remix.pad. |
| 156 | `rx:FILTER DROP` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a funnel letting a drop through: the filter closes, then the drop | **The filter closes, then the drop.** Drawn by remix.pad. |
| 157 | `rx:PICKUP` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a sixteenth note and its echoes, each fainter: the bar's last 1/16 echoed | **The bar's last 1/16 echoed.** Drawn by remix.pad. |
| 158 | `rx:AUTO REMIX` | Remix | 16, 32 | HI-RES 16; LO-RES 16 (drawn 32) | a robot: the machine remixes by itself | **The machine remixes by itself.** Drawn by remix.pad. |
| 159 | `mg:EUCLID` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | five beads spaced evenly round a ring: a Euclidean rhythm | **A Euclidean rhythm.** Drawn by lo-notes:392, mangle.add. |
| 160 | `mg:GROOVE` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a black record, its grooves catching the light: the groove of a genre | **The groove of a genre.** Drawn by lo-notes:392, mangle.add. |
| 161 | `mg:ARP` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a harp: the notes of a chord one at a time | **The notes of a chord one at a time.** Drawn by lo-notes:392, v-driver:346, mangle.add. |
| 162 | `mg:PROGRESSION` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a row of chord cards: a progression | **A progression.** Drawn by lo-notes:392, mangle.add. |
| 163 | `mg:ACID` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | the acid smiley: a 303 line | **A 303 line.** Drawn by lo-notes:392, mangle.add. |
| 164 | `mg:THEME` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a songbird: a theme to sing over the chords | **A theme to sing over the chords.** Drawn by lo-notes:392, mangle.add. |
| 165 | `mg:FOLLOW` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | notes riding the chord line: transposes the notes to follow the chords | **Transposes the notes to follow the chords.** Drawn by lo-notes:392, mangle.add. |
| 166 | `mg:SCALE` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a magnet: snaps the notes to the scale | **Snaps the notes to the scale.** Drawn by lo-notes:392, mangle.add. |
| 167 | `mg:CHORD` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | the chord: each note becomes a chord | **Each note becomes a chord.** Drawn by lo-notes:392, mangle.add. |
| 168 | `mg:HARMONY` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | two bells ringing together: a second voice a third away | **A second voice a third away.** Drawn by lo-notes:392, mangle.add. |
| 169 | `mg:STRUM` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a plectrum: the chord strummed | **The chord strummed.** Drawn by lo-notes:392, mangle.add. |
| 170 | `mg:OCTAVE` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a ladder: up and down the octaves | **Up and down the octaves.** Drawn by lo-notes:392, mangle.add. |
| 171 | `mg:SLIDE` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | the playground slide: slides and accents, 303 style | **Slides and accents, 303 style.** Drawn by lo-notes:392, mangle.add. |
| 172 | `mg:VELOCITY` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a hammer: how hard each note is struck | **How hard each note is struck.** Drawn by lo-notes:392, mangle.add. |
| 173 | `mg:HUMANIZE` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a person: loosened, like a human plays | **Loosened, like a human plays.** Drawn by lo-notes:392, mangle.add. |
| 174 | `mg:THIN` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | scissors: drops notes at random | **Drops notes at random.** Drawn by lo-notes:392, mangle.add. |
| 175 | `mg:ROLL` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | two drumsticks side by side: notes into rolls | **Notes into rolls.** Drawn by lo-notes:392, mangle.add. |
| 176 | `mg:ECHO` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a bouncing ball, each bounce smaller: notes echoed as notes | **Notes echoed as notes.** Drawn by lo-notes:392, mangle.add. |
| 177 | `mg:DEVELOP` | Mangles | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | a seedling in its pot: the theme develops | **The theme develops.** Drawn by lo-notes:392, mangle.add. |
| 178 | `singer` | Other | 16, 24 | — | a singer, head and shoulders, mouth open on a note: one voice of the choir (the shirt takes the accent, the track colour) | **One voice of the choir (the shirt takes the accent, the track colour).** Named in os/lores/lo-voice.js. |
| 179 | `sub` | Other | 12, 24 | HI-RES 12; LO-RES 12 (drawn 24) | three cards stacked: a SUB, a part of a pattern that changes each time round | **A SUB, a part of a pattern that changes each time round.** 2 commands, e.g. "Draw SUBs: notes that change each time the pattern loops"; "Make a SUB of these steps and rows". |
| 180 | `bt:chip` | Other | 12, 16 | — | a chip on its legs: a part of the machine | **A part of the machine.** Drawn by boot. |
| 181 | `bt:isd` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the ISD-88 sound chip: its label striped in the track colours | **Its label striped in the track colours.** Named in bridge.js. |
| 182 | `bt:dsp` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the DSP-88 effects chip: a wave on its label | **A wave on its label.** Named in bridge.js. |
| 183 | `bt:mxa` | Other | 12, 16, 24 | HI-RES 16 | the MXA-88 mixing chip: three faders on its label | **Three faders on its label.** Named in bridge.js. |
| 184 | `bt:vse` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the VSE-88 video chip: colour bars on its label | **Colour bars on its label.** Drawn by vid:514. |
| 185 | `bt:cpu` | Other | 12, 16 | — | the 68000: a long chip with many legs (CPU A and CPU B) | **A long chip with many legs (CPU A and CPU B).** Not used yet. |
| 186 | `bt:vdp` | Other | 12, 16 | — | the VDP-88: a monitor with a picture on it | **A monitor with a picture on it.** Not used yet. |
| 187 | `bt:io` | Other | 12, 16 | — | the IO-88: a MIDI socket, five pins round a hole | **A MIDI socket, five pins round a hole.** Not used yet. |
| 188 | `bt:fdc` | Other | 12, 16 | — | the FDC-88: a 3.5-inch drive, its slot, its button and its lamp | **A 3.5-inch drive, its slot, its button and its lamp.** Not used yet. |
| 189 | `bt:engine` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the engine: an expansion card, its chips and its gold fingers | **An expansion card, its chips and its gold fingers.** Named in bridge.js, web-backend.js. |
| 190 | `bt:audio` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the audio out: a loudspeaker in its cabinet | **A loudspeaker in its cabinet.** Named in bridge.js, web-backend.js. |
| 191 | `bt:srom` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the sample ROM: a cartridge with a sound wave on its label | **A cartridge with a sound wave on its label.** Named in model.js, web-backend.js. |
| 192 | `bt:trom` | Other | 12, 16, 24 | HI-RES 16; LO-RES 12 (drawn 24) | the wavetable ROM: a cartridge with three waves stacked on its label | **A cartridge with three waves stacked on its label.** Named in model.js, web-backend.js. |

## Batch 5: icons 193 to 214

| # | icon | group | sizes drawn | asked for | a picture of | what it does |
|---|---|---|---|---|---|---|
| 193 | `bt:os` | Other | 12, 16 | — | DMAOS: the system disk, a blue floppy labelled with the badge | **The system disk, a blue floppy labelled with the badge.** Not used yet. |
| 194 | `bt:song` | Other | 12, 16 | HI-RES 16 | a song: a red floppy with a note on its label | **A red floppy with a note on its label.** Drawn by main:598. |
| 195 | `bt:sounds` | Other | 12, 16 | HI-RES 16 | the sounds and kits: a row of piano keys | **A row of piano keys.** Named in os/shell/main.js. |
| 196 | `bt:effects` | Other | 12, 16 | HI-RES 16 | the effects: a stomp box, its footswitch and its lamp | **A stomp box, its footswitch and its lamp.** Named in os/shell/main.js. |
| 197 | `bt:grooves` | Other | 12, 16 | HI-RES 16 | the grooves: a grid of steps, some lit | **A grid of steps, some lit.** Named in os/shell/main.js. |
| 198 | `bt:boot` | Other | 12, 16, 24 | HI-RES 12; LO-RES 12 (drawn 24) | the start-up screen: a monitor showing the badge, its eight bars | **A monitor showing the badge, its eight bars.** 1 command, e.g. "Start-up screen: off. Click for the next". |
| 199 | `ex:voice` | Other | 16, 32 | HI-RES 32 | VOICE: a studio microphone, its silver grille banded, on its stand | **A studio microphone, its silver grille banded, on its stand.** Drawn by voice. |
| 200 | `ex:table` | Other | 16, 32 | HI-RES 32 | TABLE: wave cards fanned out, a wave on the front one | **Wave cards fanned out, a wave on the front one.** Drawn by table. |
| 201 | `ex:cube` | Other | 16, 32 | HI-RES 32 | CUBE: the wavetable cube, its lattice of frames at the corners | **The wavetable cube, its lattice of frames at the corners.** Drawn by cube. |
| 202 | `ex:subs` | Other | 16, 32 | HI-RES 32 | SUBS: a box inside a box inside a box, a pattern within a pattern | **A box inside a box inside a box, a pattern within a pattern.** Drawn by subs. |
| 203 | `ex:mangles` | Other | 16, 32 | HI-RES 32 | MANGLES: a laundry mangle, two rollers in a frame and the crank to turn them | **A laundry mangle, two rollers in a frame and the crank to turn them.** Drawn by mangles. |
| 204 | `ex:chords` | Other | 16, 32 | HI-RES 32 | CHORDS: three note heads on one stem, on the staff (the CHORDS page's own icon) | **Three note heads on one stem, on the staff (the CHORDS page's own icon).** Drawn by chords. |
| 205 | `ex:remix` | Other | 16, 32 | HI-RES 32 | REMIX: a record on a turntable, the arm across it | **A record on a turntable, the arm across it.** Drawn by remix. |
| 206 | `ex:smart` | Other | 16, 32 | HI-RES 32 | SMART MIX: three faders set by themselves, a spark over them | **Three faders set by themselves, a spark over them.** Drawn by smart. |
| 207 | `ex:band` | Other | 16, 32 | HI-RES 32 | BAND: a constellation on the night sky, its stars joined | **A constellation on the night sky, its stars joined.** Drawn by band. |
| 208 | `ex:lores` | Other | 16, 32 | HI-RES 32 | LO-RES: a portable television, its aerial up | **A portable television, its aerial up.** Drawn by lores. |
| 209 | `ex:midi` | Other | 16, 32 | HI-RES 32 | MIDI: a five-pin plug on its cable | **A five-pin plug on its cable.** Drawn by midi. |
| 210 | `ex:floppy` | Other | 16, 32 | HI-RES 32 | FLOPPY: a disk with a picture on its label, a song as a PNG | **A disk with a picture on its label, a song as a PNG.** Drawn by floppy. |
| 211 | `driver` | Other | 12, 16, 24, 32 | HI-RES 12, 24; LO-RES 12 (drawn 24) | a tracker's table on a screen, rows of numbers, the row playing lit: the STELLATE 84 music driver | **The STELLATE 84 music driver.** 2 commands, e.g. "The driver: arps, waves, pulse and filter, a tick at a time"; "The music driver: arps, waves, pulse and filter, a tick at a time". |
| 212 | `padmute` | Other | 12, 16 | HI-RES 12 | a drum pad struck through in red: this pad muted | **This pad muted.** 1 command, e.g. "Mute PAD NaN of DRUMS now". |
| 213 | `lowcut` | Other | 12, 16, 24 | — | the high-pass curve on a screen, the lows rolled off: LOW CUT | **LOW CUT.** Not used yet. |
| 214 | `budget` | Other | 12, 16 | — | a strip of slots, most of them taken: the chip budget | **The chip budget.** Named in os/hires/budget.js. |

## The pointers

Drawn once, one logical pixel a dot, never doubled (G.pointer).

| # | pointer | size | a picture of: what it means |
|---|---|---|---|
| 1 | `arrow` | 11x18 | the arrow: point |
| 2 | `finger` | 18x22 | a pointing finger: click this |
| 3 | `hand` | 20x20 | an open hand: drag to pan |
| 4 | `grabbing` | 20x18 | a closed hand: panning |
| 5 | `grabcopy` | 24x20 | a closed hand with a green plus: dragging a copy |
| 6 | `ns` | 9x17 | up and down arrows: drag up and down |
| 7 | `ew` | 17x9 | left and right arrows: drag across |
| 8 | `beam` | 9x18 | the text beam: type here |
| 9 | `pencil` | 18x18 | a pencil: draw |
| 10 | `eraser` | 18x16 | an eraser: rub out |
| 11 | `bullseye` | 19x19 | a target: click a frame to aim at it |
| 12 | `rotate` | 19x19 | an arrow going round: drag to turn |
| 13 | `wait` | 11x16 | an hourglass: wait |
| 14 | `no` | 18x18 | a no-entry sign: not here |
| 15 | `cross` | 15x15 | a cross: pick a point |
