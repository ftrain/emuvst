// STELLATE 88 page: FILES. The disk box (the EMPTY SONG disk first, then the songs you saved, then the demos: each a
// 3.5" floppy PNG with the song inside, its plastic and its label's band by the song), presets of every kind, and INIT
// for every part of the song. Saving, exporting and importing are the title bar's; a song from a genre is COMPOSE's.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, P = window.S88PNG, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, Doc = window.S88Doc;
const clamp = Host.clamp;
V.add({ key: 'files', name: 'FILES', icon: 'pFiles', tip: 'Songs, presets and init', draw });
// the tabs, by U.files.tab (0, the old NEW SONG tab, is the disk box too: its first disk is the empty song)
const TABS = [null, { label: 'DISK BOX', icon: 'open', tip: 'Start a song, open one you saved or a demo' }, { label: 'PRESETS', icon: 'star', tip: 'Browse and load presets' }, { label: 'INIT', icon: 'init', tip: 'Init any part of the song' }];
const tabOf = () => U.files.tab === 2 || U.files.tab === 3 ? U.files.tab : 1;
// the kinds of preset: [key, name, icon]
const KINDS = [['patches', 'SOUNDS', 'pSound'], ['kits', 'KITS', 'mDRUMS'], ['fx', 'EFFECTS', 'pMix'], ['inserts', 'INSERTS', 'link'], ['mangles', 'MANGLES', 'pMangle'], ['grooves', 'GROOVES', 'pPattern']];
const FOR = { patches: null, kits: 'kit', fx: 'fx', inserts: 'insert', mangles: 'mangles', grooves: 'grooves' };
const images = new Map(); // a cache of the floppies' pictures (not state: it is the PNGs, decoded)
const rnd = (r, n) => Math.floor(r() * n);
function refresh() { const F = U.files; if (F.loading) return; F.loading = true; L.api('listSongs').then(l => { F.songs = Array.isArray(l) ? l.map(x => ({ name: x.name, modified: x.modified, png: x.png })) : []; F.loading = false; V.filesDirty = false; }, () => { F.songs = []; F.loading = false; }); }
function imageOf(b64) {
  if (!b64 || typeof Image === 'undefined') return null;
  if (!images.has(b64)) { const im = new Image(); im.src = 'data:image/png;base64,' + b64; images.set(b64, im); }
  const im = images.get(b64); return im.complete && im.naturalWidth ? im : null;
}
// a demo's facts for its disk (its genre, read from the song once; the index has its tempo)
const demoFacts = new Map();
function factsOf(it) {
  if (it.kind !== 'demo') return { bpm: 120 };
  if (!demoFacts.has(it.file)) { demoFacts.set(it.file, { bpm: it.bpm }); L.fetchJSON('songs/' + it.file).then(j => { if (j) { const g = j.band && ((j.band.moreLike && j.band.moreLike.to) || j.band.genre) || ''; demoFacts.set(it.file, { bpm: j.bpm || it.bpm, genre: g, family: g ? P.familyOf(g, M) : '' }); } }, () => {}); }
  return demoFacts.get(it.file);
}
// every preset of a kind, the factory's and yours
const allOf = kind => (L.loadPresets(kind) || []).map(p => Object.assign({ src: 'ROM' }, p)).concat((L.user[kind] || []).map(u => { try { return Object.assign({ src: 'USER', cat: 'USER' }, typeof u.json === 'string' ? JSON.parse(u.json) : u.json, { name: u.name }); } catch (e) { return null; } }).filter(Boolean));
const catOf = p => p.cat || (p.mode != null ? D.MODE_NAME(p.mode) : p.modes ? p.modes.map(D.MODE_NAME).join('/') : 'OTHER');
const shownPresets = () => { const all = allOf(U.files.kind); return all.filter(p => U.files.cat === 'ALL' || catOf(p) === U.files.cat); };
// the disks, in their order: the empty song, yours (as the disk box lists them), the demos (the INIT template is the
// empty song's disk already)
const diskItems = () => [{ kind: 'new', name: 'EMPTY SONG', sub: 'NEW' }]
  .concat((U.files.songs || []).map(s => ({ kind: 'saved', name: s.name, png: s.png, sub: s.modified ? new Date(s.modified).toISOString().slice(0, 10) : 'SAVED' })))
  .concat(L.loadSongIndex().filter(t => t.kind !== 'template').map(t => ({ kind: 'demo', name: t.name, file: t.file, bpm: t.bpm, sub: 'DEMO' })));
