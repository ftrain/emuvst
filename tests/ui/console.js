// THE CONSOLE (docs/STELLATE88.md 54): lines typed and run, each one undo step; the session keeping names between lines;
// a block gathered to its end; the console's words (help, ?, where, alias, !n); a part entered and left, its commands
// taking their track from it; the playing words.
'use strict';
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, A = window.S88App, C = window.S88C, Doc = window.S88Doc, U = window.S88State.U;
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
  return T;
};
