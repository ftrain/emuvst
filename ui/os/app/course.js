// STELLATE 88 core: COURSES, a guided way to learn (docs/STELLATE88.md 54.2). A course is an SPL script,
// ui/spl/courses/NAME.spl, in phases (the `course` library's words, ui/spl/course.spl): each phase a CARD (a few short
// lines: its one idea), an EXAMPLE written on the example's two tracks (HEAR plays it, SHOW puts it on NOTES with both
// voices coloured and the intervals figured under them), a TASK (what the learner writes, on the course's line track,
// against its cantus) and a CHECK (the rules of a species, S88Counterpoint, run on what they wrote: the marks on the
// notes, a line each on the card). NEXT goes on once the check holds; SKIP always does. Each phase is one undo step,
// as a lesson's step is (BACK takes it back, and what was changed after it); between phases the machine is the
// learner's. Run whole (tools/spl.js), the script makes the finished examples and the model answers. No drawing here:
// the card is drawn over any page by os/hires/course-card.js (both screens), the marks on the notes by the same file.
(function () {
'use strict';
const Host = window.S88Host, C = window.S88C, Doc = window.S88Doc, M = window.S88, A = window.S88App, U = window.S88State.U, P = window.S88Spl;
const CP = window.S88Counterpoint;
/** the courses shipped with the screen: ui/spl/courses/NAME.spl */
const COURSES = ['counterpoint', 'harmony', 'bass', 'drums'];
/** @typedef {{ src: string, species: number | string, wrong: boolean }} CExample */
/** @typedef {{ title: string, card: string[], lead: string, example: CExample | null, task: string, given: string, answer: string, check: number | string }} CPhase */
/** @typedef {{ name: string, title: string, pre: string, voices: number[], phases: CPhase[] }} CCourse */
/** the course under way: its phases, the one shown (-1: none yet), the history's length before each ran, which passed
 * @type {(CCourse & { at: number, marks: number[], passed: boolean[], skipped: boolean[], exOk: boolean[] }) | null} */
let CO = null;
let sess = P.session(A.splHost); // (the course's names, from phase to phase)

// ============================================================ the script, cut into phases
const MARK = /^\s*(course|voices|phase|card|example|mistake|task|answer|check)\((.*)\)\s*(#.*)?$/;
/** a course's text read: what runs before the first phase, and its phases @param {string} name @param {string} text @returns {CCourse} */
const parse = (name, text) => {
  /** @type {CCourse} */ const co = { name, title: name.toUpperCase(), pre: '', voices: [1, 2, 3, 5], phases: [] };
  /** @type {string[]} */ const pre = []; /** @type {Record<string, string[]>} */ let parts = {}; let into = 'pre';
  /** @type {CPhase | null} */ let ph = null;
  const close = () => { if (!ph) return; ph.lead = (parts.lead || []).join('\n'); if (ph.example) ph.example.src = (parts.example || []).join('\n'); ph.given = (parts.given || []).join('\n'); ph.answer = (parts.answer || []).join('\n'); };
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const m = MARK.exec(raw);
    if (!m) { if (/^spl\s+\d+\s*(#.*)?$/.test(raw)) continue; if (into === 'pre') pre.push(raw); else (parts[into] = parts[into] || []).push(raw); continue; }
    /** @type {any[]} */ let a = []; try { a = JSON.parse('[' + m[2] + ']'); } catch (e) { a = []; }
    const w = m[1];
    if (w === 'course') { co.title = String(a[0] || co.title); continue; }
    if (w === 'voices') { if (a.length === 4) co.voices = a.map(Number); pre.push(raw); continue; }
    if (w === 'phase') { close(); ph = { title: String(a[0] || ''), card: [], lead: '', example: null, task: '', given: '', answer: '', check: 0 }; co.phases.push(ph); parts = {}; into = 'lead'; continue; }
    if (!ph) continue;
    if (w === 'card') ph.card.push(String(a[0] || ''));
    else if (w === 'example' || w === 'mistake') { ph.example = { src: '', species: typeof a[0] === 'string' ? a[0] : Number(a[0]) || 0, wrong: w === 'mistake' }; into = 'example'; }
    else if (w === 'task') { ph.task = String(a[0] || ''); into = 'given'; }
    else if (w === 'answer') into = 'answer';
    else if (w === 'check') ph.check = typeof a[0] === 'string' ? a[0] : Number(a[0]) || 0;
  }
  close(); co.pre = pre.join('\n'); return co;
};
const fetchCourse = async (/** @type {string} */ name) => { const t = await window.S88L.fetchText('spl/courses/' + name + '.spl'); return typeof t === 'string' ? parse(name, t) : null; };

// ============================================================ the voices, as the pattern holds them
const notesOf = (/** @type {number} */ t) => { const tr = M.song.tracks[t]; const p = tr && tr.patterns ? tr.patterns[tr.cur || 0] : null; return p ? p.notes.map(x => ({ s: x.s, n: x.n, l: x.l })) : []; };
/** the other courses' checkers, by the name before a check's colon (check("harmony:cadences")): each reads the song's
 * two tracks itself (docs/STELLATE88.md 54.20) */
const CHECKERS = /** @type {Record<string, () => any>} */ ({ harmony: () => window.S88Harmony, bass: () => window.S88Bass, drums: () => window.S88Drums });
const own = (/** @type {number | string} */ species) => { const m = typeof species === 'string' ? /^(\w+):/.exec(species) : null, f = m ? CHECKERS[m[1]] : null; return f ? f() : null; };
/** the rules of a species (or a named set of them, or another course's checker) run on track LT against track CT @param {number} ct @param {number} lt @param {number | string} species */
const judge = (ct, lt, species) => { const X = own(species); return X ? X.course({ rules: String(species).split(':')[1], cantus: ct, line: lt, song: M.song }) : CP.check({ cf: notesOf(ct), cp: notesOf(lt), species, key: M.song.key, scale: M.song.scale }); };
const ph = () => CO && CO.at >= 0 ? CO.phases[CO.at] : null;
/** the pair of tracks a part of the phase is on: [cantus, line] @param {string} which */
const pair = which => CO ? (which === 'example' ? [CO.voices[2], CO.voices[3]] : [CO.voices[0], CO.voices[1]]) : [0, 0];
const fresh = () => { Object.assign(U.course, { open: 1, shown: '', marks: [], lines: [], ok: 0, checked: 0 }); };

// ============================================================ a phase run: one undo step
/** @param {number} i */
const runPhase = async i => {
  const co = CO; if (!co) return false; const p = co.phases[i], h0 = Doc.history.length;
  C.exec('transport.stop', {}); hush();
  const src = (i === 0 ? co.pre + '\n' : '') + [p.lead, p.example ? p.example.src : '', p.given].join('\n');
  Doc.seal(); Doc.begin(); let r; try { r = await sess.run(src); } finally { Doc.end(); }
  Doc.collapse(h0, ('COURSE ' + (i + 1) + ': ' + p.title).slice(0, 32));
  if (!r.ok) { while (Doc.history.length > h0 && Doc.canUndo()) A.undo(); Host.say('THE PHASE COULD NOT RUN' + (r.line ? ' (LINE ' + r.line + ')' : '') + ': ' + r.error); return false; }
  co.marks[i] = h0; co.at = i; co.passed[i] = false; fresh();
  if (p.example && p.example.species) { const [ct, lt] = pair('example'), j = judge(ct, lt, p.example.species); co.exOk[i] = p.example.wrong ? !j.ok : j.ok; }
  else co.exOk[i] = true;
  Host.say(co.title + ', ' + (i + 1) + ' OF ' + co.phases.length + ': ' + p.title);
  return true;
};
const finish = () => { const co = CO; if (!co) return; CO = null; fresh(); U.course.open = 0; hush(); Host.say(co.title + ': DONE. WHAT YOU WROTE STAYS; UNDO STEPS BACK.'); };

// ============================================================ hearing two voices, once through
/** @type {any[]} */ let hearing = [];
const hush = () => { for (const h of hearing) clearTimeout(h); hearing = []; };
/** @param {number[]} ts */
const hear = ts => {
  hush(); C.exec('transport.stop', {}); if (M.start) M.start();
  const step = 15000 / (M.song.bpm || 120);
  for (const t of ts) for (const x of notesOf(t)) {
    hearing.push(setTimeout(() => { try { M.noteOn(t, x.n, 96); } catch (e) { /* no engine */ } }, x.s * step));
    hearing.push(setTimeout(() => { try { M.noteOff(t, x.n); } catch (e) { /* no engine */ } }, (x.s + Math.max(0.5, x.l - 0.15)) * step));
  }
};
/** the page the notes are on, the line's track in front, the roll at its notes @param {string} which */
const show = which => {
  const [ct, lt] = pair(which); C.exec('track.select', { t: lt });
  U.course.shown = which; U.course.open = 0;
  if (U.lo && U.lo.on) { if (C.get('lo.tab')) C.exec('lo.tab', { tab: 'notes' }); U.lo.sy = -1; U.lo.sx = 0; }
  else if (C.get('go.notes')) C.exec('go.notes', {});
  const ns = notesOf(ct).concat(notesOf(lt)); if (ns.length) { const lo = Math.min(...ns.map(x => x.n)); U.roll.scroll = Math.max(0, lo - 3); } U.roll.xs = 0;
};

// ============================================================ the commands
const has = () => !!CO, noCourse = 'NO COURSE UNDER WAY: OPEN ONE (COURSES, OR course AT THE CONSOLE)';
const canNext = () => { const p = ph(); return !!CO && (!p || !p.check || !!CO.passed[CO.at] || !!CO.skipped[CO.at]); };
const WHICH = (/** @type {any} */ a) => a.which === 'example' || a.which === 'task' ? a.which : (ph() || { task: '' }).task ? 'task' : 'example';
C.defs('global', [
  { id: 'course.open', args: { name: 'str' }, label: (c, a) => a.name ? String(a.name).toUpperCase() : 'A COURSE', icon: 'mHELP', tip: (c, a) => 'Start the course ' + String(a.name || '').toUpperCase() + ': a card a phase, an example, a task, a check',
    when: (c, a) => COURSES.includes(String(a.name)), whyNot: (c, a) => 'No course called ' + String(a.name || '').toUpperCase(), gen: () => ({ name: 'counterpoint' }),
    run: async (c, a) => { const co = await fetchCourse(String(a.name)); if (!co || !co.phases.length) { Host.say('NO COURSE CALLED ' + String(a.name).toUpperCase()); return null; }
      CO = Object.assign(co, { at: -1, marks: /** @type {number[]} */ ([]), passed: /** @type {boolean[]} */ ([]), skipped: /** @type {boolean[]} */ ([]), exOk: /** @type {boolean[]} */ ([]) }); sess = P.session(A.splHost);
      await runPhase(0); return null; } },
  { id: 'course.next', args: {}, label: 'NEXT', icon: 'right', tip: 'The next phase of the course (once your line holds: CHECK it, or SKIP)', when: canNext,
    whyNot: () => CO ? 'Check your line first: CHECK, or SKIP to go on' : noCourse, gen: () => ({}),
    run: async () => { const co = CO; if (!co) return null; if (co.at >= co.phases.length - 1) { finish(); return null; } await runPhase(co.at + 1); return null; } },
  { id: 'course.skip', args: {}, label: 'SKIP', icon: 'jump', tip: 'Go on to the next phase without the check', when: has, whyNot: noCourse, gen: () => ({}),
    run: async () => { const co = CO; if (!co) return null; co.skipped[co.at] = true; if (co.at >= co.phases.length - 1) { finish(); return null; } await runPhase(co.at + 1); return null; } },
  { id: 'course.back', args: {}, label: 'BACK', icon: 'left', tip: 'Back a phase: this one undone, and what you changed in it', when: () => !!CO && CO.at > 0, whyNot: () => CO ? 'At the first phase' : noCourse, gen: () => ({}),
    run: () => { const co = CO; if (!co) return; hush(); const mark = co.marks[co.at]; let n = 0; while (Doc.history.length > mark && Doc.canUndo() && n++ < 400) A.undo();
      co.at--; co.passed[co.at] = false; fresh(); Host.say('BACK TO ' + (co.at + 1) + ' OF ' + co.phases.length + ': ' + co.phases[co.at].title); } },
  { id: 'course.hear', args: { which: 'str?' }, label: (c, a) => WHICH(a) === 'task' ? 'HEAR MINE' : 'HEAR', icon: 'speaker', tip: (c, a) => WHICH(a) === 'task' ? 'Hear the cantus and your line together, once' : 'Hear the example: its two voices together, once',
    when: (c, a) => { const p = ph(); return !!p && (WHICH(a) === 'task' ? !!p.task : !!p.example); }, whyNot: () => CO ? 'Nothing to hear in this phase' : noCourse, gen: () => ({}),
    run: (c, a) => { const w = WHICH(a); hear(pair(w)); Host.say(w === 'task' ? 'HEARING YOUR LINE OVER THE CANTUS' : 'HEARING THE EXAMPLE'); } },
  { id: 'course.show', args: { which: 'str?' }, label: (c, a) => WHICH(a) === 'task' ? 'WRITE' : 'SHOW', icon: 'pPattern', tip: (c, a) => WHICH(a) === 'task' ? 'Write your line on NOTES, the cantus shown under it' : 'See the example on NOTES: both voices, the intervals figured',
    when: (c, a) => { const p = ph(); return !!p && (WHICH(a) === 'task' ? !!p.task : !!p.example); }, whyNot: () => CO ? 'Nothing to show in this phase' : noCourse, gen: () => ({}),
    run: (c, a) => show(WHICH(a)) },
  { id: 'course.check', args: {}, label: 'CHECK', icon: 'check', tip: 'Check your line by the rules of this phase: the marks on the notes, a line each on the card', when: () => !!(ph() || { check: 0 }).check,
    whyNot: () => CO ? 'Nothing to check in this phase: NEXT goes on' : noCourse, gen: () => ({}),
    run: () => { const co = CO, p = ph(); if (!co || !p) return; const [ct, lt] = pair('task'), r = judge(ct, lt, p.check);
      co.passed[co.at] = r.ok; const sp = typeof p.check === 'string' ? 'THIS PHASE' : CP.SPECIES[p.check] || '';
      Object.assign(U.course, { marks: r.marks, ok: r.ok ? 1 : 0, checked: 1, open: 1, shown: U.course.shown || 'task',
        lines: r.ok ? ['IT HOLDS: EVERY RULE OF ' + sp + ' KEPT. NEXT GOES ON.'] : [r.marks.length + (r.marks.length > 1 ? ' THINGS' : ' THING') + ' TO MEND (MARKED ON THE NOTES):'].concat(r.marks.map((/** @type {any} */ m, /** @type {number} */ i) => (i + 1) + '. ' + (m.unit ? 'NOTE ' + m.unit + ': ' : '') + m.text)) });
      Host.say(r.ok ? 'IT HOLDS' : r.marks.length + ' TO MEND: ' + r.marks[0].text); } },
  { id: 'course.card', args: { open: 'bool?' }, label: () => U.course.open ? 'TUCK' : 'CARD', icon: 'fold', tip: () => U.course.open ? 'Tuck the card into a strip while you work' : 'Bring the card back', when: has, whyNot: noCourse, gen: () => ({}),
    run: (c, a) => { U.course.open = a.open === undefined ? (U.course.open ? 0 : 1) : a.open ? 1 : 0; } },
  { id: 'course.stop', args: {}, label: 'STOP', icon: 'stop', tip: 'Leave the course: what it made and what you wrote stay', when: has, whyNot: noCourse, gen: () => ({}),
    run: () => { const co = CO; if (!co) return; CO = null; hush(); fresh(); U.course.open = 0; Host.say('LEFT ' + co.title + ' AT PHASE ' + (co.at + 1) + '. WHAT IT MADE STAYS: UNDO STEPS BACK.'); } },
]);

// ============================================================ what the screens and the console read
A.courses = () => COURSES.slice();
/** the course under way, as the card shows it */
A.course = () => { const co = CO; if (!co) return null; const p = co.phases[co.at];
  return { name: co.name, title: co.title, at: co.at, phases: co.phases.length, phase: p ? p.title : '', card: p ? p.card.slice() : [], task: p ? p.task : '', check: p ? p.check : 0,
    example: !!(p && p.example), passed: !!co.passed[co.at], next: canNext(), exampleOk: !!co.exOk[co.at], voices: co.voices.slice() }; };
/** what the notes page draws over its roll while the course shows a voice: the other voice, the intervals, the marks */
A.courseOverlay = () => {
  const co = CO, p = ph(); if (!co || !p || !U.course.shown) return null;
  const [ct, lt] = pair(U.course.shown); if (U.track !== lt && U.track !== ct) return null;
  const other = U.track === lt ? ct : lt, cf = notesOf(ct), cp = notesOf(lt);
  const ex = U.course.shown === 'example' && p.example, marks = ex ? (p.example && p.example.species ? judge(ct, lt, p.example.species).marks : []) : U.course.marks;
  const sp = ex ? (p.example ? p.example.species : 0) : p.check;
  return { other, notes: notesOf(other), verts: own(sp) ? judge(ct, lt, sp).verts : CP.verticals(cf, cp), marks, cf: ct, cp: lt };
};
/** the card in words, for the console and a screen reader */
A.courseText = () => { const c = A.course(); if (!c) return []; const out = [c.title + ', ' + (c.at + 1) + ' OF ' + c.phases + ': ' + c.phase].concat(c.card);
  if (c.task) out.push('YOUR TURN: ' + c.task); return out.concat(U.course.lines); };
A.courseParse = parse; // (the tests' and the tools': a course's text read as the runner reads it)

// ============================================================ the console's word: course
const K = A.consoleParts;
if (K) {
  const WAYS = /** @type {Record<string, string>} */ ({ next: 'course.next', back: 'course.back', hear: 'course.hear', show: 'course.show', check: 'course.check', skip: 'course.skip', stop: 'course.stop', card: 'course.card' });
  const offer = () => { const c = A.course(); if (!c) return; /** @type {[string, string][]} */ const ls = [];
    if (c.example) ls.push(['HEAR', 'course hear example']); if (c.task) ls.push(['WRITE', 'course show']); if (c.check) ls.push(['CHECK', 'course check']);
    ls.push([c.at >= c.phases - 1 ? 'FINISH' : 'NEXT', 'course next'], ['SKIP', 'course skip'], ['BACK', 'course back'], ['STOP', 'course stop']); if (K.links) K.links(ls.slice(0, 5)); };
  K.WORDS.course = async (/** @type {string[]} */ ws) => {
    const w = (ws[0] || '').toLowerCase();
    if (!w) { /** @type {[string, string][]} */ const ls = [];
      for (const n of COURSES) { const co = await fetchCourse(n); if (co) { K.out('course ' + n + ': ' + co.title + ' (' + co.phases.length + ' PHASES)'); ls.push([n.toUpperCase(), 'course ' + n]); } }
      const c = A.course(); if (c) K.out('UNDER WAY: ' + c.title + ', PHASE ' + (c.at + 1) + ' OF ' + c.phases + '. course next GOES ON');
      if (K.links) K.links(ls); return; }
    if (WAYS[w]) { const a = /** @type {Record<string, any>} */ ({}); if ((w === 'hear' || w === 'show') && ws[1]) a.which = ws[1].toLowerCase() === 'mine' ? 'task' : ws[1].toLowerCase();
      if (!C.when(WAYS[w], a)) return K.err((C.whyNot(WAYS[w], a) || 'NOT NOW').toUpperCase());
      await C.exec(WAYS[w], a); if (A.course()) { for (const l of w === 'check' ? U.course.lines : A.courseText().slice(1)) K.out(l); offer(); } else K.out('THE COURSE IS OVER. course LISTS THEM.'); return; }
    if (!COURSES.includes(w)) return K.err('NO COURSE CALLED ' + w.toUpperCase() + '. course LISTS THEM');
    await C.exec('course.open', { name: w }); for (const l of A.courseText().slice(1)) K.out(l); offer();
  };
  K.reset.push(() => { /* (a course outlives the console's session: it has its own) */ });
}
})();
