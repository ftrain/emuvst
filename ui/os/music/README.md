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

## Files

- `theory.js`

Uses: engine.
