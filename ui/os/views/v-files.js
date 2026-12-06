// STELLATE 88 page: FILES. New songs (INIT, a template, a genre), the disk box of saved songs and demos (each a 3.5"
// floppy PNG with the song inside), presets of every kind, and INIT for every part of the song.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, P = window.S88PNG, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, Doc = window.S88Doc;
const clamp = K.clamp;
V.add({ key: 'files', name: 'FILES', icon: 'pFiles', tip: 'Songs and presets: new, open, save, export, import; init anything', draw });
const TABS = [{ label: 'NEW SONG', icon: 'newdoc', tip: 'Start a song: from INIT, a template or a genre' }, { label: 'DISK BOX', icon: 'open', tip: 'Your saved songs and the demos' }, { label: 'PRESETS', icon: 'star', tip: 'Every preset: sounds, kits, effects, inserts, mangles, grooves' }, { label: 'INIT', icon: 'init', tip: 'Init any part of the song' }];
const KINDS = [['patches', 'SOUNDS'], ['kits', 'KITS'], ['fx', 'EFFECTS'], ['inserts', 'INSERTS'], ['mangles', 'MANGLES'], ['grooves', 'GROOVES']];
const FOR = { patches: null, kits: 'kit', fx: 'fx', inserts: 'insert', mangles: 'mangles', grooves: 'grooves' };
const images = new Map(); // a cache of the floppies' pictures (not state: it is the PNGs, decoded)
const rnd = (r, n) => Math.floor(r() * n);
function refresh() { const F = U.files; if (F.loading) return; F.loading = true; L.api('listSongs').then(l => { F.songs = Array.isArray(l) ? l.map(x => ({ name: x.name, modified: x.modified, png: x.png })) : []; F.loading = false; V.filesDirty = false; }, () => { F.songs = []; F.loading = false; }); }
function imageOf(b64) {
  if (!b64 || typeof Image === 'undefined') return null;
  if (!images.has(b64)) { const im = new Image(); im.src = 'data:image/png;base64,' + b64; images.set(b64, im); }
  const im = images.get(b64); return im.complete && im.naturalWidth ? im : null;
}
// every preset of a kind, the factory's and yours
const allOf = kind => (L.loadPresets(kind) || []).map(p => Object.assign({ src: 'ROM' }, p)).concat((L.user[kind] || []).map(u => { try { return Object.assign({ src: 'USER', cat: 'USER' }, typeof u.json === 'string' ? JSON.parse(u.json) : u.json, { name: u.name }); } catch (e) { return null; } }).filter(Boolean));
const catOf = p => p.cat || (p.mode != null ? D.MODE_NAME(p.mode) : p.modes ? p.modes.map(D.MODE_NAME).join('/') : 'OTHER');
const shownPresets = () => { const all = allOf(U.files.kind); return all.filter(p => U.files.cat === 'ALL' || catOf(p) === U.files.cat); };
const diskItems = () => (U.files.songs || []).map(s => ({ kind: 'saved', name: s.name, png: s.png, sub: s.modified ? new Date(s.modified).toISOString().slice(0, 10) : 'SAVED' })).concat(L.loadSongIndex().map(t => ({ kind: 'demo', name: t.name, file: t.file, sub: 'DEMO' })));
const INITS = () => {
  const s = M.song, t = U.track, tr = V.tr(), T = ['tracks', t];
  return [
    ['SONG', 'newdoc', 'Everything: an empty song', () => { V.setSong(V.INIT.song()); }],
    ['TRACK', 'mPOLY', 'This track: an INIT sound, one empty pattern, no mangles', () => { const n = V.INIT.track(t); n.name = tr.name; n.midiCh = tr.midiCh; return s.scenes.map((sc, k) => sc.pats && sc.pats[t] > 0 ? O.set(['scenes', k, 'pats', t], 0) : null).filter(Boolean).concat([O.set(T, n)]); }],
    ['PATTERN', 'pPattern', 'This pattern: no notes, the lane cleared', () => window.S88Edits.clearPattern(s, t, tr.cur)],
    ['ALL PATTERNS', 'pPattern', 'Every pattern of this track: one empty pattern', () => s.scenes.map((sc, k) => sc.pats && sc.pats[t] > 0 ? O.set(['scenes', k, 'pats', t], 0) : null).filter(Boolean).concat([O.set(T.concat('cur'), 0), O.set(T.concat('patterns'), [V.INIT.pattern('A', 16)])])],
    ['SOUND', 'pSound', 'This track\'s sound (or the selected pad)', () => tr.mode === 3 ? [O.set(T.concat('kit', U.pad), Object.assign(D.initPatch(), { name: 'PAD ' + (U.pad + 1), note: 36 + U.pad }))] : [O.set(T.concat('patch'), D.initPatch())]],
    ['KIT', 'mDRUMS', 'Eight plain pads', () => [O.set(T.concat('kit'), V.INIT.kit())]],
    ['OPERATOR', 'oOSC', 'One operator of the sound', () => { const pt = V.patch(); const path = tr.mode === 3 ? T.concat('kit', U.pad) : T.concat('patch'); return pt && pt.ops[U.op] ? [O.set(path.concat('ops', U.op), D.initOp())] : []; }],
    ['EFFECTS', 'pMix', 'All three send effects off', () => [O.set(['fx'], [V.INIT.fx(), V.INIT.fx(), V.INIT.fx()])]],
    ['INSERT', 'link', 'This track\'s inserts off', () => V.insertOps(t, () => [])],
    ['MANGLES', 'pMangle', 'No mangles on this track', () => [O.set(T.concat('mangles'), [])]],
    ['ARRANGEMENT', 'pSong', 'The song one section: the first scene, eight bars', () => [O.set(['sections'], [{ scene: s.scenes[0].id, bars: 8 }])]],
    ['SCENES', 'scene', 'One scene (what the tracks play now), the song one section of it', () => [O.set(['sections'], [{ scene: 's1', bars: 8 }]), O.set(['curScene'], 0), O.set(['scenes'], [{ id: 's1', name: 'SCENE 1', color: 't0', pats: s.tracks.map(t => t.cur) }])]],
    ['MIX', 'pMix', 'Every level 80, centred, no sends', () => s.tracks.flatMap((q, i) => [O.set(['tracks', i, 'level'], 80), O.set(['tracks', i, 'pan'], 0), O.set(['tracks', i, 'sends'], [0, 0, 0])])],
    ['TABLES', 'pTable', 'No drawn wavetables', () => [O.set(['tables'], [])]],
  ];
};
const replace = (label, make) => ({ title: 'NEW SONG', text: c => 'Replace ' + c.s.name + ' with ' + label + '? Save first if you want to keep it.', ok: 'REPLACE' });

