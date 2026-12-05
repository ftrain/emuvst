// STELLATE 88 page: FILES. New songs (INIT, a template, a genre), the disk box of saved songs
// and demos (each a 3.5" floppy PNG with the song inside), presets of every kind, and INIT for
// every part of the song.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, P = window.S88PNG, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'files', name: 'FILES', icon: 'pFiles', tip: 'Songs and presets: new, open, save, export, import; init anything', draw });
const TABS = [{ label: 'NEW SONG', icon: 'newdoc', tip: 'Start a song: from INIT, a template or a genre' }, { label: 'DISK BOX', icon: 'open', tip: 'Your saved songs and the demos' }, { label: 'PRESETS', icon: 'star', tip: 'Every preset: sounds, kits, effects, inserts, mangles, grooves' }, { label: 'INIT', icon: 'init', tip: 'Init any part of the song' }];
const KINDS = [['patches', 'SOUNDS'], ['kits', 'KITS'], ['fx', 'EFFECTS'], ['inserts', 'INSERTS'], ['mangles', 'MANGLES'], ['grooves', 'GROOVES']];
let songList = null, loadingList = false;
const images = new Map();
function refresh() { if (loadingList) return; loadingList = true; L.api('listSongs').then(l => { songList = Array.isArray(l) ? l : []; loadingList = false; V.filesDirty = false; }, () => { songList = []; loadingList = false; }); }
function imageOf(b64) {
  if (!b64 || typeof Image === 'undefined') return null;
  if (!images.has(b64)) { const im = new Image(); im.src = 'data:image/png;base64,' + b64; images.set(b64, im); }
  const im = images.get(b64); return im.complete && im.naturalWidth ? im : null;
}

function draw(r) {
  const c = V.header(r, 'FILES', 'pFiles');
  K.seg('fl.tab', r.x + 120, r.y + 4, 470, 18, { opts: TABS, get: () => U.files.tab, set: v => { U.files.tab = v; if (v === 1) refresh(); } });
  const hb = K.flow(r.x + r.w - 4 * 30 - 6, r.y + 4, 4);
  K.button('fl.save', hb.take(26), r.y + 4, 26, 18, { icon: 'save', tip: 'Save the song into the disk box', click: () => V.saveSong().then(refresh) });
  K.button('fl.saveas', hb.take(26), r.y + 4, 26, 18, { icon: 'rename', tip: 'Save as: a new name', click: () => K.prompt('SAVE AS', 'A name for the song:', M.song.name, n => { M.song.name = n; V.saveSong(n).then(refresh); }, { max: 20 }) });
  K.button('fl.export', hb.take(26), r.y + 4, 26, 18, { icon: 'export', tip: 'Export the song: a floppy-disk PNG with the song inside', click: () => V.exportSong() });
  K.button('fl.import', hb.take(26), r.y + 4, 26, 18, { icon: 'import', tip: 'Import a song PNG', click: () => V.importSong() });
  if (U.files.tab === 0) newSong(c);
  else if (U.files.tab === 1) { if (!songList || V.filesDirty) refresh(); diskBox(c); }
  else if (U.files.tab === 2) presets(c);
  else inits(c);
}

