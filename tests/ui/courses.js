// COURSES beyond counterpoint (docs/STELLATE88.md 54.20 to 54.23): HARMONY, BASS LINES and DRUM GROOVES run from their
// commands alone, a phase at a time: each example holding its own check (a mistake marked), each model answer passing,
// and at two phases a wrong answer marked first, NEXT held back, then the right one passing. Their checkers are named
// by the check (harmony:..., bass:..., drums:...); the course lists them all.
'use strict';
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, A = window.S88App, C = window.S88C, Doc = window.S88Doc, U = window.S88State.U, P = window.S88Spl;
  const setUp = () => { Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); C.exec('transport.stop', {}); if (A.course()) C.exec('course.stop', {}); };
  const parsed = async name => A.courseParse(name, await window.S88L.fetchText('spl/courses/' + name + '.spl'));
  /** a part written by the courses' own words, as a learner's notes would be */
  const write = async src => { const s = P.session(A.splHost); const r = await s.run('use "course"\nuse "writing"\n' + src); assert(r.ok, 'written: ' + (r.error || '') + ' (line ' + r.line + ')'); H.frames(1); };
  const said = () => U.course.lines.join(' | ');
  /** the whole course: every phase's example holding, its answer passing; at the phases in WRONG, that wrong part first */
  const walk = async (name, phases, wrong) => {
    const start = V.clone(M.song); setUp();
    try {
      const co = await parsed(name); assert(co.phases.length === phases, name + ': ' + phases + ' phases: ' + co.phases.length);
      await C.exec('course.open', { name }); H.frames(1);
      for (let i = 0; i < phases; ++i) {
        if (i) { await C.exec('course.next', {}); H.frames(1); }
        const c = A.course(); assert(c && c.at === i, name + ': phase ' + (i + 1));
        assert(c.exampleOk, name + ', ' + c.phase + ': the example keeps its rules (a mistake: is marked)');
        if (wrong[i]) {
          await write(wrong[i].src); await C.exec('course.check', {});
          assert(!A.course().passed && U.course.marks.some(m => m.rule === wrong[i].rule), name + ', ' + c.phase + ': the wrong part is marked (' + wrong[i].rule + '): ' + said());
          assert(!C.when('course.next', {}) && /TO MEND/.test(U.course.lines[0]) && U.course.lines.length === U.course.marks.length + 1, name + ': NEXT held back, a line for each mark');
        }
        await write(co.phases[i].answer); await C.exec('course.check', {});
        assert(A.course().passed && /IT HOLDS/.test(U.course.lines[0]), name + ', ' + c.phase + ': the model answer holds: ' + said());
        assert(C.when('course.next', {}), name + ': NEXT, now');
      }
      await C.exec('course.next', {}); assert(!A.course(), name + ': NEXT on the last phase finishes');
    } finally { if (A.course()) C.exec('course.stop', {}); A.setSong(start); H.frames(1); }
  };

  T['course: harmony from its commands: four voices on two tracks, each example holding, each answer passing; parallels and a doubled third marked first'] = () => walk('harmony', 9, {
    1: { src: 'chorale(1, 2, "c3,e3,c4,e4 f3,a3,c4,f4 g3,b3,d4,g4 c3,g3,c4,e4", 8)', rule: 'doubling' },
    3: { src: 'chorale(1, 2, "c3,e4,g4,c5 f3,f4,a4,c5 g3,g4,b4,d5 c3,e4,g4,c5", 8)', rule: 'parallel' } });

  T['course: bass from its commands: the chords read from KEYS, each example holding, each answer passing; a wrong root and a POLY acid line marked first'] = () => walk('bass', 9, {
    0: { src: 'bassline(1, "a1*4 f1*4 e2*4 g1*4", 4)', rule: 'root' },
    8: { src: 'track.select t=1\ntrack.mode v=0\nbassline(1, "c2 c2 c3 c2 ~ c2 eb2 c2 g1 c2 c3 c2 ~ bb1 c2 g1", 1)', rule: 'mono' } });

  T['course: drums from its commands: a groove a family, each example holding, each answer passing; no backbeat and no swing marked first'] = () => walk('drums', 9, {
    0: { src: 'groove(0, {K: "x...x...x...x...", O: "..x...x...x...x."})', rule: 'backbeat' },
    4: { src: 'song.swing value=50\ngroove(0, {K: "x.........x.....", S: "....x.......x...", H: "xsxsxsxsxsxsxsxs"})', rule: 'swing' } });

  T['course: harmony, bass and drums on HI-RES: the card, SHOW with the chords or chord tones figured, the marks on NOTES; the lints hold'] = async () => {
    const start = V.clone(M.song); setUp(); const K = window.S88K;
    const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
      assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
    try {
      for (const name of ['harmony', 'bass', 'drums']) {
        H.page('arrange'); await C.exec('course.open', { name }); H.frames(2);
        assert(H.hit('course.ph') || H.hit('course.next'), name + ': the card is drawn'); lints(name + '\'s card');
        C.exec('course.show', { which: 'example' }); H.frames(2);
        const o = A.courseOverlay(); assert(U.page === 'notes' && o && (name === 'drums' || o.verts.length >= 3), name + ': SHOW, figured: ' + (o ? o.verts.map(v => v.num).join(' ') : 'none'));
        if (name === 'harmony') assert(o.verts.map(v => v.num).join(' ') === 'I I6 I64', 'the chords named over the notes: ' + o.verts.map(v => v.num).join(' '));
        lints(name + ': NOTES with the example shown');
        await C.exec('course.check', {}); C.exec('course.show', { which: 'task' }); H.frames(2);
        assert(U.course.marks.length && A.courseOverlay(), name + ': nothing written yet, marked'); lints(name + ': NOTES with the marks');
        C.exec('course.stop', {});
      }
    } finally { if (A.course()) C.exec('course.stop', {}); C.exec('transport.stop', {}); A.setSong(start); H.page('arrange'); H.frames(1); }
  };

  T['course: the course word lists every course, and LO-RES\'s COURSES has a button for each'] = async () => {
    const start = V.clone(M.song); setUp(); A.consoleReset();
    try {
      U.console.log.length = 0; await A.consoleLine('course'); H.frames(1);
      const out = U.console.log.filter(e => e.k !== 'in').map(e => e.s).join('|');
      for (const [n, t] of [['harmony', 'HARMONY'], ['bass', 'BASS LINES'], ['drums', 'DRUM GROOVES']]) assert(new RegExp('course ' + n + ': ' + t + ' \\(9 PHASES\\)').test(out), 'listed: ' + n + ': ' + out);
      assert(A.courses().join() === 'counterpoint,harmony,bass,drums', 'the courses: ' + A.courses().join());
      C.exec('view.lores', { on: 1 }); H.frames(2); C.exec('lo.card', { card: 'course' }); H.frames(2);
      const K = window.S88K, bs = new Set(), seen = () => K.hits.filter(h => /^lo\.course/.test(h.id) && h.cmd === 'course.open').forEach(h => bs.add(h.args && h.args.name));
      for (let y = 0; y <= 2000; y += 60) { U.lo.scr['lo.course'] = { y, v: 0, t: 0 }; H.frames(1); seen(); } // (the list scrolled down a bit at a time: what a finger would reach)
      assert(['counterpoint', 'harmony', 'bass', 'drums'].every(n => bs.has(n)), 'LO-RES COURSES: a button each: ' + [...bs].join());
    } finally { U.lo.scr['lo.course'] = { y: 0, v: 0, t: 0 }; U.lo.card = ''; C.exec('view.lores', { on: 0 }); H.frames(2); U.console.links = null; A.consoleReset(); A.setSong(start); H.frames(1); }
  };
  return T;
};