C.defs('files', [
  { id: 'files.tab', label: 'FILES TAB', noIcon: 'its own icon', short: (c, a) => TABS[a.v].label, icon: (c, a) => TABS[a.v].icon, on: (c, a) => U.files.tab === a.v, tip: (c, a) => TABS[a.v].tip, gen: (c, r) => ({ v: rnd(r, 4) }), run: (c, a) => { U.files.tab = a.v; if (a.v === 1) refresh(); } },
  { id: 'song.init', label: 'INIT SONG', short: 'INIT SONG', icon: 'newdoc', tip: 'An empty song: eight tracks (two of drums), INIT sounds, 120 BPM', confirm: replace('an empty song'), gen: () => ({}), run: () => { V.setSong(V.INIT.song()); K.say('New song: ' + M.song.name); } },
  { id: 'song.demo', label: 'THE DEMO: RIVER', short: 'THE DEMO: RIVER', icon: 'star', tip: 'The demo song, RIVER', confirm: replace('RIVER'), gen: () => ({}), run: () => L.fetchJSON('songs/river.json').then(j => { if (j) { V.setSong(j); K.say('New song: ' + M.song.name); } }) },
  { id: 'song.template', label: 'FROM A TEMPLATE', icon: 'pSong', tip: (c, a) => { const t = L.loadSongIndex()[a.i]; return t ? (t.about || t.name) + '. Click to start from it' : ''; }, when: (c, a) => !!L.loadSongIndex()[a.i],
    confirm: { title: 'NEW SONG', text: (c, a) => 'Replace ' + c.s.name + ' with ' + L.loadSongIndex()[a.i].name + '? Save first if you want to keep it.', ok: 'REPLACE' }, gen: (c, r) => { const n = L.loadSongIndex().length; return n ? { i: rnd(r, n) } : null; },
    run: (c, a) => { const t = L.loadSongIndex()[a.i]; return L.fetchJSON('songs/' + t.file).then(j => { if (j) { V.setSong(j); K.say('New song: ' + M.song.name); } else K.say("Couldn't load " + t.name); }); } },
  { id: 'disk.open', label: 'OPEN A DISK', icon: 'open', tip: (c, a) => (a.kind === 'demo' ? 'Demo: ' : 'Saved: ') + a.name + '. Click to open it', when: (c, a) => !!a.name,
    confirm: { title: (c, a) => 'OPEN ' + a.name, text: (c, a) => 'Replace ' + c.s.name + ' with ' + a.name + '? Save first if you want to keep it.', ok: 'OPEN' },
    gen: (c, r) => { const it = diskItems(); const x = it[rnd(r, it.length)]; return x ? { kind: x.kind, name: x.name, file: x.file } : null; },
    run: async (c, a) => {
      if (a.kind === 'demo') { const j = await L.fetchJSON('songs/' + a.file); if (!j) return K.say("Couldn't load " + a.name); V.setSong(j); }
      else { const b = await L.api('loadSong', a.name); if (!b) return K.say("Couldn't read " + a.name); const s = await L.songFromPNG(P.fromB64(b)); if (!s) return K.say(a.name + ' has no song in it'); Doc.load(s, { undoable: true, label: 'OPEN' }); }
      K.say('Opened ' + M.song.name);
    } },
  { id: 'disk.delete', label: 'THROW A DISK AWAY', icon: 'trash', tip: 'Throw this disk away', when: (c, a) => !!a.name, confirm: { title: (c, a) => 'DELETE ' + a.name, text: (c, a) => 'Delete the saved song ' + a.name + '?', ok: 'DELETE' },
    gen: (c, r) => { const it = (U.files.songs || []); const x = it[rnd(r, it.length)]; return x ? { name: x.name } : null; }, run: (c, a) => L.api('deleteSong', a.name).then(refresh) },
  { id: 'presets.kind', label: 'PRESET KIND', noIcon: 'its label', short: (c, a) => KINDS[a.v][1], on: (c, a) => U.files.kind === KINDS[a.v][0], tip: (c, a) => 'Presets: ' + KINDS[a.v][1].toLowerCase(), gen: (c, r) => ({ v: rnd(r, KINDS.length) }), run: (c, a) => { U.files.kind = KINDS[a.v][0]; U.files.cat = 'ALL'; U.files.sel = -1; } },
  { id: 'presets.cat', label: 'PRESET CATEGORY', icon: 'folder', tip: (c, a) => 'Show ' + a.cat, gen: (c, r) => { const cats = ['ALL'].concat([...new Set(allOf(U.files.kind).map(catOf))]); return { cat: cats[rnd(r, cats.length)] }; }, run: (c, a) => { U.files.cat = a.cat; U.files.sel = -1; } },
  { id: 'presets.pick', label: 'LOOK AT A PRESET', icon: 'star', tip: 'Click to look, double-click to load', gen: (c, r) => { const n = shownPresets().length; return n ? { i: rnd(r, n) } : null; }, run: (c, a) => { U.files.sel = a.i; } },
  { id: 'preset.delete', label: 'DELETE A PRESET', icon: 'trash', tip: (c, a) => 'Delete your preset ' + a.name, when: (c, a) => !!a.name, needs: () => KINDS.some(([k]) => (L.user[k] || []).length) ? null : ['sound.keep', { value: 'MINE' }], confirm: { title: 'DELETE PRESET', text: (c, a) => 'Delete ' + a.name + '?', ok: 'DELETE' },
    gen: (c, r) => { const all = KINDS.flatMap(([k]) => (L.user[k] || []).map(u => ({ kind: k, name: u.name }))); return all.length ? all[rnd(r, all.length)] : null; }, run: (c, a) => L.api('deletePreset', a.kind, a.name).then(() => L.refreshUser(a.kind)) },
  { id: 'init.part', label: (c, a) => 'INIT ' + ((INITS()[a.i] || [])[0] || ''), icon: (c, a) => (INITS()[a.i] || [])[1] || 'init', tip: (c, a) => 'Init: ' + ((INITS()[a.i] || [])[2] || '') + '. Undo brings it back', when: (c, a) => !!INITS()[a.i],
    confirm: { title: (c, a) => 'INIT ' + INITS()[a.i][0], text: (c, a) => INITS()[a.i][2] + '. Undo brings it back.', ok: 'INIT' }, gen: (c, r) => ({ i: rnd(r, 14) }),
    run: (c, a) => { const [label, , , act] = INITS()[a.i]; const ops = act(); K.say('Init ' + label); return ops; } },
]);

