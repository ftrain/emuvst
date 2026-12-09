# app: each page's logic, no drawing

A page's commands and the logic under them, so every surface runs the same thing by name. HI-RES and LO-RES draw these
pages; the accessible surface and a phone's native app describe them (`S88C.describe`) and work them (`S88C.act`). What
pages share is on `S88App` (A). HI-RES's `V` reads through to it, so the drawing code calls `V.chordLib` and gets
`A.chordLib`.

## Pages here

- `song.js`: the song's own values (TEMPO, SWING, KEY, SCALE, NAME) and its history (`edit.undo`, `edit.redo`;
  `A.undo`, `A.redo`).
- `chords.js`: the chord sequences and tunings: `chord.*`, `prog.*`, `scene.prog`, `chords.pick`, `song.tuning`,
  `tuning.*`. Shared: `A.progOfScene`, `A.chordLib`, `A.followers`, `A.tuningOpts`, `A.tuningAt`, `A.importTuning`.
- `mod.js`: MOD, the LFOs and the routes (`lfo.*`, `mod.*`), and MODULATE and AUTOMATE from any control
  (`mod.modulate`, `lane.automate`). Shared:
  - `A.destFor(cmd, args)`: the destination a control is (`{id, t}`), or null
  - `A.destLabel(id, t)`: a destination as a person reads it
  - `A.routesTo(dest)`: the routes that move it
  - `A.routeAmountText(route)`: a route's amount in its unit
  - `A.modLo`: what a surface reads to draw the routes and LFOs (groups, sources, units)

The other pages' commands still sit beside their drawing in `hires/pages` and are moving here a page at a time (the
root README says how).

What every page shares is the core's (`core/commands.js`): `A.tr()` and `A.patch()` (the track and sound in front),
`A.selectTrack(t)`, `A.inserts(track)`, `A.padName(track, k)`. A command that opens a page asks the host
(`S88Host.go(page)`).

## Rules

- No toolkit, no drawing, no `S88V`, no DOM. `tests/core.test.mjs` loads this package alone.
- A command whose value is not a place in the song declares `get` and `opts` or `range`, so its description is whole.

## Files

- `song.js`
- `chords.js`

Uses: engine, host, music, doc, core.
