// STELLATE 88 core: the song (spec 48). Its own values (tempo, swing, key, scale, name) and its history (undo and
// redo), as commands: no drawing. Every surface shows the same; HI-RES has them up top, LO-RES in its frame.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, A = window.S88App, C = window.S88C, Doc = window.S88Doc;

// ======================================================================= the history
// a step that replaced the whole song (COMPOSE's NEW SONG and MIX IN, an open): undone or redone while playing, the
// engine takes the song at the next bar, where it is (replaceSong), as MIX IN brought it in
const wholeSong = e => !!(e && e.ops && e.ops.some(o => Array.isArray(o.path) && !o.path.length));
A.undo = () => { if (wholeSong(Doc.history[Doc.history.length - 1]) && M.replaceSoon) M.replaceSoon(); const l = Doc.undo(); Host.say(l ? 'Undone: ' + l : 'Nothing to undo'); return l; };
A.redo = () => { if (wholeSong(Doc.future[Doc.future.length - 1]) && M.replaceSoon) M.replaceSoon(); const l = Doc.redo(); Host.say(l ? 'Redone: ' + l : 'Nothing to redo'); return l; };

// ======================================================================= the commands
C.defs('global', [
  // the song's own values, up top
  { id: 'song.bpm', args: {}, label: 'TEMPO', short: 'BPM', noIcon: 'a number', tip: 'Tempo in beats per minute', value: { path: () => ['bpm'], min: 40, max: 240, def: 120 }, gen: (c, r) => ({ value: 40 + Math.floor(r() * 200) }) },
  { id: 'song.swing', args: {}, label: 'SWING', short: 'SWING', noIcon: 'a number', tip: 'Swing. 50% is straight, 66% a triplet shuffle', value: { path: () => ['swing'], fmt: v => v + '%' }, gen: (c, r) => ({ value: 50 + Math.floor(r() * 26) }) },
  { id: 'song.key', args: {}, label: 'KEY', short: 'KEY', noIcon: 'a choice', tip: 'The song key', value: { path: () => ['key'], choices: () => M.NOTE_NAMES }, gen: (c, r) => ({ value: Math.floor(r() * 12) }) },
  { id: 'song.scale', args: {}, label: 'SCALE', noIcon: 'a choice', tip: 'The song scale', value: { path: () => ['scale'], choices: () => M.SCALE_NAMES, show: v => M.SCALE_NAMES.indexOf(v), unshow: i => M.SCALE_NAMES[i] }, gen: (c, r) => ({ value: M.SCALE_NAMES[Math.floor(r() * M.SCALE_NAMES.length)] }) },
  { id: 'song.name', args: {}, label: 'SONG NAME', noIcon: 'text', tip: 'Song name', value: { path: () => ['name'] }, gen: (c, r) => ({ value: 'SONG ' + Math.floor(r() * 99) }) },
  // undo
  { id: 'edit.undo', args: {}, whyNot: 'Nothing to undo', label: 'UNDO', icon: 'undo', keys: ['cmd+z'], requires: ['undo'], tip: () => 'Undo' + (Doc.canUndo() ? ' ' + Doc.history[Doc.history.length - 1].label : ''), gen: () => ({}), run: () => { A.undo(); } },
  { id: 'edit.redo', args: {}, whyNot: 'Nothing to redo', label: 'REDO', icon: 'redo', keys: ['cmd+shift+z'], requires: ['redo'], tip: () => 'Redo' + (Doc.canRedo() ? ' ' + Doc.future[Doc.future.length - 1].label : ''), gen: () => ({}), run: () => { A.redo(); } },
]);
})();
