// STELLATE 88 core: SPL's commands (docs/STELLATE88.md 53, roadmap 5): the script being written (U.spl.src), RUN (one
// undo step, whatever it ran), the output and the line that failed, and a command inserted by its id. The language
// is ui/os/core/spl.js (S88Spl); its editor is DESIGN's SCRIPT tool (os/hires/pages/v-design.js).
(function () {
'use strict';
const Host = window.S88Host;
const C = window.S88C, Doc = window.S88Doc, M = window.S88;
const A = window.S88App;
const U = window.S88State.U;
const P = window.S88Spl;

/** an example to start from: what a script looks like */
const EXAMPLE = 'spl 1  # a song written as a program\nsong.bpm value=124\nlet bars = 4\nrepeat 2 as i\n  say "PASS " + (i + 1) + ": " + len(song.tracks) + " TRACKS"\nend\n';

// a choice by its name: VALUE="MIN" for a command that takes the choice's place in its list (chord.q, fx.type ...),
// as its control would give it (C.act: the place, or the item's own value); a name it has not got, left for the check
/** @param {string} id @param {Record<string, any>} a */
const named = (id, a) => {
  if (typeof a.value !== 'string') return a;
  const c = /** @type {any} */ (C.get(id)); if (!c || (c.value && (c.value.unshow || !c.value.choices))) return a;
  let opts = null; try { opts = c.value && c.value.choices ? c.value.choices(C.ctx(), a) : c.opts ? c.opts(C.ctx(), a) : null; } catch (e) { opts = null; }
  if (!Array.isArray(opts)) return a;
  const want = a.value.trim().toUpperCase(), nm = (/** @type {any} */ o) => String(o && typeof o === 'object' ? (o.label != null ? o.label : o.name) : o).toUpperCase();
  const i = opts.findIndex(o => nm(o) === want); if (i < 0) return a;
  const o = opts[i]; return Object.assign({}, a, { value: !c.value && o && typeof o === 'object' && 'value' in o ? o.value : i });
};
// the host the language is given: the commands as the page runs them (confirmed: the script is the answer), the song
/** @type {Parameters<S88SplApi['run']>[1]} */
const host = {
  song: () => M.song,
  has: id => !!C.get(id) && !/^(spl\.|menu\.|help\.|console\.)/.test(id), // (not SPL's own, a menu's or the manual's)
  check: (id, args) => C.checkArgs(id, named(id, args)),
  exec: (id, args) => C.exec(id, named(id, args), { confirmed: true }),
  whyNot: (id, args) => C.whyNot(id, args),
  // where the machine is: what a script may ask of the screen (the chosen track, its pattern, the page, the operator)
  here: () => { const tr = M.song.tracks[U.track] || { cur: 0 }; return { track: U.track, pattern: tr.cur || 0, page: U.page, op: U.op, lores: !!(U.lo && U.lo.on), tab: U.lo ? U.lo.tab : '' }; },
  lib: name => /** @type {Promise<string | null>} */ (window.S88L.fetchText('spl/' + name + '.spl')), // (SPL's libraries: ui/spl/NAME.spl)
};
A.splHost = host; // (the headless scripts' spl lines: src/machine/main.cpp)
// a run: what it ran, as one undo step labelled RUN
/** @param {string} src */
A.splRun = async src => {
  const h0 = Doc.history.length; Doc.seal(); Doc.begin();
  let r; try { r = await P.run(src, host); } finally { Doc.end(); }
  Doc.collapse(h0, 'RUN');
  U.spl.out = r.out.slice(-200); U.spl.err = r.ok ? '' : r.error || ''; U.spl.line = r.ok ? 0 : r.line || 0; U.spl.ran = r.cmds;
  return r;
};

C.defs('global', [
  { id: 'spl.text', args: { value: 'str' }, label: 'THE SCRIPT', noIcon: 'typed', tip: 'The script, in SPL: commands by their ids, with LET, REPEAT, IF and SAY',
    gen: () => ({ value: EXAMPLE }), run: (c, a) => { U.spl.src = String(a.value).slice(0, 20000); U.spl.err = ''; U.spl.line = 0; } },
  { id: 'spl.run', args: {}, label: 'RUN', icon: 'play', when: () => !!U.spl.src.trim(), whyNot: () => 'Write a script first', tip: 'Run the script: what it does is one undo step',
    gen: () => ({}), run: () => A.splRun(U.spl.src).then(r => { Host.say(r.ok ? 'RAN ' + r.cmds + ' COMMANDS' : 'LINE ' + r.line + ': ' + r.error); }) },
  { id: 'spl.example', args: {}, label: 'AN EXAMPLE', icon: 'shText', tip: 'Start from an example script', gen: () => ({}),
    run: () => { U.spl.src = EXAMPLE; U.spl.err = ''; U.spl.line = 0; } },
  { id: 'spl.insert', args: { id: 'str' }, label: (c, a) => a.id ? String(a.id) : 'INSERT A COMMAND', icon: 'plus', when: (c, a) => host.has(String(a.id)),
    tip: (c, a) => 'Add a line running ' + a.id + ', its arguments to fill in', gen: () => ({ id: 'song.bpm' }),
    run: (c, a) => { const ar = /** @type {Record<string, string>} */ ((C.get(String(a.id)) || {}).args || {}), req = Object.keys(ar).filter(k => !String(ar[k]).endsWith('?') && ar[k] !== 'fn' && ar[k] !== 'fn?');
      const line = a.id + req.map(k => ' ' + k + '=' + (/int|num/.test(String(ar[k])) ? '0' : '""')).join('');
      U.spl.src = (U.spl.src && !U.spl.src.endsWith('\n') ? U.spl.src + '\n' : U.spl.src) + line + '\n'; } },
]);
})();
