// STELLATE 88 core: THE CONSOLE as a place to learn (docs/STELLATE88.md 54; the roadmap's architecture: "a tutorial is
// an SPL program run a step at a time, each step said, heard and undoable"). A lesson is an SPL script,
// ui/spl/lessons/NAME.spl, cut into steps by its step("WHAT THIS STEP IS") lines (the `lesson` library's words: run
// whole, by tools/spl.js, it makes the same song). `lesson` lists them, `lesson fugue` starts one. The runner runs a
// step in the console's session, says what the step said, plays what it made (play("loop"): the scene looping;
// play("song"): the song from its start; play("once"): the pattern once) and offers the way on as numbered links: NEXT,
// AGAIN, BACK (the step undone), SHOW (the notes in the line to edit), STOP. A step is one undo step. Between steps the
// machine is the learner's: what they change stays, and the next step builds on what is there. No drawing here: the
// links are the console's (HI-RES's strip types their number, LO-RES's card makes each a button).
// Here too the words that choose a sound by ear: `sound` (what the track could play: the presets by kind) and `osc`
// (what its operator could be: its kind, its wave), each a list of numbered links; one chosen is put on and heard at
// once (the selection, or a note), another number tries another, undo steps back. How a sound is chosen unseen.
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
  if (A.course && A.course()) await C.exec('course.stop', {}); // (one at a time: a course under way is left, as its STOP leaves it)
  L = Object.assign(l, { at: -1, marks: /** @type {number[]} */ ([]) }); U.console.at.length = 0; // (the lesson chooses its tracks: out of any part)
  K.out(l.title + ': ' + l.steps.length + ' STEPS. EACH IS SAID AND HEARD. A NUMBER FOLLOWS A LINK; BETWEEN STEPS THE MACHINE IS YOURS.');
  return runStep(0);
};
/** the lesson under way left, as its STOP leaves it (a course opened: one at a time) */
A.lessonStop = () => { if (L) DO.stop(); };
// a lesson under way: next and back alone step it, as lesson next and lesson back (the cursor's own: > and <, next N, prev)
K.before.push(async line => { const w = line.trim().toLowerCase(); if (!L || (w !== 'next' && w !== 'back')) return false;
  K.out('= lesson ' + w); await DO[w](); return true; });
// a lesson under way and another line run: the way on stays in reach. A line with links of its own gains one more,
// said; after any other the lesson's links stand as they were last said (their numbers still answer)
K.after.push(line => { if (!L || /^\s*lesson\b/.test(line)) return; const co = U.console;
  if (!co.links) { co.links = WAYS.map(l => ({ label: l[0], line: l[1] })); return; }
  if (!co.links.some(x => x.line === 'lesson next')) { co.links.push({ label: 'LESSON: NEXT', line: 'lesson next' }); K.out('[' + co.links.length + '] LESSON: NEXT'); } });
K.reset.push(() => { L = null; last = null; });

// ============================================================ a sound chosen by ear: sound, osc
const D = window.S88D;
/** the list last offered, kept while its sounds are tried: a number after one tries another @type {{ label: string, line: string }[] | null} */
let last = null;
const perPage = () => U.lo && U.lo.on ? 4 : 9; // (LO-RES: a button each, five to its row with MORE)
/** a list offered as links, a page of it @param {[string, string][]} all @param {number} page @param {string} more (the line that lists the next page) */
const offerList = (all, page, more) => {
  const PAGE = all.length === perPage() + 1 ? all.length : perPage(), pages = Math.max(1, Math.ceil(all.length / PAGE)), p = Math.max(1, Math.min(pages, page)), ls = all.slice((p - 1) * PAGE, p * PAGE);
  if (p < pages) ls.push(['MORE', more + ' /' + (p + 1)]);
  links(ls); last = U.console.links ? U.console.links.slice() : null;
};
const again = () => { if (last) U.console.links = last.slice(); };
/** hear the track as it now sounds: the console's selection if it has notes, else one note (the pattern's first, or
 * a C; a drum track's chosen pad) @param {number} t @returns {string} what was played */
