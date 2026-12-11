// STELLATE 88: LO-RES HELP (roadmap 11; HI-RES's v-help.js). The manual, a chapter at a time: CHAPTERS lists them,
// SHOW ME goes to the page a chapter is about. A long press on any control offers HELP, which opens the manual at that
// control's command (as F1 does over one in HI-RES). The tutorials are HI-RES's: their steps are its controls.
(function () {
'use strict';
const G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = /** @type {S88LoRes} */ (V.lo);
const H = /** @type {HelpApi} */ (window.S88App.help);
const KEYS = () => H.CHAPTERS.concat(H.EXTRA);
const titleOf = (/** @type {string} */ k) => H.titleOf(k);
const labelOf = (/** @type {string} */ id) => { try { return C.labelOf(id, {}) || id; } catch (e) { return id; } };
const tipOf = (/** @type {string} */ id) => { try { return C.tipOf(id, {}) || ''; } catch (e) { return ''; } };
// an icon at a size LO-RES draws it (its two-dot drawing there), else none
const sizeOf = (/** @type {string} */ n) => { const s = G.iconSizes(n); return s.includes(12) && s.includes(24) ? 12 : s.includes(16) && s.includes(32) ? 16 : 0; };
LO.SHEETS.helpChapters = () => ({ title: 'CHAPTERS', items: KEYS().map(k => ({ label: titleOf(k), cmd: 'help.chapter', args: { ch: k }, on: U.help.ch === k })) });
/** @param {string} ch @param {number} w @returns {{ rows: any[], at: number }} the rows, and the one of the command lit */
function rows(ch, w) {
  /** @type {any[]} */
  const R = []; let at = -1;
  const para = (/** @type {string} */ s, /** @type {string | undefined} */ col = undefined) => G.wrap(s, w, 'small').forEach(l => R.push({ text: l, col }));
  if (ch === 'icons') {
    para('Every picture on the machine is a thing you would find in a 1988 studio: what it shows tells you what it does.');
    for (const f of H.icons) { R.push({ head: f.title.toUpperCase() }); for (const i of f.icons) { const s = sizeOf(i.name), ls = G.wrap(i.is, w - 22, 'small');
      R.push({ h: Math.max(s + 2, ls.length * 12 + 2), draw: (/** @type {number} */ x, /** @type {number} */ y) => { if (s) G.icon(i.name, x + 2, y + 1, 'ink', 'amber', s); ls.forEach((l, j) => K.elide('lo.hp.i.' + i.name + '.' + j, x + 22, y + 7 + j * 12, w - 22, l, 'ink', 'small')); } }); } }
  } else if (ch === 'blocks') {
    para('Every kind of block a design is made of: what it does, its sockets and its settings (lowest to highest, where it starts).');
    for (const f of H.blocks()) { R.push({ head: f.title }); para(f.about, 'g5');
      for (const b of f.nodes) { R.push({ head: b.type + ' (' + b.group + ')' }); para(b.about);
        if (b.ins) para('IN: ' + b.ins, 'g5'); if (b.outs) para('OUT: ' + b.outs, 'g5'); if (b.params) para('SETTINGS: ' + b.params, 'g5');
        if (f.key === 'sound' && C.when('help.hear', { type: b.type })) R.push({ btn: { cmd: 'help.hear', args: { type: b.type }, label: 'HEAR ' + b.type } }); } }
  } else if (ch === 'tutorials') {
    para('Each tutorial makes a whole first song, a step at a time. They run in HI-RES: their steps are its controls.');
    R.push({ btn: { cmd: 'view.lores', args: { on: 0 }, label: 'HI-RES' } });
    for (const t of H.tuts) { R.push({ head: t.title + ' (' + t.steps.length + ' STEPS)' }); para(t.about, 'g5'); }
  } else {
    const c = H.ch[ch];
    if (!c) { para('(This chapter is still loading.)', 'g5'); return { rows: R, at }; }
    para(c.lead); for (const p of c.about || []) para(p);
    for (const a of c.areas || []) {
      R.push({ head: a.name + (a.where ? ' (' + a.where.toUpperCase() + ')' : '') }); para(a.text);
      for (const id of a.cmds || []) { if (id === U.help.cmd) at = R.length; const lit = id === U.help.cmd;
        R.push({ text: labelOf(id), col: lit ? 'select' : 'ink' }); const tp = tipOf(id); if (tp) G.wrap(tp, w - 16, 'small').forEach(l => R.push({ text: '  ' + l, col: lit ? 'select' : 'g5' })); }
    }
    for (const h of c.howto || []) { R.push({ head: 'HOW TO ' + h.title.toUpperCase() }); h.steps.forEach((s, i) => para((i + 1) + '. ' + s)); }
  }
  return { rows: R, at };
}
let litFor = '';
LO.add({ key: 'help', name: 'HELP', icon: 'mHELP', tab: 'more', hi: 'help', tip: 'The manual: what every page, control and icon is for',
  views: [{ key: 'read', name: 'HELP', covers: ['help.chapter', 'help.show', 'help.back', 'help.open', 'help.hear'] }],
  draw(r, p) {
    H.load();
    const b = LO.header(r, p, { title: 'HELP' }), ch = U.help.ch || 'machine', f = K.flow(b.x, b.y, 2), show = C.when('help.show', { ch });
    LO.btn('lo.hp.ch', f.take(b.w - (show ? 148 : 64)), b.y, b.w - (show ? 148 : 64), 26, { cmd: 'lo.sheet', args: { kind: 'helpChapters' }, label: titleOf(ch), icon: 'caret', col: 'select', tip: 'The chapters' });
    if (show) LO.btn('lo.hp.show', f.take(82), b.y, 82, 26, { cmd: 'help.show', args: { ch }, label: 'SHOW ME', icon: null });
    LO.btn('lo.hp.back', f.take(60), b.y, 60, 26, { cmd: 'help.back', label: 'BACK', icon: null });
    const box = { x: b.x, y: b.y + 28, w: b.w, h: b.h - 28 }, { rows: R, at } = rows(ch, LO.textW(box)), id = 'lo.hp.' + ch;
    // (opened at a command: scrolled to it, once)
    const key = ch + ':' + U.help.cmd; if (at >= 0 && litFor !== key) { litFor = key; let y = 0; for (let i = 0; i < at; ++i) y += (R[i].head ? 14 : R[i].text != null ? 12 : R[i].h || LO.ROW) + LO.GAP; U.lo.scr[id] = { y: Math.max(0, y - 20), v: 0, t: 0 }; }
    LO.form(id, box, R, { pair: false, snap: 0 });
  } });
})();
