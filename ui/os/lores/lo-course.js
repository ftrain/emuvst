// STELLATE 88: LO-RES COURSES (docs/STELLATE88.md 54.2), a card of MORE: the courses, each a button that starts it,
// and the one under way (its phase, CARD to bring the card back over the page, and the way on); what is done of each
// (kept between visits), RESUME AT where it was left, FORGET PROGRESS. The card itself, and the marks on NOTES, are
// drawn for both screens by os/hires/course-card.js; the runner is os/app/course.js.
(function () {
'use strict';
const G = window.S88G, V = window.S88V, U = V.U, A = window.S88App, LO = /** @type {S88LoRes} */ (V.lo);
const ABOUT = /** @type {Record<string, string>} */ ({ counterpoint: 'Two tunes at once, each its own: nine phases, from two notes to a short piece over a cantus. A card each, an example to hear and see, a line to write, and a check.',
  harmony: 'Four voices in the chorale style: the triad, spacing and doubling, parallels, common tones, inversions, cadences, the seventh, a tune harmonised.',
  bass: 'Bass lines under chords: the root, the beat, root and fifth, the chord\'s tones, octaves, leading in, walking, off the beat, an acid line.',
  drums: 'A groove a family, each on one of the kits: four on the floor, the backbeat, the hats\' shape, ghost notes, swing, half time, the clave, a broken beat, a fill.' });
LO.add({ key: 'course', name: 'COURSES', icon: 'mHELP', tab: 'more', hi: null, tip: 'Courses: learn a craft a phase at a time, each with an example, a task and a check',
  views: [{ key: 'list', name: 'COURSES', covers: ['course.open', 'course.resume', 'course.forget', 'course.next', 'course.back', 'course.hear', 'course.show', 'course.check', 'course.skip', 'course.stop', 'course.card', 'course.cantus', 'course.mend'] }],
  draw(r, p) {
    const b = LO.header(r, p, { title: 'COURSES' }), c = A.course(), w = LO.textW(b), R = /** @type {any[]} */ ([]);
    const para = (/** @type {string} */ s, /** @type {string | undefined} */ col = undefined) => G.wrap(s, w, 'small').forEach(l => R.push({ text: l, col }));
    if (c) {
      R.push({ head: 'UNDER WAY: ' + c.title + ', ' + (c.at + 1) + ' OF ' + c.phases });
      para(c.phase, 'select'); if (c.task) para('YOUR TURN: ' + c.task);
      for (const l of U.course.lines) para(l, U.course.ok ? 'plusDk' : 'rec');
      R.push({ btn: { cmd: 'course.card', args: { open: true }, label: 'THE CARD' } });
      if (c.check) R.push({ btn: { cmd: 'course.check', args: {}, label: 'CHECK' } });
      if (c.mend) R.push({ btn: { cmd: 'course.mend', args: {}, label: 'TRY THE MEND' } });
      if (c.cantusOf > 1) R.push({ btn: { cmd: 'course.cantus', args: {}, label: 'NEW CANTUS (' + (c.cantus + 1) + ' OF ' + c.cantusOf + ')' } });
      R.push({ btn: { cmd: 'course.next', args: {}, label: c.at >= c.phases - 1 ? 'FINISH' : 'NEXT' } }, { btn: { cmd: 'course.stop', args: {}, label: 'STOP' } });
    }
    R.push({ head: 'THE COURSES' });
    for (const n of A.courses()) {
      const g = A.courseProgress(n);
      R.push({ btn: { cmd: 'course.open', args: { name: n }, label: g.kept ? n.toUpperCase() + ' FROM THE START' : n.toUpperCase() } });
      if (g.at >= 0) R.push({ btn: { cmd: 'course.resume', args: { name: n }, label: 'RESUME AT ' + (g.at + 1) } });
      if (ABOUT[n]) para(ABOUT[n], 'g5');
      if (g.kept) { para((g.finished ? 'FINISHED. ' : g.at >= 0 ? 'LEFT AT PHASE ' + (g.at + 1) + '. ' : '') + g.passed + ' PASSED' + (g.skipped ? ', ' + g.skipped + ' SKIPPED' : ''), 'select');
        R.push({ btn: { cmd: 'course.forget', args: { name: n }, label: 'FORGET PROGRESS' } }); }
    }
    LO.form('lo.course', b, R, { pair: false });
  } });
})();
