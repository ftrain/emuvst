// STELLATE 88: LO-RES FILES (spec 13.6, 13.7; HI-RES's FILES and the song menu). SONG: save, save as, rename, export
// the floppy, import one. DISKS: the empty song, the songs you saved and the demos, a tap opens one; throw one away. PRESETS: every preset by kind and category, a tap looks, LOAD puts it
// in. INIT: any part of the song back to plain.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, L = window.S88L, LO = /** @type {S88LoRes} */ (V.lo);
const clamp = Host.clamp;
const F = () => V.files;
/** @type {LoBtnCell} */
const B = (cmd, args, label, icon, o) => ({ btn: Object.assign({ cmd, args, label, icon: icon || null }, o || {}) });
const VIEWS_OF_TAB = ['disks', 'disks', 'presets', 'init'];

/** @param {Rect} r @param {LoPage} p */
function song(r, p) {
  const b = LO.header(r, p), s = M.song;
  LO.form('lo.fl.s', b, [
    { text: s.name + ' · ' + s.tracks.length + ' TRACKS · ' + s.scenes.length + ' SCENES · ' + s.bpm + ' BPM', col: 'g4' },
    { row: [B('file.save', {}, 'SAVE', 'save', { primary: true }), B('file.saveAs', {}, 'SAVE AS', 'save'), B('file.rename', {}, 'RENAME', 'rename')] },
    { row: [B('file.export', {}, 'EXPORT', 'export'), B('file.import', {}, 'IMPORT', 'import')] },
    { row: [B('file.new', {}, 'NEW SONG', 'newdoc'), B('file.open', {}, 'OPEN', 'open')] },
  ]);
}

/** @param {Rect} r @param {LoPage} p */
function disks(r, p) {
  const b = LO.header(r, p), x = b.x + 2, w = b.w - 4, Fl = U.files;
  if (!Fl.songs && !Fl.loading) F().refresh();
  const cs = K.cols(x, w, ['1fr', '1fr'], 2);
  LO.btn('lo.fl.look', cs[0][0], b.y, cs[0][1], 26, { cmd: 'files.tab', args: { v: 1 }, label: 'LOOK AGAIN', icon: 'open', on: false, tip: 'Refresh the disk box' });
  LO.btn('lo.fl.del', cs[1][0], b.y, cs[1][1], 26, { cmd: 'lo.sheet', args: { kind: 'diskDelete' }, label: 'THROW AWAY', icon: 'trash', tip: 'Delete a saved song' });
  // (the empty song first, as HI-RES's disk box: then yours, then the demos)
  const items = F().diskItems();
  LO.list('lo.fl.d', { x: b.x, y: b.y + 28, w: b.w, h: b.h - 28 }, items.map(d => d.kind === 'new' ? { label: d.name, hint: d.sub, icon: 'newdoc', cmd: 'song.init', args: {} }
    : { label: d.name, hint: d.sub, icon: d.kind === 'demo' ? 'star' : 'save', cmd: 'disk.open', args: { kind: d.kind, name: d.name, file: d.file } }));
}
LO.SHEETS.diskDelete = () => ({ title: 'DELETE A SONG', items: (U.files.songs || []).map(s => ({ label: s.name, icon: 'trash', cmd: 'disk.delete', args: { name: s.name } })) });

