// STELLATE 88 page: MEMORY (docs/STELLATE88.md section 45). The machine's memory as it fills: the ROM, the RAM and,
// with the EXPANDED card, its disk, each a bar by kind (the library, the ROM's tables, user samples, long samples,
// drawn tables, the AUDIO tracks' takes); the card in its slot (in or out, what it holds); the ROM cards in theirs
// (PIANO, WINDS ... each its own memory, lit when the song plays from it); what is where, item by item; and, for a
// song that needs the card, what would not fit without it. No tab: the budget gauge on the top bar opens it.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C;
V.add({ key: 'memory', name: 'MEMORY', icon: 'mMEMORY', parent: 'files', tip: 'The ROM, the RAM and the card\'s disk as they fill', draw });
// the kinds, as the engine names them (Studio::budgetJson), their names on the screen and their colours
const KINDS = [['library', 'LIBRARY', 'g5'], ['tablesRom', 'ROM TABLES', 't5'], ['userSamples', 'SAMPLES', 't3'], ['longSamples', 'LONG SAMPLES', 't4'],
  ['tablesDrawn', 'DRAWN TABLES', 't2'], ['audio', 'AUDIO', 'amber'], ['cubes', 'CUBES', 't6']];
V.MEM_KINDS = KINDS;
const KNAME = Object.fromEntries(KINDS.map(k => [k[0], k[1]])), KCOL = Object.fromEntries(KINDS.map(k => [k[0], k[2]]));
// where each kind lives (Model.h memStoreOf): audio and long samples on the disk with the card, else RAM
const storeOf = (k, ex) => k === 'library' || k === 'tablesRom' ? 'rom' : (k === 'audio' || k === 'longSamples' || k === 'cubes') && ex ? 'disk' : 'ram';
V.memStoreOf = storeOf;
const B = n => M.bytesText(n || 0);
// a store's bar: its kinds side by side, the rest empty; amber past 95 %
function bar(id, x, y, w, h, name, size, used, kinds, ex, st) {
  G.well(x, y, w, h, 'well');
  if (!size) { K.elide(id + '.n', x + 6, y + h / 2, w - 12, name + ': NONE (THE CARD HAS THE DISK)', 'wellDim', 'small'); K.region(x, y, w, h, { id, tip: 'No disk without the EXPANDED card' }); return; }
  let at = 0;
  for (const [k] of KINDS) {
    if (storeOf(k, ex) !== st) continue;
    const b = (kinds || {})[k] || 0, fw = Math.round((w - 2) * Math.min(1, b / size)) || (b > 0 ? 1 : 0);
    if (fw > 0) { G.fill(x + 1 + Math.min(at, w - 2), y + 1, Math.min(fw, Math.max(0, w - 2 - at)), h - 2, KCOL[k]); at += fw; }
  }
  const f = used / size;
  K.elide(id + '.n', x + 6, y + h / 2, w - 12, name + '  ' + B(used) + ' OF ' + B(size) + '  ' + Math.round(f * 100) + ' %' + (f > 1 ? '  FULL: SOME OF IT IS NOT LOADED' : ''), f > 0.95 ? 'amber' : 'wellText', 'small');
  K.region(x, y, w, h, { id, tip: B(used) + ' of the ' + B(size) + ' of ' + name + ' in use' });
}
// a card in its slot: a rectangle with its label, lit when in (or used)
function slot(id, x, y, w, h, name, lines, on, o = {}) {
  G.well(x, y, w, h, 'well');
  if (on != null) {
    G.fill(x + 3, y + 3, w - 6, h - 6, on ? (o.col || 'g7') : 'g9');
    G.frame(x + 3, y + 3, w - 6, h - 6, on ? 'white' : 'g6');
    G.fill(x + 8, y + h - 9, w - 16, 3, on ? 'amber' : 'g7'); // (the card's contacts)
  }
  K.elide(id + '.n', x + 8, y + 12, w - 16, name, on ? 'white' : 'g5');
  lines.forEach((l, i) => K.elide(id + '.l' + i, x + 8, y + 26 + i * 11, w - 16, l, on ? 'g3' : 'g6', 'small'));
  K.region(x, y, w, h, Object.assign({ id, tip: o.tip || name }, o.cmd ? { cmd: o.cmd, cursor: 'finger', click: () => C.exec(o.cmd) } : {}));
}
V.memSlot = slot;
// the lines a list of items shows: name, kind, size, where
const itemLine = it => [it.name || '?', KNAME[it.kind] || it.kind, B(it.bytes), (it.store || '').toUpperCase()];
V.memWithout = r => (r.period && r.period.out || []).map(o => (o.name || '?') + ' · ' + B(o.bytes) + ' · ' + (o.why === 'long' ? 'LONGER THAN 12 S' : 'NO ROOM IN 2 MB'));

