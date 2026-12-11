// COURSES (docs/STELLATE88.md 54.1): a course run from its commands alone, a phase at a time, each one undo step; its
// examples holding their own checks; a wrong line marked and NEXT held back, a right one passing; SKIP, BACK, STOP;
// the console's word; the card and its strip on both screens, and LO-RES's COURSES card by touch.
'use strict';
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, K = window.S88K, A = window.S88App, C = window.S88C, Doc = window.S88Doc, U = window.S88State.U, P = window.S88Spl;
  const settle = async () => { for (let i = 0; i < 50; ++i) await Promise.resolve(); H.frames(1); };
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  /** the state a test relies on: room under the history's cap, the transport still, no course */
  const setUp = () => { Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); C.exec('transport.stop', {}); if (A.course()) C.exec('course.stop', {}); };
  /** the course's text as the runner reads it: each phase's model answer */
  const course = async () => A.courseParse('counterpoint', await window.S88L.fetchText('spl/courses/counterpoint.spl'));
  /** a line written on LINE by the course's own words, as a learner's notes would be */
  const write = async src => { const s = P.session(A.splHost); const r = await s.run('use "course"\n' + src); assert(r.ok, 'written: ' + (r.error || '')); H.frames(1); };
  const lineOf = () => { const t = A.course().voices[1], tr = M.song.tracks[t]; return tr.patterns[tr.cur || 0].notes; };

  T['course: counterpoint from its commands: each phase one undo step, its example holding; CHECK holds NEXT back until the line holds; SKIP, BACK, STOP'] = async () => {
    const start = V.clone(M.song); setUp();
    try {
      const co = await course(); assert(co.phases.length === 9, 'nine phases: ' + co.phases.length);
      const h0 = Doc.history.length;
      await C.exec('course.open', { name: 'counterpoint' }); H.frames(1);
      let c = A.course(); assert(c && c.at === 0 && c.phases === 9 && c.phase === 'THE INTERVALS', 'open: the first phase: ' + JSON.stringify(c));
      assert(Doc.history.length === h0 + 1 && /^COURSE 1: THE INTERVALS/.test(Doc.history[h0].label), 'one undo step, named: ' + (Doc.history[h0] || {}).label);
      assert(M.song.tracks[c.voices[0]].name === 'CANTUS' && M.song.tracks[c.voices[1]].name === 'LINE', 'the course\'s tracks');
      assert(c.exampleOk && U.course.open === 1, 'the example holds; the card is open');
      assert(!C.when('course.next', {}) && /CHECK/i.test(C.whyNot('course.next', {})), 'NEXT waits for the check');
      // a wrong line: a second over the cantus's first note
      await C.exec('course.check', {}); assert(!A.course().passed && U.course.marks.length && /NOTHING|EMPTY|NO LINE|WRITE/i.test(U.course.marks[0].text), 'an empty line is marked: ' + JSON.stringify(U.course.marks[0]));
      await write('voice(2, "d4 f4 g4 e4 a4 g4 f4 e4", 8)');
      await C.exec('course.check', {}); assert(!A.course().passed && U.course.marks.some(m => m.unit === 1), 'a dissonance on the first note, marked: ' + JSON.stringify(U.course.marks));
      assert(U.course.lines.length === U.course.marks.length + 1 && /TO MEND/.test(U.course.lines[0]), 'a line for each mark: ' + U.course.lines.join('|'));
      assert(!C.when('course.next', {}), 'still held back');
      // the model answer passes
      await write(co.phases[0].answer); await C.exec('course.check', {});
      assert(A.course().passed && U.course.ok === 1 && /IT HOLDS/.test(U.course.lines[0]), 'the answer holds: ' + U.course.lines.join('|'));
      assert(C.when('course.next', {}), 'NEXT, now');
      // each phase: one step, its example holding its own check (a mistake its marks), and its answer passing
      for (let i = 1; i < 9; ++i) {
        const h = Doc.history.length; await C.exec('course.next', {}); H.frames(1); c = A.course();
        assert(c.at === i && Doc.history.length === h + 1, 'phase ' + (i + 1) + ', one step more: ' + (Doc.history.length - h));
        assert(new RegExp('^COURSE ' + (i + 1) + ':').test(Doc.history[Doc.history.length - 1].label), 'phase ' + (i + 1) + ' is one undo step: ' + Doc.history[Doc.history.length - 1].label);
        assert(c.exampleOk, 'phase ' + (i + 1) + ': its example keeps its rules (a mistake: is marked)');
        if (i === 3) { await C.exec('course.check', {}); assert(!A.course().passed && U.course.marks.some(m => m.rule === 'parallel'), 'the given line has its parallels marked: ' + JSON.stringify(U.course.marks)); }
        await write(co.phases[i].answer); await C.exec('course.check', {});
        assert(A.course().passed, 'phase ' + (i + 1) + ': the model answer holds: ' + U.course.lines.join('|'));
      }
      // BACK: the phase undone, and what was written in it
      const at8 = Doc.history.length; C.exec('course.back', {}); H.frames(1);
      assert(A.course().at === 7 && !A.course().passed && Doc.history.length < at8, 'BACK: phase 8, undone: ' + A.course().at);
      assert(lineOf().length && !C.when('course.next', {}), 'phase 8 again, unchecked');
      // SKIP goes on without the check; on the last phase it finishes
      await C.exec('course.skip', {}); assert(A.course().at === 8, 'SKIP');
      await C.exec('course.skip', {}); assert(!A.course() && !U.course.open, 'SKIP on the last phase finishes');
      // STOP leaves a course under way, what it made staying
      await C.exec('course.open', { name: 'counterpoint' }); assert(A.course().at === 0);
      C.exec('course.stop', {}); assert(!A.course() && !C.when('course.next', {}) && M.song.tracks.some(t => t.name === 'CANTUS'), 'STOP: left, the tracks stay');
      assert(!C.when('course.open', { name: 'nosuch' }), 'a course it has not got');
    } finally { if (A.course()) C.exec('course.stop', {}); A.setSong(start); H.frames(1); }
  };

  T['course: the card on HI-RES: open over a page, HEAR and SHOW, tucked to a strip, the marks on NOTES; the lints hold'] = async () => {
    const start = V.clone(M.song); setUp();
    try {
      H.page('arrange'); await C.exec('course.open', { name: 'counterpoint' }); H.frames(2);
      assert(H.hit('course.ph') || H.hit('course.next'), 'the card is drawn');
      lints('the course card');
      C.exec('course.hear', { which: 'example' }); H.wait(200); H.frames(1); C.exec('transport.stop', {});
      H.clickId('course.showEx'); H.frames(2);
      assert(U.page === 'notes' && U.course.shown === 'example' && !U.course.open && U.track === A.course().voices[3], 'SHOW: NOTES, the example\'s line in front, the card tucked');
      assert(A.courseOverlay() && A.courseOverlay().verts.length >= 8, 'the intervals figured');
      assert(H.hit('course.sCheck') && H.hit('course.sCard'), 'the strip: CHECK and CARD');
      lints('NOTES with the strip and the example figured');
      assert(!C.when('course.next', {}) && A.course().at === 0, 'NEXT held back: nothing written yet');
      H.clickId('course.sCheck'); await settle();
      assert(U.course.open && U.course.checked && U.course.marks.length, 'CHECK from the strip: the card, the marks');
      H.clickId('course.tuck'); C.exec('course.show', { which: 'task' }); H.frames(2);
      assert(U.course.shown === 'task' && A.courseOverlay().marks.length, 'the marks over the task\'s notes');
      lints('NOTES with the marks');
      H.clickId('course.sCard'); assert(U.course.open, 'CARD brings it back');
      H.clickId('course.bg'); assert(!U.course.open, 'a click outside tucks it');
    } finally { if (A.course()) C.exec('course.stop', {}); C.exec('transport.stop', {}); A.setSong(start); H.page('arrange'); H.frames(1); }
  };

  T['course: the console\'s word lists, opens and runs a course, its ways on as links'] = async () => {
    const start = V.clone(M.song); setUp(); A.consoleReset();
    const said = () => U.console.log.filter(e => e.k !== 'in').map(e => e.s);
    try {
      U.console.log.length = 0; await A.consoleLine('course'); H.frames(1);
      assert(said().some(s => /^course counterpoint: COUNTERPOINT \(9 PHASES\)/.test(s)), 'course lists them: ' + said().join('|'));
      U.console.log.length = 0; await A.consoleLine('course counterpoint'); H.frames(1);
      assert(A.course() && A.course().at === 0 && said().some(s => /^YOUR TURN:/.test(s)), 'opened, the card said: ' + said().join('|'));
      assert(U.console.links && U.console.links.some(l => l.label === 'CHECK'), 'the ways on, as links');
      U.console.log.length = 0; await A.consoleLine('course next'); assert(U.console.log.some(e => e.k === 'err' && /CHECK/.test(e.s)), 'next, held back, says why');
      U.console.log.length = 0; await A.consoleLine('course check'); assert(said().some(s => /TO MEND/.test(s)), 'check, said');
      await A.consoleLine('course skip'); assert(A.course().at === 1, 'skip');
      await A.consoleLine('course back'); assert(A.course().at === 0, 'back');
      await A.consoleLine('course stop'); assert(!A.course(), 'stop');
      U.console.log.length = 0; await A.consoleLine('course nosuch'); assert(U.console.log.some(e => e.k === 'err'), 'one it has not got');
    } finally { if (A.course()) C.exec('course.stop', {}); U.console.cur = null; U.console.links = null; A.consoleReset(); A.setSong(start); H.frames(1); }
  };

  T['course: LO-RES: COURSES on MORE by touch, the card at a phone\'s width, the strip on NOTES'] = async () => {
    const start = V.clone(M.song); setUp();
    const touch = { pointerType: 'touch', pointerId: 2, isPrimary: true };
    const tapId = id => { H.frames(1); const h = H.hit(id); assert(h, 'no control ' + id); const [x, y] = H.center(h); H.down(x, y, touch); H.up(x, y, touch); H.frames(1); };
    try {
      C.exec('view.lores', { on: 1 }); H.frames(2); C.exec('lo.card', { card: 'course' }); H.frames(2);
      assert(U.lo.card === 'course', 'the COURSES card');
      lints('LO-RES COURSES');
      const b = K.hits.find(h => /^lo\.course/.test(h.id) && h.cmd === 'course.open'); assert(b, 'a button for the course');
      const [x, y] = H.center(b); H.down(x, y, touch); H.up(x, y, touch); await H.until(() => !!A.course()); H.frames(2);
      assert(A.course() && A.course().at === 0 && U.course.open, 'opened by touch, the card up');
      lints('the course card on LO-RES');
      tapId('course.showEx'); H.frames(2);
      assert(U.course.shown === 'example' && !U.course.open && H.hit('course.sCard'), 'SHOW: NOTES, the strip');
      lints('LO-RES NOTES with the strip');
      tapId('course.sCard'); tapId('course.skip'); await H.until(() => A.course().at === 1); H.frames(1); assert(A.course().at === 1, 'SKIP by touch');
    } finally { if (A.course()) C.exec('course.stop', {}); U.lo.card = ''; C.exec('transport.stop', {}); C.exec('view.lores', { on: 0 }); H.frames(2); A.setSong(start); H.frames(1); }
  };
  return T;
};
