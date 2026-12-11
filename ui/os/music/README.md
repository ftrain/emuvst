# music: music theory

Chords and harmony, the same everywhere the song needs them: the schema, the commands, the pages, and the composer.
It holds no state and does no drawing.

## Public API: `S88Chords`

- `QUALS`, `DEGREES`, `ROOTS`: the chord qualities, the degrees in a key, and the twelve roots.
- `name(chord, song)`: a chord's name as the screen shows it.
- `spell(chord, song, low)`: its notes.
- `rootPc(chord, song)`: its root's pitch class.
- `intervals(q)`: a quality's intervals.
- `diatonic(degree, song)`: the quality a degree takes in the song's key and scale.
- `suggest(chord, song)`: what usually comes next.
- `voiceLead(a, b)`: how the voices move from one chord to the next.
- `fromText(text, bars, song)` and `toText(chords)`: chords to and from the one-line form.
- `LIBRARY`: the named sequences.

It prefers the engine's tables (`S88.CHORD_QUALITIES`, `S88.spellChord` ...) and falls back to its own.

## Public API: `S88Phrase`

A phrase as a line of text, in the manner of the live-coding pattern languages: a bar divided evenly among what is
written in it (THE CONSOLE's writing and reading of notes).

- `read(text, o)` and `write(notes, o)`: the line to notes `{s, n, l}` and back; `o.mode` `'interval'` reads and writes
  each note from the one before.
- `readTracker(text, o)`, `writeTracker(notes, o)`, `rows(...)`, `tname(n)`: the tracker's form, a row a step.
- `transpose`, `diatonic`, `invert`, `retro`, `harmonize`, `stepBy`, `scaleOf`, `name`: moves on a phrase.
- `fugue(subject, o)`: a fugue from a figure, a voice each (exposition, episode, stretto, close).

## Public API: `S88Counterpoint`

Two lines by the rules of the old teaching books (COURSES, docs/STELLATE88.md 54.1).

- `check({cf, cp, species, key, scale})`: what they would mark in a line against a cantus, `{ok, marks, verts}`; a
  mark is `{at, voice, rule, text, unit}`, the text in the house voice.
- `verticals(cf, cp)`: the interval at each place either line strikes, its figure, kind and the motion into it.
- `mends({cf, cp, species, key, scale})`: for each mark, the nearest mend where one is cheap (one note of the line
  moved, a half step to a fifth, clearing that mark and making no other), `{mark, i, s, from, to, text}`, or null.
- `cantus(cf, key, scale)`: a cantus held to the books' rules for one, `{ok, faults}`. `noteName(n)`: C5, F#4.
- `name`, `num`, `kind`, `motion`, `SPECIES`, `RULES`: the words for intervals, their kinds and the rules.

## Files

- `theory.js`
- `phrase.js`
- `counterpoint.js`

Uses: engine.