const INITS = () => {
  const s = M.song, t = U.track, tr = V.tr(), T = ['tracks', t];
  return [
    ['SONG', 'newdoc', 'Everything: an empty song', () => { V.setSong(V.INIT.song()); }],
    ['TRACK', 'mPOLY', 'This track: an INIT sound, one empty pattern, no mangles', () => { const n = V.INIT.track(t); n.name = tr.name; n.midiCh = tr.midiCh; return (s.sections || []).map((x, k) => Array.isArray(x.pc) && x.pc[t] > 0 ? O.set(['sections', k, 'pc', t], -1) : null).filter(Boolean) // (its programs go: no section changes to one)
      .concat(s.scenes.map((sc, k) => sc.pats && sc.pats[t] > 0 ? O.set(['scenes', k, 'pats', t], 0) : null).filter(Boolean), [O.set(T, n)]); }],
    ['PATTERN', 'pPattern', 'This pattern: no notes, the lane cleared', () => window.S88Edits.clearPattern(s, t, tr.cur)],
    ['ALL PATTERNS', 'pPattern', 'Every pattern of this track: one empty pattern', () => s.scenes.map((sc, k) => sc.pats && sc.pats[t] > 0 ? O.set(['scenes', k, 'pats', t], 0) : null).filter(Boolean).concat([O.set(T.concat('cur'), 0), O.set(T.concat('patterns'), [V.INIT.pattern('A', 16)])])],
    ['SOUND', 'pSound', 'This track\'s sound (or the selected pad)', () => tr.mode === 3 ? [O.set(T.concat('kit', U.pad), Object.assign(D.initPatch(), { name: 'PAD ' + (U.pad + 1), note: 36 + U.pad }))] : [O.set(T.concat('patch'), D.initPatch())]],
    ['KIT', 'mDRUMS', 'Eight plain pads', () => [O.set(T.concat('kit'), V.INIT.kit())]],
    ['OPERATOR', 'oOSC', 'One operator of the sound', () => { const pt = V.patch(); const path = tr.mode === 3 ? T.concat('kit', U.pad) : T.concat('patch'); return pt && pt.ops[U.op] ? [O.set(path.concat('ops', U.op), D.initOp())] : []; }],
    ['EFFECTS', 'pMix', 'All three send effects off', () => [O.set(['fx'], [V.INIT.fx(), V.INIT.fx(), V.INIT.fx()])]],
    ['INSERT', 'link', 'This track\'s inserts off', () => V.insertOps(t, () => [])],
    ['MANGLES', 'pMangle', 'No mangles on this track', () => [O.set(T.concat('mangles'), [])]],
    ['ARRANGEMENT', 'pSong', 'The song one section: the first scene, eight bars', () => [O.set(['sections'], [{ scene: s.scenes[0].id, bars: 8 }])]],
    ['SCENES', 'scene', 'One scene (what the tracks play now), the song one section of it', () => [O.set(['sections'], [{ scene: 's1', bars: 8 }]), O.set(['curScene'], 0), O.set(['scenes'], [{ id: 's1', name: 'LOOP', color: 't0', pats: s.tracks.map(t => t.cur) }])]],
    ['MIX', 'pMix', 'Every level 80, centred, no sends', () => s.tracks.flatMap((q, i) => [O.set(['tracks', i, 'level'], 80), O.set(['tracks', i, 'pan'], 0), O.set(['tracks', i, 'sends'], [0, 0, 0])])],
    ['TABLES', 'pTable', 'No drawn wavetables', () => [O.set(['tables'], [])]],
  ];
};
const replace = (label, make) => ({ title: 'NEW SONG', text: c => 'Replace ' + c.s.name + ' with ' + label + '? Save first if you want to keep it.', ok: 'REPLACE' });