// ======================================================================= new
function replaceSong(label, make) {
  K.confirm('NEW SONG', 'Replace ' + M.song.name + ' with ' + label + '? Save first if you want to keep it.', 'REPLACE', async () => { const s = await make(); if (s) { V.setSong(s); K.say('New song: ' + M.song.name); } });
}
function newSong(c) {
  const cs = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr'], 10), h = c.h - 6;
  // INIT
  let r = K.panel(cs[0][0], c.y, cs[0][1], h, 'FROM NOTHING', { col: 'g3', icon: 'newdoc' });
  K.button('fl.init', r.x, r.y, r.w, 80, { icon: 'newdoc', iconSize: 24, label: 'INIT SONG', font: 'title', tip: 'An empty song: eight tracks (two of drums), INIT sounds, 120 BPM', click: () => replaceSong('an empty song', () => V.INIT.song()) });
  K.label('fl.initd', r.x, r.y + 96, r.w, 'Eight tracks: drums, bass, keys,', 'g3');
  K.label('fl.initd2', r.x, r.y + 110, r.w, 'pad, perc, lead, voice, texture.', 'g3');
  K.button('fl.demo', r.x, r.y + 140, r.w, 40, { icon: 'star', label: 'THE DEMO: RIVER', tip: 'The demo song, RIVER', click: () => replaceSong('RIVER', () => { M.newSong(); return M.songJSON ? M.songJSON() : JSON.stringify(M.song); }) });
  // templates
  r = K.panel(cs[1][0], c.y, cs[1][1], h, 'FROM A TEMPLATE', { col: 'g3', icon: 'pSong' });
  const idx = L.loadSongIndex();
  K.list('fl.tpl', r.x, r.y, r.w, r.h, { n: idx.length, rowH: 50, bgTip: 'Song templates and demos (ui/songs)',
    draw: (i, x, y, w, hh, hv, sel) => { const t = idx[i]; G.icon('pSong', x + 6, y + 6, sel ? 'white' : 'ink'); K.elide('fl.tn' + i, x + 24, y + 11, w - 30, t.name, sel ? 'white' : 'ink'); const ln = G.wrap(t.about || '', w - 30, 'small'); ln.slice(0, 3).forEach((l, j) => K.elide('fl.ta' + i + '.' + j, x + 24, y + 24 + j * 9, w - 30, j === 2 && ln.length > 3 ? l + '…' : l, sel ? 'white' : 'g5', 'small')); },
    tip: i => (idx[i].about || idx[i].name) + '. Click to start from it',
    click: i => replaceSong(idx[i].name, () => L.fetchJSON('songs/' + idx[i].file).then(j => j ? JSON.stringify(j) : (K.say("Couldn't load " + idx[i].name), null))) });
  if (!idx.length) K.label('fl.notpl', r.x + 8, r.y + 16, r.w - 16, 'No templates yet (ui/songs)', 'g5');
  // genres
  r = K.panel(cs[2][0], c.y, cs[2][1], h, 'FROM A GENRE', { col: 'g3', icon: 'pBand' });
  K.label('fl.gd', r.x, r.y + 8, r.w, 'The Stellate band writes a song', 'g3');
  K.label('fl.gd2', r.x, r.y + 22, r.w, 'in any of its genres.', 'g3');
  K.button('fl.band', r.x, r.y + 40, r.w, 60, { icon: 'pBand', iconSize: 24, label: 'THE BAND', font: 'title', on: true, col: 'select', tip: 'Open the BAND page: the genre star map', click: () => V.go('band') });
  const gl = L.band().genres(); K.label('fl.gn', r.x, r.y + 116, r.w, gl.length + ' genres', 'g4', 'small');
}