function draw(r) {
  const c = V.header(r, 'FILES', 'pFiles');
  TABS.forEach((t, v) => K.button('fl.tab.' + v, r.x + 120 + v * 118, r.y + 4, 116, 18, { cmd: 'files.tab', args: { v } }));
  const hb = K.flow(r.x + r.w - 4 * 30 - 6, r.y + 4, 4);
  K.button('fl.save', hb.take(26), r.y + 4, 26, 18, { cmd: 'file.save', label: '' });
  K.button('fl.saveas', hb.take(26), r.y + 4, 26, 18, { cmd: 'file.saveAs', label: '', icon: 'rename' });
  K.button('fl.export', hb.take(26), r.y + 4, 26, 18, { cmd: 'file.export', label: '' });
  K.button('fl.import', hb.take(26), r.y + 4, 26, 18, { cmd: 'file.import', label: '' });
  if (U.files.tab === 0) newSong(c);
  else if (U.files.tab === 1) { if (!U.files.songs || V.filesDirty) refresh(); diskBox(c); }
  else if (U.files.tab === 2) presets(c);
  else inits(c);
}

// ======================================================================= new
function newSong(c) {
  const cs = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr'], 10), h = c.h - 6;
  let r = K.panel(cs[0][0], c.y, cs[0][1], h, 'FROM NOTHING', { col: 'g3', icon: 'newdoc' });
  K.button('fl.init', r.x, r.y, r.w, 80, { cmd: 'song.init', iconSize: 24, font: 'title' });
  K.label('fl.initd', r.x, r.y + 96, r.w, 'Eight tracks: drums, bass, keys,', 'g3');
  K.label('fl.initd2', r.x, r.y + 110, r.w, 'pad, perc, lead, voice, texture.', 'g3');
  K.button('fl.demo', r.x, r.y + 140, r.w, 40, { cmd: 'song.demo' });
  r = K.panel(cs[1][0], c.y, cs[1][1], h, 'FROM A TEMPLATE', { col: 'g3', icon: 'pSong' });
  const idx = L.loadSongIndex();
  K.list('fl.tpl', r.x, r.y, r.w, r.h, { n: idx.length, rowH: 50, bgTip: 'Song templates and demos (ui/songs)', cmd: 'song.template',
    draw: (i, x, y, w, hh, hv, sel) => { const t = idx[i]; G.icon('pSong', x + 6, y + 6, sel ? 'white' : 'ink'); K.elide('fl.tn' + i, x + 24, y + 11, w - 30, t.name, sel ? 'white' : 'ink'); const ln = G.wrap(t.about || '', w - 30, 'small'); ln.slice(0, 3).forEach((l, j) => K.elide('fl.ta' + i + '.' + j, x + 24, y + 24 + j * 9, w - 30, j === 2 && ln.length > 3 ? l + '…' : l, sel ? 'white' : 'g5', 'small')); },
    tip: i => C.tipOf('song.template', { i }), click: i => C.exec('song.template', { i }) });
  if (!idx.length) K.label('fl.notpl', r.x + 8, r.y + 16, r.w - 16, 'No templates yet (ui/songs)', 'g5');
  r = K.panel(cs[2][0], c.y, cs[2][1], h, 'FROM A GENRE', { col: 'g3', icon: 'pBand' });
  K.label('fl.gd', r.x, r.y + 8, r.w, 'The Stellate band writes a song', 'g3');
  K.label('fl.gd2', r.x, r.y + 22, r.w, 'in any of its genres.', 'g3');
  K.button('fl.band', r.x, r.y + 40, r.w, 60, { cmd: 'go.band', label: 'THE BAND', iconSize: 24, font: 'title', face: 'select', inkOff: 'white', tip: 'Open the BAND page: the genre star map' });
  const gl = L.band().genres(); K.label('fl.gn', r.x, r.y + 116, r.w, gl.length + ' genres', 'g4', 'small');
}