C.defs('files', [
  { id: 'files.tab', args: { v: 'int' }, label: 'FILES TAB', noIcon: 'its own icon', short: (c, a) => TABS[a.v].label, icon: (c, a) => TABS[a.v].icon, on: (c, a) => tabOf() === a.v, when: (c, a) => !!TABS[a.v], tip: (c, a) => TABS[a.v].tip, gen: (c, r) => ({ v: 1 + rnd(r, 3) }), run: (c, a) => { U.files.tab = a.v; if (a.v === 1) refresh(); } },
  { id: 'song.init', args: {}, label: 'EMPTY SONG', short: 'EMPTY SONG', icon: 'newdoc', tip: 'Start an empty song at 120 BPM', confirm: replace('an empty song'), gen: () => ({}), run: () => { V.setSong(V.INIT.song()); Host.say('New song: ' + M.song.name); } },
  { id: 'disk.open', args: { file: 'str?', kind: 'str', name: 'str' }, label: 'OPEN A DISK', icon: 'open', tip: (c, a) => 'Open ' + a.name, when: (c, a) => !!a.name,
    confirm: { title: (c, a) => 'OPEN ' + a.name, text: (c, a) => 'Replace ' + c.s.name + ' with ' + a.name + '? Save first if you want to keep it.', ok: 'OPEN' },
    gen: (c, r) => { const it = diskItems().filter(d => d.kind !== 'new'); const x = it[rnd(r, it.length)]; return x ? { kind: x.kind, name: x.name, file: x.file } : null; },
    run: async (c, a) => {
      if (a.kind === 'demo') { const j = await L.fetchJSON('songs/' + a.file); if (!j) return Host.say("Couldn't load " + a.name); V.setSong(j); }
      else { const b = await L.api('loadSong', a.name); if (!b) return Host.say("Couldn't read " + a.name); const s = await L.songFromPNG(P.fromB64(b)); if (!s) return Host.say(a.name + ' has no song in it'); Doc.load(s, { undoable: true, label: 'OPEN' }); }
      Host.say('Opened ' + M.song.name);
    } },
  { id: 'disk.delete', args: { name: 'str' }, label: 'THROW A DISK AWAY', icon: 'trash', tip: 'Throw this disk away', when: (c, a) => !!a.name, confirm: { title: (c, a) => 'DELETE ' + a.name, text: (c, a) => 'Delete the saved song ' + a.name + '?', ok: 'DELETE' },
    gen: (c, r) => { const it = (U.files.songs || []); const x = it[rnd(r, it.length)]; return x ? { name: x.name } : null; }, run: (c, a) => L.api('deleteSong', a.name).then(refresh) },
  { id: 'presets.kind', args: { v: 'int' }, label: 'PRESET KIND', short: (c, a) => KINDS[a.v][1], on: (c, a) => U.files.kind === KINDS[a.v][0], icon: (c, a) => KINDS[a.v][2], tip: (c, a) => 'Presets: ' + KINDS[a.v][1].toLowerCase(), gen: (c, r) => ({ v: rnd(r, KINDS.length) }), run: (c, a) => { U.files.kind = KINDS[a.v][0]; U.files.cat = 'ALL'; U.files.sel = -1; } },
  { id: 'presets.cat', args: { cat: 'str' }, label: 'PRESET CATEGORY', icon: 'folder', tip: (c, a) => 'Show ' + a.cat, gen: (c, r) => { const cats = /** @type {any[]} */ (['ALL']).concat([...new Set(allOf(U.files.kind).map(catOf))]); return { cat: cats[rnd(r, cats.length)] }; }, run: (c, a) => { U.files.cat = a.cat; U.files.sel = -1; } },
  { id: 'presets.pick', args: { i: 'int' }, label: 'LOOK AT A PRESET', icon: 'star', tip: 'Select a preset', gen: (c, r) => { const n = shownPresets().length; return n ? { i: rnd(r, n) } : null; }, run: (c, a) => { U.files.sel = a.i; } },
  { id: 'preset.delete', args: { kind: 'str', name: 'str' }, label: 'DELETE A PRESET', icon: 'trash', tip: (c, a) => 'Delete your preset ' + a.name, when: (c, a) => !!a.name, needs: () => KINDS.some(([k]) => (L.user[k] || []).length) ? null : ['sound.keep', { value: 'MINE' }], confirm: { title: 'DELETE PRESET', text: (c, a) => 'Delete ' + a.name + '?', ok: 'DELETE' },
    gen: (c, r) => { const all = KINDS.flatMap(([k]) => (L.user[k] || []).map(u => ({ kind: k, name: u.name }))); return all.length ? all[rnd(r, all.length)] : null; }, run: (c, a) => L.api('deletePreset', a.kind, a.name).then(() => L.refreshUser(a.kind)) },
  { id: 'init.part', args: { i: 'int' }, label: (c, a) => 'INIT ' + ((INITS()[a.i] || [])[0] || ''), icon: (c, a) => (INITS()[a.i] || [])[1] || 'init', tip: (c, a) => (INITS()[a.i] || [])[2] || '', when: (c, a) => !!INITS()[a.i],
    confirm: { title: (c, a) => 'INIT ' + INITS()[a.i][0], text: (c, a) => INITS()[a.i][2] + '.', ok: 'INIT' }, gen: (c, r) => ({ i: rnd(r, 14) }),
    run: (c, a) => { const [label, , , act] = INITS()[a.i]; const ops = act(); Host.say('Init ' + label); return ops; } },
]);

