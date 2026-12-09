# shell: the frame that starts and runs the machine

Loaded last. `main.js` holds the front panel and the tabs, the frame loop, the keys and pointer, and the start-up
sequence: the engine, the song library, the song opened. `drop.js` handles files dropped on the machine: one way in for
every host (a browser's drop, the plugin's, the native machine's).

## Files

- `main.js`
- `drop.js`

Uses: everything.
