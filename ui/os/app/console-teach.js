// STELLATE 88 core: THE CONSOLE as a place to learn (docs/STELLATE88.md 54; the roadmap's architecture: "a tutorial is
// an SPL program run a step at a time, each step said, heard and undoable"). A lesson is an SPL script,
// ui/spl/lessons/NAME.spl, cut into steps by its step("WHAT THIS STEP IS") lines (the `lesson` library's words: run
// whole, by tools/spl.js, it makes the same song). `lesson` lists them, `lesson fugue` starts one. The runner runs a
// step in the console's session, says what the step said, plays what it made (play("loop"): the scene looping;
// play("song"): the song from its start; play("once"): the pattern once) and offers the way on as numbered links: NEXT,
// AGAIN, BACK (the step undone), SHOW (the notes in the line to edit), STOP. A step is one undo step. Between steps the
// machine is the learner's: what they change stays, and the next step builds on what is there. No drawing here: the
// links are the console's (HI-RES's strip types their number, LO-RES's card makes each a button).
(function () {
'use strict';
const C = window.S88C, Doc = window.S88Doc, M = window.S88;
const A = window.S88App;
const U = window.S88State.U;
const K = A.consoleParts; // (os/app/console.js: its words, its log, its session)
/** the lessons shipped with the screen: ui/spl/lessons/NAME.spl */
const LESSONS = ['fugue', 'acid'];
/** @typedef {{ title: string, src: string, play: string }} Step */
/** the lesson under way: its steps, the one last run (-1: none yet), and how long the history was before each ran
 * @type {{ name: string, title: string, pre: string, steps: Step[], at: number, marks: number[] } | null} */
let L = null;
const links = (/** @type {[string, string][]} */ ls) => { if (K.links) K.links(ls); };

/** a lesson's text cut into what runs before the first step and its steps @param {string} name @param {string} text */
const parse = (name, text) => {
  let title = name.toUpperCase(); /** @type {string[]} */ const pre = []; /** @type {{ title: string, lines: string[], play: string }[]} */ const steps = [];
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    let m = /^lesson\("(.*)"\)\s*$/.exec(raw); if (m) { title = m[1]; continue; }
    m = /^step\("(.*)"\)\s*$/.exec(raw); if (m) { steps.push({ title: m[1], lines: [], play: 'loop' }); continue; }
    const st = steps[steps.length - 1];
    m = /^play\("(loop|song|once|none)"\)\s*$/.exec(raw); if (m && st) { st.play = m[1]; continue; }
    if (/^spl\s+\d+\s*(#.*)?$/.test(raw) && !st) continue; // (the session is SPL as it is now)
    (st ? st.lines : pre).push(raw);
  }
  return { name, title, pre: pre.join('\n'), steps: steps.map(s => ({ title: s.title, src: s.lines.join('\n'), play: s.play })) };
};
const fetchLesson = async (/** @type {string} */ name) => { const t = await window.S88L.fetchText('spl/lessons/' + name + '.spl'); return typeof t === 'string' ? parse(name, t) : null; };
const looping = () => !!C.describe('transport.loop').on;
/** hear what a step made, from the top @param {string} how */
const play = how => {
  if (how === 'none') return;
  if (how === 'once') { const tr = M.song.tracks[U.track], pat = tr && tr.patterns ? tr.patterns[tr.cur || 0] : null; if (pat && A.hearPattern) A.hearPattern(U.track, { len: pat.len, notes: pat.notes }); return; }
  C.exec('transport.stop', {});
  if (how === 'song') C.exec('section.launch', { k: 0 }); else { C.exec('section.select', { k: 0 }); if (!looping()) C.exec('transport.loop', {}); }
};
const WAYS = /** @type {[string, string][]} */ ([['NEXT', 'lesson next'], ['AGAIN', 'lesson again'], ['BACK', 'lesson back'], ['SHOW', 'lesson show'], ['STOP', 'lesson stop']]);
const offer = () => { const l = L; if (!l) return; const last = l.at >= l.steps.length - 1;
  links(WAYS.map((w, i) => i || !last ? w : /** @type {[string, string]} */ (['FINISH', w[1]]))); };
/** run step i: its text said, what it made heard and shown, one undo step @param {number} i */
const runStep = async i => {
  const l = L; if (!l) return; const st = l.steps[i], h0 = Doc.history.length;
  K.out(l.title + ', ' + (i + 1) + ' OF ' + l.steps.length + ': ' + st.title);
  const r = await K.runSpl((i === 0 && l.pre.trim() ? l.pre + '\n' : '') + st.src, ('LESSON ' + (i + 1) + ': ' + st.title).slice(0, 32));
  for (const s of r.out) K.out(s);
  if (!r.ok) { // (what it did before it stopped is taken back: a step is whole or not at all)
    while (Doc.history.length > h0 && Doc.canUndo()) A.undo();
    K.err('THE STEP COULD NOT RUN' + (r.line ? ' (LINE ' + r.line + ')' : '') + ': ' + r.error);
    links(/** @type {[string, string][]} */ ([['TRY AGAIN', 'lesson next'], ['BACK', 'lesson back'], ['STOP', 'lesson stop']])); return;
  }
  l.marks[i] = h0; l.at = i;
  if (U.console.cur) { U.console.cur.at = 0; U.console.cur.sel = null; } // (the little roll: from the top)
  play(st.play); offer();
};
const noLesson = () => { K.err('NO LESSON UNDER WAY. lesson LISTS THEM'); };
/** @type {Record<string, () => any>} */
const DO = {
  next: () => { const l = L; if (!l) return noLesson();
    if (l.at >= l.steps.length - 1) { L = null; K.out(l.title + ': DONE. THE SONG IS YOURS: play HEARS IT, in track NAME WORKS ON A PART, undo STEPS BACK.'); links([['PLAY', 'play'], ['STOP', 'stop'], ['ANOTHER LESSON', 'lesson']]); return; }
    return runStep(l.at + 1); },
  again: () => { const l = L; if (!l || l.at < 0) return noLesson(); const st = l.steps[l.at]; K.out('AGAIN: ' + st.title); play(st.play === 'none' ? 'loop' : st.play); offer(); },
  back: () => { const l = L; if (!l) return noLesson(); if (l.at < 0) { K.out('AT THE START OF ' + l.title); return offer(); }
    const mark = l.marks[l.at]; let n = 0; while (Doc.history.length > mark && Doc.canUndo() && n++ < 200) A.undo(); // (the step, and what was changed since)
    l.at--; K.out(l.at < 0 ? 'BACK AT THE START: NOTHING OF THE LESSON IS LEFT' : 'BACK TO ' + (l.at + 1) + ' OF ' + l.steps.length + ': ' + l.steps[l.at].title);
    if (l.at >= 0) play(l.steps[l.at].play); else C.exec('transport.stop', {}); offer(); },
  show: () => { const l = L; if (!l) return noLesson(); K.WORDS.show(['all'], 'show all'); K.out('CHANGE THE LINE AND RUN IT: THE NEXT STEP GOES ON FROM WHAT IS THERE.'); offer(); },
  stop: () => { const l = L; if (!l) return noLesson(); L = null; C.exec('transport.stop', {}); K.out('LEFT ' + l.title + ' AT STEP ' + (l.at + 1) + '. WHAT IT MADE STAYS: undo STEPS BACK.'); },
};
K.WORDS.lesson = async (/** @type {string[]} */ ws) => {
  const w = (ws[0] || '').toLowerCase();
  if (!w) {
    /** @type {[string, string][]} */ const ls = [];
    for (const n of LESSONS) { const l = await fetchLesson(n); if (l) { K.out('lesson ' + n + ': ' + l.title + ' (' + l.steps.length + ' STEPS)'); ls.push([n.toUpperCase(), 'lesson ' + n]); } }
    if (!ls.length) return K.err('NO LESSONS HERE');
    if (L) K.out('UNDER WAY: ' + L.title + ', STEP ' + (L.at + 1) + ' OF ' + L.steps.length + '. lesson next GOES ON');
    return links(ls);
  }
  if (DO[w]) return DO[w]();
  const l = await fetchLesson(w); if (!l || !l.steps.length) return K.err('NO LESSON CALLED ' + w.toUpperCase() + '. lesson LISTS THEM');
  L = Object.assign(l, { at: -1, marks: /** @type {number[]} */ ([]) }); U.console.at.length = 0; // (the lesson chooses its tracks: out of any part)
  K.out(l.title + ': ' + l.steps.length + ' STEPS. EACH IS SAID AND HEARD. A NUMBER FOLLOWS A LINK; BETWEEN STEPS THE MACHINE IS YOURS.');
  return runStep(0);
};
// a lesson under way and another line run: the way on stays in reach. A line with links of its own gains one more,
// said; after any other the lesson's links stand as they were last said (their numbers still answer)
K.after.push(line => { if (!L || /^\s*lesson\b/.test(line)) return; const co = U.console;
  if (!co.links) { co.links = WAYS.map(l => ({ label: l[0], line: l[1] })); return; }
  if (!co.links.some(x => x.line === 'lesson next')) { co.links.push({ label: 'LESSON: NEXT', line: 'lesson next' }); K.out('[' + co.links.length + '] LESSON: NEXT'); } });
K.reset.push(() => { L = null; });
A.lesson = () => L ? { name: L.name, title: L.title, at: L.at, steps: L.steps.length, step: L.at >= 0 ? L.steps[L.at].title : '' } : null;
})();