function draw(r) {
  const c = V.header(r, 'FILES', 'pFiles'), tab = tabOf();
  K.tabs('fl.tab', r.x + 120, r.y + 4, 3 * 118 - 2, 18, [1, 2, 3].map(v => ({ id: 'fl.tab.' + v, cmd: 'files.tab', args: { v } })));
  if (tab === 1) { if (!U.files.songs || V.filesDirty) refresh(); diskBox(c); }
  else if (tab === 2) presets(c);
  else inits(c);
}

// ======================================================================= the disk box
// a floppy drawn (a saved one is its own PNG): its plastic and its label's band from the song's facts (P.diskLook, as
// the exported PNG), the name and a line under it on the label
function floppy(x, y, w, h, name, sub, look, img) {
  if (img) { G.image(img, x, y, w, h); return; }
  const body = 'dk' + look.shell, edge = 'dk' + look.shell + 'e', band = 't' + clamp(look.band - 8, 0, 7);
  G.fill(x, y, w, h, 'black'); G.fill(x + 1, y + 1, w - 2, h - 2, body); G.fill(x + 1, y + 1, w - 6, 1, edge); G.fill(x + 1, y + 1, 1, h - 2, edge);
  const sx = x + w * 0.27, sw = w * 0.57, sh = h * 0.34;
  G.dither(x + w * 0.11, y + 2, w * 0.73, sh + 1, 'black', body);
  G.fill(sx, y + 1, sw, sh, 'g10'); G.fill(sx, y + 1, sw, 1, 'white'); G.fill(sx + sw * 0.58, y + 5, sw * 0.22, sh - 10, 'black');
  G.fill(x + w * 0.12, y + h * 0.39, w * 0.76, h * 0.6, 'paper'); G.fill(x + w * 0.12, y + h * 0.39, w * 0.76, 3, band);
  K.elide('fl.fn:' + name, x + w * 0.12 + 4, y + h * 0.39 + 12, w * 0.76 - 8, name, 'ink', 'small');
  K.elide('fl.fs:' + name + sub, x + w * 0.12 + 4, y + h * 0.39 + 22, w * 0.76 - 8, sub, 'g5', 'small');
}
// the shelves: a group a run of rows (the empty song and yours, then the demos), its name on its first shelf
function shelves(items, cols) {
  const groups = [['YOUR SONGS', items.filter(d => d.kind !== 'demo')], ['DEMOS', items.filter(d => d.kind === 'demo')]], rows = [];
  groups.forEach(([name, list]) => { for (let i = 0; i < list.length; i += cols) rows.push({ name: i ? '' : name, items: list.slice(i, i + cols) }); });
  return rows;
}
function diskBox(c) {
  const items = diskItems();
  const bx = c.x + 6, by = c.y, bw = c.w - 12, bh = c.h - 6;
  G.fill(bx, by, bw, bh, 'g2'); G.frame(bx, by, bw, bh, 'black'); G.fill(bx + 1, by + 1, bw - 2, 1, 'g4');
  const fw = 104, fh = 108, gap = 10, lip = 30, rowH = fh - 22 + lip + 18, vis = Math.max(1, Math.floor((bh - 30) / rowH)), SB = K.SB();
  // more rows than show: the machine's scroll bar down the right of the box, and the floppies in the room it leaves
  const colsIn = ww => Math.max(1, Math.floor((ww - 24 + gap) / (fw + gap))), more = shelves(items, colsIn(bw)).length > vis, iw = more ? bw - SB - 6 : bw, cols = colsIn(iw);
  const all = shelves(items, cols), sc = K.scrolls['fl.disk'] = K.scrolls['fl.disk'] || { v: 0 };
  const rows = all.length;
  sc.v = clamp(sc.v, 0, Math.max(0, rows - vis));
  const scroll = d => { sc.v = clamp(sc.v - d, 0, Math.max(0, rows - vis)); };
  K.region(bx, by, iw, bh, { id: 'fl.boxbg', tip: 'The empty song, your songs and the demos', cmd: 'view.scroll', wheel: scroll });
  if (more) K.scrollbar('fl.disk.sb', bx + bw - SB - 4, by + 4, SB, bh - 8, { pos: sc.v, view: vis, total: rows, notch: 1, set: v => { sc.v = v; }, area: { x: bx, y: by, w: iw, h: bh } });
  const x0 = bx + 14; // (the disks from the box's left, a row at a time)
  let i = 0; for (let rI = 0; rI < sc.v; ++rI) i += all[rI].items.length;
  for (let rI = 0; rI < vis; ++rI) {
    const sh = all[sc.v + rI]; if (!sh) break;
    const ry = by + 26 + rI * rowH, row = sh.items, i0 = i;
    G.fill(bx + 8, ry - 4, iw - 16, fh - 18, 'g1');
    if (sh.name) K.label('fl.shelf' + rI, bx + 10, ry - 14, 200, sh.name, 'g9', 'small'); // (above the disks' lift on hover)
    row.forEach((it, k) => {
      const n = i0 + k, x = x0 + k * (fw + gap), hv = K.isHover('fl.disk' + n), y = ry + (hv ? -8 : 0);
      floppy(x, y, fw, fh, it.name, it.sub, P.diskLook(factsOf(it)), it.png ? imageOf(it.png) : null);
      if (it.kind === 'new') K.region(x, ry - 8, fw, fh - 22 + 8, { id: 'fl.disk' + n, cursor: 'finger', cmd: 'song.init', tip: C.tipOf('song.init'), click: () => C.exec('song.init'), wheel: scroll });
      else { const args = { kind: it.kind, name: it.name, file: it.file };
        K.region(x, ry - 8, fw, fh - 22 + 8, { id: 'fl.disk' + n, cursor: 'finger', cmd: 'disk.open', tip: C.tipOf('disk.open', args), click: () => C.exec('disk.open', args), wheel: scroll }); }
    });
    const ly = ry + fh - 22;
    G.fill(bx + 4, ly, iw - 8, lip, 'g3'); G.fill(bx + 4, ly, iw - 8, 1, 'g6'); G.fill(bx + 4, ly + lip - 1, iw - 8, 1, 'black');
    row.forEach((it, k) => {
      const n = i0 + k, x = x0 + k * (fw + gap), look = P.diskLook(factsOf(it));
      G.fill(x + 6, ly + 6, fw - 12, 18, 'paper'); G.fill(x + 6, ly + 6, 3, 18, 't' + clamp(look.band - 8, 0, 7));
      K.elide('fl.dn' + n, x + 12, ly + 15, fw - 20, it.name, 'ink', 'small');
      if (it.kind === 'saved' && K.isHover('fl.disk' + n)) K.button('fl.ddel' + n, x + fw - 22, ry - 4, 18, 16, { cmd: 'disk.delete', args: { name: it.name }, label: '', flat: true });
    });
    i += row.length;
  }
}
// ======================================================================= presets
function presets(c) {
  const kind = U.files.kind;
  KINDS.forEach((k, v) => { const w = (c.w - 12 - 5 * 2) / 6; K.button('fl.kind.' + v, c.x + 6 + v * (w + 2), c.y, w, 20, { cmd: 'presets.kind', args: { v } }); });
  const all = allOf(kind), cats = ['ALL'].concat([...new Set(all.map(catOf))]);
  const y = c.y + 28, h = c.h - 34;
  K.list('fl.cats', c.x + 6, y, 150, h, { n: cats.length, rowH: 20, sel: Math.max(0, cats.indexOf(U.files.cat)), cmd: 'presets.cat',
    draw: (i, x, yy, w, hh, hv, sel) => { G.icon('folder', x + 4, yy + 4, sel ? 'white' : 'g4'); K.label('fl.cat' + i, x + 20, yy + hh / 2, w - 24, cats[i], sel ? 'white' : 'ink'); }, click: i => C.exec('presets.cat', { cat: cats[i] }), tip: i => 'Show ' + cats[i] });
  const shown = shownPresets();
  const lx = c.x + 164, lw = 300;
  K.list('fl.pre', lx, y, lw, h, { n: shown.length, rowH: 20, sel: U.files.sel, cmds: ['presets.pick', 'preset.load'],
    draw: (i, x, yy, w, hh, hv, sel) => { const p = shown[i]; K.label('fl.pn' + i, x + 6, yy + hh / 2, w - 70, p.name, sel ? 'white' : 'ink'); K.label('fl.pc' + i, x + w - 64, yy + hh / 2, 60, p.src === 'USER' ? 'USER' : catOf(p), sel ? 'white' : 'g5', 'small', 'right'); },
    click: i => C.exec('presets.pick', { i }), dbl: i => { C.exec('presets.pick', { i }); load(kind, shown[i]); }, tip: i => shown[i].name });
  if (!shown.length) K.label('fl.nopre', lx + 10, y + 16, lw - 20, L.presets[kind] && L.presets[kind].length ? 'None in ' + U.files.cat : 'Loading presets…', 'g5');
  const p = shown[U.files.sel];
  const ix = lx + lw + 10, iw = c.x + c.w - 6 - ix;
  const r = K.panel(ix, y, iw, h, p ? p.name : 'PRESET', { col: 'g3', icon: 'star' });
  if (!p) { K.label('fl.pick', r.x, r.y + 10, r.w, 'No preset selected', 'g4'); return; }
  const where = { patches: V.drum() ? 'pad ' + (U.pad + 1) + ' of ' + V.tr().name : 'the sound of ' + V.tr().name, kits: 'the kit of ' + V.tr().name, fx: 'effect slot A', inserts: 'the insert of ' + V.tr().name, mangles: 'the mangles of ' + V.tr().name, grooves: 'the pattern ' + V.pattern().name + ' of ' + V.tr().name }[kind];
  K.label('fl.pw', r.x, r.y + 8, r.w, 'Goes into ' + where + '.', 'ink');
  K.label('fl.pcat', r.x, r.y + 24, r.w, 'CATEGORY ' + catOf(p) + (p.src === 'USER' ? ' · YOURS' : ''), 'g4', 'small');
  if (kind === 'fx') ['A', 'B', 'C'].forEach((s, k) => K.button('fl.fx' + k, r.x + k * 70, r.y + 40, 64, 24, { cmd: 'preset.load', args: { for: 'fx', slot: k, name: p.name }, label: 'SLOT ' + s, icon: null, tip: 'Load into effect slot ' + s }));
  else K.button('fl.load', r.x, r.y + 40, 160, 28, { cmd: 'preset.load', args: loadArgs(kind, p), label: 'LOAD', icon: 'import', primary: true, tip: 'Load it into ' + where });
  if (p.src === 'USER') K.button('fl.pdel', r.x + r.w - 100, r.y + 40, 100, 28, { cmd: 'preset.delete', args: { kind, name: p.name }, label: 'DELETE' });
}
V.files = { KINDS, allOf, catOf, shownPresets, diskItems, INITS, refresh, loadArgs: (k, p) => loadArgs(k, p) }; // (LO-RES's FILES lists them too)
const loadArgs = (kind, p) => Object.assign({ for: FOR[kind] || (V.drum() ? 'pad' : 'patch'), name: p.name }, kind === 'patches' && V.drum() ? { pad: U.pad } : {});
function load(kind, p) { C.exec('preset.load', loadArgs(kind, p)); }

// ======================================================================= init anything
function inits(c) {
  // a plain grid from the top left: buttons of one size, each icon at its own drawn size (16 where it has one, else 12:
  // never scaled), the words beside it
  const bw = 196, bh = 24, gap = 6, cols = Math.max(1, Math.floor((c.w - 12 + gap) / (bw + gap)));
  INITS().forEach(([label, icon], i) => {
    const x = c.x + 6 + (i % cols) * (bw + gap), y = c.y + Math.floor(i / cols) * (bh + gap), isz = G.iconSizes(icon).includes(16) ? 16 : 12;
    K.button('fl.i' + i, x, y, bw, bh, { cmd: 'init.part', args: { i }, label: '', icon: null });
    G.icon(icon, x + 6 + (16 - isz) / 2, y + (bh - isz) / 2, 'ink', null, isz);
    K.label('fl.il' + i, x + 28, y + bh / 2, bw - 34, 'INIT ' + label, 'ink');
  });
}
})();