// ======================================================================= the disk box
function floppy(x, y, w, h, name, sub, col, img) {
  if (img) { G.image(img, x, y, w, h); return; }
  // a disk drawn the same way as the exported picture: the shutter with its window, the label
  G.fill(x, y, w, h, 'black'); G.fill(x + 1, y + 1, w - 2, h - 2, 'g2');
  const sx = x + w * 0.27, sw = w * 0.57, sh = h * 0.34;
  G.dither(x + w * 0.11, y + 1, w * 0.73, sh + 2, 'black', 'g2');
  G.fill(sx, y + 1, sw, sh, 'g10'); G.fill(sx, y + 1, sw, 1, 'white'); G.fill(sx + sw * 0.58, y + 5, sw * 0.22, sh - 10, 'black');
  G.fill(x + w * 0.12, y + h * 0.39, w * 0.76, h * 0.6, 'paper'); G.fill(x + w * 0.12, y + h * 0.39, w * 0.76, 3, col);
  K.elide('fl.fn:' + name, x + w * 0.12 + 4, y + h * 0.39 + 12, w * 0.76 - 8, name, 'ink', 'small');
  K.elide('fl.fs:' + name + sub, x + w * 0.12 + 4, y + h * 0.39 + 22, w * 0.76 - 8, sub, 'g5', 'small');
}
function diskBox(c) {
  const saved = songList || [], idx = L.loadSongIndex();
  const items = saved.map(s => ({ kind: 'saved', name: s.name, png: s.png, sub: s.modified ? new Date(s.modified).toISOString().slice(0, 10) : 'SAVED' })).concat(idx.map(t => ({ kind: 'demo', name: t.name, file: t.file, sub: 'DEMO' })));
  const bx = c.x + 6, by = c.y, bw = c.w - 12, bh = c.h - 6;
  // the box: a dark wooden-ish tray seen from the front, its rows of disks standing up
  G.fill(bx, by, bw, bh, 'g2'); G.frame(bx, by, bw, bh, 'black'); G.fill(bx + 1, by + 1, bw - 2, 1, 'g4');
  K.label('fl.box', bx + 10, by + 12, 400, loadingList && !songList ? 'READING THE DISKS…' : 'THE DISK BOX · ' + saved.length + ' SAVED · ' + idx.length + ' DEMOS', 'g11', 'small');
  const fw = 104, fh = 108, gap = 10, lip = 30, cols = Math.floor((bw - 24 + gap) / (fw + gap)), rowH = fh - 22 + lip + 10;
  const sc = K.scrolls['fl.disk'] = K.scrolls['fl.disk'] || { v: 0 };
  const rows = Math.ceil(items.length / cols), vis = Math.max(1, Math.floor((bh - 30) / rowH));
  sc.v = clamp(sc.v, 0, Math.max(0, rows - vis));
  K.region(bx, by, bw, bh, { id: 'fl.boxbg', tip: 'Scroll for more disks', wheel: d => { sc.v = clamp(sc.v - d, 0, Math.max(0, rows - vis)); } });
  const x0 = bx + (bw - (cols * (fw + gap) - gap)) / 2;
  for (let rI = 0; rI < vis; ++rI) {
    const ry = by + 26 + rI * rowH, row = items.slice((sc.v + rI) * cols, (sc.v + rI + 1) * cols);
    if (!row.length) break;
    G.fill(bx + 8, ry - 4, bw - 16, fh - 18, 'g1'); // the compartment's back wall
    row.forEach((it, k) => {
      const i = (sc.v + rI) * cols + k, x = x0 + k * (fw + gap), hv = K.isHover('fl.disk' + i), y = ry + (hv ? -8 : 0);
      floppy(x, y, fw, fh, it.name, it.sub, it.kind === 'demo' ? 't3' : 't0', it.png ? imageOf(it.png) : null);
      K.region(x, ry - 8, fw, fh - 22 + 8, { id: 'fl.disk' + i, cursor: 'finger', tip: (it.kind === 'demo' ? 'Demo: ' : 'Saved: ') + it.name + '. Click to open it', click: () => openItem(it), wheel: d => { sc.v = clamp(sc.v - d, 0, Math.max(0, rows - vis)); } });
    });
    // the front lip, with each disk's name on an index tab
    const ly = ry + fh - 22;
    G.fill(bx + 4, ly, bw - 8, lip, 'g3'); G.fill(bx + 4, ly, bw - 8, 1, 'g6'); G.fill(bx + 4, ly + lip - 1, bw - 8, 1, 'black');
    row.forEach((it, k) => {
      const i = (sc.v + rI) * cols + k, x = x0 + k * (fw + gap);
      G.fill(x + 6, ly + 6, fw - 12, 18, 'paper'); G.fill(x + 6, ly + 6, 3, 18, it.kind === 'demo' ? 't3' : 't0');
      K.elide('fl.dn' + i, x + 12, ly + 15, fw - 20, it.name, 'ink', 'small');
      if (it.kind === 'saved' && K.isHover('fl.disk' + i)) K.button('fl.ddel' + i, x + fw - 22, ry - 4, 18, 16, { icon: 'trash', flat: true, tip: 'Throw this disk away', click: () => K.confirm('DELETE ' + it.name, 'Delete the saved song ' + it.name + '?', 'DELETE', () => L.api('deleteSong', it.name).then(refresh)) });
    });
  }
  if (!items.length && songList) K.label('fl.nodisk', bx + 16, by + 60, 400, 'No disks yet: save a song (the disk icon, top right).', 'g11');
}
function openItem(it) {
  const go = async () => {
    if (it.kind === 'demo') { const j = await L.fetchJSON('songs/' + it.file); if (!j) return K.say("Couldn't load " + it.name); V.setSong(j); }
    else { const b = await L.api('loadSong', it.name); if (!b) return K.say("Couldn't read " + it.name); const ok = await L.loadPNG(P.fromB64(b)); if (!ok) return K.say(it.name + ' has no song in it'); D.normalize(M.song); V.commit(); V.resetHistory(); }
    K.say('Opened ' + M.song.name);
  };
  K.confirm('OPEN ' + it.name, 'Replace ' + M.song.name + ' with ' + it.name + '? Save first if you want to keep it.', 'OPEN', go);
}

