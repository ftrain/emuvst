# STELLATE 88: working notes

The spec is docs/STELLATE88.md, the plan docs/ROADMAP.md.

## Testing: test less, move faster

Progress comes first. The suite is a gate, not a habit. Run the smallest check that can catch the mistake you might
have made, and nothing more.

**While working**, after each change, run only the tests that change can break. This takes seconds:

    node tools/test.mjs "/^spl:/"      # the UI tests whose names match: the page or feature you touched
    node tests/spl.test.mjs            # a unit test file, when the change is in its code

- Choose the pattern from the change: the page's tests (`/^design:/`, `/^lo-res:/`), the feature's, the command's.
- Don't run the whole UI suite to "be safe". Don't rerun tests that passed when nothing they cover has changed.
- Don't start a long run while you are still editing: a result from a tree that changed under it means nothing.

**Before stellate88 moves** (`git push origin HEAD:stellate88`, a fast-forward from the working branch), run the gate
once over everything since stellate88 last moved:

    node tools/test.mjs gate           # every UI test on every core with both walks, the type and copy checks, ctest

Move stellate88 every few items, not after each one. A gate that fails blocks the move, not the work: fix it, then run
again only what failed (`node tools/test.mjs "the failing test's name"`), then run the gate again.

**In between**, `node tools/test.mjs` with no argument is the fast suite. It runs every UI test except the walks, split
across the cores, plus the unit tests, in a few minutes. Run it when a change reaches across many pages (the toolkit,
the kernel, commands in bulk), not as routine.

The walks (`the command graph, walked`, `the LO-RES walk, by touch`) take minutes each and run only in the gate, with
`WALK=1`, or when named. Run one by name only when you add or remove a command, or move controls on a screen. They
rewrite `tests/ui/commands-covered*.json` and `tests/ui/commands.dot`; don't commit those
(`git checkout tests/ui/commands-covered-lores.json tests/ui/commands-covered.json tests/ui/commands.dot`).

`zsh tools/check.sh quick|full` is for the engine and the builds (C++, wasm, fuzzers). The CPU-time tests (s88sound,
s88smarteq, s88smartmix, s88budget) want a quiet machine, so the gate leaves them out. A failure of theirs on a shared
or busy machine is the machine, not the change.