/** @param {Rect} r @param {LoPage} p */
function presets(r, p) {
  const b = LO.header(r, p), x = b.x + 2, w = b.w - 4, kind = U.files.kind, KINDS = F().KINDS, shown = F().shownPresets(), sel = shown[U.files.sel];
  const cs = K.cols(x, w, ['1fr', '1fr', '1fr', 30], 2), kn = (KINDS.find(k => k[0] === kind) || KINDS[0])[1];
  LO.btn('lo.fl.kind', cs[0][0], b.y, cs[0][1], 26, { cmd: 'lo.sheet', args: { kind: 'presetKinds' }, label: G.fit(String(kn), cs[0][1] - 30, 'small'), icon: 'caret', tip: 'Preset kind' });
  LO.btn('lo.fl.cat', cs[1][0], b.y, cs[1][1], 26, { cmd: 'lo.sheet', args: { kind: 'presetCats' }, label: G.fit(String(U.files.cat), cs[1][1] - 30, 'small'), icon: 'folder', tip: 'Which category' });
  LO.btn('lo.fl.load', cs[2][0], b.y, cs[2][1], 26, { cmd: 'preset.load', args: sel ? F().loadArgs(kind, sel) : { name: '' }, label: 'LOAD', icon: 'import', face: sel ? 'select' : null, inkOff: sel ? 'white' : 'ink', disabled: !sel || !C.when('preset.load', F().loadArgs(kind, sel)), tip: sel ? 'Load ' + sel.name + ' into the track' : 'Tap a preset first' });
  LO.btn('lo.fl.pdel', cs[3][0], b.y, cs[3][1], 26, { cmd: 'preset.delete', args: { kind, name: sel && sel.src === 'USER' ? sel.name : '' }, label: '', tip: 'Delete this preset' });
  // the search, and a pattern heard before it is loaded (a groove, THE LIBRARY's)
  const hear = kind === 'library' || kind === 'grooves', lib = kind === 'library', cq = K.cols(x, w, /** @type {(string | number)[]} */ (['1fr']).concat(lib ? [80] : [], hear ? [90] : []), 2), ch = cq[cq.length - 1];
  K.textField('lo.fl.q', cq[0][0], b.y + 28, cq[0][1], 26, { cmd: 'presets.search', get: () => U.files.q || '', set: v => C.exec('presets.search', { value: v }), allowEmpty: true, max: 24, font: 'small', elide: true, placeholder: 'find…', tip: C.tipOf('presets.search') });
  if (lib) LO.btn('lo.fl.feel', cq[1][0], b.y + 28, cq[1][1], 26, { cmd: 'lo.sheet', args: { kind: 'presetFeels' }, label: G.fit(String(U.files.feel || 'ALL'), cq[1][1] - 30, 'small'), icon: 'caret', tip: 'By feel or tempo' });
  if (hear) LO.btn('lo.fl.hear', ch[0], b.y + 28, ch[1], 26, { cmd: 'preset.hear', args: { for: kind, name: sel ? sel.name : '' }, label: 'HEAR', icon: 'speaker', disabled: !sel || !C.when('preset.hear', { for: kind, name: sel.name }), tip: 'Hear the pattern once, before you load it' });
  if (!shown.length) { K.label('lo.fl.nop', x + 4, b.y + 72, w - 8, 'NONE HERE', 'g5', 'small'); return; }
  LO.list('lo.fl.p', { x: b.x, y: b.y + 56, w: b.w, h: b.h - 56 }, shown.map((q, i) => ({ label: q.name, hint: q.src === 'USER' ? 'YOURS' : F().catOf(q), on: i === U.files.sel, cmd: 'presets.pick', args: { i }, leads: q.src === 'USER' ? ['preset.delete'] : null })).sort((a, c) => +(c.hint === 'YOURS') - +(a.hint === 'YOURS'))); // (yours first)
}
LO.SHEETS.presetKinds = () => ({ title: 'PRESETS', items: V.files.KINDS.map(([k, n], v) => ({ label: n, cmd: 'presets.kind', args: { v }, on: U.files.kind === k })) });
LO.SHEETS.presetFeels = () => { const fs = ['ALL'].concat(L.band().LIB_FEELS || []); return { title: 'FEEL', items: fs.map((f, value) => ({ label: f, cmd: 'presets.feel', args: { value }, on: (U.files.feel || 'ALL') === f })) }; };
LO.SHEETS.presetCats = () => { const all = V.files.allOf(U.files.kind), cats = ['ALL'].concat([...new Set(all.map(V.files.catOf))]); return { title: 'CATEGORY', items: cats.map(cat => ({ label: cat, icon: 'folder', cmd: 'presets.cat', args: { cat }, on: U.files.cat === cat })) }; };

/** @param {Rect} r @param {LoPage} p */
function inits(r, p) {
  const b = LO.header(r, p), list = F().INITS(), rows = /** @type {LoRow[]} */ ([]);
  for (let i = 0; i < list.length; i += 3) rows.push({ row: [0, 1, 2].map(k => list[i + k] ? B('init.part', { i: i + k }, list[i + k][0], list[i + k][1]) : { draw() {} }) });
  LO.form('lo.fl.i', b, rows);
}

LO.add({ key: 'files', name: 'FILES', icon: 'pFiles', tab: 'more', hi: 'files', tip: 'Save, open, presets, init',
  views: [{ key: 'song', name: 'SONG', covers: ['file.save', 'file.saveAs', 'file.rename', 'file.export', 'file.import', 'file.new', 'file.open'] },
    { key: 'disks', name: 'DISKS', covers: ['files.tab', 'song.init', 'disk.open', 'disk.delete'] },
    { key: 'presets', name: 'PRESETS', covers: ['presets.kind', 'presets.cat', 'presets.search', 'presets.feel', 'presets.pick', 'preset.load', 'preset.hear', 'preset.delete'] },
    { key: 'init', name: 'INIT', covers: ['init.part'] }],
  draw(r, p) {
    // (NEW SONG and OPEN go to a tab of HI-RES FILES: the view follows)
    // (the tab last seen is the store's, U.lo.filesTab: a store set back forgets it too)
    const last = U.lo.filesTab == null ? -1 : U.lo.filesTab;
    if (U.files.tab !== last) { if (last >= 0) U.lo.view.files = VIEWS_OF_TAB[clamp(U.files.tab | 0, 0, 3)]; U.lo.filesTab = U.files.tab; }
    const v = LO.viewOf('files');
    if (v === 'disks' || v === 'new') disks(r, p); else if (v === 'presets') presets(r, p); else if (v === 'init') inits(r, p); else song(r, p);
  } });
})();