// ======================================================================= the disk box
function floppy(x, y, w, h, name, sub, col, img) {
  if (img) { G.image(img, x, y, w, h); return; }
  G.fill(x, y, w, h, 'black'); G.fill(x + 1, y + 1, w - 2, h - 2, 'g2');
  const sx = x + w * 0.27, sw = w * 0.57, sh = h * 0.34;
  G.dither(x + w * 0.11, y + 1, w * 0.73, sh + 2, 'black', 'g2');
  G.fill(sx, y + 1, sw, sh, 'g10'); G.fill(sx, y + 1, sw, 1, 'white'); G.fill(sx + sw * 0.58, y + 5, sw * 0.22, sh - 10, 'black');
  G.fill(x + w * 0.12, y + h * 0.39, w * 0.76, h * 0.6, 'paper'); G.fill(x + w * 0.12, y + h * 0.39, w * 0.76, 3, col);
  K.elide('fl.fn:' + name, x + w * 0.12 + 4, y + h * 0.39 + 12, w * 0.76 - 8, name, 'ink', 'small');
  K.elide('fl.fs:' + name + sub, x + w * 0.12 + 4, y + h * 0.39 + 22, w * 0.76 - 8, sub, 'g5', 'small');
}
function diskBox(c) {
  const saved = U.files.songs || [], idx = L.loadSongIndex(), items = diskItems();
  const bx = c.x + 6, by = c.y, bw = c.w - 12, bh = c.h - 6;
  G.fill(bx, by, bw, bh, 'g2'); G.frame(bx, by, bw, bh, 'black'); G.fill(bx + 1, by + 1, bw - 2, 1, 'g4');
  K.label('fl.box', bx + 10, by + 12, 400, U.files.loading && !U.files.songs ? 'READING THE DISKS…' : 'THE DISK BOX · ' + saved.length + ' SAVED · ' + idx.length + ' DEMOS', 'g11', 'small');
  const fw = 104, fh = 108, gap = 10, lip = 30, cols = Math.floor((bw - 24 + gap) / (fw + gap)), rowH = fh - 22 + lip + 10;
  const sc = K.scrolls['fl.disk'] = K.scrolls['fl.disk'] || { v: 0 };
  const rows = Math.ceil(items.length / cols), vis = Math.max(1, Math.floor((bh - 30) / rowH));
  sc.v = clamp(sc.v, 0, Math.max(0, rows - vis));
  const scroll = d => { sc.v = clamp(sc.v - d, 0, Math.max(0, rows - vis)); };
  K.region(bx, by, bw, bh, { id: 'fl.boxbg', tip: 'Scroll for more disks', cmd: 'view.scroll', wheel: scroll });
  const x0 = bx + (bw - (cols * (fw + gap) - gap)) / 2;
  for (let rI = 0; rI < vis; ++rI) {
    const ry = by + 26 + rI * rowH, row = items.slice((sc.v + rI) * cols, (sc.v + rI + 1) * cols);
    if (!row.length) break;
    G.fill(bx + 8, ry - 4, bw - 16, fh - 18, 'g1');
    row.forEach((it, k) => {
      const i = (sc.v + rI) * cols + k, x = x0 + k * (fw + gap), hv = K.isHover('fl.disk' + i), y = ry + (hv ? -8 : 0);
      floppy(x, y, fw, fh, it.name, it.sub, it.kind === 'demo' ? 't3' : 't0', it.png ? imageOf(it.png) : null);
      const args = { kind: it.kind, name: it.name, file: it.file };
      K.region(x, ry - 8, fw, fh - 22 + 8, { id: 'fl.disk' + i, cursor: 'finger', cmd: 'disk.open', tip: C.tipOf('disk.open', args), click: () => C.exec('disk.open', args), wheel: scroll });
    });
    const ly = ry + fh - 22;
    G.fill(bx + 4, ly, bw - 8, lip, 'g3'); G.fill(bx + 4, ly, bw - 8, 1, 'g6'); G.fill(bx + 4, ly + lip - 1, bw - 8, 1, 'black');
    row.forEach((it, k) => {
      const i = (sc.v + rI) * cols + k, x = x0 + k * (fw + gap);
      G.fill(x + 6, ly + 6, fw - 12, 18, 'paper'); G.fill(x + 6, ly + 6, 3, 18, it.kind === 'demo' ? 't3' : 't0');
      K.elide('fl.dn' + i, x + 12, ly + 15, fw - 20, it.name, 'ink', 'small');
      if (it.kind === 'saved' && K.isHover('fl.disk' + i)) K.button('fl.ddel' + i, x + fw - 22, ry - 4, 18, 16, { cmd: 'disk.delete', args: { name: it.name }, label: '', flat: true });
    });
  }
  if (!items.length && U.files.songs) K.label('fl.nodisk', bx + 16, by + 60, 400, 'No disks yet: save a song (the disk icon, top left).', 'g11');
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
    click: i => C.exec('presets.pick', { i }), dbl: i => { C.exec('presets.pick', { i }); load(kind, shown[i]); }, tip: i => shown[i].name + ': click to look, double-click to load' });
  if (!shown.length) K.label('fl.nopre', lx + 10, y + 16, lw - 20, L.presets[kind] && L.presets[kind].length ? 'None in ' + U.files.cat : 'Loading presets…', 'g5');
  const p = shown[U.files.sel];
  const ix = lx + lw + 10, iw = c.x + c.w - 6 - ix;
  const r = K.panel(ix, y, iw, h, p ? p.name : 'PRESET', { col: 'g3', icon: 'star' });
  if (!p) { K.label('fl.pick', r.x, r.y + 10, r.w, 'Pick a preset to see where it goes.', 'g4'); return; }
  const where = { patches: V.drum() ? 'pad ' + (U.pad + 1) + ' of ' + V.tr().name : 'the sound of ' + V.tr().name, kits: 'the kit of ' + V.tr().name, fx: 'effect slot A', inserts: 'the insert of ' + V.tr().name, mangles: 'the mangles of ' + V.tr().name, grooves: 'the pattern ' + V.pattern().name + ' of ' + V.tr().name }[kind];
  K.label('fl.pw', r.x, r.y + 8, r.w, 'Goes into ' + where + '.', 'ink');
  K.label('fl.pcat', r.x, r.y + 24, r.w, 'CATEGORY ' + catOf(p) + (p.src === 'USER' ? ' · YOURS' : ''), 'g4', 'small');
  if (kind === 'fx') ['A', 'B', 'C'].forEach((s, k) => K.button('fl.fx' + k, r.x + k * 70, r.y + 40, 64, 24, { cmd: 'preset.load', args: { for: 'fx', slot: k, name: p.name }, label: 'SLOT ' + s, icon: null, tip: 'Load into effect slot ' + s }));
  else K.button('fl.load', r.x, r.y + 40, 160, 28, { cmd: 'preset.load', args: loadArgs(kind, p), label: 'LOAD', icon: 'import', face: 'select', inkOff: 'white', tip: 'Load it into ' + where });
  if (p.src === 'USER') K.button('fl.pdel', r.x + r.w - 100, r.y + 40, 100, 28, { cmd: 'preset.delete', args: { kind, name: p.name }, label: 'DELETE' });
}
V.files = { KINDS, allOf, catOf, shownPresets, diskItems, INITS, refresh, loadArgs: (k, p) => loadArgs(k, p) }; // (LO-RES's FILES lists them too)
const loadArgs = (kind, p) => Object.assign({ for: FOR[kind] || (V.drum() ? 'pad' : 'patch'), name: p.name }, kind === 'patches' && V.drum() ? { pad: U.pad } : {});
function load(kind, p) { C.exec('preset.load', loadArgs(kind, p)); }

// ======================================================================= init anything
function inits(c) {
  const g = K.grid(c.x + 6, c.y, c.w - 12, Math.min(c.h - 6, 5 * 64), 3, 5, 10);
  INITS().forEach(([label, icon], i) => { const cell = g(i % 3, Math.floor(i / 3)); K.button('fl.i' + i, cell.x, cell.y, cell.w, cell.h, { cmd: 'init.part', args: { i }, label: 'INIT ' + label, icon, iconSize: 24 }); });
}
})();