const audition = t => {
  const tr = M.song.tracks[t]; if (!tr || !A.hearPattern) return '';
  const cu = U.console.cur, pat = tr.patterns ? tr.patterns[tr.cur || 0] : null, sel = cu && K.trackHere() === t ? cu.sel : null;
  if (sel && pat) { const ns = pat.notes.filter(x => x.s >= sel[0] && x.s < sel[1]).map(x => Object.assign({}, x, { s: x.s - sel[0] })); if (ns.length) { A.hearPattern(t, { len: sel[1] - sel[0], notes: ns }); return 'THE SELECTION'; } }
  const n = tr.mode === 3 ? U.pad | 0 : pat && pat.notes.length ? pat.notes.reduce((m, x) => x.s < m.s ? x : m).n : tr.mode === 1 ? 36 : 60;
  A.hearPattern(t, { len: 4, notes: [{ s: 0, n, l: 3 }] }); return tr.mode === 3 ? 'PAD ' + (n + 1) : 'A NOTE';
};
const front = () => { const t = K.trackHere(), tr = M.song.tracks[t]; if (!tr) { K.err('NO TRACK HERE'); return null; } if (tr.mode === 4) { K.err('AN AUDIO TRACK PLAYS ITS CLIPS: IT HAS NO SOUND TO CHOOSE'); return null; }
  if (U.track !== t) C.exec('track.select', { t }); return { t, tr, drum: tr.mode === 3 }; };
/** sound: the kinds of sound; sound BASS (a kind, or part of a name): its sounds; sound use NAME: put on and heard */
K.WORDS.sound = (/** @type {string[]} */ ws) => {
  const f = front(); if (!f) return; const kind = f.drum ? 'kit' : 'patch', what = f.drum ? 'KIT' : 'SOUND';
  const items = /** @type {{ name: string, cat?: string }[]} */ (A.presetPicker({ for: kind, t: f.t }).items), up = (/** @type {any} */ x) => String(x || '').toUpperCase();
  let q = ws.join(' ').trim(), page = 1; const pm = /\s*\/(\d+)$/.exec(q); if (pm) { page = +pm[1]; q = q.slice(0, pm.index).trim(); }
  if (/^use\b/i.test(q)) {
    const name = up(q.slice(3).trim()), it = items.find(i => up(i.name) === name); if (!it) return K.err('NO ' + what + ' CALLED ' + name + '. sound LISTS THEM');
    if (!C.exec('preset.load', { for: kind, name: it.name, t: f.t })) return K.err(it.name + ' WILL NOT LOAD HERE');
    K.out(f.tr.name + ' NOW PLAYS ' + up(it.name) + (it.cat ? ' (' + up(it.cat) + ')' : '') + ': HEAR ' + (audition(f.t) || 'IT') + '. ANOTHER NUMBER TRIES ANOTHER; undo STEPS BACK.'); return again();
  }
  const cats = [...new Set(items.map(i => up(i.cat)).filter(Boolean))], Q = up(q);
  if (!Q && cats.length > 1) { K.out(f.tr.name + (!f.drum && f.tr.patch && f.tr.patch.name ? ' PLAYS ' + up(f.tr.patch.name) : '') + '. ' + items.length + ' ' + what + 'S, BY KIND (sound PART OF A NAME FINDS ONE):'); return offerList(cats.map(c => /** @type {[string, string]} */ ([c, 'sound ' + c.toLowerCase()])), page, 'sound'); }
  const hits = !Q ? items : items.filter(i => up(i.cat) === Q).concat(items.filter(i => up(i.cat) !== Q && up(i.name).includes(Q))); // (a kind's, then the names it is part of)
  if (!hits.length) return K.err('NO ' + what + ' LIKE ' + Q + '. sound LISTS THE KINDS');
  K.out((Q ? Q + ': ' : '') + hits.length + ' ' + what + (hits.length > 1 ? 'S' : '') + ' FOR ' + f.tr.name + (hits.length > perPage() + 1 ? ', PAGE ' + Math.min(page, Math.ceil(hits.length / perPage())) + ' OF ' + Math.ceil(hits.length / perPage()) : '') + '. A NUMBER PUTS ONE ON AND PLAYS IT:');
  offerList(hits.map(i => /** @type {[string, string]} */ ([up(i.name), 'sound use ' + i.name])), page, 'sound ' + q);
};
const OPN = ['A', 'B', 'C', 'D'];
/** osc: what the operator in front is, and the kinds it could be; osc b: operator B; osc wave: its waves;
 * osc KIND, osc wave NAME: put on and heard */
