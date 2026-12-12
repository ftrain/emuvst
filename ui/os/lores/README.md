# lores: LO-RES, the phone surface

The same pages, one thing at a time, for a finger, at a phone's size. It is built on HI-RES's page registry: `V.lo`
(LO), with `LO.add` for a page, its views, and the commands each view covers. `lo-parity.js` makes sure every command
has a way in on LO-RES, or a reason in `LO.EXCLUDE`. `tests/ui/lores.js` and the touch walk hold it to that.

## The pages

`lo-<page>.js`, one for each HI-RES page, and `lo-more.js` for MORE's cards. `lo-kit.js` holds LO-RES's widgets (on
the toolkit) and `lo-frame.js` its frame, tabs, sheets and number pad.

`LO.opts` and `LO.gets` are copies of commands' choices and values. They move into the commands (`get`, `opts`) as each
page moves to `app/` (MIX's are gone). `LO.icons[cmd]` gives a command's choices LO-RES's pictures (the effects').

## Files

- `lo-kit.js`
- `lo-frame.js`
- `lo-play.js`
- `lo-notes.js`
- `lo-arrange.js`
- `lo-mix.js`
- `lo-voice.js`
- `lo-sound.js`
- `lo-table.js`
- `lo-mod.js`
- `lo-sample.js`
- `lo-chords.js`
- `lo-band.js`
- `lo-files.js`
- `lo-more.js`
- `lo-driver.js`
- `lo-audio.js`
- `lo-memory.js`
- `lo-vid.js`
- `lo-course.js`: COURSES, a card of MORE
- `lo-zones.js`: KEY ZONES, a card of MORE
- `lo-looper.js`: THE LOOPER, a card of MORE
- `lo-place.js`: PLACE, a card of MORE
- `lo-parity.js`

Uses: everything below it, and hires.
