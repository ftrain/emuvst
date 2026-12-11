// STELLATE 88 core: HELP, the machine's manual, and its tutorials (roadmap 11): the logic and commands, no drawing
// (os/hires/pages/v-help.js draws it). The manual is data: ui/manual/<chapter>.json, one a page of the machine and
// THE MACHINE for what is everywhere (each its lead, its paragraphs, its areas with the commands that live there, its
// how-tos), ui/manual/icons.json (every icon, what it is a picture of: tools/make_icons.mjs writes it) and
// ui/manual/tutorials.json (first songs, step by step: a step is done when its command runs). Every command a person
// can run is in one chapter's area (tests/ui/help.js), so the manual cannot fall behind the machine. F1 (or ?) over a
// control opens the manual at that control's command.
(function () {
'use strict';
const Host = window.S88Host;
const C = window.S88C, L = window.S88L;
const A = window.S88App;
const U = window.S88State.U;
/** the chapters in order: THE MACHINE, then the pages as their tabs run */
const CHAPTERS = ['machine', 'arrange', 'chords', 'notes', 'sound', 'table', 'driver', 'mod', 'sample', 'audio', 'memory', 'mix', 'vid', 'paint', 'band', 'files', 'design', 'genre'];
// a chapter about a part of a page (the others are a page's each): its page, the command that shows the part, its icon
/** @type {Record<string, { page: string, cmd: string, args: CommandArgs, icon: string, at: () => boolean }>} */
const PARTS = { genre: { page: 'design', cmd: 'design.tool', args: { value: 0 }, icon: 'pBand', at: () => U.design.tool === 0 },
  paint: { page: 'vid', cmd: 'vid.view', args: { value: 8 }, icon: 'pVid', at: () => !!U.vid && U.vid.view === 8 } }; // (PAINT: VID's view 8, 43.18)
// the icons drawn here rather than in tools/icons/src (the VID page's, os/app/video.js): the glossary's last family
/** @type {HelpIconFamily[]} */
const DRAWN = [{ family: 'video', title: 'Video', icons: [
  { name: 'pVid', is: 'a monitor showing colour bars: the VID page' },
  { name: 'full', is: 'four corners pointing out: the picture full screen' }] }];
/** @type {HelpApi} */
const H = A.help = { CHAPTERS, ch: {}, icons: [], tuts: [], ready: null, load: () => Promise.resolve(), find: () => null, tut: () => null, step: () => null,
  partIcon: key => PARTS[key] ? PARTS[key].icon : '',
  hovered: () => '' }; // (hovered: the command of the control under the pointer, the surface's to say: F1 looks it up)
H.load = () => H.ready || (H.ready = Promise.all([
  ...CHAPTERS.map(k => L.fetchJSON('manual/' + k + '.json').then(v => { if (v && typeof v === 'object') H.ch[k] = /** @type {HelpChapter} */ (v); })),
  L.fetchJSON('manual/icons.json').then(v => { H.icons = (Array.isArray(v) ? v : []).concat(DRAWN); }),
  L.fetchJSON('manual/tutorials.json').then(v => { H.tuts = Array.isArray(v) ? v : []; }),
]).then(() => undefined));
/** where a command is explained: its chapter and the area it lives in */
H.find = id => {
  for (const k of CHAPTERS) { const c = H.ch[k]; if (!c) continue; for (const a of c.areas || []) if ((a.cmds || []).includes(id)) return { ch: k, area: a.name }; }
  return null;
};
/** @param {string} key */
const chapterOfPage = key => Object.keys(PARTS).find(k => PARTS[k].page === key && PARTS[k].at()) || (CHAPTERS.includes(key) ? key : 'machine');
// ---- the tutorials: a step is done when its command runs (with the arguments it names, if it names any)
H.tut = () => H.tuts.find(t => t.key === U.help.tut) || null;
H.step = () => { const t = H.tut(); return t && U.help.step < t.steps.length ? t.steps[U.help.step] : null; };
/** @param {HelpStep} s @param {string} id @param {CommandArgs} args */
const meets = (s, id, args) => (s.cmds || [s.cmd]).includes(id) && Object.entries(s.args || {}).every(([k, v]) => args[k] === v);
C.watchers.push((id, args) => {
  const s = H.step(); if (!s || !meets(s, id, args)) return;
  const t = /** @type {HelpTutorial} */ (H.tut()); U.help.step++;
  if (U.help.step >= t.steps.length) Host.say(t.title + ': done. Your first song is made.');
});
C.defs('global', [
  { id: 'help.open', args: { cmd: 'str?', ch: 'str?' }, label: 'HELP', icon: 'mHELP', keys: ['f1', '?'],
    tip: 'The manual: what every page, control and icon is for',
    gen: (c, r) => r() < 0.5 ? {} : { ch: CHAPTERS[Math.floor(r() * CHAPTERS.length)] },
    run: (c, a) => {
      const id = a.cmd !== undefined ? String(a.cmd) : H.hovered(), at = id ? H.find(id) : null;
      if (U.page !== 'help') U.help.from = U.page;
      U.help.ch = a.ch && (CHAPTERS.includes(String(a.ch)) || a.ch === 'icons' || a.ch === 'tutorials') ? String(a.ch) : at ? at.ch : chapterOfPage(U.page);
      U.help.cmd = at ? id : '';
      H.load(); Host.go('help');
    } },
  { id: 'tutorial.stop', args: {}, label: 'STOP THE TUTORIAL', icon: 'del', tip: 'Put the tutorial away (your song stays as it is)',
    when: () => !!U.help.tut, gen: () => ({}), run: () => { U.help.tut = ''; U.help.step = 0; } },
  { id: 'tutorial.skip', args: {}, label: 'SKIP THIS STEP', icon: 'right', tip: 'Go on to the next step without doing this one',
    when: () => !!H.step(), gen: () => ({}), run: () => { U.help.step++; } },
]);
C.defs('help', [
  { id: 'help.chapter', args: { ch: 'str' }, label: (c, a) => a.ch ? (a.ch === 'icons' ? 'THE ICONS' : a.ch === 'tutorials' ? 'TUTORIALS' : (H.ch[String(a.ch)] || { title: String(a.ch).toUpperCase() }).title) : 'A CHAPTER',
    noIcon: 'a chapter: its title', tip: 'Read this chapter',
    gen: (c, r) => ({ ch: CHAPTERS.concat(['icons', 'tutorials'])[Math.floor(r() * (CHAPTERS.length + 2))] }),
    run: (c, a) => { U.help.ch = String(a.ch); U.help.cmd = ''; } },
  { id: 'help.back', args: {}, label: 'BACK', icon: 'left', keys: ['esc'], tip: 'Back to the page you were on',
    gen: () => ({}), run: () => Host.go(U.help.from && U.help.from !== 'help' ? U.help.from : 'notes') },
  { id: 'help.show', args: { ch: 'str' }, label: 'SHOW ME', icon: 'right', tip: 'Go to the page this chapter is about',
    when: (c, a) => CHAPTERS.includes(String(a.ch)) && a.ch !== 'machine',
    gen: (c, r) => ({ ch: CHAPTERS[1 + Math.floor(r() * (CHAPTERS.length - 1))] }), run: (c, a) => { const p = PARTS[String(a.ch)]; Host.go(p ? p.page : String(a.ch)); if (p) C.exec(p.cmd, Object.assign({}, p.args)); } },
  { id: 'tutorial.start', args: { key: 'str' }, label: (c, a) => ((H.tuts.find(t => t.key === a.key) || { title: '' }).title || 'A TUTORIAL'),
    icon: 'play', tip: 'Start this tutorial: it shows each step along the bottom',
    when: (c, a) => H.tuts.some(t => t.key === a.key),
    gen: (c, r) => H.tuts.length ? { key: H.tuts[Math.floor(r() * H.tuts.length)].key } : null,
    run: (c, a) => { U.help.tut = String(a.key); U.help.step = 0; const t = H.tut(); if (t && t.page) Host.go(t.page); } },
]);
H.load();
})();
