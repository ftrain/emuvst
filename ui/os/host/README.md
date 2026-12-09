# host: what the core asks of the surface that shows it

The core never calls a toolkit, a dialog or the DOM. It calls `S88Host`, and each surface puts in its own services.
Until a surface does, the host is headless: it keeps what was said (`said`), answers every question no, and its clock is
the system's. `tests/core.test.mjs` runs on it.

## Public API: `S88Host`

| call | what it does |
|---|---|
| `say(text)` | Shows a short message to the person: a toast, a live region, a banner. |
| `now()` | Returns the time in ms, the clock the core times things by. |
| `confirm({title, text, ok}, yes)` | Asks before an action, and calls `yes()` if the person agrees. |
| `prompt({title, text, value, max, upper}, answer)` | Asks for a line of text, and calls `answer(text)` with it. |
| `frame()` | Returns a value that changes on each redraw. Anything kept for one frame is keyed on it. |
| `go(page)` | Shows a page (MODULATE opens MOD). Headless, the page is kept in `shown`. |
| `gesture()` | Returns the drag going on (a string), or null. Its many edits undo as one. |
| `pickFile(exts)` | Returns a promise of `{name, bytes}` or null: a file the person picks. |
| `download(name, bytes, mime)` | Returns a bool: a file handed to the person. |
| `use(impl)` | Puts in a surface's own calls, over the ones already in. |
| `headless()` | Goes back to the headless host. |
| `nextFrame()` | Advances a headless run's frame. |
| `clamp(v, a, b)` | Small arithmetic the core shares. |

## Who puts in what

- `browser.js`: wherever there is a page, the browser's file picker and download.
- `toolkit/kit.js`: for HI-RES and LO-RES, the toast and the dialogs drawn on the canvas, the frame, and the drag.
- `hires/screen.js`: `go`, HI-RES's tabs (LO-RES follows them).
- A phone's native app: an alert, navigation, a document picker and a share sheet.

## Files

- `host.js`
- `browser.js`

Uses nothing. Every other package may use it.