// ======================================================================= presets
function presets(c) {
  const kind = U.files.kind;
  K.seg('fl.kind', c.x + 6, c.y, c.w - 12, 20, { opts: KINDS.map(([k, n]) => ({ label: n, tip: 'Presets: ' + n.toLowerCase() })), get: () => Math.max(0, KINDS.findIndex(k => k[0] === kind)), set: v => { U.files.kind = KINDS[v][0]; U.files.cat = 'ALL'; U.files.sel = -1; } });
  const all = (L.loadPresets(kind) || []).map(p => Object.assign({ src: 'ROM' }, p)).concat((L.user[kind] || []).map(u => { try { return Object.assign({ src: 'USER', cat: 'USER' }, JSON.parse(u.json), { name: u.name }); } catch (e) { return null; } }).filter(Boolean));
  const cats = ['ALL'].concat([...new Set(all.map(p => p.cat || (p.mode != null ? D.MODE_NAME(p.mode) : p.modes ? p.modes.map(D.MODE_NAME).join('/') : 'OTHER')))]);
  const y = c.y + 28, h = c.h - 34;
  K.list('fl.cats', c.x + 6, y, 150, h, { n: cats.length, rowH: 20, sel: Math.max(0, cats.indexOf(U.files.cat)),
    draw: (i, x, yy, w, hh, hv, sel) => { G.icon('folder', x + 4, yy + 4, sel ? 'white' : 'g4'); K.label('fl.cat' + i, x + 20, yy + hh / 2, w - 24, cats[i], sel ? 'white' : 'ink'); }, click: i => { U.files.cat = cats[i]; U.files.sel = -1; }, tip: i => 'Show ' + cats[i] });
  const catOf = p => p.cat || (p.mode != null ? D.MODE_NAME(p.mode) : p.modes ? p.modes.map(D.MODE_NAME).join('/') : 'OTHER');
  const shown = all.filter(p => U.files.cat === 'ALL' || catOf(p) === U.files.cat);
  const lx = c.x + 164, lw = 300;
  K.list('fl.pre', lx, y, lw, h, { n: shown.length, rowH: 20, sel: U.files.sel,
    draw: (i, x, yy, w, hh, hv, sel) => { const p = shown[i]; K.label('fl.pn' + i, x + 6, yy + hh / 2, w - 70, p.name, sel ? 'white' : 'ink'); K.label('fl.pc' + i, x + w - 64, yy + hh / 2, 60, p.src === 'USER' ? 'USER' : catOf(p), sel ? 'white' : 'g5', 'small', 'right'); },
    click: i => { U.files.sel = i; }, dbl: i => { U.files.sel = i; apply(kind, shown[i]); }, tip: i => shown[i].name + ': click to look, double-click to load' });
  if (!shown.length) K.label('fl.nopre', lx + 10, y + 16, lw - 20, L.presets[kind] && L.presets[kind].length ? 'None in ' + U.files.cat : 'Loading presets…', 'g5');
  const p = shown[U.files.sel];
  const ix = lx + lw + 10, iw = c.x + c.w - 6 - ix;
  const r = K.panel(ix, y, iw, h, p ? p.name : 'PRESET', { col: 'g3', icon: 'star' });
  if (!p) { K.label('fl.pick', r.x, r.y + 10, r.w, 'Pick a preset to see where it goes.', 'g4'); return; }
  const where = { patches: 'the sound of ' + (V.drum() ? 'pad ' + (U.pad + 1) + ' of ' : '') + V.tr().name, kits: 'the kit of ' + V.tr().name, fx: 'effect slot A', inserts: 'the insert of ' + V.tr().name, mangles: 'the mangles of ' + V.tr().name, grooves: 'the pattern ' + V.pattern().name + ' of ' + V.tr().name }[kind];
  K.label('fl.pw', r.x, r.y + 8, r.w, 'Goes into ' + where + '.', 'ink');
  K.label('fl.pcat', r.x, r.y + 24, r.w, 'CATEGORY ' + catOf(p) + (p.src === 'USER' ? ' · YOURS' : ''), 'g4', 'small');
  if (kind === 'fx') ['A', 'B', 'C'].forEach((s, k) => K.button('fl.fx' + k, r.x + k * 70, r.y + 40, 64, 24, { label: 'SLOT ' + s, tip: 'Load into effect slot ' + s, click: () => { M.song.fx[k] = V.clone(p.slot); M.updateFx && M.updateFx(k); K.say('Loaded ' + p.name + ' into ' + s); } }));
  else K.button('fl.load', r.x, r.y + 40, 160, 28, { icon: 'import', label: 'LOAD', on: true, col: 'select', tip: 'Load it into ' + where, click: () => apply(kind, p) });
  if (p.src === 'USER') K.button('fl.pdel', r.x + r.w - 100, r.y + 40, 100, 28, { icon: 'trash', label: 'DELETE', tip: 'Delete your preset ' + p.name, click: () => K.confirm('DELETE PRESET', 'Delete ' + p.name + '?', 'DELETE', () => L.api('deletePreset', kind, p.name).then(() => L.refreshUser(kind))) });
}
function apply(kind, p) {
  const tr = V.tr();
  if (kind === 'patches') { if (!p.patch) return; const np = L.patchFrom(p); if (tr.mode === 3) tr.kit[U.pad] = Object.assign(np, { note: 36 + U.pad }); else tr.patch = np; }
  else if (kind === 'kits') { if (!p.kit) return; tr.mode = 3; tr.kit = p.kit.map(q => M.patch(V.clone(q))); while (tr.kit.length < 8) tr.kit.push(D.initPatch()); }
  else if (kind === 'fx') { M.song.fx[0] = V.clone(p.slot); M.updateFx && M.updateFx(0); }
  else if (kind === 'inserts') tr.insert = V.clone(p.insert);
  else if (kind === 'mangles') tr.mangles = V.clone(p.mangles || []);
  else if (kind === 'grooves') { const q = V.pattern(); q.notes = V.clone(p.pattern.notes).map(n => Object.assign({ s: 0, n: 0, l: 1, v: 100, p: 100, c: 0, r: 1, o: 0 }, n)); q.len = p.pattern.len || q.len; q.lane.vals.length = q.len; for (let i = 0; i < q.len; ++i) if (q.lane.vals[i] == null) q.lane.vals[i] = -1; }
  D.normalize(M.song); V.edited(); K.say('Loaded ' + p.name);
}