function draw(r) {
  const R = V.budgetRaw(), ex = !!(M.song && M.song.machine && M.song.machine.expanded);
  const b = V.header(r, 'MEMORY', 'mMEMORY', 'g2');
  K.button('mem.card', r.x + r.w - 128, r.y + 4, 122, 18, { cmd: 'machine.expanded', on: ex });
  const x0 = b.x + 6, w0 = b.w - 12;
  // ---- the stores
  let y = b.y + 2;
  [['rom', 'ROM'], ['ram', 'RAM'], ['disk', 'DISK']].forEach(([st, nm]) => { bar('mem.' + st, x0, y, w0, 22, nm, R[st] || 0, R[st + 'Used'] || 0, R.kinds, ex, st); y += 26; });
  // the key
  const kc = K.cols(x0, w0, KINDS.map(() => '1fr'), 6);
  KINDS.forEach(([k, nm, col], i) => { G.fill(kc[i][0], y + 3, 8, 8, col); K.elide('mem.k' + i, kc[i][0] + 12, y + 7, kc[i][1] - 12, nm + ' ' + B((R.kinds || {})[k]), 'g4', 'small'); });
  y += 20;
  // ---- the slots: the EXPANDED card, then the ROM cards (section 41)
  const cards = R.cards || [], sw = Math.max(90, Math.min(150, Math.floor((w0 - 6 * cards.length) / (cards.length + 1.6)))), sh = 62;
  slot('mem.slot', x0, y, Math.round(sw * 1.6), sh, ex ? 'EXPANDED · IN' : 'EXPANDED · EMPTY SLOT',
    ex ? [B(R.ram) + ' RAM · ' + B(R.disk) + ' DISK', (R.pool || 512) + ' SLOTS'] : ['THE CARD: 8 MB RAM, 40 MB DISK', 'AND 512 SLOTS'], ex,
    { col: 't4d', cmd: 'machine.expanded', tip: ex ? 'The EXPANDED card is in: take it out' : 'Put the EXPANDED card in: 8 MB of RAM, a 40 MB disk' });
  cards.forEach((cd, i) => slot('mem.rc' + i, x0 + Math.round(sw * 1.6) + 6 + i * (sw + 6), y, sw, sh, cd.name,
    [B(cd.bytes) + (cd.used ? ' · PLAYING' : ''), (cd.sets ? cd.sets + ' TABLES' : '') + (cd.sets && cd.samples ? ' · ' : '') + (cd.samples ? cd.samples + ' SAMPLES' : '')], true,
    { col: cd.used ? 't3d' : 'g7', tip: 'The ' + cd.name + ' ROM card: ' + B(cd.bytes) + ', its own memory' + (cd.used ? '; the song plays from it' : '') }));
  y += sh + 8;
  // ---- what is where, and what would not fit without the card
  const items = (R.items || []).slice().sort((p, q) => q.bytes - p.bytes), without = V.memWithout(R), lc = K.cols(x0, w0, ['3fr', '2fr'], 8), lh = b.y + b.h - y - 4;
  G.well(lc[0][0], y, lc[0][1], lh, 'well');
  K.elide('mem.ih', lc[0][0] + 6, y + 8, lc[0][1] - 12, items.length ? 'THE SONG HOLDS' : 'THE SONG HOLDS NOTHING OF ITS OWN: ONLY THE ROM', 'wellText', 'small');
  const ic = K.cols(lc[0][0] + 6, lc[0][1] - 12, ['3fr', '2fr', '1fr', '1fr'], 4), rows = Math.max(0, Math.floor((lh - 20) / 12));
  items.slice(0, rows).forEach((it, i) => itemLine(it).forEach((t, j) => K.elide('mem.i' + i + '.' + j, ic[j][0], y + 22 + i * 12, ic[j][1], t, j === 0 ? 'wellText' : 'wellDim', 'small')));
  if (items.length > rows && rows > 0) K.elide('mem.imore', ic[0][0], y + lh - 6, ic[0][1], '... AND ' + (items.length - rows) + ' MORE', 'wellDim', 'small');
  G.well(lc[1][0], y, lc[1][1], lh, 'well');
  const per = R.period || {}, unl = R.unloaded || [];
  const head = !ex ? (unl.length ? 'NOT LOADED: NO ROOM' : 'THE PERIOD MACHINE: ALL OF IT FITS') : without.length ? 'WITHOUT THE CARD, THESE DO NOT FIT' : 'IT ALL FITS WITHOUT THE CARD';
  K.elide('mem.wh', lc[1][0] + 6, y + 8, lc[1][1] - 12, head, (ex ? without.length : unl.length) ? 'amber' : 'wellText', 'small');
  const lines = !ex ? unl.map(u => (u.name || '?') + ' · ' + B(u.bytes) + ' · SILENT') : without;
  lines.slice(0, rows).forEach((l, i) => K.elide('mem.w' + i, lc[1][0] + 6, y + 22 + i * 12, lc[1][1] - 12, l, 'wellText', 'small'));
  if (ex) K.elide('mem.wram', lc[1][0] + 6, y + lh - 6, lc[1][1] - 12, 'WITHOUT IT: ' + B(per.ramUsed) + ' OF ' + B(per.ram) + ' RAM', per.over ? 'amber' : 'wellDim', 'small');
  K.region(lc[1][0], y, lc[1][1], lh, { id: 'mem.without', tip: ex ? 'What the song holds that the machine without the card cannot' : 'Takes that do not fit play nothing' });
}
})();
