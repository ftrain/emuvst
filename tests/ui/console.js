// THE CONSOLE (docs/STELLATE88.md 54): lines typed and run, each one undo step; the session keeping names between lines;
// a block gathered to its end; the console's words (help, ?, where, alias, !n); a part entered and left, its commands
// taking their track from it; the playing words.
'use strict';
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, K = window.S88K, A = window.S88App, C = window.S88C, Doc = window.S88Doc, U = window.S88State.U;
  const said = () => U.console.log.filter(e => e.k !== 'in').map(e => e.s);
  const run = async l => { U.console.log.length = 0; const r = await A.consoleLine(l); H.frames(1); return r; };
  T['console: a line is one undo step named by it, the session keeps its names, a block runs at its end'] = async () => {
    const start = V.clone(M.song); A.consoleReset();
    try {
      const bpm = M.song.bpm, h = Doc.history.length;
      assert((await run('song.bpm value=' + (bpm === 100 ? 101 : 100))).ok, 'a command ran');
      assert(Doc.history.length === h + 1 && /^song\.bpm/.test(Doc.history[h].label), 'one undo step, named by the line: ' + (Doc.history[h] || {}).label);
      await run('let n = 3'); await run('repeat n as i');
      assert(U.console.more.length === 1 && / \.\.\.$/.test(A.consolePrompt()), 'a block gathers');
      await run('say "PASS " + i'); await run('end');
      assert(said().join('|') === 'PASS 0|PASS 1|PASS 2', 'the block ran with the name the line before made: ' + said().join('|'));
      assert(/repeat n as i\nsay/.test(U.console.hist[U.console.hist.length - 1]), 'the block is one line of the history');
      await run('undo'); assert(M.song.bpm === bpm, 'undo, as a word');
      await run('nosuch.cmd'); assert(U.console.log.some(e => e.k === 'err' && /NO COMMAND/.test(e.s)), 'an error is said');
      await run('? song.bpm'); assert(said().some(s => /^TEMPO: \d+/.test(s)), '? says what it is now: ' + said().join('|'));
      await run('? scene.launch'); assert(said().some(s => /SAY WHICH: i=/.test(s)), '? asks for what is missing');
      await run('help track'); assert(said().some(s => /^track\.mute t=int/.test(s)), 'help lists a part\'s commands with their arguments');
      await run('alias zz = song.bpm value=133'); await run('zz'); assert(M.song.bpm === 133, 'a short form of one\'s own');
      await run('alias zz ='); await run('!' + U.console.hist.length); assert(said().some(s => /^= /.test(s)), '!n runs a line again');
    } finally { A.consoleReset(); A.setSong(start); H.frames(1); }
  };
  T['console: in a track, its commands take the track; out leaves it; ls and lx loop a scene and a section'] = async () => {
    const start = V.clone(M.song); A.consoleReset();
    try {
      const t = M.song.tracks.length - 1, nm = M.song.tracks[t].name;
      await run('in track ' + nm); assert(U.track === t && A.consolePrompt().includes(nm), 'in: the track chosen, the prompt shows it: ' + A.consolePrompt());
      const was = !!M.song.tracks[t].mute; await run('track.mute'); assert(!!M.song.tracks[t].mute !== was, 'track.mute took the track from the part');
      await run('out'); assert(!U.console.at.length, 'out');
      await run('in nothing here'); assert(U.console.log.some(e => e.k === 'err'), 'a part it has not got');
      await run('ls 0'); assert(C.describe('transport.loop').on, 'ls 0 loops the first scene');
      if (M.song.sections.length) { await run('in 1 loop'); assert(U.console.at[0].kind === 'section' && C.describe('transport.loop').on, 'in 1 loop: the first section, looping'); }
      await run('s'); assert(A.chart().state === 'STOPPED', 's: stop, a short form');
      await run('where'); assert(said().some(s => /^PAGE /.test(s)), 'where');
    } finally { C.exec('transport.stop', {}); A.consoleReset(); A.setSong(start); H.frames(1); }
  };
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const key = k => { K.key({ key: k }); H.frames(1); };
  const settle = async () => { for (let i = 0; i < 50; ++i) await Promise.resolve(); H.frames(1); };
  const type = s => { for (const ch of s) K.key({ key: ch }); H.frames(1); };
  T['console: HI-RES, ` opens the strip typing; Return runs, Tab completes, up brings a line back, Escape closes; the lints hold'] = async () => {
    const start = V.clone(M.song); A.consoleReset();
    try {
      C.exec('console.open'); H.frames(2);
      assert(K.edit && K.edit.id === 'console.field', 'the strip opens typing');
      lints('THE CONSOLE');
      type('where'); key('Enter'); await settle(); H.frames(1);
      assert(said().some(s => /^PAGE /.test(s)), 'Return ran the line: ' + said().slice(-3).join('|'));
      assert(K.edit && K.edit.id === 'console.field' && K.edit.value === '', 'still typing, the line empty');
      type('song.b'); key('Tab'); assert(K.edit.value === 'song.bpm ', 'Tab completed: ' + K.edit.value);
      type('value=1'); lints('a line being typed, its signature shown');
      key('Escape'); key('ArrowUp');
      C.exec('console.open'); H.frames(2); C.exec('console.open'); H.frames(2); key('ArrowUp'); assert(K.edit.value === 'where', 'up: the line before: ' + K.edit.value);
      key('Escape'); assert(!U.console.open && !K.edit, 'Escape closes');
    } finally { K.edit = null; U.console.open = 0; A.consoleReset(); A.setSong(start); H.frames(1); }
  };
  T['console: LO-RES, the CONSOLE card of MORE by touch: HELP, a line typed and RUN, TAB, CLEAR'] = async () => {
    const start = V.clone(M.song); A.consoleReset();
    const touch = { pointerType: 'touch', pointerId: 2, isPrimary: true };
    H.touched = H.touched || new Set();
    const tapId = id => { H.frames(1); const h = H.hit(id); assert(h, 'no control ' + id); const [x, y] = H.center(h); const was = new Map(C.reached);
      H.down(x, y, touch); H.up(x, y, touch); H.frames(1); for (const [c, k] of C.reached) if (k !== (was.get(c) || 0)) H.touched.add(c); };
    try {
      C.exec('view.lores', { on: 1 }); H.frames(2); C.exec('console.open'); H.frames(2);
      assert(U.lo.card === 'console', 'console.open on LO-RES: the card');
      U.console.log.length = 0; tapId('lo.con.help'); await settle();
      assert(said().some(s => /^WORDS:/.test(s)), 'HELP');
      U.console.draft = 'whe'; tapId('lo.con.tab'); assert(U.console.draft === 'where ', 'TAB: ' + U.console.draft);
      tapId('lo.con.run'); await settle(); H.frames(1); assert(said().some(s => /^PAGE /.test(s)), 'RUN');
      tapId('lo.con.clear'); assert(!U.console.log.length, 'CLEAR');
    } finally { K.edit = null; U.lo.card = ''; C.exec('view.lores', { on: 0 }); H.frames(2); A.consoleReset(); A.setSong(start); H.frames(1); }
  };
  return T;
};