// ======================================================================= init anything
function inits(c) {
  const s = M.song, tr = V.tr(), t = U.track;
  const list = [
    ['SONG', 'newdoc', 'Everything: an empty song', () => V.setSong(V.INIT.song())],
    ['TRACK ' + tr.name, 'mPOLY', 'This track: an INIT sound, one empty pattern, no mangles', () => { const n = V.INIT.track(t); n.name = tr.name; n.midiCh = tr.midiCh; s.tracks[t] = n; D.normalize(s); }],
    ['PATTERN ' + V.pattern().name, 'pPattern', 'This pattern: no notes, the lane cleared', () => { const p = V.pattern(); p.notes = []; p.lane.vals.fill(-1); }],
    ['ALL PATTERNS', 'pPattern', 'Every pattern of this track: one empty pattern', () => { tr.patterns = [V.INIT.pattern('A', 16)]; tr.cur = 0; s.clips = s.clips.filter(cl => cl.t !== t); }],
    ['SOUND', 'pSound', 'This track\'s sound (or the selected pad)', () => { if (tr.mode === 3) tr.kit[U.pad] = Object.assign(D.initPatch(), { name: 'PAD ' + (U.pad + 1), note: 36 + U.pad }); else tr.patch = D.initPatch(); }],
    ['KIT', 'mDRUMS', 'Eight plain pads', () => { tr.kit = V.INIT.kit(); }],
    ['OPERATOR ' + 'ABCD'[U.op], 'oOSC', 'One operator', () => { V.patch().ops[U.op] = D.initOp(); }],
    ['EFFECTS', 'pMix', 'All three send effects off', () => { s.fx = [V.INIT.fx(), V.INIT.fx(), V.INIT.fx()]; s.fx.forEach((_, k) => M.updateFx && M.updateFx(k)); }],
    ['INSERT', 'link', 'This track\'s insert off', () => { tr.insert = V.INIT.insert(); }],
    ['MANGLES', 'pMangle', 'No mangles on this track', () => { tr.mangles = []; }],
    ['ARRANGEMENT', 'pSong', 'No clips in the song', () => { s.clips = []; }],
    ['SCENES', 'scene', 'No scenes', () => { s.scenes = []; s.curScene = -1; }],
    ['MIX', 'pMix', 'Every level 80, centred, no sends', () => s.tracks.forEach(q => { q.level = 80; q.pan = 0; q.sends = [0, 0, 0]; })],
    ['TABLES', 'pTable', 'No drawn wavetables', () => { s.tables = []; }],
  ];
  const g = K.grid(c.x + 6, c.y, c.w - 12, Math.min(c.h - 6, 5 * 64), 3, 5, 10);
  list.forEach(([label, icon, tip, act], i) => {
    const cell = g(i % 3, Math.floor(i / 3));
    K.button('fl.i' + i, cell.x, cell.y, cell.w, cell.h, { icon, iconSize: 24, label: 'INIT ' + label, tip: 'Init: ' + tip + '. Undo brings it back', click: () => K.confirm('INIT ' + label, tip + '. Undo brings it back.', 'INIT', () => { act(); K.say('Init ' + label); }) });
  });
}
})();
