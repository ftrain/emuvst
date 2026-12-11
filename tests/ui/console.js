// THE CONSOLE (docs/STELLATE88.md 54): lines typed and run, each one undo step; the session keeping names between lines;
// a block gathered to its end; the console's words (help, ?, where, alias, !n); a part entered and left, its commands
// taking their track from it; the playing words.
'use strict';
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, K = window.S88K, A = window.S88App, C = window.S88C, Doc = window.S88Doc, U = window.S88State.U;
  const said = () => U.console.log.filter(e => e.k !== 'in').map(e => e.s);
  const run = async l => { U.console.log.length = 0; const r = await A.consoleLine(l); H.frames(1); return r; };
  T['console: a line is one undo step named by it, the session keeps its names, a block runs at its end'] = async () => {
    const start = V.clone(M.song); A.consoleReset(); Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); // (room under the history's cap)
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
    const start = V.clone(M.song); A.consoleReset(); Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); // (room under the history's cap)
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
  T['console: composing: a line of notes written and heard, a selection shown and moved, harmonized, links followed, each one undo step'] = async () => {
    const start = V.clone(M.song); A.consoleReset(); Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); // (room under the history's cap)
    try {
      const t = M.song.tracks.findIndex(x => x.mode !== 3 && x.mode !== 4 && x.patterns && x.patterns.length);
      assert(t >= 0, 'a melodic track');
      const pat = () => { const tr = M.song.tracks[t]; return tr.patterns[tr.cur || 0]; };
      const ns = sp => pat().notes.filter(x => x.s >= sp[0] && x.s < sp[1]).map(x => [x.s, x.n, Math.round(x.l)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      await run('in track ' + (t + 1)); await run('at bar 1');
      const h = Doc.history.length;
      assert((await run('= c4 d e g')).ok && JSON.stringify(ns([0, 16])) === JSON.stringify([[0, 60, 4], [4, 62, 4], [8, 64, 4], [12, 67, 4]]), 'a bar written as four notes: ' + JSON.stringify(ns([0, 16])));
      assert(Doc.history.length === h + 1, 'one undo step');
      assert(said().some(s => /^BAR 1: c4? d e g$/.test(s)) && said().some(s => /^\[1\] HEAR/.test(s)), 'said back, and what next as links: ' + said().join('|'));
      await run('sel bar 1'); await run('show'); assert(/^= c4? d e g$/.test(U.console.prefill), 'show puts the line in the field to edit: ' + U.console.prefill);
      await run('up 2'); assert(JSON.stringify(ns([0, 16]).map(x => x[1])) === '[62,64,66,69]', 'up 2: ' + JSON.stringify(ns([0, 16])));
      await run('undo'); assert(JSON.stringify(ns([0, 16]).map(x => x[1])) === '[60,62,64,67]', 'undone whole');
      await run('harm'); assert(ns([0, 16]).length === 8, 'harm: a voice a third above: ' + JSON.stringify(ns([0, 16])));
      await run('1'); assert(said().some(s => /^= hear/.test(s)) && said().some(s => /^HEARING BAR 1/.test(s)), 'a number follows its link: ' + said().join('|'));
      await run('undo'); await run('2'); assert(U.console.log.some(e => e.k === 'err'), 'a link is the last line\'s alone');
      await run('style intervals'); await run('show'); assert(/^= c4? (\+2 \+2 \+3|\^1 \^1 \^2)$/.test(U.console.prefill), 'the same as intervals: ' + U.console.prefill);
      await run('style tracker'); await run('show'); assert(/^= C-4 \.\.\. /.test(U.console.prefill), 'the same as a tracker\'s rows: ' + U.console.prefill);
      await run('style notes');
      const pv = A.consolePreview('= c5 c c c');
      assert(pv && pv.notes.filter(x => x.s < 16).length === 4 && pv.to - pv.from >= 16 && pv.ghost.length === 4 && pv.ghost[0].n === 72 && !pv.error, 'the roll: the notes, and the line typed as ghosts over them: ' + JSON.stringify(pv));
      assert(A.consolePreview('= c [d')?.error, 'the roll: a line that does not read says why');
      await run('copy'); await run('paste at bar 2');
      if (pat().len >= 32) assert(JSON.stringify(ns([16, 32]).map(x => [x[0] - 16, x[1]])) === JSON.stringify(ns([0, 16]).map(x => [x[0], x[1]])), 'pasted a bar on');
      await run('sel bar 1'); await run('del'); assert(!ns([0, 16]).length, 'del empties the selection');
      const d = M.song.tracks.findIndex(x => x.mode === 3);
      if (d >= 0) { await run('in track ' + (d + 1)); await run('= c d'); assert(U.console.log.some(e => e.k === 'err' && /DRUM/.test(e.s)), 'a drum track is refused, saying why'); }
    } finally { A.consoleReset(); U.console.cur = null; U.console.links = null; U.console.prefill = ''; A.setSong(start); H.frames(1); }
  };
  T['console: fugue: a figure selected becomes a fugue, a voice a melodic track, one undo step; develop adds the mangles'] = async () => {
    const start = V.clone(M.song); A.consoleReset(); Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); // (room under the history's cap)
    try {
      const mel = M.song.tracks.map((x, i) => i).filter(i => M.song.tracks[i].mode !== 3 && M.song.tracks[i].mode !== 4 && (M.song.tracks[i].patterns || []).length);
      assert(mel.length >= 3, 'three melodic tracks');
      const pat = t => { const tr = M.song.tracks[t]; return tr.patterns[tr.cur || 0]; };
      await run('in track ' + (mel[0] + 1)); await run('at bar 1'); await run('sel bar 1'); await run('= c4 [d e] f [e d]');
      const h = Doc.history.length;
      assert((await run('fugue 3 develop')).ok && said().some(s => /^A FUGUE IN 3 VOICES/.test(s)), 'said: ' + said().join('|'));
      assert(Doc.history.length === h + 1, 'one undo step');
      const len = pat(mel[0]).len;
      assert(mel.slice(0, 3).every(t => pat(t).len === len && pat(t).notes.length > 8), 'each voice written, as long as the fugue');
      assert(pat(mel[1]).notes.every(x => x.s >= 16), 'the second voice enters a bar later');
      const ms = pat(mel[0]).mangles || [];
      assert(ms.some(m => m.type === 'HUMANIZE') && ms.some(m => m.type === 'DEVELOP'), 'develop: the mangles: ' + ms.map(m => m.type).join(' '));
      assert(U.track === mel[0], 'back on the first voice');
      await run('undo'); assert(pat(mel[1]).len !== len || !(pat(mel[1]).mangles || []).some(m => m.type === 'DEVELOP'), 'undone whole');
      await run('sel bar 1'); await run('del'); await run('fugue'); assert(U.console.log.some(e => e.k === 'err' && /NO NOTES/.test(e.s)), 'no figure: it says to select one');
    } finally { A.consoleReset(); U.console.cur = null; U.console.links = null; A.setSong(start); H.frames(1); }
  };
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const key = k => { K.key({ key: k }); H.frames(1); };
  const settle = async () => { for (let i = 0; i < 50; ++i) await Promise.resolve(); H.frames(1); };
  const type = s => { for (const ch of s) K.key({ key: ch }); H.frames(1); };
  T['console: HI-RES, ` opens the strip typing; Return runs, Tab completes, up brings a line back, Escape closes; the lints hold'] = async () => {
    const start = V.clone(M.song); A.consoleReset(); Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); // (room under the history's cap)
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
    const start = V.clone(M.song); A.consoleReset(); Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); // (room under the history's cap)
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
      // composing by touch: the roll at the top, what to do next a button each, show filling the line
      const t = M.song.tracks.findIndex(x => x.mode !== 3 && x.mode !== 4 && x.patterns && x.patterns.length);
      await A.consoleLine('in track ' + (t + 1)); await A.consoleLine('= c4 e g b'); H.frames(1);
      assert(H.hit('lo.con.link0') && H.hit('lo.con.link3'), 'the links, a button each');
      tapId('lo.con.link1'); await settle(); H.frames(1); assert(/^= c4? e g b$/.test(U.console.draft), 'SHOW: the line to edit: ' + U.console.draft);
      lints('the CONSOLE card composing');
    } finally { U.console.cur = null; U.console.links = null; K.edit = null; U.lo.card = ''; C.exec('view.lores', { on: 0 }); H.frames(2); A.consoleReset(); A.setSong(start); H.frames(1); }
  };
  return T;
};