K.WORDS.osc = (/** @type {string[]} */ ws) => {
  const f = front(); if (!f) return;
  let w = ws.map(x => x.toUpperCase()); let page = 1; if (/^\/\d+$/.test(w[w.length - 1] || '')) page = +/** @type {string} */ (w.pop()).slice(1);
  if (w[0] && OPN.includes(w[0])) { C.exec('op.select', { k: OPN.indexOf(w[0]) }); w = w.slice(1); }
  const k = Math.max(0, Math.min(3, U.op | 0)), patch = /** @type {any} */ (f.drum ? ((f.tr.kit || [])[U.pad | 0] || {}).patch || (f.tr.kit || [])[U.pad | 0] : f.tr.patch), op = patch && patch.ops ? patch.ops[k] : null;
  if (!op) return K.err('NO OPERATOR HERE');
  const whose = f.tr.name + (f.drum ? ' PAD ' + ((U.pad | 0) + 1) : '') + ', OPERATOR ' + OPN[k];
  // an operator's waves: an OSC's as its picker has them (the number each is in the song), another kind's by place
  const names = /** @type {string[]} */ (op.type === 'OSC' ? D.WAVES : ((M.WAVE_NAMES || {})[op.type] || [])), vals = op.type === 'OSC' ? D.WAVE_VALS : names.map((_, i) => i);
  const waves = names.map((n, i) => ({ n: String(n || '').toUpperCase(), v: vals[i] })).filter(x => x.n), waveNow = (waves.find(x => x.v === op.wave) || { n: '' }).n;
  const put = (/** @type {string} */ label, /** @type {() => any} */ run, /** @type {string} */ now) => { const h0 = Doc.history.length; Doc.seal(); if (run() === false) return K.err('IT WILL NOT GO ON HERE'); Doc.seal(); Doc.collapse(h0, label.slice(0, 32));
    K.out(whose + ' IS NOW ' + now + ': HEAR ' + (audition(f.t) || 'IT') + '. ANOTHER NUMBER TRIES ANOTHER; undo STEPS BACK.'); again(); };
  if (w[0] === 'WAVE') {
    if (!waves.length) return K.err(op.type + ' HAS NO WAVES TO CHOOSE FROM. osc LISTS THE KINDS OF OPERATOR');
    const want = w.slice(1).join(' ');
    if (want) { const x = waves.find(y => y.n === want) || waves.find(y => y.n.replace(/[^A-Z0-9]/g, '') === want.replace(/[^A-Z0-9]/g, '')); if (!x) return K.err('NO WAVE CALLED ' + want + '. osc wave LISTS THEM');
      return put('WAVE ' + x.n, () => C.exec('op.value', { k, key: 'wave', value: x.v }), op.type + ', ' + x.n); }
    K.out(whose + ': ' + op.type + (waveNow ? ', ' + waveNow : '') + '. ITS ' + waves.length + ' WAVES. A NUMBER PUTS ONE ON AND PLAYS IT:');
    return offerList(waves.map(x => /** @type {[string, string]} */ ([x.n, 'osc wave ' + x.n.toLowerCase()])), page, 'osc wave');
  }
  if (w[0]) { const type = w.join(' '); if (!D.OPTYPES.includes(type)) return K.err('NO KIND OF OPERATOR CALLED ' + type + '. osc LISTS THEM');
    return put('OPERATOR ' + OPN[k] + ' ' + type, () => C.exec('op.kind', { k, type }), type + ' (' + String(D.OPTYPE_TIP[type] || '').toUpperCase() + ')'); }
  K.out(whose + ': ' + op.type + (waveNow ? ', ' + waveNow : '') + ' (' + String(D.OPTYPE_TIP[op.type] || '').toUpperCase() + '). IT COULD BE (osc wave: ITS WAVES; osc b: OPERATOR B):');
  offerList(D.OPTYPES.map((/** @type {string} */ ty) => /** @type {[string, string]} */ ([ty, 'osc ' + ty.toLowerCase()])), page, 'osc');
};
// ============================================================ the machine's own scripts: open
// `open`: the kinds (songs, studies, racks ...) as links; `open songs`: that kind's scripts; `open NAME` (songs/fugue,
// tape-study, house): into SCRIPT (spl.open), its opening lines said, and the way on: RUN (one undo step), SHOW (every
// line into the log), the list again. `open run`, `open show`: the script open, run or read out.
const isLow = (/** @type {string} */ x) => x.toLowerCase();
K.WORDS.open = async (/** @type {string[]} */ ws) => {
  const S = A.SPL_SHIPPED; let q = ws.join(' ').trim().toLowerCase(), page = 1; const pm = /\s*\/(\d+)$/.exec(q); if (pm) { page = +pm[1]; q = q.slice(0, pm.index).trim(); }
  const kindOf = (/** @type {string} */ w) => S.find(k => k.kind === w || isLow(k.name) === w);
  if (!q) { K.out('THE MACHINE\'S OWN SCRIPTS, BY KIND (open NAME OPENS ONE: open fugue, open studios/tape-study, open house):');
    return offerList(S.map(k => /** @type {[string, string]} */ ([k.name, 'open ' + isLow(k.name)])).concat([['GENRES', 'open genres']]), page, 'open'); }
  if (q === 'genres') { const ix = await window.S88L.fetchText('spl/genres/index.json'); let gs = /** @type {string[]} */ ([]); try { gs = JSON.parse(String(ix)).genres || []; } catch (e) { gs = []; }
    if (!gs.length) return K.err('NO GENRES HERE'); K.out(gs.length + ' GENRES, A SCRIPT EACH (open house OPENS ONE):');
    return offerList(gs.map(g => /** @type {[string, string]} */ ([g.toUpperCase().replace(/-/g, ' '), 'open genres/' + g])), page, 'open genres'); }
  const k = kindOf(q); if (k) { K.out(k.name + ': ' + k.about.toUpperCase() + '. A NUMBER OPENS ONE:'); return offerList(k.files.map(f => /** @type {[string, string]} */ ([f.toUpperCase().replace(/-/g, ' '), 'open ' + (k.kind ? k.kind + '/' : 'libraries/') + f])), page, 'open ' + isLow(k.name)); }
  if (q === 'show') { if (!U.spl.src.trim()) return K.err('NOTHING OPEN. open LISTS THE SCRIPTS'); U.spl.src.replace(/\n$/, '').split('\n').forEach((l, i) => K.out(String(i + 1).padStart(3, ' ') + ' ' + l)); return; }
  if (q === 'run') { if (!U.spl.src.trim()) return K.err('NOTHING OPEN. open LISTS THE SCRIPTS');
    const r = await A.splRun(U.spl.src); r.out.forEach((/** @type {string} */ x) => K.out(x)); if (!r.ok) return K.err('LINE ' + r.line + ': ' + r.error);
    K.out('RAN ' + (U.spl.name || 'THE SCRIPT').toUpperCase() + ': ' + r.cmds + ' COMMANDS, ONE UNDO STEP'); return links([['PLAY', 'play'], ['UNDO', 'undo'], ['SHOW', 'open show']]); }
  const o = await A.splOpen(q); if (!o.ok) return K.err('NO SCRIPT CALLED ' + q.toUpperCase() + '. open LISTS THEM');
  const lines = o.src.split('\n'), head = lines.filter((l, i) => i < 12).filter(l => /^#/.test(l)).slice(0, 4).map(l => l.replace(/^#\s?/, ''));
  K.out(o.path.toUpperCase() + ', ' + lines.length + ' LINES, IN SCRIPT ON DESIGN' + (/^(songs|studios|examples|lessons)\//.test(o.path) ? '. IT STARTS FROM AN EMPTY MACHINE (undo BRINGS YOURS BACK)' : '') + ':');
  head.forEach(l => K.out(l));
  const kd = o.path.includes('/') ? o.path.split('/')[0] : '', back = kd === 'genres' ? 'open genres' : 'open ' + isLow((S.find(x => x.kind === kd) || { name: 'libraries' }).name);
  links([['RUN', 'open run'], ['SHOW', 'open show'], ['THE LIST', back]]);
};
// ---- Tab, after these words: what each could take next (nothing run, nothing chosen: a list to complete from)
const lc = (/** @type {any} */ x) => String(x || '').toLowerCase();
K.COMPLETE.lesson = w => w.length ? [] : LESSONS.concat(WAYS.map(x => x[1].split(' ')[1]));
K.COMPLETE.open = w => { const S = A.SPL_SHIPPED; if (w.length) return [];
  return ['run', 'show', 'genres'].concat(S.map(k => isLow(k.name)), S.flatMap(k => k.files.map(f => (k.kind ? k.kind + '/' : '') + f)), S.flatMap(k => k.files)); };
K.COMPLETE.sound = w => {
  const tr = M.song.tracks[K.trackHere()]; if (!tr || tr.mode === 4) return [];
  let items = /** @type {{ name: string, cat?: string }[]} */ ([]); try { items = A.presetPicker({ for: tr.mode === 3 ? 'kit' : 'patch', t: K.trackHere() }).items; } catch (e) { items = []; }
  if (w[0] === 'use') { const typed = w.slice(1).join(' '), pre = typed ? typed + ' ' : ''; // (a name of words: what follows those typed)
    return items.map(i => lc(i.name)).filter(x => x.startsWith(pre)).map(x => x.slice(pre.length)); }
  return w.length ? [] : ['use'].concat([...new Set(items.map(i => lc(i.cat)).filter(Boolean))]);
};
K.COMPLETE.osc = w => {
  const ws = w.filter(x => !OPN.includes(x.toUpperCase())); if (ws.length > 1 || (ws.length === 1 && ws[0] !== 'wave')) return [];
  if (ws[0] === 'wave') {
    const tr = M.song.tracks[K.trackHere()]; if (!tr) return [];
    const k = w.length && OPN.includes(w[0].toUpperCase()) ? OPN.indexOf(w[0].toUpperCase()) : Math.max(0, Math.min(3, U.op | 0));
    const patch = /** @type {any} */ (tr.mode === 3 ? ((tr.kit || [])[U.pad | 0] || {}).patch || (tr.kit || [])[U.pad | 0] : tr.patch), op = patch && patch.ops ? patch.ops[k] : null;
    if (!op) return [];
    return /** @type {string[]} */ (op.type === 'OSC' ? D.WAVES : ((M.WAVE_NAMES || {})[op.type] || [])).filter(Boolean).map(lc);
  }
  return D.OPTYPES.map(lc).concat(w.length ? [] : OPN.map(lc), 'wave');
};
A.lesson = () => L ? { name: L.name, title: L.title, at: L.at, steps: L.steps.length, step: L.at >= 0 ? L.steps[L.at].title : '' } : null;
})();
